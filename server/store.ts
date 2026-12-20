import crypto from "crypto";
import fs from "fs";
import path from "path";
import { INITIAL_GLOBAL_BABY_NAMES, BabyNameEntry } from "../src/constants/babyNamesData";
import {
  INITIAL_VETTED_CAREGIVERS,
  TRADITIONAL_POSTPARTUM_RECIPES,
  VettedCaregiver,
  PostpartumRecipe,
  NourishmentLogEntry,
  WisdomJournalEntry,
  GenerationalCaptureEntry,
} from "../src/constants/omugwoData";
import {
  firestoreRestDeleteDoc,
  firestoreRestListPublicCollection,
  firestoreRestPatchDoc,
  firestoreRestQueryPublicCollection,
} from "./firestoreRest";
import {
  getAdminFirestoreStatus,
  runWithAdminFirestore,
  sanitizeFirestoreDocId,
} from "./firebaseAdmin";
import { logger } from "./logger";

import type {
  CommunityReply,
  CommunityPost,
  SellerPaymentMethod,
  CommunityMember,
  CommunityChatMessage,
  CommunityRoom,
  IndependentSpecialist,
  MarketplaceProvider,
  FamilyCareRequest,
  MarketplaceGift,
} from "../src/types/community";
export type {
  CommunityReply,
  CommunityPost,
  SellerPaymentMethod,
  CommunityMember,
  CommunityChatMessage,
  CommunityRoom,
  IndependentSpecialist,
  MarketplaceProvider,
  FamilyCareRequest,
  MarketplaceGift,
};

export interface MarketplaceOrder {
  id: string;
  orderCode: string;
  listingId: string;
  itemTitle: string;
  category: string;
  itemKind: "service" | "goods";
  handoverType?: "in_person" | "shipping";
  agreedAmount: number;
  currency: string;
  isInternational: boolean;
  status:
    | "locked"
    | "proof_submitted"
    | "confirmed"
    | "awaiting_dispatch"
    | "shipped"
    | "courier_delivered_pending_consumer_review"
    | "delivery_disputed"
    | "denied"
    | "completed"
    | "cancelled";
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  sellerEmail: string;
  sellerDeviceId: string;
  sellerKycVerified: boolean;
  sellerProviderLevel?: number;
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  buyerDeviceId: string;
  buyerKycVerified: boolean;
  lockedPaymentMethod: SellerPaymentMethod;
  paymentProof?: {
    method: string;
    amountPaid: number;
    currency: string;
    paidTimestamp: string;
    transactionId: string;
    receiptProofUrl?: string;
    screenshotUrl?: string;
    notes?: string;
    submittedAt: string;
  };
  reviewDeadline?: string;
  sellerSuspended?: boolean;
  confirmedAt?: string;
  deniedAt?: string;
  denialReason?: string;
  denialStatementUrl?: string;
  shippingProof?: {
    courierName: string;
    waybillNumber: string;
    receiptDocUrl?: string;
    packagePhotoUrl?: string;
    shippedAt: string;
    notes?: string;
  };
  dispatchDeadline?: string;
  shippedAt?: string;
  deliveryEta?: string;
  deliveryDisputedAt?: string;
  deliveryDisputeEvidence?: {
    reason: string;
    evidenceUrl?: string;
    notes?: string;
    filedAt: string;
  };
  providerGraceDeadline?: string;
  providerDeliveryResponse?: {
    responseType: string;
    proofUrl?: string;
    notes?: string;
    respondedAt: string;
  };
  courierDeliveredAt?: string;
  autoCompleteDeadline?: string;
  completedAt?: string;
  isProviderFrozen?: boolean;
  isConsumerStrikeApplied?: boolean;
  providerProtectionAwarded?: boolean;
  disputeNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceBanRecord {
  id: string;
  targetUserId: string;
  targetUserName?: string;
  targetDeviceId: string;
  targetIp?: string;
  reason: string;
  evidenceOrderId?: string;
  bannedAt: string;
  bannedBy: string;
}

export interface OmugwoPersistentData {
  nourishmentLogs: NourishmentLogEntry[];
  wisdomEntries: WisdomJournalEntry[];
  generationalCaptures: GenerationalCaptureEntry[];
  caregivers: VettedCaregiver[];
  customRecipes: PostpartumRecipe[];
}

import type {
  CmsPageId,
  CmsPageSection,
  CmsPageOverride,
  CmsArticleRecord,
} from "../src/utils/cmsSeeds";
export type {
  CmsPageId,
  CmsPageSection,
  CmsPageOverride,
  CmsArticleRecord,
};

export interface AdminCredentialRecord {
  salt: string;
  hash: string;
  isCustomPassword?: boolean;
  updatedAt: string;
}

export interface ContactMessageRecord {
  id: string;
  userId?: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved";
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDeviceLockoutRecord {
  deviceKey: string;
  failedAttempts: number;
  locked: boolean;
  lockedAt?: string;
  lastAttemptAt?: string;
  lastUnlockedAt?: string;
}

export interface AdminAlertRecord {
  id: string;
  severity: "info" | "warning" | "critical";
  category: "support" | "dispute" | "server_error" | "persistence";
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface PersistentAppStore {
  communityPosts: CommunityPost[];
  communityMembers: CommunityMember[];
  communityConnections: { id: string; fromId: string; toId: string; createdAt: string }[];
  communityRooms: CommunityRoom[];
  communityMessages: CommunityChatMessage[];
  communitySpecialists: IndependentSpecialist[];
  marketplaceProviders: MarketplaceProvider[];
  marketplaceRequests: FamilyCareRequest[];
  marketplaceGifts: MarketplaceGift[];
  marketplaceOrders: MarketplaceOrder[];
  marketplaceBans: MarketplaceBanRecord[];
  babyNames: BabyNameEntry[];
  omugwo: OmugwoPersistentData;
  cmsArticles: CmsArticleRecord[];
  cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>;
  contactMessages: ContactMessageRecord[];
  adminAlerts: AdminAlertRecord[];
  adminCredential?: AdminCredentialRecord;
  adminLockouts?: Record<string, AdminDeviceLockoutRecord>;
}

const DATA_DIR = path.join(process.cwd(), "server_data");
const STORE_FILE = path.join(DATA_DIR, "ama_live_store.json");

export function getServerDataDir(): string {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  return DATA_DIR;
}

export function writeAtomicJsonFile(filePath: string, data: unknown, mode = 0o600): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const serialized = JSON.stringify(data, null, 2);
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    const bakPath = `${filePath}.bak`;

