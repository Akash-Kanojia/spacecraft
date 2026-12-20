import { getApps, initializeApp, applicationDefault, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage, type Storage } from "firebase-admin/storage";

let adminApp: App | null = null;
let firestoreDisabled = false;

export function isCloudFirestoreEnabled(): boolean {
  if (firestoreDisabled) return false;
  return Boolean(
    process.env.USE_FIRESTORE === "true" ||
      process.env.K_SERVICE || // Automatically set on Google Cloud Run
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.FIRESTORE_EMULATOR_HOST
  );
}

export function getAdminApp(): App | null {
  if (!isCloudFirestoreEnabled()) return null;
  if (adminApp) return adminApp;

  try {
    const projectId =
      process.env.FIREBASE_PROJECT_ID ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GCLOUD_PROJECT ||
      undefined;
    adminApp =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            credential: applicationDefault(),
            ...(projectId ? { projectId } : {}),
            ...(process.env.STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || projectId
              ? {
                  storageBucket:
                    process.env.STORAGE_BUCKET ||
                    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
                    `${projectId}.firebasestorage.app`,
                }
              : {}),
          });
    return adminApp;
  } catch (err) {
    console.warn("Firebase Admin unavailable, falling back to local store:", err);
    firestoreDisabled = true;
    return null;
  }
}

let adminDb: Firestore | null = null;

export function getAdminDb(): Firestore | null {
  if (adminDb) return adminDb;
  const app = getAdminApp();
  if (!app) return null;
  try {
    const db = getFirestore(app);
    db.settings({ ignoreUndefinedProperties: true });
    adminDb = db;
    return adminDb;
  } catch (err) {
    console.warn("Firestore init failed, falling back to local store:", err);
    firestoreDisabled = true;
    return null;
  }
}

export function getAdminStorage(): Storage | null {
  const app = getAdminApp();
  if (!app) return null;
  try {
    return getStorage(app);
  } catch {
    return null;
  }
}
