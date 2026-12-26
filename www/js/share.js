// Paylaşım: gündəlik çağırış və rekord kartı (şəkil + mətn + link), gələn çağırış linkləri.
// Gündəlik çağırışda hamı eyni fiqurlarla oynayır — nəticəni dostlarla müqayisə etmək mənalıdır.
// Linklər: ?d=GÜN&s=XAL&n=AD (gündəlik çağırış), ?r=XAL&n=AD (klassik rekord).
import { SITE_URL, THEMES } from './config.js';
import { t, fmt } from './i18n.js';

// ─── Saf funksiyalar (testlərdə yoxlanılır) ───

// Gündəlik çağırışın nömrəsi: 2026-12-01 (UTC) = #1
const DAILY_EPOCH = Date.UTC(2026, 11, 1);
export function dailyNumber(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
  if (!m) return 0;
  return Math.floor((Date.UTC(+m[1], +m[2] - 1, +m[3]) - DAILY_EPOCH) / 864e5) + 1;
}

const MAX_SCORE = 10000000;
// Linkdən gələn ad: idarəetmə simvolları və HTML işarələri atılır, 16 simvol
export function cleanName(n) {
  return String(n || '')
    .replace(/[\t\n\r]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f<>"'`&]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

export function challengeUrl(c, base = SITE_URL) {
  const p = new URLSearchParams();
  if (c.kind === 'daily') {
    p.set('d', c.key);
    p.set('s', String(Math.floor(c.score)));
  } else p.set('r', String(Math.floor(c.score)));
  const n = cleanName(c.name);
  if (n) p.set('n', n);
  return base + '?' + p.toString();
}

export function parseChallenge(search) {
  let p;
  try {
    p = new URLSearchParams(search || '');
  } catch {
    return null;
  }
  const num = (v) => {
    if (!/^\d{1,8}$/.test(v || '')) return null;
    const x = parseInt(v, 10);
    return x > 0 && x <= MAX_SCORE ? x : null;
  };
  const name = cleanName(p.get('n'));
  if (p.has('d')) {
    const key = p.get('d');
    const score = num(p.get('s'));
    if (!dailyNumber(key) || score === null) return null;
    return { kind: 'daily', key, score, name };
  }
  if (p.has('r')) {
    const score = num(p.get('r'));
    return score === null ? null : { kind: 'record', score, name };
  }
  return null;
}

// Liderborddakı yer: "above" — xalı məndən çox olanlar, "total" — cədvəldəki qeydlər,
// "inBoard" — mən cədvəldəyəmmi (qonaq/oflayn deyiləmsə). pct — neçə faiz oyunçudan yaxşı.
export function standingFrom(total, above, inBoard) {
  const n = Math.max(1, total + (inBoard ? 0 : 1));
  const rank = Math.min(n, above + 1);
  const pct = n > 1 ? Math.round(((n - rank) / (n - 1)) * 100) : 100;
  return { rank, total: n, pct };
}
// Faiz yalnız kifayət qədər oyunçu olanda mənalıdır
export const STANDING_MIN = 5;

// Paylaşım mətni (WhatsApp/Telegram üçün — link avtomatik önizləmə ilə açılır)
export function shareText(info, base = SITE_URL) {
  const url = challengeUrl(info, base);
  if (info.kind === 'daily') {
    const st = info.standing;
    const lines = [
      t('sh_dailyHead', { n: dailyNumber(info.key) }),
      t('sh_dailyScore', { s: fmt(info.score) }) + (st && st.total >= STANDING_MIN ? ' · ' + t('sh_better', { p: st.pct }) : ''),
    ];
    if (info.streak >= 2) lines.push(t('sh_streak', { n: info.streak }));
    if (info.vs && info.score > info.vs.score) lines.push(t('sh_beat', { name: info.vs.name || t('ch_friend'), s: fmt(info.vs.score) }));
    lines.push(`${t('sh_dailyCta')} 👉 ${url}`);
    return lines.join('\n');
  }
  return `${t('sh_record', { s: fmt(info.score) })}\n${t('sh_recordCta')} 👉 ${url}`;
}

// Lövhənin son halı (kart üçün): 64 xana, 0 — boş, 1..7 — rəng
export function boardSnap(board) {
  const out = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) out.push(board.get(x, y) ? board.colors[y * 8 + x] || 1 : 0);
  return out;
}

// ─── Şəkil kartı (1080×1350, Instagram/WhatsApp üçün) ───

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${c.join(',')})`;
}

const W = 1080;
const H = 1350;
const FONT = "'Nunito', system-ui, sans-serif";

export async function renderCard(info) {
  try {
    // bütün hissələr (latın, Azərbaycan/Türk hərfləri, kiril) — "İ", "Ə", "Ş" sistem şrifti ilə çıxmasın
    await Promise.race([document.fonts.load(`900 120px Nunito`, 'KUBOLAND İ Ə Ş Ğ Ç Ö Ü ı Я Ж 0123'), new Promise((r) => setTimeout(r, 800))]);
  } catch {
    /* sistem şrifti */
  }
  const theme = THEMES[0];
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');

  // fon: tema qradiyenti + yumşaq işıq ləkələri
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, theme.bg[0]);
  bg.addColorStop(0.55, theme.bg[1]);
  bg.addColorStop(1, theme.bg[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (const [x, y, r, c] of [
    [160, 220, 420, theme.orbs[0]],
    [960, 520, 460, theme.orbs[1]],
    [300, 1200, 480, theme.orbs[2]],
  ]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c + '55');
    g.addColorStop(1, c + '00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // loqo
  ctx.font = `900 118px ${FONT}`;
  const lg = ctx.createLinearGradient(W / 2 - 350, 0, W / 2 + 350, 0);
  ['#ffd36b', '#ff7eb6', '#b77bff', '#4fd1ff'].forEach((c, i) => lg.addColorStop(i / 3, c));
  ctx.shadowColor = 'rgba(180,120,255,0.55)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = lg;
  ctx.fillText('KUBOLAND', W / 2, 168);
  ctx.shadowBlur = 0;

  // nişan: "GÜNDƏLİK ÇAĞIRIŞ #8" və ya "YENİ REKORD!"
  const daily = info.kind === 'daily';
  const tag = daily ? t('card_daily', { n: dailyNumber(info.key) }) : t('card_record');
  ctx.font = `900 38px ${FONT}`;
  const tw = ctx.measureText(tag).width + 64;
  rr(ctx, W / 2 - tw / 2, 214, tw, 66, 33);
  ctx.fillStyle = daily ? 'rgba(255,255,255,0.12)' : '#ffd36b';
  ctx.fill();
  ctx.fillStyle = daily ? '#ffffff' : '#2a1556';
  ctx.fillText(tag, W / 2, 261);

  // xal
  ctx.font = `900 190px ${FONT}`;
  ctx.shadowColor = 'rgba(255,211,107,0.45)';
  ctx.shadowBlur = 40;
  ctx.fillStyle = '#ffe08a';
  ctx.fillText(fmt(info.score), W / 2, 470);
  ctx.shadowBlur = 0;
  ctx.font = `900 34px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(t('card_points'), W / 2, 522);

  // müqayisə: yer və faiz (gündəlik), rəqib (link ilə gələn çağırış)
  // Bir sətrə sığmırsa — iki sətir (yer · faiz / rəqibi keçdin); hər sətir eninə sığana qədər kiçilir
  const st = info.standing;
  const parts = [];
  if (daily && st && st.total >= STANDING_MIN) parts.push(t('sh_place', { r: st.rank, n: st.total }), t('sh_better', { p: st.pct }));
  if (daily && info.streak >= 2) parts.push(t('card_streak', { n: info.streak }));
  const beat = info.vs && info.score > info.vs.score ? t('card_beat', { name: info.vs.name || t('ch_friend') }) : '';
  const MAXW = W - 120;
  const fit = (txt, size, min) => {
    let s = size;
    ctx.font = `900 ${s}px ${FONT}`;
    while (s > min && ctx.measureText(txt).width > MAXW) {
      s -= 2;
      ctx.font = `900 ${s}px ${FONT}`;
    }
  };
  const one = [...parts, beat].filter(Boolean).join('  ·  ');
  ctx.fillStyle = '#8dffbf';
  if (one) {
    ctx.font = `900 36px ${FONT}`;
    if (ctx.measureText(one).width <= MAXW) ctx.fillText(one, W / 2, 590);
    else {
      const l1 = parts.length ? parts.join('  ·  ') : beat;
      const l2 = parts.length ? beat : '';
      fit(l1, 34, 24);
      ctx.fillText(l1, W / 2, l2 ? 568 : 590);
      if (l2) {
        fit(l2, 34, 24);
        ctx.fillText(l2, W / 2, 610);
      }
    }
  }

  // lövhənin son halı
  const B = 540;
  const bx = (W - B) / 2;
  const by = 640;
  rr(ctx, bx - 18, by - 18, B + 36, B + 36, 34);
  ctx.fillStyle = 'rgba(12,8,40,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(170,140,255,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  const cell = B / 8;
  const cells = info.board || [];
  for (let i = 0; i < 64; i++) {
    const cx = bx + (i % 8) * cell + 4;
    const cy = by + Math.floor(i / 8) * cell + 4;
    const s = cell - 8;
    const c = cells[i];
    if (!c) {
      rr(ctx, cx, cy, s, s, 12);
      ctx.fillStyle = 'rgba(150,130,255,0.10)';
      ctx.fill();
      continue;
    }
    const col = theme.colors[(c - 1) % theme.colors.length];
    const g = ctx.createLinearGradient(0, cy, 0, cy + s);
    g.addColorStop(0, shade(col, 0.28));
    g.addColorStop(1, shade(col, -0.18));
    rr(ctx, cx, cy, s, s, 12);
    ctx.fillStyle = g;
    ctx.fill();
    rr(ctx, cx + 7, cy + 6, s - 14, s * 0.32, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();
  }

  // çağırış və ünvan
  ctx.font = `900 40px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(daily ? t('card_ctaDaily') : t('card_ctaRecord'), W / 2, 1258);
  ctx.font = `800 34px ${FONT}`;
  ctx.fillStyle = '#b9a6ff';
  ctx.fillText(SITE_URL.replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, 1310);

  return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
}

// ─── Paylaş: tətbiqdə — Android paylaşım pəncərəsi (şəkil + mətn), vebdə — Web Share, yoxdursa — kopyala ───

function plugin(name) {
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
  return (C.Plugins && C.Plugins[name]) || (C.registerPlugin ? C.registerPlugin(name) : null);
}

function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      /* dəstəklənmir */
    }
    ta.remove();
    return ok;
  }
}

const isCancel = (e) => !!e && (e.name === 'AbortError' || /cancel/i.test(String(e.message || e)));

// Qaytarır: 'native' | 'web' | 'copy' | 'cancel'
export async function shareContent({ text, blob = null, title = 'KUBOLAND' }) {
  const Share = plugin('Share');
  if (Share) {
    let files;
    const FS = plugin('Filesystem');
    if (blob && FS) {
      try {
        const data = await blobToBase64(blob);
        const r = await FS.writeFile({ path: 'kuboland-share.png', data, directory: 'CACHE' });
        if (r && r.uri) files = [r.uri];
      } catch {
        /* şəkilsiz — yalnız mətn */
      }
    }
    try {
      await Share.share({ title, text, files, dialogTitle: title });
      return 'native';
    } catch (e) {
      if (isCancel(e)) return 'cancel';
    }
  }
  if (navigator.share) {
    const file = blob && typeof File !== 'undefined' ? new File([blob], 'kuboland.png', { type: 'image/png' }) : null;
    const withFile = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
    try {
      await navigator.share(withFile ? { files: [file], text, title } : { text, title });
      return 'web';
    } catch (e) {
      if (isCancel(e)) return 'cancel';
    }
  }
  await copyText(text);
  return 'copy';
}

// Gündəlik oyunun son halı ("bu gün artıq oynadın" pəncərəsindən də kartla paylaşılsın)
export const DAILY_SHOT_KEY = 'kuboland.dailyShot.v1';

// ─── Gələn çağırış: yadda saxlanılır ki, oyun bitəndə nəticə müqayisə olunsun ───
const CH_KEY = 'kuboland.challenge.v1';
export function saveChallenge(storage, ch) {
  storage.set(CH_KEY, { ...ch, at: Date.now() });
}
export function loadChallenge(storage) {
  const c = storage.get(CH_KEY, null);
  if (!c || typeof c !== 'object') return null;
  // 3 gündən köhnə çağırış unudulur
  if (!(Date.now() - (c.at || 0) < 3 * 864e5)) return null;
  return c;
}
export function clearChallenge(storage) {
  storage.remove(CH_KEY);
}

// Link açılandan sonra ünvan sətrini təmizlə (yeniləyəndə çağırış təkrar açılmasın)
export function stripChallengeParams() {
  try {
    const u = new URL(location.href);
    let changed = false;
    for (const k of ['d', 's', 'r', 'n']) {
      if (u.searchParams.has(k)) {
        u.searchParams.delete(k);
        changed = true;
      }
    }
    if (changed) history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
  } catch {
    /* sandbox */
  }
}
