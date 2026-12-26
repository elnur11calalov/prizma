// Uçdan-uca sinxron testləri: Auth + Firestore emulyatoru + Chromium (Playwright).
// Native (Android) giriş axını yoxlanılır: Capacitor plagini saxta Google tokeni qaytarır,
// qalan hər şey (Firebase Auth, Firestore, Security Rules, UI) realdır.
// İşlətmək: npm run test:e2e   (Java 21 və `npx playwright install chromium` lazımdır)
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../www/', import.meta.url));
const PORT = 8765;
const APP_URL = `http://localhost:${PORT}/?emu=1`;
const PROJECT = 'block-puzzle-claude';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new globalThis.URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  try {
    const file = path && path !== '.' ? path : 'index.html';
    const body = await readFile(join(ROOT, file));
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});

let fails = 0;
const log = (...a) => console.log(...a);
function check(cond, msg) {
  if (!cond) fails++;
  log((cond ? 'OK   ' : 'FAIL ') + msg);
}

function nativeMock(token) {
  return `window.Capacitor = { isNativePlatform: () => true, Plugins: { FirebaseAuthentication: {
    signInWithGoogle: async () => ({ credential: { idToken: ${JSON.stringify(token)} } }),
    signOut: async () => {} } } };`;
}
let TOKEN = '';
async function device(b, name) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'az-AZ' });
  await ctx.route(/googleusercontent\.com/, (r) => r.abort());
  await ctx.addInitScript(nativeMock(TOKEN));
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(name + ' pageerror ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) p.errs.push(name + ' ' + m.text()); });
  await p.goto(APP_URL);
  await p.waitForTimeout(1200);
  return p;
}
const state = (p) => p.evaluate(() => { const { progress } = window.__kuboland; return { owner: progress.owner, coins: progress.coins, best: progress.best, games: progress.stats.games, name: progress.name, avatar: progress.avatar, level: progress.level, theme: progress.theme, dirty: progress.meta.dirty }; });
const syncStatus = (p) => p.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.status));
async function waitSynced(p, ms = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if ((await syncStatus(p)) === 'synced' && !(await state(p)).dirty) return true;
    await p.waitForTimeout(250);
  }
  return false;
}
async function clearEmulators() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
}

