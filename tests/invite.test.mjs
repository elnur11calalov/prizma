// Dostunu dəvət et: link, uyğunluq, mükafat hesabı, sinxron (ig/ir) və dəvət olunanın axını
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteUrl, parseInvite, inviteEligible, gamesLeft, newReferrals, joinNames } from '../www/js/invite.js';
import { INVITE_GAMES, INVITE_GIFT, INVITE_MAX, SITE_URL } from '../www/js/config.js';
import { ProfileModel, freshState } from '../www/js/profile-model.js';
import { sanitizeReplica, aggregate } from '../www/js/sync-merge.js';
import { STRINGS } from '../www/js/i18n.js';

const UID = (i) => 'u' + String(i).padStart(27, 'x');

test('dəvət linki: kod və ad gedib-gəlir, ad təmizlənir', () => {
  const url = inviteUrl('ABCDEFG', 'Aysel <b>');
  assert.ok(url.startsWith(SITE_URL + '?'));
  assert.deepEqual(parseInvite(new URL(url).search), { code: 'ABCDEFG', name: 'Aysel b' });
  // köhnə dost linki (adsız) və kiçik hərflə yazılmış kod
  assert.deepEqual(parseInvite('?friend=abc-defg'), { code: 'ABCDEFG', name: '' });
  // səhv kod və ya parametr yoxdur
  assert.equal(parseInvite('?friend=ABC'), null);
  assert.equal(parseInvite('?friend=ABCDEF1'), null); // 1 əlifbada yoxdur
  assert.equal(parseInvite('?d=2026-12-08&s=100'), null);
  assert.equal(parseInvite(''), null);
});

test('dəvət hədiyyəsi yalnız yeni oyunçuya', () => {
  assert.equal(inviteEligible({ games: 0, giftTaken: false, local: null }), true);
  assert.equal(inviteEligible({ games: INVITE_GAMES - 1, giftTaken: false, local: null }), true);
  assert.equal(inviteEligible({ games: INVITE_GAMES, giftTaken: false, local: null }), false);
  assert.equal(inviteEligible({ games: 0, giftTaken: true, local: null }), false);
  assert.equal(inviteEligible({ games: 0, giftTaken: false, local: { gifted: true } }), false);
  assert.equal(gamesLeft(0), INVITE_GAMES);
  assert.equal(gamesLeft(INVITE_GAMES + 5), 0);
});

test('yeni qoşulanlar: alınmışlar keçilir, cəmi INVITE_MAX-ı keçmir, təkrar yoxdur', () => {
  const got = new Set([UID(1)]);
  assert.deepEqual(newReferrals([UID(1), UID(2), UID(2), UID(3)], (id) => got.has(id), 1), [UID(2), UID(3)]);
  assert.deepEqual(newReferrals([UID(4), UID(5)], () => false, INVITE_MAX - 1), [UID(4)]);
  assert.deepEqual(newReferrals([UID(4)], () => false, INVITE_MAX), []);
  assert.deepEqual(newReferrals(['', null, UID(6)], () => false, 0), [UID(6)]);
});

test('adların birləşdirilməsi 4 dildə', () => {
  for (const lang of Object.keys(STRINGS)) {
    const tr = (k, p) => STRINGS[lang][k].replace(/\{(\w+)\}/g, (_, x) => p[x]);
    assert.equal(joinNames(['A'], tr), 'A');
    assert.ok(joinNames(['A', 'B'], tr).includes('B'));
    const many = joinNames(['A', 'B', 'C', 'D'], tr);
    assert.ok(many.includes('A') && many.includes('B') && many.includes('2') && !many.includes('C'), `${lang}: ${many}`);
  }
});

test('sinxron: dəvət hədiyyəsi hesab üzrə bir dəfə, mükafatlar cihazlar arasında təkrarlanmır', () => {
  const a = sanitizeReplica({ ig: true, ir: [UID(1), 'pis uid!', UID(1), 42] });
  assert.equal(a.ig, true);
  assert.deepEqual(a.ir, [UID(1)]);
  const old = sanitizeReplica({ c: { e: 1, s: 0 } });
  assert.equal(old.ig, false);
  assert.deepEqual(old.ir, []);
  const agg = aggregate([a, sanitizeReplica({ ir: [UID(2)] })], 0);
  assert.equal(agg.ig, true);
  assert.deepEqual([...agg.ir].sort(), [UID(1), UID(2)]);

  // başqa cihaz hədiyyəni artıq alıb — bu cihazda təkrar verilmir; mükafatı alınmış dost da təkrar sayılmır
  const m = new ProfileModel(freshState());
  m.setOthers({ rX: { ...sanitizeReplica({ ig: true, ir: [UID(1)] }), ep: 0 } });
  assert.equal(m.inviteGiftTaken, true);
  assert.equal(m.takeInviteGift(), false);
  assert.equal(m.invited(UID(1)), true);
  assert.equal(m.addInvited(UID(1)), false);
  assert.equal(m.addInvited(UID(2)), true);
  assert.equal(m.invitedCount(), 2);
});

test('dəvət mükafatı ən çox INVITE_MAX dost üçün', () => {
  const m = new ProfileModel(freshState());
  for (let i = 0; i < INVITE_MAX; i++) assert.equal(m.addInvited(UID(i)), true);
  assert.equal(m.addInvited(UID(999)), false);
  assert.equal(m.invitedCount(), INVITE_MAX);
});

test('dəvət olunanın axını: link → oyunlar → bir dəfəlik hədiyyə', async () => {
  const { invites } = await import('../www/js/services/invites.js');
  const { progress } = await import('../www/js/progress.js');
  const { storage } = await import('../www/js/storage.js');
  const { INVITE_KEY } = await import('../www/js/invite.js');
  storage.remove(INVITE_KEY);
  assert.equal(progress.stats.games, 0);
  assert.equal(invites.accept({ code: 'ABCDEFG', name: '' }), 'new');
  // eyni link təkrar: ad sonradan gəlib; başqa dəvət linki birincini əvəz etmir
  assert.equal(invites.accept({ code: 'ABCDEFG', name: 'Aysel' }), 'new');
  assert.equal(invites.local.name, 'Aysel');
  assert.equal(invites.accept({ code: 'QRSTUVW', name: 'Murad' }), 'old');
  assert.equal(invites.local.code, 'ABCDEFG');
  const coins0 = progress.coins;
  for (let i = 1; i < INVITE_GAMES; i++) {
    progress.stat('games', 1);
    assert.deepEqual(invites.onGame(), { left: INVITE_GAMES - i, name: 'Aysel' });
  }
  progress.stat('games', 1);
  const r = invites.onGame();
  assert.equal(r.gift, INVITE_GIFT);
  assert.equal(r.needSignIn, true); // qonaq
  assert.equal(progress.coins, coins0 + INVITE_GIFT);
  assert.equal(progress.inviteGiftTaken, true);
  // təkrar verilmir
  progress.stat('games', 1);
  assert.equal(invites.onGame(), null);
  assert.equal(progress.coins, coins0 + INVITE_GIFT);
  assert.equal(invites.left, null);
  // hədiyyəni alandan sonra gələn dəvət linki — adi dost əlavəsi
  assert.equal(invites.accept({ code: 'ABCDEFG', name: 'Aysel' }), 'old');
  // qonaq: Firestore-a heç nə yazılmır, dəvət edənin yoxlaması da işləmir
  assert.equal(await invites.link(), null);
  assert.equal(await invites.claim(true), null);
  storage.remove(INVITE_KEY);
});
