// Gündəlik tapşırıqlar: mətnlər, çox nadir növlərin olmaması və hədəflərin əlçatanlığı (bot ilə)
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSION_TEMPLATES, WEEKLY_TEMPLATES, DAILY_TOO_RARE, GRID, COMBO_LIFE, lineScore, comboMultiplier, PERFECT_BONUS } from '../www/js/config.js';
import { STRINGS, LANGS } from '../www/js/i18n.js';
import { Board } from '../www/js/board.js';
import { PieceGenerator } from '../www/js/generator.js';

test('gündəlik tapşırıqlar: hər növün 4 dildə mətni var, 3 pillə, növlər unikal', () => {
  const types = MISSION_TEMPLATES.map((m) => m.type);
  assert.equal(new Set(types).size, types.length);
  for (const tpl of MISSION_TEMPLATES) {
    assert.equal(tpl.goals.length, 3);
    assert.equal(tpl.reward.length, 3);
    for (let i = 1; i < 3; i++) assert.ok(tpl.goals[i] >= tpl.goals[i - 1], `${tpl.type}: hədəflər artmalıdır`);
    for (const { id } of LANGS) assert.ok(STRINGS[id]['m_' + tpl.type], `${id}: m_${tpl.type}`);
  }
});

test('çox nadir hadisələr (təmiz taxta, 3+ xətt birdən) gündəlik tapşırıq ola bilməz', () => {
  for (const type of DAILY_TOO_RARE) assert.ok(!MISSION_TEMPLATES.some((m) => m.type === type), type);
  const perfect = WEEKLY_TEMPLATES.find((m) => m.type === 'perfect');
  assert.ok(Math.max(...perfect.goals) <= 1, 'həftəlik təmiz taxta hədəfi 1-dən çox olmamalıdır');
});

// Sadə acgöz bot (insan oyununa yaxın): oyun başına göstəricilər
function holes(b) {
  let h = 0;
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      if (b.colors[y * GRID + x]) continue;
      let n = 0;
      if (x === 0 || b.colors[y * GRID + x - 1]) n++;
      if (x === GRID - 1 || b.colors[y * GRID + x + 1]) n++;
      if (y === 0 || b.colors[(y - 1) * GRID + x]) n++;
      if (y === GRID - 1 || b.colors[(y + 1) * GRID + x]) n++;
      if (n >= 3) h++;
    }
  return h;
}
function playGame(seed, maxMoves = 400) {
  const board = new Board();
  const gen = new PieceGenerator(seed);
  const st = { lines: 0, combo: 0, score: 0, double: 0, blocks: 0, linesGame: 0 };
  let combo = 0;
  let life = 0;
  let since = 0;
  let moves = 0;
  for (;;) {
    const left = gen.generate(board.rows, { score: st.score, movesSinceClear: since, combo }).slice();
    while (left.length) {
      let best = null;
      for (let pi = 0; pi < left.length; pi++) {
        const p = left[pi];
        const rest = left.filter((_, j) => j !== pi);
        for (let y = 0; y <= GRID - p.shape.h; y++)
          for (let x = 0; x <= GRID - p.shape.w; x++) {
            if (!board.canPlace(p.shape, x, y)) continue;
            const snap = board.snapshot();
            const res = board.place(p.shape, x, y, 1);
            let empty = 0;
            for (let i = 0; i < 64; i++) if (!board.colors[i]) empty++;
            let v = res.lines * 30 + empty * 0.9 - holes(board) * 3;
            for (const q of rest) if (!board.anyFit(q.shape)) v -= 400;
            board.restore(snap);
            if (!best || v > best.v) best = { v, pi, x, y };
          }
      }
      if (!best || moves >= maxMoves) return st;
      const p = left.splice(best.pi, 1)[0];
      const res = board.place(p.shape, best.x, best.y, 1);
      moves++;
      st.blocks += p.shape.size;
      st.score += p.shape.size;
      if (res.lines) {
        combo++;
        life = COMBO_LIFE;
        since = 0;
        st.score += Math.round((lineScore(res.lines) + (res.perfect ? PERFECT_BONUS : 0)) * comboMultiplier(combo));
        st.lines += res.lines;
        st.linesGame = st.lines;
        if (res.lines >= 2) st.double++;
        st.combo = Math.max(st.combo, combo);
      } else {
        since++;
        if (combo > 0 && --life <= 0) combo = 0;
      }
    }
  }
}

test('gündəlik tapşırıqların ən asan pilləsi 3 adi oyunda əksər hallarda bitir', () => {
  // Oyunlar 400 gedişlə kəsilir: insan oyunu botunkundan qısadır
  const games = [];
  for (let g = 0; g < 24; g++) games.push(playGame(500 + g * 7919));
  // "max" növləri: ən yaxşı oyun; qalanları: 3 oyunun cəmi
  const MAX = new Set(['combo', 'score', 'linesGame']);
  for (const tpl of MISSION_TEMPLATES) {
    if (['games', 'dailyc', 'advlv'].includes(tpl.type)) continue; // oyunçunun seçimindən asılıdır
    let ok = 0;
    let days = 0;
    for (let d = 0; d + 3 <= games.length; d += 3) {
      const day = games.slice(d, d + 3).map((g) => g[tpl.type]);
      const v = MAX.has(tpl.type) ? Math.max(...day) : day.reduce((a, b) => a + b, 0);
      days++;
      if (v >= tpl.goals[0]) ok++;
    }
    assert.ok(ok / days >= 0.75, `${tpl.type}: ${ok}/${days} gündə bitdi (hədəf ${tpl.goals[0]})`);
  }
});
