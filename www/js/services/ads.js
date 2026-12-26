// ─────────────────────────────────────────────────────────────
//  Reklam (AdMob) — yalnız mobil tətbiqdə (Capacitor). Vebdə reklam yoxdur.
//
//  Qaydalar (AdMob siyasəti + oyunçu rahatlığı):
//   • Mükafatlı reklam HƏMİŞƏ oyunçunun seçimidir (düymə); mükafat yalnız sona qədər baxanda,
//     reklam bağlanandan SONRA verilir.
//   • Tam ekran reklam yalnız oyunlar arasında (oyunçu "Yenidən oyna"/"Ana menyu" basanda),
//     yeni oyunçuya ilk oyunlarda yox, tez-tez yox (ads-config.js).
//   • Avropa (GDPR) üçün Google UMP razılıq pəncərəsi; razılıq yoxdursa reklam istənilmir.
//   • Reklam gedəndə oyunun səsi dayanır.
// ─────────────────────────────────────────────────────────────
import { ADS } from '../ads-config.js';
import '../storage.js'; // köhnə adlı açarlar əvvəlcə köçürülsün

const STORE_KEY = 'kuboland.ads.v1';
const today = () => new Date().toISOString().slice(0, 10);

// ─── Saf qərar funksiyaları (testlənir) ───
// Tam ekran reklam göstərilsinmi? st: { games, sinceLast, lastAt, lastRewardAt }
export function shouldShowInterstitial(st, now, cfg = ADS.interstitial) {
  if (st.games < cfg.graceGames) return false;
  if (st.sinceLast < cfg.everyGames) return false;
  if (st.lastAt && now - st.lastAt < cfg.minGapSec * 1000) return false;
  if (st.lastRewardAt && now - st.lastRewardAt < cfg.afterRewardSec * 1000) return false;
  return true;
}

// Mükafatlı reklamın gündəlik limiti
export function underDailyLimit(st, placement, day = today(), limits = ADS.dailyLimit) {
  const lim = limits[placement];
  if (!lim) return true;
  const used = st.day === day ? (st.counts && st.counts[placement]) || 0 : 0;
  return used < lim;
}

