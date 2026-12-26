// Firestore Security Rules + sinxron protokolu testləri (emulyator tələb olunur)
// İşlətmək: npm run test:rules
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, query, where, limit, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, Timestamp, setLogLevel } from 'firebase/firestore';
import { parseCloudDoc, aggregate, coinsOf, BASE } from '../../www/js/sync-merge.js';
import { ProfileModel, freshState } from '../../www/js/profile-model.js';

let env;
const GOOGLE = { firebase: { sign_in_provider: 'google.com' } };
const ANON = { firebase: { sign_in_provider: 'anonymous' } };

before(async () => {
  setLogLevel('error');
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-kuboland',
    firestore: { rules: readFileSync(new URL('../../firebase/firestore.rules', import.meta.url), 'utf8'), host, port: Number(port) },
  });
});
after(async () => env && env.cleanup());
beforeEach(async () => env.clearFirestore());

const db = (uid, token = GOOGLE) => (uid ? env.authenticatedContext(uid, token) : env.unauthenticatedContext()).firestore();

function userDoc(replicas, epoch = 0) {
  return { v: 2, epoch, devices: replicas, updatedAt: serverTimestamp() };
}
function rep(extra = {}) {
  return { ...new ProfileModel(freshState()).s.me, ...extra };
}

// Cihazın yazma üsulu (cloud-sync.js ilə eyni)
function pushReplica(firestore, uid, rid, data, epoch = 0) {
  return setDoc(doc(firestore, 'users', uid), { v: 2, epoch, devices: { [rid]: data }, updatedAt: serverTimestamp() }, { mergeFields: ['v', 'epoch', 'updatedAt', `devices.${rid}`] });
}

