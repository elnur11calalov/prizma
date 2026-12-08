// Anonim istifadə statistikası — Google Analytics 4 (Firebase layihəsinə bağlı "Prizma Web" axını, pulsuz).
// Nə göndərilir: oyun hadisələri (oyun başladı/bitdi, Səyahət səviyyəsi keçildi/uduzuldu, gücləndirici,
// paylaşım...), cihaz növü, dil, versiya. Ad, e-poçt, Google hesabı GÖNDƏRİLMİR. Reklam fərdiləşdirməsi
// və Google signals söndürülüb. Ayarlar → "Anonim statistika" ilə söndürülür.
//
// Birbaşa gtag.js ilə: Firebase JS Analytics SDK ölçmə ID-sini hər dəfə serverdən (webConfig) alır və
// server onu qaytarmayanda səssizcə heç nə göndərmirdi. ID firebase-config.js-dədir (gizli deyil).
// Yerli inkişaf serverində (localhost, testlər, ?emu) heç vaxt işləmir.
import { isNative } from './firebase.js';
import { FIREBASE_CONFIG } from '../firebase-config.js';
import { progress } from '../progress.js';
import { VERSION } from '../config.js';
import { getLang } from '../i18n.js';

const MAX_QUEUE = 80;
const NAME_RE = /^[a-z][a-z0-9_]{0,39}$/;
const GTAG_URL = 'https://www.googletagmanager.com/gtag/js';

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

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.async = true;
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('gtag'));
    document.head.appendChild(s);
  });
}

class Analytics {
  constructor() {
    this.id = FIREBASE_CONFIG.measurementId || '';
    this.gtag = null;
    this.queue = [];
    this.state = 'idle'; // idle → wait → on | off
  }

  get allowed() {
    return !!this.id && progress.settings.analytics !== false && !devHost();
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
      if (!this.allowed) throw new Error('off');
      window.dataLayer = window.dataLayer || [];
      // gtag.js əmrləri "arguments" obyekti kimi gözləyir (massiv yox)
      const gtag = function () {
        window.dataLayer.push(arguments);
      };
      window[`ga-disable-${this.id}`] = false;
      // Razılıq rejimi: yalnız statistika; reklam üçün heç nə saxlanmır və istifadə olunmur
      gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      gtag('js', new Date());
      gtag('set', 'user_properties', { platform: isNative() ? 'android_app' : 'web', app_ver: VERSION, lang: getLang() });
      // reklam fərdiləşdirməsi və Google signals — söndürülüb (config-də deyil, set ilə: hər sorğuya düşür)
      gtag('set', 'allow_google_signals', false);
      gtag('set', 'allow_ad_personalization_signals', false);
      gtag('config', this.id, { allow_google_signals: false, allow_ad_personalization_signals: false });
      // reklam bloklayıcısı skripti kəsibsə — sönür (növbə yığılmasın)
      await loadScript(`${GTAG_URL}?id=${encodeURIComponent(this.id)}`);
      if (!this.allowed) throw new Error('off');
      this.gtag = gtag;
      this.state = 'on';
      for (const [n, p] of this.queue.splice(0)) this._send(n, p);
    } catch {
      if (this.id) window[`ga-disable-${this.id}`] = true;
      this.state = 'off';
      this.queue.length = 0;
    }
  }

  _send(name, params) {
    try {
      this.gtag('event', name, { ...cleanParams(params), send_to: this.id });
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
    if (this.state === 'on') this.gtag('set', 'user_properties', { lang });
  }

  // Ayarlardakı açar
  setEnabled(on) {
    if (this.id) window[`ga-disable-${this.id}`] = !on;
    if (!on) {
      this.queue.length = 0;
      if (this.state !== 'on') this.state = 'off';
    } else if (this.state === 'off' && !this.gtag) {
      this.state = 'idle';
      this.start(500);
    }
  }
}

export const analytics = new Analytics();
