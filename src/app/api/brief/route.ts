import { NextRequest, NextResponse } from "next/server";
import { getGeminiClient, MODELS, parseJsonFromText } from "@/lib/gemini";
import { calculateFairCost } from "@/lib/pricing";
import { BRIEF_GENERATOR_SYSTEM_PROMPT } from "@/lib/prompts";
import { PROJECT_BRIEF_JSON_SCHEMA, ProjectBriefSchema } from "@/lib/schemas";
import { runBriefReadinessGate } from "@/lib/decisions";
import { getProject, resolveImageAsBase64, updateProjectFields } from "@/lib/store";
import type { ProjectBrief } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const { projectId } = await req.json();
    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const transcript = project.messages
      .map((m) => `${m.role === "user" ? "Homeowner" : "Assistant"}: ${m.content}`)
      .join("\n");

    const imageSourceUrl = project.latestPreviewUrl || project.roomPhotoUrl;
    const { base64, mimeType } = await resolveImageAsBase64(
      imageSourceUrl,
      project.roomPhotoMimeType
    );

    const prompt = `Location: ${project.location.area}, ${project.location.city}, India (currency: INR ₹).
Detected trade category: ${project.serviceCategory}
Initial request: ${project.initialPrompt}
Approved design option: ${project.selectedOption ? JSON.stringify(project.selectedOption) : "Use latest preview & conversation."}

Conversation transcript:
${transcript || "Homeowner proceeded directly from initial request."}

Generate a complete, realistic, carpenter-ready Project Brief in INR (₹) matching the exact schema.`;

    const ai = getGeminiClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)({
      model: MODELS.assistant,
      system_instruction: BRIEF_GENERATOR_SYSTEM_PROMPT,
      input: [
        { type: "image", mime_type: mimeType, data: base64 },
        { type: "text", text: prompt },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: PROJECT_BRIEF_JSON_SCHEMA,
      },
    });

    const parsedRaw = parseJsonFromText<unknown>(interaction.output_text);
    const brief: ProjectBrief = ProjectBriefSchema.parse(parsedRaw);

    // Anchor costs deterministically to Bengaluru direct raw-material depot rates
    // + independent local carpenter wages + subsidized First-Build Launch Discount
    const fairRateCard = calculateFairCost(brief);
    brief.fairRateCard = fairRateCard;
    brief.costEstimate = {
      currency: "INR",
      materialsMin: fairRateCard.materialsMin,
      materialsMax: fairRateCard.materialsMax,
      laborMin: fairRateCard.laborMin,
      laborMax: fairRateCard.laborMax,
      installMin: fairRateCard.installMin,
      installMax: fairRateCard.installMax,
      totalMin: fairRateCard.totalMin,
      totalMax: fairRateCard.totalMax,
      assumptions: fairRateCard.assumptions,
    };

    // Run calibrated 0-output-token brief readiness & routing gate (gemini-decision-2)
    const readiness = await runBriefReadinessGate(brief);

    const updatedProject = await updateProjectFields(project.id, {
      title: brief.title || project.title,
      serviceCategory: brief.serviceCategory || project.serviceCategory,
      brief,
      "decisions.brief_readiness": readiness,
      status: "briefed",
    });

    return NextResponse.json({
      brief,
      readiness,
      project: updatedProject,
    });
  } catch (err) {
    console.error("POST /api/brief error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate project brief" },
      { status: 500 }
    );
  }
}
