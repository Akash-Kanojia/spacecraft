import { NextRequest, NextResponse } from "next/server";
import { getGeminiClient, MODELS } from "@/lib/gemini";
import { getProject, updateProjectFields } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { projectId } = await req.json();
    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const project = await getProject(projectId);
    if (!project || !project.brief) {
      return NextResponse.json(
        { error: "Generate a project brief before running material research." },
        { status: 400 }
      );
    }

    const materialsList = project.brief.materials
      .map((m) => `${m.component}: ${m.specification} (${m.finish})`)
      .join("; ");

    const prompt = `Produce a concise, practical homeowner buyer's guide for building "${project.brief.title}" in ${project.location.area}, Bengaluru, India (budget ₹${project.brief.costEstimate.totalMin.toLocaleString("en-IN")} – ₹${project.brief.costEstimate.totalMax.toLocaleString("en-IN")}).
Proposed materials: ${materialsList}.
Cover:
1. Current indicative Bengaluru market pricing ranges (per sq ft) for the proposed materials vs smart alternatives (e.g., BWP plywood vs HDHMR vs MDF; laminate vs veneer vs PU finish).
2. Durability & humidity trade-offs for Bengaluru's climate.
3. Hardware checklist (hinges, channels, edge banding).
4. Five specific questions the homeowner should ask their carpenter during site measurement.
Keep it well-structured in clean Markdown.`;

    const ai = getGeminiClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)({
      agent: MODELS.deepResearch,
      input: prompt,
      background: true,
    });

    const researchReport = {
      status: "in_progress" as const,
      interactionId: interaction.id,
      startedAt: new Date().toISOString(),
    };

    const updatedProject = await updateProjectFields(project.id, { researchReport });
    return NextResponse.json({ researchReport, project: updatedProject });
  } catch (err) {
    console.error("POST /api/research error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start research agent" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const project = await getProject(projectId);
    if (!project?.researchReport?.interactionId) {
      return NextResponse.json({ researchReport: project?.researchReport ?? null });
    }

    if (project.researchReport.status === "completed") {
      return NextResponse.json({ researchReport: project.researchReport });
    }

    const ai = getGeminiClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const status = await (ai.interactions.get as any)(project.researchReport.interactionId);

    if (status.status === "completed") {
      const researchReport = {
        ...project.researchReport,
        status: "completed" as const,
        markdown: status.output_text || "Research completed.",
        completedAt: new Date().toISOString(),
      };
      await updateProjectFields(project.id, { researchReport });
      return NextResponse.json({ researchReport });
    }

    if (status.status === "failed" || status.status === "cancelled") {
      const researchReport = {
        ...project.researchReport,
        status: "failed" as const,
        error: String(status.error || status.status),
      };
      await updateProjectFields(project.id, { researchReport });
      return NextResponse.json({ researchReport });
    }

    return NextResponse.json({ researchReport: project.researchReport });
  } catch (err) {
    console.error("GET /api/research error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to poll research status" },
      { status: 500 }
    );
  }
}
