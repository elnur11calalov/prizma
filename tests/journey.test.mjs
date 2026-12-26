// Səyahət rejimi: səviyyə generatoru, qaydalar (buz, kristal, daş, bomba), ulduzlar, sinxron, bot ilə keçilə bilmə
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLevel, buildLevel, TOTAL_LEVELS, WORLDS, LEVELS_PER_WORLD, INTRO } from '../www/js/levels.js';
import { LEVEL_MOVES, LEVEL_EASE } from '../www/js/levels-data.js';
import { Board } from '../www/js/board.js';
import { SHAPE_BY_ID, GRID } from '../www/js/config.js';
import { setupLevel, emptyCounters, resolveCleared, tickBombs, goalsDone, goalState, starsFor, starThresholds, decorateTray, levelReward, K_GEM, K_ICE, K_STONE, K_BOMB, countKind } from '../www/js/adventure.js';
import { ProfileModel, freshState } from '../www/js/profile-model.js';
import { sanitizeReplica } from '../www/js/sync-merge.js';
import { STRINGS, LANGS } from '../www/js/i18n.js';
import { mulberry32 } from '../www/js/generator.js';
import { stats } from '../tools/adv-bot.mjs';

// ─── Səviyyələr ───
test('120 səviyyə: düzgün lövhə, dolu xətt yoxdur, hədəflər lövhəyə uyğundur, deterministik', () => {
  assert.equal(TOTAL_LEVELS, WORLDS.length * LEVELS_PER_WORLD);
  assert.equal(LEVEL_MOVES.length, TOTAL_LEVELS, 'kalibrlənmiş gediş cədvəli tam olmalıdır');
  assert.equal(LEVEL_EASE.length, TOTAL_LEVELS);
  for (let n = 1; n <= TOTAL_LEVELS; n++) {
    const lv = getLevel(n);
    assert.equal(JSON.stringify(buildLevel(n, lv.ease).layout), JSON.stringify(lv.layout), `${n}: deterministik`);
    assert.ok(lv.goals.length >= 1 && lv.goals.length <= 3, `${n}: hədəf sayı`);
    assert.ok(lv.moves >= 10 && lv.moves <= 70, `${n}: gediş ${lv.moves}`);
    const { colors, kinds } = lv.layout;
    assert.equal(colors.length, 64);
    assert.equal(kinds.length, 64);
    const b = new Board();
    const L = setupLevel(b, lv);
    for (let y = 0; y < GRID; y++) assert.notEqual(b.rows[y], 255, `${n}: dolu sıra ${y}`);
    let colMask = 255;
    for (let y = 0; y < GRID; y++) colMask &= b.rows[y];
    assert.equal(colMask, 0, `${n}: dolu sütun`);
    assert.ok(b.filledCount() <= 34, `${n}: lövhə çox doludur`);
    for (const g of lv.goals) {
      if (g.t === 'ice') assert.equal(countKind(L, K_ICE), g.n, `${n}: buz sayı`);
      if (g.t === 'stone') assert.equal(countKind(L, K_STONE), g.n, `${n}: daş sayı`);
      if (g.t === 'bomb') assert.equal(countKind(L, K_BOMB), g.n, `${n}: bomba sayı`);
      if (g.t === 'gem') assert.ok(g.c >= 1 && g.c <= 7 && g.n >= 3);
    }
    assert.equal(lv.boss, lv.k === LEVELS_PER_WORLD);
  }
});

test('yeni mexanika öz səviyyəsində tək başına öyrədilir; dünyaların mükafatı var', () => {
  for (const [m, n] of Object.entries(INTRO)) {
    const lv = getLevel(n);
    assert.equal(lv.intro, m, `${n}`);
    assert.deepEqual(lv.goals.map((g) => g.t), [m], `${n}: yalnız ${m}`);
  }
  for (const w of WORLDS) assert.ok(['board', 'effect'].includes(w.reward[0]));
});

