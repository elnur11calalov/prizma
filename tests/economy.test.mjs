import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyIncome, collectionPrice, PLAYERS } from '../tools/gem-economy.mjs';
import { gameGems, levelUpGems, DAILY_REWARDS, THEMES, INVITE_REWARD, INVITE_GIFT } from '../www/js/config.js';

// Kristal az qazanılmalıdır: reklam, kristal paketi və abunəlik gələndə oyunçuda artıq kristal yığılmasın.
test('adi oyunçu gündə 200–350 kristal qazanır, kolleksiya ən azı 6 aya yığılır', () => {
  const { total } = dailyIncome(PLAYERS.regular);
  assert.ok(total >= 200 && total <= 350, `gündə ${Math.round(total)}`);
  assert.ok(collectionPrice() / total >= 180, `${Math.round(collectionPrice() / total)} gün`);
});

test('çox oynayan da kolleksiyanı 3 aydan tez yığa bilmir, az oynayan isə tamam əliboş qalmır', () => {
  for (const p of [PLAYERS.heavy, PLAYERS.skilled]) assert.ok(collectionPrice() / dailyIncome(p).total >= 90);
  const cheapest = Math.min(...THEMES.filter((t) => t.price > 0).map((t) => t.price));
  assert.ok(cheapest / dailyIncome(PLAYERS.casual).total <= 5, 'ən ucuz temaya 5 gündən çox lazımdır');
});

test('oyun sonu: hər 1000 xal = 1 kristal, dirçəlişdən sonra eyni xala ikinci dəfə verilmir', () => {
  assert.equal(gameGems(999), 0);
  assert.equal(gameGems(5000), 5);
  assert.equal(gameGems(150000), 150);
  // 5 700 xalda ödənilib, dirçəlişdən sonra 9 200-ə çatıb → cəmi 9
  assert.equal(gameGems(5700) + gameGems(9200, 5700), gameGems(9200));
});

test('səviyyə artımının, giriş hədiyyəsinin və dəvətin həddi', () => {
  for (let l = 2; l < 300; l++) assert.ok(levelUpGems(l) > 0 && levelUpGems(l) <= 60);
  assert.ok(DAILY_REWARDS.every((r) => (r.coins || 0) <= 50));
  assert.ok(INVITE_REWARD <= 100 && INVITE_GIFT <= INVITE_REWARD);
});
