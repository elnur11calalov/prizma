// Giriş nöqtəsi: modulları birləşdirir, ayarları tətbiq edir, həyat dövrünü idarə edir
import { THEME_BY_ID } from './config.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { audio } from './audio.js';
import { haptics } from './haptics.js';
import { progress } from './progress.js';
import { setLang, detectLang, t } from './i18n.js';
import { cloud } from './services/cloud-sync.js';
import { achievements } from './services/achievements.js';
import { rewards } from './services/rewards.js';
import { createAdMobAdapter } from './services/ads.js';
import { analytics } from './services/analytics.js';
import { reminders } from './services/reminders.js';
import { storage } from './storage.js';
import { parseChallenge, stripChallengeParams, saveChallenge } from './share.js';
import { parseInvite, stripInviteParams } from './invite.js';
import { invites } from './services/invites.js';
import { esc } from './dom.js';

const $ = (s) => document.querySelector(s);
const app = $('#app');
const canvas = $('#game');
const ui = new UI();
const game = new Game(canvas, ui);
// Sazlama qapısı — yalnız kompüterdə yerli serverdə (testlər, e2e). Canlı saytda və Android tətbiqində
// (o da "localhost"dan açılır) yoxdur: konsoldan xalı/kristalı dəyişib liderborda yazmaq olmasın.
const DEV_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$|\.test$/.test(location.hostname);
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
// ?emu=1 — e2e testi (Firebase emulyatoru, tətbiq təqlid olunur); real APK-da ünvan sətri yoxdur
const EMU = new URLSearchParams(location.search).has('emu');
if (DEV_HOST && (!NATIVE || EMU)) window.__kuboland = { game, ui, progress };

// ─── Ayarlar ───
const S = progress.settings;
setLang(S.lang || detectLang());
audio.setSfx(S.sfx);
audio.musicOn = S.music;
haptics.setEnabled(S.vibration);

// ─── Temanın canlı atmosferi (fonda yüngül CSS animasiyaları) ───
// Yalnız transform/opacity animasiya olunur (GPU) — kadr başına yenidən çəkilmə yoxdur.
const AMB_COUNT = { snow: 26, petals: 16, embers: 22, fireflies: 16, bubbles: 14, pixels: 16, stars: 10, galaxy: 18, gold: 18, sugar: 16, aurora: 0, grid: 0 };
let appliedAmb = null;
function applyAmbience(kind) {
  const el = $('#amb');
  if (!el || appliedAmb === kind) return;
  appliedAmb = kind;
  el.dataset.amb = kind || '';
  const n = AMB_COUNT[kind] || 0;
  let html = '';
  for (let i = 0; i < n; i++) {
    const x = (Math.random() * 100).toFixed(1);
    const dx = ((Math.random() - 0.5) * 30).toFixed(1);
    const s = (0.6 + Math.random() * 0.9).toFixed(2);
    const d = (8 + Math.random() * 10).toFixed(1);
    const dl = (-Math.random() * 18).toFixed(1);
    const y = (Math.random() * 100).toFixed(1);
    const c = 1 + (i % 6);
    html += `<i style="--x:${x}vw;--dx:${dx}vw;--s:${s};--d:${d}s;--dl:${dl}s;--y:${y}vh" class="c${c}"></i>`;
  }
  if (kind === 'aurora') html = '<b class="au1"></b><b class="au2"></b><b class="au3"></b>';
  if (kind === 'grid') html = '<b class="grid"><span></span></b><b class="sun"></b>';
  if (kind === 'galaxy' || kind === 'stars') html += '<b class="shoot s1"></b><b class="shoot s2"></b>';
  el.innerHTML = html;
}