test('səviyyələr i18n: hədəf mətnləri, ipucları, dünya adları 4 dildə', () => {
  for (const { id } of LANGS) {
    for (const g of ['score', 'lines', 'gem', 'ice', 'stone', 'bomb']) {
      assert.ok(STRINGS[id]['g_' + g], `${id}: g_${g}`);
      assert.ok(STRINGS[id]['tip_' + g], `${id}: tip_${g}`);
    }
    for (const w of WORLDS) assert.ok(STRINGS[id]['wn_' + w.id], `${id}: wn_${w.id}`);
  }
});

// ─── Qaydalar ───
function levelWith(layoutRows, goals, extra = {}) {
  const colors = [];
  const kinds = [];
  for (const row of layoutRows)
    for (const ch of row) {
      if (ch === '.') {
        colors.push('0');
        kinds.push('.');
      } else if (/[1-7]/.test(ch)) {
        colors.push(ch);
        kinds.push('.');
      } else {
        colors.push(ch === 'g' ? '3' : ch === 'i' ? '5' : '8');
        kinds.push(ch);
      }
    }
  return { n: 999, goals, moves: 20, bombTimer: 3, layout: { colors: colors.join(''), kinds: kinds.join('') }, ...extra };
}
const I3 = SHAPE_BY_ID.i3h;

test('buz iki təmizləmə istəyir: birincidə çatlayır (yerində qalır), ikincidə sınır', () => {
  const lv = levelWith(['i1111...', '........', '........', '........', '........', '........', '........', '........'], [{ t: 'ice', n: 1 }]);
  const b = new Board();
  const L = setupLevel(b, lv);
  const C = emptyCounters();
  let res = b.place(I3, 5, 0, 2);
  assert.equal(res.lines, 1);
  let r = resolveCleared(b, L, res.cleared, C);
  assert.deepEqual(r.kept, [0], 'çatlamış buz qalır');
  assert.equal(L.hp[0], 1);
  assert.equal(b.colors[0], 5);
  assert.equal(C.ice, 0);
  assert.equal(goalsDone(lv, C), false);
  // ikinci dəfə: sıranı yenidən doldur (çatlamış buz yerindədir)
  b.reset();
  b.colors[0] = 5;
  b.rows[0] = 1;
  for (let x = 1; x < 5; x++) {
    b.colors[x] = 1;
    b.rows[0] |= 1 << x;
  }
  res = b.place(I3, 5, 0, 2);
  r = resolveCleared(b, L, res.cleared, C);
  assert.equal(r.kept.length, 0);
  assert.equal(C.ice, 1);
  assert.equal(L.kind[0], 0);
  assert.equal(goalsDone(lv, C), true);
});

test('kristal rənginə görə sayılır; daş və bomba təmizlənəndə hədəfə düşür', () => {
  const lv = levelWith(['gsb11...', '........', '........', '........', '........', '........', '........', '........'], [{ t: 'gem', c: 3, n: 1 }, { t: 'stone', n: 1 }, { t: 'bomb', n: 1 }]);
  const b = new Board();
  const L = setupLevel(b, lv);
  const C = emptyCounters();
  const res = b.place(I3, 5, 0, 6);
  const r = resolveCleared(b, L, res.cleared, C);
  assert.equal(C.gems[3], 1);
  assert.equal(C.stone, 1);
  assert.equal(C.bomb, 1);
  assert.equal(r.got.collected.length, 3);
  assert.ok(goalsDone(lv, C));
  assert.ok(goalState(lv, C).every((g) => g.done && g.left === 0));
});

test('bomba hər gedişdə geri sayır, sıfırda partlayır; bombalar ardıcıl (hər biri +4)', () => {
  const lv = levelWith(['b.......', '........', '........', '.......b', '........', '........', '........', '........'], [{ t: 'bomb', n: 2 }]);
  const b = new Board();
  const L = setupLevel(b, lv);
  assert.equal(L.timer[0], 3);
  assert.equal(L.timer[31], 7);
  assert.equal(tickBombs(L), -1);
  assert.equal(tickBombs(L), -1);
  assert.equal(tickBombs(L), 0, 'birinci bomba partladı');
});

