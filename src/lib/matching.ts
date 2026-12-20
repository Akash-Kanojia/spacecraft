import type {
  MatchFactorBreakdown,
  MatchMode,
  Professional,
  ProjectBrief,
  QuoteProposal,
  UserLocation,
} from "./types";

const EARTH_RADIUS_KM = 6371;
export const DEFAULT_MATCH_RADIUS_KM = 15;

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Number((2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))).toFixed(1));
}

function extractBriefKeywords(brief: ProjectBrief): string[] {
  const corpus = [
    brief.title,
    brief.roomType,
    brief.serviceCategory,
    ...brief.features,
    ...brief.materials.map((m) => `${m.component} ${m.specification} ${m.finish}`),
  ]
    .join(" ")
    .toLowerCase();

  return corpus
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3);
}

function scoreSpecialty(brief: ProjectBrief, pro: Professional): number {
  const keywords = new Set(extractBriefKeywords(brief));
  const categoryHit = pro.serviceCategories.includes(brief.serviceCategory) ? 1 : 0.4;
  let matches = 0;

  for (const specialty of pro.specialties) {
    const parts = specialty.toLowerCase().split(/\s+/);
    if (parts.every((p) => keywords.has(p)) || parts.some((p) => keywords.has(p) && p.length >= 4)) {
      matches += 1;
    }
  }

  const ratio = Math.min(1, matches / 3);
  return Math.round((0.35 * categoryHit + 0.65 * Math.max(0.25, ratio)) * 100);
}

function scoreProximity(distanceKm: number): number {
  if (distanceKm <= 2) return 100;
  if (distanceKm <= 5) return 90;
  if (distanceKm <= 8) return 78;
  if (distanceKm <= 12) return 64;
  if (distanceKm <= 15) return 52;
  return 20;
}

function scoreRating(pro: Professional): number {
  const prior = 4.5;
  const weight = 12;
  const adjusted =
    (pro.rating * pro.reviewCount + prior * weight) / (pro.reviewCount + weight);
  return Math.round(Math.min(100, Math.max(0, ((adjusted - 3.5) / 1.5) * 100)));
}

function scoreAvailability(pro: Professional, mode: MatchMode): number {
  if (mode === "quick") {
    if (pro.availabilityStatus === "available_now") return pro.earliestStartDays <= 2 ? 100 : 90;
    if (pro.availabilityStatus === "next_week") return 55;
    return 20;
  }
  if (pro.availabilityStatus === "available_now") return 96;
  if (pro.availabilityStatus === "next_week") return 76;
  return 45;
}

function scoreBudgetFit(brief: ProjectBrief, pro: Professional): number {
  const avgBudget = (brief.costEstimate.totalMin + brief.costEstimate.totalMax) / 2;
  const expectedTier: Professional["priceTier"] =
    avgBudget >= 70000 ? "premium" : avgBudget >= 35000 ? "mid" : "value";
  if (pro.priceTier === expectedTier) return 100;
  if (pro.priceTier === "value" && expectedTier === "mid") return 92;
  return 72;
}

export interface RankedProfessional {
  professional: Professional;
  matchScore: number;
  distanceKm: number;
  factors: MatchFactorBreakdown;
}

export function rankProfessionals(
  brief: ProjectBrief,
  professionals: Professional[],
  userLocation: UserLocation,
  mode: MatchMode,
  radiusKm = DEFAULT_MATCH_RADIUS_KM
): RankedProfessional[] {
  const weights =
    mode === "quick"
      ? { specialty: 0.28, proximity: 0.22, rating: 0.16, availability: 0.26, budgetFit: 0.08 }
      : { specialty: 0.32, proximity: 0.2, rating: 0.2, availability: 0.16, budgetFit: 0.12 };

  const inRadius = professionals
    .map((professional) => ({
      professional,
      distanceKm: haversineDistanceKm(userLocation, professional.location),
    }))
    .filter(({ distanceKm }) => distanceKm <= radiusKm);

  const ranked = inRadius.map(({ professional, distanceKm }) => {
    const factors: MatchFactorBreakdown = {
      specialty: scoreSpecialty(brief, professional),
      proximity: scoreProximity(distanceKm),
      rating: scoreRating(professional),
      availability: scoreAvailability(professional, mode),
      budgetFit: scoreBudgetFit(brief, professional),
    };

    const rawScore =
      factors.specialty * weights.specialty +
      factors.proximity * weights.proximity +
      factors.rating * weights.rating +
      factors.availability * weights.availability +
      factors.budgetFit * weights.budgetFit;

    // Give real self-registered local carpenters a small visibility boost
    const registeredBoost = professional.source === "registered" ? 6 : 0;
    const matchScore = Math.min(100, Math.round(rawScore + registeredBoost));

    return { professional, matchScore, distanceKm, factors };
  });

  return ranked.sort((a, b) => b.matchScore - a.matchScore);
}

