// Liderbord və dostlar üçün saf köməkçilər (DOM/Firebase-dən asılı deyil, test olunur)

// Dost kodu: qarışıq salınan simvollar yoxdur (I, O, 0, 1)
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LEN = 7;
export const CODE_RE = /^[A-HJ-NP-Z2-9]{7}$/;
export const MAX_FRIENDS = 200;

export function makeFriendCode(rnd = Math.random) {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) s += CODE_ALPHABET[Math.floor(rnd() * CODE_ALPHABET.length)];
  return s;
}

// İstifadəçinin yazdığı kodu normallaşdır ("abc-12 3x" → "ABC123X")
export function normalizeCode(input) {
  return String(input ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LEN + 2);
}

// Aylıq liderbord açarı (UTC — Security Rules ilə eyni)
export function monthBoard(d = new Date()) {
  return `m-${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function safePhoto(url) {
  return typeof url === 'string' && /^https:\/\/[^\s"'<>()\\]+$/.test(url) && url.length <= 512 ? url : '';
}

// Gündəlik liderbord açarı: "d-YYYY-MM-DD" (UTC)
export function dayBoard(key) {
  return 'd-' + key;
}

// Növbədəki nəticə hələ yazıla bilərmi? (qaydalar: hər zaman, bu ay, bu gün və ya dünən — UTC)
export function boardWritable(board, now = new Date()) {
  if (board === 'all' || board === monthBoard(now)) return true;
  const day = (d) => `d-${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  return board === day(now) || board === day(new Date(now.getTime() - 86400000));
}

// Firestore qaydaları ilə eyni yoxlama (rədd ediləcək yazmanı göndərməyək)
export const SCORE_PER_MOVE = 800;
export const SCORE_SLACK = 10000;
export const MIN_SEC_PER_MOVE = 0.35;

export function entryPlausible(e) {
  return (
    Number.isInteger(e.score) &&
    e.score > 0 &&
    e.score <= 10000000 &&
    Number.isInteger(e.moves) &&
    e.moves >= 1 &&
    e.moves <= 200000 &&
    Number.isInteger(e.lines) &&
    e.lines >= 0 &&
    e.lines <= e.moves * 6 &&
    e.score <= e.moves * SCORE_PER_MOVE + SCORE_SLACK &&
    typeof e.duration === 'number' &&
    e.duration >= e.moves * MIN_SEC_PER_MOVE &&
    e.duration <= 604800
  );
}

// Oyun nəticəsindən liderbord qeydi (at — serverTimestamp, əlavə olunur)
export function buildEntry(game, profile) {
  const e = {
    v: 1,
    name: String(profile.name || '').slice(0, 16),
    avatar: String(profile.avatar || 'a0').slice(0, 8),
    score: Math.floor(game.score),
    moves: Math.floor(game.moves),
    lines: Math.floor(game.lines),
    duration: Math.round(game.duration * 10) / 10,
  };
  const photo = profile.avatar === 'g' ? safePhoto(profile.photo) : '';
  if (photo) e.photo = photo;
  return e;
}

// Sıralama: xal azalan, bərabərlikdə daha az gediş, sonra ad
export function sortRows(rows) {
  return rows.slice().sort((a, b) => b.score - a.score || (a.moves || 0) - (b.moves || 0) || String(a.name).localeCompare(String(b.name)));
}

export function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}
