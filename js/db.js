/**
 * مستثمري – طبقة التخزين المحلي (IndexedDB مع بديل localStorage احتياطي)
 * تحفظ البيانات الاقتصادية والتوقعات والمحفظة والتنبيهات والإعدادات محلياً على جهاز المستخدم فقط.
 */

const DB_NAME = 'mustathmiry_db';
const DB_VERSION = 1;
const STORES = ['meta', 'indicators', 'events', 'forecasts', 'stocks', 'portfolio', 'alerts', 'settings'];

let dbPromise = null;
const memoryFallback = new Map();

function hasIndexedDB() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

export function openDB() {
  if (!hasIndexedDB()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: 'id' });
          }
        }
      };

      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function lsKey(store) {
  return `mustathmiry_${store}`;
}

function lsReadAll(store) {
  try {
    const raw = localStorage.getItem(lsKey(store));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return memoryFallback.get(store) || [];
  }
}

function lsWriteAll(store, items) {
  try {
    localStorage.setItem(lsKey(store), JSON.stringify(items));
  } catch {
    memoryFallback.set(store, items);
  }
}

export async function getAll(store) {
  const db = await openDB();
  if (!db) return lsReadAll(store);

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve(lsReadAll(store));
    } catch {
      resolve(lsReadAll(store));
    }
  });
}

export async function getById(store, id) {
  const db = await openDB();
  if (!db) return lsReadAll(store).find((item) => item.id === id) || null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putItem(store, item) {
  const db = await openDB();
  if (!db) {
    const all = lsReadAll(store);
    const idx = all.findIndex((x) => x.id === item.id);
    if (idx >= 0) all[idx] = item;
    else all.push(item);
    lsWriteAll(store, all);
    return item;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(item);
      tx.oncomplete = () => resolve(item);
      tx.onerror = () => resolve(item);
    } catch {
      resolve(item);
    }
  });
}

export async function putMany(store, items) {
  const db = await openDB();
  if (!db) {
    const all = lsReadAll(store);
    for (const item of items) {
      const idx = all.findIndex((x) => x.id === item.id);
      if (idx >= 0) all[idx] = item;
      else all.push(item);
    }
    lsWriteAll(store, all);
    return items;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      for (const item of items) os.put(item);
      tx.oncomplete = () => resolve(items);
      tx.onerror = () => resolve(items);
    } catch {
      resolve(items);
    }
  });
}

export async function deleteItem(store, id) {
  const db = await openDB();
  if (!db) {
    const next = lsReadAll(store).filter((x) => x.id !== id);
    lsWriteAll(store, next);
    return true;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function clearStore(store) {
  const db = await openDB();
  if (!db) {
    lsWriteAll(store, []);
    return true;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function exportAllData() {
  const snapshot = {
    app: 'My Investment Advisor',
    exportedAt: new Date().toISOString(),
    version: DB_VERSION,
    stores: {}
  };
  for (const store of STORES) {
    snapshot.stores[store] = await getAll(store);
  }
  return snapshot;
}

export async function importAllData(snapshot) {
  if (!snapshot || !snapshot.stores) throw new Error('ملف النسخة الاحتياطية غير صالح');
  for (const store of STORES) {
    if (Array.isArray(snapshot.stores[store])) {
      await clearStore(store);
      await putMany(store, snapshot.stores[store]);
    }
  }
  return true;
}

export async function wipeAllData() {
  for (const store of STORES) {
    await clearStore(store);
  }
}
