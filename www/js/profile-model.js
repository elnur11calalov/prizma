// Profil modeli (v2): bu cihazın replikası + digər cihazların buluddan gələn replikaları.
// Saf JS — yaddaş və DOM-dan asılı deyil (progress.js onu localStorage ilə əhatə edir).
import { THEMES, MISSION_TEMPLATES, DAILY_REWARDS, SOUND_PACKS, WEEKLY_TEMPLATES, WEEKLY_COUNT, WEEKLY_CHEST, BOARDS, EFFECTS, FREEZE_MAX, FREEZE_EVERY, INVITE_MAX, levelUpGems } from './config.js';

// Bir gedişin dəyişdirdiyi göstəricilər (game.js _place) — "Geri al" onları geri qaytarır
export const MOVE_STATS = ['blocks', 'moves', 'lines', 'clears', 'perfect'];
export const MOVE_MAX_STATS = ['bestCombo', 'maxLines'];
export const MOVE_MISSIONS = ['blocks', 'lines', 'combo', 'linesGame', 'double', 'multi', 'perfect', 'score'];

// Kolleksiya növləri: sinxron sahəsi, seçim açarı (LWW), siyahı və pulsuz element
export const COSMETICS = {
  theme: { set: 'th', lw: 'theme', list: THEMES, def: 'prism' },
  sound: { set: 'sp', lw: 'sound', list: SOUND_PACKS, def: 'prism' },
  board: { set: 'bs', lw: 'board', list: BOARDS, def: 'theme' },
  effect: { set: 'ef', lw: 'effect', list: EFFECTS, def: 'classic' },
};
import { mulberry32 } from './generator.js';
import {
  BASE,
  BOOSTER_IDS,
  ADD_STATS,
  MAX_STATS,
  emptyReplica,
  newReplicaId,
  aggregate,
  combineAgg,
  coinsOf,
  boosterOf,
  levelFromXp,
  totalXpFor,
  mergeMissions,
  MAX_MISSIONS,
  sanitizeReplica,
  mergeRecent,
  RECENT_MAX,
} from './sync-merge.js';

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// Həftənin açarı: həmin həftənin bazar ertəsinin tarixi (yerli vaxt)
export function weekKey(d = new Date()) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return todayKey(m);
}
function dayDiff(a, b) {
  return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
}
// UTC günü (gündəlik çağırışın açarı) ± n gün
export function shiftUtcDay(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}
function utcDayDiff(a, b) {
  const p = (k) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((p(b) - p(a)) / 86400000);
}

// Gündəlik çağırış seriyası (saf funksiya — test olunur).
// played: oynanılan/başlanılan günlər, frozen: qoruyucunun xilas etdiyi günlər, today: bugünkü UTC açarı.
// Bugün hələ oynanmayıbsa seriya dünəndən sayılır (bu gün "gözləmədədir"). Qorunan gün zənciri
// qırmır, amma saya düşmür.
export function streakOf(played, frozen, today) {
  const has = (k) => played.has(k) || frozen.has(k);
  const playedToday = played.has(today);
  let d = playedToday ? today : shiftUtcDay(today, -1);
  let count = 0;
  for (let i = 0; i < 1000 && has(d); i++) {
    if (played.has(d)) count++;
    d = shiftUtcDay(d, -1);
  }
  // ən uzun seriya
  let best = 0;
  let run = 0;
  let prev = null;
  for (const k of [...new Set([...played, ...frozen])].sort()) {
    if (prev && utcDayDiff(prev, k) !== 1) run = 0;
    if (played.has(k)) run++;
    if (run > best) best = run;
    prev = k;
  }
  return { count, today: playedToday, best: Math.max(best, count) };
}

// Buraxılmış günlər: son oynanılan/qorunan gündən bu günə qədər (bu gün daxil deyil)
export function missedDays(played, frozen, today, lookBack = 30) {
  let d = shiftUtcDay(today, -1);
  const gap = [];
  for (let i = 0; i < lookBack; i++) {
    if (played.has(d) || frozen.has(d)) return gap.reverse();
    gap.push(d);
    d = shiftUtcDay(d, -1);
  }
  return null; // 30 gündən çox — seriya çoxdan bitib
}

