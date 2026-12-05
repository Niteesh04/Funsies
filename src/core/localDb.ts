// Local-Only IndexedDB Persistence (WinCrypt88DB) with localStorage fallback — NO LOGIN, NO API, NO CLOUD

export interface SavedForensicCase {
  id: string;
  title: string;
  module: string;
  payload: string;
  notes: string;
  createdAt: number;
}

const DB_NAME = 'WinCrypt88DB';
const DB_VERSION = 1;
const STORE_NAME = 'cases';
const LS_FALLBACK_KEY = 'wincrypt88_local_cases_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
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
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

function lsRead(): SavedForensicCase[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function lsWrite(items: SavedForensicCase[]): void {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore quota error
  }
}

export async function listLocalCases(): Promise<SavedForensicCase[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as SavedForensicCase[]) || [];
        items.sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return lsRead().sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function saveLocalCase(entry: Omit<SavedForensicCase, 'id' | 'createdAt'>): Promise<SavedForensicCase> {
  const full: SavedForensicCase = {
    ...entry,
    id: `case-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(full);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = lsRead();
    existing.unshift(full);
    lsWrite(existing);
  }
  return full;
}

export async function deleteLocalCase(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = lsRead().filter((c) => c.id !== id);
    lsWrite(existing);
  }
}

// Seed default offline cases on first visit if empty
export async function ensureSeededLocalCases(): Promise<SavedForensicCase[]> {
  const existing = await listLocalCases();
  if (existing.length > 0) return existing;
  await saveLocalCase({
    title: 'Sample 01: XOR Hex Flag',
    module: 'classical',
    payload: '1c161b1d211f1d1b056b636262051908030a0e1505171b090e1f0827',
    notes: 'Single-byte XOR key 0x5A',
  });
  await saveLocalCase({
    title: 'Sample 02: Cyrillic Domain Spoof',
    module: 'homoglyph',
    payload: 'https://\u0440\u0430\u0443\u0440\u0430\u04cf.com',
    notes: 'Mixed Cyrillic + Latin IDN homoglyph example',
  });
  return listLocalCases();
}