function roundToNearest100(value: number): number {
  return Math.max(500, Math.round(value / 100) * 100);
}

export function buildQuoteProposal(params: {
  projectId: string;
  brief: ProjectBrief;
  ranked: RankedProfessional;
  index: number;
  rationale?: string;
  materialNote?: string;
  message?: string;
}): QuoteProposal {
  const { projectId, brief, ranked, index } = params;
  const { professional, matchScore, distanceKm, factors } = ranked;

  const fair = brief.fairRateCard;
  const materials = roundToNearest100(
    (brief.costEstimate.materialsMin + brief.costEstimate.materialsMax) / 2
  );

  // Carpenter daily labor scales honestly from their registered dailyLaborRateINR (not inflated studio markup)
  const baseLabor = (brief.costEstimate.laborMin + brief.costEstimate.laborMax) / 2;
  const rateFactor = professional.dailyLaborRateINR
    ? Math.max(0.82, Math.min(1.22, professional.dailyLaborRateINR / 950))
    : professional.avgRateMultiplier;

  const labor = roundToNearest100(baseLabor * rateFactor);
  const installation = roundToNearest100(
    (brief.costEstimate.installMin + brief.costEstimate.installMax) / 2
  );
  const discount = fair?.launchDiscountINR ?? 0;
  const totalPrice = Math.max(1500, materials + labor + installation - discount);

  const baseDays = Math.round(
    (brief.estimatedTimelineDays.min + brief.estimatedTimelineDays.max) / 2
  );
  const timelineDays = Math.max(
    2,
    baseDays + (professional.availabilityStatus === "available_now" ? 0 : 2)
  );

  const warrantyMonths = professional.yearsExperience >= 10 ? 24 : 12;

  const defaultRationale = `${professional.name} (${professional.studioName}) is ${distanceKm} km away in ${professional.location.area}, charges ₹${professional.dailyLaborRateINR ?? 950}/day direct labor with 0% commission, and matches your ${brief.title.toLowerCase()} specs.`;

  const primaryMaterial =
    fair?.carcassLabel || brief.materials[0]?.specification || "18mm BWR plywood";
  const defaultMaterialNote = `Materials at direct depot rate (${primaryMaterial}) + ₹${professional.dailyLaborRateINR ?? 950}/day labor · ₹${discount.toLocaleString("en-IN")} launch discount applied.`;

  const defaultMessage = `Ready to visit for measurements and confirm raw-material quantities before starting. You pay direct for wood & hardware.`;

  return {
    id: `quote-${professional.id}-${Date.now().toString(36)}-${index}`,
    projectId,
    professionalId: professional.id,
    professionalSnapshot: {
      name: professional.name,
      studioName: professional.studioName,
      isIndependent: professional.isIndependent ?? true,
      source: professional.source ?? "seeded",
      dailyLaborRateINR: professional.dailyLaborRateINR,
      rating: professional.rating,
      reviewCount: professional.reviewCount,
      location: professional.location,
      earliestStartDays: professional.earliestStartDays,
      availabilityStatus: professional.availabilityStatus,
      responseTimeHrs: professional.responseTimeHrs,
      yearsExperience: professional.yearsExperience,
      badge: professional.badge,
    },
    matchScore,
    distanceKm,
    factors,
    matchRationale: params.rationale || defaultRationale,
    totalPrice,
    breakdown: { materials, labor, installation },
    timelineDays,
    warrantyMonths,
    materialNote: params.materialNote || defaultMaterialNote,
    message: params.message || defaultMessage,
    status: "proposed",
  };
}