async function scenarioTwoDevices(b) {
  log('\n── İki cihaz: giriş, birləşdirmə, paralel xərclər, oflayn, sıfırlama, çıxış, silinmə ──');
  TOKEN = JSON.stringify({ sub: 'u-elnur-1', email: 'elnur@example.com', email_verified: true, name: 'Elnur Calalov', picture: 'https://lh3.googleusercontent.com/a/test' });

  // ── Cihaz A: qonaq kimi irəliləyiş, 3 oyun → giriş təklifi → giriş (upload) ──
  const A = await device(b, 'A');
  await A.evaluate(() => { const { progress } = window.__kuboland; progress.addCoins(100); progress.setBest(1234); progress.stat('games', 3); progress.unlockTheme ? 0 : 0; });
  await A.evaluate(() => window.__kuboland.ui.showScreen('home'));
  await A.waitForTimeout(1400);
  const promptShown = await A.evaluate(() => !!document.querySelector('.prompt'));
  check(promptShown, '3 oyundan sonra giriş təklifi göstərildi');
  await A.click('.prompt [data-act="signin"]', { force: true });
  await A.waitForTimeout(1500);
  check(await waitSynced(A), 'A: giriş + buluda yükləmə (synced)');
  let sA = await state(A);
  check(!!sA.owner, 'A: hesaba bağlandı'); const UID = sA.owner;
  check(sA.coins === 250 && sA.best === 1234, `A: qonaq irəliləyişi saxlanıldı (coins=${sA.coins}, best=${sA.best})`);
  check(sA.name === 'Elnur' && sA.avatar === 'g', `A: ad/avatar Google-dan (${sA.name}, ${sA.avatar})`);
  await A.evaluate(() => window.__kuboland.ui.closeModal && window.__kuboland.ui.hasModal() && window.__kuboland.ui.closeModal());
  await A.waitForTimeout(300);
  // Titrəmə olmasın: profil düyməsi / profil pəncərəsi yenilənəndə avatar elementi (Google şəkli) əvəz olunmur
  const keep = await A.evaluate(() => {
    const { ui, progress } = window.__kuboland;
    const chipAv = document.querySelector('.profile-chip .avatar');
    progress.addXp(5);
    ui._updateHome();
    const chipSame = chipAv === document.querySelector('.profile-chip .avatar');
    ui.openProfile();
    const pfAv = document.querySelector('.pf-avatar .avatar');
    progress.addXp(5);
    const pfSame = pfAv === document.querySelector('.pf-avatar .avatar');
    ui.closeModal();
    return { chipSame, pfSame };
  });
  check(keep.chipSame && keep.pfSame, `A: yenilənmədə avatar yenidən yüklənmir (düymə ${keep.chipSame}, profil ${keep.pfSame})`);
  await A.waitForTimeout(300);
  await A.click('.home-nav [data-act="profile"]', { force: true });
  await A.waitForTimeout(600);
  await A.evaluate(() => window.__kuboland.ui.closeModal());

  // ── Cihaz B: qonaq irəliləyişi var → toqquşma → birləşdir ──
  const B = await device(b, 'B');
  await B.evaluate(() => { const { progress } = window.__kuboland; progress.addCoins(50); progress.setBest(500); progress.stat('games', 1); progress.setMeta('promptShown', true); });
  await B.click('.home-nav [data-act="profile"]', { force: true });
  await B.waitForTimeout(500);
  await B.click('.pf [data-act="signin"]', { force: true });
  await B.waitForSelector('.conflict-modal .cf-opt', { timeout: 8000 });
  await B.waitForTimeout(400);
  await B.click('.cf-opt[data-m="merge"]', { force: true });
  await B.waitForTimeout(1500);
  check(await waitSynced(B), 'B: birləşdirmə + sinxron');
  let sB = await state(B);
  check(sB.owner === UID, 'B: eyni hesab'); check(sB.coins === 300 && sB.best === 1234 && sB.games === 4, `B: birləşmiş vəziyyət (coins=${sB.coins}, best=${sB.best}, games=${sB.games})`);

  // ── A digər cihazın dəyişikliyini çəkir ──
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.pull()));
  sA = await state(A);
  check(sA.coins === 300 && sA.games === 4, `A: B-nin irəliləyişi gəldi (coins=${sA.coins}, games=${sA.games})`);

  // ── Paralel xərclər: A tema alır, B gücləndirici alır → heç biri itmir ──
  await A.evaluate(() => { const { progress } = window.__kuboland; progress.addCoins(500); window.__bought = progress.buyTheme('bead'); progress.setTheme('bead'); });
  await B.evaluate(() => { const { progress } = window.__kuboland; progress.spend(80); progress.addBooster('refresh', 1); });
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.flush()));
  await B.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.flush()));
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.pull()));
  await B.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.pull()));
  sA = await state(A); sB = await state(B);
  check(sA.coins === 300 + 500 - 400 - 80, `paralel qazanc/xərclər itmədi (A=${sA.coins}, B=${sB.coins}, gözlənilən 320)`);
  check(sA.coins === sB.coins, 'A və B eyni balansı görür');
  check(sB.theme === 'bead', `B: A-nın seçdiyi tema gəldi (${sB.theme})`);

  // ── Mərhələ 4: səs paketi, həftəlik tapşırıq və gündəlik cəhd cihazlar arasında ──
  await A.evaluate(() => {
    const { progress, game } = window.__kuboland;
    progress.addCoins(5000);
    window.__snd = progress.buySound('zen');
    progress.setSound('zen');
    progress.buy('board', 'wood');
    progress.select('board', 'wood');
    progress.buy('effect', 'hearts');
    progress.select('effect', 'hearts');
    progress.setAdvStars(1, 3);
    progress.setAdvStars(2, 2);
    const wt = progress.weekly().list.find((m) => !['score', 'combo'].includes(m.type)).type;
    window.__wt = wt;
    progress.missionEvent(wt, 1);
    window.__dailyStarted = game.newGame('daily');
    game.quitToMenu();
  });
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.flush()));
  await B.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.pull()));
  const s4 = await B.evaluate(async (wt) => {
    const { progress, game } = window.__kuboland;
    const k = (await import('./js/generator.js')).dailyKey();
    const audio = (await import('./js/audio.js')).audio;
    return { sound: progress.sound, pack: audio.packId, owns: progress.ownsSound('zen'), wk: progress.weekly().list.find((m) => m.type === wt).progress, attempted: progress.dailyAttempted(k), st: game.dailyState(), again: game.newGame('daily'), board: progress.board, skin: game.renderer.boardSkin, effect: progress.effect, gfx: game.effect, adv: [progress.advStars(1), progress.advStars(2), progress.advCurrent()] };
  }, await A.evaluate(() => window.__wt));
  check(s4.owns && s4.sound === 'zen' && s4.pack === 'zen', `B: A-nın aldığı səs paketi gəldi və tətbiq olundu (${s4.sound}/${s4.pack})`);
  check(s4.wk === 1, `B: həftəlik tapşırıq irəliləyişi gəldi (${s4.wk})`);
  check(s4.adv.join() === '3,2,3', `B: Səyahət ulduzları və cari səviyyə gəldi (${s4.adv.join()})`);
  check(s4.board === 'wood' && s4.skin === 'wood' && s4.effect === 'hearts' && s4.gfx === 'hearts', `B: lövhə görünüşü və effekt gəldi və tətbiq olundu (${s4.skin}/${s4.gfx})`);
  check(s4.attempted && s4.st === 'done' && s4.again === false, `B: A-da başlanan gündəlik cəhd B-də ikinci cəhdə imkan vermir (${s4.st})`);
  await A.evaluate(() => window.__kuboland.game.clearSave('daily'));
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.pull()));
  await B.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.flush()));
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.pull()));
  check((await state(A)).coins === (await state(B)).coins, 'A və B: səs paketi alışından sonra da eyni balans');

  // ── Oflayn: B internetsiz oynayır, sonra bağlanır ──
  await B.context().setOffline(true);
  await B.evaluate(() => { window.dispatchEvent(new Event('offline')); window.__kuboland.progress.addCoins(7); });
  await B.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.flush()));
  check((await syncStatus(B)) === 'offline', 'B: oflayn statusu');
  await B.context().setOffline(false);
  await B.evaluate(() => window.dispatchEvent(new Event('online')));
  await B.waitForTimeout(1500);
  check(await waitSynced(B), 'B: bağlantı gələndə göndərildi');
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.pull()));
  check((await state(A)).coins === (await state(B)).coins, 'A: oflayn qazanc gəldi');

  // ── B: proqresi sıfırla (yeni epoxa) → A köhnə replikası ilə yaza bilmir, sıfırı qəbul edir ──
  await B.evaluate(() => window.__kuboland.progress.reset());
  await B.waitForTimeout(1200);
  check(await waitSynced(B), 'B: sıfırlama buluda yazıldı');
  await A.evaluate(() => { window.__kuboland.progress.addCoins(1); });
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.flush()));
  sA = await state(A);
  check(sA.coins === 150 && sA.best === 0, `A: sıfırlanmış vəziyyəti qəbul etdi (coins=${sA.coins}, best=${sA.best})`);

  // ── B: çıxış → yeni qonaq profili ──
  await B.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.signOut()));
  sB = await state(B);
  check(sB.owner === null && sB.coins === 150 && sB.games === 0, 'B: çıxışdan sonra təmiz qonaq profili');

  // ── A: hesabı sil ──
  await A.click('.home-nav [data-act="profile"]', { force: true }).catch(() => {});
  await A.waitForTimeout(400);
  await A.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.deleteAccount()));
  sA = await state(A);
  check(sA.owner === null, 'A: hesab silindi, qonaq rejimi');
  const docExists = await A.evaluate(async (uid) => {
    const r = await fetch('http://127.0.0.1:8080/v1/projects/block-puzzle-claude/databases/(default)/documents/users/' + uid, { headers: { Authorization: 'Bearer owner' } });
    return r.status;
  }, UID);
  check(docExists === 404, `buluddakı sənəd silindi (HTTP ${docExists})`);
  const authUsers = await A.evaluate(async () => {
    const r = await fetch('http://127.0.0.1:9099/emulator/v1/projects/block-puzzle-claude/accounts', { headers: { Authorization: 'Bearer owner' } }).catch(() => null);
    if (!r) return -1;
    const j = await r.json().catch(() => ({}));
    return (j.userInfo || j.users || []).length;
  });
  log('auth emulator users after delete:', authUsers);

  const errs = [...A.errs, ...B.errs];
  check(errs.length === 0, 'konsol xətası yoxdur' + (errs.length ? ': ' + errs.join(' | ') : ''));
}

