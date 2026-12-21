import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { Response } from "express";
import {
  createRateLimiter,
  extractBearerToken,
  getConfiguredSuperAdminEmails,
  hashPasswordScrypt,
  isSuperAdminEmail,
  isVerifiedFirebaseSuperAdmin,
  issueAdminSessionToken,
  optionalAuth,
  requireAuth,
  requireSuperAdmin,
  revokeAdminSessionToken,
  verifyAdminSessionToken,
  verifyFirebaseIdToken,
  verifyPasswordScrypt,
  type AuthenticatedRequest,
} from "../server/auth";
import { firebaseConfig } from "../src/firebaseConfig";
import {
  decryptWithZkExtension,
  encryptWithZkExtension,
  getZeroKnowledgeExtensionMode,
  isExtensionEncryptedV4,
  pingZkExtension,
  rotateZkExtensionKey,
  setZeroKnowledgeExtensionMode,
} from "../src/utils/zkExtensionBridge";
import { fetchPublicCmsContent, fetchSuperAdminStatus } from "../src/utils/cms";
import {
  clearMemoriesFromIdb,
  loadMemoriesFromIdb,
  saveMemoriesToIdb,
} from "../src/utils/memoryCacheStore";
import {
  evaluatePRNSafety,
  getDailyTimesForReminder,
  playSynthesizedChime,
} from "../src/utils/scheduleEngine";
import {
  calculateBabyAge,
  mergeMemoryRecords,
  stripHeavyMemoryImagesForSummary,
} from "../src/utils/helpers";
import {
  clearEncryptionKeys,
  getCachedWrappedBundleEnvelope,
  getZeroKnowledgeWrappedMode,
  isEncryptedMonitorMedia,
  isEncryptedV2,
  isWrappedKeyEnvelope,
  setCachedWrappedBundleEnvelope,
  setZeroKnowledgeWrappedMode,
} from "../src/utils/crypto";

function createMockResponse() {
  let statusCode = 200;
  let body: unknown = null;
  const headers: Record<string, string> = {};
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
      return res;
    },
  };
  return {
    res: res as unknown as Response,
    getStatus: () => statusCode,
    getBody: () => body,
    getHeader: (name: string) => headers[name],
  };
}

function createFakeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
  };
}

function createFakeIndexedDb() {
  const rows = new Map<string, unknown>();
  const fakeDb = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => ({}),
    close: () => {},
    transaction: () => {
      const tx: Record<string, unknown> = {
        oncomplete: null as (() => void) | null,
        onerror: null as (() => void) | null,
        error: null,
        objectStore: () => ({
          clear: () => {
            rows.clear();
            queueMicrotask(() => (tx.oncomplete as (() => void) | null)?.());
          },
          put: (item: { id: string }) => {
            rows.set(item.id, item);
          },
          getAll: () => {
            const req: Record<string, unknown> = { result: Array.from(rows.values()), onsuccess: null, onerror: null };
            queueMicrotask(() => (req.onsuccess as (() => void) | null)?.());
            return req;
          },
        }),
      };
      return tx;
    },
  };
  return {
    open: () => {
      const req: Record<string, unknown> = { result: fakeDb, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => {
        (req.onupgradeneeded as (() => void) | null)?.();
        (req.onsuccess as (() => void) | null)?.();
      });
      return req;
    },
  };
}

