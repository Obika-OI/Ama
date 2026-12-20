const SAFE_TOKEN_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._~%-]{1,128}$/;
const SAFE_PARAM_KEY_RE = /^[a-zA-Z0-9_.-]{1,64}$/;

const ALLOWED_API_PREFIXES = [
  '/api/admin/',
  '/api/ai/',
  '/api/auth/',
  '/api/baby-names/',
  '/api/baby-names',
  '/api/client-ip',
  '/api/cms/',
  '/api/community/',
  '/api/contact',
  '/api/crypto/',
  '/api/directories/',
  '/api/directories',
  '/api/health',
  '/api/marketplace/',
  '/api/monitor/',
  '/api/omugwo/',
  '/api/security/',
  '/api/sync/',
] as const;

const ALLOWED_STORAGE_KEYS = new Set<string>([
  'babyName',
  'babyDob',
  'babyAge',
  'parentName',
  'parentDob',
  'userRole',
  'growthLogs',
  'loggedMeals',
  'observationLogs',
  'loggedMoods',
  'personalRecipes',
  'fluidMl',
  'fluidTarget',
  'vaccine_schedule',
  'memories',
  'local_feeding_logs',
  'sleep_logs',
  'hygiene_log',
  'sun_today',
  'teething_map',
  'child_milestones',
  'quest_today',
  'quest_logs',
  'reading_logs',
  'scheduledMeals',
  'scheduledActivities',
  'scheduledMeds',
  'diaperLogs',
  'weeklyPlan',
  'groceryChecked',
  'lastLocalUpdate',
  'auditLogs',
  'allergenMatrix',
  'notifications',
  'activities',
  'allTimePoints',
  'dailyStreak',
  'lastQuestDate',
  'lastStreakDate',
  'zeroThirdPartyTracking',
  'clean_slate_applied_v4',
  'ama_village_sync_token',
  'ama_village_owner_id',
  'ama_onboarded',
  'ama_user_role',
  'ama_pending_village_role',
  'ama_onboarding_account_type',
  'ama_active_baby_id',
  'ama_baby_profiles',
  'ama_baby_workspaces',
  'ama_village_family_uids',
  'ama_admin_device_id',
  'ama_offline_api_queue_v1',
  'ama_device_hardware_id',
  'ama_device_fingerprint_hash',
  'ama_marketplace_banned',
  'ama_marketplace_ban_reason',
  'ama_fluid_unit',
  'ama_nursing_timer_v1',
  'ama_zk_extension_mode_v1',
  'ama_e2ee_key_v2',
  'ama_e2ee_key_history_v2',
  'ama_village_e2ee_keys_v2',
  'ama_zk_wrapped_sync_v1',
  'ama_zk_wrapped_envelope_cache_v1',
  'ama_maternal_rem_sleep_end',
  'ama_global_location',
  'ama_ai_weekly_meal_plan',
  'ama_global_baby_names_cache',
  'ama_favorite_baby_names',
  'ama_elder_mode_pref',
  'ama_elder_nap_start',
  'ama_terms_agreed_v1',
  'ama_last_cry_analysis',
  'ama_village_connections_v1',
  'ama_community_uid',
  'ama_comm_kyc_verified',
  'ama_comm_payment_methods',
  'ama_comm_phone',
  'ama_comm_name',
  'ama_comm_role',
  'ama_comm_specialty',
  'ama_comm_bio',
  'ama_comm_profile_created',
  'ama_caregiver_active_shift_start',
]);

const ALLOWED_STORAGE_PREFIXES = [
  'ama_',
  'zk_',
  'village_',
  'notified_',
];

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function rebuildCleanText(input: string, maxLength: number): string {
  let out = '';
  for (let i = 0; i < input.length && out.length < maxLength; i++) {
    const code = input.codePointAt(i) ?? 0;
    if (code >= 0x20 && code !== 0x7f) {
      out += String.fromCodePoint(code);
      if (code > 0xffff) {
        i++;
      }
    }
  }
  return out;
}

function rebuildAsciiSubset(input: string, charValidator: (ch: string) => boolean, maxLength: number): string {
  let out = '';
  for (let i = 0; i < input.length && out.length < maxLength; i++) {
    const code = input.charCodeAt(i);
    const ch = String.fromCharCode(code);
    if (charValidator(ch)) {
      out += ch;
    }
  }
  return out;
}

function isTokenChar(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (
    (c >= 48 && c <= 57) ||
    (c >= 65 && c <= 90) ||
    (c >= 97 && c <= 122) ||
    c === 95 ||
    c === 45
  );
}

function isStorageKeyChar(ch: string): boolean {
  return isTokenChar(ch) || ch === '.';
}

function isSegmentChar(ch: string): boolean {
  return isStorageKeyChar(ch) || ch === '~' || ch === '%';
}

/**
 * Removes control characters and bounds length before persisting text in browser storage.
 */
export function sanitizeStorageText(input: unknown, maxLength = 120): string {
  if (typeof input !== 'string') return '';
  return rebuildCleanText(input, maxLength + 16).trim().slice(0, maxLength);
}

export function sanitizeStorageToken(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!SAFE_TOKEN_RE.test(trimmed)) return '';
  const rebuilt = rebuildAsciiSubset(trimmed, isTokenChar, 128);
  return SAFE_TOKEN_RE.test(rebuilt) ? rebuilt : '';
}