let appliedTheme = null;
function applyTheme(id, force = false) {
  const th = THEME_BY_ID[id] || THEME_BY_ID.prism;
  // Eyni tema təkrar tətbiq olunmur (sinxron hadisələri ekranı titrətməsin)
  if (!force && appliedTheme === th.id) return;
  appliedTheme = th.id;
  const r = document.documentElement.style;
  r.setProperty('--bg1', th.bg[0]);
  r.setProperty('--bg2', th.bg[1]);
  r.setProperty('--bg3', th.bg[2]);
  r.setProperty('--orb1', th.orbs[0]);
  r.setProperty('--orb2', th.orbs[1]);
  r.setProperty('--orb3', th.orbs[2]);
  r.setProperty('--accent', th.accent);
  document.documentElement.dataset.light = th.dark ? '0' : '1';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = th.bg[1];
  applyAmbience(th.amb);
  game.setTheme(th);
}

function applyMotion(v) {
  document.documentElement.classList.toggle('reduced', !!v);
  game.renderer.reducedMotion = !!v;
}

applyTheme(progress.theme);
applyMotion(S.reducedMotion);
audio.setPack(progress.sound);
game.effect = progress.effect;
game.renderer.setBoardSkin(progress.board);
// Dəvət yoxlaması hesab dəyişəndə bir az gecikmə ilə (dinləyicidən əvvəl elan olunur — modul yüklənərkən də hadisə gələ bilər)
let inviteT = 0;
progress.on((type, data) => {
  if (type === 'levelup' && data) analytics.track('level_up', { level: data.level });
  if (type === 'games') ui.inviteNotice(invites.onGame());
  if (type === 'account') {
    invites.reset();
    clearTimeout(inviteT);
    inviteT = setTimeout(checkInvites, 1500);
  }
  if (type === 'theme') applyTheme(progress.theme);
  if (type === 'sound') audio.setPack(progress.sound);
  if (type === 'effect') game.effect = progress.effect;
  if (type === 'board') {
    game.renderer.setBoardSkin(progress.board);
    game.kick();
  }
  // Profil/hesab dəyişəndə (və ya başqa cihazdan məlumat gələndə) ana menyunun yalnız dəyişən hissələri yenilənir
  if ((type === 'profile' || type === 'account' || type === 'cloud' || type === 'coins') && ui.screen === 'home') ui._updateHome();
  if (type === 'cloud') {
    ui.updateCoins();
    ui.updateBoosters();
    if (game.state === 'play') ui.updateBest(Math.max(progress.best, game.score));
  }
});

// ─── Yerləşmə ───
let layoutQueued = false;
function relayout() {
  layoutQueued = false;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const top = $('#hud').getBoundingClientRect().bottom;
  const bottom = $('#boosters').getBoundingClientRect().top;
  game.layout(W, H, top, bottom);
  if (game.tutorial) game._showTutorialHand();
  // xilas kartı lövhənin üstündədir — ekran ölçüsü dəyişəndə yeri də dəyişir
  if (game.stuck) ui.updateStuck();
}
function queueLayout() {
  if (layoutQueued) return;
  layoutQueued = true;
  requestAnimationFrame(relayout);
}
ui.relayout = queueLayout;
window.addEventListener('resize', queueLayout);
window.addEventListener('orientationchange', () => setTimeout(queueLayout, 120));
if (window.visualViewport) window.visualViewport.addEventListener('resize', queueLayout);

// ─── Ekranlar ───
function enterGame() {
  app.dataset.mode = game.mode;
  ui.updateModeBadge();
  ui.showScreen('game');
  ui.updateBoosters();
  queueLayout();
  // HUD hündürlüyü rejimə görə dəyişir (Səyahət paneli) — yerləşməni bir az sonra yenidən yoxla
  setTimeout(queueLayout, 60);
}

// Klassik yarımçıq oyunu bitir (yaddaşdakı gündəlik oyuna toxunmadan).
// Oyun yalnız yaddaşda ola bilər (tətbiq yenidən açılıb, ya da arada başqa rejim oynanılıb) —
// əvvəl yüklənir ki, xalı rekorda, statistikaya və liderborda yazılsın, itməsin.
function abandonClassic() {
  const live = game.mode === 'classic' && game.score > 0; // yaddaşdakı oyun saxlanmışdan təzədir
  if (!live && game.hasSave('classic')) game.resumeSaved('classic');
  if (game.mode === 'classic') game.abandon();
}