    fs.writeFileSync(tmpPath, serialized, { encoding: "utf-8", mode });
    if (fs.existsSync(filePath)) {
      try {
        fs.copyFileSync(filePath, bakPath);
      } catch {
        // Backup copy best-effort
      }
    }
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    console.error(`Failed atomic JSON write for ${path.basename(filePath)}:`, err);
  }
}

export function readAtomicJsonFile<T>(filePath: string, fallback: T): T {
  const candidates = [filePath, `${filePath}.bak`];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const raw = fs.readFileSync(candidate, "utf-8");
        if (raw.trim()) {
          return JSON.parse(raw) as T;
        }
      }
    } catch {
      // Try .bak fallback on corruption
    }
  }
  return fallback;
}

function getDefaultOmugwoState(): OmugwoPersistentData {
  return {
    nourishmentLogs: [],
    wisdomEntries: [],
    generationalCaptures: [],
    caregivers: [...INITIAL_VETTED_CAREGIVERS],
    customRecipes: [...TRADITIONAL_POSTPARTUM_RECIPES],
  };
}

function mergeById<T extends { id: string }>(existing: T[], defaults: T[]): T[] {
  const seen = new Set(existing.map((item) => item.id));
  return [...existing, ...defaults.filter((item) => !seen.has(item.id))];
}

function getEnvSeededAdminCredential(): AdminCredentialRecord | undefined {
  const envPass = String(process.env.SUPER_ADMIN_PASSWORD || "").trim();
  if (envPass.length < 6) return undefined;
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(envPass, salt, 64).toString("hex");
  return {
    salt,
    hash,
    isCustomPassword: true,
    updatedAt: new Date().toISOString(),
  };
}

function loadPersistentStore(): PersistentAppStore {
  try {
    getServerDataDir();
    const parsed = readAtomicJsonFile<Record<string, any> | null>(STORE_FILE, null);
    if (parsed && typeof parsed === "object") {
      const rawOmugwo = parsed.omugwo || {};

      const existingPosts = Array.isArray(parsed.communityPosts) ? parsed.communityPosts : [];
      const existingMembers = Array.isArray(parsed.communityMembers) ? parsed.communityMembers : [];
      const existingRooms = Array.isArray(parsed.communityRooms) ? parsed.communityRooms : [];
      const existingProviders = Array.isArray(parsed.marketplaceProviders) ? parsed.marketplaceProviders : [];
      const existingRequests = Array.isArray(parsed.marketplaceRequests) ? parsed.marketplaceRequests : [];
      const existingOrders = Array.isArray(parsed.marketplaceOrders) ? parsed.marketplaceOrders : [];

      const store: PersistentAppStore = {
        communityPosts: existingPosts,
        communityMembers: existingMembers,
        communityConnections: Array.isArray(parsed.communityConnections) ? parsed.communityConnections : [],
        communityRooms: existingRooms,
        communityMessages: Array.isArray(parsed.communityMessages) ? parsed.communityMessages : [],
        communitySpecialists: Array.isArray(parsed.communitySpecialists) ? parsed.communitySpecialists : [],
        marketplaceProviders: existingProviders,
        marketplaceRequests: existingRequests,
        marketplaceGifts: Array.isArray(parsed.marketplaceGifts) ? parsed.marketplaceGifts : [],
        marketplaceOrders: existingOrders,
        marketplaceBans: Array.isArray(parsed.marketplaceBans) ? parsed.marketplaceBans : [],
        babyNames: mergeById(Array.isArray(parsed.babyNames) ? parsed.babyNames : [], INITIAL_GLOBAL_BABY_NAMES),
        omugwo: {
          nourishmentLogs: Array.isArray(rawOmugwo.nourishmentLogs) ? rawOmugwo.nourishmentLogs : [],
          wisdomEntries: Array.isArray(rawOmugwo.wisdomEntries) ? rawOmugwo.wisdomEntries : [],
          generationalCaptures: Array.isArray(rawOmugwo.generationalCaptures) ? rawOmugwo.generationalCaptures : [],
          caregivers: mergeById(Array.isArray(rawOmugwo.caregivers) ? rawOmugwo.caregivers : [], INITIAL_VETTED_CAREGIVERS),
          customRecipes: mergeById(Array.isArray(rawOmugwo.customRecipes) ? rawOmugwo.customRecipes : [], TRADITIONAL_POSTPARTUM_RECIPES),
        },
        cmsArticles: Array.isArray(parsed.cmsArticles) ? parsed.cmsArticles : [],
        cmsPages: parsed.cmsPages && typeof parsed.cmsPages === "object" ? parsed.cmsPages : {},
        contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
        adminAlerts: Array.isArray(parsed.adminAlerts) ? parsed.adminAlerts.slice(0, 100) : [],
        adminCredential:
          getEnvSeededAdminCredential() ||
          (parsed.adminCredential &&
          typeof parsed.adminCredential.salt === "string" &&
          typeof parsed.adminCredential.hash === "string" &&
          parsed.adminCredential.isCustomPassword === true
            ? parsed.adminCredential
            : undefined),
        adminLockouts:
          parsed.adminLockouts && typeof parsed.adminLockouts === "object"
            ? parsed.adminLockouts
            : {},
      };

      savePersistentStore(store);
      return store;
    }
  } catch (err) {
    console.warn("Unable to read local store file, creating clean store:", err);
  }

  const initialStore: PersistentAppStore = {
    communityPosts: [],
    communityMembers: [],
    communityConnections: [],
    communityRooms: [],
    communityMessages: [],
    communitySpecialists: [],
    marketplaceProviders: [],
    marketplaceRequests: [],
    marketplaceGifts: [],
    marketplaceOrders: [],
    marketplaceBans: [],
    babyNames: [...INITIAL_GLOBAL_BABY_NAMES],
    omugwo: getDefaultOmugwoState(),
    cmsArticles: [],
    cmsPages: {},
    contactMessages: [],
    adminAlerts: [],
    adminCredential: getEnvSeededAdminCredential(),
    adminLockouts: {},
  };
  savePersistentStore(initialStore);
  return initialStore;
}

export function savePersistentStore(store: PersistentAppStore): void {
  writeAtomicJsonFile(STORE_FILE, store, 0o600);
}

