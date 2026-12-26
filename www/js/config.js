// ─────────────────────────────────────────────────────────────
//  KUBOLAND — oyun konfiqurasiyası (fiqurlar, temalar, xal cədvəli)
// ─────────────────────────────────────────────────────────────

export const GRID = 8;
export const SAVE_KEY = 'kuboland.save.v1';
export const VERSION = '1.10.8';
// Məxfilik siyasəti və hesab silmə səhifələri (GitHub Pages; tools/gen-legal.py yaradır)
export const SITE_URL = 'https://elnur11calalov.github.io/kuboland/';
export const PRIVACY_URL = SITE_URL + 'privacy.html';

// Fiqurlar: [ad, nümunə, çəki, səviyyə(tier)]
// tier 0 = çox kiçik, 3 = böyük/çətin
const SHAPE_DEFS = [
  ['dot', ['#'], 2.5, 0],
  ['i2h', ['##'], 5, 0],
  ['i2v', ['#', '#'], 5, 0],
  ['i3h', ['###'], 6, 1],
  ['i3v', ['#', '#', '#'], 6, 1],
  ['i4h', ['####'], 4.5, 2],
  ['i4v', ['#', '#', '#', '#'], 4.5, 2],
  ['i5h', ['#####'], 2.6, 3],
  ['i5v', ['#', '#', '#', '#', '#'], 2.6, 3],
  ['o2', ['##', '##'], 6.5, 1],
  ['o3', ['###', '###', '###'], 1.8, 3],
  ['r23', ['###', '###'], 2.8, 2],
  ['r32', ['##', '##', '##'], 2.8, 2],
  ['l3a', ['#.', '##'], 4, 1],
  ['l3b', ['.#', '##'], 4, 1],
  ['l3c', ['##', '#.'], 4, 1],
  ['l3d', ['##', '.#'], 4, 1],
  ['l4a', ['#.', '#.', '##'], 2.4, 2],
  ['l4b', ['.#', '.#', '##'], 2.4, 2],
  ['l4c', ['##', '#.', '#.'], 2.4, 2],
  ['l4d', ['##', '.#', '.#'], 2.4, 2],
  ['l4e', ['###', '#..'], 2.4, 2],
  ['l4f', ['###', '..#'], 2.4, 2],
  ['l4g', ['#..', '###'], 2.4, 2],
  ['l4h', ['..#', '###'], 2.4, 2],
  ['t1', ['###', '.#.'], 2.6, 2],
  ['t2', ['.#.', '###'], 2.6, 2],
  ['t3', ['#.', '##', '#.'], 2.6, 2],
  ['t4', ['.#', '##', '.#'], 2.6, 2],
  ['s1', ['.##', '##.'], 1.9, 2],
  ['s2', ['##.', '.##'], 1.9, 2],
  ['s3', ['#.', '##', '.#'], 1.9, 2],
  ['s4', ['.#', '##', '#.'], 1.9, 2],
  ['L5a', ['#..', '#..', '###'], 1.6, 3],
  ['L5b', ['..#', '..#', '###'], 1.6, 3],
  ['L5c', ['###', '#..', '#..'], 1.6, 3],
  ['L5d', ['###', '..#', '..#'], 1.6, 3],
  ['d2a', ['#.', '.#'], 1.2, 1],
  ['d2b', ['.#', '#.'], 1.2, 1],
];

function buildShape([id, pattern, weight, tier], index) {
  const h = pattern.length;
  const w = Math.max(...pattern.map((r) => r.length));
  const cells = [];
  const rows = new Uint8Array(h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (pattern[y][x] === '#') {
        cells.push([x, y]);
        rows[y] |= 1 << x;
      }
    }
  }
  return { id, index, w, h, cells, rows, size: cells.length, weight, tier };
}

export const SHAPES = SHAPE_DEFS.map(buildShape);
export const SHAPE_BY_ID = Object.fromEntries(SHAPES.map((s) => [s.id, s]));

