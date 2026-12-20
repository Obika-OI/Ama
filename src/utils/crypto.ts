import {
  decryptWithZkExtension,
  encryptWithZkExtension,
  getZeroKnowledgeExtensionMode,
  isExtensionEncryptedV4,
  pingZkExtension,
} from './zkExtensionBridge';
import {
  sanitizeStorageText,
  sanitizeStorageToken,
  setSafeStorageItem,
} from './safeStorage';

const WORKSPACE_KEY_STORAGE = 'ama_e2ee_key_v2';
const WORKSPACE_KEY_HISTORY_STORAGE = 'ama_e2ee_key_history_v2';
const VILLAGE_KEYS_STORAGE = 'ama_village_e2ee_keys_v2';
const ZK_IDB_NAME = 'ama_zk_keystore_v1';
const ZK_IDB_STORE = 'keys';
const ZK_IDB_PRIMARY_KEY = 'device_non_extractable_key';
const ZK_IDB_HISTORY_KEY = 'device_non_extractable_history';
const CIPHER_PREFIX_V2 = 'enc_gcm_v2:';
const CIPHER_PREFIX_ZK_V3 = 'enc_zk_v3:';
const AAD_BYTES = new TextEncoder().encode('ama-baby-care-aes-256-gcm-v2');
const ZK_V3_AAD_BYTES = new TextEncoder().encode('ama-baby-care-zk-aes-256-gcm-v3');
const HKDF_INFO_BYTES = new TextEncoder().encode('ama-baby-care-hkdf-key-v2');

// Read-only legacy migration mask bytes used exclusively to decode pre-v2 payloads; never used for encryption.
const LEGACY_MIGRATION_MASK_BYTES = [
  65, 109, 97, 66, 97, 98, 121, 67, 97, 114, 101, 83,
  101, 99, 117, 114, 101, 75, 101, 121, 95, 118, 49,
];

const memoryStorage = new Map<string, string>();
const ALLOWED_CRYPTO_STORAGE_KEYS = new Set<string>([
  WORKSPACE_KEY_STORAGE,
  WORKSPACE_KEY_HISTORY_STORAGE,
  VILLAGE_KEYS_STORAGE,
  'ama_zk_wrapped_sync_v1',
  'ama_zk_wrapped_envelope_cache_v1',
]);

function readStorageItem(key: string): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // Fall through to memory storage
  }
  return memoryStorage.get(key) ?? null;
}

function writeStorageItem(key: string, value: string): void {
  if (typeof key !== 'string' || !ALLOWED_CRYPTO_STORAGE_KEYS.has(key)) return;
  if (typeof value !== 'string' || value.length > 65536) return;
  const cleanValue = sanitizeStorageText(value, 65536);
  if (!cleanValue) return;
  memoryStorage.set(key, cleanValue);
  setSafeStorageItem(key, cleanValue, 65536);
}

function removeStorageItem(key: string): void {
  memoryStorage.delete(key);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage removal errors
  }
}

