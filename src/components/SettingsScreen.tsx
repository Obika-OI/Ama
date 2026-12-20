import React, { useState } from 'react';
import { ChevronLeft, ChevronDown, ChevronUp, UserCheck, ShieldCheck, FileCode, Lock, Copy, LogOut, AlertCircle, RefreshCw, QrCode, Users, CheckCircle2, Link, BookOpen, X, MapPin, Download, KeyRound } from 'lucide-react';
import { OfflineQrCode } from './OfflineQrCode';
import {
  calculateBabyAge,
  encryptStringAsync,
  decryptStringAsync,
  getOrCreateVillageEncryptionKey,
  setVillageEncryptionKey,
  isNonExtractableKeyVerified,
  encryptWithNonExtractableKey,
  decryptWithNonExtractableKey,
  pingZkExtension,
  getZeroKnowledgeExtensionMode,
  setZeroKnowledgeExtensionMode,
  wrapKeysWithPassphrase,
  unwrapKeysWithPassphrase,
  getZeroKnowledgeWrappedMode,
  setZeroKnowledgeWrappedMode,
  getCachedWrappedBundleEnvelope,
  setCachedWrappedBundleEnvelope,
  exportAllEncryptionKeys,
  importEncryptionKeys,
  type ZkExtensionStatus,
} from '../utils/helpers';
import { motion, AnimatePresence } from 'motion/react';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { GlobalLocation, GlobalLocationPickerModal, POPULAR_GLOBAL_LOCATIONS } from './GlobalLocationPickerModal';
import { createSecureId } from '../utils/ids';
import { sanitizeStorageDate, sanitizeStorageText, sanitizeStorageToken, setSafeJsonStorageItem, setSafeStorageItem } from '../utils/safeStorage';
import { apiFetch, apiFetchOfflineResilient } from '../utils/apiClient';
import {
  VillageMemberRecord,
  VillageRole,
  VillageConnectionEntry,
  extractVillageInviteFromInput,
  ensureVillageToken,
  ensureVillageConnection,
  pushSharedLogsSnapshot,
  updateVillageHubMetadata
} from '../utils/villageSync';

const ACTIVE_ROLE_LABEL: Record<string, string> = {
  admin: 'Parent (Admin)',
  family: 'Family Member',
  nanny: 'Caregiver / Nanny'
};

const VIEWING_ROLE_LABEL: Record<string, string> = {
  admin: 'Parent',
  family: 'Family Circle',
  nanny: 'Caregiver / Nanny'
};

const CONN_ROLE_BADGE_CLASS: Record<string, string> = {
  admin: 'bg-primary/15 text-primary',
  family: 'bg-sky-100 text-sky-900',
  nanny: 'bg-slate-200 text-slate-800'
};

const CONN_ROLE_LABEL: Record<string, string> = {
  admin: 'Parent',
  family: 'Family',
  nanny: 'Caregiver'
};

function inferFeedType(cat: string): string {
  if (cat.includes('solid')) return 'Solids';
  if (cat.includes('bottle')) return 'Bottle';
  return 'Breast';
}

function getMemberBadgeClass(member: VillageMemberRecord): string {
  if (member.status === 'revoked') return 'bg-red-100 text-red-700';
  if (member.accessType === 'admin') return 'bg-primary/15 text-primary';
  if (member.accessType === 'family') return 'bg-emerald-100 text-emerald-800';
  return 'bg-sky-100 text-sky-800';
}

function getMemberBadgeLabel(member: VillageMemberRecord): string {
  if (member.status === 'revoked') return 'Revoked';
  if (member.accessType === 'admin') return 'Parent (Admin)';
  if (member.accessType === 'family') return 'Family Circle';
  return 'Caregiver / Nanny';
}

