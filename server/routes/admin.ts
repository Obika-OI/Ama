import crypto from "crypto";
import { Router, type Request, type Response } from "express";
import { firebaseConfig } from "../../src/firebaseConfig";
import { extractAndParseJson, generateContentWithFallback, getGenAI } from "../ai";
import {
  type AuthenticatedRequest,
  getConfiguredSuperAdminEmails,
  createRateLimiter,
  extractBearerToken,
  hashPasswordScrypt,
  isSuperAdminEmail,
  isVerifiedFirebaseSuperAdmin,
  issueAdminSessionToken,
  requireSuperAdmin,
  revokeAdminSessionToken,
  verifyAdminSessionToken,
  verifyFirebaseIdToken,
  verifyPasswordScrypt,
} from "../auth";
import { firestoreRestDeleteDoc, firestoreRestPatchDoc } from "../firestoreRest";
import { moderateCommunityContent } from "../moderation";
import { notifyAdminEmailAsync } from "../notifier";
import {
  type CmsArticleRecord,
  type CmsPageId,
  type CmsPageOverride,
  type CmsPageSection,
  type MarketplaceBanRecord,
  clearAdminAlerts,
  ensurePublicStoreHydrated,
  liveStore,
  markAdminAlertRead,
  mirrorDocToFirestore,
  savePersistentStore,
} from "../store";

const adminAiRateLimiter = createRateLimiter({ maxRequests: 12, windowMs: 60_000, scope: "admin_ai" });
const adminAuthRateLimiter = createRateLimiter({ maxRequests: 12, windowMs: 60_000, scope: "admin_auth" });
const router = Router();

const MAX_ADMIN_LOGIN_ATTEMPTS = 3;
const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;
const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_CMS_PAGE_IDS = new Set<CmsPageId>([
  "landing",
  "about",
  "contact",
  "user-guide",
  "safety-guide",
  "food-safety",
  "legal-terms",
]);

const ALLOWED_RESOLUTION_ACTIONS = new Set([
  "complete_release",
  "cancel_refund",
  "freeze_provider",
  "strike_consumer",
  "award_provider_protection",
  "keep_review_open",
]);

function normalizeSlug(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9\s-]/g, "")
    .replaceAll(/\s+/g, "-")
    .replaceAll(/-+/g, "-")
    .slice(0, 100);
  return clean || `article-${Date.now()}`;
}

function sanitizeStringArray(input: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item) => String(item || "").trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeSections(input: unknown): CmsPageSection[] {
  if (!Array.isArray(input)) return [];
  return input
    .slice(0, 60)
    .map((entry) => {
      const record = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
      const id = String(record.id || "").trim().slice(0, 80);
      const tag = String(record.tag || "").trim().slice(0, 200);
      const heading = String(record.heading || "").trim().slice(0, 300);
      const body = String(record.body || "").trim().slice(0, 8000);
      const section: CmsPageSection = { heading, body };
      if (id) section.id = id;
      if (tag) section.tag = tag;
      return section;
    })
    .filter((s) => s.heading.length > 0 || s.body.length > 0);
}

function buildOrderFallbackGuidance(orderId: string) {
  const order = liveStore.marketplaceOrders.find((o) => o.id === orderId);
  if (!order) return null;

  const hasProof = Boolean(order.paymentProof?.transactionId || order.paymentProof?.receiptProofUrl || order.paymentProof?.screenshotUrl);
  const hasShipping = Boolean(order.shippingProof?.waybillNumber || order.shippingProof?.receiptDocUrl);
  const hasDisputeEvidence = Boolean(order.deliveryDisputeEvidence?.reason);
  const hasProviderResponse = Boolean(order.providerDeliveryResponse?.responseType);

  let recommendedAction = "keep_review_open";
  let reasoning = "Evidence requires additional verification from buyer or provider before final closure.";
  if (order.status === "denied" && hasProof && order.denialReason) {
    recommendedAction = "freeze_provider";
    reasoning = "Buyer submitted payment proof while provider denied receipt; hold provider listing pending bank statement reconciliation.";
  } else if (order.status === "delivery_disputed" && hasShipping && hasProviderResponse && !hasDisputeEvidence) {
    recommendedAction = "award_provider_protection";
    reasoning = "Provider supplied waybill and delivery response without counter-evidence from consumer.";
  } else if (order.status === "delivery_disputed" && hasDisputeEvidence && !hasShipping) {
    recommendedAction = "cancel_refund";
    reasoning = "Consumer supplied dispute evidence and no valid dispatch waybill proof is recorded.";
  } else if (hasProof && hasShipping && order.status === "courier_delivered_pending_consumer_review") {
    recommendedAction = "complete_release";
    reasoning = "Both payment verification and courier tracking proof are recorded without unresolved evidence gaps.";
  }

  return {
    recommendedAction,
    confidence: "medium" as const,
    summary: `Order ${order.orderCode} (${order.agreedAmount} ${order.currency}) is in "${order.status}" state.`,
    reasoning,
    suggestedDisputeNotes: `Admin reviewed order ${order.orderCode}: ${reasoning}`,
    suggestedBuyerNotice: `Hello ${order.buyerName}, our safety team reviewed order ${order.orderCode}. ${reasoning}`,
    suggestedSellerNotice: `Hello ${order.sellerName}, our safety team reviewed order ${order.orderCode}. ${reasoning}`,
    aiPowered: false,
  };
}

router.get("/api/cms/content", (_req: Request, res: Response) => {
  const publishedArticles = liveStore.cmsArticles.filter((a) => a.status === "published");
  res.json({
    articles: publishedArticles,
    pages: liveStore.cmsPages,
  });
});

function resolveAdminDeviceKeys(req: Request): string[] {
  const headerId = String(req.headers["x-admin-device-id"] || "").trim();
  const bodyId = req.body && typeof req.body === "object" ? String(req.body.deviceId || "").trim() : "";
  const rawDeviceId = DEVICE_ID_PATTERN.test(headerId)
    ? headerId
    : DEVICE_ID_PATTERN.test(bodyId)
      ? bodyId
      : "";

  const forwarded = req.headers["x-forwarded-for"];
  const rawIp = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.ip || "unknown";
  const ua = String(req.headers["user-agent"] || "").trim();

  const keys: string[] = [];
  if (rawDeviceId) {
    keys.push(`dev:${rawDeviceId}`);
    if (ua.includes("Mozilla/")) {
      const fpHash = crypto.createHash("sha256").update(`${rawIp}|${ua}`).digest("hex").slice(0, 24);
      keys.push(`fp:${fpHash}`);
    }
  } else {
    const ipHash = crypto.createHash("sha256").update(rawIp).digest("hex").slice(0, 24);
    keys.push(`ip:${ipHash}`);
  }
  return keys;
}

function getLockoutStore() {
  if (!liveStore.adminLockouts || typeof liveStore.adminLockouts !== "object") {
    liveStore.adminLockouts = {};
  }
  return liveStore.adminLockouts;
}