// ─── Xal sistemi ───
export const LINE_SCORE = [0, 100, 250, 450, 700, 1000, 1350, 1750, 2200];
export const PERFECT_BONUS = 1500;
export const COMBO_LIFE = 3; // seriya neçə boş gedişə dözür

export function lineScore(lines) {
  if (lines < LINE_SCORE.length) return LINE_SCORE[lines];
  return LINE_SCORE[LINE_SCORE.length - 1] + (lines - LINE_SCORE.length + 1) * 500;
}
// Seriya vurğusu x5-də dayanır (seriya 9+): liderbordda xalların ağlabatan həddi olsun
export const MAX_COMBO_MULT = 5;
export function comboMultiplier(combo) {
  return combo <= 1 ? 1 : Math.min(MAX_COMBO_MULT, 1 + (combo - 1) * 0.5);
}

// ─── Gücləndiricilər ───
export const BOOSTERS = {
  undo: { price: 60 },
  bomb: { price: 120 },
  refresh: { price: 80 },
};
export const REVIVE_PRICE = 150;

// ─── Gündəlik çağırış seriyası ───
// Qoruyucu: bir buraxılmış günü avtomatik "xilas edir" (seriya qırılmır, amma artmır da)
export const FREEZE_MAX = 2; // eyni anda ən çox
export const FREEZE_PRICE = 200; // kristal
export const FREEZE_EVERY = 7; // hər 7 günlük seriyada 1 pulsuz qoruyucu

// ─── Dostunu dəvət et ───
// Dəvət olunan (yeni oyunçu) linklə gəlib INVITE_GAMES oyun oynayanda INVITE_GIFT alır;
// Google ilə daxil olanda dəvət edən INVITE_REWARD alır (ən çox INVITE_MAX dost üçün)
export const INVITE_GAMES = 3;
export const INVITE_GIFT = 50;
export const INVITE_REWARD = 80;
export const INVITE_MAX = 20;