export function defaultSettings() {
  // analytics: anonim istifadə statistikası (Ayarlarda söndürülür)
  return { sfx: true, music: true, vibration: true, lang: null, reducedMotion: false, analytics: true };
}

export function freshState(settings = defaultSettings(), now = Date.now()) {
  return {
    v: 2,
    rid: newReplicaId(),
    owner: null, // daxil olmuş hesabın uid-i (qonaqda null)
    account: null, // { uid, email, name, photo }
    epoch: 0,
    me: emptyReplica(0, now),
    others: {},
    settings,
    meta: { created: now, promptShown: false, lastSync: 0, dirty: false },
  };
}

// Köhnə (v1) profili yeni modelə köçür
export function migrateV1(p1, now = Date.now()) {
  const s = freshState({ ...defaultSettings(), ...(p1.settings || {}) }, now);
  const me = s.me;
  const coins = Number(p1.coins) || 0;
  me.c = { e: Math.max(0, coins - BASE.coins), s: Math.max(0, BASE.coins - coins) };
  for (const id of BOOSTER_IDS) {
    const n = Number(p1.boosters && p1.boosters[id]) || 0;
    const base = BASE.boosters[id];
    me.b[id] = { e: Math.max(0, n - base), s: Math.max(0, base - n) };
  }
  const level = Math.max(1, Number(p1.level) || 1);
  me.xp = totalXpFor(level, Number(p1.xp) || 0);
  me.lr = level;
  const st = p1.stats || {};
  for (const k of ADD_STATS) me.st[k] = Number(st[k]) || 0;
  me.mx = { best: Number(p1.best) || 0, bestCombo: Number(st.bestCombo) || 0, maxLines: Number(st.maxLines) || 0 };
  if (Array.isArray(p1.themes)) me.th = Array.from(new Set(['prism', ...p1.themes]));
  if (p1.theme) me.lw.theme = [p1.theme, now];
  if (p1.daily) me.dl = { last: p1.daily.claimedToday || p1.daily.last || null, streak: Number(p1.daily.streak) || 0 };
  if (p1.missions && p1.missions.day) {
    me.ms = { day: p1.missions.day, g: now, list: [], p: {}, cl: {} };
    for (const m of p1.missions.list || []) {
      me.ms.list.push({ type: m.type, goal: m.goal, reward: m.reward });
      me.ms.p[m.type] = m.progress || 0;
      if (m.claimed) me.ms.cl[m.type] = true;
    }
  }
  me.rv = p1.freeReviveDay || null;
  me.tu = !!p1.tutorialDone;
  s.meta.created = p1.created || now;
  return s;
}

// localStorage-dan oxunan v2 vəziyyətini yoxla
export function sanitizeState(raw) {
  if (!raw || raw.v !== 2) return null;
  const s = freshState({ ...defaultSettings(), ...(raw.settings || {}) });
  if (typeof raw.rid === 'string' && /^r[a-z0-9]{6,20}$/.test(raw.rid)) s.rid = raw.rid;
  s.owner = typeof raw.owner === 'string' ? raw.owner : null;
  s.account = raw.account && typeof raw.account === 'object' ? raw.account : null;
  s.epoch = Number.isInteger(raw.epoch) ? raw.epoch : 0;
  s.me = sanitizeReplica(raw.me);
  s.me.ep = s.epoch;
  if (raw.others && typeof raw.others === 'object') {
    for (const rid of Object.keys(raw.others)) if (rid !== s.rid) s.others[rid] = sanitizeReplica(raw.others[rid]);
  }
  s.meta = { ...s.meta, ...(raw.meta || {}) };
  return s;
}

export class ProfileModel {
  constructor(state) {
    this.s = state;
    this._othersAgg = null;
    this._view = null;
  }

  // ─── Daxili ───
  get me() {
    return this.s.me;
  }

