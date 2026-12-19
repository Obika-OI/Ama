import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { setVillageEncryptionKey } from './crypto';
import { stripHeavyMemoryImagesForSummary } from './helpers';
import { secureRandomToken } from './ids';

export type VillageRole = 'admin' | 'family' | 'nanny';

export type VillageLogType =
  | 'meal'
  | 'milk_feed'
  | 'sleep'
  | 'diaper'
  | 'growth'
  | 'mood'
  | 'observation'
  | 'hygiene'
  | 'sunlight'
  | 'teething'
  | 'milestone'
  | 'quest'
  | 'reading'
  | 'activity'
  | 'hydration'
  | 'schedule'
  | 'vaccine'
  | 'reminder'
  | 'memory'
  | 'recipe'
  | 'caregiver_shift';

export interface VillageMemberRecord {
  id: string;
  uid: string;
  villageToken: string;
  villageOwnerId: string;
  displayName: string;
  accessType: VillageRole;
  status: 'active' | 'revoked';
  familyViewerUids?: string[];
  joinedAt: string;
  updatedAt: string;
}

export interface VillageHubDoc {
  villageToken: string;
  ownerId: string;
  memberUids?: string[];
  familyUids?: string[];
  memberRoles?: Record<string, VillageRole>;
  babyName?: string;
  babyDob?: string;
  babyAge?: string;
  activeBabyId?: string;
  babyProfiles?: any[];
  fluidTarget?: number;
  allergenMatrix?: any[];
  vaccineSchedule?: any[];
  encryptedPayload?: string;
  updatedBy?: string;
  updatedAt: string;
}

export interface UserVillageIndexEntry {
  villageToken: string;
  villageOwnerId: string;
  babyName: string;
  role: VillageRole;
  isOwnChild: boolean;
  updatedAt: string;
}

