import { initializeApp, applicationDefault, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { SEED_PROFESSIONALS } from "../src/lib/seed-professionals";

async function main() {
  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT;

  if (!projectId) {
    console.error(
      "Missing project ID. Set GOOGLE_CLOUD_PROJECT or FIREBASE_PROJECT_ID to your active account's project."
    );
    process.exit(1);
  }

  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: applicationDefault(),
          projectId,
        });

  const db = getFirestore(app);
  const batch = db.batch();

  for (const pro of SEED_PROFESSIONALS) {
    const ref = db.collection("professionals").doc(pro.id);
    batch.set(ref, pro, { merge: true });
  }

  await batch.commit();
  console.log(
    `Seeded ${SEED_PROFESSIONALS.length} local Bengaluru carpenters into Firestore project "${projectId}".`
  );
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