test("server/auth covers admin tokens, scrypt hashing, middleware, rate limiter, and Firebase JWT verification", async () => {
  const prevAdmins = process.env.SUPER_ADMIN_EMAILS;
  const prevFetch = globalThis.fetch;
  process.env.SUPER_ADMIN_EMAILS = "admin@example.com, owner@example.com";

  try {
    assert.deepEqual(getConfiguredSuperAdminEmails(), ["admin@example.com", "owner@example.com"]);
    assert.equal(isSuperAdminEmail("ADMIN@example.com"), true);
    assert.equal(isSuperAdminEmail(null), false);
    assert.equal(isVerifiedFirebaseSuperAdmin("admin@example.com", true), true);
    assert.equal(isVerifiedFirebaseSuperAdmin("admin@example.com", false), false);

    const hashed = hashPasswordScrypt("UnitTestPass!123");
    assert.equal(verifyPasswordScrypt("UnitTestPass!123", hashed.salt, hashed.hash), true);
    assert.equal(verifyPasswordScrypt("WrongPass", hashed.salt, hashed.hash), false);
    assert.equal(verifyPasswordScrypt("UnitTestPass!123", hashed.salt, "bad"), false);

    const issued = issueAdminSessionToken("admin@example.com");
    assert.ok(verifyAdminSessionToken(issued.token));
    assert.equal(verifyAdminSessionToken("adm.bad.sig"), null);
    assert.equal(verifyAdminSessionToken("not-admin"), null);

    // optionalAuth, requireAuth, requireSuperAdmin with valid admin token
    const reqAdmin = { headers: { authorization: `Bearer ${issued.token}` }, ip: "127.0.0.1" } as unknown as AuthenticatedRequest;
    assert.equal(extractBearerToken(reqAdmin), issued.token);
    let nextCalled = false;
    await optionalAuth(reqAdmin, createMockResponse().res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(reqAdmin.isSuperAdmin, true);

    nextCalled = false;
    await requireAuth(reqAdmin, createMockResponse().res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);

    nextCalled = false;
    await requireSuperAdmin(reqAdmin, createMockResponse().res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);

    // Missing auth header returns 401
    const unauthReq = { headers: {} } as unknown as AuthenticatedRequest;
    const unauthRes = createMockResponse();
    await requireAuth(unauthReq, unauthRes.res, () => {});
    assert.equal(unauthRes.getStatus(), 401);
    const adminUnauthRes = createMockResponse();
    await requireSuperAdmin(unauthReq, adminUnauthRes.res, () => {});
    assert.equal(adminUnauthRes.getStatus(), 401);

    // Revoked admin token fails verification and requireAuth
    revokeAdminSessionToken(issued.token);
    assert.equal(verifyAdminSessionToken(issued.token), null);
    const revokedRes = createMockResponse();
    await requireAuth(reqAdmin, revokedRes.res, () => {});
    assert.equal(revokedRes.getStatus(), 401);

    // Rate limiter allows up to maxRequests then returns 429 with Retry-After
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 60_000, scope: "unit-test" });
    const rlReq = { headers: { "x-forwarded-for": "10.0.0.9, 10.0.0.1" }, authUid: "user-rl-1" } as unknown as AuthenticatedRequest;
    const ok1 = createMockResponse();
    const ok2 = createMockResponse();
    const blocked = createMockResponse();
    limiter(rlReq, ok1.res, () => {});
    limiter(rlReq, ok2.res, () => {});
    limiter(rlReq, blocked.res, () => {});
    assert.equal(blocked.getStatus(), 429);
    assert.ok(Number(blocked.getHeader("Retry-After")) >= 1);

    // Ephemeral RSA key pair validates verifyFirebaseIdToken offline
    const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ "kid-test": publicPem }), {
        status: 200,
        headers: { "cache-control": "public, max-age=3600" },
      })) as typeof fetch;

    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "kid-test" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        aud: firebaseConfig.projectId,
        iss: `https://securetoken.google.com/${firebaseConfig.projectId}`,
        sub: "uid-regular-1",
        email: "parent@example.com",
        email_verified: true,
        iat: nowSec - 10,
        exp: nowSec + 3600,
      })
    ).toString("base64url");
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(`${header}.${payload}`);
    signer.end();
    const sig = signer.sign(privateKey).toString("base64url");
    const jwt = `${header}.${payload}.${sig}`;

    const verified = await verifyFirebaseIdToken(jwt);
    assert.equal(verified?.uid, "uid-regular-1");
    assert.equal(verified?.emailVerified, true);
    assert.equal(await verifyFirebaseIdToken("bad.jwt"), null);

    // Non-admin valid Firebase token gets 403 on requireSuperAdmin
    const nonAdminReq = { headers: { authorization: `Bearer ${jwt}` } } as unknown as AuthenticatedRequest;
    const forbiddenRes = createMockResponse();
    await requireSuperAdmin(nonAdminReq, forbiddenRes.res, () => {});
    assert.equal(forbiddenRes.getStatus(), 403);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevAdmins === undefined) delete process.env.SUPER_ADMIN_EMAILS;
    else process.env.SUPER_ADMIN_EMAILS = prevAdmins;
  }
});

