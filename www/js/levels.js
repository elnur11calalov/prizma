// ─────────────────────────────────────────────────────────────
//  Səyahət: dünyalar və səviyyələr (deterministik generator — hər cihazda eyni səviyyə)
//
//  8 dünya × 15 səviyyə = 120 səviyyə (120-dən sonra dünyalar yeni dövrədə daha çətin təkrarlanır).
//  Hər dünyanın öz mexanikası var; yeni mexanika ilk dəfə gələndə səviyyə onu öyrədir.
//  5 və 10-cu səviyyələr "çətin", 15-ci "boss" (bir neçə hədəf).
//  Gediş limitləri bot ilə kalibrlənib (tools/calibrate-levels.mjs → levels-data.js).
// ─────────────────────────────────────────────────────────────
import { GRID } from './config.js';
import { mulberry32, hashSeed } from './generator.js';

// Səviyyə toxumları sabitdir: dəyişsə, 120 səviyyənin hamısı dəyişər (yenidən kalibrləmə lazım olar)
const LEVEL_SEED = 0x101eb788;
const PIECES_SEED = 0xf9ef4ea;
import { LEVEL_MOVES, LEVEL_EASE } from './levels-data.js';

export const LEVELS_PER_WORLD = 15;

// theme — xəritədə dünyanın rəngləri; mech — mexanikalar (ilk — dünyanın yeniliyi);
// reward — dünya bitəndə verilən kolleksiya elementi (artıq varsa — kristal)
export const WORLDS = [
  { id: 1, theme: 'prism', mech: ['score', 'lines', 'gem'], reward: ['effect', 'confetti'] },
  { id: 2, theme: 'ocean', mech: ['stone', 'gem', 'lines'], reward: ['board', 'wood'] },
  { id: 3, theme: 'frost', mech: ['ice', 'gem', 'stone'], reward: ['effect', 'bubbles'] },
  { id: 4, theme: 'sakura', mech: ['gem', 'ice', 'stone', 'lines'], reward: ['board', 'marble'] },
  { id: 5, theme: 'neon', mech: ['bomb', 'gem', 'ice'], reward: ['effect', 'pixels'] },
  { id: 6, theme: 'lava', mech: ['stone', 'bomb', 'ice', 'gem'], reward: ['board', 'metal'] },
  { id: 7, theme: 'aurora', mech: ['ice', 'gem', 'bomb', 'stone', 'score'], reward: ['effect', 'stardust'] },
  { id: 8, theme: 'galaxy', mech: ['gem', 'ice', 'stone', 'bomb', 'lines'], reward: ['board', 'gold'] },
];
export const TOTAL_LEVELS = WORLDS.length * LEVELS_PER_WORLD;
export const WORLD_COINS = 300;

// Mexanikanın ilk dəfə göründüyü səviyyə (öyrədici ipucu üçün)
export const INTRO = { score: 1, lines: 2, gem: 4, stone: 16, ice: 31, bomb: 61 };

export function worldIndex(n) {
  return Math.floor((n - 1) / LEVELS_PER_WORLD);
}
export function worldOf(n) {
  return WORLDS[worldIndex(n) % WORLDS.length];
}

// ─── Lövhə düzümü ───
function cleanupFullLines(grid, rnd) {
  for (let guard = 0; guard < 20; guard++) {
    let changed = false;
    for (let y = 0; y < GRID; y++) {
      if (grid.slice(y * GRID, y * GRID + GRID).every(Boolean)) {
        grid[y * GRID + Math.floor(rnd() * GRID)] = 0;
        changed = true;
      }
    }
    for (let x = 0; x < GRID; x++) {
      let full = true;
      for (let y = 0; y < GRID; y++) if (!grid[y * GRID + x]) full = false;
      if (full) {
        grid[Math.floor(rnd() * GRID) * GRID + x] = 0;
        changed = true;
      }
    }
    if (!changed) return;
  }
}

