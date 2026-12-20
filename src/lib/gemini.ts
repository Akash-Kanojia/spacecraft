import { GoogleGenAI } from "@google/genai";

export const MODELS = {
  assistant: "gemini-4-hydrogen",
  image: "gemini-nano-banana-3",
  decision: "gemini-decision-2",
  transcribeLive: "gemini-transcribe-live-1",
  live: "gemini-4-live",
  deepResearch: "deep-research-preview-04-2026",
} as const;

let cachedClient: GoogleGenAI | null = null;

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to .env.local or Google Secret Manager."
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        apiVersion: "v1beta",
        timeout: 300_000,
      },
    });
  }
  return cachedClient;
}

export function parseJsonFromText<T>(raw: string | null | undefined): T {
  if (!raw) {
    throw new Error("Empty model response");
  }
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate) as T;
}

export function extractDataUrl(dataUrlOrBase64: string, fallbackMime = "image/jpeg"): {
  base64: string;
  mimeType: string;
} {
  const match = dataUrlOrBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: fallbackMime, base64: dataUrlOrBase64 };
}