function getSubtleCrypto(): SubtleCrypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is required for cryptographic operations.');
  }
  return cryptoObj.subtle;
}

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function fromBase64Url(base64Url: string): Uint8Array {
  const normalized = base64Url.replaceAll('-', '+').replaceAll('_', '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function decodeLegacyObfuscatedPayload(cipherText: string): string {
  if (!cipherText || !cipherText.startsWith('enc_')) return cipherText;
  try {
    const base64 = cipherText.slice(4);
    const binary = atob(base64);
    const utf8Bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const maskedStr = new TextDecoder().decode(utf8Bytes);
    let plain = '';
    for (let i = 0; i < maskedStr.length; i++) {
      const maskByte = LEGACY_MIGRATION_MASK_BYTES[i % LEGACY_MIGRATION_MASK_BYTES.length];
      plain += String.fromCharCode(maskedStr.charCodeAt(i) ^ maskByte);
    }
    return plain;
  } catch {
    return cipherText;
  }
}

function getWorkspaceKeyHistory(): string[] {
  try {
    const raw = readStorageItem(WORKSPACE_KEY_HISTORY_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.length >= 20) : [];
  } catch {
    return [];
  }
}

function pushWorkspaceKeyHistory(keyB64: string): void {
  if (!keyB64 || keyB64.length < 20) return;
  const existing = getWorkspaceKeyHistory();
  if (existing.includes(keyB64)) return;
  const next = [keyB64, ...existing].slice(0, 8);
  writeStorageItem(WORKSPACE_KEY_HISTORY_STORAGE, JSON.stringify(next));
}

export function getOrCreateWorkspaceKey(): string {
  const existing = readStorageItem(WORKSPACE_KEY_STORAGE);
  if (existing && existing.length >= 32) {
    return existing;
  }
  const generated = toBase64Url(getRandomBytes(32));
  writeStorageItem(WORKSPACE_KEY_STORAGE, generated);
  pushWorkspaceKeyHistory(generated);
  return generated;
}

export function setWorkspaceKey(keyB64Url: string): boolean {
  try {
    const safeKeyStr = sanitizeStorageToken(keyB64Url);
    if (!safeKeyStr) return false;
    const bytes = fromBase64Url(safeKeyStr);
    if (bytes.length < 16) return false;
    const normalized = toBase64Url(bytes);
    const prev = readStorageItem(WORKSPACE_KEY_STORAGE);
    if (prev && prev !== normalized) {
      pushWorkspaceKeyHistory(prev);
    }
    writeStorageItem(WORKSPACE_KEY_STORAGE, normalized);
    pushWorkspaceKeyHistory(normalized);
    return true;
  } catch {
    return false;
  }
}

function readVillageKeyMap(): Record<string, string> {
  try {
    const raw = readStorageItem(VILLAGE_KEYS_STORAGE);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getVillageEncryptionKey(villageToken: string): string | null {
  const cleanToken = sanitizeStorageToken(villageToken);
  if (!cleanToken) return null;
  const map = readVillageKeyMap();
  const key = map[cleanToken];
  return typeof key === 'string' && key.length >= 20 ? key : null;
}

export function setVillageEncryptionKey(villageToken: string, keyB64Url: string): boolean {
  const cleanToken = sanitizeStorageToken(villageToken);
  const cleanKey = sanitizeStorageToken(keyB64Url);
  if (!cleanToken || !cleanKey) return false;
  try {
    const bytes = fromBase64Url(cleanKey);
    if (bytes.length < 16) return false;
    const map = readVillageKeyMap();
    map[cleanToken] = toBase64Url(bytes);
    writeStorageItem(VILLAGE_KEYS_STORAGE, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function getOrCreateVillageEncryptionKey(villageToken: string): string {
  const existing = getVillageEncryptionKey(villageToken);
  if (existing) return existing;
  const generated = toBase64Url(getRandomBytes(32));
  setVillageEncryptionKey(villageToken, generated);
  return generated;
}

export function exportAllEncryptionKeys(): {
  workspaceKey: string;
  keyHistory: string[];
  villageKeys: Record<string, string>;
} {
  return {
    workspaceKey: getOrCreateWorkspaceKey(),
    keyHistory: getWorkspaceKeyHistory(),
    villageKeys: readVillageKeyMap(),
  };
}

export function importEncryptionKeys(bundle: {
  workspaceKey?: string;
  keyHistory?: string[];
  villageKeys?: Record<string, string>;
}): void {
  if (bundle.workspaceKey) {
    setWorkspaceKey(bundle.workspaceKey);
  }
  if (Array.isArray(bundle.keyHistory)) {
    bundle.keyHistory.forEach((k) => pushWorkspaceKeyHistory(k));
  }
  if (bundle.villageKeys && typeof bundle.villageKeys === 'object') {
    Object.entries(bundle.villageKeys).forEach(([token, key]) => {
      if (token && typeof key === 'string') {
        setVillageEncryptionKey(token, key);
      }
    });
  }
}

export function clearEncryptionKeys(): void {
  removeStorageItem(WORKSPACE_KEY_STORAGE);
  removeStorageItem(WORKSPACE_KEY_HISTORY_STORAGE);
  removeStorageItem(VILLAGE_KEYS_STORAGE);
}

async function deriveAes256GcmKey(
  secret: string | Uint8Array,
  salt: Uint8Array,
  usages: ('encrypt' | 'decrypt')[]
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  if (secret instanceof Uint8Array) {
    const baseKey = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
    return subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt,
        info: HKDF_INFO_BYTES,
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      usages
    );
  }

  // If the string looks like a base64url 256-bit key, use HKDF directly; otherwise PBKDF2 for arbitrary passphrases.
  let maybeRawKey: Uint8Array | null = null;
  try {
    const decoded = fromBase64Url(secret);
    if (decoded.length === 32 && toBase64Url(decoded) === secret) {
      maybeRawKey = decoded;
    }
  } catch {
    maybeRawKey = null;
  }

  if (maybeRawKey) {
    const baseKey = await subtle.importKey('raw', maybeRawKey, 'HKDF', false, ['deriveKey']);
    return subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt,
        info: HKDF_INFO_BYTES,
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      usages
    );
  }

  const passphraseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations: 100_000,
    },
    passphraseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

let memoryNonExtractableKey: CryptoKey | null = null;
const memoryNonExtractableHistory: CryptoKey[] = [];

function openZkKeyDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(ZK_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ZK_IDB_STORE)) {
          db.createObjectStore(ZK_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetKey<T>(db: IDBDatabase, keyName: string): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(ZK_IDB_STORE, 'readonly');
      const req = tx.objectStore(ZK_IDB_STORE).get(keyName);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutKey(db: IDBDatabase, keyName: string, value: unknown): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(ZK_IDB_STORE, 'readwrite');
      tx.objectStore(ZK_IDB_STORE).put(value, keyName);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOrCreateNonExtractableDeviceKey(): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const db = await openZkKeyDb();
  if (db) {
    try {
      const existing = await idbGetKey<CryptoKey>(db, ZK_IDB_PRIMARY_KEY);
      if (existing && existing.extractable === false && existing.type === 'secret') {
        memoryNonExtractableKey = existing;
        return existing;
      }
    } catch {
      // Generate fresh key below
    }
  }

  if (memoryNonExtractableKey && memoryNonExtractableKey.extractable === false) {
    if (db) {
      await idbPutKey(db, ZK_IDB_PRIMARY_KEY, memoryNonExtractableKey);
      db.close();
    }
    return memoryNonExtractableKey;
  }

  // extractable: false guarantees key material can NEVER be exported by any script
  const freshKey = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  memoryNonExtractableKey = freshKey;
  if (db) {
    await idbPutKey(db, ZK_IDB_PRIMARY_KEY, freshKey);
    db.close();
  }
  return freshKey;
}

export async function rotateNonExtractableDeviceKey(): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const current = await getOrCreateNonExtractableDeviceKey();
  memoryNonExtractableHistory.unshift(current);
  if (memoryNonExtractableHistory.length > 6) {
    memoryNonExtractableHistory.length = 6;
  }

  const freshKey = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  memoryNonExtractableKey = freshKey;

  const db = await openZkKeyDb();
  if (db) {
    const existingHist = (await idbGetKey<CryptoKey[]>(db, ZK_IDB_HISTORY_KEY)) || [];
    const nextHist = [current, ...existingHist].slice(0, 6);
    await idbPutKey(db, ZK_IDB_PRIMARY_KEY, freshKey);
    await idbPutKey(db, ZK_IDB_HISTORY_KEY, nextHist);
    db.close();
  }
  return freshKey;
}

export async function isNonExtractableKeyVerified(): Promise<{
  verified: boolean;
  storageBackend: 'IndexedDB' | 'Memory';
  extractable: boolean;
}> {
  try {
    const key = await getOrCreateNonExtractableDeviceKey();
    return {
      verified: key.extractable === false && key.algorithm.name === 'AES-GCM',
      storageBackend: typeof indexedDB !== 'undefined' ? 'IndexedDB' : 'Memory',
      extractable: key.extractable,
    };
  } catch {
    return {
      verified: false,
      storageBackend: 'Memory',
      extractable: true,
    };
  }
}

export async function encryptWithNonExtractableKey(plainText: string): Promise<string> {
  if (!plainText) return '';
  const subtle = getSubtleCrypto();
  const key = await getOrCreateNonExtractableDeviceKey();
  const iv = getRandomBytes(12);
  const encodedPlain = new TextEncoder().encode(plainText);
  const cipherBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: ZK_V3_AAD_BYTES,
      tagLength: 128,
    },
    key,
    encodedPlain
  );
  return `${CIPHER_PREFIX_ZK_V3}${toBase64Url(iv)}:${toBase64Url(new Uint8Array(cipherBuffer))}`;
}

export async function decryptWithNonExtractableKey(cipherText: string): Promise<string> {
  if (!cipherText) return '';
  if (!cipherText.startsWith(CIPHER_PREFIX_ZK_V3)) {
    return cipherText;
  }
  const subtle = getSubtleCrypto();
  const parts = cipherText.slice(CIPHER_PREFIX_ZK_V3.length).split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Invalid non-extractable AES-256-GCM ciphertext envelope.');
  }
  const iv = fromBase64Url(parts[0]);
  const cipherBytes = fromBase64Url(parts[1]);
  if (iv.length !== 12 || cipherBytes.length < 16) {
    throw new Error('Malformed non-extractable AES-256-GCM ciphertext parameters.');
  }

  const candidateKeys: CryptoKey[] = [];
  const primary = await getOrCreateNonExtractableDeviceKey();
  candidateKeys.push(primary);
  for (const h of memoryNonExtractableHistory) {
    candidateKeys.push(h);
  }
  const db = await openZkKeyDb();
  if (db) {
    try {
      const storedHist = (await idbGetKey<CryptoKey[]>(db, ZK_IDB_HISTORY_KEY)) || [];
      for (const h of storedHist) {
        if (h && h.extractable === false) candidateKeys.push(h);
      }
    } finally {
      db.close();
    }
  }

  for (const key of candidateKeys) {
    try {
      const plainBuffer = await subtle.decrypt(
        {
          name: 'AES-GCM',
          iv,
          additionalData: ZK_V3_AAD_BYTES,
          tagLength: 128,
        },
        key,
        cipherBytes
      );
      return new TextDecoder().decode(plainBuffer);
    } catch {
      // Try next candidate key
    }
  }

  throw new Error('AES-256-GCM decryption failed: invalid non-extractable key or tampered ciphertext.');
}