// Simmetrik naxış: "scatter" | "pillars" | "bars" | "ring" | "blobs" | "diag"
function pattern(rnd, count) {
  const grid = new Array(GRID * GRID).fill(0);
  const fams = ['scatter', 'pillars', 'bars', 'ring', 'blobs', 'diag'];
  const fam = fams[Math.floor(rnd() * fams.length)];
  const sym = Math.floor(rnd() * 3); // 0: üfüqi güzgü, 1: şaquli güzgü, 2: fırlanma
  const set = (x, y) => {
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return;
    grid[y * GRID + x] = 1;
    if (sym === 0) grid[y * GRID + (GRID - 1 - x)] = 1;
    else if (sym === 1) grid[(GRID - 1 - y) * GRID + x] = 1;
    else grid[(GRID - 1 - y) * GRID + (GRID - 1 - x)] = 1;
  };
  const filled = () => grid.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (filled() < count && guard++ < 400) {
    const x = Math.floor(rnd() * GRID);
    const y = Math.floor(rnd() * GRID);
    if (fam === 'scatter') set(x, y);
    else if (fam === 'pillars') {
      const len = 2 + Math.floor(rnd() * 3);
      const yy = rnd() < 0.5 ? 0 : GRID - len;
      for (let k = 0; k < len; k++) set(x, yy + k);
    } else if (fam === 'bars') {
      const len = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < len; k++) set(Math.min(GRID - 1, x + k), y);
    } else if (fam === 'ring') {
      const edge = Math.floor(rnd() * 4);
      const p = Math.floor(rnd() * GRID);
      if (edge === 0) set(p, 0);
      else if (edge === 1) set(p, GRID - 1);
      else if (edge === 2) set(0, p);
      else set(GRID - 1, p);
    } else if (fam === 'blobs') {
      set(x, y);
      set(x + 1, y);
      if (rnd() < 0.6) set(x, y + 1);
      if (rnd() < 0.4) set(x + 1, y + 1);
    } else {
      const d = Math.floor(rnd() * GRID);
      set(d, d);
      if (rnd() < 0.5) set(d, GRID - 1 - d);
    }
  }
  // naxış hədəf sayına çatmadısa — təsadüfi simmetrik xanalarla tamamla
  while (filled() < count && guard++ < 800) set(Math.floor(rnd() * GRID), Math.floor(rnd() * GRID));
  cleanupFullLines(grid, rnd);
  return grid;
}

function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ─── Hədəflərin seçimi ───
// ease: 0..3 — kalibrləmə bot ilə çox çətin çıxan səviyyəni yüngülləşdirir
function goalsFor(n, rnd, ease = 0) {
  const wi = worldIndex(n);
  const W = WORLDS[wi % WORLDS.length];
  const cycle = Math.floor(wi / WORLDS.length);
  const k = ((n - 1) % LEVELS_PER_WORLD) + 1;
  const boss = k === LEVELS_PER_WORLD;
  const hard = k === 5 || k === 10;
  // Dünya 1: yavaş öyrənmə — xal, xətt, sonra kristal
  let mechs;
  const intro = Object.keys(INTRO).find((m) => INTRO[m] === n);
  if (intro) mechs = [intro]; // yeni mexanika ilk dəfə — tək başına, asan
  else if (n === 3) mechs = ['score'];
  else if (k === 1) mechs = [W.mech[0]]; // dünyanın yeniliyi tək başına
  else {
    const pool = W.mech.filter((m) => n >= INTRO[m]);
    const count = boss ? Math.min(3, pool.length, 2 + (wi >= 3 ? 1 : 0)) : hard ? Math.min(2, pool.length) : k >= 7 && rnd() < 0.35 + wi * 0.06 ? Math.min(2, pool.length) : 1;
    // dünyanın yeni mexanikası tez-tez gəlsin
    mechs = [];
    const order = shuffle(pool.slice(), rnd);
    if (pool.includes(W.mech[0]) && rnd() < 0.55) order.unshift(W.mech[0]);
    for (const m of order) if (!mechs.includes(m) && mechs.length < count) mechs.push(m);
  }
  const d = wi + cycle * 3; // çətinlik pilləsi
  const mult = (boss ? 1.35 : hard ? 1.15 : 1) * (mechs.length > 1 ? 0.75 : 1) * (1 - 0.13 * ease);
  const goals = [];
  const gemColors = shuffle([1, 2, 3, 4, 5, 6, 7], rnd);
  for (const m of mechs) {
    if (m === 'score') goals.push({ t: 'score', n: Math.round(((500 + d * 220 + k * 70) * mult) / 50) * 50 });
    else if (m === 'lines') goals.push({ t: 'lines', n: Math.round((5 + d * 1.2 + k * 0.35) * mult) });
    else if (m === 'gem') {
      const two = d >= 2 && rnd() < 0.45 && mechs.length === 1;
      const per = Math.max(3, Math.round(((4 + d * 1.1 + k * 0.3) * mult) / (two ? 1.4 : 1)));
      goals.push({ t: 'gem', c: gemColors[0], n: per });
      if (two) goals.push({ t: 'gem', c: gemColors[1], n: Math.max(3, per - 1) });
    } else if (m === 'ice') goals.push({ t: 'ice', n: Math.min(18, Math.round((4 + d * 0.9 + k * 0.3) * mult)) });
    else if (m === 'stone') goals.push({ t: 'stone', n: Math.min(18, Math.round((5 + d * 0.9 + k * 0.3) * mult)) });
    else if (m === 'bomb') goals.push({ t: 'bomb', n: n === INTRO.bomb ? 1 : Math.max(1, Math.min(3, 1 + Math.floor(d / 4) + (boss ? 1 : 0) - (ease >= 2 ? 1 : 0))) });
  }
  return { goals, boss, hard, k, wi, d };
}

