import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
process.env.AMA_DISABLE_ADMIN_FIRESTORE = "1";
import { formatLogEntry } from "../server/logger";
import { getMonitorClusterStatus } from "../server/monitorHub";
import { isEmailConfigured, sendTransactionalEmail } from "../server/notifier";
import {
  encodeRespCommand,
  extractPubSubMessages,
  parseRedisUrl,
} from "../server/redisPubSub";
import { setAdminFirestoreForTests } from "../server/firebaseAdmin";
import {
  clearAdminAlertsAsync,
  clearAdminLockoutRecords,
  flushPendingMirrorRetries,
  getAdminLockoutRecords,
  getPersistenceStatus,
  hydrateAdminAlertsFromFirestore,
  liveStore,
  markAdminAlertReadAsync,
  mirrorDocToFirestoreReliable,
  recordAdminAlert,
  recordFailedAdminLockoutAttempts,
  savePersistentStore,
} from "../server/store";
import QRCodeRef from "qrcode";
import { generateQrMatrix, renderQrDataUrl } from "../src/utils/qrCodeGenerator";

test("structured logger redacts sensitive fields recursively", () => {
  const entry = formatLogEntry(
    "error",
    "auth",
    "auth_failed",
    {
      email: "user@example.com",
      password: "super-secret-password",
      idToken: "eyJhbGciOiJSUzI1NiJ9.secret",
      nested: {
        apiKey: "re_12345",
        encryptedMedia: "enc_zk_media_v1:abcdef",
        passphrase: "my-vault-passphrase",
        safeField: "kept-value",
      },
      authorization: "Bearer secret-token",
      status: 401,
    },
    "req-123"
  );

  assert.equal(entry.level, "error");
  assert.equal(entry.component, "auth");
  assert.equal(entry.message, "auth_failed");
  assert.equal(entry.requestId, "req-123");
  const meta = entry.meta as Record<string, unknown>;
  assert.equal(meta.email, "user@example.com");
  assert.equal(meta.status, 401);
  assert.equal(meta.password, "[redacted]");
  assert.equal(meta.idToken, "[redacted]");
  assert.equal(meta.authorization, "[redacted]");
  const nested = meta.nested as Record<string, unknown>;
  assert.equal(nested.apiKey, "[redacted]");
  assert.equal(nested.encryptedMedia, "[redacted]");
  assert.equal(nested.passphrase, "[redacted]");
  assert.equal(nested.safeField, "kept-value");
});

test("built-in Super Admin alerts record without requiring external email or webhook secrets", async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFrom = process.env.EMAIL_FROM;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;

  try {
    assert.equal(isEmailConfigured(), false);
    const result = await sendTransactionalEmail({
      to: "admin@example.com",
      subject: "Test alert",
      text: "Hello world",
    });
    assert.equal(result.sent, false);
    assert.equal(result.reason, "email_not_configured");

    const title = `Built-in test alert ${Date.now()}`;
    const saved = recordAdminAlert({
      category: "support",
      severity: "info",
      title,
      message: "Stored directly inside server store for Super Admin Studio.",
    });
    assert.ok(saved);
    assert.equal(liveStore.adminAlerts.some((a) => a.id === saved?.id), true);
  } finally {
    if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
    if (prevFrom !== undefined) process.env.EMAIL_FROM = prevFrom;
  }
});

test("Baby Monitor cluster status reports zero-config multi-instance Firestore signaling by default", () => {
  const status = getMonitorClusterStatus();
  assert.equal(status.firestoreSignalingEnabled, true);
  assert.equal(status.mode, "firestore_multi_instance");
});

test("redis URL parser handles redis://, rediss://, auth, and rejects invalid schemes", () => {
  const plain = parseRedisUrl("redis://localhost:6379/2");
  assert.ok(plain);
  assert.equal(plain.host, "localhost");
  assert.equal(plain.port, 6379);
  assert.equal(plain.useTls, false);
  assert.equal(plain.password, undefined);

  const tlsAuth = parseRedisUrl("rediss://default:my%20pass@cache.example.com:6380");
  assert.ok(tlsAuth);
  assert.equal(tlsAuth.host, "cache.example.com");
  assert.equal(tlsAuth.port, 6380);
  assert.equal(tlsAuth.useTls, true);
  assert.equal(tlsAuth.username, "default");
  assert.equal(tlsAuth.password, "my pass");

  assert.equal(parseRedisUrl("http://not-redis.example.com"), null);
  assert.equal(parseRedisUrl(""), null);
});