function month() {
  const d = new Date();
  return `m-${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
function entry(extra = {}) {
  return { v: 1, name: 'Elnur', avatar: 'a1', score: 5000, moves: 60, lines: 40, duration: 120, at: serverTimestamp(), ...extra };
}

// ─── users/{uid} ───
test('istifadəçi öz sənədini yaza və oxuya bilər', async () => {
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, 'users/alice'), userDoc({ rabc1234: rep() })));
  await assertSucceeds(getDoc(doc(a, 'users/alice')));
});

test('başqasının sənədi oxuna/yazıla bilməz; girişsiz də olmaz', async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'users/alice'), { v: 2, epoch: 0, devices: {}, updatedAt: Timestamp.now() }));
  await assertFails(getDoc(doc(db('bob'), 'users/alice')));
  await assertFails(setDoc(doc(db('bob'), 'users/alice'), userDoc({})));
  await assertFails(getDoc(doc(db(null), 'users/alice')));
  await assertFails(deleteDoc(doc(db('bob'), 'users/alice')));
});

test('naməlum sahələr və səhv tiplər rədd olunur', async () => {
  const a = db('alice');
  await assertFails(setDoc(doc(a, 'users/alice'), { ...userDoc({}), coins: 999999 }));
  await assertFails(setDoc(doc(a, 'users/alice'), { ...userDoc({}), epoch: 'x' }));
  await assertFails(setDoc(doc(a, 'users/alice'), { v: 2, epoch: 0, devices: {}, updatedAt: Timestamp.fromMillis(0) }));
});

test('epoch azala bilməz (köhnə cihaz sıfırlanmış hesabı pozmur)', async () => {
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, 'users/alice'), userDoc({ rnew00001: rep({ ep: 3 }) }, 3)));
  await assertFails(pushReplica(a, 'alice', 'rold00001', rep({ ep: 1 }), 1));
  await assertSucceeds(pushReplica(a, 'alice', 'rnew00002', rep({ ep: 3 }), 3));
});

test('sahibi öz sənədini silə bilər (hesabın silinməsi)', async () => {
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, 'users/alice'), userDoc({})));
  await assertSucceeds(deleteDoc(doc(a, 'users/alice')));
});

// ─── Sinxron protokolu (mergeFields) ───
test('iki cihazın paralel yazmaları bir-birini silmir və düzgün birləşir', async () => {
  const a = db('alice');
  const devA = new ProfileModel(freshState());
  const devB = new ProfileModel(freshState());
  devA.addCoins(100);
  devB.addCoins(40);
  devB.spend(30);
  await assertSucceeds(pushReplica(a, 'alice', devA.s.rid, devA.s.me));
  await assertSucceeds(pushReplica(a, 'alice', devB.s.rid, devB.s.me));
  // A yenidən yazır (yeni dəyişikliklə) — B-nin replikası qalmalıdır
  devA.addCoins(5);
  await assertSucceeds(pushReplica(a, 'alice', devA.s.rid, devA.s.me));
  const snap = await getDoc(doc(a, 'users/alice'));
  const cloud = parseCloudDoc(snap.data());
  assert.equal(Object.keys(cloud.replicas).length, 2);
  assert.equal(coinsOf(aggregate(Object.values(cloud.replicas), cloud.epoch)), BASE.coins + 100 + 5 + 40 - 30);
});

test('mergeFields replikanı tam əvəz edir (köhnə tapşırıq açarları qalmır)', async () => {
  const a = db('alice');
  const r1 = rep({ ms: { day: '2026-11-26', g: 1, list: [], p: { lines: 9 }, cl: {} } });
  await assertSucceeds(pushReplica(a, 'alice', 'rdev00001', r1));
  const r2 = rep({ ms: { day: '2026-11-27', g: 2, list: [], p: {}, cl: {} } });
  await assertSucceeds(pushReplica(a, 'alice', 'rdev00001', r2));
  const snap = await getDoc(doc(a, 'users/alice'));
  assert.deepEqual(snap.data().devices.rdev00001.ms.p, {});
});

// ─── Liderbord ───
test('qonaq liderbordu oxuya bilər, amma yaza bilməz', async () => {
  await assertSucceeds(getDoc(doc(db(null), `leaderboards/all/entries/alice`)));
  await assertFails(setDoc(doc(db(null), `leaderboards/all/entries/alice`), entry()));
  await assertFails(setDoc(doc(db('anon1', ANON), `leaderboards/all/entries/anon1`), entry()));
});

test('Google hesabı öz qeydini yaza bilər (hər zaman və bu ay)', async () => {
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, 'leaderboards/all/entries/alice'), entry()));
  await assertSucceeds(setDoc(doc(a, `leaderboards/${month()}/entries/alice`), entry()));
  await assertFails(setDoc(doc(a, 'leaderboards/m-2001-01/entries/alice'), entry()));
  await assertFails(setDoc(doc(a, 'leaderboards/all/entries/bob'), entry()));
});

test('anti-fırıldaq: ağlabatan olmayan xallar rədd olunur', async () => {
  const a = db('alice');
  const ref = doc(a, 'leaderboards/all/entries/alice');
  await assertFails(setDoc(ref, entry({ score: 500000, moves: 10, duration: 60 }))); // gedişə görə çox xal
  await assertFails(setDoc(ref, entry({ duration: 5 }))); // çox sürətli
  await assertFails(setDoc(ref, entry({ lines: 1000 }))); // gedişdən çox xətt
  await assertFails(setDoc(ref, entry({ score: 1.5 }))); // tam ədəd deyil
  await assertFails(setDoc(ref, entry({ name: 'x' }))); // qısa ad
  await assertFails(setDoc(ref, entry({ extra: true }))); // naməlum sahə
  await assertFails(setDoc(ref, entry({ photo: 'javascript:alert(1)' })));
  await assertSucceeds(setDoc(ref, entry({ photo: 'https://lh3.googleusercontent.com/a/x' })));
});

test('yeniləmə: yalnız daha yüksək xal və 15 saniyədən sonra', async () => {
  const ref = 'leaderboards/all/entries/alice';
  await env.withSecurityRulesDisabled((c) =>
    setDoc(doc(c.firestore(), ref), { ...entry(), at: Timestamp.fromMillis(Date.now() - 60000) })
  );
  const a = db('alice');
  await assertFails(updateDoc(doc(a, ref), { score: 4000, at: serverTimestamp() })); // aşağı xal
  await assertSucceeds(setDoc(doc(a, ref), entry({ score: 6000, moves: 70, duration: 150 })));
  await assertFails(setDoc(doc(a, ref), entry({ score: 7000, moves: 80, duration: 170 }))); // çox tez
});

test('digər kolleksiyalar bağlıdır', async () => {
  await assertFails(getDoc(doc(db('alice'), 'secrets/x')));
  await assertFails(setDoc(doc(db('alice'), 'leaderboards/all'), { a: 1 }));
});

// ─── Liderbord: ad/avatar yeniləməsi və xal limiti ───
test('ad/avatar dəyişikliyi 15 saniyə gözləmədən yenilənə bilər, xal isə yox', async () => {
  const ref = 'leaderboards/all/entries/alice';
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, ref), entry()));
  await assertSucceeds(updateDoc(doc(a, ref), { name: 'Yeni Ad', avatar: 'a7', at: serverTimestamp() }));
  await assertFails(updateDoc(doc(a, ref), { name: 'Başqa', score: 9999, at: serverTimestamp() }));
});

test('xal limiti: gediş başına 800 (+10000)', async () => {
  const ref = doc(db('alice'), 'leaderboards/all/entries/alice');
  await assertSucceeds(setDoc(ref, entry({ score: 100 * 800 + 10000, moves: 100, duration: 60 })));
  await assertFails(setDoc(doc(db('bob'), 'leaderboards/all/entries/bob'), entry({ score: 100 * 800 + 10001, moves: 100, duration: 60 })));
  // köhnə limitlə keçən (gedişə 2500) saxta xal artıq rədd olunur
  await assertFails(setDoc(doc(db('carol'), 'leaderboards/all/entries/carol'), entry({ score: 100 * 2500, moves: 100, duration: 60 })));
});

// ─── Açıq profil, dost kodu, dostlar ───
function profile(extra = {}) {
  return { name: 'Elnur', avatar: 'a1', level: 3, best: 1200, boards: [], updatedAt: serverTimestamp(), ...extra };
}

test('profil: sahibi yazır, daxil olmuşlar oxuyur, qonaq oxumur', async () => {
  await assertSucceeds(setDoc(doc(db('alice'), 'profiles/alice'), profile()));
  await assertSucceeds(getDoc(doc(db('bob'), 'profiles/alice')));
  await assertFails(getDoc(doc(db(null), 'profiles/alice')));
  await assertFails(setDoc(doc(db('bob'), 'profiles/alice'), profile()));
  await assertFails(setDoc(doc(db('alice'), 'profiles/alice'), profile({ coins: 5 })));
  await assertFails(setDoc(doc(db('alice'), 'profiles/alice'), profile({ name: '' })));
  await assertFails(setDoc(doc(db('anon', ANON), 'profiles/anon'), profile()));
});

test('dost kodu: yalnız öz profilinə eyni batch-də yazılanda yaradılır', async () => {
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, 'profiles/alice'), profile()));
  // profilsiz/uyğunsuz kod
  await assertFails(setDoc(doc(a, 'codes/ABCDEFG'), { uid: 'alice' }));
  // düzgün yol
  const b = writeBatch(a);
  b.set(doc(a, 'codes/ABCDEFG'), { uid: 'alice' });
  b.update(doc(a, 'profiles/alice'), { code: 'ABCDEFG', updatedAt: serverTimestamp() });
  await assertSucceeds(b.commit());
  // kod dəyişdirilə bilməz
  await assertFails(updateDoc(doc(a, 'profiles/alice'), { code: 'HJKLMNP', updatedAt: serverTimestamp() }));
  // başqası eyni kodu ələ keçirə bilməz
  const bob = db('bob');
  await assertSucceeds(setDoc(doc(bob, 'profiles/bob'), profile({ name: 'Bob' })));
  const b2 = writeBatch(bob);
  b2.set(doc(bob, 'codes/ABCDEFG'), { uid: 'bob' });
  b2.update(doc(bob, 'profiles/bob'), { code: 'ABCDEFG', updatedAt: serverTimestamp() });
  await assertFails(b2.commit());
  // kodu oxumaq: daxil olmuş — bəli; siyahı — yox; qonaq — yox
  await assertSucceeds(getDoc(doc(bob, 'codes/ABCDEFG')));
  await assertFails(getDocs(collection(bob, 'codes')));
  await assertFails(getDoc(doc(db(null), 'codes/ABCDEFG')));
  // yanlış format
  await assertFails(setDoc(doc(a, 'codes/abc'), { uid: 'alice' }));
});

test('dostlar siyahısı: yalnız sahibi, ən çox 200', async () => {
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, 'friends/alice'), { uids: ['bob'], updatedAt: serverTimestamp() }));
  await assertFails(getDoc(doc(db('bob'), 'friends/alice')));
  await assertFails(setDoc(doc(db('bob'), 'friends/alice'), { uids: [], updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(a, 'friends/alice'), { uids: Array.from({ length: 201 }, (_, i) => 'u' + i), updatedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(doc(a, 'friends/alice')));
});

test('hesabın silinməsi: bütün açıq izləri sahibi silə bilər', async () => {
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, 'profiles/alice'), profile()));
  const b = writeBatch(a);
  b.set(doc(a, 'codes/QRSTUVW'), { uid: 'alice' });
  b.update(doc(a, 'profiles/alice'), { code: 'QRSTUVW', updatedAt: serverTimestamp() });
  await assertSucceeds(b.commit());
  await assertSucceeds(setDoc(doc(a, 'leaderboards/all/entries/alice'), entry()));
  await assertFails(deleteDoc(doc(db('bob'), 'codes/QRSTUVW')));
  const del = writeBatch(a);
  ['leaderboards/all/entries/alice', 'codes/QRSTUVW', 'profiles/alice'].forEach((pth) => del.delete(doc(a, pth)));
  await assertSucceeds(del.commit());
});

test('son oyunlar və yeni statistika ilə replika yazılır', async () => {
  const m = new ProfileModel(freshState());
  m.recordGame({ start: Date.now(), score: 1200, lines: 9, duration: 80, moves: 40 });
  m.stat('moves', 40);
  m.stat('clears', 12);
  await assertSucceeds(pushReplica(db('alice'), 'alice', m.s.rid, m.s.me));
});

// ─── Gündəlik çağırış liderbordu ───
function dayKey(d) {
  return `d-${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
test('gündəlik liderbord: bu gün və dünən yazıla bilər, köhnə/gələcək gün yox', async () => {
  const a = db('alice');
  const now = new Date();
  await assertSucceeds(setDoc(doc(a, `leaderboards/${dayKey(now)}/entries/alice`), entry()));
  await assertSucceeds(setDoc(doc(a, `leaderboards/${dayKey(new Date(now.getTime() - 86400000))}/entries/alice`), entry()));
  await assertFails(setDoc(doc(a, `leaderboards/${dayKey(new Date(now.getTime() - 3 * 86400000))}/entries/alice`), entry()));
  await assertFails(setDoc(doc(a, `leaderboards/${dayKey(new Date(now.getTime() + 2 * 86400000))}/entries/alice`), entry()));
  await assertSucceeds(getDoc(doc(db(null), `leaderboards/${dayKey(now)}/entries/alice`)));
});

test('gündəlik liderbord: gündə 1 cəhd — ilk nəticədən sonra xal artırıla bilməz, ad dəyişə bilər', async () => {
  const a = db('alice');
  const ref = doc(a, `leaderboards/${dayKey(new Date())}/entries/alice`);
  await assertSucceeds(setDoc(ref, entry({ score: 3000 })));
  // 15 saniyə qaydası burada rol oynamasın: "at" keçmişə çəkilir
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), `leaderboards/${dayKey(new Date())}/entries/alice`), { at: Timestamp.fromMillis(Date.now() - 60000) }));
  await assertFails(setDoc(ref, entry({ score: 9000 })));
  await assertSucceeds(updateDoc(ref, { name: 'Yeni ad', at: serverTimestamp() }));
  // aylıq liderbordda isə daha yüksək xal yazıla bilər
  const mref = doc(a, `leaderboards/${month()}/entries/alice`);
  await assertSucceeds(setDoc(mref, entry({ score: 3000 })));
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), `leaderboards/${month()}/entries/alice`), { at: Timestamp.fromMillis(Date.now() - 60000) }));
  await assertSucceeds(setDoc(mref, entry({ score: 9000 })));
});

