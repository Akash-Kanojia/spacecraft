"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Hammer,
  CheckCircle2,
  XCircle,
  MessageSquare,
  MapPin,
  Ruler,
  Loader2,
  UserPlus,
  Inbox,
  ArrowLeft,
  BadgeCheck,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { formatINR, formatLabel } from "@/lib/format";
import { BENGALURU_AREAS } from "@/lib/prompts";
import type { FairCostBreakdown, Professional, QuoteProposal } from "@/lib/types";

interface PitchedJob {
  projectId: string;
  projectTitle: string;
  projectStatus: string;
  bookingRef?: string;
  location: { area: string; city: string };
  previewUrl: string;
  roomPhotoUrl: string;
  dimensions?: { widthCm: number; heightCm: number; depthCm: number; clearanceNotes: string };
  fairRateCard?: FairCostBreakdown;
  timelineDays?: { min: number; max: number };
  features: string[];
  quote: QuoteProposal;
  updatedAt: string;
}

const SPECIALTY_OPTIONS = [
  "wardrobes",
  "study desk",
  "tv unit",
  "floating shelves",
  "bookshelf",
  "loft",
  "sliding wardrobe",
  "bed",
  "pooja unit",
  "kitchen",
];

export default function CarpenterPortalPage() {
  const [tab, setTab] = useState<"jobs" | "register">("jobs");
  const [pros, setPros] = useState<Professional[]>([]);
  const [selectedProId, setSelectedProId] = useState<string>("");
  const [jobs, setJobs] = useState<PitchedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [counterDrafts, setCounterDrafts] = useState<Record<string, { price: string; note: string }>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Registration form state
  const [regName, setRegName] = useState("");
  const [regStudio, setRegStudio] = useState("");
  const [regArea, setRegArea] = useState<string>(BENGALURU_AREAS[0].area);
  const [regRate, setRegRate] = useState("950");
  const [regExp, setRegExp] = useState("6");
  const [regSpecialties, setRegSpecialties] = useState<string[]>(["wardrobes", "study desk", "tv unit"]);
  const [regBio, setRegBio] = useState("");
  const [regSubmitting, setRegSubmitting] = useState(false);

  const loadData = useCallback(async (proId?: string) => {
    try {
      const [proRes, jobsRes] = await Promise.all([
        fetch("/api/professionals"),
        fetch(`/api/jobs${proId ? `?professionalId=${encodeURIComponent(proId)}` : ""}`),
      ]);
      const proData = await proRes.json();
      const jobsData = await jobsRes.json();
      if (Array.isArray(proData.professionals)) {
        setPros(proData.professionals);
      }
      if (Array.isArray(jobsData.jobs)) {
        setJobs(jobsData.jobs);
      }
    } catch {
      setError("Could not load Carpenter Portal data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(() => {
      loadData(selectedProId || undefined);
    }, 6000);
    return () => clearInterval(timer);
  }, [loadData, selectedProId]);

  const activePro = pros.find((p) => p.id === selectedProId);

  const toggleAvailability = async (pro: Professional) => {
    const next = pro.availabilityStatus === "available_now" ? "next_week" : "available_now";
    await fetch("/api/professionals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ professionalId: pro.id, availabilityStatus: next }),
    });
    setPros((prev) =>
      prev.map((p) => (p.id === pro.id ? { ...p, availabilityStatus: next } : p))
    );
  };

  const handleRespond = async (
    job: PitchedJob,
    action: "accept" | "counter" | "decline"
  ) => {
    setError(null);
    setNotice(null);
    setBusyJobId(job.quote.id);
    try {
      const draft = counterDrafts[job.quote.id];
      const res = await fetch(`/api/jobs/${encodeURIComponent(job.projectId)}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteId: job.quote.id,
          action,
          counterPrice: action === "counter" ? Number(draft?.price || job.quote.totalPrice) : undefined,
          note: draft?.note || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Response failed");
      setNotice(
        action === "accept"
          ? `Accepted! Booking confirmed (${data.bookingRef}) for ${job.projectTitle}.`
          : action === "counter"
            ? `Counter-offer sent to homeowner for ${job.projectTitle}.`
            : `Declined pitch for ${job.projectTitle}.`
      );
      await loadData(selectedProId || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send response");
    } finally {
      setBusyJobId(null);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!regName.trim() || regSpecialties.length === 0) {
      setError("Please enter your name and pick at least one specialty.");
      return;
    }
    setRegSubmitting(true);
    try {
      const res = await fetch("/api/professionals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regName.trim(),
          studioName: regStudio.trim() || undefined,
          isIndependent: true,
          area: regArea,
          specialties: regSpecialties,
          dailyLaborRateINR: Number(regRate) || 950,
          yearsExperience: Number(regExp) || 5,
          availabilityStatus: "available_now",
          portfolioSummary: regBio.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      setNotice(
        `Welcome to Spacecraft, ${data.professional.name}! You're now live & eligible for nearby jobs in ${data.professional.location.area}.`
      );
      setRegName("");
      setRegStudio("");
      setRegBio("");
      setSelectedProId(data.professional.id);
      setTab("jobs");
      await loadData(data.professional.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setRegSubmitting(false);
    }
  };

  const pendingCount = jobs.filter((j) => j.quote.status === "pending_acceptance").length;
  const registeredCount = pros.filter((p) => p.source === "registered").length;

  return (
    <div className="min-h-screen bg-[#FAF8F5]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6DFD5] bg-white text-[#5E554D] hover:text-[#1F1B18]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-xl font-semibold text-[#1F1B18]">
                Carpenter Partner Portal
              </h1>
              <p className="text-xs text-[#5E554D]">
                0% platform commission · You keep 100% of your daily wage · Accept only the jobs & rates you like.
              </p>
            </div>
          </div>

          <div className="flex gap-2 rounded-2xl border border-[#E6DFD5] bg-white p-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => setTab("jobs")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === "jobs" ? "bg-[#1F1B18] text-white" : "text-[#5E554D] hover:bg-[#F3EFE8]"
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              Incoming Jobs ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setTab("register")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === "register" ? "bg-[#B4653A] text-white" : "text-[#5E554D] hover:bg-[#F3EFE8]"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Register as Carpenter
            </button>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4">
            <div className="text-[11px] text-[#5E554D]">Active Carpenters</div>
            <div className="mt-0.5 text-lg font-bold text-[#1F1B18]">
              {pros.length}{" "}
              <span className="text-xs font-normal text-[#4A6B5B]">
                ({registeredCount} live sign-ups)
              </span>
            </div>
          </div>
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4">
            <div className="text-[11px] text-[#5E554D]">Jobs Awaiting Response</div>
            <div className="mt-0.5 text-lg font-bold text-[#B4653A]">{pendingCount}</div>
          </div>
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4">
            <div className="text-[11px] text-[#5E554D]">Platform Commission</div>
            <div className="mt-0.5 text-lg font-bold text-[#4A6B5B]">0%</div>
          </div>
        </div>

        {notice && (
          <div className="rounded-2xl border border-[#4A6B5B]/30 bg-[#4A6B5B]/10 px-4 py-3 text-xs font-medium text-[#1F1B18]">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            {error}
          </div>
        )}

        {tab === "register" ? (
          <form
            onSubmit={handleRegister}
            className="mx-auto max-w-2xl rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-sm space-y-5"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#B4653A]/10 text-[#B4653A]">
                <Hammer className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#1F1B18]">
                  Join Spacecraft as Local Talent
                </h2>
                <p className="text-xs text-[#5E554D]">
                  Like registering as a driver on Uber — set your neighborhood, daily labor rate, and go online to receive pre-designed carpentry briefs.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1F1B18]">
                  Full Name *
                </label>
                <input
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g., Ramesh Yadav"
                  className="w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-2.5 text-sm focus:border-[#B4653A] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1F1B18]">
                  Independent / Workshop Name
                </label>
                <input
                  value={regStudio}
                  onChange={(e) => setRegStudio(e.target.value)}
                  placeholder="e.g., Independent Local Carpenter"
                  className="w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-2.5 text-sm focus:border-[#B4653A] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1F1B18]">
                  Base Area in Bengaluru *
                </label>
                <select
                  value={regArea}
                  onChange={(e) => setRegArea(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-2.5 text-sm focus:border-[#B4653A] focus:outline-none"
                >
                  {BENGALURU_AREAS.map((a) => (
                    <option key={a.area} value={a.area}>
                      {a.area}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1F1B18]">
                  Daily Labor Rate (₹/day) *
                </label>
                <input
                  type="number"
                  min={600}
                  max={3000}
                  step={50}
                  value={regRate}
                  onChange={(e) => setRegRate(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-2.5 text-sm focus:border-[#B4653A] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1F1B18]">
                  Years of Experience
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={regExp}
                  onChange={(e) => setRegExp(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-2.5 text-sm focus:border-[#B4653A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-[#1F1B18]">
                Specialties (select at least 1)
              </label>
              <div className="flex flex-wrap gap-2">
                {SPECIALTY_OPTIONS.map((spec) => {
                  const active = regSpecialties.includes(spec);
                  return (
                    <button
                      key={spec}
                      type="button"
                      onClick={() =>
                        setRegSpecialties((prev) =>
                          prev.includes(spec)
                            ? prev.filter((s) => s !== spec)
                            : [...prev, spec]
                        )
                      }
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-[#B4653A] bg-[#B4653A] text-white"
                          : "border-[#E6DFD5] bg-[#FAF8F5] text-[#5E554D] hover:border-[#B4653A]"
                      }`}
                    >
                      {formatLabel(spec)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#1F1B18]">
                Short Note / Experience
              </label>
              <textarea
                rows={2}
                value={regBio}
                onChange={(e) => setRegBio(e.target.value)}
                placeholder="Clean edge-banding, on-site assembly, brings own cutting & drill tools."
                className="w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] p-3 text-sm focus:border-[#B4653A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={regSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#B4653A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#944E29] disabled:opacity-50"
            >
              {regSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Go Online on Spacecraft
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Driver Profile Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6DFD5] bg-white p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-[#1F1B18]">
                  Viewing jobs as:
                </span>
                <select
                  value={selectedProId}
                  onChange={(e) => {
                    setSelectedProId(e.target.value);
                    loadData(e.target.value || undefined);
                  }}
                  className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium focus:border-[#B4653A] focus:outline-none"
                >
                  <option value="">All Carpenters (Demo Dispatch View)</option>
                  {pros.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.location.area} · ₹{p.dailyLaborRateINR ?? 950}/day{" "}
                      {p.source === "registered" ? "(Registered)" : "(Demo Artisan)"}
                    </option>
                  ))}
                </select>
              </div>

              {activePro && (
                <button
                  type="button"
                  onClick={() => toggleAvailability(activePro)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    activePro.availabilityStatus === "available_now"
                      ? "bg-[#4A6B5B] text-white"
                      : "bg-[#F3EFE8] text-[#5E554D]"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-current" />
                  {activePro.availabilityStatus === "available_now"
                    ? "Online · Accepting Jobs"
                    : "Offline (Click to Go Online)"}
                </button>
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center rounded-2xl border border-[#E6DFD5] bg-white p-14 text-sm text-[#5E554D]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#B4653A]" />
                Loading pitched jobs...
              </div>
            ) : jobs.length === 0 ? (
              <div className="rounded-2xl border border-[#E6DFD5] bg-white p-12 text-center space-y-2">
                <Sparkles className="mx-auto h-6 w-6 text-[#C49A6C]" />
                <p className="text-sm font-semibold text-[#1F1B18]">
                  No pitched jobs waiting right now
                </p>
                <p className="text-xs text-[#5E554D]">
                  When a homeowner designs furniture and clicks &ldquo;Pitch Job & Fair Rate&rdquo;, it appears here instantaneously for you to accept or counter.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {jobs.map((job) => {
                  const q = job.quote;
                  const draft = counterDrafts[q.id] ?? {
                    price: String(q.totalPrice + 1500),
                    note: "",
                  };
                  const isPending = q.status === "pending_acceptance";
                  const isCountered = q.status === "countered";
                  const isAccepted = q.status === "accepted";

                  return (
                    <div
                      key={q.id}
                      className={`rounded-2xl border bg-white p-4 shadow-sm space-y-3 ${
                        isAccepted
                          ? "border-[#4A6B5B]"
                          : isPending
                            ? "border-[#B4653A]"
                            : "border-[#E6DFD5]"
                      }`}
                    >
                      <div className="flex gap-3">
                        <img
                          src={job.previewUrl}
                          alt={job.projectTitle}
                          className="h-24 w-28 shrink-0 rounded-xl object-cover border border-[#E6DFD5]"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                isAccepted
                                  ? "bg-[#4A6B5B] text-white"
                                  : isPending
                                    ? "bg-[#B4653A] text-white"
                                    : isCountered
                                      ? "bg-amber-500 text-white"
                                      : "bg-[#F3EFE8] text-[#5E554D]"
                              }`}
                            >
                              {formatLabel(q.status)}
                            </span>
                            {q.professionalSnapshot.source === "registered" && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#4A6B5B]">
                                <BadgeCheck className="h-3 w-3" />
                                Live Sign-Up
                              </span>
                            )}
                          </div>
                          <h3 className="truncate text-sm font-semibold text-[#1F1B18]">
                            {job.projectTitle}
                          </h3>
                          <div className="text-[11px] text-[#5E554D]">
                            Pitched to: <strong>{q.professionalSnapshot.name}</strong> ({q.distanceKm} km)
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5E554D]">
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="h-3 w-3" />
                              {job.location.area}
                            </span>
                            {job.dimensions && (
                              <span className="inline-flex items-center gap-0.5">
                                <Ruler className="h-3 w-3" />
                                {job.dimensions.widthCm}×{job.dimensions.heightCm}×{job.dimensions.depthCm}cm
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Transparent Earnings & Material Breakdown */}
                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#FAF8F5] p-2.5 text-xs">
                        <div>
                          <div className="text-[10px] text-[#8A7F75]">Materials (Depot)</div>
                          <div className="font-semibold text-[#1F1B18]">
                            {formatINR(q.breakdown.materials)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#8A7F75]">Your Labor Pay</div>
                          <div className="font-semibold text-[#4A6B5B]">
                            {formatINR(q.breakdown.labor + q.breakdown.installation)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#8A7F75]">Homeowner Pays</div>
                          <div className="font-bold text-[#B4653A]">
                            {formatINR(q.totalPrice)}
                          </div>
                        </div>
                      </div>
                      {job.fairRateCard?.launchDiscountINR ? (
                        <p className="text-[10px] text-[#4A6B5B]">
                          Includes ₹{job.fairRateCard.launchDiscountINR.toLocaleString("en-IN")} Spacecraft launch subsidy — you still receive 100% of labor + install pay.
                        </p>
                      ) : null}

                      {isPending && (
                        <div className="space-y-2.5 border-t border-[#E6DFD5] pt-3">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              value={draft.price}
                              onChange={(e) =>
                                setCounterDrafts((prev) => ({
                                  ...prev,
                                  [q.id]: { ...draft, price: e.target.value },
                                }))
                              }
                              placeholder="Counter ₹"
                              className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              value={draft.note}
                              onChange={(e) =>
                                setCounterDrafts((prev) => ({
                                  ...prev,
                                  [q.id]: { ...draft, note: e.target.value },
                                }))
                              }
                              placeholder="Optional note..."
                              className="rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-2.5 py-1.5 text-xs"
                            />
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busyJobId === q.id}
                              onClick={() => handleRespond(job, "accept")}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#4A6B5B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#3b5749] disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Accept Job & Rate
                            </button>
                            <button
                              type="button"
                              disabled={busyJobId === q.id}
                              onClick={() => handleRespond(job, "counter")}
                              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#B4653A] bg-white px-3 py-2 text-xs font-semibold text-[#B4653A] hover:bg-[#B4653A]/5 disabled:opacity-50"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Counter
                            </button>
                            <button
                              type="button"
                              disabled={busyJobId === q.id}
                              onClick={() => handleRespond(job, "decline")}
                              className="inline-flex items-center justify-center rounded-xl border border-[#E6DFD5] bg-white px-2.5 py-2 text-xs text-[#5E554D] hover:bg-red-50 hover:text-red-600"
                              title="Decline job"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {isAccepted && (
                        <div className="flex items-center justify-between border-t border-[#E6DFD5] pt-2 text-xs">
                          <span className="font-semibold text-[#4A6B5B]">
                            Confirmed · {job.bookingRef}
                          </span>
                          <Link
                            href={`/projects/${job.projectId}`}
                            className="font-semibold text-[#B4653A] hover:underline"
                          >
                            View Homeowner Brief →
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
