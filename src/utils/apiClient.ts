import { auth } from '../firebase';
import { createSecureId, secureRandomToken } from './ids';
import { resolveSafeApiUrl } from './safeStorage';

let inMemoryAdminToken: string | null = null;

const ADMIN_DEVICE_STORAGE_KEY = 'ama_admin_device_id';
const OFFLINE_QUEUE_STORAGE_KEY = 'ama_offline_api_queue_v1';
let fallbackInMemoryDeviceId: string | null = null;

export interface QueuedOfflineMutation {
  id: string;
  url: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: string;
  createdAt: string;
}

export function getAdminDeviceId(): string {
  const validPattern = /^[a-zA-Z0-9_-]{8,128}$/;
  try {
    const existing = localStorage.getItem(ADMIN_DEVICE_STORAGE_KEY);
    if (existing && validPattern.test(existing)) {
      return existing;
    }
  } catch {
    // Ignore storage read errors
  }

  if (fallbackInMemoryDeviceId && validPattern.test(fallbackInMemoryDeviceId)) {
    return fallbackInMemoryDeviceId;
  }

  let generated = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      generated = crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  if (!generated) {
    generated = `dev-${Date.now().toString(36)}-${secureRandomToken(10)}`;
  }

  fallbackInMemoryDeviceId = generated;
  try {
    localStorage.setItem(ADMIN_DEVICE_STORAGE_KEY, generated);
  } catch {
    // Ignore storage write errors
  }
  return generated;
}

export function setInMemoryAdminToken(token: string | null): void {
  inMemoryAdminToken = token && token.startsWith('adm.') ? token : null;
}

export function getInMemoryAdminToken(): string | null {
  return inMemoryAdminToken;
}

export async function getAuthHeaders(
  extraHeaders?: Record<string, string>,
  requestUrl?: string
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  const isAdminRoute = Boolean(
    requestUrl && (requestUrl.startsWith('/api/admin') || requestUrl.startsWith('/api/auth/super-admin'))
  );

  if (isAdminRoute) {
    headers['X-Admin-Device-Id'] = getAdminDeviceId();
  }

  if (inMemoryAdminToken && isAdminRoute) {
    headers.Authorization = `Bearer ${inMemoryAdminToken}`;
    return headers;
  }

  try {
    const user = auth.currentUser;
    if (user && !user.isAnonymous) {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
        return headers;
      }
    }
  } catch {
    // Proceed to check in-memory admin session token when Firebase token is unavailable
  }

  if (inMemoryAdminToken) {
    headers.Authorization = `Bearer ${inMemoryAdminToken}`;
  }
  return headers;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const baseHeaders: Record<string, string> = {};
  if (init.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((value, key) => {
        baseHeaders[key] = value;
      });
    } else if (Array.isArray(init.headers)) {
      for (const [key, value] of init.headers) {
        baseHeaders[key] = value;
      }
    } else {
      Object.assign(baseHeaders, init.headers);
    }
  }

  const hasContentType = Object.keys(baseHeaders).some((k) => k.toLowerCase() === 'content-type');
  if (typeof init.body === 'string' && !hasContentType) {
    baseHeaders['Content-Type'] = 'application/json';
  }

  const safeUrl = resolveSafeApiUrl(input);
  const headers = await getAuthHeaders(baseHeaders, safeUrl);
  return fetch(safeUrl, { ...init, headers });
}

export function loadOfflineMutationQueue(): QueuedOfflineMutation[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineMutationQueue(queue: QueuedOfflineMutation[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(queue.slice(-100)));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOfflineMutation(
  url: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown
): void {
  const existing = loadOfflineMutationQueue();
  const serializedBody = typeof body === 'string' ? body : body !== undefined ? JSON.stringify(body) : undefined;
  // Deduplicate identical URL+method sync snapshots so only the latest state replays
  const filtered = url.startsWith('/api/sync/backup') || url.startsWith('/api/crypto/')
    ? existing.filter((item) => !(item.url === url && item.method === method))
    : existing;

  filtered.push({
    id: createSecureId('mut'),
    url,
    method,
    body: serializedBody,
    createdAt: new Date().toISOString(),
  });
  saveOfflineMutationQueue(filtered);
}

let isFlushingOfflineQueue = false;

export async function flushOfflineMutationQueue(): Promise<number> {
  if (isFlushingOfflineQueue) return 0;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

  const queue = loadOfflineMutationQueue();
  if (queue.length === 0) return 0;

  isFlushingOfflineQueue = true;
  let flushedCount = 0;
  const remaining: QueuedOfflineMutation[] = [];

  try {
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      try {
        const res = await apiFetch(item.url, {
          method: item.method,
          ...(item.body !== undefined ? { body: item.body } : {}),
        });
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429)) {
          flushedCount++;
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(...queue.slice(i));
        break;
      }
    }
    saveOfflineMutationQueue(remaining);
    return flushedCount;
  } finally {
    isFlushingOfflineQueue = false;
  }
}

export async function apiFetchOfflineResilient(
  url: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<Response | null> {
  const serializedBody = typeof body === 'string' ? body : body !== undefined ? JSON.stringify(body) : undefined;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineMutation(url, method, serializedBody);
    return null;
  }
  try {
    const res = await apiFetch(url, {
      method,
      ...(serializedBody !== undefined ? { body: serializedBody } : {}),
    });
    if (!res.ok && res.status >= 500) {
      enqueueOfflineMutation(url, method, serializedBody);
    }
    return res;
  } catch {
    enqueueOfflineMutation(url, method, serializedBody);
    return null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void flushOfflineMutationQueue();
  });
}