function loadState() {
  try {
    return { games: 0, sinceLast: 0, lastAt: 0, lastRewardAt: 0, day: today(), counts: {}, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') };
  } catch {
    return { games: 0, sinceLast: 0, lastAt: 0, lastRewardAt: 0, day: today(), counts: {} };
  }
}

// ─── AdMob adapteri ───
// hooks: { pauseAudio(), resumeAudio() }
export function createAdMobAdapter(Cap, hooks = {}) {
  const plugin = (Cap.Plugins && Cap.Plugins.AdMob) || Cap.registerPlugin('AdMob');
  const ids = Cap.getPlatform && Cap.getPlatform() === 'ios' ? ADS.ios : ADS.android;
  const st = loadState();
  const save = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(st));
    } catch {}
  };
  const R = { ready: false, canRequest: false, privacy: false, reward: false, rewardP: null, inter: false, interP: null, busy: false, retry: 0 };
  const waiters = { reward: null, inter: null };
  const changeFns = new Set();
  const changed = () => changeFns.forEach((f) => f());

  plugin.addListener('onRewardedVideoAdDismissed', () => waiters.reward && waiters.reward());
  plugin.addListener('interstitialAdDismissed', () => waiters.inter && waiters.inter());
  plugin.addListener('interstitialAdFailedToShow', () => waiters.inter && waiters.inter());

  const opts = (adId) => ({ adId, isTesting: ADS.testing, immersiveMode: true });

  function loadReward() {
    if (!R.canRequest || R.reward || R.rewardP) return R.rewardP;
    R.rewardP = plugin
      .prepareRewardVideoAd(opts(ids.rewarded))
      .then(() => {
        R.reward = true;
        R.retry = 0;
        changed();
      })
      .catch(() => {
        // şəbəkə yoxdur / reklam yoxdur — artan fasilə ilə yenidən
        R.retry = Math.min(R.retry + 1, 5);
        setTimeout(loadReward, 15000 * 2 ** R.retry);
      })
      .finally(() => (R.rewardP = null));
    return R.rewardP;
  }

  function loadInter() {
    if (!R.canRequest || R.inter || R.interP) return;
    R.interP = plugin
      .prepareInterstitial(opts(ids.interstitial))
      .then(() => (R.inter = true))
      .catch(() => {})
      .finally(() => (R.interP = null));
  }

  async function init() {
    try {
      await plugin.initialize({ initializeForTesting: ADS.testing, tagForChildDirectedTreatment: false });
      let info = await plugin.requestConsentInfo({});
      if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = await plugin.showConsentForm();
      R.canRequest = info.canRequestAds !== false;
      R.privacy = info.privacyOptionsRequirementStatus === 'REQUIRED';
      R.ready = true;
      loadReward();
      loadInter();
      changed();
    } catch (e) {
      console.warn('AdMob', e);
    }
  }

  const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

  return {
    init,
    onChange(fn) {
      changeFns.add(fn);
      return () => changeFns.delete(fn);
    },
    // Düymə göstərilsinmi: reklam xidməti hazırdır və limit dolmayıb
    isAvailable(placement) {
      return R.ready && R.canRequest && underDailyLimit(st, placement);
    },
    // Reklam artıq yüklənib (düymə dərhal işləyəcək)
    isLoaded() {
      return R.reward;
    },
    // Mükafatlı reklam. Promise<{ rewarded: boolean, reason?: string }>
    async show(placement) {
      if (!this.isAvailable(placement)) return { rewarded: false, reason: 'unavailable' };
      if (R.busy) return { rewarded: false, reason: 'busy' };
      R.busy = true;
      try {
        if (!R.reward) {
          loadReward();
          await withTimeout(R.rewardP || Promise.resolve(), 8000);
          if (!R.reward) return { rewarded: false, reason: 'not_loaded' };
        }
        R.reward = false;
        hooks.pauseAudio && hooks.pauseAudio();
        const dismissed = new Promise((res) => (waiters.reward = res));
        let rewarded = false;
        try {
          await plugin.showRewardVideoAd();
          rewarded = true;
          // mükafat reklam hələ ekranda ikən gəlir — bağlanmasını gözlə
          await withTimeout(dismissed, 60000);
        } catch (e) {
          rewarded = false;
        }
        waiters.reward = null;
        hooks.resumeAudio && hooks.resumeAudio();
        if (rewarded) {
          st.lastRewardAt = Date.now();
          if (st.day !== today()) {
            st.day = today();
            st.counts = {};
          }
          st.counts[placement] = (st.counts[placement] || 0) + 1;
          save();
        }
        return rewarded ? { rewarded: true } : { rewarded: false, reason: 'cancelled' };
      } finally {
        R.busy = false;
        setTimeout(loadReward, 500);
        changed();
      }
    },
    // Oyun bitdi (statistika üçün): tam ekran reklam tezliyi bununla hesablanır
    gameFinished() {
      st.games++;
      st.sinceLast++;
      save();
    },
    // Oyunlar arası keçiddə çağırılır: şərtlər ödənirsə tam ekran reklam göstərir, bitəndə həll olur
    async maybeInterstitial() {
      if (!R.ready || !R.canRequest || R.busy || !R.inter) {
        loadInter();
        return false;
      }
      if (!shouldShowInterstitial(st, Date.now())) return false;
      R.busy = true;
      R.inter = false;
      hooks.pauseAudio && hooks.pauseAudio();
      try {
        const dismissed = new Promise((res) => (waiters.inter = res));
        await plugin.showInterstitial();
        await withTimeout(dismissed, 60000);
        st.lastAt = Date.now();
        st.sinceLast = 0;
        save();
        return true;
      } catch {
        return false;
      } finally {
        waiters.inter = null;
        hooks.resumeAudio && hooks.resumeAudio();
        R.busy = false;
        setTimeout(loadInter, 1000);
      }
    },
    // Avropa üçün: ayarlarda "Məxfilik seçimləri" düyməsi
    privacyRequired() {
      return R.privacy;
    },
    showPrivacyOptions() {
      return plugin.showPrivacyOptionsForm().catch(() => {});
    },
  };
}
