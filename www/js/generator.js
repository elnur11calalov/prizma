// Ağıllı fiqur generatoru:
//  • hər dəst üçün ən azı bir həll yolu olmasını yoxlayır (ədalətli oyun)
//  • taxta dolduqca kiçik fiqurların ehtimalını artırır ("xilasetmə")
//  • xətt təmizləmə fürsətlərini yaradır (axıcı, məmnunedici ritm)
//  • xal artdıqca çətinliyi yavaş-yavaş yüksəldir
import { SHAPES, GRID } from './config.js';
import { canPlaceRows, placeRows, anyFitRows, bestClearRows, popcount8 } from './board.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillCount(rows) {
  let n = 0;
  for (let r = 0; r < GRID; r++) n += popcount8(rows[r]);
  return n;
}

function tierFactor(tier, score, fill) {
  // score: 0 → 20000+ ; fill: 0..1
  const prog = Math.min(1, score / 20000);
  const crowd = Math.max(0, (fill - 0.45) / 0.4); // 0..1 (taxta dolduqca)
  switch (tier) {
    case 0: return 0.7 + crowd * 2.2 - prog * 0.2;
    case 1: return 1.0 + crowd * 0.8;
    case 2: return 0.85 + prog * 0.45 - crowd * 0.35;
    case 3: return 0.55 + prog * 0.75 - crowd * 0.45;
    default: return 1;
  }
}

function weightedPick(list, weights, rnd) {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  let r = rnd() * total;
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r <= 0) return list[i];
  }
  return list[list.length - 1];
}

// Dəstin bütün sıralamalarla yerləşdirilə bilməsini yoxla (büdcə ilə məhdud DFS)
function solvable(rows, pieces, budget) {
  const state = { nodes: 0, budget };
  const used = [false, false, false];
  const stack = [];
  for (let d = 0; d <= pieces.length; d++) stack.push(new Uint8Array(GRID));
  function dfs(cur, depth) {
    if (depth === pieces.length) return true;
    if (++state.nodes > state.budget) return true; // büdcə bitdi → həll var hesab et
    const tried = new Set();
    for (let i = 0; i < pieces.length; i++) {
      if (used[i]) continue;
      const sh = pieces[i];
      if (tried.has(sh.id)) continue;
      tried.add(sh.id);
      used[i] = true;
      const next = stack[depth + 1];
      for (let y = 0; y <= GRID - sh.h; y++) {
        for (let x = 0; x <= GRID - sh.w; x++) {
          if (!canPlaceRows(cur, sh, x, y)) continue;
          placeRows(cur, sh, x, y, next);
          if (dfs(next, depth + 1)) {
            used[i] = false;
            return true;
          }
          if (state.nodes > state.budget) {
            used[i] = false;
            return true;
          }
        }
      }
      used[i] = false;
    }
    return false;
  }
  return dfs(rows, 0);
}

export class PieceGenerator {
  constructor(seed = (Math.random() * 2 ** 32) >>> 0) {
    this.rnd = mulberry32(seed);
    this.lastColors = [];
  }

  pickColor(exclude) {
    const n = 7;
    let c;
    let guard = 0;
    do {
      c = 1 + Math.floor(this.rnd() * n);
    } while (exclude.includes(c) && guard++ < 12);
    return c;
  }

