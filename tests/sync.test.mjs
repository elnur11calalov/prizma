// Sinxron modeli testləri: çox cihaz, toqquşma, köçürmə
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProfileModel, freshState, migrateV1, sanitizeState, MOVE_MISSIONS } from '../www/js/profile-model.js';
import {
  BASE,
  aggregate,
  combineAgg,
  coinsOf,
  levelFromXp,
  totalXpFor,
  mergeMissions,
  parseCloudDoc,
  sanitizeReplica,
  hasMeaningfulProgress,
} from '../www/js/sync-merge.js';
import { xpForLevel } from '../www/js/config.js';

// İki cihaz eyni hesabda: hər biri öz replikasını yazır, digərininkini oxuyur
function twoDevices() {
  const a = new ProfileModel(freshState());
  const b = new ProfileModel(freshState());
  a.s.owner = b.s.owner = 'uid1';
  return { a, b };
}
function sync(...models) {
  const cloud = {};
  for (const m of models) cloud[m.s.rid] = JSON.parse(JSON.stringify(m.s.me));
  for (const m of models) m.setOthers(cloud);
}

test('yeni profil: başlanğıc kristal və gücləndiricilər', () => {
  const m = new ProfileModel(freshState());
  assert.equal(m.coins, BASE.coins);
  assert.equal(m.booster('undo'), 2);
  assert.equal(m.booster('bomb'), 1);
  assert.equal(m.levelInfo().level, 1);
});

test('kristallar: iki cihazda qazanc və xərc itmir, ikiqat sayılmır', () => {
  const { a, b } = twoDevices();
  a.addCoins(100);
  b.addCoins(40);
  assert.ok(b.spend(30));
  sync(a, b);
  // 150 + 100 + 40 - 30
  assert.equal(a.coins, 260);
  assert.equal(b.coins, 260);
  // Təkrar sinxron dəyəri dəyişmir (idempotent)
  sync(a, b);
  sync(a, b);
  assert.equal(a.coins, 260);
});

test('xərc balansdan çox ola bilməz', () => {
  const m = new ProfileModel(freshState());
  assert.equal(m.spend(BASE.coins + 1), false);
  assert.equal(m.coins, BASE.coins);
  assert.ok(m.spend(BASE.coins));
  assert.equal(m.coins, 0);
});

test('gücləndiricilər cihazlar arasında düzgün birləşir', () => {
  const { a, b } = twoDevices();
  assert.ok(a.useBooster('undo'));
  b.addBooster('bomb', 3);
  sync(a, b);
  assert.equal(a.booster('undo'), 1);
  assert.equal(b.booster('bomb'), 4);
});

test('XP cəmlənir, səviyyə ümumi XP-dən hesablanır', () => {
  const { a, b } = twoDevices();
  const need = xpForLevel(1);
  a.addXp(need - 10);
  b.addXp(20);
  sync(a, b);
  assert.equal(a.levelInfo().level, 2);
  assert.equal(a.levelInfo().xp, 10);
});

test('səviyyə mükafatı başqa cihazda artıq verilibsə təkrarlanmır', () => {
  const { a, b } = twoDevices();
  const ups = a.addXp(xpForLevel(1));
  assert.equal(ups.length, 1);
  assert.equal(ups[0].level, 2);
  sync(a, b);
  // b-də XP artsa da 2-ci səviyyə üçün yenidən mükafat verilmir
  const ups2 = b.addXp(5);
  assert.equal(ups2.length, 0);
});

test('statistika: toplanan sahələr cəm, rekordlar maksimum', () => {
  const { a, b } = twoDevices();
  a.stat('games', 3);
  b.stat('games', 2);
  a.setBest(1200);
  b.setBest(900);
  a.stat('bestCombo', 4, 'max');
  b.stat('bestCombo', 7, 'max');
  sync(a, b);
  const s = a.stats();
  assert.equal(s.games, 5);
  assert.equal(s.best, 1200);
  assert.equal(s.bestCombo, 7);
});

