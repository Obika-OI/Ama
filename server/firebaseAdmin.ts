import type { App } from "firebase-admin/app";
import type { Firestore } from "firebase-admin/firestore";
import { FIRESTORE_DATABASE_ID, firebaseConfig } from "../src/firebaseConfig";
import { logger } from "./logger";

let cachedDb: Firestore | null = null;
let initPromise: Promise<Firestore | null> | null = null;
let unavailableUntilMs = 0;
let lastFailureReason: string | null = null;
let testOverrideDb: Firestore | null | undefined = undefined;

const UNAVAILABLE_COOLDOWN_MS = 30_000;

export function setAdminFirestoreForTests(db: Firestore | null | undefined): void {
  testOverrideDb = db;
}

export function sanitizeFirestoreDocId(rawKey: string): string {
  const normalized = String(rawKey || "")
    .trim()
    .replaceAll(":", "__")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 128);
  return normalized || "default_doc";
}

export function isAdminFirestoreUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; message?: unknown };
  const code = record.code;
  const msg = String(record.message || "");
  return (
    code === 7 ||
    code === "permission-denied" ||
    code === "PERMISSION_DENIED" ||
    code === 16 ||
    code === "unauthenticated" ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("Could not load the default credentials") ||
    msg.includes("Unable to detect a Project Id") ||
    msg.includes("ENOTFOUND metadata") ||
    msg.includes("ERR_MODULE_NOT_FOUND")
  );
}

export function markAdminFirestoreUnavailable(reason: string): void {
  unavailableUntilMs = Date.now() + UNAVAILABLE_COOLDOWN_MS;
  if (lastFailureReason !== reason) {
    lastFailureReason = reason;
    logger.warn("firebase-admin", "Server Firestore temporarily unavailable; using local store fallback", {
      reason: reason.slice(0, 180),
    });
  }
}

export function getAdminFirestoreStatus(): {
  ready: boolean;
  databaseId: string;
  cooldownActive: boolean;
} {
  return {
    ready: Boolean(testOverrideDb || cachedDb) && Date.now() >= unavailableUntilMs,
    databaseId: FIRESTORE_DATABASE_ID || "(default)",
    cooldownActive: Date.now() < unavailableUntilMs,
  };
}

export async function getAdminFirestore(): Promise<Firestore | null> {
  if (testOverrideDb !== undefined) {
    return testOverrideDb;
  }

  if (process.env.AMA_DISABLE_ADMIN_FIRESTORE === "1") {
    return null;
  }

  const projectId = String(firebaseConfig.projectId || "").trim();
  if (!projectId || projectId === "remixed-project-id") {
    return null;
  }

  if (Date.now() < unavailableUntilMs) {
    return null;
  }

  if (cachedDb) {
    return cachedDb;
  }

  if (!initPromise) {
    initPromise = (async () => {
      try {
        const [{ getApp, getApps, initializeApp }, { getFirestore }] = await Promise.all([
          import("firebase-admin/app"),
          import("firebase-admin/firestore"),
        ]);

        const app: App = getApps().length ? getApp() : initializeApp({ projectId });
        const dbId = String(FIRESTORE_DATABASE_ID || "").trim();
        const db =
          dbId && dbId !== "(default)" && dbId !== "remixed-firestore-database-id"
            ? getFirestore(app, dbId)
            : getFirestore(app);

        cachedDb = db;
        lastFailureReason = null;
        return db;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        markAdminFirestoreUnavailable(msg);
        return null;
      } finally {
        initPromise = null;
      }
    })();
  }

  return initPromise;
}

export async function runWithAdminFirestore<T>(
  opName: string,
  fn: (db: Firestore) => Promise<T>
): Promise<{ ok: true; value: T } | { ok: false }> {
  const db = await getAdminFirestore();
  if (!db) {
    return { ok: false };
  }
  try {
    const value = await fn(db);
    lastFailureReason = null;
    return { ok: true, value };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (isAdminFirestoreUnavailableError(err)) {
      markAdminFirestoreUnavailable(`${opName}: ${msg}`);
    } else {
      logger.warn("firebase-admin", `Server Firestore operation failed: ${opName}`, {
        error: msg.slice(0, 180),
      });
    }
    return { ok: false };
  }
}
