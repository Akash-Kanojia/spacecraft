import { NextRequest, NextResponse } from "next/server";
import { getGeminiClient, hasGeminiKey, MODELS, parseJsonFromText } from "@/lib/gemini";
import {
  buildQuoteProposal,
  DEFAULT_MATCH_RADIUS_KM,
  rankProfessionals,
} from "@/lib/matching";
import { MATCH_RATIONALE_SYSTEM_PROMPT } from "@/lib/prompts";
import { MATCH_ENRICHMENT_JSON_SCHEMA, MatchEnrichmentSchema } from "@/lib/schemas";
import { getProject, listProfessionals, updateProjectFields } from "@/lib/store";
import type { MapsWorkshopResult, MatchMode } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

async function fetchNearbyMapsFallback(area: string, city: string, lat: number, lng: number) {
  if (!hasGeminiKey()) {
    return {
      summary: `No registered Spacecraft carpenters found within ${DEFAULT_MATCH_RADIUS_KM} km of ${area}, ${city}.`,
      workshops: [] as MapsWorkshopResult[],
      searchedAt: new Date().toISOString(),
    };
  }

  const ai = getGeminiClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const interaction = await (ai.interactions.create as any)({
    model: MODELS.assistant,
    input: `List 4–6 local carpentry shops and custom furniture makers near ${area}, ${city}, India that a homeowner can contact directly with a project brief. Briefly mention neighborhood and specialty.`,
    tools: [{ type: "google_maps", latitude: lat, longitude: lng }],
  });

  const summary: string =
    interaction.output_text || `Local carpentry businesses near ${area}, ${city}.`;
  const workshops: MapsWorkshopResult[] = [];
  const steps = interaction.steps ?? [];
  for (const step of steps) {
    if (step.type === "google_maps_result" && Array.isArray(step.result)) {
      for (const place of step.result) {
        if (place?.title || place?.name) {
          workshops.push({
            name: place.title || place.name,
            area: place.address || area,
            summary: place.snippet || "Google Maps listing",
            uri: place.url || place.uri,
          });
        }
      }
    }
    for (const item of step.content ?? []) {
      for (const ann of item?.annotations ?? []) {
        if (ann?.url || ann?.title) {
          const name = ann.title || "Local Carpentry Business";
          if (!workshops.some((w) => w.name === name)) {
            workshops.push({
              name,
              summary: ann.source || "Google Maps listing",
              uri: ann.url,
            });
          }
        }
      }
    }
  }

  return {
    summary,
    workshops: workshops.slice(0, 6),
    searchedAt: new Date().toISOString(),
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      projectId,
      mode = "compare",
      radiusKm = DEFAULT_MATCH_RADIUS_KM,
    }: { projectId: string; mode: MatchMode; radiusKm?: number } = body;

    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    if (!project.brief) {
      return NextResponse.json(
        { error: "Generate a project brief before matching carpenters." },
        { status: 400 }
      );
    }

    const professionals = await listProfessionals();
    const ranked = rankProfessionals(
      project.brief,
      professionals,
      project.location,
      mode,
      radiusKm
    );

    // Honest empty-area fallback: NO registered Spacecraft carpenters near location
    if (ranked.length === 0) {
      const mapsDiscovery = await fetchNearbyMapsFallback(
        project.location.area,
        project.location.city,
        project.location.lat,
        project.location.lng
      ).catch(() => undefined);

      const updatedProject = await updateProjectFields(project.id, {
        matchMode: mode,
        quotes: [],
        nearbyMatchStatus: "no_local_carpenters",
        acceptedQuoteId: undefined,
        bookingRef: undefined,
        ...(mapsDiscovery ? { mapsDiscovery } : {}),
        status: "matched",
      });

      return NextResponse.json({
        mode,
        quotes: [],
        nearbyMatchStatus: "no_local_carpenters",
        fallbackToMaps: true,
        mapsDiscovery,
        project: updatedProject,
      });
    }

    const shortlisted = ranked.slice(0, mode === "quick" ? 1 : 4);

    const enrichments = new Map<
      string,
      { matchRationale: string; materialNote: string; message: string }
    >();

    if (hasGeminiKey()) {
      try {
        const ai = getGeminiClient();
        const input = `Homeowner brief (direct local-carpenter pricing, NO showroom markup):
${JSON.stringify(
  {
    title: project.brief.title,
    roomType: project.brief.roomType,
    dimensions: project.brief.dimensions,
    fairTotalEstimateINR: [project.brief.costEstimate.totalMin, project.brief.costEstimate.totalMax],
    launchDiscountINR: project.brief.fairRateCard?.launchDiscountINR ?? 0,
    area: project.location.area,
  },
  null,
  2
)}

Shortlisted registered independent local carpenters (mode: ${mode}):
${JSON.stringify(
  shortlisted.map((r) => ({
    professionalId: r.professional.id,
    name: r.professional.name,
    studioName: r.professional.studioName,
    source: r.professional.source ?? "seeded",
    dailyLaborRateINR: r.professional.dailyLaborRateINR ?? 950,
    area: r.professional.location.area,
    distanceKm: r.distanceKm,
    rating: r.professional.rating,
    specialties: r.professional.specialties,
    availabilityStatus: r.professional.availabilityStatus,
    matchScore: r.matchScore,
  })),
  null,
  2
)}
Keep rationales focused on local talent, direct daily labor rate, 0% commission, and proximity.`;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const interaction = await (ai.interactions.create as any)({
          model: MODELS.assistant,
          system_instruction: MATCH_RATIONALE_SYSTEM_PROMPT,
          input,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: MATCH_ENRICHMENT_JSON_SCHEMA,
          },
        });

        const parsed = MatchEnrichmentSchema.parse(
          parseJsonFromText<unknown>(interaction.output_text)
        );
        for (const item of parsed.rationales) {
          enrichments.set(item.professionalId, item);
        }
      } catch (err) {
        console.warn("AI match rationale skipped, using deterministic explanations:", err);
      }
    }

    const quotes = shortlisted.map((item, idx) => {
      const extra = enrichments.get(item.professional.id);
      return buildQuoteProposal({
        projectId: project.id,
        brief: project.brief!,
        ranked: item,
        index: idx,
        rationale: extra?.matchRationale,
        materialNote: extra?.materialNote,
        message: extra?.message,
      });
    });

    const updatedProject = await updateProjectFields(project.id, {
      matchMode: mode,
      quotes,
      nearbyMatchStatus: "found",
      acceptedQuoteId: undefined,
      bookingRef: undefined,
      status: "matched",
    });

    return NextResponse.json({
      mode,
      quotes,
      nearbyMatchStatus: "found",
      fallbackToMaps: false,
      project: updatedProject,
    });
  } catch (err) {
    console.error("POST /api/match error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Carpenter matching failed" },
      { status: 500 }
    );
  }
}
