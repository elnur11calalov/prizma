// Google Play mağaza materialları: ikon, banner (feature graphic) və telefon ekran görüntüləri — 4 dildə;
// həmçinin saytın link önizləməsi (www/og.jpg).
// Ekranlar oyunun özündən çəkilir (brauzer + avtomatik oyunçu), üstünə başlıq yazılır.
// İstifadə: node tools/store-assets.mjs            → store/ qovluğu yenidən yaranır
//           node tools/store-assets.mjs az en      → yalnız seçilən dillər
//           node tools/store-assets.mjs --banner   → yalnız bannerlər və og.jpg (ekran görüntüləri dəyişmir)
// Ölçülər: ikon 512×512 PNG, banner 1024×500 (şəffaflıq yoxdur), telefon 1080×1920 JPEG.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');
const OUT = path.join(ROOT, 'store');
const ALL = ['az', 'en', 'tr', 'ru'];
const picked = process.argv.slice(2).filter((l) => ALL.includes(l));
const LANGS = picked.length ? picked : ALL;
const BANNER_ONLY = process.argv.includes('--banner');

const TXT = {
  az: { sub: 'BLOK PARTLATMA OYUNU', cap: ['Blokları yerləşdir,\nxətləri partlat!', '120 səviyyəlik\nSəyahət', 'Buz, kristal\nvə bombalar', '14 tema —\nhər birinin öz bloku', 'Hər gün yeni\ntapşırıqlar', 'İnternetsiz də\noynanılır'] },
  en: { sub: 'BLOCK PUZZLE', cap: ['Place blocks,\nblast lines!', 'A Journey of\n120 levels', 'Ice, gems\nand bombs', '14 themes, each\nwith its own blocks', 'New missions\nevery day', 'Plays offline,\nanywhere'] },
  tr: { sub: 'BLOK PATLATMA OYUNU', cap: ['Blokları yerleştir,\nsatırları patlat!', '120 seviyelik\nYolculuk', 'Buz, kristal\nve bombalar', '14 tema, her birinin\nkendi bloğu', 'Her gün yeni\ngörevler', 'İnternetsiz de\noynanır'] },
  ru: { sub: 'БЛОК ПАЗЛ И КУБИКИ', cap: ['Ставь блоки,\nвзрывай линии!', 'Путешествие:\n120 уровней', 'Лёд, кристаллы\nи бомбы', '14 тем — у каждой\nсвои блоки', 'Новые задания\nкаждый день', 'Работает\nбез интернета'] },
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WWW, p);
  if (!f.startsWith(WWW) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => server.listen(0, res));
const URL0 = `http://localhost:${server.address().port}/`;

// Səhifədə işləyir: acgöz avtomatik oyunçu — ən çox xətt, sonra ən yığcam yer
function autoplay({ moves, minFill, stopOnLines }) {
  const { game } = window.__kuboland;
  const fits = () => {
    const r = [];
    const c = [];
    let best = null;
    game.tray.forEach((p, slot) => {
      if (!p || p.used) return;
      for (let y = 0; y <= 8 - p.shape.h; y++)
        for (let x = 0; x <= 8 - p.shape.w; x++) {
          if (!game.board.canPlace(p.shape, x, y)) continue;
          const lines = game.board.previewLines(p.shape, x, y, r, c);
          let touch = 0;
          for (const [cx, cy] of p.shape.cells)
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = x + cx + dx;
              const ny = y + cy + dy;
              if (nx < 0 || ny < 0 || nx > 7 || ny > 7 || game.board.get(nx, ny)) touch++;
            }
          const v = lines * (fillUp ? -60 : 100) + touch + p.shape.size * 0.5;
          if (!best || v > best.v) best = { v, slot, x, y, lines };
        }
    });
    return best;
  };
  let fillUp = false;
  return new Promise((done) => {
    let n = 0;
    const step = () => {
      // lazımi gedişdən sonra lövhəni doldur (şəkil boş görünməsin)
      fillUp = !stopOnLines && n >= moves;
      const b = game.state === 'play' && !game.stuck ? fits() : null;
      if (!b) return done({ n, stuck: true });
      const fill = game.board.filledCount();
      game._place(b.slot, b.x, b.y);
      n++;
      if (n >= moves && fill >= minFill && (!stopOnLines || b.lines >= stopOnLines)) return done({ n, lines: b.lines });
      if (n > moves + 120) return done({ n, lines: b.lines });
      setTimeout(step, 25);
    };
    step();
  });
}

const browser = await chromium.launch();

