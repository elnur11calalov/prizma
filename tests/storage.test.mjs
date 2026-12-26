// Köhnə adlı yaddaş açarlarının köçürülməsi (yeniləmədən sonra rekord və yarımçıq oyun itməsin)
import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateKeys } from '../www/js/storage.js';

function fakeStore(init, limit = Infinity) {
  const m = new Map(Object.entries(init));
  return {
    m,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (m.size >= limit && !m.has(k)) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
    removeItem: (k) => m.delete(k),
  };
}

test('köhnə açarlar yeni ada köçür, başqa yazılara toxunulmur', () => {
  const s = fakeStore({ 'prizma.profile.v2': '{"best":900}', 'prizma.save.v1': '{"score":5}', 'firebase:x': '1' });
  assert.equal(migrateKeys(s), 2);
  assert.deepEqual(Object.fromEntries(s.m), { 'firebase:x': '1', 'kuboland.profile.v2': '{"best":900}', 'kuboland.save.v1': '{"score":5}' });
  assert.equal(migrateKeys(s), 0, 'ikinci dəfə heç nə etmir');
});

test('yeni yazı varsa, köhnəsi onu əvəz etmir', () => {
  const s = fakeStore({ 'prizma.profile.v2': 'köhnə', 'kuboland.profile.v2': 'yeni' });
  migrateKeys(s);
  assert.deepEqual(Object.fromEntries(s.m), { 'kuboland.profile.v2': 'yeni' });
});

test('yer olmayanda köhnə yazı silinmir', () => {
  const s = fakeStore({ 'prizma.profile.v2': 'x' }, 1);
  migrateKeys(s);
  assert.equal(s.getItem('prizma.profile.v2'), 'x');
});
