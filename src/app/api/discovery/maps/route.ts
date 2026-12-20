import { NextRequest, NextResponse } from "next/server";
import { getGeminiClient, MODELS } from "@/lib/gemini";
import { getProject, updateProjectFields } from "@/lib/store";
import type { MapsWorkshopResult } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { projectId, query } = await req.json();
    const project = projectId ? await getProject(projectId) : null;
    const area = project?.location.area || "Indiranagar";
    const lat = project?.location.lat ?? 12.9784;
    const lng = project?.location.lng ?? 77.6408;

    const searchPrompt =
      query ||
      `Find top-rated custom furniture carpenters and bespoke woodworking studios near ${area}, Bengaluru, India. Briefly list 4–6 workshops with their neighborhood, specialty, and rating if available.`;

    const ai = getGeminiClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)({
      model: MODELS.assistant,
      input: searchPrompt,
      tools: [
        {
          type: "google_maps",
          latitude: lat,
          longitude: lng,
        },
      ],
    });

    const summary: string = interaction.output_text || "Nearby workshops retrieved from Google Maps.";
    const workshops: MapsWorkshopResult[] = [];

    // Extract Google Maps grounding annotations/results if present
    const steps = interaction.steps ?? [];
    for (const step of steps) {
      if (step.type === "google_maps_result" && Array.isArray(step.result)) {
        for (const place of step.result) {
          if (place?.title || place?.name) {
            workshops.push({
              name: place.title || place.name,
              area: place.address || area,
              summary: place.snippet || "Verified Google Maps listing",
              uri: place.url || place.uri,
            });
          }
        }
      }
      const contents = step.content ?? [];
      for (const item of contents) {
        const annotations = item?.annotations ?? [];
        for (const ann of annotations) {
          if (ann?.url || ann?.title) {
            if (!workshops.some((w) => w.name === (ann.title || ann.url))) {
              workshops.push({
                name: ann.title || "Google Maps Listing",
                summary: ann.source || "Grounded via Google Maps",
                uri: ann.url,
              });
            }
          }
        }
      }
    }

    const discovery = {
      summary,
      workshops: workshops.slice(0, 8),
      searchedAt: new Date().toISOString(),
    };

    if (project) {
      await updateProjectFields(project.id, { mapsDiscovery: discovery });
    }

    return NextResponse.json({ discovery });
  } catch (err) {
    console.error("POST /api/discovery/maps error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Google Maps grounding failed" },
      { status: 500 }
    );
  }
}
