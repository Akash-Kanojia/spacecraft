import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, getAdminStorage } from "./firebase-admin";
import { SEED_PROFESSIONALS } from "./seed-professionals";
import type { Professional, Project } from "./types";

const LOCAL_DATA_DIR = path.join(process.cwd(), ".spacecraft-data");
const LOCAL_PROJECTS_FILE = path.join(LOCAL_DATA_DIR, "projects.json");

const LOCAL_PROFESSIONALS_FILE = path.join(LOCAL_DATA_DIR, "professionals.json");

// Global in-memory cache (survives Next.js dev hot reloads)
const globalStore = globalThis as typeof globalThis & {
  __spacecraftProjects?: Map<string, Project>;
  __spacecraftPros?: Map<string, Professional>;
};

function getMemoryPros(): Map<string, Professional> {
  if (!globalStore.__spacecraftPros) {
    globalStore.__spacecraftPros = new Map<string, Professional>();
    for (const pro of SEED_PROFESSIONALS) {
      globalStore.__spacecraftPros.set(pro.id, pro);
    }
    try {
      if (fs.existsSync(LOCAL_PROFESSIONALS_FILE)) {
        const raw = JSON.parse(fs.readFileSync(LOCAL_PROFESSIONALS_FILE, "utf8")) as Record<string, Professional>;
        for (const [id, pro] of Object.entries(raw)) {
          globalStore.__spacecraftPros.set(id, pro);
        }
      }
    } catch {
      // Ignore corrupt local dev cache
    }
  }
  return globalStore.__spacecraftPros;
}

function flushMemoryPros() {
  try {
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    const obj = Object.fromEntries(getMemoryPros().entries());
    fs.writeFileSync(LOCAL_PROFESSIONALS_FILE, JSON.stringify(obj, null, 2));
  } catch {
    // Non-fatal
  }
}

function getMemoryProjects(): Map<string, Project> {
  if (!globalStore.__spacecraftProjects) {
    globalStore.__spacecraftProjects = new Map<string, Project>();
    try {
      if (fs.existsSync(LOCAL_PROJECTS_FILE)) {
        const raw = JSON.parse(fs.readFileSync(LOCAL_PROJECTS_FILE, "utf8")) as Record<string, Project>;
        for (const [id, project] of Object.entries(raw)) {
          globalStore.__spacecraftProjects.set(id, project);
        }
      }
    } catch {
      // Ignore corrupt local dev cache
    }
  }
  return globalStore.__spacecraftProjects;
}

function flushMemoryProjects() {
  try {
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    const obj = Object.fromEntries(getMemoryProjects().entries());
    fs.writeFileSync(LOCAL_PROJECTS_FILE, JSON.stringify(obj, null, 2));
  } catch {
    // Non-fatal in read-only runtimes
  }
}

export async function saveProject(project: Project): Promise<Project> {
  const updated: Project = { ...project, updatedAt: new Date().toISOString() };
  const db = getAdminDb();

  if (db) {
    try {
      await db.collection("projects").doc(updated.id).set(updated, { merge: true });
      return updated;
    } catch (err) {
      console.warn("Firestore saveProject failed, storing locally:", err);
    }
  }

  getMemoryProjects().set(updated.id, updated);
  flushMemoryProjects();
  return updated;
}

/**
 * Atomic partial update: writes ONLY the supplied fields so concurrent
 * requests (e.g. Google Maps Grounding, Deep Research polling, Match Quotes)
 * never overwrite each other's unrelated fields.
 */
export async function updateProjectFields(
  projectId: string,
  fields: Record<string, unknown>
): Promise<Project | null> {
  const updatedAt = new Date().toISOString();
  const db = getAdminDb();

  if (db) {
    try {
      const ref = db.collection("projects").doc(projectId);
      const cleanPatch: Record<string, unknown> = { updatedAt };
      for (const [k, v] of Object.entries(fields)) {
        cleanPatch[k] = v === undefined ? FieldValue.delete() : v;
      }
      await ref.update(cleanPatch);
      const snap = await ref.get();
      return snap.exists ? (snap.data() as Project) : null;
    } catch (err) {
      console.warn("Firestore updateProjectFields failed, falling back locally:", err);
    }
  }

  const existing = getMemoryProjects().get(projectId);
  if (!existing) return null;
  const next: Record<string, unknown> = { ...existing, updatedAt };
  for (const [k, v] of Object.entries(fields)) {
    if (k.includes(".")) {
      const [parent, child] = k.split(".");
      const parentObj = { ...((next[parent] as Record<string, unknown>) || {}) };
      if (v === undefined) delete parentObj[child];
      else parentObj[child] = v;
      next[parent] = parentObj;
    } else if (v === undefined) {
      delete next[k];
    } else {
      next[k] = v;
    }
  }
  const typed = next as unknown as Project;
  getMemoryProjects().set(projectId, typed);
  flushMemoryProjects();
  return typed;
}

export async function getProject(projectId: string): Promise<Project | null> {
  const db = getAdminDb();
  if (db) {
    try {
      const snap = await db.collection("projects").doc(projectId).get();
      if (snap.exists) {
        return snap.data() as Project;
      }
    } catch (err) {
      console.warn("Firestore getProject failed, checking local store:", err);
    }
  }
  return getMemoryProjects().get(projectId) ?? null;
}

