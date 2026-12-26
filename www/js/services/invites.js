// ─────────────────────────────────────────────────────────────
//  Dostunu dəvət et
//
//  Dəvət olunan:  ?friend=KOD linki → bu cihazda yadda saxlanır (kuboland.invite.v1)
//                 → INVITE_GAMES oyun → INVITE_GIFT hədiyyə (Google hesabı lazım deyil)
//                 → Google ilə daxil olanda referrals/{öz uid} = { by, code, at } yazılır
//                   və dəvət edən dostlar siyahısına əlavə olunur
//  Dəvət edən:    referrals (by == öz uid) sorğusu → hər yeni qoşulan üçün INVITE_REWARD,
//                 qoşulan dostlar siyahısına əlavə olunur. Alınanlar sinxron modeldə (ir)
// ─────────────────────────────────────────────────────────────
import { loadFirebase } from './firebase.js';
import { progress } from '../progress.js';
import { storage } from '../storage.js';
import { leaderboard } from './leaderboard.js';
import { cloud } from './cloud-sync.js';
import { rewards } from './rewards.js';
import { analytics } from './analytics.js';
import { INVITE_GIFT, INVITE_REWARD, INVITE_MAX } from '../config.js';
import { INVITE_KEY, inviteEligible, gamesLeft, newReferrals } from '../invite.js';
import { chunk } from '../social.js';

// Dəvət edənin yoxlaması: ən çox bu qədər tez-tez (Dostlar sekməsi açılanda dərhal)
const CHECK_EVERY = 10 * 60 * 1000;
// Dəvət olunan: uğursuz göndərişdən sonra təkrar cəhd
const RETRY_AFTER = 5 * 60 * 1000;

class Invites {
  constructor() {
    this._claiming = null;
    this._linking = null;
    this._lastClaim = 0;
    this._linkFail = 0;
  }

  // Bu cihazda linklə gələn dəvət: { code, name, at, gifted, sent }
  get local() {
    const v = storage.get(INVITE_KEY, null);
    return v && typeof v === 'object' && typeof v.code === 'string' ? v : null;
  }
  _patch(p) {
    const v = this.local;
    if (v) storage.set(INVITE_KEY, { ...v, ...p });
  }

  /**
   * ?friend=KOD linki açılanda.
   * @returns {'new'|'old'} new — yeni oyunçu (hədiyyə yolu), old — artıq oynayıb (adi dost əlavəsi)
   */
  accept(inv) {
    const cur = this.local;
    if (cur) {
      // ilk dəvət qalır; eyni link təkrar açılıbsa — irəliləyiş göstərilir
      if (cur.code !== inv.code || cur.gifted) return 'old';
      if (inv.name && !cur.name) this._patch({ name: inv.name });
      return 'new';
    }
    if (!inviteEligible({ games: progress.stats.games, giftTaken: progress.inviteGiftTaken, local: null })) return 'old';
    storage.set(INVITE_KEY, { code: inv.code, name: inv.name || '', at: Date.now(), gifted: false, sent: false });
    return 'new';
  }

  // Hədiyyəyə qalan oyun sayı (null — aktiv dəvət yoxdur)
  get left() {
    const v = this.local;
    if (!v || v.gifted || progress.inviteGiftTaken) return null;
    return gamesLeft(progress.stats.games);
  }

  // Hər oyun sayılanda. Qaytarır: { gift, name, needSignIn } | { left, name } | null
  onGame() {
    const v = this.local;
    if (!v || v.gifted) return null;
    const left = gamesLeft(progress.stats.games);
    if (left > 0 && !progress.inviteGiftTaken) return { left, name: v.name };
    this._patch({ gifted: true });
    // hesab üzrə artıq alınıb (başqa cihazda) — təkrar verilmir
    if (!progress.takeInviteGift()) return null;
    rewards.grant('invite_gift', { coins: INVITE_GIFT });
    analytics.track('invite_gift', { value: INVITE_GIFT });
    this.link();
    return { gift: INVITE_GIFT, name: v.name, needSignIn: !leaderboard.canWrite };
  }

  // Dəvət olunan: dəvət edənə xəbər ver. Qaytarır: dəvət edənin adı (dost olundunuz) və ya null
  link() {
    if (!this._linking) this._linking = this._link().finally(() => (this._linking = null));
    return this._linking;
  }