export function sanitizeExternalUrl(value: unknown, allowImageData = false): string | undefined {
  if (!value) return undefined;
  const raw = String(value).trim();
  if (!raw) return undefined;
  if (allowImageData && raw.startsWith("data:image/")) {
    return raw.slice(0, 200000);
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 2048);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function redactMemberForPublic(member: CommunityMember, viewerUid?: string): Partial<CommunityMember> {
  if (viewerUid && member.id === viewerUid) {
    return member;
  }
  const {
    phoneNumber: _p,
    email: _e,
    deviceId: _d,
    clientIp: _ip,
    kycData: _kyc,
    ...publicFields
  } = member;
  return publicFields;
}

export function redactBanForPublic(ban: MarketplaceBanRecord, viewerUid?: string): Partial<MarketplaceBanRecord> {
  if (viewerUid && ban.targetUserId === viewerUid) {
    return ban;
  }
  const { targetIp: _ip, targetDeviceId: _dev, ...publicFields } = ban;
  return publicFields;
}

export const liveStore = loadPersistentStore();

const VALID_CMS_PAGE_SET = new Set<CmsPageId>([
  "landing",
  "about",
  "contact",
  "user-guide",
  "safety-guide",
  "food-safety",
  "legal-terms",
]);

let lastPublicHydrateAt = 0;
const PUBLIC_HYDRATE_TTL_MS = 60_000;

function mergeByIdNewest<T extends { id: string }>(
  existing: T[],
  incoming: Array<Record<string, any>>,
  isValid: (raw: Record<string, any>) => boolean,
  getTime: (item: Record<string, any>) => number
): { list: T[]; merged: number } {
  const byId = new Map<string, T>(existing.map((item) => [item.id, item]));
  let merged = 0;
  for (const raw of incoming) {
    if (!raw?.id || !isValid(raw)) continue;
    const id = String(raw.id);
    const current = byId.get(id);
    if (!current || getTime(raw) > getTime(current as Record<string, any>)) {
      byId.set(id, { ...raw, id } as T);
      merged += 1;
    }
  }
  return { list: Array.from(byId.values()), merged };
}

const ADMIN_ALERTS_COLLECTION = "admin_alerts";
const ADMIN_LOCKOUTS_COLLECTION = "admin_lockouts";
const MIRROR_RETRY_QUEUE_COLLECTION = "mirror_retry_queue";

export interface PendingMirrorOp {
  op: "patch" | "delete";
  collection: string;
  id: string;
  data?: Record<string, any>;
  updateMaskFields?: string[];
  attempts: number;
  lastError: string;
  enqueuedAt: string;
}

const pendingMirrorQueue = new Map<string, PendingMirrorOp>();
const pendingAlertWrites = new Set<string>();
const MAX_PENDING_MIRROR_ITEMS = 200;
let lastMirrorFailureAt: string | null = null;
let lastMirrorSuccessAt: string | null = null;
let lastHydratedAt: string | null = null;

function retryKeyToFirestoreDocId(key: string): string {
  return sanitizeFirestoreDocId(key.replaceAll("/", "__"));
}

async function persistRetryOpToFirestore(key: string, entry: PendingMirrorOp): Promise<void> {
  const docId = retryKeyToFirestoreDocId(key);
  await runWithAdminFirestore("persistRetryOp", async (db) => {
    await db
      .collection(MIRROR_RETRY_QUEUE_COLLECTION)
      .doc(docId)
      .set({
        id: docId,
        key,
        op: entry.op,
        collection: entry.collection,
        targetId: entry.id,
        data: entry.data ?? null,
        updateMaskFields: Array.isArray(entry.updateMaskFields) ? entry.updateMaskFields : [],
        attempts: entry.attempts,
        lastError: entry.lastError,
        enqueuedAt: entry.enqueuedAt,
        updatedAt: new Date().toISOString(),
      });
  });
}

async function deleteRetryOpFromFirestore(key: string): Promise<void> {
  const docId = retryKeyToFirestoreDocId(key);
  await runWithAdminFirestore("deleteRetryOp", async (db) => {
    await db.collection(MIRROR_RETRY_QUEUE_COLLECTION).doc(docId).delete();
  });
}

export async function hydrateRetryQueueFromFirestore(maxItems = 100): Promise<number> {
  const result = await runWithAdminFirestore("hydrateRetryQueue", async (db) => {
    const snap = await db.collection(MIRROR_RETRY_QUEUE_COLLECTION).limit(maxItems).get();
    let loaded = 0;
    for (const docSnap of snap.docs) {
      const raw = docSnap.data() || {};
      const op = raw.op === "delete" ? "delete" : raw.op === "patch" ? "patch" : null;
      const collection = typeof raw.collection === "string" ? raw.collection : "";
      const targetId = typeof raw.targetId === "string" ? raw.targetId : "";
      if (!op || !collection || !targetId) continue;
      const key = `${op}:${collection}/${targetId}`;
      if (!pendingMirrorQueue.has(key)) {
        pendingMirrorQueue.set(key, {
          op,
          collection,
          id: targetId,
          data: raw.data && typeof raw.data === "object" ? raw.data : undefined,
          updateMaskFields:
            Array.isArray(raw.updateMaskFields) && raw.updateMaskFields.length > 0
              ? raw.updateMaskFields.map(String)
              : undefined,
          attempts: Number(raw.attempts || 1),
          lastError: String(raw.lastError || "queued"),
          enqueuedAt: String(raw.enqueuedAt || new Date().toISOString()),
        });
        loaded += 1;
      }
    }
    return loaded;
  });
  return result.ok ? result.value : 0;
}

function enqueueMirrorOp(entry: PendingMirrorOp): void {
  const key = `${entry.op}:${entry.collection}/${entry.id}`;
  if (!pendingMirrorQueue.has(key) && pendingMirrorQueue.size >= MAX_PENDING_MIRROR_ITEMS) {
    const oldestKey = pendingMirrorQueue.keys().next().value;
    if (oldestKey) pendingMirrorQueue.delete(oldestKey);
  }
  pendingMirrorQueue.set(key, entry);
  lastMirrorFailureAt = new Date().toISOString();
  void persistRetryOpToFirestore(key, entry);
}

async function persistAdminAlertToFirestore(record: AdminAlertRecord): Promise<void> {
  try {
    await runWithAdminFirestore("persistAdminAlert", async (db) => {
      await db
        .collection(ADMIN_ALERTS_COLLECTION)
        .doc(sanitizeFirestoreDocId(record.id))
        .set({
          ...record,
          updatedAt: record.createdAt,
        });
    });
  } finally {
    pendingAlertWrites.delete(record.id);
  }
}

export async function hydrateAdminAlertsFromFirestore(
  limitCount = 100,
  idToken?: string | null
): Promise<number> {
  const applyRemoteAlerts = (rawDocs: Array<Record<string, any>>) => {
    const remoteAlerts: AdminAlertRecord[] = [];
    const seenIds = new Set<string>();
    for (const raw of rawDocs) {
      const id = String(raw?.id || "");
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      remoteAlerts.push({
        id,
        severity: raw.severity === "critical" || raw.severity === "warning" ? raw.severity : "info",
        category:
          raw.category === "support" ||
          raw.category === "dispute" ||
          raw.category === "server_error" ||
          raw.category === "persistence"
            ? raw.category
            : "server_error",
        title: String(raw.title || "System Alert"),
        message: String(raw.message || ""),
        read: Boolean(raw.read),
        createdAt: String(raw.createdAt || new Date().toISOString()),
      });
    }

    const inFlightLocal = (liveStore.adminAlerts || []).filter(
      (a) => pendingAlertWrites.has(a.id) && !seenIds.has(a.id)
    );
    liveStore.adminAlerts = [...inFlightLocal, ...remoteAlerts]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limitCount);
    savePersistentStore(liveStore);
    return remoteAlerts.length;
  };

  const result = await runWithAdminFirestore("hydrateAdminAlerts", async (db) => {
    const snap = await db
      .collection(ADMIN_ALERTS_COLLECTION)
      .orderBy("createdAt", "desc")
      .limit(limitCount)
      .get();

    const rawDocs = snap.docs.map((docSnap) => ({
      ...(docSnap.data() || {}),
      id: String((docSnap.data() || {}).id || docSnap.id),
    }));
    return applyRemoteAlerts(rawDocs);
  });

  if (result.ok) {
    return result.value;
  }

  if (idToken && !idToken.startsWith("adm.")) {
    const restDocs = await firestoreRestListPublicCollection(
      ADMIN_ALERTS_COLLECTION,
      limitCount,
      4500,
      idToken
    );
    if (restDocs.length > 0) {
      return applyRemoteAlerts(restDocs);
    }
  }

  return 0;
}

