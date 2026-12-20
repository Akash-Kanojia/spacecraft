import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  signInAnonymously,
  GoogleAuthProvider,
  signInWithPopup,
  linkWithPopup,
  type Auth,
} from "firebase/auth";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || undefined;

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    (projectId ? `${projectId}.firebaseapp.com` : undefined),
  projectId,
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    (projectId ? `${projectId}.firebasestorage.app` : undefined),
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function isFirebaseClientConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.appId);
}

export function getFirebaseClientApp(): FirebaseApp | null {
  if (!isFirebaseClientConfigured()) return null;
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseClientApp();
  if (!app) return null;
  return getAuth(app);
}

export async function ensureAnonymousSession(): Promise<{
  uid: string;
  isAnonymous: boolean;
  displayName?: string | null;
  mode: "firebase" | "local";
}> {
  const auth = getFirebaseAuth();
  if (!auth) {
    // Graceful local guest identity when client Firebase config isn't injected yet
    if (typeof window !== "undefined") {
      const existing = window.localStorage.getItem("spacecraft_guest_uid");
      if (existing) {
        return { uid: existing, isAnonymous: true, mode: "local" };
      }
      const generated = `guest-${crypto.randomUUID().slice(0, 12)}`;
      window.localStorage.setItem("spacecraft_guest_uid", generated);
      return { uid: generated, isAnonymous: true, mode: "local" };
    }
    return { uid: "guest-local", isAnonymous: true, mode: "local" };
  }

  if (auth.currentUser) {
    return {
      uid: auth.currentUser.uid,
      isAnonymous: auth.currentUser.isAnonymous,
      displayName: auth.currentUser.displayName,
      mode: "firebase",
    };
  }

  const cred = await signInAnonymously(auth);
  return {
    uid: cred.user.uid,
    isAnonymous: cred.user.isAnonymous,
    displayName: cred.user.displayName,
    mode: "firebase",
  };
}

export async function signInWithGoogleOptional(): Promise<{
  uid: string;
  displayName: string | null;
  email: string | null;
} | null> {
  const auth = getFirebaseAuth();
  if (!auth) return null;
  const provider = new GoogleAuthProvider();
  // Link anonymous account when possible so the user keeps their ownerUid & projects
  const cred =
    auth.currentUser && auth.currentUser.isAnonymous
      ? await linkWithPopup(auth.currentUser, provider).catch(() =>
          signInWithPopup(auth, provider)
        )
      : await signInWithPopup(auth, provider);
  return {
    uid: cred.user.uid,
    displayName: cred.user.displayName,
    email: cred.user.email,
  };
}