test("RESP2 encoder and Pub/Sub parser handle complete and fragmented TCP chunks", () => {
  const encoded = encodeRespCommand(["PUBLISH", "ama:monitor", "hello"]);
  assert.equal(
    encoded,
    "*3\r\n$7\r\nPUBLISH\r\n$11\r\nama:monitor\r\n$5\r\nhello\r\n"
  );

  const frame1 =
    "*3\r\n$7\r\nmessage\r\n$11\r\nama:monitor\r\n$17\r\n{\"type\":\"ping\",1}\r\n";
  const frame2 =
    "*3\r\n$7\r\nmessage\r\n$11\r\nama:monitor\r\n$11\r\n{\"ok\":true}\r\n";

  const partA = Buffer.from(frame1 + frame2.slice(0, 20), "utf8");
  const partB = Buffer.from(frame2.slice(20), "utf8");

  const first = extractPubSubMessages(partA);
  assert.equal(first.messages.length, 1);
  assert.deepEqual(first.messages[0], {
    channel: "ama:monitor",
    payload: '{"type":"ping",1}',
  });
  assert.ok(first.remaining.length > 0);

  const second = extractPubSubMessages(Buffer.concat([first.remaining, partB]));
  assert.equal(second.messages.length, 1);
  assert.deepEqual(second.messages[0], {
    channel: "ama:monitor",
    payload: '{"ok":true}',
  });
  assert.equal(second.remaining.length, 0);
});

test("persistence status exposes multi-instance hydration and retry metrics", () => {
  const status = getPersistenceStatus();
  assert.equal(typeof status.pendingMirrorRetries, "number");
  assert.ok(status.lastHydratedAt === null || typeof status.lastHydratedAt === "string");
  assert.ok(status.lastMirrorSuccessAt === null || typeof status.lastMirrorSuccessAt === "string");
  assert.ok(status.lastMirrorFailureAt === null || typeof status.lastMirrorFailureAt === "string");
});

test(".env.example remains clean without external TURN, Redis, Resend, or Webhook setup requirements", () => {
  const envExample = fs.readFileSync(
    path.resolve(process.cwd(), ".env.example"),
    "utf8"
  );
  assert.match(envExample, /GEMINI_API_KEY/);
  assert.match(envExample, /APP_URL/);
  assert.doesNotMatch(envExample, /REDIS_URL/);
  assert.doesNotMatch(envExample, /RESEND_API_KEY/);
  assert.doesNotMatch(envExample, /ALERT_WEBHOOK_URL/);
  assert.doesNotMatch(envExample, /TURN_URLS/);
  assert.doesNotMatch(envExample, /TURN_USERNAME/);
  assert.doesNotMatch(envExample, /TURN_CREDENTIAL/);
});

test("BabyMonitor includes zero-config Firestore cross-instance WebRTC signaling and iOS download fallback", () => {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), "src/components/BabyMonitor.tsx"),
    "utf8"
  );
  assert.match(source, /handleCameraFirestoreOffer/);
  assert.match(source, /handleViewerFirestoreAnswer/);
  assert.match(source, /monitors', normalizedToken, 'candidates'/);
  assert.match(source, /isIosSafariBrowser/);
  assert.match(source, /navigator\.share/);
  assert.match(source, /Save \/ Download Permanently/);
});

test("zero-dependency QR generator matches ISO/IEC 18004 reference matrix bit-for-bit across versions", () => {
  const payloads = [
    "hello ama",
    "https://amababycare.com/?v=village-123456",
    "https://amababycare.com/?v=village-9f8e7d6c&k=ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789",
    `https://amababycare.com/?v=village-long-test&k=${"A".repeat(220)}`,
    "A".repeat(550),
  ];

  for (const payload of payloads) {
    const actual = generateQrMatrix(payload);
    const expected = QRCodeRef.create(
      [{ data: new TextEncoder().encode(payload), mode: "byte" }],
      { errorCorrectionLevel: "M" }
    );
    assert.equal(actual.size, expected.modules.size, `Size mismatch for payload length ${payload.length}`);
    assert.equal(actual.version, expected.version, `Version mismatch for payload length ${payload.length}`);
    assert.deepEqual(
      Array.from(actual.modules),
      Array.from(expected.modules.data),
      `QR module matrix mismatch for version ${expected.version}`
    );

    const dataUrl = renderQrDataUrl(payload, { size: 192 });
    assert.ok(dataUrl.startsWith("data:image/svg+xml;charset=utf-8,"));
  }
});