test('ulduzlar qalan gedişlərə görə; mükafat ilk keçiddə və yeni ulduzda', () => {
  const lv = { moves: 30, world: 2, boss: false, hard: false };
  const [s2, s3] = starThresholds(lv);
  assert.equal(starsFor(lv, s3), 3);
  assert.equal(starsFor(lv, s3 - 1), 2);
  assert.equal(starsFor(lv, s2), 2);
  assert.equal(starsFor(lv, s2 - 1), 1);
  assert.equal(starsFor(lv, 0), 1);
  assert.ok(levelReward(lv, 0, 1) > 0);
  assert.equal(levelReward(lv, 3, 3), 0, 'təkrar keçid — mükafat yoxdur');
  assert.equal(levelReward(lv, 1, 3), 6, 'yeni 2 ulduz');
});

test('fiqurlar kristalla yalnız kristal çatmayanda gəlir', () => {
  const lv = levelWith(['........', '........', '........', '........', '........', '........', '........', '........'], [{ t: 'gem', c: 4, n: 6 }]);
  const b = new Board();
  const L = setupLevel(b, lv);
  const rnd = mulberry32(5);
  let gems = 0;
  for (let k = 0; k < 20; k++) {
    const tray = [{ shape: I3, color: 1 }, { shape: SHAPE_BY_ID.o2, color: 2 }, { shape: SHAPE_BY_ID.dot, color: 3 }];
    decorateTray(tray, lv, emptyCounters(), b, L, rnd);
    for (const p of tray) if (p.gem !== undefined) {
      gems++;
      assert.equal(p.color, 4);
      assert.ok(p.gem >= 0 && p.gem < p.shape.cells.length);
    }
  }
  assert.ok(gems > 10);
  // hədəf toplanıbsa — kristal gəlmir
  const C = emptyCounters();
  C.gems[4] = 6;
  const tray = [{ shape: I3, color: 1 }, { shape: I3, color: 2 }, { shape: I3, color: 3 }];
  decorateTray(tray, lv, C, b, L, rnd);
  assert.ok(tray.every((p) => p.gem === undefined));
});

// ─── Sinxron ───
test('Səyahət irəliləyişi: hər səviyyə üçün maksimum ulduz, sandıq/dünya birləşir', () => {
  const a = new ProfileModel(freshState());
  const b = new ProfileModel(freshState());
  a.setAdvStars(1, 2);
  a.setAdvStars(2, 1);
  b.setAdvStars(1, 3);
  b.setAdvStars(3, 2);
  assert.equal(a.setAdvStars(1, 1), 2, 'pis nəticə yazılmır');
  a.claimAdvChest(0);
  b.claimAdvWorld(1);
  const cloud = { [a.s.rid]: JSON.parse(JSON.stringify(a.s.me)), [b.s.rid]: JSON.parse(JSON.stringify(b.s.me)) };
  a.setOthers(cloud);
  b.setOthers(cloud);
  for (const m of [a, b]) {
    assert.equal(m.advStars(1), 3);
    assert.equal(m.advTotalStars(), 6);
    assert.equal(m.advMaxLevel(), 3);
    assert.ok(m.advChestClaimed(0));
    assert.ok(m.advWorldClaimed(1));
    assert.equal(m.claimAdvChest(0), false);
  }
  const r = sanitizeReplica({ av: { s: { 1: 3, 2: 9, x: 2, 5: 0, 7: 2.5, 12: 1 }, c: [0, -1, 'a', 2], w: [1, 1] } });
  assert.deepEqual(r.av.s, { 1: 3, 12: 1 });
  assert.deepEqual(r.av.c, [0, 2]);
  assert.deepEqual(r.av.w, [1]);
});

// ─── Keçilə bilmə (bot) ───
test('hər səviyyə keçilə biləndir: bot limit daxilində qalib gəlir (kalibrləmənin reqressiya testi)', () => {
  let sum = 0;
  const weak = [];
  for (let n = 1; n <= TOTAL_LEVELS; n++) {
    const lv = getLevel(n);
    const st = stats(lv, 8, lv.moves);
    sum += st.winRate;
    if (st.winRate < 0.25) weak.push(`${n}:${st.winRate.toFixed(2)}`);
  }
  assert.deepEqual(weak, [], 'çox çətin səviyyələr');
  assert.ok(sum / TOTAL_LEVELS >= 0.7, `orta qələbə ${(sum / TOTAL_LEVELS).toFixed(2)}`);
});
