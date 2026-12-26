// Gündəlik çağırış: toxum deterministikdir, lövhədən asılı deyil
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SequenceGenerator, dailySeed, dailyKey, hashSeed } from '../www/js/generator.js';

const ids = (gen, n) => Array.from({ length: n }, (_, k) => gen.set(k).map((p) => p.shape.id + ':' + p.color).join(',')).join('|');

test('eyni tarix → eyni ardıcıllıq (müxtəlif cihazlar / yenidən başlama)', () => {
  const key = '2026-11-28';
  assert.equal(ids(new SequenceGenerator(dailySeed(key)), 40), ids(new SequenceGenerator(dailySeed(key)), 40));
});

test('fərqli tarix → fərqli ardıcıllıq', () => {
  assert.notEqual(ids(new SequenceGenerator(dailySeed('2026-11-28')), 10), ids(new SequenceGenerator(dailySeed('2026-11-29')), 10));
});

test('k-cı dəst əvvəlki dəstlərdən asılı deyil (istənilən sırada eynidir)', () => {
  const g = new SequenceGenerator(dailySeed('2026-11-28'));
  const direct = g.set(17).map((p) => p.shape.id).join();
  for (let k = 0; k < 17; k++) g.set(k);
  assert.equal(g.set(17).map((p) => p.shape.id).join(), direct);
});

test('hər dəstdə 3 fiqur, fərqli rənglər, ilk dəstlərdə böyük fiqur yox, ən çox bir böyük', () => {
  const g = new SequenceGenerator(dailySeed('2026-01-01'));
  for (let k = 0; k < 200; k++) {
    const set = g.set(k);
    assert.equal(set.length, 3);
    assert.equal(new Set(set.map((p) => p.color)).size, 3);
    const big = set.filter((p) => p.shape.tier >= 3).length;
    assert.ok(big <= 1);
    if (k < 3) assert.equal(big, 0);
  }
});

test('gündəlik açar UTC-dir və hash sabitdir', () => {
  assert.equal(dailyKey(new Date(Date.UTC(2026, 10, 28, 23, 59))), '2026-11-28');
  assert.equal(dailyKey(new Date(Date.UTC(2026, 10, 29, 0, 0))), '2026-11-29');
  assert.equal(hashSeed('abc'), hashSeed('abc'));
  assert.notEqual(hashSeed('abc'), hashSeed('abd'));
});

test('toxumlar sabitdir: günün fiqurları və səviyyələr versiyalar arasında dəyişmir', async () => {
  const { getLevel } = await import('../www/js/levels.js');
  assert.equal(dailySeed('2026-12-22'), 3639123823);
  assert.equal(getLevel(1).seed, 1916499137);
  assert.equal(getLevel(120).seed, 1543835963);
});