  /**
   * @param rows   Taxtanın sıra bit-maskaları
   * @param ctx    { score, movesSinceClear, combo }
   * @param easy   true → yalnız kiçik fiqurlar (dirçəliş üçün)
   */
  generate(rows, ctx = {}, easy = false) {
    const score = ctx.score || 0;
    const since = ctx.movesSinceClear || 0;
    const fill = fillCount(rows) / (GRID * GRID);

    // Hər fiqurun çəkisi və təmizləmə potensialı
    const weights = new Array(SHAPES.length);
    const clearers = [];
    const clearW = [];
    const fitting = [];
    const fitW = [];
    for (let i = 0; i < SHAPES.length; i++) {
      const s = SHAPES[i];
      let w = s.weight * tierFactor(s.tier, score, fill);
      if (easy && s.tier > 1) w *= 0.05;
      weights[i] = Math.max(0.05, w);
      const bc = bestClearRows(rows, s);
      if (bc >= 0) {
        fitting.push(s);
        fitW.push(weights[i]);
      }
      if (bc > 0) {
        clearers.push(s);
        clearW.push(weights[i] * (1 + bc * 0.6) * (s.size >= 3 ? 1.2 : 0.8));
      }
    }

    // Təmizləmə fürsəti ehtimalı: uzun müddət təmizləmə olmadıqda və taxta dolduqca artır
    const clearChance = Math.min(0.82, 0.28 + since * 0.07 + Math.max(0, fill - 0.35) * 0.9);

    let best = null;
    for (let attempt = 0; attempt < 24; attempt++) {
      const set = [];
      const counts = {};
      for (let k = 0; k < 3; k++) {
        let s;
        if (clearers.length && this.rnd() < clearChance * (k === 0 ? 1 : 0.55)) {
          s = weightedPick(clearers, clearW, this.rnd);
        } else if (attempt > 8 && fitting.length) {
          s = weightedPick(fitting, fitW, this.rnd);
        } else {
          s = weightedPick(SHAPES, weights, this.rnd);
        }
        // eyni fiqur 2-dən çox olmasın
        if ((counts[s.id] || 0) >= 1 && this.rnd() < 0.7) {
          k--;
          continue;
        }
        counts[s.id] = (counts[s.id] || 0) + 1;
        set.push(s);
      }
      // ən azı biri sığmalıdır
      if (!set.some((s) => anyFitRows(rows, s))) continue;
      const budget = attempt < 12 ? 4000 : 1500;
      if (solvable(rows, set, budget)) {
        best = set;
        break;
      }
      if (!best) best = set;
    }

    if (!best || !best.some((s) => anyFitRows(rows, s))) {
      // Ehtiyat variant: sığan ən kiçik fiqurlar
      const small = SHAPES.filter((s) => s.tier === 0 && anyFitRows(rows, s));
      best = [];
      for (let k = 0; k < 3; k++) {
        best.push(small.length ? small[Math.floor(this.rnd() * small.length)] : SHAPES[0]);
      }
    }

    // Qarışdır və rəng ver
    for (let i = best.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [best[i], best[j]] = [best[j], best[i]];
    }
    const colors = [];
    return best.map((shape) => {
      const color = this.pickColor(colors);
      colors.push(color);
      return { shape, color };
    });
  }
}

// ─────────────────────────────────────────────────────────────
//  Gündəlik çağırış: tarixə görə toxum → hamı üçün EYNİ fiqur ardıcıllığı.
//  Lövhədən asılı deyil: k-cı dəst yalnız (toxum, k)-dan hesablanır,
//  ona görə hansı gedişləri etməyindən asılı olmayaraq ardıcıllıq eynidir.
// ─────────────────────────────────────────────────────────────
export function dailyKey(d = new Date()) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

// FNV-1a 32-bit
// from — əvvəlki hissənin hash-ı: hashSeed('b', hashSeed('a')) === hashSeed('ab')
export function hashSeed(str, from = 0x811c9dc5) {
  let h = from;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Sabit toxum: dəyişsə, günün fiqurları versiyalar arasında fərqlənər və liderbord ədalətsiz olar
const DAILY_SEED = 0xcfe242da;

export function dailySeed(key) {
  return hashSeed(key, DAILY_SEED);
}

export class SequenceGenerator {
  constructor(seed) {
    this.seed = seed >>> 0;
  }

  // k-cı dəst (0-dan): 3 fiqur + rəng
  set(k) {
    const rnd = mulberry32((this.seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0);
    // çətinlik dəstlər irəlilədikcə yavaş-yavaş artır; ilk dəstlərdə böyük fiqur yoxdur
    const prog = Math.min(20000, k * 450);
    const weights = SHAPES.map((s) => {
      if (k < 3 && s.tier >= 3) return 0;
      return Math.max(0.05, s.weight * tierFactor(s.tier, prog, 0.35));
    });
    const out = [];
    let big = 0;
    let guard = 0;
    while (out.length < 3 && guard++ < 50) {
      const s = weightedPick(SHAPES, weights, rnd);
      if (s.tier >= 3 && big >= 1) continue; // dəstdə ən çox bir böyük fiqur
      if (out.some((o) => o.shape.id === s.id) && rnd() < 0.7) continue;
      if (s.tier >= 3) big++;
      out.push({ shape: s, color: 0 });
    }
    const used = [];
    for (const p of out) {
      let c;
      let g = 0;
      do {
        c = 1 + Math.floor(rnd() * 7);
      } while (used.includes(c) && g++ < 12);
      used.push(c);
      p.color = c;
    }
    return out;
  }
}
