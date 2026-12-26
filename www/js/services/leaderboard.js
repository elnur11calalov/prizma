// ─────────────────────────────────────────────────────────────
//  Liderbord və dostlar (Firestore)
//
//  leaderboards/{board}/entries/{uid}   board: "all" | "m-YYYY-MM" (UTC)
//  profiles/{uid}   — açıq profil: ad, avatar, səviyyə, rekord, dost kodu
//  codes/{CODE}     — dost kodu → uid
//  friends/{uid}    — izlədiyin dostların siyahısı (yalnız özün görürsən)
//  referrals/{uid}  — kimin dəvəti ilə gəlmisən (services/invites.js)
//
//  Oxumaq: liderbordu hamı (qonaq da) görür. Yazmaq: yalnız Google hesabı.
//  Yazma fonda gedir; internet yoxdursa növbədə qalır və sonra göndərilir.
// ─────────────────────────────────────────────────────────────
import { loadFirebase } from './firebase.js';
import { auth } from './auth.js';
import { progress } from '../progress.js';
import { storage } from '../storage.js';
import { monthBoard, dayBoard, boardWritable, buildEntry, entryPlausible, makeFriendCode, normalizeCode, CODE_RE, MAX_FRIENDS, safePhoto, sortRows, chunk } from '../social.js';
import { standingFrom } from '../share.js';

const CACHE_KEY = 'kuboland.lb.cache';
const BEST_KEY = 'kuboland.lb.best';
const PENDING_KEY = 'kuboland.lb.pending';
const TOP_N = 50;

export class SocialError extends Error {
  constructor(kind, cause) {
    super(kind);
    this.kind = kind; // 'auth' | 'network' | 'invalid' | 'notfound' | 'self' | 'exists' | 'limit' | 'failed'
    this.cause = cause;
  }
}

function errKind(e) {
  const c = String((e && e.code) || '');
  if (/unavailable|deadline|network/.test(c) || /fetch|network|offline/i.test(String(e && e.message))) return 'network';
  if (/permission-denied|unauthenticated/.test(c)) return 'auth';
  return 'failed';
}

class Leaderboard {
  constructor() {
    this._profileT = 0;
    this._myCode = null;
  }

  // Yazmaq üçün: real hesab, aktiv sessiya
  get canWrite() {
    return !progress.isGuest && !!auth.user && auth.user.uid === progress.owner;
  }
  get uid() {
    return this.canWrite ? progress.owner : null;
  }

  boards() {
    return { month: monthBoard(), all: 'all' };
  }

  // ─── Oxu ───
  _cache() {
    return storage.get(CACHE_KEY, {}) || {};
  }
  cached(board) {
    return this._cache()[board] || null;
  }
  _saveCache(board, data) {
    const c = this._cache();
    c[board] = { ...data, t: Date.now() };
    storage.set(CACHE_KEY, c);
  }

  async top(board) {
    try {
      const { fb, db } = await loadFirebase();
      const q = fb.query(fb.collection(db, 'leaderboards', board, 'entries'), fb.orderBy('score', 'desc'), fb.limit(TOP_N));
      const snap = await fb.getDocs(q);
      const rows = snap.docs.map((d) => rowFrom(d.id, d.data()));
      let me = null;
      if (this.uid) {
        const mine = rows.findIndex((r) => r.uid === this.uid);
        if (mine >= 0) me = { rank: mine + 1, row: rows[mine] };
        else {
          const md = await fb.getDoc(fb.doc(db, 'leaderboards', board, 'entries', this.uid));
          if (md.exists()) {
            const row = rowFrom(md.id, md.data());
            const above = await fb.getCount(fb.query(fb.collection(db, 'leaderboards', board, 'entries'), fb.where('score', '>', row.score)));
            me = { rank: above.data().count + 1, row };
          }
        }
        if (me) this._rememberBest(board, me.row.score);
      }
      const data = { rows, me };
      this._saveCache(board, data);
      return { ...data, offline: false };
    } catch (e) {
      const c = this.cached(board);
      if (c) return { ...c, offline: true };
      throw new SocialError(errKind(e), e);
    }
  }

