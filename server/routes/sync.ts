import crypto from "crypto";
import path from "path";
import { Router, type Response } from "express";
import {
  type AuthenticatedRequest,
  createRateLimiter,
  extractBearerToken,
  requireAuth,
} from "../auth";
import {
  firestoreRestGetDoc,
  firestoreRestPatchDoc,
  verifyVillageMembershipViaFirestore,
} from "../firestoreRest";
import {
  getServerDataDir,
  readAtomicJsonFile,
  writeAtomicJsonFile,
} from "../store";

const router = Router();
const syncRateLimiter = createRateLimiter({ maxRequests: 25, windowMs: 60_000, scope: "sync" });
const keyRateLimiter = createRateLimiter({ maxRequests: 40, windowMs: 60_000, scope: "crypto-keys" });
const SYNC_KEY_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;
const CRYPTO_KEY_PATTERN = /^[a-zA-Z0-9_-]{20,128}$/;

const WRAPPED_KEY_PATTERN = /^enc_wrap_v1:[A-Za-z0-9_-]{16,64}:[A-Za-z0-9_-]{12,32}:[A-Za-z0-9_-]{16,32000}$/;

interface PersistedSyncSnapshot {
  payload: Record<string, any>;
  ownerUid: string;
  updatedAt: string;
}

interface CryptoKeyStoreData {
  workspaceKeys: Record<
    string,
    {
      workspaceKey?: string;
      wrappedBundle?: string;
      isZeroKnowledgeWrapped?: boolean;
      updatedAt: string;
    }
  >;
  villageKeys: Record<
    string,
    {
      key?: string;
      wrappedKey?: string;
      isZeroKnowledgeWrapped?: boolean;
      ownerUid: string;
      updatedAt: string;
    }
  >;
}

const SYNC_SNAPSHOTS_FILE = path.join(getServerDataDir(), "ama_sync_snapshots.json");
const CRYPTO_KEYS_FILE = path.join(getServerDataDir(), "ama_crypto_keys.json");

function loadSyncSnapshots(): Record<string, PersistedSyncSnapshot> {
  return readAtomicJsonFile<Record<string, PersistedSyncSnapshot>>(SYNC_SNAPSHOTS_FILE, {});
}

function saveSyncSnapshots(store: Record<string, PersistedSyncSnapshot>): void {
  // Keep up to 1,000 most recent snapshots cleanly on disk
  const entries = Object.entries(store);
  if (entries.length > 1000) {
    entries.sort(
      (a, b) => new Date(b[1].updatedAt || 0).getTime() - new Date(a[1].updatedAt || 0).getTime()
    );
    const trimmed = Object.fromEntries(entries.slice(0, 1000));
    writeAtomicJsonFile(SYNC_SNAPSHOTS_FILE, trimmed, 0o600);
    return;
  }
  writeAtomicJsonFile(SYNC_SNAPSHOTS_FILE, store, 0o600);
}

function loadCryptoKeyStore(): CryptoKeyStoreData {
  const raw = readAtomicJsonFile<Partial<CryptoKeyStoreData>>(CRYPTO_KEYS_FILE, {});
  return {
    workspaceKeys: raw.workspaceKeys && typeof raw.workspaceKeys === "object" ? raw.workspaceKeys : {},
    villageKeys: raw.villageKeys && typeof raw.villageKeys === "object" ? raw.villageKeys : {},
  };
}

function saveCryptoKeyStore(store: CryptoKeyStoreData): void {
  writeAtomicJsonFile(CRYPTO_KEYS_FILE, store, 0o600);
}

const persistedSyncSnapshots = loadSyncSnapshots();
const persistedCryptoKeys = loadCryptoKeyStore();

router.get("/api/monitor/ice-config", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.isSuperAdmin) {
    return res.status(403).json({ error: "Super Admin cannot access Care Village monitor relays." });
  }

  const iceServers: Array<{ urls: string | string[] }> = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];

  return res.json({
    iceServers,
    iceCandidatePoolSize: 6,
    bundlePolicy: "max-bundle",
    rtcpMuxPolicy: "require",
    wssRelayEnabled: true,
    zeroKnowledgeRelay: true,
  });
});