// ─── Temalar ───
// style: gem | bead | neon | candy
export const THEMES = [
  {
    id: 'prism',
    amb: 'stars',
    price: 0,
    style: 'gem',
    dark: true,
    bg: ['#2b1466', '#130a3a', '#07051a'],
    orbs: ['#7b3cff', '#ff3d9a', '#22c7ff'],
    board: { panel: 'rgba(12,8,40,0.72)', border: 'rgba(170,140,255,0.28)', socket: 'rgba(255,255,255,0.045)', socketHi: 'rgba(255,255,255,0.06)', cell: 'rgba(150,130,255,0.11)', line: 'rgba(190,170,255,0.24)' },
    colors: ['#ff3d6e', '#ff8a2b', '#ffd23f', '#2fe39a', '#27d3f5', '#4f7bff', '#b65cff'],
    accent: '#b77bff',
  },
  {
    id: 'bead',
    amb: 'bubbles',
    price: 400,
    style: 'bead',
    dark: true,
    bg: ['#0f4c5c', '#0a2a3a', '#041219'],
    orbs: ['#1fd1b5', '#ffb347', '#3a8bff'],
    board: { panel: 'rgba(2,20,28,0.7)', border: 'rgba(120,230,220,0.25)', socket: 'rgba(255,255,255,0.05)', socketHi: 'rgba(255,255,255,0.05)', cell: 'rgba(120,230,220,0.10)', line: 'rgba(140,240,230,0.22)' },
    colors: ['#ff4f5e', '#ff9b3d', '#ffe14d', '#4ee38a', '#3fd6ff', '#5b8cff', '#d16bff'],
    accent: '#3fe0c5',
  },
  {
    id: 'neon',
    amb: 'grid',
    price: 800,
    style: 'neon',
    dark: true,
    bg: ['#140a2a', '#07060f', '#000000'],
    orbs: ['#ff00d4', '#00e5ff', '#7c4dff'],
    board: { panel: 'rgba(5,4,14,0.85)', border: 'rgba(0,229,255,0.35)', socket: 'rgba(124,77,255,0.08)', socketHi: 'rgba(0,229,255,0.05)', cell: 'rgba(124,77,255,0.14)', line: 'rgba(0,229,255,0.28)' },
    colors: ['#ff2e7e', '#ff8c1a', '#f8ff2e', '#2bff88', '#00e5ff', '#3d7bff', '#d433ff'],
    accent: '#00e5ff',
  },
  {
    id: 'candy',
    amb: 'sugar',
    price: 1200,
    style: 'candy',
    dark: false,
    bg: ['#ffc4e1', '#d9c2ff', '#a9c8ff'],
    orbs: ['#ffffff', '#ff8fc8', '#8fd8ff'],
    board: { panel: 'rgba(255,255,255,0.42)', border: 'rgba(255,255,255,0.8)', socket: 'rgba(120,80,170,0.10)', socketHi: 'rgba(255,255,255,0.35)', cell: 'rgba(120,80,170,0.13)', line: 'rgba(255,255,255,0.8)' },
    colors: ['#ff5f8f', '#ff9f5a', '#ffcf3f', '#4fd98b', '#45c8f0', '#7f8cff', '#c27bff'],
    accent: '#ff5fa2',
  },
  {
    id: 'ocean',
    amb: 'bubbles',
    price: 1600,
    style: 'drop',
    dark: true,
    bg: ['#0b5ea8', '#063766', '#021327'],
    orbs: ['#00c2ff', '#00ffc3', '#3b5bff'],
    board: { panel: 'rgba(2,18,40,0.66)', border: 'rgba(110,210,255,0.3)', socket: 'rgba(255,255,255,0.05)', socketHi: 'rgba(160,230,255,0.06)', cell: 'rgba(120,200,255,0.11)', line: 'rgba(140,215,255,0.24)' },
    colors: ['#ff7a6b', '#f7c46c', '#5ff0b5', '#22e0e0', '#36a9ff', '#3d5cff', '#c3a6ff'],
    accent: '#33d9ff',
  },
  {
    id: 'sunset',
    amb: 'fireflies',
    price: 2200,
    style: 'stripe',
    dark: true,
    bg: ['#ff7a59', '#a3305f', '#2a0d3a'],
    orbs: ['#ffd166', '#ff4f8b', '#8a4dff'],
    board: { panel: 'rgba(40,8,40,0.62)', border: 'rgba(255,200,160,0.35)', socket: 'rgba(255,255,255,0.06)', socketHi: 'rgba(255,220,200,0.06)', cell: 'rgba(255,200,180,0.11)', line: 'rgba(255,210,190,0.24)' },
    colors: ['#ff3d68', '#ff7b3a', '#ffc23a', '#4fe0a0', '#42c8ff', '#7a5cff', '#ff4fd8'],
    accent: '#ffb36b',
  },
  {
    id: 'royal',
    amb: 'gold',
    price: 3500,
    style: 'jewel',
    dark: true,
    bg: ['#3a2a10', '#16110a', '#050403'],
    orbs: ['#ffcf4a', '#ff9a3c', '#fff2b0'],
    board: { panel: 'rgba(18,13,6,0.78)', border: 'rgba(255,207,74,0.45)', socket: 'rgba(255,214,120,0.06)', socketHi: 'rgba(255,230,160,0.06)', cell: 'rgba(255,214,120,0.10)', line: 'rgba(255,214,120,0.26)' },
    colors: ['#e0115f', '#ff9f1c', '#ffd23f', '#00c47a', '#3fd6e0', '#2a5cff', '#9b4dff'],
    accent: '#ffcf4a',
  },
  // ─── Mərhələ 4: yeni temalar (şüşə və piksel üslubları ilə) ───
  {
    id: 'forest',
    amb: 'fireflies',
    price: 2400,
    style: 'leaf',
    dark: true,
    bg: ['#1f5a3a', '#0e2f22', '#04140d'],
    orbs: ['#3dff9a', '#c8ff4d', '#1fd1b5'],
    board: { panel: 'rgba(4,22,14,0.7)', border: 'rgba(120,255,170,0.3)', socket: 'rgba(255,255,255,0.05)', socketHi: 'rgba(180,255,200,0.05)', cell: 'rgba(120,255,170,0.1)', line: 'rgba(150,255,190,0.24)' },
    colors: ['#e8475f', '#f08a3a', '#f2cf3a', '#5cd65c', '#2fbf9f', '#4f86e8', '#a874e8'],
    accent: '#5bf08a',
  },
  {
    id: 'aurora',
    amb: 'aurora',
    price: 2800,
    style: 'glass',
    dark: true,
    bg: ['#0d3b4f', '#0a1a33', '#03050f'],
    orbs: ['#3dffc8', '#7b5cff', '#ff5fd2'],
    board: { panel: 'rgba(3,12,26,0.72)', border: 'rgba(100,255,220,0.32)', socket: 'rgba(255,255,255,0.05)', socketHi: 'rgba(120,255,230,0.05)', cell: 'rgba(110,240,220,0.1)', line: 'rgba(130,255,230,0.24)' },
    colors: ['#ff5fa8', '#ffa64d', '#e8ff6b', '#3dffb0', '#3de0ff', '#7b8cff', '#c06bff'],
    accent: '#5cffd6',
  },
  {
    id: 'arcade',
    amb: 'pixels',
    price: 3000,
    style: 'pixel',
    dark: true,
    bg: ['#1a1446', '#0b0a24', '#000000'],
    orbs: ['#ff2e88', '#2ef2ff', '#ffe600'],
    board: { panel: 'rgba(6,5,20,0.86)', border: 'rgba(255,230,0,0.4)', socket: 'rgba(80,90,255,0.1)', socketHi: 'rgba(255,255,255,0.04)', cell: 'rgba(90,100,255,0.14)', line: 'rgba(255,230,0,0.26)' },
    colors: ['#ff3355', '#ff8c1a', '#ffe600', '#33ff66', '#33ccff', '#3d6bff', '#cc33ff'],
    accent: '#ffe600',
  },
  {
    id: 'lava',
    amb: 'embers',
    price: 3200,
    style: 'magma',
    dark: true,
    bg: ['#5a1208', '#2a0805', '#0a0202'],
    orbs: ['#ff4d00', '#ffb800', '#ff006a'],
    board: { panel: 'rgba(24,4,2,0.76)', border: 'rgba(255,120,40,0.42)', socket: 'rgba(255,140,80,0.06)', socketHi: 'rgba(255,200,150,0.05)', cell: 'rgba(255,120,60,0.11)', line: 'rgba(255,150,80,0.26)' },
    colors: ['#ff2a3d', '#ff6a00', '#ffc400', '#9bff3a', '#29e0ff', '#4f6bff', '#d24dff'],
    accent: '#ff7a1a',
  },
  {
    id: 'sakura',
    amb: 'petals',
    price: 3400,
    style: 'petal',
    dark: false,
    bg: ['#ffe3ee', '#ffc9de', '#f5a3c5'],
    orbs: ['#ffffff', '#ff9cc2', '#ffe9a8'],
    board: { panel: 'rgba(255,255,255,0.45)', border: 'rgba(255,255,255,0.85)', socket: 'rgba(200,80,130,0.10)', socketHi: 'rgba(255,255,255,0.35)', cell: 'rgba(200,80,130,0.12)', line: 'rgba(255,255,255,0.85)' },
    colors: ['#ff5c8a', '#ff9a76', '#ffd36b', '#8ddc8a', '#7cc8f0', '#9c9cff', '#d78cff'],
    accent: '#ff5f97',
  },
  {
    id: 'frost',
    amb: 'snow',
    price: 3800,
    style: 'ice',
    dark: true,
    bg: ['#2a6f9e', '#123a5e', '#06162b'],
    orbs: ['#bff4ff', '#7fd3ff', '#ffffff'],
    board: { panel: 'rgba(6,26,48,0.62)', border: 'rgba(200,240,255,0.45)', socket: 'rgba(255,255,255,0.06)', socketHi: 'rgba(220,245,255,0.06)', cell: 'rgba(190,235,255,0.12)', line: 'rgba(210,245,255,0.28)' },
    colors: ['#ff8fab', '#ffbf7a', '#fff08a', '#8affd0', '#8ae8ff', '#8fb0ff', '#d0a8ff'],
    accent: '#9fe8ff',
  },
  {
    id: 'galaxy',
    amb: 'galaxy',
    price: 4500,
    style: 'cosmic',
    dark: true,
    bg: ['#2d0b4e', '#0d0630', '#000008'],
    orbs: ['#ff3df2', '#3d5cff', '#00e1ff'],
    board: { panel: 'rgba(4,2,16,0.86)', border: 'rgba(255,90,245,0.38)', socket: 'rgba(120,90,255,0.08)', socketHi: 'rgba(255,120,250,0.05)', cell: 'rgba(140,100,255,0.14)', line: 'rgba(255,110,245,0.28)' },
    colors: ['#ff3d8b', '#ff8a3d', '#ffe83d', '#3dff9e', '#3de8ff', '#5c6bff', '#ff3df2'],
    accent: '#ff7af6',
  },
];
export const THEME_BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));

