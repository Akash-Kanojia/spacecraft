import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { extractDataUrl, getGeminiClient, MODELS } from "@/lib/gemini";
import { IMAGE_EDIT_GUARDRAIL_PREFIX } from "@/lib/prompts";
import { runPreviewQcGate } from "@/lib/decisions";
import {
  getProject,
  resolveImageAsBase64,
  updateProjectFields,
  storeGeneratedImage,
} from "@/lib/store";
import type { DesignOption, PreviewEntry } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      projectId,
      selectedOption,
      editPrompt,
      tweakInstruction,
      maskImageDataUrl,
      baseFromLatestPreview = false,
      imageSize = "1K",
      aspectRatio = "4:3",
    }: {
      projectId: string;
      selectedOption?: DesignOption;
      editPrompt?: string;
      tweakInstruction?: string;
      maskImageDataUrl?: string;
      baseFromLatestPreview?: boolean;
      imageSize?: "1K" | "2K";
      aspectRatio?: string;
    } = body;

    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const baseUrl =
      baseFromLatestPreview && project.latestPreviewUrl
        ? project.latestPreviewUrl
        : project.roomPhotoUrl;

    const { base64: baseImageBase64, mimeType: baseMimeType } =
      await resolveImageAsBase64(baseUrl, project.roomPhotoMimeType);

    const originalResolved = await resolveImageAsBase64(
      project.roomPhotoUrl,
      project.roomPhotoMimeType
    );

    const primaryPrompt =
      editPrompt ||
      selectedOption?.imagePrompt ||
      project.selectedOption?.imagePrompt ||
      project.initialPrompt;

    const finalPrompt = tweakInstruction
      ? baseFromLatestPreview
        ? `Keep the custom furniture and the room layout from this image exactly as shown, and apply ONLY this refinement: ${tweakInstruction}. Preserve original walls, lighting, and flooring.`
        : `${primaryPrompt}\nRefinement to apply: ${tweakInstruction}`
      : primaryPrompt;

    const maskParsed = maskImageDataUrl
      ? extractDataUrl(maskImageDataUrl, "image/png")
      : null;

    const inputs: Array<Record<string, unknown>> = [
      {
        type: "image",
        mime_type: baseMimeType,
        data: baseImageBase64,
        ...(maskParsed
          ? { annotations: [{ type: "image_metadata", reference_type: "base_image" }] }
          : {}),
      },
    ];

    if (maskParsed) {
      inputs.push({
        type: "image",
        mime_type: "image/png",
        data: maskParsed.base64,
        annotations: [{ type: "image_metadata", reference_type: "mask" }],
      });
    }

    inputs.push({
      type: "text",
      text: maskParsed
        ? `${IMAGE_EDIT_GUARDRAIL_PREFIX}\nEdit ONLY inside the masked white region while preserving everything outside the mask.\n${finalPrompt}`
        : `${IMAGE_EDIT_GUARDRAIL_PREFIX}\n${finalPrompt}`,
    });

    const ai = getGeminiClient();
    // Note: omit max_output_tokens and never pass thinking_level: "low" for gemini-nano-banana-3
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)({
      model: MODELS.image,
      input: inputs,
      response_modalities: ["image"],
      generation_config: { thinking_level: "medium" },
      response_format: {
        type: "image",
        mime_type: "image/png",
        aspect_ratio: aspectRatio,
        image_size: imageSize === "2K" ? "2K" : "1K",
      },
    });

    const outputImage = interaction.output_image;
    if (!outputImage?.data) {
      return NextResponse.json(
        { error: "Nano Banana 3 did not return an image. Please retry with a simpler prompt." },
        { status: 502 }
      );
    }

    const previewMime = outputImage.mime_type || "image/png";
    const previewUrl = await storeGeneratedImage({
      projectId: project.id,
      base64: outputImage.data,
      mimeType: previewMime,
      prefix: "preview",
    });

    // Run calibrated 0-output-token visual QC gate (gemini-decision-2)
    const qc = await runPreviewQcGate({
      originalImageBase64: originalResolved.base64,
      originalMimeType: originalResolved.mimeType,
      previewImageBase64: outputImage.data,
      previewMimeType: previewMime,
      promptUsed: finalPrompt,
    });

    const entry: PreviewEntry = {
      id: `prev-${crypto.randomUUID().slice(0, 8)}`,
      url: previewUrl,
      promptUsed: finalPrompt,
      tweakLabel: tweakInstruction || selectedOption?.title || "Initial concept",
      imageSize: imageSize === "2K" ? "2K" : "1K",
      masked: Boolean(maskParsed),
      interactionId: interaction.id,
      createdAt: new Date().toISOString(),
      qc,
    };

    const updatedProject = await updateProjectFields(project.id, {
      ...(selectedOption ? { selectedOptionId: selectedOption.id, selectedOption } : {}),
      latestPreviewUrl: previewUrl,
      previewHistory: [...project.previewHistory, entry],
      "decisions.preview_qc": qc,
      status:
        project.status === "designing" || project.status === "draft"
          ? "previewed"
          : project.status,
    });

    return NextResponse.json({
      preview: entry,
      qc,
      project: updatedProject,
    });
  } catch (err) {
    console.error("POST /api/preview error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Visual preview generation failed" },
      { status: 500 }
    );
  }
}