test("src and server contain zero runtime imports of external qrcode package so cached Render builds succeed", () => {
  const scanDirs = [
    path.resolve(process.cwd(), "src"),
    path.resolve(process.cwd(), "server"),
  ];
  const collectFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectFiles(full));
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  };
  const files = [...collectFiles(scanDirs[0]), ...collectFiles(scanDirs[1]), path.resolve(process.cwd(), "server.ts")];
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(src, /from\s+['"]qrcode['"]|require\(['"]qrcode['"]\)/, `Unexpected qrcode import in ${file}`);
  }
});

type MockDocData = Record<string, any>;

function createInMemoryAdminFirestore() {
  const collections = new Map<string, Map<string, MockDocData>>();

  const getColMap = (colPath: string): Map<string, MockDocData> => {
    let col = collections.get(colPath);
    if (!col) {
      col = new Map<string, MockDocData>();
      collections.set(colPath, col);
    }
    return col;
  };

  const clone = <T>(val: T): T => JSON.parse(JSON.stringify(val));

  const makeDocRef = (colPath: string, docId: string) => ({
    id: docId,
    path: `${colPath}/${docId}`,
    async get() {
      const data = getColMap(colPath).get(docId);
      return {
        id: docId,
        exists: Boolean(data),
        data: () => (data ? clone(data) : undefined),
      };
    },
    async set(data: MockDocData, opts?: { merge?: boolean }) {
      const col = getColMap(colPath);
      if (opts?.merge && col.has(docId)) {
        col.set(docId, { ...col.get(docId)!, ...clone(data) });
      } else {
        col.set(docId, clone(data));
      }
    },
    async delete() {
      getColMap(colPath).delete(docId);
    },
  });

  const makeQuery = (colPath: string, orderField?: string, orderDir?: "asc" | "desc", limitCount?: number) => ({
    orderBy(field: string, dir: "asc" | "desc" = "asc") {
      return makeQuery(colPath, field, dir, limitCount);
    },
    limit(n: number) {
      return makeQuery(colPath, orderField, orderDir, n);
    },
    async get() {
      let entries = Array.from(getColMap(colPath).entries());
      if (orderField) {
        entries.sort((a, b) => {
          const av = String(a[1][orderField] || "");
          const bv = String(b[1][orderField] || "");
          return orderDir === "desc" ? bv.localeCompare(av) : av.localeCompare(bv);
        });
      }
      if (typeof limitCount === "number") {
        entries = entries.slice(0, limitCount);
      }
      const docs = entries.map(([id, data]) => ({
        id,
        ref: makeDocRef(colPath, id),
        exists: true,
        data: () => clone(data),
      }));
      return { docs, empty: docs.length === 0 };
    },
  });

  const db = {
    collection(colPath: string) {
      return {
        doc: (docId: string) => makeDocRef(colPath, docId),
        orderBy: (field: string, dir: "asc" | "desc" = "asc") => makeQuery(colPath, field, dir),
        limit: (n: number) => makeQuery(colPath, undefined, undefined, n),
      };
    },
    async runTransaction<T>(fn: (tx: {
      get: (ref: ReturnType<typeof makeDocRef>) => Promise<{ id: string; exists: boolean; data: () => MockDocData | undefined }>;
      set: (ref: ReturnType<typeof makeDocRef>, data: MockDocData, opts?: { merge?: boolean }) => void;
    }) => Promise<T>): Promise<T> {
      const writes: Array<() => Promise<void>> = [];
      const tx = {
        get: (ref: ReturnType<typeof makeDocRef>) => ref.get(),
        set: (ref: ReturnType<typeof makeDocRef>, data: MockDocData, opts?: { merge?: boolean }) => {
          writes.push(() => ref.set(data, opts));
        },
      };
      const result = await fn(tx);
      for (const write of writes) {
        await write();
      }
      return result;
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        set(ref: ReturnType<typeof makeDocRef>, data: MockDocData, opts?: { merge?: boolean }) {
          ops.push(() => ref.set(data, opts));
        },
        delete(ref: ReturnType<typeof makeDocRef>) {
          ops.push(() => ref.delete());
        },
        async commit() {
          for (const op of ops) {
            await op();
          }
        },
      };
    },
  };

  return { db, collections, getColMap };
}