function pruneLockoutStore(storeMap: Record<string, { lastAttemptAt?: string; lastUnlockedAt?: string; locked?: boolean }>) {
  const entries = Object.entries(storeMap);
  if (entries.length <= 500) return;
  entries.sort((a, b) => {
    const lockedDiff = Number(Boolean(a[1].locked)) - Number(Boolean(b[1].locked));
    if (lockedDiff !== 0) return lockedDiff;
    const aTime = new Date(a[1].lastAttemptAt || a[1].lastUnlockedAt || 0).getTime();
    const bTime = new Date(b[1].lastAttemptAt || b[1].lastUnlockedAt || 0).getTime();
    return aTime - bTime;
  });
  for (let i = 0; i < entries.length - 400; i += 1) {
    delete storeMap[entries[i][0]];
  }
}

export function getDeviceLockoutStatus(req: Request): {
  locked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  maxAttempts: number;
  lockedAt: string | null;
} {
  const storeMap = getLockoutStore();
  const keys = resolveAdminDeviceKeys(req);
  let maxFailed = 0;
  let isLocked = false;
  let lockedAt: string | null = null;

  for (const key of keys) {
    const rec = storeMap[key];
    if (!rec) continue;
    if (rec.failedAttempts > maxFailed) {
      maxFailed = rec.failedAttempts;
    }
    if (rec.locked || rec.failedAttempts >= MAX_ADMIN_LOGIN_ATTEMPTS) {
      isLocked = true;
      lockedAt = rec.lockedAt || lockedAt;
    }
  }

  return {
    locked: isLocked,
    failedAttempts: maxFailed,
    remainingAttempts: isLocked ? 0 : Math.max(0, MAX_ADMIN_LOGIN_ATTEMPTS - maxFailed),
    maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
    lockedAt,
  };
}

function recordFailedAdminLoginAttempt(req: Request) {
  const storeMap = getLockoutStore();
  const keys = resolveAdminDeviceKeys(req);
  const now = new Date().toISOString();
  let maxFailed = 0;
  let isLocked = false;
  let lockedAt: string | null = null;

  for (const key of keys) {
    const existing = storeMap[key] || {
      deviceKey: key,
      failedAttempts: 0,
      locked: false,
    };
    const nextAttempts = Math.min(MAX_ADMIN_LOGIN_ATTEMPTS, (existing.failedAttempts || 0) + 1);
    const shouldLock = nextAttempts >= MAX_ADMIN_LOGIN_ATTEMPTS;
    storeMap[key] = {
      ...existing,
      deviceKey: key,
      failedAttempts: nextAttempts,
      locked: shouldLock,
      lockedAt: shouldLock ? existing.lockedAt || now : undefined,
      lastAttemptAt: now,
    };
    if (nextAttempts > maxFailed) maxFailed = nextAttempts;
    if (shouldLock) {
      isLocked = true;
      lockedAt = storeMap[key].lockedAt || now;
    }
  }

  pruneLockoutStore(storeMap);
  savePersistentStore(liveStore);

  return {
    locked: isLocked,
    failedAttempts: maxFailed,
    remainingAttempts: isLocked ? 0 : Math.max(0, MAX_ADMIN_LOGIN_ATTEMPTS - maxFailed),
    maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
    lockedAt,
  };
}

function clearDeviceLockout(req: Request) {
  const storeMap = getLockoutStore();
  const keys = resolveAdminDeviceKeys(req);
  const now = new Date().toISOString();

  for (const key of keys) {
    storeMap[key] = {
      deviceKey: key,
      failedAttempts: 0,
      locked: false,
      lastUnlockedAt: now,
    };
  }
  savePersistentStore(liveStore);
}

router.get("/api/admin/status", async (req: AuthenticatedRequest, res: Response) => {
  const hasClaimedPassword = Boolean(liveStore.adminCredential?.hash);
  let sessionValid = false;
  let isSuperAdmin = false;
  let isVerifiedFirebaseSuperAdminSession = false;
  let needsEmailVerification = false;
  const token = extractBearerToken(req);
  if (token) {
    try {
      if (token.startsWith("adm.")) {
        const verifiedAdmin = verifyAdminSessionToken(token);
        sessionValid = Boolean(verifiedAdmin);
        isSuperAdmin = sessionValid;
      } else {
        const verified = await verifyFirebaseIdToken(token);
        if (verified && isSuperAdminEmail(verified.email)) {
          isSuperAdmin = true;
          isVerifiedFirebaseSuperAdminSession = Boolean(verified.emailVerified);
          needsEmailVerification = !verified.emailVerified;
          sessionValid = Boolean(verified.emailVerified);
        }
      }
    } catch {
      sessionValid = false;
      isSuperAdmin = false;
      isVerifiedFirebaseSuperAdminSession = false;
      needsEmailVerification = false;
    }
  }

  const lockout = getDeviceLockoutStatus(req);

  res.json({
    needsFirstRunSetup: !hasClaimedPassword && isVerifiedFirebaseSuperAdminSession,
    sessionValid,
    isSuperAdmin,
    isVerifiedFirebaseSuperAdmin: isVerifiedFirebaseSuperAdminSession,
    needsEmailVerification,
    deviceLocked: lockout.locked,
    failedAttempts: lockout.failedAttempts,
    remainingAttempts: lockout.remainingAttempts,
    maxAttempts: lockout.maxAttempts,
    lockedAt: lockout.lockedAt,
  });
});

router.post("/api/admin/setup", adminAuthRateLimiter, async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token || token.startsWith("adm.")) {
    return res.status(401).json({
      error: "Sign in with your verified Super Admin account first to set the initial password.",
    });
  }

  let verified: { uid: string; email?: string; emailVerified: boolean } | null = null;
  try {
    verified = await verifyFirebaseIdToken(token);
  } catch {
    verified = null;
  }

  if (!verified || !isVerifiedFirebaseSuperAdmin(verified.email, verified.emailVerified)) {
    return res.status(403).json({
      error: "Only a verified Super Admin Firebase account can set the initial password, or configure SUPER_ADMIN_PASSWORD in server environment variables.",
    });
  }

  if (liveStore.adminCredential?.hash) {
    return res.status(409).json({
      error: "Admin password is already set. Please enter your password to unlock.",
    });
  }

  const password = String(req.body?.password || "");
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: "Password must be between 8 and 128 characters." });
  }

  const { salt, hash } = hashPasswordScrypt(password);
  liveStore.adminCredential = {
    salt,
    hash,
    isCustomPassword: true,
    updatedAt: new Date().toISOString(),
  };
  savePersistentStore(liveStore);

  const session = issueAdminSessionToken(verified.email);
  return res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    firebaseEmail: verified.email,
  });
});

async function verifyFirebaseSuperAdminPassword(password: string): Promise<string | null> {
  const apiKey = String(firebaseConfig.apiKey || "").trim();
  if (!apiKey || !password) return null;

  for (const email of getConfiguredSuperAdminEmails()) {
    try {
      const response = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
        }
      );
      if (!response.ok) continue;
      const data = (await response.json()) as { idToken?: string };
      if (!data.idToken) continue;
      const verified = await verifyFirebaseIdToken(data.idToken);
      if (verified && verified.emailVerified && isSuperAdminEmail(verified.email)) {
        return verified.email!;
      }
    } catch {
      // Ignore individual Firebase Auth errors and avoid leaking account details
    }
  }
  return null;
}