// ─── Dəvətlər (referrals) ───
async function seedCode(code, uid) {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `codes/${code}`), { uid }));
}
const refDoc = (by, code = 'ABCDEFG', extra = {}) => ({ by, code, at: serverTimestamp(), ...extra });

test('dəvət: dəvət olunan öz qeydini bir dəfə yaza bilər, sonra dəyişə bilməz', async () => {
  await seedCode('ABCDEFG', 'alice');
  await seedCode('QRSTUVW', 'carol');
  const bob = db('bob');
  await assertSucceeds(setDoc(doc(bob, 'referrals/bob'), refDoc('alice')));
  await assertSucceeds(getDoc(doc(bob, 'referrals/bob')));
  // dəvət edəni sonradan başqası ilə əvəz etmək olmaz
  await assertFails(setDoc(doc(bob, 'referrals/bob'), refDoc('carol', 'QRSTUVW')));
  await assertFails(updateDoc(doc(bob, 'referrals/bob'), { by: 'carol' }));
  // hesab silinəndə öz qeydini silə bilər
  await assertSucceeds(deleteDoc(doc(bob, 'referrals/bob')));
});

test('dəvət: saxta qeydlər qəbul olunmur', async () => {
  await seedCode('ABCDEFG', 'alice');
  const bob = db('bob');
  // başqasının adından
  await assertFails(setDoc(doc(bob, 'referrals/dave'), refDoc('alice')));
  // kod dəvət edənə məxsus deyil / kod yoxdur / səhv formatdadır
  await assertFails(setDoc(doc(bob, 'referrals/bob'), refDoc('carol')));
  await assertFails(setDoc(doc(bob, 'referrals/bob'), refDoc('alice', 'ZZZZZZZ')));
  await assertFails(setDoc(doc(bob, 'referrals/bob'), refDoc('alice', 'abc')));
  // özünü dəvət etmək
  await seedCode('HJKLMNP', 'bob');
  await assertFails(setDoc(doc(bob, 'referrals/bob'), refDoc('bob', 'HJKLMNP')));
  // əlavə sahə, saxta vaxt
  await assertFails(setDoc(doc(bob, 'referrals/bob'), refDoc('alice', 'ABCDEFG', { coins: 9999 })));
  await assertFails(setDoc(doc(bob, 'referrals/bob'), refDoc('alice', 'ABCDEFG', { at: Timestamp.fromMillis(0) })));
  // anonim və girişsiz
  await assertFails(setDoc(doc(db('bob', ANON), 'referrals/bob'), refDoc('alice')));
  await assertFails(setDoc(doc(db(null), 'referrals/bob'), refDoc('alice')));
});