async function scenarioConflictChoices(b) {
  log('\n── Toqquşma seçimləri: cihazdakı / hesabdakı / ləğv ──');
  TOKEN = JSON.stringify({ sub: 'u-second-2', email: 'second@example.com', email_verified: true, name: 'Second' });

  const C = await device(b, 'C');
  await C.evaluate(() => { const { progress } = window.__kuboland; progress.addCoins(1000); progress.setBest(9000); progress.stat('games', 5); progress.setMeta('promptShown', true); });
  await C.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.signIn()));
  check(await waitSynced(C), 'C: hesaba yükləndi');
  // D: "Bu cihazdakını saxla"
  const D = await device(b, 'D');
  await D.evaluate(() => { const { progress } = window.__kuboland; progress.addCoins(20); progress.setBest(300); progress.stat('games', 2); progress.setMeta('promptShown', true); });
  D.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.signIn()));
  await D.waitForSelector('.conflict-modal .cf-opt', { timeout: 8000 });
  await D.click('.cf-opt[data-m="device"]', { force: true });
  await D.waitForTimeout(1200);
  check(await waitSynced(D), 'D: cihazdakı saxlanıldı və yazıldı');
  let sD = await state(D);
  check(sD.coins === 170 && sD.best === 300 && sD.games === 2, `D: yalnız cihaz irəliləyişi (coins=${sD.coins}, best=${sD.best})`);
  await C.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.pull()));
  let sC = await state(C);
  check(sC.coins === 170 && sC.best === 300, `C: yeni epoxanı qəbul etdi (coins=${sC.coins}, best=${sC.best})`);
  // E: "Hesabdakını saxla"
  const E = await device(b, 'E');
  await E.evaluate(() => { const { progress } = window.__kuboland; progress.addCoins(999); progress.stat('games', 9); progress.setMeta('promptShown', true); });
  E.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.signIn()));
  await E.waitForSelector('.conflict-modal .cf-opt', { timeout: 8000 });
  await E.click('.cf-opt[data-m="account"]', { force: true });
  await E.waitForTimeout(1200);
  const sE = await state(E);
  check(sE.coins === 170 && sE.games === 2, `E: hesabdakı götürüldü, qonaq atıldı (coins=${sE.coins}, games=${sE.games})`);
  // F: toqquşmada "Ləğv et" → qonaq qalır
  const F = await device(b, 'F');
  await F.evaluate(() => { const { progress } = window.__kuboland; progress.addCoins(5); progress.stat('games', 1); progress.setMeta('promptShown', true); });
  const pr = F.evaluate(() => import('./js/services/cloud-sync.js').then((m) => m.cloud.signIn()));
  await F.waitForSelector('.conflict-modal .modal-btns .btn', { timeout: 8000 });
  await F.click('.conflict-modal .modal-btns .btn', { force: true });
  await pr;
  const sF = await state(F);
  check(sF.owner === null && sF.coins === 155, `F: ləğv edildi, qonaq irəliləyişi toxunulmaz (coins=${sF.coins})`);
  const errs = [...C.errs, ...D.errs, ...E.errs, ...F.errs];
  check(errs.length === 0, 'konsol xətası yoxdur' + (errs.length ? ': ' + errs.join(' | ') : ''));
}

