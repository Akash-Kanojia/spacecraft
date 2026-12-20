"use client";

import { useEffect, useState } from "react";
import {
  Printer,
  CheckSquare,
  Square,
  Zap,
  Scale,
  ShieldCheck,
  Loader2,
  BookOpen,
  Ruler,
  Clock,
  Layers,
  Wrench,
} from "lucide-react";
import { formatINR, formatLabel, formatRangeINR } from "@/lib/format";
import type { MatchMode, Project, ResearchReport } from "@/lib/types";

interface ProjectBriefViewProps {
  project: Project;
  isMatching: boolean;
  onRunMatch: (mode: MatchMode) => Promise<void>;
  onProjectUpdate: (project: Project) => void;
}

function SimpleMarkdownBlock({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-2 text-xs leading-relaxed text-[#5E554D]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={i} className="pt-2 text-xs font-semibold text-[#1F1B18]">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={i} className="pt-2 text-sm font-semibold text-[#1F1B18]">
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (trimmed.startsWith("# ")) {
          return (
            <h2 key={i} className="pt-1 text-base font-semibold text-[#1F1B18]">
              {trimmed.slice(2)}
            </h2>
          );
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={i} className="flex gap-2 pl-2">
              <span className="text-[#B4653A]">•</span>
              <span>{trimmed.slice(2).replace(/\*\*/g, "")}</span>
            </div>
          );
        }
        return <p key={i}>{trimmed.replace(/\*\*/g, "")}</p>;
      })}
    </div>
  );
}

