// "Kuboland haqqında" səhifələri: axtarış sistemləri və süni intellektlər oyunu oxuya bilsin deyə
// JavaScript-siz, sadə HTML. pages.yml yerləşdirmədən əvvəl işlədir; APK-ya düşmür.
// İşlətmək:  node tools/gen-site.mjs <saytın kopyası>   → {az,en,tr,ru}/index.html, sitemap.xml, img/ əlavə edir,
// index.html-ə təsvir yazır. Kompüterdə birbaşa www/ üzərində işlətmə: yaranan fayllar APK-ya düşər.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONTENT } from './site-content.mjs';
import { SITE_URL, VERSION, THEMES, BOARDS, EFFECTS, SOUND_PACKS, SHAPES, LINE_SCORE, PERFECT_BONUS, MAX_COMBO_MULT } from '../www/js/config.js';
import { TOTAL_LEVELS, WORLDS } from '../www/js/levels.js';
import { AVATARS } from '../www/js/avatars.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LANGS = Object.keys(CONTENT);

// Oyun Play-də hamıya açılanda true et: səhifələrdə yükləmə düyməsi və cavablar özü dəyişir
export const PLAY_LIVE = false;
const PLAY_URL = 'https://play.google.com/store/apps/details?id=az.prizma.blockpuzzle';
// Mətn dəyişəndə yenilə (sitemap və səhifənin sonundakı tarix)
export const UPDATED = '2026-12-26';

export const COUNTS = {
  themes: THEMES.length, boards: BOARDS.length, effects: EFFECTS.length, sounds: SOUND_PACKS.length, avatars: AVATARS.length,
  shapes: SHAPES.length, levels: TOTAL_LEVELS, worlds: WORLDS.length,
  l1: LINE_SCORE[1], l2: LINE_SCORE[2], l3: LINE_SCORE[3], perfect: PERFECT_BONUS, mult: MAX_COMBO_MULT,
};

// Axtarış sistemlərinin sahiblik kodları (Search Console və s. verir; gizli deyil) — oyunun ana səhifəsinə yazılır
export const VERIFY = {
  // 'google-site-verification': '...',
  // 'msvalidate.01': '...',
};
const DATE = (l) => new Intl.DateTimeFormat(l, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(UPDATED));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const pageUrl = (l) => `${SITE_URL}${l}/`;
// x-default — oyunun özü: dili cihaza görə seçir
export const alternates = () =>
  [...LANGS.map((l) => [l, pageUrl(l)]), ['x-default', SITE_URL]].map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${u}" />`);

export function gameLd(lang) {
  const c = CONTENT[lang];
  return {
    '@context': 'https://schema.org',
    '@type': ['VideoGame', 'WebApplication'],
    '@id': `${SITE_URL}#game`,
    name: 'Kuboland',
    alternateName: [...new Set([...LANGS.map((l) => CONTENT[l].name), 'Куболенд'])],
    url: SITE_URL,
    description: c.desc(COUNTS),
    image: `${SITE_URL}og.jpg`,
    genre: ['Puzzle', 'Block puzzle'],
    applicationCategory: 'GameApplication',
    operatingSystem: PLAY_LIVE ? 'Web browser, Android' : 'Web browser',
    gamePlatform: PLAY_LIVE ? ['Web browser', 'Android'] : ['Web browser'],
    playMode: 'SinglePlayer',
    inLanguage: LANGS,
    isAccessibleForFree: true,
    softwareVersion: VERSION,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    ...(PLAY_LIVE ? { installUrl: PLAY_URL } : {}),
  };
}

const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

