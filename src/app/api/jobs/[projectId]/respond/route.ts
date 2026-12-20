import { NextRequest, NextResponse } from "next/server";
import { getProject, updateProjectFields } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const body = await req.json();
    const {
      quoteId,
      action,
      counterPrice,
      note,
    }: {
      quoteId: string;
      action: "accept" | "counter" | "decline";
      counterPrice?: number;
      note?: string;
    } = body;

    if (!quoteId || !["accept", "counter", "decline"].includes(action)) {
      return NextResponse.json(
        { error: "quoteId and valid action (accept | counter | decline) are required" },
        { status: 400 }
      );
    }

    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const target = project.quotes.find((q) => q.id === quoteId);
    if (!target) {
      return NextResponse.json({ error: "Pitched quote not found" }, { status: 404 });
    }

    const now = new Date().toISOString();

    if (action === "accept") {
      // Order is officially BOOKED only after the carpenter accepts work & rate!
      const bookingRef = `SC-BLR-${Math.floor(100000 + Math.random() * 900000)}`;
      const updatedQuotes = project.quotes.map((q) =>
        q.id === quoteId
          ? {
              ...q,
              status: "accepted" as const,
              carpenterResponseNote:
                note?.trim() || "Accepted your project brief & fair direct rate. Ready to visit for site measurements.",
              respondedAt: now,
            }
          : {
              ...q,
              status: q.status === "pending_acceptance" || q.status === "proposed" ? ("declined" as const) : q.status,
            }
      );

      const updatedProject = await updateProjectFields(project.id, {
        quotes: updatedQuotes,
        acceptedQuoteId: quoteId,
        bookingRef,
        status: "booked",
      });

      return NextResponse.json({
        status: "booked",
        bookingRef,
        project: updatedProject,
      });
    }

    if (action === "counter") {
      const numericCounter = Math.round(Number(counterPrice || 0));
      if (!numericCounter || numericCounter < 1000) {
        return NextResponse.json(
          { error: "Please provide a valid counter-offer price in INR." },
          { status: 400 }
        );
      }

      const updatedQuotes = project.quotes.map((q) =>
        q.id === quoteId
          ? {
              ...q,
              status: "countered" as const,
              counterPrice: numericCounter,
              carpenterResponseNote:
                note?.trim() || `Can take this up at ₹${numericCounter.toLocaleString("en-IN")} including finish detailing.`,
              respondedAt: now,
            }
          : q
      );

      const updatedProject = await updateProjectFields(project.id, {
        quotes: updatedQuotes,
        status: "awaiting_carpenter",
      });

      return NextResponse.json({
        status: "countered",
        project: updatedProject,
      });
    }

    // Decline flow
    const updatedQuotes = project.quotes.map((q) =>
      q.id === quoteId
        ? {
            ...q,
            status: "declined" as const,
            carpenterResponseNote: note?.trim() || "Schedule full for this week.",
            respondedAt: now,
          }
        : q
    );

    const anyPending = updatedQuotes.some(
      (q) => q.status === "pending_acceptance" || q.status === "countered"
    );

    const updatedProject = await updateProjectFields(project.id, {
      quotes: updatedQuotes,
      status: anyPending ? "awaiting_carpenter" : "matched",
    });

    return NextResponse.json({
      status: anyPending ? "awaiting_carpenter" : "matched",
      project: updatedProject,
    });
  } catch (err) {
    console.error("POST /api/jobs/[projectId]/respond error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to respond to job" },
      { status: 500 }
    );
  }
}
