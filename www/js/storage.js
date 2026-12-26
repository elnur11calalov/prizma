// Təhlükəsiz yaddaş (localStorage əlçatan olmadıqda yaddaşda saxlayır)
const mem = new Map();

// Oyun 2026-12-dək başqa adla idi və açarlar "prizma." ilə başlayırdı. Yeniləmədən sonra rekord,
// kristal və yarımçıq oyun itməsin deyə yazılar bir dəfə yeni açarlara köçürülür.
const OLD_PREFIX = 'prizma.';
const PREFIX = 'kuboland.';
export function migrateKeys(store) {
  const old = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && k.startsWith(OLD_PREFIX)) old.push(k);
  }
  for (const k of old) {
    const to = PREFIX + k.slice(OLD_PREFIX.length);
    try {
      if (store.getItem(to) == null) store.setItem(to, store.getItem(k));
      store.removeItem(k);
    } catch {
      /* yer yoxdur — köhnə yazı qalır, növbəti açılışda yenə yoxlanır */
    }
  }
  return old.length;
}

let ls = null;
try {
  const k = '__kuboland_test__';
  window.localStorage.setItem(k, '1');
  window.localStorage.removeItem(k);
  ls = window.localStorage;
  migrateKeys(ls);
} catch {
  ls = null;
}

export const storage = {
  get(key, fallback = null) {
    try {
      const raw = ls ? ls.getItem(key) : mem.get(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    const raw = JSON.stringify(value);
    try {
      if (ls) ls.setItem(key, raw);
      else mem.set(key, raw);
    } catch {
      mem.set(key, raw);
    }
  },
  remove(key) {
    try {
      if (ls) ls.removeItem(key);
    } catch {
      /* boş */
    }
    mem.delete(key);
  },
};
