// ─────────────────────────────────────────────────────────────
//  Dostunu dəvət et — DOM-suz, test olunan hissə
//
//  Link: SITE_URL?friend=KOD&n=AD  (köhnə "?friend=KOD" linkləri də dəvət sayılır)
//  Dəvət olunan: yeni oyunçu linklə gəlir → INVITE_GAMES oyun → INVITE_GIFT hədiyyə.
//  Google ilə daxil olanda referrals/{uid} yazılır → dəvət edən INVITE_REWARD alır.
// ─────────────────────────────────────────────────────────────
import { SITE_URL, INVITE_GAMES, INVITE_MAX } from './config.js';
import { CODE_RE, normalizeCode } from './social.js';
import { cleanName } from './share.js';

export const INVITE_KEY = 'kuboland.invite.v1';

export function inviteUrl(code, name = '', base = SITE_URL) {
  const p = new URLSearchParams();
  p.set('friend', code);
  const n = cleanName(name);
  if (n) p.set('n', n);
  return `${base}?${p.toString()}`;
}

export function parseInvite(search) {
  const q = new URLSearchParams(search || '');
  if (!q.has('friend')) return null;
  const code = normalizeCode(q.get('friend'));
  if (!CODE_RE.test(code)) return null;
  return { code, name: cleanName(q.get('n')) };
}

export function stripInviteParams() {
  try {
    const u = new URL(location.href);
    if (!u.searchParams.has('friend')) return;
    u.searchParams.delete('friend');
    u.searchParams.delete('n');
    history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
  } catch {
    /* sandbox */
  }
}

// Linklə gələn oyunçu dəvət hədiyyəsinə uyğundurmu? (yeni oyunçu: hələ INVITE_GAMES oyun oynamayıb)
export function inviteEligible({ games, giftTaken, local }) {
  if (giftTaken || (local && local.gifted)) return false;
  return games < INVITE_GAMES;
}

// Hədiyyəyə neçə oyun qalıb (0 — hədiyyə vaxtıdır)
export function gamesLeft(games) {
  return Math.max(0, INVITE_GAMES - games);
}

// Yeni qoşulanlar: mükafatı hələ alınmayanlar, cəmi INVITE_MAX-ı keçmədən
export function newReferrals(ids, isRewarded, rewardedCount) {
  const room = Math.max(0, INVITE_MAX - rewardedCount);
  const out = [];
  for (const id of ids) {
    if (out.length >= room) break;
    if (typeof id === 'string' && id && !isRewarded(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

// Adların siyahısı: "Aysel", "Aysel və Murad", "Aysel, Murad və 2 nəfər" — mətn şablonları i18n-dən gəlir
export function joinNames(names, tr) {
  const list = names.filter(Boolean);
  if (!list.length) return '';
  if (list.length === 1) return list[0];
  if (list.length === 2) return tr('iv_and', { a: list[0], b: list[1] });
  return tr('iv_andMore', { a: list[0], b: list[1], n: list.length - 2 });
}
