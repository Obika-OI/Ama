import { setSafeStorageItem } from './safeStorage';

const BRIDGE_CHANNEL = 'AMA_ZK_VAULT_BRIDGE_V1';
const ZK_PREFERENCE_KEY = 'ama_zk_extension_mode_v1';
const CIPHER_PREFIX_EXT_V4 = 'enc_ext_zk_v4:';

export interface ZkExtensionStatus {
  installed: boolean;
  unlocked: boolean;
  version?: string;
  keyFingerprint?: string;
  nonExtractableKey?: boolean;
  algorithm?: string;
  lastError?: string;
}

interface PendingRpc {
  resolve: (value: any) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pendingRpcs = new Map<string, PendingRpc>();
let bridgeListenerRegistered = false;

function nextRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const buf = new Uint8Array(12);
  globalThis.crypto?.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

function ensureBridgeListener(): void {
  if (bridgeListenerRegistered || typeof window === 'undefined') return;
  bridgeListenerRegistered = true;

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (
      !data ||
      typeof data !== 'object' ||
      data.channel !== BRIDGE_CHANNEL ||
      data.direction !== 'FROM_EXTENSION' ||
      typeof data.requestId !== 'string'
    ) {
      return;
    }

    const pending = pendingRpcs.get(data.requestId);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRpcs.delete(data.requestId);

    if (data.error) {
      pending.reject(new Error(String(data.error)));
    } else {
      pending.resolve(data.result);
    }
  });
}

function callZkExtension<T = any>(action: string, payload?: Record<string, unknown>, timeoutMs = 1500): Promise<T> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser window context required for companion extension.'));
  }
  ensureBridgeListener();

  const requestId = nextRequestId();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRpcs.delete(requestId);
      reject(new Error('Ama Zero-Knowledge Vault extension did not respond in time.'));
    }, timeoutMs);

    pendingRpcs.set(requestId, { resolve, reject, timer });

    window.postMessage(
      {
        channel: BRIDGE_CHANNEL,
        direction: 'TO_EXTENSION',
        requestId,
        action,
        payload: payload || {},
      },
      window.location.origin
    );
  });
}

export function isExtensionEncryptedV4(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(CIPHER_PREFIX_EXT_V4);
}

export function getZeroKnowledgeExtensionMode(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(ZK_PREFERENCE_KEY) === 'enabled';
  } catch {
    return false;
  }
}

export function setZeroKnowledgeExtensionMode(enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (enabled) {
      setSafeStorageItem(ZK_PREFERENCE_KEY, 'enabled');
    } else {
      localStorage.removeItem(ZK_PREFERENCE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export async function pingZkExtension(timeoutMs = 700): Promise<ZkExtensionStatus> {
  if (typeof window === 'undefined') {
    return { installed: false, unlocked: false };
  }
  try {
    const res = await callZkExtension<ZkExtensionStatus>('PING', {}, timeoutMs);
    return {
      installed: Boolean(res?.installed),
      unlocked: Boolean(res?.unlocked),
      version: res?.version,
      keyFingerprint: res?.keyFingerprint,
      nonExtractableKey: Boolean(res?.nonExtractableKey),
      algorithm: res?.algorithm,
    };
  } catch (err) {
    return {
      installed: false,
      unlocked: false,
      lastError: err instanceof Error ? err.message : undefined,
    };
  }
}

export async function encryptWithZkExtension(plainText: string): Promise<string> {
  if (!plainText) return '';
  const res = await callZkExtension<{ cipherText: string }>('ENCRYPT', { plainText }, 4000);
  if (!res || typeof res.cipherText !== 'string' || !res.cipherText.startsWith(CIPHER_PREFIX_EXT_V4)) {
    throw new Error('Zero-Knowledge extension returned invalid ciphertext envelope.');
  }
  return res.cipherText;
}

export async function decryptWithZkExtension(cipherText: string): Promise<string> {
  if (!cipherText) return '';
  if (!isExtensionEncryptedV4(cipherText)) {
    return cipherText;
  }
  const res = await callZkExtension<{ plainText: string }>('DECRYPT', { cipherText }, 4000);
  if (!res || typeof res.plainText !== 'string') {
    throw new Error('Zero-Knowledge extension decryption failed.');
  }
  return res.plainText;
}

export async function rotateZkExtensionKey(): Promise<{ keyFingerprint?: string }> {
  return callZkExtension<{ keyFingerprint?: string }>('ROTATE_KEY', {}, 4000);
}
