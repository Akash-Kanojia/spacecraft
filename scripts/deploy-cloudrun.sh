#!/usr/bin/env bash
set -euo pipefail

# Deploy Spacecraft to Google Cloud Run using the active account's project & region.
# Never hardcodes a project ID or region.

PROJECT_ID="${GOOGLE_CLOUD_PROJECT:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${GCP_REGION:-$(gcloud config get-value run/region 2>/dev/null || true)}"
if [[ -z "${REGION}" || "${REGION}" == "(unset)" ]]; then
  REGION="$(gcloud config get-value compute/region 2>/dev/null || true)"
fi
SERVICE_NAME="${SERVICE_NAME:-spacecraft}"

if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "(unset)" ]]; then
  echo "ERROR: No active GCP project found. Run: gcloud config set project <YOUR_PROJECT_ID>" >&2
  exit 1
fi

if [[ -z "${REGION}" || "${REGION}" == "(unset)" ]]; then
  echo "ERROR: No active region found. Run: gcloud config set run/region <YOUR_REGION> (or export GCP_REGION)" >&2
  exit 1
fi

BUCKET_NAME="${STORAGE_BUCKET:-spacecraft-media-${PROJECT_ID}}"

echo "Deploying '${SERVICE_NAME}' to Cloud Run"
echo "  Project: ${PROJECT_ID}"
echo "  Region:  ${REGION}"
echo "  Bucket:  ${BUCKET_NAME}"

# Ensure required APIs are enabled on the active project
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  firestore.googleapis.com \
  storage.googleapis.com \
  cloudresourcemanager.googleapis.com \
  --project="${PROJECT_ID}"

# Ensure Firestore (default) Native database exists
if ! gcloud firestore databases describe --database="(default)" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  echo "Creating Firestore (default) database in ${REGION}..."
  gcloud firestore databases create \
    --database="(default)" \
    --location="${REGION}" \
    --type=firestore-native \
    --project="${PROJECT_ID}"
fi

# Ensure Cloud Storage bucket exists (uniform bucket-level access; served via /api/media proxy)
if ! gcloud storage buckets describe "gs://${BUCKET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  echo "Creating Cloud Storage bucket gs://${BUCKET_NAME} in ${REGION}..."
  gcloud storage buckets create "gs://${BUCKET_NAME}" \
    --location="${REGION}" \
    --uniform-bucket-level-access \
    --project="${PROJECT_ID}"
fi

# Create or update GEMINI_API_KEY in Secret Manager if provided in shell
if [[ -n "${GEMINI_API_KEY:-}" ]]; then
  if gcloud secrets describe GEMINI_API_KEY --project="${PROJECT_ID}" >/dev/null 2>&1; then
    printf "%s" "${GEMINI_API_KEY}" | gcloud secrets versions add GEMINI_API_KEY --data-file=- --project="${PROJECT_ID}"
  else
    printf "%s" "${GEMINI_API_KEY}" | gcloud secrets create GEMINI_API_KEY --replication-policy="automatic" --data-file=- --project="${PROJECT_ID}"
  fi
elif ! gcloud secrets describe GEMINI_API_KEY --project="${PROJECT_ID}" >/dev/null 2>&1; then
  echo "ERROR: GEMINI_API_KEY secret does not exist in ${PROJECT_ID}. Export GEMINI_API_KEY or create the secret first." >&2
  exit 1
fi

# Ensure the default Compute Engine service account can read GEMINI_API_KEY
PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")"
COMPUTE_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --project="${PROJECT_ID}" \
  --member="serviceAccount:${COMPUTE_SA}" \
  --role="roles/secretmanager.secretAccessor" \
  --quiet >/dev/null

# Deploy from source with 300s timeout (required for Nano Banana 3) and Secret Manager binding
gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --allow-unauthenticated \
  --memory 1Gi \
  --cpu 1 \
  --timeout 300 \
  --min-instances 1 \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest" \
  --set-env-vars "GOOGLE_CLOUD_PROJECT=${PROJECT_ID},FIREBASE_PROJECT_ID=${PROJECT_ID},GCP_REGION=${REGION},USE_FIRESTORE=true,STORAGE_BUCKET=${BUCKET_NAME},NEXT_PUBLIC_FIREBASE_PROJECT_ID=${PROJECT_ID}"

echo ""
echo "Deployment complete. Service URL:"
gcloud run services describe "${SERVICE_NAME}" --project="${PROJECT_ID}" --region="${REGION}" --format="value(status.url)"
echo ""
echo "Tip: Remember to set --min-instances 0 after the demo to avoid idle charges."
