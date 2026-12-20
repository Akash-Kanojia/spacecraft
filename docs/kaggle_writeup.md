# Spacecraft: From Room Photo to Local Carpenter in Minutes

> **Subtitle:** *Your vision. Local talent. Limitless possibilities.* — An AI-powered custom furniture design studio and zero-commission local carpenter marketplace built on Gemini 4, Nano Banana 3, Decisions API, Gemini Live, and Google Cloud.

---

## 1. Problem & Real Users: Why Settle for Ill-Fitting Furniture or Expensive Designers?

Spacecraft is built for two massive, everyday user groups who are poorly served by today's furniture and interior design ecosystem:

- **Urban Renters:** Millions of young professionals and families renting flats in metros like Bengaluru, Mumbai, Pune, Hyderabad, and Delhi-NCR. They **don't want or need a full-home interior makeover**—they simply need one practical piece (a compact study desk for an alcove, a slim hallway shoe cabinet, or floating shelves) that actually fits their apartment.
- **Middle-Class Homeowners:** Families who *do* own their flat or house, yet want to **skip expensive interior designers** and **avoid the hectic, stressful coordination** of managing renovations. They want custom wardrobes, TV consoles, or study corners built neatly—often one room or one piece at a time—without paying massive studio retainers or spending weekends chasing contractors.

When either group tries to get a custom piece made today, they hit three frustrating walls:

1. **Off-the-Shelf Marketplaces Rarely Fit Your Space:** You spend hours browsing online catalogs and retail stores, only to find pieces that are **too large or too small** for your exact wall or corner—forcing you to compromise and adjust your room around mass-produced dimensions.
2. **Interior Studios & Designers Are Overkill:** Branded interior studios are structured for expensive, whole-home packages with **85%–100% markups**, design fees, and rigid modular templates—pricing out budget-conscious middle-class homeowners and completely ignoring renters who need a single custom piece.
3. **Going Custom Directly Is Full of Friction:** Hiring an independent local carpenter *should* be the obvious answer, yet three barriers stop most people:
   - **The Communication Gap:** Translating what's in your head into dimensions, finishes, and carpentry specs takes exhausting back-and-forth when you can't visualize the piece in your actual room first.
   - **Finding a Good Carpenter:** Connecting with a reliable, skilled local carpenter who is available and willing to take on a smaller one-off custom build is surprisingly hard.
   - **Fair, Transparent Pricing:** Without knowing raw timber, laminate, and daily labor rates, it's impossible to tell whether a quote is fair—leading to anxiety, haggling, and distrust on both sides.

---

## 2. Measurable Impact & Market Opportunity

### A Massive, Fragmented Market Ready for AI
- **\$31.5B+ Market Growing to \$45.5B by 2031:** India's furniture market is valued at roughly **\$31.5 billion** (growing at ~7.6%–8.2% CAGR), with **home furniture accounting for over 56%** and wood holding ~54%–57% share.
- **80%–85% Unorganized Local Talent:** Despite the rise of D2C brands, **80%–85% of India's furniture volume is still fulfilled by independent local carpenters and small workshops**, while organized retail holds only 15%–20%.
- **The Missing Bridge:** Spacecraft doesn't try to replace local carpenters with another high-markup middleman—it equips this 80%+ unorganized craft economy with AI design, visualization, and standardized scoping so renters and middle-class homeowners can work with local artisans directly.

### Quantifiable Impact for Users & Local Artisans

| Impact Dimension | Traditional Path (Showroom / Designer / Ad-Hoc) | With Spacecraft | Measurable Gain |
| :--- | :--- | :--- | :--- |
| **Cost to Homeowner / Renter** | 1.85×–2.0× showroom & designer markups (e.g., ₹80,000 for a custom built-in unit) | Direct timber-depot rates + transparent daily labor + **0% platform fee** (~₹42,000–₹46,000 for the same build) | **40%–50% cost savings** (₹30,000+ saved per unit; ₹1.5L–₹3L+ across a middle-class 2–3 BHK) |
| **Time from Idea to Quote-Ready Brief** | Days/weeks of browsing catalogs, site visits, and verbal back-and-forth | Upload photo → AI co-design → in-room preview → structured brief & local matches | **< 5 minutes** from room photo to actionable carpenter quotes |
| **Carpenter Earnings & Efficiency** | Middleman aggregators take 20%–35% commission; wasted unpaid visits for vague leads | **0% commission** (carpenters keep 100% of their ₹950+/day wage) + pre-scoped briefs with visuals & dimensions | **+20%–35% higher artisan take-home** & fewer wasted site visits |
| **Design-to-Build Accuracy** | Verbal descriptions & rough sketches lead to mismatched expectations and rework | Hard-masked photorealistic in-room preview + calibrated `preview_qc` & `brief_readiness` gates | **Verified dimensions, materials (BWP/HDHMR/MDF), and visual sign-off** before cutting a single board |