  // Gündəlik çağırışda bu gün neçənci yerdəsən (qonaq da görür — liderbordu hamı oxuya bilər).
  // 2 sayma sorğusu (getCount — 1000 qeydə 1 oxuma) + daxil olubsa öz qeydin.
  async dailyStanding(key, score) {
    const { fb, db } = await loadFirebase();
    const col = fb.collection(db, 'leaderboards', dayBoard(key), 'entries');
    let inBoard = false;
    if (this.uid) {
      try {
        const md = await fb.getDoc(fb.doc(col, this.uid));
        inBoard = md.exists();
      } catch {
        /* özümüz cədvəldə yoxuq kimi sayırıq */
      }
    }
    const [all, above] = await Promise.all([fb.getCount(col), fb.getCount(fb.query(col, fb.where('score', '>', score)))]);
    return standingFrom(all.data().count, above.data().count, inBoard);
  }

  // ─── Yaz ───
  _bestMap() {
    const all = storage.get(BEST_KEY, {}) || {};
    return all[progress.owner] || {};
  }
  _rememberBest(board, score) {
    const all = storage.get(BEST_KEY, {}) || {};
    const m = all[progress.owner] || {};
    if (!(m[board] >= score)) {
      m[board] = score;
      all[progress.owner] = m;
      storage.set(BEST_KEY, all);
    }
  }

  _profileData() {
    const acc = progress.account || {};
    return { name: progress.name || 'Oyunçu', avatar: progress.avatar || 'a0', photo: acc.photo || '' };
  }

  // Oyun bitəndə çağırılır (game.js) — oyunu gözlətmir.
  // dailyKey verilibsə — yalnız həmin günün gündəlik liderborduna yazılır.
  async submitGame(game, dailyKey = null) {
    if (!this.canWrite) return;
    const entry = buildEntry(game, this._profileData());
    if (!entryPlausible(entry)) return;
    const pending = storage.get(PENDING_KEY, {}) || {};
    const mine = pending[progress.owner] || {};
    for (const board of dailyKey ? [dayBoard(dailyKey)] : ['all', monthBoard()]) {
      if (!mine[board] || mine[board].score < entry.score) mine[board] = entry;
    }
    pending[progress.owner] = mine;
    storage.set(PENDING_KEY, pending);
    await this.flushPending();
  }

  // Növbədəki nəticələri göndər (internet qayıdanda, tətbiq açılanda)
  async flushPending() {
    if (!this.canWrite || this._flushing) return;
    const pending = storage.get(PENDING_KEY, {}) || {};
    const mine = pending[progress.owner];
    if (!mine || !Object.keys(mine).length) return;
    this._flushing = true;
    try {
      const { fb, db } = await loadFirebase();
      const best = this._bestMap();
      let wroteMonth = null;
      for (const board of Object.keys(mine)) {
        const entry = mine[board];
        // Köhnə ayın / günün növbədə qalmış nəticəsi artıq yazıla bilməz
        if (!boardWritable(board)) {
          delete mine[board];
          continue;
        }
        const ref = fb.doc(db, 'leaderboards', board, 'entries', progress.owner);
        let known = best[board];
        if (known === undefined) {
          const snap = await fb.getDoc(ref);
          known = snap.exists() ? snap.data().score || 0 : 0;
          this._rememberBest(board, known);
        }
        if (entry.score > known) {
          try {
            await fb.setDoc(ref, { ...entry, at: fb.serverTimestamp() });
            this._rememberBest(board, entry.score);
            if (board !== 'all') wroteMonth = board;
          } catch (e) {
            if (errKind(e) === 'network') throw e;
            // 15 saniyə qaydası və ya köhnə məlumat — mövcud dəyəri yenilə, sonra yenidən cəhd
            const snap = await fb.getDoc(ref).catch(() => null);
            if (snap && snap.exists()) {
              this._rememberBest(board, snap.data().score || 0);
              // Gündəlik liderbordda nəticə bir dəfə yazılır (gündə 1 cəhd) — növbədə saxlamağa dəyməz
              if ((snap.data().score || 0) >= entry.score || board.startsWith('d-')) delete mine[board];
            }
            continue;
          }
        }
        delete mine[board];
      }
      pending[progress.owner] = mine;
      storage.set(PENDING_KEY, pending);
      this.syncProfile(wroteMonth);
    } catch (e) {
      // internet yoxdur — növbədə qalır
    } finally {
      this._flushing = false;
    }
  }

  // ─── Açıq profil ───
  scheduleProfile() {
    if (!this.canWrite) return;
    clearTimeout(this._profileT);
    this._profileT = setTimeout(() => this.syncProfile(), 3000);
  }