test("zkExtensionBridge handles preferences, ping, encrypt, decrypt, rotate, and invalid replies", async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevStorage = (globalThis as { localStorage?: unknown }).localStorage;
  const listeners: Array<(event: MessageEvent) => void> = [];
  const storage = createFakeMemoryStorage();

  let mockReplyMode: "valid" | "bad-envelope" | "error" = "valid";
  const mockWindow = {
    location: { origin: "https://amababy.online" },
    addEventListener: (_type: string, cb: (event: MessageEvent) => void) => {
      listeners.push(cb);
    },
    postMessage: (msg: { requestId: string; action: string }) => {
      queueMicrotask(() => {
        const respond = (payload: Record<string, unknown>) => {
          for (const listener of listeners) {
            listener({ source: mockWindow, origin: "https://amababy.online", data: payload } as unknown as MessageEvent);
          }
        };
        if (mockReplyMode === "error") {
          respond({ channel: "AMA_ZK_VAULT_BRIDGE_V1", direction: "FROM_EXTENSION", requestId: msg.requestId, error: "Locked" });
          return;
        }
        let result: unknown = {};
        if (msg.action === "PING") {
          result = { installed: true, unlocked: true, version: "1.0.0", keyFingerprint: "fp123", nonExtractableKey: true, algorithm: "AES-GCM" };
        } else if (msg.action === "ENCRYPT") {
          result = { cipherText: mockReplyMode === "bad-envelope" ? "plain" : "enc_ext_zk_v4:cipher123" };
        } else if (msg.action === "DECRYPT") {
          result = { plainText: "secret baby note" };
        } else if (msg.action === "ROTATE_KEY") {
          result = { keyFingerprint: "fp456" };
        }
        respond({ channel: "AMA_ZK_VAULT_BRIDGE_V1", direction: "FROM_EXTENSION", requestId: msg.requestId, result });
      });
    },
  };

  (globalThis as { window?: unknown }).window = mockWindow;
  (globalThis as { localStorage?: unknown }).localStorage = storage;

  try {
    assert.equal(isExtensionEncryptedV4("enc_ext_zk_v4:abc"), true);
    assert.equal(isExtensionEncryptedV4("plain"), false);
    assert.equal(getZeroKnowledgeExtensionMode(), false);
    setZeroKnowledgeExtensionMode(true);
    assert.equal(getZeroKnowledgeExtensionMode(), true);
    setZeroKnowledgeExtensionMode(false);
    assert.equal(getZeroKnowledgeExtensionMode(), false);

    const status = await pingZkExtension(300);
    assert.equal(status.installed, true);
    assert.equal(status.unlocked, true);

    assert.equal(await encryptWithZkExtension(""), "");
    assert.equal(await encryptWithZkExtension("hello"), "enc_ext_zk_v4:cipher123");
    assert.equal(await decryptWithZkExtension(""), "");
    assert.equal(await decryptWithZkExtension("plain-value"), "plain-value");
    assert.equal(await decryptWithZkExtension("enc_ext_zk_v4:cipher123"), "secret baby note");
    assert.equal((await rotateZkExtensionKey()).keyFingerprint, "fp456");

    mockReplyMode = "bad-envelope";
    await assert.rejects(() => encryptWithZkExtension("hello"));

    mockReplyMode = "error";
    const errStatus = await pingZkExtension(300);
    assert.equal(errStatus.installed, false);
    assert.equal(errStatus.lastError, "Locked");
  } finally {
    if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWindow;
    if (prevStorage === undefined) delete (globalThis as { localStorage?: unknown }).localStorage;
    else (globalThis as { localStorage?: unknown }).localStorage = prevStorage;
  }
});

