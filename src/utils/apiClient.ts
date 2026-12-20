import { auth } from '../firebase';
import { createSecureId, secureRandomToken } from './ids';
import {
  resolveSafeApiUrl,
  sanitizeStorageText,
  sanitizeStorageToken,
  setSafeJsonStorageItem,
  setSafeStorageItem,
} from './safeStorage';

let inMemoryAdminToken: string | null = null;

const ADMIN_DEVICE_STORAGE_KEY = 'ama_admin_device_id';
const OFFLINE_QUEUE_STORAGE_KEY = 'ama_offline_api_queue_v1';
let fallbackInMemoryDeviceId: string | null = null;

const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);
const ALLOWED_QUEUE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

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
      return sanitizeStorageToken(existing);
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

  const safeGenerated = sanitizeStorageToken(generated) || `dev-${Date.now().toString(36)}`;
  fallbackInMemoryDeviceId = safeGenerated;
  setSafeStorageItem(ADMIN_DEVICE_STORAGE_KEY, safeGenerated, 128);
  return safeGenerated;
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
  const headers: Record<string, string> = {};
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (k && typeof v === 'string') {
        headers[k] = sanitizeStorageText(v, 4096);
      }
    }
  }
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

function buildSanitizedRequestInit(init: RequestInit, headers: Record<string, string>): RequestInit {
  const rawMethod = typeof init.method === 'string' ? init.method.toUpperCase() : 'GET';
  const method = ALLOWED_METHODS.has(rawMethod) ? rawMethod : 'GET';
  const safeInit: RequestInit = {
    method,
    headers,
    credentials: init.credentials === 'include' ? 'include' : 'same-origin',
    mode: 'same-origin',
  };
  if (init.body !== undefined && method !== 'GET' && method !== 'HEAD') {
    safeInit.body = init.body;
  }
  if (init.signal) {
    safeInit.signal = init.signal;
  }
  if (init.cache) {
    safeInit.cache = init.cache;
  }
  return safeInit;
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
  const requestOptions = buildSanitizedRequestInit(init, headers);
  return fetch(new Request(safeUrl, requestOptions));
}

function normalizeQueueEntry(raw: unknown): QueuedOfflineMutation | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const id = sanitizeStorageToken(candidate.id);
  const rawMethod = typeof candidate.method === 'string' ? candidate.method.toUpperCase() : '';
  if (!id || !ALLOWED_QUEUE_METHODS.has(rawMethod) || typeof candidate.url !== 'string') {
    return null;
  }
  let safeUrl = '';
  try {
    safeUrl = resolveSafeApiUrl(candidate.url);
  } catch {
    return null;
  }
  const body = typeof candidate.body === 'string' ? candidate.body.slice(0, 500_000) : undefined;
  const createdAt = typeof candidate.createdAt === 'string'
    ? sanitizeStorageText(candidate.createdAt, 64)
    : new Date().toISOString();
  return {
    id,
    url: safeUrl,
    method: rawMethod as QueuedOfflineMutation['method'],
    ...(body !== undefined ? { body } : {}),
    createdAt,
  };
}

export function loadOfflineMutationQueue(): QueuedOfflineMutation[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const safeQueue: QueuedOfflineMutation[] = [];
    for (const item of parsed) {
      const normalized = normalizeQueueEntry(item);
      if (normalized) safeQueue.push(normalized);
    }
    return safeQueue;
  } catch {
    return [];
  }
}

function saveOfflineMutationQueue(queue: QueuedOfflineMutation[]): void {
  const safeQueue: QueuedOfflineMutation[] = [];
  for (const item of queue.slice(-100)) {
    const normalized = normalizeQueueEntry(item);
    if (normalized) safeQueue.push(normalized);
  }
  setSafeJsonStorageItem(OFFLINE_QUEUE_STORAGE_KEY, safeQueue, 1_500_000);
}

export function enqueueOfflineMutation(
  url: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown
): void {
  let safeUrl = '';
  try {
    safeUrl = resolveSafeApiUrl(url);
  } catch {
    return;
  }
  const existing = loadOfflineMutationQueue();
  const serializedBody = typeof body === 'string' ? body : body !== undefined ? JSON.stringify(body) : undefined;
  // Deduplicate identical URL+method sync snapshots so only the latest state replays
  const filtered = safeUrl.startsWith('/api/sync/backup') || safeUrl.startsWith('/api/crypto/')
    ? existing.filter((item) => !(item.url === safeUrl && item.method === method))
    : existing;

  const entry = normalizeQueueEntry({
    id: createSecureId('mut'),
    url: safeUrl,
    method,
    body: serializedBody,
    createdAt: new Date().toISOString(),
  });
  if (!entry) return;
  filtered.push(entry);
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
    for (const item of queue) {
      try {
        const res = await apiFetch(item.url, {
          method: item.method,
          headers: item.body ? { 'Content-Type': 'application/json' } : undefined,
          body: item.body,
        });
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
          flushedCount++;
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }
    saveOfflineMutationQueue(remaining);
  } finally {
    isFlushingOfflineQueue = false;
  }
  return flushedCount;
}

export async function apiFetchOfflineResilient(
  url: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown,
  extraHeaders?: Record<string, string>
): Promise<Response | null> {
  const serializedBody =
    typeof body === 'string' ? body : body !== undefined ? JSON.stringify(body) : undefined;
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  if (serializedBody !== undefined && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await apiFetch(url, {
      method,
      headers,
      body: serializedBody,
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
