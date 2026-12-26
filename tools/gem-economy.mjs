// Kristal iqtisadiyyatının hesablaması: bir oyunçu gündə orta hesabla neçə kristal qazanır və
// bütün kolleksiyanı neçə günə ala bilər?   İşlətmək:  node tools/gem-economy.mjs
// Oyun başına xal rəqəmləri bot simulyasiyasındandır (zəif / orta / güclü oyunçu).
import { pathToFileURL } from 'node:url';
import {
  THEMES, SOUND_PACKS, BOARDS, EFFECTS, ACHIEVEMENT_GROUPS, DAILY_REWARDS, MISSION_TEMPLATES, WEEKLY_TEMPLATES,
  WEEKLY_CHEST, DAILY_BONUS, gameGems, levelUpGems,
} from '../www/js/config.js';
import { levelReward, chestReward, CHEST_STARS } from '../www/js/adventure.js';
import { getLevel, TOTAL_LEVELS, WORLDS, WORLD_COINS } from '../www/js/levels.js';
import { levelFromXp } from '../www/js/sync-merge.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);
const avg = (a) => sum(a) / a.length;

// games — gündə oyun; score — oyun başına xal; daily/weekly — tapşırıqların yerinə yetirilən payı;
// journey — gündə keçilən yeni səviyyə; ach — bu müddətdə açılan uğurların payı
export const PLAYERS = {
  casual: { games: 2, score: 7000, daily: 0.4, weekly: 0.2, journey: 1, ach: 0.2 },
  regular: { games: 5, score: 10000, daily: 0.8, weekly: 0.6, journey: 2, ach: 0.4 },
  heavy: { games: 10, score: 13000, daily: 1, weekly: 1, journey: 3, ach: 0.6 },
  skilled: { games: 5, score: 47000, daily: 1, weekly: 1, journey: 2, ach: 0.6 },
};

export const collectionPrice = () => sum([THEMES, SOUND_PACKS, BOARDS, EFFECTS].flatMap((l) => l.map((i) => i.price)));

// İlk `days` günün gündəlik ortalaması (birdəfəlik mükafatlar da bura düşür)
export function dailyIncome(p, days = 60) {
  const tier = (list, k) => avg(list.map((m) => m.reward[k]));
  let journeyAll = WORLDS.length * WORLD_COINS;
  for (let n = 1; n <= TOTAL_LEVELS; n++) journeyAll += levelReward(getLevel(n), 0, 3) + gameGems(4000);
  for (let k = 0; k < (TOTAL_LEVELS * 3) / CHEST_STARS; k++) journeyAll += chestReward(k).coins;
  const { level } = levelFromXp((p.games * p.score * days) / 8);
  let ups = 0;
  for (let l = 2; l <= level; l++) ups += levelUpGems(l);
  const parts = {
    games: p.games * gameGems(p.score),
    login: sum(DAILY_REWARDS.map((d) => d.coins || 0)) / DAILY_REWARDS.length,
    missions: p.daily * (2 * tier(MISSION_TEMPLATES, 1) + tier(MISSION_TEMPLATES, 2)),
    dailyChallenge: p.daily * DAILY_BONUS,
    weekly: (p.weekly * (3 * tier(WEEKLY_TEMPLATES, 1) + 2 * tier(WEEKLY_TEMPLATES, 2) + WEEKLY_CHEST.coins)) / 7,
    levels: ups / days,
    journey: (journeyAll / TOTAL_LEVELS) * Math.min(p.journey, TOTAL_LEVELS / days),
    achievements: (p.ach * sum(ACHIEVEMENT_GROUPS.flatMap((g) => g.tiers.map((t) => t[1])))) / days,
  };
  return { total: sum(Object.values(parts)), parts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const price = collectionPrice();
  console.log(`Bütün kolleksiya: ${price} kristal`);
  for (const [name, p] of Object.entries(PLAYERS)) {
    const { total, parts } = dailyIncome(p);
    console.log(`${name.padEnd(8)} gündə ${Math.round(total)} | kolleksiya ${Math.round(price / total)} gün |`,
      Object.entries(parts).map(([k, v]) => `${k} ${Math.round(v)}`).join(', '));
  }
}
