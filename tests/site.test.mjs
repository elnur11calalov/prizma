// "Kuboland haqqında" səhifələri: axtarış sistemləri və Aİ-lər bunları mənbə kimi oxuyur — düzgün və tam olmalıdır
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { CONTENT } from '../tools/site-content.mjs';
import { renderPage, renderSitemap, enrichHome, pageUrl, LANGS, COUNTS, PLAY_LIVE } from '../tools/gen-site.mjs';
import { SITE_URL } from '../www/js/config.js';

const ROOT = new URL('../', import.meta.url);
const lds = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('4 dilin məzmunu eyni quruluşdadır, boş mətn yoxdur', () => {
  const shape = (l) => {
    const c = CONTENT[l];
    return [Object.keys(c).sort().join(), c.how(COUNTS).length, c.modes(COUNTS).length, c.shots.length, c.facts(COUNTS, false).length, c.faq(COUNTS, false).length].join('|');
  };
  for (const l of LANGS) assert.equal(shape(l), shape('en'), l);
  for (const l of LANGS)
    for (const live of [true, false]) {
      const all = [CONTENT[l].desc(COUNTS), ...CONTENT[l].facts(COUNTS, live).flat(), ...CONTENT[l].faq(COUNTS, live).flat(), ...CONTENT[l].how(COUNTS).flat(), ...CONTENT[l].modes(COUNTS).flat()];
      assert.ok(all.every((s) => s && !/undefined|NaN/.test(s)), l);
    }
});

test('səhifə JavaScript-siz oxunur: ad, izah, cavablar və keçidlər HTML-dədir', () => {
  for (const l of LANGS) {
    const html = renderPage(l);
    const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '');
    assert.ok(html.includes(`<html lang="${l}">`) && html.includes(`<link rel="canonical" href="${pageUrl(l)}" />`));
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    for (const [q] of CONTENT[l].faq(COUNTS, PLAY_LIVE)) assert.ok(text.includes(q.replace(/"/g, '&quot;')), q);
    for (const o of LANGS) assert.ok(html.includes(`hreflang="${o}" href="${pageUrl(o)}"`));
    assert.ok(html.includes(`hreflang="x-default" href="${SITE_URL}"`));
    const [game, faq] = lds(html);
    assert.equal(game.name, 'Kuboland');
    assert.equal(faq.mainEntity.length, CONTENT[l].faq(COUNTS, PLAY_LIVE).length);
    assert.ok(!('aggregateRating' in game), 'uydurma reytinq olmaz');
    const title = html.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(title.length <= 70, `${l} başlıq uzundur: ${title.length}`);
    assert.ok(CONTENT[l].desc(COUNTS).length <= 170, `${l} təsvir uzundur: ${CONTENT[l].desc(COUNTS).length}`);
    for (let i = 1; i <= 4; i++) assert.ok(existsSync(new URL(`site/img/${l}-${i}.webp`, ROOT)));
    assert.ok(existsSync(new URL(`store/${l}/feature-graphic.jpg`, ROOT)));
  }
});

test('Play-də açıq olmayanda yükləmə linki göstərilmir', () => {
  for (const l of LANGS) assert.equal(renderPage(l).includes('play.google.com/store'), PLAY_LIVE);
});

test('oyunun ana səhifəsi və sitemap', () => {
  const src = readFileSync(new URL('www/index.html', ROOT), 'utf8');
  const html = enrichHome(src);
  assert.ok(html.includes(`<link rel="canonical" href="${SITE_URL}" />`));
  for (const l of LANGS) assert.ok(html.includes(CONTENT[l].def.replace(/"/g, '&quot;')) && html.includes(`<a href="${l}/">`));
  assert.equal(lds(html)[0].url, SITE_URL);
  assert.ok(html.includes('<script type="module" src="js/main.js"></script>'), 'oyun skripti yerindədir');
  const map = renderSitemap();
  for (const u of [SITE_URL, ...LANGS.map(pageUrl)]) assert.ok(map.includes(`<loc>${u}</loc>`));
});