export interface SharedCareLogsPayload {
  loggedMeals?: any[];
  feedingLogs?: any[];
  sleepLogs?: any[];
  diaperLogs?: any[];
  growthLogs?: any[];
  loggedMoods?: any[];
  publicObservations?: any[];
  activities?: any[];
  fluidMl?: number;
  hygieneLog?: Record<string, string>;
  sunlightToday?: number;
  teethingMap?: Record<string, any>;
  checkedMilestones?: string[];
  questTimeToday?: number;
  questLogs?: any[];
  readingLogs?: any[];
  scheduledMeals?: any[];
  scheduledActivities?: any[];
  scheduledMeds?: any[];
  reminders?: any[];
  memories?: any[];
  personalRecipes?: any[];
  weeklyPlan?: any;
  groceryChecked?: string[];
  updatedAt?: string;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_KEY_RE = /^[a-zA-Z0-9_-]{20,128}$/;

export function isValidFirestoreId(val: unknown): val is string {
  return typeof val === 'string' && VALID_ID_RE.test(val);
}

export function sanitizeFirestoreId(raw: string, prefix = 'log'): string {
  const cleaned = String(raw || '')
    .replaceAll(/[^a-zA-Z0-9_-]/g, '_')
    .replaceAll(/_+/g, '_')
    .slice(0, 110);
  if (cleaned && VALID_ID_RE.test(cleaned)) return cleaned;
  return `${prefix}_${Date.now().toString(36)}_${secureRandomToken(6)}`;
}

export function extractVillageInviteFromInput(rawInput: string): {
  villageToken: string | null;
  role: 'family' | 'nanny' | null;
  babyName: string | null;
  ownerId: string | null;
  encryptionKey: string | null;
} {
  const input = String(rawInput || '').trim();
  if (!input) return { villageToken: null, role: null, babyName: null, ownerId: null, encryptionKey: null };

  const hashIdx = input.lastIndexOf('#');
  const queryIdx = input.lastIndexOf('?');
  const splitIdx = Math.max(hashIdx, queryIdx);
  if (splitIdx >= 0 || input.includes('village=')) {
    const paramStr = splitIdx >= 0 ? input.slice(splitIdx + 1).split(/\s/)[0] : input.replace(/^[#?]{1,4}/, '');
    const params = new URLSearchParams(paramStr);
    const t = params.get('village');
    const r = params.get('role');
    const b = params.get('baby');
    const o = params.get('owner');
    const k = params.get('k');
    const role: 'family' | 'nanny' | null = r === 'family' || r === 'nanny' ? r : null;
    if (t && isValidFirestoreId(t)) {
      const validKey = k && VALID_KEY_RE.test(k) ? k : null;
      if (validKey) {
        setVillageEncryptionKey(t, validKey);
      }
      return {
        villageToken: t,
        role,
        babyName: b ? b.slice(0, 80) : null,
        ownerId: o && isValidFirestoreId(o) ? o : null,
        encryptionKey: validKey
      };
    }
    const tokenRegexMatch = input.match(/village=([a-zA-Z0-9_-]+)/i);
    const roleRegexMatch = input.match(/role=(family|nanny)/i);
    const ownerRegexMatch = input.match(/owner=([a-zA-Z0-9_-]+)/i);
    const keyRegexMatch = input.match(/(?:^|[?&#])k=([a-zA-Z0-9_-]+)/i);
    if (tokenRegexMatch?.[1] && isValidFirestoreId(tokenRegexMatch[1])) {
      const parsedRole = roleRegexMatch?.[1]?.toLowerCase();
      const parsedOwner = ownerRegexMatch?.[1];
      const parsedKey = keyRegexMatch?.[1] && VALID_KEY_RE.test(keyRegexMatch[1]) ? keyRegexMatch[1] : null;
      if (parsedKey) {
        setVillageEncryptionKey(tokenRegexMatch[1], parsedKey);
      }
      return {
        villageToken: tokenRegexMatch[1],
        role: parsedRole === 'family' || parsedRole === 'nanny' ? parsedRole : null,
        babyName: null,
        ownerId: parsedOwner && isValidFirestoreId(parsedOwner) ? parsedOwner : null,
        encryptionKey: parsedKey
      };
    }
  }

  return {
    villageToken: isValidFirestoreId(input) ? input : null,
    role: null,
    babyName: null,
    ownerId: null,
    encryptionKey: null
  };
}

export function parseVillageInviteFromUrl(): {
  villageToken: string | null;
  role: 'family' | 'nanny' | null;
  babyName: string | null;
  ownerId: string | null;
  encryptionKey: string | null;
} {
  if (typeof window === 'undefined') {
    return { villageToken: null, role: null, babyName: null, ownerId: null, encryptionKey: null };
  }
  const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash;
  const hashParams = new URLSearchParams(rawHash);
  const searchParams = new URLSearchParams(window.location.search);

  const token = hashParams.get('village') || searchParams.get('village');
  const rawRole = hashParams.get('role') || searchParams.get('role');
  const baby = hashParams.get('baby') || searchParams.get('baby');
  const owner = hashParams.get('owner') || searchParams.get('owner');
  const encKey = hashParams.get('k') || searchParams.get('k');

  const role: 'family' | 'nanny' | null =
    rawRole === 'family' || rawRole === 'nanny' ? rawRole : null;

  let decodedBaby: string | null = null;
  if (baby) {
    try {
      decodedBaby = decodeURIComponent(baby).slice(0, 80);
    } catch {
      decodedBaby = baby.slice(0, 80);
    }
  }

  const validToken = token && isValidFirestoreId(token) ? token : null;
  const validKey = encKey && VALID_KEY_RE.test(encKey) ? encKey : null;
  if (validToken && validKey) {
    setVillageEncryptionKey(validToken, validKey);
  }

  return {
    villageToken: validToken,
    role,
    babyName: decodedBaby,
    ownerId: owner && isValidFirestoreId(owner) ? owner : null,
    encryptionKey: validKey
  };
}

export function clearVillageInviteFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let changed = false;

    if (
      url.searchParams.has('village') ||
      url.searchParams.has('role') ||
      url.searchParams.has('baby') ||
      url.searchParams.has('owner') ||
      url.searchParams.has('k')
    ) {
      url.searchParams.delete('village');
      url.searchParams.delete('role');
      url.searchParams.delete('baby');
      url.searchParams.delete('owner');
      url.searchParams.delete('k');
      changed = true;
    }

    if (
      url.hash.includes('village=') ||
      url.hash.includes('role=') ||
      url.hash.includes('owner=') ||
      url.hash.includes('k=')
    ) {
      url.hash = '';
      changed = true;
    }

    if (changed) {
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  } catch (err) {
    console.warn('Could not clear invite URL parameters:', err);
  }
}

export function getStoredVillageToken(): string {
  try {
    const t = localStorage.getItem('ama_village_sync_token') || '';
    return isValidFirestoreId(t) ? t : '';
  } catch {
    return '';
  }
}

export interface VillageConnectionEntry {
  villageToken: string;
  villageOwnerId: string;
  babyName: string;
  babyAge?: string;
  babyDob?: string;
  role: VillageRole;
  isOwnChild?: boolean;
  addedAt: string;
  lastSyncedAt?: string;
}

export interface VillageLocalCacheSnapshot {
  villageToken: string;
  villageOwnerId: string;
  userRole: VillageRole;
  babyName: string;
  babyAge: string;
  babyDob: string;
  babyProfiles: any[];
  activeBabyId: string;
  loggedMeals: any[];
  feedingLogs: any[];
  sleepLogs: any[];
  diaperLogs: any[];
  growthLogs: any[];
  loggedMoods: any[];
  observationLogs: any[];
  activities: any[];
  fluidMl: number;
  fluidTarget: number;
  hygieneLog: Record<string, string>;
  sunlightToday: number;
  teethingMap: Record<string, any>;
  checkedMilestones: string[];
  questTimeToday: number;
  questLogs: any[];
  readingLogs: any[];
  scheduledMeals: any[];
  scheduledActivities: any[];
  scheduledMeds: any[];
  reminders: any[];
  memories: any[];
  personalRecipes: any[];
  weeklyPlan: any;
  groceryChecked: string[];
  allergenMatrix: any[];
  vaccineSchedule: any[];
  updatedAt: string;
}

const VILLAGE_CONNECTIONS_KEY = 'ama_village_connections';

export function loadVillageConnections(): VillageConnectionEntry[] {
  try {
    const raw = localStorage.getItem(VILLAGE_CONNECTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c) => c && isValidFirestoreId(c.villageToken));
  } catch {
    return [];
  }
}

export function saveVillageConnections(entries: VillageConnectionEntry[]): void {
  try {
    localStorage.setItem(VILLAGE_CONNECTIONS_KEY, JSON.stringify(entries.slice(0, 30)));
  } catch (err) {
    console.warn('Unable to save village connections:', err);
  }
}

export function upsertVillageConnectionEntry(entry: VillageConnectionEntry): VillageConnectionEntry[] {
  const existing = loadVillageConnections();
  const idx = existing.findIndex((c) => c.villageToken === entry.villageToken);
  const next = [...existing];
  if (idx >= 0) {
    next[idx] = {
      ...existing[idx],
      ...entry,
      isOwnChild: entry.isOwnChild !== undefined ? entry.isOwnChild : existing[idx].isOwnChild,
      villageOwnerId: entry.villageOwnerId || existing[idx].villageOwnerId,
      addedAt: existing[idx].addedAt || entry.addedAt
    };
  } else {
    next.unshift(entry);
  }
  saveVillageConnections(next);
  return next;
}

export function removeVillageConnectionEntry(villageToken: string): VillageConnectionEntry[] {
  const next = loadVillageConnections().filter((c) => c.villageToken !== villageToken);
  saveVillageConnections(next);
  try {
    localStorage.removeItem(`ama_village_cache_${villageToken}`);
  } catch (err) {
    console.warn('Unable to clear village cache:', err);
  }
  return next;
}

export function saveVillageLocalCache(villageToken: string, snapshot: VillageLocalCacheSnapshot): void {
  if (!isValidFirestoreId(villageToken)) return;
  try {
    localStorage.setItem(`ama_village_cache_${villageToken}`, JSON.stringify(snapshot));
  } catch (err) {
    console.warn('Unable to persist village cache:', err);
  }
}

export function loadVillageLocalCache(villageToken: string): VillageLocalCacheSnapshot | null {
  if (!isValidFirestoreId(villageToken)) return null;
  try {
    const raw = localStorage.getItem(`ama_village_cache_${villageToken}`);
    if (!raw) return null;
    return JSON.parse(raw) as VillageLocalCacheSnapshot;
  } catch {
    return null;
  }
}

export function generateNewVillageToken(babyName: string, uid?: string): string {
  const cleanBaby = (babyName || 'BABY').replaceAll(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 12) || 'BABY';
  const uidPart = (uid || 'HUB').replaceAll(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'HUB';
  const suffix = `${Date.now().toString(36).slice(-4)}${secureRandomToken(4)}`.toUpperCase();
  return sanitizeFirestoreId(`VILLAGE_${cleanBaby}_${uidPart}_${suffix}`, 'VILLAGE');
}

export function ensureVillageToken(babyName: string, uid?: string): string {
  const existing = getStoredVillageToken();
  if (existing) return existing;
  const generated = generateNewVillageToken(babyName, uid);
  try {
    localStorage.setItem('ama_village_sync_token', generated);
  } catch (err) {
    console.warn('Unable to persist village token:', err);
  }
  return generated;
}

export function clearStoredVillageConnection() {
  try {
    localStorage.removeItem('ama_village_sync_token');
    localStorage.removeItem('ama_village_owner_id');
  } catch (err) {
    console.warn('Unable to clear village connection keys:', err);
  }
}

export function resolveVillageOwnerId(explicitOwnerId?: string | null, villageToken?: string): string {
  if (explicitOwnerId && isValidFirestoreId(explicitOwnerId)) {
    return explicitOwnerId;
  }
  if (villageToken && isValidFirestoreId(villageToken)) {
    const matched = loadVillageConnections().find((c) => c.villageToken === villageToken);
    if (matched?.villageOwnerId && isValidFirestoreId(matched.villageOwnerId)) {
      return matched.villageOwnerId;
    }
  }
  try {
    const stored = localStorage.getItem('ama_village_owner_id') || '';
    if (isValidFirestoreId(stored)) return stored;
  } catch {
    // ignore storage read issues
  }
  return '';
}

export function buildUserVillageIndex(entries: VillageConnectionEntry[]): {
  villageIndex: Record<string, UserVillageIndexEntry>;
  ownedVillageIds: string[];
  joinedVillageIds: string[];
} {
  const villageIndex: Record<string, UserVillageIndexEntry> = {};
  const ownedVillageIds: string[] = [];
  const joinedVillageIds: string[] = [];
  const limited = (entries || []).filter((e) => e && isValidFirestoreId(e.villageToken)).slice(0, 25);

  for (const e of limited) {
    const isOwn = Boolean(e.isOwnChild || e.role === 'admin');
    villageIndex[e.villageToken] = {
      villageToken: e.villageToken,
      villageOwnerId: isValidFirestoreId(e.villageOwnerId) ? e.villageOwnerId : '',
      babyName: String(e.babyName || 'Baby').slice(0, 80),
      role: e.role,
      isOwnChild: isOwn,
      updatedAt: String(e.lastSyncedAt || e.addedAt || new Date().toISOString()).slice(0, 64),
    };
    if (isOwn) {
      if (!ownedVillageIds.includes(e.villageToken)) ownedVillageIds.push(e.villageToken);
    } else if (!joinedVillageIds.includes(e.villageToken)) {
      joinedVillageIds.push(e.villageToken);
    }
  }

  return { villageIndex, ownedVillageIds, joinedVillageIds };
}

export function villageDocRef(villageToken: string) {
  return doc(db, 'villages', villageToken);
}

export function villageSubDocRef(villageToken: string, subcollection: string, docId: string) {
  return doc(db, 'villages', villageToken, subcollection, docId);
}

export function villageSubColRef(villageToken: string, subcollection: string) {
  return collection(db, 'villages', villageToken, subcollection);
}

export async function listUserVillages(userId: string): Promise<VillageHubDoc[]> {
  if (!isValidFirestoreId(userId)) return [];
  try {
    const [memberSnap, ownerSnap] = await Promise.all([
      getDocs(query(collection(db, 'villages'), where('memberUids', 'array-contains', userId), limit(30))),
      getDocs(query(collection(db, 'villages'), where('ownerId', '==', userId), limit(30))),
    ]);
    const map = new Map<string, VillageHubDoc>();
    ownerSnap.docs.forEach((d) => {
      const data = d.data() as VillageHubDoc;
      if (data?.villageToken) map.set(data.villageToken, data);
    });
    memberSnap.docs.forEach((d) => {
      const data = d.data() as VillageHubDoc;
      if (data?.villageToken) map.set(data.villageToken, data);
    });
    return Array.from(map.values());
  } catch (err) {
    console.warn('Unable to list user villages:', err);
    return [];
  }
}

export const listOwnedVillages = listUserVillages;

/**
 * Ensures the top-level village spoke doc (/villages/{villageToken})
 * and the signed-in user's member doc exist with their dynamic accessType.
 */
export async function ensureVillageConnection(params: {
  villageToken: string;
  villageOwnerId?: string;
  user: FirebaseUser;
  displayName: string;
  requestedRole?: VillageRole | null;
  allowCreateIfMissing?: boolean;
  babyName?: string;
  babyDob?: string;
  babyAge?: string;
  fluidTarget?: number;
}): Promise<{
  village: VillageHubDoc | null;
  member: VillageMemberRecord | null;
  notFound?: boolean;
}> {
  const {
    villageToken,
    user,
    displayName,
    requestedRole,
    allowCreateIfMissing,
    babyName,
    babyDob,
    babyAge,
    fluidTarget
  } = params;
  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(user.uid)) {
    return { village: null, member: null };
  }

  const shouldCreateIfMissing =
    allowCreateIfMissing !== undefined
      ? allowCreateIfMissing
      : requestedRole !== 'family' && requestedRole !== 'nanny';

  const nowIso = new Date().toISOString();
  const safeName = (displayName || user.displayName || 'Caregiver').trim().slice(0, 80) || 'Caregiver';
  const villageRef = villageDocRef(villageToken);

  let villageSnap;
  try {
    villageSnap = await getDoc(villageRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `villages/${villageToken}`);
    return { village: null, member: null };
  }

  let villageData: VillageHubDoc;
  if (!villageSnap.exists()) {
    if (!shouldCreateIfMissing) {
      return { village: null, member: null, notFound: true };
    }
    villageData = {
      villageToken,
      ownerId: user.uid,
      memberUids: [user.uid],
      familyUids: [user.uid],
      memberRoles: { [user.uid]: 'admin' },
      babyName: (babyName || 'Baby').slice(0, 80),
      ...(babyDob ? { babyDob: String(babyDob).slice(0, 32) } : {}),
      ...(babyAge ? { babyAge: String(babyAge).slice(0, 40) } : {}),
      ...(typeof fluidTarget === 'number' ? { fluidTarget } : {}),
      updatedBy: user.uid,
      updatedAt: nowIso
    };
    try {
      await setDoc(villageRef, villageData);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `villages/${villageToken}`);
      return { village: null, member: null };
    }
  } else {
    villageData = villageSnap.data() as VillageHubDoc;
  }

  try {
    const safeToken = /^[a-zA-Z0-9_-]{1,128}$/.test(villageToken) ? villageToken : '';
    const safeOwnerId = typeof villageData.ownerId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(villageData.ownerId)
      ? villageData.ownerId
      : '';
    if (safeToken) localStorage.setItem('ama_village_sync_token', safeToken);
    if (safeOwnerId) localStorage.setItem('ama_village_owner_id', safeOwnerId);
  } catch (err) {
    console.warn('Unable to store active village connection:', err);
  }

  const memberRef = villageSubDocRef(villageToken, 'members', user.uid);
  let memberSnap;
  try {
    memberSnap = await getDoc(memberRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `villages/${villageToken}/members/${user.uid}`);
    return { village: villageData, member: null };
  }

  if (!memberSnap.exists()) {
    let assignedRole: VillageRole = 'family';
    if (villageData.ownerId === user.uid) {
      assignedRole = 'admin';
    } else if (requestedRole === 'nanny') {
      assignedRole = 'nanny';
    }

    const newMember: VillageMemberRecord = {
      id: user.uid,
      uid: user.uid,
      villageToken,
      villageOwnerId: villageData.ownerId,
      displayName: safeName,
      accessType: assignedRole,
      status: 'active',
      familyViewerUids: Array.from(new Set([villageData.ownerId, ...(assignedRole !== 'nanny' ? [user.uid] : [])])).slice(0, 25),
      joinedAt: nowIso,
      updatedAt: nowIso
    };

    try {
      await setDoc(memberRef, newMember);
      // Register member in top-level village spoke arrays so user's devices can discover this village via /villages
      try {
        const hubJoinPatch: Record<string, any> = {
          memberUids: arrayUnion(user.uid),
          updatedBy: user.uid,
          updatedAt: nowIso,
        };
        if (assignedRole !== 'nanny') {
          hubJoinPatch.familyUids = arrayUnion(user.uid);
        }
        await updateDoc(villageRef, hubJoinPatch);
      } catch (joinPatchErr) {
        console.warn('Village memberUids registration warning:', joinPatchErr);
      }
      return { village: villageData, member: newMember };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `villages/${villageToken}/members/${user.uid}`);
      return { village: villageData, member: null };
    }
  }

  const existingMember = memberSnap.data() as VillageMemberRecord;
  if (existingMember.status === 'active') {
    const missingMemberUid = !Array.isArray(villageData.memberUids) || !villageData.memberUids.includes(user.uid);
    const missingFamilyUid =
      existingMember.accessType !== 'nanny' &&
      (!Array.isArray(villageData.familyUids) || !villageData.familyUids.includes(user.uid));
    if (missingMemberUid || missingFamilyUid) {
      try {
        const hubJoinPatch: Record<string, any> = {
          memberUids: arrayUnion(user.uid),
          updatedBy: user.uid,
          updatedAt: nowIso,
        };
        if (existingMember.accessType !== 'nanny') {
          hubJoinPatch.familyUids = arrayUnion(user.uid);
        }
        await updateDoc(villageRef, hubJoinPatch);
      } catch (err) {
        console.warn('Village memberUids backfill warning:', err);
      }
    }
  }

  // Refresh displayName if needed while keeping existing accessType & status intact
  if (existingMember.status === 'active' && existingMember.displayName !== safeName) {
    try {
      await updateDoc(memberRef, { displayName: safeName, updatedAt: nowIso });
    } catch (err) {
      console.warn('Unable to refresh member display name:', err);
    }
  }

  return { village: villageData, member: existingMember };
}

/**
 * Updates a village member's accessType or status (Owner/Admin only) and syncs viewerUids on recent logs.
 */
export async function updateVillageMemberAccess(params: {
  villageToken: string;
  villageOwnerId?: string;
  targetUid: string;
  accessType?: VillageRole;
  status?: 'active' | 'revoked';
}): Promise<void> {
  const { villageToken, targetUid, accessType, status } = params;
  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(targetUid)) return;
  const memberRef = villageSubDocRef(villageToken, 'members', targetUid);
  const nowIso = new Date().toISOString();
  const updates: Record<string, any> = { updatedAt: nowIso };
  if (accessType) updates.accessType = accessType;
  if (status) updates.status = status;

  try {
    await updateDoc(memberRef, updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `villages/${villageToken}/members/${targetUid}`);
  }
}

/**
 * Syncs viewerUids / familyUids arrays across members, logs, family_diary, and caregiver_shifts
 * whenever an admin's device sees membership changes so every connected user dynamically gains or loses query access.
 */
export async function propagateVillagePermissions(params: {
  villageToken: string;
  villageOwnerId: string;
  members: VillageMemberRecord[];
}): Promise<void> {
  const { villageToken, villageOwnerId, members } = params;
  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(villageOwnerId)) return;