// ── Giriş xətalarının diaqnostikası (Android axını, saxta plagin cavabları) ──
async function deviceWithPlugin(b, name, pluginJs, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'az-AZ' });
  await ctx.route(/googleusercontent\.com/, (r) => r.abort());
  if (opts.firestoreDenied) {
    await ctx.route(/127\.0\.0\.1:8080\/v1\/projects\/.*\/documents/, (r) =>
      r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { code: 403, message: 'Missing or insufficient permissions.', status: 'PERMISSION_DENIED' } }) })
    );
  }
  await ctx.addInitScript(`window.__calls = []; window.Capacitor = { isNativePlatform: () => true, Plugins: { FirebaseAuthentication: { ${pluginJs}, signOut: async () => {} }, KubolandGoogle: { forget: async () => { window.__calls.push({ forget: true }); } } } };`);
  const p = await ctx.newPage();
  p.logs = [];
  p.on('console', (m) => p.logs.push(m.type() + ' ' + m.text()));
  await p.goto(APP_URL);
  await p.waitForTimeout(1000);
  await p.evaluate(() => window.__kuboland.progress.setMeta('promptShown', true));
  return p;
}
async function trySignIn(p) {
  await p.click('.home-nav [data-act="profile"]', { force: true });
  await p.waitForTimeout(400);
  await p.click('.pf [data-act="signin"]', { force: true });
  await p.waitForTimeout(2500);
  return p.evaluate(() => ({
    owner: window.__kuboland.progress.owner,
    modal: document.querySelector('.auth-error-modal') ? document.querySelector('.auth-error-modal .dg-code b').textContent : null,
    stage: document.querySelector('.auth-error-modal .dg-stage b') ? document.querySelector('.auth-error-modal .dg-stage b').textContent : null,
    hint: document.querySelector('.auth-error-modal .dg-hint p') ? document.querySelector('.auth-error-modal .dg-hint p').textContent : null,
    tech: document.querySelector('.auth-error-modal pre') ? document.querySelector('.auth-error-modal pre').textContent : null,
    calls: window.__calls,
    stored: JSON.parse(localStorage.getItem('kuboland.authDiag') || 'null'),
  }));
}