test('temalar birləşir; seçilmiş tema son yazana görə (LWW)', async () => {
  const { a, b } = twoDevices();
  a.unlockTheme('neon');
  b.unlockTheme('bead');
  a.setLww('theme', 'neon');
  await new Promise((r) => setTimeout(r, 5));
  b.setLww('theme', 'bead');
  sync(a, b);
  assert.ok(a.ownsTheme('neon') && a.ownsTheme('bead'));
  assert.equal(a.theme, 'bead');
  assert.equal(b.theme, 'bead');
});

test('alınmamış tema seçilə bilməz (etibarsız buluda qarşı)', () => {
  const m = new ProfileModel(freshState());
  m.setLww('theme', 'royal');
  assert.equal(m.theme, 'prism');
});

test('gündəlik hədiyyə: bir cihazda alınıbsa, digərində bu gün yenidən verilmir', () => {
  const { a, b } = twoDevices();
  const today = '2026-11-27';
  assert.ok(a.markDailyClaimed(today));
  sync(a, b);
  assert.equal(b.dailyStatus(today).available, false);
  assert.equal(b.markDailyClaimed(today), null);
  // Növbəti gün seriya davam edir
  const st = b.dailyStatus('2026-11-28');
  assert.ok(st.available);
  assert.equal(st.streak, 1);
  // Bir gün buraxılsa seriya sıfırlanır
  assert.equal(b.dailyStatus('2026-11-30').streak, 0);
});

test('tapşırıqlar: eyni gün irəliləyiş cəmlənir, "max" növləri maksimumla', () => {
  const { a, b } = twoDevices();
  const day = '2026-11-27';
  a.ensureMissions(day);
  sync(a, b);
  b.ensureMissions(day); // a-nın siyahısı artıq var — yenisi yaradılmır
  const list = a.missions().list;
  const sumType = list.find((m) => !['score', 'combo'].includes(m.type));
  a.missionEvent(sumType.type, 2);
  b.missionEvent(sumType.type, 3);
  sync(a, b);
  const got = b.missions().list.find((m) => m.type === sumType.type);
  assert.equal(got.progress, Math.min(sumType.goal, 5));
  assert.equal(a.missions().list.length, 3);
});

test('tapşırıq bir cihazda alınıbsa, digərində təkrar alınmır', () => {
  const { a, b } = twoDevices();
  const day = '2026-11-27';
  a.ensureMissions(day);
  const m0 = a.missions().list[0];
  a.missionEvent(m0.type, m0.goal, 'max');
  assert.equal(a.markMissionClaimed(0), m0.reward);
  sync(a, b);
  assert.equal(b.markMissionClaimed(0), 0);
  assert.equal(a.markMissionClaimed(0), 0);
});

test('mergeMissions: kanonik siyahı ən tez yaradılan qeyddən götürülür', () => {
  const r1 = { day: '2026-11-27', g: 200, list: [{ type: 'lines', goal: 10, reward: 5 }], p: { lines: 4 }, cl: {} };
  const r2 = { day: '2026-11-27', g: 100, list: [{ type: 'blocks', goal: 50, reward: 7 }], p: { blocks: 9, lines: 3 }, cl: {} };
  const r3 = { day: '2026-11-26', g: 50, list: [{ type: 'games', goal: 2, reward: 1 }], p: { games: 2 }, cl: {} };
  const m = mergeMissions([r1, r2, r3]);
  assert.equal(m.day, '2026-11-27');
  assert.deepEqual(m.list.map((x) => x.type), ['blocks']);
  assert.equal(m.list[0].progress, 9);
});

test('epoxa: köhnə epoxadakı replikalar nəzərə alınmır', () => {
  const r0 = sanitizeReplica({ ep: 0, c: { e: 1000, s: 0 } });
  const r1 = sanitizeReplica({ ep: 1, c: { e: 10, s: 0 } });
  assert.equal(coinsOf(aggregate([r0, r1], 1)), BASE.coins + 10);
  assert.equal(coinsOf(aggregate([r0, r1], 0)), BASE.coins + 1000);
});