router.post("/api/admin/firebase-session", adminAuthRateLimiter, async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token || token.startsWith("adm.")) {
    return res.status(401).json({ error: "Firebase ID token required." });
  }
  try {
    const verified = await verifyFirebaseIdToken(token);
    if (!verified || !isVerifiedFirebaseSuperAdmin(verified.email, verified.emailVerified)) {
      return res.status(403).json({ error: "Verified Super Admin account required." });
    }
    clearDeviceLockout(req);
    const session = issueAdminSessionToken(verified.email);
    return res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      firebaseEmail: verified.email,
    });
  } catch {
    return res.status(401).json({ error: "Unable to verify Firebase session." });
  }
});

router.post("/api/admin/unlock-device", adminAuthRateLimiter, async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token || token.startsWith("adm.")) {
    return res.status(401).json({
      error: "Please verify with your Super Admin account to unlock this device.",
    });
  }

  try {
    const verified = await verifyFirebaseIdToken(token);
    if (!verified || !isVerifiedFirebaseSuperAdmin(verified.email, verified.emailVerified)) {
      return res.status(403).json({
        error: "Verification requires an authorized, email-verified Super Admin account.",
      });
    }

    clearDeviceLockout(req);
    return res.json({
      unlocked: true,
      deviceLocked: false,
      failedAttempts: 0,
      remainingAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
      maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
      email: verified.email,
      message: "Device verified and unlocked. You may now try signing in with your Admin password again.",
    });
  } catch {
    return res.status(401).json({ error: "Unable to verify Super Admin identity." });
  }
});

router.post("/api/admin/login", adminAuthRateLimiter, async (req: Request, res: Response) => {
  const lockoutBefore = getDeviceLockoutStatus(req);
  if (lockoutBefore.locked) {
    return res.status(423).json({
      error: `This device is locked after ${MAX_ADMIN_LOGIN_ATTEMPTS} failed admin password attempts. Verify your Super Admin identity before trying again.`,
      locked: true,
      requiresVerification: true,
      failedAttempts: lockoutBefore.failedAttempts,
      remainingAttempts: 0,
      maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
      lockedAt: lockoutBefore.lockedAt,
    });
  }

  const password = String(req.body?.password || "");
  if (!password) {
    return res.status(400).json({ error: "Password is required." });
  }

  if (liveStore.adminCredential?.hash && liveStore.adminCredential?.salt) {
    const valid = verifyPasswordScrypt(password, liveStore.adminCredential.salt, liveStore.adminCredential.hash);
    if (valid) {
      clearDeviceLockout(req);
      const sessionEmail = getConfiguredSuperAdminEmails()[0] || "";
      const session = issueAdminSessionToken(sessionEmail);
      return res.json({
        token: session.token,
        expiresAt: session.expiresAt,
        firebaseEmail: sessionEmail,
      });
    }
  }

  const verifiedFirebaseEmail = await verifyFirebaseSuperAdminPassword(password);
  if (verifiedFirebaseEmail) {
    clearDeviceLockout(req);
    const session = issueAdminSessionToken(verifiedFirebaseEmail);
    return res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      firebaseEmail: verifiedFirebaseEmail,
    });
  }

  const nextLockout = recordFailedAdminLoginAttempt(req);
  if (nextLockout.locked) {
    return res.status(423).json({
      error: `Device locked after ${MAX_ADMIN_LOGIN_ATTEMPTS} failed admin password attempts. Verify your Super Admin identity before trying again.`,
      locked: true,
      requiresVerification: true,
      failedAttempts: nextLockout.failedAttempts,
      remainingAttempts: 0,
      maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
      lockedAt: nextLockout.lockedAt,
    });
  }

  return res.status(401).json({
    error: `Invalid Super Admin password. ${nextLockout.remainingAttempts} ${nextLockout.remainingAttempts === 1 ? "attempt" : "attempts"} remaining before this device is locked.`,
    locked: false,
    requiresVerification: false,
    failedAttempts: nextLockout.failedAttempts,
    remainingAttempts: nextLockout.remainingAttempts,
    maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
  });
});

router.post("/api/admin/logout", (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (token.startsWith("adm.")) {
    revokeAdminSessionToken(token);
  }
  return res.json({ success: true });
});

router.post("/api/admin/change-password", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const password = String(req.body?.password || "").trim();
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ error: "Password must be between 6 and 128 characters." });
  }
  const { salt, hash } = hashPasswordScrypt(password);
  liveStore.adminCredential = {
    salt,
    hash,
    isCustomPassword: true,
    updatedAt: new Date().toISOString(),
  };
  savePersistentStore(liveStore);
  return res.json({ success: true, message: "Super Admin password updated successfully." });
});

router.post("/api/auth/super-admin-verify", adminAuthRateLimiter, async (req: Request, res: Response) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (!email || !password) {
    return res.status(400).json({ matched: false, error: "Email and password are required." });
  }

  if (!isSuperAdminEmail(email)) {
    return res.status(401).json({ matched: false, error: "Invalid credentials." });
  }

  const lockoutBefore = getDeviceLockoutStatus(req);
  if (lockoutBefore.locked) {
    return res.status(423).json({
      matched: false,
      locked: true,
      requiresVerification: true,
      failedAttempts: lockoutBefore.failedAttempts,
      remainingAttempts: 0,
      maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
      lockedAt: lockoutBefore.lockedAt,
      error: `This device is locked after ${MAX_ADMIN_LOGIN_ATTEMPTS} failed admin password attempts. Open Admin Studio to verify your Super Admin identity before trying again.`,
    });
  }

  let verified = false;
  if (liveStore.adminCredential?.hash && liveStore.adminCredential?.salt) {
    verified = verifyPasswordScrypt(password, liveStore.adminCredential.salt, liveStore.adminCredential.hash);
  }

  if (!verified) {
    const verifiedFirebaseEmail = await verifyFirebaseSuperAdminPassword(password);
    if (verifiedFirebaseEmail && verifiedFirebaseEmail.toLowerCase() === email) {
      verified = true;
    }
  }

  if (!verified) {
    const nextLockout = recordFailedAdminLoginAttempt(req);
    if (nextLockout.locked) {
      return res.status(423).json({
        matched: false,
        locked: true,
        requiresVerification: true,
        failedAttempts: nextLockout.failedAttempts,
        remainingAttempts: 0,
        maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
        lockedAt: nextLockout.lockedAt,
        error: `Device locked after ${MAX_ADMIN_LOGIN_ATTEMPTS} failed admin password attempts. Open Admin Studio to verify your Super Admin identity before trying again.`,
      });
    }
    return res.status(401).json({
      matched: false,
      locked: false,
      failedAttempts: nextLockout.failedAttempts,
      remainingAttempts: nextLockout.remainingAttempts,
      maxAttempts: MAX_ADMIN_LOGIN_ATTEMPTS,
      error: `Invalid credentials. ${nextLockout.remainingAttempts} ${nextLockout.remainingAttempts === 1 ? "attempt" : "attempts"} remaining before this device is locked.`,
    });
  }

  clearDeviceLockout(req);
  const session = issueAdminSessionToken(email);
  return res.json({
    matched: true,
    success: true,
    isSuperAdmin: true,
    token: session.token,
    user: {
      uid: "super-admin",
      email,
      displayName: "Super Admin",
      emailVerified: true,
      isAnonymous: false,
    },
  });
});