// ─── Səs paketləri (Mərhələ 4) — hamısı Web Audio ilə sintez olunur (audio.js: PACKS) ───
export const SOUND_PACKS = [
  { id: 'prism', price: 0 },
  { id: 'crystal', price: 600 },
  { id: 'musicbox', price: 800 },
  { id: 'marimba', price: 900 },
  { id: 'arcade', price: 1200 },
  { id: 'zen', price: 1500 },
  { id: 'cosmic', price: 1800 },
  { id: 'synth', price: 2000 },
];
export const SOUND_BY_ID = Object.fromEntries(SOUND_PACKS.map((p) => [p.id, p]));

// ─── Lövhə görünüşləri (Mərhələ 4) — renderer.js: BOARD_SKINS ───
// "theme" — temanın öz lövhəsi (pulsuz); qalanları istənilən tema ilə birləşir
export const BOARDS = [
  { id: 'theme', price: 0 },
  { id: 'glass', price: 700 },
  { id: 'wood', price: 900 },
  { id: 'neon', price: 1100 },
  { id: 'marble', price: 1300 },
  { id: 'ice', price: 1500 },
  { id: 'metal', price: 1700 },
  { id: 'space', price: 2000 },
  { id: 'gold', price: 2600 },
];
export const BOARD_BY_ID = Object.fromEntries(BOARDS.map((b) => [b.id, b]));