test('sanitizeReplica: zərərli/səhv dəyərlər təmizlənir', () => {
  const r = sanitizeReplica({ ep: -5, c: { e: 'abc', s: -10 }, xp: Infinity, th: ['neon', 42, null], lw: { theme: ['x'.repeat(100), 5] }, dl: { last: 'bad' } });
  assert.equal(r.ep, 0);
  assert.equal(r.c.e, 0);
  assert.equal(r.c.s, 0);
  assert.equal(r.xp, 0);
  assert.deepEqual(r.th, ['prism', 'neon']);
  assert.equal(r.lw.theme[0].length, 32);
  assert.equal(r.dl.last, null);
});

test('parseCloudDoc: etibarsız replika açarları atılır', () => {
  const p = parseCloudDoc({ epoch: 2, devices: { rabc1234: { ep: 2 }, '../x': { ep: 2 }, R0: {} } });
  assert.equal(p.epoch, 2);
  assert.deepEqual(Object.keys(p.replicas), ['rabc1234']);
});

test('v1 profili itkisiz köçürülür', () => {
  const v1 = {
    coins: 420,
    xp: 30,
    level: 3,
    best: 5555,
    boosters: { undo: 0, bomb: 4, refresh: 2 },
    themes: ['prism', 'neon'],
    theme: 'neon',
    settings: { sfx: false, music: true, vibration: true, lang: 'en', reducedMotion: false },
    stats: { games: 12, totalScore: 30000, lines: 200, bestCombo: 6, perfect: 2, blocks: 900, time: 3600, maxLines: 4 },
    daily: { last: '2026-11-26', streak: 3, claimedToday: '2026-11-26' },
    missions: { day: '2026-11-27', list: [{ type: 'lines', goal: 15, reward: 40, progress: 7, claimed: false }] },
    tutorialDone: true,
    freeReviveDay: '2026-11-26',
  };
  const m = new ProfileModel(migrateV1(v1));
  assert.equal(m.coins, 420);
  assert.equal(m.booster('undo'), 0);
  assert.equal(m.booster('bomb'), 4);
  assert.equal(m.levelInfo().level, 3);
  assert.equal(m.levelInfo().xp, 30);
  assert.equal(m.best, 5555);
  assert.equal(m.theme, 'neon');
  assert.ok(m.ownsTheme('neon'));
  assert.equal(m.stats().games, 12);
  assert.equal(m.stats().maxLines, 4);
  assert.equal(m.dailyStatus('2026-11-27').streak, 3);
  assert.equal(m.missions().list[0].progress, 7);
  assert.equal(m.tutorialDone, true);
  assert.equal(m.s.settings.lang, 'en');
  // Saxlanma → oxunma dövrü
  const again = new ProfileModel(sanitizeState(JSON.parse(JSON.stringify(m.s))));
  assert.equal(again.coins, 420);
  assert.equal(again.best, 5555);
});

test('levelFromXp və totalXpFor bir-birinin tərsidir', () => {
  for (const [lv, xp] of [[1, 0], [2, 5], [7, 100], [20, 0]]) {
    const r = levelFromXp(totalXpFor(lv, xp));
    assert.equal(r.level, lv);
    assert.equal(r.xp, xp);
  }
});

test('qonaq irəliləyişinin "əhəmiyyətli" olması', () => {
  const m = new ProfileModel(freshState());
  assert.equal(hasMeaningfulProgress(m.view()), false);
  m.stat('games', 1);
  assert.equal(hasMeaningfulProgress(m.view()), true);
});

test('combineAgg aggregate ilə eyni nəticəni verir', () => {
  const { a, b } = twoDevices();
  a.addCoins(30);
  a.setBest(10);
  b.addXp(50);
  b.unlockTheme('neon');
  const all = aggregate([a.s.me, b.s.me], 0);
  const comb = combineAgg(aggregate([a.s.me], 0), aggregate([b.s.me], 0));
  assert.equal(coinsOf(all), coinsOf(comb));
  assert.equal(all.xp, comb.xp);
  assert.deepEqual([...all.th].sort(), [...comb.th].sort());
});