// ─── Səviyyə ───
const cache = new Map();

export function getLevel(n) {
  n = Math.max(1, Math.floor(n));
  if (cache.has(n)) return cache.get(n);
  const level = buildLevel(n, LEVEL_EASE[n - 1] || 0);
  level.moves = LEVEL_MOVES[n - 1] || fallbackMoves(level);
  cache.set(n, level);
  return level;
}

// Gediş limiti olmadan səviyyə (kalibrləmə aləti üçün də)
export function buildLevel(n, ease = 0) {
  const rnd = mulberry32(hashSeed(String(n), LEVEL_SEED));
  const { goals, boss, hard, k, wi, d } = goalsFor(n, rnd, ease);
  // Xüsusi xanalar
  const need = { g: [], i: 0, s: 0, b: 0 };
  for (const g of goals) {
    if (g.t === 'gem') need.g.push({ c: g.c, n: Math.max(2, Math.ceil(g.n * 0.45)) });
    if (g.t === 'ice') need.i = g.n;
    if (g.t === 'stone') need.s = g.n;
    if (g.t === 'bomb') need.b = g.n;
  }
  const specials = need.g.reduce((a, g) => a + g.n, 0) + need.i + need.s + need.b;
  // Adi bloklar: dünya irəlilədikcə lövhə bir az dolu başlayır
  const plain = Math.max(0, Math.round(3 + Math.min(10, d * 1.2 + k * 0.3) + rnd() * 3) - ease * 3);
  const total = Math.min(30, specials + plain);
  const grid = pattern(rnd, total);
  const cells = shuffle(
    grid.map((v, i) => (v ? i : -1)).filter((i) => i >= 0),
    rnd
  );
  const colors = new Array(GRID * GRID).fill(0);
  const kinds = new Array(GRID * GRID).fill('.');
  let p = 0;
  const take = () => (p < cells.length ? cells[p++] : -1);
  // bombalar lövhənin ortasına yaxın olmasın deyə əvvəlcə künclərdən uzaq yer seçilir
  for (let b = 0; b < need.b; b++) {
    const i = take();
    if (i < 0) break;
    kinds[i] = 'b';
    colors[i] = 8;
  }
  for (let s = 0; s < need.s; s++) {
    const i = take();
    if (i < 0) break;
    kinds[i] = 's';
    colors[i] = 8;
  }
  for (let s = 0; s < need.i; s++) {
    const i = take();
    if (i < 0) break;
    kinds[i] = 'i';
    colors[i] = 1 + Math.floor(rnd() * 7);
  }
  for (const g of need.g) {
    for (let s = 0; s < g.n; s++) {
      const i = take();
      if (i < 0) break;
      kinds[i] = 'g';
      colors[i] = g.c;
    }
  }
  while (p < cells.length) {
    const i = take();
    colors[i] = 1 + Math.floor(rnd() * 7);
  }
  // Daş/buz/bomba hədəfi lövhədəki faktiki saya bərabər olsun
  for (const g of goals) {
    if (g.t === 'ice') g.n = kinds.filter((x) => x === 'i').length;
    if (g.t === 'stone') g.n = kinds.filter((x) => x === 's').length;
    if (g.t === 'bomb') g.n = kinds.filter((x) => x === 'b').length;
  }
  const level = {
    n,
    world: wi + 1,
    k,
    boss,
    hard,
    theme: WORLDS[wi % WORLDS.length].theme,
    goals: goals.filter((g) => g.n > 0),
    // bombalar: ilk bomba bu qədər gedişə partlayır, hər növbəti +4 (setupLevel)
    bombTimer: Math.max(10, 16 - Math.floor(d / 2) - (boss ? 1 : 0)) + ease * 3,
    layout: { colors: colors.join(''), kinds: kinds.join('') },
    seed: hashSeed(String(n), PIECES_SEED),
    intro: Object.keys(INTRO).find((m) => INTRO[m] === n) || null,
    ease,
    moves: 0,
  };
  return level;
}

// Kalibrlənmiş cədvəldən kənar səviyyələr üçün təxmini formula
export function fallbackMoves(level) {
  let m = 10;
  for (const g of level.goals) {
    if (g.t === 'score') m += g.n / 95;
    else if (g.t === 'lines') m += g.n * 1.9;
    else if (g.t === 'gem') m += g.n * 1.6;
    else if (g.t === 'ice') m += g.n * 1.2;
    else if (g.t === 'stone') m += g.n * 0.9;
    else if (g.t === 'bomb') m += g.n * 2;
  }
  return Math.max(12, Math.min(60, Math.round(m)));
}