const handlers = {
  // Klassik rejim
  play(forceNew = false, fromGameOver = false) {
    if (forceNew && !fromGameOver && game.hasSave('classic')) {
      ui.confirm(t('restartConfirm'), () => {
        abandonClassic();
        game.newGame('classic');
        enterGame();
      });
      return;
    }
    if (!fromGameOver) abandonClassic();
    game.newGame('classic');
    enterGame();
  },
  resume() {
    game.resumeSaved('classic');
    enterGame();
  },
  // Gündəlik çağırış (hesab üzrə gündə 1 cəhd): yarımçıq oyun varsa davam,
  // cəhd edilməyibsə — qaydalar təsdiqindən sonra başla, istifadə olunubsa — nəticə pəncərəsi
  playDaily() {
    const st = game.dailyState();
    if (st === 'resume') {
      game.resumeSaved('daily');
      enterGame();
    } else if (st === 'new') {
      ui.confirmDailyStart(() => {
        if (game.newGame('daily')) enterGame();
        else ui.openDailyDone();
      });
    } else ui.openDailyDone();
  },
  // Səyahət: səviyyəni başlat (resume — yaddaşdakı yarımçıq oyun)
  playAdv(n, resume = false) {
    if (game.mode === 'classic' && game.state === 'play') game.save();
    if (resume && game.hasSave('adv') && game.savedAdvLevel() === n) game.resumeSaved('adv');
    else {
      game.clearSave('adv');
      game.newGame('adv', n);
    }
    enterGame();
  },
  // Səyahət xəritəsinə qayıt
  advMap() {
    game.quitToMenu();
    app.dataset.mode = 'classic';
    ui.updateAdvHud();
    ui.showScreen('journey');
  },
  // Oyun sonundan "Yenidən oyna" / "Klassik oyna" — klassik rejimdə (gündəlik çağırış təkrarlanmır).
  // Gündəlik çağırışdan sonra yaddaşda yarımçıq klassik oyun varsa, o davam etdirilir —
  // yeni oyun onun üstünə yazılıb silinməsin.
  playAgain() {
    if (game.mode !== 'classic' && game.hasSave('classic')) game.resumeSaved('classic');
    else game.newGame('classic');
    enterGame();
  },
  restart() {
    if (game.isDaily) {
      ui.toast(t('dailyOneTry'));
      return;
    }
    if (game.mode === 'adv') {
      const n = game.level.n;
      game.advGiveUp();
      game.newGame('adv', n);
      enterGame();
      return;
    }
    game.abandon();
    game.newGame('classic');
    enterGame();
  },
  revive() {
    game.revive();
  },
  home() {
    // Səyahətdən çıxanda xəritəyə qayıdılır (oyun yadda saxlanılır)
    if (game.mode === 'adv' && ui.screen === 'game') {
      handlers.advMap();
      return;
    }
    game.quitToMenu();
    ui.showScreen('home');
  },
  setting(key, value) {
    progress.settings[key] = value;
    progress.save();
    if (key === 'sfx') audio.setSfx(value);
    if (key === 'music') audio.setMusic(value);
    if (key === 'vibration') {
      haptics.setEnabled(value);
      if (value) haptics.medium();
    }
    if (key === 'reducedMotion') applyMotion(value);
    if (key === 'analytics') analytics.setEnabled(value);
    if (key === 'reminder' || key === 'reminderHour') reminders.reschedule();
    if (key === 'lang') {
      setLang(value);
      analytics.setLang(value);
      reminders.reschedule();
      ui.refreshTexts();
      game.renderer.cache.clear();
    }
  },
  resetAll() {
    game.abandon();
    progress.reset();
    applyTheme(progress.theme);
    audio.setPack(progress.sound);
    game.effect = progress.effect;
    game.renderer.setBoardSkin(progress.board);
    ui.updateCoins();
    ui.updateBoosters();
    ui.showScreen('home');
  },
};

