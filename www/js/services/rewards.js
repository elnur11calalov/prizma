// ─────────────────────────────────────────────────────────────
//  Mükafat / gəlir xidməti
//
//  Oyundakı BÜTÜN kristal və gücləndirici qazancı/xərci buradan keçir.
//  Məqsəd: gələcəkdə reklam (AdMob mükafatlı video) və tətbiqdaxili alış
//  əlavə ediləndə oyun koduna toxunmadan bu qatı genişləndirmək.
//
//  GƏLƏCƏK QOŞULMA YERLƏRİ (hook):
//   • ads.show(PLACEMENT.REVIVE)          — oyun sonu: "Reklama bax → davam et"
//   • ads.show(PLACEMENT.GAMEOVER_DOUBLE) — oyun sonu kristallarını 2x et
//   • ads.show(PLACEMENT.DAILY_DOUBLE)    — gündəlik hədiyyəni 2x et
//   • ads.show(PLACEMENT.FREE_BOOSTER)    — gücləndirici bitəndə pulsuz 1 ədəd
//   • store.purchase(PRODUCT.*)           — kristal paketləri, reklamsız rejim
//  Reklam: mobil tətbiqdə services/ads.js (AdMob) qoşulur; vebdə noAds — düymələr görünmür.
//  Mağaza (tətbiqdaxili alış) hələ QURULMAYIB.
// ─────────────────────────────────────────────────────────────
import { progress } from '../progress.js';
import { BOOSTERS, REVIVE_PRICE, FREEZE_MAX, FREEZE_PRICE } from '../config.js';

export const PLACEMENT = Object.freeze({
  REVIVE: 'revive',
  GAMEOVER_DOUBLE: 'gameover_double',
  DAILY_DOUBLE: 'daily_double',
  FREE_BOOSTER: 'free_booster',
  ADV_RESCUE: 'adv_rescue',
});

export const PRODUCT = Object.freeze({
  GEMS_SMALL: 'gems_small',
  GEMS_LARGE: 'gems_large',
  NO_ADS: 'no_ads',
});

const listeners = new Set();

function emit(evt) {
  for (const fn of listeners) {
    try {
      fn(evt);
    } catch (e) {
      console.error(e);
    }
  }
}

// Reklamsız adapter (veb versiya): reklam düymələri görünmür. Mobil tətbiqdə main.js
// services/ads.js-dəki AdMob adapterini qoşur (eyni interfeys).
const noAds = {
  init: async () => {},
  onChange: () => () => {},
  isAvailable: () => false,
  isLoaded: () => false,
  // Promise<{ rewarded: boolean, reason?: string }>
  show: async () => ({ rewarded: false, reason: 'unavailable' }),
  gameFinished: () => {},
  maybeInterstitial: async () => false,
  privacyRequired: () => false,
  showPrivacyOptions: async () => {},
};

// Tətbiqdaxili alış adapteri (gələcəkdə Google Play Billing / StoreKit)
const noStore = {
  isAvailable: () => false,
  products: () => [],
  // Promise<{ ok: boolean, reason?: string }>
  purchase: async () => ({ ok: false, reason: 'unavailable' }),
  restore: async () => [],
};

export const rewards = {
  ads: noAds,
  store: noStore,

  // Adapterləri dəyişmək üçün (məs. main.js-də native platformada AdMob qoşulanda)
  setAdsAdapter(a) {
    this.ads = a || noAds;
  },
  setStoreAdapter(s) {
    this.store = s || noStore;
  },

  // Hər mükafat hadisəsi (analitika / fırıldaq yoxlaması üçün gələcəkdə istifadə olunacaq)
  onReward(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  /**
   * Mükafat ver.
   * @param {string} source  'daily' | 'mission' | 'gameover' | 'levelup' | 'ad:<placement>' | 'iap:<product>' ...
   * @param {{coins?:number, undo?:number, bomb?:number, refresh?:number}} reward
   */
  grant(source, reward) {
    if (!reward) return;
    if (reward.coins > 0) progress.addCoins(reward.coins);
    for (const id of ['undo', 'bomb', 'refresh']) if (reward[id] > 0) progress.addBooster(id, reward[id]);
    emit({ type: 'grant', source, reward });
  },

  // Kristal xərclə (uğursuz olsa false)
  spend(source, amount) {
    const ok = progress.spend(amount);
    if (ok) emit({ type: 'spend', source, amount });
    return ok;
  },

  // ─── Konkret əməliyyatlar ───
  claimDaily() {
    const r = progress.claimDaily();
    if (r) this.grant('daily', r);
    return r;
  },

  claimMission(i) {
    const coins = progress.claimMission(i);
    if (coins) this.grant('mission', { coins });
    return coins;
  },

  claimWeekly(i) {
    const coins = progress.claimWeekly(i);
    if (coins) this.grant('weekly', { coins });
    return coins;
  },

  // Həftəlik sandıq (bütün həftəlik tapşırıqlar alınandan sonra)
  openWeeklyChest() {
    const r = progress.openWeeklyChest();
    if (r) this.grant('weekly_chest', r);
    return r;
  },

  buySound(id) {
    return progress.buySound(id);
  },

  // Lövhə görünüşü / effekt və s. (kind: 'board' | 'effect' | 'theme' | 'sound')
  buyCosmetic(kind, id) {
    const price = progress.priceOf(kind, id);
    const ok = progress.buy(kind, id);
    if (ok && price) emit({ type: 'spend', source: kind + ':' + id, amount: price });
    return ok;
  },

  gameOver(coins) {
    if (coins > 0) this.grant('gameover', { coins });
  },

  // Seriya qoruyucusu (kristalla)
  buyFreeze() {
    if (progress.freezes() >= FREEZE_MAX) return false;
    if (!this.spend('streak_freeze', FREEZE_PRICE)) return false;
    progress.addFreeze(1);
    return true;
  },

  buyBooster(id) {
    const price = BOOSTERS[id] && BOOSTERS[id].price;
    if (!price || !this.spend('booster:' + id, price)) return false;
    progress.addBooster(id, 1);
    return true;
  },

  buyTheme(id) {
    return progress.buyTheme(id);
  },

  // Reklama baxıb mükafat almaq: reklam tam baxılıbsa onGranted() çağırılır.
  // Promise<{ rewarded, reason }>
  async watchAd(placement, onGranted) {
    const r = await this.ads.show(placement);
    if (r && r.rewarded) {
      emit({ type: 'ad', placement });
      if (onGranted) onGranted();
    }
    return r || { rewarded: false, reason: 'unavailable' };
  },

  revivePrice: REVIVE_PRICE,

  // Dirçəliş: pulsuz (gündə 1) və ya kristalla. Gələcəkdə: reklam alternativi.
  payRevive(free) {
    if (free) {
      progress.useFreeRevive();
      return true;
    }
    return this.spend('revive', REVIVE_PRICE);
  },
};
