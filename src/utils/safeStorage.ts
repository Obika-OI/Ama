const SAFE_TOKEN_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const ALLOWED_STORAGE_KEYS = new Set([
  'babyName',
  'babyDob',
  'babyAge',
  'parentName',
  'ama_village_sync_token',
  'ama_village_owner_id',
]);

const ALLOWED_STORAGE_PREFIXES = [
  'ama_',
  'zk_',
  'village_',
];

/**
 * Removes control characters and bounds length before persisting text in browser storage.
 */
export function sanitizeStorageText(input: unknown, maxLength = 120): string {
  if (typeof input !== 'string') return '';
  let out = '';
  for (let i = 0; i < input.length && out.length < maxLength; i++) {
    const code = input.codePointAt(i) ?? 0;
    if (code >= 0x20 && code !== 0x7f) {
      out += input[i];
      if (code > 0xffff) {
        out += input[i + 1];
        i++;
      }
    }
  }
  return out.trim();
}

export function sanitizeStorageToken(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  return SAFE_TOKEN_RE.test(trimmed) ? trimmed : '';
}

export function sanitizeStorageDate(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  return SAFE_ISO_DATE_RE.test(trimmed) ? trimmed : '';
}

export function isAllowedStorageKey(key: string): boolean {
  if (!key || typeof key !== 'string' || key.length > 128) return false;
  if (ALLOWED_STORAGE_KEYS.has(key)) return true;
  return ALLOWED_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function setSafeStorageItem(key: string, value: string): boolean {
  if (!isAllowedStorageKey(key)) return false;
  if (typeof value !== 'string' || value.length > 65536) return false;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return true;
    }
  } catch {
    // Ignore storage quota or sandbox errors
  }
  return false;
}

/**
 * Restricts client-side API fetch targets strictly to same-origin `/api/` paths.
 */
export function resolveSafeApiUrl(input: string): string {
  if (typeof input !== 'string') {
    throw new Error('API path must be a string.');
  }
  const trimmed = input.trim();
  if (!trimmed.startsWith('/api/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    throw new Error('Refusing request to non-API or cross-origin URL.');
  }
  const baseOrigin = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'http://127.0.0.1:3000';
  const parsed = new URL(trimmed, baseOrigin);
  if (parsed.origin !== baseOrigin || !parsed.pathname.startsWith('/api/') || parsed.pathname.includes('..')) {
    throw new Error('Refusing request outside same-origin /api/ boundary.');
  }
  return `${parsed.pathname}${parsed.search}`;
}
