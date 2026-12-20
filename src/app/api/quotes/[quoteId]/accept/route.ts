import { NextRequest, NextResponse } from "next/server";
import { getProject, updateProjectFields } from "@/lib/store";

export const runtime = "nodejs";

/**
 * Two-step Uber-style booking endpoint:
 * - action: "pitch" (default) -> Pitches the job & fair rate to the selected carpenter
 *   (or "all" shortlisted carpenters). Status moves to `awaiting_carpenter`, NOT `booked`!
 *   The order only becomes `booked` AFTER the carpenter accepts in /carpenter.
 * - action: "confirm_counter" -> Homeowner accepts a carpenter's counter-offer,
 *   finalizing the booking (`status: "booked"` + `bookingRef`).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ quoteId: string }> }
) {
  try {
    const { quoteId } = await context.params;
    const { projectId, action = "pitch" } = await req.json();

    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const now = new Date().toISOString();

    if (action === "confirm_counter") {
      const target = project.quotes.find((q) => q.id === quoteId);
      if (!target || target.status !== "countered") {
        return NextResponse.json(
          { error: "No active counter-offer found for this quote." },
          { status: 400 }
        );
      }

      const bookingRef = `SC-BLR-${Math.floor(100000 + Math.random() * 900000)}`;
      const agreedPrice = target.counterPrice ?? target.totalPrice;
      const updatedQuotes = project.quotes.map((q) =>
        q.id === quoteId
          ? { ...q, totalPrice: agreedPrice, status: "accepted" as const, respondedAt: now }
          : { ...q, status: "declined" as const }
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
        acceptedQuote: updatedQuotes.find((q) => q.id === quoteId),
        project: updatedProject,
      });
    }

    // Default: pitch job & estimated fair rate to carpenter(s) and await acceptance
    if (quoteId === "all") {
      const updatedQuotes = project.quotes.map((q) => ({
        ...q,
        status: "pending_acceptance" as const,
        pitchedAt: now,
      }));
      const updatedProject = await updateProjectFields(project.id, {
        quotes: updatedQuotes,
        pitchedQuoteIds: updatedQuotes.map((q) => q.id),
        status: "awaiting_carpenter",
      });
      return NextResponse.json({
        status: "awaiting_carpenter",
        pitchedCount: updatedQuotes.length,
        project: updatedProject,
      });
    }

    const exists = project.quotes.some((q) => q.id === quoteId);
    if (!exists) {
      return NextResponse.json({ error: "Quote not found" }, { status: 404 });
    }

    const updatedQuotes = project.quotes.map((q) =>
      q.id === quoteId
        ? { ...q, status: "pending_acceptance" as const, pitchedAt: now }
        : q
    );

    const updatedProject = await updateProjectFields(project.id, {
      quotes: updatedQuotes,
      pitchedQuoteIds: Array.from(new Set([...(project.pitchedQuoteIds ?? []), quoteId])),
      status: "awaiting_carpenter",
    });

    return NextResponse.json({
      status: "awaiting_carpenter",
      pitchedQuote: updatedQuotes.find((q) => q.id === quoteId),
      project: updatedProject,
    });
  } catch (err) {
    console.error("POST /api/quotes/[quoteId]/accept error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to pitch job" },
      { status: 500 }
    );
  }
}