export function recordAdminAlert(
  input: Omit<AdminAlertRecord, "id" | "read" | "createdAt">
): AdminAlertRecord | null {
  try {
    if (!Array.isArray(liveStore.adminAlerts)) {
      liveStore.adminAlerts = [];
    }
    const cleanTitle = String(input.title || "System Alert").trim().slice(0, 140);
    const cleanMessage = String(input.message || "").trim().slice(0, 600);
    if (!cleanTitle && !cleanMessage) return null;

    // Deduplicate identical alerts fired within 60 seconds
    const latestSame = liveStore.adminAlerts.find(
      (a) =>
        a.category === input.category &&
        a.title === cleanTitle &&
        Date.now() - new Date(a.createdAt).getTime() < 60_000
    );
    if (latestSame) return latestSame;

    const record: AdminAlertRecord = {
      id: `alt-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      severity: input.severity === "critical" || input.severity === "warning" ? input.severity : "info",
      category: input.category,
      title: cleanTitle,
      message: cleanMessage,
      read: false,
      createdAt: new Date().toISOString(),
    };
    liveStore.adminAlerts.unshift(record);
    if (liveStore.adminAlerts.length > 100) {
      liveStore.adminAlerts = liveStore.adminAlerts.slice(0, 100);
    }
    pendingAlertWrites.add(record.id);
    savePersistentStore(liveStore);
    void persistAdminAlertToFirestore(record);
    return record;
  } catch {
    return null;
  }
}

export async function markAdminAlertReadAsync(
  alertId: string,
  idToken?: string | null
): Promise<boolean> {
  if (!Array.isArray(liveStore.adminAlerts)) {
    liveStore.adminAlerts = [];
  }
  const target = liveStore.adminAlerts.find((a) => a.id === alertId);
  if (target) {
    target.read = true;
    savePersistentStore(liveStore);
  }
  const now = new Date().toISOString();
  const res = await runWithAdminFirestore("markAdminAlertRead", async (db) => {
    const docRef = db.collection(ADMIN_ALERTS_COLLECTION).doc(sanitizeFirestoreDocId(alertId));
    const snap = await docRef.get();
    if (!snap.exists) return false;
    await docRef.set({ read: true, updatedAt: now }, { merge: true });
    return true;
  });
  if (!res.ok && idToken && !idToken.startsWith("adm.")) {
    const restOk = await firestoreRestPatchDoc(
      `${ADMIN_ALERTS_COLLECTION}/${encodeURIComponent(sanitizeFirestoreDocId(alertId))}`,
      { read: true, updatedAt: now },
      idToken,
      ["read", "updatedAt"]
    );
    return Boolean(target) || restOk;
  }
  return Boolean(target) || (res.ok && res.value);
}

export function markAdminAlertRead(alertId: string): boolean {
  if (!Array.isArray(liveStore.adminAlerts)) return false;
  const target = liveStore.adminAlerts.find((a) => a.id === alertId);
  if (!target) return false;
  target.read = true;
  savePersistentStore(liveStore);
  void runWithAdminFirestore("markAdminAlertRead", async (db) => {
    await db
      .collection(ADMIN_ALERTS_COLLECTION)
      .doc(sanitizeFirestoreDocId(alertId))
      .set({ read: true, updatedAt: new Date().toISOString() }, { merge: true });
  });
  return true;
}

export async function clearAdminAlertsAsync(idToken?: string | null): Promise<void> {
  liveStore.adminAlerts = [];
  pendingAlertWrites.clear();
  savePersistentStore(liveStore);
  const res = await runWithAdminFirestore("clearAdminAlerts", async (db) => {
    const snap = await db.collection(ADMIN_ALERTS_COLLECTION).limit(200).get();
    if (snap.empty) return;
    const batch = db.batch();
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
  });
  if (!res.ok && idToken && !idToken.startsWith("adm.")) {
    const restDocs = await firestoreRestListPublicCollection(ADMIN_ALERTS_COLLECTION, 100, 4500, idToken);
    await Promise.all(
      restDocs
        .map((d) => String(d?.id || "").trim())
        .filter(Boolean)
        .map((id) =>
          firestoreRestDeleteDoc(`${ADMIN_ALERTS_COLLECTION}/${encodeURIComponent(id)}`, idToken)
        )
    );
  }
}

export function clearAdminAlerts(): void {
  void clearAdminAlertsAsync();
}

function getLocalLockoutStore(): Record<string, AdminDeviceLockoutRecord> {
  if (!liveStore.adminLockouts || typeof liveStore.adminLockouts !== "object") {
    liveStore.adminLockouts = {};
  }
  return liveStore.adminLockouts;
}

function pruneLocalLockoutStore(storeMap: Record<string, AdminDeviceLockoutRecord>): void {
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

function normalizeRemoteLockoutDoc(
  key: string,
  raw: Record<string, any> | undefined
): AdminDeviceLockoutRecord | null {
  if (!raw || typeof raw !== "object") return null;
  return {
    deviceKey: String(raw.deviceKey || key),
    failedAttempts: Number(raw.failedAttempts || 0),
    locked: Boolean(raw.locked),
    ...(typeof raw.lockedAt === "string" && raw.lockedAt ? { lockedAt: raw.lockedAt } : {}),
    ...(typeof raw.lastAttemptAt === "string" && raw.lastAttemptAt ? { lastAttemptAt: raw.lastAttemptAt } : {}),
    ...(typeof raw.lastUnlockedAt === "string" && raw.lastUnlockedAt ? { lastUnlockedAt: raw.lastUnlockedAt } : {}),
  };
}

function pickFresherLockoutRecord(
  local: AdminDeviceLockoutRecord | undefined,
  remote: AdminDeviceLockoutRecord | null
): AdminDeviceLockoutRecord | undefined {
  if (!remote) return local;
  if (!local) return remote;
  const localTs = Math.max(
    new Date(local.lastAttemptAt || 0).getTime(),
    new Date(local.lastUnlockedAt || 0).getTime(),
    new Date(local.lockedAt || 0).getTime()
  );
  const remoteTs = Math.max(
    new Date(remote.lastAttemptAt || 0).getTime(),
    new Date(remote.lastUnlockedAt || 0).getTime(),
    new Date(remote.lockedAt || 0).getTime()
  );
  return remoteTs >= localTs ? remote : local;
}

export async function getAdminLockoutRecords(
  keys: string[]
): Promise<Record<string, AdminDeviceLockoutRecord>> {
  const localStore = getLocalLockoutStore();
  const out: Record<string, AdminDeviceLockoutRecord> = {};
  for (const key of keys) {
    if (localStore[key]) {
      out[key] = localStore[key];
    }
  }

  const remoteRes = await runWithAdminFirestore("getAdminLockoutRecords", async (db) => {
    const snaps = await Promise.all(
      keys.map((key) => db.collection(ADMIN_LOCKOUTS_COLLECTION).doc(sanitizeFirestoreDocId(key)).get())
    );
    const records: Record<string, AdminDeviceLockoutRecord> = {};
    let dirty = false;
    keys.forEach((key, idx) => {
      const snap = snaps[idx];
      const remoteRec = snap.exists ? normalizeRemoteLockoutDoc(key, snap.data()) : null;
      const merged = pickFresherLockoutRecord(localStore[key], remoteRec);
      if (merged) {
        records[key] = merged;
        if (JSON.stringify(localStore[key]) !== JSON.stringify(merged)) {
          localStore[key] = merged;
          dirty = true;
        }
      }
    });
    if (dirty) {
      pruneLocalLockoutStore(localStore);
      savePersistentStore(liveStore);
    }
    return records;
  });

  if (remoteRes.ok) {
    return remoteRes.value;
  }
  return out;
}

export async function recordFailedAdminLockoutAttempts(
  keys: string[],
  maxAttempts: number
): Promise<{
  locked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  maxAttempts: number;
  lockedAt: string | null;
}> {
  const localStore = getLocalLockoutStore();
  const now = new Date().toISOString();

  const txResult = await runWithAdminFirestore("recordFailedAdminLockoutAttempts", async (db) => {
    return db.runTransaction(async (tx) => {
      const refs = keys.map((key) =>
        db.collection(ADMIN_LOCKOUTS_COLLECTION).doc(sanitizeFirestoreDocId(key))
      );
      const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

      let maxFailed = 0;
      let isLocked = false;
      let lockedAt: string | null = null;
      const updatedRecords: Record<string, AdminDeviceLockoutRecord> = {};

      keys.forEach((key, idx) => {
        const snap = snaps[idx];
        const remoteRec = snap.exists ? normalizeRemoteLockoutDoc(key, snap.data()) : null;
        const base = pickFresherLockoutRecord(localStore[key], remoteRec) || {
          deviceKey: key,
          failedAttempts: 0,
          locked: false,
        };
        const nextAttempts = Math.min(maxAttempts, (base.failedAttempts || 0) + 1);
        const shouldLock = nextAttempts >= maxAttempts;
        const nextRecord: AdminDeviceLockoutRecord = {
          ...base,
          deviceKey: key,
          failedAttempts: nextAttempts,
          locked: shouldLock,
          lockedAt: shouldLock ? base.lockedAt || now : undefined,
          lastAttemptAt: now,
        };
        updatedRecords[key] = nextRecord;
        tx.set(refs[idx], {
          deviceKey: key,
          failedAttempts: nextAttempts,
          locked: shouldLock,
          lockedAt: nextRecord.lockedAt ?? null,
          lastAttemptAt: now,
          lastUnlockedAt: base.lastUnlockedAt ?? null,
          updatedAt: now,
        });

        if (nextAttempts > maxFailed) maxFailed = nextAttempts;
        if (shouldLock) {
          isLocked = true;
          lockedAt = nextRecord.lockedAt || now;
        }
      });

      return {
        updatedRecords,
        summary: {
          locked: isLocked,
          failedAttempts: maxFailed,
          remainingAttempts: isLocked ? 0 : Math.max(0, maxAttempts - maxFailed),
          maxAttempts,
          lockedAt,
        },
      };
    });
  });

  if (txResult.ok) {
    Object.assign(localStore, txResult.value.updatedRecords);
    pruneLocalLockoutStore(localStore);
    savePersistentStore(liveStore);
    return txResult.value.summary;
  }

  let maxFailed = 0;
  let isLocked = false;
  let lockedAt: string | null = null;
  for (const key of keys) {
    const existing = localStore[key] || {
      deviceKey: key,
      failedAttempts: 0,
      locked: false,
    };
    const nextAttempts = Math.min(maxAttempts, (existing.failedAttempts || 0) + 1);
    const shouldLock = nextAttempts >= maxAttempts;
    localStore[key] = {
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
      lockedAt = localStore[key].lockedAt || now;
    }
  }
  pruneLocalLockoutStore(localStore);
  savePersistentStore(liveStore);

  return {
    locked: isLocked,
    failedAttempts: maxFailed,
    remainingAttempts: isLocked ? 0 : Math.max(0, maxAttempts - maxFailed),
    maxAttempts,
    lockedAt,
  };
}

export async function clearAdminLockoutRecords(keys: string[]): Promise<void> {
  const localStore = getLocalLockoutStore();
  const now = new Date().toISOString();
  for (const key of keys) {
    localStore[key] = {
      deviceKey: key,
      failedAttempts: 0,
      locked: false,
      lastUnlockedAt: now,
    };
  }
  savePersistentStore(liveStore);

  await runWithAdminFirestore("clearAdminLockoutRecords", async (db) => {
    const batch = db.batch();
    for (const key of keys) {
      const ref = db.collection(ADMIN_LOCKOUTS_COLLECTION).doc(sanitizeFirestoreDocId(key));
      batch.set(ref, {
        deviceKey: key,
        failedAttempts: 0,
        locked: false,
        lockedAt: null,
        lastUnlockedAt: now,
        updatedAt: now,
      });
    }
    await batch.commit();
  });
}

export function getPersistenceStatus() {
  return {
    lastHydratedAt,
    lastMirrorSuccessAt,
    lastMirrorFailureAt,
    pendingMirrorRetries: pendingMirrorQueue.size,
    adminFirestore: getAdminFirestoreStatus(),
  };
}

export async function mirrorDocToFirestoreReliable(
  collection: string,
  id: string,
  data: Record<string, any>,
  idToken?: string | null,
  updateMaskFields?: string[],
  maxAttempts = 3
): Promise<boolean> {
  if (!idToken || idToken.startsWith("adm.") || !collection || !id) return false;
  const docPath = `${collection}/${encodeURIComponent(id)}`;
  const queueKey = `patch:${collection}/${id}`;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const ok = await firestoreRestPatchDoc(docPath, data, idToken, updateMaskFields);
      if (ok) {
        pendingMirrorQueue.delete(queueKey);
        void deleteRetryOpFromFirestore(queueKey);
        lastMirrorSuccessAt = new Date().toISOString();
        return true;
      }
    } catch (err) {
      logger.warn("store", "Firestore mirror patch threw error", { collection, id, attempt, error: err });
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 150 * attempt));
    }
  }
  enqueueMirrorOp({
    op: "patch",
    collection,
    id,
    data,
    updateMaskFields,
    attempts: maxAttempts,
    lastError: "patch_failed",
    enqueuedAt: new Date().toISOString(),
  });
  logger.error("store", "Firestore mirror patch failed after retries; queued for retry", {
    collection,
    id,
    pendingCount: pendingMirrorQueue.size,
  });
  return false;
}

export async function deleteDocFromFirestoreReliable(
  collection: string,
  id: string,
  idToken?: string | null,
  maxAttempts = 3
): Promise<boolean> {
  if (!idToken || idToken.startsWith("adm.") || !collection || !id) return false;
  const docPath = `${collection}/${encodeURIComponent(id)}`;
  const queueKey = `delete:${collection}/${id}`;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const ok = await firestoreRestDeleteDoc(docPath, idToken);
      if (ok) {
        pendingMirrorQueue.delete(queueKey);
        void deleteRetryOpFromFirestore(queueKey);
        lastMirrorSuccessAt = new Date().toISOString();
        return true;
      }
    } catch (err) {
      logger.warn("store", "Firestore mirror delete threw error", { collection, id, attempt, error: err });
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 150 * attempt));
    }
  }
  enqueueMirrorOp({
    op: "delete",
    collection,
    id,
    attempts: maxAttempts,
    lastError: "delete_failed",
    enqueuedAt: new Date().toISOString(),
  });
  logger.error("store", "Firestore mirror delete failed after retries; queued for retry", {
    collection,
    id,
    pendingCount: pendingMirrorQueue.size,
  });
  return false;
}

export function mirrorDocToFirestore(
  collection: string,
  id: string,
  data: Record<string, any>,
  idToken?: string | null,
  updateMaskFields?: string[]
): void {
  if (!idToken || idToken.startsWith("adm.") || !collection || !id) return;
  void mirrorDocToFirestoreReliable(collection, id, data, idToken, updateMaskFields);
}

export function deleteDocFromFirestore(
  collection: string,
  id: string,
  idToken?: string | null
): void {
  if (!idToken || idToken.startsWith("adm.") || !collection || !id) return;
  void deleteDocFromFirestoreReliable(collection, id, idToken);
}

export async function flushPendingMirrorRetries(idToken?: string | null, maxItems = 10): Promise<number> {
  await hydrateRetryQueueFromFirestore(maxItems);
  if (pendingMirrorQueue.size === 0) return 0;

  const canUseCallerToken = Boolean(idToken && !idToken.startsWith("adm."));
  let flushed = 0;
  const snapshot = Array.from(pendingMirrorQueue.entries()).slice(0, maxItems);
  for (const [key, item] of snapshot) {
    let ok = false;
    if (canUseCallerToken && idToken) {
      ok =
        item.op === "delete"
          ? await firestoreRestDeleteDoc(`${item.collection}/${encodeURIComponent(item.id)}`, idToken)
          : await firestoreRestPatchDoc(
              `${item.collection}/${encodeURIComponent(item.id)}`,
              item.data || {},
              idToken,
              item.updateMaskFields
            );
    }

    if (!ok) {
      const adminFlush = await runWithAdminFirestore("flushRetryItem", async (db) => {
        const safeTargetId = String(item.id || "").replaceAll("/", "_");
        if (!safeTargetId) return false;
        const ref = db.collection(item.collection).doc(safeTargetId);
        if (item.op === "delete") {
          await ref.delete();
        } else {
          await ref.set(item.data || {}, { merge: true });
        }
        return true;
      });
      ok = adminFlush.ok && adminFlush.value;
    }

    if (ok) {
      pendingMirrorQueue.delete(key);
      await deleteRetryOpFromFirestore(key);
      lastMirrorSuccessAt = new Date().toISOString();
      flushed += 1;
    }
  }
  return flushed;
}

let inFlightPublicHydratePromise: Promise<{
  cmsArticlesMerged: number;
  cmsPagesMerged: number;
  babyNamesMerged: number;
  communityMerged: number;
  marketplaceMerged: number;
}> | null = null;

export async function ensurePublicStoreHydrated(
  idToken?: string | null,
  viewerUid?: string,
  isSuperAdmin = false
): Promise<void> {
  void flushPendingMirrorRetries(idToken);
  if (Date.now() - lastPublicHydrateAt < PUBLIC_HYDRATE_TTL_MS) return;

  if (lastHydratedAt !== null) {
    // Stale-while-revalidate: serve immediately and refresh in background
    void hydratePublicStoreFromFirestore(idToken, viewerUid, isSuperAdmin);
    return;
  }

  await hydratePublicStoreFromFirestore(idToken, viewerUid, isSuperAdmin);
}

export async function hydrateOmugwoLogsFromFirestore(uid: string, idToken?: string | null): Promise<number> {
  if (!uid || !idToken || idToken.startsWith("adm.")) return 0;
  try {
    const remoteLogs = await firestoreRestQueryPublicCollection(
      `users/${encodeURIComponent(uid)}/omugwo_logs`,
      "userId",
      uid,
      100,
      4500,
      idToken
    );
    if (remoteLogs.length === 0) return 0;
    const seen = new Set(liveStore.omugwo.nourishmentLogs.map((l) => l.id));
    let merged = 0;
    for (const raw of remoteLogs) {
      if (!raw?.id || !raw?.title || seen.has(String(raw.id))) continue;
      seen.add(String(raw.id));
      liveStore.omugwo.nourishmentLogs.unshift({
        id: String(raw.id),
        ownerUid: uid,
        recipeId: String(raw.recipeId || `rec-${raw.id}`),
        title: String(raw.title),
        category: String(raw.category || "Healing Soup"),
        benefits: String(raw.benefits || ""),
        loggedAt: String(raw.loggedAt || new Date().toISOString()),
        notes: String(raw.notes || ""),
      } as NourishmentLogEntry);
      merged += 1;
    }
    if (merged > 0) savePersistentStore(liveStore);
    return merged;
  } catch (err) {
    logger.warn("store", "Omugwo log hydration failed", { error: err });
    return 0;
  }
}

export async function hydratePublicStoreFromFirestore(
  idToken?: string | null,
  viewerUid?: string,
  isSuperAdmin = false
): Promise<{
  cmsArticlesMerged: number;
  cmsPagesMerged: number;
  babyNamesMerged: number;
  communityMerged: number;
  marketplaceMerged: number;
}> {
  if (inFlightPublicHydratePromise !== null) {
    return inFlightPublicHydratePromise;
  }
  lastPublicHydrateAt = Date.now();
  const runPromise = (async () => {
    const stats = {
      cmsArticlesMerged: 0,
      cmsPagesMerged: 0,
      babyNamesMerged: 0,
      communityMerged: 0,
      marketplaceMerged: 0,
    };
  try {
    const authToken = idToken && !idToken.startsWith("adm.") ? idToken : undefined;
    const [
      remoteArticles,
      remotePages,
      remoteNames,
      remotePosts,
      remoteRooms,
      remoteMessages,
      remoteMembers,
      remoteProviders,
      remoteRequests,
      remoteGifts,
      remoteOrdersBuyer,
      remoteOrdersSeller,
      remoteOrdersAll,
      remoteBansAll,
      remoteBansOwn,
      remoteContactMessages,
    ] = await Promise.all([
      firestoreRestQueryPublicCollection("cms_articles", "status", "published", 100),
      firestoreRestListPublicCollection("cms_pages", 30),
      firestoreRestQueryPublicCollection("baby_names", "isPublic", true, 300),
      authToken ? firestoreRestQueryPublicCollection("community_posts", "isPublic", true, 150, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("community_rooms", "isPublic", true, 100, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("community_messages", "isPublic", true, 250, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("community_members", "isPublic", true, 200, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("marketplace_providers", "isPublic", true, 150, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("marketplace_requests", "isPublic", true, 150, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("marketplace_gifts", "isPublic", true, 150, 4500, authToken) : Promise.resolve([]),
      authToken && viewerUid && !isSuperAdmin
        ? firestoreRestQueryPublicCollection("marketplace_orders", "buyerId", viewerUid, 100, 4500, authToken)
        : Promise.resolve([]),
      authToken && viewerUid && !isSuperAdmin
        ? firestoreRestQueryPublicCollection("marketplace_orders", "sellerId", viewerUid, 100, 4500, authToken)
        : Promise.resolve([]),
      authToken && isSuperAdmin
        ? firestoreRestListPublicCollection("marketplace_orders", 200, 4500, authToken)
        : Promise.resolve([]),
      authToken && isSuperAdmin
        ? firestoreRestListPublicCollection("marketplace_bans", 150, 4500, authToken)
        : Promise.resolve([]),
      authToken && viewerUid && !isSuperAdmin
        ? firestoreRestQueryPublicCollection("marketplace_bans", "targetUserId", viewerUid, 50, 4500, authToken)
        : Promise.resolve([]),
      authToken && isSuperAdmin
        ? firestoreRestListPublicCollection("contact_messages", 150, 4500, authToken)
        : Promise.resolve([]),
      hydrateAdminAlertsFromFirestore(),
      hydrateRetryQueueFromFirestore(),
    ]);

    let dirty = false;
    const tsOf = (rec: Record<string, any>) =>
      new Date(rec.updatedAt || rec.lastActiveAt || rec.createdAt || rec.registeredAt || rec.bannedAt || 0).getTime();

    if (remoteArticles.length > 0) {
      const merged = mergeByIdNewest<CmsArticleRecord>(
        liveStore.cmsArticles,
        remoteArticles,
        (raw) => Boolean(raw.title && Array.isArray(raw.content)),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.cmsArticles = merged.list.sort((a, b) => tsOf(b) - tsOf(a));
        stats.cmsArticlesMerged = merged.merged;
        dirty = true;
      }
    }

    if (remotePages.length > 0) {
      for (const raw of remotePages) {
        const pageId = String(raw?.pageId || raw?.id || "") as CmsPageId;
        if (!VALID_CMS_PAGE_SET.has(pageId) || !raw?.heroTitle) continue;
        const incoming = { ...raw, pageId } as CmsPageOverride;
        const current = liveStore.cmsPages[pageId];
        if (!current || tsOf(incoming) > tsOf(current)) {
          liveStore.cmsPages[pageId] = incoming;
          stats.cmsPagesMerged += 1;
          dirty = true;
        }
      }
    }

    if (remoteNames.length > 0) {
      const seenIds = new Set(liveStore.babyNames.map((n) => n.id));
      for (const raw of remoteNames) {
        if (!raw?.id || !raw?.name || !raw?.meaning || seenIds.has(raw.id)) continue;
        seenIds.add(raw.id);
        liveStore.babyNames.unshift({
          id: String(raw.id),
          name: String(raw.name),
          meaning: String(raw.meaning),
          significance: String(raw.significance || raw.meaning),
          gender: raw.gender === "Male" || raw.gender === "Female" ? raw.gender : "Unisex",
          origin: String(raw.origin || "Global"),
          language: String(raw.language || "Universal"),
          pronunciation: String(raw.pronunciation || ""),
          contributedBy: String(raw.contributedBy || "Community"),
          ...(raw.authorId ? { authorId: String(raw.authorId) } : {}),
          createdAt: String(raw.createdAt || new Date().toISOString()),
        });
        stats.babyNamesMerged += 1;
        dirty = true;
      }
    }

    if (remotePosts.length > 0) {
      const merged = mergeByIdNewest<CommunityPost>(
        liveStore.communityPosts,
        remotePosts,
        (raw) => Boolean(raw.title && raw.content && raw.authorId),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.communityPosts = merged.list.sort((a, b) => tsOf(b) - tsOf(a));
        stats.communityMerged += merged.merged;
        dirty = true;
      }
    }

    if (remoteRooms.length > 0) {
      const merged = mergeByIdNewest<CommunityRoom>(
        liveStore.communityRooms,
        remoteRooms,
        (raw) => Boolean(raw.name && raw.creatorId),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.communityRooms = merged.list.sort((a, b) => tsOf(b) - tsOf(a));
        stats.communityMerged += merged.merged;
        dirty = true;
      }
    }

    if (remoteMessages.length > 0) {
      const merged = mergeByIdNewest<CommunityChatMessage>(
        liveStore.communityMessages,
        remoteMessages,
        (raw) => Boolean(raw.roomId && raw.senderId && raw.text),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.communityMessages = merged.list
          .sort((a, b) => tsOf(a) - tsOf(b))
          .slice(-500);
        stats.communityMerged += merged.merged;
        dirty = true;
      }
    }

    if (remoteMembers.length > 0) {
      const byId = new Map<string, CommunityMember>(liveStore.communityMembers.map((m) => [m.id, m]));
      let mergedMembers = 0;
      for (const raw of remoteMembers) {
        const id = String(raw?.id || raw?.userId || "");
        if (!id || !raw?.name) continue;
        const current = byId.get(id);
        if (!current || tsOf(raw) > tsOf(current as Record<string, any>)) {
          byId.set(id, {
            ...(current || { phoneNumber: "", email: "", deviceId: "", clientIp: "" }),
            id,
            name: String(raw.name),
            role: String(raw.role || current?.role || "Parent"),
            specialty: String(raw.specialty || current?.specialty || ""),
            location: String(raw.location || current?.location || ""),
            bio: String(raw.bio || current?.bio || ""),
            topics: Array.isArray(raw.topics) ? raw.topics.map(String) : current?.topics || [],
            isKycVerified: Boolean(raw.isKycVerified ?? current?.isKycVerified),
            sellerPaymentMethods: Array.isArray(raw.sellerPaymentMethods)
              ? raw.sellerPaymentMethods
              : current?.sellerPaymentMethods || [],
            completedInPersonDealsCount: Number(raw.completedInPersonDealsCount ?? current?.completedInPersonDealsCount ?? 0),
            providerLevel: Number(raw.providerLevel ?? current?.providerLevel ?? 1),
            disputeStrikes: Number(raw.disputeStrikes ?? current?.disputeStrikes ?? 0),
            hasProviderProtectionBadge: Boolean(raw.hasProviderProtectionBadge ?? current?.hasProviderProtectionBadge),
            isAccountFrozen: Boolean(raw.isAccountFrozen ?? current?.isAccountFrozen),
            joinedAt: String(raw.joinedAt || current?.joinedAt || new Date().toISOString()),
            lastActiveAt: String(raw.lastActiveAt || current?.lastActiveAt || new Date().toISOString()),
          });
          mergedMembers += 1;
        }
      }
      if (mergedMembers > 0) {
        liveStore.communityMembers = Array.from(byId.values());
        stats.communityMerged += mergedMembers;
        dirty = true;
      }
    }

    if (remoteProviders.length > 0) {
      const merged = mergeByIdNewest<MarketplaceProvider>(
        liveStore.marketplaceProviders,
        remoteProviders,
        (raw) => Boolean(raw.name && raw.title),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.marketplaceProviders = merged.list.sort((a, b) => tsOf(b) - tsOf(a));
        stats.marketplaceMerged += merged.merged;
        dirty = true;
      }
    }

    if (remoteRequests.length > 0) {
      const merged = mergeByIdNewest<FamilyCareRequest>(
        liveStore.marketplaceRequests,
        remoteRequests,
        (raw) => Boolean(raw.title && raw.familyName),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.marketplaceRequests = merged.list.sort((a, b) => tsOf(b) - tsOf(a));
        stats.marketplaceMerged += merged.merged;
        dirty = true;
      }
    }

    if (remoteGifts.length > 0) {
      const merged = mergeByIdNewest<MarketplaceGift>(
        liveStore.marketplaceGifts,
        remoteGifts,
        (raw) => Boolean(raw.title && raw.giverId),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.marketplaceGifts = merged.list.sort((a, b) => tsOf(b) - tsOf(a));
        stats.marketplaceMerged += merged.merged;
        dirty = true;
      }
    }

    const remoteOrders = [...remoteOrdersBuyer, ...remoteOrdersSeller, ...remoteOrdersAll];
    if (remoteOrders.length > 0) {
      const merged = mergeByIdNewest<MarketplaceOrder>(
        liveStore.marketplaceOrders,
        remoteOrders,
        (raw) => Boolean(raw.orderCode && raw.buyerId && raw.sellerId),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.marketplaceOrders = merged.list.sort((a, b) => tsOf(b) - tsOf(a));
        stats.marketplaceMerged += merged.merged;
        dirty = true;
      }
    }

    const remoteBans = [...remoteBansAll, ...remoteBansOwn];
    if (remoteBans.length > 0) {
      const merged = mergeByIdNewest<MarketplaceBanRecord>(
        liveStore.marketplaceBans,
        remoteBans,
        (raw) => Boolean(raw.targetUserId && raw.reason),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.marketplaceBans = merged.list.sort((a, b) => tsOf(b) - tsOf(a));
        stats.marketplaceMerged += merged.merged;
        dirty = true;
      }
    }

    if (remoteContactMessages.length > 0) {
      const merged = mergeByIdNewest<ContactMessageRecord>(
        liveStore.contactMessages,
        remoteContactMessages,
        (raw) => Boolean(raw.name && raw.email && raw.message),
        tsOf
      );
      if (merged.merged > 0) {
        liveStore.contactMessages = merged.list.sort((a, b) => tsOf(b) - tsOf(a)).slice(0, 500);
        dirty = true;
      }
    }

      if (dirty) {
        savePersistentStore(liveStore);
      }
      lastHydratedAt = new Date().toISOString();
    } catch (err) {
      logger.warn("store", "Firestore hydration warning", { error: err });
    }
    return stats;
  })();

  inFlightPublicHydratePromise = runPromise;
  try {
    return await runPromise;
  } finally {
    if (inFlightPublicHydratePromise === runPromise) {
      inFlightPublicHydratePromise = null;
    }
  }
}

