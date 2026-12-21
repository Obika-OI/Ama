import test from "node:test";
import assert from "node:assert/strict";
import { formatLogEntry, logger, setServerErrorAlertSink } from "../server/logger";
import { moderateCommunityContent } from "../server/moderation";
import {
  isEmailConfigured,
  notifyAdminEmailAsync,
  sendTransactionalEmail,
} from "../server/notifier";

test("server logger redacts secrets, truncates deep metadata, and invokes error alert sinks safely", () => {
  const entry = formatLogEntry(
    "info",
    "test-component",
    "User updated profile",
    {
      password: "secret-value",
      apiKey: "key-value",
      token: "tok-value",
      cookie: "session=abc",
      err: new Error("boom"),
      items: [1, 2, 3],
      nested: { a: { b: { c: { d: "too-deep" } } } },
    },
    "req-123"
  );

  assert.equal(entry.requestId, "req-123");
  assert.equal(entry.meta?.password, "[redacted]");
  assert.equal(entry.meta?.apiKey, "[redacted]");
  assert.equal(entry.meta?.token, "[redacted]");
  assert.equal(entry.meta?.cookie, "[redacted]");
  assert.deepEqual(entry.meta?.err, { name: "Error", message: "boom" });
  assert.deepEqual(entry.meta?.items, [1, 2, 3]);

  const seen: string[] = [];
  const prevInfo = console.info;
  const prevWarn = console.warn;
  const prevError = console.error;
  console.info = () => {};
  console.warn = () => {};
  console.error = () => {};

  try {
    setServerErrorAlertSink((component, message) => {
      seen.push(`${component}:${message}`);
      throw new Error("ignore sink failure");
    });
    logger.info("auth", "info message");
    logger.warn("auth", "warn message");
    logger.error("auth", "error message");
    assert.deepEqual(seen, ["auth:error message"]);
  } finally {
    setServerErrorAlertSink(null);
    console.info = prevInfo;
    console.warn = prevWarn;
    console.error = prevError;
  }
});

test("moderateCommunityContent enforces empty, self-harm, spam, repetition, and safe fallback checks", async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const emptyRes = await moderateCommunityContent("   ", "post");
    assert.equal(emptyRes.allowed, false);
    assert.equal(emptyRes.category, "empty");

    const selfHarmRes = await moderateCommunityContent("please kys", "reply");
    assert.equal(selfHarmRes.allowed, false);
    assert.equal(selfHarmRes.category, "policy_violation");

    const spamRes = await moderateCommunityContent("Claim free crypto now", "chat");
    assert.equal(spamRes.allowed, false);
    assert.equal(spamRes.category, "policy_violation");

    const loanSpamRes = await moderateCommunityContent("Message whatsapp +23412345 for loan", "chat");
    assert.equal(loanSpamRes.allowed, false);

    const repeatRes = await moderateCommunityContent("aaaaaaaaaaaaaaaaaa", "post");
    assert.equal(repeatRes.allowed, false);

    const safeRes = await moderateCommunityContent("What age should my baby try mashed avocado?", "post");
    assert.equal(safeRes.allowed, true);
    assert.equal(safeRes.moderatedBy, "local");
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test("server notifier handles missing config, invalid recipients, success, non-2xx, and network errors", async () => {
  const prevApiKey = process.env.RESEND_API_KEY;
  const prevFrom = process.env.EMAIL_FROM;
  const prevAdmins = process.env.SUPER_ADMIN_EMAILS;
  const prevFetch = globalThis.fetch;
  const prevWarn = console.warn;
  console.warn = () => {};

  try {
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
    delete process.env.SUPER_ADMIN_EMAILS;

    assert.equal(isEmailConfigured(), false);
    const unconfigured = await sendTransactionalEmail({
      to: "parent@example.com",
      subject: "Hello",
      text: "Body",
    });
    assert.deepEqual(unconfigured, { sent: false, reason: "email_not_configured" });

    process.env.RESEND_API_KEY = "test-placeholder-key";
    process.env.EMAIL_FROM = "alerts@amababy.online";
    assert.equal(isEmailConfigured(), true);

    const noRecipients = await sendTransactionalEmail({
      to: ["invalid-address"],
      subject: "Test",
      text: "Body",
    });
    assert.deepEqual(noRecipients, { sent: false, reason: "no_valid_recipients" });

    globalThis.fetch = (async () => new Response("{}", { status: 200 })) as typeof fetch;
    const okRes = await sendTransactionalEmail({
      to: "parent@example.com",
      subject: "Alert",
      text: "Everything is ready.",
    });
    assert.deepEqual(okRes, { sent: true });

    globalThis.fetch = (async () => new Response("fail", { status: 502 })) as typeof fetch;
    const failRes = await sendTransactionalEmail({
      to: "parent@example.com",
      subject: "Alert",
      text: "Retry later.",
    });
    assert.deepEqual(failRes, { sent: false, reason: "http_502" });

    globalThis.fetch = (async () => {
      throw new Error("network down");
    }) as typeof fetch;
    const netRes = await sendTransactionalEmail({
      to: "parent@example.com",
      subject: "Alert",
      text: "Offline.",
    });
    assert.deepEqual(netRes, { sent: false, reason: "network_error" });

    notifyAdminEmailAsync("Test alert", "Recorded safely without crashing");
  } finally {
    if (prevApiKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevApiKey;
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
    if (prevAdmins === undefined) delete process.env.SUPER_ADMIN_EMAILS;
    else process.env.SUPER_ADMIN_EMAILS = prevAdmins;
    globalThis.fetch = prevFetch;
    console.warn = prevWarn;
  }
});
