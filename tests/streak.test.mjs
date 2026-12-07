// Gündəlik çağırış seriyası, seriya qoruyucusu (sinxron daxil) və gündəlik xatırlatmanın planı
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProfileModel, freshState, streakOf, missedDays, shiftUtcDay } from '../www/js/profile-model.js';
import { sanitizeReplica, aggregate } from '../www/js/sync-merge.js';
import { FREEZE_MAX, FREEZE_EVERY } from '../www/js/config.js';
import { planReminders, REMINDER_IDS } from '../www/js/services/reminders.js';

const S = (...keys) => new Set(keys);
const days = (from, n) => Array.from({ length: n }, (_, i) => shiftUtcDay(from, i));

test('UTC günü sürüşdürmə: ay və il keçidi', () => {
  assert.equal(shiftUtcDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftUtcDay('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftUtcDay('2028-03-01', -1), '2028-02-29');
});

test('seriya: bu gün oynanıbsa bu gün daxil, oynanmayıbsa dünəndən sayılır', () => {
  const played = S(...days('2026-12-03', 5)); // 3..7
  assert.deepEqual(streakOf(played, S(), '2026-12-07'), { count: 5, today: true, best: 5 });
  // bu gün (8-i) hələ oynanmayıb — seriya yaşayır (dünənə qədər)
  assert.deepEqual(streakOf(played, S(), '2026-12-08'), { count: 5, today: false, best: 5 });
  // dünən də oynanmayıb — seriya qırılıb, ən uzun qalır
  assert.deepEqual(streakOf(played, S(), '2026-12-09'), { count: 0, today: false, best: 5 });
  assert.deepEqual(streakOf(S(), S(), '2026-12-09'), { count: 0, today: false, best: 0 });
});

test('seriya: qorunan gün zənciri qırmır, amma saya düşmür', () => {
  const played = S('2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05');
  const frozen = S('2026-12-03');
  assert.equal(streakOf(played, frozen, '2026-12-05').count, 4);
  assert.equal(streakOf(played, S(), '2026-12-05').count, 2);
  assert.equal(streakOf(played, frozen, '2026-12-05').best, 4);
});

test('buraxılmış günlər', () => {
  const played = S('2026-12-01', '2026-12-02');
  assert.deepEqual(missedDays(played, S(), '2026-12-03'), []);
  assert.deepEqual(missedDays(played, S(), '2026-12-05'), ['2026-12-03', '2026-12-04']);
  assert.deepEqual(missedDays(played, S('2026-12-03'), '2026-12-05'), ['2026-12-04']);
  assert.equal(missedDays(S(), S(), '2026-12-05'), null);
});

function playedModel(from, n) {
  const m = new ProfileModel(freshState());
  for (const d of days(from, n)) m.markDailyPlayed(d);
  return m;
}

test('qoruyucu: bir buraxılmış gün avtomatik xilas olunur, qoruyucu azalır', () => {
  const m = playedModel('2026-12-01', 4); // 1..4
  assert.equal(m.freezes(), 0);
  assert.equal(m.addFreeze(1), 1);
  // 5-i buraxılıb, bu gün 6-sı
  assert.equal(m.dailyStreak('2026-12-06').count, 0);
  const r = m.applyStreakFreeze('2026-12-06');
  assert.deepEqual(r, { used: 1, streak: 4 });
  assert.equal(m.freezes(), 0);
  assert.equal(m.dayFrozen('2026-12-05'), true);
  assert.equal(m.dailyStreak('2026-12-06').count, 4);
  // təkrar çağırış heç nə etmir
  assert.equal(m.applyStreakFreeze('2026-12-06'), null);
  // bu gün oynayır — seriya 5
  m.markDailyPlayed('2026-12-06');
  assert.equal(m.dailyStreak('2026-12-06').count, 5);
});

test('qoruyucu: çatmırsa işlədilmir (seriya qırılır, qoruyucu qalır)', () => {
  const m = playedModel('2026-12-01', 3);
  m.addFreeze(1);
  // 4-ü və 5-i buraxılıb — 2 qoruyucu lazımdır
  assert.equal(m.applyStreakFreeze('2026-12-06'), null);
  assert.equal(m.freezes(), 1);
  m.addFreeze(1);
  assert.deepEqual(m.applyStreakFreeze('2026-12-06'), { used: 2, streak: 3 });
  assert.equal(m.freezes(), 0);
});

test('qoruyucu: heç vaxt oynamayana və dünən oynayana işlədilmir; ən çox FREEZE_MAX', () => {
  const fresh = new ProfileModel(freshState());
  fresh.addFreeze(1);
  assert.equal(fresh.applyStreakFreeze('2026-12-06'), null);
  const m = playedModel('2026-12-01', 5);
  m.addFreeze(5);
  assert.equal(m.freezes(), FREEZE_MAX);
  assert.equal(m.addFreeze(1), 0);
  assert.equal(m.applyStreakFreeze('2026-12-06'), null);
  assert.equal(m.freezes(), FREEZE_MAX);
});

test('hər FREEZE_EVERY günlük seriyada pulsuz qoruyucu', () => {
  const m = playedModel('2026-12-01', FREEZE_EVERY - 1);
  assert.equal(m.dailyStreakReward(shiftUtcDay('2026-12-01', FREEZE_EVERY - 2)).earned, 0);
  const last = shiftUtcDay('2026-12-01', FREEZE_EVERY - 1);
  m.markDailyPlayed(last);
  const r = m.dailyStreakReward(last);
  assert.equal(r.count, FREEZE_EVERY);
  assert.equal(r.earned, 1);
  assert.equal(m.freezes(), 1);
});

test('başlanan (bitməmiş) gündəlik də seriyaya sayılır', () => {
  const m = playedModel('2026-12-01', 2);
  m.markDailyAttempt('2026-12-03');
  assert.equal(m.dailyStreak('2026-12-03').count, 3);
  assert.equal(m.dailyStreak('2026-12-03').today, true);
});

test('sinxron: qoruyucu sayğacı cihazlar üzrə cəmlənir, qorunan günlər birləşir', () => {
  const a = sanitizeReplica({ fr: { e: 2, s: 1 }, fz: ['2026-12-03', 'pis', '2026-12-03'] });
  const b = sanitizeReplica({ fr: { e: 1, s: 0 }, fz: ['2026-12-05'] });
  assert.deepEqual(a.fr, { e: 2, s: 1 });
  assert.deepEqual(a.fz, ['2026-12-03']);
  const agg = aggregate([a, b], 0);
  assert.deepEqual(agg.fr, { e: 3, s: 1 });
  assert.deepEqual([...agg.fz].sort(), ['2026-12-03', '2026-12-05']);
  // köhnə versiyanın replikasında sahə yoxdur
  const old = sanitizeReplica({ c: { e: 5, s: 0 } });
  assert.deepEqual(old.fr, { e: 0, s: 0 });
  assert.deepEqual(old.fz, []);
  // başqa cihazdan gələn qoruyucu bu cihazda görünür
  const m = new ProfileModel(freshState());
  m.setOthers({ rX: { ...sanitizeReplica({ fr: { e: 1, s: 0 } }), ep: 0 } });
  assert.equal(m.freezes(), 1);
});

test('xatırlatma planı: bu gün oynanıbsa bugünkü yoxdur; seriya təhlükəsi yalnız birinci gün', () => {
  const now = new Date(2026, 11, 8, 10, 0, 0); // yerli 10:00
  const none = () => false;
  const p1 = planReminders(now, 19, none, { count: 5, today: false });
  assert.equal(p1.length, REMINDER_IDS.length);
  assert.equal(p1[0].at.getHours(), 19);
  assert.equal(p1[0].at.getDate(), 8);
  assert.equal(p1[0].kind, 'risk');
  assert.ok(p1.slice(1).every((r) => r.kind === 'daily'));
  assert.deepEqual(p1.map((r) => r.id), REMINDER_IDS);
  // seriya yoxdur — hamısı adi
  assert.ok(planReminders(now, 19, none, { count: 0, today: false }).every((r) => r.kind === 'daily'));
  // bu gün artıq oynanılıb: birinci xatırlatma sabahdır və seriya təhlükəsi ondadır
  const todayKey = p1[0].key;
  const p2 = planReminders(now, 19, (k) => k === todayKey, { count: 6, today: true });
  assert.equal(p2[0].at.getDate(), 9);
  assert.equal(p2[0].kind, 'risk');
  assert.ok(!p2.some((r) => r.key === todayKey));
  // saat keçib (21:00 seçilib, indi 22:00) — bu gün yoxdur; seriya bu gün oynanmasa qırılacaq, sabah üçün "təhlükə" yazılmır
  const late = new Date(2026, 11, 8, 22, 0, 0);
  const p3 = planReminders(late, 21, none, { count: 4, today: false });
  assert.equal(p3[0].at.getDate(), 9);
  assert.ok(p3.every((r) => r.kind === 'daily'));
});