test("cms, memoryCacheStore, scheduleEngine, helpers, and crypto cover remaining core branches", async () => {
  const prevFetch = globalThis.fetch;
  const prevIdb = (globalThis as { indexedDB?: unknown }).indexedDB;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevStorage = (globalThis as { localStorage?: unknown }).localStorage;
  const storage = createFakeMemoryStorage();
  (globalThis as { localStorage?: unknown }).localStorage = storage;

  try {
    // CMS fetchers (online ok + offline fallback)
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/admin/status")) {
        return new Response(
          JSON.stringify({
            needsFirstRunSetup: false,
            sessionValid: true,
            isSuperAdmin: true,
            isVerifiedFirebaseSuperAdmin: true,
            needsEmailVerification: false,
            failedAttempts: 0,
            remainingAttempts: 3,
            maxAttempts: 3,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ articles: [{ id: "a1", slug: "s1", title: "T", status: "published" }], pages: {} }), { status: 200 });
    }) as typeof fetch;

    const okStatus = await fetchSuperAdminStatus("adm.sample");
    assert.equal(okStatus.isSuperAdmin, true);
    const publicCms = await fetchPublicCmsContent();
    assert.equal(publicCms.articles.length, 1);

    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    const offlineStatus = await fetchSuperAdminStatus();
    assert.equal(offlineStatus.isSuperAdmin, false);

    // memoryCacheStore with fake IndexedDB
    (globalThis as { indexedDB?: unknown }).indexedDB = createFakeIndexedDb();
    await saveMemoriesToIdb([
      { id: "m1", url: "https://example.com/1.jpg", date: "2026-01-01", note: "First" },
      { id: "m2", url: "", date: "2026-02-01", note: "Second", babyId: "baby-1" },
    ]);
    const loaded = await loadMemoriesFromIdb();
    assert.equal(loaded.length, 2);
    assert.equal(loaded[0].id, "m2");
    await clearMemoriesFromIdb();
    assert.deepEqual(await loadMemoriesFromIdb(), []);

    // scheduleEngine interval, specific_times, max_doses PRN, and chime synthesis
    const intervalTimes = getDailyTimesForReminder({
      id: "r-int",
      title: "Feed",
      type: "feeding",
      time: "08:00 AM",
      active: true,
      scheduleType: "interval",
      intervalConfig: { intervalHours: 6, anchorTime: "08:00 AM", mode: "continuous_24h" },
    });
    assert.equal(intervalTimes.length, 4);

    const specificTimes = getDailyTimesForReminder({
      id: "r-spec",
      title: "Drops",
      type: "vitamin",
      time: "08:00 AM",
      active: true,
      scheduleType: "specific_times",
      specificTimesConfig: { times: ["09:00 PM", "07:00 AM"] },
    });
    assert.deepEqual(specificTimes, ["07:00 AM", "09:00 PM"]);

    const now = new Date("2026-12-21T18:00:00Z");
    const maxDoseSafety = evaluatePRNSafety(
      {
        dosage: "2.5 ml",
        minIntervalHours: 1,
        maxDosesPer24h: 2,
        doseLogs: [
          { id: "d1", timestamp: new Date(now.getTime() - 2 * 3600 * 1000).toISOString(), dosage: "2.5 ml" },
          { id: "d2", timestamp: new Date(now.getTime() - 4 * 3600 * 1000).toISOString(), dosage: "2.5 ml" },
        ],
      },
      now
    );
    assert.equal(maxDoseSafety.isSafe, false);
    assert.equal(maxDoseSafety.lockReason, "max_doses");

    let oscStarts = 0;
    class FakeAudioContext {
      currentTime = 0;
      state = "suspended";
      destination = {};
      resume() {
        this.state = "running";
      }
      createOscillator() {
        return {
          type: "sine",
          frequency: { setValueAtTime: () => {} },
          connect: () => {},
          start: () => {
            oscStarts++;
          },
          stop: () => {},
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
        };
      }
    }
    (globalThis as { window?: unknown }).window = { AudioContext: FakeAudioContext };
    playSynthesizedChime("gentle");
    playSynthesizedChime("alert");
    playSynthesizedChime("success");
    assert.equal(oscStarts, 8);

    // Helpers edge branches
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    assert.match(calculateBabyAge(oneMonthAgo.toISOString()), /Month|Weeks/);
    const mergedOlder = mergeMemoryRecords(
      [{ id: "m1", url: "https://keep", date: "2026-05-01", note: "Newer" }],
      [{ id: "m1", url: "", date: "2026-01-01", note: "Older" }]
    );
    assert.equal(mergedOlder[0].note, "Newer");
    assert.deepEqual(stripHeavyMemoryImagesForSummary(null as unknown as unknown[]), []);

    // Crypto helper predicates and storage flags
    assert.equal(isEncryptedV2("enc_gcm_v2:sample"), true);
    assert.equal(isEncryptedV2("plain"), false);
    assert.equal(isEncryptedMonitorMedia("enc_zk_media_v1:sample"), true);
    assert.equal(isWrappedKeyEnvelope("enc_wrap_v1:sample"), true);
    assert.equal(isWrappedKeyEnvelope(null), false);
    setZeroKnowledgeWrappedMode(true);
    assert.equal(getZeroKnowledgeWrappedMode(), true);
    setZeroKnowledgeWrappedMode(false);
    assert.equal(getZeroKnowledgeWrappedMode(), false);
    assert.equal(getCachedWrappedBundleEnvelope(), null);
    setCachedWrappedBundleEnvelope(null);
    clearEncryptionKeys();
  } finally {
    globalThis.fetch = prevFetch;
    if (prevIdb === undefined) delete (globalThis as { indexedDB?: unknown }).indexedDB;
    else (globalThis as { indexedDB?: unknown }).indexedDB = prevIdb;
    if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWindow;
    if (prevStorage === undefined) delete (globalThis as { localStorage?: unknown }).localStorage;
    else (globalThis as { localStorage?: unknown }).localStorage = prevStorage;
  }
});