  async syncProfile(addBoard = null) {
    if (!this.canWrite) return;
    try {
      const { fb, db } = await loadFirebase();
      const uid = progress.owner;
      const ref = fb.doc(db, 'profiles', uid);
      const snap = await fb.getDoc(ref);
      const cur = snap.exists() ? snap.data() : {};
      const p = this._profileData();
      const boards = Array.isArray(cur.boards) ? cur.boards.slice() : [];
      if (addBoard && !boards.includes(addBoard)) boards.push(addBoard);
      const data = {
        name: p.name,
        avatar: p.avatar,
        level: Math.max(1, Math.floor(progress.level)),
        best: Math.floor(progress.best),
        boards: boards.slice(-1200),
        updatedAt: fb.serverTimestamp(),
      };
      const photo = p.avatar === 'g' ? safePhoto(p.photo) : '';
      if (photo) data.photo = photo;
      if (cur.code) data.code = cur.code;
      await fb.setDoc(ref, data);
      if (cur.code) this._myCode = cur.code;
      // Ad / avatar dəyişibsə — liderbord qeydlərini də yenilə (xal toxunulmur)
      if (snap.exists() && (cur.name !== data.name || cur.avatar !== data.avatar || (cur.photo || '') !== (data.photo || ''))) {
        for (const board of ['all', monthBoard()]) {
          const eref = fb.doc(db, 'leaderboards', board, 'entries', uid);
          const es = await fb.getDoc(eref);
          if (!es.exists()) continue;
          const upd = { name: data.name, avatar: data.avatar, at: fb.serverTimestamp() };
          upd.photo = data.photo || fb.deleteField();
          await fb.updateDoc(eref, upd).catch(() => {});
        }
      }
    } catch {
      /* fonda — növbəti dəfə */
    }
  }

  // ─── Dost kodu ───
  async myCode() {
    if (!this.canWrite) throw new SocialError('auth');
    if (this._myCode) return this._myCode;
    const { fb, db } = await loadFirebase();
    const uid = progress.owner;
    try {
      const snap = await fb.getDoc(fb.doc(db, 'profiles', uid));
      if (snap.exists() && snap.data().code) return (this._myCode = snap.data().code);
      if (!snap.exists()) await this.syncProfile();
      for (let attempt = 0; attempt < 6; attempt++) {
        const code = makeFriendCode();
        const batch = fb.writeBatch(db);
        batch.set(fb.doc(db, 'codes', code), { uid });
        batch.update(fb.doc(db, 'profiles', uid), { code, updatedAt: fb.serverTimestamp() });
        try {
          await batch.commit();
          return (this._myCode = code);
        } catch (e) {
          if (errKind(e) === 'network') throw e;
          // kod artıq mövcuddur (toqquşma) — yenisini yoxla
        }
      }
      throw new SocialError('failed');
    } catch (e) {
      throw e instanceof SocialError ? e : new SocialError(errKind(e), e);
    }
  }

  async _friendsDoc() {
    const { fb, db } = await loadFirebase();
    const snap = await fb.getDoc(fb.doc(db, 'friends', progress.owner));
    const uids = snap.exists() && Array.isArray(snap.data().uids) ? snap.data().uids.filter((x) => typeof x === 'string') : [];
    return { fb, db, uids };
  }

  async addFriend(input) {
    if (!this.canWrite) throw new SocialError('auth');
    const code = normalizeCode(input);
    if (!CODE_RE.test(code)) throw new SocialError('invalid');
    try {
      const { fb, db, uids } = await this._friendsDoc();
      const cs = await fb.getDoc(fb.doc(db, 'codes', code));
      if (!cs.exists()) throw new SocialError('notfound');
      const fuid = cs.data().uid;
      if (fuid === progress.owner) throw new SocialError('self');
      if (uids.includes(fuid)) throw new SocialError('exists');
      if (uids.length >= MAX_FRIENDS) throw new SocialError('limit');
      await fb.setDoc(fb.doc(db, 'friends', progress.owner), { uids: [...uids, fuid], updatedAt: fb.serverTimestamp() });
      const ps = await fb.getDoc(fb.doc(db, 'profiles', fuid)).catch(() => null);
      return ps && ps.exists() ? ps.data().name : code;
    } catch (e) {
      throw e instanceof SocialError ? e : new SocialError(errKind(e), e);
    }
  }

  // Dəvət: qoşulan dostları siyahıya birbaşa əlavə et (kod lazım deyil). Qaytarır: əlavə olunanların sayı
  async addFriendUids(list) {
    if (!this.canWrite || !list.length) return 0;
    const { fb, db, uids } = await this._friendsDoc();
    const add = list.filter((u, i) => u !== progress.owner && !uids.includes(u) && list.indexOf(u) === i).slice(0, Math.max(0, MAX_FRIENDS - uids.length));
    if (!add.length) return 0;
    await fb.setDoc(fb.doc(db, 'friends', progress.owner), { uids: [...uids, ...add], updatedAt: fb.serverTimestamp() });
    return add.length;
  }