ui.attach(game, handlers);

// Bulud sinxronu: fon prosesi — oyun heç vaxt onu gözləmir
cloud.on((status) => {
  ui.updateSyncStatus();
  if (status === 'synced') checkInvites();
});
cloud.init({ askConflict: (local, remote) => ui.askConflict(local, remote) });

// Uğurlar: göstəricilər dəyişəndə yoxlanılır, yeni açılanlar bildirilir
achievements.on((type, data) => {
  if (type === 'unlocked') ui.achievementToast(data);
});
achievements.init();
ui.refreshTexts();

// ─── Həyat dövrü: arxa plana keçəndə yadda saxla, səsi dayandır ───
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    game.save();
    progress.save(true);
    audio.suspend();
  } else {
    audio.resume();
    game.kick();
  }
});
window.addEventListener('pagehide', () => {
  game.save();
  progress.save(true);
});

// İlk toxunuşda səsi aç
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true, passive: true });

// iOS-da iki barmaqla böyütmə / uzun basma menyusunu blokla
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

// ─── Capacitor (mobil tətbiq) ───
const Cap = window.Capacitor;
if (Cap && Cap.isNativePlatform && Cap.isNativePlatform()) {
  document.documentElement.classList.add('native');
  try {
    const App = (Cap.Plugins && Cap.Plugins.App) || Cap.registerPlugin('App');
    App.addListener('backButton', () => {
      if (!ui.back()) App.minimizeApp ? App.minimizeApp() : App.exitApp();
    });
    App.addListener('pause', () => {
      game.save();
      progress.save(true);
      audio.suspend();
    });
    App.addListener('resume', () => {
      audio.resume();
      checkInvites();
      // tətbiq fonda gün dəyişibsə: qoruyucu, ana menyu, xatırlatmalar
      checkStreak();
      if (ui.screen === 'home') ui.renderHome();
      reminders.reschedule();
    });
  } catch {
    /* plugin yoxdur */
  }
  // Reklam (AdMob): yalnız mobil tətbiqdə. Razılıq (UMP) və ilk reklamın yüklənməsi arxa planda.
  try {
    const ads = createAdMobAdapter(Cap, { pauseAudio: () => audio.suspend(), resumeAudio: () => audio.resume() });
    rewards.setAdsAdapter(ads);
    ads.onChange(() => ui.onAdsChange && ui.onAdsChange());
    setTimeout(() => ads.init(), 1200);
  } catch (e) {
    console.warn('ads', e);
  }
  try {
    const SB = (Cap.Plugins && Cap.Plugins.StatusBar) || Cap.registerPlugin('StatusBar');
    SB.setStyle({ style: 'DARK' }).catch(() => {});
    SB.hide().catch(() => {});
  } catch {
    /* plugin yoxdur */
  }
  try {
    const SS = (Cap.Plugins && Cap.Plugins.SplashScreen) || Cap.registerPlugin('SplashScreen');
    setTimeout(() => SS.hide().catch(() => {}), 300);
  } catch {
    /* plugin yoxdur */
  }
} else {
  // Oflayn rejim (PWA) — sandbox/iframe mühitində icazə olmaya bilər
  window.addEventListener('load', () => {
    try {
      if (location.protocol === 'https:' && 'serviceWorker' in navigator) {
        // Veb yeniləmələri: yeni versiya yerləşdiriləndə brauzer onu avtomatik götürür.
        // Köhnə service worker idarə edirdisə və yenisi aktivləşdisə — səhifə bir dəfə yenilənir
        // (oyun gedirsə, oyunçu menyuya qayıdanda).
        const hadController = !!navigator.serviceWorker.controller;
        let pendingReload = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!hadController || pendingReload) return;
          pendingReload = true;
          const tryReload = () => {
            if (ui.screen === 'game' || ui.hasModal()) return setTimeout(tryReload, 4000);
            game.save();
            progress.save(true);
            location.reload();
          };
          tryReload();
        });
        navigator.serviceWorker
          .register('sw.js', { updateViaCache: 'none' })
          .then((reg) => {
            // tətbiq uzun müddət açıq qalanda da yeniləməni yoxla
            document.addEventListener('visibilitychange', () => !document.hidden && reg.update().catch(() => {}));
            setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
          })
          .catch(() => {});
      }
    } catch {
      /* dəstəklənmir */
    }
  });
}