  const activeUids = Array.from(
    new Set([villageOwnerId, ...members.filter(m => m.status === 'active').map(m => m.uid)])
  ).slice(0, 25);

  const familyUids = Array.from(
    new Set([
      villageOwnerId,
      ...members.filter(m => m.status === 'active' && m.accessType !== 'nanny').map(m => m.uid)
    ])
  ).slice(0, 25);

  const nowIso = new Date().toISOString();

  const memberRoles: Record<string, VillageRole> = { [villageOwnerId]: 'admin' };
  members
    .filter((m) => m.status === 'active' && isValidFirestoreId(m.uid))
    .slice(0, 24)
    .forEach((m) => {
      memberRoles[m.uid] = m.uid === villageOwnerId ? 'admin' : m.accessType;
    });

  // 0. Sync top-level /villages/{villageToken} membership arrays & roles map
  try {
    await updateDoc(villageDocRef(villageToken), {
      memberUids: activeUids,
      familyUids,
      memberRoles,
      updatedBy: villageOwnerId,
      updatedAt: nowIso
    });
  } catch (err) {
    console.warn('Unable to sync top-level village memberUids/memberRoles:', err);
  }

  // 1. Update familyViewerUids on member directory docs so family members can see directory
  await Promise.all(
    members.map(async (m) => {
      const current = Array.isArray(m.familyViewerUids) ? m.familyViewerUids : [];
      if (JSON.stringify(current) !== JSON.stringify(familyUids)) {
        try {
          await updateDoc(villageSubDocRef(villageToken, 'members', m.uid), {
            familyViewerUids: familyUids,
            updatedAt: nowIso
          });
        } catch (err) {
          console.warn('Unable to sync member familyViewerUids:', err);
        }
      }
    })
  );

