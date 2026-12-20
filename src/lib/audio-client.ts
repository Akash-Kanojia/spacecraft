"use client";

/**
 * Lightweight browser audio client for:
 * 1. Gemini Transcribe Live 1 (gemini-transcribe-live-1) — real-time SMART dictation
 * 2. Gemini 4 Live (gemini-4-live) — bidirectional hands-free voice walkthrough
 *
 * Uses constrained ephemeral auth tokens minted server-side (/api/live/token)
 * so GEMINI_API_KEY is never exposed in the browser.
 */

const LIVE_WS_ENDPOINT =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained";

function float32ToPcm16Base64(float32: Float32Array, inputRate: number, targetRate = 16000): string {
  let samples = float32;
  if (inputRate !== targetRate) {
    const ratio = inputRate / targetRate;
    const newLength = Math.floor(float32.length / ratio);
    samples = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      samples[i] = float32[Math.floor(i * ratio)] ?? 0;
    }
  }
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64Pcm24ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(Math.floor(bytes.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}

export interface LiveSessionController {
  stop: () => void;
  sendText?: (text: string) => void;
}

async function openMicStream(onChunk: (base64Pcm: string) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  const ctx = new AudioContext({ sampleRate: 16000 });
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);

  processor.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    onChunk(float32ToPcm16Base64(input, ctx.sampleRate, 16000));
  };

  source.connect(processor);
  processor.connect(ctx.destination);

  return () => {
    processor.disconnect();
    source.disconnect();
    stream.getTracks().forEach((track) => track.stop());
    ctx.close().catch(() => {});
  };
}

export async function startTranscribeLiveSession(params: {
  token: string;
  model: string;
  customVocabulary: string[];
  onInterim: (text: string) => void;
  onFinal: (fullTranscript: string) => void;
  onStatus: (status: "connecting" | "listening" | "closed" | "error", detail?: string) => void;
}): Promise<LiveSessionController> {
  params.onStatus("connecting");
  const ws = new WebSocket(`${LIVE_WS_ENDPOINT}?access_token=${encodeURIComponent(params.token)}`);
  let cleanupMic: (() => void) | null = null;
  let closed = false;

  const stop = () => {
    if (closed) return;
    closed = true;
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      }
    } catch {
      // Ignore send errors on close
    }
    cleanupMic?.();
    setTimeout(() => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close(1000, "User stopped dictation");
      }
    }, 250);
    params.onStatus("closed");
  };

  ws.onopen = async () => {
    ws.send(
      JSON.stringify({
        setup: {
          model: `models/${params.model}`,
          generationConfig: {
            responseModalities: ["TEXT"],
            speechConfig: { voiceConfig: {} },
          },
          inputAudioTranscription: {
            mode: "SMART",
            customVocabulary: params.customVocabulary,
          },
        },
      })
    );

    try {
      cleanupMic = await openMicStream((chunkBase64) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              realtimeInput: {
                audio: { data: chunkBase64, mimeType: "audio/pcm;rate=16000" },
              },
            })
          );
        }
      });
      params.onStatus("listening");
    } catch (err) {
      params.onStatus("error", err instanceof Error ? err.message : "Microphone access denied");
      stop();
    }
  };

  ws.onmessage = async (event) => {
    try {
      const text = typeof event.data === "string" ? event.data : await event.data.text();
      const msg = JSON.parse(text);
      const sc = msg?.serverContent;
      if (!sc) return;
      if (sc.interimInputTranscription) {
        params.onInterim(sc.interimInputTranscription.text ?? "");
      }
      if (sc.inputTranscription) {
        // Per gemini-transcribe-live-1 docs: replace cumulative buffer, do not append
        params.onFinal(sc.inputTranscription.text ?? "");
        params.onInterim("");
      }
    } catch {
      // Ignore non-JSON keepalives
    }
  };

  ws.onerror = () => {
    params.onStatus("error", "Live transcription connection error");
  };

  ws.onclose = (ev) => {
    cleanupMic?.();
    if (!closed) {
      closed = true;
      params.onStatus("closed", ev.reason || undefined);
    }
  };

  return { stop };
}