export interface CryptoOptions {
  villageToken?: string;
  secret?: string | Uint8Array;
  nonExtractableOnly?: boolean;
  preferExtension?: boolean;
}

export function isEncryptedV2(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (value.startsWith(CIPHER_PREFIX_V2) ||
      value.startsWith(CIPHER_PREFIX_ZK_V3) ||
      isExtensionEncryptedV4(value))
  );
}

export async function encryptStringAsync(plainText: string, options?: CryptoOptions): Promise<string> {
  if (!plainText) return '';

  // True Zero-Knowledge Extension delegation when explicitly enabled and unlocked
  if (
    !options?.secret &&
    !options?.villageToken &&
    options?.preferExtension !== false &&
    (options?.preferExtension === true || getZeroKnowledgeExtensionMode())
  ) {
    const extStatus = await pingZkExtension(350);
    if (extStatus.installed && extStatus.unlocked) {
      return encryptWithZkExtension(plainText);
    }
  }

  if (options?.nonExtractableOnly && !options?.secret && !options?.villageToken) {
    return encryptWithNonExtractableKey(plainText);
  }

  const subtle = getSubtleCrypto();
  const salt = getRandomBytes(16);
  const iv = getRandomBytes(12);
  const keyMaterial =
    options?.secret ??
    (options?.villageToken
      ? getOrCreateVillageEncryptionKey(options.villageToken)
      : getOrCreateWorkspaceKey());

  const cryptoKey = await deriveAes256GcmKey(keyMaterial, salt, ['encrypt']);
  const encodedPlain = new TextEncoder().encode(plainText);
  const cipherBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: AAD_BYTES,
      tagLength: 128,
    },
    cryptoKey,
    encodedPlain
  );

  return `${CIPHER_PREFIX_V2}${toBase64Url(salt)}:${toBase64Url(iv)}:${toBase64Url(new Uint8Array(cipherBuffer))}`;
}

