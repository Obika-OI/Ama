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

export function mirrorDocToFirestore(
  collection: string,
  id: string,
  data: Record<string, any>,
  idToken?: string | null,
  updateMaskFields?: string[]
): void {
  if (!idToken || idToken.startsWith("adm.") || !collection || !id) return;
  void firestoreRestPatchDoc(
    `${collection}/${encodeURIComponent(id)}`,
    data,
    idToken,
    updateMaskFields
  ).catch(() => {});
}

export function deleteDocFromFirestore(
  collection: string,
  id: string,
  idToken?: string | null
): void {
  if (!idToken || idToken.startsWith("adm.") || !collection || !id) return;
  void firestoreRestDeleteDoc(`${collection}/${encodeURIComponent(id)}`, idToken).catch(() => {});
}

export async function ensurePublicStoreHydrated(idToken?: string | null): Promise<void> {
  if (Date.now() - lastPublicHydrateAt < PUBLIC_HYDRATE_TTL_MS) return;
  await hydratePublicStoreFromFirestore(idToken);
}

export async function hydratePublicStoreFromFirestore(idToken?: string | null): Promise<{
  cmsArticlesMerged: number;
  cmsPagesMerged: number;
  babyNamesMerged: number;
  communityMerged: number;
  marketplaceMerged: number;
}> {
  lastPublicHydrateAt = Date.now();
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
      remoteProviders,
      remoteRequests,
      remoteGifts,
    ] = await Promise.all([
      firestoreRestQueryPublicCollection("cms_articles", "status", "published", 100),
      firestoreRestListPublicCollection("cms_pages", 30),
      firestoreRestQueryPublicCollection("baby_names", "isPublic", true, 300),
      authToken ? firestoreRestQueryPublicCollection("community_posts", "isPublic", true, 150, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("community_rooms", "isPublic", true, 100, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("marketplace_providers", "isPublic", true, 150, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("marketplace_requests", "isPublic", true, 150, 4500, authToken) : Promise.resolve([]),
      authToken ? firestoreRestQueryPublicCollection("marketplace_gifts", "isPublic", true, 150, 4500, authToken) : Promise.resolve([]),
    ]);

    let dirty = false;
    const tsOf = (rec: Record<string, any>) =>
      new Date(rec.updatedAt || rec.createdAt || rec.registeredAt || 0).getTime();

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

    if (dirty) {
      savePersistentStore(liveStore);
    }
  } catch (err) {
    console.warn("Firestore public hydration warning:", err);
  }
  return stats;
}