  try {
    const logsSnap = await getDocs(
      query(villageSubColRef(villageToken, 'logs'), where('villageOwnerId', '==', villageOwnerId))
    );
    await Promise.all(
      logsSnap.docs.map(async (d) => {
        const data = d.data();
        const curr = Array.isArray(data.viewerUids) ? data.viewerUids : [];
        if (JSON.stringify(curr) !== JSON.stringify(activeUids)) {
          try {
            await updateDoc(d.ref, { viewerUids: activeUids, updatedAt: nowIso });
          } catch (err) {
            console.warn('Unable to patch log viewerUids:', err);
          }
        }
      })
    );
  } catch (err) {
    console.warn('Unable to propagate log viewerUids:', err);
  }

  try {
    const diarySnap = await getDocs(
      query(villageSubColRef(villageToken, 'family_diary'), where('villageOwnerId', '==', villageOwnerId))
    );
    await Promise.all(
      diarySnap.docs.map(async (d) => {
        const data = d.data();
        const curr = Array.isArray(data.familyUids) ? data.familyUids : [];
        if (JSON.stringify(curr) !== JSON.stringify(familyUids)) {
          try {
            await updateDoc(d.ref, { familyUids, updatedAt: nowIso });
          } catch (err) {
            console.warn('Unable to patch diary familyUids:', err);
          }
        }
      })
    );
  } catch (err) {
    console.warn('Unable to propagate diary familyUids:', err);
  }