  othersAgg() {
    if (!this._othersAgg) this._othersAgg = aggregate(Object.values(this.s.others), this.s.epoch);
    return this._othersAgg;
  }

  view() {
    if (!this._view) this._view = combineAgg(this.othersAgg(), aggregate([this.s.me], this.s.epoch));
    return this._view;
  }

  changed(now = Date.now()) {
    this.s.me.t = now;
    this.s.meta.dirty = true;
    this._view = null;
  }

  setOthers(replicas) {
    const o = {};
    for (const rid of Object.keys(replicas)) if (rid !== this.s.rid) o[rid] = replicas[rid];
    this.s.others = o;
    this._othersAgg = null;
    this._view = null;
  }

  // ─── Kristallar və gücləndiricilər ───
  get coins() {
    return coinsOf(this.view());
  }
  addCoins(n) {
    if (n > 0) {
      this.me.c.e += Math.round(n);
      this.changed();
    }
  }
  spend(n) {
    n = Math.round(n);
    if (n <= 0) return true;
    if (this.coins < n) return false;
    this.me.c.s += n;
    this.changed();
    return true;
  }
  booster(id) {
    return boosterOf(this.view(), id);
  }
  addBooster(id, n = 1) {
    if (!this.me.b[id] || n <= 0) return;
    this.me.b[id].e += n;
    this.changed();
  }
  useBooster(id) {
    if (this.booster(id) <= 0) return false;
    this.me.b[id].s += 1;
    this.changed();
    return true;
  }

  // ─── XP və səviyyə ───
  levelInfo() {
    return levelFromXp(this.view().xp);
  }
  // Səviyyə artımlarını qaytarır; mükafatı (kristal) yalnız əvvəl verilməmiş səviyyələr üçün verir
  addXp(n) {
    n = Math.round(n);
    if (n <= 0) return [];
    const before = this.levelInfo().level;
    const rewarded = this.view().lr;
    this.me.xp += n;
    this.changed();
    const after = this.levelInfo().level;
    const ups = [];
    for (let L = before + 1; L <= after; L++) {
      if (L <= rewarded) continue;
      const reward = levelUpGems(L);
      ups.push({ level: L, reward });
      this.me.lr = Math.max(this.me.lr, L);
    }
    return ups;
  }

