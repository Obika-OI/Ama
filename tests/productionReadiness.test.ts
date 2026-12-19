import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { formatLogEntry } from "../server/logger";
import { getMonitorClusterStatus } from "../server/monitorHub";
import { isEmailConfigured, sendTransactionalEmail } from "../server/notifier";
import {
  encodeRespCommand,
  extractPubSubMessages,
  parseRedisUrl,
} from "../server/redisPubSub";
import { getPersistenceStatus, liveStore, recordAdminAlert } from "../server/store";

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
