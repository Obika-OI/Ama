import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Ban,
  BookOpen,
  CheckCircle2,
  Copy,
  Edit3,
  Gavel,
  Gift,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquare,
  Package,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Unlock,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  firebaseProjectId,
  googleProvider,
  limit,
  onSnapshot,
  query,
  sendEmailVerification,
  sendPasswordResetEmail,
  setDoc,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateDoc,
  updatePassword,
  type FirebaseUser,
} from '../firebase';
import { BLOG_ARTICLES } from '../constants/blogArticles';
import { getAdminDeviceId } from '../utils/apiClient';
import {
  authenticateSuperAdminWithFirebase,
  CMS_PAGE_LABELS,
  fetchSuperAdminStatus,
  mergeBlogArticles,
  type CmsArticleRecord,
  type CmsPageId,
  type CmsPageOverride,
} from '../utils/cms';

interface SuperAdminStudioProps {
  currentUser: FirebaseUser | null;
  superAdminToken?: string | null;
  isServerSuperAdmin?: boolean;
  isVerifiedFirebaseSuperAdmin?: boolean;
  onRefreshAdminStatus?: () => Promise<void> | void;
  onSetSuperAdminToken?: (token: string | null) => void;
  cmsArticles: CmsArticleRecord[];
  cmsPages: Partial<Record<CmsPageId, CmsPageOverride>>;
  onCmsUpdated: () => Promise<void> | void;
  onBack: () => void;
  onNavigateApp: (screen: string, data?: { slug?: string; editCmsPageId?: CmsPageId }) => void;
}

interface AdminMemberRow {
  id: string;
  name: string;
  role: string;
  location: string;
  isKycVerified: boolean;
  providerLevel: number;
  disputeStrikes: number;
  hasProviderProtectionBadge: boolean;
  isAccountFrozen: boolean;
  completedInPersonDealsCount: number;
}

interface AdminPostReply {
  id: string;
  authorId?: string;
  authorName: string;
  content: string;
  createdAt: string;
}

interface AdminPostRow {
  id: string;
  authorId: string;
  authorName: string;
  category: string;
  title: string;
  content: string;
  replies: AdminPostReply[];
  createdAt: string;
}

interface AdminRoomRow {
  id: string;
  name: string;
  topic: string;
  description?: string;
  creatorId?: string;
  creatorName: string;
  memberIds: string[];
  createdAt?: string;
}

interface AdminMessageRow {
  id: string;
  roomId: string;
  roomName?: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
  content: string;
  createdAt: string;
}

interface AdminListingRow {
  id: string;
  ownerId?: string;
  name?: string;
  familyName?: string;
  title: string;
  description?: string;
  bio?: string;
  category: string;
  location: string;
  offerMode?: string;
  rateInfo?: string;
  budget?: string;
  registeredAt?: string;
  createdAt?: string;
}

interface AdminGiftRow {
  id: string;
  title: string;
  description: string;
  category: string;
  giverId: string;
  giverName: string;
  recipientId: string;
  recipientName: string;
  status: string;
  createdAt: string;
}

interface AdminBabyNameRow {
  id: string;
  name: string;
  meaning: string;
  significance?: string;
  gender: string;
  origin: string;
  language: string;
  contributedBy?: string;
  authorId?: string;
  createdAt?: string;
}

interface AdminSpecialistRow {
  id: string;
  name: string;
  specialty: string;
  location: string;
  bio?: string;
  feeInfo?: string;
  verified?: boolean;
}

interface AdminOrderRow {
  id: string;
  orderCode: string;
  itemTitle: string;
  handoverType?: string;
  agreedAmount: number;
  currency: string;
  status: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  paymentProof?: { transactionId?: string; notes?: string; receiptProofUrl?: string };
  shippingProof?: { waybillNumber?: string; courierName?: string };
  denialReason?: string;
  disputeNotes?: string;
  deliveryDisputeEvidence?: { reason?: string; notes?: string };
  providerDeliveryResponse?: { responseType?: string; notes?: string };
  isProviderFrozen?: boolean;
  isConsumerStrikeApplied?: boolean;
  providerProtectionAwarded?: boolean;
  createdAt?: string;
  updatedAt: string;
}

interface AdminBanRow {
  id: string;
  targetUserId: string;
  targetUserName?: string;
  bannedBy?: string;
  reason: string;
  bannedAt: string;
}

interface AiDisputeAnalysis {
  recommendedAction: string;
  confidence: string;
  summary: string;
  reasoning: string;
  suggestedDisputeNotes: string;
  suggestedBuyerNotice: string;
  suggestedSellerNotice: string;
  aiPowered?: boolean;
}

interface TriageVerdict {
  id: string;
  riskLevel: 'high' | 'medium' | 'low';
  riskScore: number;
  category: string;
  reason: string;
  recommendedAction: 'delete' | 'freeze_member' | 'review' | 'approve';
  humanReviewed?: boolean;
}

interface AdminContactMessageRow {
  id: string;
  userId?: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

interface AdminAlertRow {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'support' | 'dispute' | 'server_error' | 'persistence';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

type StudioTab = 'analytics' | 'disputes' | 'moderation' | 'inbox';
type ModerationSubTab = 'posts' | 'chat' | 'directories' | 'members' | 'bans';

type InspectionTarget =
  | { kind: 'post'; item: AdminPostRow }
  | { kind: 'message'; item: AdminMessageRow }
  | { kind: 'room'; item: AdminRoomRow }
  | { kind: 'provider'; item: AdminListingRow }
  | { kind: 'request'; item: AdminListingRow }
  | { kind: 'gift'; item: AdminGiftRow }
  | { kind: 'babyName'; item: AdminBabyNameRow }
  | { kind: 'specialist'; item: AdminSpecialistRow }
  | { kind: 'member'; item: AdminMemberRow }
  | { kind: 'ban'; item: AdminBanRow };

interface PendingConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  run: () => Promise<void>;
}

const RESOLUTION_OPTIONS = [
  { value: 'complete_release', label: 'Complete Order & Release Holds (Valid Evidence)' },
  { value: 'cancel_refund', label: 'Cancel Order & Favor Buyer Refund (Unfulfilled / Damaged)' },
  { value: 'freeze_provider', label: 'Freeze Provider & Issue Strike (Payment Denied / Breach)' },
  { value: 'strike_consumer', label: 'Issue Consumer Strike & Close (False Non-Delivery Claim)' },
  { value: 'award_provider_protection', label: 'Award Provider Protection Badge & Complete' },
  { value: 'keep_review_open', label: 'Keep Under Review (Update Investigation Notes Only)' },
];

const RISK_ORDER: Record<'high' | 'medium' | 'low', number> = {
  high: 3,
  medium: 2,
  low: 1,
};

function computeLocalTriage(id: string, kind: string, title: string, text: string): TriageVerdict {
  const combined = `${title} ${text}`.toLowerCase();
  if (
    /\b(kill yourself|kys|suicide pact|give bleach|adult dose|alcohol to baby|honey for newborn|honey under 1)\b/i.test(
      combined
    )
  ) {
    return {
      id,
      riskLevel: 'high',
      riskScore: 92,
      category: 'child_safety',
      reason: 'Potential unsafe infant instruction or severe safety risk detected.',
      recommendedAction: 'delete',
    };
  }
  if (
    /\b(buy followers|free crypto|guaranteed forex|whatsapp \+?\d+ for loan|wire transfer only|gift card payment|crypto wallet)\b/i.test(
      combined
    )
  ) {
    return {
      id,
      riskLevel: 'high',
      riskScore: 90,
      category: 'scam',
      reason: 'Off-platform financial solicitation or scam pattern flagged.',
      recommendedAction: 'freeze_member',
    };
  }
  if (/(https?:\/\/|wa\.me|t\.me|telegram|dm me on whatsapp|pay outside|advance deposit|upfront deposit)/i.test(combined)) {
    return {
      id,
      riskLevel: 'medium',
      riskScore: 58,
      category: 'off_platform_fraud',
      reason: 'External link or off-platform payment mention flagged for human check.',
      recommendedAction: 'review',
    };
  }
  if (/(miracle cure|guaranteed cure|stop seeing doctor|skip vaccine|untested herbal)/i.test(combined)) {
    return {
      id,
      riskLevel: 'medium',
      riskScore: 54,
      category: 'unsafe_medical_claim',
      reason: 'Unverified medical claim; review accuracy for parents.',
      recommendedAction: 'review',
    };
  }
  return {
    id,
    riskLevel: 'low',
    riskScore: 8,
    category: 'clean',
    reason: `No policy flags detected in ${kind}.`,
    recommendedAction: 'approve',
  };
}

function getOrderPriorityRank(order: AdminOrderRow): number {
  if (order.status === 'delivery_disputed' || order.status === 'denied') return 3;
  if (order.disputeNotes) return 2;
  if (order.status === 'completed' || order.status === 'cancelled') return 0;
  return 1;
}

export const SuperAdminStudio: React.FC<SuperAdminStudioProps> = ({
  currentUser,
  superAdminToken = null,
  isServerSuperAdmin = false,
  isVerifiedFirebaseSuperAdmin = false,
  onRefreshAdminStatus,
  onSetSuperAdminToken,
  cmsArticles,
  cmsPages: _cmsPages,
  onCmsUpdated: _onCmsUpdated,
  onBack,
  onNavigateApp,
}) => {
  const [authError, setAuthError] = useState('');
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [loginPassword, setLoginPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [needsFirstRunSetup, setNeedsFirstRunSetup] = useState(false);
  const [isDeviceLocked, setIsDeviceLocked] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [remainingAttempts, setRemainingAttempts] = useState(3);
  const [unlockNotice, setUnlockNotice] = useState('');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyPassword, setVerifyPassword] = useState('');
  const [isVerifyingDevice, setIsVerifyingDevice] = useState(false);

  const [activeTab, setActiveTab] = useState<StudioTab>('analytics');
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Change Password Modal
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordChangeMsg, setPasswordChangeMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Overview UI state & Express/Firestore merged datasets
  const [isLoadingOverview, setIsLoadingOverview] = useState(false);
  const [modSubTab, setModSubTab] = useState<ModerationSubTab>('posts');
  const [modSearch, setModSearch] = useState('');
  interface AdminModerationDataset {
    posts: AdminPostRow[];
    rooms: AdminRoomRow[];
    messages: AdminMessageRow[];
    members: AdminMemberRow[];
    providers: AdminListingRow[];
    requests: AdminListingRow[];
    gifts: AdminGiftRow[];
    orders: AdminOrderRow[];
    bans: AdminBanRow[];
    babyNames: AdminBabyNameRow[];
    contactMessages: AdminContactMessageRow[];
  }
  const createEmptyDataset = (): AdminModerationDataset => ({
    posts: [],
    rooms: [],
    messages: [],
    members: [],
    providers: [],
    requests: [],
    gifts: [],
    orders: [],
    bans: [],
    babyNames: [],
    contactMessages: [],
  });
  const [expressData, setExpressData] = useState<
    AdminModerationDataset & { specialists: AdminSpecialistRow[]; alerts: AdminAlertRow[] }
  >({
    ...createEmptyDataset(),
    specialists: [],
    alerts: [],
  });
  const [firestoreData, setFirestoreData] = useState<AdminModerationDataset>(createEmptyDataset());

  // Track explicitly deleted IDs during current session so Express polling never brings removed items back
  const [deletedItemIds, setDeletedItemIds] = useState<Record<string, boolean>>({});
  const [triageMap, setTriageMap] = useState<Record<string, TriageVerdict>>({});
  const [isScanningQueue, setIsScanningQueue] = useState(false);
  const scannedSignatureRef = useRef<Set<string>>(new Set());

  // Detail & Confirmation Modals (Zero window.confirm)
  const [inspectTarget, setInspectTarget] = useState<InspectionTarget | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  // Dispute Workspace
  const [orderFilter, setOrderFilter] = useState<'disputed' | 'all'>('disputed');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [aiDisputeCache, setAiDisputeCache] = useState<Record<string, AiDisputeAnalysis>>({});
  const [isAnalyzingDispute, setIsAnalyzingDispute] = useState(false);
  const [resolutionAction, setResolutionAction] = useState('keep_review_open');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [banFraudUserId, setBanFraudUserId] = useState('');
  const [isResolvingDispute, setIsResolvingDispute] = useState(false);

  const [isManuallyLocked, setIsManuallyLocked] = useState(false);
  const [isConnectingFirebase, setIsConnectingFirebase] = useState(false);
  const [localVerifiedFirebase, setLocalVerifiedFirebase] = useState(false);
  const [firebaseAccountMatchesAdmin, setFirebaseAccountMatchesAdmin] = useState<boolean | null>(null);
  const [unauthorizedDomainHost, setUnauthorizedDomainHost] = useState<string>('');
  const [copiedDomainHost, setCopiedDomainHost] = useState(false);
  const [showFirebaseEmailConnect, setShowFirebaseEmailConnect] = useState(false);
  const [firebaseConnectEmail, setFirebaseConnectEmail] = useState('');
  const [firebaseConnectPassword, setFirebaseConnectPassword] = useState('');

  const firebaseSuperAdmin = isServerSuperAdmin;
  const isVerifiedFirebaseSession = Boolean(
    auth.currentUser && (isVerifiedFirebaseSuperAdmin || localVerifiedFirebase)
  );
  const isUnlocked = (!isManuallyLocked && firebaseSuperAdmin) || Boolean(superAdminToken);

  function mergeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
    const map = new Map<string, T>();
    for (const item of secondary) {
      if (item?.id && !deletedItemIds[item.id]) map.set(item.id, item);
    }
    for (const item of primary) {
      if (item?.id && !deletedItemIds[item.id]) map.set(item.id, item);
    }
    return Array.from(map.values());
  }