// ─── Xətt təmizləmə effektləri (hissəciklər) — effects.js ───
export const EFFECTS = [
  { id: 'classic', price: 0 },
  { id: 'confetti', price: 600 },
  { id: 'bubbles', price: 800 },
  { id: 'petals', price: 900 },
  { id: 'pixels', price: 1000 },
  { id: 'hearts', price: 1200 },
  { id: 'flames', price: 1500 },
  { id: 'stardust', price: 1800 },
  { id: 'fireworks', price: 2400 },
];
export const EFFECT_BY_ID = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));

// ─── Səviyyə sistemi ───
export function xpForLevel(level) {
  // level → növbəti səviyyəyə qədər lazım olan XP
  return Math.round(120 * Math.pow(level, 1.35));
}

// ─── Kristal iqtisadiyyatı ───
// Kristal az-az qazanılır: gələcəkdə reklam, kristal paketi və abunəlik gələndə oyunçunun
// əlində lazımından çox kristal yığılıb qalmasın. Hədəf: adi oyunçu gündə ~300 kristal
// (ucuz element ~2 günə, bütün kolleksiya ~7 aya). Rəqəm dəyişəndə `node tools/gem-economy.mjs`
// işlət: gündəlik qazancı göstərir; həddi tests/economy.test.mjs yoxlayır.
export const DAILY_BONUS = 20; // günün ilk gündəlik çağırışı
export const GAME_GEMS_MAX = 40; // bir oyundan ən çox
// points — oyun içində yığılan xal (hər xətt 1, 3+ kombo +1, tam təmizləmə +10)
export function gameGems(points, score) {
  return Math.min(GAME_GEMS_MAX, Math.floor(points / 5 + score / 2500));
}
// Səyahətdə səviyyə mükafatının üstünə gələn xal payı
export function journeyScoreGems(score) {
  return Math.min(10, Math.floor(score / 3000));
}
// Oyunçu səviyyəsi artanda
export function levelUpGems(level) {
  return Math.min(60, 10 + level);
}

