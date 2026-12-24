import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Home, Utensils, BookOpen, Calendar, Link, Lock,
  Activity as ActivityIcon, Mail, User
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MOCK_MEALS } from './constants';
import { Meal, Activity, Reminder, PRNDoseLog, PRNSchedule } from './types';
import { DEFAULT_VACCINE_SCHEDULE, sanitizeVaccineSchedule } from './constants/babyData';
import {
  calculateBabyAge,
  drawThreeRandomQuests,
  encryptStringAsync,
  decryptStringAsync,
  processCloudDataAsync,
  getOrCreateWorkspaceKey,
  setWorkspaceKey,
  getOrCreateVillageEncryptionKey,
  setVillageEncryptionKey,
  encodeBase64Utf8,
  decodeBase64Utf8,
  stripHeavyMemoryImagesForSummary,
  mergeMemoryRecords,
  getZeroKnowledgeWrappedMode,
  setZeroKnowledgeWrappedMode,
  setCachedWrappedBundleEnvelope,
} from './utils/helpers';
import { writeNursingTimerState, readNursingTimerState, computeNursingDisplaySeconds } from './utils/fluidUnits';
import { OfflineQrCode } from './components/OfflineQrCode';
import { saveMemoriesToIdb, loadMemoriesFromIdb, clearMemoriesFromIdb } from './utils/memoryCacheStore';
import { apiFetch, apiFetchOfflineResilient, flushOfflineMutationQueue, getAdminDeviceId, getInMemoryAdminToken, setInMemoryAdminToken } from './utils/apiClient';
import { getDueRemindersNow, parseToMinutes, playSynthesizedChime } from './utils/scheduleEngine';
import { ActiveAlarmModal } from './components/ActiveAlarmModal';
import { VoiceAssistant } from './components/VoiceAssistant';
import { LegalConsentModal } from './components/LegalConsentModal';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { Dashboard } from './components/Dashboard';
import { RemindersScreen } from './components/RemindersScreen';
import { NotificationsScreen } from './components/NotificationsScreen';
const AppUserGuide = React.lazy(() => import('./components/AppUserGuide').then((m) => ({ default: m.AppUserGuide })));
const LegalTermsScreen = React.lazy(() => import('./components/LegalTermsScreen').then((m) => ({ default: m.LegalTermsScreen })));
const AiMealPlanner = React.lazy(() => import('./components/AiMealPlanner').then((m) => ({ default: m.AiMealPlanner })));
const BabyMonitor = React.lazy(() => import('./components/BabyMonitor').then((m) => ({ default: m.BabyMonitor })));
const RecipeLibrary = React.lazy(() => import('./components/RecipeLibrary').then((m) => ({ default: m.RecipeLibrary })));
const RecipeDetail = React.lazy(() => import('./components/RecipeLibrary').then((m) => ({ default: m.RecipeDetail })));
const AddRecipeScreen = React.lazy(() => import('./components/RecipeLibrary').then((m) => ({ default: m.AddRecipeScreen })));
const FeedingTracker = React.lazy(() => import('./components/FeedingTracker').then((m) => ({ default: m.FeedingTracker })));
const BlogScreen = React.lazy(() => import('./components/BlogScreen').then((m) => ({ default: m.BlogScreen })));
const BlogArticleDetail = React.lazy(() => import('./components/BlogArticleDetail').then((m) => ({ default: m.BlogArticleDetail })));
const AboutScreen = React.lazy(() => import('./components/AboutScreen').then((m) => ({ default: m.AboutScreen })));
const ContactScreen = React.lazy(() => import('./components/ContactScreen').then((m) => ({ default: m.ContactScreen })));
const SafetyGuideScreen = React.lazy(() => import('./components/SafetyGuideScreen').then((m) => ({ default: m.SafetyGuideScreen })));
const SuperAdminStudio = React.lazy(() => import('./components/SuperAdminStudio').then((m) => ({ default: m.SuperAdminStudio })));
import { InlinePageEditor } from './components/InlinePageEditor';
import { InlineBlogEditor } from './components/InlineBlogEditor';
import {
  authenticateSuperAdminWithFirebase,
  blogArticleToCmsRecord,
  cmsArticleToBlogArticle,
  fetchPublicCmsContent,
  fetchSuperAdminStatus,
  mergeBlogArticles,
  CMS_PAGE_LABELS,
  type CmsArticleRecord,
  type CmsPageId,
  type CmsPageOverride,
} from './utils/cms';
import { BLOG_ARTICLES, BlogArticle } from './constants/blogArticles';
import { BabyProfile } from './types';

const ActivityTracker = React.lazy(() => import('./components/ActivityTracker').then((m) => ({ default: m.ActivityTracker })));
const Journal = React.lazy(() => import('./components/Journal').then((m) => ({ default: m.Journal })));
const ActivitiesScreen = React.lazy(() => import('./components/ActivitiesScreen').then((m) => ({ default: m.ActivitiesScreen })));
const SettingsScreen = React.lazy(() => import('./components/SettingsScreen').then((m) => ({ default: m.SettingsScreen })));
const CommunitySupportScreen = React.lazy(() => import('./components/CommunitySupportScreen').then((m) => ({ default: m.CommunitySupportScreen })));
const LocalDirectoriesScreen = React.lazy(() => import('./components/LocalDirectoriesScreen').then((m) => ({ default: m.LocalDirectoriesScreen })));
const MotherCareScreen = React.lazy(() => import('./components/MotherCareScreen').then((m) => ({ default: m.MotherCareScreen })));
import { deleteUser } from 'firebase/auth';
import {
  auth, db, googleProvider, firebaseProjectId, signInWithPopup, signOut, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, updateProfile,
  doc, setDoc, updateDoc, getDoc, deleteDoc, onSnapshot, collection, query, where, getDocs, FirebaseUser,
  handleFirestoreError, OperationType
} from './firebase';
import { createSecureId } from './utils/ids';
import {
  parseVillageInviteFromUrl,
  extractVillageInviteFromInput,
  clearVillageInviteFromUrl,
  getStoredVillageToken,
  ensureVillageToken,
  clearStoredVillageConnection,
  ensureVillageConnection,
  updateVillageMemberAccess,
  propagateVillagePermissions,
  upsertVillageBabyLog,
  deleteVillageBabyLog,
  upsertVillageFamilyDiaryEntry,
  pushSharedLogsSnapshot,
  pushFamilyDiarySnapshot,
  updateVillageHubMetadata,
  getStableLogId,
  mergeLogArraysByIdentity,
  subscribeToVillageRealtime,
  loadVillageConnections,
  saveVillageConnections,
  upsertVillageConnectionEntry,
  removeVillageConnectionEntry,
  saveVillageLocalCache,
  loadVillageLocalCache,
  generateNewVillageToken,
  listUserVillages,
  buildUserVillageIndex,
  type UserVillageIndexEntry,
  type VillageConnectionEntry,
  type VillageLocalCacheSnapshot,
  type VillageMemberRecord,
  type VillageRole
} from './utils/villageSync';
import { sanitizeStorageDate, sanitizeStorageText, sanitizeStorageToken, setSafeJsonStorageItem, setSafeStorageItem } from './utils/safeStorage';

const ROLE_TOAST_LABELS: Record<VillageRole, string> = {
  admin: 'Parent',
  nanny: 'Caregiver',
  family: 'Family',
};

const resolveInviteRoleFromInputs = (
  parsed: ReturnType<typeof extractVillageInviteFromInput>,
  urlInvite: ReturnType<typeof parseVillageInviteFromUrl>,
  rawInput: string
): VillageRole | null => {
  if (parsed.role) return parsed.role;
  if (parsed.villageToken && urlInvite.villageToken === parsed.villageToken) return urlInvite.role;
  if (!rawInput.trim()) return urlInvite.role;
  return null;
};

