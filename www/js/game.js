// Oyun nəzarətçisi: vəziyyət, giriş (toxunuş), xal, effektlər, yaddaşa yazma, render dövrü
import { GRID, SHAPE_BY_ID, SHAPES, COMBO_LIFE, lineScore, comboMultiplier, PERFECT_BONUS, SAVE_KEY, BOOSTERS } from './config.js';
import { Board } from './board.js';
import { PieceGenerator, SequenceGenerator, dailyKey, dailySeed } from './generator.js';
import { Renderer, ease } from './renderer.js';
import { P_BEAD, P_SPARK, P_SHARD, P_STAR, P_CONFETTI } from './particles.js';
import { audio } from './audio.js';
import { haptics } from './haptics.js';
import { storage } from './storage.js';
import { progress } from './progress.js';
import { t } from './i18n.js';
import { rewards } from './services/rewards.js';
import { leaderboard } from './services/leaderboard.js';
import { burst } from './effects.js';
import { installAdventure, ADV_SAVE_KEY } from './game-adv.js';
import { analytics } from './services/analytics.js';
import { reminders } from './services/reminders.js';
import { boardSnap, DAILY_SHOT_KEY } from './share.js';

const rand = (a, b) => a + Math.random() * (b - a);
const DAILY_SAVE_KEY = 'kuboland.save.daily.v1';
const DAILY_BONUS = 60;
const DAILY_BONUS_XP = 100;

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.renderer = new Renderer(canvas);
    this.board = new Board();
    this.gen = new PieceGenerator();
    this.mode = 'classic';
    this.tray = [null, null, null];
    this.state = 'menu';
    this.score = 0;
    this.displayScore = 0;
    this.combo = 0;
    this.comboLife = 0;
    this.since = 0;
    this.drag = null;
    this.preview = null;
    this.bombMode = false;
    this.bombTarget = null;
    this.overStart = 0;
    this.undoSnap = null;
    this.forcedTray = null;
    this.raf = 0;
    this.last = 0;
    this.perf = { acc: 0, frames: 0, downgraded: false };
    this.fx = {
      pop: new Float32Array(GRID * GRID),
      clearing: [],
      beams: [],
      rings: [],
      texts: [],
      trayAppear: [0, 0, 0],
      trayReturn: [null, null, null],
      shakeUntil: 0,
      shakeDur: 1,
      shakeMag: 0,
    };
    this._pvRows = [];
    this._pvCols = [];
    this.frame = this.frame.bind(this);
    this._bindInput();
  }

  // ─── Quraşdırma ───
  layout(W, H, top, bottom) {
    this.renderer.resize(W, H, top, bottom);
    this.kick();
  }

  setTheme(theme) {
    this.renderer.setTheme(theme);
    this.kick();
  }

  get L() {
    return this.renderer.L;
  }

  // ─── Render dövrü (yalnız animasiya olduqda işləyir → batareyaya qənaət) ───
  kick() {
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  frame() {
    this.raf = 0;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    try {
      this.update(dt, now);
      this.renderer.draw(this, now);
      this._perf(dt);
    } catch (err) {
      // Heç bir xəta oyunu dondurmamalıdır
      console.error(err);
      this.renderer.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.renderer.ctx.globalAlpha = 1;
      this.renderer.ctx.globalCompositeOperation = 'source-over';
    }
    if (this.isAnimating(now)) this.raf = requestAnimationFrame(this.frame);
  }

  _perf(dt) {
    const p = this.perf;
    if (p.downgraded || dt <= 0) return;
    p.acc += dt;
    p.frames++;
    if (p.frames >= 120) {
      const avg = p.acc / p.frames;
      if (avg > 1 / 38) {
        p.downgraded = true;
        this.renderer.quality = 0.5;
        this.renderer.particles.limit = 320;
        this.ui.relayout && this.ui.relayout();
      }
      p.acc = 0;
      p.frames = 0;
    }
  }

  isAnimating(now) {
    const fx = this.fx;
    if (this.drag || this.bombMode) return true;
    if (this.renderer.particles.count) return true;
    if (fx.clearing.length || fx.beams.length || fx.rings.length || fx.texts.length) return true;
    if (fx.trayAppear[0] || fx.trayAppear[1] || fx.trayAppear[2]) return true;
    if (fx.trayReturn[0] || fx.trayReturn[1] || fx.trayReturn[2]) return true;
    if (fx.shakeUntil > now) return true;
    if (Math.floor(this.displayScore) !== this.score) return true;
    if (this.overStart && now - this.overStart < 1500) return true;
    for (let i = 0; i < 64; i++) if (fx.pop[i]) return true;
    return false;
  }

  update(dt, now) {
    const fx = this.fx;
    // Xal sayğacı (yumşaq artım)
    if (this.displayScore !== this.score) {
      const diff = this.score - this.displayScore;
      const step = Math.max(1, Math.abs(diff) * Math.min(1, dt * 9));
      if (Math.abs(diff) <= step) this.displayScore = this.score;
      else this.displayScore += Math.sign(diff) * step;
      this.ui.updateScore(Math.floor(this.displayScore));
    }
    // Təmizlənən hüceyrələr üçün hissəciklər
    const L = this.L;
    let w = 0;
    for (let k = 0; k < fx.clearing.length; k++) {
      const c = fx.clearing[k];
      if (!c.spawned && now >= c.t0) {
        c.spawned = true;
        this._burstCell(c.i, c.color, c.power);
      }
      if (now < c.t0 + c.dur) fx.clearing[w++] = c;
    }
    fx.clearing.length = w;
    this._compact(fx.beams, now);
    this._compact(fx.rings, now);
    this._compact(fx.texts, now);
    this.renderer.particles.update(dt, L ? L.H - 8 : 9999);
  }

  _compact(arr, now) {
    let w = 0;
    for (let k = 0; k < arr.length; k++) if (now < arr[k].t0 + arr[k].dur) arr[w++] = arr[k];
    arr.length = w;
  }

  // ─── Effektlər ───
  _burstCell(i, color, power = 1) {
    const L = this.L;
    const cell = L.cell;
    const cx = L.boardX + (i % GRID) * cell + cell / 2;
    const cy = L.boardY + ((i / GRID) | 0) * cell + cell / 2;
    // Seçilmiş xətt təmizləmə effekti (effects.js)
    burst(this.effect || 'classic', this.renderer.particles, cx, cy, cell, color, power, this.renderer.quality);
  }

  _confetti(n = 80) {
    const L = this.L;
    const P = this.renderer.particles;
    const count = Math.round(n * this.renderer.quality);
    for (let k = 0; k < count; k++) {
      const fromLeft = k % 2 === 0;
      P.spawn(
        P_CONFETTI,
        fromLeft ? -10 : L.W + 10,
        L.H * rand(0.25, 0.6),
        (fromLeft ? 1 : -1) * rand(180, 520),
        rand(-720, -260),
        rand(1.8, 2.8),
        rand(14, 22),
        1 + Math.floor(Math.random() * 7),
        700,
        0.9,
        rand(-10, 10)
      );
    }
  }

  _text(text, x, y, size, c1, c2, opts = {}) {
    const sp = this.renderer.makeText(text, size, c1, c2);
    const now = performance.now();
    this.fx.texts.push({ sp, x, y, t0: now + (opts.delay || 0), dur: opts.dur || 1100, scale: 1, rise: opts.rise ?? 50 });
    this.kick();
  }

  _shake(mag, dur) {
    if (this.renderer.reducedMotion) return;
    const now = performance.now();
    this.fx.shakeUntil = now + dur;
    this.fx.shakeDur = dur;
    this.fx.shakeMag = mag;
  }

  // ─── Oyun axını ───
  // Rejimlər: 'classic' (adaptiv generator) və 'daily' (hamı üçün eyni ardıcıllıq)
  _saveKey(mode = this.mode) {
    return mode === 'daily' ? DAILY_SAVE_KEY : mode === 'adv' ? ADV_SAVE_KEY : SAVE_KEY;
  }

  get isDaily() {
    return this.mode === 'daily';
  }

  hasSave(mode = 'classic') {
    const s = storage.get(this._saveKey(mode));
    if (!s || !s.board || !s.tray) return false;
    if (mode === 'adv') return !!(s.adv && s.adv.level);
    // Gündəlik oyun başladığı gün və ertəsi gün davam etdirilə bilər: UTC gecəyarısını (Bakı 04:00)
    // keçən yarımçıq oyun itmir. Nəticə oyunun öz gününə yazılır (liderbord qaydaları dünənə icazə verir).
    return mode !== 'daily' || s.dailyKey === dailyKey() || s.dailyKey === dailyKey(new Date(Date.now() - 864e5));
  }

  // Gündəlik çağırış: hesab üzrə gündə yalnız 1 cəhd.
  // 'resume' — bu cihazda yarımçıq oyun var; 'new' — bu gün hələ cəhd edilməyib; 'done' — cəhd istifadə olunub
  dailyState() {
    if (this.hasSave('daily')) return 'resume';
    return progress.dailyAttempted(dailyKey()) ? 'done' : 'new';
  }

  // Bu rejimin rekordu (HUD və "yeni rekord" üçün)
  modeBest() {
    if (this.mode === 'adv') return 0;
    return this.isDaily ? progress.dailyBest(this.dailyKey) : progress.best;
  }

  // mode: 'classic' | 'daily' | 'adv' (levelN — Səyahət səviyyəsi)
  newGame(mode = 'classic', levelN = 1) {
    // Bugünkü gündəlik cəhd artıq istifadə olunubsa — ikinci cəhd yoxdur
    if (mode === 'daily' && progress.dailyAttempted(dailyKey())) return false;
    this._cancelTimers();
    this.mode = mode;
    if (mode === 'daily') {
      this.dailyKey = dailyKey();
      this.seq = new SequenceGenerator(dailySeed(this.dailyKey));
      this.setIndex = 0;
      // Cəhd başladığı an qeyd olunur (buluda da gedir) — çıxıb yenidən başlamaq olmur
      // buraxılmış gün(lər) varsa — qoruyucu seriyanı cəhd qeyd olunmazdan əvvəl xilas etsin
      progress.applyStreakFreeze(this.dailyKey);
      progress.markDailyAttempt(this.dailyKey);
      reminders.reschedule();
    }
    this.finished = false;
    this.board.reset();
    if (mode === 'adv') this._advSetup(levelN);
    this.score = 0;
    this.displayScore = 0;
    this.combo = 0;
    this.comboLife = 0;
    this.since = 0;
    this.revived = false;
    this.pendingCoins = 0;
    this.recordShown = false;
    this.bestAtStart = this.modeBest();
    this.gameCounted = false;
    this.xpScore = 0;
    this.undoSnap = null;
    this.forcedTray = null;
    this.overStart = 0;
    this.lastAct = performance.now();
    // Bu oyunun göstəriciləri (statistika və liderbord üçün)
    this.startedAt = Date.now();
    this.moves = 0;
    this.linesGame = 0;
    this.playTime = 0;
    this._resetFx();
    this.state = 'play';
    if (!progress.tutorialDone && mode === 'classic') this._setupTutorial();
    else this._refill(true);
    this.ui.updateScore(0);
    this.ui.updateCombo(0, 0);
    this.ui.updateBest(progress.best);
    this.save();
    this.kick();
    analytics.track('game_start', { mode, level: mode === 'adv' ? levelN : undefined });
    return true;
  }

  _setupTutorial() {
    // Birinci oyun: yarımçıq sıra + uyğun fiqur → dərhal "partlama" zövqü
    for (let x = 0; x < 5; x++) {
      this.board.rows[4] |= 1 << x;
      this.board.colors[4 * GRID + x] = 1 + (x % 7);
    }
    for (const [x, y, c] of [[1, 6, 6], [2, 6, 6], [2, 7, 6], [6, 1, 2]]) {
      this.board.rows[y] |= 1 << x;
      this.board.colors[y * GRID + x] = c;
    }
    this.tray = [
      { shape: SHAPE_BY_ID.o2, color: 5, used: false, fits: true },
      { shape: SHAPE_BY_ID.i3h, color: 3, used: false, fits: true },
      { shape: SHAPE_BY_ID.l3a, color: 7, used: false, fits: true },
    ];
    const now = performance.now();
    this.fx.trayAppear = [now, now + 70, now + 140];
    this.tutorial = true;
    setTimeout(() => this._showTutorialHand(), 600);
  }

  _showTutorialHand() {
    if (!this.tutorial || this.state !== 'play' || !this.L) return;
    const L = this.L;
    const from = { x: L.slots[1].cx, y: L.slots[1].cy };
    const to = { x: L.boardX + 6.5 * L.cell, y: L.boardY + 4.5 * L.cell };
    // Mətn lövhənin yuxarısında (2-ci sıra): əl aşağıdan (səbətdən) 4-cü sıraya qalxır, mətn yolu örtmür
    this.ui.tutorial(true, from, to, L.boardY + L.cell * 2.1);
  }

  resumeSaved(mode = 'classic') {
    const s = storage.get(this._saveKey(mode));
    if (!s || !this.hasSave(mode)) return this.newGame(mode);
    this._cancelTimers();
    this.mode = mode;
    if (mode === 'daily') {
      this.dailyKey = s.dailyKey;
      this.seq = new SequenceGenerator(dailySeed(this.dailyKey));
      this.setIndex = s.setIndex || 0;
    }
    const advFailed = mode === 'adv' ? this._advLoad(s.adv) : null;
    this.finished = false;
    this.board.load(s.board);
    this.tray = (s.tray || []).map((p) =>
      p && SHAPE_BY_ID[p.id] ? { shape: SHAPE_BY_ID[p.id], color: p.color, used: !!p.used, fits: true, ...(p.gem !== undefined && p.gem !== null ? { gem: p.gem } : {}) } : null
    );
    while (this.tray.length < 3) this.tray.push(null);
    this.score = s.score || 0;
    this.displayScore = this.score;
    this.combo = s.combo || 0;
    this.comboLife = s.comboLife || 0;
    this.since = s.since || 0;
    this.revived = !!s.revived;
    this.pendingCoins = s.pendingCoins || 0;
    this.recordShown = !!s.recordShown;
    this.bestAtStart = s.bestAtStart ?? this.modeBest();
    this.gameCounted = !!s.gameCounted;
    this.xpScore = s.xpScore || 0;
    this.startedAt = s.startedAt || Date.now();
    this.moves = s.moves || 0;
    this.linesGame = s.linesGame || 0;
    this.playTime = s.playTime || 0;
    this.undoSnap = null;
    // geri alınmış gedişin fiqurları (tətbiqi bağlayıb açmaqla dəyişmək olmasın)
    this.forcedTray = mode !== 'daily' && Array.isArray(s.forced) ? s.forced.map((p) => (p && SHAPE_BY_ID[p.id] ? { shape: SHAPE_BY_ID[p.id], color: p.color, ...(p.gem !== undefined && p.gem !== null ? { gem: p.gem } : {}) } : null)) : null;
    this.overStart = 0;
    this.tutorial = false;
    this.lastAct = performance.now();
    this._resetFx();
    this.state = 'play';
    if (this.tray.every((p) => !p || p.used)) this._refill(true);
    else {
      const now = performance.now();
      this.fx.trayAppear = [now, now + 60, now + 120];
    }
    this._updateFits();
    this.ui.updateScore(this.score);
    this.ui.updateCombo(this.combo, this.comboLife);
    this.ui.updateBest(Math.max(this.modeBest(), this.score));
    this.kick();
    // Səyahətdə uduzma pəncərəsində çıxılıbsa — həmin pəncərə yenidən açılır
    if (advFailed) {
      this.advFailReason = advFailed;
      this.state = 'advfail';
      setTimeout(() => this.ui.showAdvFail({ reason: advFailed, level: this.level }), 400);
      return;
    }
    if (!this._anyFits()) this._noMoves(300);
  }

  save() {
    // Bitmiş oyun (dirçəlişsiz) yaddaşa yazılmır — gündəlik cəhd təkrar açılmasın
    if ((this.state !== 'play' && this.state !== 'advfail') || this.finished) return;
    storage.set(this._saveKey(), {
      v: 1,
      mode: this.mode,
      dailyKey: this.isDaily ? this.dailyKey : undefined,
      setIndex: this.isDaily ? this.setIndex : undefined,
      board: this.board.serialize(),
      tray: this.tray.map((p) => (p ? { id: p.shape.id, color: p.color, used: p.used, gem: p.gem } : null)),
      forced: this.forcedTray ? this.forcedTray.map((p) => (p ? { id: p.shape.id, color: p.color, gem: p.gem } : null)) : undefined,
      adv: this.mode === 'adv' ? this._advSaveData() : undefined,
      score: this.score,
      combo: this.combo,
      comboLife: this.comboLife,
      since: this.since,
      revived: this.revived,
      pendingCoins: this.pendingCoins,
      recordShown: this.recordShown,
      bestAtStart: this.bestAtStart,
      gameCounted: this.gameCounted,
      xpScore: this.xpScore,
      startedAt: this.startedAt,
      moves: this.moves,
      linesGame: this.linesGame,
      playTime: Math.round(this.playTime * 10) / 10,
    });
  }

  clearSave(mode = this.mode) {
    storage.remove(this._saveKey(mode));
  }

  _resetFx() {
    const fx = this.fx;
    fx.pop.fill(0);
    fx.clearing.length = 0;
    fx.beams.length = 0;
    fx.rings.length = 0;
    fx.texts.length = 0;
    fx.trayAppear = [0, 0, 0];
    fx.trayReturn = [null, null, null];
    fx.shakeUntil = 0;
    this.renderer.particles.clear();
    this.drag = null;
    this.preview = null;
    this.bombMode = false;
    this.bombTarget = null;
    this._setStuck(false);
    this.ui.updateStuck && this.ui.updateStuck();
  }

  _refill(initial = false, easy = false) {
    // "Geri al"dan sonra: geri alınan gedişin gətirdiyi fiqurlar yenidən gəlir (təsadüfi yox)
    const forced = !this.isDaily && this.forcedTray && this.forcedTray.some(Boolean) ? this.forcedTray.filter(Boolean) : null;
    this.forcedTray = null;
    const set = forced
      ? forced
      : this.isDaily
        ? this.seq.set(this.setIndex++)
        : this.mode === 'adv'
          ? this._advRefill(easy)
          : this.gen.generate(this.board.rows, { score: this.score, movesSinceClear: this.since, combo: this.combo }, easy);
    this.tray = set.map((p) => ({ shape: p.shape, color: p.color, used: false, fits: true, ...(p.gem !== undefined ? { gem: p.gem } : {}) }));
    const now = performance.now() + (initial ? 120 : 60);
    this.fx.trayAppear = [now, now + 70, now + 140];
    this.fx.trayReturn = [null, null, null];
    this._updateFits();
    this.kick();
  }

  _updateFits() {
    for (const p of this.tray) if (p && !p.used) p.fits = this.board.anyFit(p.shape);
  }

  _anyFits() {
    return this.tray.some((p) => p && !p.used && p.fits);
  }

  // ─── Giriş ───
  _bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this._down(e), { passive: false });
    c.addEventListener('pointermove', (e) => this._move(e), { passive: false });
    c.addEventListener('pointerup', (e) => this._up(e, false));
    c.addEventListener('pointercancel', (e) => this._up(e, true));
    c.addEventListener('lostpointercapture', (e) => {
      if (this.drag && this.drag.pid === e.pointerId) this._up(e, true);
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _boardCell(x, y) {
    const L = this.L;
    const cx = Math.floor((x - L.boardX) / L.cell);
    const cy = Math.floor((y - L.boardY) / L.cell);
    if (cx < 0 || cy < 0 || cx >= GRID || cy >= GRID) return null;
    return { x: cx, y: cy };
  }

  _down(e) {
    e.preventDefault();
    audio.unlock();
    if (this.state !== 'play' || !this.L) return;
    const x = e.clientX;
    const y = e.clientY;
    const L = this.L;

    if (this.bombMode) {
      const bc = this._boardCell(x, y);
      if (bc) {
        this.bombTarget = bc;
        this.bombPid = e.pointerId;
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {}
        haptics.select();
        this.kick();
      } else {
        this.cancelBomb();
      }
      return;
    }
    if (this.drag) return;

    // Ən yaxın yuvanı tap (geniş toxunma sahəsi)
    let slot = -1;
    let bd = Infinity;
    for (let i = 0; i < 3; i++) {
      const r = L.slots[i];
      const dx = Math.max(r.x - x, 0, x - (r.x + r.w));
      const dy = Math.max(r.y - y, 0, y - (r.y + r.h));
      const dd = dx * dx + dy * dy;
      if (dd < bd) {
        bd = dd;
        slot = i;
      }
    }
    if (slot < 0 || bd > L.cell * L.cell * 0.9) return;
    const p = this.tray[slot];
    if (!p || p.used) return;
    if (this.fx.trayAppear[slot] && performance.now() < this.fx.trayAppear[slot]) return;

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
    const touch = e.pointerType !== 'mouse';
    const ph = p.shape.h * L.cell;
    const lift = touch ? ph / 2 + L.cell * 1.15 : 0;
    const now = performance.now();
    const tr = this.renderer.trayPieceRect(slot, p.shape, L.trayCell);
    this.drag = {
      slot,
      pid: e.pointerId,
      px: x,
      py: y,
      x: tr.x + (p.shape.w * L.trayCell) / 2,
      y: tr.y + (p.shape.h * L.trayCell) / 2,
      sx: tr.x + (p.shape.w * L.trayCell) / 2,
      sy: tr.y + (p.shape.h * L.trayCell) / 2,
      lift,
      t0: now,
      scaleTarget: 1,
      moved: false,
    };
    this.fx.trayReturn[slot] = null;
    this._dragPos(now);
    audio.pick();
    haptics.light();
    if (this.tutorial) this.ui.tutorial(false);
    this.kick();
  }

  _dragPos(now) {
    const d = this.drag;
    const k = ease.outCubic(Math.min(1, (now - d.t0) / 120));
    // barmaq altında deyil, bir az yuxarıda (fiqur görünsün)
    const tx = d.px;
    const ty = d.py - d.lift;
    d.x = d.sx + (tx - d.sx) * k;
    d.y = d.sy + (ty - d.sy) * k;
    if (k >= 1) {
      d.sx = tx;
      d.sy = ty;
    }
  }

  _move(e) {
    if (this.bombMode && this.bombPid === e.pointerId) {
      const bc = this._boardCell(e.clientX, e.clientY);
      if (bc && (!this.bombTarget || bc.x !== this.bombTarget.x || bc.y !== this.bombTarget.y)) {
        this.bombTarget = bc;
        haptics.select();
      }
      return;
    }
    const d = this.drag;
    if (!d || d.pid !== e.pointerId) return;
    e.preventDefault();
    d.px = e.clientX;
    d.py = e.clientY;
    d.moved = true;
    const now = performance.now();
    // sürətli hərəkət zamanı lift animasiyası dərhal bitir
    if (now - d.t0 < 120) {
      d.sx = d.x;
      d.sy = d.y;
      d.t0 = now - 60;
    }
    this._dragPos(now);
    this._computePreview();
    this.kick();
  }

  _computePreview() {
    const d = this.drag;
    const L = this.L;
    const p = this.tray[d.slot];
    const sh = p.shape;
    const cell = L.cell;
    // Hədəf mövqeyi (yuxarı-sol künc) — lift animasiyasının sonundakı vəziyyətə görə
    const cx = d.px;
    const cy = d.py - d.lift;
    const fx = (cx - (sh.w * cell) / 2 - L.boardX) / cell;
    const fy = (cy - (sh.h * cell) / 2 - L.boardY) / cell;
    let best = null;
    let bestD = 0.72 * 0.72 + 0.72 * 0.72;
    const rx = Math.round(fx);
    const ry = Math.round(fy);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const gx = rx + ox;
        const gy = ry + oy;
        const dd = (gx - fx) * (gx - fx) + (gy - fy) * (gy - fy);
        if (dd >= bestD) continue;
        if (!this.board.canPlace(sh, gx, gy)) continue;
        best = { x: gx, y: gy };
        bestD = dd;
      }
    }
    const prev = this.preview;
    if (!best) {
      this.preview = null;
      return;
    }
    if (prev && prev.valid && prev.x === best.x && prev.y === best.y) return;
    const lines = this.board.previewLines(sh, best.x, best.y, this._pvRows, this._pvCols);
    const pv = { x: best.x, y: best.y, valid: true, shape: sh, color: p.color, rows: this._pvRows.slice(), cols: this._pvCols.slice(), lines };
    if (lines > 0 && (!prev || !prev.lines)) {
      audio.tick();
      haptics.select();
    }
    this.preview = pv;
  }

  _up(e, cancelled) {
    if (this.bombMode && this.bombPid === e.pointerId) {
      this.bombPid = null;
      const bc = cancelled ? null : this._boardCell(e.clientX, e.clientY);
      if (bc) this._detonate(bc.x, bc.y);
      else this.bombTarget = null;
      return;
    }
    const d = this.drag;
    if (!d || d.pid !== e.pointerId) return;
    const pv = this.preview;
    this.drag = null;
    this.preview = null;
    const now = performance.now();
    if (!cancelled && pv && pv.valid) {
      this._place(d.slot, pv.x, pv.y);
    } else {
      // geri səbətə
      const L = this.L;
      const p = this.tray[d.slot];
      const s = L.trayCell + (L.cell - L.trayCell) * ease.outCubic(Math.min(1, (now - d.t0) / 110));
      this.fx.trayReturn[d.slot] = { t0: now, dur: 200, x0: d.x - (p.shape.w * s) / 2, y0: d.y - (p.shape.h * s) / 2, s0: s };
      if (d.moved && (L.landscape ? d.px < L.trayX : d.py < L.trayY)) {
        audio.invalid();
        haptics.light();
      }
      if (this.tutorial) setTimeout(() => this._showTutorialHand(), 400);
    }
    this.kick();
  }

  // ─── Yerləşdirmə və xal ───
  _place(slot, x, y) {
    const p = this.tray[slot];
    const now = performance.now();
    const L = this.L;
    // Geri al üçün snapshot
    this.undoSnap = {
      board: this.board.snapshot(),
      tray: this.tray.map((q) => (q ? { ...q } : null)),
      score: this.score,
      combo: this.combo,
      comboLife: this.comboLife,
      since: this.since,
      pendingCoins: this.pendingCoins,
      moves: this.moves,
      linesGame: this.linesGame,
      adv: this.mode === 'adv' ? this._advSnap() : null,
      // profildəki göstəricilər (xətlər, bloklar, tapşırıqlar) — geri alınanda ikiqat sayılmasın
      prog: progress.moveMark(),
      // bu gediş səbəti boşaldıb yeni fiqurlar gətirsə — onlar (geri alınıb təkrar qoyulanda eyni gəlsin)
      nextTray: null,
      // əvvəlki "geri al"dan qalan, hələ istifadə olunmamış fiqurlar
      forcedTray: this.forcedTray || null,
    };

    p.used = true;
    if (this.mode === 'adv') this._advBeforePlace(p, x, y);
    const res = this.board.place(p.shape, x, y, p.color);
    if (this.mode === 'adv') this._advResolve(res, now);
    for (const i of res.placed) this.fx.pop[i] = now;
    this.score += p.shape.size;
    progress.stat('blocks', p.shape.size);
    progress.missionEvent('blocks', p.shape.size);
    // oyun vaxtı statistikası
    const dtAct = Math.min(30, (now - (this.lastAct || now)) / 1000);
    this.lastAct = now;
    progress.stat('time', dtAct);
    this.playTime += dtAct;
    this.moves++;
    progress.stat('moves', 1);

    audio.place(p.shape.size);
    haptics.medium();

    if (this.tutorial) {
      this.tutorial = false;
      progress.setTutorialDone();
      analytics.track('tutorial_complete');
      this.ui.tutorial(false);
    }

    if (res.lines > 0) {
      this.combo++;
      this.comboLife = COMBO_LIFE;
      this.since = 0;
      const mult = comboMultiplier(this.combo);
      const pts = Math.round((lineScore(res.lines) + (res.perfect ? PERFECT_BONUS : 0)) * mult);
      this.score += pts;
      this.pendingCoins += res.lines + (this.combo >= 3 ? 1 : 0) + (res.perfect ? 10 : 0);

      // Effektlər
      const pcx = x + p.shape.w / 2 - 0.5;
      const pcy = y + p.shape.h / 2 - 0.5;
      const power = Math.min(2, 0.8 + res.lines * 0.25 + this.combo * 0.05);
      let sx = 0;
      let sy = 0;
      for (const c of res.cleared) {
        const cx = c.i % GRID;
        const cy = (c.i / GRID) | 0;
        sx += cx;
        sy += cy;
        const dist = Math.hypot(cx - pcx, cy - pcy);
        this.fx.clearing.push({ i: c.i, color: c.color, t0: now + 70 + dist * 30, dur: 330, spawned: false, power });
      }
      for (const r of res.rows) this.fx.beams.push({ kind: 'row', idx: r, color: p.color, t0: now + 40, dur: 520 });
      for (const c of res.cols) this.fx.beams.push({ kind: 'col', idx: c, color: p.color, t0: now + 40, dur: 520 });
      const ccx = L.boardX + (pcx + 0.5) * L.cell;
      const ccy = L.boardY + (pcy + 0.5) * L.cell;
      this.fx.rings.push({ x: ccx, y: ccy, r0: L.cell * 0.4, r1: L.cell * (2.5 + res.lines), w: 6, color: p.color, t0: now + 50, dur: 600 });
      if (res.lines >= 2) this.fx.rings.push({ x: ccx, y: ccy, r0: L.cell * 0.2, r1: L.cell * (4 + res.lines), w: 3, color: 9, t0: now + 130, dur: 750 });

      const n = res.cleared.length || 1;
      const tx = L.boardX + (sx / n + 0.5) * L.cell;
      const ty = L.boardY + (sy / n + 0.5) * L.cell;
      this._text('+' + pts, Math.max(60, Math.min(L.W - 60, tx)), ty, Math.round(L.cell * 0.62), '#ffffff', this.renderer.theme.accent, { delay: 120, dur: 1000, rise: 60 });

      const midY = L.boardY + L.B * 0.36;
      if (res.perfect) {
        this._text(t('perfect'), L.W / 2, midY, Math.round(L.cell * 0.95), '#ffffff', '#3df2ff', { delay: 200, dur: 1700, rise: 30 });
        this._confetti(110);
        for (let i = 0; i < 64; i += 3) this._burstCell(i, 1 + (i % 7), 0.6);
        audio.perfect();
        haptics.success();
        this._shake(10, 500);
        progress.stat('perfect', 1);
        progress.missionEvent('perfect', 1);
      } else if (res.lines >= 2) {
        const key = 'praise' + Math.min(5, res.lines - 1);
        this._text(t(key), L.W / 2, midY, Math.round(L.cell * (0.75 + Math.min(4, res.lines) * 0.06)), '#fff6c9', '#ffb300', { delay: 160, dur: 1300, rise: 30 });
      }
      if (this.combo >= 2) {
        this._text(t('combo') + ' x' + this.combo, L.W / 2, midY + L.cell * (res.lines >= 2 || res.perfect ? 1.05 : 0), Math.round(L.cell * 0.55), '#ffffff', '#ff5fd2', { delay: 260, dur: 1200, rise: 24 });
        audio.combo(this.combo);
        haptics.combo(this.combo);
      }
      if (res.lines >= 3) this._shake(3 + res.lines * 1.5, 300 + res.lines * 40);

      audio.clear(res.lines, this.combo);
      haptics.clear(res.lines);
      setTimeout(() => this.ui.bump(), 160);

      progress.stat('lines', res.lines);
      progress.stat('clears', 1);
      this.linesGame += res.lines;
      progress.stat('maxLines', res.lines, 'max');
      progress.stat('bestCombo', this.combo, 'max');
      progress.missionEvent('lines', res.lines);
      progress.missionEvent('combo', this.combo, 'max');
      progress.missionEvent('linesGame', this.linesGame, 'max');
      if (res.lines >= 2) progress.missionEvent('double', 1);
      if (res.lines >= 3) progress.missionEvent('multi', 1);
    } else {
      this.since++;
      if (this.combo > 0) {
        this.comboLife--;
        if (this.comboLife <= 0) this.combo = 0;
      }
    }
    progress.missionEvent('score', this.score, 'max');
    this.ui.updateCombo(this.combo, this.comboLife);

    // Canlı rekord
    if (!this.recordShown && this.bestAtStart > 0 && this.score > this.bestAtStart) {
      this.recordShown = true;
      const gid = this.gameId;
      setTimeout(() => {
        if (this.state !== 'play' || gid !== this.gameId) return;
        this.ui.liveRecord();
        this._confetti(70);
        audio.record();
        haptics.success();
        this.kick();
      }, 450);
    }
    if (this.score > this.modeBest()) this.ui.updateBest(this.score);

    // Səyahət: gediş, hədəflər, bombalar
    if (this.mode === 'adv' && this._advAfterMove(res)) {
      this.ui.updateBoosters();
      this.kick();
      return;
    }

    // Səbəti yenilə
    if (this.tray.every((q) => !q || q.used)) {
      this._refill();
      // "Geri al" + təkrar qoyma yeni fiqurları dəyişməsin (gizli "Yenilə" olmasın)
      if (this.undoSnap) this.undoSnap.nextTray = this.tray.map((q) => (q ? { shape: q.shape, color: q.color, ...(q.gem !== undefined ? { gem: q.gem } : {}) } : null));
    } else {
      this._updateFits();
    }
    this.save();
    this.ui.updateBoosters();

    if (!this._anyFits()) this._noMoves(res.lines ? 900 : 450);
    this.kick();
  }

  // ─── Yer qalmadı: xilas ekranı (gücləndiricilər) ───
  // Oyun dərhal bitmir: lövhənin üstündə "Yer qalmadı!" kartı çıxır — Bomba / Yenilə / Geri al
  // (varsa işlədilir, yoxdursa kristalla bir toxunuşla alınıb işlədilir) və ya "Oyunu bitir".
  // Heç bir seçim mümkün deyilsə (gücləndirici də, kristal da yoxdur) — oyun əvvəlki kimi bitir.
  // Gündəlik çağırışda gücləndirici yoxdur — orada oyun əvvəlki kimi bitir.
  // Qaytarır: 'own' — var; 'buy' — kristalla alına bilər; '' — mümkün deyil
  rescueOption(id) {
    if (this.isDaily || !BOOSTERS[id]) return '';
    if (id === 'undo' && !this.undoSnap) return '';
    if (progress.booster(id) > 0) return 'own';
    return progress.coins >= BOOSTERS[id].price ? 'buy' : '';
  }

  canRescueWithBooster() {
    if (this.isDaily) return false;
    return ['bomb', 'refresh', 'undo'].some((id) => this.rescueOption(id));
  }

  _setStuck(on) {
    this.stuck = on;
    // kart dərhal yox, təmizlənmə animasiyası bitəndən sonra görünür (stuckShown)
    if (!on) this.stuckShown = false;
    clearTimeout(this._stuckT);
  }

  _noMoves(delay) {
    if (!this.canRescueWithBooster()) {
      this._triggerGameOver(delay);
      return;
    }
    this._setStuck(true);
    this.stuckShown = false;
    this.drag = null;
    this.preview = null;
    const id = this.gameId;
    this._stuckT = setTimeout(() => {
      if (id !== this.gameId || !this.stuck || this.state !== 'play') return;
      this.stuckShown = true;
      analytics.track('rescue_shown', { mode: this.mode, score: this.score });
      audio.invalid();
      haptics.light();
      this.ui.updateStuck && this.ui.updateStuck();
    }, delay);
    this.ui.updateBoosters();
  }

  // Gücləndiricidən sonra: yer açıldımı? Açılmayıbsa və heç bir seçim qalmayıbsa — oyun bitir
  _recheckStuck() {
    if (!this.stuck || this.state !== 'play') return;
    this._updateFits();
    // Səyahət: bomba son hədəfi tamamladısa — qələbə gəlir, uduzma yox
    if (this._anyFits() || (this.mode === 'adv' && this._advGoalsDone())) {
      this._setStuck(false);
    } else if (!this.canRescueWithBooster()) {
      this._setStuck(false);
      this._triggerGameOver(400);
    }
    this.ui.updateStuck && this.ui.updateStuck();
  }

  // Oyunçu paneldə "Oyunu bitir" seçdi
  endStuck() {
    if (!this.stuck || this.state !== 'play') return;
    this._setStuck(false);
    this._triggerGameOver(0);
    this.ui.updateStuck && this.ui.updateStuck();
  }

  // ─── Oyun sonu ───
  _triggerGameOver(delay) {
    this._setStuck(false);
    if (this.mode === 'adv') {
      // Səyahət: yer qalmadı — xilasetmə təklifi
      this.state = 'ending';
      const id = this.gameId;
      clearTimeout(this._overT);
      this._overT = setTimeout(() => id === this.gameId && this._advFail('jam'), delay);
      return;
    }
    this.state = 'ending';
    this.drag = null;
    this.preview = null;
    this.cancelBomb(true);
    const id = this.gameId;
    clearTimeout(this._overT);
    clearTimeout(this._finishT);
    this._overT = setTimeout(() => {
      if (id !== this.gameId) return;
      this.overStart = performance.now();
      this.state = 'over';
      audio.gameOver();
      haptics.gameOver();
      this.kick();
      this._finishT = setTimeout(() => {
        if (id === this.gameId) this._finishGame();
      }, 1000);
    }, delay);
  }

  _cancelTimers() {
    clearTimeout(this._overT);
    clearTimeout(this._finishT);
    clearTimeout(this._stuckT);
    this.gameId = (this.gameId || 0) + 1;
  }

  _finishGame() {
    this.finished = true;
    // Gündəlik çağırışda tək cəhd var — "yeni rekord" lenti yalnız klassik rejimdə
    if (this.isDaily) progress.setDailyBest(this.dailyKey, this.score);
    const isRecord = this.isDaily ? false : progress.setBest(this.score);
    // Gündəlik çağırış: günün ilk bitmiş oyunu üçün bonus
    let dailyBonus = 0;
    let streak = null;
    if (this.isDaily && progress.markDailyPlayed(this.dailyKey)) {
      dailyBonus = DAILY_BONUS;
      rewards.grant('daily_challenge', { coins: DAILY_BONUS });
      progress.addXp(DAILY_BONUS_XP);
      progress.missionEvent('dailyc', 1);
      // seriya: hər 7 gündə pulsuz qoruyucu
      streak = progress.dailyStreakReward(this.dailyKey);
      if (streak.earned) analytics.track('streak_freeze', { how: 'earn', streak: streak.count });
    }
    if (this.isDaily && !streak) streak = { ...progress.dailyStreak(this.dailyKey), earned: 0 };
    // statistika
    if (!this.gameCounted) {
      this.gameCounted = true;
      progress.stat('games', 1);
      progress.missionEvent('games', 1);
    }
    progress.stat('totalScore', this.score - (this.xpScore || 0));
    progress.missionEvent('score', this.score, 'max');
    const earned = this.pendingCoins + Math.floor((this.score - (this.xpScore || 0)) / 400);
    progress.addXp((this.score - (this.xpScore || 0)) / 8);
    this.xpScore = this.score;
    this.pendingCoins = 0;
    rewards.gameOver(earned);
    this._recordGame();
    this.clearSave();
    analytics.track('game_end', { mode: this.mode, score: this.score, moves: this.moves, lines: this.linesGame, secs: Math.round(this.playTime || 0), revived: this.revived });
    // gündəlik: son lövhə — "bu gün artıq oynadın" pəncərəsindən kartla paylaşmaq üçün
    if (this.isDaily) {
      storage.set(DAILY_SHOT_KEY, { key: this.dailyKey, score: this.score, board: boardSnap(this.board) });
      reminders.reschedule();
    }
    if (isRecord) {
      audio.record();
      this._confetti(120);
      this.kick();
    }
    const best = this.modeBest();
    this.ui.showGameOver({
      score: this.score,
      best,
      isRecord,
      earned,
      daily: this.isDaily,
      dailyBonus,
      canRevive: !this.revived && !this.isDaily,
      reviveFree: progress.freeReviveAvailable(),
      toRecord: !isRecord ? best - this.score : 0,
      // dünənki (gecəyarısını keçmiş) oyun bitdi — bugünkü çağırış artıq açıqdır
      dailyTodayOpen: this.isDaily && this.dailyKey !== dailyKey() && !progress.dailyAttempted(dailyKey()),
      dailyKey: this.isDaily ? this.dailyKey : null,
      board: boardSnap(this.board),
      streak,
    });
  }

  revive() {
    if (this.revived) return;
    this.revived = true;
    analytics.track('revive', { mode: this.mode, score: this.score });
    this.finished = false;
    this.overStart = 0;
    this.state = 'play';
    // Ən dolu 3 sıra və 2 sütunu təmizlə
    const rowsCount = [];
    const colsCount = new Array(GRID).fill(0);
    for (let y = 0; y < GRID; y++) {
      let n = 0;
      for (let x = 0; x < GRID; x++) {
        if (this.board.get(x, y)) {
          n++;
          colsCount[x]++;
        }
      }
      rowsCount.push([y, n]);
    }
    const rows = rowsCount.sort((a, b) => b[1] - a[1]).slice(0, 3).map((r) => r[0]);
    const cols = colsCount.map((n, i) => [i, n]).sort((a, b) => b[1] - a[1]).slice(0, 2).map((c) => c[0]);
    const cleared = this.board.clearLines(rows, cols);
    const now = performance.now();
    for (const c of cleared) {
      const cx = c.i % GRID;
      const cy = (c.i / GRID) | 0;
      this.fx.clearing.push({ i: c.i, color: c.color, t0: now + 200 + Math.hypot(cx - 3.5, cy - 3.5) * 40, dur: 360, spawned: false, power: 0.8 });
    }
    rows.forEach((r) => this.fx.beams.push({ kind: 'row', idx: r, color: 5, t0: now + 150, dur: 600 }));
    cols.forEach((c) => this.fx.beams.push({ kind: 'col', idx: c, color: 5, t0: now + 150, dur: 600 }));
    this._shake(8, 400);
    audio.perfect();
    haptics.success();
    this.combo = 0;
    this.comboLife = 0;
    this.undoSnap = null;
    this.forcedTray = null;
    this._refill(false, true);
    this.ui.updateCombo(0, 0);
    this.ui.updateBest(Math.max(progress.best, this.score));
    this.save();
    this.kick();
  }

  quitToMenu() {
    if (this.state === 'play') this.save();
    // Oyun sonu animasiyası gedirsə — dayandır; yaddaşdakı oyun açılanda yenidən yoxlanılacaq
    if (this.state === 'ending' || (this.state === 'over' && !this.finished)) this._cancelTimers();
    this.state = 'menu';
    this.drag = null;
    this.preview = null;
    this.cancelBomb(true);
    this.ui.tutorial(false);
    // "Yer qalmadı" paneli menyuda görünməsin (oyun açılanda yenidən yoxlanılır)
    this.ui.updateStuck && this.ui.updateStuck();
  }

  // Oyunun nəticəsi: son oyunlar siyahısı + liderbord (giriş edilibsə, fonda)
  _recordGame() {
    if (!this.score || !this.moves) return;
    const g = { start: this.startedAt || Date.now(), score: this.score, lines: this.linesGame || 0, duration: this.playTime || 0, moves: this.moves };
    progress.recordGame(g);
    leaderboard.submitGame(g, this.isDaily ? this.dailyKey : null).catch(() => {});
  }

  abandon() {
    // Oyunu yarımçıq bitir (yeni oyun / yenidən başla) — statistikaya düşsün
    if (this.score > 0 && !this.finished) {
      analytics.track('game_abandon', { mode: this.mode, score: this.score, moves: this.moves });
      if (this.isDaily) progress.setDailyBest(this.dailyKey, this.score);
      else progress.setBest(this.score);
      if (!this.gameCounted) {
        progress.stat('games', 1);
        progress.missionEvent('games', 1);
      }
      progress.stat('totalScore', this.score - (this.xpScore || 0));
      progress.addXp((this.score - (this.xpScore || 0)) / 8);
      const earned = this.pendingCoins + Math.floor((this.score - (this.xpScore || 0)) / 400);
      rewards.gameOver(earned);
      this._recordGame();
    }
    this._cancelTimers();
    this.clearSave();
  }

  // ─── Gücləndiricilər ───
  // Gündəlik çağırışda gücləndiricilər yoxdur (hamı üçün bərabər şərait)
  canUndo() {
    return this.state === 'play' && !this.isDaily && !!this.undoSnap;
  }

  undo() {
    if (!this.canUndo()) return false;
    const s = this.undoSnap;
    this.board.restore(s.board);
    this.tray = s.tray;
    this.score = s.score;
    this.combo = s.combo;
    this.comboLife = s.comboLife;
    this.since = s.since;
    this.pendingCoins = s.pendingCoins;
    this.moves = s.moves;
    this.linesGame = s.linesGame;
    if (s.adv && this.mode === 'adv') this._advRestore(s.adv);
    // profil göstəriciləri gedişdən əvvəlki halına qayıdır (xətlər, bloklar, tapşırıqlar ikiqat sayılmır)
    progress.undoMove(s.prog);
    // bu gedişin gətirdiyi yeni fiqurlar növbəti doldurmada eyni gəlir
    this.forcedTray = s.nextTray || s.forcedTray || null;
    this.undoSnap = null;
    this.fx.clearing.length = 0;
    this.fx.beams.length = 0;
    this.fx.rings.length = 0;
    this.fx.pop.fill(0);
    const now = performance.now();
    this.fx.trayAppear = this.tray.map((p, i) => (p && !p.used ? now + i * 50 : 0));
    this._updateFits();
    this.ui.updateCombo(this.combo, this.comboLife);
    if (this.mode === 'adv') this.ui.updateAdvHud && this.ui.updateAdvHud();
    audio.undo();
    haptics.medium();
    this.save();
    this._recheckStuck();
    this.kick();
    return true;
  }

  refresh() {
    if (this.state !== 'play' || this.isDaily) return false;
    audio.whoosh();
    haptics.medium();
    this.undoSnap = null;
    this.forcedTray = null; // Yenilə həmişə yeni fiqurlar verir
    this._refill(false, this.board.filledCount() > 34);
    this.save();
    this._recheckStuck();
    return true;
  }

  startBomb() {
    if (this.state !== 'play' || this.isDaily) return false;
    this.bombMode = true;
    this.bombTarget = null;
    this.ui.bombHint(true);
    this.kick();
    return true;
  }

  cancelBomb(silent) {
    if (!this.bombMode) return;
    this.bombMode = false;
    this.bombTarget = null;
    this.ui.bombHint(false);
    if (!silent) this.ui.bombCancelled && this.ui.bombCancelled();
    // ilişmə vəziyyətində bomba ləğv olunubsa — panel geri qayıdır
    this.ui.updateStuck && this.ui.updateStuck();
    this.kick();
  }

  _detonate(bx, by) {
    const L = this.L;
    // Boş sahədə partlatma — bombanı israf etmə
    let any = false;
    for (let y = by - 1; y <= by + 1; y++) for (let x = bx - 1; x <= bx + 1; x++) if (x >= 0 && y >= 0 && x < GRID && y < GRID && this.board.get(x, y)) any = true;
    if (!any) {
      audio.invalid();
      haptics.light();
      this.bombTarget = null;
      return;
    }
    this.undoSnap = null;
    let cleared = this.board.blast(bx, by, 1);
    const now = performance.now();
    // Səyahət: bomba gücləndiricisi də kristal toplayır, buzu çatladır, bombanı söndürür
    if (this.mode === 'adv') cleared = this._advResolve({ cleared }, now).removed;
    for (const c of cleared) {
      const cx = c.i % GRID;
      const cy = (c.i / GRID) | 0;
      this.fx.clearing.push({ i: c.i, color: c.color, t0: now + Math.hypot(cx - bx, cy - by) * 45, dur: 320, spawned: false, power: 1.6 });
    }
    const x = L.boardX + (bx + 0.5) * L.cell;
    const y = L.boardY + (by + 0.5) * L.cell;
    this.fx.rings.push({ x, y, r0: L.cell * 0.3, r1: L.cell * 3.2, w: 10, color: 1, t0: now, dur: 500 });
    this.fx.rings.push({ x, y, r0: L.cell * 0.2, r1: L.cell * 5, w: 4, color: 9, t0: now + 80, dur: 700 });
    const P = this.renderer.particles;
    for (let k = 0; k < 30 * this.renderer.quality; k++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(200, 700);
      P.spawn(P_SPARK, x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.3, 0.7), L.cell * rand(0.6, 1.2), k % 2 ? 2 : 1, 0, 3);
    }
    this.score += cleared.length * 5;
    if (this.mode === 'adv') this._advAfterBooster();
    this._shake(12, 450);
    audio.bomb();
    haptics.bomb();
    progress.useBooster('bomb');
    this.bombMode = false;
    this.bombTarget = null;
    this.ui.bombHint(false);
    this._updateFits();
    this.ui.updateBoosters();
    this.save();
    this._recheckStuck();
    this.kick();
  }
}

installAdventure(Game);