export const SettingsScreen = ({
  onBack,
  onNavigate,
  currentUser,
  onGoogleSignIn,
  onOpenAuthModal,
  onSignOut,
  babyName,
  setBabyName,
  babyAge,
  setBabyAge,
  babyDob,
  setBabyDob,
  parentName,
  setParentName,
  parentDob,
  zeroThirdPartyTracking,
  setZeroThirdPartyTracking,
  auditLogs,
  onDeleteAccount,
  onDeleteChildLogs,
  addAuditLog,
  userRole,
  villageMembers = [],
  activeVillageToken,
  villageOwnerId = '',
  villageConnections = [],
  onSwitchVillage,
  onCreateOwnBabyHub,
  onRemoveVillageConnection,
  onConnectVillageToken,
  onChangeMemberAccess,
  isSuperAdmin = false
}: {
  onBack: () => void;
  onNavigate?: (screen: string) => void;
  currentUser: any;
  onGoogleSignIn: () => void;
  onOpenAuthModal?: () => void;
  onSignOut: () => void;
  isPremium: boolean;
  setIsSubscriptionModalOpen: (open: boolean) => void;
  babyName: string;
  setBabyName: (name: string) => void;
  babyAge: string;
  setBabyAge: (age: string) => void;
  babyDob: string;
  setBabyDob: (dob: string) => void;

  parentName: string;
  setParentName: (name: string) => void;
  parentDob: string;
  setParentDob: React.Dispatch<React.SetStateAction<string>>;
  zeroThirdPartyTracking: boolean;
  setZeroThirdPartyTracking: React.Dispatch<React.SetStateAction<boolean>>;
  auditLogs: any[];
  onDeleteAccount: () => Promise<void>;
  onDeleteChildLogs?: () => Promise<void>;
  isOnline: boolean;
  addAuditLog: (action: string, details: string, category: 'SECURITY' | 'DATA_ACCESS' | 'HEALTH_RECORD' | 'ACCOUNT') => void;
  userRole: 'admin' | 'family' | 'nanny';
  villageMembers?: VillageMemberRecord[];
  activeVillageToken?: string;
  villageOwnerId?: string;
  villageConnections?: VillageConnectionEntry[];
  onSwitchVillage?: (token: string) => void;
  onCreateOwnBabyHub?: (params: { babyName: string; babyDob: string; babyAge: string }) => void;
  onRemoveVillageConnection?: (token: string) => void;
  onConnectVillageToken?: (token: string, role?: VillageRole, hintBabyName?: string, initialData?: any, ownerId?: string) => void;
  onChangeMemberAccess?: (targetUid: string, accessType?: VillageRole, status?: 'active' | 'revoked') => Promise<void> | void;
  isSuperAdmin?: boolean;
}) => {
  const [activeSettingsTab, setActiveSettingsTab] = useState<'profile' | 'village' | 'data' | 'security'>('profile');
  const [showAdvancedSecurity, setShowAdvancedSecurity] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [searchLogQuery, setSearchLogQuery] = useState('');
  const [filterLogCategory, setFilterLogCategory] = useState<string>('ALL');

  // Interactive Decrypter states
  const [decrypterInput, setDecrypterInput] = useState('');
  const [decrypterOutput, setDecrypterOutput] = useState('');

  // Multi-Device Sync & Village Invite states
  const [syncKeyInput, setSyncKeyInput] = useState('');
  const [activeSyncToken, setActiveSyncToken] = useState(() => {
    if (isSuperAdmin) return '';
    const stored = activeVillageToken || localStorage.getItem('ama_village_sync_token') || '';
    if (stored) return stored;
    return userRole === 'admin' ? ensureVillageToken(babyName, auth.currentUser?.uid) : '';
  });
  const [isCreatingSync, setIsCreatingSync] = useState(false);
  const [isRestoringSync, setIsRestoringSync] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrInviteRole, setQrInviteRole] = useState<'family' | 'nanny'>('nanny');
  const [updatingMemberUid, setUpdatingMemberUid] = useState<string | null>(null);
  const [newOwnBabyName, setNewOwnBabyName] = useState('');
  const [newOwnBabyDob, setNewOwnBabyDob] = useState('');

  const isViewingRemoteHub = Boolean(
    activeVillageToken &&
    villageOwnerId &&
    currentUser?.uid &&
    villageOwnerId !== currentUser.uid
  );

  React.useEffect(() => {
    if (activeVillageToken !== undefined && activeVillageToken !== activeSyncToken) {
      setActiveSyncToken(activeVillageToken);
    }
  }, [activeVillageToken]);

  const [zkExtStatus, setZkExtStatus] = useState<ZkExtensionStatus>({ installed: false, unlocked: false });
  const [zkExtMode, setZkExtMode] = useState<boolean>(() => getZeroKnowledgeExtensionMode());
  const [nonExtractableInfo, setNonExtractableInfo] = useState<{
    verified: boolean;
    storageBackend: string;
    extractable: boolean;
  }>({ verified: false, storageBackend: 'IndexedDB', extractable: false });
  const [serverSecurityInfo, setServerSecurityInfo] = useState<{
    sriAssetCount: number;
    extensionSha384: string;
    cspActive: boolean;
  }>({
    sriAssetCount: 0,
    extensionSha384: '',
    cspActive: typeof document !== 'undefined' && Boolean(document.querySelector('meta[name="ama-csp-mode"]')),
  });
  const [zkSelfTestStatus, setZkSelfTestStatus] = useState<string>('');
  const [zkWrappedMode, setZkWrappedMode] = useState<boolean>(() => getZeroKnowledgeWrappedMode());
  const [cachedEnvelope, setCachedEnvelope] = useState<string | null>(() => getCachedWrappedBundleEnvelope());
  const [zkPassphrase, setZkPassphrase] = useState('');
  const [zkConfirmPassphrase, setZkConfirmPassphrase] = useState('');
  const [zkUnlockPassphrase, setZkUnlockPassphrase] = useState('');
  const [zkVaultBusy, setZkVaultBusy] = useState(false);
  const [zkVaultStatus, setZkVaultStatus] = useState('');

  const refreshSecurityPosture = async () => {
    const [ext, keyCheck, secRes, keyVaultRes] = await Promise.all([
      pingZkExtension().catch(() => ({ installed: false, unlocked: false })),
      isNonExtractableKeyVerified().catch(() => ({ verified: false, storageBackend: 'Memory', extractable: true })),
      apiFetch('/api/security/status').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      auth.currentUser
        ? apiFetch('/api/crypto/workspace-key').then((r) => (r.ok ? r.json() : null)).catch(() => null)
        : Promise.resolve(null),
    ]);
    setZkExtStatus(ext);
    setNonExtractableInfo(keyCheck);
    setServerSecurityInfo({
      sriAssetCount: Number(secRes?.sri?.builtAssetCount || 0),
      extensionSha384: String(secRes?.companionExtension?.zipSha384 || ''),
      cspActive: Boolean(
        (typeof document !== 'undefined' && document.querySelector('meta[name="ama-csp-mode"]')) ||
          secRes?.csp?.mode === 'strict-nonce-v1'
      ),
    });
    if (keyVaultRes?.isZeroKnowledgeWrapped && typeof keyVaultRes?.wrappedBundle === 'string') {
      setCachedWrappedBundleEnvelope(keyVaultRes.wrappedBundle);
      setZeroKnowledgeWrappedMode(true);
      setCachedEnvelope(keyVaultRes.wrappedBundle);
      setZkWrappedMode(true);
    }
  };

  React.useEffect(() => {
    void refreshSecurityPosture();
  }, []);

  const handleEnablePassphraseVault = async () => {
    if (zkPassphrase.length < 8) {
      setZkVaultStatus('Passphrase must be at least 8 characters long.');
      return;
    }
    if (zkPassphrase !== zkConfirmPassphrase) {
      setZkVaultStatus('Passphrases do not match.');
      return;
    }
    setZkVaultBusy(true);
    setZkVaultStatus('');
    try {
      const wrappedBundle = await wrapKeysWithPassphrase(zkPassphrase);
      if (auth.currentUser) {
        const res = await apiFetchOfflineResilient('/api/crypto/workspace-key', 'POST', { wrappedBundle });
        if (res && !res.ok) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || 'Unable to save wrapped vault to server.');
        }
      }
      setZeroKnowledgeWrappedMode(true);
      setCachedWrappedBundleEnvelope(wrappedBundle);
      setZkWrappedMode(true);
      setCachedEnvelope(wrappedBundle);
      setZkPassphrase('');
      setZkConfirmPassphrase('');
      setZkVaultStatus(
        'Zero-Knowledge Vault enabled: keys are wrapped locally with PBKDF2-SHA256 (310k rounds) + AES-256-GCM and legacy server plaintext keys purged.'
      );
      addAuditLog('Zero-Knowledge Passphrase Vault Enabled', 'Wrapped encryption bundle uploaded; plaintext server keys purged.', 'SECURITY');
    } catch (err) {
      setZkVaultStatus(err instanceof Error ? err.message : 'Unable to seal encryption vault.');
    } finally {
      setZkVaultBusy(false);
    }
  };

  const handleUnlockPassphraseVault = async () => {
    if (!zkUnlockPassphrase) {
      setZkVaultStatus('Enter your recovery passphrase to unlock synced keys.');
      return;
    }
    setZkVaultBusy(true);
    setZkVaultStatus('');
    try {
      let envelope = cachedEnvelope || getCachedWrappedBundleEnvelope();
      if (!envelope && auth.currentUser) {
        const res = await apiFetch('/api/crypto/workspace-key');
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (typeof data?.wrappedBundle === 'string') {
            envelope = data.wrappedBundle;
            setCachedWrappedBundleEnvelope(envelope);
            setCachedEnvelope(envelope);
          }
        }
      }
      if (!envelope) {
        throw new Error('No wrapped key backup found on this device or server yet.');
      }
      const restored = await unwrapKeysWithPassphrase(zkUnlockPassphrase, envelope, true);
      setZkWrappedMode(true);
      setZkUnlockPassphrase('');
      setZkVaultStatus(
        `Unlocked cleanly! Restored workspace key + ${Object.keys(restored.villageKeys || {}).length} Care Village key(s).`
      );
      addAuditLog('Zero-Knowledge Vault Unlocked', 'Master workspace and Care Village keys decrypted locally via passphrase.', 'SECURITY');
    } catch (err) {
      setZkVaultStatus(err instanceof Error ? err.message : 'Incorrect passphrase or unable to unlock.');
    } finally {
      setZkVaultBusy(false);
    }
  };

  const handleExportRecoveryKit = () => {
    const bundle = exportAllEncryptionKeys();
    const payload = {
      format: 'ama-zero-knowledge-recovery-kit-v1',
      exportedAt: new Date().toISOString(),
      ...bundle,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ama-zk-recovery-kit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setZkVaultStatus('Offline Recovery Kit (.json) downloaded. Store it safely off-device.');
  };

  const handleImportRecoveryKit = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        if (!parsed || typeof parsed.workspaceKey !== 'string' || parsed.workspaceKey.length < 20) {
          throw new Error('Invalid recovery kit file.');
        }
        importEncryptionKeys({
          workspaceKey: parsed.workspaceKey,
          keyHistory: Array.isArray(parsed.keyHistory) ? parsed.keyHistory : [],
          villageKeys: parsed.villageKeys && typeof parsed.villageKeys === 'object' ? parsed.villageKeys : {},
        });
        setZkVaultStatus('Offline Recovery Kit imported cleanly into local Web Crypto storage.');
      } catch (err) {
        setZkVaultStatus(err instanceof Error ? err.message : 'Unable to import recovery kit.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRunNonExtractableSelfTest = async () => {
    try {
      const sample = `zk-check-${Date.now()}`;
      const sealed = await encryptWithNonExtractableKey(sample);
      const unsealed = await decryptWithNonExtractableKey(sealed);
      const keyCheck = await isNonExtractableKeyVerified();
      setNonExtractableInfo(keyCheck);
      if (unsealed === sample && sealed.startsWith('enc_zk_v3:') && keyCheck.extractable === false) {
        setZkSelfTestStatus(`Verified: extractable=false AES-256-GCM (${keyCheck.storageBackend}) sealed & unsealed cleanly.`);
      } else {
        setZkSelfTestStatus('Verification completed with warnings.');
      }
    } catch (err) {
      setZkSelfTestStatus(err instanceof Error ? err.message : 'Self-test failed.');
    }
  };

  const [globalLoc, setGlobalLoc] = useState<GlobalLocation>(() => {
    const saved = localStorage.getItem('ama_global_location');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (err) {
        console.warn('Invalid saved location skipped:', err);
      }
    }
    return POPULAR_GLOBAL_LOCATIONS[0];
  });
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);

  const getSyncLink = (role: 'family' | 'nanny' = qrInviteRole) => {
    if (isSuperAdmin) return '';
    const token = activeSyncToken || activeVillageToken || ensureVillageToken(babyName, auth.currentUser?.uid);
    const villageKey = getOrCreateVillageEncryptionKey(token);
    const ownerUid = villageOwnerId || currentUser?.uid || auth.currentUser?.uid || '';
    const ownerParam = ownerUid ? `&owner=${encodeURIComponent(ownerUid)}` : '';
    const keyParam = villageKey ? `&k=${encodeURIComponent(villageKey)}` : '';
    return `${window.location.origin}${window.location.pathname}#role=${role}${ownerParam}&village=${token}&baby=${encodeURIComponent(babyName || 'Baby')}${keyParam}`;
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setMigrationError('');
    setMigrationSuccess(false);
    setMigratedStats(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      try {
        let sleepArr: any[] = [];
        let feedingArr: any[] = [];
        let diaperArr: any[] = [];
        let growthArr: any[] = [];

        // Check if JSON
        if (file.name.endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
          const parsed = JSON.parse(text);
          const rawEntries = Array.isArray(parsed) ? parsed : (parsed.entries || parsed.logs || parsed.sleep_logs || parsed.local_feeding_logs || []);
          rawEntries.forEach((entry: any) => {
            const cat = String(entry.category || entry.type || entry.activity || '').toLowerCase();
            const dateStr = entry.date || entry.time || entry.timestamp || new Date().toISOString();
            const value = entry.amount || entry.quantity || entry.duration || entry.value || '';
            const note = entry.notes || entry.details || entry.comment || '';

            if (cat.includes('sleep') || cat.includes('nap')) {
              sleepArr.push({
                id: createSecureId('migrated-sleep'),
                date: dateStr.split('T')[0],
                startTime: dateStr.includes('T') ? dateStr.split('T')[1].slice(0, 5) : '12:00',
                endTime: dateStr.includes('T') ? dateStr.split('T')[1].slice(0, 5) : '13:00',
                duration: Number.parseFloat(value) || 60,
                quality: 'good',
                notes: `Migrated from external ledger: ${note}`
              });
            } else if (cat.includes('feed') || cat.includes('milk') || cat.includes('breast') || cat.includes('bottle') || cat.includes('solid')) {
              feedingArr.push({
                id: createSecureId('migrated-feed'),
                timestamp: new Date(dateStr).getTime() || Date.now(),
                type: inferFeedType(cat),
                amount: value || '100ml',
                details: note || 'Migrated feed record'
              });
            } else if (cat.includes('diaper') || cat.includes('poop') || cat.includes('wet') || cat.includes('nappy')) {
              diaperArr.push({
                id: createSecureId('migrated-diaper'),
                time: dateStr,
                type: cat.includes('poop') || cat.includes('dirty') ? 'dirty' : 'wet',
                notes: `Migrated diaper record: ${note}`,
                photos: []
              });
            } else if (cat.includes('weight') || cat.includes('growth') || cat.includes('height')) {
              growthArr.push({
                id: createSecureId('migrated-growth'),
                date: dateStr.split('T')[0],
                weight: Number.parseFloat(value) || 5.0,
                height: 55,
                headSize: 38,
                notes: `Migrated growth record: ${note}`
              });
            }
          });
        } else {
          const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
          if (lines.length > 1) {
            const headers = lines[0].toLowerCase().split(',').map(h => h.trim());
            const dateIdx = headers.findIndex(h => h.includes('date') || h.includes('time') || h.includes('start'));
            const catIdx = headers.findIndex(h => h.includes('category') || h.includes('type') || h.includes('activity'));
            const valIdx = headers.findIndex(h => h.includes('amount') || h.includes('quantity') || h.includes('duration') || h.includes('value'));
            const noteIdx = headers.findIndex(h => h.includes('note') || h.includes('detail') || h.includes('comment'));

            for (let i = 1; i < lines.length; i++) {
              const row = lines[i].split(',').map(c => c.trim().replaceAll(/^"|"$/g, ''));
              const cat = catIdx !== -1 ? row[catIdx]?.toLowerCase() : '';
              const dateStr = dateIdx !== -1 ? row[dateIdx] : new Date().toISOString();
              const val = valIdx !== -1 ? row[valIdx] : '';
              const note = noteIdx !== -1 ? row[noteIdx] : '';

              if (cat.includes('sleep') || cat.includes('nap')) {
                sleepArr.push({
                  id: createSecureId('migrated-sleep'),
                  date: dateStr.split(' ')[0] || new Date().toISOString().split('T')[0],
                  startTime: dateStr.includes(' ') ? dateStr.split(' ')[1]?.slice(0, 5) : '12:00',
                  endTime: '13:00',
                  duration: Number.parseFloat(val) || 60,
                  quality: 'good',
                  notes: `Migrated CSV sleep: ${note}`
                });
              } else if (cat.includes('feed') || cat.includes('milk') || cat.includes('breast') || cat.includes('bottle') || cat.includes('solid') || cat.includes('porridge') || cat.includes('formula')) {
                feedingArr.push({
                  id: createSecureId('migrated-feed'),
                  timestamp: Date.parse(dateStr) || Date.now(),
                  type: inferFeedType(cat),
                  amount: val || '100ml',
                  details: note || 'Migrated CSV feed'
                });
              } else if (cat.includes('diaper') || cat.includes('poop') || cat.includes('wet') || cat.includes('nappy') || cat.includes('urine') || cat.includes('bowel')) {
                diaperArr.push({
                  id: createSecureId('migrated-diaper'),
                  time: dateStr,
                  type: cat.includes('poop') || cat.includes('bowel') ? 'dirty' : 'wet',
                  notes: `Migrated CSV diaper: ${note}`,
                  photos: []
                });
              } else if (cat.includes('weight') || cat.includes('growth') || cat.includes('height') || cat.includes('head')) {
                growthArr.push({
                  id: createSecureId('migrated-growth'),
                  date: dateStr.split(' ')[0] || new Date().toISOString().split('T')[0],
                  weight: Number.parseFloat(val) || 5.0,
                  height: 55,
                  headSize: 38,
                  notes: `Migrated CSV growth: ${note}`
                });
              }
            }
          }
        }

        if (sleepArr.length === 0 && feedingArr.length === 0 && diaperArr.length === 0 && growthArr.length === 0) {
          const lines = text.split('\n').slice(1).filter(l => l.trim().length > 0);
          lines.forEach((line, idx) => {
            const textSummary = line.toLowerCase();
            const dateStr = new Date().toISOString();
            if (textSummary.includes('sleep') || textSummary.includes('asleep') || textSummary.includes('rest')) {
              sleepArr.push({
                id: createSecureId(`migrated-sleep-${idx}`),
                date: dateStr.split('T')[0],
                startTime: '13:00',
                endTime: '14:30',
                duration: 90,
                quality: 'good',
                notes: `Migrated from generic file line: ${line}`
              });
            } else if (textSummary.includes('feed') || textSummary.includes('milk') || textSummary.includes('bottle') || textSummary.includes('cereal') || textSummary.includes('pap')) {
              feedingArr.push({
                id: createSecureId(`migrated-feed-${idx}`),
                timestamp: Date.now() - idx * 3600000,
                type: textSummary.includes('cereal') || textSummary.includes('pap') ? 'Solids' : 'Breast',
                amount: '120ml',
                details: `Migrated generic feed: ${line}`
              });
            } else if (textSummary.includes('diaper') || textSummary.includes('wet') || textSummary.includes('stool') || textSummary.includes('poop')) {
              diaperArr.push({
                id: createSecureId(`migrated-diaper-${idx}`),
                time: dateStr,
                type: textSummary.includes('poop') || textSummary.includes('stool') ? 'dirty' : 'wet',
                notes: `Migrated generic diaper: ${line}`,
                photos: []
              });
            }
          });
        }

        if (sleepArr.length === 0 && feedingArr.length === 0 && diaperArr.length === 0 && growthArr.length === 0) {
          setMigrationError('Could not auto-detect any sleep, feed, diaper, or growth entries in the uploaded file. Please verify formatting.');
          return;
        }

        setTempMigratedData({
          sleeps: sleepArr,
          feeds: feedingArr,
          diapers: diaperArr,
          growths: growthArr
        });

        setMigratedStats({
          sleeps: sleepArr.length,
          feeds: feedingArr.length,
          diapers: diaperArr.length,
          growths: growthArr.length
        });

      } catch (err) {
        console.error(err);
        setMigrationError('Failed to parse file. Please verify that the file is not corrupted.');
      }
    };
    reader.readAsText(file);
  };

  const handleApplyMigration = () => {
    if (!tempMigratedData) return;

    // Retrieve existing logs
    const existingSleeps = JSON.parse(localStorage.getItem('sleep_logs') || '[]');
    const existingFeeds = JSON.parse(localStorage.getItem('local_feeding_logs') || '[]');
    const existingDiapers = JSON.parse(localStorage.getItem('diaperLogs') || '[]');
    const existingGrowths = JSON.parse(localStorage.getItem('growthLogs') || '[]');

    // Merge logs
    setSafeJsonStorageItem('sleep_logs', [...tempMigratedData.sleeps, ...existingSleeps]);
    setSafeJsonStorageItem('local_feeding_logs', [...tempMigratedData.feeds, ...existingFeeds]);
    setSafeJsonStorageItem('diaperLogs', [...tempMigratedData.diapers, ...existingDiapers]);
    setSafeJsonStorageItem('growthLogs', [...tempMigratedData.growths, ...existingGrowths]);

    setMigrationSuccess(true);
    addAuditLog(
      'Competitor Migration Completed',
      `Data migrated successfully: ${tempMigratedData.sleeps.length} sleeps, ${tempMigratedData.feeds.length} feeds, ${tempMigratedData.diapers.length} diapers, ${tempMigratedData.growths.length} weights added.`,
      'DATA_ACCESS'
    );
    setTempMigratedData(null);

    // Refresh page state after brief delay
    setTimeout(() => {
      window.location.reload();
    }, 1500);
  };

  const handleExportJSON = () => {
    try {
      const sleeps = JSON.parse(localStorage.getItem('sleep_logs') || '[]');
      const feeds = JSON.parse(localStorage.getItem('local_feeding_logs') || '[]');
      const diapers = JSON.parse(localStorage.getItem('diaperLogs') || '[]');
      const growths = JSON.parse(localStorage.getItem('growthLogs') || '[]');
      const allergens = JSON.parse(localStorage.getItem('allergenMatrix') || '[]');
      const milestones = JSON.parse(localStorage.getItem('child_milestones') || '[]');
      const vaccines = JSON.parse(localStorage.getItem('vaccine_schedule') || '[]');

      const exportPayload = {
        babyName: babyName || 'Baby',
        babyDob: babyDob || 'Not Set',
        babyAge: babyAge || 'Not Set',
        parentName: parentName || 'Parent',
        exportDate: new Date().toISOString(),
        exportNote: 'Personal Care Data Export (JSON)',
        logs: {
          sleep_logs: sleeps,
          feeding_logs: feeds,
          diaper_logs: diapers,
          growth_logs: growths,
          allergen_matrix: allergens,
          milestone_records: milestones,
          vaccine_card: vaccines
        }
      };

      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${babyName || 'baby'}_care_data_ledger.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      addAuditLog(
        'Data Exported (JSON)',
        `Downloaded personal JSON care export containing sleeps, feeds, diapers, and growth records.`,
        'DATA_ACCESS'
      );
      setSuccessMsg('🎉 Complete Care Ledger downloaded successfully as JSON!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      console.error(err);
      setSuccessMsg('⚠️ Failed to export data ledger. Please try again.');
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  const handleExportCSV = () => {
    try {
      const sleeps = JSON.parse(localStorage.getItem('sleep_logs') || '[]');
      const feeds = JSON.parse(localStorage.getItem('local_feeding_logs') || '[]');
      const diapers = JSON.parse(localStorage.getItem('diaperLogs') || '[]');
      const growths = JSON.parse(localStorage.getItem('growthLogs') || '[]');

      let csvLines = ['Date/Time,Category,Subcategory/Type,Value/Amount,Notes/Details'];

      const escapeCsvCell = (val: unknown): string => `"${String(val ?? '').replaceAll('"', '""')}"`;

      // Add sleeps
      sleeps.forEach((s: any) => {
        const row = [
          escapeCsvCell(`${s.date || ''} ${s.startTime || ''}`),
          '"Sleep"',
          '"Nap"',
          escapeCsvCell(`${s.duration || ''} minutes`),
          escapeCsvCell(s.notes)
        ];
        csvLines.push(row.join(','));
      });

      // Add feeds
      feeds.forEach((f: any) => {
        const dateStr = f.timestamp ? new Date(f.timestamp).toISOString() : '';
        const row = [
          escapeCsvCell(dateStr),
          '"Feeding"',
          escapeCsvCell(f.type),
          escapeCsvCell(f.amount),
          escapeCsvCell(f.details)
        ];
        csvLines.push(row.join(','));
      });

      // Add diapers
      diapers.forEach((d: any) => {
        const row = [
          escapeCsvCell(d.time),
          '"Diaper"',
          escapeCsvCell(d.type),
          '"1 change"',
          escapeCsvCell(d.notes)
        ];
        csvLines.push(row.join(','));
      });

      // Add growths
      growths.forEach((g: any) => {
        const row = [
          escapeCsvCell(g.date),
          '"Growth"',
          '"Weight"',
          escapeCsvCell(`${g.weight || ''} kg`),
          escapeCsvCell(g.notes)
        ];
        csvLines.push(row.join(','));
      });

      const csvContent = csvLines.join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${babyName || 'baby'}_care_spreadsheet_ledger.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      addAuditLog(
        'Data Exported (CSV)',
        `Generated and downloaded personal CSV care spreadsheet with consolidated tables.`,
        'DATA_ACCESS'
      );
      setSuccessMsg('🎉 Care spreadsheet ledger downloaded successfully as CSV!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      console.error(err);
      setSuccessMsg('⚠️ Failed to export CSV ledger. Please try again.');
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  // Delete account confirmation flow states
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<'account' | 'child_logs'>('account');
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [deleteStep, setDeleteStep] = useState(1);
  const [isDeleting, setIsDeleting] = useState(false);

  // Data Migration states
  const [migratedStats, setMigratedStats] = useState<{ sleeps: number; feeds: number; diapers: number; growths: number } | null>(null);
  const [migrationError, setMigrationError] = useState('');
  const [migrationSuccess, setMigrationSuccess] = useState(false);
  const [tempMigratedData, setTempMigratedData] = useState<{ sleeps: any[]; feeds: any[]; diapers: any[]; growths: any[] } | null>(null);

  const buildVillageBackupPayloads = (inviteRole: 'family' | 'nanny') => {
    const readArr = (key: string) => {
      try {
        const v = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(v) ? v : [];
      } catch {
        return [];
      }
    };
    const readObj = (key: string) => {
      try {
        const v = JSON.parse(localStorage.getItem(key) || '{}');
        return v && typeof v === 'object' ? v : {};
      } catch {
        return {};
      }
    };

    const sleepLogs = readArr('sleep_logs');
    const feedingLogs = readArr('local_feeding_logs');
    const diaperLogs = readArr('diaperLogs');
    const growthLogs = readArr('growthLogs');
    const loggedMeals = readArr('loggedMeals');
    const loggedMoods = readArr('loggedMoods');
    const allObs = readArr('observationLogs');
    const publicObservations = allObs.filter((o: any) => o?.type !== 'diary' || o?.isPublic || o?.authorRole === 'nanny');
    const allergenMatrix = readArr('allergenMatrix');
    const vaccineSchedule = readArr('vaccine_schedule');

    const backupData = {
      villageOwnerId: auth.currentUser?.uid || villageOwnerId || '',
      babyName,
      babyDob,
      babyAge,
      parentName,
      parentDob,
      userRole: inviteRole,
      sleepLogs,
      feedingLogs,
      diaperLogs,
      growthLogs,
      loggedMeals,
      loggedMoods,
      allergenMatrix,
      vaccineSchedule,
      timestamp: new Date().toISOString()
    };

    const sharedSnapshot = {
      loggedMeals,
      feedingLogs,
      sleepLogs,
      diaperLogs,
      growthLogs,
      loggedMoods,
      publicObservations,
      activities: readArr('activities'),
      fluidMl: Number.parseInt(localStorage.getItem('fluidMl') || '0', 10) || 0,
      hygieneLog: readObj('hygiene_log'),
      sunlightToday: Number.parseInt(localStorage.getItem('sun_today') || '0', 10) || 0,
      teethingMap: readObj('teething_map'),
      checkedMilestones: readArr('child_milestones'),
      questTimeToday: Number.parseFloat(localStorage.getItem('quest_today') || '0') || 0,
      questLogs: readArr('quest_logs'),
      readingLogs: readArr('reading_logs'),
      scheduledMeals: readArr('scheduledMeals'),
      scheduledActivities: readArr('scheduledActivities'),
      scheduledMeds: readArr('scheduledMeds'),
      reminders: readArr('reminders'),
      memories: readArr('memories'),
      personalRecipes: readArr('personalRecipes'),
      weeklyPlan: readObj('weeklyPlan'),
      groceryChecked: readArr('groceryChecked')
    };

    return { backupData, sharedSnapshot };
  };

  const publishVillageSyncSnapshot = async (inviteRole: 'family' | 'nanny') => {
    if (isSuperAdmin) {
      throw new Error('Super Admin enters for monitoring only and cannot create a Care Village.');
    }
    const tokenToUse = activeVillageToken || activeSyncToken || ensureVillageToken(babyName, auth.currentUser?.uid);
    const villageKey = getOrCreateVillageEncryptionKey(tokenToUse);
    const { backupData, sharedSnapshot } = buildVillageBackupPayloads(inviteRole);
    const encryptedPayload = await encryptStringAsync(JSON.stringify(backupData), { villageToken: tokenToUse });

    // When Zero-Knowledge Passphrase Vault is active, keep the village key strictly client-side (shared via URL #k= fragment or wrapped bundle)
    const keySyncPromise =
      auth.currentUser && !getZeroKnowledgeWrappedMode()
        ? apiFetchOfflineResilient(`/api/crypto/village-key/${encodeURIComponent(tokenToUse)}`, 'POST', {
            key: villageKey
          }).catch(() => null)
        : Promise.resolve(null);

    // Also push server fallback backup so links resolve immediately when signed in
    const serverBackupPromise = auth.currentUser
      ? apiFetchOfflineResilient('/api/sync/backup', 'POST', {
          syncKey: tokenToUse,
          data: backupData
        }).catch(() => null)
      : Promise.resolve(null);

    if (auth.currentUser) {
      await ensureVillageConnection({
        villageToken: tokenToUse,
        villageOwnerId: auth.currentUser.uid,
        user: auth.currentUser,
        displayName: parentName || auth.currentUser.displayName || 'Primary Parent',
        requestedRole: 'admin',
        allowCreateIfMissing: true,
        babyName,
        babyDob,
        babyAge
      });
      await updateVillageHubMetadata({
        villageToken: tokenToUse,
        villageOwnerId: auth.currentUser.uid,
        userId: auth.currentUser.uid,
        role: 'admin',
        updates: {
          babyName,
          babyDob,
          babyAge,
          encryptedPayload
        }
      });
      await pushSharedLogsSnapshot({
        villageToken: tokenToUse,
        villageOwnerId: auth.currentUser.uid,
        userId: auth.currentUser.uid,
        role: 'admin',
        payload: sharedSnapshot
      }).catch(() => {});
      await Promise.all([serverBackupPromise, keySyncPromise]);

      setActiveSyncToken(tokenToUse);
      setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(tokenToUse));
      setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(auth.currentUser.uid));
      onConnectVillageToken?.(tokenToUse, 'admin', undefined, undefined, auth.currentUser.uid);
      return { tokenToUse, villageKey, mode: 'firestore' as const };
    }

    const res = await serverBackupPromise;
    if (!res || !res.ok) throw new Error('Server response error');
    setActiveSyncToken(tokenToUse);
    setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(tokenToUse));
    return { tokenToUse, villageKey, mode: 'server' as const };
  };

  const handleCreateCloudBackupAndInvite = async (inviteRole: 'family' | 'nanny' = 'nanny') => {
    if (isSuperAdmin) {
      setSuccessMsg('Super Admin enters for monitoring only and cannot create a Care Village.');
      setTimeout(() => setSuccessMsg(''), 3500);
      return;
    }
    if (userRole !== 'admin') {
      setSuccessMsg('Only Primary Parent (Admin) can generate multi-device sync snapshots or caregiver invites.');
      setTimeout(() => setSuccessMsg(''), 3500);
      return;
    }
    setIsCreatingSync(true);
    setQrInviteRole(inviteRole);
    try {
      const { tokenToUse, villageKey, mode } = await publishVillageSyncSnapshot(inviteRole);
      const ownerUid = auth.currentUser?.uid || villageOwnerId || '';
      const ownerParam = ownerUid ? `&owner=${encodeURIComponent(ownerUid)}` : '';
      const keyParam = villageKey ? `&k=${encodeURIComponent(villageKey)}` : '';
      const inviteUrl = `${window.location.origin}${window.location.pathname}#role=${inviteRole}${ownerParam}&village=${tokenToUse}&baby=${encodeURIComponent(babyName || 'Baby')}${keyParam}`;
      navigator.clipboard?.writeText(inviteUrl).catch(() => {});

      if (mode === 'firestore') {
        setSuccessMsg(
          inviteRole === 'family'
            ? 'Family Circle invite link copied & Village Cloud Sync active!'
            : 'Nanny / Caregiver invite link copied & Village Cloud Sync active!'
        );
        addAuditLog('Village Cloud Sync Updated', `AES-256-GCM encrypted Firestore Village snapshot shared for ${inviteRole} (${tokenToUse})`, 'SECURITY');
      } else {
        setSuccessMsg('Village Invite Link copied! Sign in to enable live multi-device Firestore sync.');
        addAuditLog('Caregiver Invite Link Generated', `Multi-device sync snapshot created with token: ${tokenToUse}`, 'SECURITY');
      }
    } catch {
      setSuccessMsg('Sign in with an account to activate live Firestore Village Cloud Sync.');
    } finally {
      setIsCreatingSync(false);
      setTimeout(() => setSuccessMsg(''), 4500);
    }
  };

  const handleRestoreFromSyncKey = async () => {
    if (isSuperAdmin) {
      setSuccessMsg('Super Admin enters for monitoring only and cannot join a Care Village.');
      setTimeout(() => setSuccessMsg(''), 3500);
      return;
    }
    const rawInput = syncKeyInput.trim();
    if (!rawInput) return;
    const parsed = extractVillageInviteFromInput(rawInput);
    const token = parsed.villageToken;
    if (!token) {
      setSuccessMsg('Please paste a valid Village invite link (letters, numbers, underscores, or hyphens).');
      setTimeout(() => setSuccessMsg(''), 4000);
      return;
    }

    const existingConnection = villageConnections.find((c) => c.villageToken === token);
    let existingMemberRole: VillageRole | null = existingConnection?.role || null;
    let resolvedOwnerId =
      parsed.ownerId ||
      existingConnection?.villageOwnerId ||
      (auth.currentUser && existingMemberRole === 'admin' ? auth.currentUser.uid : '');

    if (!parsed.role && !existingMemberRole && auth.currentUser) {
      try {
        const existingMemberSnap = await getDoc(
          doc(db, 'villages', token, 'members', auth.currentUser.uid)
        );
        if (existingMemberSnap.exists()) {
          const m = existingMemberSnap.data() as VillageMemberRecord;
          if (m.status === 'active' && (m.accessType === 'admin' || m.accessType === 'family' || m.accessType === 'nanny')) {
            existingMemberRole = m.accessType;
          }
        }
      } catch (err) {
        console.warn('Could not check existing village membership:', err);
      }
    }

    const resolvedInviteRole: VillageRole | null = parsed.role || existingMemberRole;
    if (!resolvedInviteRole) {
      setSuccessMsg('Please paste the full Family or Caregiver Village invite link generated by the baby\'s parent so your role is securely assigned.');
      setTimeout(() => setSuccessMsg(''), 5000);
      return;
    }

    setIsRestoringSync(true);
    try {
      let restoredData: any = null;
      let foundInFirestore = false;

      if (auth.currentUser) {
        try {
          const villageSnap = await getDoc(doc(db, 'villages', token));
          if (villageSnap.exists()) {
            foundInFirestore = true;
            const raw = villageSnap.data();
            if (typeof raw.ownerId === 'string' && raw.ownerId) {
              resolvedOwnerId = raw.ownerId;
              setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(raw.ownerId));
            }
            if (raw.encryptedPayload) {
              try {
                if (!parsed.encryptionKey && auth.currentUser) {
                  const keyRes = await apiFetch(`/api/crypto/village-key/${encodeURIComponent(token)}`).catch(() => null);
                  if (keyRes?.ok) {
                    const keyJson = await keyRes.json().catch(() => null);
                    if (typeof keyJson?.key === 'string') {
                      setVillageEncryptionKey(token, keyJson.key);
                    }
                  }
                }
                const decrypted = await decryptStringAsync(raw.encryptedPayload, {
                  villageToken: token,
                  secret: parsed.encryptionKey || undefined,
                });
                restoredData = JSON.parse(decrypted);
              } catch (decErr) {
                console.warn('Could not decrypt village payload:', decErr);
              }
            }
            if (!restoredData) {
              restoredData = {
                babyName: raw.babyName,
                babyDob: raw.babyDob,
                babyAge: raw.babyAge,
                allergenMatrix: raw.allergenMatrix,
                vaccineSchedule: raw.vaccineSchedule
              };
            }
            await ensureVillageConnection({
              villageToken: token,
              villageOwnerId: resolvedOwnerId,
              user: auth.currentUser,
              displayName: parentName || auth.currentUser.displayName || 'Caregiver',
              requestedRole: resolvedInviteRole,
              allowCreateIfMissing: false
            });
            try {
              const sharedSnap = await getDoc(
                doc(db, 'villages', token, 'shared_logs', 'latest')
              );
              if (sharedSnap.exists()) {
                const sp = sharedSnap.data()?.payload || {};
                restoredData = { ...restoredData, ...sp };
              }
            } catch (sharedErr) {
              console.warn('Could not fetch shared village logs snapshot:', sharedErr);
            }
          }
        } catch (err) {
          console.warn('Firestore village lookup failed, trying API fallback:', err);
        }
      }

      if (!restoredData && auth.currentUser) {
        const ownerQuery = resolvedOwnerId ? `?owner=${encodeURIComponent(resolvedOwnerId)}` : '';
        const res = await apiFetch(`/api/sync/restore/${encodeURIComponent(token)}${ownerQuery}`);
        if (res.ok) {
          const result = await res.json();
          restoredData = result.data || null;
          if (!resolvedOwnerId && typeof restoredData?.villageOwnerId === 'string' && restoredData.villageOwnerId) {
            resolvedOwnerId = restoredData.villageOwnerId;
            setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(resolvedOwnerId));
          }
        }
      }

      if (restoredData || foundInFirestore) {
        const resolvedBaby = restoredData?.babyName || parsed.babyName || 'Baby';
        setActiveSyncToken(token);
        onConnectVillageToken?.(token, resolvedInviteRole, resolvedBaby, restoredData, resolvedOwnerId || undefined);
        if (!auth.currentUser) {
          setSuccessMsg(`Loaded ${resolvedBaby}'s Village snapshot! Sign in to connect live updates.`);
          onOpenAuthModal?.();
        } else {
          setSuccessMsg(`Connected to ${resolvedBaby}'s Village Care Hub!`);
        }
        addAuditLog('Multi-Device Sync Restored', `Connected to Village token: ${token}`, 'DATA_ACCESS');
        setSyncKeyInput('');
      } else if (!auth.currentUser) {
        setActiveSyncToken(token);
        onConnectVillageToken?.(token, resolvedInviteRole, parsed.babyName || undefined, undefined, resolvedOwnerId || undefined);
        setSuccessMsg('Village link saved! Sign in to connect to the Village hub.');
        onOpenAuthModal?.();
      } else {
        setSuccessMsg('Village hub not found. Double-check the full invite link or ask the Primary Parent to re-copy it.');
      }
    } catch {
      setSuccessMsg('Could not connect to Village Cloud Sync. Please check your connection.');
    } finally {
      setIsRestoringSync(false);
      setTimeout(() => setSuccessMsg(''), 5000);
    }
  };

  const handleToggleTracking = (checked: boolean) => {
    if (userRole !== 'admin') {
      setSuccessMsg('🔒 Permission Denied: Only Primary Parent (Admin) can modify compliance settings.');
      setTimeout(() => setSuccessMsg(''), 3500);
      return;
    }
    setZeroThirdPartyTracking(checked);
    setSafeStorageItem('zeroThirdPartyTracking', checked ? 'true' : 'false');
    if (checked) {
      addAuditLog('Privacy Policy Active', 'Zero Third-Party Tracking enabled. Intercepted external analytics.', 'SECURITY');
    } else {
      addAuditLog('Privacy Settings Altered', 'Third-party cookie allowance turned off (Local sandbox overrides remain).', 'SECURITY');
    }
  };

  // Run decrypter
  const handleDecrypt = async (text: string) => {
    if (!text.trim()) {
      setDecrypterOutput('');
      return;
    }
    try {
      if (text.startsWith('enc_gcm_v2:') || text.startsWith('enc_')) {
        const decrypted = await decryptStringAsync(text, {
          villageToken: activeVillageToken || activeSyncToken || undefined,
        });
        // Try parsing JSON for pretty printing
        try {
          const parsed = JSON.parse(decrypted);
          setDecrypterOutput(JSON.stringify(parsed, null, 2));
        } catch {
          setDecrypterOutput(decrypted);
        }
      } else {
        setDecrypterOutput('Error: Invalid ciphertext. Encrypted payloads must start with "enc_gcm_v2:" or legacy "enc_".');
      }
    } catch {
      setDecrypterOutput('Error: AES-256-GCM decryption failed. Invalid key, tampered payload, or damaged envelope.');
    }
  };

  const handleLoadActiveTelemetryPayload = async () => {
    const statePayload = {
      workspaceId: currentUser?.uid || 'guest_session_id',
      babyName: babyName || 'Baby',
      parentName: parentName || 'Parent',
      adultAgeDob: parentDob || 'Not Set',
      storageMode: 'AES_256_GCM_WEBCRYPTO',
      thirdPartyTrackingBlocked: zeroThirdPartyTracking,
      timestamp: new Date().toISOString()
    };
    const enc = await encryptStringAsync(JSON.stringify(statePayload));
    setDecrypterInput(enc);
    await handleDecrypt(enc);
    addAuditLog('Decoder Session Run', 'Active local state payload encrypted with AES-256-GCM and loaded into preview decoder.', 'DATA_ACCESS');
  };

  const handleCopyLogs = () => {
    const logsText = JSON.stringify(auditLogs, null, 2);
    void navigator.clipboard.writeText(logsText).catch(() => {});
    setSuccessMsg('Local care activity logs copied to clipboard as JSON!');
    addAuditLog('Activity Log Copied', 'Local activity log compiled and copied to clipboard.', 'SECURITY');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const executePurge = async () => {
    setIsDeleting(true);
    try {
      await onDeleteAccount();
      addAuditLog('Account Purged', 'User completely requested account deletion. All cloud and local records purged.', 'ACCOUNT');
    } catch (err) {
      console.error(err);
      setSuccessMsg('Purge failed. Standard account security mandates a recent login. Please sign out and sign in again before deletion.');
      setTimeout(() => setSuccessMsg(''), 5000);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const executeChildLogsPurge = async () => {
    if (userRole !== 'admin') {
      setSuccessMsg('🔒 Permission Denied: Only Primary Parent can delete child care logs.');
      setTimeout(() => setSuccessMsg(''), 4000);
      setShowDeleteModal(false);
      return;
    }
    setIsDeleting(true);
    try {
      if (onDeleteChildLogs) {
        await onDeleteChildLogs();
      }
      addAuditLog('Child Logs Erased', `Primary parent erased care logs and health records for ${babyName || 'child'}.`, 'HEALTH_RECORD');
      setSuccessMsg(`All care logs and records for ${babyName || 'child'} have been erased.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      console.error(err);
      setSuccessMsg('Failed to erase child care logs. Please try again.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const filteredLogs = auditLogs.filter(log => {
    const matchesSearch = log.action.toLowerCase().includes(searchLogQuery.toLowerCase()) || 
                          log.details.toLowerCase().includes(searchLogQuery.toLowerCase());
    const matchesCategory = filterLogCategory === 'ALL' || log.category === filterLogCategory;
    return matchesSearch && matchesCategory;
  });

  const handleMemberRoleChange = async (member: VillageMemberRecord, nextRole: VillageRole) => {
    if (isSuperAdmin || !onChangeMemberAccess) return;
    setUpdatingMemberUid(member.uid);
    try {
      await onChangeMemberAccess(member.uid, nextRole, member.status);
      setSuccessMsg(`Updated ${member.displayName}'s access to ${nextRole}.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } finally {
      setUpdatingMemberUid(null);
    }
  };

  const handleMemberStatusToggle = async (member: VillageMemberRecord) => {
    if (isSuperAdmin || !onChangeMemberAccess) return;
    const nextStatus = member.status === 'revoked' ? 'active' : 'revoked';
    setUpdatingMemberUid(member.uid);
    try {
      await onChangeMemberAccess(member.uid, member.accessType, nextStatus);
      setSuccessMsg(
        nextStatus === 'revoked'
          ? `Revoked access for ${member.displayName}.`
          : `Restored access for ${member.displayName}.`
      );
      setTimeout(() => setSuccessMsg(''), 3000);
    } finally {
      setUpdatingMemberUid(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 lg:p-10 pb-32 space-y-8 bg-background min-h-screen">
      <header className="flex justify-between items-center pt-3 sm:pt-4 pb-2 px-1">
        <button type="button" onClick={onBack} className="w-11 h-11 rounded-full bg-white shadow-sm flex items-center justify-center text-gray-800 hover:scale-105 transition-transform cursor-pointer border-none">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div className="text-center">
          <h1 className="text-2xl font-serif font-black text-gray-800">Settings &amp; Privacy</h1>
          <p className="text-[9px] text-primary font-black uppercase tracking-[0.2em] mt-0.5">Account, Village &amp; Data Protection</p>
        </div>
        <div className="w-11" />
      </header>

      {/* Clean 4-Tab Navigation */}
      <nav aria-label="Settings sections" className="flex gap-1.5 bg-white p-1.5 rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
        {([
          { id: 'profile', label: 'Profile', icon: '👤' },
          { id: 'village', label: 'Care Village', icon: '🏘️' },
          { id: 'data', label: 'Data & Backup', icon: '📦' },
          { id: 'security', label: 'Security', icon: '🔒' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSettingsTab(tab.id)}
            className={`flex-1 min-w-[96px] py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider border-none cursor-pointer transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeSettingsTab === tab.id
                ? 'bg-primary text-white shadow-sm'
                : 'bg-transparent text-gray-500 hover:bg-gray-50 hover:text-gray-800'
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {successMsg && (
        <div className="p-4 bg-primary/10 rounded-2xl border border-solid border-primary/20 text-primary text-[10px] font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-primary flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Non-Admin Notice Banner */}
      {userRole !== 'admin' && (
        <div className="p-4 bg-primary/5 rounded-2xl border border-primary/20 text-gray-800 text-xs font-bold flex items-center gap-2.5 text-left">
          <Lock className="w-4 h-4 text-primary shrink-0" />
          <span>Caregiver View ({userRole === 'family' ? 'Family Circle' : 'Caregiver / Nanny'}): Only the Primary Parent manages invite links and settings.</span>
        </div>
      )}

      {activeSettingsTab === 'profile' && (
        <div className="space-y-6">
      {/* Personal Account & Authentication Status */}
      <section className="bg-card p-6 sm:p-7 rounded-[36px] shadow-sm border border-white space-y-5 text-left">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-xs">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-800">Account &amp; Sync</h2>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white/80 border border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="space-y-1">
            {isSuperAdmin ? (
              <p className="text-xs font-bold text-gray-800">
                Signed in as Super Admin{currentUser?.email ? ` (${currentUser.email})` : ''}
              </p>
            ) : currentUser && !currentUser.isAnonymous ? (
              <>
                <p className="text-xs font-bold text-gray-800">
                  Signed in as {currentUser.displayName || parentName || 'Parent'} ({currentUser.email})
                </p>
                <p className="text-[10px] text-gray-500 font-medium">
                  Care logs, Community profile, and Village sync are linked to your account.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-bold text-gray-800">
                  Sign in with Email/Password or Google
                </p>
                <p className="text-[10px] text-gray-500 font-medium">
                  Sign in before adding a child or joining a Care Village.
                </p>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isSuperAdmin || (currentUser && !currentUser.isAnonymous) ? (
              <button
                type="button"
                onClick={onSignOut}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold transition-all cursor-pointer border-none flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (onOpenAuthModal ? onOpenAuthModal() : onGoogleSignIn())}
                className="px-4 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold transition-all cursor-pointer border-none shadow-xs"
              >
                Sign In / Create Account
              </button>
            )}
          </div>
        </div>
      </section>

      {!isSuperAdmin && (
        <section className="bg-card p-6 sm:p-7 rounded-[36px] shadow-sm border border-white space-y-6 text-left">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-xl shadow-xs">
              👶
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-800">Unique Child & Parent Profile</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="settings-baby-name" className="text-[9px] font-black text-primary uppercase tracking-widest block pl-1">
                Baby's Unique Name
              </label>
              <input
                id="settings-baby-name"
                type="text"
                value={babyName}
                onChange={(e) => {
                  const val = sanitizeStorageText(e.target.value, 80);
                  setBabyName(e.target.value);
                  setSafeStorageItem('babyName', sanitizeStorageText(val, 512));
                }}
                disabled={userRole !== 'admin'}
                placeholder="e.g. Leo"
                className="w-full bg-gray-50 border border-solid border-gray-100 rounded-2xl px-4 py-3.5 text-xs font-bold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-primary transition-all disabled:opacity-50"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-baby-dob" className="text-[9px] font-black text-primary uppercase tracking-widest block pl-1">
                Baby's Date of Birth
              </label>
              <input
                id="settings-baby-dob"
                type="date"
                value={babyDob}
                onChange={(e) => {
                  const dob = sanitizeStorageDate(e.target.value);
                  setBabyDob(dob);
                  if (dob) setSafeStorageItem('babyDob', sanitizeStorageDate(dob));
                  const calculatedAge = sanitizeStorageText(calculateBabyAge(dob), 40);
                  setBabyAge(calculatedAge);
                  if (calculatedAge) setSafeStorageItem('babyAge', sanitizeStorageText(calculatedAge, 512));
                }}
                disabled={userRole !== 'admin'}
                className="w-full bg-gray-50 border border-solid border-gray-100 rounded-2xl px-4 py-3.5 text-xs font-bold text-gray-800 focus:outline-none focus:border-primary transition-all disabled:opacity-50"
              />
              {babyAge && (
                <p className="text-[10px] text-primary font-bold pl-1 mt-1">
                  Calculated Age: {babyAge}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-parent-name" className="text-[9px] font-black text-primary uppercase tracking-widest block pl-1">
                Parent Name
              </label>
              <input
                id="settings-parent-name"
                type="text"
                value={parentName}
                onChange={(e) => {
                  const val = sanitizeStorageText(e.target.value, 80);
                  setParentName(e.target.value);
                  setSafeStorageItem('parentName', sanitizeStorageText(val, 512));
                }}
                disabled={userRole !== 'admin'}
                placeholder="e.g. Mom"
                className="w-full bg-gray-50 border border-solid border-gray-100 rounded-2xl px-4 py-3.5 text-xs font-bold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-primary transition-all disabled:opacity-50"
              />
            </div>
          </div>
          
          {userRole === 'admin' && (
            <p className="text-[10px] text-gray-400 pl-1">
              Changes sync automatically across your connected devices.
            </p>
          )}
        </section>
      )}

      {/* Global Location & Local Realities */}
      <section className="bg-card p-6 sm:p-7 rounded-[36px] shadow-sm border border-white space-y-5 text-left">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center text-xl shadow-xs">
              🌍
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-800">Location &amp; Local Market</h2>
            </div>
          </div>
          <span className="text-xs font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            {globalLoc.currency} {globalLoc.currencyCode || ''}
          </span>
        </div>

        <div className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <p className="text-sm font-serif font-black text-gray-900">
                {globalLoc.name}
              </p>
            </div>
            <p className="text-[10px] text-gray-500 font-mono">
              Country: {globalLoc.country}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsLocationPickerOpen(true)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer border-none shadow-sm shrink-0"
          >
            <span>🗺️</span>
            <span>Change Location</span>
          </button>
        </div>

        <GlobalLocationPickerModal
          isOpen={isLocationPickerOpen}
          onClose={() => setIsLocationPickerOpen(false)}
          currentLocation={globalLoc}
          onSelectLocation={(loc) => {
            setGlobalLoc(loc);
            setSafeJsonStorageItem('ama_global_location', loc);
            setSuccessMsg(`Location updated to ${loc.name}.`);
            setTimeout(() => setSuccessMsg(''), 4000);
          }}
        />
      </section>
        </div>
      )}

      {activeSettingsTab === 'data' && (
        <div className="space-y-6">
      {/* Competitor Data Migration Assistant */}
      <section className="bg-card p-6 sm:p-7 rounded-[36px] shadow-sm border border-white space-y-5 text-left">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-xl shadow-xs">
            📲
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-800">Import from Another Tracker</h2>
          </div>
        </div>

        <p className="text-xs text-gray-500 leading-relaxed">
          Import your sleep, feeding, diaper, and growth exports from Huckleberry, Baby Tracker, or Sprout locally in your browser.
        </p>

        {migrationError && (
          <div className="p-3.5 bg-sky-50 text-sky-700 text-xs font-semibold rounded-2xl border border-solid border-sky-100 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-sky-500 shrink-0" />
            <span>{migrationError}</span>
          </div>
        )}

        {migrationSuccess && (
          <div className="p-4 bg-emerald-50 text-emerald-800 text-xs font-semibold rounded-2xl border border-solid border-emerald-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Migration complete! Reloading your updated care logs...</span>
          </div>
        )}

        {/* Upload box */}
        {!migratedStats && !migrationSuccess && (
          <div className="border-2 border-dashed border-gray-200 rounded-3xl p-6 text-center hover:bg-slate-50/50 hover:border-primary/55 transition-colors relative cursor-pointer">
            <input
              type="file"
              accept=".csv,.json"
              onChange={handleFileImport}
              id="competitor-file-uploader"
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
            <div className="space-y-2">
              <div className="w-11 h-11 bg-slate-100 text-slate-500 rounded-2xl flex items-center justify-center mx-auto text-lg">
                📁
              </div>
              <div className="text-xs font-bold text-gray-700">Click or Drag your CSV or JSON data export file here</div>
              <p className="text-[10px] text-gray-400">Supports exports from Huckleberry, Baby Tracker, Sprout, and generic logs</p>
            </div>
          </div>
        )}

        {/* Stats view */}
        {migratedStats && (
          <div className="p-5 bg-primary/5 rounded-3xl border border-solid border-primary/10 space-y-4 text-left">
            <h3 className="text-xs font-black text-gray-900 uppercase tracking-widest">Detected Records for Migration:</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-white rounded-2xl border border-gray-100">
                <span className="text-gray-400 block text-[9px] uppercase font-bold tracking-wider">Sleep Logs</span>
                <span className="text-sm font-serif font-black text-gray-800">{migratedStats.sleeps} detected</span>
              </div>
              <div className="p-3 bg-white rounded-2xl border border-gray-100">
                <span className="text-gray-400 block text-[9px] uppercase font-bold tracking-wider">Feeding Logs</span>
                <span className="text-sm font-serif font-black text-gray-800">{migratedStats.feeds} detected</span>
              </div>
              <div className="p-3 bg-white rounded-2xl border border-gray-100">
                <span className="text-gray-400 block text-[9px] uppercase font-bold tracking-wider">Diaper Changes</span>
                <span className="text-sm font-serif font-black text-gray-800">{migratedStats.diapers} detected</span>
              </div>
              <div className="p-3 bg-white rounded-2xl border border-gray-100">
                <span className="text-gray-400 block text-[9px] uppercase font-bold tracking-wider">Growth Weight Logs</span>
                <span className="text-sm font-serif font-black text-gray-800">{migratedStats.growths} detected</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleApplyMigration}
                className="flex-1 py-3 bg-primary hover:bg-primary/95 text-white font-bold rounded-2xl text-xs uppercase tracking-wider cursor-pointer border-none shadow-md shadow-primary/15 transition-all text-center"
              >
                Apply Data & Merge History
              </button>
              <button
                type="button"
                onClick={() => {
                  setMigratedStats(null);
                  setTempMigratedData(null);
                }}
                className="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-2xl text-xs uppercase tracking-wider cursor-pointer border-none transition-all"
              >
                Reset
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="bg-card p-6 sm:p-7 rounded-[36px] shadow-sm border border-white space-y-5 text-left">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-xl shadow-xs">
            📁
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-800">Personal Care Data Export (JSON/CSV)</h2>
          </div>
        </div>

        <p className="text-xs text-gray-500 leading-relaxed">
          Export your child care records locally as JSON or CSV anytime.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleExportJSON}
            className="flex items-center justify-center gap-2 py-3.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-2xl text-xs uppercase tracking-wider cursor-pointer border-none shadow-sm transition-all"
          >
            <span>Download JSON Ledger</span>
          </button>
          
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center justify-center gap-2 py-3.5 bg-white border border-solid border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-2xl text-xs uppercase tracking-wider cursor-pointer shadow-xs transition-all"
          >
            <span>Download CSV Spreadsheet</span>
          </button>
        </div>
      </section>
        </div>
      )}

      {activeSettingsTab === 'village' && (
        <div className="space-y-6">
      {!isSuperAdmin && (
      <section className="bg-card p-6 sm:p-7 rounded-[36px] shadow-sm border border-white space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-xl shadow-xs">
              🏘️
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-800">The Village: Care Circle & Roles</h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5 self-start sm:self-auto bg-primary/10 px-3 py-1.5 rounded-full border border-primary/20">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-[10px] font-black uppercase tracking-wider text-primary">
              Active: {ACTIVE_ROLE_LABEL[userRole] || 'Caregiver'}
            </span>
          </div>
        </div>

        <p className="text-xs text-gray-500 leading-relaxed">
          Coordinate feeds, sleeps, and diapers across parents, grandparents, and caregivers with role-based privacy.
        </p>

        {/* Multi-Baby & Multi-Role Connected Hubs Directory */}
        <div className="bg-emerald-50/60 p-5 rounded-3xl border border-emerald-200/80 space-y-4 text-left">
          <div>
            <h3 className="text-xs font-black text-emerald-950 uppercase tracking-wider">
              My Babies &amp; Connected Villages ({villageConnections.length})
            </h3>
            <p className="text-[11px] text-emerald-800 mt-0.5">
              Each child&apos;s logs and role permissions stay separated.
            </p>
          </div>

          {villageConnections.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {villageConnections.map((conn) => {
                const isActive = conn.villageToken === activeVillageToken;
                return (
                  <div
                    key={conn.villageToken}
                    className={`p-3.5 rounded-2xl border-2 flex items-center justify-between gap-2 transition-all ${
                      isActive
                        ? 'bg-white border-emerald-600 shadow-xs'
                        : 'bg-white/80 border-emerald-100 hover:border-emerald-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchVillage?.(conn.villageToken);
                        setSuccessMsg(`Switched active care hub to ${conn.babyName || 'Baby'}.`);
                        setTimeout(() => setSuccessMsg(''), 3000);
                      }}
                      className="flex-1 min-w-0 text-left bg-transparent border-none cursor-pointer p-0"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-black text-gray-900 truncate">
                          {conn.isOwnChild ? '👶' : '🏘️'} {conn.babyName || 'Baby'}
                        </span>
                        <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${CONN_ROLE_BADGE_CLASS[conn.role] || 'bg-slate-200 text-slate-800'}`}>
                          {CONN_ROLE_LABEL[conn.role] || 'Caregiver'}
                        </span>
                        {isActive && (
                          <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-gray-500 font-mono truncate mt-0.5">
                        {conn.babyAge || 'Care Hub'}
                      </p>
                    </button>
                    {!isActive && onRemoveVillageConnection && (
                      <button
                        type="button"
                        onClick={() => onRemoveVillageConnection(conn.villageToken)}
                        className="px-2 py-1 rounded-lg bg-gray-100 hover:bg-red-50 text-gray-500 hover:text-red-700 text-[10px] font-bold border-none cursor-pointer shrink-0"
                        title="Remove from saved hubs"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {onCreateOwnBabyHub && (
            <div className="p-3.5 rounded-2xl bg-white border border-emerald-200/80 space-y-2.5">
              <p className="text-[11px] font-black text-gray-900">
                + Add Your Own Child Hub (Parent / Admin)
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newOwnBabyName}
                  onChange={(e) => setNewOwnBabyName(e.target.value)}
                  placeholder="Baby's name (e.g. Zuri)"
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 outline-none focus:border-primary"
                />
                <input
                  type="date"
                  value={newOwnBabyDob}
                  onChange={(e) => setNewOwnBabyDob(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newOwnBabyName.trim()) {
                      setSuccessMsg('Please enter your baby’s name to create your Parent hub.');
                      setTimeout(() => setSuccessMsg(''), 3000);
                      return;
                    }
                    const calcAge = newOwnBabyDob ? calculateBabyAge(newOwnBabyDob) : 'Newborn';
                    onCreateOwnBabyHub({
                      babyName: newOwnBabyName.trim(),
                      babyDob: newOwnBabyDob,
                      babyAge: calcAge || 'Newborn'
                    });
                    setNewOwnBabyName('');
                    setNewOwnBabyDob('');
                    setSuccessMsg('Created & switched to your own Parent (Admin) Child Hub!');
                    setTimeout(() => setSuccessMsg(''), 3500);
                  }}
                  className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-[11px] font-black uppercase tracking-wider border-none cursor-pointer shrink-0"
                >
                  Create Hub
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 3 Interactive Role Selection Cards */}
        {isViewingRemoteHub && (
          <p className="text-[11px] font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-2xl text-left">
            You are viewing {babyName}&apos;s joined Village as{' '}
            <strong>{VIEWING_ROLE_LABEL[userRole] || 'Caregiver'}</strong>.
            Your permissions here are managed by the child&apos;s Primary Parent.
          </p>
        )}
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3.5 text-xs text-gray-700 text-left mb-3">
          Roles are assigned exclusively through the parent&apos;s Village invite link and cannot be changed arbitrarily.
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Admin Role */}
          <div
            className={`p-4 rounded-3xl border-2 transition-all relative flex flex-col justify-between text-left space-y-3 ${
              userRole === 'admin'
                ? 'bg-primary/5 border-primary shadow-md ring-2 ring-primary/25'
                : 'bg-white border-gray-100 opacity-75'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="w-9 h-9 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-lg">
                👑
              </div>
              <span className={`text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                userRole === 'admin' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {userRole === 'admin' ? 'Active Role' : 'Parent Access'}
              </span>
            </div>
            <div>
              <h3 className="text-xs font-black text-gray-800">Parent (Admin)</h3>
              <p className="text-[11px] text-gray-500 leading-normal mt-1">
                Full access to logs, private diary, village invites, and settings.
              </p>
            </div>
            <div className="text-[9px] font-bold text-primary flex items-center gap-1 pt-1 border-t border-primary/10">
              <CheckCircle2 className="w-3 h-3 text-primary" />
              <span>Unrestricted Permissions</span>
            </div>
          </div>

          {/* Family Circle Role */}
          <div
            className={`p-4 rounded-3xl border-2 transition-all relative flex flex-col justify-between text-left space-y-3 ${
              userRole === 'family'
                ? 'bg-primary/5 border-primary shadow-md ring-2 ring-primary/25'
                : 'bg-white border-gray-100 opacity-75'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="w-9 h-9 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-base">
                {userRole === 'family' ? '🏡' : '👪'}
              </div>
              <span className={`text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                userRole === 'family' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {userRole === 'family' ? 'Active Role' : 'Family Member'}
              </span>
            </div>
            <div>
              <h3 className="text-xs font-black text-gray-800">
                Family Circle
              </h3>
              <p className="text-[11px] text-gray-500 leading-normal mt-1">
                {userRole === 'family'
                  ? 'Optional Quick Care View with one-touch care logs, voice logging, and monitor access.'
                  : 'Simplified one-touch care logs, voice logging, and monitor access.'}
              </p>
            </div>
            <div className="text-[9px] font-bold text-primary flex items-center gap-1 pt-1 border-t border-primary/10">
              <CheckCircle2 className="w-3 h-3 text-primary" />
              <span>{userRole === 'family' ? 'Quick Care View Available' : 'Family Circle Access'}</span>
            </div>
          </div>

          {/* Nanny / Caregiver Role */}
          <div
            className={`p-4 rounded-3xl border-2 transition-all relative flex flex-col justify-between text-left space-y-3 ${
              userRole === 'nanny'
                ? 'bg-primary/5 border-primary shadow-md ring-2 ring-primary/25'
                : 'bg-white border-gray-100 opacity-75'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="w-9 h-9 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-lg">
                🧸
              </div>
              <span className={`text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                userRole === 'nanny' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {userRole === 'nanny' ? 'Active Role' : 'Caregiver Mode'}
              </span>
            </div>
            <div>
              <h3 className="text-xs font-black text-gray-800">Caregiver / Nanny</h3>
              <p className="text-[11px] text-gray-500 leading-normal mt-1">
                Fast shift logging for feeds, diapers, naps, and handover notes; private reflections shielded.
              </p>
            </div>
            <div className="text-[9px] font-bold text-primary flex items-center gap-1 pt-1 border-t border-primary/10">
              <Lock className="w-3 h-3 text-primary" />
              <span>Shift Logging • Family Shield</span>
            </div>
          </div>
        </div>

        {/* Unified Multi-Device Cloud Sync & Village Sharing Hub */}
        <div className="bg-slate-50/95 p-6 sm:p-8 rounded-[36px] border border-slate-200 shadow-xs space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-6">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-primary">Village Care Hub</span>
              <h3 className="text-xl font-serif font-black text-gray-900">Multi-Device Coordination</h3>
            </div>
            <div className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-emerald-700 border border-emerald-100 text-xs font-bold shadow-2xs">
              <ShieldCheck className="w-4 h-4" />
              <span>Private Village Sync</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* INVITE & SHARE SECTION — Strictly visible to Primary Parent (Admin) only */}
            {userRole === 'admin' ? (
              <div className="space-y-6">
                <div className="space-y-2">
                  <h4 className="font-black text-gray-900 text-sm uppercase tracking-wider flex items-center gap-2">
                    <Link className="w-4 h-4 text-primary" />
                    Invite a Partner or Caregiver
                  </h4>
                  <p className="text-xs text-gray-500 leading-relaxed font-medium">
                    Share a role-specific link or QR code with your family or caregiver.
                  </p>
                </div>

                <div className="space-y-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-2xs">
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleCreateCloudBackupAndInvite('family')}
                        disabled={isCreatingSync}
                        className="w-full py-3.5 px-3 bg-primary text-white text-[11px] font-black uppercase tracking-wider rounded-2xl hover:bg-primary/95 transition-all shadow-md shadow-primary/20 border-none cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {isCreatingSync && qrInviteRole === 'family' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Copy Family Invite Link</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCreateCloudBackupAndInvite('nanny')}
                        disabled={isCreatingSync}
                        className="w-full py-3.5 px-3 bg-slate-900 text-white text-[11px] font-black uppercase tracking-wider rounded-2xl hover:bg-black transition-all shadow-sm border-none cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {isCreatingSync && qrInviteRole === 'nanny' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Copy Nanny Invite Link</span>
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const nextOpen = !isQrModalOpen;
                          setIsQrModalOpen(nextOpen);
                          if (nextOpen) {
                            publishVillageSyncSnapshot(qrInviteRole).catch(() => {});
                          }
                        }}
                        className="flex-1 py-3 bg-gray-50 text-gray-700 text-[10px] font-black uppercase tracking-wider rounded-xl hover:bg-gray-100 border border-gray-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <QrCode className="w-4 h-4" />
                        <span>{isQrModalOpen ? 'Hide QR' : 'Show Share QR'}</span>
                      </button>
                      <div className="flex-[2] bg-slate-50 px-4 py-3 rounded-xl border border-gray-100 flex items-center justify-between">
                        <code className="font-mono text-[10px] font-bold text-gray-500 truncate max-w-[140px]">
                          {activeSyncToken || 'Not connected'}
                        </code>
                        <button 
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(activeSyncToken).catch(() => {});
                            setSuccessMsg('Token copied!');
                            setTimeout(() => setSuccessMsg(''), 2000);
                          }}
                          className="p-1.5 hover:bg-white rounded-md text-gray-400 hover:text-primary transition-colors cursor-pointer border-none bg-transparent"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <AnimatePresence>
                    {isQrModalOpen && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden pt-4 flex flex-col items-center gap-3 border-t border-gray-50 mt-2"
                      >
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setQrInviteRole('family')}
                            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border-none cursor-pointer ${qrInviteRole === 'family' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600'}`}
                          >
                            Family QR
                          </button>
                          <button
                            type="button"
                            onClick={() => setQrInviteRole('nanny')}
                            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border-none cursor-pointer ${qrInviteRole === 'nanny' ? 'bg-slate-900 text-white' : 'bg-gray-100 text-gray-600'}`}
                          >
                            Nanny QR
                          </button>
                        </div>
                        <div className="bg-white p-4 rounded-2xl shadow-inner border border-gray-50">
                          <OfflineQrCode
                            value={getSyncLink(qrInviteRole)}
                            size={144}
                            alt="Care Village invite QR code"
                          />
                        </div>
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">
                          Scan to Join {babyName || 'Baby'}'s Village ({qrInviteRole === 'family' ? 'Family Circle' : 'Caregiver / Nanny'})
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            ) : (
              <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-2xs flex flex-col justify-center gap-2 text-left">
                <h4 className="font-black text-gray-900 text-sm uppercase tracking-wider flex items-center gap-2">
                  <Lock className="w-4 h-4 text-primary" />
                  Parent-Managed Invites
                </h4>
                <p className="text-xs text-gray-500 leading-relaxed font-medium">
                  Village invite links and tokens for {babyName || 'Baby'} are restricted to the child&apos;s Primary Parent.
                </p>
              </div>
            )}

            <div className="space-y-6">
              <div className="space-y-2">
                <h4 className="font-black text-gray-900 text-sm uppercase tracking-wider flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-primary" />
                  Join Another Child&apos;s Village
                </h4>
                <p className="text-xs text-gray-500 leading-relaxed font-medium">
                  Paste the invite link sent by another child&apos;s parent to connect with your assigned role.
                </p>
              </div>

              <div className="space-y-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-2xs">
                <div className="space-y-3">
                  <label htmlFor="settingsscreen-field-1" className="text-[9px] font-black text-gray-400 uppercase tracking-widest pl-1">Full Village Invite Link</label>
                  <input id="settingsscreen-field-1"
                    type="text"
                    value={syncKeyInput}
                    onChange={(e) => setSyncKeyInput(e.target.value)}
                    placeholder="Paste the invite link sent by the parent"
                    className="w-full bg-slate-50 border border-gray-200 rounded-2xl px-4 py-4 text-xs font-mono font-bold text-gray-800 focus:outline-none focus:border-primary transition-colors placeholder:text-gray-300"
                  />
                  <button
                    type="button"
                    onClick={handleRestoreFromSyncKey}
                    disabled={isRestoringSync || !syncKeyInput.trim()}
                    className="w-full py-4 bg-slate-900 text-white text-xs font-black uppercase tracking-widest rounded-2xl hover:bg-black transition-all flex items-center justify-center gap-2 border-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isRestoringSync ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>{isRestoringSync ? 'Connecting...' : 'Connect to Village Hub'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Connected Village Members Directory & Dynamic Access Controls */}
          {villageMembers.length > 0 && (
            <div className="bg-white p-5 rounded-3xl border border-gray-100 space-y-3 text-left">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider flex items-center gap-2">
                  <Users className="w-4 h-4 text-primary" />
                  <span>Connected Village Members ({villageMembers.length})</span>
                </h4>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  Live Firestore Access Control
                </span>
              </div>

              <div className="space-y-2">
                {villageMembers.map((member) => {
                  const isSelf = currentUser?.uid === member.uid;
                  const isOwner = member.villageOwnerId === member.uid;
                  const isBusy = updatingMemberUid === member.uid;

                  return (
                    <div
                      key={member.uid}
                      className="p-3.5 rounded-2xl bg-slate-50/80 border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-gray-900">
                            {member.displayName || 'Village Member'}
                            {isSelf ? ' (You)' : ''}
                          </span>
                          <span
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${getMemberBadgeClass(member)}`}
                          >
                            {getMemberBadgeLabel(member)}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-500">
                          Joined {member.joinedAt ? new Date(member.joinedAt).toLocaleDateString() : 'recently'}
                        </p>
                      </div>

                      {userRole === 'admin' && !isOwner && onChangeMemberAccess && (
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            disabled={isBusy}
                            value={member.accessType}
                            onChange={(e) => {
                              void handleMemberRoleChange(member, e.target.value as VillageRole);
                            }}
                            className="bg-white border border-gray-200 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-gray-800 focus:outline-none"
                          >
                            <option value="admin">Parent (Admin)</option>
                            <option value="family">Family Circle</option>
                            <option value="nanny">Caregiver / Nanny</option>
                          </select>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              void handleMemberStatusToggle(member);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase border-none cursor-pointer transition-colors ${
                              member.status === 'revoked'
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-red-50 text-red-700 hover:bg-red-100'
                            }`}
                          >
                            {member.status === 'revoked' ? 'Restore' : 'Revoke'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Role Permissions Matrix */}
        <div className="space-y-2.5 text-left pt-1">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
              <span>📋</span>
              <span>Village Role Permissions Matrix</span>
            </h4>
            <span className="text-[9px] font-mono text-gray-400 uppercase">RBAC v2.4</span>
          </div>
          
          <div className="overflow-x-auto rounded-2xl border border-gray-100">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/80 text-[9px] font-black uppercase tracking-wider text-gray-500 border-b border-gray-100">
                <tr>
                  <th className="py-2.5 px-3">Feature Area</th>
                  <th className="py-2.5 px-3 text-center">Parent (Admin)</th>
                  <th className="py-2.5 px-3 text-center">Family Circle</th>
                  <th className="py-2.5 px-3 text-center">Caregiver / Nanny</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-[11px] text-gray-700 bg-white">
                <tr>
                  <td className="py-2 px-3 font-medium">🍼 Care Log (Feeds, Diapers, Hydration)</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">⏰ Medication, Naps & Alarm Schedules</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">📈 Growth Charts & Milestone Quests</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-gray-500 font-medium">👁️ View</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">✍️ Family Diary & AI Storybook</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-gray-500 font-bold">🔒 Shielded</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">🛡️ Privacy &amp; Data Protection</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-gray-400 font-medium">🔒 Read-Only</td>
                  <td className="py-2 px-3 text-center text-gray-400 font-medium">🔒 Read-Only</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">🗑️ Account Purge & Cloud Backup Deletion</td>
                  <td className="py-2 px-3 text-center text-primary font-bold">✅ Full</td>
                  <td className="py-2 px-3 text-center text-gray-400 font-bold">🚫 Locked</td>
                  <td className="py-2 px-3 text-center text-gray-400 font-bold">🚫 Locked</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
      )}
        </div>
      )}

      {activeSettingsTab === 'security' && (
        <div className="space-y-6">
      {/* Trust & Regulations Section */}
      <section className="bg-card p-6 rounded-[36px] shadow-sm border border-white space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-xl">
            🛡️
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-800">Privacy & Security Settings</h2>
          </div>
        </div>

        {/* Zero Tracking Toggle */}
        <div className="bg-gray-50/50 p-4 rounded-2xl border border-solid border-gray-100 flex justify-between items-center">
          <div className="space-y-1 max-w-[70%] text-left">
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${zeroThirdPartyTracking ? 'bg-primary' : 'bg-gray-400'}`} />
              <p className="text-xs font-bold text-gray-800">Zero Third-Party Tracking</p>
            </div>
            <p className="text-[10px] text-gray-400 leading-normal">
              Completely disables third-party cookies, trackers, and external analytics scripts. Data remains fully sandboxed.
            </p>
            {userRole !== 'admin' && (
              <p className="text-[9px] font-bold text-primary pt-0.5 flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" />
                <span>Managed by Primary Parent (Admin)</span>
              </p>
            )}
          </div>
          {userRole === 'admin' ? (
            <button
              type="button"
              onClick={() => handleToggleTracking(!zeroThirdPartyTracking)}
              className={`w-12 h-6 rounded-full relative transition-colors cursor-pointer border-none outline-none ${zeroThirdPartyTracking ? 'bg-primary' : 'bg-gray-200'}`}
            >
              <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-all ${zeroThirdPartyTracking ? 'right-0.5' : 'left-0.5'}`} />
            </button>
          ) : (
            <div className="flex items-center gap-1 text-[9px] font-bold text-gray-400 bg-gray-100 px-3 py-1.5 rounded-full border border-gray-200">
              <Lock className="w-3 h-3 text-gray-400" />
              <span>Admin Only</span>
            </div>
          )}
        </div>

        {/* Age Gate DOB verification */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between bg-gray-50/50 p-4 rounded-2xl border border-solid border-gray-100">
            <div>
              <p className="text-[10px] font-black text-primary uppercase tracking-widest pl-1 mb-1">
                Adult Age Confirmation (18+)
              </p>
              <p className="text-xs font-bold text-gray-800 pl-1">
                {parentDob ? new Date(parentDob).toLocaleDateString() : 'Not Set'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[9px] font-black uppercase bg-primary/10 text-primary">
              <UserCheck className="w-3 h-3" />
              <span>Adult Confirmed</span>
            </span>
          </div>
          <p className="text-[9px] text-gray-400 pl-1 leading-normal mt-2">
            Self-confirmed adult parent or guardian status for child profile access.
          </p>
        </div>
      </section>

      {/* Plain-Language Privacy & Encryption Summary + Collapsible Advanced Details */}
      <section className="bg-card p-6 rounded-[36px] shadow-sm border border-white space-y-5 text-left">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-800">Private Encryption &amp; Recovery</h2>
              <p className="text-[11px] text-gray-500">Your family&apos;s logs are encrypted on your device before syncing to the cloud.</p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            Protected
          </span>
        </div>

        <p className="text-xs text-gray-600 leading-relaxed">
          Only people with your private Care Village invite link (scanned offline on-device) can read {babyName || 'your baby'}&apos;s synced logs. You can optionally add a recovery passphrase below to seal your encryption keys so the server never sees them.
        </p>

        {/* Collapsible Technical Security Controls */}
        <button
          type="button"
          onClick={() => setShowAdvancedSecurity((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-gray-700 cursor-pointer transition-colors"
        >
          <span>Advanced Security Details</span>
          {showAdvancedSecurity ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
        </button>

        {showAdvancedSecurity && (
          <div className="space-y-4 pt-1">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void refreshSecurityPosture()}
                className="text-[10px] font-black uppercase tracking-wider text-primary border border-primary/20 bg-white px-3 py-1.5 rounded-full hover:bg-primary/5 cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Re-verify</span>
              </button>
            </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-gray-50/70 border border-gray-100 space-y-1">
            <p className="font-bold text-gray-800 flex items-center justify-between">
              <span>Strict Nonce CSP</span>
              <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                {serverSecurityInfo.cspActive ? 'Enforced' : 'Active'}
              </span>
            </p>
            <p className="text-[10px] text-gray-500">Per-request cryptographic script nonces block unauthorized inline scripts and eval.</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-gray-50/70 border border-gray-100 space-y-1">
            <p className="font-bold text-gray-800 flex items-center justify-between">
              <span>Subresource Integrity (SRI)</span>
              <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                {serverSecurityInfo.sriAssetCount > 0 ? `${serverSecurityInfo.sriAssetCount} SHA-384` : 'SHA-384 Ready'}
              </span>
            </p>
            <p className="text-[10px] text-gray-500">Production bundles carry SHA-384 integrity digests checked by the browser before execution.</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-gray-50/70 border border-gray-100 space-y-1">
            <p className="font-bold text-gray-800 flex items-center justify-between">
              <span>Built-In Web Crypto (All Devices)</span>
              <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                {nonExtractableInfo.verified ? `Primary • ${nonExtractableInfo.storageBackend}` : 'Primary • Checking'}
              </span>
            </p>
            <p className="text-[10px] text-gray-500">
              Primary protection on iOS, Android, and desktop with zero installation required. AES-256-GCM CryptoKey created with extractable=false so raw key bytes cannot be exported.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-gray-50/70 border border-gray-100 space-y-1">
            <p className="font-bold text-gray-800 flex items-center justify-between">
              <span>Optional Desktop Extension</span>
              <span
                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                  zkExtStatus.installed && zkExtStatus.unlocked
                    ? 'text-emerald-700 bg-emerald-50'
                    : zkExtStatus.installed
                    ? 'text-amber-700 bg-amber-50'
                    : 'text-slate-600 bg-slate-200/70'
                }`}
              >
                {zkExtStatus.installed
                  ? zkExtStatus.unlocked
                    ? `Active (${zkExtStatus.keyFingerprint || 'ZK'})`
                    : 'Locked'
                  : 'Desktop Extra Only'}
              </span>
            </p>
            <p className="text-[10px] text-gray-500">
              Not required for zero-knowledge protection. Optional isolated key vault for desktop Chromium browsers only (not on Chrome/Edge/Firefox stores or mobile Safari/Chrome).
            </p>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-primary" />
                <span>Optional Desktop Extension (Chromium Developer Mode Only)</span>
              </p>
              <p className="text-[10px] text-gray-500 mt-0.5">
                Most users do not need this — the built-in Web Crypto + Passphrase-Wrapped Vault already protects all phones, tablets, and computers. This zip is not published on Chrome, Edge, or Firefox stores and does not run on mobile Safari or mobile Chrome. On desktop Chrome, Edge, or Brave, unzip and load via <code className="bg-white px-1 py-0.5 rounded">chrome://extensions</code> &rarr; Developer Mode &rarr; Load Unpacked.
              </p>
            </div>
            <a
              href="/api/security/companion-extension.zip"
              download="ama-zk-vault-extension.zip"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold no-underline transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Extension (.zip)</span>
            </a>
          </div>

          {serverSecurityInfo.extensionSha384 && (
            <p className="text-[9px] font-mono text-gray-500 break-all">
              ZIP SRI: {serverSecurityInfo.extensionSha384}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
            <div className="flex items-center gap-2 text-xs text-gray-700 font-semibold">
              <input
                id="settings-zk-ext-toggle"
                type="checkbox"
                checked={zkExtMode}
                onChange={(e) => {
                  const next = e.target.checked;
                  setZkExtMode(next);
                  setZeroKnowledgeExtensionMode(next);
                  setSuccessMsg(
                    next
                      ? 'Zero-Knowledge Extension Sealing enabled (delegates to extension when unlocked).'
                      : 'Standard multi-device Web Crypto mode restored.'
                  );
                  setTimeout(() => setSuccessMsg(''), 3500);
                }}
                className="w-4 h-4 accent-primary cursor-pointer"
              />
              <label htmlFor="settings-zk-ext-toggle" className="cursor-pointer">
                Delegate workspace encryption to Companion Extension when unlocked
              </label>
            </div>

            <button
              type="button"
              onClick={() => void handleRunNonExtractableSelfTest()}
              className="text-[10px] font-bold text-primary bg-white border border-primary/20 px-3 py-1.5 rounded-xl hover:bg-primary/5 cursor-pointer"
            >
              Verify Non-Extractable Key
            </button>
          </div>

          {zkSelfTestStatus && (
            <p className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
              {zkSelfTestStatus}
            </p>
          )}
        </div>
          </div>
        )}

        {/* Zero-Knowledge Passphrase Vault & Offline Recovery Kit */}
        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span>Passphrase-Wrapped Cloud Key Vault (True Zero-Knowledge)</span>
              </p>
              <p className="text-[10px] text-gray-500 mt-0.5">
                Wrap your encryption keys locally with PBKDF2-SHA256 (310,000 rounds) + AES-256-GCM before syncing, so the server never sees raw keys.
              </p>
            </div>
            <span
              className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                zkWrappedMode ? 'text-emerald-700 bg-emerald-100' : 'text-slate-600 bg-slate-200/70'
              }`}
            >
              {zkWrappedMode ? 'Server-Blind Vault Active' : 'Standard Sync Mode'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-2">
              <p className="text-[11px] font-bold text-gray-800">
                {zkWrappedMode ? 'Rotate / Update Vault Passphrase' : 'Seal Keys with Recovery Passphrase'}
              </p>
              <input
                type="password"
                value={zkPassphrase}
                onChange={(e) => setZkPassphrase(e.target.value)}
                placeholder="New passphrase (min 8 chars)"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs outline-none focus:border-primary"
              />
              <input
                type="password"
                value={zkConfirmPassphrase}
                onChange={(e) => setZkConfirmPassphrase(e.target.value)}
                placeholder="Confirm recovery passphrase"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs outline-none focus:border-primary"
              />
              <button
                type="button"
                disabled={zkVaultBusy}
                onClick={() => void handleEnablePassphraseVault()}
                className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-60 cursor-pointer transition-colors"
              >
                {zkVaultBusy ? 'Sealing...' : zkWrappedMode ? 'Re-Wrap & Rotate Vault' : 'Enable Server-Blind Vault'}
              </button>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-2 flex flex-col justify-between">
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-gray-800">Unlock Vault on This Device</p>
                <input
                  type="password"
                  value={zkUnlockPassphrase}
                  onChange={(e) => setZkUnlockPassphrase(e.target.value)}
                  placeholder="Enter recovery passphrase"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={zkVaultBusy}
                  onClick={() => void handleUnlockPassphraseVault()}
                  className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {zkVaultBusy ? 'Unlocking...' : cachedEnvelope ? 'Unlock Synced Keys' : 'Fetch & Unlock Vault'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleExportRecoveryKit}
                  className="text-[10px] font-bold text-gray-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg cursor-pointer"
                >
                  Export Offline Kit (.json)
                </button>
                <div>
                  <label htmlFor="settings-import-recovery-kit" className="inline-block text-[10px] font-bold text-primary bg-primary/10 hover:bg-primary/15 px-2.5 py-1.5 rounded-lg cursor-pointer">
                    Import Offline Kit
                  </label>
                  <input id="settings-import-recovery-kit" type="file" accept="application/json,.json" onChange={handleImportRecoveryKit} className="hidden" />
                </div>
              </div>
            </div>
          </div>

          {zkVaultStatus && (
            <p className="text-[10px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
              {zkVaultStatus}
            </p>
          )}
        </div>
      </section>

      {/* Local Obfuscation Preview (inside Advanced Security Details) */}
      {showAdvancedSecurity && (
      <section className="bg-card p-6 rounded-[36px] shadow-sm border border-white space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center text-xl">
            🔑
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-800">Local Obfuscation Preview</h2>
          </div>
        </div>

        <div className="bg-gray-50/50 p-4 rounded-2xl border border-solid border-gray-100 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider">
              Encryption Cipher:
            </p>
            <span className="text-[9px] font-mono text-gray-500">AES-256-GCM + HKDF-SHA256</span>
          </div>
          <p className="text-[10px] text-gray-400 leading-normal">
            Your synced snapshot payloads are encrypted client-side with authenticated AES-256-GCM cryptography (random 16-byte salt &amp; 12-byte IV via Web Crypto API) before transport and Firestore storage, and optionally sealed with a non-extractable device key or isolated companion extension.
          </p>
        </div>

        {/* Interactive Decoder tool */}
        {userRole === 'admin' ? (
          <div className="space-y-3">
            <div className="flex justify-between items-center pl-1">
              <label htmlFor="settings-live-decoder-input" className="text-[10px] font-black text-primary uppercase tracking-widest">
                Live Decoder Tool
              </label>
              <button
                type="button"
                onClick={() => void handleLoadActiveTelemetryPayload()}
                className="text-[9px] font-black uppercase text-primary border border-solid border-primary/20 px-2.5 py-1 rounded-full hover:bg-primary/5 cursor-pointer bg-white transition-colors"
              >
                Load Encrypted Session Snapshot
              </button>
            </div>

            <textarea
              id="settings-live-decoder-input"
              value={decrypterInput}
              onChange={(e) => {
                setDecrypterInput(e.target.value);
                void handleDecrypt(e.target.value);
              }}
              placeholder="Paste AES-256-GCM ciphertext payload here (starts with enc_gcm_v2:)..."
              className="w-full bg-gray-50 border border-solid border-gray-100 rounded-2xl p-3 text-[10px] font-mono text-gray-700 h-20 placeholder-gray-400 focus:outline-none focus:border-primary transition-all resize-none"
            />

            {decrypterOutput && (
              <div className="space-y-1">
                <span className="text-[9px] font-black text-primary uppercase tracking-widest pl-1 block">
                  Decoded Output Plaintext:
                </span>
                <pre className="w-full bg-gray-900 border border-solid border-gray-900 rounded-2xl p-3 text-[10px] font-mono text-sky-300 overflow-x-auto h-28 leading-normal">
                  {decrypterOutput}
                </pre>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 bg-gray-50/70 rounded-2xl border border-gray-100 flex items-center gap-3 text-left">
            <div className="w-8 h-8 rounded-xl bg-gray-200 text-gray-500 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-700">Live Decoder Restricted</p>
              <p className="text-[10px] text-gray-400">Session payload inspection is restricted to the Primary Parent (Admin).</p>
            </div>
          </div>
        )}
      </section>
      )}
        </div>
      )}

      {activeSettingsTab === 'data' && (
        <div className="space-y-6">
      {/* Local Care Activity Log */}
      <section className="bg-card p-6 rounded-[36px] shadow-sm border border-white space-y-6">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center text-xl">
              📋
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-800">Local Care Activity Log</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyLogs}
            className="p-2 bg-gray-50 border border-solid border-gray-100 rounded-full hover:bg-gray-100 transition-colors cursor-pointer text-gray-500 border-none"
            title="Download Logs JSON"
          >
            <FileCode className="w-4 h-4" />
          </button>
          
    </div>

        {/* Filters */}
        <div className="space-y-2">
          <input 
            type="text"
            value={searchLogQuery}
            onChange={(e) => setSearchLogQuery(e.target.value)}
            placeholder="Search audit actions or details..."
            className="w-full bg-gray-50 border border-solid border-gray-100 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 placeholder-gray-400 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1">
            {['ALL', 'SECURITY', 'DATA_ACCESS', 'ACCOUNT', 'HEALTH_RECORD'].map(cat => (
              <button
                type="button"
                key={cat}
                onClick={() => setFilterLogCategory(cat)}
                className={`px-2.5 py-1 rounded-full text-[8px] font-black uppercase tracking-wider border border-solid transition-all cursor-pointer ${
                  filterLogCategory === cat 
                    ? 'bg-primary border-primary text-white' 
                    : 'bg-white border-gray-100 text-gray-400 hover:bg-gray-50'
                }`}
              >
                {cat}
              </button>
            ))}
            
    </div>
          
    </div>

        {/* Logs list */}
        <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
          {filteredLogs.length > 0 ? (
            filteredLogs.map(log => (
              <div key={log.id} className="bg-gray-50/50 p-3 rounded-xl border border-solid border-gray-100 text-[10px] space-y-1">
                <div className="flex justify-between items-center">
                  <span className="px-1.5 py-0.5 rounded text-[8px] font-black bg-primary/10 text-primary border border-primary/20">
                    {log.category}
                  </span>
                  <span className="text-[8px] text-gray-400">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>
                <p className="font-bold text-gray-800">{log.action}</p>
                <p className="text-gray-500 leading-normal text-[9px]">{log.details}</p>
                <p className="text-[8px] font-mono text-gray-400">Actor: {log.userEmail}</p>
              </div>
            ))
          ) : (
            <p className="text-center text-gray-400 text-[10px] italic py-4">No matching audit logs found.</p>
          )}
        </div>
      </section>

      {/* Help Center & Comprehensive App User Guide */}
      <section className="bg-card p-6 rounded-[36px] shadow-sm border border-white space-y-5 text-left">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center text-xl">
            📖
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-800">Help Center & User Guide</h2>
            <p className="text-[9px] text-primary font-bold uppercase tracking-wider">In-App Feature Documentation</p>
          </div>
        </div>

        <p className="text-xs text-gray-500 font-medium leading-relaxed">
          Guides for feeding, cry soothing, meal plans, Village roles, and privacy.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigate ? onNavigate('blog') : null}
            className="w-full py-3.5 px-3 bg-primary text-white hover:bg-primary-dark rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer border-none"
          >
            <span className="text-sm">📚</span>
            <span>Blog</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate ? onNavigate('landing') : null}
            className="w-full py-3.5 px-3 bg-gray-900 hover:bg-gray-800 text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer border-none"
          >
            <span className="text-sm">🍼</span>
            <span>About App</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate ? onNavigate('user-guide') : null}
            className="w-full py-3.5 px-3 bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-primary shrink-0" />
            <span>User Manual</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate ? onNavigate('legal-terms') : null}
            className="w-full py-3.5 px-3 bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <span>Privacy & Terms</span>
          </button>
        </div>
      </section>

      {/* Project Contributors Section */}
      <section className="bg-card p-6 rounded-[36px] shadow-sm border border-white space-y-5 text-left">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center text-xl">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-800">Project Contributors</h2>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-gray-50/50 p-3.5 rounded-2xl border border-gray-100 flex items-start gap-3">
            <div className="w-7 h-7 rounded-xl bg-white border border-gray-100 flex items-center justify-center text-xs shadow-xs font-black text-primary shrink-0">
              EO
            </div>
            <div>
              <p className="text-xs font-bold text-gray-800">Ekenedilichukwu Okoli</p>
              <p className="text-[10px] text-gray-500 font-medium">Software Developer and engineer</p>
            </div>
          </div>

          <div className="bg-gray-50/50 p-3.5 rounded-2xl border border-gray-100 flex items-start gap-3">
            <div className="w-7 h-7 rounded-xl bg-white border border-gray-100 flex items-center justify-center text-xs shadow-xs font-black text-primary shrink-0">
              OO
            </div>
            <div>
              <p className="text-xs font-bold text-gray-800">Ogochukwu Okoli</p>
              <p className="text-[10px] text-gray-500 font-medium">Nutraceuticals/functional foods scientist and Developer</p>
            </div>
          </div>

          <div className="bg-gray-50/50 p-3.5 rounded-2xl border border-gray-100 flex items-start gap-3">
            <div className="w-7 h-7 rounded-xl bg-white border border-gray-100 flex items-center justify-center text-xs shadow-xs font-black text-primary shrink-0">
              NN
            </div>
            <div>
              <p className="text-xs font-bold text-gray-800">Ngozi Obika-Ndiri</p>
              <p className="text-[10px] text-gray-500 font-medium">Maternal and child health Nurse</p>
            </div>
          </div>
        </div>
      </section>

      {!isSuperAdmin && (
        <>
          {/* Child's Care Logs & Information Section (Strictly Primary Parent Only) */}
          <section className="bg-amber-50/60 p-6 rounded-[36px] border border-amber-200 space-y-4 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center text-xl">
                👶
              </div>
              <div>
                <h2 className="text-sm font-bold text-gray-800">Child's Care Logs &amp; Information</h2>
                <p className="text-[9px] text-amber-800 font-bold uppercase tracking-wider">Primary Parent Authority</p>
              </div>
            </div>

            <p className="text-[10px] text-gray-600 leading-normal">
              {userRole === 'admin' 
                ? `As the Primary Parent, you hold sole authority to delete or reset ${babyName || 'your baby'}'s care logs, feeding timers, sleep records, diaper history, and growth information.`
                : `Caregiver Protection: Only the Primary Parent can delete or clear ${babyName || 'the baby'}'s care logs and history. Caregivers and family members cannot erase child care data.`}
            </p>

            {userRole === 'admin' ? (
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget('child_logs');
                  setDeleteStep(1);
                  setDeleteConfirmationText('');
                  setShowDeleteModal(true);
                }}
                className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer border-none shadow-sm"
              >
                Erase Child's Care Logs &amp; Records
              </button>
            ) : (
              <div className="p-3.5 bg-white/80 rounded-2xl border border-amber-200 flex items-center justify-between text-left">
                <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Primary Parent Action Only</span>
                </div>
                <span className="text-[10px] text-gray-500">Caregivers cannot delete child care records.</span>
              </div>
            )}
          </section>

          {/* Permanent Account Deletion Section (UNRESTRICTED - Available to Everyone) */}
          <section className="bg-pink-50/60 p-6 rounded-[36px] border border-pink-200 space-y-4 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-pink-100 text-gray-700 flex items-center justify-center text-xl">
                ⚠️
              </div>
              <div>
                <h2 className="text-sm font-bold text-gray-800">Permanent Account Deletion</h2>
                <p className="text-[9px] text-gray-500 font-bold uppercase tracking-wider">Unrestricted User Control</p>
              </div>
            </div>

            <p className="text-[10px] text-gray-600 leading-normal">
              Permanent account deletion is unrestricted: anyone can permanently erase their user account and cloud data at any time. This clears your user records from the cloud, removes your login credentials, and wipes local device storage.
            </p>

            <button
              type="button"
              onClick={() => {
                setDeleteTarget('account');
                setDeleteStep(1);
                setDeleteConfirmationText('');
                setShowDeleteModal(true);
              }}
              className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer border-none shadow-sm"
            >
              Permanently Erase My Account &amp; Cloud Data
            </button>
          </section>
        </>
      )}
        </div>
      )}

      {/* Delete Confirmation Dialog Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-6 z-50">
          <div className="bg-white w-full max-w-sm rounded-[36px] p-6 shadow-2xl border border-solid border-gray-100 space-y-6 relative animate-in fade-in zoom-in-95 duration-150 text-left">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 hover:text-gray-600 cursor-pointer border-none"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <h3 className="text-base font-serif font-black text-gray-800">
                {deleteTarget === 'account' ? 'Permanent Account Erasure' : "Erase Child's Care Logs"}
              </h3>
              <p className="text-[10px] text-primary font-bold uppercase tracking-wider">
                {deleteTarget === 'account' ? 'Irreversible Cloud Wipe' : 'Primary Parent Security Check'}
              </p>
            </div>

            {deleteStep === 1 && (
              <div className="space-y-4">
                <p className="text-xs text-gray-600 leading-relaxed">
                  {deleteTarget === 'account'
                    ? 'Are you certain you want to permanently delete your account and erase your personal cloud data? Your user profile, settings, and local cached session will be permanently destroyed.'
                    : `Are you certain you want to erase all feeding logs, sleep schedules, diaper records, and health data for ${babyName || 'your baby'}? Your parent account remains active, but baby care logs will be completely wiped.`}
                </p>
                <button
                  type="button"
                  onClick={() => setDeleteStep(2)}
                  className={`w-full py-3 text-white text-[10px] font-black uppercase tracking-widest rounded-2xl cursor-pointer border-none ${
                    deleteTarget === 'account' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  Yes, I Understand. Continue.
                </button>
              </div>
            )}

            {deleteStep === 2 && (
              <div className="space-y-4">
                <p className="text-xs text-gray-600 leading-relaxed">
                  {deleteTarget === 'account' ? (
                    <>
                      To confirm permanent deletion of your account, please type the word <strong className="text-gray-800 font-bold uppercase font-mono bg-pink-50 border border-pink-200 px-1.5 py-0.5 rounded">DELETE</strong> below:
                    </>
                  ) : (
                    <>
                      To confirm erasing all care logs for {babyName || 'your child'}, please type the word <strong className="text-gray-800 font-bold uppercase font-mono bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">ERASE</strong> below:
                    </>
                  )}
                </p>
                <input 
                  type="text"
                  value={deleteConfirmationText}
                  onChange={(e) => setDeleteConfirmationText(e.target.value)}
                  placeholder={deleteTarget === 'account' ? 'Type DELETE' : 'Type ERASE'}
                  className="w-full bg-gray-50 border border-solid border-gray-200 rounded-xl px-4 py-3 text-sm font-bold text-gray-800 text-center uppercase tracking-widest focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    void (deleteTarget === 'account' ? executePurge() : executeChildLogsPurge());
                  }}
                  disabled={
                    (deleteTarget === 'account' ? deleteConfirmationText.toUpperCase() !== 'DELETE' : deleteConfirmationText.toUpperCase() !== 'ERASE') ||
                    isDeleting
                  }
                  className={`w-full py-3 text-white text-[10px] font-black uppercase tracking-widest rounded-2xl disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer border-none shadow-md ${
                    deleteTarget === 'account' ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-200' : 'bg-amber-600 hover:bg-amber-700 shadow-amber-200'
                  }`}
                >
                  {isDeleting 
                    ? 'Processing...' 
                    : (deleteTarget === 'account' ? 'Permanently Erase My Account' : "Erase Child's Care Logs")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};


