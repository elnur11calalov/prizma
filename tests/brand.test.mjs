// Oyunun köhnə adı yalnız icazəli yerlərdə qala bilər (CLAUDE.md → "Oyunun adı")
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const OLD = /prizma|pri̇zma|призм/i;
const PACKAGE = /az[./]prizma[./]blockpuzzle/g; // Play-dəki paket adı dəyişdirilmir
const ALLOWED = new Set(['www/js/storage.js', 'tests/storage.test.mjs', 'tests/brand.test.mjs']); // köhnə rekordların köçürülməsi
const BINARY = /\.(png|jpe?g|webp|woff2?|jar|ico)$/i;

test('köhnə ad heç bir faylda və fayl adında qalmayıb', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
  const bad = [];
  for (const f of files) {
    if (OLD.test(f.replace(PACKAGE, ''))) bad.push(f);
    if (ALLOWED.has(f) || BINARY.test(f)) continue;
    let text;
    try { text = readFileSync(new URL(encodeURI(f), ROOT), 'utf8'); } catch { continue; } // silinmiş, hələ commit olunmamış fayl
    text.split('\n').forEach((line, i) => { if (OLD.test(line.toLowerCase().replace(PACKAGE, ''))) bad.push(`${f}:${i + 1}`); });
  }
  assert.deepEqual(bad, []);
});