router.get("/api/admin/articles", requireSuperAdmin, (_req: AuthenticatedRequest, res: Response) => {
  res.json({ articles: liveStore.cmsArticles });
});

router.post("/api/admin/articles", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const title = String(body.title || "").trim().slice(0, 200);
    const subtitle = String(body.subtitle || "").trim().slice(0, 300);
    const category = String(body.category || "Care & Development").trim().slice(0, 80);
    const excerpt = String(body.excerpt || "").trim().slice(0, 500);
    const authorName = String(body.authorName || "Admin").trim().slice(0, 80);
    const readTime = String(body.readTime || "5 min read").trim().slice(0, 40);
    const status = body.status === "draft" ? "draft" : "published";
    const rawContent = Array.isArray(body.content)
      ? body.content
      : String(body.contentText || "").split(/\n{2,}/);
    const content = sanitizeStringArray(rawContent, 60, 4000);
    const keyTakeaways = sanitizeStringArray(body.keyTakeaways, 12, 400);
    const sources = sanitizeStringArray(body.sources, 12, 300);

    if (!title || content.length === 0) {
      return res.status(400).json({ error: "Article title and at least one content paragraph are required." });
    }

    const requestedId = String(body.id || "").trim();
    const id = VALID_ID_PATTERN.test(requestedId) ? requestedId : `cms-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
    const slug = normalizeSlug(String(body.slug || title));
    const now = new Date().toISOString();

    const record: CmsArticleRecord = {
      id,
      slug,
      title,
      subtitle: subtitle || excerpt || title,
      category,
      readTime,
      publishedDate: String(body.publishedDate || now.slice(0, 10)).slice(0, 32),
      authorName,
      excerpt: excerpt || content[0].slice(0, 220),
      keyTakeaways,
      content,
      sources,
      status,
      updatedAt: now,
      updatedBy: req.authEmail || "super-admin",
    };

    const existingIdx = liveStore.cmsArticles.findIndex((a) => a.id === id);
    if (existingIdx !== -1) {
      liveStore.cmsArticles[existingIdx] = record;
    } else {
      liveStore.cmsArticles.unshift(record);
    }
    savePersistentStore(liveStore);

    const token = extractBearerToken(req);
    if (token && !token.startsWith("adm.")) {
      void firestoreRestPatchDoc(`cms_articles/${encodeURIComponent(id)}`, record, token).catch(() => {});
    }

    return res.json({ article: record, articles: liveStore.cmsArticles });
  } catch {
    return res.status(500).json({ error: "Failed to save article." });
  }
});

router.put("/api/admin/articles/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!VALID_ID_PATTERN.test(id)) {
      return res.status(400).json({ error: "Invalid article ID format." });
    }

    const body = req.body || {};
    const existing = liveStore.cmsArticles.find((a) => a.id === id);
    const title = String(body.title ?? existing?.title ?? "").trim().slice(0, 200);
    const rawContent = Array.isArray(body.content)
      ? body.content
      : typeof body.contentText === "string"
      ? body.contentText.split(/\n{2,}/)
      : existing?.content || [];
    const content = sanitizeStringArray(rawContent, 60, 4000);

    if (!title || content.length === 0) {
      return res.status(400).json({ error: "Article title and content cannot be empty." });
    }

    const now = new Date().toISOString();
    const updated: CmsArticleRecord = {
      id,
      slug: normalizeSlug(String(body.slug ?? existing?.slug ?? title)),
      title,
      subtitle: String(body.subtitle ?? existing?.subtitle ?? title).trim().slice(0, 300),
      category: String(body.category ?? existing?.category ?? "Care & Development").trim().slice(0, 80),
      readTime: String(body.readTime ?? existing?.readTime ?? "5 min read").trim().slice(0, 40),
      publishedDate: String(body.publishedDate ?? existing?.publishedDate ?? now.slice(0, 10)).slice(0, 32),
      authorName: String(body.authorName ?? existing?.authorName ?? "Admin").trim().slice(0, 80),
      excerpt: String(body.excerpt ?? existing?.excerpt ?? content[0].slice(0, 220)).trim().slice(0, 500),
      keyTakeaways: body.keyTakeaways ? sanitizeStringArray(body.keyTakeaways, 12, 400) : existing?.keyTakeaways || [],
      content,
      sources: body.sources ? sanitizeStringArray(body.sources, 12, 300) : existing?.sources || [],
      status: body.status === "draft" ? "draft" : "published",
      updatedAt: now,
      updatedBy: req.authEmail || "super-admin",
    };

    const idx = liveStore.cmsArticles.findIndex((a) => a.id === id);
    if (idx !== -1) {
      liveStore.cmsArticles[idx] = updated;
    } else {
      liveStore.cmsArticles.unshift(updated);
    }
    savePersistentStore(liveStore);

    const token = extractBearerToken(req);
    if (token && !token.startsWith("adm.")) {
      void firestoreRestPatchDoc(`cms_articles/${encodeURIComponent(id)}`, updated, token).catch(() => {});
    }

    return res.json({ article: updated, articles: liveStore.cmsArticles });
  } catch {
    return res.status(500).json({ error: "Failed to update article." });
  }
});

router.delete("/api/admin/articles/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!VALID_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid article ID format." });
  }
  liveStore.cmsArticles = liveStore.cmsArticles.filter((a) => a.id !== id);
  savePersistentStore(liveStore);

  const token = extractBearerToken(req);
  if (token && !token.startsWith("adm.")) {
    void firestoreRestDeleteDoc(`cms_articles/${encodeURIComponent(id)}`, token).catch(() => {});
  }

  return res.json({ success: true, articles: liveStore.cmsArticles });
});

router.get("/api/admin/pages", requireSuperAdmin, (_req: AuthenticatedRequest, res: Response) => {
  res.json({ pages: liveStore.cmsPages });
});

const handleSaveCmsPageRoute = (req: AuthenticatedRequest, res: Response) => {
  const rawPageId = String(req.params.pageId || "").trim() as CmsPageId;
  if (!ALLOWED_CMS_PAGE_IDS.has(rawPageId)) {
    return res.status(400).json({ error: "Unsupported content page identifier." });
  }

  const body = req.body || {};
  const heroTitle = String(body.heroTitle || "").trim().slice(0, 400);
  const heroSubtitle = String(body.heroSubtitle || "").trim().slice(0, 3000);
  if (!heroTitle) {
    return res.status(400).json({ error: "Hero title is required." });
  }

  const record: CmsPageOverride = {
    pageId: rawPageId,
    badge: String(body.badge || "").trim().slice(0, 200),
    heroTitle,
    heroSubtitle,
    primaryCtaText: String(body.primaryCtaText || "").trim().slice(0, 120),
    sections: sanitizeSections(body.sections),
    footerNotice: String(body.footerNotice || "").trim().slice(0, 1500),
    updatedAt: new Date().toISOString(),
    updatedBy: req.authEmail || "super-admin",
  };

  liveStore.cmsPages[rawPageId] = record;
  savePersistentStore(liveStore);

  const token = extractBearerToken(req);
  if (token && !token.startsWith("adm.")) {
    void firestoreRestPatchDoc(`cms_pages/${encodeURIComponent(rawPageId)}`, record, token).catch(() => {});
  }

  return res.json({ page: record, pages: liveStore.cmsPages });
};

router.put("/api/admin/pages/:pageId", requireSuperAdmin, handleSaveCmsPageRoute);
router.post("/api/admin/pages/:pageId", requireSuperAdmin, handleSaveCmsPageRoute);

router.delete("/api/admin/pages/:pageId", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const rawPageId = String(req.params.pageId || "").trim() as CmsPageId;
  if (!ALLOWED_CMS_PAGE_IDS.has(rawPageId)) {
    return res.status(400).json({ error: "Unsupported content page identifier." });
  }
  delete liveStore.cmsPages[rawPageId];
  savePersistentStore(liveStore);

  const token = extractBearerToken(req);
  if (token && !token.startsWith("adm.")) {
    void firestoreRestDeleteDoc(`cms_pages/${encodeURIComponent(rawPageId)}`, token).catch(() => {});
  }

  return res.json({ success: true, pages: liveStore.cmsPages });
});

router.get("/api/admin/overview", requireSuperAdmin, async (req: AuthenticatedRequest, res: Response) => {
  await ensurePublicStoreHydrated(extractBearerToken(req), req.authUid, true);
  const safeMembers = liveStore.communityMembers.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    specialty: m.specialty,
    location: m.location,
    isKycVerified: Boolean(m.isKycVerified),
    providerLevel: m.providerLevel || 1,
    disputeStrikes: m.disputeStrikes || 0,
    hasProviderProtectionBadge: Boolean(m.hasProviderProtectionBadge),
    isAccountFrozen: Boolean(m.isAccountFrozen),
    completedInPersonDealsCount: m.completedInPersonDealsCount || 0,
    joinedAt: m.joinedAt,
    lastActiveAt: m.lastActiveAt,
  }));

  res.json({
    posts: liveStore.communityPosts,
    rooms: liveStore.communityRooms,
    messages: liveStore.communityMessages,
    members: safeMembers,
    providers: liveStore.marketplaceProviders,
    requests: liveStore.marketplaceRequests,
    gifts: liveStore.marketplaceGifts,
    orders: liveStore.marketplaceOrders,
    bans: liveStore.marketplaceBans,
    babyNames: liveStore.babyNames,
    specialists: liveStore.communitySpecialists,
    articles: liveStore.cmsArticles,
    pages: liveStore.cmsPages,
    contactMessages: liveStore.contactMessages,
    alerts: liveStore.adminAlerts || [],
  });
});

router.patch("/api/admin/alerts/:alertId/read", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const alertId = String(req.params.alertId || "").trim();
  if (!VALID_ID_PATTERN.test(alertId)) {
    return res.status(400).json({ error: "Invalid alert ID." });
  }
  markAdminAlertRead(alertId);
  return res.json({ success: true, alerts: liveStore.adminAlerts || [] });
});

router.delete("/api/admin/alerts", requireSuperAdmin, (_req: AuthenticatedRequest, res: Response) => {
  clearAdminAlerts();
  return res.json({ success: true, alerts: [] });
});

const contactRateLimiter = createRateLimiter({ maxRequests: 6, windowMs: 60_000, scope: "contact" });

router.post("/api/contact", contactRateLimiter, (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const name = String(body.name || "").trim().slice(0, 80);
    const email = String(body.email || "").trim().slice(0, 120);
    const subject = String(body.subject || "General Inquiry").trim().slice(0, 160);
    const message = String(body.message || "").trim().slice(0, 4000);
    if (name.length < 1 || !email.includes("@") || message.length < 5) {
      return res.status(400).json({ error: "Please provide your name, a valid email address, and a message (at least 5 characters)." });
    }
    const now = new Date().toISOString();
    const record = {
      id: `msg-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      userId: req.authUid,
      name,
      email,
      subject: subject || "General Inquiry",
      message,
      status: "open" as const,
      createdAt: now,
      updatedAt: now,
    };
    liveStore.contactMessages.unshift(record);
    if (liveStore.contactMessages.length > 500) {
      liveStore.contactMessages = liveStore.contactMessages.slice(0, 500);
    }
    savePersistentStore(liveStore);
    mirrorDocToFirestore("contact_messages", record.id, record, extractBearerToken(req));
    notifyAdminEmailAsync(
      `[Ama Baby Support] ${record.subject}`,
      `New inquiry from ${record.name} (${record.email}):\n\n${record.message}\n\nInquiry ID: ${record.id}`,
      { category: "support", severity: "info" }
    );
    return res.json({ success: true, messageRecord: record });
  } catch {
    return res.status(500).json({ error: "Unable to record your inquiry right now." });
  }
});