export async function decryptStringAsync(cipherText: string, options?: CryptoOptions): Promise<string> {
  if (!cipherText) return '';
  if (isExtensionEncryptedV4(cipherText)) {
    return decryptWithZkExtension(cipherText);
  }
  if (cipherText.startsWith(CIPHER_PREFIX_ZK_V3)) {
    return decryptWithNonExtractableKey(cipherText);
  }
  if (cipherText.startsWith(CIPHER_PREFIX_V2)) {
    const subtle = getSubtleCrypto();
    const parts = cipherText.slice(CIPHER_PREFIX_V2.length).split(':');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
      throw new Error('Invalid AES-256-GCM ciphertext envelope.');
    }

    const salt = fromBase64Url(parts[0]);
    const iv = fromBase64Url(parts[1]);
    const cipherBytes = fromBase64Url(parts[2]);

    if (salt.length !== 16 || iv.length !== 12 || cipherBytes.length < 16) {
      throw new Error('Malformed AES-256-GCM ciphertext parameters.');
    }

    const candidateSecrets: (string | Uint8Array)[] = [];
    if (options?.secret) candidateSecrets.push(options.secret);
    if (options?.villageToken) {
      const vKey = getVillageEncryptionKey(options.villageToken);
      if (vKey) candidateSecrets.push(vKey);
    }
    candidateSecrets.push(getOrCreateWorkspaceKey());
    for (const histKey of getWorkspaceKeyHistory()) {
      if (!candidateSecrets.includes(histKey)) candidateSecrets.push(histKey);
    }
    if (!options?.villageToken) {
      Object.values(readVillageKeyMap()).forEach((vk) => {
        if (!candidateSecrets.includes(vk)) candidateSecrets.push(vk);
      });
    }

    for (const candidate of candidateSecrets) {
      try {
        const cryptoKey = await deriveAes256GcmKey(candidate, salt, ['decrypt']);
        const plainBuffer = await subtle.decrypt(
          {
            name: 'AES-GCM',
            iv,
            additionalData: AAD_BYTES,
            tagLength: 128,
          },
          cryptoKey,
          cipherBytes
        );
        return new TextDecoder().decode(plainBuffer);
      } catch {
        // Try next candidate key
      }
    }

    throw new Error('AES-256-GCM decryption failed: invalid key or tampered ciphertext.');
  }

  if (cipherText.startsWith('enc_')) {
    return decodeLegacyObfuscatedPayload(cipherText);
  }

  return cipherText;
}