  async _link() {
    const v = this.local;
    if (!v || v.sent || !(v.gifted || progress.inviteGiftTaken) || !leaderboard.canWrite) return null;
    // uğursuz cəhddən sonra bir az gözlə (hər sinxronda təkrar sorğu getməsin)
    if (Date.now() - this._linkFail < RETRY_AFTER) return null;
    const uid = progress.owner;
    try {
      const { fb, db } = await loadFirebase();
      const ref = fb.doc(db, 'referrals', uid);
      if ((await fb.getDoc(ref)).exists()) {
        this._patch({ sent: true });
        return null;
      }
      const cs = await fb.getDoc(fb.doc(db, 'codes', v.code));
      const by = cs.exists() ? cs.data().uid : null;
      // kod silinib və ya öz kodundur — dəvət bağlanır
      if (!by || by === uid) {
        this._patch({ sent: true });
        return null;
      }
      await fb.setDoc(ref, { by, code: v.code, at: fb.serverTimestamp() });
      this._patch({ sent: true });
      analytics.track('invite_link');
      let name = v.name || '';
      try {
        name = (await leaderboard.addFriend(v.code)) || name;
        progress.stat('friends', 1);
      } catch {
        /* artıq dostdur və ya siyahı doludur */
      }
      return name;
    } catch {
      // şəbəkə yoxdur və ya qaydalar hələ dərc olunmayıb — bir azdan yenidən
      this._linkFail = Date.now();
      return null;
    }
  }

  // Dəvət edən: yeni qoşulanlar üçün mükafat. Qaytarır: { n, coins, names } və ya null
  claim(force = false) {
    if (!leaderboard.canWrite) return Promise.resolve(null);
    if (this._claiming) return this._claiming;
    if (!force && Date.now() - this._lastClaim < CHECK_EVERY) return Promise.resolve(null);
    this._lastClaim = Date.now();
    this._claiming = this._claim().finally(() => (this._claiming = null));
    return this._claiming;
  }

  async _claim() {
    if (progress.invitedCount() >= INVITE_MAX) return null;
    const uid = progress.owner;
    try {
      const { fb, db } = await loadFirebase();
      const snap = await fb.getDocs(fb.query(fb.collection(db, 'referrals'), fb.where('by', '==', uid), fb.limit(60)));
      // sorğu gedərkən hesab dəyişibsə — heç nə vermə
      if (!leaderboard.canWrite || progress.owner !== uid) return null;
      const ids = snap.docs.map((d) => d.id);
      const pick = () => newReferrals(ids, (id) => progress.invited(id), progress.invitedCount());
      if (!pick().length) return null;
      // Başqa cihaz bu dəvətlər üçün mükafatı artıq almış ola bilər — əvvəlcə buluddakı son vəziyyət
      if (!(await cloud.pull())) return null;
      if (!leaderboard.canWrite || progress.owner !== uid) return null;
      const added = pick().filter((id) => progress.addInvited(id));
      if (!added.length) return null;
      const coins = INVITE_REWARD * added.length;
      rewards.grant('invite', { coins });
      analytics.track('invite_reward', { value: added.length });
      // adlar və dostlar siyahısı — uğursuz olsa da mükafat artıq verilib
      let names = [];
      try {
        const map = new Map();
        for (const part of chunk(added, 30)) {
          const ps = await fb.getDocs(fb.query(fb.collection(db, 'profiles'), fb.where(fb.documentId(), 'in', part)));
          ps.docs.forEach((d) => map.set(d.id, d.data().name));
        }
        names = added.map((id) => map.get(id)).filter((n) => typeof n === 'string' && n);
      } catch {
        /* adsız göstərilir */
      }
      try {
        const n = await leaderboard.addFriendUids(added);
        if (n) progress.stat('friends', n);
      } catch {
        /* növbəti dəfə əl ilə */
      }
      return { n: added.length, coins, names };
    } catch {
      return null;
    }
  }

  // Hesab dəyişəndə (çıxış / başqa hesab)
  reset() {
    this._lastClaim = 0;
    this._linkFail = 0;
  }
}

export const invites = new Invites();
