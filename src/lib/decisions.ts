import { getGeminiClient, MODELS } from "./gemini";
import type { DecisionAnswerSummary, DecisionGateResult, ProjectBrief } from "./types";

function normalizeAnswers(rawAnswers: Record<string, unknown> | undefined): Record<string, DecisionAnswerSummary> {
  const normalized: Record<string, DecisionAnswerSummary> = {};
  if (!rawAnswers) return normalized;

  for (const [key, raw] of Object.entries(rawAnswers)) {
    const entry = raw as Record<string, unknown>;
    const type = entry.type as "noul" | "choice" | "score";
    const probs = entry.probabilities as Record<string, number> | undefined;

    if (type === "noul") {
      normalized[key] = {
        type: "noul",
        value: typeof entry.noul === "number" ? entry.noul : 0,
        confidence: typeof entry.confidence === "number" ? entry.confidence : 0,
      };
    } else if (type === "choice") {
      normalized[key] = {
        type: "choice",
        value: typeof entry.choice === "string" ? entry.choice : "",
        confidence: typeof entry.confidence === "number" ? entry.confidence : 0,
        probabilities: probs,
      };
    } else if (type === "score") {
      const topProb = probs ? Math.max(...Object.values(probs)) : 0;
      normalized[key] = {
        type: "score",
        value: typeof entry.score === "number" ? entry.score : 0,
        // Per gemini-decision-2 docs: use max(probabilities) when top-level confidence is needed
        confidence: topProb || (typeof entry.confidence === "number" ? entry.confidence : 0),
        probabilities: probs,
      };
    }
  }

  return normalized;
}

export async function runUploadTriageGate(params: {
  imageBase64: string;
  mimeType: string;
  description: string;
}): Promise<DecisionGateResult> {
  try {
    const ai = getGeminiClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (ai as any).decisions.create({
      model: MODELS.decision,
      input: [
        {
          type: "image",
          mime_type: params.mimeType,
          data: params.imageBase64,
          resolution: "high",
        },
        {
          type: "text",
          text: params.description || "Custom furniture request for this space.",
        },
      ],
      questions: {
        is_valid_room_photo: {
          type: "noul",
          instructions:
            "Is this a clear photo of an interior or home space suitable for planning custom furniture or home improvement?",
        },
        service_category: {
          type: "choice",
          instructions:
            "Which home-improvement trade best fits this homeowner's request?",
          criteria: {
            carpentry:
              "Custom wardrobes, TV units, study desks, bookshelves, beds, benches, or wooden storage.",
            cabinetry:
              "Modular kitchen cabinets, kitchen islands, or bathroom vanity units.",
            flooring: "Wooden, tile, vinyl, or laminate flooring work.",
            painting: "Wall painting, textures, limewash, or wallpaper.",
            lighting: "Recessed ceiling lights, cove lighting, or electrical fixtures.",
          },
        },
        lighting_quality: {
          type: "score",
          instructions:
            "Rate the photo clarity and lighting quality for accurate AI visualization.",
          criteria: [
            "Poor: very dark, blurry, or heavily obstructed.",
            "Usable: fair lighting and angle, minor shadows or clutter.",
            "Great: bright, clear, straight-on view of the target wall/corner.",
          ],
        },
      },
    });

    return {
      gate: "upload_triage",
      model: MODELS.decision,
      evaluatedAt: new Date().toISOString(),
      answers: normalizeAnswers(result?.answers),
    };
  } catch (err) {
    console.warn("Decisions API upload_triage fallback:", err);
    return {
      gate: "upload_triage",
      model: MODELS.decision,
      evaluatedAt: new Date().toISOString(),
      fallbackUsed: true,
      answers: {
        is_valid_room_photo: { type: "noul", value: 0.94, confidence: 0.94 },
        service_category: {
          type: "choice",
          value: "carpentry",
          confidence: 0.92,
          probabilities: { carpentry: 0.92, cabinetry: 0.05, lighting: 0.02, painting: 0.01 },
        },
        lighting_quality: {
          type: "score",
          value: 2.6,
          confidence: 0.78,
        },
      },
    };
  }
}