router.get("/api/crypto/workspace-key", requireAuth, keyRateLimiter, (req: AuthenticatedRequest, res: Response) => {
  if (!req.authUid || req.isSuperAdmin) {
    return res.status(403).json({ error: "Authorized parent or caregiver account required." });
  }
  const entry = persistedCryptoKeys.workspaceKeys[req.authUid];
  const villageKeys: Record<string, string> = {};
  const wrappedVillageKeys: Record<string, string> = {};
  for (const [vt, rec] of Object.entries(persistedCryptoKeys.villageKeys)) {
    if (rec?.ownerUid === req.authUid) {
      if (typeof rec.wrappedKey === "string") {
        wrappedVillageKeys[vt] = rec.wrappedKey;
      } else if (typeof rec.key === "string") {
        villageKeys[vt] = rec.key;
      }
    }
  }
  return res.json({
    workspaceKey: entry?.isZeroKnowledgeWrapped ? null : entry?.workspaceKey || null,
    wrappedBundle: entry?.wrappedBundle || null,
    isZeroKnowledgeWrapped: Boolean(entry?.isZeroKnowledgeWrapped && entry?.wrappedBundle),
    villageKeys,
    wrappedVillageKeys,
    updatedAt: entry?.updatedAt || null,
  });
});

router.post("/api/crypto/workspace-key", requireAuth, keyRateLimiter, (req: AuthenticatedRequest, res: Response) => {
  if (!req.authUid || req.isSuperAdmin) {
    return res.status(403).json({ error: "Authorized parent or caregiver account required." });
  }
  const wrappedBundle = String(req.body?.wrappedBundle || "").trim();
  const workspaceKey = String(req.body?.workspaceKey || "").trim();

  if (wrappedBundle) {
    if (!WRAPPED_KEY_PATTERN.test(wrappedBundle)) {
      return res.status(400).json({ error: "Invalid zero-knowledge wrapped key envelope format." });
    }
    persistedCryptoKeys.workspaceKeys[req.authUid] = {
      wrappedBundle,
      isZeroKnowledgeWrapped: true,
      updatedAt: new Date().toISOString(),
    };
    // Purge any legacy plaintext workspace/village keys owned by this user once zero-knowledge wrapping is active
    for (const [vt, rec] of Object.entries(persistedCryptoKeys.villageKeys)) {
      if (rec?.ownerUid === req.authUid && rec.key && !rec.wrappedKey) {
        delete persistedCryptoKeys.villageKeys[vt];
      }
    }
    saveCryptoKeyStore(persistedCryptoKeys);
    return res.json({ success: true, isZeroKnowledgeWrapped: true });
  }

  if (!CRYPTO_KEY_PATTERN.test(workspaceKey)) {
    return res.status(400).json({ error: "Invalid workspace encryption key or wrapped bundle format." });
  }
  const existing = persistedCryptoKeys.workspaceKeys[req.authUid];
  if (existing?.isZeroKnowledgeWrapped && existing.wrappedBundle) {
    return res.status(409).json({
      error: "Zero-knowledge wrapped vault is active; upload a passphrase-wrapped bundle instead of a raw key.",
    });
  }
  persistedCryptoKeys.workspaceKeys[req.authUid] = {
    workspaceKey,
    isZeroKnowledgeWrapped: false,
    updatedAt: new Date().toISOString(),
  };
  saveCryptoKeyStore(persistedCryptoKeys);
  return res.json({ success: true, isZeroKnowledgeWrapped: false });
});

router.get(
  "/api/crypto/village-key/:villageToken",
  requireAuth,
  keyRateLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUid || req.isSuperAdmin) {
      return res.status(403).json({ error: "Authorized Care Village member required." });
    }
    const villageToken = String(req.params.villageToken || "").trim();
    if (!SYNC_KEY_PATTERN.test(villageToken)) {
      return res.status(400).json({ error: "Invalid village token." });
    }
    const record = persistedCryptoKeys.villageKeys[villageToken];
    if (!record) {
      return res.status(404).json({ error: "Village encryption key not registered." });
    }
    if (record.ownerUid !== req.authUid) {
      const idToken = extractBearerToken(req);
      const membership = await verifyVillageMembershipViaFirestore(villageToken, req.authUid, idToken);
      if (!membership.allowed) {
        return res.status(403).json({ error: membership.reason || "Care Village key access denied." });
      }
    }
    return res.json({
      key: record.isZeroKnowledgeWrapped ? null : record.key || null,
      wrappedKey: record.wrappedKey || null,
      isZeroKnowledgeWrapped: Boolean(record.isZeroKnowledgeWrapped && record.wrappedKey),
      updatedAt: record.updatedAt,
    });
  }
);

