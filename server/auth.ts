import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { NextFunction, Request, Response } from "express";
import { firebaseConfig } from "../src/firebaseConfig";

export const SUPER_ADMIN_EMAIL = "mrs.okoli.ogoo@gmail.com";
export const SUPER_ADMIN_USERNAME = "Ogoo";

const extraSuperAdminEmails = String(process.env.SUPER_ADMIN_EMAILS || "")
  .split(",")
  .map((entry) => entry.trim().toLowerCase())
  .filter(Boolean);

export const SUPER_ADMIN_EMAILS = Array.from(
  new Set<string>([SUPER_ADMIN_EMAIL, ...extraSuperAdminEmails])
);

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

function resolveAdminSessionSecret(): string {
  const fromEnv = String(process.env.ADMIN_SESSION_SECRET || "").trim();
  if (fromEnv.length >= 16) return fromEnv;
  const secretPath = path.join(process.cwd(), "server_data", ".admin_session_secret");
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, "utf-8").trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString("hex");
  }
}

const ADMIN_SESSION_SECRET = resolveAdminSessionSecret();
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const revokedAdminTokenIds = new Set<string>();

export interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
  authEmailVerified?: boolean;
  isSuperAdmin?: boolean;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

const SECURE_TOKEN_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const PROJECT_ID = String(firebaseConfig.projectId || "");

let certCache: CertCache = { certs: {}, expiresAt: 0 };

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const idx = cacheControl.toLowerCase().indexOf("max-age=");
  if (idx === -1) return 3600;
  const raw = cacheControl.slice(idx + 8).split(",")[0].trim();
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 60 ? parsed : 3600;
}

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache.expiresAt > now && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }
  const response = await fetch(SECURE_TOKEN_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Unable to load auth certificates (${response.status})`);
  }
  const certs = (await response.json()) as Record<string, string>;
  const maxAge = parseMaxAgeSeconds(response.headers.get("cache-control"));
  certCache = {
    certs,
    expiresAt: now + maxAge * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const normalized = segment.replaceAll("-", "+").replaceAll("_", "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    const json = Buffer.from(padded, "base64").toString("utf-8");
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function isVerifiedFirebaseSuperAdmin(email?: string, emailVerified?: boolean): boolean {
  return Boolean(emailVerified && isSuperAdminEmail(email));
}

export function hashPasswordScrypt(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}

export function verifyPasswordScrypt(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

interface AdminSessionPayload {
  jti: string;
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

export function issueAdminSessionToken(email: string = SUPER_ADMIN_EMAIL): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + ADMIN_SESSION_TTL_MS;
  const normalizedEmail = isSuperAdminEmail(email) ? email.trim().toLowerCase() : SUPER_ADMIN_EMAIL;
  const payload: AdminSessionPayload = {
    jti: crypto.randomUUID(),
    sub: "super-admin-ogoo",
    email: normalizedEmail,
    iat: now,
    exp: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(payloadB64)
    .digest("base64url");
  return { token: `adm.${payloadB64}.${sigB64}`, expiresAt };
}

export function verifyAdminSessionToken(token: string): AdminSessionPayload | null {
  if (!token || !token.startsWith("adm.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(payloadB64)
    .digest("base64url");
  const sigBuf = Buffer.from(sigB64, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  const payload = decodeBase64UrlJson<AdminSessionPayload>(payloadB64);
  if (
    !payload ||
    typeof payload.jti !== "string" ||
    payload.sub !== "super-admin-ogoo" ||
    !isSuperAdminEmail(payload.email) ||
    typeof payload.exp !== "number" ||
    payload.exp <= Date.now() ||
    revokedAdminTokenIds.has(payload.jti)
  ) {
    return null;
  }
  return payload;
}

export function revokeAdminSessionToken(token: string): void {
  const payload = verifyAdminSessionToken(token);
  if (payload?.jti) {
    revokedAdminTokenIds.add(payload.jti);
  }
}

export async function verifyFirebaseIdToken(
  token: string
): Promise<{ uid: string; email?: string; emailVerified: boolean } | null> {
  if (!token || !PROJECT_ID) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    firebase?: { sign_in_provider?: string };
  }>(payloadB64);

  if (!header || !payload || header.alg !== "RS256" || !header.kid) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${PROJECT_ID}` ||
    typeof payload.sub !== "string" ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== "number" ||
    payload.exp <= nowSec ||
    typeof payload.iat !== "number" ||
    payload.iat > nowSec + 300 ||
    payload.firebase?.sign_in_provider === "anonymous"
  ) {
    return null;
  }

  const certs = await getFirebasePublicCerts();
  const pem = certs[header.kid];
  if (!pem) return null;

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const normalizedSig = signatureB64.replaceAll("-", "+").replaceAll("_", "/");
  const paddedSig = normalizedSig.padEnd(normalizedSig.length + ((4 - (normalizedSig.length % 4)) % 4), "=");
  const isValid = verifier.verify(pem, Buffer.from(paddedSig, "base64"));
  if (!isValid) return null;

  return {
    uid: payload.sub,
    email: typeof payload.email === "string" ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
  };
}

