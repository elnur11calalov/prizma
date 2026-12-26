// Paylaşım: gündəlik nömrə, çağırış linki (yaratma + təhlükəsiz oxuma), liderborddakı yer, mətn
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyNumber, challengeUrl, parseChallenge, cleanName, standingFrom, shareText, boardSnap } from '../www/js/share.js';

const BASE = 'https://example.test/kuboland/';

test('gündəlik çağırışın nömrəsi: 2026-12-01 = #1', () => {
  assert.equal(dailyNumber('2026-12-01'), 1);
  assert.equal(dailyNumber('2026-12-08'), 8);
  assert.equal(dailyNumber('2027-01-01'), 32);
  assert.equal(dailyNumber('nə isə'), 0);
  assert.equal(dailyNumber(''), 0);
});

test('çağırış linki: yaradılır və eyni məlumatla oxunur', () => {
  const d = challengeUrl({ kind: 'daily', key: '2026-12-08', score: 3450, name: 'Elnur' }, BASE);
  assert.equal(d, BASE + '?d=2026-12-08&s=3450&n=Elnur');
  assert.deepEqual(parseChallenge(new URL(d).search), { kind: 'daily', key: '2026-12-08', score: 3450, name: 'Elnur' });
  const r = challengeUrl({ kind: 'record', score: 12000, name: '' }, BASE);
  assert.equal(r, BASE + '?r=12000');
  assert.deepEqual(parseChallenge(new URL(r).search), { kind: 'record', score: 12000, name: '' });
  // Azərbaycan hərfləri və boşluq linkdə düzgün kodlanır
  const az = challengeUrl({ kind: 'record', score: 5, name: 'Şəhla Ə' }, BASE);
  assert.equal(parseChallenge(new URL(az).search).name, 'Şəhla Ə');
});

test('çağırış linki: saxta/zərərli dəyərlər rədd olunur və ya təmizlənir', () => {
  assert.equal(parseChallenge('?d=2026-12-08&s=0'), null);
  assert.equal(parseChallenge('?d=2026-12-08&s=-5'), null);
  assert.equal(parseChallenge('?d=2026-12-08&s=12abc'), null);
  assert.equal(parseChallenge('?d=2026-12-08&s=123456789'), null); // 9 rəqəm
  assert.equal(parseChallenge('?d=2026-12-08&s=10000001'), null); // limitdən çox
  assert.equal(parseChallenge('?d=dünən&s=100'), null);
  assert.equal(parseChallenge('?r=abc'), null);
  assert.equal(parseChallenge('?friend=ABC123'), null);
  assert.equal(parseChallenge(''), null);
  const x = parseChallenge('?r=100&n=' + encodeURIComponent('<img src=x onerror=alert(1)>Uzun ad çox uzun ad'));
  assert.ok(!/[<>"'&]/.test(x.name));
  assert.ok(x.name.length <= 16);
  assert.equal(cleanName('  a\u0000b\nc  '), 'ab c');
});

test('liderborddakı yer və faiz', () => {
  // hələ heç kim oynamayıb, mən qonağam
  assert.deepEqual(standingFrom(0, 0, false), { rank: 1, total: 1, pct: 100 });
  // cədvəldə 10 nəfər (mən də daxil), 2-si məndən yaxşı
  assert.deepEqual(standingFrom(10, 2, true), { rank: 3, total: 10, pct: 78 });
  // qonaq: cədvəldə 10 nəfər, mən 11-ci kimi sayılıram
  assert.deepEqual(standingFrom(10, 2, false), { rank: 3, total: 11, pct: 80 });
  // ən aşağı yer
  assert.deepEqual(standingFrom(5, 4, true), { rank: 5, total: 5, pct: 0 });
});

test('paylaşım mətni: nömrə, xal, faiz, link; rəqibi keçəndə — qeyd', () => {
  const info = { kind: 'daily', key: '2026-12-08', score: 3450, name: 'Elnur', standing: { rank: 3, total: 40, pct: 95 } };
  const s = shareText(info, BASE);
  assert.match(s, /#8/);
  assert.match(s, /95%/);
  assert.ok(s.includes(BASE + '?d=2026-12-08&s=3450&n=Elnur'));
  assert.ok(!s.includes('⚔️'));
  // az oyunçu varsa faiz göstərilmir
  assert.ok(!shareText({ ...info, standing: { rank: 1, total: 2, pct: 100 } }, BASE).includes('%'));
  assert.ok(shareText({ ...info, vs: { name: 'Aysel', score: 3000 } }, BASE).includes('Aysel'));
  assert.ok(!shareText({ ...info, vs: { name: 'Aysel', score: 5000 } }, BASE).includes('Aysel'));
  const rec = shareText({ kind: 'record', score: 12000, name: '' }, BASE);
  assert.ok(rec.includes(BASE + '?r=12000'));
});

test('lövhənin son halı: 64 xana, boş — 0', () => {
  const filled = new Set([0, 9, 63]);
  const board = { get: (x, y) => filled.has(y * 8 + x), colors: new Array(64).fill(0).map((_, i) => (i % 7) + 1) };
  const snap = boardSnap(board);
  assert.equal(snap.length, 64);
  assert.equal(snap.filter(Boolean).length, 3);
  assert.equal(snap[9], board.colors[9]);
  assert.equal(snap[1], 0);
});
