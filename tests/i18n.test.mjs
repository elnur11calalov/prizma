// Bütün dillərdə eyni açarlar olmalıdır (yeni mətnlər 4 dilə əlavə olunsun)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRINGS, LANGS } from '../www/js/i18n.js';

test('4 dildə açarlar eynidir və boş mətn yoxdur', () => {
  const base = Object.keys(STRINGS.az).sort();
  for (const { id } of LANGS) {
    assert.deepEqual(Object.keys(STRINGS[id]).sort(), base, `dil: ${id}`);
    for (const k of base) assert.ok(String(STRINGS[id][k]).length > 0, `${id}.${k} boşdur`);
  }
});

test('parametr yer tutucuları ({n}, {name}...) bütün dillərdə eynidir', () => {
  for (const k of Object.keys(STRINGS.az)) {
    const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
    for (const { id } of LANGS) assert.equal(ph(STRINGS[id][k]), ph(STRINGS.az[k]), `${id}.${k}`);
  }
});

// Eyni dil blokunda iki dəfə yazılmış açar: JS səssizcə sonuncunu götürür — bir mətn digərini əvəz edir
test('heç bir dildə təkrar açar yoxdur', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../www/js/i18n.js', import.meta.url), 'utf8');
  const blocks = src.split(/^  (?=[a-z]{2}: \{$)/m).slice(1);
  assert.equal(blocks.length, LANGS.length);
  for (const b of blocks) {
    const lang = b.slice(0, 2);
    const seen = new Set();
    for (const m of b.matchAll(/^    ([A-Za-z0-9_]+):/gm)) {
      assert.ok(!seen.has(m[1]), `${lang}.${m[1]} iki dəfə yazılıb`);
      seen.add(m[1]);
    }
  }
});