  try {
    const shiftsSnap = await getDocs(
      query(collection(db, 'caregiver_shifts'), where('villageOwnerId', '==', villageOwnerId))
    );
    await Promise.all(
      shiftsSnap.docs.map(async (d) => {
        const data = d.data();
        if (data.villageToken && data.villageToken !== villageToken) return;
        const curr = Array.from(new Set([...familyUids, data.caregiverId].filter(Boolean))).slice(0, 25);
        const existing = Array.isArray(data.viewerUids) ? data.viewerUids : [];
        if (JSON.stringify(existing) !== JSON.stringify(curr)) {
          try {
            await updateDoc(d.ref, { viewerUids: curr });
          } catch (err) {
            console.warn('Unable to patch caregiver shift viewerUids:', err);
          }
        }
      })
    );
  } catch (err) {
    console.warn('Unable to propagate shift viewerUids:', err);
  }
}

/**
 * Strips heavy/oversized fields and undefined values from a Firestore map payload
 * so it stays cleanly within firebase-blueprint.json bounds (<= 40 keys).
 */
function sanitizePayloadMap(raw: Record<string, any>, logType?: VillageLogType): Record<string, any> {
  const clean: Record<string, any> = {};
  const keys = Object.keys(raw || {}).slice(0, 40);
  for (const k of keys) {
    const v = raw[k];
    if (v === undefined) continue;
    if (typeof v === 'string') {
      if (
        logType === 'memory' &&
        (k === 'url' || k === 'image') &&
        (v.startsWith('data:image/') || v.startsWith('https://') || v.startsWith('http://'))
      ) {
        // Store the complete base64 image link in its own memory document (<< 1 MB limit) without corrupting truncation
        clean[k] = v.length <= 650_000 ? v : '';
      } else {
        // Avoid writing giant raw base64 blobs into general log docs
        clean[k] = v.length > 40000 ? v.slice(0, 40000) : v;
      }
    } else if (v === null || typeof v === 'number' || typeof v === 'boolean' || Array.isArray(v) || typeof v === 'object') {
      clean[k] = v;
    }
  }
  return clean;
}