router.post(
  "/api/crypto/village-key/:villageToken",
  requireAuth,
  keyRateLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUid || req.isSuperAdmin) {
      return res.status(403).json({ error: "Authorized Care Village owner required." });
    }
    const villageToken = String(req.params.villageToken || "").trim();
    const wrappedKey = String(req.body?.wrappedKey || "").trim();
    const key = String(req.body?.key || "").trim();
    if (!SYNC_KEY_PATTERN.test(villageToken) || (!WRAPPED_KEY_PATTERN.test(wrappedKey) && !CRYPTO_KEY_PATTERN.test(key))) {
      return res.status(400).json({ error: "Invalid village token or encryption key." });
    }
    const existing = persistedCryptoKeys.villageKeys[villageToken];
    if (existing && existing.ownerUid !== req.authUid) {
      const idToken = extractBearerToken(req);
      const membership = await verifyVillageMembershipViaFirestore(villageToken, req.authUid, idToken);
      if (!membership.allowed) {
        return res.status(403).json({ error: "Only the Care Village owner can rotate this key." });
      }
    }
    if (wrappedKey) {
      persistedCryptoKeys.villageKeys[villageToken] = {
        wrappedKey,
        isZeroKnowledgeWrapped: true,
        ownerUid: existing?.ownerUid || req.authUid,
        updatedAt: new Date().toISOString(),
      };
    } else {
      persistedCryptoKeys.villageKeys[villageToken] = {
        key,
        isZeroKnowledgeWrapped: false,
        ownerUid: existing?.ownerUid || req.authUid,
        updatedAt: new Date().toISOString(),
      };
    }
    saveCryptoKeyStore(persistedCryptoKeys);
    return res.json({ success: true, isZeroKnowledgeWrapped: Boolean(wrappedKey) });
  }
);

router.post("/api/village/invite", requireAuth, syncRateLimiter, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.isSuperAdmin) {
      return res.status(403).json({ error: "Super Admin enters for monitoring only and cannot create or join a Care Village." });
    }
    const { babyName = "Baby", role = "nanny", inviterName = "Parent", villageId = "" } = req.body || {};
    const requestedRole = String(role).toLowerCase();
    if (requestedRole !== "family" && requestedRole !== "nanny") {
      return res.status(400).json({ error: "Village invite links can only grant family or nanny roles." });
    }

    const safeBabyName = String(babyName).trim().slice(0, 80);
    const safeInviterName = String(inviterName).trim().slice(0, 80);
    const randomSuffix = crypto.randomBytes(8).toString("hex");
    const token = `VILLAGE_${requestedRole.toUpperCase()}_${randomSuffix}`;
    const safeVillageId = String(villageId).replaceAll(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || token;

    const rawAppUrl = String(process.env.APP_URL || "").trim();
    let appUrlEnd = rawAppUrl.length;
    while (appUrlEnd > 0 && rawAppUrl.charCodeAt(appUrlEnd - 1) === 47) appUrlEnd--;
    const configuredAppUrl = rawAppUrl.slice(0, appUrlEnd);
    const forwardedProto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const forwardedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    const baseAppUrl = configuredAppUrl || (forwardedHost ? `${forwardedProto}://${forwardedHost}` : "");
    const ownerParam = req.authUid ? `&owner=${encodeURIComponent(req.authUid)}` : "";
    const invitePath = `/#role=${requestedRole}${ownerParam}&village=${encodeURIComponent(safeVillageId)}&baby=${encodeURIComponent(safeBabyName)}`;
    const inviteLink = baseAppUrl ? `${baseAppUrl}${invitePath}` : invitePath;

    return res.json({
      success: true,
      token,
      inviteLink,
      role: requestedRole,
      babyName: safeBabyName,
      inviterName: safeInviterName,
      permissions: {
        canLogCare: true,
        canViewDiary: requestedRole === "family",
        canEditSettings: false,
        canPurgeData: false,
      },
      createdAt: new Date().toISOString(),
    });
  } catch {
    return res.status(500).json({ error: "Failed to generate village invite link." });
  }
});

