import { NextRequest, NextResponse } from "next/server";
import {
  runBriefReadinessGate,
  runPreviewQcGate,
  runUploadTriageGate,
} from "@/lib/decisions";
import { getProject, resolveImageAsBase64, updateProjectFields } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { projectId, gate } = await req.json();
    if (!projectId || !gate) {
      return NextResponse.json(
        { error: "projectId and gate are required" },
        { status: 400 }
      );
    }

    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if (gate === "upload_triage") {
      const { base64, mimeType } = await resolveImageAsBase64(
        project.roomPhotoUrl,
        project.roomPhotoMimeType
      );
      const result = await runUploadTriageGate({
        imageBase64: base64,
        mimeType,
        description: project.initialPrompt,
      });
      const updated = await updateProjectFields(project.id, {
        "decisions.upload_triage": result,
      });
      return NextResponse.json({ decision: result, project: updated });
    }

    if (gate === "preview_qc") {
      if (!project.latestPreviewUrl) {
        return NextResponse.json(
          { error: "No preview generated yet" },
          { status: 400 }
        );
      }
      const orig = await resolveImageAsBase64(
        project.roomPhotoUrl,
        project.roomPhotoMimeType
      );
      const prev = await resolveImageAsBase64(project.latestPreviewUrl, "image/png");
      const result = await runPreviewQcGate({
        originalImageBase64: orig.base64,
        originalMimeType: orig.mimeType,
        previewImageBase64: prev.base64,
        previewMimeType: prev.mimeType,
        promptUsed: project.initialPrompt,
      });
      const updated = await updateProjectFields(project.id, {
        "decisions.preview_qc": result,
      });
      return NextResponse.json({ decision: result, project: updated });
    }

    if (gate === "brief_readiness") {
      if (!project.brief) {
        return NextResponse.json(
          { error: "No project brief generated yet" },
          { status: 400 }
        );
      }
      const result = await runBriefReadinessGate(project.brief);
      const updated = await updateProjectFields(project.id, {
        "decisions.brief_readiness": result,
      });
      return NextResponse.json({ decision: result, project: updated });
    }

    return NextResponse.json({ error: `Unknown gate: ${gate}` }, { status: 400 });
  } catch (err) {
    console.error("POST /api/decisions error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Decision gate failed" },
      { status: 500 }
    );
  }
}
