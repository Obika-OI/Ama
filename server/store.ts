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
  firestoreRestListPublicCollection,
  firestoreRestQueryPublicCollection,
} from "./firestoreRest";

export interface CommunityReply {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  authorLocation?: string;
  content: string;
  isExpertResponse?: boolean;
  upvotes: string[];
  sources?: { title: string; uri: string }[];
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  authorLocation: string;
  babyAgeContext?: string;
  postIntent?: "question" | "vent_reassurance" | "real_talk";
  category: string;
  title: string;
  content: string;
  tags: string[];
  upvotes: string[];
  replies: CommunityReply[];
  createdAt: string;
  updatedAt: string;
}

export interface SellerPaymentMethod {
  id: string;
  type: "local_bank" | "global_app";
  isVerified?: boolean;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  appName?: string;
  handleOrEmail?: string;
  payUrl?: string;
  legalName?: string;
  country?: string;
  createdAt: string;
}

export interface CommunityMember {
  id: string;
  name: string;
  role: string;
  specialty: string;
  location: string;
  bio: string;
  topics: string[];
  phoneNumber?: string;
  email?: string;
  deviceId?: string;
  clientIp?: string;
  isKycVerified?: boolean;
  kycData?: {
    idType: string;
    idNumberLast4: string;
    verifiedAt: string;
    legalName: string;
  };
  sellerPaymentMethods?: SellerPaymentMethod[];
  completedInPersonDealsCount?: number;
  providerLevel?: number;
  disputeStrikes?: number;
  hasProviderProtectionBadge?: boolean;
  isAccountFrozen?: boolean;
  joinedAt: string;
  lastActiveAt: string;
}

export interface CommunityChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderLocation?: string;
  text: string;
  createdAt: string;
}

export interface CommunityRoom {
  id: string;
  name: string;
  topic: string;
  description: string;
  creatorId: string;
  creatorName: string;
  creatorRole: string;
  inviteCode?: string;
  memberIds: string[];
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IndependentSpecialist {
  id: string;
  name: string;
  title: string;
  field: string;
  credentials: string;
  location: string;
  feeInfo: string;
  bio: string;
  contactInfo: string;
  registeredAt: string;
}

export interface MarketplaceProvider {
  id: string;
  ownerId?: string;
  name: string;
  title: string;
  category: string;
  listingKind?: "service" | "goods";
  offerMode?: "paid" | "gift";
  condition?: string;
  itemStatus?: "Available" | "Claimed";
  claimedById?: string;
  claimedByName?: string;
  claimedAt?: string;
  experienceYears: number;
  rateInfo: string;
  location: string;
  bio: string;
  availability: string;
  services: string[];
  registeredAt: string;
}

export interface FamilyCareRequest {
  id: string;
  ownerId?: string;
  familyName: string;
  category: string;
  needKind?: "service" | "goods";
  acceptsGift?: boolean;
  fulfillmentStatus?: "Open" | "Gifted" | "Fulfilled";
  giftedById?: string;
  giftedByName?: string;
  giftNote?: string;
  giftedAt?: string;
  title: string;
  description: string;
  schedule: string;
  location: string;
  budget: string;
  contactInfo: string;
  createdAt: string;
}

export interface MarketplaceGift {
  id: string;
  giftSourceType: "need_fulfillment" | "gift_provision";
  targetListingId: string;
  itemKind: "service" | "goods";
  category: string;
  title: string;
  description: string;
  giverId: string;
  giverName: string;
  recipientId: string;
  recipientName: string;
  status: "Offered" | "Claimed" | "Received";
  isPublic: boolean;
  createdAt: string;
}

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

export type CmsPageId =
  | "landing"
  | "about"
  | "contact"
  | "user-guide"
  | "safety-guide"
  | "food-safety"
  | "legal-terms";

export interface CmsPageSection {
  id?: string;
  tag?: string;
  heading: string;
  body: string;
}

export interface CmsPageOverride {
  pageId: CmsPageId;
  badge: string;
  heroTitle: string;
  heroSubtitle: string;
  primaryCtaText: string;
  sections: CmsPageSection[];
  footerNotice: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CmsArticleRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  readTime: string;
  publishedDate: string;
  authorName: string;
  excerpt: string;
  keyTakeaways: string[];
  content: string[];
  sources: string[];
  status: "published" | "draft";
  updatedAt: string;
  updatedBy: string;
}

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

export async function hydratePublicStoreFromFirestore(): Promise<{
  cmsArticlesMerged: number;
  cmsPagesMerged: number;
  babyNamesMerged: number;
}> {
  const stats = { cmsArticlesMerged: 0, cmsPagesMerged: 0, babyNamesMerged: 0 };
  try {
    const [remoteArticles, remotePages, remoteNames] = await Promise.all([
      firestoreRestQueryPublicCollection("cms_articles", "status", "published", 100),
      firestoreRestListPublicCollection("cms_pages", 30),
      firestoreRestQueryPublicCollection("baby_names", "isPublic", true, 300),
    ]);

    let dirty = false;

    if (remoteArticles.length > 0) {
      const byId = new Map(liveStore.cmsArticles.map((a) => [a.id, a]));
      for (const raw of remoteArticles) {
        if (!raw?.id || !raw?.title || !Array.isArray(raw?.content)) continue;
        const incoming = raw as CmsArticleRecord;
        const current = byId.get(incoming.id);
        const currentTs = current ? new Date(current.updatedAt || 0).getTime() : 0;
        const incomingTs = new Date(incoming.updatedAt || 0).getTime();
        if (!current || incomingTs > currentTs) {
          byId.set(incoming.id, incoming);
          stats.cmsArticlesMerged += 1;
          dirty = true;
        }
      }
      if (stats.cmsArticlesMerged > 0) {
        liveStore.cmsArticles = Array.from(byId.values()).sort(
          (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
        );
      }
    }

    if (remotePages.length > 0) {
      for (const raw of remotePages) {
        const pageId = String(raw?.pageId || raw?.id || "") as CmsPageId;
        if (!VALID_CMS_PAGE_SET.has(pageId) || !raw?.heroTitle) continue;
        const incoming = { ...raw, pageId } as CmsPageOverride;
        const current = liveStore.cmsPages[pageId];
        const currentTs = current ? new Date(current.updatedAt || 0).getTime() : 0;
        const incomingTs = new Date(incoming.updatedAt || 0).getTime();
        if (!current || incomingTs > currentTs) {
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

    if (dirty) {
      savePersistentStore(liveStore);
    }
  } catch (err) {
    console.warn("Firestore public hydration warning:", err);
  }
  return stats;
}