  // ─── Rekord və statistika ───
  get best() {
    return this.view().mx.best;
  }
  setBest(v) {
    if (v > this.best) {
      this.me.mx.best = v;
      this.changed();
      return true;
    }
    return false;
  }
  stats() {
    const v = this.view();
    return { ...v.st, ...v.mx };
  }
  recentGames() {
    return mergeRecent(this.view().rgLists);
  }
  // Oyun nəticəsini qeyd et (başlama vaxtı açardır: dirçəlişdən sonra eyni oyun yenilənir)
  recordGame({ start, score, lines, duration, moves }) {
    const me = this.me;
    const entry = { t: start, s: Math.floor(score), l: Math.floor(lines), d: Math.round(duration), m: Math.floor(moves) };
    const i = me.rg.findIndex((g) => g.t === start);
    if (i >= 0) me.rg[i] = entry;
    else me.rg.push(entry);
    if (me.rg.length > RECENT_MAX) me.rg.splice(0, me.rg.length - RECENT_MAX);
    if (lines > me.mx.maxLinesGame) me.mx.maxLinesGame = lines;
    if (moves > me.mx.longestGame) me.mx.longestGame = moves;
    this.changed();
  }
  // ─── "Geri al": bir gedişin profildəki izi ───
  // Gediş bu göstəriciləri artırır; geri alınanda əvvəlki dəyərə qayıdırlar ki, gedişi təkrarlayan
  // oyunçu xətləri, blokları, tapşırıqları ikiqat saymasın. Oyun vaxtı (time) real vaxtdır — qayıtmır.
  // Tapşırıqlarda yalnız irəliləyiş (p) qayıdır: "alındı" (cl) və siyahı toxunulmazdır; gün/həftə
  // dəyişibsə (gecəyarısı) həmin sahəyə toxunulmur. Cihaz öz replikasını tam əvəz edir — azalma
  // sinxronu pozmur (docs/SYNC.md).
  moveMark() {
    const me = this.me;
    const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k] || 0]));
    const prog = (f) => ({ day: me[f].day, p: pick(me[f].p, MOVE_MISSIONS) });
    return { st: pick(me.st, MOVE_STATS), mx: pick(me.mx, MOVE_MAX_STATS), ms: prog('ms'), wk: prog('wk') };
  }
  undoMove(mark) {
    if (!mark) return false;
    const me = this.me;
    for (const k of MOVE_STATS) if (k in mark.st) me.st[k] = mark.st[k];
    for (const k of MOVE_MAX_STATS) if (k in mark.mx) me.mx[k] = mark.mx[k];
    for (const f of ['ms', 'wk']) {
      const m = mark[f];
      if (!m || me[f].day !== m.day) continue;
      for (const k of MOVE_MISSIONS) {
        if (m.p[k]) me[f].p[k] = m.p[k];
        else delete me[f].p[k];
      }
    }
    this.changed();
    return true;
  }

  stat(k, v, mode = 'add') {
    if (MAX_STATS.includes(k) || mode === 'max') {
      if (v > (this.me.mx[k] || 0)) {
        this.me.mx[k] = v;
        this.changed();
      }
    } else if (ADD_STATS.includes(k)) {
      this.me.st[k] += v;
      this.changed();
    }
  }

  // ─── Temalar, ad, avatar ───
  ownsTheme(id) {
    return this.view().th.has(id);
  }
  unlockTheme(id) {
    if (this.me.th.includes(id)) return;
    this.me.th.push(id);
    this.changed();
  }
  get theme() {
    const id = this.view().lw.theme[0];
    return this.ownsTheme(id) && THEMES.some((t) => t.id === id) ? id : 'prism';
  }
  // ─── Kolleksiya (tema, səs, lövhə, effekt) — ümumi ───
  owns(kind, id) {
    const c = COSMETICS[kind];
    return !!c && this.view()[c.set].has(id);
  }
  unlock(kind, id) {
    const c = COSMETICS[kind];
    if (!c || this.me[c.set].includes(id)) return;
    this.me[c.set].push(id);
    this.changed();
  }
  selected(kind) {
    const c = COSMETICS[kind];
    const id = this.view().lw[c.lw][0];
    return this.owns(kind, id) && c.list.some((x) => x.id === id) ? id : c.def;
  }
  // Açılmış (naməlum id-lər sayılmır), pulsuz element daxil
  ownedCount(kind) {
    const c = COSMETICS[kind];
    return [...this.view()[c.set]].filter((id) => c.list.some((x) => x.id === id)).length;
  }

  // ─── Səs paketləri ───
  ownsSound(id) {
    return this.view().sp.has(id);
  }
  unlockSound(id) {
    if (this.me.sp.includes(id)) return;
    this.me.sp.push(id);
    this.changed();
  }
  get sound() {
    const id = this.view().lw.sound[0];
    return this.ownsSound(id) && SOUND_PACKS.some((p) => p.id === id) ? id : 'prism';
  }
  soundCount() {
    return [...this.view().sp].filter((id) => SOUND_PACKS.some((p) => p.id === id)).length;
  }

  setLww(key, value) {
    const now = Date.now();
    // vaxt möhürü həmişə artan olsun (saat geri çəkilsə belə)
    const t = Math.max(now, this.view().lw[key][1] + 1);
    this.me.lw[key] = [value, t];
    this.changed(t);
  }
  get name() {
    return this.view().lw.name[0];
  }
  get avatar() {
    return this.view().lw.avatar[0];
  }

  // ─── Gündəlik hədiyyə ───
  dailyStatus(today = todayKey()) {
    const d = this.view().dl;
    if (d.last === today) return { available: false, day: d.streak };
    let streak = d.streak;
    if (d.last && dayDiff(d.last, today) > 1) streak = 0;
    return { available: true, dayIdx: streak % DAILY_REWARDS.length, streak };
  }
  // Hədiyyəni "alındı" kimi qeyd edir və mükafatın təyinatını qaytarır (tətbiqi rewards.js edir)
  markDailyClaimed(today = todayKey()) {
    const st = this.dailyStatus(today);
    if (!st.available) return null;
    this.me.dl = { last: today, streak: st.streak + 1 };
    this.changed();
    return DAILY_REWARDS[st.dayIdx];
  }

  // ─── Pulsuz dirçəliş ───
  freeReviveAvailable(today = todayKey()) {
    return this.view().rv !== today;
  }
  useFreeRevive(today = todayKey()) {
    this.me.rv = today;
    this.changed();
  }

  // ─── Tapşırıqlar (gündəlik "ms" və həftəlik "wk" eyni mexanizmlə) ───
  _recs(field) {
    return field === 'wk' ? this.view().wkRecs : this.view().msRecs;
  }
  _merged(field) {
    return mergeMissions(this._recs(field));
  }
  // Toxumdan (tarix) deterministik siyahı: bütün cihazlarda eyni tapşırıqlar
  _ensure(field, key, templates, count, tierOf) {
    const m = this._merged(field);
    if (m.day === key && m.list.length) return false;
    if (this.me[field].day === key && this.me[field].list.length) return false;
    const salt = field === 'wk' ? 97 : 7;
    const seed = key.split('-').reduce((a, v) => a * 31 + parseInt(v, 10), salt) >>> 0;
    const rnd = mulberry32(seed);
    const pool = templates.slice();
    const list = [];
    for (let k = 0; k < count && pool.length; k++) {
      const tpl = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      const tier = tierOf(k);
      list.push({ type: tpl.type, goal: tpl.goals[tier], reward: tpl.reward[tier] });
    }
    this.me[field] = { day: key, g: Date.now(), list, p: {}, cl: {} };
    if (field === 'wk') this.me.wk.ch = false;
    this.changed();
    return true;
  }
  _event(field, type, value, mode) {
    const before = this._merged(field);
    if (!before.list.some((m) => m.type === type)) return [];
    if (this.me[field].day !== before.day) {
      // başqa cihazın siyahısı var, bu cihazın qeydini həmin günə/həftəyə uyğunlaşdır
      this.me[field] = { day: before.day, g: Number.MAX_SAFE_INTEGER, list: [], p: {}, cl: {} };
      if (field === 'wk') this.me.wk.ch = false;
    }
    const p = this.me[field].p;
    const cur = p[type] || 0;
    const next = mode === 'max' || MAX_MISSIONS.has(type) ? Math.max(cur, value) : cur + value;
    if (next === cur) return [];
    p[type] = next;
    this.changed();
    const after = this._merged(field);
    const done = [];
    after.list.forEach((m, i) => {
      const b = before.list[i];
      if (m.type === type && !m.claimed && m.progress >= m.goal && b && b.progress < b.goal) done.push(m);
    });
    return done;
  }
  _claim(field, i) {
    const m = this._merged(field).list[i];
    if (!m || m.claimed || m.progress < m.goal) return 0;
    this.me[field].cl[m.type] = true;
    this.changed();
    return m.reward;
  }

  missions() {
    return this._merged('ms');
  }
  ensureMissions(today = todayKey()) {
    const tierBase = Math.min(2, Math.floor((this.levelInfo().level - 1) / 4));
    return this._ensure('ms', today, MISSION_TEMPLATES, 3, (k) => Math.min(2, tierBase + (k === 2 ? 1 : 0)));
  }
  // Tamamlanan tapşırıqları qaytarır (bildiriş üçün)
  missionEvent(type, value, mode = 'add') {
    return this._event('ms', type, value, mode);
  }
  // "Alındı" kimi qeyd edir, mükafat miqdarını qaytarır
  markMissionClaimed(i) {
    return this._claim('ms', i);
  }
  missionsReady() {
    return this.missions().list.filter((m) => !m.claimed && m.progress >= m.goal).length;
  }

  // ─── Həftəlik tapşırıqlar ───
  weekly() {
    return this._merged('wk');
  }
  ensureWeekly(week = weekKey()) {
    const lv = this.levelInfo().level;
    const tierBase = Math.min(2, Math.floor((lv - 1) / 6));
    // 5 tapşırıq: üçü asan, ikisi orta (səviyyə artdıqca hamısı çətinləşir)
    return this._ensure('wk', week, WEEKLY_TEMPLATES, WEEKLY_COUNT, (k) => Math.min(2, tierBase + (k >= 3 ? 1 : 0)));
  }
  weeklyEvent(type, value, mode = 'add') {
    return this._event('wk', type, value, mode);
  }
  markWeeklyClaimed(i) {
    const r = this._claim('wk', i);
    if (r) this.me.st.weekly += 1;
    return r;
  }
  // Sandıq: bütün həftəlik tapşırıqların mükafatı alınıbsa, bir dəfə açılır
  weeklyChestReady() {
    const w = this.weekly();
    return w.list.length > 0 && !w.chest && w.list.every((m) => m.claimed);
  }
  openWeeklyChest() {
    if (!this.weeklyChestReady()) return null;
    const w = this.weekly();
    if (this.me.wk.day !== w.day) this.me.wk = { day: w.day, g: Number.MAX_SAFE_INTEGER, list: [], p: {}, cl: {} };
    this.me.wk.ch = true;
    this.changed();
    return WEEKLY_CHEST;
  }
  weeklyReady() {
    const w = this.weekly();
    return w.list.filter((m) => !m.claimed && m.progress >= m.goal).length + (this.weeklyChestReady() ? 1 : 0);
  }

  // ─── Gündəlik çağırış ───
  dailyBest(key) {
    const dy = this.view().dy;
    return dy.d === key ? dy.b : 0;
  }
  setDailyBest(key, score) {
    if (score <= this.dailyBest(key)) return false;
    this.me.dy = { d: key, b: Math.floor(score) };
    this.changed();
    return true;
  }
  dailyPlayed(key) {
    return this.view().dd.has(key);
  }
  // Bu gün ilk dəfədirsə true (gündəlik bonus üçün)
  markDailyPlayed(key) {
    if (this.dailyPlayed(key)) return false;
    this.me.dd.push(key);
    if (this.me.dd.length > 400) this.me.dd.splice(0, this.me.dd.length - 400);
    this.changed();
    return true;
  }
  dailyDays() {
    return this.view().dd.size;
  }
  // Bu günün cəhdi istifadə olunubmu? (hər hansı cihazda başlanıb və ya bitib)
  dailyAttempted(key) {
    const v = this.view();
    return v.da.has(key) || v.dd.has(key);
  }
  // Cəhd başlayır: dərhal qeyd olunur və sinxronlaşır (başqa cihazda ikinci cəhd olmasın)
  markDailyAttempt(key) {
    if (this.me.da.includes(key)) return false;
    this.me.da.push(key);
    if (this.me.da.length > 60) this.me.da.splice(0, this.me.da.length - 60);
    this.changed();
    return true;
  }

  // ─── Gündəlik çağırış seriyası və qoruyucu ───
  _streakSets() {
    const v = this.view();
    return { played: new Set([...v.dd, ...v.da]), frozen: v.fz };
  }
  dailyStreak(today) {
    const { played, frozen } = this._streakSets();
    return streakOf(played, frozen, today);
  }
  dayFrozen(key) {
    return this.view().fz.has(key);
  }
  freezes() {
    const f = this.view().fr;
    return Math.max(0, Math.round(f.e - f.s));
  }
  // Qoruyucu əlavə et (ən çox FREEZE_MAX); əlavə olunanların sayını qaytarır
  addFreeze(n = 1) {
    const add = Math.max(0, Math.min(n, FREEZE_MAX - this.freezes()));
    if (!add) return 0;
    this.me.fr.e += add;
    this.changed();
    return add;
  }
  // Buraxılmış günlər üçün qoruyucuları avtomatik işlət (seriya varsa və qoruyucu çatırsa).
  // { used, streak } və ya null qaytarır.
  applyStreakFreeze(today) {
    const { played, frozen } = this._streakSets();
    const gap = missedDays(played, frozen, today);
    if (!gap || !gap.length || gap.length > this.freezes()) return null;
    // buraxılmışdan əvvəlki gün oynanılıb/qorunub — seriya var idi
    for (const d of gap) if (!this.me.fz.includes(d)) this.me.fz.push(d);
    this.me.fz.sort();
    if (this.me.fz.length > 60) this.me.fz.splice(0, this.me.fz.length - 60);
    this.me.fr.s += gap.length;
    this.changed();
    return { used: gap.length, streak: this.dailyStreak(today).count };
  }
  // Gündəlik çağırış bitdi (günün ilk dəfəsi): hər FREEZE_EVERY gündə pulsuz qoruyucu
  dailyStreakReward(today) {
    const st = this.dailyStreak(today);
    const earned = st.count > 0 && st.count % FREEZE_EVERY === 0 ? this.addFreeze(1) : 0;
    return { ...st, earned };
  }

  // ─── Səyahət ───
  advStars(n) {
    return this.view().av.s[n] || 0;
  }
  // Yeni nəticə əvvəlkindən yaxşıdırsa yazılır; əvvəlki ulduz sayını qaytarır
  setAdvStars(n, stars) {
    const prev = this.advStars(n);
    if (stars > prev) {
      this.me.av.s[n] = stars;
      this.changed();
    }
    return prev;
  }
  advTotalStars() {
    let t = 0;
    const s = this.view().av.s;
    for (const k in s) t += s[k];
    return t;
  }
  // Keçilmiş ən yüksək səviyyə (növbəti açıq səviyyə = bu + 1)
  advMaxLevel() {
    let m = 0;
    for (const k in this.view().av.s) if (+k > m) m = +k;
    return m;
  }
  advChestClaimed(k) {
    return this.view().av.c.has(k);
  }
  claimAdvChest(k) {
    if (this.advChestClaimed(k)) return false;
    this.me.av.c.push(k);
    this.changed();
    return true;
  }
  advWorldClaimed(w) {
    return this.view().av.w.has(w);
  }
  claimAdvWorld(w) {
    if (this.advWorldClaimed(w)) return false;
    this.me.av.w.push(w);
    this.changed();
    return true;
  }

  // ─── Uğurlar ───
  achUnlocked(id) {
    return this.view().au.has(id);
  }
  achClaimed(id) {
    return this.view().ac.has(id);
  }
  unlockAch(id) {
    if (this.achUnlocked(id)) return false;
    this.me.au.push(id);
    this.changed();
    return true;
  }
  claimAch(id) {
    if (!this.achUnlocked(id) || this.achClaimed(id)) return false;
    this.me.ac.push(id);
    this.changed();
    return true;
  }

  // ─── Dəvət ───
  // Dəvət olunan: hədiyyə hesab üzrə bir dəfə
  get inviteGiftTaken() {
    return this.view().ig;
  }
  takeInviteGift() {
    if (this.view().ig) return false;
    this.me.ig = true;
    this.changed();
    return true;
  }
  // Dəvət edən: mükafatı alınmış dəvət olunanlar (ən çox INVITE_MAX)
  invitedCount() {
    return this.view().ir.size;
  }
  invited(uid) {
    return this.view().ir.has(uid);
  }
  addInvited(uid) {
    const v = this.view();
    if (v.ir.has(uid) || v.ir.size >= INVITE_MAX) return false;
    this.me.ir.push(uid);
    this.changed();
    return true;
  }

  // ─── Təlimat ───
  get tutorialDone() {
    return this.view().tu;
  }
  setTutorialDone() {
    if (!this.me.tu) {
      this.me.tu = true;
      this.changed();
    }
  }
}