async function loadPreservedDocMeta(
  docRef: ReturnType<typeof villageSubDocRef>,
  fallbackAuthorId: string,
  fallbackCreatedAt: string
): Promise<{ authorId: string; createdAt: string }> {
  let authorId = fallbackAuthorId;
  let createdAt = fallbackCreatedAt;
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (isValidFirestoreId(existingData?.authorId)) authorId = existingData.authorId;
      if (typeof existingData?.createdAt === 'string' && existingData.createdAt) {
        createdAt = existingData.createdAt.slice(0, 64);
      }
    }
  } catch {
    // Proceed with defaults if read check is unavailable
  }
  return { authorId, createdAt };
}

export async function upsertVillageBabyLog(params: {
  villageToken: string;
  villageOwnerId: string;
  userId: string;
  authorName: string;
  authorRole: VillageRole;
  logType: VillageLogType;
  logId: string;
  date?: string;
  timestamp: string;
  viewerUids: string[];
  payload: Record<string, any>;
  babyId?: string;
}): Promise<void> {
  const {
    villageToken,
    villageOwnerId,
    userId,
    authorName,
    authorRole,
    logType,
    logId,
    date,
    timestamp,
    viewerUids,
    payload,
    babyId
  } = params;

  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(villageOwnerId) || !isValidFirestoreId(userId)) {
    return;
  }

  // Respect RBAC: Nannies cannot write growth, milestone, or vaccine logs
  if (authorRole === 'nanny' && (logType === 'growth' || logType === 'milestone' || logType === 'vaccine')) {
    return;
  }

  const safeId = sanitizeFirestoreId(logId, logType);
  const nowIso = new Date().toISOString();
  const boundedViewers = Array.from(new Set([villageOwnerId, userId, ...viewerUids])).filter(isValidFirestoreId).slice(0, 25);

  const docRef = villageSubDocRef(villageToken, 'logs', safeId);
  const { authorId: preservedAuthorId, createdAt: preservedCreatedAt } = await loadPreservedDocMeta(docRef, userId, nowIso);

  const docBody: Record<string, any> = {
    id: safeId,
    villageToken,
    villageOwnerId,
    ...(babyId ? { babyId: String(babyId).slice(0, 80) } : {}),
    logType,
    authorId: preservedAuthorId,
    authorName: (authorName || 'Caregiver').trim().slice(0, 80) || 'Caregiver',
    authorRole,
    ...(date ? { date: String(date).slice(0, 64) } : {}),
    timestamp: String(timestamp || nowIso).slice(0, 64),
    viewerUids: boundedViewers,
    payload: sanitizePayloadMap(payload, logType),
    createdAt: preservedCreatedAt,
    updatedAt: nowIso
  };

  try {
    await setDoc(docRef, docBody);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `villages/${villageToken}/logs/${safeId}`);
  }
}

export async function deleteVillageBabyLog(villageToken: string, logId: string, _villageOwnerId?: string): Promise<void> {
  if (!isValidFirestoreId(villageToken)) return;
  const safeId = sanitizeFirestoreId(logId);
  try {
    await deleteDoc(villageSubDocRef(villageToken, 'logs', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `villages/${villageToken}/logs/${safeId}`);
  }
}

export async function upsertVillageFamilyDiaryEntry(params: {
  villageToken: string;
  villageOwnerId: string;
  userId: string;
  authorName: string;
  authorRole: VillageRole;
  entryId: string;
  date?: string;
  timestamp: string;
  familyUids: string[];
  payload: Record<string, any>;
}): Promise<void> {
  const { villageToken, villageOwnerId, userId, authorName, authorRole, entryId, date, timestamp, familyUids, payload } = params;
  if (authorRole === 'nanny') return;
  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(villageOwnerId) || !isValidFirestoreId(userId)) return;

  const safeId = sanitizeFirestoreId(entryId, 'diary');
  const nowIso = new Date().toISOString();
  const boundedFamily = Array.from(new Set([villageOwnerId, userId, ...familyUids])).filter(isValidFirestoreId).slice(0, 25);

  const docRef = villageSubDocRef(villageToken, 'family_diary', safeId);
  const { authorId: preservedAuthorId, createdAt: preservedCreatedAt } = await loadPreservedDocMeta(docRef, userId, nowIso);

  const docBody: Record<string, any> = {
    id: safeId,
    villageToken,
    villageOwnerId,
    authorId: preservedAuthorId,
    authorName: (authorName || 'Parent').trim().slice(0, 80) || 'Parent',
    familyUids: boundedFamily,
    ...(date ? { date: String(date).slice(0, 64) } : {}),
    timestamp: String(timestamp || nowIso).slice(0, 64),
    payload: sanitizePayloadMap(payload),
    createdAt: preservedCreatedAt,
    updatedAt: nowIso
  };

  try {
    await setDoc(docRef, docBody);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `villages/${villageToken}/family_diary/${safeId}`);
  }
}

