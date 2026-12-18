import { auth } from '../firebase';

let inMemoryAdminToken: string | null = null;

const ADMIN_DEVICE_STORAGE_KEY = 'ama_admin_device_id';
let fallbackInMemoryDeviceId: string | null = null;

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
    generated = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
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

  const headers = await getAuthHeaders(baseHeaders, input);
  return fetch(input, { ...init, headers });
}
