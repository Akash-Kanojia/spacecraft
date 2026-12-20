"use client";

import { useEffect, useRef, useState } from "react";
import {
  Send,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Wand2,
  Loader2,
  ShieldCheck,
  Radio,
} from "lucide-react";
import {
  startTranscribeLiveSession,
  startVoiceWalkthroughSession,
  type LiveSessionController,
} from "@/lib/audio-client";
import { formatLabel, formatRangeINR } from "@/lib/format";
import type { ChatMessage, DesignOption, Project } from "@/lib/types";

interface DesignChatPanelProps {
  project: Project;
  onProjectUpdate: (project: Project) => void;
  onVisualizeOption: (option: DesignOption) => void;
  isSendingInitial: boolean;
  onSendMessage: (text: string, source?: "text" | "transcribe_live" | "voice_live") => Promise<void>;
  isBusy: boolean;
}

export function DesignChatPanel({
  project,
  onVisualizeOption,
  isSendingInitial,
  onSendMessage,
  isBusy,
}: DesignChatPanelProps) {
  const [input, setInput] = useState("");
  const [interimCaption, setInterimCaption] = useState("");
  const [dictationState, setDictationState] = useState<
    "idle" | "connecting" | "listening"
  >("idle");
  const [liveVoiceState, setLiveVoiceState] = useState<
    "idle" | "connecting" | "live" | "speaking"
  >("idle");
  const [liveTranscriptLog, setLiveTranscriptLog] = useState<
    Array<{ role: "user" | "assistant"; text: string }>
  >([]);
  const [audioError, setAudioError] = useState<string | null>(null);

  const dictationRef = useRef<LiveSessionController | null>(null);
  const voiceRef = useRef<LiveSessionController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [project.messages.length, isSendingInitial, isBusy]);

  useEffect(() => {
    return () => {
      dictationRef.current?.stop();
      voiceRef.current?.stop();
    };
  }, []);

  const latestAssistantMsg: ChatMessage | undefined = [...project.messages]
    .reverse()
    .find((m) => m.role === "assistant");

  const roomObservations = latestAssistantMsg?.roomObservations ?? [];
  const quickReplies = latestAssistantMsg?.quickReplies ?? [];

  const triage = project.decisions.upload_triage;
  const validProb =
    typeof triage?.answers.is_valid_room_photo?.value === "number"
      ? triage.answers.is_valid_room_photo.value
      : null;
  const tradeChoice =
    typeof triage?.answers.service_category?.value === "string"
      ? triage.answers.service_category.value
      : project.serviceCategory;
  const tradeConf = triage?.answers.service_category?.confidence ?? null;
  const lightingScore =
    typeof triage?.answers.lighting_quality?.value === "number"
      ? triage.answers.lighting_quality.value
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isBusy) return;
    if (dictationState === "listening") {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setDictationState("idle");
      setInterimCaption("");
    }
    setInput("");
    await onSendMessage(text, "text");
  };

  const toggleDictation = async () => {
    setAudioError(null);
    if (dictationState !== "idle") {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setDictationState("idle");
      setInterimCaption("");
      return;
    }

    if (liveVoiceState !== "idle") {
      voiceRef.current?.stop();
      voiceRef.current = null;
      setLiveVoiceState("idle");
    }

    try {
      setDictationState("connecting");
      const res = await fetch("/api/live/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "transcribe" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start live transcription");

      const controller = await startTranscribeLiveSession({
        token: data.token,
        model: data.model,
        customVocabulary: data.customVocabulary ?? [],
        onInterim: (text) => setInterimCaption(text),
        onFinal: (fullTranscript) => {
          setInput(fullTranscript);
        },
        onStatus: (status, detail) => {
          if (status === "listening") setDictationState("listening");
          if (status === "closed") {
            setDictationState("idle");
            setInterimCaption("");
          }
          if (status === "error") {
            setAudioError(detail || "Live transcription error");
            setDictationState("idle");
            setInterimCaption("");
          }
        },
      });
      dictationRef.current = controller;
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : "Unable to start Live Transcribe 1"
      );
      setDictationState("idle");
    }
  };

  const toggleVoiceWalkthrough = async () => {
    setAudioError(null);
    if (liveVoiceState !== "idle") {
      voiceRef.current?.stop();
      voiceRef.current = null;
      setLiveVoiceState("idle");
      // Optionally summarize voice notes into text design chat
      const userNotes = liveTranscriptLog
        .filter((item) => item.role === "user")
        .map((item) => item.text)
        .join(" ")
        .trim();
      if (userNotes) {
        setLiveTranscriptLog([]);
        await onSendMessage(
          `From my live voice walkthrough: ${userNotes}. Please update the design options accordingly.`,
          "voice_live"
        );
      }
      return;
    }

    if (dictationState !== "idle") {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setDictationState("idle");
      setInterimCaption("");
    }

    try {
      setLiveVoiceState("connecting");
      setLiveTranscriptLog([]);
      const projectContext = `Project: ${project.title}. Location: ${project.location.area}, ${project.location.city}. Initial goal: ${project.initialPrompt}. Room observations: ${roomObservations.join("; ")}.`;
      const res = await fetch("/api/live/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "voice_walkthrough", projectContext }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start Gemini 4 Live");

      const controller = await startVoiceWalkthroughSession({
        token: data.token,
        model: data.model,
        systemInstruction: data.systemInstruction,
        onUserTranscript: (text) => {
          setLiveTranscriptLog((prev) => [...prev.slice(-11), { role: "user", text }]);
        },
        onAssistantTranscript: (text) => {
          setLiveTranscriptLog((prev) => [...prev.slice(-11), { role: "assistant", text }]);
        },
        onStatus: (status, detail) => {
          if (status === "live") setLiveVoiceState("live");
          if (status === "speaking") setLiveVoiceState("speaking");
          if (status === "closed") setLiveVoiceState("idle");
          if (status === "error") {
            setAudioError(detail || "Gemini 4 Live session error");
            setLiveVoiceState("idle");
          }
        },
      });
      voiceRef.current = controller;
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : "Unable to start Gemini 4 Live"
      );
      setLiveVoiceState("idle");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Room Photo + Decision Gate Triage + Observations */}
      <div className="space-y-4 lg:col-span-4">
        <div className="overflow-hidden rounded-2xl border border-[#E6DFD5] bg-white shadow-sm">
          <div className="relative aspect-[4/3] w-full bg-[#F3EFE8]">
            <img
              src={project.roomPhotoUrl}
              alt={project.title}
              className="h-full w-full object-cover"
            />
            <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              {project.location.area}, {project.location.city}
            </span>
          </div>

          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F1B18]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#4A6B5B]" />
                Decisions API Triage
              </span>
              <span className="rounded-full bg-[#F3EFE8] px-2 py-0.5 text-[10px] font-medium text-[#5E554D]">
                gemini-decision-2 · 0 out tokens
              </span>
            </div>

            {triage ? (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div
                  className={`rounded-xl border p-2.5 ${
                    validProb !== null && validProb < 0.55
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-[#E6DFD5] bg-[#FAF8F5]"
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-wide text-[#8A7F75]">
                    Room Photo
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 font-semibold">
                    {validProb !== null && validProb < 0.55 ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#4A6B5B]" />
                    )}
                    {validProb !== null ? `${Math.round(validProb * 100)}% valid` : "Verified"}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-2.5">
                  <div className="text-[10px] uppercase tracking-wide text-[#8A7F75]">
                    Auto-Routed Trade
                  </div>
                  <div className="mt-0.5 font-semibold text-[#B4653A]">
                    {formatLabel(tradeChoice)}
                    {tradeConf ? ` · ${Math.round(tradeConf * 100)}%` : ""}
                  </div>
                </div>

                {lightingScore !== null && (
                  <div className="col-span-2 flex items-center justify-between rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-2">
                    <span className="text-[#5E554D]">Lighting & Angle Score</span>
                    <span className="font-semibold text-[#1F1B18]">
                      {lightingScore.toFixed(1)} / 3.0
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#8A7F75]">
                Auto-routed to <strong className="text-[#1F1B18]">{formatLabel(tradeChoice)}</strong>. Add `GEMINI_API_KEY` for live Decisions API scoring.
              </p>
            )}
          </div>
        </div>

        {/* Room Observations */}
        {roomObservations.length > 0 && (
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4 shadow-sm">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#1F1B18]">
              <Eye className="h-3.5 w-3.5 text-[#B4653A]" />
              What Gemini Spotted in Your Space
            </div>
            <ul className="space-y-1.5">
              {roomObservations.map((obs, idx) => (
                <li
                  key={idx}
                  className="rounded-lg bg-[#FAF8F5] px-2.5 py-1.5 text-xs text-[#5E554D]"
                >
                  {obs}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Voice Walkthrough Card */}
        <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F1B18]">
                <Radio className="h-3.5 w-3.5 text-[#B4653A]" />
                Gemini 4 Live Walkthrough
              </div>
              <p className="mt-0.5 text-[11px] text-[#5E554D]">
                Talk hands-free about finishes, widths, and budget while looking at your room.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleVoiceWalkthrough}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                liveVoiceState !== "idle"
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "bg-[#1F1B18] text-white hover:bg-[#B4653A]"
              }`}
            >
              {liveVoiceState === "connecting" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : liveVoiceState !== "idle" ? (
                <PhoneOff className="h-3.5 w-3.5" />
              ) : (
                <PhoneCall className="h-3.5 w-3.5" />
              )}
              {liveVoiceState === "idle"
                ? "Talk Live"
                : liveVoiceState === "connecting"
                  ? "Connecting..."
                  : liveVoiceState === "speaking"
                    ? "Speaking · End"
                    : "Listening · End"}
            </button>
          </div>

          {liveVoiceState !== "idle" && (
            <div className="mt-3 space-y-1.5 rounded-xl bg-[#FAF8F5] p-3 text-xs">
              <div className="flex items-center gap-2 font-medium text-[#B4653A]">
                <span className="h-2 w-2 rounded-full bg-[#B4653A] animate-pulse-soft" />
                {liveVoiceState === "speaking"
                  ? "Spacecraft Live is speaking (speak anytime to interrupt)"
                  : "Listening via 16 kHz WebSocket ephemeral token..."}
              </div>
              {liveTranscriptLog.map((line, i) => (
                <div key={i} className="text-[11px] text-[#5E554D]">
                  <strong className="text-[#1F1B18]">
                    {line.role === "user" ? "You:" : "Spacecraft:"}
                  </strong>{" "}
                  {line.text}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Conversational Designer + Design Option Cards */}
      <div className="flex flex-col rounded-2xl border border-[#E6DFD5] bg-white shadow-sm lg:col-span-8">
        <div className="flex items-center justify-between border-b border-[#E6DFD5] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#B4653A]" />
            <h2 className="text-sm font-semibold text-[#1F1B18]">
              Spacecraft Design Studio
            </h2>
          </div>
          <span className="rounded-full bg-[#F3EFE8] px-2.5 py-1 text-[11px] font-medium text-[#5E554D]">
            gemini-4-hydrogen · Multi-turn
          </span>
        </div>

        {/* Message List */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 max-h-[600px]">
          {project.messages.length === 0 && isSendingInitial && (
            <div className="flex items-center gap-3 rounded-2xl bg-[#FAF8F5] p-4 text-sm text-[#5E554D]">
              <Loader2 className="h-4 w-4 animate-spin text-[#B4653A]" />
              Analyzing your space photo, lighting, outlets, and drafting tailored concepts in INR...
            </div>
          )}

          {project.messages.map((msg) => (
            <div key={msg.id} className="space-y-3">
              <div
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-[#1F1B18] text-[#FAF8F5]"
                      : "border border-[#E6DFD5] bg-[#FAF8F5] text-[#1F1B18]"
                  }`}
                >
                  {msg.source && msg.source !== "text" && (
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#C49A6C]">
                      {msg.source === "transcribe_live"
                        ? "Live Transcribe 1"
                        : "Gemini 4 Live Walkthrough"}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>

              {/* Design Option Cards */}
              {msg.designOptions && msg.designOptions.length > 0 && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
                  {msg.designOptions.map((option) => {
                    const isSelected = project.selectedOptionId === option.id;
                    return (
                      <div
                        key={option.id}
                        className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                          isSelected
                            ? "border-[#B4653A] bg-[#B4653A]/5 shadow-sm"
                            : "border-[#E6DFD5] bg-white hover:border-[#C49A6C]"
                        }`}
                      >
                        <div className="space-y-2">
                          <span className="inline-block rounded-full bg-[#F3EFE8] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#5E554D]">
                            {option.styleTag}
                          </span>
                          <h4 className="text-sm font-semibold text-[#1F1B18]">
                            {option.title}
                          </h4>
                          <p className="text-xs leading-relaxed text-[#5E554D]">
                            {option.summary}
                          </p>
                          <div className="flex flex-wrap gap-1 pt-1">
                            {option.suggestedMaterials.slice(0, 3).map((mat, i) => (
                              <span
                                key={i}
                                className="rounded-md border border-[#E6DFD5] bg-[#FAF8F5] px-1.5 py-0.5 text-[10px] text-[#5E554D]"
                              >
                                {mat}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="mt-4 space-y-2.5 border-t border-[#E6DFD5] pt-3">
                          <div className="text-xs font-semibold text-[#1F1B18]">
                            {formatRangeINR(
                              option.estimatedBudgetRange.min,
                              option.estimatedBudgetRange.max
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onVisualizeOption(option)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#B4653A] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#944E29]"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                            Visualize in My Room
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {isBusy && !isSendingInitial && (
            <div className="flex items-center gap-2 text-xs text-[#5E554D]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B4653A]" />
              Refining design concepts...
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Quick Reply Chips */}
        {quickReplies.length > 0 && !isBusy && (
          <div className="flex flex-wrap gap-2 border-t border-[#E6DFD5]/70 px-5 pt-3">
            {quickReplies.map((qr, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onSendMessage(qr, "text")}
                className="rounded-full border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-1 text-xs font-medium text-[#5E554D] transition hover:border-[#B4653A] hover:text-[#B4653A]"
              >
                {qr}
              </button>
            ))}
          </div>
        )}

        {/* Audio error notice */}
        {audioError && (
          <div className="mx-5 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {audioError}
          </div>
        )}

        {/* Interim live caption banner */}
        {(dictationState !== "idle" || interimCaption) && (
          <div className="mx-5 mt-3 flex items-center gap-2 rounded-xl border border-[#B4653A]/30 bg-[#B4653A]/5 px-3 py-2 text-xs text-[#1F1B18]">
            <span className="h-2 w-2 rounded-full bg-[#B4653A] animate-pulse-soft" />
            <span className="font-semibold text-[#B4653A]">
              {dictationState === "connecting"
                ? "Connecting Live Transcribe 1..."
                : "Live Transcribe 1 (SMART):"}
            </span>
            <span className="italic text-[#5E554D]">
              {interimCaption || "Speak carpentry terms like walnut, fluted panel, BWP plywood..."}
            </span>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="p-4">
          <div className="flex items-center gap-2 rounded-2xl border border-[#E6DFD5] bg-[#FAF8F5] p-2 focus-within:border-[#B4653A]">
            <button
              type="button"
              onClick={toggleDictation}
              title="Dictate with Gemini Transcribe Live 1 (SMART)"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                dictationState !== "idle"
                  ? "bg-red-600 text-white"
                  : "bg-white text-[#5E554D] border border-[#E6DFD5] hover:text-[#B4653A]"
              }`}
            >
              {dictationState === "connecting" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : dictationState !== "idle" ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Refine dimensions, wood finish, storage, or budget in ₹..."
              className="w-full bg-transparent px-2 text-sm text-[#1F1B18] placeholder:text-[#8A7F75] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!input.trim() || isBusy}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#1F1B18] px-4 text-xs font-semibold text-white transition hover:bg-[#B4653A] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
