import { NextResponse } from "next/server";
import { hasGeminiKey, MODELS } from "@/lib/gemini";
import { isCloudFirestoreEnabled } from "@/lib/firebase-admin";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: "spacecraft",
    projectId:
      process.env.FIREBASE_PROJECT_ID ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GCLOUD_PROJECT ||
      null,
    region: process.env.GCP_REGION || process.env.CLOUD_RUN_REGION || null,
    geminiConfigured: hasGeminiKey(),
    firestoreEnabled: isCloudFirestoreEnabled(),
    models: MODELS,
  });
}
