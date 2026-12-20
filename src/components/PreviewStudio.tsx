"use client";

import { useState } from "react";
import {
  Wand2,
  Paintbrush,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import { BeforeAfterSlider } from "./BeforeAfterSlider";
import { MaskCanvasModal } from "./MaskCanvasModal";
import { QUICK_TWEAK_CHIPS } from "@/lib/prompts";
import type { PreviewEntry, Project } from "@/lib/types";

interface PreviewStudioProps {
  project: Project;
  isGenerating: boolean;
  isGeneratingBrief: boolean;
  onGeneratePreview: (opts: {
    tweakInstruction?: string;
    maskImageDataUrl?: string;
    baseFromLatestPreview?: boolean;
    imageSize?: "1K" | "2K";
  }) => Promise<void>;
  onApproveAndGenerateBrief: () => Promise<void>;
}

export function PreviewStudio({
  project,
  isGenerating,
  isGeneratingBrief,
  onGeneratePreview,
  onApproveAndGenerateBrief,
}: PreviewStudioProps) {
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [tweakText, setTweakText] = useState("");
  const [imageSize, setImageSize] = useState<"1K" | "2K">("1K");
  const [showMaskModal, setShowMaskModal] = useState(false);
  const [maskDataUrl, setMaskDataUrl] = useState<string | null>(null);

  const history = project.previewHistory;
  const activePreview: PreviewEntry | undefined =
    history.find((h) => h.id === activePreviewId) ?? history[history.length - 1];

  const qc = activePreview?.qc ?? project.decisions.preview_qc;
  const archScore =
    typeof qc?.answers.preserves_room_architecture?.value === "number"
      ? qc.answers.preserves_room_architecture.value
      : null;
  const placeScore =
    typeof qc?.answers.placement_realistic?.value === "number"
      ? qc.answers.placement_realistic.value
      : null;
  const needsRefine =
    (archScore !== null && archScore < 0.65) ||
    (placeScore !== null && placeScore < 0.65);

  const handleTweak = async (instruction: string, fromLatest = true) => {
    if (!instruction.trim() || isGenerating) return;
    setTweakText("");
    await onGeneratePreview({
      tweakInstruction: instruction.trim(),
      maskImageDataUrl: maskDataUrl ?? undefined,
      baseFromLatestPreview: fromLatest && history.length > 0 && !maskDataUrl,
      imageSize,
    });
    setActivePreviewId(null);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Interactive Before/After Preview + Filmstrip */}
      <div className="space-y-4 lg:col-span-8">
        <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1F1B18]">
                In-Room Visual Preview
              </h2>
              <p className="text-xs text-[#5E554D]">
                {project.selectedOption?.title || project.title} · Drag the divider to compare
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-0.5 text-[11px]">
                {(["1K", "2K"] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setImageSize(sz)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      imageSize === sz
                        ? "bg-white text-[#1F1B18] shadow-sm"
                        : "text-[#5E554D]"
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowMaskModal(true)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  maskDataUrl
                    ? "border-[#B4653A] bg-[#B4653A]/10 text-[#B4653A]"
                    : "border-[#E6DFD5] bg-white text-[#1F1B18] hover:bg-[#F3EFE8]"
                }`}
              >
                <Paintbrush className="h-3.5 w-3.5" />
                {maskDataUrl ? "Mask Active" : "Paint Wall Mask"}
              </button>

              {maskDataUrl && (
                <button
                  type="button"
                  onClick={() => setMaskDataUrl(null)}
                  className="rounded-lg p-1.5 text-[#5E554D] hover:bg-red-50 hover:text-red-600"
                  title="Clear hard mask"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            {isGenerating ? (
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border border-[#E6DFD5] bg-[#FAF8F5] text-center p-6">
                <Loader2 className="h-8 w-8 animate-spin text-[#B4653A]" />
                <p className="mt-3 text-sm font-semibold text-[#1F1B18]">
                  Rendering with Nano Banana 3...
                </p>
                <p className="mt-1 max-w-sm text-xs text-[#5E554D]">
                  Matching camera perspective, daylight direction, floor reflections, and natural contact shadows inside your room.
                </p>
              </div>
            ) : activePreview ? (
              <BeforeAfterSlider
                beforeUrl={project.roomPhotoUrl}
                afterUrl={activePreview.url}
                beforeLabel="Original Space"
                afterLabel={`Nano Banana 3 · ${activePreview.imageSize}${
                  activePreview.masked ? " · Masked" : ""
                }`}
              />
            ) : (
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#E6DFD5] bg-[#F3EFE8]">
                <img
                  src={project.roomPhotoUrl}
                  alt="Original room"
                  className="h-full w-full object-cover opacity-80"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 p-6 text-center text-white backdrop-blur-[2px]">
                  <Sparkles className="h-7 w-7 text-[#C49A6C]" />
                  <p className="mt-2 text-base font-semibold">
                    Ready to visualize your custom piece
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-white/85">
                    Pick a Design Option from Chat or generate directly with Nano Banana 3.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onGeneratePreview({
                        maskImageDataUrl: maskDataUrl ?? undefined,
                        imageSize,
                      })
                    }
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#B4653A] px-5 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-[#944E29]"
                  >
                    <Wand2 className="h-4 w-4" />
                    Generate In-Room Preview
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Decisions API Visual QC Pills */}
          {activePreview && qc && (
            <div
              className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                needsRefine
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-[#E6DFD5] bg-[#FAF8F5] text-[#1F1B18]"
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#4A6B5B]" />
                  Visual QC
                </span>
                {archScore !== null && (
                  <span className="inline-flex items-center gap-1 text-[#5E554D]">
                    {archScore >= 0.65 ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#4A6B5B]" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    )}
                    Architecture preserved:{" "}
                    <strong className="text-[#1F1B18]">
                      {Math.round(archScore * 100)}%
                    </strong>
                  </span>
                )}
                {placeScore !== null && (
                  <span className="inline-flex items-center gap-1 text-[#5E554D]">
                    {placeScore >= 0.65 ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#4A6B5B]" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    )}
                    Realistic placement:{" "}
                    <strong className="text-[#1F1B18]">
                      {Math.round(placeScore * 100)}%
                    </strong>
                  </span>
                )}
              </div>

              {needsRefine && (
                <button
                  type="button"
                  onClick={() =>
                    handleTweak(
                      "Keep original walls, floor, curtains, and camera framing strictly intact while tightening furniture proportions and shadows.",
                      false
                    )
                  }
                  className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                >
                  Refine Placement
                </button>
              )}
            </div>
          )}

          {/* Filmstrip of Variations */}
          {history.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8A7F75]">
                Preview History ({history.length})
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {history.map((item, idx) => {
                  const isCurrent = item.id === activePreview?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActivePreviewId(item.id)}
                      className={`group shrink-0 overflow-hidden rounded-xl border text-left transition ${
                        isCurrent
                          ? "border-[#B4653A] ring-2 ring-[#B4653A]/20"
                          : "border-[#E6DFD5] hover:border-[#C49A6C]"
                      }`}
                    >
                      <img
                        src={item.url}
                        alt={`Variation ${idx + 1}`}
                        className="h-16 w-24 object-cover"
                      />
                      <div className="w-24 truncate bg-white px-2 py-1 text-[10px] font-medium text-[#5E554D]">
                        v{idx + 1} · {item.tweakLabel || "Concept"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Quick Tweaks + Approve CTA */}
      <div className="space-y-4 lg:col-span-4">
        <div className="rounded-2xl border border-[#E6DFD5] bg-white p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#1F1B18]">
              Refine Your Concept
            </h3>
            <p className="mt-0.5 text-xs text-[#5E554D]">
              One-click edits powered by Nano Banana 3 conversational editing.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_TWEAK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isGenerating}
                onClick={() => handleTweak(chip)}
                className="rounded-full border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-[#1F1B18] transition hover:border-[#B4653A] hover:text-[#B4653A] disabled:opacity-45"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="space-y-2 border-t border-[#E6DFD5] pt-4">
            <label className="text-xs font-medium text-[#5E554D]">
              Custom visual tweak
            </label>
            <textarea
              value={tweakText}
              onChange={(e) => setTweakText(e.target.value)}
              rows={3}
              placeholder="e.g., Add two open display niches on the right side with warm brass profiles..."
              className="w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-3 text-xs text-[#1F1B18] placeholder:text-[#8A7F75] focus:border-[#B4653A] focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!tweakText.trim() || isGenerating}
                onClick={() => handleTweak(tweakText, true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1F1B18] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#B4653A] disabled:opacity-40"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Apply Tweak
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() =>
                  onGeneratePreview({
                    maskImageDataUrl: maskDataUrl ?? undefined,
                    baseFromLatestPreview: false,
                    imageSize,
                  })
                }
                className="rounded-xl border border-[#E6DFD5] bg-white px-3 py-2 text-xs font-medium text-[#5E554D] hover:bg-[#F3EFE8] disabled:opacity-40"
              >
                Re-render
              </button>
            </div>
          </div>
        </div>

        {/* Primary Approval Card */}
        <div className="rounded-2xl border border-[#B4653A]/30 bg-[#FAF8F5] p-5 shadow-sm space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#B4653A]">
            Next Step
          </div>
          <h3 className="text-base font-semibold text-[#1F1B18]">
            Happy with how it looks?
          </h3>
          <p className="text-xs leading-relaxed text-[#5E554D]">
            Gemini will convert this approved concept into a carpenter-ready Project Brief with proposed cm dimensions, Indian plywood & hardware specs, and itemized INR cost estimates.
          </p>
          <button
            type="button"
            disabled={isGenerating || isGeneratingBrief}
            onClick={onApproveAndGenerateBrief}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#B4653A] px-4 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#944E29] disabled:opacity-50"
          >
            {isGeneratingBrief ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Building Project Brief...
              </>
            ) : (
              <>
                Approve Design & Generate Brief
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {showMaskModal && (
        <MaskCanvasModal
          imageUrl={project.roomPhotoUrl}
          onCancel={() => setShowMaskModal(false)}
          onApplyMask={(dataUrl) => {
            setMaskDataUrl(dataUrl);
            setShowMaskModal(false);
          }}
        />
      )}
    </div>
  );
}