export async function pushSharedLogsSnapshot(params: {
  villageToken: string;
  villageOwnerId: string;
  userId: string;
  role: VillageRole;
  payload: SharedCareLogsPayload;
}): Promise<void> {
  const { villageToken, villageOwnerId, userId, role, payload } = params;
  if (role === 'nanny') return;
  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(villageOwnerId) || !isValidFirestoreId(userId)) return;

  const nowIso = new Date().toISOString();
  // Keep memories compact in shared snapshot (full base64 links live in /villages/{token}/logs/{logId})
  const compactMemories = stripHeavyMemoryImagesForSummary(payload.memories || []);

  const sanitizedPayload: Record<string, any> = {
    loggedMeals: (payload.loggedMeals || []).slice(0, 150),
    feedingLogs: (payload.feedingLogs || []).slice(0, 150),
    sleepLogs: (payload.sleepLogs || []).slice(0, 150),
    diaperLogs: (payload.diaperLogs || []).slice(0, 150),
    growthLogs: (payload.growthLogs || []).slice(0, 100),
    loggedMoods: (payload.loggedMoods || []).slice(0, 150),
    publicObservations: (payload.publicObservations || []).slice(0, 100),
    activities: (payload.activities || []).slice(0, 60),
    fluidMl: typeof payload.fluidMl === 'number' ? payload.fluidMl : 0,
    hygieneLog: payload.hygieneLog || {},
    sunlightToday: typeof payload.sunlightToday === 'number' ? payload.sunlightToday : 0,
    teethingMap: payload.teethingMap || {},
    checkedMilestones: (payload.checkedMilestones || []).slice(0, 100),
    questTimeToday: typeof payload.questTimeToday === 'number' ? payload.questTimeToday : 0,
    questLogs: (payload.questLogs || []).slice(0, 100),
    readingLogs: (payload.readingLogs || []).slice(0, 100),
    scheduledMeals: (payload.scheduledMeals || []).slice(0, 80),
    scheduledActivities: (payload.scheduledActivities || []).slice(0, 80),
    scheduledMeds: (payload.scheduledMeds || []).slice(0, 80),
    reminders: (payload.reminders || []).slice(0, 60),
    memories: compactMemories,
    personalRecipes: (payload.personalRecipes || []).slice(0, 40),
    weeklyPlan: payload.weeklyPlan || {},
    groceryChecked: (payload.groceryChecked || []).slice(0, 80),
    updatedAt: nowIso
  };

  try {
    await setDoc(villageSubDocRef(villageToken, 'shared_logs', 'latest'), {
      villageToken,
      villageOwnerId,
      payload: sanitizedPayload,
      updatedBy: userId,
      updatedAt: nowIso
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `villages/${villageToken}/shared_logs/latest`);
  }
}

export async function pushFamilyDiarySnapshot(params: {
  villageToken: string;
  villageOwnerId: string;
  userId: string;
  role: VillageRole;
  privateDiaryEntries: any[];
}): Promise<void> {
  const { villageToken, villageOwnerId, userId, role, privateDiaryEntries } = params;
  if (role === 'nanny') return;
  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(villageOwnerId) || !isValidFirestoreId(userId)) return;

  const nowIso = new Date().toISOString();
  try {
    await setDoc(villageSubDocRef(villageToken, 'family_state', 'latest'), {
      villageToken,
      villageOwnerId,
      payload: {
        privateDiaryEntries: (privateDiaryEntries || []).slice(0, 150),
        updatedAt: nowIso
      },
      updatedBy: userId,
      updatedAt: nowIso
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `villages/${villageToken}/family_state/latest`);
  }
}

export async function updateVillageHubMetadata(params: {
  villageToken: string;
  villageOwnerId?: string;
  userId: string;
  role: VillageRole;
  updates: Partial<Omit<VillageHubDoc, 'villageToken' | 'ownerId'>>;
}): Promise<void> {
  const { villageToken, userId, role, updates } = params;
  if (role === 'nanny') return;
  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(userId)) return;

  const allowed: Record<string, any> = {
    updatedBy: userId,
    updatedAt: new Date().toISOString()
  };
  if (updates.babyName !== undefined) allowed.babyName = String(updates.babyName).slice(0, 80);
  if (updates.babyDob !== undefined) allowed.babyDob = String(updates.babyDob).slice(0, 32);
  if (updates.babyAge !== undefined) allowed.babyAge = String(updates.babyAge).slice(0, 40);
  if (updates.activeBabyId !== undefined) allowed.activeBabyId = String(updates.activeBabyId).slice(0, 80);
  if (Array.isArray(updates.babyProfiles)) allowed.babyProfiles = updates.babyProfiles.slice(0, 10);
  if (typeof updates.fluidTarget === 'number') allowed.fluidTarget = Math.max(0, Math.min(5000, updates.fluidTarget));
  if (Array.isArray(updates.allergenMatrix)) allowed.allergenMatrix = updates.allergenMatrix.slice(0, 50);
  if (Array.isArray(updates.vaccineSchedule)) allowed.vaccineSchedule = updates.vaccineSchedule.slice(0, 80);
  if (updates.encryptedPayload !== undefined) allowed.encryptedPayload = String(updates.encryptedPayload);

  try {
    await updateDoc(villageDocRef(villageToken), allowed);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `villages/${villageToken}`);
  }
}

/**
 * Computes a deterministic Firestore doc ID for any baby log item so repeated syncs are idempotent.
 */
export function getStableLogId(logType: VillageLogType, item: any, fallbackIndex = 0): string {
  if (item?.id && isValidFirestoreId(String(item.id))) {
    return `${logType}_${String(item.id)}`.slice(0, 120);
  }
  const rawKey = `${item?.timestamp || item?.date || item?.exactTime || item?.start || item?.title || item?.name || fallbackIndex}`;
  let hash = 0;
  for (let i = 0; i < rawKey.length; i++) {
    hash = Math.trunc((hash << 5) - hash + rawKey.charCodeAt(i));
  }
  return sanitizeFirestoreId(`${logType}_${Math.abs(hash).toString(36)}_${fallbackIndex}`, logType);
}

/**
 * Merges incoming Firestore granular log docs with an existing local array without duplicating entries.
 */
export function mergeLogArraysByIdentity<T extends Record<string, any>>(
  baseList: T[],
  incomingDocs: Array<{ docId: string; payload: T }>
): T[] {
  const map = new Map<string, T>();
  const keyOf = (item: any, idx: number) =>
    String(item?.id || item?.exactTime || item?.timestamp || `${item?.date || ''}_${item?.time || ''}_${item?.title || item?.mood || idx}`);

  (baseList || []).forEach((item, idx) => {
    if (!item) return;
    map.set(keyOf(item, idx), item);
  });

  incomingDocs.forEach(({ docId, payload }) => {
    if (!payload) return;
    const itemId = payload.id || docId;
    const key = keyOf({ ...payload, id: itemId }, 0);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...payload, id: itemId });
    } else {
      const existingTs = new Date(existing.updatedAt || existing.timestamp || existing.date || 0).getTime() || 0;
      const incomingTs = new Date(payload.updatedAt || payload.timestamp || payload.date || 0).getTime() || 0;
      const merged: Record<string, any> =
        incomingTs >= existingTs ? { ...existing, ...payload, id: itemId } : { ...payload, ...existing, id: itemId };
      const existingUrl = typeof existing.url === 'string' && existing.url.trim() ? existing.url : '';
      const incomingUrl = typeof payload.url === 'string' && payload.url.trim() ? payload.url : '';
      if (existingUrl || incomingUrl) {
        merged.url = incomingUrl || existingUrl;
        merged.hasImage = true;
      }
      map.set(key, merged as T);
    }
  });

  return Array.from(map.values());
}

