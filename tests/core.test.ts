import assert from "node:assert/strict";
import test from "node:test";
import {
  haversineDistanceKm,
  rankProfessionals,
  buildQuoteProposal,
  DEFAULT_MATCH_RADIUS_KM,
} from "../src/lib/matching.ts";
import { calculateFairCost } from "../src/lib/pricing.ts";
import { SEED_PROFESSIONALS } from "../src/lib/seed-professionals.ts";
import {
  AssistantResponseSchema,
  ProjectBriefSchema,
} from "../src/lib/schemas.ts";
import type { Professional, ProjectBrief, UserLocation } from "../src/lib/types.ts";

const wardrobeBase: ProjectBrief = {
  title: "Floor-to-Ceiling White Oak Laminate Wardrobe with Loft",
  serviceCategory: "carpentry",
  roomType: "Master Bedroom",
  dimensions: {
    widthCm: 210,
    heightCm: 245,
    depthCm: 58,
    clearanceNotes: "Leave 6 cm filler strip on left switchboard side.",
  },
  materials: [
    {
      component: "Carcass",
      specification: "18mm Commercial BWR plywood",
      finish: "Off-white inner laminate",
    },
    {
      component: "Shutters",
      specification: "18mm HDHMR with white oak matte laminate",
      finish: "Matte laminate",
    },
  ],
  features: ["Soft-close drawers", "Upper luggage loft"],
  complexity: "moderate",
  estimatedTimelineDays: { min: 10, max: 14 },
  costEstimate: {
    currency: "INR",
    materialsMin: 20000,
    materialsMax: 24000,
    laborMin: 10000,
    laborMax: 12000,
    installMin: 1500,
    installMax: 2000,
    totalMin: 29000,
    totalMax: 36000,
    assumptions: [],
  },
  buildNotesForPro: ["Check wall plumb before cutting loft panels"],
  openMeasurementsToVerify: ["Exact niche width top/mid/bottom"],
};

const indiranagar: UserLocation = {
  area: "Indiranagar",
  city: "Bengaluru",
  lat: 12.9784,
  lng: 77.6408,
};

const devanahalli: UserLocation = {
  area: "Devanahalli",
  city: "Bengaluru",
  lat: 13.2473,
  lng: 77.7138,
};

test("haversineDistanceKm returns 0 for identical coordinates and realistic Bengaluru distance", () => {
  assert.equal(haversineDistanceKm(indiranagar, indiranagar), 0);
  const koramangala = { lat: 12.9352, lng: 77.6245 };
  const dist = haversineDistanceKm(indiranagar, koramangala);
  assert.ok(dist > 4 && dist < 7, `Expected ~5 km, got ${dist}`);
});

test("calculateFairCost produces affordable local-carpenter pricing + launch discount", () => {
  const shelf = calculateFairCost({
    title: "Simple Floating Wall Shelf",
    features: ["Hidden brackets"],
    dimensions: { widthCm: 120, heightCm: 30, depthCm: 25, clearanceNotes: "" },
    materials: [{ component: "Board", specification: "18mm MDF", finish: "Matte laminate" }],
    complexity: "simple",
  });
  assert.ok(shelf.totalMax <= 8500, `Expected affordable shelf, got ${shelf.totalMax}`);
  assert.ok(shelf.launchDiscountINR >= 500);
  assert.ok(shelf.showroomBenchmarkINR > shelf.totalMax);
  assert.equal(shelf.platformFeeINR, 0);

  const wardrobe = calculateFairCost(wardrobeBase);
  assert.ok(wardrobe.totalMax <= 58000, `Expected fair wardrobe price, got ${wardrobe.totalMax}`);
  assert.equal(wardrobe.totalMin, Math.max(1500, wardrobe.subtotalMin - wardrobe.launchDiscountINR));
  assert.equal(wardrobe.totalMax, Math.max(wardrobe.totalMin + 1000, wardrobe.subtotalMax - wardrobe.launchDiscountINR));
});

test("rankProfessionals enforces 15 km radius (Devanahalli returns 0 local pros)", () => {
  const noneNearby = rankProfessionals(
    wardrobeBase,
    SEED_PROFESSIONALS,
    devanahalli,
    "compare",
    DEFAULT_MATCH_RADIUS_KM
  );
  assert.equal(noneNearby.length, 0);

  const localHits = rankProfessionals(
    wardrobeBase,
    SEED_PROFESSIONALS,
    indiranagar,
    "quick",
    DEFAULT_MATCH_RADIUS_KM
  );
  assert.ok(localHits.length > 0);
  assert.ok(localHits[0].distanceKm <= DEFAULT_MATCH_RADIUS_KM);
  assert.notEqual(localHits[0].professional.availabilityStatus, "waitlist");
});

test("self-registered local carpenter receives visibility boost over equivalent seeded pro", () => {
  const baseSeeded = SEED_PROFESSIONALS[0];
  const regPro: Professional = {
    ...baseSeeded,
    id: "pro-reg-test",
    name: "Ramesh Yadav",
    source: "registered",
  };
  const ranked = rankProfessionals(wardrobeBase, [baseSeeded, regPro], indiranagar, "quick");
  assert.equal(ranked[0].professional.id, "pro-reg-test");
});

test("buildQuoteProposal matches breakdown minus launch discount", () => {
  const fair = calculateFairCost(wardrobeBase);
  const briefWithFair = { ...wardrobeBase, fairRateCard: fair };
  const ranked = rankProfessionals(briefWithFair, SEED_PROFESSIONALS, indiranagar, "compare");
  const quotes = ranked.slice(0, 4).map((r, i) =>
    buildQuoteProposal({
      projectId: "sc-test",
      brief: briefWithFair,
      ranked: r,
      index: i,
    })
  );
  assert.equal(quotes.length, 4);
  for (const q of quotes) {
    assert.equal(
      q.totalPrice,
      Math.max(
        1500,
        q.breakdown.materials + q.breakdown.labor + q.breakdown.installation - fair.launchDiscountINR
      )
    );
    assert.equal(q.status, "proposed");
  }
});

test("Zod schemas validate compliant Assistant & Brief payloads and reject malformed ones", () => {
  const assistantOk = AssistantResponseSchema.safeParse({
    reply: "Here are two great wardrobe concepts.",
    roomObservations: ["Daylight from right window"],
    quickReplies: ["Show dark walnut option"],
    readyToVisualize: true,
    designOptions: [
      {
        id: "opt-1",
        title: "White Oak Built-in",
        summary: "Clean flush shutters with loft.",
        styleTag: "Scandinavian",
        suggestedMaterials: ["BWR Plywood", "Oak Laminate"],
        estimatedBudgetRange: { min: 34000, max: 44000, currency: "INR" },
        imagePrompt: "Floor-to-ceiling white oak wardrobe inside the alcove.",
      },
    ],
  });
  assert.equal(assistantOk.success, true);

  assert.equal(ProjectBriefSchema.safeParse(wardrobeBase).success, true);
  assert.equal(ProjectBriefSchema.safeParse({ title: "Incomplete" }).success, false);
});
