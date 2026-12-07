import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFriendCode, normalizeCode, CODE_RE, monthBoard, buildEntry, entryPlausible, sortRows, chunk } from '../www/js/social.js';
import { comboMultiplier, MAX_COMBO_MULT } from '../www/js/config.js';
import { mergeRecent, sanitizeRecent, RECENT_MAX } from '../www/js/sync-merge.js';
import { ProfileModel, freshState } from '../www/js/profile-model.js';
import { mulberry32 } from '../www/js/generator.js';

test('dost kodu: format, normallaşdırma', () => {
  const rnd = mulberry32(5);
  for (let i = 0; i < 500; i++) assert.match(makeFriendCode(rnd), CODE_RE);
  assert.equal(normalizeCode(' abc-de 2x '), 'ABCDE2X');
  assert.ok(!CODE_RE.test('ABCDE0O')); // qarışdırılan simvollar yoxdur
});

test('aylıq liderbord açarı UTC-dir', () => {
  assert.equal(monthBoard(new Date(Date.UTC(2026, 0, 31, 23, 59))), 'm-2026-01');
  assert.equal(monthBoard(new Date(Date.UTC(2026, 10, 1, 0, 0))), 'm-2026-11');
});

test('liderbord qeydi: qaydalarla uyğun yoxlama', () => {
  const ok = buildEntry({ score: 12000, moves: 80, lines: 50, duration: 95.37 }, { name: 'Elnur', avatar: 'g', photo: 'https://lh3.googleusercontent.com/a/x' });
  assert.equal(ok.duration, 95.4);
  assert.equal(ok.photo, 'https://lh3.googleusercontent.com/a/x');
  assert.ok(entryPlausible(ok));
  assert.ok(entryPlausible({ ...ok, score: 80 * 800 + 10000 }));
  assert.ok(!entryPlausible({ ...ok, score: 80 * 800 + 10001 }));
  assert.ok(!entryPlausible({ ...ok, duration: 10 }));
  assert.ok(!entryPlausible({ ...ok, lines: 481 }));
  const noPhoto = buildEntry({ score: 10, moves: 1, lines: 0, duration: 1 }, { name: 'A', avatar: 'a3', photo: 'https://x/y' });
  assert.equal(noPhoto.photo, undefined);
});

test('seriya vurğusu x5-də dayanır (liderbord limiti ilə uyğun)', () => {
  assert.equal(comboMultiplier(1), 1);
  assert.equal(comboMultiplier(3), 2);
  assert.equal(comboMultiplier(9), MAX_COMBO_MULT);
  assert.equal(comboMultiplier(50), MAX_COMBO_MULT);
});

test('sıralama və hissələrə bölmə', () => {
  const r = sortRows([{ name: 'b', score: 5, moves: 3 }, { name: 'a', score: 9, moves: 9 }, { name: 'c', score: 5, moves: 1 }]);
  assert.deepEqual(r.map((x) => x.name), ['a', 'c', 'b']);
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test('son oyunlar: cihazlar arasında birləşir, təkrarsız, ən çox 30', () => {
  const g = (t, s) => ({ t, s, l: 1, d: 10, m: 5 });
  const a = Array.from({ length: 25 }, (_, i) => g(1000 + i * 10, i));
  const b = Array.from({ length: 25 }, (_, i) => g(1005 + i * 10, i + 100));
  const dup = [g(1000, 999)]; // eyni oyun (dirçəlişdən sonra daha yüksək xal)
  const m = mergeRecent([a, b, dup]);
  assert.equal(m.length, RECENT_MAX);
  for (let i = 1; i < m.length; i++) assert.ok(m[i].t > m[i - 1].t);
  assert.deepEqual(sanitizeRecent([{ t: 1, s: 'x', l: -5, d: 2, m: 3 }, 'bad', [1, 2, 3, 4, 5]]), [{ t: 1, s: 0, l: 0, d: 2, m: 3 }]);
});

test('son oyunlar Firestore-a uyğundur (iç-içə massiv yoxdur)', () => {
  const m = new ProfileModel(freshState());
  m.recordGame({ start: 5, score: 10, lines: 1, duration: 3, moves: 2 });
  const hasNested = (v) => Array.isArray(v) ? v.some((x) => Array.isArray(x) || hasNested(x)) : v && typeof v === 'object' ? Object.values(v).some(hasNested) : false;
  assert.equal(hasNested(m.s.me), false);
});

test('oyun qeydi: dirçəlişdən sonra eyni oyun yenilənir, rekordlar artır', () => {
  const m = new ProfileModel(freshState());
  m.recordGame({ start: 111, score: 500, lines: 4, duration: 30, moves: 20 });
  m.recordGame({ start: 111, score: 900, lines: 9, duration: 50, moves: 35 });
  m.recordGame({ start: 222, score: 100, lines: 1, duration: 10, moves: 5 });
  const r = m.recentGames();
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { t: 111, s: 900, l: 9, d: 50, m: 35 });
  assert.equal(m.stats().maxLinesGame, 9);
  assert.equal(m.stats().longestGame, 35);
});
