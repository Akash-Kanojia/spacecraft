import { NextRequest, NextResponse } from "next/server";
import { getGeminiClient, MODELS } from "@/lib/gemini";
import { CARPENTRY_VOCABULARY, LIVE_WALKTHROUGH_SYSTEM_INSTRUCTION } from "@/lib/prompts";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode: "transcribe" | "voice_walkthrough" =
      body.mode === "voice_walkthrough" ? "voice_walkthrough" : "transcribe";
    const projectContext: string = body.projectContext || "";

    const ai = getGeminiClient();
    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    if (mode === "transcribe") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tokenResp = await (ai as any).authTokens.create({
        config: {
          uses: 1,
          expireTime,
          liveConnectConstraints: {
            model: MODELS.transcribeLive,
            config: {
              responseModalities: ["TEXT"],
              inputAudioTranscription: {
                mode: "SMART",
                customVocabulary: CARPENTRY_VOCABULARY,
              },
            },
          },
        },
      });

      return NextResponse.json({
        token: tokenResp.name,
        model: MODELS.transcribeLive,
        customVocabulary: CARPENTRY_VOCABULARY,
        expireTime,
      });
    }

    const systemInstruction = projectContext
      ? `${LIVE_WALKTHROUGH_SYSTEM_INSTRUCTION}\n\nCurrent project context:\n${projectContext}`
      : LIVE_WALKTHROUGH_SYSTEM_INSTRUCTION;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tokenResp = await (ai as any).authTokens.create({
      config: {
        uses: 1,
        expireTime,
        liveConnectConstraints: {
          model: MODELS.live,
          config: {
            responseModalities: ["AUDIO"],
            thinkingConfig: { thinkingLevel: "MINIMAL" },
            systemInstruction: {
              parts: [{ text: systemInstruction }],
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        },
      },
    });

    return NextResponse.json({
      token: tokenResp.name,
      model: MODELS.live,
      systemInstruction,
      expireTime,
    });
  } catch (err) {
    console.error("POST /api/live/token error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to mint Live API token" },
      { status: 500 }
    );
  }
}