export function sanitizeStorageDate(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!SAFE_ISO_DATE_RE.test(trimmed)) return '';
  const rebuilt = rebuildAsciiSubset(
    trimmed,
    (ch) => (ch >= '0' && ch <= '9') || ch === '-',
    10
  );
  return SAFE_ISO_DATE_RE.test(rebuilt) ? rebuilt : '';
}

export function resolveSafeStorageKey(key: string): string | null {
  if (!key || typeof key !== 'string' || key.length > 128) return null;
  for (const allowedKey of ALLOWED_STORAGE_KEYS) {
    if (key === allowedKey) {
      return allowedKey;
    }
  }
  const cleanKey = rebuildAsciiSubset(key, isStorageKeyChar, 128);
  if (cleanKey.length !== key.length) return null;
  const matchedPrefix = ALLOWED_STORAGE_PREFIXES.find((prefix) => cleanKey.startsWith(prefix));
  if (!matchedPrefix) return null;
  const suffix = cleanKey.slice(matchedPrefix.length);
  return `${matchedPrefix}${suffix}`;
}

export function isAllowedStorageKey(key: string): boolean {
  return resolveSafeStorageKey(key) !== null;
}

export function sanitizeJsonValue(value: unknown, maxStringLength = 500_000, depth = 0): unknown {
  if (depth > 8) return null;
  if (value === null || value === undefined) return value === null ? null : undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') return rebuildCleanText(value, maxStringLength);
  if (Array.isArray(value)) {
    return value.slice(0, 1000).map((item) => sanitizeJsonValue(item, maxStringLength, depth + 1));
  }
  if (typeof value === 'object') {
    const cleanObj: Record<string, unknown> = {};
    for (const [rawKey, rawVal] of Object.entries(value as Record<string, unknown>)) {
      const cleanKey = rebuildCleanText(rawKey, 128);
      if (!cleanKey || DANGEROUS_OBJECT_KEYS.has(cleanKey)) continue;
      const sanitizedVal = sanitizeJsonValue(rawVal, maxStringLength, depth + 1);
      if (sanitizedVal !== undefined) {
        cleanObj[cleanKey] = sanitizedVal;
      }
    }
    return cleanObj;
  }
  return undefined;
}

export function setSafeStorageItem(key: string, value: string, maxLength = 65536): boolean {
  const safeKey = resolveSafeStorageKey(key);
  if (!safeKey) return false;
  if (typeof value !== 'string' || value.length > maxLength) return false;
  const cleanValue = rebuildCleanText(value, maxLength);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(safeKey, cleanValue);
      return true;
    }
  } catch {
    // Ignore storage quota or sandbox errors
  }
  return false;
}

export function setSafeJsonStorageItem(key: string, data: unknown, maxLength = 4_000_000): boolean {
  const safeKey = resolveSafeStorageKey(key);
  if (!safeKey) return false;
  try {
    const sanitized = sanitizeJsonValue(data, maxLength);
    const serialized = JSON.stringify(sanitized);
    if (typeof serialized !== 'string' || serialized.length > maxLength) return false;
    return setSafeStorageItem(safeKey, serialized, maxLength);
  } catch {
    return false;
  }
}

/**
 * Restricts client-side API fetch targets strictly to allowlisted same-origin `/api/` paths.
 */
export function resolveSafeApiUrl(input: string): string {
  if (typeof input !== 'string') {
    throw new Error('API path must be a string.');
  }
  const trimmed = input.trim();
  if (!trimmed.startsWith('/api/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    throw new Error('Refusing request to non-API or cross-origin URL.');
  }
  const baseOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://127.0.0.1:3000';
  const parsed = new URL(trimmed, baseOrigin);
  if (parsed.origin !== baseOrigin || !parsed.pathname.startsWith('/api/') || parsed.pathname.includes('..')) {
    throw new Error('Refusing request outside same-origin /api/ boundary.');
  }

  const matchedPrefix = ALLOWED_API_PREFIXES.find(
    (prefix) => parsed.pathname === prefix || (prefix.endsWith('/') && parsed.pathname.startsWith(prefix))
  );
  if (!matchedPrefix) {
    throw new Error('Refusing request to unallowlisted API endpoint.');
  }

  const rawSuffix = parsed.pathname.slice(matchedPrefix.length);
  let cleanSuffix = '';
  if (rawSuffix.length > 0) {
    const rawSegments = rawSuffix.split('/').filter((s) => s.length > 0);
    const cleanSegments: string[] = [];
    for (const seg of rawSegments) {
      if (seg === '.' || seg === '..' || seg.toLowerCase().includes('%2e') || !SAFE_SEGMENT_RE.test(seg)) {
        throw new Error('Refusing API request with unsafe path segment.');
      }
      cleanSegments.push(rebuildAsciiSubset(seg, isSegmentChar, 128));
    }
    cleanSuffix = cleanSegments.join('/');
  }

  const safeParams = new URLSearchParams();
  parsed.searchParams.forEach((rawValue, rawKey) => {
    if (!SAFE_PARAM_KEY_RE.test(rawKey)) return;
    const cleanKey = rebuildAsciiSubset(rawKey, (ch) => isStorageKeyChar(ch), 64);
    const cleanVal = rebuildCleanText(rawValue, 512);
    if (cleanKey) {
      safeParams.append(cleanKey, cleanVal);
    }
  });
  const query = safeParams.toString();
  const rebuiltPath = cleanSuffix ? `${matchedPrefix}${cleanSuffix}` : matchedPrefix;
  return query ? `${rebuiltPath}?${query}` : rebuiltPath;
}