export default function App() {
  // Subscriptions and paywalls disabled — all features open to families
  const isPremium = true;
  const setIsSubscriptionModalOpen = (_open: boolean) => {};
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [superAdminToken, setSuperAdminToken] = useState<string | null>(() => {
    try {
      localStorage.removeItem('ama_admin_token');
      const stored = sessionStorage.getItem('ama_admin_token');
      return stored && stored.startsWith('adm.') ? stored : null;
    } catch {
      return null;
    }
  });
  const [serverAdminStatus, setServerAdminStatus] = useState<{
    isSuperAdmin: boolean;
    isVerifiedFirebaseSuperAdmin: boolean;
  }>({ isSuperAdmin: false, isVerifiedFirebaseSuperAdmin: false });
  const [appToast, setAppToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const isSuperAdminRef = useRef<boolean>(false);

  const updateSuperAdminToken = useCallback((token: string | null) => {
    setSuperAdminToken(token);
    setInMemoryAdminToken(token);
    try {
      localStorage.removeItem('ama_admin_token');
      if (token) {
        sessionStorage.setItem('ama_admin_token', token);
      } else {
        sessionStorage.removeItem('ama_admin_token');
      }
    } catch {
      // safe storage
    }
  }, []);

  const showAppToast = (message: string, type: 'success' | 'error' = 'success') => {
    setAppToast({ type, message });
    setTimeout(() => setAppToast(null), 5000);
  };

  const [cmsArticles, setCmsArticles] = useState<CmsArticleRecord[]>([]);
  const [cmsPages, setCmsPages] = useState<Partial<Record<CmsPageId, CmsPageOverride>>>({});
  const [editingCmsPageId, setEditingCmsPageId] = useState<CmsPageId | null>(null);
  const [blogEditorOpen, setBlogEditorOpen] = useState(false);
  const [articleToEdit, setArticleToEdit] = useState<CmsArticleRecord | null>(null);

  const reloadCmsContent = useCallback(async () => {
    const content = await fetchPublicCmsContent();
    setCmsArticles(content.articles);
    setCmsPages(content.pages);
  }, []);

  useEffect(() => {
    void reloadCmsContent();
  }, [reloadCmsContent]);

  const lastFocusAuthCheckRef = useRef<number>(0);

  const refreshAdminStatus = useCallback(async (forceTokenRefresh = false) => {
    try {
      let tokenToVerify: string | null = superAdminToken || getInMemoryAdminToken();
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        const prevVerified = Boolean(auth.currentUser.emailVerified);
        try {
          await auth.currentUser.reload();
        } catch {
          // Ignore reload error when offline
        }
        const nowVerified = Boolean(auth.currentUser.emailVerified);
        if (nowVerified !== prevVerified) {
          setCurrentUser(auth.currentUser);
        }
        const fbToken = await auth.currentUser
          .getIdToken(forceTokenRefresh || (nowVerified && !prevVerified))
          .catch(() => null);
        if (fbToken) {
          const fbStatus = await fetchSuperAdminStatus(fbToken);
          if (fbStatus.isSuperAdmin) {
            setServerAdminStatus({
              isSuperAdmin: true,
              isVerifiedFirebaseSuperAdmin: fbStatus.isVerifiedFirebaseSuperAdmin,
            });
            return;
          }
        }
      }
      if (tokenToVerify) {
        const admStatus = await fetchSuperAdminStatus(tokenToVerify);
        setServerAdminStatus({
          isSuperAdmin: admStatus.isSuperAdmin,
          isVerifiedFirebaseSuperAdmin: admStatus.isVerifiedFirebaseSuperAdmin,
        });
        return;
      }
      setServerAdminStatus({ isSuperAdmin: false, isVerifiedFirebaseSuperAdmin: false });
    } catch {
      // Preserve existing status if offline
    }
  }, [superAdminToken]);

  // Auto-refresh verification state when user returns to tab after clicking email verification link (throttled)
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!auth.currentUser || auth.currentUser.isAnonymous) return;
      if (Date.now() - lastFocusAuthCheckRef.current < 30_000) return;
      if (!auth.currentUser.emailVerified || (serverAdminStatus.isSuperAdmin && !serverAdminStatus.isVerifiedFirebaseSuperAdmin)) {
        lastFocusAuthCheckRef.current = Date.now();
        void refreshAdminStatus(false);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [refreshAdminStatus, serverAdminStatus.isSuperAdmin, serverAdminStatus.isVerifiedFirebaseSuperAdmin]);

  // Check saved admin session validity on mount
  useEffect(() => {
    const stored = sessionStorage.getItem('ama_admin_token');
    if (stored && stored.startsWith('adm.')) {
      setInMemoryAdminToken(stored);
      fetchSuperAdminStatus(stored)
        .then((status) => {
          if (status.sessionValid) {
            updateSuperAdminToken(stored);
            setServerAdminStatus({
              isSuperAdmin: true,
              isVerifiedFirebaseSuperAdmin: status.isVerifiedFirebaseSuperAdmin,
            });
            if (!auth.currentUser) {
              setCurrentUser({
                uid: 'super-admin',
                displayName: 'Super Admin',
                emailVerified: true,
                isAnonymous: false,
              } as any);
            }
          } else {
            updateSuperAdminToken(null);
            setServerAdminStatus({ isSuperAdmin: false, isVerifiedFirebaseSuperAdmin: false });
          }
        })
        .catch(() => {});
    }
  }, [updateSuperAdminToken]);

  const withShortTimeout = <T,>(promise: Promise<T>, ms = 4000): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), ms);
      promise.then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        }
      );
    });

  const handleSaveCmsPage = async (
    pageId: CmsPageId,
    pageData: Omit<CmsPageOverride, 'updatedAt' | 'updatedBy'>
  ): Promise<boolean> => {
    const res = await apiFetch(`/api/admin/pages/${pageId}`, {
      method: 'PUT',
      body: JSON.stringify(pageData),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error || `Unable to save "${CMS_PAGE_LABELS[pageId]}" (HTTP ${res.status}).`;
      showAppToast(msg, 'error');
      throw new Error(msg);
    }
    if (data.pages) {
      setCmsPages(data.pages);
    } else if (data.page) {
      setCmsPages((prev) => ({ ...prev, [pageId]: data.page }));
    }
    try {
      await withShortTimeout(setDoc(doc(db, 'cms_pages', pageId), data.page, { merge: true }), 4000);
    } catch {
      // Express persistence remains active even if Firestore rules block browser writes
    }
    await reloadCmsContent();
    showAppToast(`"${CMS_PAGE_LABELS[pageId]}" published live!`, 'success');
    return true;
  };

  const handleResetCmsPage = async (pageId: CmsPageId): Promise<boolean> => {
    const res = await apiFetch(`/api/admin/pages/${pageId}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error || `Unable to reset "${CMS_PAGE_LABELS[pageId]}" (HTTP ${res.status}).`;
      showAppToast(msg, 'error');
      throw new Error(msg);
    }
    if (data.pages) {
      setCmsPages(data.pages);
    } else {
      setCmsPages((prev) => {
        const next = { ...prev };
        delete next[pageId];
        return next;
      });
    }
    try {
      await withShortTimeout(deleteDoc(doc(db, 'cms_pages', pageId)), 4000);
    } catch {
      // offline safe
    }
    await reloadCmsContent();
    showAppToast(`"${CMS_PAGE_LABELS[pageId]}" reset to default editorial text.`, 'success');
    return true;
  };

  const handleSaveBlogArticle = async (articleData: Partial<CmsArticleRecord>): Promise<boolean> => {
    const res = await apiFetch('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify(articleData),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error || `Unable to save article (HTTP ${res.status}).`;
      showAppToast(msg, 'error');
      throw new Error(msg);
    }
    if (Array.isArray(data.articles)) {
      setCmsArticles(data.articles.filter((a: CmsArticleRecord) => a.status === 'published'));
    }
    if (data.article && selectedBlogArticle && (selectedBlogArticle.id === data.article.id || selectedBlogArticle.slug === data.article.slug)) {
      setSelectedBlogArticle(cmsArticleToBlogArticle(data.article));
    }
    try {
      if (data.article?.id) {
        await withShortTimeout(setDoc(doc(db, 'cms_articles', data.article.id), data.article, { merge: true }), 4000);
      }
    } catch {
      // offline safe
    }
    await reloadCmsContent();
    showAppToast('Article saved & published live!', 'success');
    return true;
  };

  const handleDeleteBlogArticle = async (articleId: string): Promise<boolean> => {
    const res = await apiFetch(`/api/admin/articles/${encodeURIComponent(articleId)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error || `Unable to delete article (HTTP ${res.status}).`;
      showAppToast(msg, 'error');
      throw new Error(msg);
    }
    if (Array.isArray(data.articles)) {
      setCmsArticles(data.articles.filter((a: CmsArticleRecord) => a.status === 'published'));
    }
    try {
      await withShortTimeout(deleteDoc(doc(db, 'cms_articles', articleId)), 4000);
    } catch {
      // offline safe
    }
    await reloadCmsContent();
    showAppToast('Article removed.', 'success');
    return true;
  };

  const mergedBlogArticles = useMemo(
    () => mergeBlogArticles(BLOG_ARTICLES, cmsArticles),
    [cmsArticles]
  );

  const mergedBlogArticlesRef = useRef<BlogArticle[]>(mergedBlogArticles);
  useEffect(() => {
    mergedBlogArticlesRef.current = mergedBlogArticles;
  }, [mergedBlogArticles]);

  const [selectedBlogArticle, setSelectedBlogArticle] = useState<BlogArticle | null>(() => {
    const hash = window.location.hash;
    const searchParams = new URLSearchParams(window.location.search);
    const pathname = window.location.pathname;
    let articleSlug = searchParams.get('article') || (hash.startsWith('#article=') ? hash.replace('#article=', '') : null);
    if (!articleSlug && (pathname.startsWith('/blog/') || pathname.startsWith('/articles/'))) {
      articleSlug = pathname.split('/')[2] || null;
    }
    if (articleSlug) {
      const found = BLOG_ARTICLES.find(a => a.slug === articleSlug || a.id === articleSlug);
      if (found) return found;
    }
    return BLOG_ARTICLES[0];
  });

  useEffect(() => {
    const hash = window.location.hash;
    const searchParams = new URLSearchParams(window.location.search);
    const pathname = window.location.pathname;
    let articleSlug = searchParams.get('article') || (hash.startsWith('#article=') ? hash.replace('#article=', '') : null);
    if (!articleSlug && (pathname.startsWith('/blog/') || pathname.startsWith('/articles/'))) {
      articleSlug = pathname.split('/')[2] || null;
    }
    if (articleSlug) {
      const found = mergedBlogArticles.find((a) => a.slug === articleSlug || a.id === articleSlug);
      if (found) setSelectedBlogArticle(found);
    }
  }, [mergedBlogArticles]);

  const [activeScreen, setActiveScreen] = useState(() => {
    const hash = window.location.hash.toLowerCase();
    const pathname = window.location.pathname.toLowerCase();
    const searchParams = new URLSearchParams(window.location.search);
    const screenParam = (searchParams.get('screen') || searchParams.get('tab') || '').toLowerCase();
    const articleSlug = searchParams.get('article') || (hash.startsWith('#article=') ? hash.replace('#article=', '') : null);

    if (
      hash === '#admin' ||
      hash === '#admin-studio' ||
      screenParam === 'admin' ||
      screenParam === 'admin-studio' ||
      pathname === '/admin' ||
      pathname === '/admin-studio'
    ) {
      return 'admin-studio';
    }
    if (articleSlug || pathname.startsWith('/blog/') || pathname.startsWith('/articles/')) {
      return 'blog-article';
    }
    if (hash === '#blog' || screenParam === 'blog' || pathname === '/blog' || pathname === '/articles') {
      return 'blog';
    }
    if (
      hash === '#legal' || hash === '#privacy' || hash === '#terms' || 
      screenParam === 'legal' || screenParam === 'privacy' || screenParam === 'terms' || 
      pathname === '/privacy' || pathname === '/terms' || pathname === '/legal'
    ) {
      return 'legal-terms';
    }
    if (
      hash === '#user-guide' || hash === '#guide' || hash === '#manual' || hash === '#user-manual' ||
      screenParam === 'user-guide' || screenParam === 'guide' || screenParam === 'manual' || screenParam === 'user-manual' ||
      pathname === '/guide' || pathname === '/manual' || pathname === '/user-manual'
    ) {
      return 'user-guide';
    }
    if (
      hash === '#safety-guide' ||
      screenParam === 'safety-guide' ||
      pathname === '/safety-guide'
    ) {
      return 'safety-guide';
    }
    if (
      hash === '#safety' || hash === '#safety-guides' ||
      screenParam === 'safety' || screenParam === 'safety-guides' ||
      pathname === '/safety' || pathname === '/safety-guides'
    ) {
      return 'feeding';
    }
    if (hash === '#about' || hash === '#about-us' || screenParam === 'about' || screenParam === 'about-us' || pathname === '/about' || pathname === '/about-us') {
      return 'about';
    }
    if (hash === '#contact' || screenParam === 'contact' || pathname === '/contact') {
      return 'contact';
    }
    if (hash === '#dashboard' || screenParam === 'dashboard' || pathname === '/dashboard') {
      return 'home';
    }
    if (hash === '#community' || hash.startsWith('#community?') || hash.startsWith('#community&') || screenParam === 'community' || pathname === '/community') {
      return 'community';
    }
    if (hash === '#local-directories' || hash === '#directories' || screenParam === 'local-directories' || pathname === '/directories') {
      return 'local-directories';
    }
    if (hash === '#baby-names' || screenParam === 'baby-names' || pathname === '/baby-names') {
      return 'baby-names';
    }
    const hasSavedAdminSession = (() => {
      try {
        return Boolean(sessionStorage.getItem('ama_admin_token')?.startsWith('adm.'));
      } catch {
        return false;
      }
    })();
    const initialInvite = parseVillageInviteFromUrl();
    if (initialInvite.villageToken && initialInvite.role && !hasSavedAdminSession) {
      try {
        setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(initialInvite.villageToken));
        if (initialInvite.ownerId) {
          setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(initialInvite.ownerId));
        }
        setSafeStorageItem('ama_pending_village_role', sanitizeStorageText(initialInvite.role, 512));
        setSafeStorageItem('userRole', sanitizeStorageText(initialInvite.role, 512));
      } catch (err) {
        console.warn('Failed storing initial invite token:', err);
      }
    }
    if (hash === '#landing' || screenParam === 'landing' || pathname === '/landing') {
      return 'landing';
    }
    // All unauthenticated devices must land on homepage ('landing') first
    const isAuthed = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);
    const onboarded = localStorage.getItem('ama_onboarded') === 'true';
    return (isAuthed && onboarded) ? 'home' : 'landing';
  });

  const [legalTermsTab, setLegalTermsTab] = useState<'terms' | 'privacy' | 'disclaimer' | 'compliance'>(() => {
    const hash = window.location.hash.toLowerCase();
    const pathname = window.location.pathname.toLowerCase();
    const searchParams = new URLSearchParams(window.location.search);
    const screenParam = (searchParams.get('screen') || searchParams.get('tab') || '').toLowerCase();
    if (pathname === '/terms' || hash === '#terms' || screenParam === 'terms') {
      return 'terms';
    }
    return 'privacy';
  });

  const [feedingTrackerTab, setFeedingTrackerTab] = useState<'today' | 'allergen' | 'guide'>(() => {
    const hash = window.location.hash.toLowerCase();
    const pathname = window.location.pathname.toLowerCase();
    const searchParams = new URLSearchParams(window.location.search);
    const screenParam = (searchParams.get('screen') || searchParams.get('tab') || '').toLowerCase();
    if (
      hash === '#safety' || hash === '#safety-guides' || 
      screenParam === 'safety' || screenParam === 'safety-guides' || 
      pathname === '/safety' || pathname === '/safety-guides' || 
      screenParam === 'guide'
    ) {
      return 'guide';
    }
    return 'today';
  });
  const feedingTrackerTabRef = React.useRef<'today' | 'allergen' | 'guide'>(feedingTrackerTab);
  useEffect(() => {
    feedingTrackerTabRef.current = feedingTrackerTab;
  }, [feedingTrackerTab]);

  // Listen for hash and popstate changes for seamless crawler & user navigation
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.toLowerCase();
      const pathname = window.location.pathname.toLowerCase();
      const searchParams = new URLSearchParams(window.location.search);
      let articleSlug = searchParams.get('article') || (hash.startsWith('#article=') ? hash.replace('#article=', '') : null);
      if (!articleSlug && (pathname.startsWith('/blog/') || pathname.startsWith('/articles/'))) {
        articleSlug = pathname.split('/')[2] || null;
      }

      const hasAdminToken = (() => {
        try {
          return Boolean(sessionStorage.getItem('ama_admin_token')?.startsWith('adm.'));
        } catch {
          return false;
        }
      })();
      const parsedInvite = parseVillageInviteFromUrl();
      if (parsedInvite.villageToken && parsedInvite.role) {
        if (isSuperAdminRef.current || hasAdminToken) {
          clearVillageInviteFromUrl();
        } else {
          connectedSessionKeyRef.current = '';
          setVerifiedVillageKey('');
          const targetRole: VillageRole = parsedInvite.role;
          setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(parsedInvite.villageToken));
          if (parsedInvite.ownerId) {
            setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(parsedInvite.ownerId));
            setVillageOwnerId(parsedInvite.ownerId);
          } else {
            localStorage.removeItem('ama_village_owner_id');
            setVillageOwnerId('');
          }
          setSafeStorageItem('ama_pending_village_role', sanitizeStorageText(targetRole, 512));
          setSafeStorageItem('ama_onboarding_account_type', 'village_member');
          setActiveVillageToken(parsedInvite.villageToken);
          setUserRole(targetRole);
          setOnboardingAccountType('village_member');
          setOnboardingVillageInviteInput(window.location.href);
          if (parsedInvite.babyName) {
            setBabyName(parsedInvite.babyName);
          }
          if (auth.currentUser && !auth.currentUser.isAnonymous && localStorage.getItem('ama_onboarded') === 'true') {
            if (activeScreen === 'landing') {
              setActiveScreen('home');
            }
          }
        }
      }

      if (
        hash === '#admin' ||
        hash === '#admin-studio' ||
        searchParams.get('screen') === 'admin' ||
        searchParams.get('screen') === 'admin-studio' ||
        pathname === '/admin' ||
        pathname === '/admin-studio'
      ) {
        setActiveScreen('admin-studio');
        return;
      }

      if (articleSlug) {
        const found = mergedBlogArticlesRef.current.find(a => a.slug === articleSlug || a.id === articleSlug);
        if (found) {
          setSelectedBlogArticle(found);
          setActiveScreen('blog-article');
          return;
        }
      }

      if (hash === '#blog' || searchParams.get('screen') === 'blog' || pathname === '/blog' || pathname === '/articles') {
        setActiveScreen('blog');
        return;
      }
      if (
        hash === '#legal' || hash === '#privacy' || hash === '#terms' || 
        searchParams.get('screen') === 'legal' || searchParams.get('screen') === 'privacy' || searchParams.get('screen') === 'terms' || 
        pathname === '/privacy' || pathname === '/terms' || pathname === '/legal'
      ) {
        setLegalTermsTab(
          pathname === '/terms' || hash === '#terms' || searchParams.get('screen') === 'terms'
            ? 'terms'
            : 'privacy'
        );
        setActiveScreen('legal-terms');
        return;
      }
      if (
        hash === '#about' || hash === '#about-us' ||
        searchParams.get('screen') === 'about' || searchParams.get('screen') === 'about-us' ||
        pathname === '/about' || pathname === '/about-us'
      ) {
        setActiveScreen('about');
        return;
      }
      if (hash === '#contact' || searchParams.get('screen') === 'contact' || pathname === '/contact') {
        setActiveScreen('contact');
        return;
      }
      if (hash === '#dashboard' || searchParams.get('screen') === 'dashboard' || pathname === '/dashboard') {
        setActiveScreen('home');
        return;
      }
      if (
        hash === '#user-guide' || hash === '#guide' || hash === '#manual' || hash === '#user-manual' ||
        searchParams.get('screen') === 'user-guide' || searchParams.get('screen') === 'guide' || searchParams.get('screen') === 'manual' || searchParams.get('screen') === 'user-manual' ||
        pathname === '/guide' || pathname === '/manual' || pathname === '/user-manual'
      ) {
        setActiveScreen('user-guide');
        return;
      }
      if (
        hash === '#safety-guide' ||
        searchParams.get('screen') === 'safety-guide' ||
        pathname === '/safety-guide'
      ) {
        setActiveScreen('safety-guide');
        return;
      }
      if (
        hash === '#safety' || hash === '#safety-guides' ||
        searchParams.get('screen') === 'safety' || searchParams.get('tab') === 'safety' ||
        pathname === '/safety' || pathname === '/safety-guides'
      ) {
        setFeedingTrackerTab('guide');
        setActiveScreen('feeding');
        return;
      }
      if (hash === '#community' || hash.startsWith('#community?') || hash.startsWith('#community&') || searchParams.get('screen') === 'community' || pathname === '/community') {
        setActiveScreen('community');
        return;
      }
      if (hash === '#local-directories' || hash === '#directories' || searchParams.get('screen') === 'local-directories' || pathname === '/directories') {
        setActiveScreen('local-directories');
        return;
      }
      if (hash === '#baby-names' || searchParams.get('screen') === 'baby-names' || pathname === '/baby-names') {
        setActiveScreen('baby-names');
        return;
      }
      if (hash === '#landing' || searchParams.get('screen') === 'landing' || pathname === '/landing') {
        setActiveScreen('landing');
        return;
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('popstate', handleHashChange);

    const hasAdminToken = (() => {
      try {
        return Boolean(sessionStorage.getItem('ama_admin_token')?.startsWith('adm.'));
      } catch {
        return false;
      }
    })();
    const initialInvite = parseVillageInviteFromUrl();
    if (initialInvite.villageToken && initialInvite.role) {
      if (isSuperAdminRef.current || hasAdminToken) {
        clearVillageInviteFromUrl();
      } else {
        setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(initialInvite.villageToken));
        setSafeStorageItem('ama_pending_village_role', sanitizeStorageText(initialInvite.role, 512));
        if (initialInvite.babyName && !localStorage.getItem('babyName')) {
          setBabyName(initialInvite.babyName);
        }
      }
    }

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('popstate', handleHashChange);
    };
  }, []);
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);
  const [autoOpenLogModal, setAutoOpenLogModal] = useState(false);
  const [navData, setNavData] = useState<any>(null);

  // Persisted care state in localStorage
  const [babyName, setBabyName] = useState<string>(() => {
    return localStorage.getItem('babyName') || 'Baby';
  });
  const [parentName, setParentName] = useState<string>(() => {
    return localStorage.getItem('parentName') || 'Mom';
  });
  const [babyDob, setBabyDob] = useState<string>(() => {
    return localStorage.getItem('babyDob') || '';
  });
  const [babyAge, setBabyAge] = useState<string>(() => {
    const savedDob = localStorage.getItem('babyDob');
    if (savedDob) {
      const calculated = calculateBabyAge(savedDob);
      if (calculated) return calculated;
    }
    const savedAge = localStorage.getItem('babyAge');
    if (savedAge) return savedAge;
    try {
      const saved = localStorage.getItem('growthLogs');
      if (saved) {
        const logs = JSON.parse(saved);
        if (logs?.length > 0) {
          const m = logs[logs.length - 1].month;
          return m.includes('Month') ? m : `${m} Old`;
        }
      }
    } catch (e) {
      console.warn('Failed parsing growthLogs for age fallback:', e);
    }
    return '6 Months Old';
  });
  useEffect(() => {
    setSafeStorageItem('babyName', sanitizeStorageText(babyName, 512));
  }, [babyName]);

  const [babyProfiles, setBabyProfiles] = useState<BabyProfile[]>(() => {
    try {
      const saved = localStorage.getItem('ama_baby_profiles');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed reading ama_baby_profiles:', e);
    }
    const initialDob = localStorage.getItem('babyDob') || '';
    const initialName = localStorage.getItem('babyName') || 'Baby';
    const initialAge = localStorage.getItem('babyAge') || '6 Months Old';
    return [
      {
        id: 'baby-primary',
        name: initialName,
        dob: initialDob,
        age: initialAge,
        gender: 'unspecified',
        avatarEmoji: '👶'
      }
    ];
  });

  const [activeBabyId, setActiveBabyId] = useState<string>(() => {
    return localStorage.getItem('ama_active_baby_id') || 'baby-primary';
  });

  const [babyWorkspaces, setBabyWorkspaces] = useState<Record<string, Record<string, any>>>(() => {
    try {
      const saved = localStorage.getItem('ama_baby_workspaces');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {
      console.warn('Failed reading ama_baby_workspaces:', e);
    }
    return {};
  });

  useEffect(() => {
    try {
      setSafeJsonStorageItem('ama_baby_workspaces', babyWorkspaces);
    } catch (err) {
      console.warn('Failed storing ama_baby_workspaces:', err);
    }
  }, [babyWorkspaces]);

  const DEFAULT_ALLERGEN_TEMPLATE = [
    { id: 'peanuts', name: 'Peanuts', status: 'Not Introduced', progressDay: 0 },
    { id: 'egg', name: 'Egg', status: 'Not Introduced', progressDay: 0 },
    { id: 'treenuts', name: 'Tree Nuts', status: 'Not Introduced', progressDay: 0 },
    { id: 'dairy', name: 'Dairy', status: 'Not Introduced', progressDay: 0 },
    { id: 'soy', name: 'Soy', status: 'Not Introduced', progressDay: 0 },
    { id: 'sesame', name: 'Sesame', status: 'Not Introduced', progressDay: 0 },
    { id: 'wheat', name: 'Wheat', status: 'Not Introduced', progressDay: 0 },
    { id: 'shellfish', name: 'Shellfish', status: 'Not Introduced', progressDay: 0 }
  ];

  const createEmptyBabyWorkspace = () => ({
    allergenMatrix: DEFAULT_ALLERGEN_TEMPLATE.map(item => ({ ...item })),
    weeklyPlan: {},
    groceryChecked: [],
    diaperLogs: [],
    growthLogs: [],
    allTimePoints: 0,
    dailyStreak: 0,
    lastQuestDate: new Date().toLocaleDateString('en-CA'),
    lastStreakDate: '',
    activities: drawThreeRandomQuests(),
    fluidMl: 0,
    fluidTarget: 800,
    loggedMeals: [],
    observationLogs: [],
    loggedMoods: [],
    scheduledMeals: [],
    scheduledActivities: [],
    scheduledMeds: [],
    reminders: [],
    vaccineSchedule: sanitizeVaccineSchedule(DEFAULT_VACCINE_SCHEDULE),
    memories: [],
    feedingLogs: [],
    sleepLogs: [],
    hygieneLog: {},
    sunlightToday: 0,
    teethingMap: {},
    checkedMilestones: [],
    questTimeToday: 0,
    questLogs: [],
    readingLogs: [],
  });

  const captureCurrentBabyWorkspace = () => ({
    allergenMatrix,
    weeklyPlan,
    groceryChecked,
    diaperLogs,
    growthLogs,
    allTimePoints,
    dailyStreak,
    lastQuestDate,
    lastStreakDate,
    activities,
    fluidMl,
    fluidTarget,
    loggedMeals,
    observationLogs,
    loggedMoods,
    scheduledMeals,
    scheduledActivities,
    scheduledMeds,
    reminders,
    vaccineSchedule,
    memories,
    feedingLogs,
    sleepLogs,
    hygieneLog,
    sunlightToday,
    teethingMap,
    checkedMilestones,
    questTimeToday,
    questLogs,
    readingLogs,
  });

  const applyBabyWorkspaceSnapshot = (ws: Record<string, any>) => {
    setAllergenMatrix(Array.isArray(ws.allergenMatrix) && ws.allergenMatrix.length > 0 ? ws.allergenMatrix : DEFAULT_ALLERGEN_TEMPLATE.map(i => ({ ...i })));
    setWeeklyPlan(ws.weeklyPlan && typeof ws.weeklyPlan === 'object' ? ws.weeklyPlan : {});
    setGroceryChecked(Array.isArray(ws.groceryChecked) ? ws.groceryChecked : []);
    setDiaperLogs(Array.isArray(ws.diaperLogs) ? ws.diaperLogs : []);
    setGrowthLogs(Array.isArray(ws.growthLogs) ? ws.growthLogs : []);
    setAllTimePoints(typeof ws.allTimePoints === 'number' ? ws.allTimePoints : 0);
    setDailyStreak(typeof ws.dailyStreak === 'number' ? ws.dailyStreak : 0);
    setLastQuestDate(typeof ws.lastQuestDate === 'string' ? ws.lastQuestDate : '');
    setLastStreakDate(typeof ws.lastStreakDate === 'string' ? ws.lastStreakDate : '');
    setActivities(Array.isArray(ws.activities) && ws.activities.length > 0 ? ws.activities : drawThreeRandomQuests());
    setFluidMl(typeof ws.fluidMl === 'number' ? ws.fluidMl : 0);
    setFluidTarget(typeof ws.fluidTarget === 'number' ? ws.fluidTarget : 800);
    setLoggedMeals(Array.isArray(ws.loggedMeals) ? ws.loggedMeals : []);
    setObservationLogs(Array.isArray(ws.observationLogs) ? ws.observationLogs : []);
    setLoggedMoods(Array.isArray(ws.loggedMoods) ? ws.loggedMoods : []);
    setScheduledMeals(Array.isArray(ws.scheduledMeals) ? ws.scheduledMeals : []);
    setScheduledActivities(Array.isArray(ws.scheduledActivities) ? ws.scheduledActivities : []);
    setScheduledMeds(Array.isArray(ws.scheduledMeds) ? ws.scheduledMeds : []);
    setReminders(Array.isArray(ws.reminders) ? ws.reminders : []);
    setVaccineSchedule(sanitizeVaccineSchedule(Array.isArray(ws.vaccineSchedule) ? ws.vaccineSchedule : DEFAULT_VACCINE_SCHEDULE));
    setMemories(Array.isArray(ws.memories) ? ws.memories : []);
    setFeedingLogs(Array.isArray(ws.feedingLogs) ? ws.feedingLogs : []);
    setSleepLogs(Array.isArray(ws.sleepLogs) ? ws.sleepLogs : []);
    setHygieneLog(ws.hygieneLog && typeof ws.hygieneLog === 'object' ? ws.hygieneLog : {});
    setSunlightToday(typeof ws.sunlightToday === 'number' ? ws.sunlightToday : 0);
    setTeethingMap(ws.teethingMap && typeof ws.teethingMap === 'object' ? ws.teethingMap : {});
    setCheckedMilestones(Array.isArray(ws.checkedMilestones) ? ws.checkedMilestones : []);
    setQuestTimeToday(typeof ws.questTimeToday === 'number' ? ws.questTimeToday : 0);
    setQuestLogs(Array.isArray(ws.questLogs) ? ws.questLogs : []);
    setReadingLogs(Array.isArray(ws.readingLogs) ? ws.readingLogs : []);
  };

  const handleSelectBaby = (babyId: string, overrideWorkspaces?: Record<string, Record<string, any>>, overrideProfiles?: BabyProfile[]) => {
    const sourceProfiles = overrideProfiles || babyProfiles;
    const found = sourceProfiles.find(b => b.id === babyId);
    if (!found) return;

    if (babyId !== activeBabyId) {
      const baseWorkspaces = overrideWorkspaces || babyWorkspaces;
      const currentSnapshot = captureCurrentBabyWorkspace();
      const updatedWorkspaces = {
        ...baseWorkspaces,
        [activeBabyId]: currentSnapshot,
      };
      const targetSnapshot = updatedWorkspaces[babyId] || createEmptyBabyWorkspace();
      updatedWorkspaces[babyId] = targetSnapshot;
      setBabyWorkspaces(updatedWorkspaces);
      applyBabyWorkspaceSnapshot(targetSnapshot);
    }

    setActiveBabyId(babyId);
    setSafeStorageItem('ama_active_baby_id', sanitizeStorageToken(babyId));
    setBabyName(found.name);
    setBabyAge(found.age);
    if (found.dob) setBabyDob(found.dob);
  };

  const handleAddBaby = (newBaby: BabyProfile) => {
    if (!auth.currentUser || auth.currentUser.isAnonymous) {
      showAppToast('Please sign in with Google or Email before adding a child.', 'error');
      setShowOnboarding(true);
      return;
    }
    const updated = [...babyProfiles, newBaby];
    const updatedWorkspaces = {
      ...babyWorkspaces,
      [activeBabyId]: captureCurrentBabyWorkspace(),
      [newBaby.id]: createEmptyBabyWorkspace(),
    };
    setBabyProfiles(updated);
    setBabyWorkspaces(updatedWorkspaces);
    setSafeJsonStorageItem('ama_baby_profiles', updated);
    handleSelectBaby(newBaby.id, updatedWorkspaces, updated);
  };

  const handleUpdateBaby = (updatedBaby: BabyProfile) => {
    const updated = babyProfiles.map(b => b.id === updatedBaby.id ? updatedBaby : b);
    setBabyProfiles(updated);
    setSafeJsonStorageItem('ama_baby_profiles', updated);
    if (updatedBaby.id === activeBabyId) {
      setBabyName(updatedBaby.name);
      setBabyAge(updatedBaby.age);
      if (updatedBaby.dob) setBabyDob(updatedBaby.dob);
    }
  };

  const handleDeleteBaby = (babyId: string) => {
    if (userRole !== 'admin') {
      showAppToast('🔒 Only the Primary Parent can delete child profiles.', 'error');
      return;
    }
    if (babyProfiles.length <= 1) return;
    const filtered = babyProfiles.filter(b => b.id !== babyId);
    const updatedWorkspaces = { ...babyWorkspaces };
    delete updatedWorkspaces[babyId];
    setBabyProfiles(filtered);
    setBabyWorkspaces(updatedWorkspaces);
    setSafeJsonStorageItem('ama_baby_profiles', filtered);
    if (activeBabyId === babyId) {
      handleSelectBaby(filtered[0].id, updatedWorkspaces, filtered);
    }
  };

  const [parentDob, setParentDob] = useState<string>(() => {
    return localStorage.getItem('parentDob') || '';
  });
  const [onboardingParentDob, setOnboardingParentDob] = useState(() => {
    return localStorage.getItem('parentDob') || '';
  });
  const [ageGateError, setAgeGateError] = useState('');

  const [zeroThirdPartyTracking, setZeroThirdPartyTracking] = useState<boolean>(() => {
    const saved = localStorage.getItem('zeroThirdPartyTracking');
    return saved !== 'false'; // default is true
  });

  const [auditLogs, setAuditLogs] = useState<any[]>(() => {
    const saved = localStorage.getItem('auditLogs');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.warn('Failed parsing stored auditLogs:', e);
      }
    }
    return [
      {
        id: 'init-1',
        timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
        action: 'Activity Log Initialized',
        details: 'Local care activity log initialized for this browser session.',
        userEmail: 'Account Setup',
        category: 'SECURITY'
      },
      {
        id: 'init-2',
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        action: 'Local Storage Ready',
        details: 'Browser local storage ready for care tracking.',
        userEmail: 'Account Setup',
        category: 'DATA_ACCESS'
      },
      {
        id: 'init-3',
        timestamp: new Date().toISOString(),
        action: 'Privacy Preferences Loaded',
        details: 'No third-party trackers active in this local-first session.',
        userEmail: 'Account Setup',
        category: 'SECURITY'
      }
    ];
  });

  const addAuditLog = (action: string, details: string, category: 'SECURITY' | 'DATA_ACCESS' | 'HEALTH_RECORD' | 'ACCOUNT') => {
    const newLog = {
      id: createSecureId('audit'),
      timestamp: new Date().toISOString(),
      action,
      details,
      userEmail: auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser.email || 'Signed-In User' : 'Unauthenticated',
      category
    };
    setAuditLogs(prev => {
      const updated = [newLog, ...prev].slice(0, 100);
      setSafeJsonStorageItem('auditLogs', updated);
      return updated;
    });
  };

  // Mandatory Legal Consent on First Device Open
  const [showLegalConsent, setShowLegalConsent] = useState<boolean>(() => {
    return !localStorage.getItem('ama_terms_agreed_v1');
  });

  // Onboarding States
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    return !localStorage.getItem('ama_onboarded');
  });
  const [onboardingAccountType, setOnboardingAccountType] = useState<'parent' | 'village_member'>(() => {
    const invite = parseVillageInviteFromUrl();
    if (invite.villageToken && (invite.role === 'family' || invite.role === 'nanny')) {
      return 'village_member';
    }
    return localStorage.getItem('ama_onboarding_account_type') === 'village_member' ? 'village_member' : 'parent';
  });
  const [onboardingVillageInviteInput, setOnboardingVillageInviteInput] = useState<string>(() => {
    const invite = parseVillageInviteFromUrl();
    if (invite.villageToken && invite.role) {
      const ownerPart = invite.ownerId ? `&owner=${encodeURIComponent(invite.ownerId)}` : '';
      return `${window.location.origin}${window.location.pathname}#role=${invite.role}${ownerPart}&village=${invite.villageToken}${invite.babyName ? `&baby=${encodeURIComponent(invite.babyName)}` : ''}`;
    }
    return '';
  });
  const [qrPasteInput, setQrPasteInput] = useState('');
  const [onboardingBabyName, setOnboardingBabyName] = useState(localStorage.getItem('babyName') || '');
  const [onboardingParentName, setOnboardingParentName] = useState(localStorage.getItem('parentName') || '');
  const [onboardingBabyDob, setOnboardingBabyDob] = useState(() => {
    return localStorage.getItem('babyDob') || '';
  });
  const [onboardingBabyAge, setOnboardingBabyAge] = useState(() => {
    const savedDob = localStorage.getItem('babyDob');
    if (savedDob) {
      const calculated = calculateBabyAge(savedDob);
      if (calculated) return calculated;
    }
    const saved = localStorage.getItem('babyAge');
    return saved ? saved.replace(' Old', '') : '';
  });

  // Onboarding Authentication Form States (Email/Password, Google, or Guest)
  const [onboardingAuthMode, setOnboardingAuthMode] = useState<'signup' | 'signin'>('signup');
  const [onboardingEmail, setOnboardingEmail] = useState('');
  const [onboardingPassword, setOnboardingPassword] = useState('');
  const [onboardingConfirmPassword, setOnboardingConfirmPassword] = useState('');
  const [isOnboardingAuthLoading, setIsOnboardingAuthLoading] = useState(false);
  const [onboardingAuthStatus, setOnboardingAuthStatus] = useState('');

  const [allergenMatrix, setAllergenMatrix] = useState<any[]>(() => {
    const defaultMatrix = [
      { id: 'peanuts', name: 'Peanuts', status: 'Not Introduced', progressDay: 0 },
      { id: 'egg', name: 'Egg', status: 'Not Introduced', progressDay: 0 },
      { id: 'treenuts', name: 'Tree Nuts', status: 'Not Introduced', progressDay: 0 },
      { id: 'dairy', name: 'Dairy', status: 'Not Introduced', progressDay: 0 },
      { id: 'soy', name: 'Soy', status: 'Not Introduced', progressDay: 0 },
      { id: 'sesame', name: 'Sesame', status: 'Not Introduced', progressDay: 0 },
      { id: 'wheat', name: 'Wheat', status: 'Not Introduced', progressDay: 0 },
      { id: 'shellfish', name: 'Shellfish', status: 'Not Introduced', progressDay: 0 }
    ];
    const saved = localStorage.getItem('allergenMatrix');
    if (!saved) return defaultMatrix;
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultMatrix;
    } catch {
      return defaultMatrix;
    }
  });
  useEffect(() => {
    setSafeJsonStorageItem('allergenMatrix', allergenMatrix);
  }, [allergenMatrix]);

  const [weeklyPlan, setWeeklyPlan] = useState<any>(() => {
    const saved = localStorage.getItem('weeklyPlan');
    return saved ? JSON.parse(saved) : {};
  });
  useEffect(() => {
    setSafeJsonStorageItem('weeklyPlan', weeklyPlan);
  }, [weeklyPlan]);

  const [groceryChecked, setGroceryChecked] = useState<string[]>(() => {
    const saved = localStorage.getItem('groceryChecked');
    return saved ? JSON.parse(saved) : [];
  });
  useEffect(() => {
    setSafeJsonStorageItem('groceryChecked', groceryChecked);
  }, [groceryChecked]);

  const [diaperLogs, setDiaperLogs] = useState<any[]>(() => {
    const saved = localStorage.getItem('diaperLogs');
    return saved ? JSON.parse(saved) : [];
  });
  useEffect(() => {
    setSafeJsonStorageItem('diaperLogs', diaperLogs);
  }, [diaperLogs]);
  
  const [notifications, setNotifications] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('notifications');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.warn('Failed parsing stored notifications:', e);
    }
    return [
      { id: 'initial-1', title: 'Welcome to Ama! Ready for healthy feeding tracking.', time: 'Today', read: false },
      { id: 'initial-2', title: 'Set your first fluid intake goal and track hydration!', time: 'Today', read: false },
    ];
  });

  useEffect(() => {
    setSafeJsonStorageItem('notifications', notifications);
  }, [notifications]);
  
  const [growthLogs, setGrowthLogs] = useState<any[]>(() => {
    const saved = localStorage.getItem('growthLogs');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    setSafeJsonStorageItem('growthLogs', growthLogs);
  }, [growthLogs]);

  // Daily quest points and streak state
  const [allTimePoints, setAllTimePoints] = useState<number>(() => {
    const saved = localStorage.getItem('allTimePoints');
    return saved ? Number.parseInt(saved, 10) : 0;
  });

  const [dailyStreak, setDailyStreak] = useState<number>(() => {
    const saved = localStorage.getItem('dailyStreak');
    return saved ? Number.parseInt(saved, 10) : 0;
  });

  const [lastQuestDate, setLastQuestDate] = useState<string>(() => {
    return localStorage.getItem('lastQuestDate') || '';
  });

  const [lastStreakDate, setLastStreakDate] = useState<string>(() => {
    return localStorage.getItem('lastStreakDate') || '';
  });

  const [activities, setActivities] = useState<Activity[]>(() => {
    const saved = localStorage.getItem('activities');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    setSafeJsonStorageItem('activities', activities);
  }, [activities]);

  useEffect(() => {
    setSafeStorageItem('allTimePoints', sanitizeStorageText(allTimePoints.toString(), 512));
  }, [allTimePoints]);

  useEffect(() => {
    setSafeStorageItem('dailyStreak', sanitizeStorageText(dailyStreak.toString(), 512));
  }, [dailyStreak]);

  useEffect(() => {
    setSafeStorageItem('lastQuestDate', sanitizeStorageText(lastQuestDate, 512));
  }, [lastQuestDate]);

  useEffect(() => {
    setSafeStorageItem('lastStreakDate', sanitizeStorageText(lastStreakDate, 512));
  }, [lastStreakDate]);

  const calculateAge = (dobString: string) => {
    if (!dobString) return 0;
    const today = new Date();
    const birthDate = new Date(dobString);
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  const validateOnboardingDetails = (overrideName?: string): boolean => {
    const resolvedName = (overrideName ?? onboardingParentName).trim();
    if (!resolvedName) {
      setAgeGateError(
        onboardingAccountType === 'village_member'
          ? 'Please enter your name so your baby’s care circle knows who is contributing.'
          : 'Please enter your name (Parent or Guardian).'
      );
      return false;
    }
    if (!onboardingParentDob) {
      setAgeGateError(
        onboardingAccountType === 'village_member'
          ? 'Age Confirmation (18+): Please enter your Date of Birth to confirm adult caregiver or family access.'
          : 'Age Confirmation Required: Please provide your Date of Birth to confirm you are an adult parent or guardian.'
      );
      return false;
    }
    const age = calculateAge(onboardingParentDob);
    if (age < 18) {
      setAgeGateError(
        onboardingAccountType === 'village_member'
          ? 'Adult Access Only (18+): Village members and caregivers must be 18 years or older.'
          : 'Adult Access Only (18+): Child tracking workspaces must be created and managed by an adult parent or guardian (18 years or older).'
      );
      return false;
    }
    if (onboardingAccountType === 'village_member') {
      const parsed = extractVillageInviteFromInput(onboardingVillageInviteInput);
      const urlInvite = parseVillageInviteFromUrl();
      const resolvedToken = parsed.villageToken || urlInvite.villageToken;
      const resolvedRole = resolveInviteRoleFromInputs(parsed, urlInvite, onboardingVillageInviteInput);
      if (!resolvedToken || (resolvedRole !== 'family' && resolvedRole !== 'nanny')) {
        setAgeGateError('Please paste a valid Village invite link from the child’s parent (containing a Family or Caregiver role), or switch to Parent / Guardian to add your own child.');
        return false;
      }
    }
    setAgeGateError('');
    return true;
  };

  const commitOnboardingLocalState = (overrideName?: string, authenticatedUser?: FirebaseUser | null) => {
    if (isSuperAdmin) {
      setShowOnboarding(false);
      showAppToast('Super Admin enters for monitoring only and cannot create or join a Care Village.', 'error');
      return;
    }
    const signedInUser = authenticatedUser || auth.currentUser;
    if (!signedInUser || signedInUser.isAnonymous) {
      setAgeGateError('Please sign up or sign in with Google or Email before completing setup.');
      return;
    }
    const activeUid = signedInUser.uid;

    const finalParentName = (overrideName || onboardingParentName).trim() || (onboardingAccountType === 'village_member' ? 'Caregiver' : 'Mom');
    const age = onboardingParentDob ? calculateAge(onboardingParentDob) : 18;

    setSafeStorageItem('parentName', sanitizeStorageText(finalParentName, 512));
    if (onboardingParentDob) setSafeStorageItem('parentDob', sanitizeStorageDate(onboardingParentDob));
    setSafeStorageItem('ama_onboarding_account_type', sanitizeStorageText(onboardingAccountType, 512));
    setSafeStorageItem('ama_onboarded', 'true');
    setParentName(finalParentName);
    if (onboardingParentDob) setParentDob(onboardingParentDob);

    if (onboardingAccountType === 'village_member') {
      const parsedFromInput = onboardingVillageInviteInput.trim()
        ? extractVillageInviteFromInput(onboardingVillageInviteInput)
        : { villageToken: null, role: null, babyName: null, ownerId: null };
      const urlInvite = parseVillageInviteFromUrl();
      const chosenToken = parsedFromInput.villageToken || urlInvite.villageToken || '';
      const chosenRole =
        parsedFromInput.role ||
        (parsedFromInput.villageToken && urlInvite.villageToken === parsedFromInput.villageToken ? urlInvite.role : null) ||
        (!onboardingVillageInviteInput.trim() ? urlInvite.role : null);
      const invitedBabyName = parsedFromInput.babyName || urlInvite.babyName || '';
      const invitedOwnerId = parsedFromInput.ownerId || urlInvite.ownerId || '';

      if (!chosenToken || (chosenRole !== 'family' && chosenRole !== 'nanny')) {
        setAgeGateError('A valid Village invite link with an assigned Family or Caregiver role is required.');
        return;
      }

      setUserRole(chosenRole);
      setSafeStorageItem('userRole', sanitizeStorageText(chosenRole, 512));
      setSafeStorageItem('ama_user_role', sanitizeStorageText(chosenRole, 512));
      setSafeStorageItem('ama_pending_village_role', sanitizeStorageText(chosenRole, 512));

      connectedSessionKeyRef.current = '';
      setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(chosenToken));
      if (invitedOwnerId) {
        setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(invitedOwnerId));
      } else {
        localStorage.removeItem('ama_village_owner_id');
      }
      setVillageOwnerId(invitedOwnerId);
      setActiveVillageToken(chosenToken);
      const updatedConns = upsertVillageConnectionEntry({
        villageToken: chosenToken,
        villageOwnerId: invitedOwnerId,
        babyName: invitedBabyName || 'Baby',
        role: chosenRole,
        isOwnChild: false,
        addedAt: new Date().toISOString()
      });
      setVillageConnections(updatedConns);

      if (invitedBabyName) {
        setBabyName(invitedBabyName);
        setSafeStorageItem('babyName', sanitizeStorageText(invitedBabyName, 512));
      } else if (!localStorage.getItem('babyName')) {
        setBabyName('Baby');
      }

      clearVillageInviteFromUrl();
      setShowOnboarding(false);
      addAuditLog('Village Member Onboarding Completed', `Joined via invite link as ${chosenRole}. Confirmed adult age: ${age} years.`, 'ACCOUNT');
      return;
    }

    const finalBabyName = onboardingBabyName.trim() || 'Baby';
    const finalBabyAge = onboardingBabyAge.trim() || '6 Months';

    setUserRole('admin');
    setSafeStorageItem('userRole', 'admin');
    setSafeStorageItem('ama_user_role', 'admin');
    localStorage.removeItem('ama_pending_village_role');
    setSafeStorageItem('babyName', sanitizeStorageText(finalBabyName, 512));
    setSafeStorageItem('babyAge', sanitizeStorageText(finalBabyAge, 512));
    setSafeStorageItem('babyDob', sanitizeStorageDate(onboardingBabyDob));

    setBabyName(finalBabyName);
    setBabyAge(finalBabyAge);
    setBabyDob(onboardingBabyDob);

    const ownToken = ensureVillageToken(finalBabyName, activeUid);
    if (ownToken) {
      setActiveVillageToken(ownToken);
      setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(activeUid));
      setVillageOwnerId(activeUid);
      const updatedConns = upsertVillageConnectionEntry({
        villageToken: ownToken,
        villageOwnerId: activeUid,
        babyName: finalBabyName,
        babyAge: finalBabyAge,
        babyDob: onboardingBabyDob,
        role: 'admin',
        isOwnChild: true,
        addedAt: new Date().toISOString()
      });
      setVillageConnections(updatedConns);
    }

    const currentLogs = [...growthLogs];
    setGrowthLogs(currentLogs);
    setSafeJsonStorageItem('growthLogs', currentLogs);

    clearVillageInviteFromUrl();
    setShowOnboarding(false);
    addAuditLog('Onboarding Completed', 'Account initialized with adult age confirmation (' + age + ' years).', 'ACCOUNT');
  };

  const handleFinishOnboarding = async () => {
    const activeUser = auth.currentUser;
    if (!activeUser || activeUser.isAnonymous) {
      setAgeGateError('Please sign up or sign in first.');
      return;
    }
    if (!validateOnboardingDetails()) return;
    if (onboardingParentName.trim() && onboardingParentName.trim() !== (activeUser.displayName || '')) {
      try {
        await updateProfile(activeUser, { displayName: onboardingParentName.trim() });
      } catch (err) {
        console.warn('Display name update warning:', err);
      }
    }
    commitOnboardingLocalState(onboardingParentName.trim(), activeUser);
  };

  const tryUnlockSuperAdminAfterOnboardingAuth = async (signedUser: FirebaseUser): Promise<boolean> => {
    const idToken = await signedUser.getIdToken(true);
    const adminStatus = await fetchSuperAdminStatus(idToken).catch(() => null);
    if (!adminStatus?.isSuperAdmin) return false;
    if (adminStatus.isVerifiedFirebaseSuperAdmin) {
      try {
        const sessionRes = await apiFetch('/api/admin/firebase-session', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
        });
        const sessionData = await sessionRes.json().catch(() => ({}));
        if (sessionRes.ok && typeof sessionData.token === 'string') {
          updateSuperAdminToken(sessionData.token);
        }
      } catch {
        // Offline fallback preserves Firebase ID token verification
      }
    }
    setServerAdminStatus({
      isSuperAdmin: true,
      isVerifiedFirebaseSuperAdmin: adminStatus.isVerifiedFirebaseSuperAdmin,
    });
    clearVillageInviteFromUrl();
    clearStoredVillageConnection();
    setSafeStorageItem('ama_onboarded', 'true');
    setShowOnboarding(false);
    setActiveScreen('admin-studio');
    showAppToast('Welcome back, Super Admin! Monitoring & Admin Studio unlocked.', 'success');
    return true;
  };

  const formatOnboardingAuthError = (err: any): string => {
    const code = err?.code || '';
    if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
      return 'An account with this email already exists. Switch to "Sign In" to access your existing account.';
    }
    if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
    if (code === 'auth/weak-password') return 'Password must be at least 6 characters long.';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/user-not-found') {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (code === 'auth/operation-not-allowed') {
      return `Email/Password sign-in is disabled on Firebase project "${firebaseProjectId}". Enable and save Email/Password under Authentication -> Sign-in method for "${firebaseProjectId}", or use Google Sign-In.`;
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" is not authorized in Firebase Console for project "${firebaseProjectId}". Add it under Authentication -> Settings -> Authorized domains.`;
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in popup was closed before completing.';
    }
    return err?.message || 'Authentication failed. Please try again.';
  };

  const handleOnboardingEmailAuth = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAgeGateError('');
    setOnboardingAuthStatus('');

    const trimmedEmail = onboardingEmail.trim();
    if (!trimmedEmail) {
      setAgeGateError('Please enter your email address.');
      return;
    }
    if (onboardingPassword.length < 6) {
      setAgeGateError('Password must be at least 6 characters long.');
      return;
    }

    if (onboardingAuthMode === 'signup' && onboardingPassword !== onboardingConfirmPassword) {
      setAgeGateError('Passwords do not match.');
      return;
    }

    setIsOnboardingAuthLoading(true);
    try {
      if (onboardingAuthMode === 'signin') {
        let shouldHaltForAdminLockout = false;
        try {
          const res = await fetch('/api/auth/super-admin-verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Device-Id': getAdminDeviceId(),
            },
            body: JSON.stringify({ email: trimmedEmail, password: onboardingPassword }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.matched && data?.token) {
            updateSuperAdminToken(data.token);
            const fbSync = await authenticateSuperAdminWithFirebase(trimmedEmail, onboardingPassword, data.user);
            setServerAdminStatus({
              isSuperAdmin: true,
              isVerifiedFirebaseSuperAdmin: Boolean(fbSync.firebaseUser?.emailVerified),
            });
            setCurrentUser((fbSync.firebaseUser || data.user) as any);
            clearVillageInviteFromUrl();
            clearStoredVillageConnection();
            setSafeStorageItem('ama_onboarded', 'true');
            setShowOnboarding(false);
            setActiveScreen('admin-studio');
            showAppToast(
              fbSync.verificationSent
                ? 'Welcome back, Super Admin! Verification email sent for Firebase writes (or use Google Sign-In).'
                : 'Welcome back, Super Admin! Monitoring & Admin Studio unlocked.',
              'success'
            );
            return;
          }
          if (res.status === 423 || data?.locked || typeof data?.remainingAttempts === 'number') {
            setAgeGateError(
              data?.error ||
                'Invalid Super Admin credentials. Too many failed attempts will lock this device.'
            );
            shouldHaltForAdminLockout = true;
          }
        } catch {
          // Proceed with standard Firebase Auth
        }
        if (shouldHaltForAdminLockout) {
          return;
        }
      }

      let signedUser: FirebaseUser;
      if (onboardingAuthMode === 'signup') {
        const res = await createUserWithEmailAndPassword(auth, trimmedEmail, onboardingPassword);
        signedUser = res.user;
        try {
          await sendEmailVerification(signedUser);
        } catch (err) {
          console.warn('Verification email warning:', err);
        }
        setCurrentUser(signedUser);
        setOnboardingAuthStatus('Account created! Now choose your role and finish setup below.');
        showAppToast('Account created! Finish your profile to continue.', 'success');
      } else {
        const res = await signInWithEmailAndPassword(auth, trimmedEmail, onboardingPassword);
        signedUser = res.user;
        setCurrentUser(signedUser);

        if (await tryUnlockSuperAdminAfterOnboardingAuth(signedUser)) {
          return;
        }

        const pendingUrlInvite = parseVillageInviteFromUrl();
        if (!pendingUrlInvite.villageToken && onboardingAccountType !== 'village_member') {
          try {
            const snap = await getDoc(doc(db, 'users', signedUser.uid));
            if (snap.exists()) {
              const cloudData = await processCloudDataAsync(snap.data());
              if (cloudData?.parentDob && calculateAge(cloudData.parentDob) >= 18) {
                setSafeStorageItem('ama_onboarded', 'true');
                setShowOnboarding(false);
                showAppToast('Signed in and workspace restored!', 'success');
                return;
              }
            }
          } catch (err) {
            console.warn('Cloud backup check warning:', err);
          }
        }
        if (signedUser.displayName && !onboardingParentName.trim()) {
          setOnboardingParentName(signedUser.displayName);
        }
        setOnboardingAuthStatus('Signed in! Choose your role and confirm your details to finish setup.');
      }
    } catch (err: any) {
      setAgeGateError(formatOnboardingAuthError(err));
    } finally {
      setIsOnboardingAuthLoading(false);
    }
  };

  const handleOnboardingGoogleAuth = async () => {
    setAgeGateError('');
    setOnboardingAuthStatus('');
    setIsOnboardingAuthLoading(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const signedUser = res.user;
      setCurrentUser(signedUser);

      if (await tryUnlockSuperAdminAfterOnboardingAuth(signedUser)) {
        return;
      }

      const resolvedName = (onboardingParentName.trim() || signedUser.displayName || '').trim();
      const pendingUrlInvite = parseVillageInviteFromUrl();
      if (!pendingUrlInvite.villageToken && onboardingAccountType !== 'village_member') {
        try {
          const snap = await getDoc(doc(db, 'users', signedUser.uid));
          if (snap.exists()) {
            const cloudData = await processCloudDataAsync(snap.data());
            if (cloudData?.parentDob && calculateAge(cloudData.parentDob) >= 18) {
              setSafeStorageItem('ama_onboarded', 'true');
              setShowOnboarding(false);
              showAppToast('Signed in with Google & workspace restored!', 'success');
              return;
            }
          }
        } catch (err) {
          console.warn('Google backup check warning:', err);
        }
      }

      if (resolvedName && !onboardingParentName.trim()) {
        setOnboardingParentName(resolvedName);
      }
      setOnboardingAuthStatus(
        onboardingAccountType === 'village_member'
          ? 'Google account connected! Confirm your 18+ details and invite link below.'
          : 'Google account connected! Confirm your role and baby details below.'
      );
    } catch (err: any) {
      setAgeGateError(formatOnboardingAuthError(err));
    } finally {
      setIsOnboardingAuthLoading(false);
    }
  };

  // One-time initialization to ensure a 100% clean slate on load
  useEffect(() => {
    const isSlateApplied = localStorage.getItem('clean_slate_applied_v4');
    if (!isSlateApplied) {
      setSafeStorageItem('clean_slate_applied_v4', 'true');
      setSafeStorageItem('scheduledMeals', '[]');
      setSafeStorageItem('scheduledActivities', '[]');
      setSafeStorageItem('scheduledMeds', '[]');
      setSafeStorageItem('loggedMeals', '[]');
      setSafeStorageItem('observationLogs', '[]');
      setSafeStorageItem('diaperLogs', '[]');
      setSafeStorageItem('weeklyPlan', '{}');
      setSafeStorageItem('groceryChecked', '[]');
      setSafeStorageItem('fluidMl', '0');
      setSafeStorageItem('loggedMoods', '[]');
      
      // Update state
      setScheduledMeals([]);
      setScheduledActivities([]);
      setScheduledMeds([]);
      setLoggedMeals([]);
      setObservationLogs([]);
      setDiaperLogs([]);
      setWeeklyPlan({});
      setGroceryChecked([]);
      setFluidMl(0);
      setLoggedMoods([]);
    }
  }, []);

  // Automatic Daily Change / Refresh Logic on App Load
  useEffect(() => {
    const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
    
    if (!lastQuestDate || activities.length === 0) {
      setActivities(drawThreeRandomQuests());
      setLastQuestDate(todayStr);
    } else if (lastQuestDate !== todayStr) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toLocaleDateString('en-CA');

      const savedActivitiesStr = localStorage.getItem('activities');
      const savedActivities: Activity[] = savedActivitiesStr ? JSON.parse(savedActivitiesStr) : [];
      const previousQuestsCompleted = savedActivities.length > 0 && savedActivities.every(a => a.isCompleted);

      let newStreak = dailyStreak;
      let newLastStreakDate = lastStreakDate;

      if (previousQuestsCompleted) {
        if (lastStreakDate === yesterdayStr || dailyStreak === 0) {
          newStreak += 1;
          newLastStreakDate = yesterdayStr;
        }
      }
      // Never wipe accumulated care days to 0 on quiet offline days (eliminates back-fill guilt)

      setDailyStreak(newStreak);
      setLastStreakDate(newLastStreakDate);

      // Roll 3 brand-new gentle ideas for today
      setActivities(drawThreeRandomQuests());
      setLastQuestDate(todayStr);
    }
  }, []);

  // Unified activity toggling with gentle progress management
  const handleToggleActivity = (id: string) => {
    const target = activities.find(a => a.id === id);
    if (!target) return;

    const wasCompleted = target.isCompleted;
    const isCompletedNow = !wasCompleted;

    const updated = activities.map(a => a.id === id ? { ...a, isCompleted: isCompletedNow } : a);
    setActivities(updated);

    // Update lifetime points gently
    if (isCompletedNow) {
      setAllTimePoints(prev => prev + target.points);
    } else {
      setAllTimePoints(prev => Math.max(0, prev - target.points));
    }

    // Track active days quietly without triggering streak popups
    const todayStr = new Date().toLocaleDateString('en-CA');
    const allCompletedNow = updated.length > 0 && updated.every(a => a.isCompleted);

    if (allCompletedNow && lastStreakDate !== todayStr) {
      setDailyStreak(prev => prev + 1);
      setLastStreakDate(todayStr);
    } else if (!allCompletedNow && lastStreakDate === todayStr) {
      setDailyStreak(prev => Math.max(0, prev - 1));
      setLastStreakDate('');
    }
  };

  const [fluidMl, setFluidMl] = useState(() => {
    const saved = localStorage.getItem('fluidMl');
    return saved ? Number.parseInt(saved, 10) : 0;
  });

  const [fluidTarget, setFluidTarget] = useState(() => {
    const saved = localStorage.getItem('fluidTarget');
    return saved ? Number.parseInt(saved, 10) : 800;
  });

  const [loggedMeals, setLoggedMeals] = useState<any[]>(() => {
    const saved = localStorage.getItem('loggedMeals');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [observationLogs, setObservationLogs] = useState<any[]>(() => {
    const saved = localStorage.getItem('observationLogs');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [loggedMoods, setLoggedMoods] = useState<any[]>(() => {
    const saved = localStorage.getItem('loggedMoods');
    return saved ? JSON.parse(saved) : [];
  });
  
  const latestLog = loggedMeals[loggedMeals.length - 1];
  const derivedMood = loggedMoods[loggedMoods.length - 1]?.mood || '🤩';
  const derivedFood = latestLog?.newFood || '🥑';

  const [personalRecipes, setPersonalRecipes] = useState<Meal[]>(() => {
    const saved = localStorage.getItem('personalRecipes');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    setSafeJsonStorageItem('loggedMeals', loggedMeals);
  }, [loggedMeals]);

  useEffect(() => {
    setSafeJsonStorageItem('observationLogs', observationLogs);
  }, [observationLogs]);

  useEffect(() => {
    setSafeJsonStorageItem('loggedMoods', loggedMoods);
  }, [loggedMoods]);

  useEffect(() => {
    setSafeJsonStorageItem('personalRecipes', personalRecipes);
  }, [personalRecipes]);

  useEffect(() => {
    setSafeStorageItem('fluidMl', sanitizeStorageText(fluidMl.toString(), 512));
  }, [fluidMl]);

  useEffect(() => {
    setSafeStorageItem('fluidTarget', sanitizeStorageText(fluidTarget.toString(), 512));
  }, [fluidTarget]);

  const [scheduledMeals, setScheduledMeals] = useState<any[]>(() => {
    const saved = localStorage.getItem('scheduledMeals');
    return saved ? JSON.parse(saved) : [];
  });

  const [scheduledActivities, setScheduledActivities] = useState<any[]>(() => {
    const saved = localStorage.getItem('scheduledActivities');
    return saved ? JSON.parse(saved) : [];
  });

  const [scheduledMeds, setScheduledMeds] = useState<any[]>(() => {
    const saved = localStorage.getItem('scheduledMeds');
    return saved ? JSON.parse(saved) : [];
  });

  const [reminders, setReminders] = useState<Reminder[]>(() => {
    const saved = localStorage.getItem('reminders');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.warn('Failed reading reminders:', e);
      }
    }
    return [];
  });

  const [activeAlarm, setActiveAlarm] = useState<{
    reminder: Reminder;
    triggerTime: string;
    title: string;
    body: string;
    tag: string;
  } | null>(null);

  const snoozedAlarmsRef = useRef<
    Array<{ reminder: Reminder; title: string; body: string; tag: string; wakeAtMs: number }>
  >([]);

  const [vaccineSchedule, setVaccineSchedule] = useState<any[]>(() => {
    const saved = localStorage.getItem('vaccine_schedule');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sanitizeVaccineSchedule(parsed);
        }
      } catch (e) {
        console.warn('Failed parsing vaccine_schedule:', e);
      }
    }
    return sanitizeVaccineSchedule(DEFAULT_VACCINE_SCHEDULE);
  });

  useEffect(() => {
    setSafeJsonStorageItem('vaccine_schedule', vaccineSchedule);
  }, [vaccineSchedule]);

  useEffect(() => {
    const checkAlarms = () => {
      const now = new Date();
      const nowMs = now.getTime();
      const currentHours = now.getHours();
      const currentMins = now.getMinutes();
      
      const formatToAmPm = (h: number, m: number) => {
        const ampm = h >= 12 ? 'PM' : 'AM';
        const formattedH = h % 12 || 12;
        return `${formattedH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${ampm}`;
      };
      
      const currentMinutesTotal = currentHours * 60 + currentMins;
      const currentTimeStr = formatToAmPm(currentHours, currentMins);
      const todayLocalISO = now.toLocaleDateString('en-CA');

      const isDateToday = (rawDate?: string) => {
        if (!rawDate) return false;
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return rawDate === todayLocalISO;
        const parsed = new Date(rawDate);
        if (Number.isNaN(parsed.getTime())) return rawDate.startsWith(todayLocalISO);
        return (
          parsed.getFullYear() === now.getFullYear() &&
          parsed.getMonth() === now.getMonth() &&
          parsed.getDate() === now.getDate()
        );
      };

      const triggerNotification = (title: string, body: string, tag: string, reminderObj?: Reminder) => {
        const cacheKey = `notified_${tag}_${todayLocalISO}_${currentMinutesTotal}`;
        if (!localStorage.getItem(cacheKey)) {
          playSynthesizedChime('alert');

          if (reminderObj) {
            setActiveAlarm({
              reminder: reminderObj,
              triggerTime: currentTimeStr,
              title,
              body,
              tag
            });
          }

          if ('Notification' in window && Notification.permission === 'granted') {
            if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
              void navigator.serviceWorker.ready.then(registration => {
                void registration.showNotification(title, {
                  body,
                  icon: '/pwa-192x192.png',
                  badge: '/pwa-192x192.png',
                  tag,
                  requireInteraction: true
                });
              }).catch(() => {
                try {
                  new Notification(title, { body, icon: '/pwa-192x192.png', tag });
                } catch (e) {
                  console.warn('Fallback Notification failed:', e);
                }
              });
            } else {
              try {
                new Notification(title, { body, icon: '/pwa-192x192.png', tag });
              } catch (e) {
                console.warn('Notification display failed:', e);
              }
            }
          }

          // Add to in-app notifications feed
          setNotifications(prev => [
            {
              id: `alarm-notif-${Date.now()}-${tag}`,
              title: `${title}: ${body}`,
              time: currentTimeStr,
              read: false
            },
            ...prev
          ]);

          setSafeStorageItem(cacheKey, 'true');
        }
      };

      // 1. Check all flexible timing reminders using the scheduleEngine
      const dueReminders = getDueRemindersNow(reminders, now);
      dueReminders.forEach(({ reminder, title, body, tag }) => {
        triggerNotification(title, body, tag, reminder);
      });

      // 1b. Check any snoozed alarms whose wake time has arrived
      if (snoozedAlarmsRef.current.length > 0) {
        const dueSnoozes = snoozedAlarmsRef.current.filter((entry) => nowMs >= entry.wakeAtMs);
        if (dueSnoozes.length > 0) {
          snoozedAlarmsRef.current = snoozedAlarmsRef.current.filter((entry) => nowMs < entry.wakeAtMs);
          dueSnoozes.forEach((entry) => {
            triggerNotification(
              `Snoozed: ${entry.title}`,
              entry.body,
              `${entry.tag}_snooze_${Math.floor(entry.wakeAtMs / 60000)}`,
              entry.reminder
            );
          });
        }
      }

      // 2. Check Scheduled Meds (minute-normalized, local calendar day)
      scheduledMeds.forEach(med => {
        if (!med.completed && med.time && parseToMinutes(med.time) === currentMinutesTotal && isDateToday(med.date)) {
          triggerNotification(`Medication Reminder: ${med.name || med.title}`, `It's time for ${med.dosage || 'dose'}.`, `med_${med.id}`);
        }
      });

      // 3. Check Scheduled Meals
      scheduledMeals.forEach(meal => {
        if (!meal.completed && meal.time && parseToMinutes(meal.time) === currentMinutesTotal && isDateToday(meal.date)) {
          triggerNotification(`Feeding Reminder: ${meal.title || meal.meal?.title || 'Scheduled Meal'}`, `Scheduled for ${meal.time}.`, `meal_${meal.id}`);
        }
      });

      // 4. Check Scheduled Activities
      scheduledActivities.forEach(act => {
        if (!act.completed && act.time && parseToMinutes(act.time) === currentMinutesTotal && isDateToday(act.date)) {
          triggerNotification(`Activity: ${act.title}`, `Scheduled for ${act.duration || act.time}.`, `act_${act.id}`);
        }
      });

      // 5. Check Scheduled Vaccines due today (once per day)
      (vaccineSchedule || []).forEach(vax => {
        if (vax.status !== 'Completed' && isDateToday(vax.date)) {
          const vaxCacheKey = `notified_vax_${vax.id}_${todayLocalISO}`;
          if (!localStorage.getItem(vaxCacheKey)) {
            setNotifications(prev => [
              {
                id: `vax-notif-${Date.now()}-${vax.id}`,
                title: `Immunization Due Today: ${vax.name}`,
                desc: vax.age ? `Milestone: ${vax.age}` : undefined,
                time: 'Today',
                read: false
              },
              ...prev
            ]);
            setSafeStorageItem(vaxCacheKey, 'true');
          }
        }
      });
    };

    // Check immediately, then every 20 seconds for tight synchronization
    checkAlarms();
    const interval = setInterval(checkAlarms, 20000);
    return () => clearInterval(interval);
  }, [reminders, scheduledMeds, scheduledMeals, scheduledActivities, vaccineSchedule]);

  const handleTakeActiveAlarm = (rem: Reminder) => {
    if (rem.scheduleType === 'prn') {
      // Log PRN dose
      const newLog: PRNDoseLog = {
        id: `dose-${Date.now()}`,
        timestamp: new Date().toISOString(),
        dosage: rem.dosage || rem.prnConfig?.dosage || '1 dose',
        notes: 'Logged via active alarm'
      };
      setReminders(prev => prev.map(r => {
        if (r.id === rem.id) {
          const logs = r.prnConfig?.doseLogs || [];
          const updatedPrn: PRNSchedule = {
            minIntervalHours: r.prnConfig?.minIntervalHours || 4,
            maxDosesPer24h: r.prnConfig?.maxDosesPer24h || 4,
            dosage: r.prnConfig?.dosage || r.dosage || '1 dose',
            instructions: r.prnConfig?.instructions,
            doseLogs: [newLog, ...logs]
          };
          return {
            ...r,
            prnConfig: updatedPrn,
            lastTriggered: new Date().toISOString()
          };
        }
        return r;
      }));
    } else {
      // Standard dose completion
      setReminders(prev => prev.map(r => r.id === rem.id ? { ...r, lastTriggered: new Date().toISOString() } : r));
    }

    setNotifications(prev => [
      {
        id: `taken-${Date.now()}`,
        title: `Completed dose: ${rem.title}`,
        time: 'Just now',
        read: false
      },
      ...prev
    ]);

    playSynthesizedChime('success');
    setActiveAlarm(null);
  };

  const handleSnoozeActiveAlarm = (rem: Reminder, minutes: number = 10) => {
    const alarmTitle = activeAlarm?.title || rem.title;
    const alarmBody = activeAlarm?.body || rem.dosage || 'Scheduled reminder';
    const alarmTag = activeAlarm?.tag || `rem_${rem.id}`;
    snoozedAlarmsRef.current = [
      ...snoozedAlarmsRef.current.filter((entry) => entry.reminder.id !== rem.id),
      {
        reminder: rem,
        title: alarmTitle,
        body: alarmBody,
        tag: alarmTag,
        wakeAtMs: Date.now() + minutes * 60_000,
      },
    ];
    setActiveAlarm(null);
    setNotifications(prev => [
      {
        id: `snooze-${Date.now()}`,
        title: `Snoozed "${rem.title}" for ${minutes} minutes`,
        time: 'Just now',
        read: false
      },
      ...prev
    ]);
  };

  const handleDismissActiveAlarm = () => {
    setActiveAlarm(null);
  };

  const [userRole, setUserRole] = useState<'admin' | 'family' | 'nanny'>(() => {
    const invite = parseVillageInviteFromUrl();
    if (invite.villageToken && invite.role) return invite.role;
    return (localStorage.getItem('userRole') as any) || 'admin';
  });

  const [memories, setMemories] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('memories');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  useEffect(() => {
    let active = true;
    loadMemoriesFromIdb().then((cached) => {
      if (!active || !cached.length) return;
      setMemories((prev) => mergeMemoryRecords(prev, cached));
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  // Lifted Baby Care Logs so all tabs & Village members share live Firestore state
  const [feedingLogs, setFeedingLogs] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('local_feeding_logs');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [sleepLogs, setSleepLogs] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('sleep_logs');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [hygieneLog, setHygieneLog] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('hygiene_log');
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  });
  const [sunlightToday, setSunlightToday] = useState<number>(() => {
    return Number.parseInt(localStorage.getItem('sun_today') || '0', 10) || 0;
  });
  const [teethingMap, setTeethingMap] = useState<Record<string, { emerged: boolean; date?: string; symptoms?: string[]; remedies?: string[] }>>(() => {
    try {
      const saved = localStorage.getItem('teething_map');
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  });
  const [checkedMilestones, setCheckedMilestones] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('child_milestones') || localStorage.getItem('cdc_milestones');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [questTimeToday, setQuestTimeToday] = useState<number>(() => {
    return Number.parseFloat(localStorage.getItem('quest_today') || '0') || 0;
  });
  const [questLogs, setQuestLogs] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('quest_logs');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [readingLogs, setReadingLogs] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('reading_logs');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  // Real-Time Village Connection State (supports multiple babies & distinct roles per hub)
  const [activeVillageToken, setActiveVillageToken] = useState<string>(() => {
    const invite = parseVillageInviteFromUrl();
    return invite.villageToken || getStoredVillageToken();
  });
  const [villageOwnerId, setVillageOwnerId] = useState<string>(() => localStorage.getItem('ama_village_owner_id') || '');
  const [villageMembers, setVillageMembers] = useState<VillageMemberRecord[]>([]);
  const [villageConnections, setVillageConnections] = useState<VillageConnectionEntry[]>(() => loadVillageConnections());
  const [verifiedVillageKey, setVerifiedVillageKey] = useState<string>('');

  useEffect(() => { setSafeStorageItem('userRole', sanitizeStorageText(userRole, 512)); }, [userRole]);
  useEffect(() => {
    void saveMemoriesToIdb(memories);
    try {
      setSafeJsonStorageItem('memories', memories);
    } catch {
      try {
        setSafeJsonStorageItem('memories', stripHeavyMemoryImagesForSummary(memories));
      } catch {
        // IndexedDB holds full base64 memory links when localStorage is full
      }
    }
  }, [memories]);
  useEffect(() => { setSafeJsonStorageItem('local_feeding_logs', feedingLogs); }, [feedingLogs]);
  useEffect(() => { setSafeJsonStorageItem('sleep_logs', sleepLogs); }, [sleepLogs]);
  useEffect(() => { setSafeJsonStorageItem('hygiene_log', hygieneLog); }, [hygieneLog]);
  useEffect(() => { setSafeStorageItem('sun_today', String(sunlightToday)); }, [sunlightToday]);
  useEffect(() => { setSafeJsonStorageItem('teething_map', teethingMap); }, [teethingMap]);
  useEffect(() => { setSafeJsonStorageItem('child_milestones', checkedMilestones); }, [checkedMilestones]);
  useEffect(() => { setSafeStorageItem('quest_today', String(questTimeToday)); }, [questTimeToday]);
  useEffect(() => { setSafeJsonStorageItem('quest_logs', questLogs); }, [questLogs]);
  useEffect(() => { setSafeJsonStorageItem('reading_logs', readingLogs); }, [readingLogs]);

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const isAuthenticated = Boolean(currentUser && !currentUser.isAnonymous);
  const isSuperAdmin = Boolean(superAdminToken) || serverAdminStatus.isSuperAdmin;
  useEffect(() => {
    isSuperAdminRef.current = isSuperAdmin;
  }, [isSuperAdmin]);
  const isViewingRemoteVillage = Boolean(
    !isSuperAdmin &&
    activeVillageToken &&
    currentUser &&
    villageOwnerId &&
    villageOwnerId !== currentUser.uid
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [isInitialLoadComplete, setIsInitialLoadComplete] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  const [lastLocalUpdate, setLastLocalUpdate] = useState<number>(() => {
    return Number.parseInt(localStorage.getItem('lastLocalUpdate') || '0', 10);
  });

  // Keep track of internet connection status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Update lastLocalUpdate timestamp whenever user alters states, but only after initial load completes to prevent overwrite.
  useEffect(() => {
    if (!isInitialLoadComplete) return;
    const newTime = Date.now();
    setLastLocalUpdate(newTime);
    setSafeStorageItem('lastLocalUpdate', sanitizeStorageText(newTime.toString(), 512));
  }, [
    isPremium,
    babyName,
    parentName,
    allergenMatrix,
    weeklyPlan,
    groceryChecked,
    diaperLogs,
    notifications,
    growthLogs,
    allTimePoints,
    dailyStreak,
    lastQuestDate,
    lastStreakDate,
    activities,
    fluidMl,
    fluidTarget,
    loggedMeals,
    observationLogs,
    loggedMoods,
    personalRecipes,
    scheduledMeals,
    scheduledActivities,
    scheduledMeds,
    reminders,
    vaccineSchedule,
    feedingLogs,
    sleepLogs,
    hygieneLog,
    sunlightToday,
    teethingMap,
    checkedMilestones,
    questTimeToday,
    questLogs,
    readingLogs
  ]);

  // Google sign-in, account linking, and sign-out handlers
  const handleGoogleSignIn = async () => {
    try {
      setIsSyncing(true);
      await signInWithPopup(auth, googleProvider);
      showAppToast('Signed in with Google!', 'success');
    } catch (err: any) {
      console.error("Google Sign-In failed:", err);
      if (err.code === 'auth/unauthorized-domain') {
        showAppToast("This domain isn't authorized in Firebase Console -> Authentication -> Authorized domains.", 'error');
      } else {
        showAppToast("Failed to sign in: " + (err.message || err), 'error');
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSignOut = async () => {
    try {
      if (superAdminToken) {
        fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }).catch(() => {});
        updateSuperAdminToken(null);
      }
      setServerAdminStatus({ isSuperAdmin: false, isVerifiedFirebaseSuperAdmin: false });
      await signOut(auth);
      setCurrentUser(null);
      setIsInitialLoadComplete(false);
      localStorage.removeItem('ama_onboarded');
      localStorage.removeItem('lastLocalUpdate');
      localStorage.removeItem('userRole');
      localStorage.removeItem('ama_user_role');
      localStorage.removeItem('ama_village_sync_token');
      localStorage.removeItem('ama_village_owner_id');
      localStorage.removeItem('ama_pending_village_role');
      localStorage.removeItem('ama_onboarding_account_type');
      localStorage.removeItem('ama_village_connections');
      clearStoredVillageConnection();
      setActiveVillageToken('');
      setVillageOwnerId('');
      setVerifiedVillageKey('');
      setVillageConnections([]);
      setVillageMembers([]);
      setUserRole('admin');
      setShowOnboarding(true);
    } catch (err) {
      console.error("Sign out failed:", err);
    }
  };

  const isValidFirestoreDocId = (value: unknown): value is string =>
    typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);

  const handleDeleteAccount = async () => {
    const signedInUser = auth.currentUser;
    if (!signedInUser || signedInUser.isAnonymous) {
      throw new Error('You must be signed in to permanently delete your account.');
    }
    if (!isValidFirestoreDocId(signedInUser.uid)) {
      throw new Error('Invalid user account identifier.');
    }

    const uid = signedInUser.uid;

    // 1. Verify ownership & delete only the signed-in user's own personal user doc
    const userDocRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userDocRef);
    if (userSnap.exists()) {
      const userData = userSnap.data();
      if (userData?.userId !== uid) {
        throw new Error('Ownership verification failed on user record.');
      }
      try {
        await deleteDoc(userDocRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
      }
    }

    // 2. Delete user's own community member profile & private PII / omugwo logs
    const memberProfileRef = doc(db, 'community_members', uid);
    try {
      const memberProfileSnap = await getDoc(memberProfileRef);
      if (memberProfileSnap.exists() && memberProfileSnap.data()?.userId === uid) {
        await deleteDoc(memberProfileRef);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `community_members/${uid}`);
    }

    try {
      const piiRef = doc(db, 'users', uid, 'private', 'pii');
      const piiSnap = await getDoc(piiRef);
      if (piiSnap.exists()) {
        await deleteDoc(piiRef);
      }
    } catch (err) {
      console.warn('Private PII cleanup skipped:', err);
    }

    try {
      const omugwoSnap = await getDocs(
        query(collection(db, 'users', uid, 'omugwo_logs'), where('userId', '==', uid))
      );
      await Promise.all(omugwoSnap.docs.map(d => deleteDoc(d.ref)));
    } catch (err) {
      console.warn('Omugwo logs cleanup skipped:', err);
    }

    // 3. Handle top-level Care Village memberships & Primary Parent owned village cleanup (/villages/{token})
    const candidateTokens = Array.from(
      new Set(
        [activeVillageToken, ...villageConnections.map(c => c.villageToken)].filter(
          (tok): tok is string => isValidFirestoreDocId(tok) && tok !== 'demo-village'
        )
      )
    );

    for (const token of candidateTokens) {
      const villageRef = doc(db, 'villages', token);
      let villageSnap;
      try {
        villageSnap = await getDoc(villageRef);
      } catch {
        continue;
      }
      if (!villageSnap.exists()) continue;

      const villageData = villageSnap.data();
      const isStrictParentOwner =
        userRole === 'admin' &&
        villageData?.ownerId === uid &&
        villageData?.villageToken === token;

      if (isStrictParentOwner) {
        // Primary Parent is deleting their account: erase child logs & village owned by this parent BEFORE removing village doc
        const logsSnap = await getDocs(
          query(collection(db, 'villages', token, 'logs'), where('villageOwnerId', '==', uid))
        );
        await Promise.all(logsSnap.docs.map(d => deleteDoc(d.ref)));

        const diarySnap = await getDocs(
          query(collection(db, 'villages', token, 'family_diary'), where('villageOwnerId', '==', uid))
        );
        await Promise.all(diarySnap.docs.map(d => deleteDoc(d.ref)));

        const shiftsSnap = await getDocs(
          query(collection(db, 'caregiver_shifts'), where('villageOwnerId', '==', uid))
        );
        await Promise.all(
          shiftsSnap.docs
            .filter(d => !d.data()?.villageToken || d.data()?.villageToken === token)
            .map(d => deleteDoc(d.ref))
        );

        const sharedSnap = await getDoc(doc(db, 'villages', token, 'shared_logs', 'latest'));
        if (sharedSnap.exists()) {
          await deleteDoc(sharedSnap.ref);
        }

        const familyStateSnap = await getDoc(doc(db, 'villages', token, 'family_state', 'latest'));
        if (familyStateSnap.exists()) {
          await deleteDoc(familyStateSnap.ref);
        }

        const membersSnap = await getDocs(
          query(collection(db, 'villages', token, 'members'), where('villageOwnerId', '==', uid))
        );
        await Promise.all(membersSnap.docs.map(d => deleteDoc(d.ref)));

        try {
          await deleteDoc(villageRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `villages/${token}`);
        }
      } else {
        // Non-parent role (or non-owner): remove ONLY their own membership record; NEVER touch child care logs or shifts
        const ownMemberRef = doc(db, 'villages', token, 'members', uid);
        try {
          const ownMemberSnap = await getDoc(ownMemberRef);
          if (
            ownMemberSnap.exists() &&
            ownMemberSnap.data()?.uid === uid &&
            ownMemberSnap.data()?.villageToken === token
          ) {
            await deleteDoc(ownMemberRef);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `villages/${token}/members/${uid}`);
        }
      }
    }

    // 4. Delete the Firebase Auth user account (must succeed before wiping local session)
    await deleteUser(signedInUser);

    // 5. Clear all local storage keys completely
    localStorage.clear();

    // 6. Reset all React States to initial/clean-slate defaults
    setBabyName('');
    setParentName('');
    setParentDob('');
    setOnboardingParentName('');
    setOnboardingParentDob('');
    setOnboardingBabyName('');
    setOnboardingBabyDob('');
    setAllergenMatrix(DEFAULT_ALLERGEN_TEMPLATE.map(item => ({ ...item })));
    setWeeklyPlan({});
    setGroceryChecked([]);
    setDiaperLogs([]);
    setNotifications([]);
    setGrowthLogs([]);
    setAllTimePoints(0);
    setDailyStreak(0);
    setLastQuestDate('');
    setLastStreakDate('');
    setFluidMl(0);
    setFluidTarget(250);
    setLoggedMeals([]);
    setObservationLogs([]);
    setLoggedMoods([]);
    setPersonalRecipes([]);
    setScheduledMeals([]);
    setScheduledActivities([]);
    setScheduledMeds([]);
    setReminders([]);
    setVaccineSchedule([]);
    setFeedingLogs([]);
    setSleepLogs([]);
    setHygieneLog({});
    setSunlightToday(0);
    setTeethingMap({});
    setCheckedMilestones([]);
    setQuestTimeToday(0);
    setQuestLogs([]);
    setReadingLogs([]);
    setActiveVillageToken('');
    setVillageOwnerId('');
    setVerifiedVillageKey('');
    setVillageMembers([]);
    setVillageConnections([]);
    clearStoredVillageConnection();
    try {
      localStorage.removeItem('ama_village_connections');
    } catch (err) {
      console.warn('Failed removing village connections:', err);
    }

    setShowOnboarding(false);
    setActiveScreen('landing');

    try {
      await signOut(auth);
      setCurrentUser(null);
    } catch (e) {
      console.warn('Sign-out cleanup warning:', e);
    }
  };

  const handleDeleteChildLogs = async () => {
    if (userRole !== 'admin') {
      showAppToast('🔒 Only the Primary Parent can delete child care logs.', 'error');
      return;
    }
    const signedInUser = auth.currentUser;
    if (!signedInUser || signedInUser.isAnonymous || !isValidFirestoreDocId(signedInUser.uid)) {
      showAppToast('🔒 Please sign in as the Primary Parent to erase child care logs.', 'error');
      return;
    }

    const uid = signedInUser.uid;
    if (isValidFirestoreDocId(activeVillageToken) && activeVillageToken !== 'demo-village') {
      try {
        const villageRef = doc(db, 'villages', activeVillageToken);
        const villageSnap = await getDoc(villageRef);
        if (villageSnap.exists()) {
          const vData = villageSnap.data();
          if (vData?.ownerId !== uid || vData?.villageToken !== activeVillageToken) {
            showAppToast('🔒 Only the Primary Parent owner can delete child care logs.', 'error');
            return;
          }

          const logsSnap = await getDocs(
            query(collection(db, 'villages', activeVillageToken, 'logs'), where('villageOwnerId', '==', uid))
          );
          await Promise.all(logsSnap.docs.map(d => deleteDoc(d.ref)));

          const diarySnap = await getDocs(
            query(collection(db, 'villages', activeVillageToken, 'family_diary'), where('villageOwnerId', '==', uid))
          );
          await Promise.all(diarySnap.docs.map(d => deleteDoc(d.ref)));

          const shiftsSnap = await getDocs(
            query(collection(db, 'caregiver_shifts'), where('villageOwnerId', '==', uid))
          );
          await Promise.all(
            shiftsSnap.docs
              .filter(d => !d.data()?.villageToken || d.data()?.villageToken === activeVillageToken)
              .map(d => deleteDoc(d.ref))
          );

          const sharedSnap = await getDoc(doc(db, 'villages', activeVillageToken, 'shared_logs', 'latest'));
          if (sharedSnap.exists()) {
            await deleteDoc(sharedSnap.ref);
          }

          const familyStateSnap = await getDoc(doc(db, 'villages', activeVillageToken, 'family_state', 'latest'));
          if (familyStateSnap.exists()) {
            await deleteDoc(familyStateSnap.ref);
          }

          const blankEncrypted = await encryptStringAsync(
            JSON.stringify({
              babyName,
              babyDob,
              babyAge,
              feedingLogs: [],
              sleepLogs: [],
              diaperLogs: [],
              growthLogs: [],
              loggedMeals: [],
              observationLogs: [],
              loggedMoods: [],
              memories: []
            }),
            { villageToken: activeVillageToken }
          );
          await setDoc(villageRef, {
            villageToken: activeVillageToken,
            ownerId: uid,
            babyName: babyName || 'Baby',
            babyDob: babyDob || '',
            babyAge: babyAge || '',
            activeBabyId: activeBabyId || 'baby-primary',
            babyProfiles: babyProfiles || [],
            fluidTarget: 250,
            allergenMatrix: [],
            vaccineSchedule: [],
            encryptedPayload: blankEncrypted,
            updatedBy: uid,
            updatedAt: new Date().toISOString()
          }, { merge: true });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `villages/${activeVillageToken}`);
      }
    }

    // Reset local care logs and health records
    setFeedingLogs([]);
    setSleepLogs([]);
    setDiaperLogs([]);
    setGrowthLogs([]);
    setLoggedMeals([]);
    setObservationLogs([]);
    setLoggedMoods([]);
    setMemories([]);
    setAllergenMatrix(DEFAULT_ALLERGEN_TEMPLATE.map(item => ({ ...item })));
    setVaccineSchedule([]);
    setActivities([]);
    setReadingLogs([]);
    setQuestLogs([]);
    setScheduledMeals([]);
    setScheduledActivities([]);
    setScheduledMeds([]);
    setReminders([]);

    localStorage.removeItem('feedingLogs');
    localStorage.removeItem('sleepLogs');
    localStorage.removeItem('diaperLogs');
    localStorage.removeItem('growthLogs');
    localStorage.removeItem('loggedMeals');
    localStorage.removeItem('observationLogs');
    localStorage.removeItem('loggedMoods');
    localStorage.removeItem('memories');
    void clearMemoriesFromIdb();
    localStorage.removeItem('allergenMatrix');
    localStorage.removeItem('vaccineSchedule');
    localStorage.removeItem('activities');
    localStorage.removeItem('readingLogs');
    localStorage.removeItem('questLogs');

    const currentChildId = activeBabyId || 'baby-primary';
    setBabyWorkspaces(prev => {
      const next = { ...prev, [currentChildId]: createEmptyBabyWorkspace() };
      try {
        setSafeJsonStorageItem('ama_baby_workspaces', next);
      } catch {
        // Ignore storage quota warning
      }
      return next;
    });

    showAppToast(`Child care logs and records for ${babyName || 'child'} have been erased.`, 'success');
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        if (user.isAnonymous) {
          try {
            await signOut(auth);
          } catch (err) {
            console.warn('Failed signing out legacy anonymous user:', err);
          }
          localStorage.removeItem('ama_onboarded');
          setCurrentUser(null);
          setShowOnboarding(false);
          setIsInitialLoadComplete(true);
          setActiveScreen('landing');
          return;
        }
        let activeAuthUser = user;
        const wasUnverified = !user.emailVerified;
        if (wasUnverified) {
          try {
            await user.reload();
            if (auth.currentUser) {
              activeAuthUser = auth.currentUser;
            }
          } catch {
            // Ignore offline reload error
          }
        }
        setCurrentUser(activeAuthUser);
        let detectedSuperAdmin = Boolean(sessionStorage.getItem('ama_admin_token')?.startsWith('adm.'));
        try {
          const idToken = await activeAuthUser.getIdToken(true);
          const adminStatus = await fetchSuperAdminStatus(idToken);
          detectedSuperAdmin = detectedSuperAdmin || Boolean(adminStatus.isSuperAdmin);
          setServerAdminStatus({
            isSuperAdmin: adminStatus.isSuperAdmin,
            isVerifiedFirebaseSuperAdmin: adminStatus.isVerifiedFirebaseSuperAdmin,
          });
          if (adminStatus.isSuperAdmin) {
            setSafeStorageItem('ama_onboarded', 'true');
            setShowOnboarding(false);
          }
        } catch {
          // Preserve existing status if offline
        }

        // Super Admin enters for monitoring only: never create or sync a personal /users/{uid} baby hub or Care Village
        if (detectedSuperAdmin) {
          setIsInitialLoadComplete(true);
          return;
        }

        setIsInitialLoadComplete(false);
        try {
          // Flush any pending offline mutations once authenticated and online
          void flushOfflineMutationQueue();

          // Synchronize workspace & village E2EE keys before decrypting cloud snapshots
          try {
            const keyRes = await apiFetch('/api/crypto/workspace-key');
            if (keyRes.ok) {
              const keyData = await keyRes.json().catch(() => null);
              if (keyData?.isZeroKnowledgeWrapped && typeof keyData?.wrappedBundle === 'string') {
                setCachedWrappedBundleEnvelope(keyData.wrappedBundle);
                setZeroKnowledgeWrappedMode(true);
              } else if (typeof keyData?.workspaceKey === 'string' && keyData.workspaceKey.length >= 20) {
                setWorkspaceKey(keyData.workspaceKey);
              } else if (!getZeroKnowledgeWrappedMode()) {
                const localKey = getOrCreateWorkspaceKey();
                void apiFetchOfflineResilient('/api/crypto/workspace-key', 'POST', {
                  workspaceKey: localKey,
                }).catch(() => {});
              }
              if (keyData?.villageKeys && typeof keyData.villageKeys === 'object') {
                Object.entries(keyData.villageKeys).forEach(([vt, vk]) => {
                  if (typeof vk === 'string') setVillageEncryptionKey(vt, vk);
                });
              }
            }
          } catch {
            // Continue offline with locally stored Web Crypto keys
          }

          const userDocRef = doc(db, 'users', user.uid);
          let docSnap;
          try {
            docSnap = await getDoc(userDocRef);
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
            } catch (loggedErr) {
              console.warn('Firestore user profile read warning:', loggedErr);
            }
            setIsInitialLoadComplete(true);
            return;
          }
          const activeInviteToken = parseVillageInviteFromUrl().villageToken || getStoredVillageToken();
          const storedOwner = localStorage.getItem('ama_village_owner_id') || '';
          const isJoinedRemoteVillage =
            !!activeInviteToken &&
            ((!!storedOwner && storedOwner !== user.uid) ||
              localStorage.getItem('ama_onboarding_account_type') === 'village_member');

          const collectHubConnections = (raw: any, decrypted: any): VillageConnectionEntry[] => {
            const collected: VillageConnectionEntry[] = [];
            if (raw?.villageIndex && typeof raw.villageIndex === 'object') {
              Object.values(raw.villageIndex as Record<string, Partial<UserVillageIndexEntry>>).forEach((entry) => {
                if (entry?.villageToken && isValidFirestoreDocId(entry.villageToken)) {
                  collected.push({
                    villageToken: entry.villageToken,
                    villageOwnerId: entry.villageOwnerId || (entry.isOwnChild ? user.uid : ''),
                    babyName: entry.babyName || 'Baby',
                    role: entry.role || (entry.isOwnChild ? 'admin' : 'family'),
                    isOwnChild: Boolean(entry.isOwnChild || entry.role === 'admin'),
                    addedAt: entry.updatedAt || new Date().toISOString(),
                    lastSyncedAt: entry.updatedAt
                  });
                }
              });
            }
            if (Array.isArray(decrypted?.villageConnections)) {
              decrypted.villageConnections.forEach((c: VillageConnectionEntry) => {
                if (c?.villageToken && isValidFirestoreDocId(c.villageToken)) {
                  collected.push(c);
                }
              });
            }
            return collected;
          };

          const persistEncryptedUserDoc = async (
            targetDocRef: typeof userDocRef,
            uid: string,
            timestampMs: number,
            warnLabel: string
          ) => {
            const statePayload = buildCloudStatePayload();
            const encryptedPayload = await encryptStringAsync(JSON.stringify(statePayload));
            const { villageIndex, ownedVillageIds, joinedVillageIds } = buildUserVillageIndex(loadVillageConnections());
            try {
              await setDoc(targetDocRef, {
                userId: uid,
                encryptedPayload,
                villageIndex,
                ownedVillageIds,
                joinedVillageIds,
                updatedAt: new Date(timestampMs).toISOString()
              });
            } catch (err) {
              try {
                handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
              } catch (loggedErr) {
                console.warn(warnLabel, loggedErr);
              }
            }
          };

          if (docSnap.exists()) {
            const rawData = docSnap.data();
            const data = await processCloudDataAsync(rawData);
            
            // Conflict Resolution: compare cloud updatedAt with local lastLocalUpdate
            const cloudTime = data.updatedAt ? new Date(data.updatedAt).getTime() : 0;
            const localSaved = localStorage.getItem('lastLocalUpdate');
            const localTime = localSaved ? Number.parseInt(localSaved, 10) : 0;

            const hubConnections = collectHubConnections(rawData, data);
            if (hubConnections.length > 0) {
              const localConns = loadVillageConnections();
              const mergedMap = new Map<string, VillageConnectionEntry>();
              localConns.forEach((c) => mergedMap.set(c.villageToken, c));
              hubConnections.forEach((c) => {
                if (c?.villageToken && !mergedMap.has(c.villageToken)) mergedMap.set(c.villageToken, c);
              });
              const mergedList = Array.from(mergedMap.values());
              saveVillageConnections(mergedList);
              setVillageConnections(mergedList);
            }

            if (cloudTime >= localTime) {
              // Cloud has newer data: update local states, but preserve remote Village workspace if joining someone else's village
              if (!isJoinedRemoteVillage && data.babyName !== undefined) setBabyName(data.babyName);
              if (data.parentName !== undefined) setParentName(data.parentName);
              if (data.parentDob !== undefined) {
                setParentDob(data.parentDob);
                if (data.parentDob) {
                  const age = calculateAge(data.parentDob);
                  if (age >= 18) {
                    setSafeStorageItem('ama_onboarded', 'true');
                    setShowOnboarding(false);
                  }
                  setOnboardingParentDob(data.parentDob);
                }
              }
              if (data.parentName !== undefined) setOnboardingParentName(data.parentName);

              if (!isJoinedRemoteVillage) {
                applyCloudWorkspacePayload(data, activeInviteToken);
              }

              setLastLocalUpdate(cloudTime);
              setSafeStorageItem('lastLocalUpdate', sanitizeStorageText(cloudTime.toString(), 512));
              addAuditLog('Database Loaded', 'Synced workspace loaded from Firestore over HTTPS and decoded locally.', 'DATA_ACCESS');
            } else if (!isJoinedRemoteVillage) {
              // Local changes are newer: push to cloud to resolve conflict (skip personal child logs if currently viewing another baby's village)
              await persistEncryptedUserDoc(userDocRef, user.uid, localTime, 'Firestore user profile write warning:');
              addAuditLog('Database Synced', 'Local workspace updates synchronized to Firestore over HTTPS.', 'DATA_ACCESS');
            }
          } else if (!isJoinedRemoteVillage) {
            // No Cloud document exists: push local data to Cloud for own parent workspace
            const localSaved = localStorage.getItem('lastLocalUpdate');
            const localTime = localSaved ? Number.parseInt(localSaved, 10) : Date.now();
            await persistEncryptedUserDoc(userDocRef, user.uid, localTime, 'Firestore initial profile write warning:');
            addAuditLog('Account Initialized', 'Cloud workspace initialized and synced to Firestore over HTTPS.', 'ACCOUNT');
          }

          // Hydrate any /villages/{token} where user.uid is in memberUids or ownerId
          listUserVillages(user.uid).then((discoveredVillages) => {
            if (!discoveredVillages.length) return;
            const localConns = loadVillageConnections();
            const mergedMap = new Map<string, VillageConnectionEntry>();
            localConns.forEach((c) => mergedMap.set(c.villageToken, c));
            discoveredVillages.forEach((v) => {
              if (!v?.villageToken || mergedMap.has(v.villageToken)) return;
              const roleFromMap = v.memberRoles?.[user.uid];
              const inferredRole: VillageRole =
                v.ownerId === user.uid
                  ? 'admin'
                  : roleFromMap === 'nanny' || roleFromMap === 'family' || roleFromMap === 'admin'
                    ? roleFromMap
                    : Array.isArray(v.familyUids) && v.familyUids.includes(user.uid)
                      ? 'family'
                      : 'nanny';
              mergedMap.set(v.villageToken, {
                villageToken: v.villageToken,
                villageOwnerId: v.ownerId,
                babyName: v.babyName || 'Baby',
                babyAge: v.babyAge,
                babyDob: v.babyDob,
                role: inferredRole,
                isOwnChild: v.ownerId === user.uid,
                addedAt: v.updatedAt || new Date().toISOString(),
                lastSyncedAt: v.updatedAt
              });
            });
            const mergedList = Array.from(mergedMap.values());
            if (mergedList.length !== localConns.length) {
              saveVillageConnections(mergedList);
              setVillageConnections(mergedList);
            }
          }).catch(() => {});
        } catch (err) {
          console.warn("Firestore user data fallback to local workspace:", err);
        } finally {
          setIsInitialLoadComplete(true);
        }
      } else {
        const storedAdmin = sessionStorage.getItem('ama_admin_token');
        if (storedAdmin && storedAdmin.startsWith('adm.')) {
          setShowOnboarding(false);
          setIsInitialLoadComplete(true);
          return;
        }
        setServerAdminStatus({ isSuperAdmin: false, isVerifiedFirebaseSuperAdmin: false });
        localStorage.removeItem('ama_onboarded');
        setCurrentUser(null);
        setShowOnboarding(false);
        setIsInitialLoadComplete(true);
        setActiveScreen((currentScreen) => {
          const publicScreens = ['landing', 'blog', 'blog-article', 'about', 'contact', 'user-guide', 'legal-terms', 'safety-guide', 'admin-studio'];
          if (currentScreen === 'feeding' && feedingTrackerTabRef.current === 'guide') {
            return currentScreen;
          }
          if (!publicScreens.includes(currentScreen)) {
            return 'landing';
          }
          return currentScreen;
        });
      }
    });
    return () => unsubscribe();
  }, []);

  // Real-time Cloud Sync Listener
  useEffect(() => {
    const isOnboarded = localStorage.getItem('ama_onboarded') === 'true';
    if (isSuperAdmin || !currentUser || !isInitialLoadComplete || !isOnline || !isOnboarded || showOnboarding) return;

    const userDocRef = doc(db, 'users', currentUser.uid);
    const unsubscribe = onSnapshot(
      userDocRef, 
      (docSnap) => {
        if (docSnap.exists()) {
          void (async () => {
            const rawCloudData = docSnap.data();
            const cloudData = await processCloudDataAsync(rawCloudData);
            if (cloudData?.decryptionError) return;
            const cloudTime = cloudData.updatedAt ? new Date(cloudData.updatedAt).getTime() : 0;

            setLastLocalUpdate(currentLocalTime => {
              if (cloudTime > currentLocalTime) {
                setIsSyncing(true);
                if (cloudData.parentName !== undefined) setParentName(cloudData.parentName);
                if (cloudData.parentDob !== undefined) setParentDob(cloudData.parentDob);
                if (rawCloudData?.villageIndex && typeof rawCloudData.villageIndex === 'object') {
                  const localConns = loadVillageConnections();
                  const mergedMap = new Map<string, VillageConnectionEntry>();
                  localConns.forEach((c) => mergedMap.set(c.villageToken, c));
                  Object.values(rawCloudData.villageIndex as Record<string, Partial<UserVillageIndexEntry>>).forEach((entry) => {
                    if (entry?.villageToken && isValidFirestoreDocId(entry.villageToken) && !mergedMap.has(entry.villageToken)) {
                      mergedMap.set(entry.villageToken, {
                        villageToken: entry.villageToken,
                        villageOwnerId: entry.villageOwnerId || (entry.isOwnChild ? currentUser.uid : ''),
                        babyName: entry.babyName || 'Baby',
                        role: entry.role || (entry.isOwnChild ? 'admin' : 'family'),
                        isOwnChild: Boolean(entry.isOwnChild || entry.role === 'admin'),
                        addedAt: entry.updatedAt || new Date().toISOString(),
                        lastSyncedAt: entry.updatedAt
                      });
                    }
                  });
                  if (Array.isArray(cloudData.villageConnections)) {
                    cloudData.villageConnections.forEach((c: VillageConnectionEntry) => {
                      if (c?.villageToken && !mergedMap.has(c.villageToken)) mergedMap.set(c.villageToken, c);
                    });
                  }
                  const mergedList = Array.from(mergedMap.values());
                  saveVillageConnections(mergedList);
                  setVillageConnections(mergedList);
                } else if (Array.isArray(cloudData.villageConnections) && cloudData.villageConnections.length > 0) {
                  const localConns = loadVillageConnections();
                  const mergedMap = new Map<string, VillageConnectionEntry>();
                  localConns.forEach((c) => mergedMap.set(c.villageToken, c));
                  cloudData.villageConnections.forEach((c: VillageConnectionEntry) => {
                    if (c?.villageToken && !mergedMap.has(c.villageToken)) mergedMap.set(c.villageToken, c);
                  });
                  const mergedList = Array.from(mergedMap.values());
                  saveVillageConnections(mergedList);
                  setVillageConnections(mergedList);
                }
                if (!isViewingRemoteVillage) {
                  if (cloudData.babyName !== undefined) setBabyName(cloudData.babyName);
                  if (Array.isArray(cloudData.allergenMatrix) && cloudData.allergenMatrix.length > 0) setAllergenMatrix(cloudData.allergenMatrix);
                  if (cloudData.weeklyPlan !== undefined) setWeeklyPlan(cloudData.weeklyPlan);
                  if (cloudData.groceryChecked !== undefined) setGroceryChecked(cloudData.groceryChecked);
                  if (cloudData.diaperLogs !== undefined) setDiaperLogs(cloudData.diaperLogs);
                  if (cloudData.notifications !== undefined) setNotifications(cloudData.notifications);
                  if (cloudData.growthLogs !== undefined) setGrowthLogs(cloudData.growthLogs);
                  if (cloudData.allTimePoints !== undefined) setAllTimePoints(cloudData.allTimePoints);
                  if (cloudData.dailyStreak !== undefined) setDailyStreak(cloudData.dailyStreak);
                  if (cloudData.lastQuestDate !== undefined) setLastQuestDate(cloudData.lastQuestDate);
                  if (cloudData.lastStreakDate !== undefined) setLastStreakDate(cloudData.lastStreakDate);
                  if (cloudData.activities !== undefined) setActivities(cloudData.activities);
                  if (cloudData.fluidMl !== undefined) setFluidMl(cloudData.fluidMl);
                  if (cloudData.fluidTarget !== undefined) setFluidTarget(cloudData.fluidTarget);
                  if (cloudData.loggedMeals !== undefined) setLoggedMeals(cloudData.loggedMeals);
                  if (cloudData.observationLogs !== undefined) setObservationLogs(cloudData.observationLogs);
                  if (cloudData.loggedMoods !== undefined) setLoggedMoods(cloudData.loggedMoods);
                  if (cloudData.personalRecipes !== undefined) setPersonalRecipes(cloudData.personalRecipes);
                  if (cloudData.scheduledMeals !== undefined) setScheduledMeals(cloudData.scheduledMeals);
                  if (cloudData.scheduledActivities !== undefined) setScheduledActivities(cloudData.scheduledActivities);
                  if (cloudData.scheduledMeds !== undefined) setScheduledMeds(cloudData.scheduledMeds);
                  if (cloudData.reminders !== undefined) setReminders(cloudData.reminders);
                  if (cloudData.vaccineSchedule !== undefined) setVaccineSchedule(sanitizeVaccineSchedule(cloudData.vaccineSchedule));
                  if (cloudData.userRole === 'admin' && !activeVillageToken) setUserRole('admin');
                  if (Array.isArray(cloudData.memories)) {
                    setMemories((prev) => mergeMemoryRecords(prev, cloudData.memories));
                  }
                }

                lastAppliedCloudTimeRef.current = cloudTime;
                setSafeStorageItem('lastLocalUpdate', sanitizeStorageText(cloudTime.toString(), 512));

                setTimeout(() => setIsSyncing(false), 500);
                return cloudTime;
              }
              return currentLocalTime;
            });
          })();
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
        } catch (loggedErr) {
          console.warn('Firestore real-time listener fallback:', loggedErr);
        }
      }
    );

    return () => unsubscribe();
  }, [isSuperAdmin, currentUser, isInitialLoadComplete, isOnline, showOnboarding, isViewingRemoteVillage]);

  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastAppliedCloudTimeRef = useRef<number>(0);
  const lastSyncedPayloadSigRef = useRef<string>('');

  // Auto Cloud Sync Effect with network state check, echo suppression, and conflict resolution
  // Guarded so viewing someone else's baby village or monitoring as Super Admin NEVER writes personal /users/{uid} child logs
  useEffect(() => {
    const isOnboarded = localStorage.getItem('ama_onboarded') === 'true';
    if (isSuperAdmin || !currentUser || !isInitialLoadComplete || !isOnline || !isOnboarded || showOnboarding || isViewingRemoteVillage) return;

    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);

    syncTimeoutRef.current = setTimeout(async () => {
      try {
        const statePayload = buildCloudStatePayload();
        const serializedPayload = JSON.stringify(statePayload);
        // Skip redundant reads/writes when nothing changed locally or when state only reflected an incoming snapshot
        if (serializedPayload === lastSyncedPayloadSigRef.current) {
          return;
        }
        if (lastLocalUpdate <= lastAppliedCloudTimeRef.current) {
          lastSyncedPayloadSigRef.current = serializedPayload;
          return;
        }

        const userDocRef = doc(db, 'users', currentUser.uid);
        let docSnap;
        try {
          docSnap = await getDoc(userDocRef);
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.GET, `users/${currentUser.uid}`);
          } catch (loggedErr) {
            console.warn('Firestore sync read fallback:', loggedErr);
          }
          return;
        }
        
        let proceedWithWrite = true;
        if (docSnap.exists()) {
          const rawCloudData = docSnap.data();
          const cloudData = await processCloudDataAsync(rawCloudData);
          const cloudTime = cloudData.updatedAt ? new Date(cloudData.updatedAt).getTime() : 0;
          const localTime = lastLocalUpdate;

          if (!cloudData.decryptionError && cloudTime > localTime) {
            // Cloud is newer: apply cloud state to resolve conflicts
            proceedWithWrite = false;
            lastAppliedCloudTimeRef.current = cloudTime;
            if (cloudData.babyName !== undefined) setBabyName(cloudData.babyName);
            if (cloudData.parentName !== undefined) setParentName(cloudData.parentName);
            if (cloudData.parentDob !== undefined) setParentDob(cloudData.parentDob);
            applyCloudWorkspacePayload(cloudData, activeVillageToken);

            setLastLocalUpdate(cloudTime);
            setSafeStorageItem('lastLocalUpdate', sanitizeStorageText(cloudTime.toString(), 512));
            addAuditLog('Database Sync Conflict Solved', 'Cloud data was newer. Merged cloud updates locally.', 'DATA_ACCESS');
          }
        }

        if (proceedWithWrite) {
          const encryptedPayload = await encryptStringAsync(serializedPayload);
          const { villageIndex, ownedVillageIds, joinedVillageIds } = buildUserVillageIndex(loadVillageConnections());
          try {
            await setDoc(userDocRef, {
              userId: currentUser.uid,
              encryptedPayload,
              villageIndex,
              ownedVillageIds,
              joinedVillageIds,
              updatedAt: new Date(lastLocalUpdate).toISOString()
            });
            lastSyncedPayloadSigRef.current = serializedPayload;
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
            } catch (loggedErr) {
              console.warn('Firestore sync write fallback:', loggedErr);
            }
          }
          addAuditLog('Database Auto-Sync', 'Local workspace backup synchronized to Firestore over HTTPS.', 'DATA_ACCESS');
        }
      } catch (err) {
        console.warn("Firestore auto-sync fallback to local:", err);
      } finally {
        setIsSyncing(false);
      }
    }, 1500);

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [
    currentUser,
    isInitialLoadComplete,
    isOnline,
    lastLocalUpdate,
    isPremium,
    babyName,
    parentName,
    parentDob,
    allergenMatrix,
    weeklyPlan,
    groceryChecked,
    diaperLogs,
    notifications,
    growthLogs,
    allTimePoints,
    dailyStreak,
    lastQuestDate,
    lastStreakDate,
    activities,
    fluidMl,
    fluidTarget,
    loggedMeals,
    observationLogs,
    loggedMoods,
    personalRecipes,
    scheduledMeals,
    scheduledActivities,
    scheduledMeds,
    reminders,
    vaccineSchedule,
    feedingLogs,
    sleepLogs,
    hygieneLog,
    sunlightToday,
    teethingMap,
    checkedMilestones,
    questTimeToday,
    questLogs,
    readingLogs,
    showOnboarding
  ]);

  const lastHubIndexSigRef = useRef<string>('');
  useEffect(() => {
    const isOnboarded = localStorage.getItem('ama_onboarded') === 'true';
    if (isSuperAdmin || !currentUser || !isInitialLoadComplete || !isOnline || !isOnboarded || showOnboarding) return;
    const { villageIndex, ownedVillageIds, joinedVillageIds } = buildUserVillageIndex(villageConnections);
    const sig = JSON.stringify({ ownedVillageIds, joinedVillageIds, keys: Object.keys(villageIndex).sort((a, b) => a.localeCompare(b)) });
    if (sig === lastHubIndexSigRef.current) return;
    lastHubIndexSigRef.current = sig;

    const userDocRef = doc(db, 'users', currentUser.uid);
    const nowIso = new Date().toISOString();
    updateDoc(userDocRef, {
      userId: currentUser.uid,
      villageIndex,
      ownedVillageIds,
      joinedVillageIds,
      updatedAt: nowIso
    }).catch(async () => {
      try {
        const existingSnap = await getDoc(userDocRef).catch(() => null);
        if (existingSnap?.exists() && typeof existingSnap.data()?.encryptedPayload === 'string') {
          await setDoc(
            userDocRef,
            {
              userId: currentUser.uid,
              encryptedPayload: existingSnap.data()?.encryptedPayload,
              villageIndex,
              ownedVillageIds,
              joinedVillageIds,
              updatedAt: nowIso
            },
            { merge: true }
          );
          return;
        }
        const minimalPayload = await encryptStringAsync(
          JSON.stringify({ parentName, parentDob, userRole, villageConnections })
        );
        await setDoc(
          userDocRef,
          {
            userId: currentUser.uid,
            encryptedPayload: minimalPayload,
            villageIndex,
            ownedVillageIds,
            joinedVillageIds,
            updatedAt: nowIso
          },
          { merge: true }
        );
      } catch (err) {
        console.warn('Hub villageIndex sync skipped:', err);
      }
    });
  }, [isSuperAdmin, currentUser, isInitialLoadComplete, isOnline, showOnboarding, villageConnections]);

  const connectedSessionKeyRef = useRef<string>('');
  const isApplyingRemoteVillageRef = useRef<boolean>(false);
  const remoteVillageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushedLogSignaturesRef = useRef<Map<string, string>>(new Map());
  const lastSharedBundleHashRef = useRef<string>('');
  const lastFamilyDiaryHashRef = useRef<string>('');
  const lastHubHashRef = useRef<string>('');
  const lastPropagatedPermKeyRef = useRef<string>('');
  const villagePushTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markApplyingRemoteVillage = () => {
    isApplyingRemoteVillageRef.current = true;
    if (remoteVillageTimerRef.current) clearTimeout(remoteVillageTimerRef.current);
    remoteVillageTimerRef.current = setTimeout(() => {
      isApplyingRemoteVillageRef.current = false;
    }, 900);
  };

  useEffect(() => {
    const isOnboarded = localStorage.getItem('ama_onboarded') === 'true';
    if (isSuperAdmin || !isOnboarded || showOnboarding) return;

    const pendingInvite = parseVillageInviteFromUrl();
    const isVillageMemberAccount = localStorage.getItem('ama_onboarding_account_type') === 'village_member';
    const pendingRoleRaw = localStorage.getItem('ama_pending_village_role');
    const requestedRole: VillageRole | null =
      pendingInvite.role ||
      (pendingRoleRaw === 'admin' || pendingRoleRaw === 'family' || pendingRoleRaw === 'nanny'
        ? pendingRoleRaw
        : null);

    const shouldAutoProvisionHub =
      Boolean(currentUser) &&
      !isVillageMemberAccount &&
      userRole === 'admin' &&
      requestedRole !== 'family' &&
      requestedRole !== 'nanny';

    const resolvedToken =
      pendingInvite.villageToken ||
      activeVillageToken ||
      getStoredVillageToken() ||
      (shouldAutoProvisionHub && currentUser ? ensureVillageToken(babyName, currentUser.uid) : '');

    if (!resolvedToken) return;
    if (resolvedToken !== activeVillageToken) {
      setActiveVillageToken(resolvedToken);
    }

    if (!currentUser) {
      return;
    }

    if (!isInitialLoadComplete || !isOnline) return;

    const sessionKey = `${currentUser.uid}:${resolvedToken}`;
    if (connectedSessionKeyRef.current === sessionKey) return;
    connectedSessionKeyRef.current = sessionKey;
    setVerifiedVillageKey('');

    void (async () => {
      const allowCreate =
        !pendingInvite.villageToken &&
        !isVillageMemberAccount &&
        requestedRole !== 'family' &&
        requestedRole !== 'nanny' &&
        userRole === 'admin';

      const activeConnOwner = villageConnections.find((c) => c.villageToken === resolvedToken)?.villageOwnerId || '';
      const storedOwnerFallback = localStorage.getItem('ama_village_owner_id') || '';
      const resolvedOwnerId =
        pendingInvite.ownerId ||
        activeConnOwner ||
        (resolvedToken === activeVillageToken ? villageOwnerId : '') ||
        storedOwnerFallback ||
        (allowCreate ? currentUser.uid : '');

      let village: Awaited<ReturnType<typeof ensureVillageConnection>>['village'] = null;
      let member: Awaited<ReturnType<typeof ensureVillageConnection>>['member'] = null;
      let notFound: boolean | undefined = false;
      try {
        const res = await ensureVillageConnection({
          villageToken: resolvedToken,
          villageOwnerId: resolvedOwnerId || undefined,
          user: currentUser,
          displayName: parentName || currentUser.displayName || 'Caregiver',
          requestedRole,
          allowCreateIfMissing: allowCreate,
          babyName,
          babyDob,
          babyAge,
          fluidTarget
        });
        village = res.village;
        member = res.member;
        notFound = res.notFound;
      } catch (err) {
        console.warn('Village sync paused until Firestore permissions/connection succeed:', err);
        connectedSessionKeyRef.current = '';
        setVerifiedVillageKey('');
        return;
      }

      if (notFound) {
        // Fallback to server snapshot if parent hasn't synced Firestore hub yet
        let restoredFromServer = false;
        try {
          const ownerQuery = resolvedOwnerId ? `?owner=${encodeURIComponent(resolvedOwnerId)}` : '';
          const res = await apiFetch(`/api/sync/restore/${encodeURIComponent(resolvedToken)}${ownerQuery}`);
          if (res.ok) {
            const result = await res.json();
            if (result?.data) {
              restoredFromServer = true;
              markApplyingRemoteVillage();
              if (typeof result.data.villageOwnerId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(result.data.villageOwnerId)) {
                setVillageOwnerId(result.data.villageOwnerId);
                setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(result.data.villageOwnerId));
              }
              if (result.data.babyName) setBabyName(result.data.babyName);
              if (result.data.babyDob) setBabyDob(result.data.babyDob);
              if (result.data.babyAge) setBabyAge(result.data.babyAge);
              if (Array.isArray(result.data.sleepLogs)) setSleepLogs(result.data.sleepLogs);
              if (Array.isArray(result.data.feedingLogs)) setFeedingLogs(result.data.feedingLogs);
              if (Array.isArray(result.data.diaperLogs)) setDiaperLogs(result.data.diaperLogs);
              if (Array.isArray(result.data.growthLogs)) setGrowthLogs(result.data.growthLogs);
              showAppToast(`Loaded ${result.data.babyName || 'Baby'}'s Village snapshot. Ask the parent to stay signed in for live updates.`, 'success');
            }
          }
        } catch (err) {
          console.warn('Village server backup restore failed:', err);
        }

        if (!restoredFromServer) {
          connectedSessionKeyRef.current = '';
          clearStoredVillageConnection();
          setActiveVillageToken('');
          setVillageOwnerId('');
          try {
            localStorage.removeItem('ama_pending_village_role');
          } catch (err) {
            console.warn('Failed clearing pending village role:', err);
          }
          showAppToast('Village hub not found. Ask the Primary Parent to copy a fresh Village Invite Link from Settings.', 'error');
        }
        return;
      }

      try {
        localStorage.removeItem('ama_pending_village_role');
      } catch (err) {
        console.warn('Failed clearing pending village role:', err);
      }

      if (village?.ownerId) {
        setVillageOwnerId(village.ownerId);
        setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(village.ownerId));

        if (village.ownerId !== currentUser.uid) {
          markApplyingRemoteVillage();
          setSafeStorageItem('ama_onboarding_account_type', 'village_member');
          if (village.babyName) {
            setBabyName(village.babyName);
            setSafeStorageItem('babyName', sanitizeStorageText(village.babyName, 512));
          }
          if (village.babyDob) {
            setBabyDob(village.babyDob);
            setSafeStorageItem('babyDob', sanitizeStorageDate(village.babyDob));
          }
          if (village.babyAge) {
            setBabyAge(village.babyAge);
            setSafeStorageItem('babyAge', sanitizeStorageText(village.babyAge, 512));
          }
          if (typeof village.fluidTarget === 'number') setFluidTarget(village.fluidTarget);
          if (Array.isArray(village.babyProfiles) && village.babyProfiles.length > 0) {
            setBabyProfiles(village.babyProfiles);
            setSafeJsonStorageItem('ama_baby_profiles', village.babyProfiles);
          }
          if (village.activeBabyId) {
            setActiveBabyId(village.activeBabyId);
            setSafeStorageItem('ama_active_baby_id', sanitizeStorageToken(village.activeBabyId));
          }
          if (Array.isArray(village.allergenMatrix) && village.allergenMatrix.length > 0) {
            setAllergenMatrix(village.allergenMatrix);
          }
          if (Array.isArray(village.vaccineSchedule) && village.vaccineSchedule.length > 0) {
            setVaccineSchedule(sanitizeVaccineSchedule(village.vaccineSchedule));
          }
          if (village.encryptedPayload) {
            try {
              const keyRes = await apiFetch(`/api/crypto/village-key/${encodeURIComponent(resolvedToken)}`).catch(() => null);
              if (keyRes?.ok) {
                const keyJson = await keyRes.json().catch(() => null);
                if (!keyJson?.isZeroKnowledgeWrapped && typeof keyJson?.key === 'string') {
                  setVillageEncryptionKey(resolvedToken, keyJson.key);
                }
              }
              const dec = JSON.parse(await decryptStringAsync(village.encryptedPayload, { villageToken: resolvedToken }));
              if (Array.isArray(dec.sleepLogs)) {
                setSleepLogs((prev) => mergeLogArraysByIdentity(prev, dec.sleepLogs.map((p: any, i: number) => ({ docId: p.id || `vs_${i}`, payload: p }))));
              }
              if (Array.isArray(dec.feedingLogs)) {
                setFeedingLogs((prev) => mergeLogArraysByIdentity(prev, dec.feedingLogs.map((p: any, i: number) => ({ docId: p.id || `vf_${i}`, payload: p }))));
              }
              if (Array.isArray(dec.diaperLogs)) {
                setDiaperLogs((prev) => mergeLogArraysByIdentity(prev, dec.diaperLogs.map((p: any, i: number) => ({ docId: p.id || `vd_${i}`, payload: p }))));
              }
              if (Array.isArray(dec.growthLogs)) {
                setGrowthLogs((prev) => mergeLogArraysByIdentity(prev, dec.growthLogs.map((p: any, i: number) => ({ docId: p.id || `vg_${i}`, payload: p }))));
              }
            } catch (err) {
              console.warn('Village encrypted payload hydration warning:', err);
            }
          }
          try {
            const sharedSnap = await getDoc(doc(db, 'villages', resolvedToken, 'shared_logs', 'latest'));
            if (sharedSnap.exists()) {
              const bundle = sharedSnap.data()?.payload || {};
              if (Array.isArray(bundle.loggedMeals)) setLoggedMeals((prev) => mergeLogArraysByIdentity(prev, bundle.loggedMeals.map((p: any, i: number) => ({ docId: p.id || `slm_${i}`, payload: p }))));
              if (Array.isArray(bundle.feedingLogs)) setFeedingLogs((prev) => mergeLogArraysByIdentity(prev, bundle.feedingLogs.map((p: any, i: number) => ({ docId: p.id || `slf_${i}`, payload: p }))));
              if (Array.isArray(bundle.sleepLogs)) setSleepLogs((prev) => mergeLogArraysByIdentity(prev, bundle.sleepLogs.map((p: any, i: number) => ({ docId: p.id || `sls_${i}`, payload: p }))));
              if (Array.isArray(bundle.diaperLogs)) setDiaperLogs((prev) => mergeLogArraysByIdentity(prev, bundle.diaperLogs.map((p: any, i: number) => ({ docId: p.id || `sld_${i}`, payload: p }))));
              if (Array.isArray(bundle.growthLogs)) setGrowthLogs((prev) => mergeLogArraysByIdentity(prev, bundle.growthLogs.map((p: any, i: number) => ({ docId: p.id || `slg_${i}`, payload: p }))));
              if (Array.isArray(bundle.loggedMoods)) setLoggedMoods((prev) => mergeLogArraysByIdentity(prev, bundle.loggedMoods.map((p: any, i: number) => ({ docId: p.id || `slmo_${i}`, payload: p }))));
            }
          } catch (err) {
            console.warn('Village shared_logs catch-up warning:', err);
          }
          showAppToast(`Connected live to ${village.babyName || 'Baby'}'s Care Village!`, 'success');
        }
      }

      if (member) {
        if (member.status === 'revoked') {
          showAppToast('Your access to this Village Care Hub has been revoked by the Primary Parent.', 'error');
          const nextConns = removeVillageConnectionEntry(resolvedToken);
          setVillageConnections(nextConns);
          clearStoredVillageConnection();
          setActiveVillageToken('');
          setVillageOwnerId('');
          setVillageMembers([]);
          return;
        }
        setUserRole(member.accessType);
        setSafeStorageItem('userRole', sanitizeStorageText(member.accessType, 512));
        if (member.accessType === 'nanny') {
          setObservationLogs((prev) => prev.filter((o) => o?.type !== 'diary' || o?.isPublic || o?.authorRole === 'nanny'));
        }
      }

      if (village?.ownerId && (!member || member.status !== 'revoked')) {
        setVerifiedVillageKey(sessionKey);
      } else {
        setVerifiedVillageKey('');
      }

      if (village?.ownerId) {
        const updatedList = upsertVillageConnectionEntry({
          villageToken: resolvedToken,
          villageOwnerId: village.ownerId,
          babyName: village.babyName || babyName || 'Baby',
          babyDob: village.babyDob || babyDob,
          babyAge: village.babyAge || babyAge,
          role: member?.accessType || userRole,
          isOwnChild: village.ownerId === currentUser.uid,
          addedAt: new Date().toISOString(),
          lastSyncedAt: new Date().toISOString()
        });
        setVillageConnections(updatedList);
        clearVillageInviteFromUrl();
      }
    })();
  }, [isSuperAdmin, currentUser, isInitialLoadComplete, isOnline, showOnboarding, activeVillageToken, userRole]);

  // Real-time Firestore subscriptions for Hub metadata, Member roles, Granular baby logs, and Shielded Family Diary
  useEffect(() => {
    const isOnboarded = localStorage.getItem('ama_onboarded') === 'true';
    const expectedKey = currentUser && activeVillageToken ? `${currentUser.uid}:${activeVillageToken}` : '';
    if (
      isSuperAdmin ||
      !currentUser ||
      !activeVillageToken ||
      !villageOwnerId ||
      !expectedKey ||
      verifiedVillageKey !== expectedKey ||
      !isOnline ||
      !isOnboarded ||
      showOnboarding
    ) {
      return;
    }

    const unsubscribe = subscribeToVillageRealtime({
      villageToken: activeVillageToken,
      userId: currentUser.uid,
      villageOwnerId,
      role: userRole,
      onHubUpdate: (hub) => {
        if (hub.updatedBy === currentUser.uid) return;
        markApplyingRemoteVillage();
        if (hub.babyName) setBabyName(hub.babyName);
        if (hub.babyDob) setBabyDob(hub.babyDob);
        if (hub.babyAge) setBabyAge(hub.babyAge);
        if (typeof hub.fluidTarget === 'number') setFluidTarget(hub.fluidTarget);
        if (Array.isArray(hub.babyProfiles) && hub.babyProfiles.length > 0) {
          setBabyProfiles(hub.babyProfiles);
          setSafeJsonStorageItem('ama_baby_profiles', hub.babyProfiles);
        }
        if (hub.activeBabyId) {
          setActiveBabyId(hub.activeBabyId);
          setSafeStorageItem('ama_active_baby_id', sanitizeStorageToken(hub.activeBabyId));
        }
        if (Array.isArray(hub.allergenMatrix) && hub.allergenMatrix.length > 0) setAllergenMatrix(hub.allergenMatrix);
        if (Array.isArray(hub.vaccineSchedule) && hub.vaccineSchedule.length > 0) {
          setVaccineSchedule(sanitizeVaccineSchedule(hub.vaccineSchedule));
        }
      },
      onSelfMemberUpdate: (member) => {
        if (member.status === 'revoked') {
          showAppToast('Your access to this Village Care Hub was revoked by the Primary Parent.', 'error');
          clearStoredVillageConnection();
          setActiveVillageToken('');
          setVillageOwnerId('');
          setVillageMembers([]);
          return;
        }
        if (member.accessType !== userRole) {
          setUserRole(member.accessType);
          let roleLabel = 'Caregiver / Nanny';
          if (member.accessType === 'admin') {
            roleLabel = 'Parent (Admin)';
          } else if (member.accessType === 'family') {
            roleLabel = 'Family Circle';
          }
          showAppToast(`Your Village access was updated to ${roleLabel}.`, 'success');
          if (member.accessType === 'nanny') {
            markApplyingRemoteVillage();
            setObservationLogs((prev) =>
              prev.filter((o) => o?.type !== 'diary' || o?.isPublic || o?.authorRole === 'nanny')
            );
          }
        }
      },
      onMembersListUpdate: (members) => {
        setVillageMembers(members);
        const familyUids = Array.from(
          new Set([
            villageOwnerId,
            ...members.filter((m) => m.status === 'active' && m.accessType !== 'nanny').map((m) => m.uid)
          ])
        ).slice(0, 25);
        try {
          setSafeJsonStorageItem('ama_village_family_uids', familyUids);
        } catch (err) {
          console.warn('Failed storing village family UIDs:', err);
        }

        if (currentUser.uid === villageOwnerId) {
          const permKey = [...members
            .map((m) => `${m.uid}:${m.accessType}:${m.status}`)]
            .sort((a, b) => a.localeCompare(b))
            .join('|');
          if (permKey && permKey !== lastPropagatedPermKeyRef.current) {
            lastPropagatedPermKeyRef.current = permKey;
            propagateVillagePermissions({
              villageToken: activeVillageToken,
              villageOwnerId,
              members
            }).catch(() => {});
          }
        }
      },
      onSharedSnapshotUpdate: (bundle, updatedBy) => {
        if (updatedBy === currentUser.uid) return;
        markApplyingRemoteVillage();
        if (Array.isArray(bundle.loggedMeals)) {
          const incoming = bundle.loggedMeals;
          setLoggedMeals((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `sm_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.feedingLogs)) {
          const incoming = bundle.feedingLogs;
          setFeedingLogs((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `sf_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.sleepLogs)) {
          const incoming = bundle.sleepLogs;
          setSleepLogs((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `ss_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.diaperLogs)) {
          const incoming = bundle.diaperLogs;
          setDiaperLogs((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `sd_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.growthLogs)) {
          const incoming = bundle.growthLogs;
          setGrowthLogs((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `sg_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.loggedMoods)) {
          const incoming = bundle.loggedMoods;
          setLoggedMoods((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `smo_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.publicObservations)) {
          const rawObs = bundle.publicObservations;
          setObservationLogs((prev) => {
            const incoming = rawObs.map((p, i) => ({ docId: p.id || `so_${i}`, payload: p }));
            const merged = mergeLogArraysByIdentity(prev, incoming);
            return userRole === 'nanny'
              ? merged.filter((o) => o?.type !== 'diary' || o?.isPublic || o?.authorRole === 'nanny')
              : merged;
          });
        }
        if (Array.isArray(bundle.activities) && bundle.activities.length > 0) setActivities(bundle.activities);
        if (typeof bundle.fluidMl === 'number') setFluidMl(bundle.fluidMl);
        if (bundle.hygieneLog && typeof bundle.hygieneLog === 'object') setHygieneLog(bundle.hygieneLog);
        if (typeof bundle.sunlightToday === 'number') setSunlightToday(bundle.sunlightToday);
        if (bundle.teethingMap && typeof bundle.teethingMap === 'object') setTeethingMap(bundle.teethingMap);
        if (Array.isArray(bundle.checkedMilestones)) {
          const incomingMilestones = bundle.checkedMilestones;
          setCheckedMilestones((prev) => Array.from(new Set([...prev, ...incomingMilestones])));
        }
        if (typeof bundle.questTimeToday === 'number') setQuestTimeToday(bundle.questTimeToday);
        if (Array.isArray(bundle.questLogs)) {
          const incoming = bundle.questLogs;
          setQuestLogs((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `sq_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.readingLogs)) {
          const incoming = bundle.readingLogs;
          setReadingLogs((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `sr_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.scheduledMeals)) {
          const incoming = bundle.scheduledMeals;
          setScheduledMeals((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `ssm_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.scheduledActivities)) {
          const incoming = bundle.scheduledActivities;
          setScheduledActivities((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `ssa_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.scheduledMeds)) {
          const incoming = bundle.scheduledMeds;
          setScheduledMeds((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `ssmed_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.reminders)) {
          const incoming = bundle.reminders;
          setReminders((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `srem_${i}`, payload: p }))));
        }
        if (Array.isArray(bundle.memories)) {
          const incoming = bundle.memories;
          setMemories((prev) => mergeMemoryRecords(prev, incoming));
        }
        if (Array.isArray(bundle.personalRecipes)) {
          const incoming = bundle.personalRecipes;
          setPersonalRecipes((prev) => mergeLogArraysByIdentity(prev, incoming.map((p, i) => ({ docId: p.id || `srec_${i}`, payload: p }))));
        }
        if (bundle.weeklyPlan && Object.keys(bundle.weeklyPlan).length > 0) setWeeklyPlan(bundle.weeklyPlan);
        if (Array.isArray(bundle.groceryChecked)) setGroceryChecked(bundle.groceryChecked);
      },
      onLogsUpdate: (docs) => {
        if (!docs.length) return;
        markApplyingRemoteVillage();

        const byType = (type: string) =>
          docs.filter((d) => d.logType === type).map((d) => ({ docId: d.id, payload: d.payload }));

        const meals = byType('meal');
        if (meals.length) setLoggedMeals((prev) => mergeLogArraysByIdentity(prev, meals));

        const milkFeeds = byType('milk_feed');
        if (milkFeeds.length) setFeedingLogs((prev) => mergeLogArraysByIdentity(prev, milkFeeds));

        const sleeps = byType('sleep');
        if (sleeps.length) setSleepLogs((prev) => mergeLogArraysByIdentity(prev, sleeps));

        const diapers = byType('diaper');
        if (diapers.length) setDiaperLogs((prev) => mergeLogArraysByIdentity(prev, diapers));

        const growths = byType('growth');
        if (growths.length) setGrowthLogs((prev) => mergeLogArraysByIdentity(prev, growths));

        const moods = byType('mood');
        if (moods.length) setLoggedMoods((prev) => mergeLogArraysByIdentity(prev, moods));

        const obs = byType('observation');
        if (obs.length) {
          setObservationLogs((prev) => {
            const merged = mergeLogArraysByIdentity(prev, obs);
            return userRole === 'nanny'
              ? merged.filter((o) => o?.type !== 'diary' || o?.isPublic || o?.authorRole === 'nanny')
              : merged;
          });
        }

        const quests = byType('quest');
        if (quests.length) setQuestLogs((prev) => mergeLogArraysByIdentity(prev, quests));

        const readings = byType('reading');
        if (readings.length) setReadingLogs((prev) => mergeLogArraysByIdentity(prev, readings));

        const rems = byType('reminder');
        if (rems.length) setReminders((prev) => mergeLogArraysByIdentity(prev, rems));

        const mems = byType('memory');
        if (mems.length) {
          setMemories((prev) => mergeMemoryRecords(prev, mems.map((m) => ({ ...m.payload, id: m.payload?.id || m.docId }))));
        }

        const recs = byType('recipe');
        if (recs.length) setPersonalRecipes((prev) => mergeLogArraysByIdentity(prev, recs));

        const scheds = byType('schedule');
        if (scheds.length) {
          const schedMeals = scheds.filter((s) => s.payload?._schedKind === 'meal').map((s) => ({ ...s, payload: { ...s.payload } }));
          const schedActs = scheds.filter((s) => s.payload?._schedKind === 'activity').map((s) => ({ ...s, payload: { ...s.payload } }));
          const schedMeds = scheds.filter((s) => s.payload?._schedKind === 'med').map((s) => ({ ...s, payload: { ...s.payload } }));
          if (schedMeals.length) setScheduledMeals((prev) => mergeLogArraysByIdentity(prev, schedMeals));
          if (schedActs.length) setScheduledActivities((prev) => mergeLogArraysByIdentity(prev, schedActs));
          if (schedMeds.length) setScheduledMeds((prev) => mergeLogArraysByIdentity(prev, schedMeds));
        }

        const latestRemoteDoc = (type: string) =>
          [...docs.filter((d) => d.logType === type && d.authorId !== currentUser.uid)]
            .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())[0];

        const hyg = latestRemoteDoc('hygiene');
        if (hyg?.payload && typeof hyg.payload.log === 'object') setHygieneLog((prev) => ({ ...prev, ...hyg.payload.log }));

        const sun = latestRemoteDoc('sunlight');
        if (sun?.payload && typeof sun.payload.minutes === 'number') setSunlightToday(sun.payload.minutes);

        const hyd = latestRemoteDoc('hydration');
        if (hyd?.payload && typeof hyd.payload.fluidMl === 'number') setFluidMl(hyd.payload.fluidMl);

        const teeth = latestRemoteDoc('teething');
        if (teeth?.payload && typeof teeth.payload.map === 'object') setTeethingMap((prev) => ({ ...prev, ...teeth.payload.map }));
      },
      onFamilyDiarySnapshotUpdate: (entries, updatedBy) => {
        if (userRole === 'nanny' || updatedBy === currentUser.uid) return;
        markApplyingRemoteVillage();
        setObservationLogs((prev) =>
          mergeLogArraysByIdentity(prev, entries.map((p, i) => ({ docId: p.id || `fd_${i}`, payload: p })))
        );
      },
      onFamilyDiaryDocsUpdate: (entries) => {
        if (userRole === 'nanny' || !entries.length) return;
        markApplyingRemoteVillage();
        setObservationLogs((prev) =>
          mergeLogArraysByIdentity(prev, entries.map((d) => ({ docId: d.id, payload: d.payload })))
        );
      }
    });

    return () => {
      unsubscribe();
    };
  }, [isSuperAdmin, currentUser, activeVillageToken, villageOwnerId, verifiedVillageKey, userRole, isOnline, showOnboarding]);

  // Debounced Village Push: syncs local baby logs, milestones, schedules & family diary to Firestore
  useEffect(() => {
    const isOnboarded = localStorage.getItem('ama_onboarded') === 'true';
    const expectedKey = currentUser && activeVillageToken ? `${currentUser.uid}:${activeVillageToken}` : '';
    if (
      isSuperAdmin ||
      !currentUser ||
      !activeVillageToken ||
      !villageOwnerId ||
      !expectedKey ||
      verifiedVillageKey !== expectedKey ||
      !isInitialLoadComplete ||
      !isOnline ||
      !isOnboarded ||
      showOnboarding ||
      isApplyingRemoteVillageRef.current
    ) {
      return;
    }

    if (villagePushTimeoutRef.current) clearTimeout(villagePushTimeoutRef.current);

    villagePushTimeoutRef.current = setTimeout(async () => {
      if (isApplyingRemoteVillageRef.current) return;

      const viewerUids = Array.from(
        new Set([
          villageOwnerId,
          currentUser.uid,
          ...villageMembers.filter((m) => m.status === 'active').map((m) => m.uid)
        ])
      ).slice(0, 25);

      const familyUids = Array.from(
        new Set([
          villageOwnerId,
          ...(userRole !== 'nanny' ? [currentUser.uid] : []),
          ...villageMembers.filter((m) => m.status === 'active' && m.accessType !== 'nanny').map((m) => m.uid)
        ])
      ).slice(0, 25);

      const authorName = (parentName || currentUser.displayName || 'Caregiver').slice(0, 80);

      const pushChangedArrayItems = async (
        logType: Parameters<typeof upsertVillageBabyLog>[0]['logType'],
        items: any[],
        extraFields?: Record<string, any>
      ) => {
        if (userRole === 'nanny' && (logType === 'growth' || logType === 'milestone' || logType === 'vaccine')) {
          return;
        }
        const recent = (items || []).slice(0, 35);
        for (let i = 0; i < recent.length; i++) {
          const item = recent[i];
          if (!item) continue;
          const docId = getStableLogId(logType, item, i);
          const payload = extraFields ? { ...item, ...extraFields } : item;
          const sig = JSON.stringify(payload);
          if (pushedLogSignaturesRef.current.get(docId) === sig) continue;
          pushedLogSignaturesRef.current.set(docId, sig);
          try {
            await upsertVillageBabyLog({
              villageToken: activeVillageToken,
              villageOwnerId,
              userId: currentUser.uid,
              authorName,
              authorRole: userRole,
              logType,
              logId: docId,
              date: item.date || item.exactTime || new Date().toISOString(),
              timestamp: item.timestamp || item.time || new Date().toISOString(),
              viewerUids,
              payload,
              babyId: activeBabyId
            });
          } catch (err) {
            console.warn('Village log push warning:', err);
          }
        }
      };

      const publicObservations = (observationLogs || []).filter(
        (o) => o?.type !== 'diary' || o?.isPublic || o?.authorRole === 'nanny'
      );
      const privateDiaryEntries = (observationLogs || []).filter(
        (o) => o?.type === 'diary' && !o?.isPublic && o?.authorRole !== 'nanny'
      );

      await Promise.all([
        pushChangedArrayItems('meal', loggedMeals),
        pushChangedArrayItems('milk_feed', feedingLogs),
        pushChangedArrayItems('sleep', sleepLogs),
        pushChangedArrayItems('diaper', diaperLogs),
        pushChangedArrayItems('growth', growthLogs),
        pushChangedArrayItems('mood', loggedMoods),
        pushChangedArrayItems('observation', publicObservations),
        pushChangedArrayItems('quest', questLogs),
        pushChangedArrayItems('reading', readingLogs),
        pushChangedArrayItems('reminder', reminders),
        pushChangedArrayItems('memory', memories.slice(0, 50)),
        pushChangedArrayItems('recipe', personalRecipes.slice(0, 20)),
        pushChangedArrayItems('schedule', scheduledMeals, { _schedKind: 'meal' }),
        pushChangedArrayItems('schedule', scheduledActivities, { _schedKind: 'activity' }),
        pushChangedArrayItems('schedule', scheduledMeds, { _schedKind: 'med' })
      ]);

      const pushSingleton = async (logType: 'hydration' | 'hygiene' | 'sunlight' | 'teething', docId: string, payload: Record<string, any>) => {
        const sig = JSON.stringify(payload);
        if (pushedLogSignaturesRef.current.get(docId) === sig) return;
        pushedLogSignaturesRef.current.set(docId, sig);
        try {
          await upsertVillageBabyLog({
            villageToken: activeVillageToken,
            villageOwnerId,
            userId: currentUser.uid,
            authorName,
            authorRole: userRole,
            logType,
            logId: docId,
            date: new Date().toISOString(),
            timestamp: new Date().toISOString(),
            viewerUids,
            payload,
            babyId: activeBabyId
          });
        } catch (err) {
          console.warn('Village singleton push warning:', err);
        }
      };

      await Promise.all([
        pushSingleton('hydration', `${logIdPrefix(activeVillageToken)}_hydration`, { fluidMl, fluidTarget }),
        pushSingleton('hygiene', `${logIdPrefix(activeVillageToken)}_hygiene`, { log: hygieneLog }),
        pushSingleton('sunlight', `${logIdPrefix(activeVillageToken)}_sunlight`, { minutes: sunlightToday }),
        pushSingleton('teething', `${logIdPrefix(activeVillageToken)}_teething`, { map: teethingMap })
      ]);

      if (userRole !== 'nanny') {
        for (let i = 0; i < Math.min(privateDiaryEntries.length, 35); i++) {
          const entry = privateDiaryEntries[i];
          const entryId = getStableLogId('observation', entry, i);
          const sig = `fd:${JSON.stringify(entry)}`;
          if (pushedLogSignaturesRef.current.get(entryId) === sig) continue;
          pushedLogSignaturesRef.current.set(entryId, sig);
          try {
            await upsertVillageFamilyDiaryEntry({
              villageToken: activeVillageToken,
              villageOwnerId,
              userId: currentUser.uid,
              authorName,
              authorRole: userRole,
              entryId,
              date: entry.date,
              timestamp: entry.timestamp || new Date().toISOString(),
              familyUids,
              payload: entry
            });
          } catch (err) {
            console.warn('Family diary push warning:', err);
          }
        }

        const sharedBundle = {
          loggedMeals,
          feedingLogs,
          sleepLogs,
          diaperLogs,
          growthLogs,
          loggedMoods,
          publicObservations,
          activities,
          fluidMl,
          hygieneLog,
          sunlightToday,
          teethingMap,
          checkedMilestones,
          questTimeToday,
          questLogs,
          readingLogs,
          scheduledMeals,
          scheduledActivities,
          scheduledMeds,
          reminders,
          memories,
          personalRecipes,
          weeklyPlan,
          groceryChecked
        };
        const sharedHash = JSON.stringify(sharedBundle);
        if (sharedHash !== lastSharedBundleHashRef.current) {
          lastSharedBundleHashRef.current = sharedHash;
          await pushSharedLogsSnapshot({
            villageToken: activeVillageToken,
            villageOwnerId,
            userId: currentUser.uid,
            role: userRole,
            payload: sharedBundle
          }).catch(() => {});
        }

        const familyDiaryHash = JSON.stringify(privateDiaryEntries);
        if (familyDiaryHash !== lastFamilyDiaryHashRef.current) {
          lastFamilyDiaryHashRef.current = familyDiaryHash;
          await pushFamilyDiarySnapshot({
            villageToken: activeVillageToken,
            villageOwnerId,
            userId: currentUser.uid,
            role: userRole,
            privateDiaryEntries
          }).catch(() => {});
        }

        if (userRole === 'admin' && villageOwnerId === currentUser.uid) {
          const hubUpdates = {
            babyName,
            babyDob,
            babyAge,
            activeBabyId,
            babyProfiles,
            fluidTarget,
            allergenMatrix,
            vaccineSchedule
          };
          const hubHash = JSON.stringify(hubUpdates);
          if (hubHash !== lastHubHashRef.current) {
            lastHubHashRef.current = hubHash;
            await updateVillageHubMetadata({
              villageToken: activeVillageToken,
              villageOwnerId,
              userId: currentUser.uid,
              role: userRole,
              updates: hubUpdates
            }).catch(() => {});
          }
        }
      }
    }, 1200);

    return () => {
      if (villagePushTimeoutRef.current) clearTimeout(villagePushTimeoutRef.current);
    };
  }, [
    currentUser,
    activeVillageToken,
    villageOwnerId,
    villageMembers,
    userRole,
    parentName,
    babyName,
    babyDob,
    babyAge,
    activeBabyId,
    babyProfiles,
    fluidTarget,
    allergenMatrix,
    vaccineSchedule,
    loggedMeals,
    feedingLogs,
    sleepLogs,
    diaperLogs,
    growthLogs,
    loggedMoods,
    observationLogs,
    activities,
    fluidMl,
    hygieneLog,
    sunlightToday,
    teethingMap,
    checkedMilestones,
    questTimeToday,
    questLogs,
    readingLogs,
    scheduledMeals,
    scheduledActivities,
    scheduledMeds,
    reminders,
    memories,
    personalRecipes,
    weeklyPlan,
    groceryChecked,
    isInitialLoadComplete,
    verifiedVillageKey,
    isOnline,
    isSuperAdmin,
    showOnboarding
  ]);

  // Monitoring-only isolation: whenever Super Admin is active, wipe any village tokens/invites and unlock full app navigation without extra sign-in/onboarding
  useEffect(() => {
    if (!isSuperAdmin) {
      if (!auth.currentUser && currentUser?.uid === 'super-admin') {
        setCurrentUser(null);
      }
      return;
    }
    clearVillageInviteFromUrl();
    clearStoredVillageConnection();
    try {
      setSafeStorageItem('ama_onboarded', 'true');
      localStorage.removeItem('ama_village_sync_token');
      localStorage.removeItem('ama_village_owner_id');
      localStorage.removeItem('ama_pending_village_role');
      localStorage.removeItem('ama_onboarding_account_type');
      localStorage.removeItem('ama_village_connections');
      localStorage.removeItem('ama_village_family_uids');
    } catch {
      // ignore storage errors
    }
    if (!auth.currentUser && !currentUser) {
      setCurrentUser({
        uid: 'super-admin',
        displayName: 'Super Admin',
        emailVerified: true,
        isAnonymous: false,
      } as any);
    }
    connectedSessionKeyRef.current = '';
    pushedLogSignaturesRef.current.clear();
    setShowOnboarding(false);
    setShowLegalConsent(false);
    setIsAuthModalOpen(false);
    setActiveVillageToken('');
    setVillageOwnerId('');
    setVerifiedVillageKey('');
    setVillageConnections([]);
    setVillageMembers([]);
    setOnboardingVillageInviteInput('');
    setIsQrModalOpen(false);
    setUserRole('admin');
  }, [isSuperAdmin, currentUser]);

  function logIdPrefix(token: string) {
    return token.slice(0, 32).replaceAll(/[^a-zA-Z0-9_-]/g, '_');
  }

  function decodeSyncHashPayload(raw: string): Record<string, any> | null {
    const normalized = raw.replaceAll('-', '+').replaceAll('_', '/');
    return JSON.parse(decodeBase64Utf8(normalized));
  }

  const resetVillagePushRefs = () => {
    connectedSessionKeyRef.current = '';
    setVerifiedVillageKey('');
    pushedLogSignaturesRef.current.clear();
    lastSharedBundleHashRef.current = '';
    lastFamilyDiaryHashRef.current = '';
    lastHubHashRef.current = '';
    lastPropagatedPermKeyRef.current = '';
  };

  const buildCurrentVillageCacheSnapshot = (
    token: string,
    ownerId: string,
    role: VillageRole
  ): VillageLocalCacheSnapshot => ({
    villageToken: token,
    villageOwnerId: ownerId,
    userRole: role,
    babyName,
    babyAge,
    babyDob,
    babyProfiles,
    activeBabyId,
    loggedMeals,
    feedingLogs,
    sleepLogs,
    diaperLogs,
    growthLogs,
    loggedMoods,
    observationLogs,
    activities,
    fluidMl,
    fluidTarget,
    hygieneLog,
    sunlightToday,
    teethingMap,
    checkedMilestones,
    questTimeToday,
    questLogs,
    readingLogs,
    scheduledMeals,
    scheduledActivities,
    scheduledMeds,
    reminders,
    memories,
    personalRecipes,
    weeklyPlan,
    groceryChecked,
    allergenMatrix,
    vaccineSchedule,
    updatedAt: new Date().toISOString()
  });

  const resetLogsForFreshWorkspace = (targetBabyName?: string, targetBabyAge?: string, targetBabyDob?: string) => {
    markApplyingRemoteVillage();
    const cleanName = targetBabyName || 'Baby';
    const cleanAge = targetBabyAge || '6 Months Old';
    const cleanDob = targetBabyDob || '';
    setBabyName(cleanName);
    setBabyAge(cleanAge);
    setBabyDob(cleanDob);
    const defaultProfile: BabyProfile = {
      id: 'baby-primary',
      name: cleanName,
      dob: cleanDob,
      age: cleanAge,
      gender: 'unspecified',
      avatarEmoji: '👶'
    };
    setBabyProfiles([defaultProfile]);
    setActiveBabyId('baby-primary');
    setSafeJsonStorageItem('ama_baby_profiles', [defaultProfile]);
    setSafeStorageItem('ama_active_baby_id', 'baby-primary');
    setLoggedMeals([]);
    setFeedingLogs([]);
    setSleepLogs([]);
    setDiaperLogs([]);
    setGrowthLogs([]);
    setLoggedMoods([]);
    setObservationLogs([]);
    setActivities(drawThreeRandomQuests());
    setFluidMl(0);
    setFluidTarget(800);
    setHygieneLog({});
    setSunlightToday(0);
    setTeethingMap({});
    setCheckedMilestones([]);
    setQuestTimeToday(0);
    setQuestLogs([]);
    setReadingLogs([]);
    setScheduledMeals([]);
    setScheduledActivities([]);
    setScheduledMeds([]);
    setReminders([]);
    setMemories([]);
    setPersonalRecipes([]);
    setWeeklyPlan({});
    setGroceryChecked([]);
    setAllergenMatrix([
      { id: 'peanuts', name: 'Peanuts', status: 'Not Introduced', progressDay: 0 },
      { id: 'egg', name: 'Egg', status: 'Not Introduced', progressDay: 0 },
      { id: 'treenuts', name: 'Tree Nuts', status: 'Not Introduced', progressDay: 0 },
      { id: 'dairy', name: 'Dairy', status: 'Not Introduced', progressDay: 0 },
      { id: 'soy', name: 'Soy', status: 'Not Introduced', progressDay: 0 },
      { id: 'sesame', name: 'Sesame', status: 'Not Introduced', progressDay: 0 },
      { id: 'wheat', name: 'Wheat', status: 'Not Introduced', progressDay: 0 },
      { id: 'shellfish', name: 'Shellfish', status: 'Not Introduced', progressDay: 0 }
    ]);
    setVaccineSchedule(sanitizeVaccineSchedule(DEFAULT_VACCINE_SCHEDULE));
  };

  const applyVillageCacheSnapshot = (snap: VillageLocalCacheSnapshot) => {
    markApplyingRemoteVillage();
    if (snap.babyName) setBabyName(snap.babyName);
    if (snap.babyAge) setBabyAge(snap.babyAge);
    if (snap.babyDob !== undefined) setBabyDob(snap.babyDob);
    if (Array.isArray(snap.babyProfiles) && snap.babyProfiles.length > 0) {
      setBabyProfiles(snap.babyProfiles);
      setSafeJsonStorageItem('ama_baby_profiles', snap.babyProfiles);
    }
    if (snap.activeBabyId) {
      setActiveBabyId(snap.activeBabyId);
      setSafeStorageItem('ama_active_baby_id', sanitizeStorageToken(snap.activeBabyId));
    }
    setLoggedMeals(Array.isArray(snap.loggedMeals) ? snap.loggedMeals : []);
    setFeedingLogs(Array.isArray(snap.feedingLogs) ? snap.feedingLogs : []);
    setSleepLogs(Array.isArray(snap.sleepLogs) ? snap.sleepLogs : []);
    setDiaperLogs(Array.isArray(snap.diaperLogs) ? snap.diaperLogs : []);
    setGrowthLogs(Array.isArray(snap.growthLogs) ? snap.growthLogs : []);
    setLoggedMoods(Array.isArray(snap.loggedMoods) ? snap.loggedMoods : []);
    setObservationLogs(Array.isArray(snap.observationLogs) ? snap.observationLogs : []);
    setActivities(Array.isArray(snap.activities) && snap.activities.length > 0 ? snap.activities : drawThreeRandomQuests());
    setFluidMl(typeof snap.fluidMl === 'number' ? snap.fluidMl : 0);
    setFluidTarget(typeof snap.fluidTarget === 'number' ? snap.fluidTarget : 800);
    setHygieneLog(snap.hygieneLog && typeof snap.hygieneLog === 'object' ? snap.hygieneLog : {});
    setSunlightToday(typeof snap.sunlightToday === 'number' ? snap.sunlightToday : 0);
    setTeethingMap(snap.teethingMap && typeof snap.teethingMap === 'object' ? snap.teethingMap : {});
    setCheckedMilestones(Array.isArray(snap.checkedMilestones) ? snap.checkedMilestones : []);
    setQuestTimeToday(typeof snap.questTimeToday === 'number' ? snap.questTimeToday : 0);
    setQuestLogs(Array.isArray(snap.questLogs) ? snap.questLogs : []);
    setReadingLogs(Array.isArray(snap.readingLogs) ? snap.readingLogs : []);
    setScheduledMeals(Array.isArray(snap.scheduledMeals) ? snap.scheduledMeals : []);
    setScheduledActivities(Array.isArray(snap.scheduledActivities) ? snap.scheduledActivities : []);
    setScheduledMeds(Array.isArray(snap.scheduledMeds) ? snap.scheduledMeds : []);
    setReminders(Array.isArray(snap.reminders) ? snap.reminders : []);
    setMemories(Array.isArray(snap.memories) ? snap.memories : []);
    setPersonalRecipes(Array.isArray(snap.personalRecipes) ? snap.personalRecipes : []);
    setWeeklyPlan(snap.weeklyPlan && typeof snap.weeklyPlan === 'object' ? snap.weeklyPlan : {});
    setGroceryChecked(Array.isArray(snap.groceryChecked) ? snap.groceryChecked : []);
    if (Array.isArray(snap.allergenMatrix) && snap.allergenMatrix.length > 0) {
      setAllergenMatrix(snap.allergenMatrix);
    }
    if (Array.isArray(snap.vaccineSchedule) && snap.vaccineSchedule.length > 0) {
      setVaccineSchedule(sanitizeVaccineSchedule(snap.vaccineSchedule));
    }
  };

  const handleSwitchVillage = (targetToken: string) => {
    if (isSuperAdmin) {
      showAppToast('Super Admin enters for monitoring only and cannot create or join a Care Village.', 'error');
      return;
    }
    if (!targetToken || targetToken === activeVillageToken) return;
    if (activeVillageToken) {
      saveVillageLocalCache(
        activeVillageToken,
        buildCurrentVillageCacheSnapshot(activeVillageToken, villageOwnerId, userRole)
      );
    }

    const targetConn = villageConnections.find((c) => c.villageToken === targetToken);
    resetVillagePushRefs();
    setVillageMembers([]);

    const cached = loadVillageLocalCache(targetToken);
    if (cached) {
      applyVillageCacheSnapshot(cached);
    } else {
      resetLogsForFreshWorkspace(targetConn?.babyName, targetConn?.babyAge, targetConn?.babyDob);
    }

    const nextRole: VillageRole = targetConn?.role || cached?.userRole || 'family';
    const nextOwnerId = targetConn?.villageOwnerId || cached?.villageOwnerId || '';
    const isOwn = Boolean(targetConn?.isOwnChild || (currentUser && nextOwnerId === currentUser.uid));

    setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(targetToken));
    if (nextOwnerId) {
      setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(nextOwnerId));
    } else {
      localStorage.removeItem('ama_village_owner_id');
    }
    setSafeStorageItem('ama_onboarding_account_type', isOwn ? 'parent' : 'village_member');
    setSafeStorageItem('userRole', sanitizeStorageText(nextRole, 512));
    setSafeStorageItem('ama_user_role', sanitizeStorageText(nextRole, 512));
    localStorage.removeItem('ama_pending_village_role');

    clearVillageInviteFromUrl();
    setVillageOwnerId(nextOwnerId);
    setUserRole(nextRole);
    setActiveVillageToken(targetToken);
    showAppToast(`Switched to ${targetConn?.babyName || cached?.babyName || 'Baby'}'s Care Hub (${ROLE_TOAST_LABELS[nextRole]})`, 'success');
  };

  const handleCreateOwnBabyHub = ({ babyName: newName, babyDob: newDob, babyAge: newAge }: { babyName: string; babyDob: string; babyAge: string }) => {
    if (isSuperAdmin) {
      showAppToast('Super Admin enters for monitoring only and cannot create or have a Care Village.', 'error');
      return;
    }
    if (!auth.currentUser || auth.currentUser.isAnonymous) {
      showAppToast('Please sign in with Google or Email before adding your own child hub.', 'error');
      setShowOnboarding(true);
      return;
    }
    const cleanName = newName.trim() || 'Baby';
    const cleanAge = newAge.trim() || '6 Months Old';
    if (activeVillageToken) {
      saveVillageLocalCache(
        activeVillageToken,
        buildCurrentVillageCacheSnapshot(activeVillageToken, villageOwnerId, userRole)
      );
    }
    const newToken = generateNewVillageToken(cleanName, auth.currentUser.uid);
    const ownerUid = auth.currentUser.uid;

    resetVillagePushRefs();
    setVillageMembers([]);
    resetLogsForFreshWorkspace(cleanName, cleanAge, newDob);

    const updatedConns = upsertVillageConnectionEntry({
      villageToken: newToken,
      villageOwnerId: ownerUid,
      babyName: cleanName,
      babyAge: cleanAge,
      babyDob: newDob,
      role: 'admin',
      isOwnChild: true,
      addedAt: new Date().toISOString()
    });
    setVillageConnections(updatedConns);

    setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(newToken));
    setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(ownerUid));
    setSafeStorageItem('ama_onboarding_account_type', 'parent');
    setSafeStorageItem('userRole', 'admin');
    setSafeStorageItem('ama_user_role', 'admin');
    localStorage.removeItem('ama_pending_village_role');

    clearVillageInviteFromUrl();
    setVillageOwnerId(ownerUid);
    setUserRole('admin');
    setActiveVillageToken(newToken);
    showAppToast(`Created your own Parent hub for ${cleanName}!`, 'success');
  };

  const handleRemoveVillageConnection = (tokenToRemove: string) => {
    const updatedConns = removeVillageConnectionEntry(tokenToRemove);
    setVillageConnections(updatedConns);
    if (tokenToRemove === activeVillageToken) {
      const nextHub = updatedConns[0];
      if (nextHub) {
        resetVillagePushRefs();
        const cached = loadVillageLocalCache(nextHub.villageToken);
        if (cached) applyVillageCacheSnapshot(cached);
        else resetLogsForFreshWorkspace(nextHub.babyName, nextHub.babyAge, nextHub.babyDob);
        setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(nextHub.villageToken));
        if (nextHub.villageOwnerId) setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(nextHub.villageOwnerId));
        else localStorage.removeItem('ama_village_owner_id');
        setVillageOwnerId(nextHub.villageOwnerId || '');
        setUserRole(nextHub.role);
        setActiveVillageToken(nextHub.villageToken);
      } else {
        resetVillagePushRefs();
        clearStoredVillageConnection();
        setActiveVillageToken('');
        setVillageOwnerId('');
        setVillageMembers([]);
      }
    }
    showAppToast('Removed Village connection.', 'success');
  };

  const handleConnectVillageToken = (
    token: string,
    role?: VillageRole,
    hintBabyName?: string,
    initialData?: any,
    ownerId?: string
  ) => {
    if (isSuperAdmin) {
      clearVillageInviteFromUrl();
      showAppToast('Super Admin enters for monitoring only and cannot join a Care Village.', 'error');
      return;
    }
    if (!auth.currentUser || auth.currentUser.isAnonymous) {
      showAppToast('Please sign in with Google or Email before joining a child’s Village.', 'error');
      setShowOnboarding(true);
      return;
    }
    const existingConn = villageConnections.find((c) => c.villageToken === token);
    let effectiveRole: VillageRole | null = null;
    if (role === 'family' || role === 'nanny') {
      effectiveRole = role;
    } else if (existingConn && existingConn.role !== 'admin') {
      effectiveRole = existingConn.role;
    } else if (existingConn?.isOwnChild) {
      effectiveRole = 'admin';
    }

    if (!effectiveRole) {
      showAppToast('Caregiver and family roles can only be added using a valid Village invite link.', 'error');
      return;
    }

    const resolvedOwnerId =
      (ownerId && isValidFirestoreDocId(ownerId) ? ownerId : '') ||
      (typeof initialData?.villageOwnerId === 'string' && isValidFirestoreDocId(initialData.villageOwnerId) ? initialData.villageOwnerId : '') ||
      existingConn?.villageOwnerId ||
      (effectiveRole === 'admin' ? auth.currentUser.uid : '');

    if (activeVillageToken && activeVillageToken !== token) {
      saveVillageLocalCache(
        activeVillageToken,
        buildCurrentVillageCacheSnapshot(activeVillageToken, villageOwnerId, userRole)
      );
      resetVillagePushRefs();
      setVillageMembers([]);
      const cached = loadVillageLocalCache(token);
      if (cached) {
        applyVillageCacheSnapshot(cached);
      } else {
        resetLogsForFreshWorkspace(
          hintBabyName || initialData?.babyName || 'Baby',
          initialData?.babyAge,
          initialData?.babyDob
        );
        if (initialData) {
          if (Array.isArray(initialData.sleepLogs)) setSleepLogs(initialData.sleepLogs);
          if (Array.isArray(initialData.feedingLogs)) setFeedingLogs(initialData.feedingLogs);
          if (Array.isArray(initialData.diaperLogs)) setDiaperLogs(initialData.diaperLogs);
          if (Array.isArray(initialData.growthLogs)) setGrowthLogs(initialData.growthLogs);
          if (Array.isArray(initialData.loggedMeals)) setLoggedMeals(initialData.loggedMeals);
        }
      }
    } else if (!activeVillageToken) {
      resetVillagePushRefs();
    }

    setSafeStorageItem('ama_pending_village_role', sanitizeStorageText(effectiveRole, 512));
    setUserRole(effectiveRole);
    if (effectiveRole !== 'admin') {
      setSafeStorageItem('ama_onboarding_account_type', 'village_member');
    }
    if (resolvedOwnerId) {
      setSafeStorageItem('ama_village_owner_id', sanitizeStorageToken(resolvedOwnerId));
      setVillageOwnerId(resolvedOwnerId);
    } else {
      localStorage.removeItem('ama_village_owner_id');
      setVillageOwnerId('');
    }

    const updatedConns = upsertVillageConnectionEntry({
      villageToken: token,
      villageOwnerId: resolvedOwnerId,
      babyName: hintBabyName || initialData?.babyName || existingConn?.babyName || 'Baby',
      babyAge: initialData?.babyAge || existingConn?.babyAge,
      babyDob: initialData?.babyDob || existingConn?.babyDob,
      role: effectiveRole,
      isOwnChild: effectiveRole === 'admin',
      addedAt: existingConn?.addedAt || new Date().toISOString()
    });
    setVillageConnections(updatedConns);

    clearVillageInviteFromUrl();
    setSafeStorageItem('ama_village_sync_token', sanitizeStorageToken(token));
    setActiveVillageToken(token);
  };

  const handleChangeMemberAccess = async (targetUid: string, accessType?: VillageRole, status?: 'active' | 'revoked') => {
    if (isSuperAdmin || !activeVillageToken) return;
    await updateVillageMemberAccess({
      villageToken: activeVillageToken,
      villageOwnerId: villageOwnerId || currentUser?.uid,
      targetUid,
      accessType,
      status
    });
  };

  const sanitizeMemoriesForCloud = (items: any[]): any[] => {
    return stripHeavyMemoryImagesForSummary(items);
  };

  const handleDeleteMemory = async (mem: any) => {
    if (!mem?.id) return;
    setMemories((prev) => prev.filter((item) => item?.id !== mem.id));
    if (isSuperAdmin || !currentUser || !activeVillageToken || userRole !== 'admin') return;
    const docId = getStableLogId('memory', mem);
    pushedLogSignaturesRef.current.delete(docId);
    try {
      await deleteVillageBabyLog(activeVillageToken, docId, villageOwnerId);
    } catch (err) {
      console.warn('Unable to delete memory record from Firestore:', err);
    }
  };

  const buildCloudStatePayload = () => {
    const currentSnapshot = captureCurrentBabyWorkspace();
    const mergedWorkspaces: Record<string, any> = {
      ...babyWorkspaces,
      [activeBabyId]: {
        ...currentSnapshot,
        memories: sanitizeMemoriesForCloud(currentSnapshot.memories),
      },
    };
    Object.keys(mergedWorkspaces).forEach((key) => {
      if (mergedWorkspaces[key]?.memories) {
        mergedWorkspaces[key] = {
          ...mergedWorkspaces[key],
          memories: sanitizeMemoriesForCloud(mergedWorkspaces[key].memories),
        };
      }
    });

    return {
      isPremium,
      babyName,
      babyDob,
      babyAge,
      babyProfiles,
      activeBabyId,
      babyWorkspaces: mergedWorkspaces,
      parentName,
      parentDob,
      villageConnections: loadVillageConnections(),
      allergenMatrix,
      weeklyPlan,
      groceryChecked,
      diaperLogs,
      notifications,
      growthLogs,
      allTimePoints,
      dailyStreak,
      lastQuestDate,
      lastStreakDate,
      activities,
      fluidMl,
      fluidTarget,
      loggedMeals,
      observationLogs,
      loggedMoods,
      personalRecipes,
      scheduledMeals,
      scheduledActivities,
      scheduledMeds,
      reminders,
      vaccineSchedule,
      feedingLogs,
      sleepLogs,
      hygieneLog,
      sunlightToday,
      teethingMap,
      checkedMilestones,
      questTimeToday,
      questLogs,
      readingLogs,
      userRole,
      memories: sanitizeMemoriesForCloud(memories)
    };
  };

  const applyCloudWorkspacePayload = (payload: any, activeTokenForRole?: string | null) => {
    if (Array.isArray(payload.babyProfiles) && payload.babyProfiles.length > 0) {
      setBabyProfiles(payload.babyProfiles);
      setSafeJsonStorageItem('ama_baby_profiles', payload.babyProfiles);
    }
    if (typeof payload.activeBabyId === 'string' && payload.activeBabyId) {
      setActiveBabyId(payload.activeBabyId);
      setSafeStorageItem('ama_active_baby_id', sanitizeStorageToken(payload.activeBabyId));
    }
    if (payload.babyWorkspaces && typeof payload.babyWorkspaces === 'object') {
      setBabyWorkspaces(payload.babyWorkspaces);
    }
    if (Array.isArray(payload.allergenMatrix) && payload.allergenMatrix.length > 0) setAllergenMatrix(payload.allergenMatrix);
    if (payload.weeklyPlan !== undefined) setWeeklyPlan(payload.weeklyPlan);
    if (payload.groceryChecked !== undefined) setGroceryChecked(payload.groceryChecked);
    if (payload.diaperLogs !== undefined) setDiaperLogs(payload.diaperLogs);
    if (payload.notifications !== undefined) setNotifications(payload.notifications);
    if (payload.growthLogs !== undefined) setGrowthLogs(payload.growthLogs);
    if (payload.allTimePoints !== undefined) setAllTimePoints(payload.allTimePoints);
    if (payload.dailyStreak !== undefined) setDailyStreak(payload.dailyStreak);
    if (payload.lastQuestDate !== undefined) setLastQuestDate(payload.lastQuestDate);
    if (payload.lastStreakDate !== undefined) setLastStreakDate(payload.lastStreakDate);
    if (payload.activities !== undefined) setActivities(payload.activities);
    if (payload.fluidMl !== undefined) setFluidMl(payload.fluidMl);
    if (payload.fluidTarget !== undefined) setFluidTarget(payload.fluidTarget);
    if (payload.loggedMeals !== undefined) setLoggedMeals(payload.loggedMeals);
    if (payload.observationLogs !== undefined) setObservationLogs(payload.observationLogs);
    if (payload.loggedMoods !== undefined) setLoggedMoods(payload.loggedMoods);
    if (payload.personalRecipes !== undefined) setPersonalRecipes(payload.personalRecipes);
    if (payload.scheduledMeals !== undefined) setScheduledMeals(payload.scheduledMeals);
    if (payload.scheduledActivities !== undefined) setScheduledActivities(payload.scheduledActivities);
    if (payload.scheduledMeds !== undefined) setScheduledMeds(payload.scheduledMeds);
    if (payload.reminders !== undefined) setReminders(payload.reminders);
    if (payload.vaccineSchedule !== undefined) setVaccineSchedule(sanitizeVaccineSchedule(payload.vaccineSchedule));
    if (Array.isArray(payload.feedingLogs)) setFeedingLogs(payload.feedingLogs);
    if (Array.isArray(payload.sleepLogs)) setSleepLogs(payload.sleepLogs);
    if (payload.hygieneLog && typeof payload.hygieneLog === 'object') setHygieneLog(payload.hygieneLog);
    if (typeof payload.sunlightToday === 'number') setSunlightToday(payload.sunlightToday);
    if (payload.teethingMap && typeof payload.teethingMap === 'object') setTeethingMap(payload.teethingMap);
    if (Array.isArray(payload.checkedMilestones)) setCheckedMilestones(payload.checkedMilestones);
    if (typeof payload.questTimeToday === 'number') setQuestTimeToday(payload.questTimeToday);
    if (Array.isArray(payload.questLogs)) setQuestLogs(payload.questLogs);
    if (Array.isArray(payload.readingLogs)) setReadingLogs(payload.readingLogs);
    if (payload.userRole === 'admin' && !activeTokenForRole) setUserRole('admin');
    if (Array.isArray(payload.memories)) {
      setMemories((prev) => mergeMemoryRecords(prev, payload.memories));
    }
  };

  const mergeSyncArray = <T extends Record<string, any>>(
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    incoming: T[] | undefined,
    fallbackKeyField?: 'time' | 'date',
    maxItems?: number
  ) => {
    if (!Array.isArray(incoming)) return;
    setter((prev) => {
      const combined = [...incoming, ...prev];
      const unique = Array.from(
        new Map(
          combined.map((item) => [
            item.id || (fallbackKeyField ? item[fallbackKeyField] : undefined) || JSON.stringify(item),
            item
          ])
        ).values()
      );
      return typeof maxItems === 'number' ? unique.slice(0, maxItems) : unique;
    });
  };

  const applySyncData = (data: any) => {
    try {
      const remoteTime = data.updatedAt ? new Date(data.updatedAt).getTime() : 0;
      const localTime = lastLocalUpdate;

      mergeSyncArray(setDiaperLogs, data.diaperLogs, 'time', 50);
      mergeSyncArray(setGrowthLogs, data.growthLogs, 'date', 50);
      mergeSyncArray(setLoggedMeals, data.loggedMeals, 'time', 50);
      mergeSyncArray(setLoggedMoods, data.loggedMoods, 'time', 50);
      mergeSyncArray(setScheduledMeals, data.scheduledMeals);
      mergeSyncArray(setScheduledActivities, data.scheduledActivities);
      mergeSyncArray(setScheduledMeds, data.scheduledMeds);
      mergeSyncArray(setReminders, data.reminders);

      // Update basic fields if the remote data is newer or local is blank/default
      if (remoteTime > localTime || !localStorage.getItem('lastLocalUpdate')) {
        if (data.babyName) setBabyName(data.babyName);
        if (data.parentName) setParentName(data.parentName);
        if (data.fluidMl !== undefined) setFluidMl(data.fluidMl);
        if (data.fluidTarget !== undefined) setFluidTarget(data.fluidTarget);
        if (data.allTimePoints !== undefined) setAllTimePoints(data.allTimePoints);
        if (data.dailyStreak !== undefined) setDailyStreak(data.dailyStreak);
      }

      // Update last update timestamp to the newer one
      const finalTime = Math.max(remoteTime, localTime, Date.now());
      setLastLocalUpdate(finalTime);
      setSafeStorageItem('lastLocalUpdate', sanitizeStorageText(finalTime.toString(), 512));

      setNotifications(prev => [
        {
          id: Date.now().toString(),
          title: 'Direct Sync Applied!',
          desc: `Successfully synchronized baby care logs with partner's device via QR.`,
          time: 'Just now',
          type: 'system',
          read: false
        },
        ...prev
      ]);
      
      return true;
    } catch (e) {
      console.error("Error applying sync:", e);
      return false;
    }
  };

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#sync=')) {
        const encodedData = hash.replace('#sync=', '');
        try {
          const parsed = decodeSyncHashPayload(encodedData);
          if (parsed?.babyName) {
            const success = applySyncData(parsed);
            if (success) {
              showAppToast(`Synced "${parsed.babyName}"'s baby logs from your partner's link!`, 'success');
            } else {
              showAppToast('Could not apply sync data from that link.', 'error');
            }
          }
        } catch (err) {
          console.error("Failed to decode sync URL hash:", err);
          showAppToast('Invalid QR or Sync Code.', 'error');
        }
        window.location.hash = '';
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [lastLocalUpdate]);

  const syncBrowserUrlForScreen = (screen: string, slug?: string, data?: any) => {
    try {
      const publicPathMap: Record<string, string> = {
        home: '/',
        landing: '/',
        blog: '/blog',
        about: '/about',
        contact: '/contact',
        'user-guide': '/user-manual',
        'safety-guide': '/safety-guide',
        'safety-guide-meal': '/safety-guides',
        'legal-terms': data?.tab === 'terms' ? '/terms' : '/privacy',
        'admin-studio': '/admin-studio',
      };
      if (screen === 'blog-article' && slug) {
        const cleanBlogPath = `/blog/${encodeURIComponent(slug)}`;
        if (window.location.pathname !== cleanBlogPath || window.location.hash) {
          window.history.pushState({}, '', cleanBlogPath);
        }
        return;
      }
      const nextPath = publicPathMap[screen];
      if (nextPath && (window.location.pathname !== nextPath || window.location.hash)) {
        window.history.pushState({}, '', nextPath);
      }
    } catch {
      // Ignore history API restrictions in embedded frames
    }
  };

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isPublicContentView =
      !showOnboarding &&
      (activeScreen === 'landing' ||
        activeScreen === 'blog' ||
        activeScreen === 'blog-article' ||
        activeScreen === 'about' ||
        activeScreen === 'contact' ||
        activeScreen === 'user-guide' ||
        activeScreen === 'legal-terms' ||
        activeScreen === 'safety-guide' ||
        (activeScreen === 'feeding' && feedingTrackerTab === 'guide'));

    const adsenseClient = 'ca-pub-5528750606185925';
    const existingMeta = document.querySelector('meta[name="google-adsense-account"]');
    const existingScripts = Array.from(document.querySelectorAll('script[src*="adsbygoogle.js"]'));

    if (!isPublicContentView) {
      if (existingMeta) existingMeta.remove();
      existingScripts.forEach((el) => el.remove());

      let metaRobots = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
      if (!metaRobots) {
        metaRobots = document.createElement('meta');
        metaRobots.setAttribute('name', 'robots');
        document.head.appendChild(metaRobots);
      }
      metaRobots.setAttribute('content', 'noindex, nofollow');

      const workspaceTitleMap: Record<string, string> = {
        home: 'Family Dashboard | Ama Baby',
        'admin-studio': 'Super Admin Studio | Ama Baby',
        feeding: 'Feeding & Hydration Tracker | Ama Baby',
        recipes: 'Weaning Recipes Library | Ama Baby',
        'recipe-detail': 'Weaning Recipe Details | Ama Baby',
        'add-recipe': 'Add Family Recipe | Ama Baby',
        journal: 'Daily Baby Care Journal | Ama Baby',
        activities: 'Play & Sleep Tracker | Ama Baby',
        'cry-analyzer': 'Cry Cues Log | Ama Baby',
        reminders: 'Care Schedule & Reminders | Ama Baby',
        notifications: 'Family Alerts | Ama Baby',
        monitor: 'Care Village Baby Monitor | Ama Baby',
        settings: 'Family & Village Settings | Ama Baby',
        community: 'Care Village Community | Ama Baby',
        'local-directories': 'Hospital & Pediatric Directories | Ama Baby',
        'baby-names': 'African Baby Names Directory | Ama Baby',
        'mother-care': 'Mother Care & Postpartum Wellness | Ama Baby',
      };
      document.title = workspaceTitleMap[activeScreen] || 'Ama Baby App Workspace';
    } else {
      if (!existingMeta) {
        const meta = document.createElement('meta');
        meta.setAttribute('name', 'google-adsense-account');
        meta.setAttribute('content', adsenseClient);
        document.head.appendChild(meta);
      }
      if (existingScripts.length === 0) {
        const script = document.createElement('script');
        script.async = true;
        script.crossOrigin = 'anonymous';
        script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`;
        document.head.appendChild(script);
      }
    }
  }, [activeScreen, feedingTrackerTab, showOnboarding]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: 'auto' });
    const pathname = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const screenParam = (new URLSearchParams(window.location.search).get('screen') || '').toLowerCase();
    const isAdminUrl =
      pathname === '/admin' ||
      pathname === '/admin-studio' ||
      hash === '#admin' ||
      hash === '#admin-studio' ||
      screenParam === 'admin' ||
      screenParam === 'admin-studio';
    if (activeScreen !== 'admin-studio' && isAdminUrl) {
      try {
        window.history.replaceState({}, '', '/');
      } catch {
        // Ignore history API restrictions in embedded frames
      }
    }
  }, [activeScreen]);

  const handleBackFromPublicPage = (targetScreen: string = 'home') => {
    const canReturnToApp = isSuperAdmin || (isAuthenticated && localStorage.getItem('ama_onboarded') === 'true');
    const destination = canReturnToApp ? targetScreen : 'landing';
    handleNavigate(destination);
  };

  const handleNavigate = (screen: string, data?: any, autoOpenLog?: boolean) => {
    const isAuthed = isAuthenticated;
    const publicScreens = ['landing', 'blog', 'blog-article', 'about', 'contact', 'user-guide', 'legal-terms', 'safety-guide', 'food-safety', 'admin-studio'];

    if (data?.editCmsPageId) {
      setEditingCmsPageId(data.editCmsPageId);
    }

    if (screen === 'safety-guide-meal' || screen === 'food-safety') {
      setFeedingTrackerTab('guide');
      syncBrowserUrlForScreen('safety-guide-meal');
      setActiveScreen('feeding');
      return;
    }
    if (screen === 'safety-guide') {
      syncBrowserUrlForScreen('safety-guide');
      setActiveScreen('safety-guide');
      return;
    }
    if (screen === 'blog-article' && data?.slug) {
      const found = mergedBlogArticles.find((a) => a.slug === data.slug || a.id === data.slug);
      if (found) {
        setSelectedBlogArticle(found);
        syncBrowserUrlForScreen('blog-article', found.slug);
      }
      setActiveScreen('blog-article');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!isAuthed && !isSuperAdmin && !publicScreens.includes(screen)) {
      setShowOnboarding(true);
      setActiveScreen('home');
      return;
    }

    if (screen === 'legal-terms') {
      const requestedTab = data?.tab === 'terms' ? 'terms' : 'privacy';
      setLegalTermsTab(requestedTab);
    }

    if (screen === 'recipe-detail') {
      setSelectedMeal(data || MOCK_MEALS[0]);
      setAutoOpenLogModal(!!autoOpenLog);
    } else if (screen === 'journal' || screen === 'activities') {
      setNavData(data);
    } else if (screen === 'feeding') {
      setFeedingTrackerTab('today');
    }
    syncBrowserUrlForScreen(screen, undefined, data);
    setActiveScreen(screen);
  };

  const getSyncLink = () => {
    if (isSuperAdmin || userRole !== 'admin') return '';
    const token = activeVillageToken || getStoredVillageToken() || ensureVillageToken(babyName, currentUser?.uid);
    if (token) {
      const villageKey = getOrCreateVillageEncryptionKey(token);
      const ownerUid = villageOwnerId || currentUser?.uid || auth.currentUser?.uid || '';
      const ownerParam = ownerUid ? `&owner=${encodeURIComponent(ownerUid)}` : '';
      const keyParam = villageKey ? `&k=${encodeURIComponent(villageKey)}` : '';
      return `${window.location.origin}${window.location.pathname}#role=family${ownerParam}&village=${token}&baby=${encodeURIComponent(babyName || 'Baby')}${keyParam}`;
    }
    const syncState = {
      isPremium,
      babyName,
      parentName,
      fluidMl,
      fluidTarget,
      allTimePoints,
      dailyStreak,
      diaperLogs: diaperLogs.slice(0, 15),
      growthLogs: growthLogs.slice(0, 15),
      activities: activities.slice(0, 20),
      loggedMeals: loggedMeals.slice(0, 15),
      loggedMoods: loggedMoods.slice(0, 15),
      scheduledMeals,
      scheduledActivities,
      scheduledMeds,
      reminders,
      updatedAt: new Date(lastLocalUpdate).toISOString()
    };
    const syncString = JSON.stringify(syncState);
    let b64 = encodeBase64Utf8(syncString)
      .replaceAll('+', '-')
      .replaceAll('/', '_');
    while (b64.endsWith('=')) b64 = b64.slice(0, -1);
    return `${window.location.origin}${window.location.pathname}#sync=${b64}`;
  };

  const [hasQuotaExceeded, setHasQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setHasQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const getCurrentPageContext = () => {
    const babyLabel = babyName || 'Baby';
    if (showOnboarding && activeScreen !== 'landing' && activeScreen !== 'blog' && activeScreen !== 'blog-article' && activeScreen !== 'about' && activeScreen !== 'contact' && activeScreen !== 'user-guide' && activeScreen !== 'safety-guide' && activeScreen !== 'legal-terms' && activeScreen !== 'admin-studio' && !(activeScreen === 'feeding' && feedingTrackerTab === 'guide')) {
      return {
        pageTitle: 'Welcome Setup & Account Registration',
        pageContentSummary: 'User is currently seeing the Welcome to Ama Baby onboarding form collecting User Name / Parent Name, 18+ Guardian Date of Birth, Baby details, and authentication via Email & Password or Google Account.'
      };
    }
    switch (activeScreen) {
      case 'landing':
        return { pageTitle: 'Welcome Page', pageContentSummary: 'Public Ama Baby landing page introducing feeding logs, sleep & cry analysis, global baby names, postpartum Mother Care, and parent community.' };
      case 'home':
        return { pageTitle: 'Dashboard', pageContentSummary: `Main Dashboard for ${babyLabel} (${babyAge || 'Infant'}) showing gentle play ideas, fluids noted (${fluidMl} ml today), scheduled meals/meds/activities, and navigation tiles.` };
      case 'feeding':
        return {
          pageTitle: feedingTrackerTab === 'guide' ? 'Solid Food Safety Guide' : 'Meal Log & Feeding Tracker',
          pageContentSummary: feedingTrackerTab === 'guide'
            ? 'Interactive Solid Food & Meal Safety Guide covering choking prevention, safe textures, and top allergen timing.'
            : `Feeding & Hydration Tracker for ${babyLabel} (${fluidMl} ml noted today), scheduled feeds, and Allergen Introduction Matrix.`
        };
      case 'sleep':
        return { pageTitle: 'Activity & Sleep Tracker', pageContentSummary: `Activity, Sleep & Naps, Immunizations/Vaccines, Care & Moments (where Parents & Family view Caregiver Shift & Handover Records), and Developmental Milestones for ${babyLabel}.` };
      case 'cry-analyzer':
        return { pageTitle: 'AI Cry Analyzer', pageContentSummary: `Acoustic Cry Analyzer inside Activity Tracker listening to ${babyLabel}'s cry cues for hunger, tiredness, gas, or discomfort.` };
      case 'recipes':
        return { pageTitle: 'Recipe Library', pageContentSummary: `Stage-by-stage baby food recipes (First Purees, Soft Solids, Finger Foods) plus ${personalRecipes.length} personal saved recipes.` };
      case 'recipe-detail':
        return selectedMeal
          ? { pageTitle: `Recipe: ${selectedMeal.title}`, pageContentSummary: `Viewing recipe "${selectedMeal.title}" (${selectedMeal.stage}, prep time ${selectedMeal.time}) with ingredients and log meal button.` }
          : { pageTitle: 'Recipe Detail', pageContentSummary: 'Viewing detailed baby food recipe.' };
      case 'add-recipe':
        return { pageTitle: 'Add Custom Recipe', pageContentSummary: 'Form for adding a custom family puree, solid food, or snack recipe to the Recipe Library.' };
      case 'ai-meal-planner':
        return { pageTitle: 'AI Weekly Meal Planner', pageContentSummary: `AI-powered 7-day meal schedule and localized grocery list builder tailored to ${babyLabel}.` };
      case 'journal':
        return { pageTitle: 'Baby Journal & Growth', pageContentSummary: `Baby Journal for ${babyLabel} showing daily meals (${loggedMeals.length}), diapers (${diaperLogs.length}), moods/notes (${loggedMoods.length}), Caregiver Shift & Handover Records for Parents & Family, Growth Charts, and AI Storybook.` };
      case 'activities':
        return { pageTitle: 'Growth Activities', pageContentSummary: `Daily baby growth quests, developmental milestones, language quests, and activity timer for ${babyLabel}.` };
      case 'community':
        return { pageTitle: 'Community & Marketplace', pageContentSummary: 'Community Support Hub featuring parent forums, live chat rooms, Care Services & Goods Marketplace (post goods for sale or needed, chat to negotiate, settle privately), and Free Gifts (give or receive free goods and services directly onto posted needs or gift listings).' };
      case 'local-directories':
        return { pageTitle: 'Local Care Directories', pageContentSummary: 'Searchable directory of nearby maternity hospitals, pediatric clinics, pharmacies, plus access to the Global Baby Name Directory tab.' };
      case 'baby-names':
        return { pageTitle: 'Global Baby Names', pageContentSummary: 'Global Baby Name Directory & Firestore Community Additions where users browse meanings, cultural origins, and see who suggested each added name ("Suggested by [Name]").' };
      case 'mother-care':
        return { pageTitle: 'Mother Care', pageContentSummary: 'Postpartum recovery & Omugwo maternal nourishment workspace tracking mom meals, warm broths, hydration, and wellness tips.' };
      case 'monitor':
        return { pageTitle: 'Live Baby Monitor', pageContentSummary: `Real-time Live Baby Monitor for pairing a crib station and parent viewer for ${babyLabel}.` };
      case 'settings':
        return { pageTitle: 'Settings & Account', pageContentSummary: 'Profile settings for Guardian & Baby, Email/Password & Google account sign-in/linking, Village Mode live Firestore sync & access permissions, and privacy audit logs.' };
      case 'notifications':
        return { pageTitle: 'Notifications', pageContentSummary: 'Care alerts, vaccine reminders, and Village activity notifications.' };
      case 'reminders':
        return { pageTitle: 'Care Reminders', pageContentSummary: 'Scheduled feeding, nap, and medication alarm manager.' };
      case 'user-guide':
        return { pageTitle: 'App User Guide', pageContentSummary: 'Comprehensive walkthrough of how to register and use every feature in Ama Baby.' };
      case 'safety-guide':
        return { pageTitle: 'Infant Safety Guide', pageContentSummary: 'Practical infant safety guidelines, safe sleep checklist, choking first aid, and emergency readiness.' };
      case 'blog':
        return { pageTitle: 'Parenting Blog', pageContentSummary: 'Engaging, entertaining, and educational stories and articles on infant feeding, sleep rhythms, allergies, and real-life parenting.' };
      case 'blog-article':
        return selectedBlogArticle
          ? { pageTitle: selectedBlogArticle.title, pageContentSummary: `Reading article: "${selectedBlogArticle.title}".` }
          : { pageTitle: 'Parenting Article', pageContentSummary: 'Reading an Ama Baby parenting article.' };
      case 'about':
        return { pageTitle: 'About Ama Baby', pageContentSummary: 'Mission, heritage, and story behind Ama Baby Companion.' };
      case 'contact':
        return { pageTitle: 'Contact & Support', pageContentSummary: 'Help and support contact page for Ama Baby families.' };
      case 'legal-terms':
        return { pageTitle: 'Terms & Privacy', pageContentSummary: 'Privacy Policy, Terms of Use, and data protection standards.' };
      case 'admin-studio':
        return { pageTitle: 'Super Admin Studio', pageContentSummary: 'Ama Baby Super Admin Studio for editorial blog writing, no-code content page management, community moderation, and AI-assisted dispute resolution.' };
      default:
        return { pageTitle: 'Ama Baby', pageContentSummary: 'Ama Baby parenting and infant care companion.' };
    }
  };

  const currentPageContext = getCurrentPageContext();

  const renderActivityTracker = (initialTab: 'sleep' | 'cry') => (
    <ActivityTracker
      loggedMoods={loggedMoods}
      setLoggedMoods={setLoggedMoods}
      scheduledActivities={scheduledActivities}
      setScheduledActivities={setScheduledActivities}
      vaccineSchedule={vaccineSchedule}
      setVaccineSchedule={setVaccineSchedule}
      babyName={babyName}
      babyAge={babyAge}
      loggedMeals={loggedMeals}
      diaperLogs={diaperLogs}
      onNavigate={handleNavigate}
      initialTab={initialTab}
      isPremium={isPremium}
      setIsSubscriptionModalOpen={setIsSubscriptionModalOpen}
      memories={memories}
      setMemories={setMemories}
      observationLogs={observationLogs}
      userRole={userRole}
      parentName={parentName}
      currentUser={currentUser}
      sleepLogs={sleepLogs}
      setSleepLogs={setSleepLogs}
      sunlightToday={sunlightToday}
      setSunlightToday={setSunlightToday}
      hygieneLog={hygieneLog}
      setHygieneLog={setHygieneLog}
      teethingMap={teethingMap}
      setTeethingMap={setTeethingMap}
      isSuperAdmin={isSuperAdmin}
    />
  );

  return (
    <div className={`min-h-screen bg-background font-sans text-gray-900 w-full max-w-7xl mx-auto relative overflow-x-clip transition-all duration-300 ${activeScreen === 'admin-studio' ? '' : 'pb-28 md:pb-32'}`}>
      {hasQuotaExceeded && (
        <div className="bg-sky-50 border-b border-sky-200 text-sky-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-[200] shadow-sm flex items-center justify-center gap-2">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-sky-950 hover:text-sky-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setHasQuotaExceeded(false)}
            className="text-sky-800 hover:text-sky-950 text-xs font-bold border-none bg-transparent cursor-pointer ml-2"
          >
            ✕
          </button>
        </div>
      )}
      <React.Suspense
        fallback={
          <div className="min-h-[50vh] flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
      {activeScreen === 'admin-studio' ? (
        <div key="admin-studio" className="min-h-screen">
          <SuperAdminStudio
            currentUser={currentUser}
            superAdminToken={superAdminToken}
            isServerSuperAdmin={serverAdminStatus.isSuperAdmin}
            isVerifiedFirebaseSuperAdmin={serverAdminStatus.isVerifiedFirebaseSuperAdmin}
            onRefreshAdminStatus={refreshAdminStatus}
            onSetSuperAdminToken={updateSuperAdminToken}
            cmsArticles={cmsArticles}
            cmsPages={cmsPages}
            onCmsUpdated={reloadCmsContent}
            onBack={() => handleBackFromPublicPage('home')}
            onNavigateApp={(screen, data) => handleNavigate(screen, data)}
          />
        </div>
      ) : (
      <AnimatePresence mode="wait">
        {activeScreen === 'home' && (
          <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Dashboard
              isPremium={isPremium}
              setIsSubscriptionModalOpen={setIsSubscriptionModalOpen}
              onNavigate={handleNavigate}
              babyName={babyName}
              parentName={parentName} 
              fluidMl={fluidMl}
              fluidTarget={fluidTarget}
              currentMood={derivedMood}
              currentFood={derivedFood}
              scheduledMeals={scheduledMeals}
              scheduledActivities={scheduledActivities}
              scheduledMeds={scheduledMeds}
              setScheduledMeals={setScheduledMeals}
              setScheduledActivities={setScheduledActivities}
              setScheduledMeds={setScheduledMeds}
              activities={activities}
              dailyStreak={dailyStreak}
              allTimePoints={allTimePoints}
              onToggleActivity={handleToggleActivity}
              currentUser={currentUser}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              isSyncing={isSyncing}
              isOnline={isOnline}
              babyAge={babyAge}
              setBabyAge={setBabyAge}
              vaccineSchedule={vaccineSchedule}
              setVaccineSchedule={setVaccineSchedule}
              allMeals={[...MOCK_MEALS, ...personalRecipes]}
              userRole={userRole}
              babyProfiles={babyProfiles}
              activeBabyId={activeBabyId}
              onSelectBaby={handleSelectBaby}
              onAddBaby={handleAddBaby}
              onUpdateBaby={handleUpdateBaby}
              onDeleteBaby={handleDeleteBaby}
              loggedMeals={loggedMeals}
              setLoggedMeals={setLoggedMeals}
              feedingLogs={feedingLogs}
              setFeedingLogs={setFeedingLogs}
              sleepLogs={sleepLogs}
              setSleepLogs={setSleepLogs}
              diaperLogs={diaperLogs}
              setDiaperLogs={setDiaperLogs}
              setFluidMl={setFluidMl}
              observationLogs={observationLogs}
              setObservationLogs={setObservationLogs}
              memories={memories}
              setMemories={setMemories}
              isSuperAdmin={isSuperAdmin}
              villageConnections={isSuperAdmin ? [] : villageConnections}
              activeVillageToken={isSuperAdmin ? '' : activeVillageToken}
              onSwitchVillage={isSuperAdmin ? undefined : handleSwitchVillage}
              onCreateOwnBabyHub={isSuperAdmin ? undefined : handleCreateOwnBabyHub}
              onConnectVillageToken={isSuperAdmin ? undefined : handleConnectVillageToken}
              unreadNotificationsCount={notifications.filter((n) => !n?.read).length}
            />
          </motion.div>
        )}
        {activeScreen === 'feeding' && (
          <motion.div key="feeding" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <FeedingTracker 
              fluidMl={fluidMl} 
              fluidTarget={fluidTarget}
              onSetTarget={setFluidTarget}
              onAddFluid={(amount) => setFluidMl(prev => Math.min(fluidTarget + 500, prev + (amount || 50)))}
              onRemoveFluid={(amount) => setFluidMl(prev => Math.max(0, prev - (amount || 0)))}
              scheduledMeals={scheduledMeals}
              setScheduledMeals={setScheduledMeals}
              onNavigate={handleNavigate}
              allergenMatrix={allergenMatrix}
              setAllergenMatrix={setAllergenMatrix}
              loggedMeals={loggedMeals}
              feedingLogs={feedingLogs}
              setFeedingLogs={setFeedingLogs}
              userRole={userRole}
              initialTab={feedingTrackerTab}
              onTabChange={setFeedingTrackerTab}
              isAuthenticated={isAuthenticated || isSuperAdmin}
              foodSafetyOverride={cmsPages['food-safety']}
              isSuperAdmin={isSuperAdmin}
              onEditFoodSafety={() => setEditingCmsPageId('food-safety')}
            />
          </motion.div>
        )}
        {activeScreen === 'recipes' && (
          <motion.div key="recipes" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <RecipeLibrary onNavigate={handleNavigate} personalRecipes={personalRecipes} />
          </motion.div>
        )}
        {activeScreen === 'journal' && (
          <motion.div key="journal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Journal
              isPremium={isPremium}
              setIsSubscriptionModalOpen={setIsSubscriptionModalOpen}
              onNavigate={handleNavigate}
              navData={navData}
              allMeals={[...MOCK_MEALS, ...personalRecipes]}
              scheduledMeals={scheduledMeals} 
              scheduledActivities={scheduledActivities} 
              scheduledMeds={scheduledMeds} 
              loggedMeals={loggedMeals}
              feedingLogs={feedingLogs}
              setFeedingLogs={setFeedingLogs}
              observationLogs={observationLogs}
              setObservationLogs={setObservationLogs}
              setScheduledMeals={setScheduledMeals}
              setScheduledActivities={setScheduledActivities}
              setScheduledMeds={setScheduledMeds}
              setLoggedMeals={setLoggedMeals}
              weeklyPlan={weeklyPlan}
              setWeeklyPlan={setWeeklyPlan}
              groceryChecked={groceryChecked}
              setGroceryChecked={setGroceryChecked}
              diaperLogs={diaperLogs}
              setDiaperLogs={setDiaperLogs}
              babyName={babyName}
              setBabyName={setBabyName}
              parentName={parentName}
              setParentName={setParentName}
              growthLogs={growthLogs}
              setGrowthLogs={setGrowthLogs}
              allergenMatrix={allergenMatrix}
              setFluidMl={setFluidMl}
              loggedMoods={loggedMoods}
              setLoggedMoods={setLoggedMoods}
              memories={memories}
              setMemories={setMemories}
              onDeleteMemory={userRole === 'admin' ? handleDeleteMemory : undefined}
              setAllTimePoints={setAllTimePoints}
              setDailyStreak={setDailyStreak}
              setLastQuestDate={setLastQuestDate}
              setLastStreakDate={setLastStreakDate}
              setActivities={setActivities}
              fluidMl={fluidMl}
              fluidTarget={fluidTarget}
              activities={activities}
              dailyStreak={dailyStreak}
              vaccineSchedule={vaccineSchedule}
              setVaccineSchedule={setVaccineSchedule}
              reminders={reminders}
              setReminders={setReminders}
              userRole={userRole}
              currentUser={currentUser}
              isSuperAdmin={isSuperAdmin}
            />
          </motion.div>
        )}
        {activeScreen === 'sleep' && (
          <motion.div key="sleep" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {renderActivityTracker('sleep')}
          </motion.div>
        )}
        {activeScreen === 'monitor' && (
          <motion.div key="monitor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <BabyMonitor 
              onBack={() => setActiveScreen('home')} 
              onOpenSettings={() => handleNavigate('settings')}
              villageToken={isSuperAdmin ? undefined : (activeVillageToken || localStorage.getItem('ama_village_sync_token') || undefined)}
              babyName={babyName}
              babyAge={babyAge}
              parentName={parentName}
              userRole={userRole}
              isSuperAdmin={isSuperAdmin}
            />
          </motion.div>
        )}
        {activeScreen === 'recipe-detail' && selectedMeal && (
          <motion.div key="recipe-detail" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <RecipeDetail 
              meal={selectedMeal} 
              babyName={babyName}
              onBack={() => {
                setActiveScreen('recipes');
                setAutoOpenLogModal(false);
              }} 
              autoOpenLog={autoOpenLogModal}
              onLog={(details) => {
                const newLog = {
                  ...selectedMeal,
                  logType: details.type,
                  logTime: details.time,
                  appetising: details.appetising,
                  taste: details.taste,
                  acceptance: details.acceptance,
                  satisfaction: details.satisfaction,
                  notes: details.notes,
                  consistency: details.consistency,
                  newFood: details.newFood,
                  allergyReaction: details.allergyReaction,
                  allergyNotes: details.allergyNotes,
                  timestamp: new Date().toISOString()
                };
                setLoggedMeals(prev => [...prev, newLog]);
                setAutoOpenLogModal(false);
                setActiveScreen('home');
              }}
              onSchedule={(meal) => {
                handleNavigate('journal', { type: 'meal', meal });
              }}
            />
          </motion.div>
        )}
        {activeScreen === 'add-recipe' && (
          <motion.div key="add-recipe" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <AddRecipeScreen 
            onBack={() => setActiveScreen('recipes')}
            onSave={(recipe) => {
              const recipeStageMap: Record<string, Meal['stage']> = {
                Purees: 'First Purees',
                Solids: 'Soft Solids',
              };
              const newRecipe: Meal = {
                id: `personal-${Date.now()}`,
                ...recipe,
                image: 'https://picsum.photos/seed/recipe/400/300',
                time: '20m',
                stage: recipeStageMap[recipe.category] || 'Finger Foods',
                type: recipe.category === 'Snacks' ? 'snack' : 'lunch',
                nutrients: [
                  { label: 'Protein', value: '2g' },
                  { label: 'Carbs', value: '15g' }
                ]
              };
              setPersonalRecipes(prev => [...prev, newRecipe]);
              setActiveScreen('recipes');
            }}
          />
          </motion.div>
        )}
        {activeScreen === 'activities' && (
          <motion.div key="activities" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <ActivitiesScreen 
            onBack={() => setActiveScreen('home')} 
            growthLogs={growthLogs}
            setGrowthLogs={setGrowthLogs}
            activities={activities}
            setActivities={setActivities}
            dailyStreak={dailyStreak}
            lastStreakDate={lastStreakDate}
            allTimePoints={allTimePoints}
            setAllTimePoints={setAllTimePoints}
            onToggleActivity={handleToggleActivity}
            checkedMilestones={checkedMilestones}
            setCheckedMilestones={setCheckedMilestones}
            questTimeToday={questTimeToday}
            setQuestTimeToday={setQuestTimeToday}
            questLogs={questLogs}
            setQuestLogs={setQuestLogs}
            readingLogs={readingLogs}
            setReadingLogs={setReadingLogs}
            babyName={babyName}
            babyAge={babyAge}
            parentName={parentName}
            currentUser={currentUser}
            userRole={userRole}
            initialSection={navData?.section}
          />
          </motion.div>
        )}
        {activeScreen === 'notifications' && (
          <motion.div key="notifications" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <NotificationsScreen 
              onBack={() => setActiveScreen('home')} 
              notifications={notifications}
              setNotifications={setNotifications}
            />
          </motion.div>
        )}
        {activeScreen === 'reminders' && (
          <motion.div key="reminders" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <RemindersScreen 
              reminders={reminders} 
              setReminders={setReminders} 
              onBack={() => setActiveScreen('home')} 
              setNotifications={setNotifications}
              userRole={userRole}
            />
          </motion.div>
        )}
        {activeScreen === 'settings' && (
          <motion.div key="settings" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <SettingsScreen 
              isPremium={isPremium}
              setIsSubscriptionModalOpen={setIsSubscriptionModalOpen}
              onBack={() => setActiveScreen('home')}
              currentUser={currentUser}
              onGoogleSignIn={handleGoogleSignIn}
              onOpenAuthModal={isSuperAdmin ? undefined : () => setIsAuthModalOpen(true)}
              onSignOut={handleSignOut}
              babyName={babyName}
              setBabyName={setBabyName}
              babyAge={babyAge}
              setBabyAge={setBabyAge}
              babyDob={babyDob}
              setBabyDob={setBabyDob}
              parentName={parentName}
              setParentName={setParentName}
              parentDob={parentDob}
              setParentDob={setParentDob}
              zeroThirdPartyTracking={zeroThirdPartyTracking}
              setZeroThirdPartyTracking={setZeroThirdPartyTracking}
              auditLogs={auditLogs}
              onDeleteAccount={handleDeleteAccount}
              onDeleteChildLogs={handleDeleteChildLogs}
              isOnline={isOnline}
              addAuditLog={addAuditLog}
              isSuperAdmin={isSuperAdmin}
              userRole={userRole}
              villageMembers={isSuperAdmin ? [] : villageMembers}
              activeVillageToken={isSuperAdmin ? '' : activeVillageToken}
              villageOwnerId={isSuperAdmin ? '' : villageOwnerId}
              villageConnections={isSuperAdmin ? [] : villageConnections}
              onSwitchVillage={isSuperAdmin ? undefined : handleSwitchVillage}
              onCreateOwnBabyHub={isSuperAdmin ? undefined : handleCreateOwnBabyHub}
              onRemoveVillageConnection={isSuperAdmin ? undefined : handleRemoveVillageConnection}
              onConnectVillageToken={isSuperAdmin ? undefined : handleConnectVillageToken}
              onChangeMemberAccess={isSuperAdmin ? undefined : handleChangeMemberAccess}
              onNavigate={(screen) => handleNavigate(screen)}
            />
          </motion.div>
        )}

        {/* AI Weekly Solid Meal & Localized Grocery Planner */}
        {activeScreen === 'ai-meal-planner' && (
          <motion.div key="ai-meal-planner" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="p-4 sm:p-6 md:p-8 lg:p-10 pb-32 max-w-4xl mx-auto">
            <AiMealPlanner 
              onClose={() => setActiveScreen('home')}
              babyName={babyName}
              babyAge={babyAge}
              allergenMatrix={allergenMatrix}
              isPremium={isPremium}
              onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
              onApplyToWeeklyPlan={(plan) => {
                setWeeklyPlan(plan);
              }}
            />
          </motion.div>
        )}

        {/* AI Baby Cry Acoustic Analyzer - Integrated into Activity Tracker */}
        {activeScreen === 'cry-analyzer' && (
          <motion.div key="cry-analyzer-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {renderActivityTracker('cry')}
          </motion.div>
        )}

        {/* In-App User Guide Screen */}
        {activeScreen === 'user-guide' && (
          <motion.div key="user-guide" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="p-4 sm:p-6 pb-28 max-w-4xl mx-auto">
            <AppUserGuide 
              onClose={() => {
                if (isSuperAdmin || (isAuthenticated && localStorage.getItem('ama_onboarded') === 'true')) {
                  handleNavigate('home');
                } else {
                  handleNavigate('landing');
                }
              }} 
              onNavigateToScreen={(screen) => handleNavigate(screen)}
              cmsOverride={cmsPages['user-guide']}
              isSuperAdmin={isSuperAdmin}
              onEditPage={() => setEditingCmsPageId('user-guide')}
            />
          </motion.div>
        )}

        {/* Full Page Legal Terms & Privacy Screen */}
        {activeScreen === 'legal-terms' && (
          <motion.div key="legal-terms" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="p-4 sm:p-6 pb-28 max-w-5xl mx-auto">
            <LegalTermsScreen
              onBack={() => handleBackFromPublicPage('settings')}
              onNavigate={handleNavigate}
              initialTab={legalTermsTab}
              cmsOverride={cmsPages['legal-terms']}
              isSuperAdmin={isSuperAdmin}
              onEditPage={() => setEditingCmsPageId('legal-terms')}
            />
          </motion.div>
        )}

        {/* Blog Hub (Publicly Accessible, SEO & AdSense Ready) */}
        {activeScreen === 'blog' && (
          <motion.div key="blog" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="min-h-screen">
            <BlogScreen 
              isPremium={isPremium}
              articles={mergedBlogArticles}
              isSuperAdmin={isSuperAdmin}
              onOpenBlogEditor={() => {
                setArticleToEdit(null);
                setBlogEditorOpen(true);
              }}
              onEditArticle={(art) => {
                const match = cmsArticles.find((a) => a.slug === art.slug || a.id === art.id);
                setArticleToEdit(match || blogArticleToCmsRecord(art));
                setBlogEditorOpen(true);
              }}
              onSelectArticle={(art) => {
                setSelectedBlogArticle(art);
                syncBrowserUrlForScreen('blog-article', art.slug);
                setActiveScreen('blog-article');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onBack={() => handleBackFromPublicPage('home')}
              onNavigateApp={(screen) => handleNavigate(screen)}
            />
          </motion.div>
        )}

        {/* Individual Blog Article View */}
        {activeScreen === 'blog-article' && selectedBlogArticle && (
          <motion.div key="blog-article" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="min-h-screen">
            <BlogArticleDetail 
              article={selectedBlogArticle}
              articles={mergedBlogArticles}
              isPremium={isPremium}
              isSuperAdmin={isSuperAdmin}
              onEditArticle={(art) => {
                const match = cmsArticles.find((a) => a.slug === art.slug || a.id === art.id);
                setArticleToEdit(match || blogArticleToCmsRecord(art));
                setBlogEditorOpen(true);
              }}
              onBack={() => {
                handleNavigate('blog');
              }}
              onSelectArticle={(art) => {
                setSelectedBlogArticle(art);
                syncBrowserUrlForScreen('blog-article', art.slug);
              }}
              onNavigateApp={(screen) => handleNavigate(screen)}
            />
          </motion.div>
        )}

        {/* AdSense Compliant Landing Page */}
        {activeScreen === 'landing' && (
          <motion.div key="landing" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="pb-28">
            <LandingPage 
              cmsOverride={cmsPages.landing}
              isSuperAdmin={isSuperAdmin}
              onEditPage={() => setEditingCmsPageId('landing')}
              onGetStarted={() => {
                if (!isAuthenticated && !isSuperAdmin) {
                  setShowOnboarding(true);
                  setActiveScreen('home');
                } else {
                  setActiveScreen('home');
                }
              }} 
              onNavigate={handleNavigate} 
            />
          </motion.div>
        )}

        {/* About Us Screen */}
        {activeScreen === 'about' && (
          <motion.div key="about" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="min-h-screen">
            <AboutScreen 
              cmsOverride={cmsPages.about}
              isSuperAdmin={isSuperAdmin}
              onEditPage={() => setEditingCmsPageId('about')}
              onBack={() => handleBackFromPublicPage('home')}
              onNavigateApp={(screen) => handleNavigate(screen)}
            />
          </motion.div>
        )}

        {/* Contact Us Screen */}
        {activeScreen === 'contact' && (
          <motion.div key="contact" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="min-h-screen">
            <ContactScreen 
              cmsOverride={cmsPages.contact}
              isSuperAdmin={isSuperAdmin}
              onEditPage={() => setEditingCmsPageId('contact')}
              onBack={() => handleBackFromPublicPage('home')}
              onNavigateApp={(screen) => handleNavigate(screen)}
            />
          </motion.div>
        )}

        {/* Community Support: Online Forum, Parent & Care Provider Network, Live Chat & Specialist Q&A */}
        {activeScreen === 'community' && (
          <motion.div key="community" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="min-h-screen">
            <CommunitySupportScreen
              onBack={() => handleNavigate('home')}
              parentName={parentName}
              babyName={babyName}
              babyAge={babyAge}
              userId={currentUser?.uid}
              onNavigate={(screen) => handleNavigate(screen)}
              isSuperAdmin={isSuperAdmin}
              onOpenAdminStudio={() => handleNavigate('admin-studio')}
            />
          </motion.div>
        )}

        {/* Unified Care & Baby Name Directories */}
        {(activeScreen === 'local-directories' || activeScreen === 'baby-names') && (
          <motion.div key="local-directories" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="min-h-screen">
            <LocalDirectoriesScreen
              onBack={() => setActiveScreen('home')}
              onNavigate={handleNavigate}
              onOpenAuthModal={isSuperAdmin ? undefined : () => setIsAuthModalOpen(true)}
              parentName={parentName}
              initialTab={activeScreen === 'baby-names' ? 'baby-names' : 'hospitals'}
              scheduledActivities={scheduledActivities}
              setScheduledActivities={setScheduledActivities}
              isSuperAdmin={isSuperAdmin}
            />
          </motion.div>
        )}

        {activeScreen === 'safety-guide' && (
          <motion.div key="safety-guide" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="min-h-screen">
            <SafetyGuideScreen 
              cmsOverride={cmsPages['safety-guide']}
              isSuperAdmin={isSuperAdmin}
              onEditPage={() => setEditingCmsPageId('safety-guide')}
              onBack={() => handleBackFromPublicPage('home')}
              onNavigateApp={(screen) => handleNavigate(screen)}
              onConnectMealSafety={() => {
                setFeedingTrackerTab('guide');
                setActiveScreen('feeding');
              }}
            />
          </motion.div>
        )}

        {activeScreen === 'mother-care' && (
          <motion.div key="mother-care" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="min-h-screen">
            <MotherCareScreen onBack={() => setActiveScreen('home')} parentName={parentName} />
          </motion.div>
        )}

      </AnimatePresence>
      )}
      </React.Suspense>

      {/* Bottom Navigation: Clean 5 Core Baby Care Tabs */}
      {(isAuthenticated || isSuperAdmin) && activeScreen !== 'landing' && activeScreen !== 'blog' && activeScreen !== 'blog-article' && activeScreen !== 'user-guide' && activeScreen !== 'safety-guide' && activeScreen !== 'legal-terms' && activeScreen !== 'about' && activeScreen !== 'contact' && activeScreen !== 'admin-studio' && (
        <nav className="fixed bottom-0 sm:bottom-4 left-0 right-0 w-full max-w-lg sm:max-w-xl md:max-w-2xl mx-auto bg-white/95 backdrop-blur-xl border border-gray-200/80 rounded-t-3xl sm:rounded-full px-3 sm:px-6 py-2 sm:py-2.5 flex justify-around items-center z-40 shadow-xl shadow-gray-900/10 transition-all">
          <NavButton active={activeScreen === 'home'} icon={<Home />} label="Dashboard" onClick={() => setActiveScreen('home')} />
          <NavButton active={activeScreen === 'feeding'} icon={<Utensils />} label="Meal Log" onClick={() => setActiveScreen('feeding')} />
          <NavButton active={activeScreen === 'sleep' || activeScreen === 'activity'} icon={<ActivityIcon />} label="Activity" onClick={() => setActiveScreen('sleep')} />
          <NavButton active={activeScreen === 'recipes'} icon={<BookOpen />} label="Recipes" onClick={() => setActiveScreen('recipes')} />
          <NavButton active={activeScreen === 'journal'} icon={<Calendar />} label="Journal" onClick={() => setActiveScreen('journal')} />
        </nav>
      )}

      {/* Direct QR Sync Modal Overlay */}
      <AnimatePresence>
        {isQrModalOpen && !isSuperAdmin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="bg-white rounded-[48px] p-8 max-w-sm w-full border border-gray-100 shadow-2xl space-y-6 relative overflow-hidden"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-serif font-black text-gray-800">
                  {userRole === 'admin' ? 'Multi-Device Sync' : 'Join Care Village'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 font-bold flex items-center justify-center cursor-pointer transition-colors"
                >
                  ✕
                </button>
              </div>

              {userRole === 'admin' ? (
                <>
                  <p className="text-xs text-muted leading-relaxed">
                    Share your encrypted Village invite link or scan this QR code from a partner or caregiver&apos;s device.
                  </p>

                  {/* QR Image display */}
                  <div className="flex flex-col items-center justify-center space-y-4 p-4 bg-gray-50 rounded-3xl">
                    <div className="bg-white p-3 rounded-2xl shadow-sm border border-gray-100">
                      <OfflineQrCode
                        value={getSyncLink()}
                        size={192}
                        alt="Care Village invite QR code"
                      />
                    </div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Scan with partner&apos;s camera</span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted leading-relaxed">
                  Only the child&apos;s Parent shares invite links. Paste a new Village invite link below to join another baby&apos;s hub.
                </p>
              )}

              <div className="space-y-2.5">
                {userRole === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      const link = getSyncLink();
                      navigator.clipboard?.writeText(link).catch(() => {});
                      showAppToast('Village invite link copied to clipboard!', 'success');
                    }}
                    className="w-full py-3 rounded-2xl bg-primary text-white font-bold text-xs uppercase tracking-wider shadow-md hover:opacity-90 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5 border-none"
                  >
                    <Link className="w-3.5 h-3.5" />
                    <span>Copy Village Sync Link</span>
                  </button>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={qrPasteInput}
                    onChange={(e) => setQrPasteInput(e.target.value)}
                    placeholder="Paste Village invite link (#role=...&village=...)"
                    className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-800 outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const pasted = qrPasteInput.trim();
                      if (!pasted) return;
                      const parsedVillage = extractVillageInviteFromInput(pasted);
                      if (parsedVillage.villageToken) {
                        const existingConn = villageConnections.find((c) => c.villageToken === parsedVillage.villageToken);
                        const inviteRole = parsedVillage.role || (existingConn && existingConn.role !== 'admin' ? existingConn.role : undefined);
                        if (!inviteRole) {
                          showAppToast('Please paste the full Village invite link (containing the Family or Caregiver role).', 'error');
                          return;
                        }
                        handleConnectVillageToken(
                          parsedVillage.villageToken,
                          inviteRole,
                          parsedVillage.babyName || undefined,
                          undefined,
                          parsedVillage.ownerId || undefined
                        );
                        setQrPasteInput('');
                        setIsQrModalOpen(false);
                        showAppToast('Connecting to Village Care Hub...', 'success');
                        if (!currentUser) setIsAuthModalOpen(true);
                        return;
                      }
                      let hashData = pasted;
                      if (pasted.includes('#sync=')) {
                        hashData = pasted.split('#sync=')[1];
                      }
                      try {
                        const parsed = decodeSyncHashPayload(hashData);
                        if (parsed?.babyName) {
                          const success = applySyncData(parsed);
                          if (success) {
                            showAppToast('Sync applied! Baby logs and status are updated.', 'success');
                            setQrPasteInput('');
                            setIsQrModalOpen(false);
                          } else {
                            showAppToast('Failed to apply sync data.', 'error');
                          }
                        } else {
                          showAppToast('Invalid sync payload structure.', 'error');
                        }
                      } catch {
                        showAppToast('Invalid Village link or sync code format.', 'error');
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-gray-900 hover:bg-black text-white font-bold text-xs uppercase tracking-wider border-none cursor-pointer shrink-0"
                  >
                    Connect
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Auth-First 2-Step Onboarding Overlay (No Guest / Anonymous Access) */}
      {!isSuperAdmin && (showOnboarding || !isAuthenticated) && activeScreen !== 'landing' && activeScreen !== 'blog' && activeScreen !== 'blog-article' && activeScreen !== 'about' && activeScreen !== 'contact' && activeScreen !== 'user-guide' && activeScreen !== 'safety-guide' && activeScreen !== 'legal-terms' && activeScreen !== 'admin-studio' && !(activeScreen === 'feeding' && feedingTrackerTab === 'guide') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/45 backdrop-blur-md overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-[36px] border border-solid border-gray-100 shadow-2xl p-6 sm:p-8 space-y-5 text-center relative"
          >
            {(() => {
              const parsedInput = extractVillageInviteFromInput(onboardingVillageInviteInput);
              const urlInvite = parseVillageInviteFromUrl();
              const resolvedToken = parsedInput.villageToken || urlInvite.villageToken;
              const resolvedRole = resolveInviteRoleFromInputs(parsedInput, urlInvite, onboardingVillageInviteInput);
              const resolvedBaby = parsedInput.babyName || urlInvite.babyName;
              const hasPendingInviteBanner = Boolean(resolvedToken && resolvedRole);
              const isAuthedStep = isAuthenticated;

              return (
                <>
                  {!isAuthedStep && (
                    <div className="flex justify-end relative z-10 -mb-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowOnboarding(false);
                          setActiveScreen('landing');
                        }}
                        className="text-[11px] font-bold text-gray-400 hover:text-gray-700 bg-transparent border-none cursor-pointer px-2 py-1"
                      >
                        ✕ Back to Home
                      </button>
                    </div>
                  )}
                  <div className="space-y-1.5 relative z-10">
                    <h2 className="text-2xl font-serif font-black text-gray-800 leading-tight">Welcome to Ama Baby</h2>
                    <p className="text-xs text-gray-500 font-medium leading-relaxed">
                      {isAuthedStep
                        ? 'Select your role and confirm your details.'
                        : 'Sign in or register to continue.'}
                    </p>
                  </div>

                  {hasPendingInviteBanner && (
                    <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-left relative z-10">
                      <p className="text-[11px] font-black text-emerald-900">
                        Invited to {resolvedBaby || 'Baby'}&apos;s Care Village
                      </p>
                      <p className="text-[10px] text-emerald-700 mt-0.5">
                        Assigned Role: {resolvedRole === 'nanny' ? 'Caregiver / Nanny' : 'Family Member / Partner'}
                      </p>
                    </div>
                  )}

                  {ageGateError && (
                    <div className="p-3.5 bg-red-50 rounded-2xl border border-solid border-red-200 text-left text-red-800 text-xs font-bold leading-relaxed relative z-10">
                      ⚠️ {ageGateError}
                    </div>
                  )}

                  {onboardingAuthStatus && (
                    <div className="p-3.5 bg-emerald-50 rounded-2xl border border-solid border-emerald-200 text-left text-emerald-800 text-xs font-bold leading-relaxed relative z-10">
                      ✓ {onboardingAuthStatus}
                    </div>
                  )}

                  {!isAuthedStep && (
                    <div className="space-y-3.5 pt-1 text-left relative z-10">
                      <button
                        type="button"
                        disabled={isOnboardingAuthLoading}
                        onClick={handleOnboardingGoogleAuth}
                        className="w-full py-3 px-4 rounded-2xl font-bold text-xs cursor-pointer border-2 border-solid border-gray-200 transition-all bg-white text-gray-800 hover:bg-gray-50 flex items-center justify-center gap-2 shadow-2xs disabled:opacity-50"
                      >
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                        </svg>
                        <span>Continue with Google</span>
                      </button>

                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-px bg-gray-200" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">or with email</span>
                        <div className="flex-1 h-px bg-gray-200" />
                      </div>

                      <div className="grid grid-cols-2 gap-1 p-1 bg-gray-100 rounded-2xl">
                        <button
                          type="button"
                          onClick={() => { setOnboardingAuthMode('signup'); setAgeGateError(''); }}
                          className={`py-2 rounded-xl text-xs font-black border-none cursor-pointer transition-all ${
                            onboardingAuthMode === 'signup' ? 'bg-white text-gray-900 shadow-2xs' : 'bg-transparent text-gray-500'
                          }`}
                        >
                          Register
                        </button>
                        <button
                          type="button"
                          onClick={() => { setOnboardingAuthMode('signin'); setAgeGateError(''); }}
                          className={`py-2 rounded-xl text-xs font-black border-none cursor-pointer transition-all ${
                            onboardingAuthMode === 'signin' ? 'bg-white text-gray-900 shadow-2xs' : 'bg-transparent text-gray-500'
                          }`}
                        >
                          Sign In
                        </button>
                      </div>

                      <form onSubmit={handleOnboardingEmailAuth} className="space-y-2.5">
                        <div className="relative">
                          <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="email"
                            autoComplete="email"
                            required
                            value={onboardingEmail}
                            onChange={(e) => setOnboardingEmail(e.target.value)}
                            placeholder="Email address *"
                            className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-10 pr-4 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
                          />
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={onboardingPassword}
                            onChange={(e) => setOnboardingPassword(e.target.value)}
                            placeholder="Password (min. 6 characters) *"
                            className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-10 pr-4 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
                          />
                        </div>
                        {onboardingAuthMode === 'signup' && (
                          <div className="relative">
                            <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={onboardingConfirmPassword}
                              onChange={(e) => setOnboardingConfirmPassword(e.target.value)}
                              placeholder="Confirm password *"
                              className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-10 pr-4 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-primary"
                            />
                          </div>
                        )}
                        <button
                          type="submit"
                          disabled={isOnboardingAuthLoading}
                          className="w-full py-3 rounded-2xl font-black text-xs uppercase tracking-widest cursor-pointer border-none shadow-md transition-all bg-primary text-white hover:bg-primary/90 disabled:opacity-50"
                        >
                          {(() => {
                            if (isOnboardingAuthLoading) return 'Authenticating...';
                            return onboardingAuthMode === 'signup' ? 'Create Account & Continue' : 'Sign In & Continue';
                          })()}
                        </button>
                      </form>
                    </div>
                  )}

                  {isAuthedStep && (
                    <div className="space-y-4 text-left relative z-10">
                      <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-bold flex items-center justify-between gap-2">
                        <span className="truncate">
                          Signed in as {currentUser?.email || currentUser?.displayName}
                        </span>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          className="text-[10px] font-black text-emerald-800 underline bg-transparent border-none cursor-pointer shrink-0"
                        >
                          Switch Account
                        </button>
                      </div>

                      <div className="space-y-2">
                        <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest block pl-1">
                          How are you using Ama Baby? *
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setOnboardingAccountType('parent');
                              setAgeGateError('');
                            }}
                            className={`p-3 rounded-2xl text-left border-2 transition-all cursor-pointer ${
                              onboardingAccountType === 'parent'
                                ? 'bg-primary/5 border-primary shadow-xs'
                                : 'bg-gray-50 border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <p className="text-xs font-black text-gray-900">Parent / Guardian</p>
                            <p className="text-[10px] text-gray-500 mt-0.5 leading-snug">
                              Add my child&apos;s workspace
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOnboardingAccountType('village_member');
                              setAgeGateError('');
                            }}
                            className={`p-3 rounded-2xl text-left border-2 transition-all cursor-pointer ${
                              onboardingAccountType === 'village_member'
                                ? 'bg-emerald-50 border-emerald-600 shadow-xs'
                                : 'bg-gray-50 border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <p className="text-xs font-black text-gray-900">Joining a Village</p>
                            <p className="text-[10px] text-gray-500 mt-0.5 leading-snug">
                              Use parent invite link
                            </p>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="onboarding-parent-name" className="text-[10px] font-black text-primary uppercase tracking-widest block pl-1">
                          {onboardingAccountType === 'village_member' ? 'Your Name *' : 'Parent / Guardian Name *'}
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="onboarding-parent-name"
                            type="text"
                            value={onboardingParentName}
                            onChange={(e) => {
                              setOnboardingParentName(e.target.value);
                              setAgeGateError('');
                            }}
                            placeholder={onboardingAccountType === 'village_member' ? 'e.g. Auntie Kemi or Nana' : 'e.g. Amara Okafor'}
                            className="w-full bg-gray-50 border border-solid border-gray-200 rounded-2xl pl-10 pr-4 py-3 text-xs font-bold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-primary transition-all"
                          />
                        </div>
                      </div>

                      {onboardingAccountType === 'village_member' && (
                        <div className="space-y-1.5">
                          <label htmlFor="onboarding-village-invite" className="text-[10px] font-black text-emerald-700 uppercase tracking-widest block pl-1">
                            Village Invite Link *
                          </label>
                          <input
                            id="onboarding-village-invite"
                            type="text"
                            value={onboardingVillageInviteInput}
                            onChange={(e) => {
                              setOnboardingVillageInviteInput(e.target.value);
                              setAgeGateError('');
                            }}
                            placeholder="Paste full #role=...&village=... invite link"
                            className="w-full bg-gray-50 border border-solid border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-mono font-bold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-emerald-600 transition-all"
                          />
                        </div>
                      )}

                      <div className="space-y-1">
                        <label htmlFor="onboarding-parent-dob" className="text-[10px] font-black text-primary uppercase tracking-widest block pl-1">
                          Your Date of Birth (18+) *
                        </label>
                        <input
                          id="onboarding-parent-dob"
                          type="date"
                          value={onboardingParentDob}
                          onChange={(e) => {
                            setOnboardingParentDob(e.target.value);
                            setAgeGateError('');
                          }}
                          className="w-full bg-gray-50 border border-solid border-gray-200 rounded-2xl px-4 py-3 text-xs font-bold text-gray-800 focus:outline-none focus:border-primary transition-all"
                        />
                      </div>

                      {onboardingAccountType === 'parent' && (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100">
                            <div className="space-y-1">
                              <label htmlFor="onboarding-baby-name" className="text-[10px] font-black text-primary uppercase tracking-widest block pl-1">
                                Baby&apos;s Name
                              </label>
                              <input
                                id="onboarding-baby-name"
                                type="text"
                                value={onboardingBabyName}
                                onChange={(e) => setOnboardingBabyName(e.target.value)}
                                placeholder="e.g. Leo"
                                className="w-full bg-gray-50 border border-solid border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-primary transition-all"
                              />
                            </div>

                            <div className="space-y-1">
                              <label htmlFor="onboarding-baby-dob" className="text-[10px] font-black text-primary uppercase tracking-widest block pl-1">
                                Baby&apos;s Date of Birth
                              </label>
                              <input
                                id="onboarding-baby-dob"
                                type="date"
                                value={onboardingBabyDob}
                                onChange={(e) => {
                                  const dob = e.target.value;
                                  setOnboardingBabyDob(dob);
                                  const calculated = calculateBabyAge(dob);
                                  setOnboardingBabyAge(calculated);
                                }}
                                className="w-full bg-gray-50 border border-solid border-gray-200 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-gray-800 focus:outline-none focus:border-primary transition-all"
                              />
                            </div>
                          </div>
                          {onboardingBabyAge && onboardingBabyDob && (
                            <p className="text-[11px] text-primary font-bold pl-1 -mt-2">
                              Calculated Age: {onboardingBabyAge}
                            </p>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={handleFinishOnboarding}
                        className="w-full py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest cursor-pointer border-none shadow-lg transition-all bg-primary text-white hover:bg-primary/90"
                      >
                        Complete Setup &amp; Start Journey
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </motion.div>
        </div>
      )}

      {/* Ogoo AI Floating Assistant — Always available & page-aware throughout the entire app */}
      <VoiceAssistant 
        babyName={babyName || 'Baby'}
        babyAge={babyAge || '6 Months'}
        stage="Purees & Finger Foods"
        lastFeedStr={(() => {
          if (loggedMeals.length === 0) return 'No feed logged today';
          const lastMealDate = loggedMeals[loggedMeals.length - 1].date;
          return lastMealDate ? new Date(lastMealDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '2 hours ago';
        })()}
        lastSleepStr={(() => {
          if (sleepLogs.length === 0) return 'No sleep logged today';
          const last = sleepLogs[0] || sleepLogs[sleepLogs.length - 1];
          const mins = Number(last?.duration);
          if (Number.isFinite(mins) && mins > 0) {
            const hrs = Math.floor(mins / 60);
            const rem = mins % 60;
            return hrs > 0 ? `${hrs}h ${rem}m nap logged` : `${rem}m nap logged`;
          }
          return last?.start ? `Sleep at ${last.start}` : 'Sleep logged';
        })()}
        lastDiaperStr={diaperLogs.length > 0 ? `${diaperLogs[diaperLogs.length - 1].type || 'Wet'} diaper` : 'No diaper logged today'}
        isPremium={isPremium}
        onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
        onLogMeal={(meal) => {
          const newMeal = { id: `m-${Date.now()}`, ...meal, date: new Date().toISOString() };
          setLoggedMeals(prev => [...prev, newMeal]);
        }}
        onStartTimer={(side) => {
          const targetSide = side === 'right' ? 'right' : 'left';
          const prev = readNursingTimerState();
          const current = computeNursingDisplaySeconds(prev);
          writeNursingTimerState({
            leftAccum: current.left,
            rightAccum: current.right,
            activeSide: targetSide,
            startedAtMs: Date.now(),
          });
          setFeedingTrackerTab('today');
          setActiveScreen('feeding');
          showAppToast(`Started ${targetSide} breast nursing timer for ${babyName || 'baby'}.`, 'success');
        }}
        onAddNote={(note) => {
          const newMood = { id: `d-${Date.now()}`, date: new Date().toISOString(), mood: 'Neutral', notes: note };
          setLoggedMoods(prev => [...prev, newMood]);
        }}
        onLogSleep={(durationMinutes) => {
          const mins = Math.max(1, Number(durationMinutes) || 60);
          const now = new Date();
          const startDate = new Date(now.getTime() - mins * 60000);
          const newSleep = {
            id: `sl-${Date.now()}`,
            start: startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            end: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            duration: mins,
            quality: 'Calm',
            notes: `Logged ${mins}m nap with Ogoo`,
            date: now.toLocaleDateString(),
            timestamp: now.toISOString(),
          };
          setSleepLogs(prev => [newSleep, ...prev]);
        }}
        onLogDiaper={(type) => {
          const newDiaper = { id: `dp-${Date.now()}`, date: new Date().toISOString(), type: type || 'wet', notes: 'Logged via Ogoo' };
          setDiaperLogs(prev => [...prev, newDiaper]);
        }}
        loggedMeals={loggedMeals}
        observationLogs={observationLogs}
        loggedMoods={loggedMoods}
        diaperLogs={diaperLogs}
        vaccineSchedule={vaccineSchedule}
        memories={memories}
        activeScreen={activeScreen}
        pageTitle={currentPageContext.pageTitle}
        pageContentSummary={currentPageContext.pageContentSummary}
        isOnboarded={isSuperAdmin || (localStorage.getItem('ama_onboarded') === 'true' && !showOnboarding)}
        authStatus={(isAuthenticated || isSuperAdmin) ? 'signed_in' : 'signed_out'}
        parentName={parentName || 'Parent'}
        userRole={userRole}
        onNavigate={(screen) => handleNavigate(screen)}
        onOpenAuthModal={isSuperAdmin ? undefined : () => setIsAuthModalOpen(true)}
        hasBottomNav={Boolean((isAuthenticated || isSuperAdmin) && activeScreen !== 'landing' && activeScreen !== 'blog' && activeScreen !== 'blog-article' && activeScreen !== 'user-guide' && activeScreen !== 'safety-guide' && activeScreen !== 'legal-terms' && activeScreen !== 'about' && activeScreen !== 'contact' && activeScreen !== 'admin-studio')}
      />

      {/* Active Scheduled Alarm Modal */}
      <ActiveAlarmModal
        alarm={activeAlarm}
        onTake={handleTakeActiveAlarm}
        onSnooze={handleSnoozeActiveAlarm}
        onDismiss={handleDismissActiveAlarm}
      />

      {/* Personal Account Auth Modal (Email/Password & Google Sign-In) */}
      <AuthModal
        isOpen={isAuthModalOpen && !isSuperAdmin}
        onClose={() => setIsAuthModalOpen(false)}
        currentUser={currentUser}
        defaultParentName={parentName}
        onAdminTokenIssued={updateSuperAdminToken}
        onAuthSuccess={(user, msg) => {
          setCurrentUser(user);
          if (user.displayName && !parentName) {
            setParentName(user.displayName);
            setSafeStorageItem('parentName', sanitizeStorageText(user.displayName, 512));
          }
          void refreshAdminStatus();
          showAppToast(msg, 'success');
        }}
      />

      {/* Global Inline Toast Notification */}
      {appToast && (
        <div
          className={`fixed top-5 right-5 z-50 max-w-sm px-4 py-3 rounded-2xl shadow-lg border text-xs font-bold flex items-center gap-2 ${
            appToast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{appToast.message}</span>
        </div>
      )}

      {/* Mandatory Terms of Use & Privacy Policy Gate for Every New Device */}
      <LegalConsentModal 
        isOpen={!isSuperAdmin && showLegalConsent && activeScreen !== 'landing' && activeScreen !== 'blog' && activeScreen !== 'blog-article' && activeScreen !== 'about' && activeScreen !== 'contact' && activeScreen !== 'user-guide' && activeScreen !== 'safety-guide' && activeScreen !== 'legal-terms' && activeScreen !== 'admin-studio' && !(activeScreen === 'feeding' && feedingTrackerTab === 'guide')}
        onAccept={() => setShowLegalConsent(false)}
      />

      {/* Super Admin Live On-Page CMS Editors */}
      {editingCmsPageId && (
        <InlinePageEditor
          pageId={editingCmsPageId}
          isOpen={Boolean(editingCmsPageId)}
          onClose={() => setEditingCmsPageId(null)}
          cmsPages={cmsPages}
          onSavePage={handleSaveCmsPage}
          onResetPage={handleResetCmsPage}
        />
      )}

      {blogEditorOpen && (
        <InlineBlogEditor
          isOpen={blogEditorOpen}
          onClose={() => {
            setBlogEditorOpen(false);
            setArticleToEdit(null);
          }}
          articleToEdit={articleToEdit}
          onSaveArticle={handleSaveBlogArticle}
          onDeleteArticle={handleDeleteBlogArticle}
        />
      )}
      
    </div>
  );
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative px-2 sm:px-3.5 py-1 sm:py-2 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all cursor-pointer border-none bg-transparent shrink-0 ${
        active ? 'text-primary sm:bg-primary/10 font-bold' : 'text-gray-400 hover:text-gray-600'
      }`}
    >
      {React.cloneElement(icon as React.ReactElement<any>, { className: `w-5 h-5 shrink-0 transition-transform ${active ? 'scale-105 text-primary' : ''}` })}
      {label && <span className="text-[9px] sm:text-xs font-bold tracking-tight whitespace-nowrap leading-none">{label}</span>}
      {active && (
        <motion.div 
          layoutId="nav-indicator"
          className="absolute -bottom-0.5 sm:-bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-primary rounded-full"
        />
      )}
    </button>
  );
}