async function scenarioDiagnostics(b) {
  log('\n── Giriş xətaları: dəqiq kod, ehtiyat yol, diaqnostika ──');
  const tok = JSON.stringify({ sub: 'u-diag-3', email: 'diag@example.com', email_verified: true, name: 'Diag' });
  // 1) Credential Manager "[16]" verir → klassik Google Sign-In ilə uğurlu giriş
  let p = await deviceWithPlugin(b, 'G1', `signInWithGoogle: async (o) => { window.__calls.push(o || {}); if (!o || o.useCredentialManager !== false) throw { message: '[16] Account reauth failed.' }; return { credential: { idToken: ${JSON.stringify(tok)} } }; }`);
  let r = await trySignIn(p);
  check(r.owner && !r.modal, `G1: Credential Manager uğursuz → klassik girişlə daxil oldu (owner=${!!r.owner})`);
  check(r.calls.length === 3 && r.calls[1].forget && r.calls[2].useCredentialManager === false, 'G1: klassik girişdən əvvəl köhnə hesab unudulur (hesab seçimi çıxsın), sonra useCredentialManager:false');
  check(p.logs.some((l) => /Credential Manager alınmadı.*ACCOUNT_REAUTH_FAILED \[16\]/.test(l)), 'G1: ilk xəta loga yazıldı');
  // Çıxış: Google-un yadda saxladığı hesab da unudulur — növbəti girişdə başqa hesab seçmək olsun
  const out = await p.evaluate(async () => { window.__calls.length = 0; const m = await import('./js/services/cloud-sync.js'); const res = await m.cloud.signOut({ force: true }); return { res, calls: window.__calls, owner: window.__kuboland.progress.owner }; });
  check(out.res.ok && !out.owner && out.calls.length === 1 && out.calls[0].forget, 'G1: hesabdan çıxanda Google hesabı unudulur');
  await p.context().close();

  // 2) Hər iki yol uğursuz → pəncərədə dəqiq kod + ilk cəhdin kodu + məsləhət + logcat
  p = await deviceWithPlugin(b, 'G2', `signInWithGoogle: async (o) => { window.__calls.push(o || {}); if (!o || o.useCredentialManager !== false) throw { message: '[28444] Developer console is not set up correctly.' }; throw { message: '10: ' }; }`);
  r = await trySignIn(p);
  check(r.modal === 'DEVELOPER_ERROR (10)', `G2: pəncərədə kod göstərildi (${r.modal})`);
  check(/Klassik Google/.test(r.stage || ''), `G2: mərhələ göstərildi (${r.stage})`);
  check(/SHA-1/.test(r.hint || ''), 'G2: SHA-1 məsləhəti göstərildi');
  check(/first attempt: native · DEVELOPER_CONSOLE_NOT_SET_UP \[28444\]/.test(r.tech || ''), 'G2: texniki məlumatda ilk cəhd var');
  check(p.logs.some((l) => /^error \[KubolandAuth\] .*DEVELOPER_ERROR \(10\)/.test(l)), 'G2: [KubolandAuth] logu (adb logcat-da görünəcək)');
  check(r.stored && r.stored.code === 'DEVELOPER_ERROR (10)', 'G2: son xəta yadda saxlanıldı');
  await p.evaluate(() => { while (window.__kuboland.ui.hasModal()) window.__kuboland.ui.closeModal(); });
  await p.waitForTimeout(300);
  await p.click('.home-nav [data-act="profile"]', { force: true });
  await p.waitForTimeout(400);
  const row = await p.evaluate(() => (document.querySelector('.pf .dg-last code') || {}).textContent);
  check(row === 'DEVELOPER_ERROR (10)', `G2: profildə "Son giriş xətası" sətri (${row})`);
  await p.context().close();

  // 3) Google tokeni Firebase tərəfindən rədd edilir → mərhələ Firebase, auth/ kodu
  p = await deviceWithPlugin(b, 'G3', `signInWithGoogle: async () => ({ credential: { idToken: 'not-a-valid-token' } })`);
  r = await trySignIn(p);
  check(/^auth\//.test(r.modal || '') && /Firebase/.test(r.stage || ''), `G3: Firebase xətası kodla (${r.modal})`);
  await p.context().close();

  // 4) Giriş uğurlu, Firestore icazə vermir → "qaydaları dərc edin" məsləhəti
  p = await deviceWithPlugin(b, 'G4', `signInWithGoogle: async () => ({ credential: { idToken: ${JSON.stringify(tok)} } })`, { firestoreDenied: true });
  r = await trySignIn(p);
  check(r.modal === 'firestore/permission-denied' && /Rules/.test(r.hint || ''), `G4: Firestore qaydaları xətası (${r.modal})`);
  check(!r.owner, 'G4: bulud oxunmadısa giriş geri alındı (qonaq qaldı)');
  await p.context().close();
}

// ── Yarımçıq klassik oyun: tətbiq yenidən açılandan sonra menyudakı "Yeni oyun" xalı itirmir ──
async function scenarioAbandon(b) {
  log('\n── Yarımçıq oyun: "Yeni oyun" xalı rekorda yazır ──');
  const p = await deviceWithPlugin(b, 'N', 'signInWithGoogle: async () => ({})');
  await p.evaluate(() => { const { game } = window.__kuboland; game.newGame('classic'); Object.assign(game, { score: 9000, moves: 80, linesGame: 60, playTime: 600 }); game.save(); });
  await p.reload();
  await p.waitForTimeout(1500);
  await p.evaluate(() => { while (window.__kuboland.ui.hasModal()) window.__kuboland.ui.closeModal(); });
  await p.click('#btnNew', { force: true });
  await p.waitForTimeout(400);
  await p.click('.modal-btns .btn.danger', { force: true });
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => { const { game, progress } = window.__kuboland; return { best: progress.best, games: progress.stats.games, score: game.score, state: game.state }; });
  check(r.best === 9000 && r.games === 1, `N: yarımçıq oyunun xalı saxlanıldı (rekord=${r.best}, oyun=${r.games})`);
  check(r.score === 0 && r.state === 'play', `N: yeni oyun sıfırdan başladı (xal=${r.score}, ${r.state})`);
  await p.context().close();
}