export async function encryptPayloadAsync(payload: unknown, options?: CryptoOptions): Promise<string> {
  return encryptStringAsync(JSON.stringify(payload), options);
}

export async function decryptPayloadAsync<T = any>(cipherText: string, options?: CryptoOptions): Promise<T | null> {
  const decryptedStr = await decryptStringAsync(cipherText, options);
  try {
    return JSON.parse(decryptedStr) as T;
  } catch {
    return null;
  }
}

export async function processCloudDataAsync(docData: any, options?: CryptoOptions): Promise<any> {
  if (docData?.encryptedPayload) {
    try {
      const decrypted = await decryptPayloadAsync(docData.encryptedPayload, options);
      if (decrypted) {
        return { ...decrypted, updatedAt: docData.updatedAt };
      }
    } catch (err) {
      console.warn('Cloud payload decryption skipped:', err);
      return { ...docData, decryptionError: true };
    }
  }
  return docData;
}

const CIPHER_PREFIX_MONITOR_MEDIA_V1 = 'enc_zk_media_v1:';
const MONITOR_MEDIA_HKDF_INFO = new TextEncoder().encode('ama-monitor-media-e2ee-v1');
const monitorMediaKeyCache = new Map<string, CryptoKey>();

export function isEncryptedMonitorMedia(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(CIPHER_PREFIX_MONITOR_MEDIA_V1);
}

