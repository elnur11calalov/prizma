import { avatarSvg } from './avatars.js';
// SVG ikonlar (xarici fayl tələb etmir)
const S = (body, vb = '0 0 24 24') =>
  `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON = {
  pause: S('<rect x="6" y="5" width="4" height="14" rx="1.4" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1.4" fill="currentColor" stroke="none"/>'),
  crown: S('<path d="M3 8.5l4.6 3.8L12 5l4.4 7.3L21 8.5 19.2 18H4.8z" fill="currentColor" stroke-width="1.6"/><path d="M5 20.5h14" />'),
  gem: `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9f6ff"/><stop offset=".5" stop-color="#3fd0ff"/><stop offset="1" stop-color="#5a5cff"/></linearGradient></defs><path d="M6.5 3.5h11l4 5.5L12 21 2.5 9z" fill="url(#gg)" stroke="#e9fbff" stroke-width="1.1" stroke-linejoin="round"/><path d="M2.5 9h19M8.8 9 12 21l3.2-12M6.5 3.5 8.8 9 12 3.5 15.2 9l2.3-5.5" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width=".9" stroke-linejoin="round"/></svg>`,
  undo: S('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  bomb: S('<circle cx="10.5" cy="14" r="6.5" fill="currentColor" fill-opacity=".18"/><path d="M15 9.5 17.5 7"/><path d="M17 4.5c1.2-.4 2.4.2 2.8 1.4"/><path d="M20.5 2.8l.6-1M22 5l1-.4M21.8 3.6l.9-.9"/><path d="M7.8 11.5a3 3 0 0 1 2.4-1.4" />'),
  refresh: S('<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 21v-5h-5"/>'),
  settings: S('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  missions: S('<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8 9 1.6 1.6L12.5 7.7M8 15l1.6 1.6 2.9-2.9M15 9.5h2M15 15.5h2"/>'),
  themes: S('<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2.1-.5-1.3.4-2.4 1.8-2.4H18a3 3 0 0 0 3-3C21 7.3 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.3" fill="currentColor"/><circle cx="10" cy="7" r="1.3" fill="currentColor"/><circle cx="15" cy="7.2" r="1.3" fill="currentColor"/>'),
  stats: S('<path d="M5 20V11M10 20V5M15 20v-7M20 20V8"/>'),
  home: S('<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>'),
  play: S('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
  restart: S('<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v5h5"/>'),
  close: S('<path d="M6 6l12 12M18 6 6 18"/>'),
  gift: S('<rect x="3.5" y="9" width="17" height="11.5" rx="2"/><path d="M2.5 9h19M12 9v11.5"/><path d="M12 9c-1.5-3.5-6-4.5-6-1.8C6 9 12 9 12 9zM12 9c1.5-3.5 6-4.5 6-1.8C18 9 12 9 12 9z"/>'),
  sound: S('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" fill-opacity=".2"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>'),
  music: S('<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  vibrate: S('<rect x="8" y="3.5" width="8" height="17" rx="2"/><path d="M4.5 8v8M19.5 8v8M2 10v4M22 10v4"/>'),
  check: S('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  ad: S('<rect x="2.8" y="4.8" width="18.4" height="14.4" rx="3.4"/><path d="M10 9.3v5.4l4.6-2.7z" fill="currentColor" stroke="none"/>'),
  lock: S('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  star: S('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="currentColor"/>'),
  globe: S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>'),
  motion: S('<path d="M4 12h3l2-5 4 10 2-5h5"/>'),
  trash: S('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  edit: S('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  calendar: S('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>'),
  trophy: S('<path d="M8 4h8v5a4 4 0 0 1-8 0z" fill="currentColor" fill-opacity=".2"/><path d="M8 5H4.5a3 3 0 0 0 3.5 4M16 5h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 20h7M10 17h4"/>'),
  user: S('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
  share: S('<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4M8.2 13.2l7.6 4"/>'),
  copy: S('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>'),
  medal: S('<path d="m8 3 4 6 4-6" /><circle cx="12" cy="15" r="6" fill="currentColor" fill-opacity=".2"/>'),
  flag: S('<path d="M5 21V4" /><path d="M5 4.5c3-1.8 5.5 1.6 8.5 0s4-1 5.5-.2v9c-1.5-.8-2.5-1.4-5.5.2s-5.5-1.8-8.5 0" fill="currentColor" fill-opacity=".25"/>'),
  fire: S('<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5.5.8 1.2 1.5 1.6 2.2 1.8C11.5 7 11.5 5 12 3z" fill="currentColor" fill-opacity=".25"/>'),
  ice: S('<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="m9.5 3.8 2.5 2.4 2.5-2.4M9.5 20.2l2.5-2.4 2.5 2.4M4.3 10.5l3.3-.9-.9-3.3M19.7 13.5l-3.3.9.9 3.3M4.3 13.5l3.3.9-.9 3.3M19.7 10.5l-3.3-.9.9-3.3"/>'),
  bell: S('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" fill="currentColor" fill-opacity=".25"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),
};

// ─── Oyun daxili avatarlar: avatars.js (qəhrəmanlar, şəhər, gələcək, vəhşi, güc) ───
export { AVATAR_IDS, AVATARS, AVATAR_CATS, resolveAvatar, avatarLevel } from './avatars.js';

export function safePhotoUrl(url) {
  return typeof url === 'string' && /^https:\/\/[^\s"'<>()\\]+$/.test(url) && url.length < 600 ? url : '';
}

// avatarId: avatars.js-dəki id (köhnə 'a0'..'a11' də olur) və ya 'g' (Google şəkli)
export function avatarHTML(avatarId, photo, cls = '') {
  const url = avatarId === 'g' ? safePhotoUrl(photo) : '';
  const base = avatarSvg(avatarId === 'g' ? '' : avatarId);
  const img = url ? `<img src="${url}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
  return `<span class="avatar ${cls}">${base}${img}</span>`;
}

// Google "G" loqosu (giriş düyməsi üçün)
export const GOOGLE_G = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.5 5.8c4.4-4 6.8-10 6.8-17.2z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.9-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6C6.6 42.6 14.6 48 24 48z"/></svg>`;

export const CLOUD_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.6 4.5 4.5 0 0 0 7 18.5z"/></svg>`;

// ─── Uğur ikonları (dolu, iki tonlu — medalların içində ağ rəngdə görünür) ───
const F = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
export const ACH_ICON = {
  // oyun pultu
  games: F('<path d="M7.2 7h9.6a4.7 4.7 0 0 1 4.5 3.4l1 3.8a3.2 3.2 0 0 1-5.4 3.1L15 15.4H9l-1.9 1.9a3.2 3.2 0 0 1-5.4-3.1l1-3.8A4.7 4.7 0 0 1 7.2 7z" fill="currentColor"/><path d="M7.5 9.6v3.6M5.7 11.4h3.6" stroke="#000" stroke-opacity=".35" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="10.4" r="1.1" fill="#000" fill-opacity=".35"/><circle cx="17.9" cy="12.4" r="1.1" fill="#000" fill-opacity=".35"/>'),
  // tac
  score: F('<path d="M3 8.2l4.7 3.9L12 4.6l4.3 7.5L21 8.2 19.3 18H4.7z" fill="currentColor"/><path d="M4.5 20.5h15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="14" r="1.6" fill="#000" fill-opacity=".3"/>'),
  // təmizlənən xətlər (şüa)
  lines: F('<rect x="2.5" y="4" width="19" height="4.2" rx="1.6" fill="currentColor"/><rect x="2.5" y="10" width="19" height="4.2" rx="1.6" fill="currentColor" fill-opacity=".55"/><rect x="2.5" y="16" width="19" height="4.2" rx="1.6" fill="currentColor"/><path d="M12 1.8v20.4" stroke="#000" stroke-opacity=".25" stroke-width="1.4"/>'),
  // alov
  combo: F('<path d="M12 2.5c.9 3.6 5.6 5.5 5.6 11a5.6 5.6 0 0 1-11.2 0c0-2.9 1.7-4.4 2.3-6.6 1 1.4 1.8 1.9 2.6 2.1-.3-2.4.2-4.6.7-6.5z" fill="currentColor"/><path d="M12 12.5c.5 1.6 2.6 2.4 2.6 4.6a2.6 2.6 0 0 1-5.2 0c0-1.3.8-1.9 1.1-2.9.4.6.8.8 1.2.9-.1-1 0-1.8.3-2.6z" fill="#000" fill-opacity=".28"/>'),
  // ildırım (bir gedişdə çox xətt)
  multi: F('<path d="M13.8 1.8 4.6 13.4h6.2L9.6 22.2l9.6-12.1h-6.3z" fill="currentColor"/><path d="M13.8 1.8 11 10.1h7.9" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="1.2"/>'),
  // parıltılar (təmiz taxta)
  perfect: F('<path d="M10 2.5l1.9 5.6 5.6 1.9-5.6 1.9L10 17.5l-1.9-5.6L2.5 10l5.6-1.9z" fill="currentColor"/><path d="M18.5 13.5l.95 2.55 2.55.95-2.55.95-.95 2.55-.95-2.55L15 17l2.55-.95z" fill="currentColor" fill-opacity=".75"/><path d="M18 2.8l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="currentColor" fill-opacity=".75"/>'),
  // təqvim + ulduz
  daily: F('<rect x="3" y="4.5" width="18" height="16.5" rx="3.5" fill="currentColor"/><rect x="3" y="4.5" width="18" height="5" rx="2.5" fill="#000" fill-opacity=".22"/><path d="M8 2.5v4M16 2.5v4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="m12 11.3 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="#000" fill-opacity=".32"/>'),
  // ürək (sadiq oyunçu — ardıcıl günlər)
  streak: F('<path d="M12 21s-8.8-5.3-8.8-11.3A4.8 4.8 0 0 1 12 7a4.8 4.8 0 0 1 8.8 2.7C20.8 15.7 12 21 12 21z" fill="currentColor"/><path d="M7.2 9.2a2.4 2.4 0 0 1 2.2-1.6" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round" fill="none"/>'),
  // rütbə (səviyyə)
  level: F('<path d="M12 2.5l8 4v6.2c0 4.6-3.4 7.9-8 9.3-4.6-1.4-8-4.7-8-9.3V6.5z" fill="currentColor"/><path d="m8 10.5 4-2.6 4 2.6M8 14.5l4-2.6 4 2.6" stroke="#000" stroke-opacity=".32" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'),
  // palitra
  themes: F('<path d="M12 2.8a9.2 9.2 0 1 0 0 18.4c1.5 0 2.1-1 1.6-2.2-.5-1.3.4-2.5 1.9-2.5H18a3.2 3.2 0 0 0 3.2-3.2C21.2 7.1 17.1 2.8 12 2.8z" fill="currentColor"/><circle cx="7.4" cy="11" r="1.6" fill="#000" fill-opacity=".3"/><circle cx="10" cy="6.9" r="1.6" fill="#000" fill-opacity=".3"/><circle cx="15.1" cy="7.1" r="1.6" fill="#000" fill-opacity=".3"/>'),
  // qum saatı
  time: F('<path d="M6 2.5h12v3.2c0 2.6-2.3 4.5-4.2 6.3 1.9 1.8 4.2 3.7 4.2 6.3v3.2H6v-3.2c0-2.6 2.3-4.5 4.2-6.3C8.3 10.2 6 8.3 6 5.7z" fill="currentColor"/><path d="M9 19.5c.6-1.6 1.8-2.4 3-2.4s2.4.8 3 2.4zM9.3 6.5h5.4c-.5 1.2-1.6 2.1-2.7 3-1.1-.9-2.2-1.8-2.7-3z" fill="#000" fill-opacity=".28"/>'),
  // dostlar
  social: F('<circle cx="8.5" cy="8" r="3.6" fill="currentColor"/><circle cx="16.5" cy="9" r="3" fill="currentColor" fill-opacity=".7"/><path d="M1.8 20.5a6.7 6.7 0 0 1 13.4 0z" fill="currentColor"/><path d="M14.6 14.6a5.6 5.6 0 0 1 7.6 5.9h-5.5" fill="currentColor" fill-opacity=".7"/>'),
  // həftəlik tapşırıqlar (sandıq)
  weekly: F('<path d="M3 10h18v9.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor"/><path d="M3 10a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6z" fill="currentColor" fill-opacity=".7"/><rect x="10" y="8.5" width="4" height="5.5" rx="1.2" fill="#000" fill-opacity=".35"/><path d="M3 10h18" stroke="#000" stroke-opacity=".25" stroke-width="1.4"/>'),
  // səs paketləri (nota)
  sounds: F('<path d="M9 17.5V5.6l11-2.1v11.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="6.3" cy="17.6" r="3.3" fill="currentColor"/><circle cx="17.3" cy="15.4" r="3.3" fill="currentColor"/><path d="M9 9.2l11-2.1" stroke="currentColor" stroke-width="2.4"/>'),
  // fırça + parıltı (dizayner: lövhə və effektlər)
  decor: F('<path d="M14.5 3.5l6 6-8.2 8.2-6-6z" fill="currentColor"/><path d="M6.3 11.7l6 6-1.6 1.6c-1.7 1.7-4.6 1.9-6.6.6l-1.6-1.1 1.3-1.3c1-1 1-2.6 0-3.6z" fill="currentColor" fill-opacity=".7"/><path d="M14.5 3.5l6 6" stroke="#000" stroke-opacity=".25" stroke-width="1.6"/><path d="M19 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="currentColor"/>'),
  // bayraq (Səyahət)
  journey: F('<path d="M5 21.5V3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M6 3.5c3.2-1.9 5.8 1.7 9 0s4.2-1 5.8-.2v9.4c-1.6-.8-2.6-1.5-5.8.2s-5.8-1.9-9 0z" fill="currentColor"/><path d="M9 7.5l1.2 2.3 2.5.4-1.8 1.7.4 2.5-2.3-1.2-2.3 1.2.4-2.5-1.8-1.7 2.5-.4z" fill="#000" fill-opacity=".28"/>'),
  // kubok
  trophy: F('<path d="M7 3h10v6.5a5 5 0 0 1-10 0z" fill="currentColor"/><path d="M7 5H4a3.3 3.3 0 0 0 3.6 4.4M17 5h3a3.3 3.3 0 0 1-3.6 4.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M10.5 14h3v3.5h-3z" fill="currentColor"/><rect x="7" y="17.5" width="10" height="3.5" rx="1.2" fill="currentColor"/><path d="M9.5 5.2v4" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" stroke-linecap="round"/>'),
};
