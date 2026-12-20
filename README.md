# Spacecraft

> **Your vision. Local talent. Limitless possibilities.**

AI-powered custom furniture design and local carpenter marketplace POC built on Google AI and Google Cloud for a 1-day hackathon.

## Google Stack Used
- **`gemini-4-hydrogen`** (`@google/genai` `v1beta` Interactions API): Multi-turn multimodal room analysis, structured Project Brief generation, match rationales, and **Grounding with Google Maps** discovery.
- **`gemini-nano-banana-3`**: High-precision in-room visual preview editing (`1K`/`2K`) with optional hard-mask wall/corner painting.
- **`gemini-decision-2`** (Decisions API): Calibrated, 0-output-token quality & routing gates (upload triage + trade routing, preview visual QC, brief readiness + Quick Match vs Compare Quotes recommendation).
- **`gemini-transcribe-live-1`** & **`gemini-4-live`**: Real-time WebSocket `SMART` voice dictation (with carpentry vocabulary) and hands-free bidirectional voice walkthrough using server-minted ephemeral `authTokens`.
- **`deep-research-preview-04-2026`** (optional stretch): Background material cost & buyer's guide agent.
- **Google Cloud Run** + **Secret Manager** + **Cloud Firestore** + **Firebase Storage** + **Firebase Auth** (anonymous-first with optional Google Sign-In linking).

## Local Development

```bash
cp .env.example .env.local
# Add your paid-tier GEMINI_API_KEY (and optional Firebase client keys) to .env.local
npm install
npm run dev
```

Open `http://localhost:3000`. Note:
- If `GEMINI_API_KEY` is missing, landing/upload/sample rooms work, while AI generation endpoints return a clear error banner.
- Locally (without `USE_FIRESTORE=true` / GCP credentials), projects persist to `.spacecraft-data/projects.json` and the 12 seeded Bengaluru carpenters load from `src/lib/seed-professionals.ts`.

## Tests & Typecheck

```bash
npm run typecheck
npm test
npm run build
```

## Deploy to Google Cloud Run (Active Account Project & Region)

`scripts/deploy-cloudrun.sh` reads your active `gcloud config` project and region (no hardcoded project ID or region):

```bash
gcloud auth login
gcloud config set project <YOUR_ACTIVE_PROJECT_ID>
gcloud config set run/region <YOUR_ACTIVE_REGION>
export GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>

./scripts/deploy-cloudrun.sh
```

After deployment:
1. Seed the local carpenter catalog into Firestore (optional — the app also auto-seeds on first match if the collection is empty):
   ```bash
   export GOOGLE_CLOUD_PROJECT=$(gcloud config get-value project)
   npm run seed
   ```
2. Deploy Firestore & Storage rules via Firebase CLI:
   ```bash
   npx -y firebase-tools@latest deploy --only firestore,storage --project $(gcloud config get-value project)
   ```
3. Run the smoke test against your deployed HTTPS URL:
   ```bash
   BASE_URL=<CLOUD_RUN_URL> RUN_GENERATION=true npx tsx scripts/smoke-test.ts
   ```
4. After judging, scale down idle instances:
   ```bash
   gcloud run services update spacecraft --region $(gcloud config get-value run/region) --min-instances 0
   ```
