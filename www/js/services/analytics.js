// Anonim istifadə statistikası — Google Analytics for Firebase (pulsuz).
// Nə göndərilir: oyun hadisələri (oyun başladı/bitdi, Səyahət səviyyəsi keçildi/uduzuldu, gücləndirici,
// paylaşım...), cihaz növü, dil, versiya. Ad, e-poçt, Google hesabı GÖNDƏRİLMİR. Reklam fərdiləşdirməsi
// və Google signals söndürülüb. Ayarlar → "Anonim statistika" ilə söndürülür.
//
// Firebase-də Google Analytics aktiv olmayana qədər heç nə toplanmır (SDK ölçmə ID-sini serverdən alır;
// aktiv deyilsə — səssizcə sönür). Yerli inkişaf serverində (localhost, testlər) heç vaxt işləmir.
import { loadFirebase, isNative } from './firebase.js';
import { progress } from '../progress.js';
import { VERSION } from '../config.js';
import { getLang } from '../i18n.js';

const MAX_QUEUE = 80;
const NAME_RE = /^[a-z][a-z0-9_]{0,39}$/;

function devHost() {
  try {
    // ?emu=1 — e2e testləri (emulyator, tətbiq təqlid olunur): statistika göndərilmir
    if (new URLSearchParams(location.search).has('emu')) return true;
    return /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$|\.test$/.test(location.hostname) && !isNative();
  } catch {
    return true;
  }
}

// GA4 məhdudiyyətləri: ad ≤40 simvol, mətn dəyərləri ≤100 simvol; yalnız sadə dəyərlər
export function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (!NAME_RE.test(k) || v === undefined || v === null) continue;
    if (typeof v === 'number') {
      if (Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    } else if (typeof v === 'boolean') out[k] = v ? 1 : 0;
    else out[k] = String(v).slice(0, 100);
  }
  return out;
}

class Analytics {
  constructor() {
    this.a = null;
    this.fb = null;
    this.queue = [];
    this.state = 'idle'; // idle → wait → on | off
  }

  get allowed() {
    return progress.settings.analytics !== false && !devHost();
  }

  // Açılışdan bir az sonra (oyunun ilk kadrlarına mane olmasın)
  start(delay = 3000) {
    if (this.state !== 'idle') return;
    if (!this.allowed) {
      this.state = 'off';
      this.queue.length = 0;
      return;
    }
    this.state = 'wait';
    setTimeout(() => this._init(), delay);
  }

  async _init() {
    try {
      const { fb, app } = await loadFirebase();
      if (!this.allowed || !(await fb.analyticsSupported())) throw new Error('unsupported');
      this.fb = fb;
      this.a = fb.initializeAnalytics(app, {
        config: { allow_google_signals: false, allow_ad_personalization_signals: false },
      });
      fb.setUserProperties(this.a, { platform: isNative() ? 'android_app' : 'web', app_ver: VERSION, lang: getLang() });
      this.state = 'on';
      for (const [n, p] of this.queue.splice(0)) this._send(n, p);
    } catch {
      this.state = 'off';
      this.queue.length = 0;
    }
  }

  _send(name, params) {
    try {
      this.fb.logEvent(this.a, name, cleanParams(params));
    } catch {
      /* statistika oyunu heç vaxt dayandırmır */
    }
  }

  track(name, params) {
    if (!NAME_RE.test(name) || this.state === 'off' || !this.allowed) return;
    if (this.state === 'on') this._send(name, params);
    else if (this.queue.length < MAX_QUEUE) this.queue.push([name, params]);
  }

  setLang(lang) {
    if (this.state === 'on') this.fb.setUserProperties(this.a, { lang });
  }

  // Ayarlardakı açar
  setEnabled(on) {
    if (this.a) this.fb.setAnalyticsCollectionEnabled(this.a, !!on);
    if (!on) {
      this.queue.length = 0;
      if (this.state !== 'on') this.state = 'off';
    } else if (this.state === 'off' && !this.a) {
      this.state = 'idle';
      this.start(500);
    }
  }
}

export const analytics = new Analytics();
