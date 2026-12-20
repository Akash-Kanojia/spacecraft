/**
 * End-to-end API smoke test for Spacecraft.
 * Usage:
 *   BASE_URL=http://localhost:3000 npx tsx scripts/smoke-test.ts
 *   BASE_URL=https://spacecraft-xxxx.run.app npx tsx scripts/smoke-test.ts
 */

const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const RUN_GENERATION = process.env.RUN_GENERATION === "true";

async function reqJson(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let json: unknown = text;
  try {
    json = JSON.parse(text);
  } catch {
    // keep raw text
  }
  if (!res.ok) {
    throw new Error(`${init?.method || "GET"} ${path} failed (${res.status}): ${text}`);
  }
  return json as Record<string, unknown>;
}

async function main() {
  console.log(`Checking Spacecraft at ${BASE_URL}...`);

  const health = await reqJson("/api/health");
  console.log("Health:", health);

  const created = await reqJson("/api/projects", {
    method: "POST",
    body: JSON.stringify({
      ownerUid: "smoke-tester",
      area: "Indiranagar",
      sampleId: "bedroom-alcove",
    }),
  });
  const project = created.project as { id: string };
  console.log("Created project:", project.id);

  const fetched = await reqJson(`/api/projects/${project.id}`);
  console.log("Fetched project status:", (fetched.project as { status: string }).status);

  if (!RUN_GENERATION || !health.geminiConfigured) {
    console.log(
      "Skipping live Gemini generation steps (set RUN_GENERATION=true with GEMINI_API_KEY configured to exercise full AI pipeline)."
    );
    return;
  }

  console.log("Running /api/assistant...");
  const assistant = await reqJson("/api/assistant", {
    method: "POST",
    body: JSON.stringify({
      projectId: project.id,
      userMessage:
        "I want a floor-to-ceiling white oak wardrobe with soft-close drawers and luggage loft around ₹95,000.",
    }),
  });
  console.log("Assistant reply ok:", Boolean((assistant.message as { content: string }).content));

  console.log("Running /api/preview (Nano Banana 3)...");
  const preview = await reqJson("/api/preview", {
    method: "POST",
    body: JSON.stringify({ projectId: project.id, imageSize: "1K" }),
  });
  console.log("Preview ok:", Boolean((preview.preview as { url: string }).url));

  console.log("Running /api/brief...");
  const brief = await reqJson("/api/brief", {
    method: "POST",
    body: JSON.stringify({ projectId: project.id }),
  });
  console.log("Brief title:", (brief.brief as { title: string }).title);

  console.log("Running /api/match (compare)...");
  const match = await reqJson("/api/match", {
    method: "POST",
    body: JSON.stringify({ projectId: project.id, mode: "compare" }),
  });
  const quotes = match.quotes as Array<{ id: string; matchScore: number }>;
  console.log(`Matched ${quotes.length} carpenters. Top score: ${quotes[0]?.matchScore}`);

  if (quotes[0]) {
    console.log("Pitching job to carpenter (step 1 — must NOT book yet)...");
    const pitched = await reqJson(`/api/quotes/${quotes[0].id}/accept`, {
      method: "POST",
      body: JSON.stringify({ projectId: project.id, action: "pitch" }),
    });
    console.log("After pitch status:", pitched.status);
    if (pitched.status !== "awaiting_carpenter") {
      throw new Error(`Expected awaiting_carpenter, got ${String(pitched.status)}`);
    }

    console.log("Carpenter accepts job & rate via /api/jobs/:projectId/respond...");
    const accepted = await reqJson(`/api/jobs/${project.id}/respond`, {
      method: "POST",
      body: JSON.stringify({
        quoteId: quotes[0].id,
        action: "accept",
        note: "Accepted fair rate — visiting tomorrow at 10am.",
      }),
    });
    console.log("Booked ref:", accepted.bookingRef, "status:", accepted.status);
  }
}

main().catch((err) => {
  console.error("Smoke test failed:", err);
  process.exit(1);
});
