// Proqres: kristallar, səviyyə, gündəlik hədiyyələr, tapşırıqlar, statistika, ayarlar.
// Model (profile-model.js) + localStorage + hadisələr. Bulud sinxronu bu sinfin
// "changed" hadisəsini dinləyir (services/cloud-sync.js) — oyun heç vaxt gözləmir.
import { storage } from './storage.js';
import { THEMES, SOUND_PACKS } from './config.js';
import { ProfileModel, freshState, migrateV1, sanitizeState, todayKey, weekKey, COSMETICS } from './profile-model.js';
import { emptyReplica, newReplicaId, sanitizeReplica } from './sync-merge.js';
import { dailyKey } from './generator.js';

const KEY_V1 = 'kuboland.profile.v1';
const KEY = 'kuboland.profile.v2';

function loadState() {
  const v2 = sanitizeState(storage.get(KEY));
  if (v2) return v2;
  const v1 = storage.get(KEY_V1);
  if (v1 && typeof v1 === 'object') return migrateV1(v1);
  return freshState();
}

class Progress {
  constructor() {
    this.m = new ProfileModel(loadState());
    this.listeners = new Set();
    this._saveT = 0;
    this.m.ensureMissions();
    this.m.ensureWeekly();
    this.save(true);
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(type, data) {
    for (const fn of this.listeners) {
      try {
        fn(type, data);
      } catch (e) {
        console.error(e);
      }
    }
  }

  save(now = false) {
    clearTimeout(this._saveT);
    if (now) storage.set(KEY, this.m.s);
    else this._saveT = setTimeout(() => storage.set(KEY, this.m.s), 250);
  }

  // Sinxronlanan məlumat dəyişdi
  _touch(...types) {
    this.save();
    for (const t of types) this.emit(t);
    this.emit('changed');
  }

  get s() {
    return this.m.s;
  }

  get settings() {
    return this.m.s.settings;
  }

  // ─── Hesab ───
  get isGuest() {
    return !this.m.s.owner;
  }
  get owner() {
    return this.m.s.owner;
  }
  get account() {
    return this.m.s.account;
  }
  get meta() {
    return this.m.s.meta;
  }
  setMeta(k, v) {
    this.m.s.meta[k] = v;
    this.save();
  }

  // Proqresi sıfırla. Hesab varsa, yeni "epoxa" başlayır və bulud da sıfırlanır.
  reset() {
    const s = this.m.s;
    const next = freshState(s.settings);
    if (s.owner) {
      next.owner = s.owner;
      next.account = s.account;
      next.epoch = s.epoch + 1;
      next.me = emptyReplica(next.epoch);
      next.meta.needsOverwrite = true;
    }
    next.meta.promptShown = s.meta.promptShown;
    this._replace(next);
    this.emit('reset');
  }

  _replace(state) {
    this.m = new ProfileModel(state);
    this.m.ensureMissions();
    this.m.ensureWeekly();
    this.save(true);
    for (const t of ['coins', 'boosters', 'theme', 'sound', 'board', 'effect', 'profile', 'account']) this.emit(t);
    this.emit('changed');
  }

  // ─── Kristallar ───
  get coins() {
    return this.m.coins;
  }
  addCoins(n) {
    if (n <= 0) return;
    this.m.addCoins(n);
    this._touch('coins');
  }
  spend(n) {
    if (!this.m.spend(n)) return false;
    this._touch('coins');
    return true;
  }

  // ─── Gücləndiricilər ───
  booster(id) {
    return this.m.booster(id);
  }
  addBooster(id, n = 1) {
    this.m.addBooster(id, n);
    this._touch('boosters');
  }
  useBooster(id) {
    if (!this.m.useBooster(id)) return false;
    this._touch('boosters');
    return true;
  }

  // ─── Səviyyə ───
  get level() {
    return this.m.levelInfo().level;
  }
  get xp() {
    return this.m.levelInfo().xp;
  }
  get xpNeed() {
    return this.m.levelInfo().need;
  }
  addXp(n) {
    const ups = this.m.addXp(n);
    for (const u of ups) this.m.addCoins(u.reward);
    this._touch(...(ups.length ? ['coins'] : []));
    ups.forEach((u) => this.emit('levelup', u));
    return ups;
  }

  // ─── Rekord ───
  get best() {
    return this.m.best;
  }
  setBest(v) {
    if (!this.m.setBest(v)) return false;
    this._touch();
    return true;
  }

  // ─── Profil (ad, avatar) ───
  get name() {
    return this.m.name;
  }
  get avatar() {
    return this.m.avatar;
  }
  setName(v) {
    this.m.setLww('name', v);
    this._touch('profile');
  }
  setAvatar(v) {
    this.m.setLww('avatar', v);
    this._touch('profile');
  }

  // ─── Temalar ───
  get theme() {
    return this.m.theme;
  }
  ownsTheme(id) {
    return this.m.ownsTheme(id);
  }
  buyTheme(id) {
    const th = THEMES.find((t) => t.id === id);
    if (!th || this.ownsTheme(id)) return true;
    if (!this.m.spend(th.price)) return false;
    this.m.unlockTheme(id);
    this._touch('coins');
    return true;
  }
  setTheme(id) {
    if (!this.ownsTheme(id)) return;
    this.m.setLww('theme', id);
    this._touch('theme');
  }

  // ─── Kolleksiya (tema, səs, lövhə, effekt) — ümumi API ───
  owns(kind, id) {
    return this.m.owns(kind, id);
  }
  selected(kind) {
    return this.m.selected(kind);
  }
  ownedCount(kind) {
    return this.m.ownedCount(kind);
  }
  priceOf(kind, id) {
    const it = COSMETICS[kind] && COSMETICS[kind].list.find((x) => x.id === id);
    return it ? it.price : null;
  }
  buy(kind, id) {
    const price = this.priceOf(kind, id);
    if (price === null) return false;
    if (this.owns(kind, id)) return true;
    if (!this.m.spend(price)) return false;
    this.m.unlock(kind, id);
    this._touch('coins');
    return true;
  }
  select(kind, id) {
    if (!this.owns(kind, id)) return;
    this.m.setLww(COSMETICS[kind].lw, id);
    this._touch(kind);
  }
  get board() {
    return this.m.selected('board');
  }
  get effect() {
    return this.m.selected('effect');
  }

  // ─── Səs paketləri ───
  get sound() {
    return this.m.sound;
  }
  ownsSound(id) {
    return this.m.ownsSound(id);
  }
  soundCount() {
    return this.m.soundCount();
  }
  buySound(id) {
    const pk = SOUND_PACKS.find((p) => p.id === id);
    if (!pk || this.ownsSound(id)) return true;
    if (!this.m.spend(pk.price)) return false;
    this.m.unlockSound(id);
    this._touch('coins');
    return true;
  }
  setSound(id) {
    if (!this.ownsSound(id)) return;
    this.m.setLww('sound', id);
    this._touch('sound');
  }

  // ─── Gündəlik hədiyyə (mükafatı rewards.js tətbiq edir) ───
  dailyStatus() {
    return this.m.dailyStatus();
  }
  claimDaily() {
    const r = this.m.markDailyClaimed();
    if (r) this._touch();
    return r;
  }

  // ─── Pulsuz dirçəliş (gündə 1) ───
  freeReviveAvailable() {
    return this.m.freeReviveAvailable();
  }
  useFreeRevive() {
    this.m.useFreeRevive();
    this._touch();
  }

  // ─── Tapşırıqlar ───
  ensureMissions() {
    if (this.m.ensureMissions()) this._touch();
  }
  missions() {
    this.ensureMissions();
    return this.m.missions();
  }
  // Oyun hadisəsi həm gündəlik, həm də həftəlik tapşırıqlara düşür
  missionEvent(type, value, mode = 'add') {
    this.ensureMissions();
    this.ensureWeekly();
    const done = this.m.missionEvent(type, value, mode);
    const wdone = this.m.weeklyEvent(type, value, mode);
    if (!done.length && !wdone.length && !this.m.s.meta.dirty) return;
    this.save();
    this.emit('changed');
    done.forEach((m) => this.emit('mission', m));
    wdone.forEach((m) => this.emit('weekly', m));
  }
  claimMission(i) {
    const r = this.m.markMissionClaimed(i);
    if (r) {
      this._touch();
      this.missionEvent('dmiss', 1);
    }
    return r;
  }

  // ─── Həftəlik tapşırıqlar ───
  ensureWeekly() {
    if (this.m.ensureWeekly()) this._touch();
  }
  weekly() {
    this.ensureWeekly();
    return this.m.weekly();
  }
  claimWeekly(i) {
    const r = this.m.markWeeklyClaimed(i);
    if (r) this._touch();
    return r;
  }
  weeklyChestReady() {
    return this.m.weeklyChestReady();
  }
  openWeeklyChest() {
    const r = this.m.openWeeklyChest();
    if (r) this._touch();
    return r;
  }
  weeklyReady() {
    this.ensureWeekly();
    return this.m.weeklyReady();
  }
  missionsReady() {
    this.ensureMissions();
    return this.m.missionsReady();
  }

  // ─── Statistika ───
  get stats() {
    return this.m.stats();
  }
  stat(k, v, mode = 'add') {
    this.m.stat(k, v, mode);
    this.save();
    this.emit('changed');
    if (k === 'games') this.emit('games');
  }
  // "Geri al": gedişdən əvvəlki göstəricilər (profile-model.js → moveMark / undoMove)
  moveMark() {
    this.ensureMissions();
    this.ensureWeekly();
    return this.m.moveMark();
  }
  undoMove(mark) {
    if (!this.m.undoMove(mark)) return;
    this.save();
    this.emit('changed');
  }

  // ─── Gündəlik çağırış ───
  dailyBest(key) {
    return this.m.dailyBest(key);
  }
  setDailyBest(key, score) {
    if (!this.m.setDailyBest(key, score)) return false;
    this._touch();
    return true;
  }
  dailyPlayed(key) {
    return this.m.dailyPlayed(key);
  }
  markDailyPlayed(key) {
    const first = this.m.markDailyPlayed(key);
    if (first) this._touch();
    return first;
  }
  dailyDays() {
    return this.m.dailyDays();
  }
  dailyAttempted(key) {
    return this.m.dailyAttempted(key);
  }
  markDailyAttempt(key) {
    if (this.m.markDailyAttempt(key)) this._touch();
  }
  // Gündəlik çağırış seriyası
  dailyStreak(today = dailyKey()) {
    return this.m.dailyStreak(today);
  }
  freezes() {
    return this.m.freezes();
  }
  dayFrozen(key) {
    return this.m.dayFrozen(key);
  }
  addFreeze(n = 1) {
    const k = this.m.addFreeze(n);
    if (k) this._touch();
    return k;
  }
  applyStreakFreeze(today = dailyKey()) {
    const r = this.m.applyStreakFreeze(today);
    if (r) this._touch();
    return r;
  }
  dailyStreakReward(today = dailyKey()) {
    const r = this.m.dailyStreakReward(today);
    if (r.earned) this._touch();
    return r;
  }

  // ─── Səyahət ───
  advStars(n) {
    return this.m.advStars(n);
  }
  setAdvStars(n, stars) {
    const prev = this.m.setAdvStars(n, stars);
    if (stars > prev) this._touch('adv');
    return prev;
  }
  advTotalStars() {
    return this.m.advTotalStars();
  }
  advMaxLevel() {
    return this.m.advMaxLevel();
  }
  // Növbəti oynanılacaq səviyyə
  advCurrent() {
    return this.m.advMaxLevel() + 1;
  }
  advChestClaimed(k) {
    return this.m.advChestClaimed(k);
  }
  claimAdvChest(k) {
    const ok = this.m.claimAdvChest(k);
    if (ok) this._touch('adv');
    return ok;
  }
  advWorldClaimed(w) {
    return this.m.advWorldClaimed(w);
  }
  claimAdvWorld(w) {
    const ok = this.m.claimAdvWorld(w);
    if (ok) this._touch('adv');
    return ok;
  }

  // ─── Uğurlar (achievements.js idarə edir) ───
  achUnlocked(id) {
    return this.m.achUnlocked(id);
  }
  achClaimed(id) {
    return this.m.achClaimed(id);
  }
  unlockAch(id) {
    const ok = this.m.unlockAch(id);
    if (ok) this._touch();
    return ok;
  }
  claimAch(id) {
    const ok = this.m.claimAch(id);
    if (ok) this._touch();
    return ok;
  }

  recentGames() {
    return this.m.recentGames();
  }
  recordGame(g) {
    this.m.recordGame(g);
    this.save();
    this.emit('changed');
  }

  // ─── Dəvət ───
  get inviteGiftTaken() {
    return this.m.inviteGiftTaken;
  }
  takeInviteGift() {
    const ok = this.m.takeInviteGift();
    if (ok) this._touch();
    return ok;
  }
  invitedCount() {
    return this.m.invitedCount();
  }
  invited(uid) {
    return this.m.invited(uid);
  }
  addInvited(uid) {
    const ok = this.m.addInvited(uid);
    if (ok) this._touch();
    return ok;
  }

  get tutorialDone() {
    return this.m.tutorialDone;
  }
  setTutorialDone() {
    this.m.setTutorialDone();
    this._touch();
  }

  // ─── Bulud sinxronu üçün API (services/cloud-sync.js) ───
  exportReplica() {
    const s = this.m.s;
    return { rid: s.rid, epoch: s.epoch, data: JSON.parse(JSON.stringify(s.me)) };
  }

  // writtenT: yazılan replikanın vaxt möhürü — yazma zamanı dəyişiklik olubsa "dirty" qalır
  markSynced(writtenT) {
    const meta = this.m.s.meta;
    meta.lastSync = Date.now();
    meta.dirty = writtenT !== undefined && this.m.s.me.t !== writtenT;
    meta.needsOverwrite = false;
    this.save();
    this.emit('synced');
  }

  // Buluddakı vəziyyəti tətbiq et. Bulud yeni epoxadadırsa — yerli replika atılır.
  applyCloud(cloud) {
    const s = this.m.s;
    if (cloud.epoch > s.epoch) {
      // Başqa cihaz hesabı sıfırlayıb/əvəz edib: onun qərarı qəbul edilir, gözləyən
      // yerli sıfırlama (needsOverwrite) ləğv olunur ki, digər cihazların məlumatı silinməsin
      const next = { ...s, epoch: cloud.epoch, rid: newReplicaId(), me: emptyReplica(cloud.epoch), others: {} };
      next.meta = { ...s.meta, dirty: false, needsOverwrite: false };
      next.me.tu = s.me.tu;
      this.m = new ProfileModel(next);
      this.m.setOthers(cloud.replicas);
    } else if (cloud.epoch === s.epoch) {
      this.m.setOthers(cloud.replicas);
    } else {
      return; // köhnə bulud — növbəti yazma onu düzəldəcək
    }
    this.m.ensureMissions();
    this.m.ensureWeekly();
    this.save();
    for (const t of ['coins', 'boosters', 'theme', 'sound', 'board', 'effect', 'profile', 'cloud']) this.emit(t);
  }

  /**
   * Hesaba qoşulma.
   * mode: 'upload'  — bulud boşdur, bu cihazın irəliləyişi hesaba köçür
   *       'same'    — eyni hesab (yenidən giriş)
   *       'account' — buluddakı irəliləyiş saxlanılır, cihazdakı atılır
   *       'device'  — cihazdakı saxlanılır, buluddakı əvəz olunur (yeni epoxa)
   *       'merge'   — ikisi birləşdirilir (cihaz replikası hesaba əlavə olunur)
   */
  attachAccount(account, mode, cloud = { epoch: 0, replicas: {} }) {
    const s = this.m.s;
    const base = { ...s, owner: account.uid, account, meta: { ...s.meta, dirty: true } };
    let next;
    if (mode === 'account') {
      next = { ...base, epoch: cloud.epoch, rid: newReplicaId(), me: emptyReplica(cloud.epoch), others: {} };
      next.me.tu = s.me.tu;
    } else if (mode === 'device') {
      const me = sanitizeReplica(s.me);
      me.ep = cloud.epoch + 1;
      next = { ...base, epoch: cloud.epoch + 1, rid: newReplicaId(), me, others: {} };
      next.meta.needsOverwrite = true;
    } else if (mode === 'merge') {
      const me = sanitizeReplica(s.me);
      me.ep = cloud.epoch;
      next = { ...base, epoch: cloud.epoch, rid: newReplicaId(), me, others: {} };
    } else if (mode === 'upload') {
      const me = sanitizeReplica(s.me);
      me.ep = cloud.epoch;
      next = { ...base, epoch: cloud.epoch, me, others: {} };
    } else {
      next = { ...base };
    }
    this.m = new ProfileModel(next);
    this.m.setOthers(cloud.replicas || {});
    this.m.changed();
    this.m.ensureMissions();
    this.m.ensureWeekly();
    this.save(true);
    for (const t of ['coins', 'boosters', 'theme', 'sound', 'board', 'effect', 'profile', 'account', 'changed']) this.emit(t);
  }

  updateAccount(account) {
    this.m.s.account = { ...this.m.s.account, ...account };
    this.save();
    this.emit('account');
  }

  // Hesabdan çıxış / hesab silindi → yeni boş qonaq profili (ayarlar saxlanılır)
  detachAccount() {
    const s = this.m.s;
    const next = freshState(s.settings);
    next.meta.promptShown = true;
    this._replace(next);
  }

  // Bu cihazın qonaq irəliləyişi əhəmiyyətlidirmi?
  localSummary() {
    return this.m.view();
  }
}

export const progress = new Progress();
export { todayKey, weekKey };