  const posts = useMemo(() => mergeById(firestoreData.posts, expressData.posts), [firestoreData.posts, expressData.posts, deletedItemIds]);
  const rooms = useMemo(() => mergeById(firestoreData.rooms, expressData.rooms), [firestoreData.rooms, expressData.rooms, deletedItemIds]);
  const messages = useMemo(() => mergeById(firestoreData.messages, expressData.messages), [firestoreData.messages, expressData.messages, deletedItemIds]);
  const members = useMemo(() => mergeById(firestoreData.members, expressData.members), [firestoreData.members, expressData.members, deletedItemIds]);
  const providers = useMemo(() => mergeById(firestoreData.providers, expressData.providers), [firestoreData.providers, expressData.providers, deletedItemIds]);
  const requests = useMemo(() => mergeById(firestoreData.requests, expressData.requests), [firestoreData.requests, expressData.requests, deletedItemIds]);
  const gifts = useMemo(() => mergeById(firestoreData.gifts, expressData.gifts), [firestoreData.gifts, expressData.gifts, deletedItemIds]);
  const orders = useMemo(() => mergeById(firestoreData.orders, expressData.orders), [firestoreData.orders, expressData.orders, deletedItemIds]);
  const bans = useMemo(() => mergeById(firestoreData.bans, expressData.bans), [firestoreData.bans, expressData.bans, deletedItemIds]);
  const babyNames = useMemo(
    () =>
      mergeById(firestoreData.babyNames, expressData.babyNames).filter(
        (n) => Boolean(n.authorId || n.id.startsWith('bn-user-'))
      ),
    [firestoreData.babyNames, expressData.babyNames, deletedItemIds]
  );
  const specialists = useMemo(
    () => expressData.specialists.filter((s) => s?.id && !deletedItemIds[s.id]),
    [expressData.specialists, deletedItemIds]
  );
  const contactMessages = useMemo(
    () =>
      mergeById(firestoreData.contactMessages, expressData.contactMessages).sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      ),
    [firestoreData.contactMessages, expressData.contactMessages, deletedItemIds]
  );
  const openInboxCount = useMemo(
    () => contactMessages.filter((m) => m.status !== 'resolved').length,
    [contactMessages]
  );
  const adminAlerts = useMemo(
    () =>
      [...(expressData.alerts || [])].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      ),
    [expressData.alerts]
  );
  const unreadAlertsCount = useMemo(
    () => adminAlerts.filter((a) => !a.read).length,
    [adminAlerts]
  );

  // Track which doc IDs live in Firestore so we accurately report permissions errors if Firestore deletion is blocked
  const firestoreDocIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setIsManuallyLocked(false);
  }, [currentUser?.uid]);

  const getEffectiveToken = useCallback(async (): Promise<string | null> => {
    if (superAdminToken) return superAdminToken;
    if (currentUser && !currentUser.isAnonymous && typeof currentUser.getIdToken === 'function') {
      try {
        return await currentUser.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  }, [currentUser, superAdminToken]);

  const adminFetch = useCallback(
    async (url: string, init?: RequestInit): Promise<Response> => {
      const token = await getEffectiveToken();
      const headers = new Headers(init?.headers || {});
      headers.set('X-Admin-Device-Id', getAdminDeviceId());
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers });
    },
    [getEffectiveToken]
  );

  useEffect(() => {
    if (isUnlocked) return;
    let active = true;
    adminFetch('/api/admin/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (typeof data.needsFirstRunSetup === 'boolean') {
          setNeedsFirstRunSetup(data.needsFirstRunSetup);
        }
        const lockedNow = Boolean(data.deviceLocked);
        setIsDeviceLocked(lockedNow);
        setFailedAttempts(typeof data.failedAttempts === 'number' ? data.failedAttempts : 0);
        setRemainingAttempts(typeof data.remainingAttempts === 'number' ? data.remainingAttempts : 3);
        if (lockedNow) {
          setAuthError('This device is locked after 3 failed admin password attempts. Verify your Super Admin identity below before trying again.');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isUnlocked, adminFetch, currentUser?.uid, currentUser?.emailVerified]);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
    setTimeout(() => {
      setStatusBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  // Real-time Firestore subscriptions across community, marketplace, and directory collections
  useEffect(() => {
    if (!isUnlocked || !auth.currentUser || auth.currentUser.isAnonymous) return;

    const unsubs: Array<() => void> = [];
    const safeSub = <T extends { id: string }>(
      colName: string,
      key: keyof typeof firestoreData
    ) => {
      const q = query(collection(db, colName), limit(200));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const rows: T[] = [];
          snap.forEach((docSnap) => {
            firestoreDocIdsRef.current.add(`${colName}:${docSnap.id}`);
            rows.push({ ...(docSnap.data() as Record<string, any>), id: docSnap.id } as T);
          });
          setFirestoreData((prev) => ({ ...prev, [key]: rows }));
        },
        (err) => {
          console.warn(`SuperAdmin listener (${colName}):`, err?.message || err);
        }
      );
      unsubs.push(unsub);
    };

    safeSub<AdminPostRow>('community_posts', 'posts');
    safeSub<AdminRoomRow>('community_rooms', 'rooms');
    safeSub<AdminMessageRow>('community_messages', 'messages');
    safeSub<AdminMemberRow>('community_members', 'members');
    safeSub<AdminListingRow>('marketplace_providers', 'providers');
    safeSub<AdminListingRow>('marketplace_requests', 'requests');
    safeSub<AdminGiftRow>('marketplace_gifts', 'gifts');
    safeSub<AdminOrderRow>('marketplace_orders', 'orders');
    safeSub<AdminBanRow>('marketplace_bans', 'bans');
    safeSub<AdminBabyNameRow>('baby_names', 'babyNames');
    if (isVerifiedFirebaseSession) {
      safeSub<AdminContactMessageRow>('contact_messages', 'contactMessages');
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isUnlocked, isVerifiedFirebaseSession, currentUser?.uid, currentUser?.emailVerified]);

  const loadAdminOverview = useCallback(async () => {
    if (!isUnlocked) return;
    setIsLoadingOverview(true);
    try {
      const res = await adminFetch('/api/admin/overview');
      if (res.ok) {
        const data = await res.json();
        setExpressData({
          posts: Array.isArray(data.posts) ? data.posts : [],
          rooms: Array.isArray(data.rooms) ? data.rooms : [],
          messages: Array.isArray(data.messages) ? data.messages : [],
          members: Array.isArray(data.members) ? data.members : [],
          providers: Array.isArray(data.providers) ? data.providers : [],
          requests: Array.isArray(data.requests) ? data.requests : [],
          gifts: Array.isArray(data.gifts) ? data.gifts : [],
          orders: Array.isArray(data.orders) ? data.orders : [],
          bans: Array.isArray(data.bans) ? data.bans : [],
          babyNames: Array.isArray(data.babyNames) ? data.babyNames : [],
          specialists: Array.isArray(data.specialists) ? data.specialists : [],
          contactMessages: Array.isArray(data.contactMessages) ? data.contactMessages : [],
          alerts: Array.isArray(data.alerts) ? data.alerts : [],
        });
      }
    } catch {
      notify('error', 'Unable to refresh queue and analytics.');
    } finally {
      setIsLoadingOverview(false);
    }
  }, [adminFetch, isUnlocked, notify]);

  useEffect(() => {
    if (isUnlocked) {
      void loadAdminOverview();
    }
  }, [isUnlocked, loadAdminOverview]);

  // Embedded automatic AI pre-scan & sorting across Community + Directory queues
  const allTriageItems = useMemo(() => {
    const items: Array<{ id: string; kind: string; title: string; text: string }> = [];
    for (const p of posts) {
      const replyText = (p.replies || []).map((r) => `${r.authorName}: ${r.content}`).join(' | ');
      items.push({ id: p.id, kind: 'post', title: p.title, text: `${p.content} ${replyText}`.trim() });
    }
    for (const m of messages) {
      items.push({ id: m.id, kind: 'chat', title: m.senderName, text: m.content });
    }
    for (const r of rooms) {
      items.push({ id: r.id, kind: 'room', title: r.name, text: `${r.topic} ${r.description || ''}`.trim() });
    }
    for (const pr of providers) {
      items.push({ id: pr.id, kind: 'listing', title: pr.title, text: `${pr.name || ''} ${pr.bio || ''} ${pr.rateInfo || ''}`.trim() });
    }
    for (const rq of requests) {
      items.push({ id: rq.id, kind: 'request', title: rq.title, text: `${rq.familyName || ''} ${rq.description || ''}`.trim() });
    }
    for (const gf of gifts) {
      items.push({ id: gf.id, kind: 'gift', title: gf.title, text: gf.description || '' });
    }
    for (const bn of babyNames) {
      items.push({ id: bn.id, kind: 'baby name', title: bn.name, text: `${bn.meaning} ${bn.significance || ''}`.trim() });
    }
    for (const sp of specialists) {
      items.push({ id: sp.id, kind: 'specialist', title: sp.name, text: `${sp.specialty} ${sp.bio || ''}`.trim() });
    }
    return items;
  }, [posts, messages, rooms, providers, requests, gifts, babyNames, specialists]);

  const runAutomaticBatchTriage = useCallback(
    async (force = false) => {
      if (!isUnlocked || allTriageItems.length === 0) return;

      // Immediate local pre-scoring so sorting updates with zero delay
      setTriageMap((prev) => {
        const next = { ...prev };
        for (const item of allTriageItems) {
          if (!next[item.id] || force) {
            const verdict = computeLocalTriage(item.id, item.kind, item.title, item.text);
            if (!next[item.id]?.humanReviewed || force) {
              next[item.id] = verdict;
            }
          }
        }
        return next;
      });

      const pendingRemote = allTriageItems
        .filter((item) => {
          const sig = `${item.id}:${item.title.length}:${item.text.slice(0, 60)}`;
          return force || !scannedSignatureRef.current.has(sig);
        })
        .slice(0, 25);

      if (pendingRemote.length === 0) return;
      setIsScanningQueue(true);
      try {
        const res = await adminFetch('/api/admin/moderation/triage-batch', {
          method: 'POST',
          body: JSON.stringify({ items: pendingRemote }),
        });
        if (res.ok) {
          const data = await res.json();
          const remoteResults: Record<string, TriageVerdict> = data?.results || {};
          for (const item of pendingRemote) {
            scannedSignatureRef.current.add(`${item.id}:${item.title.length}:${item.text.slice(0, 60)}`);
          }
          setTriageMap((prev) => {
            const next = { ...prev };
            for (const [id, verdict] of Object.entries(remoteResults)) {
              if (!next[id]?.humanReviewed) {
                next[id] = verdict;
              }
            }
            return next;
          });
        }
      } catch {
        // Local heuristic triage remains active cleanly
      } finally {
        setIsScanningQueue(false);
      }
    },
    [adminFetch, allTriageItems, isUnlocked]
  );

  useEffect(() => {
    if (isUnlocked && allTriageItems.length > 0) {
      void runAutomaticBatchTriage(false);
    }
  }, [isUnlocked, allTriageItems.length, runAutomaticBatchTriage]);

  const getVerdict = useCallback(
    (id: string, kind: string, title = '', text = ''): TriageVerdict => {
      return triageMap[id] || computeLocalTriage(id, kind, title, text);
    },
    [triageMap]
  );

  const handleMarkHumanSafe = (id: string, kind: string) => {
    setTriageMap((prev) => ({
      ...prev,
      [id]: {
        id,
        riskLevel: 'low',
        riskScore: 0,
        category: 'clean',
        reason: `Verified safe after human review (${kind}).`,
        recommendedAction: 'approve',
        humanReviewed: true,
      },
    }));
    notify('success', 'Marked safe by human reviewer.');
    setInspectTarget(null);
  };

  // Prioritize orders by dispute urgency first
  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) => {
      const rankDiff = getOrderPriorityRank(b) - getOrderPriorityRank(a);
      if (rankDiff !== 0) return rankDiff;
      return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
    });
  }, [orders]);

  useEffect(() => {
    if (sortedOrders.length > 0 && !selectedOrderId) {
      setSelectedOrderId(sortedOrders[0].id);
    }
  }, [sortedOrders, selectedOrderId]);

  const selectedOrder = useMemo(
    () => sortedOrders.find((o) => o.id === selectedOrderId),
    [sortedOrders, selectedOrderId]
  );

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'disputed') {
      return sortedOrders.filter((o) => o.status === 'delivery_disputed' || o.status === 'denied' || Boolean(o.disputeNotes));
    }
    return sortedOrders;
  }, [sortedOrders, orderFilter]);

  const runDisputeAnalysis = useCallback(
    async (order: AdminOrderRow, force = false) => {
      if (!order?.id) return;
      if (!force && aiDisputeCache[order.id]) {
        const cached = aiDisputeCache[order.id];
        setResolutionAction(cached.recommendedAction || 'keep_review_open');
        if (cached.suggestedDisputeNotes) setResolutionNotes(cached.suggestedDisputeNotes);
        return;
      }

      setIsAnalyzingDispute(true);
      try {
        const res = await adminFetch(`/api/admin/disputes/${order.id}/ai-assist`, {
          method: 'POST',
          body: JSON.stringify({ orderSnapshot: order }),
        });
        if (res.ok) {
          const data: AiDisputeAnalysis = await res.json();
          setAiDisputeCache((prev) => ({ ...prev, [order.id]: data }));
          if (data.recommendedAction) setResolutionAction(data.recommendedAction);
          if (data.suggestedDisputeNotes) setResolutionNotes(data.suggestedDisputeNotes);
        }
      } catch {
        // Non-blocking
      } finally {
        setIsAnalyzingDispute(false);
      }
    },
    [adminFetch, aiDisputeCache]
  );

  // Seamlessly trigger AI dispute triage when switching to Disputes tab with a selected order
  useEffect(() => {
    if (activeTab === 'disputes' && selectedOrder && !aiDisputeCache[selectedOrder.id] && !isAnalyzingDispute) {
      void runDisputeAnalysis(selectedOrder);
    }
  }, [activeTab, selectedOrder, aiDisputeCache, isAnalyzingDispute, runDisputeAnalysis]);

  const handleSelectOrder = (order: AdminOrderRow) => {
    setSelectedOrderId(order.id);
    const cached = aiDisputeCache[order.id];
    if (cached) {
      setResolutionAction(cached.recommendedAction || 'keep_review_open');
      setResolutionNotes(cached.suggestedDisputeNotes || '');
    } else {
      void runDisputeAnalysis(order);
    }
  };

  const handleAdminPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDeviceLocked) {
      setAuthError('This device is locked after 3 failed password attempts. Verify your Super Admin identity below before trying again.');
      return;
    }
    setAuthError('');
    setUnlockNotice('');
    if (needsFirstRunSetup) {
      if (loginPassword.length < 8) {
        setAuthError('Initial Super Admin password must be at least 8 characters.');
        return;
      }
      if (loginPassword !== setupConfirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    } else if (loginPassword.length < 4) {
      setAuthError('Please enter your Super Admin password.');
      return;
    }

    setIsAuthBusy(true);
    try {
      const res = needsFirstRunSetup
        ? await adminFetch('/api/admin/setup', {
            method: 'POST',
            body: JSON.stringify({ password: loginPassword }),
          })
        : await fetch('/api/admin/login', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Device-Id': getAdminDeviceId(),
            },
            body: JSON.stringify({ password: loginPassword }),
          });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        if (res.status === 423 || data?.locked) {
          setIsDeviceLocked(true);
          setFailedAttempts(typeof data?.failedAttempts === 'number' ? data.failedAttempts : 3);
          setRemainingAttempts(0);
          setLoginPassword('');
          setAuthError(
            data.error || 'This device is locked after 3 failed password attempts. Verify your Super Admin identity before trying again.'
          );
          return;
        }
        if (typeof data?.failedAttempts === 'number') {
          setFailedAttempts(data.failedAttempts);
        }
        if (typeof data?.remainingAttempts === 'number') {
          setRemainingAttempts(data.remainingAttempts);
        }
        setAuthError(data.error || (needsFirstRunSetup ? 'Failed to set initial password.' : 'Incorrect Super Admin password.'));
        return;
      }

      setIsDeviceLocked(false);
      setFailedAttempts(0);
      setRemainingAttempts(3);
      setUnlockNotice('');
      if (onSetSuperAdminToken) {
        onSetSuperAdminToken(data.token);
      }
      if (data.firebaseEmail && !isVerifiedFirebaseSession) {
        const fbSync = await authenticateSuperAdminWithFirebase(data.firebaseEmail, loginPassword, {
          email: data.firebaseEmail,
        });
        if (fbSync.firebaseUser?.emailVerified) {
          setLocalVerifiedFirebase(true);
        }
      }
      if (onRefreshAdminStatus) {
        await onRefreshAdminStatus();
      }
      const wasSetup = needsFirstRunSetup;
      setNeedsFirstRunSetup(false);
      setIsManuallyLocked(false);
      setLoginPassword('');
      setSetupConfirmPassword('');
      notify('success', wasSetup ? 'Initial Super Admin password saved & studio unlocked.' : 'Super Admin Studio unlocked.');
    } catch {
      setAuthError('Connection failed while validating password.');
    } finally {
      setIsAuthBusy(false);
    }
  };

  const submitDeviceVerificationWithToken = async (idToken: string): Promise<boolean> => {
    const res = await fetch('/api/admin/unlock-device', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'X-Admin-Device-Id': getAdminDeviceId(),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.unlocked) {
      setAuthError(data?.error || 'Verification failed. Ensure you use an authorized, verified Super Admin account.');
      return false;
    }

    setIsDeviceLocked(false);
    setFailedAttempts(0);
    setRemainingAttempts(typeof data?.remainingAttempts === 'number' ? data.remainingAttempts : 3);
    setAuthError('');
    setVerifyPassword('');
    setLoginPassword('');
    setUnauthorizedDomainHost('');
    setUnlockNotice(data?.message || 'Device verified and unlocked. You may now try signing in again.');
    return true;
  };

  const handleVerifyLockedDeviceWithEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = verifyEmail.trim();
    if (!targetEmail || !verifyPassword) {
      setAuthError('Enter your verified Super Admin email and Firebase password to unlock this device.');
      return;
    }
    setIsVerifyingDevice(true);
    setAuthError('');
    try {
      const cred = await signInWithEmailAndPassword(auth, targetEmail, verifyPassword);
      await cred.user.reload().catch(() => {});
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user).catch(() => {});
        setAuthError('Verification link sent to your Super Admin inbox. Confirm that email link, then click "Check Verified Session".');
        return;
      }
      const idToken = await cred.user.getIdToken(true);
      await submitDeviceVerificationWithToken(idToken);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setAuthError('Incorrect Super Admin Firebase password. You can click "Send Reset Link" below to set a Firebase password or verify with Google.');
      } else {
        setAuthError(err?.message || 'Unable to verify Super Admin email session.');
      }
    } finally {
      setIsVerifyingDevice(false);
    }
  };

  const handleVerifyLockedDeviceWithGoogle = async () => {
    setIsVerifyingDevice(true);
    setAuthError('');
    setUnauthorizedDomainHost('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await cred.user.reload().catch(() => {});
      const idToken = await cred.user.getIdToken(true);
      await submitDeviceVerificationWithToken(idToken);
    } catch (err: any) {
      const code = err?.code || '';
      const rawMsg = String(err?.message || '');
      if (code === 'auth/unauthorized-domain' || rawMsg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        const projectLabel = firebaseProjectId || 'ama-babycare';
        setUnauthorizedDomainHost(host);
        setAuthError(
          `Domain "${host}" is not authorized in Firebase Console (${projectLabel} -> Authentication -> Settings -> Authorized domains). Verify with your Super Admin email & Firebase password above instead.`
        );
      } else {
        setAuthError(rawMsg || 'Google verification failed.');
      }
    } finally {
      setIsVerifyingDevice(false);
    }
  };

  const handleVerifyLockedDeviceExistingSession = async () => {
    if (!auth.currentUser || auth.currentUser.isAnonymous) {
      setAuthError('No active Super Admin session detected yet. Sign in above to verify this device.');
      return;
    }
    setIsVerifyingDevice(true);
    setAuthError('');
    try {
      await auth.currentUser.reload().catch(() => {});
      if (!auth.currentUser.emailVerified) {
        setAuthError('Email is still unverified. Click the verification link sent to your inbox, then check again.');
        return;
      }
      const idToken = await auth.currentUser.getIdToken(true);
      await submitDeviceVerificationWithToken(idToken);
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to verify existing session.');
    } finally {
      setIsVerifyingDevice(false);
    }
  };

  const handleSendLockedDeviceResetEmail = async () => {
    const targetEmail = verifyEmail.trim();
    if (!targetEmail) {
      setAuthError('Enter your Super Admin email first.');
      return;
    }
    setIsVerifyingDevice(true);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      setUnlockNotice(`Verification/reset email sent to ${targetEmail}. After updating your Firebase password, enter it above to unlock this device.`);
      setAuthError('');
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to send password reset email.');
    } finally {
      setIsVerifyingDevice(false);
    }
  };

  const exchangeAndActivateSuperAdmin = async (idToken: string) => {
    const adminStatus = await fetchSuperAdminStatus(idToken);
    setFirebaseAccountMatchesAdmin(adminStatus.isSuperAdmin);
    if (!adminStatus.isSuperAdmin) return adminStatus;
    if (adminStatus.isVerifiedFirebaseSuperAdmin && onSetSuperAdminToken) {
      try {
        const sessionRes = await fetch('/api/admin/firebase-session', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'X-Admin-Device-Id': getAdminDeviceId(),
          },
        });
        const sessionData = await sessionRes.json().catch(() => ({}));
        if (sessionRes.ok && typeof sessionData?.token === 'string') {
          onSetSuperAdminToken(sessionData.token);
        }
      } catch {
        // Keep existing session token if offline
      }
    }
    setLocalVerifiedFirebase(adminStatus.isVerifiedFirebaseSuperAdmin);
    setNeedsFirstRunSetup(Boolean(adminStatus.needsFirstRunSetup));
    setIsManuallyLocked(false);
    return adminStatus;
  };

  const handleConnectFirebaseWithGoogle = async () => {
    setIsConnectingFirebase(true);
    setAuthError('');
    setUnauthorizedDomainHost('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken(true);
      const adminStatus = await exchangeAndActivateSuperAdmin(idToken);
      if (adminStatus.isSuperAdmin) {
        setShowFirebaseEmailConnect(false);
        if (onRefreshAdminStatus) {
          await onRefreshAdminStatus();
        }
        notify('success', 'Verified Super Admin account session active.');
      } else {
        const msg = `Signed in as ${cred.user.email || 'this account'}, which is not an authorized Super Admin account.`;
        setAuthError(msg);
        notify('error', msg);
      }
    } catch (err: any) {
      const code = err?.code || '';
      const rawMsg = String(err?.message || '');
      if (code === 'auth/unauthorized-domain' || rawMsg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        const projectLabel = firebaseProjectId || 'ama-babycare';
        setUnauthorizedDomainHost(host);
        setShowFirebaseEmailConnect(true);
        const msg = host
          ? `Domain "${host}" is not in Authorized Domains for Firebase project "${projectLabel}". Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains, or connect with your Firebase email password below.`
          : `This domain is not authorized in Firebase Console (${projectLabel} -> Authentication -> Settings -> Authorized domains).`;
        setAuthError(msg);
        notify('error', msg);
      } else {
        const msg = rawMsg || 'Google Sign-In failed.';
        setAuthError(msg);
        notify('error', msg);
      }
    } finally {
      setIsConnectingFirebase(false);
    }
  };

  const handleConnectFirebaseWithEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = firebaseConnectEmail.trim();
    if (!targetEmail || !firebaseConnectPassword) {
      notify('error', 'Enter both your verified Super Admin email and Firebase password.');
      return;
    }
    setIsConnectingFirebase(true);
    setAuthError('');
    try {
      const cred = await signInWithEmailAndPassword(auth, targetEmail, firebaseConnectPassword);
      await cred.user.reload().catch(() => {});
      const idToken = await cred.user.getIdToken(true);
      const adminStatus = await exchangeAndActivateSuperAdmin(idToken);
      if (adminStatus.isSuperAdmin) {
        setFirebaseConnectPassword('');
        if (adminStatus.isVerifiedFirebaseSuperAdmin) {
          setUnauthorizedDomainHost('');
          setShowFirebaseEmailConnect(false);
          notify('success', 'Verified Super Admin Firebase session active. Live moderation deletes enabled.');
        } else {
          notify('error', 'Signed in to Firebase, but this email still needs verification. Click Send Verification Email above.');
        }
        if (onRefreshAdminStatus) {
          await onRefreshAdminStatus();
        }
      } else {
        const msg = `Signed in as ${cred.user.email || targetEmail}, which is not an authorized Super Admin account.`;
        setAuthError(msg);
        notify('error', msg);
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        notify('error', 'Incorrect Firebase email password (this may differ from your Studio password). Click "Reset Firebase Password" or add your domain in Firebase Console for Google Sign-In.');
      } else if (code === 'auth/operation-not-allowed') {
        notify('error', `Email/Password sign-in is disabled in Firebase Console (${firebaseProjectId || 'ama-babycare'}). Enable Email/Password or add "${typeof window !== 'undefined' ? window.location.hostname : ''}" to Authorized domains.`);
      } else {
        notify('error', err?.message || 'Unable to connect Firebase account.');
      }
    } finally {
      setIsConnectingFirebase(false);
    }
  };

  const handleSendFirebasePasswordReset = async () => {
    const targetEmail = firebaseConnectEmail.trim();
    if (!targetEmail) {
      notify('error', 'Enter your Super Admin email first.');
      return;
    }
    setIsConnectingFirebase(true);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      notify('success', `Password reset link sent to ${targetEmail}. Set a Firebase password there to sign in on any domain.`);
    } catch (err: any) {
      notify('error', err?.message || 'Could not send Firebase password reset email.');
    } finally {
      setIsConnectingFirebase(false);
    }
  };

  const verifyCurrentFirebaseSession = useCallback(
    async (silent = false) => {
      if (!auth.currentUser || auth.currentUser.isAnonymous) {
        setFirebaseAccountMatchesAdmin(null);
        return;
      }
      if (!silent) setIsConnectingFirebase(true);
      try {
        await auth.currentUser.reload().catch(() => {});
        const idToken = await auth.currentUser.getIdToken(true).catch(() => null);
        if (!idToken) return;
        const adminStatus = await fetchSuperAdminStatus(idToken);
        setFirebaseAccountMatchesAdmin(adminStatus.isSuperAdmin);
        if (adminStatus.isSuperAdmin && adminStatus.isVerifiedFirebaseSuperAdmin) {
          setLocalVerifiedFirebase(true);
          if (onRefreshAdminStatus) {
            await onRefreshAdminStatus();
          }
          if (!silent) {
            notify('success', 'Super Admin email verified! Live moderation deletes are now active.');
          }
        } else if (!silent) {
          if (!adminStatus.isSuperAdmin) {
            notify(
              'error',
              `Currently signed in as ${auth.currentUser.email || 'a standard user'}. Please sign in with Google using your authorized Super Admin account.`
            );
          } else {
            notify(
              'error',
              'Firebase still reports this email as unverified. Click the verification link in your inbox, then press Refresh.'
            );
          }
        }
      } catch (err: any) {
        if (!silent) {
          notify('error', err?.message || 'Unable to check verification status right now.');
        }
      } finally {
        if (!silent) setIsConnectingFirebase(false);
      }
    },
    [notify, onRefreshAdminStatus]
  );

  useEffect(() => {
    if (!isUnlocked || isVerifiedFirebaseSession) return;
    void verifyCurrentFirebaseSession(true);
  }, [isUnlocked, isVerifiedFirebaseSession, currentUser?.uid, verifyCurrentFirebaseSession]);

  const handleSendAdminVerificationEmail = async () => {
    if (!auth.currentUser) return;
    setIsConnectingFirebase(true);
    try {
      await auth.currentUser.reload().catch(() => {});
      if (auth.currentUser.emailVerified) {
        await verifyCurrentFirebaseSession(false);
        return;
      }
      await sendEmailVerification(auth.currentUser);
      notify('success', 'Verification link sent to your email. Click the link and press Refresh, or use Google Sign-In.');
    } catch (err: any) {
      notify('error', err?.message || 'Unable to send verification email right now.');
    } finally {
      setIsConnectingFirebase(false);
    }
  };

  const handleLockStudio = async () => {
    const token = await getEffectiveToken();
    if (token) {
      void fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    if (onSetSuperAdminToken) {
      onSetSuperAdminToken(null);
    }
    setIsManuallyLocked(true);
    notify('success', 'Studio locked.');
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeMsg(null);
    if (newPassword.length < 6) {
      setPasswordChangeMsg({ type: 'error', text: 'Password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordChangeMsg({ type: 'error', text: 'Passwords do not match.' });
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await adminFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({ password: newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPasswordChangeMsg({ type: 'error', text: data.error || 'Failed to change password.' });
        return;
      }

      if (auth.currentUser) {
        const fbStatus = await fetchSuperAdminStatus(await auth.currentUser.getIdToken()).catch(() => null);
        if (fbStatus?.isSuperAdmin) {
          try {
            await updatePassword(auth.currentUser, newPassword);
          } catch {
            // Portal password updated even if Firebase requires recent login
          }
        }
      }

      setPasswordChangeMsg({ type: 'success', text: 'Password updated successfully.' });
      setTimeout(() => {
        setIsChangePasswordOpen(false);
        setNewPassword('');
        setConfirmNewPassword('');
        setPasswordChangeMsg(null);
      }, 1400);
    } catch {
      setPasswordChangeMsg({ type: 'error', text: 'Server error while updating password.' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleResolveDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId || !selectedOrder) return;
    setIsResolvingDispute(true);
    try {
      const res = await adminFetch(`/api/admin/disputes/${selectedOrderId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          action: resolutionAction,
          disputeNotes: resolutionNotes,
          banFraudUserId: banFraudUserId || undefined,
          orderSnapshot: selectedOrder,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', data.error || 'Failed to apply dispute resolution.');
        return;
      }

      if (data.order && auth.currentUser && !auth.currentUser.isAnonymous) {
        try {
          const orderPatch: Record<string, any> = {
            status: data.order.status,
            updatedAt: data.order.updatedAt || new Date().toISOString(),
          };
          if (data.order.completedAt) orderPatch.completedAt = data.order.completedAt;
          if (typeof data.order.disputeNotes === 'string') orderPatch.disputeNotes = data.order.disputeNotes;
          if (typeof data.order.sellerSuspended === 'boolean') orderPatch.sellerSuspended = data.order.sellerSuspended;
          if (typeof data.order.isProviderFrozen === 'boolean') orderPatch.isProviderFrozen = data.order.isProviderFrozen;
          if (typeof data.order.isConsumerStrikeApplied === 'boolean') {
            orderPatch.isConsumerStrikeApplied = data.order.isConsumerStrikeApplied;
          }
          if (typeof data.order.providerProtectionAwarded === 'boolean') {
            orderPatch.providerProtectionAwarded = data.order.providerProtectionAwarded;
          }
          await updateDoc(doc(db, 'marketplace_orders', selectedOrderId), orderPatch);
        } catch (err) {
          console.warn('Order dispute sync warning:', err);
        }

        if (resolutionAction === 'freeze_provider' && selectedOrder.sellerId) {
          const sellerRec = members.find((m) => m.id === selectedOrder.sellerId);
          updateDoc(doc(db, 'community_members', selectedOrder.sellerId), {
            isAccountFrozen: true,
            disputeStrikes: (sellerRec?.disputeStrikes || 0) + 1,
            lastActiveAt: new Date().toISOString(),
          }).catch(() => {});
        } else if (resolutionAction === 'award_provider_protection' && selectedOrder.sellerId) {
          updateDoc(doc(db, 'community_members', selectedOrder.sellerId), {
            isAccountFrozen: false,
            hasProviderProtectionBadge: true,
            lastActiveAt: new Date().toISOString(),
          }).catch(() => {});
        } else if (resolutionAction === 'strike_consumer' && selectedOrder.buyerId) {
          const buyerRec = members.find((m) => m.id === selectedOrder.buyerId);
          const nextStrikes = (buyerRec?.disputeStrikes || 0) + 1;
          updateDoc(doc(db, 'community_members', selectedOrder.buyerId), {
            disputeStrikes: nextStrikes,
            ...(nextStrikes >= 3 ? { isAccountFrozen: true } : {}),
            lastActiveAt: new Date().toISOString(),
          }).catch(() => {});
        }

        if (banFraudUserId && Array.isArray(data.bans) && data.bans.length > 0) {
          const latestBan = data.bans[0];
          if (latestBan?.id) {
            setDoc(doc(db, 'marketplace_bans', latestBan.id), latestBan).catch(() => {});
          }
          updateDoc(doc(db, 'community_members', banFraudUserId), {
            isAccountFrozen: true,
            lastActiveAt: new Date().toISOString(),
          }).catch(() => {});
        }
      }

      notify('success', `Dispute resolution applied (${resolutionAction.replaceAll('_', ' ')}).`);
      if (Array.isArray(data.orders)) {
        setExpressData((prev) => ({ ...prev, orders: data.orders }));
      }
      if (Array.isArray(data.bans)) {
        setExpressData((prev) => ({ ...prev, bans: data.bans }));
      }
      setResolutionNotes('');
      setBanFraudUserId('');
    } catch {
      notify('error', 'Server error resolving dispute.');
    } finally {
      setIsResolvingDispute(false);
    }
  };

  // Shared deletion helper that deletes cleanly in BOTH Firestore and Express, and verifies permissions
  const deleteDualRecord = async (opts: {
    subcol: string;
    docId: string;
    expressUrl: string;
    stateKeyExpress: keyof typeof expressData;
    stateKeyFirestore?: keyof typeof firestoreData;
    successMessage: string;
    errorMessage: string;
  }) => {
    const isFsTracked = firestoreDocIdsRef.current.has(`${opts.subcol}:${opts.docId}`);
    let fsSuccess = false;
    let fsPermDenied = false;

    if (auth.currentUser && !auth.currentUser.isAnonymous) {
      try {
        await deleteDoc(doc(db, opts.subcol, opts.docId));
        fsSuccess = true;
      } catch (err: any) {
        const msg = err?.message || String(err || '');
        if (msg.toLowerCase().includes('permission') || err?.code === 'permission-denied') {
          fsPermDenied = true;
        }
        console.warn(`Delete warning (${opts.subcol}/${opts.docId}):`, err);
      }
    } else if (isFsTracked) {
      fsPermDenied = true;
    }

    let expressOk = false;
    try {
      const res = await adminFetch(opts.expressUrl, { method: 'DELETE' });
      expressOk = res.ok;
    } catch {
      expressOk = false;
    }

    if (isFsTracked && !fsSuccess) {
      notify(
        'error',
        fsPermDenied
          ? 'Sign in with your verified Super Admin Google account above to delete live database records.'
          : opts.errorMessage
      );
      return false;
    }

    if (expressOk || fsSuccess) {
      setDeletedItemIds((prev) => ({ ...prev, [opts.docId]: true }));
      setExpressData((prev) => ({
        ...prev,
        [opts.stateKeyExpress]: (prev[opts.stateKeyExpress] as any[]).filter((item) => item.id !== opts.docId),
      }));
      if (opts.stateKeyFirestore) {
        const fsKey = opts.stateKeyFirestore;
        setFirestoreData((prev) => ({
          ...prev,
          [fsKey]: (prev[fsKey] as any[]).filter((item) => item.id !== opts.docId),
        }));
      }
      setInspectTarget(null);
      notify('success', opts.successMessage);
      return true;
    }

    notify('error', opts.errorMessage);
    return false;
  };

  const requestConfirm = (action: PendingConfirmAction) => {
    setPendingConfirm(action);
  };

  const executeConfirm = async () => {
    if (!pendingConfirm) return;
    setIsConfirmBusy(true);
    try {
      await pendingConfirm.run();
    } finally {
      setIsConfirmBusy(false);
      setPendingConfirm(null);
    }
  };

  const handleToggleFreezeMember = async (memberId: string, currentFrozen: boolean) => {
    const nextFrozen = !currentFrozen;
    const now = new Date().toISOString();
    let fsSuccess = false;
    if (auth.currentUser && !auth.currentUser.isAnonymous) {
      try {
        await updateDoc(doc(db, 'community_members', memberId), {
          isAccountFrozen: nextFrozen,
          lastActiveAt: now,
        });
        fsSuccess = true;
      } catch (err) {
        console.warn('Member freeze warning:', err);
      }
    }

    try {
      const res = await adminFetch(`/api/admin/community/members/${encodeURIComponent(memberId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAccountFrozen: nextFrozen }),
      });
      if (res.ok || fsSuccess) {
        notify('success', `Member account ${nextFrozen ? 'frozen' : 'unfrozen'}.`);
        setExpressData((prev) => ({
          ...prev,
          members: prev.members.map((m) => (m.id === memberId ? { ...m, isAccountFrozen: nextFrozen } : m)),
        }));
        setFirestoreData((prev) => ({
          ...prev,
          members: prev.members.map((m) => (m.id === memberId ? { ...m, isAccountFrozen: nextFrozen } : m)),
        }));
        setInspectTarget((prev) =>
          prev?.kind === 'member' && prev.item.id === memberId
            ? { kind: 'member', item: { ...prev.item, isAccountFrozen: nextFrozen } }
            : prev
        );
      } else {
        const data = await res.json().catch(() => ({}));
        notify('error', data.error || 'Failed to update member status.');
      }
    } catch {
      if (fsSuccess) {
        notify('success', `Member account ${nextFrozen ? 'frozen' : 'unfrozen'}.`);
      } else {
        notify('error', 'Failed to update member status.');
      }
    }
  };

  const handleToggleKycMember = async (memberId: string, currentVerified: boolean) => {
    const nextVerified = !currentVerified;
    const now = new Date().toISOString();
    let fsSuccess = false;
    if (auth.currentUser && !auth.currentUser.isAnonymous && isVerifiedFirebaseSession) {
      try {
        await updateDoc(doc(db, 'community_members', memberId), {
          isKycVerified: nextVerified,
          lastActiveAt: now,
        });
        fsSuccess = true;
      } catch (err) {
        console.warn('Member KYC sync warning:', err);
      }
    }

    try {
      const res = await adminFetch(`/api/admin/community/members/${encodeURIComponent(memberId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isKycVerified: nextVerified }),
      });
      if (res.ok || fsSuccess) {
        notify('success', nextVerified ? 'Member profile KYC verified.' : 'Member KYC verification revoked.');
        setExpressData((prev) => ({
          ...prev,
          members: prev.members.map((m) => (m.id === memberId ? { ...m, isKycVerified: nextVerified } : m)),
        }));
        setFirestoreData((prev) => ({
          ...prev,
          members: prev.members.map((m) => (m.id === memberId ? { ...m, isKycVerified: nextVerified } : m)),
        }));
        setInspectTarget((prev) =>
          prev?.kind === 'member' && prev.item.id === memberId
            ? { kind: 'member', item: { ...prev.item, isKycVerified: nextVerified } }
            : prev
        );
      } else {
        const data = await res.json().catch(() => ({}));
        notify('error', data.error || 'Failed to update KYC verification status.');
      }
    } catch {
      if (fsSuccess) {
        notify('success', nextVerified ? 'Member profile KYC verified.' : 'Member KYC verification revoked.');
      } else {
        notify('error', 'Failed to update KYC verification status.');
      }
    }
  };

  const handleUpdateContactMessageStatus = async (
    msg: AdminContactMessageRow,
    status: 'open' | 'in_progress' | 'resolved'
  ) => {
    const now = new Date().toISOString();
    let fsSuccess = false;
    if (auth.currentUser && !auth.currentUser.isAnonymous && isVerifiedFirebaseSession) {
      try {
        await updateDoc(doc(db, 'contact_messages', msg.id), {
          status,
          updatedAt: now,
        });
        fsSuccess = true;
      } catch (err) {
        console.warn('Contact message status sync warning:', err);
      }
    }
    try {
      const res = await adminFetch(`/api/admin/contact-messages/${encodeURIComponent(msg.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (res.ok || fsSuccess) {
        const patchList = (list: AdminContactMessageRow[]) =>
          list.map((m) => (m.id === msg.id ? { ...m, status, updatedAt: now } : m));
        setExpressData((prev) => ({ ...prev, contactMessages: patchList(prev.contactMessages) }));
        setFirestoreData((prev) => ({ ...prev, contactMessages: patchList(prev.contactMessages) }));
        notify('success', `Inquiry marked as ${status.replace('_', ' ')}.`);
      } else {
        notify('error', 'Unable to update inquiry status.');
      }
    } catch {
      if (fsSuccess) {
        notify('success', `Inquiry marked as ${status.replace('_', ' ')}.`);
      } else {
        notify('error', 'Unable to update inquiry status.');
      }
    }
  };

  const handleDeleteContactMessage = (msg: AdminContactMessageRow) => {
    requestConfirm({
      title: 'Delete Support Inquiry',
      message: `Permanently delete the message from ${msg.name} (${msg.email})?`,
      confirmLabel: 'Delete Inquiry',
      tone: 'danger',
      run: async () => {
        await deleteDualRecord({
          subcol: 'contact_messages',
          docId: msg.id,
          expressUrl: `/api/admin/contact-messages/${encodeURIComponent(msg.id)}`,
          stateKeyExpress: 'contactMessages',
          stateKeyFirestore: 'contactMessages',
          successMessage: 'Support inquiry deleted.',
          errorMessage: 'Failed to delete support inquiry.',
        });
      },
    });
  };

  const handleMarkAlertRead = async (alertId: string) => {
    try {
      const res = await adminFetch(`/api/admin/alerts/${encodeURIComponent(alertId)}/read`, {
        method: 'PATCH',
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        setExpressData((prev) => ({
          ...prev,
          alerts: Array.isArray(data?.alerts)
            ? data.alerts
            : prev.alerts.map((a) => (a.id === alertId ? { ...a, read: true } : a)),
        }));
      }
    } catch {
      notify('error', 'Unable to update alert status.');
    }
  };

  const handleClearAlerts = async () => {
    try {
      const res = await adminFetch('/api/admin/alerts', { method: 'DELETE' });
      if (res.ok) {
        setExpressData((prev) => ({ ...prev, alerts: [] }));
        notify('success', 'Built-in alerts cleared.');
      }
    } catch {
      notify('error', 'Unable to clear alerts.');
    }
  };

  const handleDeletePost = (post: AdminPostRow) => {
    requestConfirm({
      title: 'Delete Community Post',
      message: `Permanently remove "${post.title}" by ${post.authorName} and all its replies?`,
      confirmLabel: 'Delete Post',
      tone: 'danger',
      run: async () => {
        await deleteDualRecord({
          subcol: 'community_posts',
          docId: post.id,
          expressUrl: `/api/admin/community/posts/${encodeURIComponent(post.id)}`,
          stateKeyExpress: 'posts',
          stateKeyFirestore: 'posts',
          successMessage: 'Community post deleted.',
          errorMessage: 'Failed to delete community post.',
        });
      },
    });
  };

  const handleDeleteReply = (post: AdminPostRow, reply: AdminPostReply) => {
    requestConfirm({
      title: 'Delete Reply',
      message: `Remove ${reply.authorName}'s reply from "${post.title}"?`,
      confirmLabel: 'Delete Reply',
      tone: 'danger',
      run: async () => {
        const nextReplies = (post.replies || []).filter((r) => r.id !== reply.id);
        const now = new Date().toISOString();
        let fsSuccess = false;
        if (auth.currentUser && !auth.currentUser.isAnonymous) {
          try {
            await updateDoc(doc(db, 'community_posts', post.id), {
              replies: nextReplies,
              updatedAt: now,
            });
            fsSuccess = true;
          } catch (err) {
            console.warn('Reply update warning:', err);
          }
        }
        const res = await adminFetch(
          `/api/admin/community/posts/${encodeURIComponent(post.id)}/replies/${encodeURIComponent(reply.id)}`,
          { method: 'DELETE' }
        ).catch(() => null);
        if (res?.ok || fsSuccess) {
          const updateFn = (list: AdminPostRow[]) =>
            list.map((p) => (p.id === post.id ? { ...p, replies: nextReplies, updatedAt: now } : p));
          setExpressData((prev) => ({ ...prev, posts: updateFn(prev.posts) }));
          setFirestoreData((prev) => ({ ...prev, posts: updateFn(prev.posts) }));
          setInspectTarget((prev) =>
            prev?.kind === 'post' && prev.item.id === post.id
              ? { kind: 'post', item: { ...prev.item, replies: nextReplies } }
              : prev
          );
          notify('success', 'Reply deleted.');
        } else {
          notify('error', 'Could not delete reply. Verify Super Admin sign-in.');
        }
      },
    });
  };

  const handleDeleteMessage = (msg: AdminMessageRow) => {
    requestConfirm({
      title: 'Delete Chat Message',
      message: `Remove message from ${msg.senderName}?`,
      confirmLabel: 'Delete Message',
      tone: 'danger',
      run: async () => {
        await deleteDualRecord({
          subcol: 'community_messages',
          docId: msg.id,
          expressUrl: `/api/admin/community/messages/${encodeURIComponent(msg.id)}`,
          stateKeyExpress: 'messages',
          stateKeyFirestore: 'messages',
          successMessage: 'Chat message deleted.',
          errorMessage: 'Failed to delete chat message.',
        });
      },
    });
  };

  const handleDeleteRoom = (room: AdminRoomRow) => {
    requestConfirm({
      title: 'Delete Chat Room',
      message: `Delete "${room.name}" and clear its room chat history?`,
      confirmLabel: 'Delete Room',
      tone: 'danger',
      run: async () => {
        const ok = await deleteDualRecord({
          subcol: 'community_rooms',
          docId: room.id,
          expressUrl: `/api/admin/community/rooms/${encodeURIComponent(room.id)}`,
          stateKeyExpress: 'rooms',
          stateKeyFirestore: 'rooms',
          successMessage: 'Chat room deleted.',
          errorMessage: 'Failed to delete chat room.',
        });
        if (ok) {
          setExpressData((prev) => ({ ...prev, messages: prev.messages.filter((m) => m.roomId !== room.id) }));
        }
      },
    });
  };

  const handleDeleteProvider = (prov: AdminListingRow) => {
    requestConfirm({
      title: 'Remove Marketplace Listing',
      message: `Remove "${prov.title}" listed by ${prov.name || 'Provider'}?`,
      confirmLabel: 'Remove Listing',
      tone: 'danger',
      run: async () => {
        await deleteDualRecord({
          subcol: 'marketplace_providers',
          docId: prov.id,
          expressUrl: `/api/admin/marketplace/providers/${encodeURIComponent(prov.id)}`,
          stateKeyExpress: 'providers',
          stateKeyFirestore: 'providers',
          successMessage: 'Marketplace listing removed.',
          errorMessage: 'Failed to remove marketplace listing.',
        });
      },
    });
  };

  const handleDeleteRequest = (reqItem: AdminListingRow) => {
    requestConfirm({
      title: 'Remove Family Need Request',
      message: `Remove "${reqItem.title}" posted by ${reqItem.familyName || 'Family'}?`,
      confirmLabel: 'Remove Request',
      tone: 'danger',
      run: async () => {
        await deleteDualRecord({
          subcol: 'marketplace_requests',
          docId: reqItem.id,
          expressUrl: `/api/admin/marketplace/requests/${encodeURIComponent(reqItem.id)}`,
          stateKeyExpress: 'requests',
          stateKeyFirestore: 'requests',
          successMessage: 'Family request removed.',
          errorMessage: 'Failed to remove family request.',
        });
      },
    });
  };

  const handleDeleteGift = (gift: AdminGiftRow) => {
    requestConfirm({
      title: 'Remove Free Gift Listing',
      message: `Remove gift "${gift.title}" by ${gift.giverName}?`,
      confirmLabel: 'Remove Gift',
      tone: 'danger',
      run: async () => {
        await deleteDualRecord({
          subcol: 'marketplace_gifts',
          docId: gift.id,
          expressUrl: `/api/admin/marketplace/gifts/${encodeURIComponent(gift.id)}`,
          stateKeyExpress: 'gifts',
          stateKeyFirestore: 'gifts',
          successMessage: 'Gift listing removed.',
          errorMessage: 'Failed to remove gift listing.',
        });
      },
    });
  };

  const handleDeleteBabyName = (entry: AdminBabyNameRow) => {
    requestConfirm({
      title: 'Remove Baby Name Entry',
      message: `Remove "${entry.name}" (${entry.origin}) from the Baby Name Directory?`,
      confirmLabel: 'Remove Name',
      tone: 'danger',
      run: async () => {
        await deleteDualRecord({
          subcol: 'baby_names',
          docId: entry.id,
          expressUrl: `/api/admin/baby-names/${encodeURIComponent(entry.id)}`,
          stateKeyExpress: 'babyNames',
          stateKeyFirestore: 'babyNames',
          successMessage: 'Baby name entry removed from directory.',
          errorMessage: 'Failed to remove baby name entry.',
        });
      },
    });
  };

  const handleDeleteSpecialist = (spec: AdminSpecialistRow) => {
    requestConfirm({
      title: 'Remove Directory Specialist',
      message: `Remove "${spec.name}" (${spec.specialty}) from the Local Specialists Directory?`,
      confirmLabel: 'Remove Specialist',
      tone: 'danger',
      run: async () => {
        const res = await adminFetch(`/api/admin/directories/specialists/${encodeURIComponent(spec.id)}`, {
          method: 'DELETE',
        }).catch(() => null);
        if (res?.ok) {
          setDeletedItemIds((prev) => ({ ...prev, [spec.id]: true }));
          setExpressData((prev) => ({
            ...prev,
            specialists: prev.specialists.filter((s) => s.id !== spec.id),
          }));
          setInspectTarget(null);
          notify('success', 'Specialist removed from directory.');
        } else {
          notify('error', 'Failed to remove specialist.');
        }
      },
    });
  };

  const handleRemoveBan = (ban: AdminBanRow) => {
    requestConfirm({
      title: 'Lift User Restriction',
      message: `Lift the marketplace restriction for ${ban.targetUserName || ban.targetUserId}?`,
      confirmLabel: 'Lift Ban',
      tone: 'primary',
      run: async () => {
        await deleteDualRecord({
          subcol: 'marketplace_bans',
          docId: ban.id,
          expressUrl: `/api/admin/marketplace/bans/${encodeURIComponent(ban.id)}`,
          stateKeyExpress: 'bans',
          stateKeyFirestore: 'bans',
          successMessage: 'Restriction lifted.',
          errorMessage: 'Failed to lift restriction.',
        });
      },
    });
  };

  // Risk-sorted lists for seamless AI-first, human-review moderation
  const flaggedCount = useMemo(() => {
    return allTriageItems.filter((item) => {
      const v = getVerdict(item.id, item.kind, item.title, item.text);
      return !v.humanReviewed && (v.riskLevel === 'high' || v.riskLevel === 'medium');
    }).length;
  }, [allTriageItems, getVerdict]);

  const activeDisputesCount = useMemo(
    () => orders.filter((o) => o.status === 'delivery_disputed' || o.status === 'denied').length,
    [orders]
  );

  const totalDirectoryAndCommunityCount =
    posts.length + rooms.length + messages.length + providers.length + requests.length + babyNames.length + specialists.length;

  // Priority items for Analytics overview clickable queue
  const priorityQueueItems = useMemo(() => {
    const flagged: Array<{
      id: string;
      label: string;
      title: string;
      subTab: ModerationSubTab;
      verdict: TriageVerdict;
      target: InspectionTarget;
    }> = [];

    for (const p of posts) {
      const v = getVerdict(p.id, 'post', p.title, p.content);
      if (!v.humanReviewed && (v.riskLevel === 'high' || v.riskLevel === 'medium')) {
        flagged.push({ id: p.id, label: 'Community Post', title: p.title, subTab: 'posts', verdict: v, target: { kind: 'post', item: p } });
      }
    }
    for (const m of messages) {
      const v = getVerdict(m.id, 'chat', m.senderName, m.content);
      if (!v.humanReviewed && (v.riskLevel === 'high' || v.riskLevel === 'medium')) {
        flagged.push({ id: m.id, label: 'Live Chat', title: `${m.senderName}: ${m.content.slice(0, 56)}`, subTab: 'chat', verdict: v, target: { kind: 'message', item: m } });
      }
    }
    for (const pr of providers) {
      const v = getVerdict(pr.id, 'listing', pr.title, pr.bio || '');
      if (!v.humanReviewed && (v.riskLevel === 'high' || v.riskLevel === 'medium')) {
        flagged.push({ id: pr.id, label: 'Directory Listing', title: pr.title, subTab: 'directories', verdict: v, target: { kind: 'provider', item: pr } });
      }
    }
    return flagged.sort((a, b) => b.verdict.riskScore - a.verdict.riskScore).slice(0, 6);
  }, [posts, messages, providers, getVerdict]);

  // LOCKED STATE
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl shadow-xl border border-white/90 p-7 sm:p-8 text-left relative">
          <div className="flex items-center justify-between mb-6">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Ama Baby Admin</span>
            </span>
            <button
              type="button"
              onClick={onBack}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 bg-white/80 hover:bg-white px-3 py-1.5 rounded-xl border border-white cursor-pointer inline-flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-serif font-black text-slate-900">
              {isDeviceLocked
                ? 'Device Locked Out'
                : needsFirstRunSetup
                  ? 'Set Initial Admin Password'
                  : 'Super Admin Studio'}
            </h2>
            {isDeviceLocked ? (
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                For security, this device is locked after 3 incorrect Super Admin password attempts. Verify your Super Admin identity before trying again.
              </p>
            ) : needsFirstRunSetup ? (
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Verified Super Admin session confirmed. Choose a strong password (8+ characters) for optional password unlock.
              </p>
            ) : failedAttempts > 0 ? (
              <p className="text-xs text-amber-700 font-semibold mt-1.5">
                {remainingAttempts} {remainingAttempts === 1 ? 'attempt' : 'attempts'} remaining before this device is locked.
              </p>
            ) : null}
          </div>

          {unlockNotice && (
            <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{unlockNotice}</span>
            </div>
          )}

          {authError && (
            <div className="mb-4 p-3.5 rounded-2xl bg-white border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
              <span>{authError}</span>
            </div>
          )}

          {isDeviceLocked ? (
            <div className="space-y-4">
              <form onSubmit={handleVerifyLockedDeviceWithEmail} className="space-y-3">
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={verifyEmail}
                    onChange={(e) => setVerifyEmail(e.target.value)}
                    placeholder="Verified Super Admin Email"
                    className="w-full border border-white rounded-2xl pl-10 pr-4 py-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary shadow-xs"
                  />
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={verifyPassword}
                    onChange={(e) => setVerifyPassword(e.target.value)}
                    placeholder="Super Admin Account Password"
                    className="w-full border border-white rounded-2xl pl-10 pr-4 py-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary shadow-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isVerifyingDevice}
                  className="w-full py-3.5 rounded-2xl font-bold text-xs uppercase tracking-widest text-white bg-primary hover:bg-primary/90 shadow-md border-none cursor-pointer transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isVerifyingDevice ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>{isVerifyingDevice ? 'Verifying...' : 'Verify & Unlock Device'}</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                <button
                  type="button"
                  disabled={isVerifyingDevice}
                  onClick={handleVerifyLockedDeviceWithGoogle}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white text-slate-800 border border-white hover:border-primary cursor-pointer disabled:opacity-50 shadow-2xs"
                >
                  Verify with Google
                </button>
                <button
                  type="button"
                  disabled={isVerifyingDevice}
                  onClick={handleVerifyLockedDeviceExistingSession}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white text-slate-800 border border-white hover:border-primary cursor-pointer disabled:opacity-50 shadow-2xs inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-primary" />
                  <span>Check Session</span>
                </button>
                <button
                  type="button"
                  disabled={isVerifyingDevice}
                  onClick={handleSendLockedDeviceResetEmail}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-transparent text-slate-600 hover:text-slate-900 border-none cursor-pointer disabled:opacity-50"
                >
                  Send Reset Link
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAdminPasswordSubmit} className="space-y-4">
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={needsFirstRunSetup ? 8 : 4}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={needsFirstRunSetup ? 'Create Initial Password (min. 8 chars)' : 'Enter Super Admin Password'}
                  className="w-full border border-white rounded-2xl pl-10 pr-4 py-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary shadow-xs"
                />
              </div>

              {needsFirstRunSetup && (
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    placeholder="Confirm Initial Password"
                    className="w-full border border-white rounded-2xl pl-10 pr-4 py-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary shadow-xs"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isAuthBusy}
                className="w-full py-3.5 rounded-2xl font-bold text-xs uppercase tracking-widest text-white bg-primary hover:bg-primary/90 shadow-md border-none cursor-pointer transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isAuthBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                <span>
                  {isAuthBusy
                    ? needsFirstRunSetup
                      ? 'Saving...'
                      : 'Verifying...'
                    : needsFirstRunSetup
                    ? 'Initialize & Unlock'
                    : 'Unlock Studio'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // UNLOCKED STATE
  return (
    <div className="min-h-screen bg-background pb-20 text-left">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-white shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-2xl bg-card/70 hover:bg-card flex items-center justify-center text-slate-700 border border-white cursor-pointer transition-colors"
              title="Return to App"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-serif font-black text-slate-900 leading-tight">
                Ama Baby Care Studio
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsChangePasswordOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border-none cursor-pointer transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Change Password</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateApp('home')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-800 bg-card/80 hover:bg-card border border-white cursor-pointer transition-colors shadow-2xs"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-primary" />
              <span>Open App</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateApp('landing')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-primary hover:bg-primary/90 border-none cursor-pointer transition-colors shadow-xs"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Live Pages</span>
            </button>

            <button
              type="button"
              onClick={handleLockStudio}
              className="p-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 border-none cursor-pointer transition-colors"
              title="Lock Studio"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Studio Sub-Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-2 border-t border-slate-100 py-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border-none cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'analytics'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-transparent text-slate-600 hover:bg-slate-100'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Overview &amp; Content</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('disputes')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border-none cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'disputes'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-transparent text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Gavel className="w-3.5 h-3.5" />
            <span>Dispute Resolution</span>
            {activeDisputesCount > 0 && (
              <span className={`tabular-nums font-black ${activeTab === 'disputes' ? 'text-white/90' : 'text-red-600'}`}>
                ({activeDisputesCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('moderation')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border-none cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'moderation'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-transparent text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Community &amp; Directories</span>
            {flaggedCount > 0 && (
              <span className={`tabular-nums font-black ${activeTab === 'moderation' ? 'text-white/90' : 'text-amber-700'}`}>
                ({flaggedCount} flagged)
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border-none cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'inbox'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-transparent text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Inbox &amp; Alerts</span>
            {openInboxCount + unreadAlertsCount > 0 && (
              <span className={`tabular-nums font-black ${activeTab === 'inbox' ? 'text-white/90' : 'text-primary'}`}>
                ({openInboxCount + unreadAlertsCount})
              </span>
            )}
          </button>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              disabled={isLoadingOverview}
              onClick={() => {
                void loadAdminOverview();
                void runAutomaticBatchTriage(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border-none cursor-pointer"
              title="Refresh queues and re-run safety sort"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingOverview || isScanningQueue ? 'animate-spin text-primary' : ''}`} />
              <span className="hidden sm:inline">{isScanningQueue ? 'Triaging...' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Global Status Toast */}
      {statusBanner && (
        <div
          className={`max-w-7xl mx-auto mt-4 px-4 sm:px-6 py-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 border shadow-xs ${
            statusBanner.type === 'success'
              ? 'bg-white text-emerald-800 border-emerald-200'
              : 'bg-white text-red-800 border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-slate-400 hover:text-slate-700 bg-transparent border-none cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {!isVerifiedFirebaseSession && (
          <div className="px-4 py-3 rounded-2xl bg-card border border-white space-y-3 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-bold text-slate-900">
                {!auth.currentUser
                  ? 'Connect verified Super Admin account for live deletes'
                  : firebaseAccountMatchesAdmin === false
                    ? `Signed in as ${auth.currentUser.email || 'another user'} — switch to Super Admin`
                    : 'Verify Super Admin email or sign in with Google'}
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {auth.currentUser && firebaseAccountMatchesAdmin !== false && !auth.currentUser.emailVerified && (
                  <button
                    type="button"
                    disabled={isConnectingFirebase}
                    onClick={handleSendAdminVerificationEmail}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-800 border border-white hover:border-primary cursor-pointer disabled:opacity-50 shadow-2xs"
                  >
                    Send Verification Email
                  </button>
                )}
                {auth.currentUser && firebaseAccountMatchesAdmin !== false && (
                  <button
                    type="button"
                    disabled={isConnectingFirebase}
                    onClick={() => void verifyCurrentFirebaseSession(false)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-800 border border-white hover:border-primary cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-primary" />
                    <span>I&apos;ve Verified — Refresh</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isConnectingFirebase}
                  onClick={() => setShowFirebaseEmailConnect((prev) => !prev)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-800 border border-white hover:border-primary cursor-pointer disabled:opacity-50 shadow-2xs"
                >
                  {showFirebaseEmailConnect ? 'Hide Email Login' : 'Use Email Password'}
                </button>
                <button
                  type="button"
                  disabled={isConnectingFirebase}
                  onClick={handleConnectFirebaseWithGoogle}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-primary hover:bg-primary/90 text-white border-none cursor-pointer disabled:opacity-50 shadow-xs"
                >
                  {isConnectingFirebase ? 'Connecting...' : 'Sign in with Google'}
                </button>
              </div>
            </div>

            {(unauthorizedDomainHost || showFirebaseEmailConnect) && (
              <div className="pt-2.5 border-t border-slate-200/70 space-y-2.5">
                {unauthorizedDomainHost && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold">
                        Google Sign-In blocked by Firebase Authorized Domains for <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-amber-200">{unauthorizedDomainHost}</code>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(unauthorizedDomainHost);
                          setCopiedDomainHost(true);
                          setTimeout(() => setCopiedDomainHost(false), 2500);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedDomainHost ? 'Copied Domain' : 'Copy Domain'}</span>
                      </button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-amber-900">
                      To enable Google Sign-In on this URL, open Firebase Console → Project <strong>{firebaseProjectId || 'ama-babycare'}</strong> → <strong>Authentication</strong> → <strong>Settings</strong> → <strong>Authorized domains</strong> and add <code className="font-mono">{unauthorizedDomainHost}</code>. Or sign in directly with your Firebase email password below:
                    </p>
                  </div>
                )}

                {showFirebaseEmailConnect && (
                  <form onSubmit={handleConnectFirebaseWithEmail} className="flex flex-wrap items-center gap-2">
                    <input
                      type="email"
                      required
                      value={firebaseConnectEmail}
                      onChange={(e) => setFirebaseConnectEmail(e.target.value)}
                      placeholder="Super Admin Email"
                      className="flex-1 min-w-[180px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-primary"
                    />
                    <input
                      type="password"
                      required
                      value={firebaseConnectPassword}
                      onChange={(e) => setFirebaseConnectPassword(e.target.value)}
                      placeholder="Firebase Account Password"
                      className="flex-1 min-w-[180px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-primary"
                    />
                    <button
                      type="submit"
                      disabled={isConnectingFirebase}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white border-none cursor-pointer disabled:opacity-50"
                    >
                      {isConnectingFirebase ? 'Connecting...' : 'Connect Firebase'}
                    </button>
                    <button
                      type="button"
                      disabled={isConnectingFirebase}
                      onClick={handleSendFirebasePasswordReset}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:border-primary cursor-pointer disabled:opacity-50"
                    >
                      Reset Firebase Password
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 1: OVERVIEW & CONTENT ================= */}
        {activeTab === 'analytics' && (
          <div className="space-y-6">
            {/* 4 Clickable KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => {
                  setOrderFilter('all');
                  setActiveTab('disputes');
                }}
                className="bg-card p-5 rounded-[32px] border border-white shadow-sm text-left cursor-pointer hover:shadow-md hover:border-primary/30 transition-all group flex flex-col justify-between"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-semibold text-slate-700">Marketplace Orders</span>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-primary transition-colors" />
                </div>
                <p className="text-3xl font-serif font-black text-slate-900 mt-2 tabular-nums">{orders.length}</p>
                <div className="flex items-center gap-1.5 mt-3 text-xs text-slate-700">
                  <Package className="w-3.5 h-3.5 text-primary" />
                  <span className="tabular-nums">{orders.filter((o) => o.status === 'completed').length} completed</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrderFilter('disputed');
                  setActiveTab('disputes');
                }}
                className="bg-card p-5 rounded-[32px] border border-white shadow-sm text-left cursor-pointer hover:shadow-md hover:border-red-300 transition-all group flex flex-col justify-between"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-semibold text-slate-700">Active Disputes</span>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-red-600 transition-colors" />
                </div>
                <p className="text-3xl font-serif font-black text-red-700 mt-2 tabular-nums">{activeDisputesCount}</p>
                <div className="flex items-center gap-1.5 mt-3 text-xs text-red-700">
                  <Gavel className="w-3.5 h-3.5" />
                  <span>Open dispute queue</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setModSubTab(flaggedCount > 0 ? 'posts' : 'directories');
                  setActiveTab('moderation');
                }}
                className="bg-card p-5 rounded-[32px] border border-white shadow-sm text-left cursor-pointer hover:shadow-md hover:border-primary/30 transition-all group flex flex-col justify-between"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-semibold text-slate-700">Community &amp; Directories</span>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-primary transition-colors" />
                </div>
                <p className="text-3xl font-serif font-black text-slate-900 mt-2 tabular-nums">
                  {totalDirectoryAndCommunityCount}
                </p>
                <div className="flex items-center gap-1.5 mt-3 text-xs text-slate-700">
                  <Users className="w-3.5 h-3.5 text-primary" />
                  <span className="tabular-nums">
                    {members.length} members · {flaggedCount} flagged
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateApp('blog')}
                className="bg-card p-5 rounded-[32px] border border-white shadow-sm text-left cursor-pointer hover:shadow-md hover:border-primary/30 transition-all group flex flex-col justify-between"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-semibold text-slate-700">Editorial &amp; Guides</span>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-primary transition-colors" />
                </div>
                <p className="text-3xl font-serif font-black text-slate-900 mt-2 tabular-nums">
                  {mergeBlogArticles(BLOG_ARTICLES, cmsArticles).length}
                </p>
                <div className="flex items-center gap-1.5 mt-3 text-xs text-slate-700">
                  <BookOpen className="w-3.5 h-3.5 text-primary" />
                  <span>Manage articles &amp; pages</span>
                </div>
              </button>
            </div>

            {/* Priority AI-Sorted Human Review Queue (Shown only when items need attention) */}
            {(priorityQueueItems.length > 0 || activeDisputesCount > 0) && (
              <div className="bg-card p-5 sm:p-6 rounded-[32px] border border-white shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-serif font-black text-slate-900">Priority Safety Review</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('moderation')}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-slate-800 hover:bg-white/90 border border-white cursor-pointer shadow-2xs"
                  >
                    Open Full Queue
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {priorityQueueItems.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        setActiveTab('moderation');
                        setModSubTab(entry.subTab);
                        setInspectTarget(entry.target);
                      }}
                      className="p-4 rounded-2xl bg-white border border-white hover:border-primary text-left cursor-pointer transition-all shadow-2xs flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[11px] font-bold">
                          <span className={entry.verdict.riskLevel === 'high' ? 'text-red-700' : 'text-amber-700'}>
                            {entry.verdict.riskLevel === 'high' ? 'High Risk' : 'Needs Review'}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">{entry.label}</span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 truncate">{entry.title}</p>
                        <p className="text-[11px] text-slate-600 line-clamp-1">{entry.verdict.reason}</p>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Direct In-Page Content Management — Every Card Fully Clickable */}
            <div className="bg-card p-5 sm:p-6 rounded-[32px] border border-white shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-serif font-black text-slate-900">Direct Page &amp; Guide Editing</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(Object.keys(CMS_PAGE_LABELS) as CmsPageId[]).map((pageId) => (
                  <button
                    key={pageId}
                    type="button"
                    onClick={() => onNavigateApp(pageId, { editCmsPageId: pageId })}
                    className="p-4 rounded-2xl bg-white border border-white hover:border-primary text-left cursor-pointer transition-all shadow-2xs group flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div>
                        <p className="text-xs font-bold text-slate-900 group-hover:text-primary transition-colors">
                          {CMS_PAGE_LABELS[pageId]}
                        </p>
                        <span className="text-[11px] text-slate-500">/{pageId}</span>
                      </div>
                      <Edit3 className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary shrink-0 mt-0.5" />
                    </div>
                    <span className="text-[11px] font-bold text-primary">Edit Live Content →</span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => onNavigateApp('blog')}
                  className="p-4 rounded-2xl bg-white border border-white hover:border-primary text-left cursor-pointer transition-all shadow-2xs group flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div>
                      <p className="text-xs font-bold text-slate-900 group-hover:text-primary transition-colors">
                        Blog &amp; Editorial
                      </p>
                      <span className="text-[11px] text-slate-500">Articles &amp; parent guides</span>
                    </div>
                    <BookOpen className="w-4 h-4 text-slate-400 group-hover:text-primary shrink-0 mt-0.5" />
                  </div>
                  <span className="text-[11px] font-bold text-primary">Open Editorial Studio →</span>
                </button>
              </div>
            </div>

            {/* Direct App Workspace Explorer (Monitoring Mode — No Extra Sign-In Required) */}
            <div className="bg-card p-5 sm:p-6 rounded-[32px] border border-white shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-serif font-black text-slate-900">Monitor App Workspaces</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { id: 'home', title: 'App Dashboard', subtitle: 'Overview & navigation' },
                  { id: 'community', title: 'Community & Market', subtitle: 'Forum, chat & gifts' },
                  { id: 'local-directories', title: 'Care Directories', subtitle: 'Hospitals & providers' },
                  { id: 'baby-names', title: 'Baby Names', subtitle: 'Global name directory' },
                  { id: 'feeding', title: 'Meal & Hydration Log', subtitle: 'Feeding & allergens' },
                  { id: 'sleep', title: 'Activity & Sleep', subtitle: 'Sleep, vaccines & cry helper' },
                  { id: 'mother-care', title: 'Mother Care', subtitle: 'Postpartum & recovery' },
                  { id: 'settings', title: 'Settings & Audit', subtitle: 'Preferences & logs' },
                ].map((dest) => (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => onNavigateApp(dest.id)}
                    className="p-4 rounded-2xl bg-white border border-white hover:border-primary text-left cursor-pointer transition-all shadow-2xs group flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div>
                        <p className="text-xs font-bold text-slate-900 group-hover:text-primary transition-colors">
                          {dest.title}
                        </p>
                        <span className="text-[11px] text-slate-500">{dest.subtitle}</span>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary shrink-0 mt-0.5" />
                    </div>
                    <span className="text-[11px] font-bold text-primary">Open Screen →</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: DISPUTE RESOLUTION ================= */}
        {activeTab === 'disputes' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Orders Queue */}
            <div className="lg:col-span-5 bg-card rounded-[32px] border border-white p-4 sm:p-5 shadow-sm space-y-3">
              <div className="p-2.5 rounded-2xl bg-white border border-white flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOrderFilter('disputed')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border-none cursor-pointer transition-all ${
                      orderFilter === 'disputed' ? 'bg-primary text-white' : 'bg-transparent text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Flagged ({orders.filter((o) => o.status === 'delivery_disputed' || o.status === 'denied' || Boolean(o.disputeNotes)).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border-none cursor-pointer transition-all ${
                      orderFilter === 'all' ? 'bg-primary text-white' : 'bg-transparent text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    All Orders ({orders.length})
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 max-h-[70vh] overflow-y-auto pr-1">
                {filteredOrders.map((order) => {
                  const isSelected = order.id === selectedOrderId;
                  const isDisputed = order.status === 'delivery_disputed' || order.status === 'denied';
                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => handleSelectOrder(order)}
                      className={`w-full p-4 rounded-2xl border text-left cursor-pointer transition-all shadow-2xs ${
                        isSelected
                          ? 'bg-white border-primary ring-2 ring-primary/20'
                          : isDisputed
                          ? 'bg-white border-red-200 hover:border-red-300'
                          : 'bg-white border-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-mono font-bold text-slate-700">{order.orderCode}</span>
                        <span className={`font-bold capitalize ${isDisputed ? 'text-red-600' : 'text-slate-500'}`}>
                          {order.status.replaceAll('_', ' ')}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 truncate">{order.itemTitle}</p>
                      <div className="flex items-center justify-between text-xs text-slate-500 mt-2">
                        <span className="tabular-nums font-semibold text-slate-700">
                          {order.agreedAmount} {order.currency}
                        </span>
                        <span className="truncate max-w-[170px]">
                          {order.buyerName} → {order.sellerName}
                        </span>
                      </div>
                    </button>
                  );
                })}

                {filteredOrders.length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-10 bg-white rounded-2xl border border-dashed border-slate-200">
                    No orders in this view right now.
                  </p>
                )}
              </div>
            </div>

            {/* Selected Order Detail & Resolution Panel */}
            <div className="lg:col-span-7 bg-card rounded-[32px] border border-white p-4 sm:p-5 shadow-sm">
              {selectedOrder ? (
                <div className="bg-white rounded-2xl border border-white p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="flex items-start justify-between border-b border-slate-100 pb-4 gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-primary">{selectedOrder.orderCode}</span>
                        <span className="text-slate-300">·</span>
                        <span
                          className={`font-bold capitalize ${
                            selectedOrder.status === 'delivery_disputed' || selectedOrder.status === 'denied'
                              ? 'text-red-600'
                              : 'text-slate-600'
                          }`}
                        >
                          {selectedOrder.status.replaceAll('_', ' ')}
                        </span>
                      </div>
                      <h3 className="text-lg font-serif font-black text-slate-900 mt-1">{selectedOrder.itemTitle}</h3>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-lg font-serif font-black text-slate-900 tabular-nums">
                        {selectedOrder.agreedAmount} {selectedOrder.currency}
                      </span>
                      <p className="text-[11px] text-slate-500 font-semibold">
                        {selectedOrder.handoverType === 'shipping' ? 'Courier Dispatch' : 'In-Person Handover'}
                      </p>
                    </div>
                  </div>

                  {/* Evidence comparison */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                      <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">Buyer Evidence</span>
                      <p className="text-xs font-bold text-slate-900">{selectedOrder.buyerName}</p>
                      {selectedOrder.paymentProof && (
                        <div className="text-xs text-slate-600 space-y-0.5">
                          <p>Txn ID: {selectedOrder.paymentProof.transactionId || 'None'}</p>
                          <p>{selectedOrder.paymentProof.notes || 'No payment notes'}</p>
                        </div>
                      )}
                      {selectedOrder.deliveryDisputeEvidence && (
                        <p className="text-xs font-semibold text-red-700 pt-1">
                          Claim: {selectedOrder.deliveryDisputeEvidence.reason}
                        </p>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                      <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">Provider Evidence</span>
                      <p className="text-xs font-bold text-slate-900">{selectedOrder.sellerName}</p>
                      {selectedOrder.shippingProof && (
                        <div className="text-xs text-slate-600 space-y-0.5">
                          <p>Courier: {selectedOrder.shippingProof.courierName || 'N/A'}</p>
                          <p>Waybill: {selectedOrder.shippingProof.waybillNumber || 'None'}</p>
                        </div>
                      )}
                      {selectedOrder.providerDeliveryResponse && (
                        <p className="text-xs font-semibold text-sky-800 pt-1">
                          Response: {selectedOrder.providerDeliveryResponse.responseType}
                          {selectedOrder.providerDeliveryResponse.notes
                            ? ` — ${selectedOrder.providerDeliveryResponse.notes}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Embedded Non-Intrusive AI Triage Summary */}
                  <div className="p-4 rounded-2xl bg-pink-50/75 border border-pink-200/70 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Sparkles className="w-4 h-4 text-primary" />
                        <span>Triage Summary</span>
                      </div>
                      <button
                        type="button"
                        disabled={isAnalyzingDispute}
                        onClick={() => void runDisputeAnalysis(selectedOrder, true)}
                        className="text-xs font-bold text-primary hover:underline bg-transparent border-none cursor-pointer disabled:opacity-50"
                      >
                        {isAnalyzingDispute ? 'Analyzing...' : 'Refresh Analysis'}
                      </button>
                    </div>

                    {isAnalyzingDispute && !aiDisputeCache[selectedOrder.id] ? (
                      <p className="text-xs text-slate-600 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                        <span>Reviewing evidence...</span>
                      </p>
                    ) : aiDisputeCache[selectedOrder.id] ? (
                      <div className="space-y-1 text-xs text-slate-800">
                        <p className="font-semibold">
                          Suggested action:{' '}
                          <span className="text-primary font-bold">
                            {aiDisputeCache[selectedOrder.id].recommendedAction.replaceAll('_', ' ')}
                          </span>{' '}
                          <span className="text-slate-500">
                            ({aiDisputeCache[selectedOrder.id].confidence} confidence)
                          </span>
                        </p>
                        <p className="text-slate-700 leading-relaxed">{aiDisputeCache[selectedOrder.id].reasoning}</p>
                      </div>
                    ) : null}
                  </div>

                  {/* Resolution Form */}
                  <form onSubmit={handleResolveDispute} className="space-y-3 pt-2 border-t border-slate-100">
                    <div>
                      <label htmlFor="superadminstudio-field-1" className="block text-xs font-bold text-slate-700 mb-1.5">
                        Decision
                      </label>
                      <select id="superadminstudio-field-1"
                        value={resolutionAction}
                        onChange={(e) => setResolutionAction(e.target.value)}
                        className="w-full border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary"
                      >
                        {RESOLUTION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="superadminstudio-field-2" className="block text-xs font-bold text-slate-700 mb-1.5">
                        Audit Notes &amp; Outcome Reason
                      </label>
                      <textarea id="superadminstudio-field-2"
                        rows={2}
                        value={resolutionNotes}
                        onChange={(e) => setResolutionNotes(e.target.value)}
                        placeholder="Record findings justifying closure, release, or hold..."
                        className="w-full border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-primary"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="banFraudCheckbox"
                        checked={Boolean(banFraudUserId)}
                        onChange={(e) => setBanFraudUserId(e.target.checked ? selectedOrder.sellerId : '')}
                        className="w-4 h-4 rounded text-red-600 focus:ring-red-500"
                      />
                      <label htmlFor="banFraudCheckbox" className="text-xs text-slate-700 font-medium cursor-pointer">
                        Apply marketplace restriction to fraudulent seller account
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={isResolvingDispute}
                      className="w-full py-3 rounded-2xl font-bold text-xs uppercase tracking-wider text-white bg-primary hover:bg-primary/90 shadow-sm border-none cursor-pointer transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {isResolvingDispute ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gavel className="w-4 h-4" />}
                      <span>Save Decision</span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-slate-200">
                  <p className="text-xs text-slate-500">Select an order on the left to inspect evidence and decide.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 3: COMMUNITY & DIRECTORY MODERATION ================= */}
        {activeTab === 'moderation' &&
          (() => {
            const q = modSearch.trim().toLowerCase();

            const visiblePosts = [...posts]
              .filter((p) => !q || `${p.title} ${p.content} ${p.authorName} ${p.category}`.toLowerCase().includes(q))
              .sort((a, b) => {
                const va = getVerdict(a.id, 'post', a.title, a.content);
                const vb = getVerdict(b.id, 'post', b.title, b.content);
                const riskDiff = RISK_ORDER[vb.riskLevel] - RISK_ORDER[va.riskLevel];
                if (riskDiff !== 0) return riskDiff;
                return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
              });

            const visibleMessages = [...messages]
              .filter((m) => !q || `${m.senderName} ${m.content} ${m.roomName || ''}`.toLowerCase().includes(q))
              .sort((a, b) => {
                const va = getVerdict(a.id, 'chat', a.senderName, a.content);
                const vb = getVerdict(b.id, 'chat', b.senderName, b.content);
                const riskDiff = RISK_ORDER[vb.riskLevel] - RISK_ORDER[va.riskLevel];
                if (riskDiff !== 0) return riskDiff;
                return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
              });

            const visibleRooms = [...rooms]
              .filter((r) => !q || `${r.name} ${r.topic} ${r.creatorName}`.toLowerCase().includes(q))
              .sort((a, b) => {
                const va = getVerdict(a.id, 'room', a.name, a.topic);
                const vb = getVerdict(b.id, 'room', b.name, b.topic);
                return RISK_ORDER[vb.riskLevel] - RISK_ORDER[va.riskLevel];
              });

            const visibleProviders = [...providers]
              .filter((p) => !q || `${p.title} ${p.name || ''} ${p.category} ${p.location}`.toLowerCase().includes(q))
              .sort((a, b) => {
                const va = getVerdict(a.id, 'listing', a.title, a.bio || '');
                const vb = getVerdict(b.id, 'listing', b.title, b.bio || '');
                return RISK_ORDER[vb.riskLevel] - RISK_ORDER[va.riskLevel];
              });

            const visibleRequests = [...requests]
              .filter((r) => !q || `${r.title} ${r.familyName || ''} ${r.category} ${r.location}`.toLowerCase().includes(q))
              .sort((a, b) => {
                const va = getVerdict(a.id, 'request', a.title, a.description || '');
                const vb = getVerdict(b.id, 'request', b.title, b.description || '');
                return RISK_ORDER[vb.riskLevel] - RISK_ORDER[va.riskLevel];
              });

            const visibleGifts = [...gifts]
              .filter((g) => !q || `${g.title} ${g.description} ${g.giverName} ${g.category}`.toLowerCase().includes(q))
              .sort((a, b) => {
                const va = getVerdict(a.id, 'gift', a.title, a.description);
                const vb = getVerdict(b.id, 'gift', b.title, b.description);
                return RISK_ORDER[vb.riskLevel] - RISK_ORDER[va.riskLevel];
              });

            const visibleBabyNames = [...babyNames]
              .filter((n) => !q || `${n.name} ${n.meaning} ${n.origin} ${n.language}`.toLowerCase().includes(q))
              .sort((a, b) => {
                const va = getVerdict(a.id, 'baby name', a.name, a.meaning);
                const vb = getVerdict(b.id, 'baby name', b.name, b.meaning);
                return RISK_ORDER[vb.riskLevel] - RISK_ORDER[va.riskLevel];
              });

            const visibleSpecialists = [...specialists]
              .filter((s) => !q || `${s.name} ${s.specialty} ${s.location}`.toLowerCase().includes(q))
              .sort((a, b) => {
                const va = getVerdict(a.id, 'specialist', a.name, `${a.specialty} ${a.bio || ''}`);
                const vb = getVerdict(b.id, 'specialist', b.name, `${b.specialty} ${b.bio || ''}`);
                return RISK_ORDER[vb.riskLevel] - RISK_ORDER[va.riskLevel];
              });

            const visibleMembers = [...members]
              .filter((m) => !q || `${m.name} ${m.role} ${m.location}`.toLowerCase().includes(q))
              .sort((a, b) => (b.disputeStrikes || 0) - (a.disputeStrikes || 0));

            const visibleBans = bans.filter(
              (b) => !q || `${b.targetUserName || ''} ${b.targetUserId} ${b.reason}`.toLowerCase().includes(q)
            );

            const SUBTAB_LABELS: Array<{ id: ModerationSubTab; label: string; count: number }> = [
              { id: 'posts', label: 'Posts & Replies', count: posts.length },
              { id: 'chat', label: 'Chat & Rooms', count: messages.length + rooms.length },
              {
                id: 'directories',
                label: 'Directories & Listings',
                count: providers.length + requests.length + gifts.length + babyNames.length + specialists.length,
              },
              { id: 'members', label: 'Members', count: members.length },
              { id: 'bans', label: 'Restrictions', count: bans.length },
            ];

            return (
              <div className="space-y-5">
                <div className="bg-card p-4 sm:p-5 rounded-[32px] border border-white flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {SUBTAB_LABELS.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setModSubTab(sub.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border-none cursor-pointer transition-all whitespace-nowrap flex items-center gap-1.5 ${
                          modSubTab === sub.id
                            ? 'bg-primary text-white shadow-xs'
                            : 'bg-white/90 text-slate-700 hover:bg-white'
                        }`}
                      >
                        <span>{sub.label}</span>
                        <span className={`tabular-nums ${modSubTab === sub.id ? 'text-white/90' : 'text-slate-500'}`}>
                          ({sub.count})
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full md:w-72 shrink-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={modSearch}
                      onChange={(e) => setModSearch(e.target.value)}
                      placeholder="Filter queue..."
                      className="w-full border border-white rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="bg-card p-5 sm:p-6 rounded-[32px] border border-white shadow-sm space-y-4">

                {/* SUBTAB 1: POSTS & REPLIES */}
                {modSubTab === 'posts' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {visiblePosts.map((post) => {
                      const verdict = getVerdict(post.id, 'post', post.title, post.content);
                      return (
                        <div
                          key={post.id}
                          onClick={() => setInspectTarget({ kind: 'post', item: post })}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setInspectTarget({ kind: 'post', item: post });
                            }
                          }}
                          className={`p-4 rounded-2xl bg-white border transition-all cursor-pointer space-y-2.5 shadow-2xs hover:border-primary ${
                            verdict.riskLevel === 'high'
                              ? 'border-red-300'
                              : verdict.riskLevel === 'medium'
                              ? 'border-amber-300'
                              : 'border-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[11px] font-bold">
                              <span className="text-primary">{post.category}</span>
                              {(verdict.humanReviewed || verdict.riskLevel !== 'low') && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span
                                    className={
                                      verdict.humanReviewed
                                        ? 'text-emerald-700'
                                        : verdict.riskLevel === 'high'
                                        ? 'text-red-700'
                                        : 'text-amber-700'
                                    }
                                  >
                                    {verdict.humanReviewed
                                      ? 'Reviewed'
                                      : verdict.riskLevel === 'high'
                                      ? 'High Risk'
                                      : 'Flagged'}
                                  </span>
                                </>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeletePost(post);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer transition-colors"
                              title="Delete Post"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <h4 className="text-sm font-bold text-slate-900">{post.title}</h4>
                          <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{post.content}</p>
                          {(verdict.riskLevel !== 'low' || verdict.humanReviewed) && (
                            <p className="text-[11px] text-slate-500 italic">{verdict.reason}</p>
                          )}

                          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                            <span>By {post.authorName}</span>
                            <span className="tabular-nums font-semibold text-primary">
                              {post.replies?.length || 0} replies
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {visiblePosts.length === 0 && (
                      <p className="text-xs text-slate-500 col-span-2 text-center py-10 bg-white rounded-2xl border border-dashed border-slate-200">
                        No community posts matching your filter.
                      </p>
                    )}
                  </div>
                )}

                {/* SUBTAB 2: CHAT & ROOMS */}
                {modSubTab === 'chat' && (
                  <div className="space-y-6">
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
                        Live Chat Messages ({visibleMessages.length})
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {visibleMessages.map((msg) => {
                          const verdict = getVerdict(msg.id, 'chat', msg.senderName, msg.content);
                          return (
                            <div
                              key={msg.id}
                              onClick={() => setInspectTarget({ kind: 'message', item: msg })}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setInspectTarget({ kind: 'message', item: msg });
                                }
                              }}
                              className={`p-4 rounded-2xl bg-white border cursor-pointer hover:border-primary transition-all space-y-2 shadow-2xs ${
                                verdict.riskLevel === 'high' ? 'border-red-300' : 'border-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-[11px] font-bold flex items-center gap-2">
                                  <MessageCircle className="w-3.5 h-3.5 text-primary" />
                                  <span className="text-slate-900">{msg.senderName}</span>
                                  {verdict.riskLevel !== 'low' && (
                                    <>
                                      <span className="text-slate-300">·</span>
                                      <span className={verdict.riskLevel === 'high' ? 'text-red-700' : 'text-amber-700'}>
                                        Flagged ({verdict.riskLevel})
                                      </span>
                                    </>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteMessage(msg);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer"
                                  title="Delete Message"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-xs text-slate-700 line-clamp-2">{msg.content}</p>
                              <p className="text-[11px] text-slate-500">
                                Room: {msg.roomName || msg.roomId} · {new Date(msg.createdAt).toLocaleString()}
                              </p>
                            </div>
                          );
                        })}
                        {visibleMessages.length === 0 && (
                          <p className="text-xs text-slate-500 col-span-2 text-center py-8 bg-white rounded-2xl border border-dashed border-slate-200">
                            No chat messages to review.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
                        Community Chat Rooms ({visibleRooms.length})
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {visibleRooms.map((room) => {
                          const verdict = getVerdict(room.id, 'room', room.name, room.topic);
                          return (
                            <div
                              key={room.id}
                              onClick={() => setInspectTarget({ kind: 'room', item: room })}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setInspectTarget({ kind: 'room', item: room });
                                }
                              }}
                              className="p-4 rounded-2xl bg-white border border-white hover:border-primary cursor-pointer transition-all space-y-2 shadow-2xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-primary">
                                  {room.topic}{verdict.riskLevel !== 'low' ? ' · Flagged' : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteRoom(room);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer"
                                  title="Delete Room"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <h4 className="text-sm font-bold text-slate-900">{room.name}</h4>
                              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                                <span>Creator: {room.creatorName}</span>
                                <span className="tabular-nums">{room.memberIds?.length || 0} members</span>
                              </div>
                            </div>
                          );
                        })}
                        {visibleRooms.length === 0 && (
                          <p className="text-xs text-slate-500 col-span-2 text-center py-8 bg-white rounded-2xl border border-dashed border-slate-200">
                            No chat rooms created yet.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* SUBTAB 3: DIRECTORIES & LISTINGS (Providers, Requests, Gifts, Baby Names, Specialists) */}
                {modSubTab === 'directories' && (
                  <div className="space-y-6">
                    {/* Marketplace Providers */}
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
                        Marketplace Provider &amp; Goods Listings ({visibleProviders.length})
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {visibleProviders.map((prov) => {
                          const verdict = getVerdict(prov.id, 'listing', prov.title, prov.bio || '');
                          return (
                            <div
                              key={prov.id}
                              onClick={() => setInspectTarget({ kind: 'provider', item: prov })}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setInspectTarget({ kind: 'provider', item: prov });
                                }
                              }}
                              className={`p-4 rounded-2xl bg-white border hover:border-primary cursor-pointer transition-all space-y-1.5 shadow-2xs ${
                                verdict.riskLevel === 'high' ? 'border-red-300' : 'border-white'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-emerald-700">
                                  {prov.category}{verdict.riskLevel !== 'low' ? ` · Flagged (${verdict.riskLevel})` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteProvider(prov);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer"
                                  title="Remove Listing"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-sm font-bold text-slate-900">{prov.title}</p>
                              <p className="text-xs text-slate-500">
                                {prov.name || 'Provider'} · {prov.location} {prov.rateInfo ? `· ${prov.rateInfo}` : ''}
                              </p>
                            </div>
                          );
                        })}
                        {visibleProviders.length === 0 && (
                          <p className="text-xs text-slate-500 col-span-2 text-center py-6 bg-white rounded-2xl border border-dashed border-slate-200">
                            No marketplace provider listings matching filter.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Family Need Requests */}
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
                        Family Need Requests ({visibleRequests.length})
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {visibleRequests.map((reqItem) => {
                          const verdict = getVerdict(reqItem.id, 'request', reqItem.title, reqItem.description || '');
                          return (
                            <div
                              key={reqItem.id}
                              onClick={() => setInspectTarget({ kind: 'request', item: reqItem })}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setInspectTarget({ kind: 'request', item: reqItem });
                                }
                              }}
                              className="p-4 rounded-2xl bg-white border border-white hover:border-primary cursor-pointer transition-all space-y-1.5 shadow-2xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-amber-700">
                                  {reqItem.category}{verdict.riskLevel !== 'low' ? ` · Flagged (${verdict.riskLevel})` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteRequest(reqItem);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer"
                                  title="Remove Request"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-sm font-bold text-slate-900">{reqItem.title}</p>
                              <p className="text-xs text-slate-500">
                                {reqItem.familyName || 'Family'} · {reqItem.location} {reqItem.budget ? `· ${reqItem.budget}` : ''}
                              </p>
                            </div>
                          );
                        })}
                        {visibleRequests.length === 0 && (
                          <p className="text-xs text-slate-500 col-span-2 text-center py-6 bg-white rounded-2xl border border-dashed border-slate-200">
                            No family requests matching filter.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Free Gifts Directory */}
                    {visibleGifts.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
                          Community Gift Exchange ({visibleGifts.length})
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {visibleGifts.map((gift) => (
                            <div
                              key={gift.id}
                              onClick={() => setInspectTarget({ kind: 'gift', item: gift })}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setInspectTarget({ kind: 'gift', item: gift });
                                }
                              }}
                              className="p-4 rounded-2xl bg-white border border-white hover:border-primary cursor-pointer transition-all space-y-1.5 shadow-2xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-primary inline-flex items-center gap-1">
                                  <Gift className="w-3.5 h-3.5" />
                                  <span>{gift.category} · {gift.status}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteGift(gift);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer"
                                  title="Remove Gift"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-sm font-bold text-slate-900">{gift.title}</p>
                              <p className="text-xs text-slate-500">
                                From {gift.giverName} → {gift.recipientName}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Baby Name Directory Contributions */}
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
                        Baby Name Directory Additions ({visibleBabyNames.length})
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {visibleBabyNames.map((entry) => {
                          const verdict = getVerdict(entry.id, 'baby name', entry.name, entry.meaning);
                          return (
                            <div
                              key={entry.id}
                              onClick={() => setInspectTarget({ kind: 'babyName', item: entry })}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setInspectTarget({ kind: 'babyName', item: entry });
                                }
                              }}
                              className="p-4 rounded-2xl bg-white border border-white hover:border-primary cursor-pointer transition-all space-y-1.5 shadow-2xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-primary">
                                  {entry.origin} · {entry.gender}
                                  {verdict.riskLevel !== 'low' ? ` · Flagged` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteBabyName(entry);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer"
                                  title="Remove Name"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-sm font-serif font-black text-slate-900">{entry.name}</p>
                              <p className="text-xs text-slate-600 line-clamp-2">{entry.meaning}</p>
                              <p className="text-[11px] text-slate-500">By {entry.contributedBy || 'Community Parent'}</p>
                            </div>
                          );
                        })}
                        {visibleBabyNames.length === 0 && (
                          <p className="text-xs text-slate-500 col-span-full text-center py-6 bg-white rounded-2xl border border-dashed border-slate-200">
                            No user-submitted baby names to moderate.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Local Specialists Directory */}
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
                        Independent Directory Specialists ({visibleSpecialists.length})
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {visibleSpecialists.map((spec) => (
                          <div
                            key={spec.id}
                            onClick={() => setInspectTarget({ kind: 'specialist', item: spec })}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setInspectTarget({ kind: 'specialist', item: spec });
                              }
                            }}
                            className="p-4 rounded-2xl bg-white border border-white hover:border-primary cursor-pointer transition-all space-y-1.5 shadow-2xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-sky-700 inline-flex items-center gap-1">
                                <Stethoscope className="w-3.5 h-3.5" />
                                <span>{spec.specialty}</span>
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteSpecialist(spec);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer"
                                title="Remove Specialist"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-sm font-bold text-slate-900">{spec.name}</p>
                            <p className="text-xs text-slate-500">{spec.location}</p>
                          </div>
                        ))}
                        {visibleSpecialists.length === 0 && (
                          <p className="text-xs text-slate-500 col-span-full text-center py-6 bg-white rounded-2xl border border-dashed border-slate-200">
                            No independent specialists in directory.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* SUBTAB 4: MEMBERS */}
                {modSubTab === 'members' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleMembers.map((member) => (
                      <div
                        key={member.id}
                        onClick={() => setInspectTarget({ kind: 'member', item: member })}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setInspectTarget({ kind: 'member', item: member });
                          }
                        }}
                        className="p-4 rounded-2xl bg-white border border-white hover:border-primary cursor-pointer transition-all space-y-2.5 shadow-2xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900">{member.name}</span>
                          <span
                            className={`text-[11px] font-bold ${
                              member.isAccountFrozen ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {member.isAccountFrozen ? 'Frozen' : 'Active'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {member.role} · {member.location}
                        </p>
                        <div className="text-xs text-slate-600 flex items-center justify-between tabular-nums pt-1">
                          <span>Strikes: {member.disputeStrikes || 0}</span>
                          <span>{member.isKycVerified ? 'KYC Verified' : 'Unverified'}</span>
                          <span>Deals: {member.completedInPersonDealsCount || 0}</span>
                        </div>
                        <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleKycMember(member.id, Boolean(member.isKycVerified));
                            }}
                            className={`w-full py-2 rounded-xl text-xs font-bold border-none cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                              member.isKycVerified
                                ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'bg-sky-50 text-sky-700 hover:bg-sky-100'
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{member.isKycVerified ? 'Revoke KYC' : 'Approve KYC'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleFreezeMember(member.id, Boolean(member.isAccountFrozen));
                            }}
                            className={`w-full py-2 rounded-xl text-xs font-bold border-none cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                              member.isAccountFrozen
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-red-50 text-red-700 hover:bg-red-100'
                            }`}
                          >
                            {member.isAccountFrozen ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                            <span>{member.isAccountFrozen ? 'Unfreeze' : 'Freeze'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                    {visibleMembers.length === 0 && (
                      <p className="text-xs text-slate-500 col-span-full text-center py-8 bg-white rounded-2xl border border-dashed border-slate-200">
                        No community members registered yet.
                      </p>
                    )}
                  </div>
                )}

                {/* SUBTAB 5: RESTRICTIONS & BANS */}
                {modSubTab === 'bans' && (
                  <div className="bg-white rounded-2xl border border-white overflow-hidden shadow-2xs">
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-900">
                        Active Marketplace Restrictions ({visibleBans.length})
                      </h4>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {visibleBans.map((ban) => (
                        <div
                          key={ban.id}
                          onClick={() => setInspectTarget({ kind: 'ban', item: ban })}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setInspectTarget({ kind: 'ban', item: ban });
                            }
                          }}
                          className="p-4 flex items-center justify-between gap-4 text-xs hover:bg-slate-50 cursor-pointer"
                        >
                          <div>
                            <p className="font-bold text-slate-900">{ban.targetUserName || ban.targetUserId}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{ban.reason}</p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveBan(ban);
                            }}
                            className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-none cursor-pointer shrink-0"
                          >
                            Lift Ban
                          </button>
                        </div>
                      ))}
                      {visibleBans.length === 0 && (
                        <p className="p-8 text-xs text-slate-500 text-center">No active user or hardware bans.</p>
                      )}
                    </div>
                  </div>
                )}
                </div>
              </div>
            );
          })()}

        {activeTab === 'inbox' && (
          <section className="space-y-6">
            <div className="bg-white rounded-3xl border border-white shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-serif font-black text-slate-900">
                    Operations &amp; Escalation Alerts ({adminAlerts.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Automatic in-app alerts for new support inquiries, marketplace dispute escalations, and persistence retries.
                  </p>
                </div>
                {adminAlerts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearAlerts()}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 border-none cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {adminAlerts.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  No unread alerts — all systems are running smoothly.
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {adminAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 ${
                        alert.read
                          ? 'bg-slate-50/70 border-slate-100'
                          : alert.severity === 'warning' || alert.severity === 'critical'
                            ? 'bg-amber-50/80 border-amber-200'
                            : 'bg-sky-50/70 border-sky-200'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                            {alert.category.replace('_', ' ')}
                          </span>
                          <h3 className="text-xs font-bold text-slate-900 truncate">{alert.title}</h3>
                          {!alert.read && (
                            <span className="text-[10px] font-bold text-primary uppercase">New</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-wrap break-words">{alert.message}</p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(alert.createdAt).toLocaleString()}
                        </p>
                      </div>
                      {!alert.read && (
                        <button
                          type="button"
                          onClick={() => void handleMarkAlertRead(alert.id)}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                        >
                          Mark Read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-1">
              <h2 className="text-base font-serif font-black text-slate-900">
                Support &amp; Contact Inbox ({contactMessages.length})
              </h2>
              <span className="text-xs font-bold text-slate-500 tabular-nums">
                {openInboxCount} open
              </span>
            </div>

            {contactMessages.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500">
                No contact inquiries received yet.
              </div>
            ) : (
              <div className="space-y-3">
                {contactMessages.map((msg) => (
                  <article
                    key={msg.id}
                    className="bg-white rounded-2xl border border-white shadow-2xs p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{msg.name}</h3>
                          <a
                            href={`mailto:${msg.email}`}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            {msg.email}
                          </a>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            · {msg.subject}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {new Date(msg.createdAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Status for inquiry from ${msg.name}`}
                          value={msg.status}
                          onChange={(e) =>
                            void handleUpdateContactMessageStatus(
                              msg,
                              e.target.value as 'open' | 'in_progress' | 'resolved'
                            )
                          }
                          className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700"
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleDeleteContactMessage(msg)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer"
                          title="Delete Inquiry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {msg.message}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* MODERATION DETAIL & HUMAN REVIEW MODAL */}
      {inspectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="rounded-3xl w-full max-w-xl p-6 shadow-2xl border border-white/90 text-left relative max-h-[85vh] overflow-y-auto space-y-4">
            <button
              type="button"
              onClick={() => setInspectTarget(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 border border-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="bg-white rounded-2xl p-5 space-y-4 border border-white">
              {(() => {
                let id = '';
                let kindLabel = '';
                let title = '';
                let body = '';
                let meta = '';
                if (inspectTarget.kind === 'post') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Community Post';
                  title = inspectTarget.item.title;
                  body = inspectTarget.item.content;
                  meta = `By ${inspectTarget.item.authorName} · ${inspectTarget.item.category}`;
                } else if (inspectTarget.kind === 'message') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Live Chat Message';
                  title = inspectTarget.item.senderName;
                  body = inspectTarget.item.content;
                  meta = `Room: ${inspectTarget.item.roomName || inspectTarget.item.roomId}`;
                } else if (inspectTarget.kind === 'room') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Chat Room';
                  title = inspectTarget.item.name;
                  body = inspectTarget.item.description || inspectTarget.item.topic;
                  meta = `Creator: ${inspectTarget.item.creatorName}`;
                } else if (inspectTarget.kind === 'provider') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Marketplace Provider Listing';
                  title = inspectTarget.item.title;
                  body = inspectTarget.item.bio || inspectTarget.item.rateInfo || '';
                  meta = `${inspectTarget.item.name || 'Provider'} · ${inspectTarget.item.location}`;
                } else if (inspectTarget.kind === 'request') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Family Request';
                  title = inspectTarget.item.title;
                  body = inspectTarget.item.description || '';
                  meta = `${inspectTarget.item.familyName || 'Family'} · ${inspectTarget.item.location}`;
                } else if (inspectTarget.kind === 'gift') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Community Gift';
                  title = inspectTarget.item.title;
                  body = inspectTarget.item.description;
                  meta = `${inspectTarget.item.giverName} → ${inspectTarget.item.recipientName}`;
                } else if (inspectTarget.kind === 'babyName') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Baby Name Directory';
                  title = inspectTarget.item.name;
                  body = `${inspectTarget.item.meaning}${inspectTarget.item.significance ? ` — ${inspectTarget.item.significance}` : ''}`;
                  meta = `${inspectTarget.item.origin} · ${inspectTarget.item.language}`;
                } else if (inspectTarget.kind === 'specialist') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Directory Specialist';
                  title = inspectTarget.item.name;
                  body = inspectTarget.item.bio || inspectTarget.item.specialty;
                  meta = `${inspectTarget.item.specialty} · ${inspectTarget.item.location}`;
                } else if (inspectTarget.kind === 'member') {
                  id = inspectTarget.item.id;
                  kindLabel = 'Community Member';
                  title = inspectTarget.item.name;
                  body = `Role: ${inspectTarget.item.role} · Location: ${inspectTarget.item.location} · Strikes: ${inspectTarget.item.disputeStrikes || 0}`;
                  meta = inspectTarget.item.isAccountFrozen ? 'Account currently frozen' : 'Active account';
                } else {
                  id = inspectTarget.item.id;
                  kindLabel = 'Marketplace Ban';
                  title = inspectTarget.item.targetUserName || inspectTarget.item.targetUserId;
                  body = inspectTarget.item.reason;
                  meta = `Banned ${new Date(inspectTarget.item.bannedAt).toLocaleDateString()}`;
                }

                const verdict = getVerdict(id, kindLabel, title, body);

                return (
                  <>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">{kindLabel}</span>
                      <h3 className="text-lg font-serif font-black text-slate-900 mt-0.5">{title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">{meta}</p>
                    </div>

                    {body && <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">{body}</p>}

                    {(verdict.riskLevel !== 'low' || verdict.humanReviewed) && (
                      <div className="p-3.5 rounded-2xl bg-pink-50/75 border border-pink-200/70 space-y-1">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="inline-flex items-center gap-1.5 text-slate-900">
                            <Sparkles className="w-3.5 h-3.5 text-primary" />
                            <span>Safety Note</span>
                          </span>
                          <span
                            className={
                              verdict.riskLevel === 'high'
                                ? 'text-red-700'
                                : verdict.riskLevel === 'medium'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }
                          >
                            {verdict.humanReviewed ? 'Reviewed' : `${verdict.riskLevel.toUpperCase()} RISK`}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700">{verdict.reason}</p>
                      </div>
                    )}

                    {/* Replies list inside Post Inspection */}
                    {inspectTarget.kind === 'post' && inspectTarget.item.replies?.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <h4 className="text-xs font-bold text-slate-800">
                          Replies ({inspectTarget.item.replies.length})
                        </h4>
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                          {inspectTarget.item.replies.map((reply) => (
                            <div
                              key={reply.id}
                              className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900">{reply.authorName}</p>
                                <p className="text-xs text-slate-700 mt-0.5">{reply.content}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteReply(inspectTarget.item, reply)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 bg-transparent border-none cursor-pointer shrink-0"
                                title="Delete Reply"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Human Decision Buttons */}
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                      {inspectTarget.kind !== 'member' && inspectTarget.kind !== 'ban' && (
                        <button
                          type="button"
                          onClick={() => handleMarkHumanSafe(id, kindLabel)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-none cursor-pointer"
                        >
                          Approve / Mark Safe
                        </button>
                      )}

                      {inspectTarget.kind === 'post' && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Post</span>
                        </button>
                      )}
                      {inspectTarget.kind === 'message' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Message</span>
                        </button>
                      )}
                      {inspectTarget.kind === 'room' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Room</span>
                        </button>
                      )}
                      {inspectTarget.kind === 'provider' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteProvider(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Listing</span>
                        </button>
                      )}
                      {inspectTarget.kind === 'request' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRequest(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Request</span>
                        </button>
                      )}
                      {inspectTarget.kind === 'gift' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteGift(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Gift</span>
                        </button>
                      )}
                      {inspectTarget.kind === 'babyName' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteBabyName(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Name</span>
                        </button>
                      )}
                      {inspectTarget.kind === 'specialist' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSpecialist(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Specialist</span>
                        </button>
                      )}
                      {inspectTarget.kind === 'member' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleKycMember(
                                inspectTarget.item.id,
                                Boolean(inspectTarget.item.isKycVerified)
                              )
                            }
                            className={`px-4 py-2 rounded-xl text-xs font-bold border-none cursor-pointer ${
                              inspectTarget.item.isKycVerified
                                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                : 'bg-sky-600 text-white hover:bg-sky-700'
                            }`}
                          >
                            {inspectTarget.item.isKycVerified ? 'Revoke KYC' : 'Approve KYC'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleFreezeMember(
                                inspectTarget.item.id,
                                Boolean(inspectTarget.item.isAccountFrozen)
                              )
                            }
                            className={`px-4 py-2 rounded-xl text-xs font-bold border-none cursor-pointer ${
                              inspectTarget.item.isAccountFrozen
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-red-600 text-white hover:bg-red-700'
                            }`}
                          >
                            {inspectTarget.item.isAccountFrozen ? 'Unfreeze Account' : 'Freeze Account'}
                          </button>
                        </>
                      )}
                      {inspectTarget.kind === 'ban' && (
                        <button
                          type="button"
                          onClick={() => handleRemoveBan(inspectTarget.item)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 border-none cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Lift Ban</span>
                        </button>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* IN-APP CONFIRMATION MODAL (No browser window.confirm) */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="rounded-3xl w-full max-w-md p-6 shadow-2xl border border-white/90 text-left space-y-4">
            <div className="bg-white rounded-2xl p-5 space-y-4 border border-white">
              <div>
                <h3 className="text-base font-serif font-black text-slate-900">{pendingConfirm.title}</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{pendingConfirm.message}</p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isConfirmBusy}
                  onClick={() => setPendingConfirm(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isConfirmBusy}
                  onClick={() => void executeConfirm()}
                  className={`px-4 py-2 rounded-xl text-xs font-bold text-white border-none cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 ${
                    pendingConfirm.tone === 'danger' ? 'bg-red-600 hover:bg-red-700' : 'bg-primary hover:bg-primary/90'
                  }`}
                >
                  {isConfirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{pendingConfirm.confirmLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CHANGE PASSWORD MODAL */}
      {isChangePasswordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="rounded-3xl w-full max-w-md p-6 shadow-2xl border border-white/90 text-left relative">
            <button
              type="button"
              onClick={() => setIsChangePasswordOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 border border-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="bg-white rounded-2xl p-5 border border-white space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-primary" />
                <h3 className="text-base font-serif font-black text-slate-900">Change Super Admin Password</h3>
              </div>

              {passwordChangeMsg && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold border ${
                    passwordChangeMsg.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-red-50 text-red-800 border-red-200'
                  }`}
                >
                  {passwordChangeMsg.text}
                </div>
              )}

              <form onSubmit={handleChangePasswordSubmit} className="space-y-3">
                <div>
                  <label htmlFor="superadminstudio-field-3" className="block text-xs font-bold text-slate-700 mb-1">
                    New Password (min. 6 characters)
                  </label>
                  <input id="superadminstudio-field-3"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label htmlFor="superadminstudio-field-4" className="block text-xs font-bold text-slate-700 mb-1">
                    Confirm New Password
                  </label>
                  <input id="superadminstudio-field-4"
                    type="password"
                    required
                    minLength={6}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-type new password"
                    className="w-full border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsChangePasswordOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border-none cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-primary hover:bg-primary/90 border-none cursor-pointer disabled:opacity-50"
                  >
                    {isChangingPassword ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save Password</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
