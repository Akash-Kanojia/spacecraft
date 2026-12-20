import type { FairCostBreakdown, ProjectBrief } from "./types";

/**
 * Transparent Bengaluru local-carpentry raw material & labor rate card (INR ₹).
 * Reflects direct timber-depot pricing + independent local carpenter wages
 * plus Spacecraft's 0% commission & subsidized First-Build Launch Discount
 * (15% off labor & install, capped at ₹5,000) — carpenters still earn 100%.
 */
export const BENGALURU_MATERIAL_RATES = {
  carcass: {
    mdf: { label: "18mm MDF Board", ratePerSqFt: 58 },
    commercial_ply: { label: "18mm Commercial BWR Plywood", ratePerSqFt: 78 },
    hdhmr: { label: "18mm HDHMR Moisture-Resistant Board", ratePerSqFt: 90 },
    bwp: { label: "18mm BWP Marine Plywood", ratePerSqFt: 108 },
  },
  finish: {
    laminate: { label: "Matte / Textured Laminate (1mm)", ratePerSqFt: 40 },
    acrylic: { label: "Acrylic Gloss Laminate", ratePerSqFt: 105 },
    veneer: { label: "Natural Wood Veneer + Polish", ratePerSqFt: 115 },
    pu: { label: "Satin PU Painted Finish", ratePerSqFt: 155 },
    solid_wood: { label: "Solid Pine / Rubberwood Trim", ratePerSqFt: 195 },
  },
  defaultDailyLaborRateINR: 950,
  defaultHelperDailyRateINR: 600,
  launchDiscountPct: 0.15,
  launchDiscountCapINR: 5000,
} as const;

type CarcassKey = keyof typeof BENGALURU_MATERIAL_RATES.carcass;
type FinishKey = keyof typeof BENGALURU_MATERIAL_RATES.finish;

function detectCarcass(specText: string): CarcassKey {
  const s = specText.toLowerCase();
  if (s.includes("bwp") || s.includes("marine")) return "bwp";
  if (s.includes("hdhmr")) return "hdhmr";
  if (s.includes("mdf")) return "mdf";
  return "commercial_ply";
}

function detectFinish(specText: string): FinishKey {
  const s = specText.toLowerCase();
  if (s.includes("pu") || s.includes("duco") || s.includes("lacquer")) return "pu";
  if (s.includes("veneer")) return "veneer";
  if (s.includes("acrylic")) return "acrylic";
  if (s.includes("solid wood") || s.includes("solid oak") || s.includes("teak")) return "solid_wood";
  return "laminate";
}

function detectFurnitureKind(brief: Pick<ProjectBrief, "title" | "features">): {
  kind: string;
  boardMultiplier: number;
  hardwareBase: number;
  laborDaysBase: number;
  installBase: number;
  showroomMarkup: number;
} {
  const text = `${brief.title} ${brief.features.join(" ")}`.toLowerCase();
  if (text.includes("shelf") || text.includes("shelves") || text.includes("ledge")) {
    return {
      kind: "shelving",
      boardMultiplier: 1.0,
      hardwareBase: 500,
      laborDaysBase: 1,
      installBase: 500,
      showroomMarkup: 2.0,
    };
  }
  if (text.includes("desk") || text.includes("study") || text.includes("table")) {
    return {
      kind: "desk",
      boardMultiplier: 1.25,
      hardwareBase: 1100,
      laborDaysBase: 2,
      installBase: 800,
      showroomMarkup: 1.9,
    };
  }
  if (text.includes("tv") || text.includes("console") || text.includes("media") || text.includes("sideboard")) {
    return {
      kind: "console",
      boardMultiplier: 1.45,
      hardwareBase: 1600,
      laborDaysBase: 2.5,
      installBase: 1100,
      showroomMarkup: 1.85,
    };
  }
  if (text.includes("wardrobe") || text.includes("closet") || text.includes("almirah") || text.includes("cupboard")) {
    return {
      kind: "wardrobe",
      boardMultiplier: 2.05,
      hardwareBase: 3200,
      laborDaysBase: 5,
      installBase: 1800,
      showroomMarkup: 1.85,
    };
  }
  return {
    kind: "custom_unit",
    boardMultiplier: 1.5,
    hardwareBase: 1600,
    laborDaysBase: 2.5,
    installBase: 1000,
    showroomMarkup: 1.85,
  };
}

function round500(n: number): number {
  return Math.max(500, Math.round(n / 500) * 500);
}

function round100(n: number): number {
  return Math.max(0, Math.round(n / 100) * 100);
}

