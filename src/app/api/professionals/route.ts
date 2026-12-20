import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { BENGALURU_AREAS } from "@/lib/prompts";
import { addProfessional, listProfessionals, updateProfessional } from "@/lib/store";
import type { Professional } from "@/lib/types";

export const runtime = "nodejs";

const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  studioName: z.string().trim().max(80).optional(),
  isIndependent: z.boolean().default(true),
  area: z.string().trim().min(2).max(60),
  specialties: z.array(z.string().trim().min(2).max(40)).min(1).max(8),
  dailyLaborRateINR: z.number().min(600).max(3000),
  yearsExperience: z.number().min(0).max(50),
  availabilityStatus: z.enum(["available_now", "next_week", "waitlist"]).default("available_now"),
  portfolioSummary: z.string().trim().max(300).optional(),
  phoneHint: z.string().trim().max(24).optional(),
});

export async function GET() {
  const professionals = await listProfessionals();
  const registeredCount = professionals.filter((p) => p.source === "registered").length;
  return NextResponse.json({
    professionals,
    counts: {
      total: professionals.length,
      registered: registeredCount,
      seeded: professionals.length - registeredCount,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = RegisterSchema.parse(raw);

    const loc =
      BENGALURU_AREAS.find((a) => a.area.toLowerCase() === parsed.area.toLowerCase()) ??
      BENGALURU_AREAS[0];

    const id = `pro-reg-${crypto.randomUUID().slice(0, 8)}`;
    const priceTier: Professional["priceTier"] =
      parsed.dailyLaborRateINR >= 1400
        ? "premium"
        : parsed.dailyLaborRateINR >= 1100
          ? "mid"
          : "value";

    const pro: Professional = {
      id,
      name: parsed.name,
      studioName: parsed.studioName?.trim() || (parsed.isIndependent ? "Independent Local Carpenter" : `${parsed.name} Carpentry`),
      isIndependent: parsed.isIndependent,
      source: "registered",
      phoneHint: parsed.phoneHint || undefined,
      dailyLaborRateINR: Math.round(parsed.dailyLaborRateINR),
      serviceCategories: ["carpentry"],
      specialties: parsed.specialties.map((s) => s.toLowerCase()),
      location: { area: loc.area, city: loc.city, lat: loc.lat, lng: loc.lng },
      rating: 5.0,
      reviewCount: 0,
      completedJobs: 0,
      priceTier,
      availabilityStatus: parsed.availabilityStatus,
      earliestStartDays: parsed.availabilityStatus === "available_now" ? 1 : parsed.availabilityStatus === "next_week" ? 4 : 10,
      responseTimeHrs: 1,
      avgRateMultiplier: Number((parsed.dailyLaborRateINR / 950).toFixed(2)),
      yearsExperience: Math.round(parsed.yearsExperience),
      portfolioSummary:
        parsed.portfolioSummary?.trim() ||
        `Registered local carpenter in ${loc.area} working at direct ₹${Math.round(parsed.dailyLaborRateINR)}/day labor rates.`,
      badge: "Verified Local Sign-Up",
      registeredAt: new Date().toISOString(),
    };

    await addProfessional(pro);
    return NextResponse.json({ professional: pro }, { status: 201 });
  } catch (err) {
    console.error("POST /api/professionals error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to register carpenter" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { professionalId, availabilityStatus } = body;
    if (
      !professionalId ||
      !["available_now", "next_week", "waitlist"].includes(availabilityStatus)
    ) {
      return NextResponse.json({ error: "Invalid availability update" }, { status: 400 });
    }
    await updateProfessional(professionalId, {
      availabilityStatus,
      earliestStartDays:
        availabilityStatus === "available_now" ? 1 : availabilityStatus === "next_week" ? 4 : 10,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/professionals error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update availability" },
      { status: 500 }
    );
  }
}
