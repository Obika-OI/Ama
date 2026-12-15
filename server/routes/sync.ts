import crypto from "crypto";
import { Router, type Response } from "express";
import { type AuthenticatedRequest, createRateLimiter, requireAuth } from "../auth";

const router = Router();
const syncRateLimiter = createRateLimiter({ maxRequests: 20, windowMs: 60_000, scope: "sync" });
const inMemorySyncStore = new Map<string, { payload: unknown; ownerUid: string; updatedAt: string }>();
const SYNC_KEY_PATTERN = /^[a-zA-Z0-9_-]{12,128}$/;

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

    const configuredAppUrl = process.env.APP_URL ? process.env.APP_URL.replace(/\/+$/, "") : "";
    const ownerParam = req.authUid ? `&owner=${encodeURIComponent(req.authUid)}` : "";
    const invitePath = `/#role=${requestedRole}${ownerParam}&village=${encodeURIComponent(safeVillageId)}&baby=${encodeURIComponent(safeBabyName)}`;
    const inviteLink = configuredAppUrl ? `${configuredAppUrl}${invitePath}` : invitePath;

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

router.post("/api/sync/backup", requireAuth, syncRateLimiter, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.isSuperAdmin) {
      return res.status(403).json({ error: "Super Admin enters for monitoring only and cannot create or join a Care Village." });
    }
    const syncKey = String(req.body?.syncKey || "");
    const data = req.body?.data;
    if (!SYNC_KEY_PATTERN.test(syncKey) || !data || typeof data !== "object") {
      return res.status(400).json({ error: "Invalid syncKey format or missing data payload." });
    }

    const existing = inMemorySyncStore.get(syncKey);
    if (existing?.ownerUid && existing.ownerUid !== req.authUid) {
      return res.status(403).json({ error: "Only the primary hub owner can overwrite this sync snapshot." });
    }

    if (inMemorySyncStore.size >= 500 && !existing) {
      const oldestKey = inMemorySyncStore.keys().next().value;
      if (oldestKey) inMemorySyncStore.delete(oldestKey);
    }

    inMemorySyncStore.set(syncKey, {
      payload: data,
      ownerUid: req.authUid!,
      updatedAt: new Date().toISOString(),
    });

    return res.json({ success: true, message: "Sync snapshot stored.", syncKey });
  } catch {
    return res.status(500).json({ error: "Failed to store sync snapshot." });
  }
});

router.get("/api/sync/restore/:syncKey", requireAuth, syncRateLimiter, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.isSuperAdmin) {
      return res.status(403).json({ error: "Super Admin enters for monitoring only and cannot create or join a Care Village." });
    }
    const syncKey = String(req.params.syncKey || "");
    if (!SYNC_KEY_PATTERN.test(syncKey)) {
      return res.status(400).json({ error: "Invalid syncKey format." });
    }
    const snapshot = inMemorySyncStore.get(syncKey);
    if (!snapshot) {
      return res.status(404).json({ error: "Sync snapshot not found or expired." });
    }
    const requestedOwner = typeof req.query.owner === "string" ? req.query.owner.trim() : "";
    if (snapshot.ownerUid !== req.authUid && (!requestedOwner || requestedOwner !== snapshot.ownerUid)) {
      return res.status(403).json({ error: "Only authorized village members with the parent hub link can restore this snapshot." });
    }
    return res.json({ success: true, data: snapshot.payload, updatedAt: snapshot.updatedAt });
  } catch {
    return res.status(500).json({ error: "Failed to restore sync snapshot." });
  }
});

export default router;
