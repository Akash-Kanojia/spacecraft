import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { getGeminiClient, MODELS, parseJsonFromText } from "@/lib/gemini";
import { DESIGN_ASSISTANT_SYSTEM_PROMPT } from "@/lib/prompts";
import { ASSISTANT_RESPONSE_JSON_SCHEMA, AssistantResponseSchema } from "@/lib/schemas";
import { getProject, resolveImageAsBase64, updateProjectFields } from "@/lib/store";
import type { ChatMessage } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      projectId,
      userMessage,
      source = "text",
    }: {
      projectId: string;
      userMessage: string;
      source?: "text" | "transcribe_live" | "voice_live";
    } = body;

    if (!projectId || !userMessage?.trim()) {
      return NextResponse.json(
        { error: "projectId and userMessage are required" },
        { status: 400 }
      );
    }

    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const userMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      role: "user",
      content: userMessage.trim(),
      source,
      createdAt: new Date().toISOString(),
    };

    const ai = getGeminiClient();
    const isFirstTurn = !project.lastInteractionId;

    const inputPayload = isFirstTurn
      ? await (async () => {
          const { base64, mimeType } = await resolveImageAsBase64(
            project.roomPhotoUrl,
            project.roomPhotoMimeType
          );
          return [
            {
              type: "image" as const,
              mime_type: mimeType,
              data: base64,
            },
            {
              type: "text" as const,
              text: `Location: ${project.location.area}, ${project.location.city}, India (currency: INR ₹).\nHomeowner request: ${userMessage.trim()}`,
            },
          ];
        })()
      : userMessage.trim();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)({
      model: MODELS.assistant,
      system_instruction: DESIGN_ASSISTANT_SYSTEM_PROMPT,
      input: inputPayload,
      ...(project.lastInteractionId
        ? { previous_interaction_id: project.lastInteractionId }
        : {}),
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: ASSISTANT_RESPONSE_JSON_SCHEMA,
      },
    });

    const parsedRaw = parseJsonFromText<unknown>(interaction.output_text);
    const parsed = AssistantResponseSchema.parse(parsedRaw);

    const assistantMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      role: "assistant",
      content: parsed.reply,
      createdAt: new Date().toISOString(),
      roomObservations: parsed.roomObservations,
      quickReplies: parsed.quickReplies,
      readyToVisualize: parsed.readyToVisualize,
      designOptions: parsed.designOptions,
    };

    const updatedProject = await updateProjectFields(project.id, {
      lastInteractionId: interaction.id ?? project.lastInteractionId,
      messages: [...project.messages, userMsg, assistantMsg],
      status: project.status === "draft" ? "designing" : project.status,
    });

    return NextResponse.json({
      message: assistantMsg,
      interactionId: interaction.id,
      project: updatedProject,
    });
  } catch (err) {
    console.error("POST /api/assistant error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Assistant request failed" },
      { status: 500 }
    );
  }
}