// ─── Gündəlik giriş mükafatları (7 gün) ───
export const DAILY_REWARDS = [
  { coins: 10 },
  { coins: 15 },
  { bomb: 1 },
  { coins: 20 },
  { undo: 1, refresh: 1 },
  { coins: 30 },
  { coins: 50, bomb: 1, undo: 1, refresh: 1 },
];

// ─── Gündəlik missiya şablonları ───
// Hədəflər bot simulyasiyası ilə yoxlanılıb (300 oyun): gündəlik tapşırıq 1–4 adi oyunda bitə bilməlidir.
// "Taxtanı tam təmizlə" (100 oyundan ~2-də) və "bir gedişdə 3+ xətt" (oyun başına ~0.3) gündəlik üçün
// çox çətin idi — onlar yalnız həftəlik tapşırıqlarda və uğurlarda qalır.
//   double    — bir gedişdə 2+ xətt (oyun başına orta ~5)
//   linesGame — BİR oyunda N xətt (seriya yox, bacarıq hədəfi)
//   dailyc    — gündəlik çağırışı bitir (həmişə mümkündür: hər yerli gündə yeni çağırış açılır)
export const MISSION_TEMPLATES = [
  { type: 'lines', goals: [15, 25, 40], reward: [10, 15, 25] },
  { type: 'combo', goals: [3, 5, 7], reward: [10, 20, 30] },
  { type: 'score', goals: [2500, 5000, 9000], reward: [10, 20, 30] },
  { type: 'double', goals: [2, 4, 7], reward: [10, 18, 28] },
  { type: 'blocks', goals: [120, 250, 400], reward: [8, 15, 25] },
  { type: 'games', goals: [2, 3, 5], reward: [8, 12, 20] },
  { type: 'linesGame', goals: [12, 20, 30], reward: [10, 20, 30] },
  { type: 'dailyc', goals: [1, 1, 1], reward: [12, 15, 18] },
  { type: 'advlv', goals: [1, 2, 3], reward: [10, 15, 25] },
];
// Gündəlik tapşırıqlarda olmamalı növlər (çox nadir hadisələr) — test yoxlayır
export const DAILY_TOO_RARE = ['perfect', 'multi'];

// ─── Həftəlik tapşırıqlar (Mərhələ 4) — bazar ertəsindən bazar ertəsinə (yerli vaxt) ───
// Gündəlik tapşırıqlardan ayrıdır: daha böyük hədəflər, daha böyük mükafat, hamısı bitəndə sandıq.
// "dailyc" — gündəlik çağırışı bitir, "dmiss" — gündəlik tapşırıq mükafatı götür
export const WEEKLY_TEMPLATES = [
  { type: 'lines', goals: [150, 250, 400], reward: [30, 45, 65] },
  { type: 'games', goals: [10, 18, 28], reward: [25, 35, 50] },
  { type: 'score', goals: [8000, 15000, 25000], reward: [30, 50, 75] },
  { type: 'combo', goals: [6, 8, 10], reward: [30, 45, 65] },
  // 3+ xətt birdən: oyun başına ~0.3 dəfə — həftəyə 2/4/6 (əvvəl 6/12/20 idi, demək olar mümkünsüz)
  { type: 'multi', goals: [2, 4, 6], reward: [30, 45, 65] },
  // Taxtanı tam təmizləmək çox nadirdir — həftədə 1 dəfə kifayətdir (əvvəl 2/4/6 idi)
  { type: 'perfect', goals: [1, 1, 1], reward: [40, 50, 60] },
  { type: 'blocks', goals: [1200, 2000, 3200], reward: [25, 35, 50] },
  { type: 'dailyc', goals: [2, 4, 6], reward: [30, 50, 75] },
  { type: 'dmiss', goals: [6, 10, 15], reward: [30, 45, 70] },
  { type: 'advlv', goals: [5, 8, 12], reward: [35, 50, 75] },
];
export const WEEKLY_COUNT = 5;
// Bütün həftəlik tapşırıqlar alınanda açılan sandıq
export const WEEKLY_CHEST = { coins: 100, bomb: 2, undo: 2, refresh: 2 };