export async function listProjects(ownerUid?: string): Promise<Project[]> {
  const db = getAdminDb();
  if (db) {
    try {
      const ref = ownerUid
        ? db.collection("projects").where("ownerUid", "==", ownerUid)
        : db.collection("projects");
      const snap = await ref.limit(20).get();
      const items = snap.docs.map((doc) => doc.data() as Project);
      return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (err) {
      console.warn("Firestore listProjects failed, checking local store:", err);
    }
  }

  const all = Array.from(getMemoryProjects().values());
  const filtered = ownerUid ? all.filter((p) => p.ownerUid === ownerUid) : all;
  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listProfessionals(): Promise<Professional[]> {
  const db = getAdminDb();
  if (db) {
    try {
      const snap = await db.collection("professionals").get();
      if (!snap.empty) {
        const all = snap.docs.map((doc) => doc.data() as Professional);
        // Sort self-registered carpenters ahead when tied
        return all.sort((a, b) =>
          (b.source === "registered" ? 1 : 0) - (a.source === "registered" ? 1 : 0)
        );
      }
      const batch = db.batch();
      for (const pro of SEED_PROFESSIONALS) {
        batch.set(db.collection("professionals").doc(pro.id), pro);
      }
      await batch.commit();
      return SEED_PROFESSIONALS;
    } catch (err) {
      console.warn("Firestore listProfessionals failed, using seeded catalog:", err);
    }
  }
  return Array.from(getMemoryPros().values());
}

export async function addProfessional(pro: Professional): Promise<Professional> {
  const db = getAdminDb();
  if (db) {
    try {
      await db.collection("professionals").doc(pro.id).set(pro, { merge: true });
      return pro;
    } catch (err) {
      console.warn("Firestore addProfessional failed, storing locally:", err);
    }
  }
  getMemoryPros().set(pro.id, pro);
  flushMemoryPros();
  return pro;
}

export async function updateProfessional(
  proId: string,
  fields: Partial<Professional>
): Promise<void> {
  const db = getAdminDb();
  if (db) {
    try {
      await db.collection("professionals").doc(proId).update(fields);
      return;
    } catch (err) {
      console.warn("Firestore updateProfessional failed:", err);
    }
  }
  const existing = getMemoryPros().get(proId);
  if (existing) {
    getMemoryPros().set(proId, { ...existing, ...fields });
    flushMemoryPros();
  }
}

export async function listPitchedJobs(): Promise<Project[]> {
  const db = getAdminDb();
  if (db) {
    try {
      const snap = await db
        .collection("projects")
        .where("status", "in", ["awaiting_carpenter", "booked"])
        .limit(30)
        .get();
      return snap.docs
        .map((doc) => doc.data() as Project)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (err) {
      console.warn("Firestore listPitchedJobs failed, checking local store:", err);
    }
  }
  return Array.from(getMemoryProjects().values())
    .filter((p) => p.status === "awaiting_carpenter" || p.status === "booked")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function storeGeneratedImage(params: {
  projectId: string;
  base64: string;
  mimeType: string;
  prefix: string;
}): Promise<string> {
  const storage = getAdminStorage();
  if (storage) {
    try {
      const ext = params.mimeType.includes("png") ? "png" : "jpg";
      const filePath = `projects/${params.projectId}/${params.prefix}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
      const bucketName =
        process.env.STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
      const bucket = bucketName ? storage.bucket(bucketName) : storage.bucket();
      const file = bucket.file(filePath);
      const buffer = Buffer.from(params.base64, "base64");
      await file.save(buffer, {
        contentType: params.mimeType,
        resumable: false,
        metadata: { cacheControl: "public, max-age=31536000, immutable" },
      });
      return `/api/media/${filePath}`;
    } catch (err) {
      console.warn("Storage upload failed, returning data URL:", err);
    }
  }
  return `data:${params.mimeType};base64,${params.base64}`;
}

export async function resolveImageAsBase64(imageUrl: string, fallbackMime = "image/jpeg"): Promise<{
  base64: string;
  mimeType: string;
}> {
  if (imageUrl.startsWith("data:")) {
    const match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) return { mimeType: match[1], base64: match[2] };
  }

  if (imageUrl.startsWith("/api/media/")) {
    const objectPath = imageUrl.slice("/api/media/".length);
    if (!objectPath.startsWith("projects/") || objectPath.includes("..")) {
      throw new Error("Invalid media object path.");
    }
    const storage = getAdminStorage();
    if (!storage) {
      throw new Error("Cloud Storage is not configured.");
    }
    const bucketName =
      process.env.STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    const bucket = bucketName ? storage.bucket(bucketName) : storage.bucket();
    const file = bucket.file(objectPath);
    const [buffer] = await file.download();
    const [metadata] = await file.getMetadata();
    return {
      base64: buffer.toString("base64"),
      mimeType: String(metadata.contentType || fallbackMime),
    };
  }

  if (imageUrl.startsWith("/")) {
    const localPath = path.join(process.cwd(), "public", imageUrl.replace(/^\/+/, ""));
    const buffer = fs.readFileSync(localPath);
    const mimeType = imageUrl.endsWith(".png")
      ? "image/png"
      : imageUrl.endsWith(".webp")
        ? "image/webp"
        : "image/jpeg";
    return { base64: buffer.toString("base64"), mimeType };
  }

  // Strict HTTPS host allowlist to prevent SSRF via arbitrary external URLs
  const parsed = new URL(imageUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS image URLs are allowed.");
  }
  const allowedHosts = ["storage.googleapis.com", "firebasestorage.googleapis.com"];
  if (
    !allowedHosts.includes(parsed.hostname) &&
    !parsed.hostname.endsWith(".firebasestorage.app")
  ) {
    throw new Error(`Disallowed image host: ${parsed.hostname}`);
  }

  const res = await fetch(parsed.toString(), { redirect: "error" });
  if (!res.ok) throw new Error(`Failed to load image: ${res.status}`);
  const arr = await res.arrayBuffer();
  return {
    base64: Buffer.from(arr).toString("base64"),
    mimeType: res.headers.get("content-type") || fallbackMime,
  };
}
