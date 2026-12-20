import { NextRequest, NextResponse } from "next/server";
import { listPitchedJobs } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const proId = req.nextUrl.searchParams.get("professionalId") || undefined;
    const projects = await listPitchedJobs();

    const jobs = projects.flatMap((project) =>
      (project.quotes || [])
        .filter((q) =>
          ["pending_acceptance", "countered", "accepted", "declined"].includes(q.status)
        )
        .filter((q) => (proId ? q.professionalId === proId : true))
        .map((quote) => ({
          projectId: project.id,
          projectTitle: project.title,
          projectStatus: project.status,
          bookingRef: project.bookingRef,
          location: project.location,
          previewUrl: project.latestPreviewUrl || project.roomPhotoUrl,
          roomPhotoUrl: project.roomPhotoUrl,
          dimensions: project.brief?.dimensions,
          fairRateCard: project.brief?.fairRateCard,
          timelineDays: project.brief?.estimatedTimelineDays,
          features: project.brief?.features ?? [],
          quote,
          updatedAt: project.updatedAt,
        }))
    );

    return NextResponse.json({ jobs });
  } catch (err) {
    console.error("GET /api/jobs error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load pitched jobs" },
      { status: 500 }
    );
  }
}