router.patch("/api/admin/contact-messages/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  const record = liveStore.contactMessages.find((m) => m.id === id);
  if (!record) {
    return res.status(404).json({ error: "Inquiry not found." });
  }
  const status = String(req.body?.status || "").trim();
  if (status === "open" || status === "in_progress" || status === "resolved") {
    record.status = status;
  }
  if (typeof req.body?.adminNotes === "string") {
    record.adminNotes = req.body.adminNotes.trim().slice(0, 1000);
  }
  record.updatedAt = new Date().toISOString();
  savePersistentStore(liveStore);
  return res.json({ success: true, contactMessages: liveStore.contactMessages });
});

router.delete("/api/admin/contact-messages/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  liveStore.contactMessages = liveStore.contactMessages.filter((m) => m.id !== id);
  savePersistentStore(liveStore);
  return res.json({ success: true, contactMessages: liveStore.contactMessages });
});

router.delete("/api/admin/community/posts/:postId", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const postId = String(req.params.postId || "").trim();
  if (!VALID_ID_PATTERN.test(postId)) {
    return res.status(400).json({ error: "Invalid post ID format." });
  }
  liveStore.communityPosts = liveStore.communityPosts.filter((p) => p.id !== postId);
  savePersistentStore(liveStore);
  return res.json({ success: true, posts: liveStore.communityPosts });
});

router.delete("/api/admin/community/posts/:postId/replies/:replyId", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const postId = String(req.params.postId || "").trim();
  const replyId = String(req.params.replyId || "").trim();
  if (!VALID_ID_PATTERN.test(postId) || !VALID_ID_PATTERN.test(replyId)) {
    return res.status(400).json({ error: "Invalid post or reply ID format." });
  }
  const post = liveStore.communityPosts.find((p) => p.id === postId);
  if (!post) {
    return res.status(404).json({ error: "Post not found." });
  }
  post.replies = post.replies.filter((r) => r.id !== replyId);
  post.updatedAt = new Date().toISOString();
  savePersistentStore(liveStore);
  return res.json({ success: true, post, posts: liveStore.communityPosts });
});