export function ProjectBriefView({
  project,
  isMatching,
  onRunMatch,
  onProjectUpdate,
}: ProjectBriefViewProps) {
  const brief = project.brief;
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [researchBusy, setResearchBusy] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);
  const research: ResearchReport | undefined = project.researchReport;

  // Poll Deep Research Agent in background if running
  useEffect(() => {
    if (research?.status !== "in_progress") return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/research?projectId=${encodeURIComponent(project.id)}`);
        const data = await res.json();
        if (data.researchReport && data.researchReport.status !== "in_progress") {
          onProjectUpdate({ ...project, researchReport: data.researchReport });
        }
      } catch {
        // Keep polling gracefully
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [research?.status, project, onProjectUpdate]);

  if (!brief) {
    return (
      <div className="rounded-2xl border border-[#E6DFD5] bg-white p-10 text-center">
        <p className="text-sm font-medium text-[#1F1B18]">
          No project brief generated yet.
        </p>
        <p className="mt-1 text-xs text-[#5E554D]">
          Complete your design preview and click “Approve Design & Generate Brief”.
        </p>
      </div>
    );
  }

  const readiness = project.decisions.brief_readiness;
  const readyProb =
    typeof readiness?.answers.brief_ready_for_quote?.value === "number"
      ? readiness.answers.brief_ready_for_quote.value
      : null;
  const recMode =
    typeof readiness?.answers.recommended_match_mode?.value === "string"
      ? readiness.answers.recommended_match_mode.value
      : "compare_quotes";
  const recConf = readiness?.answers.recommended_match_mode?.confidence ?? null;

  const matMid = (brief.costEstimate.materialsMin + brief.costEstimate.materialsMax) / 2;
  const labMid = (brief.costEstimate.laborMin + brief.costEstimate.laborMax) / 2;
  const instMid = (brief.costEstimate.installMin + brief.costEstimate.installMax) / 2;
  const barTotal = Math.max(1, matMid + labMid + instMid);
  const midTotal = Math.max(
    1,
    (brief.costEstimate.totalMin + brief.costEstimate.totalMax) / 2
  );
  const matPct = Math.round((matMid / barTotal) * 100);
  const labPct = Math.round((labMid / barTotal) * 100);
  const instPct = Math.max(0, 100 - matPct - labPct);

  const startDeepResearch = async () => {
    setResearchBusy(true);
    setResearchError(null);
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start research agent");
      if (data.project) onProjectUpdate(data.project);
    } catch (err) {
      setResearchError(
        err instanceof Error ? err.message : "Failed to start Deep Research"
      );
    } finally {
      setResearchBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Decisions API Smart Routing Banner */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6DFD5] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4A6B5B]/10 px-3 py-1 font-semibold text-[#4A6B5B]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Decisions API Routing
          </span>
          {readyProb !== null && (
            <span className="text-[#5E554D]">
              Quote readiness:{" "}
              <strong className="text-[#1F1B18]">{Math.round(readyProb * 100)}%</strong>
            </span>
          )}
          <span className="text-[#5E554D]">
            Complexity:{" "}
            <strong className="text-[#1F1B18]">
              {formatLabel(brief.complexity)}
            </strong>
          </span>
          <span className="rounded-full bg-[#B4653A]/10 px-2.5 py-0.5 font-semibold text-[#B4653A]">
            Recommended: {recMode === "quick_match" ? "Quick Match" : "Compare Quotes"}
            {recConf ? ` (${Math.round(recConf * 100)}%)` : ""}
          </span>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-[#1F1B18] hover:bg-[#F3EFE8]"
        >
          <Printer className="h-3.5 w-3.5" />
          Print / Save PDF
        </button>
      </div>

      {/* Main Architectural Spec Sheet */}
      <div className="print-full rounded-2xl border border-[#E6DFD5] bg-white p-6 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6DFD5] pb-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#1F1B18] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                {formatLabel(brief.serviceCategory)}
              </span>
              <span className="text-xs text-[#5E554D]">
                {brief.roomType} · {project.location.area}, {project.location.city}
              </span>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-[#1F1B18]">
              {brief.title}
            </h2>
          </div>

          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-[#8A7F75]">
              Spacecraft Direct Estimate (After Launch Offer)
            </div>
            <div className="flex items-baseline justify-end gap-2">
              {brief.fairRateCard?.showroomBenchmarkINR ? (
                <span className="text-xs text-[#8A7F75] line-through">
                  {formatINR(brief.fairRateCard.showroomBenchmarkINR)}
                </span>
              ) : null}
              <span className="text-xl font-bold text-[#B4653A]">
                {formatRangeINR(brief.costEstimate.totalMin, brief.costEstimate.totalMax)}
              </span>
            </div>
            {brief.fairRateCard?.estimatedSavingsINR ? (
              <div className="mt-0.5 text-[11px] font-semibold text-[#4A6B5B]">
                Est. savings ~{formatINR(brief.fairRateCard.estimatedSavingsINR)} vs showroom · 0% fee
              </div>
            ) : null}
          </div>
        </div>

        {/* Visual Snapshot + Key Metrics */}
        <div className="grid gap-6 md:grid-cols-12">
          {project.latestPreviewUrl && (
            <div className="md:col-span-5">
              <img
                src={project.latestPreviewUrl}
                alt="Approved design preview"
                className="aspect-[4/3] w-full rounded-xl border border-[#E6DFD5] object-cover"
              />
            </div>
          )}

          <div className={`${project.latestPreviewUrl ? "md:col-span-7" : "md:col-span-12"} space-y-4`}>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#5E554D]">
                  <Ruler className="h-3.5 w-3.5 text-[#B4653A]" />
                  Dimensions (cm)
                </div>
                <div className="mt-1 text-sm font-semibold text-[#1F1B18]">
                  {brief.dimensions.widthCm}W × {brief.dimensions.heightCm}H × {brief.dimensions.depthCm}D
                </div>
              </div>
              <div className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#5E554D]">
                  <Clock className="h-3.5 w-3.5 text-[#B4653A]" />
                  Build Timeline
                </div>
                <div className="mt-1 text-sm font-semibold text-[#1F1B18]">
                  {brief.estimatedTimelineDays.min}–{brief.estimatedTimelineDays.max} days
                </div>
              </div>
              <div className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#5E554D]">
                  <Layers className="h-3.5 w-3.5 text-[#B4653A]" />
                  Complexity
                </div>
                <div className="mt-1 text-sm font-semibold text-[#1F1B18]">
                  {formatLabel(brief.complexity)}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF8F5] px-3.5 py-2.5 text-xs text-[#5E554D]">
              <strong className="text-[#1F1B18]">Clearance Notes:</strong>{" "}
              {brief.dimensions.clearanceNotes}
            </div>

            {/* Cost Breakdown Stacked Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#1F1B18]">
                <span>Indicative Cost Breakdown</span>
                <span className="text-[#5E554D] font-normal">
                  Midpoint split
                </span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#F3EFE8]">
                <div style={{ width: `${matPct}%` }} className="bg-[#1F1B18]" />
                <div style={{ width: `${labPct}%` }} className="bg-[#B4653A]" />
                <div style={{ width: `${instPct}%` }} className="bg-[#C49A6C]" />
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="inline-block h-2 w-2 rounded-full bg-[#1F1B18] mr-1.5" />
                  <span className="text-[#5E554D]">Materials ({matPct}%)</span>
                  <div className="font-semibold text-[#1F1B18]">
                    {formatRangeINR(brief.costEstimate.materialsMin, brief.costEstimate.materialsMax)}
                  </div>
                </div>
                <div>
                  <span className="inline-block h-2 w-2 rounded-full bg-[#B4653A] mr-1.5" />
                  <span className="text-[#5E554D]">Labor ({labPct}%)</span>
                  <div className="font-semibold text-[#1F1B18]">
                    {formatRangeINR(brief.costEstimate.laborMin, brief.costEstimate.laborMax)}
                  </div>
                </div>
                <div>
                  <span className="inline-block h-2 w-2 rounded-full bg-[#C49A6C] mr-1.5" />
                  <span className="text-[#5E554D]">Install ({instPct}%)</span>
                  <div className="font-semibold text-[#1F1B18]">
                    {formatRangeINR(brief.costEstimate.installMin, brief.costEstimate.installMax)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Materials Table */}
        <div>
          <h3 className="mb-2.5 text-sm font-semibold text-[#1F1B18]">
            Proposed Materials & Hardware Specification
          </h3>
          <div className="overflow-x-auto rounded-xl border border-[#E6DFD5]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[#5E554D]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Component</th>
                  <th className="px-4 py-2.5 font-semibold">Specification</th>
                  <th className="px-4 py-2.5 font-semibold">Finish</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DFD5]">
                {brief.materials.map((m, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 font-medium text-[#1F1B18]">
                      {m.component}
                    </td>
                    <td className="px-4 py-2.5 text-[#5E554D]">{m.specification}</td>
                    <td className="px-4 py-2.5 text-[#5E554D]">{m.finish}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Direct-to-Carpenter Fair Raw-Material Rate Card */}
        {brief.fairRateCard && (
          <div className="rounded-xl border border-[#4A6B5B]/30 bg-[#4A6B5B]/6 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#1F1B18]">
                Direct-to-Carpenter Raw Material Rate Card (0% Commission)
              </div>
              <span className="rounded-full bg-[#4A6B5B] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                −{formatINR(brief.fairRateCard.launchDiscountINR)} Launch Discount Applied
              </span>
            </div>
            <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg bg-white/85 px-3 py-2">
                <div className="text-[10px] text-[#8A7F75]">Carcass Board (Depot)</div>
                <div className="font-semibold text-[#1F1B18]">
                  ₹{brief.fairRateCard.carcassRatePerSqFt}/sq ft × {brief.fairRateCard.boardSqFt} sq ft
                </div>
              </div>
              <div className="rounded-lg bg-white/85 px-3 py-2">
                <div className="text-[10px] text-[#8A7F75]">Surface Finish</div>
                <div className="font-semibold text-[#1F1B18]">
                  ₹{brief.fairRateCard.finishRatePerSqFt}/sq ft
                </div>
              </div>
              <div className="rounded-lg bg-white/85 px-3 py-2">
                <div className="text-[10px] text-[#8A7F75]">Local Carpenter Labor</div>
                <div className="font-semibold text-[#1F1B18]">
                  ₹{brief.fairRateCard.dailyCrewRateINR}/day × {brief.fairRateCard.estimatedLaborDays}d
                </div>
              </div>
              <div className="rounded-lg bg-white/85 px-3 py-2">
                <div className="text-[10px] text-[#8A7F75]">First-Build Launch Offer</div>
                <div className="font-semibold text-[#4A6B5B]">
                  −{formatINR(brief.fairRateCard.launchDiscountINR)} (subsidized)
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[#5E554D]">
              Spacecraft subsidizes the launch discount so local carpenters still earn 100% of their daily wage. Order is only booked once the carpenter accepts this rate.
            </p>
          </div>
        )}

        {/* Build Notes + Site Verification */}
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-4 space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[#1F1B18]">
              <Wrench className="h-3.5 w-3.5 text-[#B4653A]" />
              Build Notes for Carpenter
            </h4>
            <ul className="space-y-1.5 text-xs text-[#5E554D]">
              {brief.buildNotesForPro.map((note, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-[#B4653A]">•</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-4 space-y-2">
            <h4 className="text-xs font-semibold text-[#1F1B18]">
              Site Measurements to Verify
            </h4>
            <ul className="space-y-1.5 text-xs text-[#5E554D]">
              {brief.openMeasurementsToVerify.map((item, i) => {
                const checked = Boolean(checkedItems[i]);
                return (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() =>
                        setCheckedItems((prev) => ({ ...prev, [i]: !prev[i] }))
                      }
                      className="flex w-full items-start gap-2 text-left"
                    >
                      {checked ? (
                        <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4A6B5B]" />
                      ) : (
                        <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A7F75]" />
                      )}
                      <span className={checked ? "line-through text-[#8A7F75]" : ""}>
                        {item}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Assumptions disclaimer */}
        {brief.costEstimate.assumptions.length > 0 && (
          <p className="text-[11px] text-[#8A7F75]">
            <strong>Assumptions:</strong> {brief.costEstimate.assumptions.join(" · ")} Final quotes are confirmed after on-site laser measurement. Average midpoint target:{" "}
            {formatINR(midTotal)}.
          </p>
        )}
      </div>

      {/* Dual Matching CTA */}
      <div className="no-print grid gap-4 md:grid-cols-2">
        <button
          type="button"
          disabled={isMatching}
          onClick={() => onRunMatch("quick")}
          className={`flex flex-col items-start rounded-2xl border p-5 text-left transition ${
            recMode === "quick_match"
              ? "border-[#B4653A] bg-[#B4653A]/5 ring-2 ring-[#B4653A]/15"
              : "border-[#E6DFD5] bg-white hover:border-[#B4653A]"
          } disabled:opacity-55`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#1F1B18] text-white">
              <Zap className="h-4 w-4" />
            </span>
            {recMode === "quick_match" && (
              <span className="rounded-full bg-[#B4653A] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                AI Recommended
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-[#1F1B18]">
            Quick Match
          </h3>
          <p className="mt-1 text-xs text-[#5E554D]">
            Instantly pair with the top-scoring available carpenter near {project.location.area} who can start fastest.
          </p>
        </button>

        <button
          type="button"
          disabled={isMatching}
          onClick={() => onRunMatch("compare")}
          className={`flex flex-col items-start rounded-2xl border p-5 text-left transition ${
            recMode !== "quick_match"
              ? "border-[#B4653A] bg-[#B4653A]/5 ring-2 ring-[#B4653A]/15"
              : "border-[#E6DFD5] bg-white hover:border-[#B4653A]"
          } disabled:opacity-55`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#B4653A] text-white">
              <Scale className="h-4 w-4" />
            </span>
            {recMode !== "quick_match" && (
              <span className="rounded-full bg-[#B4653A] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                AI Recommended
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-[#1F1B18]">
            Compare Quotes
          </h3>
          <p className="mt-1 text-xs text-[#5E554D]">
            Review side-by-side proposals, pricing breakdowns, timelines, and warranties from 4 vetted Bengaluru studios.
          </p>
        </button>
      </div>

      {/* Optional Non-Blocking Stretch: Google Deep Research Agent */}
      <div className="no-print rounded-2xl border border-[#E6DFD5] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F1B18]">
              <BookOpen className="h-4 w-4 text-[#B4653A]" />
              Local Material Cost & Buyer&apos;s Guide
              <span className="rounded-full bg-[#F3EFE8] px-2 py-0.5 text-[10px] font-medium text-[#5E554D]">
                Optional · Deep Research Agent
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#5E554D]">
              Runs asynchronously in the background via <code className="text-[11px]">deep-research-preview-04-2026</code> while you compare quotes.
            </p>
          </div>

          {(!research || research.status === "failed") && (
            <button
              type="button"
              disabled={researchBusy}
              onClick={startDeepResearch}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F1B18]/15 bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#1F1B18] hover:border-[#B4653A] hover:text-[#B4653A]"
            >
              {researchBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Research Material Costs
            </button>
          )}
        </div>

        {researchError && (
          <p className="mt-3 text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2">
            {researchError}
          </p>
        )}

        {research?.status === "in_progress" && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FAF8F5] px-3.5 py-3 text-xs text-[#5E554D]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B4653A]" />
            Deep Research Agent is analyzing Bengaluru timber, plywood, and finish prices in the background. You can proceed to matching now!
          </div>
        )}

        {research?.status === "completed" && research.markdown && (
          <div className="mt-4 max-h-96 overflow-y-auto rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-4">
            <SimpleMarkdownBlock text={research.markdown} />
          </div>
        )}
      </div>
    </div>
  );
}