// ─── Uğurlar (achievements) — data-driven ───
// Hər qrup bir göstəricini (metric) izləyir; səviyyələr: [hədəf, kristal, XP].
// Uğurun id-si: "<qrup>_<səviyyə>" (məs. "combo_2"). Adlar i18n-də: ach_<qrup>, achd_<qrup>.
export const ACHIEVEMENT_GROUPS = [
  { id: 'games', metric: 'games', icon: 'games', color: '#4f8bff', tiers: [[1, 10, 50], [25, 20, 150], [100, 50, 400], [500, 120, 1000]] },
  { id: 'score', metric: 'best', icon: 'score', color: '#ffb020', tiers: [[2000, 10, 80], [10000, 25, 200], [30000, 60, 500], [75000, 150, 1200]] },
  { id: 'lines', metric: 'lines', icon: 'lines', color: '#1fc3ff', tiers: [[50, 10, 60], [500, 25, 200], [2500, 60, 500], [10000, 150, 1200]] },
  { id: 'combo', metric: 'bestCombo', icon: 'combo', color: '#ff5a36', tiers: [[3, 10, 60], [6, 25, 180], [10, 60, 450], [15, 120, 1000]] },
  { id: 'multi', metric: 'maxLines', icon: 'multi', color: '#a65bff', tiers: [[2, 10, 50], [3, 15, 120], [4, 40, 300], [5, 100, 800]] },
  { id: 'perfect', metric: 'perfect', icon: 'perfect', color: '#16d39a', tiers: [[1, 15, 120], [10, 50, 400], [50, 120, 1000]] },
  { id: 'daily', metric: 'dailyDays', icon: 'daily', color: '#3a86ff', tiers: [[1, 10, 80], [7, 30, 250], [30, 100, 800], [100, 250, 2000]] },
  { id: 'streak', metric: 'loginStreak', icon: 'streak', color: '#ff4f8b', tiers: [[3, 15, 100], [7, 40, 300], [30, 150, 1200]] },
  { id: 'level', metric: 'level', icon: 'level', color: '#f5b400', tiers: [[5, 15, 0], [10, 40, 0], [25, 100, 0], [50, 250, 0]] },
  { id: 'themes', metric: 'themes', icon: 'themes', color: '#c062ff', tiers: [[2, 15, 100], [4, 40, 300], [7, 120, 1000], [12, 250, 2000]] },
  { id: 'sounds', metric: 'sounds', icon: 'sounds', color: '#e64fd8', tiers: [[2, 15, 120], [4, 50, 400], [6, 120, 1000], [8, 250, 2000]] },
  { id: 'decor', metric: 'decor', icon: 'decor', color: '#2ec4ff', tiers: [[1, 15, 120], [4, 50, 400], [8, 120, 1000], [14, 300, 2200]] },
  { id: 'weekly', metric: 'weekly', icon: 'weekly', color: '#ff8a1f', tiers: [[3, 20, 150], [15, 60, 500], [50, 200, 1500]] },
  { id: 'journey', metric: 'stars', icon: 'journey', color: '#12c98f', tiers: [[10, 15, 120], [50, 50, 400], [150, 120, 1000], [300, 300, 2200]] },
  { id: 'time', metric: 'hours', icon: 'time', color: '#14c4b4', tiers: [[1, 15, 100], [10, 50, 400], [50, 150, 1200]] },
  { id: 'social', metric: 'friends', icon: 'social', color: '#ff6f91', tiers: [[1, 20, 120], [5, 50, 350]] },
];
