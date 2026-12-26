// ─────────────────────────────────────────────────────────────
//  Səyahət rejiminin qaydaları (saf JS — DOM-dan asılı deyil, test olunur, bot istifadə edir)
//
//  Lövhədə klassik Board + əlavə "qatlar":
//    kind[i]  — xananın növü: adi / kristal / buz / daş / bomba
//    hp[i]    — buzun gücü (2 → çatlamış 1 → sınır)
//    timer[i] — bombanın geri sayımı (hər gedişdə 1 azalır, 0 → məğlubiyyət)
//
//  Hədəflər: score (xal), lines (xətt), gem (rəngli kristal), ice (buz), stone (daş), bomb (bomba söndür)
// ─────────────────────────────────────────────────────────────
import { GRID } from './config.js';

export const K_NONE = 0;
export const K_GEM = 1;
export const K_ICE = 2;
export const K_STONE = 3;
export const K_BOMB = 4;
export const STONE_COLOR = 8; // boz

// Səviyyə sonunda hər qalan gediş bu qədər bonus xal verir
export const MOVE_BONUS = 60;
// Ulduzlar: qalan gedişlərin payı (limitdən) — 3★ ≥ 30%, 2★ ≥ 12%
export const STAR_KEEP = [0, 0.12, 0.3];

export function makeLayers() {
  return { kind: new Uint8Array(GRID * GRID), hp: new Uint8Array(GRID * GRID), timer: new Uint8Array(GRID * GRID) };
}

export function copyLayers(L) {
  return { kind: L.kind.slice(), hp: L.hp.slice(), timer: L.timer.slice() };
}

// Səviyyənin başlanğıc lövhəsini qur (board: Board nümunəsi)
export function setupLevel(board, level) {
  board.reset();
  const L = makeLayers();
  const { colors, kinds } = level.layout;
  let bombNo = 0;
  for (let i = 0; i < GRID * GRID; i++) {
    const c = colors.charCodeAt(i) - 48;
    if (c <= 0) continue;
    board.colors[i] = c;
    board.rows[(i / GRID) | 0] |= 1 << i % GRID;
    const k = kinds[i];
    if (k === 'g') L.kind[i] = K_GEM;
    else if (k === 'i') {
      L.kind[i] = K_ICE;
      L.hp[i] = 2;
    } else if (k === 's') L.kind[i] = K_STONE;
    else if (k === 'b') {
      L.kind[i] = K_BOMB;
      // bombalar eyni anda partlamasın: hər növbəti 4 gediş gec
      L.timer[i] = (level.bombTimer || 12) + 4 * bombNo++;
    }
  }
  return L;
}

export function emptyCounters() {
  return { score: 0, lines: 0, gems: {}, ice: 0, stone: 0, bomb: 0 };
}

/**
 * Təmizlənən xanaları qatlara görə emal et (xətt təmizləmə və ya bomba gücləndiricisi).
 * Buz (hp 2) sınmır, çatlayır və yerində qalır. Qaytarır:
 *   removed — həqiqətən silinən xanalar (effekt üçün), kept — qalan (çatlamış buz),
 *   got     — bu dəfə toplananlar { gems: {rəng: say}, ice, stone, bomb }
 */
export function resolveCleared(board, L, cleared, counters) {
  const removed = [];
  const kept = [];
  const got = { gems: {}, ice: 0, stone: 0, bomb: 0, collected: [] };
  for (const c of cleared) {
    const i = c.i;
    const k = L.kind[i];
    if (k === K_ICE && L.hp[i] > 1) {
      // çatlamış buz: blok yerində qalır
      L.hp[i]--;
      board.colors[i] = c.color;
      board.rows[(i / GRID) | 0] |= 1 << i % GRID;
      kept.push(i);
      continue;
    }
    removed.push(c);
    if (k === K_GEM) {
      got.gems[c.color] = (got.gems[c.color] || 0) + 1;
      got.collected.push({ i, kind: k, color: c.color });
    } else if (k === K_ICE) {
      got.ice++;
      got.collected.push({ i, kind: k, color: c.color });
    } else if (k === K_STONE) {
      got.stone++;
      got.collected.push({ i, kind: k, color: c.color });
    } else if (k === K_BOMB) {
      got.bomb++;
      got.collected.push({ i, kind: k, color: c.color });
    }
    L.kind[i] = K_NONE;
    L.hp[i] = 0;
    L.timer[i] = 0;
  }
  if (counters) {
    for (const c in got.gems) counters.gems[c] = (counters.gems[c] || 0) + got.gems[c];
    counters.ice += got.ice;
    counters.stone += got.stone;
    counters.bomb += got.bomb;
  }
  return { removed, kept, got };
}

