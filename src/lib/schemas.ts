import { z } from "zod";

export const ServiceCategorySchema = z.enum([
  "carpentry",
  "cabinetry",
  "flooring",
  "painting",
  "lighting",
]);

export const DesignOptionSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  styleTag: z.string(),
  suggestedMaterials: z.array(z.string()).min(1),
  estimatedBudgetRange: z.object({
    min: z.number(),
    max: z.number(),
    currency: z.string().default("INR"),
  }),
  imagePrompt: z.string(),
});

export const AssistantResponseSchema = z.object({
  reply: z.string(),
  roomObservations: z.array(z.string()).default([]),
  quickReplies: z.array(z.string()).default([]),
  readyToVisualize: z.boolean().default(false),
  designOptions: z.array(DesignOptionSchema).default([]),
});

export const ProjectBriefSchema = z.object({
  title: z.string(),
  serviceCategory: ServiceCategorySchema.default("carpentry"),
  roomType: z.string(),
  dimensions: z.object({
    widthCm: z.number(),
    heightCm: z.number(),
    depthCm: z.number(),
    clearanceNotes: z.string(),
  }),
  materials: z
    .array(
      z.object({
        component: z.string(),
        specification: z.string(),
        finish: z.string(),
      })
    )
    .min(1),
  features: z.array(z.string()).default([]),
  complexity: z.enum(["simple", "moderate", "custom_complex"]),
  estimatedTimelineDays: z.object({
    min: z.number(),
    max: z.number(),
  }),
  costEstimate: z.object({
    currency: z.string().default("INR"),
    materialsMin: z.number(),
    materialsMax: z.number(),
    laborMin: z.number(),
    laborMax: z.number(),
    installMin: z.number(),
    installMax: z.number(),
    totalMin: z.number(),
    totalMax: z.number(),
    assumptions: z.array(z.string()).default([]),
  }),
  buildNotesForPro: z.array(z.string()).default([]),
  openMeasurementsToVerify: z.array(z.string()).default([]),
});

export const MatchEnrichmentSchema = z.object({
  rationales: z.array(
    z.object({
      professionalId: z.string(),
      matchRationale: z.string(),
      materialNote: z.string(),
      message: z.string(),
    })
  ),
});

// JSON Schemas sent directly to Gemini Interactions API response_format
export const ASSISTANT_RESPONSE_JSON_SCHEMA = {
  type: "object",
  required: ["reply", "roomObservations", "quickReplies", "readyToVisualize", "designOptions"],
  properties: {
    reply: { type: "string", description: "Warm, concise assistant response (2-4 sentences)." },
    roomObservations: {
      type: "array",
      items: { type: "string" },
      description: "3-4 crisp observations spotted in the room photo (lighting, outlets, floor, clearance).",
    },
    quickReplies: {
      type: "array",
      items: { type: "string" },
      description: "2-4 short clickable reply suggestions for the homeowner.",
    },
    readyToVisualize: {
      type: "boolean",
      description: "True when enough detail exists to generate realistic room previews.",
    },
    designOptions: {
      type: "array",
      description: "2-3 distinct custom furniture concepts tailored to the uploaded room.",
      items: {
        type: "object",
        required: [
          "id",
          "title",
          "summary",
          "styleTag",
          "suggestedMaterials",
          "estimatedBudgetRange",
          "imagePrompt",
        ],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          summary: { type: "string" },
          styleTag: { type: "string" },
          suggestedMaterials: { type: "array", items: { type: "string" } },
          estimatedBudgetRange: {
            type: "object",
            required: ["min", "max", "currency"],
            properties: {
              min: { type: "number" },
              max: { type: "number" },
              currency: { type: "string" },
            },
          },
          imagePrompt: {
            type: "string",
            description:
              "Detailed photorealistic edit prompt for Nano Banana 3 describing exact placement, dimensions feel, wood/finish, hardware, and lighting inside this room photo.",
          },
        },
      },
    },
  },
};

export const PROJECT_BRIEF_JSON_SCHEMA = {
  type: "object",
  required: [
    "title",
    "serviceCategory",
    "roomType",
    "dimensions",
    "materials",
    "features",
    "complexity",
    "estimatedTimelineDays",
    "costEstimate",
    "buildNotesForPro",
    "openMeasurementsToVerify",
  ],
  properties: {
    title: { type: "string" },
    serviceCategory: {
      type: "string",
      enum: ["carpentry", "cabinetry", "flooring", "painting", "lighting"],
    },
    roomType: { type: "string" },
    dimensions: {
      type: "object",
      required: ["widthCm", "heightCm", "depthCm", "clearanceNotes"],
      properties: {
        widthCm: { type: "number" },
        heightCm: { type: "number" },
        depthCm: { type: "number" },
        clearanceNotes: { type: "string" },
      },
    },
    materials: {
      type: "array",
      items: {
        type: "object",
        required: ["component", "specification", "finish"],
        properties: {
          component: { type: "string" },
          specification: { type: "string" },
          finish: { type: "string" },
        },
      },
    },
    features: { type: "array", items: { type: "string" } },
    complexity: { type: "string", enum: ["simple", "moderate", "custom_complex"] },
    estimatedTimelineDays: {
      type: "object",
      required: ["min", "max"],
      properties: { min: { type: "number" }, max: { type: "number" } },
    },
    costEstimate: {
      type: "object",
      required: [
        "currency",
        "materialsMin",
        "materialsMax",
        "laborMin",
        "laborMax",
        "installMin",
        "installMax",
        "totalMin",
        "totalMax",
        "assumptions",
      ],
      properties: {
        currency: { type: "string" },
        materialsMin: { type: "number" },
        materialsMax: { type: "number" },
        laborMin: { type: "number" },
        laborMax: { type: "number" },
        installMin: { type: "number" },
        installMax: { type: "number" },
        totalMin: { type: "number" },
        totalMax: { type: "number" },
        assumptions: { type: "array", items: { type: "string" } },
      },
    },
    buildNotesForPro: { type: "array", items: { type: "string" } },
    openMeasurementsToVerify: { type: "array", items: { type: "string" } },
  },
};

export const MATCH_ENRICHMENT_JSON_SCHEMA = {
  type: "object",
  required: ["rationales"],
  properties: {
    rationales: {
      type: "array",
      items: {
        type: "object",
        required: ["professionalId", "matchRationale", "materialNote", "message"],
        properties: {
          professionalId: { type: "string" },
          matchRationale: { type: "string" },
          materialNote: { type: "string" },
          message: { type: "string" },
        },
      },
    },
  },
};