test("admin_lockouts, admin_alerts, and mirror_retry_queue sync across simulated container restarts via Firestore", async () => {
  const mock = createInMemoryAdminFirestore();
  const prevLockouts = liveStore.adminLockouts ? JSON.parse(JSON.stringify(liveStore.adminLockouts)) : {};
  const prevAlerts = Array.isArray(liveStore.adminAlerts) ? [...liveStore.adminAlerts] : [];
  const origFetch = globalThis.fetch;

  setAdminFirestoreForTests(mock.db as unknown as Parameters<typeof setAdminFirestoreForTests>[0]);

  try {
    // 1. admin_lockouts across simulated instances
    const keys = ["dev:multi-instance-dev-01", "fp:multi-instance-fp-01"];
    await recordFailedAdminLockoutAttempts(keys, 3);
    await recordFailedAdminLockoutAttempts(keys, 3);
    const lockSummary = await recordFailedAdminLockoutAttempts(keys, 3);
    assert.equal(lockSummary.locked, true);
    assert.equal(lockSummary.failedAttempts, 3);
    assert.equal(mock.getColMap("admin_lockouts").size, 2);

    // Wipe local in-memory state (simulating another instance / container restart)
    liveStore.adminLockouts = {};
    const remoteRecords = await getAdminLockoutRecords(keys);
    assert.equal(remoteRecords["dev:multi-instance-dev-01"]?.locked, true);
    assert.equal(remoteRecords["dev:multi-instance-dev-01"]?.failedAttempts, 3);

    await clearAdminLockoutRecords(keys);
    liveStore.adminLockouts = {};
    const unlockedRecords = await getAdminLockoutRecords(keys);
    assert.equal(unlockedRecords["dev:multi-instance-dev-01"]?.locked, false);
    assert.equal(unlockedRecords["dev:multi-instance-dev-01"]?.failedAttempts, 0);

    // 2. admin_alerts across simulated instances
    const savedAlert = recordAdminAlert({
      category: "server_error",
      severity: "critical",
      title: `Multi-container alert ${Date.now()}`,
      message: "Alert should hydrate cleanly on another container.",
    });
    assert.ok(savedAlert);
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(mock.getColMap("admin_alerts").has(savedAlert.id), true);

    liveStore.adminAlerts = [];
    const hydratedCount = await hydrateAdminAlertsFromFirestore();
    assert.equal(hydratedCount, 1);
    assert.equal(liveStore.adminAlerts[0]?.id, savedAlert.id);
    assert.equal(liveStore.adminAlerts[0]?.read, false);

    const marked = await markAdminAlertReadAsync(savedAlert.id);
    assert.equal(marked, true);
    liveStore.adminAlerts = [];
    await hydrateAdminAlertsFromFirestore();
    assert.equal(liveStore.adminAlerts[0]?.read, true);

    await clearAdminAlertsAsync();
    assert.equal(mock.getColMap("admin_alerts").size, 0);
    await hydrateAdminAlertsFromFirestore();
    assert.equal(liveStore.adminAlerts.length, 0);

    // 3. mirror_retry_queue persistence without storing caller tokens + cross-instance flush
    globalThis.fetch = (async () => new Response("upstream unavailable", { status: 503 })) as typeof fetch;
    const queuedOk = await mirrorDocToFirestoreReliable(
      "cms_articles",
      "art-retry-1",
      { id: "art-retry-1", title: "Retry Test" },
      "sensitive-caller-firebase-jwt-token",
      undefined,
      1
    );
    assert.equal(queuedOk, false);
    await new Promise((r) => setTimeout(r, 25));

    const retryCol = mock.getColMap("mirror_retry_queue");
    assert.equal(retryCol.size, 1);
    const serializedRetry = JSON.stringify(Array.from(retryCol.values()));
    assert.equal(serializedRetry.includes("sensitive-caller-firebase-jwt-token"), false);

    // Simulate a second op persisted in Firestore by another instance before this instance flushes
    await mock.db
      .collection("mirror_retry_queue")
      .doc("patch__community_posts__post-cross-instance-1")
      .set({
        id: "patch__community_posts__post-cross-instance-1",
        key: "patch:community_posts/post-cross-instance-1",
        op: "patch",
        collection: "community_posts",
        targetId: "post-cross-instance-1",
        data: { id: "post-cross-instance-1", title: "Hydrated From Retry Queue" },
        updateMaskFields: [],
        attempts: 1,
        lastError: "patch_failed",
        enqueuedAt: new Date().toISOString(),
      });

    const flushed = await flushPendingMirrorRetries(null, 20);
    assert.equal(flushed, 2);
    assert.equal(retryCol.size, 0);
    assert.equal(mock.getColMap("cms_articles").get("art-retry-1")?.title, "Retry Test");
    assert.equal(
      mock.getColMap("community_posts").get("post-cross-instance-1")?.title,
      "Hydrated From Retry Queue"
    );
  } finally {
    globalThis.fetch = origFetch;
    setAdminFirestoreForTests(undefined);
    liveStore.adminLockouts = prevLockouts;
    liveStore.adminAlerts = prevAlerts;
    savePersistentStore(liveStore);
  }
});