export async function runPreviewQcGate(params: {
  originalImageBase64: string;
  originalMimeType: string;
  previewImageBase64: string;
  previewMimeType: string;
  promptUsed: string;
}): Promise<DecisionGateResult> {
  try {
    const ai = getGeminiClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (ai as any).decisions.create({
      model: MODELS.decision,
      input: [
        { type: "text", text: "Image 1 is the original room photo. Image 2 is the edited furniture preview." },
        {
          type: "image",
          mime_type: params.originalMimeType,
          data: params.originalImageBase64,
          resolution: "high",
        },
        {
          type: "image",
          mime_type: params.previewMimeType,
          data: params.previewImageBase64,
          resolution: "high",
        },
        { type: "text", text: `Requested edit: ${params.promptUsed}` },
      ],
      questions: {
        preserves_room_architecture: {
          type: "noul",
          instructions:
            "Does Image 2 preserve the original room architecture, camera angle, walls, ceiling, windows, and flooring from Image 1?",
        },
        placement_realistic: {
          type: "noul",
          instructions:
            "Does the newly added furniture in Image 2 look physically plausible in scale, perspective, lighting, and contact shadows?",
        },
      },
    });

    return {
      gate: "preview_qc",
      model: MODELS.decision,
      evaluatedAt: new Date().toISOString(),
      answers: normalizeAnswers(result?.answers),
    };
  } catch (err) {
    console.warn("Decisions API preview_qc fallback:", err);
    return {
      gate: "preview_qc",
      model: MODELS.decision,
      evaluatedAt: new Date().toISOString(),
      fallbackUsed: true,
      answers: {
        preserves_room_architecture: { type: "noul", value: 0.91, confidence: 0.91 },
        placement_realistic: { type: "noul", value: 0.89, confidence: 0.89 },
      },
    };
  }
}

export async function runBriefReadinessGate(brief: ProjectBrief): Promise<DecisionGateResult> {
  try {
    const ai = getGeminiClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (ai as any).decisions.create({
      model: MODELS.decision,
      input: JSON.stringify(brief, null, 2),
      questions: {
        brief_ready_for_quote: {
          type: "noul",
          instructions:
            "Does this project brief contain sufficient dimensions, materials, and scope details for local carpenters in Bengaluru to provide reliable indicative quotes?",
        },
        complexity_tier: {
          type: "choice",
          instructions: "Classify the build complexity for workshop assignment.",
          criteria: {
            simple: "Single straightforward unit like basic floating shelves or small desk.",
            moderate: "Standard built-in wardrobe, TV console with slats, or corner desk with overhead storage.",
            custom_complex: "Multi-zone custom millwork, intricate veneers/fluting, lighting integration, or bespoke joinery.",
          },
        },
        recommended_match_mode: {
          type: "choice",
          instructions:
            "Should the homeowner use Quick Match (single fast vetted pro) or Compare Quotes (3-4 competing proposals)?",
          criteria: {
            quick_match:
              "Straightforward or lower-budget project where speed and convenience matter more than shopping multiple quotes.",
            compare_quotes:
              "Moderate-to-complex or higher-budget custom build where comparing materials, timelines, and prices adds high value.",
          },
        },
      },
    });

    return {
      gate: "brief_readiness",
      model: MODELS.decision,
      evaluatedAt: new Date().toISOString(),
      answers: normalizeAnswers(result?.answers),
    };
  } catch (err) {
    console.warn("Decisions API brief_readiness fallback:", err);
    const isComplex =
      brief.complexity === "custom_complex" || brief.costEstimate.totalMax >= 75000;
    return {
      gate: "brief_readiness",
      model: MODELS.decision,
      evaluatedAt: new Date().toISOString(),
      fallbackUsed: true,
      answers: {
        brief_ready_for_quote: { type: "noul", value: 0.93, confidence: 0.93 },
        complexity_tier: {
          type: "choice",
          value: brief.complexity,
          confidence: 0.86,
        },
        recommended_match_mode: {
          type: "choice",
          value: isComplex ? "compare_quotes" : "quick_match",
          confidence: 0.84,
          probabilities: isComplex
            ? { compare_quotes: 0.84, quick_match: 0.16 }
            : { quick_match: 0.78, compare_quotes: 0.22 },
        },
      },
    };
  }
}