export async function startVoiceWalkthroughSession(params: {
  token: string;
  model: string;
  systemInstruction: string;
  onUserTranscript: (text: string) => void;
  onAssistantTranscript: (text: string) => void;
  onStatus: (status: "connecting" | "live" | "speaking" | "closed" | "error", detail?: string) => void;
}): Promise<LiveSessionController> {
  params.onStatus("connecting");
  const ws = new WebSocket(`${LIVE_WS_ENDPOINT}?access_token=${encodeURIComponent(params.token)}`);
  const playCtx = new AudioContext({ sampleRate: 24000 });
  let nextPlayTime = playCtx.currentTime;
  const activeSources = new Set<AudioBufferSourceNode>();
  let cleanupMic: (() => void) | null = null;
  let closed = false;

  const clearAudioQueue = () => {
    for (const src of activeSources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    activeSources.clear();
    nextPlayTime = playCtx.currentTime;
  };

  const enqueuePcm24 = (base64: string) => {
    const float32 = base64Pcm24ToFloat32(base64);
    const buffer = playCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    const source = playCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(playCtx.destination);
    const startAt = Math.max(playCtx.currentTime, nextPlayTime);
    source.start(startAt);
    nextPlayTime = startAt + buffer.duration;
    activeSources.add(source);
    source.onended = () => {
      activeSources.delete(source);
      if (activeSources.size === 0 && !closed) params.onStatus("live");
    };
    params.onStatus("speaking");
  };

  const stop = () => {
    if (closed) return;
    closed = true;
    clearAudioQueue();
    cleanupMic?.();
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close(1000, "User ended voice walkthrough");
    }
    playCtx.close().catch(() => {});
    params.onStatus("closed");
  };

  ws.onopen = async () => {
    ws.send(
      JSON.stringify({
        setup: {
          model: `models/${params.model}`,
          generationConfig: {
            responseModalities: ["AUDIO"],
            thinkingConfig: { thinkingLevel: "MINIMAL" },
          },
          systemInstruction: {
            parts: [{ text: params.systemInstruction }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      })
    );

    try {
      await playCtx.resume();
      cleanupMic = await openMicStream((chunkBase64) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              realtimeInput: {
                audio: { data: chunkBase64, mimeType: "audio/pcm;rate=16000" },
              },
            })
          );
        }
      });
      params.onStatus("live");
    } catch (err) {
      params.onStatus("error", err instanceof Error ? err.message : "Microphone access denied");
      stop();
    }
  };

  ws.onmessage = async (event) => {
    try {
      const text = typeof event.data === "string" ? event.data : await event.data.text();
      const msg = JSON.parse(text);
      const sc = msg?.serverContent;
      if (!sc) return;
      if (sc.interrupted) {
        clearAudioQueue();
      }
      if (sc.inputTranscription?.text) {
        params.onUserTranscript(sc.inputTranscription.text);
      }
      if (sc.outputTranscription?.text) {
        params.onAssistantTranscript(sc.outputTranscription.text);
      }
      const parts = sc.modelTurn?.parts ?? [];
      for (const part of parts) {
        if (part?.inlineData?.data && String(part.inlineData.mimeType ?? "").includes("audio/pcm")) {
          enqueuePcm24(part.inlineData.data);
        }
      }
    } catch {
      // Ignore malformed frame
    }
  };

  ws.onerror = () => {
    params.onStatus("error", "Live voice connection error");
  };

  ws.onclose = (ev) => {
    clearAudioQueue();
    cleanupMic?.();
    if (!closed) {
      closed = true;
      params.onStatus("closed", ev.reason || undefined);
    }
  };

  return {
    stop,
    sendText: (message: string) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ realtimeInput: { text: message } }));
      }
    },
  };
}