---

## 3. Our Solution: Spacecraft

**Spacecraft** makes custom furniture as effortless as buying off-the-shelf—whether you're a renter needing one compact desk or a homeowner upgrading a living room wall. Instead of adjusting your space to fit mass-produced furniture, Spacecraft lets anyone go from a single room photo to a booked local carpenter at a fair, transparent price:

1. **Upload & Triage Instantly:** Snap or upload a photo of a room (or try one of three built-in sample rooms). An instant AI gate validates photo quality, lighting, and routes the project to the right home-improvement trade.
2. **Co-Design via Text or Voice:** Chat with a multimodal AI interior designer that inspects the room's architecture, suggests tailored furniture concepts with quick replies, and supports both **real-time carpentry voice dictation** and a **hands-free bidirectional voice walkthrough**.
3. **Visualize In-Room with Pixel-Accurate Precision:** Generate photorealistic `1K` or `2K` previews of the custom furniture placed directly into the user's real room—complete with an interactive **Before/After slider**, iterative refinement prompts, and an optional **hard-mask brush** to paint the exact wall or corner to edit. Every render is automatically audited by a visual QC gate.
4. **Generate a Carpenter-Ready Project Brief & Fair-Cost Rate Card:** Convert the approved design and conversation into a structured build spec (dimensions, clearance notes, carcass/finish materials, hardware checklist, and timeline) paired with a **deterministic Bengaluru direct-depot cost breakdown** showing exact raw material costs, daily carpenter wages, 0% platform commission, and estimated savings vs. showroom pricing.
5. **Run Optional Deep Material Research:** Kick off a background AI research agent to produce a localized buyer's guide covering BWP vs. HDHMR vs. MDF humidity trade-offs, hardware checklists, and 5 questions to ask during site measurement.
6. **Match with Local Carpenters & Book:** Rank nearby verified local carpenters within 15 km across 5 weighted factors (specialty, Haversine proximity, Bayesian-adjusted rating, availability, and budget fit) in either **Quick Match** or **Compare Quotes** mode—plus live **Google Maps workshop discovery** and a dedicated **two-sided Carpenter Portal** (`/carpenter`) where independent artisans can self-register, inspect pitched jobs with room previews, accept, or submit counter-quotes.

---

## 4. System Architecture & Google AI Stack

Spacecraft orchestrates **six specialized Gemini models and APIs** through the official `@google/genai` (`v1beta`) SDK, backed by Next.js 15 (App Router) on Google Cloud Run and Firebase.

![Spacecraft System Architecture](./spacecraft_architecture.png)

### How Each Google Model Powers the Workflow

| Capability | Model / Service | How We Use It |
| :--- | :--- | :--- |
| **Multimodal Co-Design, Briefs & Rationales** | `gemini-4-hydrogen` (Interactions API) | Maintains stateful multi-turn room context via `previous_interaction_id` and enforces strict JSON Schema responses (validated with `zod`) for design options, room observations, and carpenter-ready briefs. |
| **In-Room Furniture Visualization** | `gemini-nano-banana-3` | Generates `1K`/`2K` edited room previews with architectural guardrails. Supports chained refinements (`baseFromLatestPreview`) and explicit `base_image` + `mask` annotations from our HTML5 canvas mask painter. |
| **Calibrated Quality & Routing Gates** | `gemini-decision-2` (Decisions API) | Runs **3 zero-output-token calibrated decision gates**: (1) `upload_triage` (room validity, trade category, lighting score), (2) `preview_qc` (architecture preservation & physical plausibility), and (3) `brief_readiness` (quote readiness, complexity tier, and `quick_match` vs. `compare_quotes` recommendation). |
| **Real-Time Voice Dictation** | `gemini-transcribe-live-1` | Streams live microphone audio over WebSocket using server-minted single-use ephemeral `authTokens` with `SMART` transcription and custom Indian carpentry vocabulary (e.g., *BWP plywood, HDHMR, fluted panels, soft-close channels, teak veneer*). |
| **Hands-Free Voice Walkthrough** | `gemini-4-live` | Bidirectional audio walkthrough (`MINIMAL` thinking latency) seeded with the active project's room and brief context so homeowners can talk through design tweaks naturally. |
| **Nearby Workshop Discovery** | `gemini-4-hydrogen` + Google Maps Tool | Grounded with `{ type: "google_maps", latitude, longitude }` around the homeowner's Bengaluru neighborhood to surface real local woodworking studios alongside our registered carpenter network. |
| **Background Buyer's Guide** | `deep-research-preview-04-2026` | Runs asynchronously (`background: true`) and polls via `interactions.get` to generate a Bengaluru-specific material comparison and carpenter site-visit checklist. |
| **Cloud & Data Layer** | Cloud Run, Secret Manager, Firestore, Firebase Storage & Auth | Containerized deployment via `scripts/deploy-cloudrun.sh`, anonymous-first Firebase Auth with optional Google Sign-In linking, and automatic local JSON/disk fallback for frictionless local development. |

