const ALPHANUMERIC = '0123456789abcdefghijklmnopqrstuvwxyz';

function getCrypto(): Crypto | null {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    return globalThis.crypto;
  }
  return null;
}

export function secureRandomToken(length = 8): string {
  const cryptoObj = getCrypto();
  if (!cryptoObj) {
    return Date.now().toString(36).slice(-length).padStart(length, '0');
  }
  const bytes = new Uint8Array(length);
  cryptoObj.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHANUMERIC[bytes[i] % ALPHANUMERIC.length];
  }
  return out;
}

export function createSecureId(prefix: string): string {
  const cryptoObj = getCrypto();
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${prefix}-${cryptoObj.randomUUID().slice(0, 13)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${secureRandomToken(6)}`;
}

export function secureRandomInt(min: number, maxInclusive: number): number {
  const span = Math.max(1, maxInclusive - min + 1);
  const cryptoObj = getCrypto();
  if (!cryptoObj) {
    return min + (Date.now() % span);
  }
  const arr = new Uint32Array(1);
  cryptoObj.getRandomValues(arr);
  return min + (arr[0] % span);
}

export function secureRandomUnitFloat(): number {
  const cryptoObj = getCrypto();
  if (!cryptoObj) {
    return 0;
  }
  const arr = new Uint32Array(1);
  cryptoObj.getRandomValues(arr);
  return arr[0] / 4294967296;
}

export function secureShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = secureRandomInt(0, i);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}