router.post("/api/sync/backup", requireAuth, syncRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.isSuperAdmin) {
      return res.status(403).json({ error: "Super Admin enters for monitoring only and cannot create or join a Care Village." });
    }
    const syncKey = String(req.body?.syncKey || "");
    const data = req.body?.data;
    if (!SYNC_KEY_PATTERN.test(syncKey) || !data || typeof data !== "object") {
      return res.status(400).json({ error: "Invalid syncKey format or missing data payload." });
    }

    const existing = persistedSyncSnapshots[syncKey];
    if (existing?.ownerUid && existing.ownerUid !== req.authUid) {
      return res.status(403).json({ error: "Only the primary hub owner can overwrite this sync snapshot." });
    }

    const updatedAt = new Date().toISOString();
    persistedSyncSnapshots[syncKey] = {
      payload: data as Record<string, any>,
      ownerUid: req.authUid!,
      updatedAt,
    };
    saveSyncSnapshots(persistedSyncSnapshots);

    // Best-effort Firestore REST write-through metadata/shared_logs sync using caller's token
    let syncedFirestore = false;
    const idToken = extractBearerToken(req);
    if (idToken && !idToken.startsWith("adm.")) {
      const firestoreFields: Record<string, any> = {
        villageToken: syncKey,
        ownerId: req.authUid,
        updatedBy: req.authUid,
        updatedAt,
      };
      if (typeof data.babyName === "string") firestoreFields.babyName = data.babyName.slice(0, 80);
      if (typeof data.babyDob === "string") firestoreFields.babyDob = data.babyDob.slice(0, 32);
      if (typeof data.babyAge === "string") firestoreFields.babyAge = data.babyAge.slice(0, 40);

      syncedFirestore = await firestoreRestPatchDoc(
        `villages/${encodeURIComponent(syncKey)}`,
        firestoreFields,
        idToken,
        Object.keys(firestoreFields)
      );
    }

    return res.json({
      success: true,
      message: "Sync snapshot stored cleanly.",
      syncKey,
      persistedLocally: true,
      syncedFirestore,
      updatedAt,
    });
  } catch {
    return res.status(500).json({ error: "Failed to store sync snapshot." });
  }
});

router.get("/api/sync/restore/:syncKey", requireAuth, syncRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.isSuperAdmin) {
      return res.status(403).json({ error: "Super Admin enters for monitoring only and cannot create or join a Care Village." });
    }
    const syncKey = String(req.params.syncKey || "");
    if (!SYNC_KEY_PATTERN.test(syncKey)) {
      return res.status(400).json({ error: "Invalid syncKey format." });
    }

    let snapshot = persistedSyncSnapshots[syncKey];

    // Hydrate from Firestore REST if absent locally on disk
    if (!snapshot) {
      const idToken = extractBearerToken(req);
      if (idToken && !idToken.startsWith("adm.")) {
        const fsRes = await firestoreRestGetDoc(`villages/${encodeURIComponent(syncKey)}`, idToken);
        if (fsRes.status === 200 && fsRes.data && typeof fsRes.data.ownerId === "string") {
          snapshot = {
            payload: fsRes.data,
            ownerUid: fsRes.data.ownerId,
            updatedAt: String(fsRes.data.updatedAt || new Date().toISOString()),
          };
          persistedSyncSnapshots[syncKey] = snapshot;
          saveSyncSnapshots(persistedSyncSnapshots);
        }
      }
    }

    if (!snapshot) {
      return res.status(404).json({ error: "Sync snapshot not found or expired." });
    }

    const requestedOwner = typeof req.query.owner === "string" ? req.query.owner.trim() : "";
    if (snapshot.ownerUid !== req.authUid && (!requestedOwner || requestedOwner !== snapshot.ownerUid)) {
      const idToken = extractBearerToken(req);
      const membership = await verifyVillageMembershipViaFirestore(syncKey, req.authUid!, idToken);
      if (!membership.allowed) {
        return res.status(403).json({
          error: "Only authorized village members with the parent hub link can restore this snapshot.",
        });
      }
    }

    return res.json({ success: true, data: snapshot.payload, updatedAt: snapshot.updatedAt });
  } catch {
    return res.status(500).json({ error: "Failed to restore sync snapshot." });
  }
});

export default router;