// ── Liderbord və dostlar ──
async function scenarioLeaderboard(b) {
  log('\n── Liderbord: rekord, qonaq, dost kodu, ad yeniləməsi, silinmə ──');
  const mk = (sub, name) => JSON.stringify({ sub, email: sub + '@example.com', email_verified: true, name });
  const lbOf = (p) => (fn, ...args) => p.evaluate(async ([fn, args]) => { const m = await import('./js/services/leaderboard.js'); return m.leaderboard[fn](...args); }, [fn, args]);
  const signIn = (p) => p.evaluate(async () => { window.__kuboland.progress.setMeta('promptShown', true); const m = await import('./js/services/cloud-sync.js'); return m.cloud.signIn(); });

  const A = await deviceWithPlugin(b, 'LA', `signInWithGoogle: async () => ({ credential: { idToken: ${JSON.stringify(mk('u-lb-a', 'Aysel Q'))} } })`);
  await signIn(A);
  // Oyun bitir → son oyunlar + liderbord (game.js inteqrasiyası)
  await A.evaluate(() => { const g = window.__kuboland.game; g.newGame(); Object.assign(g, { score: 5000, moves: 60, linesGame: 40, playTime: 120, startedAt: Date.now() - 200000 }); g._recordGame(); });
  await A.waitForTimeout(2500);
  const recent = await A.evaluate(() => window.__kuboland.progress.recentGames());
  check(recent.length === 1 && recent[0].s === 5000, 'A: oyun son oyunlar siyahısına düşdü');
  check(await waitSynced(A), 'A: son oyunlarla birlikdə buluda sinxronlaşdı (Firestore formatı düzgündür)');
  const LA = lbOf(A);
  let top = await LA('top', 'all');
  check(top.rows.some((r) => r.name === 'Aysel' && r.score === 5000) && top.me && top.me.rank === 1, `A: "hər zaman" liderbordunda #1 (${JSON.stringify(top.me && top.me.rank)})`);
  const month = await A.evaluate(async () => (await import('./js/social.js')).monthBoard());
  top = await LA('top', month);
  check(top.rows.length === 1 && top.rows[0].score === 5000, 'A: aylıq liderborda da düşdü');
  // Qeyri-real nəticə göndərilmir (qaydalara uyğun yoxlama)
  await LA('submitGame', { start: 1, score: 999999, moves: 10, lines: 5, duration: 60 });
  top = await LA('top', 'all');
  check(top.rows[0].score === 5000, 'A: ağlabatan olmayan xal göndərilmədi');

  // Gündəlik çağırış: nəticə yalnız bugünkü gündəlik liderborda düşür
  await A.evaluate(() => { const g = window.__kuboland.game; g.newGame('daily'); Object.assign(g, { score: 3200, moves: 50, linesGame: 30, playTime: 90, startedAt: Date.now() - 100000 }); g._finishGame(); });
  await A.waitForTimeout(2500);
  const dkey = await A.evaluate(async () => 'd-' + (await import('./js/generator.js')).dailyKey());
  const dtop = await LA('top', dkey);
  check(dtop.rows.length === 1 && dtop.rows[0].score === 3200 && dtop.me && dtop.me.rank === 1, 'A: gündəlik çağırış nəticəsi bugünkü liderborda düşdü');
  top = await LA('top', 'all');
  check(top.rows[0].score === 5000, 'A: gündəlik nəticə "hər zaman" liderbordunu dəyişmədi');
  const dstate = await A.evaluate(async () => { const { progress } = window.__kuboland; const k = (await import('./js/generator.js')).dailyKey(); return { best: progress.dailyBest(k), played: progress.dailyPlayed(k), au: [...progress.m.view().au] }; });
  check(dstate.best === 3200 && dstate.played && dstate.au.includes('daily_1'), `A: bugünkü rekord, gün qeydi və "Gündəlik qəhrəman I" uğuru (${dstate.au.join(',')})`);
  // Gündə 1 cəhd: ikinci cəhd yoxdur, liderborda ikinci nəticə yazılmır (qaydalar)
  const again = await A.evaluate(() => ({ ok: window.__kuboland.game.newGame('daily'), st: window.__kuboland.game.dailyState() }));
  check(again.ok === false && again.st === 'done', `A: bugünkü ikinci gündəlik cəhd mümkün deyil (${again.st})`);
  await A.evaluate(async () => {
    const k = (await import('./js/generator.js')).dailyKey();
    const m = await import('./js/services/leaderboard.js');
    localStorage.removeItem('kuboland.lb.best');
    await m.leaderboard.submitGame({ start: Date.now() - 60000, score: 6400, moves: 80, lines: 50, duration: 100 }, k);
  });
  await A.waitForTimeout(1500);
  const dtop3 = await LA('top', dkey);
  check(dtop3.rows.length === 1 && dtop3.rows[0].score === 3200, `A: gündəlik liderborda ikinci nəticə yazılmadı (${dtop3.rows.map((r) => r.score).join(',')})`);
  await A.evaluate(() => { while (window.__kuboland.ui.hasModal()) window.__kuboland.ui.closeModal(); });
  check(await waitSynced(A), 'A: gündəlik və uğur məlumatı buluda sinxronlaşdı');

  // Qonaq: liderbordu görür, yaza bilmir, giriş təklifi görünür
  const G = await deviceWithPlugin(b, 'LG', `signInWithGoogle: async () => { throw { message: 'cancelled' }; }`);
  await G.evaluate(() => window.__kuboland.ui.openLeaderboard('all'));
  await G.waitForTimeout(2500);
  const guestView = await G.evaluate(() => ({ rows: [...document.querySelectorAll('.lb-list .lb-row .lb-name')].map((n) => n.textContent.trim()), cta: !!document.querySelector('.lb-cta') }));
  check(guestView.rows.includes('Aysel') && guestView.cta, `Qonaq: liderbordu görür + giriş təklifi (${guestView.rows.join(',')})`);
  await G.evaluate(() => { window.__kuboland.ui.closeModal(); window.__kuboland.ui.openLeaderboard('friends'); });
  await G.waitForTimeout(600);
  check(await G.evaluate(() => !!document.querySelector('.lb-cta') && !document.querySelector('.fr-card')), 'Qonaq: dostlar bölməsi giriş tələb edir');
  await G.context().close();

  // B: A-nın kodu ilə dost əlavə edir
  const B = await deviceWithPlugin(b, 'LB', `signInWithGoogle: async () => ({ credential: { idToken: ${JSON.stringify(mk('u-lb-b', 'Bəhruz'))} } })`);
  await signIn(B);
  const LB = lbOf(B);
  const codeA = await LA('myCode');
  check(/^[A-HJ-NP-Z2-9]{7}$/.test(codeA), `A: dost kodu yaradıldı (${codeA})`);
  check((await LA('myCode')) === codeA, 'A: kod sabitdir (təkrar çağırışda dəyişmir)');
  const added = await LB('addFriend', codeA.toLowerCase().slice(0, 3) + '-' + codeA.slice(3));
  check(added === 'Aysel', `B: A-nı kodla əlavə etdi (${added})`);
  const dup = await B.evaluate(async (c) => { try { const m = await import('./js/services/leaderboard.js'); await m.leaderboard.addFriend(c); return 'ok'; } catch (e) { return e.kind; } }, codeA);
  check(dup === 'exists', 'B: təkrar əlavə rədd edildi');
  const self = await B.evaluate(async () => { const m = await import('./js/services/leaderboard.js'); const c = await m.leaderboard.myCode(); try { await m.leaderboard.addFriend(c); return 'ok'; } catch (e) { return e.kind; } });
  check(self === 'self', 'B: öz kodunu əlavə edə bilmir');
  let fb = await LB('friendsBoard');
  check(fb.rows.length === 2 && fb.rows[0].name === 'Aysel' && fb.rows[0].score === 5000, `B: dostlar liderbordu (${fb.rows.map((r) => r.name + ':' + r.score).join(', ')})`);

  // UI: B dostlar tabında
  await B.evaluate(() => window.__kuboland.ui.openLeaderboard('friends'));
  await B.waitForTimeout(2500);
  const ui = await B.evaluate(() => ({ code: (document.querySelector('.fr-code-val') || {}).textContent, rows: document.querySelectorAll('.lb-list .lb-row').length, me: !!document.querySelector('.lb-row.me') }));
  check(/^[A-HJ-NP-Z2-9]{7}$/.test(ui.code) && ui.rows === 2 && ui.me, `B: dostlar ekranı (kod ${ui.code}, ${ui.rows} sətir)`);
  await B.evaluate(() => window.__kuboland.ui.closeModal());

  // A adını dəyişir → liderbord qeydində də yenilənir (xal toxunulmur)
  await A.evaluate(() => window.__kuboland.progress.setName('Aysel 2'));
  await A.waitForTimeout(5500);
  top = await LB('top', 'all');
  check(top.rows.some((r) => r.name === 'Aysel 2' && r.score === 5000), 'A: ad dəyişikliyi liderborda düşdü');

  // A hesabı silir → liderbord, profil, kod təmizlənir; B-nin siyahısında görünmür
  await A.evaluate(async () => { const m = await import('./js/services/cloud-sync.js'); await m.cloud.deleteAccount(); });
  top = await LB('top', 'all');
  check(!top.rows.some((r) => r.name.startsWith('Aysel')), 'A silindi: hər zaman liderbordundan çıxdı');
  const dtop2 = await LB('top', dkey);
  check(dtop2.rows.length === 0, 'A silindi: gündəlik liderborddan da çıxdı');
  fb = await LB('friendsBoard');
  check(fb.rows.length === 1 && fb.rows[0].name === 'Bəhruz', 'A silindi: B-nin dostlar siyahısında görünmür');
  const codeGone = await B.evaluate(async (c) => { try { const m = await import('./js/services/leaderboard.js'); await m.leaderboard.addFriend(c); return 'ok'; } catch (e) { return e.kind; } }, codeA);
  check(codeGone === 'notfound', 'A silindi: dost kodu da silindi');
  const errs = [...A.logs, ...B.logs].filter((l) => /^(error|pageerror)/.test(l) && !/Failed to load resource|net::/.test(l));
  check(errs.length === 0, 'konsol xətası yoxdur' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await A.context().close();
  await B.context().close();
}

async function scenarioInvite(b) {
  log('\n── Dostunu dəvət et: link → 3 oyun → hədiyyə → giriş → dəvət edənə mükafat, dostluq ──');
  const mk = (sub, name) => JSON.stringify({ sub, email: sub + '@example.com', email_verified: true, name });
  const plugin = (sub, name) => `signInWithGoogle: async () => ({ credential: { idToken: ${JSON.stringify(mk(sub, name))} } })`;
  const signIn = (p) => p.evaluate(async () => { window.__kuboland.progress.setMeta('promptShown', true); const m = await import('./js/services/cloud-sync.js'); return m.cloud.signIn(); });
  const claim = (p) => p.evaluate(async () => (await import('./js/services/invites.js')).invites.claim(true));
  const closeAll = (p) => p.evaluate(() => { while (window.__kuboland.ui.hasModal()) window.__kuboland.ui.closeModal(); });
  const friendNames = (p) => p.evaluate(async () => (await (await import('./js/services/leaderboard.js')).leaderboard.friendsBoard()).rows.map((r) => r.name));

  // A: dəvət edən
  const A = await deviceWithPlugin(b, 'IA', plugin('u-iv-a', 'Aysel Q'));
  await signIn(A);
  check(await waitSynced(A), 'A: daxil oldu');
  const code = await A.evaluate(async () => (await import('./js/services/leaderboard.js')).leaderboard.myCode());
  const url = await A.evaluate(async (c) => (await import('./js/invite.js')).inviteUrl(c, window.__kuboland.progress.name), code);
  check(url.includes('friend=' + code) && url.includes('n=Aysel'), `A: dəvət linki (${url})`);
  await A.evaluate(() => window.__kuboland.ui.openInvite());
  await A.waitForTimeout(1500);
  const aModal = await A.evaluate(() => ({ code: (document.querySelector('.iv-modal .fr-code-val') || {}).textContent, count: (document.querySelector('.iv-count span') || {}).textContent }));
  check(aModal.code === code && /0\/20/.test(aModal.count || ''), `A: dəvət pəncərəsi — kod və say (${JSON.stringify(aModal)})`);
  await closeAll(A);
  const coinsA0 = (await state(A)).coins;

  // C: yeni oyunçu linklə gəlir (qonaq)
  const C = await deviceWithPlugin(b, 'IC', plugin('u-iv-c', 'Cavid M'));
  await C.goto(`${APP_URL}&friend=${code}&n=Aysel`);
  await C.waitForTimeout(1800);
  const cWelcome = await C.evaluate(() => ({ text: (document.querySelector('.iv-modal .iv-welcome') || {}).textContent || '', search: location.search }));
  check(cWelcome.text.includes('Aysel') && cWelcome.search === '?emu=1', `C: dəvət pəncərəsi açıldı, link parametrləri silindi (${JSON.stringify(cWelcome)})`);
  await closeAll(C);
  await C.evaluate(() => window.__kuboland.progress.setMeta('promptShown', true));
  const coinsC0 = (await state(C)).coins;
  await C.evaluate(() => { for (let i = 0; i < 3; i++) window.__kuboland.progress.stat('games', 1); });
  await C.waitForTimeout(400);
  const cGift = await C.evaluate(async () => ({ local: (await import('./js/services/invites.js')).invites.local, taken: window.__kuboland.progress.inviteGiftTaken, coins: window.__kuboland.progress.coins }));
  check(cGift.coins === coinsC0 + 100 && cGift.taken && cGift.local.gifted && !cGift.local.sent, `C: 3 oyundan sonra +100 hədiyyə, qonaq olduğu üçün hələ göndərilməyib (${JSON.stringify(cGift)})`);
  check((await claim(A)) === null, 'A: C hələ daxil olmayıb — mükafat yoxdur');

  // C daxil olur → dəvət qeydi yazılır, Aysel C-nin dostlar siyahısına düşür
  await signIn(C);
  await C.waitForTimeout(4500);
  const cAfter = await C.evaluate(async () => ({ sent: (await import('./js/services/invites.js')).invites.local.sent, toasts: [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | ') }));
  check(cAfter.sent, `C: daxil olandan sonra dəvət təsdiqləndi (${cAfter.toasts})`);
  check((await friendNames(C)).includes('Aysel'), 'C: Aysel dostlar siyahısındadır');
  const rewrite = await C.evaluate(async () => {
    const { loadFirebase } = await import('./js/services/firebase.js');
    const { fb, db } = await loadFirebase();
    try {
      await fb.setDoc(fb.doc(db, 'referrals', window.__kuboland.progress.owner), { by: 'someone', code: 'ABCDEFG', at: fb.serverTimestamp() });
      return 'ok';
    } catch (e) {
      return e.code;
    }
  });
  check(rewrite !== 'ok', `C: dəvət qeydi sonradan dəyişdirilə bilmir (${rewrite})`);

  // A: Dostlar sekməsi → mükafat pəncərəsi, +150, Cavid dostlar siyahısında
  await A.evaluate(() => window.__kuboland.ui.openLeaderboard('friends'));
  await A.waitForTimeout(3500);
  const aRw = await A.evaluate(() => ({ text: [...document.querySelectorAll('.iv-modal .iv-welcome')].map((n) => n.textContent).join(' | '), coins: window.__kuboland.progress.coins, n: window.__kuboland.progress.invitedCount() }));
  check(aRw.text.includes('Cavid') && aRw.coins === coinsA0 + 150 && aRw.n === 1, `A: dəvət mükafatı +150 (${JSON.stringify(aRw)})`);
  check((await friendNames(A)).includes('Cavid'), 'A: Cavid dostlar siyahısına əlavə olundu');
  check((await claim(A)) === null && (await state(A)).coins === coinsA0 + 150, 'A: mükafat təkrar verilmir');
  await closeAll(A);
  check(await waitSynced(A), 'A: mükafat buluda sinxronlaşdı');

  // A-nın ikinci cihazı: eyni dəvət üçün mükafat təkrarlanmır
  const A2 = await deviceWithPlugin(b, 'IA2', plugin('u-iv-a', 'Aysel Q'));
  await signIn(A2);
  await A2.waitForTimeout(2500);
  const a2 = await claim(A2);
  const [sA, sA2] = [await state(A), await state(A2)];
  check(a2 === null && sA2.coins === sA.coins, `A (2-ci cihaz): eyni dəvət üçün təkrar mükafat yoxdur (${sA2.coins} = ${sA.coins})`);

  const errs = [...A.logs, ...C.logs, ...A2.logs].filter((l) => /^(error|pageerror)/.test(l) && !/Failed to load resource|net::/.test(l));
  check(errs.length === 0, 'konsol xətası yoxdur' + (errs.length ? ': ' + errs.join(' | ') : ''));
  for (const p of [A, C, A2]) await p.context().close();
}

await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch();
try {
  await clearEmulators();
  await scenarioTwoDevices(browser);
  await clearEmulators();
  await scenarioConflictChoices(browser);
  await clearEmulators();
  await scenarioDiagnostics(browser);
  await scenarioAbandon(browser);
  await clearEmulators();
  await scenarioLeaderboard(browser);
  await clearEmulators();
  await scenarioInvite(browser);
} catch (e) {
  fails++;
  console.error(e);
} finally {
  await browser.close();
  server.close();
}
log(fails ? `\n${fails} FAIL` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