// Qoyulan fiqurun kristal xanası (fiqurla gələn kristal)
export function placeGem(L, i) {
  L.kind[i] = K_GEM;
}

// Hər gedişdən sonra: bombaların sayğacı azalır. Partlayan bombanın indeksi və ya -1
export function tickBombs(L) {
  let boom = -1;
  for (let i = 0; i < GRID * GRID; i++) {
    if (L.kind[i] !== K_BOMB) continue;
    if (L.timer[i] > 0) L.timer[i]--;
    if (L.timer[i] === 0 && boom < 0) boom = i;
  }
  return boom;
}

export function countKind(L, kind) {
  let n = 0;
  for (let i = 0; i < GRID * GRID; i++) if (L.kind[i] === kind) n++;
  return n;
}

// Lövhədəki kristalların rəngə görə sayı
export function gemsOnBoard(board, L) {
  const out = {};
  for (let i = 0; i < GRID * GRID; i++) if (L.kind[i] === K_GEM) out[board.colors[i]] = (out[board.colors[i]] || 0) + 1;
  return out;
}

// Hədəflərin vəziyyəti
export function goalState(level, counters) {
  return level.goals.map((g) => {
    let have = 0;
    if (g.t === 'score') have = counters.score;
    else if (g.t === 'lines') have = counters.lines;
    else if (g.t === 'gem') have = counters.gems[g.c] || 0;
    else have = counters[g.t] || 0;
    return { ...g, have: Math.min(have, g.n), left: Math.max(0, g.n - have), done: have >= g.n };
  });
}

export function goalsDone(level, counters) {
  return goalState(level, counters).every((g) => g.done);
}

// Ulduzlar qalan gedişlərə görə (səviyyə keçilibsə ən azı 1)
export function starsFor(level, movesLeft) {
  const keep = movesLeft / Math.max(1, level.moves);
  return keep >= STAR_KEEP[2] ? 3 : keep >= STAR_KEEP[1] ? 2 : 1;
}

// Ulduz həddləri gediş sayı kimi (HUD üçün): [2★ üçün minimum qalan, 3★ üçün minimum qalan]
export function starThresholds(level) {
  return [Math.ceil(level.moves * STAR_KEEP[1]), Math.ceil(level.moves * STAR_KEEP[2])];
}

// Səviyyə mükafatı: ilk keçid + yeni qazanılan hər ulduz
export function levelReward(level, prevStars, stars) {
  const first = prevStars > 0 ? 0 : 4 + Math.min(8, level.world) + (level.boss ? 10 : level.hard ? 4 : 0);
  return first + Math.max(0, stars - prevStars) * 3;
}

// Ulduz sandıqları: hər 20 ulduzda bir
export const CHEST_STARS = 20;
export function chestReward(k) {
  return { coins: 30 + k * 5, bomb: 1, undo: k % 2 ? 1 : 0, refresh: k % 2 ? 0 : 1 };
}

// Səviyyənin kristal hədəfləri üçün fiqurlara kristal "yapışdır" (fiqurla gələn kristallar).
// Lövhədə + toplanmış kristal hədəfdən azdırsa, 1-2 fiqur hədəf rəngində kristalla gəlir.
export function decorateTray(tray, level, counters, board, L, rnd) {
  const onBoard = gemsOnBoard(board, L);
  const need = [];
  for (const g of level.goals) {
    if (g.t !== 'gem') continue;
    const missing = g.n - (counters.gems[g.c] || 0) - (onBoard[g.c] || 0);
    if (missing > 0) need.push({ c: g.c, missing });
  }
  if (!need.length) return tray;
  const order = tray.map((_, i) => i).sort(() => rnd() - 0.5);
  let given = 0;
  for (const nd of need) {
    const chance = Math.min(0.9, 0.45 + nd.missing * 0.07);
    const maxGive = nd.missing > 4 ? 2 : 1;
    for (const ti of order) {
      if (given >= tray.length || rnd() > chance) continue;
      const p = tray[ti];
      if (!p || p.gem !== undefined) continue;
      p.color = nd.c;
      p.gem = Math.floor(rnd() * p.shape.cells.length);
      given++;
      if (given >= maxGive) break;
    }
  }
  return tray;
}