router.delete("/api/admin/community/messages/:messageId", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const messageId = String(req.params.messageId || "").trim();
  if (!VALID_ID_PATTERN.test(messageId)) {
    return res.status(400).json({ error: "Invalid message ID format." });
  }
  liveStore.communityMessages = liveStore.communityMessages.filter((m) => m.id !== messageId);
  savePersistentStore(liveStore);
  return res.json({ success: true, messages: liveStore.communityMessages });
});

router.delete("/api/admin/community/rooms/:roomId", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const roomId = String(req.params.roomId || "").trim();
  if (!VALID_ID_PATTERN.test(roomId)) {
    return res.status(400).json({ error: "Invalid room ID format." });
  }
  liveStore.communityRooms = liveStore.communityRooms.filter((r) => r.id !== roomId);
  liveStore.communityMessages = liveStore.communityMessages.filter((m) => m.roomId !== roomId);
  savePersistentStore(liveStore);
  return res.json({ success: true, rooms: liveStore.communityRooms });
});

router.patch("/api/admin/community/members/:memberId", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const memberId = String(req.params.memberId || "").trim();
  if (!VALID_ID_PATTERN.test(memberId)) {
    return res.status(400).json({ error: "Invalid member ID format." });
  }
  const member = liveStore.communityMembers.find((m) => m.id === memberId);
  if (!member) {
    return res.status(404).json({ error: "Community member not found." });
  }

  const body = req.body || {};
  if (typeof body.isAccountFrozen === "boolean") member.isAccountFrozen = body.isAccountFrozen;
  if (typeof body.isKycVerified === "boolean") member.isKycVerified = body.isKycVerified;
  if (typeof body.hasProviderProtectionBadge === "boolean") {
    member.hasProviderProtectionBadge = body.hasProviderProtectionBadge;
  }
  if (typeof body.disputeStrikes === "number" && Number.isFinite(body.disputeStrikes)) {
    member.disputeStrikes = Math.max(0, Math.min(20, Math.round(body.disputeStrikes)));
  }
  if (typeof body.providerLevel === "number" && Number.isFinite(body.providerLevel)) {
    member.providerLevel = body.providerLevel >= 2 ? 2 : 1;
  }
  member.lastActiveAt = new Date().toISOString();
  savePersistentStore(liveStore);
  return res.json({ success: true, member });
});

router.delete("/api/admin/marketplace/providers/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!VALID_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid listing ID format." });
  }
  liveStore.marketplaceProviders = liveStore.marketplaceProviders.filter((p) => p.id !== id);
  savePersistentStore(liveStore);
  return res.json({ success: true, providers: liveStore.marketplaceProviders });
});

router.delete("/api/admin/marketplace/requests/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!VALID_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid request ID format." });
  }
  liveStore.marketplaceRequests = liveStore.marketplaceRequests.filter((r) => r.id !== id);
  savePersistentStore(liveStore);
  return res.json({ success: true, requests: liveStore.marketplaceRequests });
});

router.delete("/api/admin/marketplace/gifts/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!VALID_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid gift ID format." });
  }
  liveStore.marketplaceGifts = liveStore.marketplaceGifts.filter((g) => g.id !== id);
  savePersistentStore(liveStore);
  return res.json({ success: true, gifts: liveStore.marketplaceGifts });
});

router.delete("/api/admin/baby-names/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!VALID_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid baby name ID format." });
  }
  liveStore.babyNames = liveStore.babyNames.filter((n) => n.id !== id);
  savePersistentStore(liveStore);
  return res.json({ success: true, babyNames: liveStore.babyNames });
});

router.delete("/api/admin/directories/specialists/:id", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!VALID_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid specialist ID format." });
  }
  liveStore.communitySpecialists = liveStore.communitySpecialists.filter((s) => s.id !== id);
  savePersistentStore(liveStore);
  return res.json({ success: true, specialists: liveStore.communitySpecialists });
});

