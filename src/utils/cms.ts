import { collection, getDocs, query, where } from 'firebase/firestore';
import { db, type FirebaseUser } from '../firebase';
import {
  type CmsArticleRecord,
  type CmsPageId,
  type CmsPageOverride,
} from './cmsSeeds';

import { getAdminDeviceId } from './apiClient';

export * from './cmsSeeds';

export interface SuperAdminStatusResponse {
  needsFirstRunSetup: boolean;
  sessionValid: boolean;
  isSuperAdmin: boolean;
  isVerifiedFirebaseSuperAdmin: boolean;
  needsEmailVerification: boolean;
  deviceLocked?: boolean;
  failedAttempts?: number;
  remainingAttempts?: number;
  maxAttempts?: number;
  lockedAt?: string | null;
}

export async function fetchSuperAdminStatus(token?: string | null): Promise<SuperAdminStatusResponse> {
  try {
    const headers: Record<string, string> = {
      'X-Admin-Device-Id': getAdminDeviceId(),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch('/api/admin/status', { headers });
    if (res.ok) {
      const data = await res.json();
      return {
        needsFirstRunSetup: Boolean(data?.needsFirstRunSetup),
        sessionValid: Boolean(data?.sessionValid),
        isSuperAdmin: Boolean(data?.isSuperAdmin),
        isVerifiedFirebaseSuperAdmin: Boolean(data?.isVerifiedFirebaseSuperAdmin),
        needsEmailVerification: Boolean(data?.needsEmailVerification),
        deviceLocked: Boolean(data?.deviceLocked),
        failedAttempts: typeof data?.failedAttempts === 'number' ? data.failedAttempts : 0,
        remainingAttempts: typeof data?.remainingAttempts === 'number' ? data.remainingAttempts : 3,
        maxAttempts: typeof data?.maxAttempts === 'number' ? data.maxAttempts : 3,
        lockedAt: typeof data?.lockedAt === 'string' ? data.lockedAt : null,
      };
    }
  } catch {
    // Fallback below when offline
  }
  return {
    needsFirstRunSetup: false,
    sessionValid: false,
    isSuperAdmin: false,
    isVerifiedFirebaseSuperAdmin: false,
    needsEmailVerification: false,
    deviceLocked: false,
    failedAttempts: 0,
    remainingAttempts: 3,
    maxAttempts: 3,
    lockedAt: null,
  };
}

export async function fetchPublicCmsContent(): Promise<{
  articles: CmsArticleRecord[];
  pages: Partial<Record<CmsPageId, CmsPageOverride>>;
}> {
  let articles: CmsArticleRecord[] = [];
  let pages: Partial<Record<CmsPageId, CmsPageOverride>> = {};

  try {
    const res = await fetch('/api/cms/content');
    if (res.ok) {
      const data = (await res.json()) as {
        articles?: CmsArticleRecord[];
        pages?: Partial<Record<CmsPageId, CmsPageOverride>>;
      };
      if (Array.isArray(data.articles)) articles = data.articles;
      if (data.pages && typeof data.pages === 'object') pages = data.pages;
    }
  } catch {
    // Offline or server unavailable; fall back cleanly
  }

  try {
    const articleSnap = await getDocs(
      query(collection(db, 'cms_articles'), where('status', '==', 'published'))
    );
    const byId = new Map<string, CmsArticleRecord>();
    for (const a of articles) {
      byId.set(a.id, a);
    }
    articleSnap.forEach((d) => {
      const fsArt = d.data() as CmsArticleRecord;
      const existing = byId.get(fsArt.id);
      if (!existing || new Date(fsArt.updatedAt || 0).getTime() > new Date(existing.updatedAt || 0).getTime()) {
        byId.set(fsArt.id, fsArt);
      }
    });
    articles = Array.from(byId.values());

    const pageSnap = await getDocs(collection(db, 'cms_pages'));
    pageSnap.forEach((d) => {
      const pageData = d.data() as CmsPageOverride;
      if (pageData?.pageId) {
        const existingPage = pages[pageData.pageId];
        if (
          !existingPage ||
          new Date(pageData.updatedAt || 0).getTime() > new Date(existingPage.updatedAt || 0).getTime()
        ) {
          pages[pageData.pageId] = pageData;
        }
      }
    });
  } catch {
    // Public visitors continue with API/default content if Firestore rules or network block reads
  }

  return { articles, pages };
}

export async function authenticateSuperAdminWithFirebase(
  email: string,
  password: string,
  verifyResUser?: any
): Promise<{ firebaseUser: FirebaseUser | null; verificationSent: boolean; needsGoogleOrReset: boolean }> {
  const trimmedEmail = email.trim();
  try {
    const {
      auth,
      signInWithEmailAndPassword,
      createUserWithEmailAndPassword,
      updateProfile,
      sendEmailVerification,
    } = await import('../firebase');

    try {
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      try {
        await cred.user.reload();
        await cred.user.getIdToken(true);
      } catch {
        // Non-fatal if offline
      }
      let verificationSent = false;
      if (!cred.user.emailVerified) {
        try {
          await sendEmailVerification(cred.user);
          verificationSent = true;
        } catch {
          // Non-fatal
        }
      }
      return { firebaseUser: cred.user, verificationSent, needsGoogleOrReset: false };
    } catch (signInErr: any) {
      const code = signInErr?.code || '';
      if (
        (code === 'auth/user-not-found' || code === 'auth/invalid-credential') &&
        verifyResUser
      ) {
        try {
          const created = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          try {
            await updateProfile(created.user, { displayName: 'Super Admin' });
          } catch {
            // Non-fatal
          }
          let verificationSent = false;
          try {
            await sendEmailVerification(created.user);
            verificationSent = true;
          } catch {
            // Non-fatal
          }
          return { firebaseUser: created.user, verificationSent, needsGoogleOrReset: false };
        } catch (createErr: any) {
          if (createErr?.code === 'auth/email-already-in-use') {
            return { firebaseUser: auth.currentUser, verificationSent: false, needsGoogleOrReset: true };
          }
        }
      }
      return { firebaseUser: auth.currentUser, verificationSent: false, needsGoogleOrReset: true };
    }
  } catch {
    return { firebaseUser: null, verificationSent: false, needsGoogleOrReset: false };
  }
}