// ─── Başlanğıc ───
async function boot() {
  try {
    await Promise.race([document.fonts.load('900 20px Nunito'), new Promise((r) => setTimeout(r, 1200))]);
  } catch {
    /* şrift yüklənmədi — sistem şrifti */
  }
  ui.showScreen('home');
  relayout();
  app.classList.remove('booting');
  setTimeout(() => $('#splash') && $('#splash').remove(), 700);
  // Dost dəvəti linki: ?friend=KOD(&n=AD). Yeni oyunçu — dəvət hədiyyəsi (3 oyun → kristal),
  // artıq oynayıbsa — Liderbord → Dostlar, kod hazır yazılmış
  let inv = null;
  try {
    inv = parseInvite(location.search);
  } catch {
    /* sandbox */
  }
  if (inv) {
    stripInviteParams();
    const st = invites.accept(inv);
    analytics.track('invite_open', { status: st });
    setTimeout(() => (st === 'new' ? ui.openInvited() : ui.openLeaderboard('friends', inv.code)), 900);
  }
  // Dostdan gələn çağırış linki: ?d=GÜN&s=XAL&n=AD (gündəlik) və ya ?r=XAL&n=AD (rekord)
  let ch = null;
  try {
    ch = parseChallenge(location.search);
  } catch {
    /* sandbox */
  }
  if (ch) {
    stripChallengeParams();
    saveChallenge(storage, ch);
    analytics.track('challenge_open', { kind: ch.kind });
    setTimeout(() => ui.openChallenge(ch), 900);
  }
  // Gündəlik hədiyyə avtomatik açılır (çağırış linki ilə gələndə — sonrakı açılışda)
  else if (!inv && progress.dailyStatus().available && progress.stats.games > 0) setTimeout(() => ui.openDaily(true), 700);
  // Anonim statistika — açılışdan sonra, oyunun ilk kadrlarına mane olmadan
  analytics.start();
  // Seriya qoruyucusu (buraxılmış gün) və gündəlik xatırlatma (tətbiqdə)
  checkStreak();
  reminders.listen((extra) => {
    if (extra.kind === 'daily' && game.state !== 'play') setTimeout(() => handlers.playDaily(), 800);
  });
  reminders.reschedule();
  // Pul vahidi: kristal xərcləri və qazancları (iqtisadiyyatın balansı üçün)
  rewards.onReward((e) => {
    if (e.type === 'spend') analytics.track('spend_virtual_currency', { virtual_currency_name: 'gems', value: e.amount, item_name: e.source });
    else if (e.type === 'grant' && e.reward && e.reward.coins > 0) analytics.track('earn_virtual_currency', { virtual_currency_name: 'gems', value: e.reward.coins, source: e.source });
  });
}
// Dəvət: dəvət olunan — dəvət edənə xəbər ver (Google hesabı ilə); dəvət edən — yeni qoşulanlar üçün mükafat
async function checkInvites() {
  const name = await invites.link();
  if (name !== null) ui.toast(name ? t('iv_linked', { name: esc(name) }) : t('iv_linkedAnon'), 'check');
  const r = await invites.claim();
  if (r) ui.inviteRewarded(r);
}

// Buraxılmış gün(lər) üçün qoruyucu avtomatik işləyir — oyunçuya bildirilir
function checkStreak() {
  const r = progress.applyStreakFreeze();
  if (!r) return;
  analytics.track('streak_freeze', { how: 'auto', used: r.used, streak: r.streak });
  setTimeout(() => ui.toast(t('st_freezeSaved', { n: r.streak }), 'ice'), 1500);
}
boot();