export function extractBearerToken(req: Request): string {
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.startsWith("Bearer ")) return "";
  return authHeader.slice(7).trim();
}

export async function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (token) {
    try {
      if (token.startsWith("adm.")) {
        const adminPayload = verifyAdminSessionToken(token);
        if (adminPayload) {
          req.authUid = adminPayload.sub;
          req.authEmail = adminPayload.email;
          req.authEmailVerified = true;
          req.isSuperAdmin = true;
        }
      } else {
        const verified = await verifyFirebaseIdToken(token);
        if (verified) {
          req.authUid = verified.uid;
          req.authEmail = verified.email;
          req.authEmailVerified = verified.emailVerified;
          req.isSuperAdmin = isVerifiedFirebaseSuperAdmin(verified.email, verified.emailVerified);
        }
      }
    } catch {
      // Ignore optional token failures on public routes
    }
  }
  next();
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required. Please sign in to continue." });
    return;
  }
  try {
    if (token.startsWith("adm.")) {
      const adminPayload = verifyAdminSessionToken(token);
      if (!adminPayload) {
        res.status(401).json({ error: "Super Admin session expired. Please sign in again." });
        return;
      }
      req.authUid = adminPayload.sub;
      req.authEmail = adminPayload.email;
      req.authEmailVerified = true;
      req.isSuperAdmin = true;
      next();
      return;
    }

    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: "Invalid or expired session token. Please sign in again." });
      return;
    }
    req.authUid = verified.uid;
    req.authEmail = verified.email;
    req.authEmailVerified = verified.emailVerified;
    req.isSuperAdmin = isVerifiedFirebaseSuperAdmin(verified.email, verified.emailVerified);
    next();
  } catch {
    res.status(401).json({ error: "Unable to verify authentication session." });
  }
}

export async function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Please sign in with the Super Admin user account." });
    return;
  }

  try {
    if (token.startsWith("adm.")) {
      const adminPayload = verifyAdminSessionToken(token);
      if (!adminPayload) {
        res.status(401).json({ error: "Super Admin session expired. Please sign in again." });
        return;
      }
      req.authUid = adminPayload.sub;
      req.authEmail = adminPayload.email;
      req.authEmailVerified = true;
      req.isSuperAdmin = true;
      next();
      return;
    }

    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: "Invalid or expired session token. Please sign in again." });
      return;
    }
    if (!isVerifiedFirebaseSuperAdmin(verified.email, verified.emailVerified)) {
      res.status(403).json({
        error: "Forbidden: Super Admin access required.",
      });
      return;
    }
    req.authUid = verified.uid;
    req.authEmail = verified.email;
    req.authEmailVerified = true;
    req.isSuperAdmin = true;
    next();
  } catch {
    res.status(401).json({ error: "Unable to verify Super Admin user session." });
  }
}

interface RateLimitBucket {
  timestamps: number[];
}

const rateLimitStore = new Map<string, RateLimitBucket>();

setInterval(() => {
  const cutoff = Date.now() - 120_000;
  for (const [key, bucket] of rateLimitStore.entries()) {
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    if (bucket.timestamps.length === 0) {
      rateLimitStore.delete(key);
    }
  }
}, 120_000).unref();

export function createRateLimiter(options: { maxRequests: number; windowMs: number; scope: string }) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const forwarded = req.headers["x-forwarded-for"];
    const remoteKey = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.ip || "guest";
    const userKey = String(req.authUid || remoteKey).slice(0, 128);
    const bucketKey = `${options.scope}:${userKey}`;
    const now = Date.now();
    const bucket = rateLimitStore.get(bucketKey) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < options.windowMs);

    if (bucket.timestamps.length >= options.maxRequests) {
      const oldest = bucket.timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((options.windowMs - (now - oldest)) / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      res.status(429).json({
        allowed: false,
        rateLimited: true,
        retryAfterSeconds,
        error: `Rate limit reached: maximum ${options.maxRequests} ${options.scope} requests per minute. Please wait ${retryAfterSeconds}s.`,
      });
      return;
    }

    bucket.timestamps.push(now);
    rateLimitStore.set(bucketKey, bucket);
    next();
  };
}