export function subscribeToVillageRealtime(params: {
  villageToken: string;
  userId: string;
  villageOwnerId: string;
  role: VillageRole;
  onHubUpdate: (hub: VillageHubDoc) => void;
  onSelfMemberUpdate: (member: VillageMemberRecord) => void;
  onMembersListUpdate: (members: VillageMemberRecord[]) => void;
  onSharedSnapshotUpdate: (bundle: SharedCareLogsPayload, updatedBy: string, updatedAt: string) => void;
  onLogsUpdate: (logs: Array<{ id: string; logType: VillageLogType; payload: any; updatedAt: string; authorId: string }>) => void;
  onFamilyDiarySnapshotUpdate: (entries: any[], updatedBy: string, updatedAt: string) => void;
  onFamilyDiaryDocsUpdate: (entries: Array<{ id: string; payload: any; updatedAt: string }>) => void;
}): () => void {
  const {
    villageToken,
    userId,
    villageOwnerId,
    role,
    onHubUpdate,
    onSelfMemberUpdate,
    onMembersListUpdate,
    onSharedSnapshotUpdate,
    onLogsUpdate,
    onFamilyDiarySnapshotUpdate,
    onFamilyDiaryDocsUpdate
  } = params;

  const unsubs: Unsubscribe[] = [];
  if (!isValidFirestoreId(villageToken) || !isValidFirestoreId(userId) || !isValidFirestoreId(villageOwnerId)) {
    return () => {};
  }

  // 1. Hub Metadata
  unsubs.push(
    onSnapshot(
      villageDocRef(villageToken),
      (snap) => {
        if (snap.exists()) {
          onHubUpdate(snap.data() as VillageHubDoc);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `villages/${villageToken}`);
        } catch (loggedErr) {
          console.warn('Village hub listener warning:', loggedErr);
        }
      }
    )
  );

  // 2. Self Member Record (Dynamic Access Type & Revocation Listener)
  unsubs.push(
    onSnapshot(
      villageSubDocRef(villageToken, 'members', userId),
      (snap) => {
        if (snap.exists()) {
          onSelfMemberUpdate(snap.data() as VillageMemberRecord);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `villages/${villageToken}/members/${userId}`);
        } catch (loggedErr) {
          console.warn('Village member listener warning:', loggedErr);
        }
      }
    )
  );

  // 3. Members Directory (Admin / Family only)
  if (role === 'admin' || role === 'family') {
    const membersQuery =
      villageOwnerId === userId
        ? query(villageSubColRef(villageToken, 'members'), where('villageOwnerId', '==', villageOwnerId))
        : query(villageSubColRef(villageToken, 'members'), where('familyViewerUids', 'array-contains', userId));

    unsubs.push(
      onSnapshot(
        membersQuery,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as VillageMemberRecord);
          onMembersListUpdate(list);
        },
        (err) => {
          console.warn('Members directory listener warning:', err);
        }
      )
    );
  }

  // 4. Shared Care Catch-up Snapshot (All Active Roles)
  unsubs.push(
    onSnapshot(
      villageSubDocRef(villageToken, 'shared_logs', 'latest'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as any;
          if (data?.payload) {
            onSharedSnapshotUpdate(data.payload as SharedCareLogsPayload, data.updatedBy || '', data.updatedAt || '');
          }
        }
      },
      (err) => {
        console.warn('Shared logs snapshot listener warning:', err);
      }
    )
  );

  // 5. Real-time Granular Baby Logs Collection (All Active Roles)
  const logsQuery = query(
    villageSubColRef(villageToken, 'logs'),
    where('viewerUids', 'array-contains', userId)
  );
  unsubs.push(
    onSnapshot(
      logsQuery,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data() as any;
          return {
            id: d.id,
            logType: data.logType as VillageLogType,
            payload: data.payload || {},
            updatedAt: data.updatedAt || '',
            authorId: data.authorId || ''
          };
        });
        onLogsUpdate(items);
      },
      (err) => {
        console.warn('Village logs query warning:', err);
      }
    )
  );

  // 6. Shielded Family Diary (ONLY Admin & Family — NEVER Nanny)
  if (role === 'admin' || role === 'family') {
    unsubs.push(
      onSnapshot(
        villageSubDocRef(villageToken, 'family_state', 'latest'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as any;
            if (Array.isArray(data?.payload?.privateDiaryEntries)) {
              onFamilyDiarySnapshotUpdate(
                data.payload.privateDiaryEntries,
                data.updatedBy || '',
                data.updatedAt || ''
              );
            }
          }
        },
        (err) => {
          console.warn('Family state snapshot warning:', err);
        }
      )
    );

    const familyDiaryQuery = query(
      villageSubColRef(villageToken, 'family_diary'),
      where('familyUids', 'array-contains', userId)
    );
    unsubs.push(
      onSnapshot(
        familyDiaryQuery,
        (snap) => {
          const entries = snap.docs.map((d) => {
            const data = d.data() as any;
            return {
              id: d.id,
              payload: data.payload || {},
              updatedAt: data.updatedAt || ''
            };
          });
          onFamilyDiaryDocsUpdate(entries);
        },
        (err) => {
          console.warn('Family diary listener warning:', err);
        }
      )
    );
  }

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch (err) {
        console.warn('Village listener unsubscribe warning:', err);
      }
    });
  };
}