export function calculateFairCost(
  brief: Pick<ProjectBrief, "title" | "features" | "dimensions" | "materials" | "complexity">
): FairCostBreakdown {
  const widthFt = Math.max(1.5, brief.dimensions.widthCm / 30.48);
  const heightFt = Math.max(0.8, brief.dimensions.heightCm / 30.48);
  const frontAreaSqFt = Math.max(4, Math.min(85, Number((widthFt * heightFt).toFixed(1))));

  const allMaterialText = brief.materials
    .map((m) => `${m.component} ${m.specification} ${m.finish}`)
    .join(" ");

  const carcassKey = detectCarcass(allMaterialText);
  const finishKey = detectFinish(allMaterialText);
  const carcass = BENGALURU_MATERIAL_RATES.carcass[carcassKey];
  const finish = BENGALURU_MATERIAL_RATES.finish[finishKey];
  const kindInfo = detectFurnitureKind(brief);

  const boardSqFt = Number((frontAreaSqFt * kindInfo.boardMultiplier).toFixed(1));
  const boardCost = Math.round(boardSqFt * carcass.ratePerSqFt);
  const finishCost = Math.round(frontAreaSqFt * 1.15 * finish.ratePerSqFt);

  const complexityFactor =
    brief.complexity === "custom_complex" ? 1.18 : brief.complexity === "moderate" ? 1.0 : 0.88;

  const hardwareCost = Math.round(
    (kindInfo.hardwareBase + frontAreaSqFt * 35) * complexityFactor
  );
  const consumablesCost = Math.round(250 + frontAreaSqFt * 18);

  const rawMaterialsBase = boardCost + finishCost + hardwareCost + consumablesCost;
  const materialsMin = round500(rawMaterialsBase * 0.9);
  const materialsMax = round500(rawMaterialsBase * 1.06);

  const laborDays = Math.max(
    1,
    Math.round((kindInfo.laborDaysBase + frontAreaSqFt / 28) * complexityFactor)
  );
  const dailyCrewCost =
    BENGALURU_MATERIAL_RATES.defaultDailyLaborRateINR +
    (frontAreaSqFt > 24 ? BENGALURU_MATERIAL_RATES.defaultHelperDailyRateINR : 0);
  const laborBase = laborDays * dailyCrewCost;
  const laborMin = round500(laborBase * 0.9);
  const laborMax = round500(laborBase * 1.08);

  const installMin = round500(kindInfo.installBase * 0.85);
  const installMax = round500(kindInfo.installBase * 1.15);

  const subtotalMin = materialsMin + laborMin + installMin;
  const subtotalMax = materialsMax + laborMax + installMax;

  const avgLaborAndInstall = (laborMin + laborMax) / 2 + (installMin + installMax) / 2;
  const launchDiscountINR = Math.min(
    BENGALURU_MATERIAL_RATES.launchDiscountCapINR,
    Math.max(500, round100(avgLaborAndInstall * BENGALURU_MATERIAL_RATES.launchDiscountPct))
  );

  const totalMin = Math.max(1500, subtotalMin - launchDiscountINR);
  const totalMax = Math.max(totalMin + 1000, subtotalMax - launchDiscountINR);

  const midFair = Math.round((totalMin + totalMax) / 2);
  const showroomBenchmark = round500(((subtotalMin + subtotalMax) / 2) * kindInfo.showroomMarkup);

  return {
    frontAreaSqFt,
    boardSqFt,
    carcassLabel: carcass.label,
    carcassRatePerSqFt: carcass.ratePerSqFt,
    finishLabel: finish.label,
    finishRatePerSqFt: finish.ratePerSqFt,
    hardwareAllowanceINR: hardwareCost,
    consumablesAllowanceINR: consumablesCost,
    estimatedLaborDays: laborDays,
    dailyCrewRateINR: dailyCrewCost,
    materialsMin,
    materialsMax,
    laborMin,
    laborMax,
    installMin,
    installMax,
    subtotalMin,
    subtotalMax,
    launchDiscountINR,
    launchDiscountLabel: "First-Build Launch Offer (15% off labor & install, 0% platform fee)",
    platformFeeINR: 0,
    totalMin,
    totalMax,
    showroomBenchmarkINR: showroomBenchmark,
    estimatedSavingsINR: Math.max(0, showroomBenchmark - midFair),
    assumptions: [
      `Direct timber-depot rate: ${carcass.label} @ ₹${carcass.ratePerSqFt}/sq ft (${boardSqFt} sq ft)`,
      `Surface finish: ${finish.label} @ ₹${finish.ratePerSqFt}/sq ft`,
      `Independent local carpenter wage: ₹${dailyCrewCost}/day × ${laborDays} day${laborDays === 1 ? "" : "s"}`,
      `0% Spacecraft platform fee + ₹${launchDiscountINR.toLocaleString("en-IN")} First-Build Launch Discount (subsidized — carpenter keeps 100% of wage)`,
    ],
  };
}
