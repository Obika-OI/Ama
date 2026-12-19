import { createSecureId } from './ids';

export interface LocalMonitorClipMeta {
  id: string;
  villageToken: string;
  babyName: string;
  capturedByMode: 'camera' | 'monitor';
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  createdAt: string;
  triggerType: 'manual' | 'ai_alert';
  aiTitle?: string;
  aiSummary?: string;
  severity?: 'calm' | 'attention' | 'urgent';
  thumbnailDataUrl?: string;
}

interface StoredMonitorClipRecord extends LocalMonitorClipMeta {
  blob: Blob;
}

const DB_NAME = 'ama_baby_monitor_vault';
const DB_VERSION = 1;
const STORE_NAME = 'clips';
const MAX_TOTAL_BYTES = 220 * 1024 * 1024;
const MAX_CLIP_COUNT = 40;

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_createdAt', 'createdAt', { unique: false });
        store.createIndex('by_village', 'villageToken', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open local video vault.'));
  });
}

function stripBlob(record: StoredMonitorClipRecord): LocalMonitorClipMeta {
  const { blob: _blob, ...meta } = record;
  return meta;
}

export async function listLocalMonitorClips(villageToken?: string): Promise<LocalMonitorClipMeta[]> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const all = (req.result || []) as StoredMonitorClipRecord[];
        const filtered = villageToken
          ? all.filter((c) => !c.villageToken || c.villageToken === villageToken)
          : all;
        filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(filtered.map(stripBlob));
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function getLocalMonitorClipBlob(id: string): Promise<{ blob: Blob; meta: LocalMonitorClipMeta } | null> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const record = req.result as StoredMonitorClipRecord | undefined;
        if (!record || !record.blob) {
          resolve(null);
          return;
        }
        resolve({ blob: record.blob, meta: stripBlob(record) });
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function deleteLocalMonitorClip(id: string): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to delete clip.'));
    };
  });
}

async function enforceLocalStorageQuota(db: IDBDatabase): Promise<void> {
  const all = await new Promise<StoredMonitorClipRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result || []) as StoredMonitorClipRecord[]);
    req.onerror = () => reject(req.error);
  });

  if (all.length <= MAX_CLIP_COUNT) {
    const totalBytes = all.reduce((sum, item) => sum + (item.sizeBytes || item.blob?.size || 0), 0);
    if (totalBytes <= MAX_TOTAL_BYTES) return;
  }

  // Trim oldest AI auto-clips first, then oldest manual clips if still above cap
  const sortedOldestFirst = [...all].sort((a, b) => {
    if (a.triggerType !== b.triggerType) {
      return a.triggerType === 'ai_alert' ? -1 : 1;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  let runningCount = sortedOldestFirst.length;
  let runningBytes = sortedOldestFirst.reduce((sum, item) => sum + (item.sizeBytes || item.blob?.size || 0), 0);
  const toDelete: string[] = [];

  for (const item of sortedOldestFirst) {
    if (runningCount <= MAX_CLIP_COUNT && runningBytes <= MAX_TOTAL_BYTES) break;
    toDelete.push(item.id);
    runningCount -= 1;
    runningBytes -= item.sizeBytes || item.blob?.size || 0;
  }

  if (toDelete.length === 0) return;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    toDelete.forEach((id) => store.delete(id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveLocalMonitorClip(input: {
  blob: Blob;
  villageToken: string;
  babyName: string;
  capturedByMode: 'camera' | 'monitor';
  durationSec: number;
  triggerType: 'manual' | 'ai_alert';
  aiTitle?: string;
  aiSummary?: string;
  severity?: 'calm' | 'attention' | 'urgent';
  thumbnailDataUrl?: string;
}): Promise<LocalMonitorClipMeta> {
  const db = await openVaultDb();
  const id = createSecureId('clip');
  const record: StoredMonitorClipRecord = {
    id,
    villageToken: input.villageToken,
    babyName: input.babyName || 'Baby',
    capturedByMode: input.capturedByMode,
    mimeType: input.blob.type || 'video/webm',
    durationSec: Math.max(1, Math.round(input.durationSec)),
    sizeBytes: input.blob.size,
    createdAt: new Date().toISOString(),
    triggerType: input.triggerType,
    aiTitle: input.aiTitle,
    aiSummary: input.aiSummary,
    severity: input.severity,
    thumbnailDataUrl: input.thumbnailDataUrl,
    blob: input.blob,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store video clip locally.'));
  });

  await enforceLocalStorageQuota(db).catch(() => {});
  db.close();
  return stripBlob(record);
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
