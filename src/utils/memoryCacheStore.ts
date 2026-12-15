export interface CachedMemoryItem {
  id: string;
  url: string;
  date: string;
  note: string;
  babyId?: string;
  hasImage?: boolean;
  updatedAt?: string;
}

const DB_NAME = 'ama_memory_images_vault';
const DB_VERSION = 1;
const STORE_NAME = 'memories';

function openMemoryVault(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open memory vault.'));
  });
}

export async function saveMemoriesToIdb(items: CachedMemoryItem[]): Promise<void> {
  if (typeof indexedDB === 'undefined' || !Array.isArray(items)) return;
  try {
    const db = await openMemoryVault();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      items.slice(0, 60).forEach((item) => {
        if (!item || !item.id) return;
        store.put({
          id: String(item.id),
          url: typeof item.url === 'string' ? item.url : '',
          date: String(item.date || ''),
          note: String(item.note || ''),
          ...(item.babyId ? { babyId: String(item.babyId) } : {}),
          hasImage: Boolean(item.url || item.hasImage),
          updatedAt: item.updatedAt || item.date || new Date().toISOString(),
        });
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed saving memories locally.'));
      };
    });
  } catch {
    // Ignore IndexedDB quota/privacy mode failures gracefully
  }
}

export async function loadMemoriesFromIdb(): Promise<CachedMemoryItem[]> {
  if (typeof indexedDB === 'undefined') return [];
  try {
    const db = await openMemoryVault();
    return await new Promise<CachedMemoryItem[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const rows = Array.isArray(req.result) ? (req.result as CachedMemoryItem[]) : [];
        rows.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
        resolve(rows);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    });
  } catch {
    return [];
  }
}

export async function clearMemoriesFromIdb(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openMemoryVault();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore IndexedDB unavailability
  }
}