---

## 5. Key Engineering Highlights

### 1. Hybrid AI + Deterministic Pricing (No Hallucinated Quotes)
LLMs are great at estimating dimensions and recommending materials from photos, but notoriously unreliable at arithmetic and local market pricing. Spacecraft uses `gemini-4-hydrogen` to extract structured dimensions, carcass/finish specs, and complexity, then passes them to a **deterministic Bengaluru Fair-Cost Rate Card** (`src/lib/pricing.ts`). It computes board square-footage, direct timber-depot rates (MDF ₹58/sq ft, BWR Ply ₹78/sq ft, HDHMR ₹90/sq ft, BWP Marine ₹108/sq ft), surface finishes, daily crew wages (₹950/day carpenter + helper scaling), a **0% platform fee**, and a benchmark comparison against typical 1.85×–2.0× showroom markups.

### 2. Zero-Output-Token Decisions API Instead of Fragile LLM-as-a-Judge
Rather than prompting a generative model to output JSON scores for quality checks—which adds latency, token cost, and parsing fragility—we use `gemini-decision-2` (`noul`, `choice`, and `score` questions) at three critical pipeline boundaries:
- **Before generation (`upload_triage`):** Warns users about poor lighting and auto-classifies the trade.
- **After image editing (`preview_qc`):** Compares the original room photo against the Nano Banana 3 output to verify that walls, windows, and camera perspective stayed intact and that contact shadows/scale look realistic.
- **Before matching (`brief_readiness`):** Confirms the brief is quote-ready and recommends **Quick Match** vs. **Compare Quotes** based on build complexity.

### 3. Secure Ephemeral Tokens for Client-Side Live Audio
Voice dictation and hands-free walkthroughs stream directly from the browser to Gemini Live WebSockets for ultra-low latency without ever exposing `GEMINI_API_KEY` on the client. Our `/api/live/token` route mints short-lived, single-use `authTokens` locked down with strict `liveConnectConstraints` (model, modalities, system instruction, and custom carpentry vocabulary).

### 4. True Two-Sided Marketplace Experience
Spacecraft isn't just a homeowner demo—it includes a live **Carpenter Portal** (`/carpenter`) backed by the same Firestore/store layer. Independent carpenters can register their workshop, daily labor rate, neighborhood, and specialties (receiving a visibility boost in the matching ranker), view incoming matched briefs complete with AI room previews and dimensions, and accept or counter-quote in real time.

---

## 6. Challenges & What We Learned

- **Preserving Room Geometry During Image Editing:** Early visual edits occasionally shifted window frames or floor textures. Combining a strict architectural guardrail prompt, optional hard-mask region painting (`base_image` + `mask` metadata annotations), and an automated `preview_qc` gate gave users both precision control and instant visual confidence.
- **Balancing Speed with Richness in a 1-Day Build:** Running Deep Research synchronously would have blocked the UX, while waiting on multi-turn chat history re-uploads would have slowed down iteration. Using `previous_interaction_id` for stateful chat, `background: true` for Deep Research, and 0-output-token Decisions gates kept the core loop snappy.
- **Graceful Degradation & Portability:** Adding clean fallbacks for Decisions gates and a dual-mode persistence layer (Cloud Firestore in production, local JSON + media routes in dev) made end-to-end testing and judging demos rock-solid.

---

## 7. What's Next

- **AR / LiDAR Dimension Capture:** Pair mobile depth sensing with room photos to lock millimeter-accurate wall widths before generating briefs.
- **Cut-List & Hardware BOM Export:** Generate carpenter-ready plywood sheet optimization diagrams and direct local timber-depot order carts.
- **Milestone Escrow & Site-Visit Scheduling:** Enable one-tap site measurement booking and milestone-based UPI payouts directly to independent carpenters.
- **Regional Expansion:** Extend the transparent rate card and vernacular voice support (Kannada, Hindi, Tamil, Telugu) via Gemini Live across Indian metros.

---

## 8. Project Links

- **Live Demo (Google Cloud Run):** `[Insert your deployed Cloud Run URL here]`
- **Demo Video:** `[Insert your YouTube / Loom demo link here]`
- **Source Code:** `[Insert your GitHub repository URL here]`