test('dəvət: dəvət edən yalnız özünə aid qeydləri görür', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore();
    await setDoc(doc(f, 'referrals/bob'), { by: 'alice', code: 'ABCDEFG', at: Timestamp.now() });
    await setDoc(doc(f, 'referrals/dave'), { by: 'alice', code: 'ABCDEFG', at: Timestamp.now() });
    await setDoc(doc(f, 'referrals/erin'), { by: 'carol', code: 'QRSTUVW', at: Timestamp.now() });
  });
  const a = db('alice');
  const mine = await assertSucceeds(getDocs(query(collection(a, 'referrals'), where('by', '==', 'alice'), limit(50))));
  assert.deepEqual(mine.docs.map((d) => d.id).sort(), ['bob', 'dave']);
  await assertSucceeds(getDoc(doc(a, 'referrals/bob')));
  // başqasınınkı və bütün siyahı
  await assertFails(getDoc(doc(a, 'referrals/erin')));
  await assertFails(getDocs(collection(a, 'referrals')));
  await assertFails(getDocs(query(collection(a, 'referrals'), where('by', '==', 'carol'))));
  await assertFails(getDocs(query(collection(db(null), 'referrals'), where('by', '==', 'alice'))));
  // dəvət edən qeydi silə bilməz (mükafatı təkrar almaq üçün)
  await assertFails(deleteDoc(doc(a, 'referrals/bob')));
});
