import { auth } from '../firebase';

let inMemoryAdminToken: string | null = null;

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