export async function deriveNonExtractableMonitorMediaKey(
  villageToken: string,
  secretOverride?: string
): Promise<CryptoKey> {
  const cleanToken = String(villageToken || '').trim();
  if (!cleanToken) {
    throw new Error('Care Village token is required to derive a monitor media key.');
  }
  const secretStr = secretOverride || getVillageEncryptionKey(cleanToken) || getOrCreateWorkspaceKey();
  const cacheId = `${cleanToken}:${secretStr.length}:${secretStr.slice(0, 6)}:${secretStr.slice(-6)}`;
  const cached = monitorMediaKeyCache.get(cacheId);
  if (cached && cached.extractable === false) {
    return cached;
  }

  const subtle = getSubtleCrypto();
  const saltDigest = await subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`ama-monitor-salt:${cleanToken}`)
  );

  let maybeRawBytes: Uint8Array | null = null;
  try {
    const decoded = fromBase64Url(secretStr);
    if (decoded.length >= 16) {
      maybeRawBytes = decoded;
    }
  } catch {
    maybeRawBytes = null;
  }
  const keyBytes = maybeRawBytes || new TextEncoder().encode(secretStr);
  const hkdfBaseKey = await subtle.importKey('raw', keyBytes, 'HKDF', false, ['deriveKey']);

  const nonExtractableMediaKey = await subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(saltDigest),
      info: MONITOR_MEDIA_HKDF_INFO,
    },
    hkdfBaseKey,
    { name: 'AES-GCM', length: 256 },
    false, // Strictly non-extractable
    ['encrypt', 'decrypt']
  );

  monitorMediaKeyCache.set(cacheId, nonExtractableMediaKey);
  return nonExtractableMediaKey;
}

export async function encryptMonitorMediaPayload(
  mediaKey: CryptoKey,
  villageToken: string,
  payload: Record<string, unknown>
): Promise<string> {
  const subtle = getSubtleCrypto();
  const iv = getRandomBytes(12);
  const aad = new TextEncoder().encode(`ama-monitor-media-e2ee-v1:${villageToken}`);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
      tagLength: 128,
    },
    mediaKey,
    plainBytes
  );
  return `${CIPHER_PREFIX_MONITOR_MEDIA_V1}${toBase64Url(iv)}:${toBase64Url(new Uint8Array(cipherBuffer))}`;
}

export async function decryptMonitorMediaPayload<T = any>(
  mediaKey: CryptoKey,
  villageToken: string,
  envelope: string
): Promise<T> {
  if (!envelope || !envelope.startsWith(CIPHER_PREFIX_MONITOR_MEDIA_V1)) {
    throw new Error('Rejected unencrypted monitor media packet.');
  }
  const parts = envelope.slice(CIPHER_PREFIX_MONITOR_MEDIA_V1.length).split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Malformed monitor media envelope.');
  }
  const iv = fromBase64Url(parts[0]);
  const cipherBytes = fromBase64Url(parts[1]);
  if (iv.length !== 12 || cipherBytes.length < 16) {
    throw new Error('Malformed monitor media cryptographic parameters.');
  }

  const subtle = getSubtleCrypto();
  const aad = new TextEncoder().encode(`ama-monitor-media-e2ee-v1:${villageToken}`);
  const plainBuffer = await subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
      tagLength: 128,
    },
    mediaKey,
    cipherBytes
  );
  return JSON.parse(new TextDecoder().decode(plainBuffer)) as T;
}

const CIPHER_PREFIX_WRAP_V1 = 'enc_wrap_v1:';
const WRAP_AAD_BYTES = new TextEncoder().encode('ama-zk-keywrap-v1');
const WRAP_PBKDF2_ITERATIONS = 310_000;
const ZK_WRAPPED_SYNC_PREF_KEY = 'ama_zk_wrapped_sync_v1';
const ZK_WRAPPED_ENVELOPE_CACHE_KEY = 'ama_zk_wrapped_envelope_cache_v1';

export interface EncryptionKeyBundle {
  workspaceKey: string;
  keyHistory: string[];
  villageKeys: Record<string, string>;
}

export function isWrappedKeyEnvelope(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(CIPHER_PREFIX_WRAP_V1);
}

export function getZeroKnowledgeWrappedMode(): boolean {
  return readStorageItem(ZK_WRAPPED_SYNC_PREF_KEY) === 'enabled';
}

