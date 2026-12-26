// Səyahət rejimi: oyun nəzarətçisinə (Game) əlavə metodlar.
// Qaydalar adventure.js-də (saf), səviyyələr levels.js-də; burada axın, effektlər və UI ilə əlaqə.
import { GRID, journeyScoreGems } from './config.js';
import { getLevel } from './levels.js';
import { PieceGenerator, mulberry32 } from './generator.js';
import { setupLevel, emptyCounters, resolveCleared, tickBombs, goalsDone, starsFor, decorateTray, copyLayers, makeLayers, K_GEM, K_ICE, K_BOMB, MOVE_BONUS, levelReward } from './adventure.js';
import { audio } from './audio.js';
import { haptics } from './haptics.js';
import { progress } from './progress.js';
import { rewards } from './services/rewards.js';
import { t } from './i18n.js';
import { storage } from './storage.js';
import { analytics } from './services/analytics.js';

export const ADV_SAVE_KEY = 'kuboland.save.adv.v1';
// Xilasetmə qiymətləri (kristal)
export const ADV_PRICES = { moves: 120, moves2: 200, jam: 100, bomb: 150 };
export const EXTRA_MOVES = 5;

const methods = {
  // Səviyyəni qur (newGame('adv', n) içindən çağırılır)
  _advSetup(n) {
    this.level = getLevel(n);
    this.advL = setupLevel(this.board, this.level);
    this.advC = emptyCounters();
    this.movesLeft = this.level.moves;
    this.advBought = 0;
    this.advAdUsed = false;
    this.advRnd = mulberry32((Math.random() * 2 ** 32) >>> 0);
    this.gen = new PieceGenerator();
  },

  _advRefill(easy) {
    const set = this.gen.generate(this.board.rows, { score: this.score, movesSinceClear: this.since, combo: this.combo }, easy).map((p) => ({ shape: p.shape, color: p.color }));
    decorateTray(set, this.level, this.advC, this.board, this.advL, this.advRnd);
    return set;
  },

  // Fiqurla gələn kristal lövhəyə düşür (təmizlənmədən əvvəl qeyd olunur)
  _advBeforePlace(p, x, y) {
    if (p.gem === undefined) return;
    const [cx, cy] = p.shape.cells[p.gem];
    this.advL.kind[(y + cy) * GRID + x + cx] = K_GEM;
  },

  // Təmizlənən xanaları qatlara görə emal et: buz çatlayır, kristal/daş/bomba toplanır
  _advResolve(res, now) {
    const L = this.L;
    const r = resolveCleared(this.board, this.advL, res.cleared, this.advC);
    res.cleared = r.removed;
    res.perfect = r.removed.length > 0 && this.board.isEmpty();
    // çatlamış buz: qığılcım + titrəmə
    for (const i of r.kept) {
      this.fx.pop[i] = now + 120;
      this._iceCrack(i);
    }
    // toplananlar HUD-a uçur
    for (const c of r.got.collected) {
      const x = L.boardX + ((c.i % GRID) + 0.5) * L.cell;
      const y = L.boardY + (((c.i / GRID) | 0) + 0.5) * L.cell;
      setTimeout(() => this.ui.advFly && this.ui.advFly(c.kind, c.color, x, y), 180);
    }
    if (r.got.collected.length) audio.coin();
    return r;
  },

  _iceCrack(i) {
    const L = this.L;
    const P = this.renderer.particles;
    const cx = L.boardX + ((i % GRID) + 0.5) * L.cell;
    const cy = L.boardY + (((i / GRID) | 0) + 0.5) * L.cell;
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2;
      P.spawn(1, cx, cy, Math.cos(a) * 160, Math.sin(a) * 160 - 60, 0.4, L.cell * 0.45, 9, 300, 2);
    }
  },

  // Hər gedişdən sonra: hədəflər, bombalar, gediş limiti. true → səviyyə bitdi
  _advAfterMove(res) {
    this.advC.lines += res.lines;
    this.advC.score = this.score;
    this.movesLeft = Math.max(0, this.movesLeft - 1);
    if (goalsDone(this.level, this.advC)) {
      this._advWin();
      return true;
    }
    const boom = tickBombs(this.advL);
    this.ui.updateAdvHud && this.ui.updateAdvHud();
    if (boom >= 0) {
      this._advFail('bomb', boom);
      return true;
    }
    if (this.movesLeft <= 0) {
      this._advFail('moves');
      return true;
    }
    if (this.movesLeft === 3) {
      this.ui.toast && this.ui.toast(t('advLastMoves', { n: 3 }));
      haptics.light();
    }
    return false;
  },

  // ─── Qələbə: qalan gedişlər bonus xala çevrilir (fişənglərlə), sonra ulduzlar ───
  _advWin() {
    this.state = 'won';
    this.drag = null;
    this.preview = null;
    this.cancelBomb(true);
    const level = this.level;
    const stars = starsFor(level, this.movesLeft);
    analytics.track('level_end', { level: level.n, success: 1, stars, moves_left: this.movesLeft, score: this.score });
    const bonusMoves = this.movesLeft;
    const id = this.gameId;
    const L = this.L;
    this._text(t('advComplete'), L.W / 2, L.boardY + L.B * 0.4, Math.round(L.cell * 0.9), '#ffffff', '#5bf0a6', { delay: 150, dur: 1500, rise: 26 });
    audio.record();
    haptics.success();
    this._confetti(70);
    this.ui.updateAdvHud && this.ui.updateAdvHud();
    let k = 0;
    const P = this.renderer.particles;
    const step = () => {
      if (id !== this.gameId) return;
      if (k >= bonusMoves) return setTimeout(() => id === this.gameId && this._advFinish(stars), 500);
      k++;
      this.movesLeft--;
      this.score += MOVE_BONUS;
      this.ui.updateScore(this.score);
      this.ui.updateAdvHud && this.ui.updateAdvHud();
      const i = Math.floor(Math.random() * 64);
      const cx = L.boardX + ((i % GRID) + 0.5) * L.cell;
      const cy = L.boardY + (((i / GRID) | 0) + 0.5) * L.cell;
      for (let s = 0; s < 14 * this.renderer.quality; s++) {
        const a = (s / 14) * Math.PI * 2;
        P.spawn(1, cx, cy, Math.cos(a) * 260, Math.sin(a) * 260, 0.7, L.cell * 0.55, 1 + (k % 7), 260, 1.6);
      }
      if (k <= 3 || k % 2) this._text('+' + MOVE_BONUS, cx, cy, Math.round(L.cell * 0.5), '#fff6c9', '#ffb300', { dur: 700, rise: 40 });
      audio.coin();
      this.kick();
      setTimeout(step, bonusMoves > 12 ? 70 : 110);
    };
    setTimeout(step, bonusMoves ? 1100 : 600);
    this.kick();
  },

  _advFinish(stars) {
    this.finished = true;
    const level = this.level;
    const prev = progress.advStars(level.n);
    progress.setAdvStars(level.n, stars);
    const coins = levelReward(level, prev, stars) + journeyScoreGems(this.score);
    if (coins > 0) rewards.grant('adventure', { coins });
    progress.stat('games', 1);
    progress.stat('totalScore', this.score);
    progress.stat('advwins', 1);
    progress.addXp(this.score / 8 + (prev ? 0 : 40));
    progress.missionEvent('games', 1);
    progress.missionEvent('score', this.score, 'max');
    progress.missionEvent('advlv', 1);
    this._recordGame();
    this.clearSave('adv');
    this.ui.showAdvWin({ level, stars, prev, score: this.score, coins });
  },

  // ─── Məğlubiyyət: gediş bitdi / yer qalmadı / bomba partladı ───
  _advFail(reason, bombIdx = -1) {
    this.state = 'advfail';
    this.drag = null;
    this.preview = null;
    this.cancelBomb(true);
    this.advFailReason = reason;
    analytics.track('level_end', { level: this.level.n, success: 0, reason, score: this.score });
    const id = this.gameId;
    let delay = 700;
    if (reason === 'bomb' && bombIdx >= 0) {
      const L = this.L;
      const x = L.boardX + ((bombIdx % GRID) + 0.5) * L.cell;
      const y = L.boardY + (((bombIdx / GRID) | 0) + 0.5) * L.cell;
      const now = performance.now();
      this.fx.rings.push({ x, y, r0: L.cell * 0.3, r1: L.cell * 4, w: 10, color: 1, t0: now, dur: 600 });
      const P = this.renderer.particles;
      for (let k = 0; k < 40 * this.renderer.quality; k++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 200 + Math.random() * 500;
        P.spawn(1, x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + Math.random() * 0.4, L.cell * (0.6 + Math.random() * 0.6), k % 2 ? 2 : 1, 0, 3);
      }
      this._shake(14, 600);
      audio.bomb();
      haptics.bomb();
      delay = 1100;
    } else {
      audio.gameOver();
      haptics.gameOver();
    }
    this.save();
    this.kick();
    setTimeout(() => id === this.gameId && this.state === 'advfail' && this.ui.showAdvFail({ reason, level: this.level }), delay);
  },

  // Xilasetmə (kristalla): true → oyun davam edir
  // viaAd: oyunçu reklama baxıb (kristal xərclənmir; hər cəhddə bir dəfə)
  advRescue(viaAd = false) {
    const reason = this.advFailReason;
    if (viaAd) {
      if (this.advAdUsed) return false;
      this.advAdUsed = true;
    } else {
      const price = this.advRescuePrice();
      if (!rewards.spend('adv_rescue:' + reason, price)) return false;
      this.advBought++;
    }
    if (reason === 'moves') this.movesLeft += EXTRA_MOVES;
    else if (reason === 'bomb') {
      for (let i = 0; i < 64; i++) if (this.advL.kind[i] === K_BOMB && this.advL.timer[i] < EXTRA_MOVES) this.advL.timer[i] = EXTRA_MOVES;
    } else if (reason === 'jam') {
      const set = this._advRefill(true);
      this.forcedTray = null; // dirçəliş yeni fiqurlar verir — "geri al"dan qalanlar artıq keçərsizdir
      this.tray = set.map((p) => ({ shape: p.shape, color: p.color, gem: p.gem, used: false, fits: true }));
      const now = performance.now();
      this.fx.trayAppear = [now, now + 70, now + 140];
      this._updateFits();
    }
    this.state = 'play';
    this.advFailReason = null;
    audio.reward();
    haptics.success();
    this.ui.updateAdvHud && this.ui.updateAdvHud();
    this.save();
    this.kick();
    if (reason === 'jam' && !this._anyFits()) this._advFail('jam');
    return true;
  },

  advRescuePrice() {
    const r = this.advFailReason;
    if (r === 'moves') return this.advBought ? ADV_PRICES.moves2 : ADV_PRICES.moves;
    return ADV_PRICES[r] || ADV_PRICES.moves;
  },

  // Uduzdu və imtina etdi: statistika
  advGiveUp() {
    if (this.score > 0) {
      progress.stat('games', 1);
      progress.stat('totalScore', this.score);
      progress.addXp(this.score / 10);
      progress.missionEvent('games', 1);
      this._recordGame();
    }
    this.finished = true;
    this.clearSave('adv');
  },

  // ─── Yaddaş ───
  _advSaveData() {
    const L = this.advL;
    return {
      level: this.level.n,
      kind: Array.from(L.kind).join(''),
      hp: Array.from(L.hp).join(''),
      timer: Array.from(L.timer).join(','),
      counters: this.advC,
      movesLeft: this.movesLeft,
      advBought: this.advBought,
      advAdUsed: this.advAdUsed,
      failed: this.state === 'advfail' ? this.advFailReason : null,
    };
  },

  _advLoad(s) {
    this.level = getLevel(s.level);
    const L = makeLayers();
    const kind = String(s.kind || '');
    const hp = String(s.hp || '');
    const timer = String(s.timer || '').split(',');
    for (let i = 0; i < 64; i++) {
      L.kind[i] = +kind[i] || 0;
      L.hp[i] = +hp[i] || 0;
      L.timer[i] = +timer[i] || 0;
    }
    this.advL = L;
    this.advC = { ...{ score: 0, lines: 0, gems: {}, ice: 0, stone: 0, bomb: 0 }, ...(s.counters || {}) };
    this.movesLeft = s.movesLeft ?? this.level.moves;
    this.advBought = s.advBought || 0;
    this.advAdUsed = !!s.advAdUsed;
    this.advRnd = mulberry32((Math.random() * 2 ** 32) >>> 0);
    this.gen = new PieceGenerator();
    return s.failed || null;
  },

  _advSnap() {
    return { L: copyLayers(this.advL), C: JSON.parse(JSON.stringify(this.advC)), movesLeft: this.movesLeft };
  },
  _advRestore(s) {
    this.advL.kind.set(s.L.kind);
    this.advL.hp.set(s.L.hp);
    this.advL.timer.set(s.L.timer);
    this.advC = s.C;
    this.movesLeft = s.movesLeft;
  },

  _advGoalsDone() {
    return !!this.level && goalsDone(this.level, this.advC);
  },

  // Gücləndiricidən sonra (gediş sayılmır): hədəflər tamamlandımı?
  _advAfterBooster() {
    this.advC.score = this.score;
    this.ui.updateAdvHud && this.ui.updateAdvHud();
    if (goalsDone(this.level, this.advC)) setTimeout(() => this.state === 'play' && this._advWin(), 450);
  },

  // Yaddaşdakı yarımçıq Səyahət oyununun səviyyəsi (yoxdursa 0)
  savedAdvLevel() {
    const s = storage.get(ADV_SAVE_KEY);
    return s && s.adv && s.adv.level ? s.adv.level : 0;
  },

  // Səviyyənin ulduz həddi üçün hazırkı vəziyyət
  advStarsNow() {
    return this.level ? starsFor(this.level, this.movesLeft) : 0;
  },
};

export function installAdventure(Game) {
  Object.assign(Game.prototype, methods);
  Object.defineProperty(Game.prototype, 'isAdv', {
    get() {
      return this.mode === 'adv';
    },
  });
}

export { K_ICE };
