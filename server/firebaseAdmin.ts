import crypto from "crypto";
import fs from "fs";
import { FIRESTORE_DATABASE_ID, firebaseConfig } from "../src/firebaseConfig";
import { decodeFirestoreFields, encodeFirestoreFields } from "./firestoreRest";
import { logger } from "./logger";

export interface AdminDocSnapshot {
  id: string;
  exists: boolean;
  data: () => Record<string, any> | undefined;
}

export interface AdminQueryDocSnapshot {
  id: string;
  ref: AdminDocRef;
  exists: true;
  data: () => Record<string, any>;
}

export interface AdminDocRef {
  id: string;
  path: string;
  get: () => Promise<AdminDocSnapshot>;
  set: (data: Record<string, any>, opts?: { merge?: boolean }) => Promise<void>;
  delete: () => Promise<void>;
}

export interface AdminQueryResult {
  docs: AdminQueryDocSnapshot[];
  empty: boolean;
}

export interface AdminQuery {
  orderBy: (field: string, dir?: "asc" | "desc") => AdminQuery;
  limit: (n: number) => AdminQuery;
  get: () => Promise<AdminQueryResult>;
}

export interface AdminCollectionRef {
  doc: (docId: string) => AdminDocRef;
  orderBy: (field: string, dir?: "asc" | "desc") => AdminQuery;
  limit: (n: number) => AdminQuery;
}

export interface AdminTransaction {
  get: (ref: AdminDocRef) => Promise<AdminDocSnapshot>;
  set: (ref: AdminDocRef, data: Record<string, any>, opts?: { merge?: boolean }) => void;
}

export interface AdminWriteBatch {
  set: (ref: AdminDocRef, data: Record<string, any>, opts?: { merge?: boolean }) => void;
  delete: (ref: AdminDocRef) => void;
  commit: () => Promise<void>;
}

export interface AdminFirestoreClient {
  collection: (colPath: string) => AdminCollectionRef;
  runTransaction: <T>(fn: (tx: AdminTransaction) => Promise<T>) => Promise<T>;
  batch: () => AdminWriteBatch;
}

interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface CachedAccessToken {
  token: string;
  expiresAtMs: number;
  credentialKey: string;
}

let cachedDb: AdminFirestoreClient | null = null;
let cachedDbKey = "";
let initPromise: Promise<AdminFirestoreClient | null> | null = null;
let unavailableUntilMs = 0;
let lastFailureReason: string | null = null;
let testOverrideDb: AdminFirestoreClient | null | undefined = undefined;
let cachedAccessToken: CachedAccessToken | null = null;

const UNAVAILABLE_COOLDOWN_MS = 30_000;
const REQUEST_TIMEOUT_MS = 6000;
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const DATASTORE_SCOPE = "https://www.googleapis.com/auth/datastore";
const METADATA_TOKEN_URL =
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";

export function setAdminFirestoreForTests(db: AdminFirestoreClient | null | undefined): void {
  testOverrideDb = db;
}

export function resetAdminAuthCacheForTests(): void {
  cachedAccessToken = null;
  cachedDb = null;
  cachedDbKey = "";
  unavailableUntilMs = 0;
  lastFailureReason = null;
}

export function sanitizeFirestoreDocId(rawKey: string): string {
  const normalized = String(rawKey || "")
    .trim()
    .replaceAll(":", "__")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 128);
  return normalized || "default_doc";
}

function getErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const status = (err as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

export function isAdminFirestoreUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; message?: unknown; status?: unknown };
  const code = record.code;
  const status = record.status;
  const msg = String(record.message || "");
  return (
    status === 401 ||
    status === 403 ||
    code === 7 ||
    code === "permission-denied" ||
    code === "PERMISSION_DENIED" ||
    code === 16 ||
    code === "unauthenticated" ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("Could not load the default credentials") ||
    msg.includes("Unable to detect a Project Id") ||
    msg.includes("ENOTFOUND metadata") ||
    msg.includes("metadata.google.internal")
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

function createUnavailableError(message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = "unauthenticated";
  return err;
}

function readServiceAccountFromEnv(): { creds: ServiceAccountCredentials; key: string } | null {
  const credPath = String(process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim();
  if (credPath) {
    if (!fs.existsSync(credPath)) {
      throw createUnavailableError("Could not load the default credentials: GOOGLE_APPLICATION_CREDENTIALS file not found");
    }
    const raw = fs.readFileSync(credPath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ServiceAccountCredentials>;
    if (!parsed.client_email || !parsed.private_key) {
      throw createUnavailableError("Could not load the default credentials: service account JSON missing client_email or private_key");
    }
    return {
      creds: {
        client_email: String(parsed.client_email),
        private_key: String(parsed.private_key),
        token_uri: String(parsed.token_uri || DEFAULT_TOKEN_URI),
      },
      key: `file:${credPath}:${parsed.client_email}`,
    };
  }

  const inlineJson = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (inlineJson) {
    const parsed = JSON.parse(inlineJson) as Partial<ServiceAccountCredentials>;
    if (!parsed.client_email || !parsed.private_key) {
      throw createUnavailableError("Could not load the default credentials: inline service account JSON is invalid");
    }
    return {
      creds: {
        client_email: String(parsed.client_email),
        private_key: String(parsed.private_key),
        token_uri: String(parsed.token_uri || DEFAULT_TOKEN_URI),
      },
      key: `env:${parsed.client_email}`,
    };
  }

  return null;
}

function signServiceAccountJwt(creds: ServiceAccountCredentials): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const tokenUri = creds.token_uri || DEFAULT_TOKEN_URI;
  const payloadB64 = Buffer.from(
    JSON.stringify({
      iss: creds.client_email,
      scope: DATASTORE_SCOPE,
      aud: tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  ).toString("base64url");
  const unsigned = `${headerB64}.${payloadB64}`;
  const signatureB64 = crypto.createSign("RSA-SHA256").update(unsigned).sign(creds.private_key, "base64url");
  return `${unsigned}.${signatureB64}`;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMetadataServerToken(): Promise<{ token: string; expiresInSec: number }> {
  let res: Response;
  try {
    res = await fetchWithTimeout(
      METADATA_TOKEN_URL,
      { method: "GET", headers: { "Metadata-Flavor": "Google" } },
      1200
    );
  } catch {
    throw createUnavailableError("Could not load the default credentials");
  }
  if (!res.ok) {
    throw createUnavailableError(`Could not load the default credentials (metadata HTTP ${res.status})`);
  }
  const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== "string" || !body.access_token) {
    throw createUnavailableError("Could not load the default credentials (empty metadata token)");
  }
  return {
    token: body.access_token,
    expiresInSec: Number(body.expires_in || 3600),
  };
}

async function exchangeJwtForAccessToken(creds: ServiceAccountCredentials): Promise<{ token: string; expiresInSec: number }> {
  const assertion = signServiceAccountJwt(creds);
  const tokenUri = creds.token_uri || DEFAULT_TOKEN_URI;
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const res = await fetchWithTimeout(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw createUnavailableError(`Service account token exchange failed (HTTP ${res.status}): ${errText.slice(0, 120)}`);
  }

  const parsed = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof parsed.access_token !== "string" || !parsed.access_token) {
    throw createUnavailableError("Service account token exchange returned empty access_token");
  }
  return {
    token: parsed.access_token,
    expiresInSec: Number(parsed.expires_in || 3600),
  };
}

async function getAdminAccessToken(): Promise<string> {
  const serviceAccount = readServiceAccountFromEnv();
  const credentialKey = serviceAccount ? serviceAccount.key : "metadata";

  if (
    cachedAccessToken &&
    cachedAccessToken.credentialKey === credentialKey &&
    Date.now() < cachedAccessToken.expiresAtMs - 120_000
  ) {
    return cachedAccessToken.token;
  }

  const acquired = serviceAccount
    ? await exchangeJwtForAccessToken(serviceAccount.creds)
    : await fetchMetadataServerToken();

  const ttlMs = Math.max(60, acquired.expiresInSec) * 1000;
  cachedAccessToken = {
    token: acquired.token,
    expiresAtMs: Date.now() + ttlMs,
    credentialKey,
  };
  return acquired.token;
}

function normalizePathSegments(rawPath: string): string[] {
  return String(rawPath || "")
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);
}

function encodeDocumentPath(segments: string[]): string {
  return segments.map((seg) => encodeURIComponent(seg)).join("/");
}

function buildUpdateMaskFieldPath(fieldName: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(fieldName)
    ? fieldName
    : `\`${fieldName.replaceAll("`", "\\`")}\``;
}

function createRestAdminFirestore(projectId: string, databaseId: string): AdminFirestoreClient {
  const cleanDbId =
    databaseId && databaseId !== "remixed-firestore-database-id" ? databaseId : "(default)";
  const databasePath = `projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(cleanDbId)}`;
  const documentsResourcePrefix = `projects/${projectId}/databases/${cleanDbId}/documents`;
  const documentsBaseUrl = `https://firestore.googleapis.com/v1/${databasePath}/documents`;

  const requestJson = async <T>(
    url: string,
    init: RequestInit,
    allow404 = false
  ): Promise<{ status: number; data: T | null }> => {
    let token = await getAdminAccessToken();
    const doFetch = (bearer: string) =>
      fetchWithTimeout(url, {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${bearer}`,
        },
      });

    let res = await doFetch(token);
    if (res.status === 401) {
      cachedAccessToken = null;
      token = await getAdminAccessToken();
      res = await doFetch(token);
    }

    if (allow404 && res.status === 404) {
      return { status: 404, data: null };
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      const err = new Error(`Firestore REST HTTP ${res.status}: ${text.slice(0, 180)}`) as Error & {
        status: number;
      };
      err.status = res.status;
      throw err;
    }

    const text = await res.text().catch(() => "");
    const data = text ? (JSON.parse(text) as T) : null;
    return { status: res.status, data };
  };

  const makeDocRef = (colPath: string, docId: string): AdminDocRef => {
    const colSegments = normalizePathSegments(colPath);
    const allSegments = [...colSegments, String(docId).trim()];
    const relPath = allSegments.join("/");
    const encodedRelPath = encodeDocumentPath(allSegments);
    const docUrl = `${documentsBaseUrl}/${encodedRelPath}`;

    return {
      id: String(docId).trim(),
      path: relPath,
      async get(): Promise<AdminDocSnapshot> {
        const res = await requestJson<{ fields?: Record<string, any> }>(docUrl, { method: "GET" }, true);
        if (res.status === 404 || !res.data) {
          return {
            id: String(docId).trim(),
            exists: false,
            data: () => undefined,
          };
        }
        const decoded = decodeFirestoreFields(res.data.fields);
        return {
          id: String(docId).trim(),
          exists: true,
          data: () => decoded,
        };
      },
      async set(data: Record<string, any>, opts?: { merge?: boolean }): Promise<void> {
        const fields = encodeFirestoreFields(data);
        const params = new URLSearchParams();
        if (opts?.merge) {
          const keys = Object.keys(fields);
          if (keys.length === 0) return;
          for (const key of keys) {
            params.append("updateMask.fieldPaths", buildUpdateMaskFieldPath(key));
          }
        }
        const qs = params.toString();
        await requestJson(`${docUrl}${qs ? `?${qs}` : ""}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fields }),
        });
      },
      async delete(): Promise<void> {
        await requestJson(docUrl, { method: "DELETE" }, true);
      },
    };
  };

  const makeQuery = (
    colPath: string,
    orderField?: string,
    orderDir?: "asc" | "desc",
    limitCount?: number
  ): AdminQuery => ({
    orderBy(field: string, dir: "asc" | "desc" = "asc") {
      return makeQuery(colPath, field, dir, limitCount);
    },
    limit(n: number) {
      return makeQuery(colPath, orderField, orderDir, n);
    },
    async get(): Promise<AdminQueryResult> {
      const segments = normalizePathSegments(colPath);
      const collectionId = segments[segments.length - 1] || colPath;
      const parentSegments = segments.slice(0, -1);
      const parentUrl =
        parentSegments.length > 0
          ? `${documentsBaseUrl}/${encodeDocumentPath(parentSegments)}:runQuery`
          : `${documentsBaseUrl}:runQuery`;

      const structuredQuery: Record<string, any> = {
        from: [{ collectionId }],
      };
      if (orderField) {
        structuredQuery.orderBy = [
          {
            field: { fieldPath: buildUpdateMaskFieldPath(orderField) },
            direction: orderDir === "desc" ? "DESCENDING" : "ASCENDING",
          },
        ];
      }
      if (typeof limitCount === "number" && limitCount > 0) {
        structuredQuery.limit = Math.min(Math.floor(limitCount), 500);
      }

      const res = await requestJson<
        Array<{ document?: { name?: string; fields?: Record<string, any> } }>
      >(parentUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ structuredQuery }),
      });

      const docs: AdminQueryDocSnapshot[] = [];
      for (const row of res.data || []) {
        if (!row.document) continue;
        const nameParts = String(row.document.name || "").split("/");
        const id = nameParts[nameParts.length - 1] || "";
        if (!id) continue;
        const decoded = decodeFirestoreFields(row.document.fields);
        docs.push({
          id,
          ref: makeDocRef(colPath, id),
          exists: true,
          data: () => decoded,
        });
      }
      return { docs, empty: docs.length === 0 };
    },
  });

  const buildWriteOp = (ref: AdminDocRef, data: Record<string, any>, opts?: { merge?: boolean }) => {
    const fields = encodeFirestoreFields(data);
    const write: Record<string, any> = {
      update: {
        name: `${documentsResourcePrefix}/${ref.path}`,
        fields,
      },
    };
    if (opts?.merge) {
      write.updateMask = {
        fieldPaths: Object.keys(fields).map(buildUpdateMaskFieldPath),
      };
    }
    return write;
  };

  return {
    collection(colPath: string): AdminCollectionRef {
      return {
        doc: (docId: string) => makeDocRef(colPath, docId),
        orderBy: (field: string, dir: "asc" | "desc" = "asc") => makeQuery(colPath, field, dir),
        limit: (n: number) => makeQuery(colPath, undefined, undefined, n),
      };
    },

    async runTransaction<T>(fn: (tx: AdminTransaction) => Promise<T>): Promise<T> {
      const maxTxAttempts = 2;
      for (let attempt = 1; attempt <= maxTxAttempts; attempt += 1) {
        const beginRes = await requestJson<{ transaction?: string }>(`${documentsBaseUrl}:beginTransaction`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ options: { readWrite: {} } }),
        });

        const txId = beginRes.data?.transaction;
        if (!txId) {
          throw new Error("Firestore beginTransaction returned empty transaction handle");
        }

        const writes: Array<Record<string, any>> = [];
        const tx: AdminTransaction = {
          async get(ref: AdminDocRef): Promise<AdminDocSnapshot> {
            const encodedRel = encodeDocumentPath(normalizePathSegments(ref.path));
            const readUrl = `${documentsBaseUrl}/${encodedRel}?transaction=${encodeURIComponent(txId)}`;
            const snapRes = await requestJson<{ fields?: Record<string, any> }>(readUrl, { method: "GET" }, true);
            if (snapRes.status === 404 || !snapRes.data) {
              return { id: ref.id, exists: false, data: () => undefined };
            }
            const decoded = decodeFirestoreFields(snapRes.data.fields);
            return { id: ref.id, exists: true, data: () => decoded };
          },
          set(ref: AdminDocRef, data: Record<string, any>, opts?: { merge?: boolean }) {
            if (opts?.merge && Object.keys(data).length === 0) return;
            writes.push(buildWriteOp(ref, data, opts));
          },
        };

        try {
          const result = await fn(tx);
          await requestJson(`${documentsBaseUrl}:commit`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ transaction: txId, writes }),
          });
          return result;
        } catch (err) {
          await requestJson(
            `${documentsBaseUrl}:rollback`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ transaction: txId }),
            },
            true
          ).catch(() => {});

          if (getErrorStatus(err) === 409 && attempt < maxTxAttempts) {
            continue;
          }
          throw err;
        }
      }
      throw new Error("Firestore transaction failed after retry");
    },

    batch(): AdminWriteBatch {
      const writes: Array<Record<string, any>> = [];
      return {
        set(ref: AdminDocRef, data: Record<string, any>, opts?: { merge?: boolean }) {
          if (opts?.merge && Object.keys(data).length === 0) return;
          writes.push(buildWriteOp(ref, data, opts));
        },
        delete(ref: AdminDocRef) {
          writes.push({
            delete: `${documentsResourcePrefix}/${ref.path}`,
          });
        },
        async commit(): Promise<void> {
          if (writes.length === 0) return;
          await requestJson(`${documentsBaseUrl}:commit`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ writes }),
          });
        },
      };
    },
  };
}

export async function getAdminFirestore(): Promise<AdminFirestoreClient | null> {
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

  const dbId = String(FIRESTORE_DATABASE_ID || "").trim() || "(default)";
  const clientKey = `${projectId}:${dbId}`;
  if (cachedDb && cachedDbKey === clientKey) {
    return cachedDb;
  }

  if (!initPromise) {
    initPromise = (async () => {
      try {
        await getAdminAccessToken();
        const db = createRestAdminFirestore(projectId, dbId);
        cachedDb = db;
        cachedDbKey = clientKey;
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
  fn: (db: AdminFirestoreClient) => Promise<T>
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