export function setZeroKnowledgeWrappedMode(enabled: boolean): void {
  if (enabled) {
    writeStorageItem(ZK_WRAPPED_SYNC_PREF_KEY, 'enabled');
  } else {
    removeStorageItem(ZK_WRAPPED_SYNC_PREF_KEY);
    removeStorageItem(ZK_WRAPPED_ENVELOPE_CACHE_KEY);
  }
}

export function getCachedWrappedBundleEnvelope(): string | null {
  const val = readStorageItem(ZK_WRAPPED_ENVELOPE_CACHE_KEY);
  return val && isWrappedKeyEnvelope(val) ? val : null;
}

export function setCachedWrappedBundleEnvelope(envelope: string | null): void {
  if (envelope && isWrappedKeyEnvelope(envelope)) {
    writeStorageItem(ZK_WRAPPED_ENVELOPE_CACHE_KEY, envelope);
  } else {
    removeStorageItem(ZK_WRAPPED_ENVELOPE_CACHE_KEY);
  }
}

async function derivePassphraseWrapKey(
  passphrase: string,
  salt: Uint8Array,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const baseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: WRAP_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

export async function wrapKeysWithPassphrase(
  passphrase: string,
  bundle?: Partial<EncryptionKeyBundle>
): Promise<string> {
  const cleanPass = String(passphrase || '');
  if (cleanPass.length < 8) {
    throw new Error('Recovery passphrase must be at least 8 characters long.');
  }
  const current = exportAllEncryptionKeys();
  const payload: EncryptionKeyBundle = {
    workspaceKey: bundle?.workspaceKey || current.workspaceKey,
    keyHistory: Array.isArray(bundle?.keyHistory) ? bundle.keyHistory : current.keyHistory,
    villageKeys:
      bundle?.villageKeys && typeof bundle.villageKeys === 'object'
        ? bundle.villageKeys
        : current.villageKeys,
  };

  const subtle = getSubtleCrypto();
  const salt = getRandomBytes(16);
  const iv = getRandomBytes(12);
  const wrapKey = await derivePassphraseWrapKey(cleanPass, salt, 'encrypt');
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: WRAP_AAD_BYTES,
      tagLength: 128,
    },
    wrapKey,
    plainBytes
  );
  return `${CIPHER_PREFIX_WRAP_V1}${toBase64Url(salt)}:${toBase64Url(iv)}:${toBase64Url(new Uint8Array(cipherBuffer))}`;
}

export async function unwrapKeysWithPassphrase(
  passphrase: string,
  envelope: string,
  autoImport = true
): Promise<EncryptionKeyBundle> {
  const cleanPass = String(passphrase || '');
  if (!cleanPass || !isWrappedKeyEnvelope(envelope)) {
    throw new Error('Valid recovery passphrase and wrapped key envelope are required.');
  }
  const parts = envelope.slice(CIPHER_PREFIX_WRAP_V1.length).split(':');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Malformed wrapped key envelope.');
  }
  const salt = fromBase64Url(parts[0]);
  const iv = fromBase64Url(parts[1]);
  const cipherBytes = fromBase64Url(parts[2]);
  if (salt.length !== 16 || iv.length !== 12 || cipherBytes.length < 16) {
    throw new Error('Malformed wrapped key cryptographic parameters.');
  }

  const subtle = getSubtleCrypto();
  const wrapKey = await derivePassphraseWrapKey(cleanPass, salt, 'decrypt');
  let plainBuffer: ArrayBuffer;
  try {
    plainBuffer = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: WRAP_AAD_BYTES,
        tagLength: 128,
      },
      wrapKey,
      cipherBytes
    );
  } catch {
    throw new Error('Incorrect recovery passphrase or corrupted key backup.');
  }

  const parsed = JSON.parse(new TextDecoder().decode(plainBuffer)) as EncryptionKeyBundle;
  if (!parsed || typeof parsed.workspaceKey !== 'string' || parsed.workspaceKey.length < 20) {
    throw new Error('Invalid unwrapped encryption key bundle.');
  }
  if (autoImport) {
    importEncryptionKeys(parsed);
    setZeroKnowledgeWrappedMode(true);
    setCachedWrappedBundleEnvelope(envelope);
  }
  return parsed;
}