test('başqa cihazın yeni epoxası qəbul edilir, gözləyən yerli sıfırlama ləğv olunur', async () => {
  const { progress } = await import('../www/js/progress.js');
  progress.addCoins(40);
  progress.m.s.meta.needsOverwrite = true;
  const cloudRep = sanitizeReplica({ ep: 5, c: { e: 7, s: 0 } });
  progress.applyCloud({ epoch: 5, replicas: { rcloud0001: cloudRep } });
  assert.equal(progress.s.epoch, 5);
  assert.equal(progress.meta.needsOverwrite, false);
  assert.equal(progress.coins, BASE.coins + 7);
});

// ─── "Geri al": gedişin profildəki izi geri qaytarılır (xəta 4) ───
// Gedişi geri alıb təkrar qoyan oyunçu xətləri, blokları, tapşırıq irəliləyişini ikiqat saymamalıdır.
function modelWithMoveMission() {
  for (let d = 1; d <= 28; d++) {
    const m = new ProfileModel(freshState());
    const day = `2026-11-${String(d).padStart(2, '0')}`;
    m.ensureMissions(day);
    const t = m.missions().list.find((x) => MOVE_MISSIONS.includes(x.type) && !['score', 'combo', 'linesGame'].includes(x.type));
    if (t) return { m, day, type: t.type };
  }
  throw new Error('gedişlə artan tapşırıq tapılmadı');
}

test('geri al: gedişin statistikası və tapşırıq irəliləyişi əvvəlki halına qayıdır', () => {
  const { m, type } = modelWithMoveMission();
  m.stat('lines', 5);
  m.stat('bestCombo', 3, 'max');
  m.missionEvent(type, 1);
  const mark = m.moveMark();
  // gediş: xətt, blok, seriya rekordu, tapşırıq
  m.stat('lines', 3);
  m.stat('blocks', 4);
  m.stat('moves', 1);
  m.stat('time', 2);
  m.stat('bestCombo', 7, 'max');
  m.missionEvent(type, 2);
  assert.ok(m.undoMove(mark));
  const st = m.stats();
  assert.equal(st.lines, 5);
  assert.equal(st.blocks || 0, 0);
  assert.equal(st.moves || 0, 0);
  assert.equal(st.bestCombo, 3);
  assert.equal(st.time, 2, 'oyun vaxtı real vaxtdır — geri qayıtmır');
  assert.equal(m.missions().list.find((x) => x.type === type).progress, 1);
  // təkrar qoyulan gediş yalnız bir dəfə sayılır
  m.stat('lines', 3);
  m.missionEvent(type, 2);
  assert.equal(m.stats().lines, 8);
  assert.equal(m.missions().list.find((x) => x.type === type).progress, Math.min(3, m.missions().list.find((x) => x.type === type).goal));
});

test('geri al: gecəyarısından sonra yeni günün tapşırıqlarına toxunulmur', () => {
  const { m, type } = modelWithMoveMission();
  const mark = m.moveMark();
  m.missionEvent(type, 2);
  // gün dəyişdi (yeni siyahı) — köhnə günün qeydi yeni günə yazılmamalıdır
  m.me.ms = { day: '2026-12-31', g: 1, list: [], p: { [type]: 9 }, cl: {} };
  m.undoMove(mark);
  assert.equal(m.me.ms.p[type], 9);
});

test('geri al: azalan sayğaclar sinxronda digər cihaza düzgün çatır', () => {
  const { a, b } = twoDevices();
  a.stat('lines', 10);
  b.stat('lines', 4);
  sync(a, b);
  const mark = a.moveMark();
  a.stat('lines', 2);
  sync(a, b);
  assert.equal(b.stats().lines, 16);
  a.undoMove(mark);
  sync(a, b);
  assert.equal(b.stats().lines, 14);
  assert.equal(a.stats().lines, 14);
});