// ─── Başlıqdakı taxta: fiqur boş yerə düşür, sıra dolur, partlayır (SVG + CSS, JavaScript yoxdur) ───
const COLOR = { r: '#ff3d6e', o: '#ff8a2b', y: '#ffd23f', g: '#2fe39a', c: '#27d3f5', b: '#4f7bff', p: '#b65cff' };
const BOARD = ['........', '......oo', 'yy....oo', 'yy..gg..', 'ccc...cc', '.bb.gg..', 'bbb...pp', '.b.rrrpp'];
const HOT = 4;
function boardSvg(alt) {
  const cell = (x, y, k) => `<use href="#c" x="${x}" y="${y}" color="${COLOR[k]}"/>`;
  // partlayan xana ayrıca <g>-dədir: brauzer kiçilmə mərkəzini <use>-un x/y-i ilə səhv hesablayır
  const hotCell = (x, k) => `<g class="hot" style="--d:${Math.abs(x - 4)}">${cell(x, HOT, k)}</g>`;
  let sockets = '';
  let rest = '';
  let hot = '';
  BOARD.forEach((row, y) => [...row].forEach((k, x) => {
    sockets += `<use href="#s" x="${x}" y="${y}"/>`;
    if (k === '.') return;
    if (y === HOT) hot += hotCell(x, k);
    else rest += cell(x, y, k);
  }));
  const piece = [3, 4, 5].map((x) => hotCell(x, 'p')).join('');
  const tray = (tx, cells) => `<g transform="translate(${tx} 8.75) scale(.62)">${cells.map(([x, y, k]) => cell(x, y, k)).join('')}</g>`;
  return `<svg class="board" viewBox="-.35 -.35 8.7 10.7" role="img" aria-label="${esc(alt)}"><defs><symbol id="s" viewBox="0 0 1 1" width="1" height="1"><rect x=".04" y=".04" width=".92" height=".92" rx=".16" fill="#fff" opacity=".07"/></symbol><symbol id="c" viewBox="0 0 1 1" width="1" height="1"><rect x=".04" y=".04" width=".92" height=".92" rx=".18" fill="currentColor"/><path d="M.04.74V.78A.18.18 0 0 0 .22.96H.78A.18.18 0 0 0 .96.78V.74A.18.18 0 0 1 .78.84H.22A.18.18 0 0 1 .04.74Z" fill="#000" opacity=".24"/><rect x=".14" y=".12" width=".72" height=".2" rx=".1" fill="#fff" opacity=".42"/></symbol></defs>
<rect x="-.3" y="-.3" width="8.6" height="8.6" rx=".5" fill="#0c0828"/>${sockets}${rest}${hot}${tray(0.4, [[0, 0, 'y'], [0, 1, 'y'], [1, 1, 'y']])}${tray(6.1, [[0, 0, 'r'], [1, 0, 'r'], [0, 1, 'r'], [1, 1, 'r']])}<g class="piece">${piece}</g><text class="plus" x="4" y="4.85" text-anchor="middle">+${COUNTS.l1}</text></svg>`;
}

