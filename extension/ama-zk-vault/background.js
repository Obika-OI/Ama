const IDB_NAME = 'ama_ext_zk_keystore_v1';
const IDB_STORE = 'vault_keys';
const PRIMARY_KEY_ID = 'ext_primary_non_extractable';
const HISTORY_KEY_ID = 'ext_history_non_extractable';
const FINGERPRINT_KEY = 'ama_ext_key_fingerprint';
const LOCK_STATE_KEY = 'ama_ext_vault_locked';
const CIPHER_PREFIX = 'enc_ext_zk_v4:';
const AAD_BYTES = new TextEncoder().encode('ama-baby-care-ext-zk-aes-256-gcm-v4');

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64Url(base64Url) {
  const normalized = base64Url.replaceAll('-', '+').replaceAll('_', '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function generateFingerprint() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return 'ZK-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function openKeyDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(db, key, val) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getStorageValue(key, fallbackVal) {
  const data = await chrome.storage.local.get([key]);
  return data[key] !== undefined ? data[key] : fallbackVal;
}

async function setStorageValue(key, val) {
  await chrome.storage.local.set({ [key]: val });
}

async function getOrCreateVaultKey() {
  const db = await openKeyDb();
  try {
    const existing = await idbGet(db, PRIMARY_KEY_ID);
    let fingerprint = await getStorageValue(FINGERPRINT_KEY, '');
    if (existing && existing.extractable === false && existing.type === 'secret') {
      if (!fingerprint) {
        fingerprint = generateFingerprint();
        await setStorageValue(FINGERPRINT_KEY, fingerprint);
      }
      return { key: existing, fingerprint };
    }

    // Non-extractable AES-256-GCM key: neither web page nor extension JS can ever export raw bytes
    const freshKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    fingerprint = generateFingerprint();
    await idbPut(db, PRIMARY_KEY_ID, freshKey);
    await setStorageValue(FINGERPRINT_KEY, fingerprint);
    return { key: freshKey, fingerprint };
  } finally {
    db.close();
  }
}

async function rotateVaultKey() {
  const db = await openKeyDb();
  try {
    const current = await idbGet(db, PRIMARY_KEY_ID);
    const history = (await idbGet(db, HISTORY_KEY_ID)) || [];
    if (current && current.extractable === false) {
      history.unshift(current);
      if (history.length > 8) history.length = 8;
      await idbPut(db, HISTORY_KEY_ID, history);
    }

    const freshKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    const fingerprint = generateFingerprint();
    await idbPut(db, PRIMARY_KEY_ID, freshKey);
    await setStorageValue(FINGERPRINT_KEY, fingerprint);
    return { fingerprint };
  } finally {
    db.close();
  }
}

async function encryptZeroKnowledge(plainText) {
  const locked = await getStorageValue(LOCK_STATE_KEY, false);
  if (locked) {
    throw new Error('Ama Zero-Knowledge Vault is locked. Open the extension popup to unlock.');
  }
  const { key } = await getOrCreateVaultKey();
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(String(plainText));
  const cipherBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: AAD_BYTES,
      tagLength: 128,
    },
    key,
    encoded
  );
  return `${CIPHER_PREFIX}${toBase64Url(iv)}:${toBase64Url(new Uint8Array(cipherBuffer))}`;
}

async function decryptZeroKnowledge(cipherText) {
  const locked = await getStorageValue(LOCK_STATE_KEY, false);
  if (locked) {
    throw new Error('Ama Zero-Knowledge Vault is locked. Open the extension popup to unlock.');
  }
  if (!cipherText || !cipherText.startsWith(CIPHER_PREFIX)) {
    return cipherText;
  }
  const parts = cipherText.slice(CIPHER_PREFIX.length).split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Malformed zero-knowledge extension ciphertext.');
  }
  const iv = fromBase64Url(parts[0]);
  const cipherBytes = fromBase64Url(parts[1]);

  const db = await openKeyDb();
  try {
    const primary = await idbGet(db, PRIMARY_KEY_ID);
    const history = (await idbGet(db, HISTORY_KEY_ID)) || [];
    const candidates = [primary, ...history].filter((k) => k && k.extractable === false);

    for (const candidateKey of candidates) {
      try {
        const plainBuffer = await crypto.subtle.decrypt(
          {
            name: 'AES-GCM',
            iv,
            additionalData: AAD_BYTES,
            tagLength: 128,
          },
          candidateKey,
          cipherBytes
        );
        return new TextDecoder().decode(plainBuffer);
      } catch {
        // Try previous rotated key in isolated history
      }
    }
    throw new Error('Zero-knowledge decryption failed with isolated vault keys.');
  } finally {
    db.close();
  }
}

async function getVaultStatus() {
  const locked = Boolean(await getStorageValue(LOCK_STATE_KEY, false));
  const { key, fingerprint } = await getOrCreateVaultKey();
  return {
    installed: true,
    unlocked: !locked,
    version: '1.0.0',
    keyFingerprint: fingerprint,
    nonExtractableKey: key.extractable === false,
    algorithm: 'AES-256-GCM (extractable: false)',
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  void (async () => {
    try {
      const action = message?.action;
      if (action === 'PING' || action === 'GET_STATUS') {
        sendResponse({ ok: true, result: await getVaultStatus() });
        return;
      }
      if (action === 'ENCRYPT') {
        const cipherText = await encryptZeroKnowledge(message?.payload?.plainText || '');
        sendResponse({ ok: true, result: { cipherText } });
        return;
      }
      if (action === 'DECRYPT') {
        const plainText = await decryptZeroKnowledge(message?.payload?.cipherText || '');
        sendResponse({ ok: true, result: { plainText } });
        return;
      }
      if (action === 'ROTATE_KEY') {
        const { fingerprint } = await rotateVaultKey();
        sendResponse({ ok: true, result: { keyFingerprint: fingerprint } });
        return;
      }
      if (action === 'SET_LOCKED') {
        await setStorageValue(LOCK_STATE_KEY, Boolean(message?.payload?.locked));
        sendResponse({ ok: true, result: await getVaultStatus() });
        return;
      }
      sendResponse({ ok: false, error: 'Unsupported vault action.' });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : 'Vault operation failed.',
      });
    }
  })();
  return true;
});