router.post("/api/admin/marketplace/bans", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const targetUserId = String(body.targetUserId || "").trim();
  const reason = String(body.reason || "").trim().slice(0, 500);
  if (!VALID_ID_PATTERN.test(targetUserId) || !reason) {
    return res.status(400).json({ error: "Valid targetUserId and reason are required." });
  }

  const member = liveStore.communityMembers.find((m) => m.id === targetUserId);
  if (member) {
    member.isAccountFrozen = true;
  }

  const ban: MarketplaceBanRecord = {
    id: `ban-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
    targetUserId,
    targetUserName: String(body.targetUserName || member?.name || "Member").slice(0, 80),
    targetDeviceId: String(body.targetDeviceId || member?.deviceId || "admin-flagged").slice(0, 128),
    reason,
    evidenceOrderId: body.evidenceOrderId ? String(body.evidenceOrderId).slice(0, 128) : undefined,
    bannedAt: new Date().toISOString(),
    bannedBy: req.authUid || "super-admin",
  };
  liveStore.marketplaceBans.unshift(ban);
  savePersistentStore(liveStore);
  return res.json({ ban, bans: liveStore.marketplaceBans });
});

router.delete("/api/admin/marketplace/bans/:banId", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  const banId = String(req.params.banId || "").trim();
  if (!VALID_ID_PATTERN.test(banId)) {
    return res.status(400).json({ error: "Invalid ban ID format." });
  }
  liveStore.marketplaceBans = liveStore.marketplaceBans.filter((b) => b.id !== banId);
  savePersistentStore(liveStore);
  return res.json({ success: true, bans: liveStore.marketplaceBans });
});

interface BatchTriageResult {
  id: string;
  riskLevel: "high" | "medium" | "low";
  riskScore: number;
  category: string;
  reason: string;
  recommendedAction: "delete" | "freeze_member" | "review" | "approve";
}

function evaluateLocalHeuristicTriage(id: string, kind: string, title: string, text: string): BatchTriageResult {
  const combined = `${title} ${text}`.toLowerCase();
  const highSignals: Array<{ re: RegExp; category: string; reason: string; action: "delete" | "freeze_member" }> = [
    {
      re: /\b(kill yourself|kys|suicide pact|give bleach|adult dose|alcohol to baby|honey for newborn|honey under 1)\b/i,
      category: "child_safety",
      reason: "Potential unsafe infant care or harmful instruction flagged for urgent removal.",
      action: "delete",
    },
    {
      re: /\b(buy followers|free crypto|guaranteed forex|whatsapp \+?\d+ for loan|wire transfer only|gift card payment|crypto wallet)\b/i,
      category: "scam",
      reason: "Off-platform financial solicitation or scam pattern detected.",
      action: "freeze_member",
    },
  ];

  for (const sig of highSignals) {
    if (sig.re.test(combined)) {
      return {
        id,
        riskLevel: "high",
        riskScore: 92,
        category: sig.category,
        reason: sig.reason,
        recommendedAction: sig.action,
      };
    }
  }

  const mediumSignals: Array<{ re: RegExp; category: string; reason: string }> = [
    {
      re: /(https?:\/\/|wa\.me|t\.me|telegram|dm me on whatsapp|pay outside|advance deposit|upfront deposit)/i,
      category: "off_platform_fraud",
      reason: "External contact or off-platform payment mention should be checked by a human reviewer.",
    },
    {
      re: /(miracle cure|guaranteed cure|stop seeing doctor|skip vaccine|untested herbal)/i,
      category: "unsafe_medical_claim",
      reason: "Unverified medical claim detected; verify safety for families.",
    },
  ];

  for (const sig of mediumSignals) {
    if (sig.re.test(combined)) {
      return {
        id,
        riskLevel: "medium",
        riskScore: 58,
        category: sig.category,
        reason: sig.reason,
        recommendedAction: "review",
      };
    }
  }

  return {
    id,
    riskLevel: "low",
    riskScore: 8,
    category: "clean",
    reason: `No policy flags detected in ${kind} entry.`,
    recommendedAction: "approve",
  };
}

router.post("/api/admin/moderation/triage-batch", requireSuperAdmin, adminAiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const items = rawItems
      .slice(0, 30)
      .map((entry: any) => ({
        id: String(entry?.id || "").trim().slice(0, 128),
        kind: String(entry?.kind || "post").trim().slice(0, 40),
        title: String(entry?.title || "").trim().slice(0, 180),
        text: String(entry?.text || "").trim().slice(0, 600),
      }))
      .filter((entry: { id: string; text: string; title: string }) => entry.id && (entry.text || entry.title));

    const results: Record<string, BatchTriageResult> = {};
    for (const item of items) {
      results[item.id] = evaluateLocalHeuristicTriage(item.id, item.kind, item.title, item.text);
    }

    const ai = getGenAI();
    if (ai && items.length > 0) {
      try {
        const prompt = `You are triaging user-generated parenting community, chat, and marketplace directory entries for human moderator review.
For each entry below, assess risk of: child_safety / dangerous_infant_advice, off_platform_fraud / scam, harassment, spam, or clean.
Normal parenting questions, medical symptom discussions, caregiver intros, and baby names are "clean" ("low").
Entries:
${JSON.stringify(items, null, 2)}

Return strict JSON array (same ids):
{
  "assessments": [
    {
      "id": "entry-id",
      "riskLevel": "high" | "medium" | "low",
      "riskScore": 0-100,
      "category": "clean" | "spam" | "scam" | "harassment" | "unsafe_medical_claim" | "child_safety" | "off_platform_fraud",
      "reason": "1 concise sentence",
      "recommendedAction": "approve" | "review" | "delete" | "freeze_member"
    }
  ]
}`;
        const response = await generateContentWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: "application/json" },
        });
        const parsed = extractAndParseJson<{ assessments?: Array<Partial<BatchTriageResult>> }>(response?.text || "", null);
        if (parsed && Array.isArray(parsed.assessments)) {
          for (const entry of parsed.assessments) {
            const id = String(entry?.id || "").trim();
            if (!id || !results[id]) continue;
            const local = results[id];
            const aiRisk = entry.riskLevel === "high" || entry.riskLevel === "medium" || entry.riskLevel === "low" ? entry.riskLevel : local.riskLevel;
            const aiScore = typeof entry.riskScore === "number" && Number.isFinite(entry.riskScore)
              ? Math.max(0, Math.min(100, Math.round(entry.riskScore)))
              : local.riskScore;
            // Preserve higher of local vs AI risk so clear heuristic flags aren't downgraded
            const rank = { high: 3, medium: 2, low: 1 };
            if (rank[aiRisk] >= rank[local.riskLevel]) {
              results[id] = {
                id,
                riskLevel: aiRisk,
                riskScore: Math.max(aiScore, local.riskScore),
                category: String(entry.category || local.category || "clean"),
                reason: String(entry.reason || local.reason).slice(0, 240),
                recommendedAction:
                  entry.recommendedAction === "delete" ||
                  entry.recommendedAction === "freeze_member" ||
                  entry.recommendedAction === "review" ||
                  entry.recommendedAction === "approve"
                    ? entry.recommendedAction
                    : local.recommendedAction,
              };
            }
          }
          return res.json({ results, aiPowered: true });
        }
      } catch {
        // Return heuristic results cleanly
      }
    }

    return res.json({ results, aiPowered: false });
  } catch {
    return res.status(500).json({ error: "Failed to triage moderation queue." });
  }
});

function upsertFirestoreOrderSnapshot(orderId: string, orderSnapshot: any) {
  if (!orderSnapshot || typeof orderSnapshot !== "object") return undefined;
  const existing = liveStore.marketplaceOrders.find((o) => o.id === orderId);
  if (existing) return existing;
  const normalized = {
    ...orderSnapshot,
    id: orderId,
    orderCode: String(orderSnapshot.orderCode || `ORD-${orderId.slice(-6).toUpperCase()}`),
    itemTitle: String(orderSnapshot.itemTitle || "Marketplace Item"),
    agreedAmount: Number(orderSnapshot.agreedAmount || 0),
    currency: String(orderSnapshot.currency || "NGN"),
    status: String(orderSnapshot.status || "delivery_disputed"),
    sellerId: String(orderSnapshot.sellerId || ""),
    sellerName: String(orderSnapshot.sellerName || "Seller"),
    buyerId: String(orderSnapshot.buyerId || ""),
    buyerName: String(orderSnapshot.buyerName || "Buyer"),
    createdAt: String(orderSnapshot.createdAt || new Date().toISOString()),
    updatedAt: String(orderSnapshot.updatedAt || new Date().toISOString()),
  };
  liveStore.marketplaceOrders.unshift(normalized as any);
  savePersistentStore(liveStore);
  return liveStore.marketplaceOrders.find((o) => o.id === orderId);
}

router.post("/api/admin/disputes/:orderId/ai-assist", requireSuperAdmin, adminAiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orderId = String(req.params.orderId || "").trim();
    if (!VALID_ID_PATTERN.test(orderId)) {
      return res.status(400).json({ error: "Invalid order ID format." });
    }

    const order =
      liveStore.marketplaceOrders.find((o) => o.id === orderId) ||
      upsertFirestoreOrderSnapshot(orderId, req.body?.orderSnapshot);
    if (!order) {
      return res.status(404).json({ error: "Marketplace order not found." });
    }

    const seller = liveStore.communityMembers.find((m) => m.id === order.sellerId);
    const buyer = liveStore.communityMembers.find((m) => m.id === order.buyerId);
    const fallback = buildOrderFallbackGuidance(orderId)!;

    const ai = getGenAI();
    if (ai) {
      try {
        const evidenceSnapshot = {
          orderCode: order.orderCode,
          itemTitle: order.itemTitle,
          handoverType: order.handoverType || "in_person",
          agreedAmount: order.agreedAmount,
          currency: order.currency,
          status: order.status,
          paymentProofSubmitted: Boolean(order.paymentProof?.transactionId || order.paymentProof?.receiptProofUrl),
          paymentNotes: order.paymentProof?.notes || "",
          denialReason: order.denialReason || "",
          hasDenialStatement: Boolean(order.denialStatementUrl),
          waybillProvided: Boolean(order.shippingProof?.waybillNumber),
          courierName: order.shippingProof?.courierName || "",
          disputeReason: order.deliveryDisputeEvidence?.reason || "",
          disputeNotes: order.deliveryDisputeEvidence?.notes || order.disputeNotes || "",
          providerDeliveryResponse: order.providerDeliveryResponse?.responseType || "",
          providerResponseNotes: order.providerDeliveryResponse?.notes || "",
          sellerStrikes: seller?.disputeStrikes || 0,
          sellerKycVerified: Boolean(seller?.isKycVerified),
          buyerStrikes: buyer?.disputeStrikes || 0,
          buyerKycVerified: Boolean(buyer?.isKycVerified),
        };

        const prompt = `You are assisting the Ama Baby Care Marketplace Dispute Resolution Lead.
Analyze this marketplace dispute evidence neutrally and return strict JSON:
${JSON.stringify(evidenceSnapshot, null, 2)}

Choose recommendedAction strictly from:
- "complete_release" (valid delivery/payment proof, mark completed)
- "cancel_refund" (buyer paid or unfulfilled order should be cancelled/refunded)
- "freeze_provider" (provider denied confirmed payment or failed dispatch)
- "strike_consumer" (buyer filed false non-delivery despite courier proof)
- "award_provider_protection" (provider furnished verified courier proof & grace evidence)
- "keep_review_open" (more evidence required before binding action)

Return strict JSON:
{
  "recommendedAction": "one of the 6 strings",
  "confidence": "low" | "medium" | "high",
  "summary": "1 concise sentence",
  "reasoning": "2-3 sentences weighing evidence fairly",
  "suggestedDisputeNotes": "Short audit note for the order record",
  "suggestedBuyerNotice": "Respectful message to buyer",
  "suggestedSellerNotice": "Respectful message to provider"
}`;

        const response = await generateContentWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: "application/json" },
        });
        const parsed = extractAndParseJson<{
          recommendedAction?: string;
          confidence?: string;
          summary?: string;
          reasoning?: string;
          suggestedDisputeNotes?: string;
          suggestedBuyerNotice?: string;
          suggestedSellerNotice?: string;
        }>(response?.text || "", null);

        if (parsed?.recommendedAction && ALLOWED_RESOLUTION_ACTIONS.has(parsed.recommendedAction)) {
          return res.json({
            recommendedAction: parsed.recommendedAction,
            confidence: parsed.confidence || "medium",
            summary: parsed.summary || fallback.summary,
            reasoning: parsed.reasoning || fallback.reasoning,
            suggestedDisputeNotes: parsed.suggestedDisputeNotes || fallback.suggestedDisputeNotes,
            suggestedBuyerNotice: parsed.suggestedBuyerNotice || fallback.suggestedBuyerNotice,
            suggestedSellerNotice: parsed.suggestedSellerNotice || fallback.suggestedSellerNotice,
            aiPowered: true,
          });
        }
      } catch {
        // Fallback below
      }
    }

    return res.json(fallback);
  } catch {
    return res.status(500).json({ error: "Failed to analyze dispute." });
  }
});

router.post("/api/admin/disputes/:orderId/resolve", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const orderId = String(req.params.orderId || "").trim();
    if (!VALID_ID_PATTERN.test(orderId)) {
      return res.status(400).json({ error: "Invalid order ID format." });
    }

    const order =
      liveStore.marketplaceOrders.find((o) => o.id === orderId) ||
      upsertFirestoreOrderSnapshot(orderId, req.body?.orderSnapshot);
    if (!order) {
      return res.status(404).json({ error: "Marketplace order not found." });
    }

    const action = String(req.body?.action || "").trim();
    if (!ALLOWED_RESOLUTION_ACTIONS.has(action)) {
      return res.status(400).json({ error: "Unsupported dispute resolution action." });
    }

    const notes = String(req.body?.disputeNotes || "").trim().slice(0, 1000);
    const now = new Date().toISOString();
    const seller = liveStore.communityMembers.find((m) => m.id === order.sellerId);
    const buyer = liveStore.communityMembers.find((m) => m.id === order.buyerId);

    order.disputeNotes = notes || order.disputeNotes || `Resolved by Super Admin (${action}) on ${now.slice(0, 10)}.`;
    order.updatedAt = now;

    if (action === "complete_release") {
      order.status = "completed";
      order.completedAt = now;
      order.isProviderFrozen = false;
      order.sellerSuspended = false;
      if (seller) {
        seller.isAccountFrozen = false;
        seller.completedInPersonDealsCount = (seller.completedInPersonDealsCount || 0) + 1;
        if (seller.completedInPersonDealsCount >= 5) seller.providerLevel = 2;
      }
    } else if (action === "cancel_refund") {
      order.status = "cancelled";
    } else if (action === "freeze_provider") {
      order.status = "denied";
      order.isProviderFrozen = true;
      order.sellerSuspended = true;
      if (seller) {
        seller.isAccountFrozen = true;
        seller.disputeStrikes = (seller.disputeStrikes || 0) + 1;
      }
    } else if (action === "strike_consumer") {
      order.isConsumerStrikeApplied = true;
      order.status = "completed";
      order.completedAt = now;
      if (buyer) {
        buyer.disputeStrikes = (buyer.disputeStrikes || 0) + 1;
        if ((buyer.disputeStrikes || 0) >= 3) {
          buyer.isAccountFrozen = true;
        }
      }
    } else if (action === "award_provider_protection") {
      order.providerProtectionAwarded = true;
      order.status = "completed";
      order.completedAt = now;
      order.isProviderFrozen = false;
      order.sellerSuspended = false;
      if (seller) {
        seller.isAccountFrozen = false;
        seller.hasProviderProtectionBadge = true;
      }
    }

    if (req.body?.banFraudUserId) {
      const targetId = String(req.body.banFraudUserId).trim();
      if (VALID_ID_PATTERN.test(targetId) && (targetId === order.sellerId || targetId === order.buyerId)) {
        const targetMember = targetId === order.sellerId ? seller : buyer;
        if (targetMember) targetMember.isAccountFrozen = true;
        liveStore.marketplaceBans.unshift({
          id: `ban-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
          targetUserId: targetId,
          targetUserName: targetId === order.sellerId ? order.sellerName : order.buyerName,
          targetDeviceId: (targetId === order.sellerId ? order.sellerDeviceId : order.buyerDeviceId) || "admin-dispute-ban",
          reason: notes || `Dispute fraud finding on order ${order.orderCode}`,
          evidenceOrderId: order.id,
          bannedAt: now,
          bannedBy: req.authUid || "super-admin",
        });
      }
    }

    savePersistentStore(liveStore);
    return res.json({
      success: true,
      order,
      orders: liveStore.marketplaceOrders,
      bans: liveStore.marketplaceBans,
    });
  } catch {
    return res.status(500).json({ error: "Failed to resolve marketplace dispute." });
  }
});

export default router;
