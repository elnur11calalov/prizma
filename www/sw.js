// Service Worker — oyunu tam oflayn işlədir
// Keşin adı hər veb yerləşdirməsində avtomatik dəyişir (pages.yml commit SHA-sını yazır) —
// köhnə versiyanın faylları brauzerdə qalmır
const CACHE = 'kuboland-v1.10.8';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/main.js',
  'js/config.js',
  'js/board.js',
  'js/generator.js',
  'js/renderer.js',
  'js/particles.js',
  'js/game.js',
  'js/effects.js',
  'js/preview.js',
  'js/adventure.js',
  'js/levels.js',
  'js/levels-data.js',
  'js/game-adv.js',
  'js/ui-journey.js',
  'js/ui.js',
  'js/icons.js',
  'js/avatars.js',
  'js/audio.js',
  'js/haptics.js',
  'js/storage.js',
  'js/progress.js',
  'js/i18n.js',
  'js/dom.js',
  'js/ui-profile.js',
  'js/names.js',
  'js/auth-errors.js',
  'js/social.js',
  'js/share.js',
  'js/services/analytics.js',
  'js/services/reminders.js',
  'js/services/invites.js',
  'js/invite.js',
  'js/ui-social.js',
  'js/services/leaderboard.js',
  'js/achievements.js',
  'js/services/achievements.js',
  'js/sync-merge.js',
  'js/profile-model.js',
  'js/firebase-config.js',
  'js/services/rewards.js',
  'js/services/ads.js',
  'js/ads-config.js',
  'js/services/firebase.js',
  'js/services/auth.js',
  'js/services/cloud-sync.js',
  'vendor/firebase.js',
  'fonts/nunito-latin-wght-normal.woff2',
  'fonts/nunito-latin-ext-wght-normal.woff2',
  'fonts/nunito-cyrillic-wght-normal.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' — quraşdırma brauzerin köhnə HTTP keşindən deyil, serverdən yükləyir
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Əvvəlcə şəbəkə (həmişə ən yeni versiya), oflayn olanda keş (network-first).
// cache: 'no-cache' — brauzerin HTTP keşi də yoxlanılır (GitHub Pages 10 dəqiqəlik keş verir),
// fayl dəyişməyibsə server qısa 304 cavabı qaytarır.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then((cache) =>
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cache.match(req, { ignoreSearch: true }).then((hit) => hit || cache.match('index.html')))
    )
  );
});

// Səhifə yeni versiyanı dərhal aktivləşdirməyi xahiş edə bilər
self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});