async function openGame(lang, seed) {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 640 }, deviceScaleFactor: 2.4, isMobile: true, hasTouch: true, locale: lang, serviceWorkers: 'block' });
  // Təkrarlana bilən nəticə: toxumlu təsadüf
  await ctx.addInitScript((s) => {
    let a = s;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, seed);
  const page = await ctx.newPage();
  await page.goto(URL0);
  // bildiriş lövhələri ekranı örtməsin
  await page.addStyleTag({ content: '#toasts,#liveRecord,#achBanners{display:none!important}' });
  await page.waitForFunction(() => window.__kuboland && !document.querySelector('#app').classList.contains('booting'));
  await page.evaluate(
    async ({ lang }) => {
      const { ui, progress } = window.__kuboland;
      ui.handlers.setting('lang', lang);
      progress.setTutorialDone();
      progress.addCoins(40000);
      progress.addBooster('bomb', 3);
      for (const id of ['ocean', 'lava', 'galaxy', 'sakura', 'frost']) progress.buyTheme(id);
      for (let i = 1; i <= 21; i++) progress.setAdvStars(i, i % 4 === 0 ? 2 : 3);
      progress.setBest(18450);
    },
    { lang }
  );
  return { ctx, page };
}

const theme = (page, id) => page.evaluate((t) => window.__kuboland.progress.setTheme(t), id);
const shoot = async (page) => (await page.screenshot({ type: 'png' })).toString('base64');

// Hər biri ayrıca səhifədə — bir-birinə təsir etməsin
const SCENES = [
  { seed: 11, run: async (p) => { await p.evaluate(() => window.__kuboland.ui.handlers.play()); await p.waitForTimeout(500); await p.evaluate(autoplay, { moves: 45, minFill: 30, stopOnLines: 2 }); await p.waitForTimeout(620); } },
  { seed: 5, run: async (p) => { await p.evaluate(() => window.__kuboland.ui.openJourney()); await p.waitForTimeout(1200); } },
  { seed: 7, run: async (p) => { await p.evaluate(() => window.__kuboland.ui.handlers.playAdv(75)); await p.waitForTimeout(1500); await p.evaluate(autoplay, { moves: 3, minFill: 24, stopOnLines: 0 }); await p.waitForTimeout(1600); } },
  { seed: 9, run: async (p) => { await theme(p, 'galaxy'); await p.evaluate(() => window.__kuboland.ui.openThemes('theme')); await p.waitForTimeout(1200); } },
  { seed: 3, run: async (p) => { await p.evaluate(() => window.__kuboland.ui.openMissions('daily')); await p.waitForTimeout(900); } },
  { seed: 21, run: async (p) => { await theme(p, 'lava'); await p.evaluate(() => window.__kuboland.ui.handlers.play()); await p.waitForTimeout(500); await p.evaluate(autoplay, { moves: 40, minFill: 36, stopOnLines: 0 }); await p.waitForTimeout(1500); } },
];

const font = (n) => `data:font/woff2;base64,${fs.readFileSync(path.join(WWW, 'fonts', `nunito-${n}-wght-normal.woff2`)).toString('base64')}`;
const FONTS = `@font-face{font-family:N;src:url(${font('latin-ext')});font-weight:200 1000;unicode-range:U+0100-02BA,U+1E00-1EFF}
@font-face{font-family:N;src:url(${font('cyrillic')});font-weight:200 1000;unicode-range:U+0301,U+0400-045F,U+0490-0491}
@font-face{font-family:N;src:url(${font('latin')});font-weight:200 1000;unicode-range:U+0000-00FF,U+2000-206F}`;
const BG = [
  ['#5b2bd6', '#130a3a'], ['#0f9d78', '#062a3a'], ['#1f7fd6', '#0b1a4a'], ['#c22bb0', '#1a0838'], ['#f08a24', '#5a1430'], ['#d6402b', '#2a0805'],
];

