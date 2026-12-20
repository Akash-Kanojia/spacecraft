"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Star,
  MapPin,
  Clock,
  Shield,
  CheckCircle2,
  Zap,
  Scale,
  Loader2,
  ExternalLink,
  Search,
  Printer,
  Hammer,
  BadgeCheck,
  AlertCircle,
  Send,
  UserPlus,
} from "lucide-react";
import { formatINR, formatRangeINR } from "@/lib/format";
import type { MatchMode, Project, QuoteProposal } from "@/lib/types";

interface MatchingViewProps {
  project: Project;
  isMatching: boolean;
  onRunMatch: (mode: MatchMode) => Promise<void>;
  onPitchQuote: (quoteId: string, action?: "pitch" | "confirm_counter") => Promise<void>;
  onProjectUpdate: (project: Project) => void;
}

function FactorBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px] text-[#5E554D]">
        <span>{label}</span>
        <span className="font-semibold text-[#1F1B18]">{value}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3EFE8]">
        <div
          style={{ width: `${value}%` }}
          className="h-full rounded-full bg-[#B4653A]"
        />
      </div>
    </div>
  );
}

export function MatchingView({
  project,
  isMatching,
  onRunMatch,
  onPitchQuote,
  onProjectUpdate,
}: MatchingViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [mapsBusy, setMapsBusy] = useState(false);
  const [mapsError, setMapsError] = useState<string | null>(null);

  const brief = project.brief;
  const acceptedQuote: QuoteProposal | undefined = project.quotes.find(
    (q) => q.id === project.acceptedQuoteId
  );
  const isNoLocalPros =
    project.nearbyMatchStatus === "no_local_carpenters" ||
    (!isMatching && project.quotes.length === 0 && Boolean(brief));

  // Poll project status live while waiting for a carpenter to accept / counter
  useEffect(() => {
    if (project.status !== "awaiting_carpenter") return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.project) onProjectUpdate(data.project);
      } catch {
        // Keep polling gently
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [project.id, project.status, onProjectUpdate]);

  const handleAction = async (
    quoteId: string,
    action: "pitch" | "confirm_counter" = "pitch"
  ) => {
    setBusyId(quoteId);
    try {
      await onPitchQuote(quoteId, action);
    } finally {
      setBusyId(null);
    }
  };

  const discoverMapsWorkshops = async () => {
    setMapsBusy(true);
    setMapsError(null);
    try {
      const res = await fetch("/api/discovery/maps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Google Maps discovery failed");
      onProjectUpdate({ ...project, mapsDiscovery: data.discovery });
    } catch (err) {
      setMapsError(
        err instanceof Error ? err.message : "Failed to load Google Maps listings"
      );
    } finally {
      setMapsBusy(false);
    }
  };

  const pitchedPending = project.quotes.filter(
    (q) => q.status === "pending_acceptance"
  );
  const counteredQuotes = project.quotes.filter((q) => q.status === "countered");

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6DFD5] bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-sm font-semibold text-[#1F1B18]">
            Spacecraft Local Carpenters · {project.location.area}, {project.location.city}
          </h2>
          <p className="text-xs text-[#5E554D]">
            Matched strictly against registered local artisans within 15 km — order books only after the carpenter accepts your fair rate.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={isMatching}
            onClick={() => onRunMatch("quick")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              project.matchMode === "quick"
                ? "bg-[#1F1B18] text-white"
                : "border border-[#E6DFD5] bg-[#FAF8F5] text-[#1F1B18] hover:border-[#B4653A]"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            Quick Match
          </button>
          <button
            type="button"
            disabled={isMatching}
            onClick={() => onRunMatch("compare")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              project.matchMode !== "quick"
                ? "bg-[#B4653A] text-white"
                : "border border-[#E6DFD5] bg-[#FAF8F5] text-[#1F1B18] hover:border-[#B4653A]"
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            Compare Local Pros
          </button>
        </div>
      </div>

      {/* Live Uber-style Waiting Banner */}
      {project.status === "awaiting_carpenter" && (
        <div className="rounded-2xl border border-[#B4653A]/40 bg-[#B4653A]/6 p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-[#B4653A]" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#B4653A]">
                  Awaiting Carpenter Acceptance (Live)
                </div>
                <h3 className="text-base font-semibold text-[#1F1B18]">
                  {pitchedPending.length > 0
                    ? `Pitched to ${pitchedPending.length} local carpenter${
                        pitchedPending.length === 1 ? "" : "s"
                      } — waiting for acceptance of your fair rate.`
                    : counteredQuotes.length > 0
                      ? "A carpenter sent a counter-offer! Review below to confirm."
                      : "Waiting for response..."}
                </h3>
                <p className="text-xs text-[#5E554D]">
                  Your order is <strong>not booked yet</strong>. Booking locks in only after the carpenter accepts the scope and rate.
                </p>
              </div>
            </div>

            <Link
              href="/carpenter"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F1B18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B4653A]"
            >
              <Hammer className="h-3.5 w-3.5" />
              Open Carpenter Portal to Accept →
            </Link>
          </div>
        </div>
      )}

      {/* Booking Confirmation Hero — ONLY after carpenter accepts */}
      {project.status === "booked" && acceptedQuote && (
        <div className="rounded-2xl border border-[#4A6B5B]/40 bg-[#4A6B5B]/8 p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4A6B5B] text-white">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#4A6B5B]">
                  Accepted by Carpenter · Booking Ref {project.bookingRef}
                </div>
                <h3 className="text-lg font-semibold text-[#1F1B18]">
                  {acceptedQuote.professionalSnapshot.name} accepted your job & rate!
                </h3>
                <p className="text-xs text-[#5E554D]">
                  {acceptedQuote.professionalSnapshot.studioName} ·{" "}
                  {acceptedQuote.professionalSnapshot.location.area} · Agreed estimate{" "}
                  <strong className="text-[#1F1B18]">
                    {formatINR(acceptedQuote.totalPrice)}
                  </strong>{" "}
                  (0% commission).
                </p>
                {acceptedQuote.carpenterResponseNote && (
                  <p className="mt-1 text-xs italic text-[#4A6B5B]">
                    &ldquo;{acceptedQuote.carpenterResponseNote}&rdquo;
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#4A6B5B]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#1F1B18] hover:bg-[#FAF8F5]"
            >
              <Printer className="h-3.5 w-3.5" />
              Download Brief
            </button>
          </div>
        </div>
      )}

      {/* Loading */}
      {isMatching && (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-[#E6DFD5] bg-white p-12 text-sm text-[#5E554D]">
          <Loader2 className="h-5 w-5 animate-spin text-[#B4653A]" />
          Searching registered Spacecraft carpenters within 15 km of {project.location.area}...
        </div>
      )}

      {/* NO REGISTERED CARPENTERS NEAR LOCATION -> Honest Google Maps Fallback */}
      {!isMatching && isNoLocalPros && brief && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 space-y-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-[#1F1B18]">
                  No registered Spacecraft carpenters near {project.location.area} yet
                </h3>
                <p className="text-xs text-[#5E554D]">
                  We couldn&apos;t find any registered independent carpenters within 15 km of {project.location.area}. Try these nearby local carpentry businesses from Google Maps — and take Spacecraft&apos;s estimated fair price benchmark with you so you don&apos;t overpay.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7F75]">
                  Spacecraft Estimated Fair Price Benchmark
                </div>
                <div className="text-xl font-bold text-[#B4653A]">
                  {formatRangeINR(brief.costEstimate.totalMin, brief.costEstimate.totalMax)}
                </div>
                {brief.fairRateCard && (
                  <div className="text-[11px] text-[#5E554D]">
                    Materials @ ₹{brief.fairRateCard.carcassRatePerSqFt}/sq ft + fair local labor (₹{brief.fairRateCard.dailyCrewRateINR}/day)
                  </div>
                )}
              </div>

              <Link
                href="/carpenter"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F1B18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B4653A]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Carpenter in {project.location.area}? Join Free
              </Link>
            </div>
          </div>

          {/* Local Businesses from Google Maps Grounding */}
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-[#1F1B18]">
                Try These Local Carpentry Businesses Nearby (Google Maps)
              </div>
              <button
                type="button"
                disabled={mapsBusy}
                onClick={discoverMapsWorkshops}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#1F1B18]"
              >
                {mapsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                Refresh Nearby Shops
              </button>
            </div>

            {project.mapsDiscovery ? (
              <>
                <div className="rounded-xl bg-[#FAF8F5] p-4 text-xs leading-relaxed text-[#5E554D] whitespace-pre-wrap">
                  {project.mapsDiscovery.summary}
                </div>
                {project.mapsDiscovery.workshops.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {project.mapsDiscovery.workshops.map((w, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#E6DFD5] bg-white p-3.5 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-semibold text-[#1F1B18]">{w.name}</div>
                          {w.area && <div className="text-[11px] text-[#8A7F75]">{w.area}</div>}
                          <p className="mt-1 text-[11px] text-[#5E554D] line-clamp-2">{w.summary}</p>
                        </div>
                        {w.uri && (
                          <a
                            href={w.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B4653A] hover:underline"
                          >
                            Open in Google Maps
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-[#5E554D]">
                Click &ldquo;Refresh Nearby Shops&rdquo; to load Google Maps listings near {project.location.area}.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Registered Local Carpenters Grid */}
      {!isMatching && project.quotes.length > 0 && (
        <div className="space-y-4">
          {project.quotes.length > 1 && project.status === "matched" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#B4653A]/30 bg-[#B4653A]/5 px-4 py-3">
              <span className="text-xs font-medium text-[#1F1B18]">
                Want to broadcast like Uber? Pitch your fair rate to all {project.quotes.length} nearby carpenters — first to accept wins the job!
              </span>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => handleAction("all", "pitch")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B4653A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#944E29] disabled:opacity-50"
              >
                {busyId === "all" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Pitch to All {project.quotes.length} Carpenters
              </button>
            </div>
          )}

          <div
            className={`grid gap-5 ${
              project.quotes.length === 1 ? "grid-cols-1 max-w-3xl" : "lg:grid-cols-2"
            }`}
          >
            {project.quotes.map((quote) => {
              const pro = quote.professionalSnapshot;
              const isAccepted = quote.status === "accepted";
              const isPending = quote.status === "pending_acceptance";
              const isCountered = quote.status === "countered";
              const isDeclined = quote.status === "declined";

              return (
                <div
                  key={quote.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition ${
                    isAccepted
                      ? "border-[#4A6B5B] ring-2 ring-[#4A6B5B]/20"
                      : isCountered
                        ? "border-amber-400 ring-2 ring-amber-200/60"
                        : isPending
                          ? "border-[#B4653A]"
                          : "border-[#E6DFD5]"
                  } ${isDeclined ? "opacity-60" : ""}`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[#1F1B18]">
                            {pro.name}
                          </h3>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#4A6B5B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#4A6B5B]">
                            <BadgeCheck className="h-3 w-3" />
                            {pro.source === "registered" ? "Registered Live" : "Local Artisan"}
                          </span>
                          {pro.badge && (
                            <span className="rounded-full bg-[#B4653A]/10 px-2 py-0.5 text-[10px] font-semibold text-[#B4653A]">
                              {pro.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#5E554D]">
                          {pro.studioName} · ₹{pro.dailyLaborRateINR ?? 950}/day direct labor · {pro.yearsExperience} yrs exp
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#5E554D]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#1F1B18]">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {pro.rating} ({pro.reviewCount})
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {pro.location.area} · {quote.distanceKm} km
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            Starts in {pro.earliestStartDays}d
                          </span>
                        </div>
                      </div>

                      <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-[#B4653A]/30 bg-[#FAF8F5]">
                        <span className="text-lg font-bold text-[#B4653A]">
                          {quote.matchScore}
                        </span>
                        <span className="text-[9px] font-semibold uppercase tracking-wider text-[#8A7F75]">
                          Match
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#FAF8F5] p-3 text-xs leading-relaxed text-[#5E554D]">
                      {quote.matchRationale}
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E6DFD5] p-3 text-xs">
                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-[#8A7F75]">
                          Fair Estimate
                        </div>
                        <div className="text-base font-bold text-[#1F1B18]">
                          {formatINR(quote.totalPrice)}
                        </div>
                        <div className="text-[10px] font-medium text-[#4A6B5B]">
                          0% commission
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-[#8A7F75]">
                          Timeline
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-[#1F1B18]">
                          {quote.timelineDays} days
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-[#8A7F75]">
                          Warranty
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-[#1F1B18]">
                          <Shield className="h-3.5 w-3.5 text-[#4A6B5B]" />
                          {quote.warrantyMonths} mo
                        </div>
                      </div>
                    </div>

                    {/* Counter-offer Banner */}
                    {isCountered && quote.counterPrice && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs space-y-1">
                        <div className="font-semibold text-amber-900">
                          Counter-Offer from {pro.name}: {formatINR(quote.counterPrice)}
                        </div>
                        {quote.carpenterResponseNote && (
                          <div className="text-[#5E554D]">{quote.carpenterResponseNote}</div>
                        )}
                      </div>
                    )}

                    <div className="text-xs text-[#5E554D]">
                      <strong className="text-[#1F1B18]">Breakdown:</strong>{" "}
                      Materials {formatINR(quote.breakdown.materials)} + Labor {formatINR(quote.breakdown.labor)} + Install {formatINR(quote.breakdown.installation)}
                      {brief?.fairRateCard?.launchDiscountINR ? (
                        <span className="text-[#4A6B5B]">
                          {" "}− {formatINR(brief.fairRateCard.launchDiscountINR)} Launch Offer
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#E6DFD5] pt-3 sm:grid-cols-3">
                      <FactorBar label="Specialty" value={quote.factors.specialty} />
                      <FactorBar label="Proximity" value={quote.factors.proximity} />
                      <FactorBar label="Rating" value={quote.factors.rating} />
                      <FactorBar label="Availability" value={quote.factors.availability} />
                      <FactorBar label="Budget Fit" value={quote.factors.budgetFit} />
                    </div>
                  </div>

                  <div className="mt-4 border-t border-[#E6DFD5] pt-3">
                    {isAccepted ? (
                      <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#4A6B5B] px-4 py-2.5 text-xs font-semibold text-white">
                        <CheckCircle2 className="h-4 w-4" />
                        Accepted & Booked · {project.bookingRef}
                      </div>
                    ) : isCountered ? (
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => handleAction(quote.id, "confirm_counter")}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#4A6B5B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3c594b]"
                      >
                        Approve Counter-Offer ({formatINR(quote.counterPrice ?? quote.totalPrice)}) & Book
                      </button>
                    ) : isPending ? (
                      <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#B4653A]/12 px-4 py-2.5 text-xs font-semibold text-[#B4653A]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Waiting for {pro.name} to accept in /carpenter
                      </div>
                    ) : isDeclined ? (
                      <div className="text-center text-xs text-[#8A7F75]">
                        Declined {quote.carpenterResponseNote ? `· ${quote.carpenterResponseNote}` : ""}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId !== null || project.status === "booked"}
                        onClick={() => handleAction(quote.id, "pitch")}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1F1B18] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#B4653A] disabled:opacity-40"
                      >
                        {busyId === quote.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Pitch Job & {formatINR(quote.totalPrice)} Fair Rate
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Secondary Reference Section (only when registered pros were found) */}
      {!isNoLocalPros && (
        <div className="rounded-2xl border border-[#E6DFD5] bg-white p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#5E554D]">
                <MapPin className="h-3.5 w-3.5" />
                Other Local Businesses on Google Maps (Not Registered on Spacecraft)
              </div>
              <p className="mt-0.5 text-[11px] text-[#8A7F75]">
                Optional reference directory around {project.location.area}. Only Spacecraft-registered carpenters above can accept your pitch directly in-app.
              </p>
            </div>
            <button
              type="button"
              disabled={mapsBusy}
              onClick={discoverMapsWorkshops}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#1F1B18] hover:border-[#B4653A]"
            >
              {mapsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              {project.mapsDiscovery ? "Refresh Reference List" : "Show Maps Businesses"}
            </button>
          </div>
          {mapsError && (
            <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {mapsError}
            </div>
          )}
          {project.mapsDiscovery && (
            <div className="rounded-xl bg-[#FAF8F5] p-3.5 text-xs leading-relaxed text-[#5E554D] whitespace-pre-wrap">
              {project.mapsDiscovery.summary}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