  async removeFriend(fuid) {
    if (!this.canWrite) throw new SocialError('auth');
    try {
      const { fb, db, uids } = await this._friendsDoc();
      await fb.setDoc(fb.doc(db, 'friends', progress.owner), { uids: uids.filter((u) => u !== fuid), updatedAt: fb.serverTimestamp() });
    } catch (e) {
      throw new SocialError(errKind(e), e);
    }
  }

  // Dostlar liderbordu: hər zamanın rekordları (özün də daxil)
  async friendsBoard() {
    if (!this.canWrite) throw new SocialError('auth');
    const key = 'friends:' + progress.owner;
    try {
      const { fb, db, uids } = await this._friendsDoc();
      const all = [progress.owner, ...uids];
      const profiles = new Map();
      const entries = new Map();
      for (const part of chunk(all, 30)) {
        const [ps, es] = await Promise.all([
          fb.getDocs(fb.query(fb.collection(db, 'profiles'), fb.where(fb.documentId(), 'in', part))),
          fb.getDocs(fb.query(fb.collection(db, 'leaderboards', 'all', 'entries'), fb.where(fb.documentId(), 'in', part))),
        ]);
        ps.docs.forEach((d) => profiles.set(d.id, d.data()));
        es.docs.forEach((d) => entries.set(d.id, d.data()));
      }
      const rows = sortRows(
        all
          // silinmiş hesablar (nə profil, nə nəticə) göstərilmir
          .filter((uid) => uid === progress.owner || profiles.has(uid) || entries.has(uid))
          .map((uid) => {
          const p = profiles.get(uid) || {};
          const e = entries.get(uid) || {};
          return rowFrom(uid, { ...e, name: p.name || e.name || '?', avatar: p.avatar || e.avatar || 'a0', photo: p.photo || e.photo || '', score: e.score || 0, level: p.level || 1 });
        })
      );
      const data = { rows, friends: uids.length };
      this._saveCache(key, data);
      return { ...data, offline: false };
    } catch (e) {
      const c = this.cached(key);
      if (c) return { ...c, offline: true };
      throw new SocialError(errKind(e), e);
    }
  }

  // ─── Hesabın silinməsi: bütün açıq izləri təmizlə ───
  async deleteAll(uid) {
    const { fb, db } = await loadFirebase();
    let boards = ['all', monthBoard()];
    let code = null;
    try {
      const ps = await fb.getDoc(fb.doc(db, 'profiles', uid));
      if (ps.exists()) {
        boards = Array.from(new Set([...boards, ...(ps.data().boards || [])]));
        code = ps.data().code || null;
      }
    } catch {
      /* profil yoxdur */
    }
    const refs = boards.map((b) => fb.doc(db, 'leaderboards', b, 'entries', uid));
    if (code) refs.push(fb.doc(db, 'codes', code));
    refs.push(fb.doc(db, 'friends', uid));
    refs.push(fb.doc(db, 'profiles', uid));
    for (const part of chunk(refs, 400)) {
      const batch = fb.writeBatch(db);
      part.forEach((r) => batch.delete(r));
      await batch.commit();
    }
    // Dəvət qeydi ayrıca: Firestore qaydaları hələ yenilənməyibsə hesabın silinməsini dayandırmasın
    try {
      await fb.deleteDoc(fb.doc(db, 'referrals', uid));
    } catch {
      /* qeyd yoxdur və ya icazə yoxdur */
    }
    const best = storage.get(BEST_KEY, {}) || {};
    delete best[uid];
    storage.set(BEST_KEY, best);
    const pend = storage.get(PENDING_KEY, {}) || {};
    delete pend[uid];
    storage.set(PENDING_KEY, pend);
    this._myCode = null;
  }

  reset() {
    this._myCode = null;
  }
}

function rowFrom(uid, d) {
  return {
    uid,
    name: String(d.name || '?').slice(0, 16),
    avatar: String(d.avatar || 'a0').slice(0, 8),
    photo: safePhoto(d.photo),
    score: Number.isFinite(d.score) ? d.score : 0,
    moves: Number.isFinite(d.moves) ? d.moves : 0,
    lines: Number.isFinite(d.lines) ? d.lines : 0,
    level: Number.isFinite(d.level) ? d.level : 0,
  };
}

export const leaderboard = new Leaderboard();
