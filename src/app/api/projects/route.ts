import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { BENGALURU_AREAS, SAMPLE_ROOMS } from "@/lib/prompts";
import { runUploadTriageGate } from "@/lib/decisions";
import { extractDataUrl, hasGeminiKey } from "@/lib/gemini";
import { listProjects, resolveImageAsBase64, saveProject, storeGeneratedImage } from "@/lib/store";
import type { Project, ServiceCategory } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const ownerUid = req.nextUrl.searchParams.get("ownerUid") || undefined;
  const projects = await listProjects(ownerUid);
  return NextResponse.json({ projects });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const ownerUid: string = body.ownerUid || "guest-anonymous";
    const initialPrompt: string = (body.initialPrompt || "").trim();
    const sampleId: string | undefined = body.sampleId;
    const uploadedDataUrl: string | undefined = body.imageDataUrl;
    const selectedArea =
      BENGALURU_AREAS.find((a) => a.area === body.area) ?? BENGALURU_AREAS[0];

    let roomPhotoUrl = "";
    let base64 = "";
    let mimeType = "image/jpeg";
    let title = "Custom Furniture Project";

    const projectId = `sc-${crypto.randomUUID().slice(0, 10)}`;

    if (sampleId) {
      const sample = SAMPLE_ROOMS.find((s) => s.id === sampleId);
      if (!sample) {
        return NextResponse.json({ error: "Unknown sample room" }, { status: 400 });
      }
      roomPhotoUrl = sample.imageUrl;
      title = `${sample.title} Build`;
      const resolved = await resolveImageAsBase64(sample.imageUrl, "image/jpeg");
      base64 = resolved.base64;
      mimeType = resolved.mimeType;
    } else if (uploadedDataUrl) {
      const parsed = extractDataUrl(uploadedDataUrl, body.mimeType || "image/jpeg");
      base64 = parsed.base64;
      mimeType = parsed.mimeType;
      roomPhotoUrl = await storeGeneratedImage({
        projectId,
        base64,
        mimeType,
        prefix: "room",
      });
    } else {
      return NextResponse.json(
        { error: "Please upload a room photo or select a sample room." },
        { status: 400 }
      );
    }

    const triage = hasGeminiKey()
      ? await runUploadTriageGate({
          imageBase64: base64,
          mimeType,
          description: initialPrompt || title,
        })
      : undefined;

    const routedCategory = (triage?.answers.service_category?.value as ServiceCategory) || "carpentry";
    const now = new Date().toISOString();

    const project: Project = {
      id: projectId,
      ownerUid,
      title,
      serviceCategory: ["carpentry", "cabinetry", "flooring", "painting", "lighting"].includes(
        routedCategory
      )
        ? routedCategory
        : "carpentry",
      status: "designing",
      roomPhotoUrl,
      roomPhotoMimeType: mimeType,
      initialPrompt:
        initialPrompt ||
        SAMPLE_ROOMS.find((s) => s.id === sampleId)?.defaultPrompt ||
        "Design custom wooden furniture suited to this space.",
      location: { ...selectedArea },
      previewHistory: [],
      messages: [],
      decisions: triage ? { upload_triage: triage } : {},
      quotes: [],
      createdAt: now,
      updatedAt: now,
    };

    await saveProject(project);
    return NextResponse.json({ project });
  } catch (err) {
    console.error("POST /api/projects error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create project" },
      { status: 500 }
    );
  }
}