const fontFaces = () =>
  fs.readFileSync(path.join(ROOT, 'www/css/style.css'), 'utf8').match(/@font-face\s*\{[^}]+\}/g).join('\n').replace(/url\((['"]?)[^)]*?fonts\//g, 'url($1../fonts/');

const CSS = `
:root{color-scheme:dark;--ink:#fff;--soft:#d6cbff;--night:#130a3a;--violet:#2f1673;--sun:#ffd23f;--rose:#ff3d6e}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:20px}
body{margin:0;background:var(--night);color:var(--ink);font:17px/1.6 Nunito,system-ui,sans-serif;overflow-x:clip}
a{color:inherit}
h1,h2,h3{margin:0;line-height:1.1;font-weight:900;text-wrap:balance}
h1{font-size:clamp(34px,5.4vw,58px)}h2{font-size:clamp(27px,3.6vw,40px)}h3{font-size:21px;line-height:1.25}
p{margin:0}
.in{max-width:1160px;margin:auto;padding-inline:max(5vw,18px)}
section>.in{padding-block:clamp(44px,7vw,88px)}
header{background:var(--violet)}
nav{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;padding-block:14px}
nav b{font-size:21px;margin-inline-end:auto}nav a{text-decoration:none;min-height:44px;display:flex;align-items:center;color:var(--soft)}
nav a[aria-current]{color:var(--sun);font-weight:800}nav a:hover{color:#fff}
.hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:clamp(24px,5vw,72px);align-items:center;padding-block:clamp(18px,3vw,36px) clamp(36px,5vw,64px)}
.hero p{font-size:clamp(18px,1.7vw,21px);max-width:34em;margin-top:18px}.hero p.s{color:var(--soft);margin-top:12px}
.btn{display:inline-flex;align-items:center;min-height:56px;padding:8px 30px;border-radius:18px;background:var(--sun);color:#2a1700;font-weight:900;font-size:20px;text-decoration:none;box-shadow:0 5px 0 #c98a00;margin-top:26px}
.btn:hover{background:#ffe07a}.btn+.btn{margin-inline-start:12px;background:#2fe39a;box-shadow:0 5px 0 #0f9a63}
a:focus-visible{outline:3px solid #27d3f5;outline-offset:3px;border-radius:6px}
.note{font-size:15px;color:var(--soft)}.hero .note{font-size:15px}
.board{width:100%;max-width:430px;height:auto;display:block;margin-inline:auto}
.plus{font:900 1.35px Nunito,system-ui,sans-serif;fill:#fff;opacity:0;paint-order:stroke;stroke:#2f1673;stroke-width:.24px}
.hot,.piece,.plus{transform-box:fill-box;transform-origin:center}
@keyframes drop{0%,14%{transform:translateY(4.72px) scale(.62)}36%,100%{transform:none}}
@keyframes pop{0%,42%{opacity:1;transform:none}47%{opacity:1;transform:scale(1.16)}55%,90%{opacity:0;transform:scale(.2)}91%{opacity:0;transform:none}97%,100%{opacity:1;transform:none}}
@keyframes plus{0%,48%{opacity:0;transform:translateY(.5px) scale(.6)}56%,74%{opacity:1;transform:none}84%,100%{opacity:0;transform:translateY(-.9px)}}
.piece{animation:drop 5.5s cubic-bezier(.3,1.25,.5,1) infinite}.hot{animation:pop 5.5s calc(var(--d)*45ms) ease-in infinite backwards}.plus{animation:plus 5.5s ease-out infinite}
.steps,.modes{list-style:none;margin:32px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(20px,3vw,40px)}
.steps svg{width:100%;max-width:190px;height:auto;display:block;margin-bottom:16px}
.steps p,.modes p{margin-top:8px;color:var(--soft)}
.modes{gap:16px}.modes li{padding:26px 24px 30px;border-radius:24px;color:#160a35}.modes p{color:inherit}
.modes li:nth-child(1){background:#c99bff}.modes li:nth-child(2){background:#3fe6a5}.modes li:nth-child(3){background:#5cdcf7}
.shots{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;margin:30px 0 0;padding:0 0 14px;list-style:none}
.shots li{flex:1 0 220px;scroll-snap-align:start}.shots img{width:100%;height:auto;display:block;border-radius:22px}.shots p{font-size:15px;margin-top:10px;color:var(--soft)}
.facts{background:var(--sun);color:#23103f}
dl{margin:26px 0 0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 48px}
dl div{display:grid;grid-template-columns:9.5em minmax(0,1fr);gap:4px 16px;padding:13px 0;border-top:2px solid #23103f2e}
dt{font-weight:900}dd{margin:0}
.faq{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:30px 56px;margin-top:32px}.faq p{margin-top:8px;color:var(--soft);max-width:62ch}
.cta{background:var(--violet);text-align:center}
footer{background:#0a0524;color:var(--soft);font-size:15px}footer .in{padding-block:26px 34px;display:flex;flex-wrap:wrap;gap:6px 24px}footer a{min-height:32px}
footer span{margin-inline-start:auto}
@media(max-width:820px){.hero{grid-template-columns:minmax(0,1fr)}.board{max-width:300px}.steps,.modes,dl,.faq{grid-template-columns:minmax(0,1fr)}.steps li{display:grid;grid-template-columns:104px minmax(0,1fr);gap:0 18px;align-items:start}.steps svg{margin:0}.shots li{flex-basis:200px}footer span{margin-inline-start:0;width:100%}}
@media(max-width:560px){nav{gap:0 18px}nav b{width:100%}dl div{grid-template-columns:minmax(0,1fr)}.btn{width:100%;justify-content:center}.btn+.btn{margin-inline-start:0}}
@media(prefers-reduced-motion:reduce){.piece,.hot,.plus{animation:none}}
`;

// Üç addımın kiçik şəkilləri
const mini = (rows) => {
  const w = rows[0].length;
  let s = '';
  rows.forEach((r, y) => [...r].forEach((k, x) => { s += k === '.' ? `<use href="#s" x="${x}" y="${y}"/>` : `<use href="#c" x="${x}" y="${y}" color="${COLOR[k]}"/>`; }));
  return `<svg viewBox="-.2 -.2 ${w + 0.4} ${rows.length + 0.4}" aria-hidden="true"><rect x="-.2" y="-.2" width="${w + 0.4}" height="${rows.length + 0.4}" rx=".4" fill="#0c0828"/>${s}</svg>`;
};
const STEP_ART = [mini(['.....', '.yy..', '..yy.', '.....']), mini(['.....', '..g..', 'ccccc', '.gg..']), mini(['rrrrr', '..o..', 'ppppp', '.oo..'])];

export function renderPage(lang) {
  const c = CONTENT[lang];
  const n = COUNTS;
  const url = pageUrl(lang);
  const faq = c.faq(n, PLAY_LIVE);
  const buttons = `<a class="btn" href="../">${esc(c.play)}</a>${PLAY_LIVE ? `<a class="btn" href="${PLAY_URL}">${esc(c.store)}</a>` : ''}`;
  const langNav = LANGS.map((l) => `<a href="../${l}/" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="page"' : ''}>${CONTENT[l].label}</a>`).join('');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.desc(n))}" />
<link rel="canonical" href="${url}" />
${alternates().join('\n')}
<meta name="theme-color" content="#2f1673" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Kuboland" />
<meta property="og:locale" content="${c.locale}" />
<meta property="og:title" content="${esc(c.name)}" />
<meta property="og:description" content="${esc(c.desc(n))}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${SITE_URL}img/${lang}-og.jpg" />
<meta property="og:image:width" content="1024" />
<meta property="og:image:height" content="500" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" href="../icons/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="../icons/apple-touch-icon.png" />
${ld(gameLd(lang))}
${ld({ '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${url}#faq`, inLanguage: lang, dateModified: UPDATED, about: { '@id': `${SITE_URL}#game` }, mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })}
<style>${fontFaces()}${CSS}</style>
</head>
<body>
<header><div class="in">
<nav aria-label="${esc(c.langs)}"><b>Kuboland</b>${langNav}</nav>
<div class="hero"><div><h1>${esc(c.name)}</h1><p>${esc(c.def)}</p><p class="s">${esc(c.def2)}</p>${buttons}${PLAY_LIVE ? '' : `<p class="note">${esc(c.testing)}</p>`}</div>${boardSvg(c.boardAlt)}</div>
</div></header>
<main>
<section><div class="in"><h2>${esc(c.howT)}</h2><ol class="steps">${c.how(n).map(([t, d], i) => `<li>${STEP_ART[i]}<div><h3>${esc(t)}</h3><p>${esc(d)}</p></div></li>`).join('')}</ol></div></section>
<section class="cta" style="text-align:start"><div class="in"><h2>${esc(c.modesT)}</h2><ul class="modes">${c.modes(n).map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ul></div></section>
<section><div class="in"><h2>${esc(c.shotsT)}</h2><ul class="shots">${c.shots.map((s, i) => `<li><img src="../img/${lang}-${i + 1}.webp" width="540" height="960" loading="lazy" alt="${esc(s)}" /><p>${esc(s)}</p></li>`).join('')}</ul></div></section>
<section class="facts"><div class="in"><h2>${esc(c.factsT)}</h2><dl>${c.facts(n, PLAY_LIVE).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div></section>
<section><div class="in"><h2>${esc(c.faqT)}</h2><div class="faq">${faq.map(([q, a]) => `<div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('')}</div></div></section>
<section class="cta"><div class="in"><h2>${esc(c.ctaT)}</h2>${buttons}</div></section>
</main>
<footer><div class="in"><a href="../privacy.html?lang=${lang}">${esc(c.privacy)}</a><a href="../delete-account.html?lang=${lang}">${esc(c.del)}</a><a href="https://github.com/elnur11calalov/kuboland">GitHub</a><span>Kuboland, ${esc(c.version)} ${VERSION}. ${esc(c.updated)}: <time datetime="${UPDATED}">${DATE(lang)}</time></span></div></footer>
</body>
</html>
`;
}

export function renderSitemap() {
  const alt = [...LANGS.map((l) => [l, pageUrl(l)]), ['x-default', SITE_URL]].map(([l, u]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[SITE_URL, ...LANGS.map(pageUrl)].map((u) => `<url><loc>${u}</loc><lastmod>${UPDATED}</lastmod>${alt}</url>`).join('\n')}
</urlset>
`;
}

// Oyunun ana səhifəsi: JavaScript işlətməyən botlar da oyunun nə olduğunu oxusun (yalnız saytda, APK-da yox)
export function enrichHome(html) {
  const head = [
    `<link rel="canonical" href="${SITE_URL}" />`,
    ...alternates(),
    ...Object.entries(VERIFY).map(([k, v]) => `<meta name="${k}" content="${esc(v)}" />`),
    ld(gameLd('en')),
  ].join('\n  ');
  const about = LANGS.map((l) => {
    const c = CONTENT[l];
    return `<section lang="${l}"><h2>${esc(c.name)}</h2><p>${esc(c.def)} ${esc(c.def2)}</p><p><a href="${l}/">${esc(c.faq(COUNTS, PLAY_LIVE)[0][0])}</a></p></section>`;
  }).join('\n    ');
  const noscript = `<noscript>
    <style>noscript{position:fixed;inset:0;z-index:99;overflow:auto;padding:24px;background:#130a3a;color:#fff;font:17px/1.6 system-ui,sans-serif}noscript a{color:#ffd23f}</style>
    <h1>Kuboland</h1>
    ${about}
    <p>Bu oyun üçün JavaScript tələb olunur. JavaScript is required to play.</p>
  </noscript>`;
  const out = html.replace('</head>', `  ${head}\n</head>`).replace(/<noscript>[\s\S]*?<\/noscript>/, () => noscript);
  if (!out.includes('rel="canonical"') || !out.includes('<h1>Kuboland</h1>')) throw new Error('index.html quruluşu dəyişib: enrichHome-u yoxla');
  return out;
}

export function build(out) {
  const home = path.join(out, 'index.html');
  const html = fs.readFileSync(home, 'utf8');
  if (!html.includes('rel="canonical"')) fs.writeFileSync(home, enrichHome(html));
  for (const l of LANGS) {
    fs.mkdirSync(path.join(out, l), { recursive: true });
    fs.writeFileSync(path.join(out, l, 'index.html'), renderPage(l));
  }
  fs.writeFileSync(path.join(out, 'sitemap.xml'), renderSitemap());
  fs.cpSync(path.join(ROOT, 'site/img'), path.join(out, 'img'), { recursive: true });
  for (const l of LANGS) fs.copyFileSync(path.join(ROOT, `store/${l}/feature-graphic.jpg`), path.join(out, `img/${l}-og.jpg`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) throw new Error('Qovluq göstər: node tools/gen-site.mjs <qovluq>');
  build(out);
  console.log(`${LANGS.length} səhifə + sitemap.xml → ${out}`);
}