async function render(html, w, h, opts) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(80);
  await page.screenshot({ ...opts, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
}

const frame = (img, cap, i) => `<!doctype html><meta charset="utf-8"><style>${FONTS}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;overflow:hidden;background:radial-gradient(120% 70% at 50% 0,${BG[i][0]},${BG[i][1]});font-family:N,sans-serif;color:#fff;text-align:center}
h1{height:352px;display:flex;align-items:center;justify-content:center;white-space:pre-line;font-size:82px;line-height:1.08;font-weight:900;padding:28px 40px 0;text-shadow:0 6px 24px rgba(0,0,0,.35)}
div{width:934px;margin:0 auto;border:14px solid rgba(255,255,255,.92);border-radius:62px 62px 0 0;border-bottom:0;overflow:hidden;box-shadow:0 30px 90px rgba(0,0,0,.45)}img{display:block;width:100%}</style>
<h1>${cap}</h1><div><img src="data:image/png;base64,${img}"></div>`;

const icon = fs.readFileSync(path.join(ROOT, 'assets', 'icon-foreground.png')).toString('base64');
const banner = (lang, sub) => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>${FONTS}
*{margin:0}body{width:1024px;height:500px;overflow:hidden;background:radial-gradient(60% 90% at 24% 40%,#6a35e8,transparent),radial-gradient(60% 90% at 88% 90%,#b0246e,transparent),#130a3a;font-family:N,sans-serif;display:flex;align-items:center;justify-content:center}
img{width:470px;height:470px;margin:0 -50px 0 -116px}h1{font-size:88px;line-height:1.1;font-weight:1000;letter-spacing:3px;background:linear-gradient(90deg,#ffd84d,#4fe8a0 34%,#43c8ff 64%,#b99bff);-webkit-background-clip:text;color:transparent}
p{color:#fff;font-size:${sub.length > 14 ? 33 : 38}px;font-weight:800;white-space:nowrap;letter-spacing:${sub.length > 16 ? 5 : 9}px;opacity:.92}</style><img src="data:image/png;base64,${icon}"><section><h1>KUBOLAND</h1><p>${sub}</p></section></html>`;

// Link önizləməsi (WhatsApp, Telegram və s.): 1200×630, sayt azərbaycanca açılır
const OG_BOARD = ['..RR..OO', '.RRR.OOO', 'YY..GGOO', 'YYY.GG..', 'CCCCCCCC', '.BB..PP.', 'BBB.PPP.', '.B...P..'];
const OG_COLOR = { R: ['#ff5f86', '#d9305c'], O: ['#ff9d4d', '#d97428'], Y: ['#ffd95e', '#d0a92c'], G: ['#4fe39a', '#2bb774'], C: ['#3fd6ec', '#1fa9c4'], B: ['#6a93f7', '#4167d6'], P: ['#c07bf5', '#9449d4'] };
const og = `<!doctype html><html lang="az"><meta charset="utf-8"><style>${FONTS}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;position:relative;font-family:N,sans-serif;color:#fff;background:radial-gradient(48% 70% at 12% 14%,#4a22a0,transparent),radial-gradient(40% 55% at 92% 8%,#5a1746,transparent),radial-gradient(45% 60% at 44% 104%,#17497f,transparent),linear-gradient(90deg,#1f1050,#0d0628)}
section{position:absolute;left:78px;top:118px;width:590px}h1{display:inline-block;font-size:95px;line-height:1.3;font-weight:900;background:linear-gradient(90deg,#ffd36b,#ff7eb6 36%,#b77bff 66%,#4fd1ff);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 0 18px rgba(180,120,255,.5))}
h2{font-size:52px;line-height:1.2;font-weight:900}b{display:inline-block;margin:34px 0 26px -2px;padding:9px 29px 11px;border-radius:40px;background:#ffd36b;color:#2a1354;font-size:34px;font-weight:900}p{font-size:34px;line-height:46px;font-weight:700;color:#d8d0ee}
div{position:absolute;left:683px;top:78px;width:474px;height:474px;padding:18px;display:grid;grid-template-columns:repeat(8,48px);gap:7px;border:3px solid #4a3a8c;border-radius:24px;background:#120a30}
i{width:48px;height:48px;border-radius:9px;background:#1f1445;position:relative}i[style]::after{content:"";position:absolute;left:8px;right:8px;top:6px;height:14px;border-radius:6px;background:rgba(255,255,255,.35)}</style>
<section><h1>KUBOLAND</h1><h2>Blok Partlatma Oyunu</h2><b>Gündəlik çağırış</b><p>Bu gün hamı eyni fiqurlarla oynayır.<br>Məni keçə bilərsən?</p></section>
<div>${[...OG_BOARD.join('')].map((c) => (c === '.' ? '<i></i>' : `<i style="background:linear-gradient(${OG_COLOR[c]})"></i>`)).join('')}</div></html>`;

fs.mkdirSync(OUT, { recursive: true });
// İkon tam kvadratdır (künclər dolu): yuvarlaqlaşdırmanı Play özü edir
const iconBg = fs.readFileSync(path.join(ROOT, 'assets', 'icon-background.png')).toString('base64');
{
  // canvas → 32-bit PNG (Play alfa kanallı PNG istəyir; ekran şəkli 24-bit çıxır)
  const page = await browser.newPage();
  const b64 = await page.evaluate(async ([bg, fg]) => {
    const load = (d) => new Promise((ok) => Object.assign(new Image(), { onload() { ok(this); }, src: 'data:image/png;base64,' + d }));
    const cv = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(await load(bg), 0, 0, 512, 512);
    g.drawImage(await load(fg), -124, -124, 760, 760);
    return cv.toDataURL('image/png').split(',')[1];
  }, [iconBg, icon]);
  fs.writeFileSync(path.join(OUT, 'icon-512.png'), Buffer.from(b64, 'base64'));
  await page.close();
}

await render(og, 1200, 630, { path: path.join(WWW, 'og.jpg'), type: 'jpeg', quality: 90 });

for (const lang of LANGS) {
  const dir = path.join(OUT, lang);
  fs.mkdirSync(dir, { recursive: true });
  await render(banner(lang, TXT[lang].sub), 1024, 500, { path: path.join(dir, 'feature-graphic.jpg'), type: 'jpeg', quality: 94 });
  if (BANNER_ONLY) continue;
  await Promise.all(
    SCENES.map(async (s, i) => {
      const { ctx, page } = await openGame(lang, s.seed);
      await s.run(page);
      const img = await shoot(page);
      await ctx.close();
      await render(frame(img, TXT[lang].cap[i], i), 1080, 1920, { path: path.join(dir, `phone-${i + 1}.jpg`), type: 'jpeg', quality: 90 });
    })
  );
  console.log(lang, 'hazırdır');
}
await browser.close();
server.close();
