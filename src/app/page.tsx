"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  UploadCloud,
  MapPin,
  ArrowRight,
  Sparkles,
  Loader2,
  Camera,
  Wand2,
  Hammer,
  CheckCircle2,
  FolderOpen,
  Mic,
  MicOff,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import {
  startTranscribeLiveSession,
  type LiveSessionController,
} from "@/lib/audio-client";
import { ensureAnonymousSession } from "@/lib/firebase-client";
import { compressImageFile } from "@/lib/format";
import { BENGALURU_AREAS, SAMPLE_ROOMS } from "@/lib/prompts";
import type { Project } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [ownerUid, setOwnerUid] = useState<string>("guest-anonymous");
  const [selectedArea, setSelectedArea] = useState<string>(BENGALURU_AREAS[0].area);
  const [prompt, setPrompt] = useState<string>("");
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [uploadedMime, setUploadedMime] = useState<string>("image/jpeg");
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [dictationState, setDictationState] = useState<
    "idle" | "connecting" | "listening"
  >("idle");
  const [interimCaption, setInterimCaption] = useState<string>("");
  const [audioError, setAudioError] = useState<string | null>(null);

  const dictationRef = useRef<LiveSessionController | null>(null);
  const basePromptRef = useRef<string>("");

  useEffect(() => {
    ensureAnonymousSession()
      .then((session) => {
        setOwnerUid(session.uid);
        return fetch(`/api/projects?ownerUid=${encodeURIComponent(session.uid)}`);
      })
      .then((res) => (res.ok ? res.json() : { projects: [] }))
      .then((data) => {
        if (Array.isArray(data.projects)) {
          setRecentProjects(data.projects.slice(0, 4));
        }
      })
      .catch(() => {});
  }, []);

  const handleFile = async (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please upload a JPG, PNG, or WebP photo of your space.");
      return;
    }
    try {
      const compressed = await compressImageFile(file, 1280, 0.86);
      setUploadedPreview(compressed.dataUrl);
      setUploadedMime(compressed.mimeType);
    } catch {
      setError("Could not process that image. Please try another photo.");
    }
  };

  useEffect(() => {
    return () => {
      dictationRef.current?.stop();
    };
  }, []);

  const stopDictation = () => {
    dictationRef.current?.stop();
    dictationRef.current = null;
    setDictationState("idle");
    setInterimCaption("");
  };

  const toggleDictation = async () => {
    setAudioError(null);
    if (dictationState !== "idle") {
      stopDictation();
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setAudioError("Microphone access is not supported in this browser.");
      return;
    }

    try {
      setDictationState("connecting");
      basePromptRef.current = prompt.trim();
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
          const prefix = basePromptRef.current;
          const clean = fullTranscript.trim();
          setPrompt(prefix ? (clean ? `${prefix} ${clean}` : prefix) : clean);
        },
        onStatus: (status, detail) => {
          if (status === "listening") setDictationState("listening");
          if (status === "closed") {
            dictationRef.current = null;
            setDictationState("idle");
            setInterimCaption("");
          }
          if (status === "error") {
            dictationRef.current = null;
            setAudioError(detail || "Live transcription error");
            setDictationState("idle");
            setInterimCaption("");
          }
        },
      });
      dictationRef.current = controller;
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : "Unable to start Google Live Transcribe 1"
      );
      setDictationState("idle");
    }
  };

  const createProject = async (opts: { sampleId?: string }) => {
    if (dictationState !== "idle") {
      stopDictation();
    }
    setError(null);
    setIsSubmitting(opts.sampleId || "upload");
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerUid,
          area: selectedArea,
          sampleId: opts.sampleId,
          imageDataUrl: opts.sampleId ? undefined : uploadedPreview,
          mimeType: opts.sampleId ? undefined : uploadedMime,
          initialPrompt: opts.sampleId
            ? SAMPLE_ROOMS.find((s) => s.id === opts.sampleId)?.defaultPrompt
            : prompt.trim() ||
              "Design custom wooden furniture tailored to this space with realistic Bengaluru INR pricing.",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create project");
      router.push(`/projects/${data.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start project");
      setIsSubmitting(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5]">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6">
        {/* Hero */}
        <section className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DFD5] bg-white px-3.5 py-1 text-xs font-medium text-[#5E554D] shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#B4653A]" />
            <span>
              Gemini 4 · Nano Banana 3 · Decisions API · Live Transcribe 1 · Maps
            </span>
          </div>

          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-[#1F1B18] sm:text-5xl">
            Your vision. Local talent.{" "}
            <span className="text-[#B4653A]">Limitless possibilities.</span>
          </h1>

          <p className="mt-4 text-base leading-relaxed text-[#5E554D]">
            Upload a photo of your room and describe the custom furniture you imagine.
            Spacecraft renders photorealistic previews right inside your space, generates a carpenter-ready project brief in INR, and matches you with vetted local carpenters in Bengaluru.
          </p>

          {/* 3-Step Value Strip */}
          <div className="mt-7 grid gap-3 sm:grid-cols-3 text-left">
            {[
              { icon: Camera, title: "1. Upload Space", desc: "Photo + text or Live Voice walkthrough" },
              { icon: Wand2, title: "2. Design & Preview", desc: "Nano Banana 3 in-room renders + visual QC" },
              { icon: Hammer, title: "3. Match & Build", desc: "Quick Match or Compare 4 local quotes" },
            ].map((item, i) => (
              <div
                key={i}
                className="flex items-start gap-3 rounded-2xl border border-[#E6DFD5] bg-white p-3.5"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3EFE8] text-[#B4653A]">
                  <item.icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#1F1B18]">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-[#5E554D]">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Upload Workspace */}
        <section className="mx-auto mt-10 max-w-4xl rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-sm sm:p-8">
          <div className="grid gap-6 md:grid-cols-12">
            {/* Dropzone */}
            <div className="md:col-span-6">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`relative flex aspect-[4/3] w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition ${
                  isDragging
                    ? "border-[#B4653A] bg-[#B4653A]/5"
                    : "border-[#D8CFC3] bg-[#FAF8F5] hover:border-[#B4653A]"
                }`}
              >
                {uploadedPreview ? (
                  <>
                    <img
                      src={uploadedPreview}
                      alt="Uploaded space"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-3 py-1 text-[11px] font-medium text-white">
                      Click to change photo
                    </span>
                  </>
                ) : (
                  <div className="p-6 text-center">
                    <UploadCloud className="mx-auto h-9 w-9 text-[#B4653A]" />
                    <p className="mt-3 text-sm font-semibold text-[#1F1B18]">
                      Upload a photo of your room
                    </p>
                    <p className="mt-1 text-xs text-[#5E554D]">
                      Drag & drop or click · Auto-optimized for Gemini
                    </p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                  }}
                />
              </div>
            </div>

            {/* Request Details */}
            <div className="flex flex-col justify-between gap-4 md:col-span-6">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#1F1B18]">
                    <MapPin className="h-3.5 w-3.5 text-[#B4653A]" />
                    Bengaluru Neighborhood
                  </label>
                  <select
                    value={selectedArea}
                    onChange={(e) => setSelectedArea(e.target.value)}
                    className="w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-2.5 text-sm text-[#1F1B18] focus:border-[#B4653A] focus:outline-none"
                  >
                    {BENGALURU_AREAS.map((loc) => (
                      <option key={loc.area} value={loc.area}>
                        {loc.area === "Devanahalli"
                          ? "Devanahalli (Test: No Local Pros → Maps Fallback)"
                          : `${loc.area}, Bengaluru`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="spacecraft-prompt-input"
                      className="text-xs font-semibold text-[#1F1B18]"
                    >
                      Describe what you want built
                    </label>
                    <button
                      type="button"
                      onClick={toggleDictation}
                      disabled={isSubmitting !== null}
                      aria-label={
                        dictationState !== "idle"
                          ? "Stop voice dictation"
                          : "Speak your furniture idea using Google Live Transcribe 1"
                      }
                      title="Speak using Google Live Transcribe 1 (SMART)"
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-45 ${
                        dictationState !== "idle"
                          ? "bg-red-600 text-white shadow-xs hover:bg-red-700"
                          : "border border-[#E6DFD5] bg-[#FAF8F5] text-[#5E554D] hover:border-[#B4653A] hover:text-[#B4653A]"
                      }`}
                    >
                      {dictationState === "connecting" ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Connecting...
                        </>
                      ) : dictationState === "listening" ? (
                        <>
                          <MicOff className="h-3 w-3" />
                          Stop Listening
                        </>
                      ) : (
                        <>
                          <Mic className="h-3 w-3 text-[#B4653A]" />
                          Speak
                        </>
                      )}
                    </button>
                  </div>

                  <textarea
                    id="spacecraft-prompt-input"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    rows={4}
                    placeholder="e.g., Floor-to-ceiling white oak wardrobe with soft-close drawers, slim luggage loft, and brass handles. Budget around ₹95,000. (Or click Speak to dictate)"
                    className={`w-full rounded-xl border bg-[#FAF8F5] p-3 text-sm text-[#1F1B18] placeholder:text-[#8A7F75] focus:outline-none ${
                      dictationState === "listening"
                        ? "border-[#B4653A] ring-2 ring-[#B4653A]/15"
                        : "border-[#E6DFD5] focus:border-[#B4653A]"
                    }`}
                  />

                  {(dictationState !== "idle" || interimCaption) && (
                    <div className="mt-2 flex items-center gap-2 rounded-xl border border-[#B4653A]/30 bg-[#B4653A]/5 px-3 py-2 text-xs text-[#1F1B18]">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#B4653A] animate-pulse-soft" />
                      <span className="shrink-0 font-semibold text-[#B4653A]">
                        {dictationState === "connecting"
                          ? "Connecting Live Transcribe 1..."
                          : "Google Live Transcribe 1:"}
                      </span>
                      <span className="truncate italic text-[#5E554D]">
                        {interimCaption || "Listening... speak dimensions, wood finish, or budget"}
                      </span>
                    </div>
                  )}

                  {audioError && (
                    <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      {audioError}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                {error && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  disabled={!uploadedPreview || isSubmitting !== null}
                  onClick={() => createProject({})}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#B4653A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#944E29] disabled:opacity-45"
                >
                  {isSubmitting === "upload" ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Triaging & Opening Studio...
                    </>
                  ) : (
                    <>
                      Start Designing with AI
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* One-Click Demo Sample Spaces */}
        <section className="mx-auto mt-12 max-w-6xl">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#1F1B18]">
                Or try a sample Bengaluru apartment space
              </h2>
              <p className="text-xs text-[#5E554D]">
                One click launches the full Gemini design, Nano Banana 3 preview, brief, and carpenter matching studio.
              </p>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {SAMPLE_ROOMS.map((room) => (
              <div
                key={room.id}
                className="group overflow-hidden rounded-2xl border border-[#E6DFD5] bg-white shadow-sm transition hover:border-[#B4653A]"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-[#F3EFE8]">
                  <img
                    src={room.imageUrl}
                    alt={room.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-sm">
                    {room.widthHint}
                  </span>
                </div>
                <div className="p-4 space-y-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1F1B18]">
                      {room.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5E554D]">
                      {room.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting !== null}
                    onClick={() => createProject({ sampleId: room.id })}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1F1B18] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#B4653A] disabled:opacity-50"
                  >
                    {isSubmitting === room.id ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Opening Studio...
                      </>
                    ) : (
                      <>
                        Try This Space
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Recent Projects */}
        {recentProjects.length > 0 && (
          <section className="mx-auto mt-12 max-w-6xl">
            <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-[#1F1B18]">
              <FolderOpen className="h-4 w-4 text-[#B4653A]" />
              Your Recent Projects
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {recentProjects.map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-[#E6DFD5] bg-white p-3 transition hover:border-[#B4653A]"
                >
                  <img
                    src={p.latestPreviewUrl || p.roomPhotoUrl}
                    alt={p.title}
                    className="h-14 w-16 rounded-xl object-cover bg-[#F3EFE8]"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#1F1B18]">
                      {p.title}
                    </div>
                    <div className="text-[11px] capitalize text-[#5E554D]">
                      {p.status} · {p.location.area}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Local Carpenter Onboarding Callout */}
        <section className="mx-auto mt-10 max-w-4xl rounded-2xl border border-[#E6DFD5] bg-white p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[#1F1B18]">
              Are you a local carpenter? Earn 100% of your wage with 0% commission.
            </div>
            <p className="text-xs text-[#5E554D]">
              Register in 30 seconds like a driver on Uber and receive pre-designed local jobs with transparent depot material estimates.
            </p>
          </div>
          <Link
            href="/carpenter"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F1B18] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#B4653A]"
          >
            Join as Local Carpenter
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>

        {/* Future Vision Marketplace Strip */}
        <section className="mx-auto mt-14 max-w-4xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#8A7F75]">
            Marketplace Vision — Trade-Agnostic Platform
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F1B18] px-3.5 py-1.5 text-xs font-semibold text-white">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#C49A6C]" />
              Carpentry · Live
            </span>
            {["Modular Cabinetry", "Lighting & Electrical", "Flooring", "Painting & Limewash"].map(
              (cat) => (
                <span
                  key={cat}
                  className="rounded-full border border-[#E6DFD5] bg-white px-3.5 py-1.5 text-xs font-medium text-[#8A7F75]"
                >
                  {cat} · Coming Soon
                </span>
              )
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
