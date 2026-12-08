// ─────────────────────────────────────────────────────────────
//  Sinxron birləşdirmə modeli (CRDT) — DOM-dan asılı deyil, test olunur.
//
//  Hər cihaz ("replika") yalnız ÖZ qeydini yazır. Hesabın vəziyyəti bütün
//  replikaların deterministik birləşməsidir. Qaydalar: docs/SYNC.md
// ─────────────────────────────────────────────────────────────
import { xpForLevel } from './config.js';

// Hər hesabın başlanğıc hədiyyəsi (replika başına deyil, hesab başına bir dəfə)
export const BASE = Object.freeze({ coins: 150, boosters: { undo: 2, bomb: 1, refresh: 2 } });
export const BOOSTER_IDS = ['undo', 'bomb', 'refresh'];
export const ADD_STATS = ['games', 'totalScore', 'lines', 'perfect', 'blocks', 'time', 'moves', 'clears', 'friends', 'weekly', 'advwins'];
export const MAX_STATS = ['best', 'bestCombo', 'maxLines', 'maxLinesGame', 'longestGame'];
// Son oyunlar: hər replikada ən çox bu qədər, birləşmiş görünüşdə də bu qədər
export const RECENT_MAX = 30;
export const LWW_KEYS = ['theme', 'name', 'avatar', 'sound', 'board', 'effect'];
// Kolleksiya çoxluqları (açılanlar — yalnız artır): sahə → standart (pulsuz) element
export const OWN_SETS = { th: 'prism', sp: 'prism', bs: 'theme', ef: 'classic' };
// Tapşırıq növləri: "max" olanlar cihazlar arasında maksimumla, qalanları cəmlə birləşir
export const MAX_MISSIONS = new Set(['score', 'combo']);

const MAX_NUM = 1e15; // vaxt möhürləri (ms) də sığsın

function num(v, max = MAX_NUM) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n > max ? max : n;
}
function str(v, maxLen = 64) {
  return typeof v === 'string' ? v.slice(0, maxLen) : null;
}
function dateStr(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

export function newReplicaId() {
  let s = 'r';
  for (let i = 0; i < 11; i++) s += Math.floor(Math.random() * 36).toString(36);
  return s;
}

export function emptyReplica(epoch = 0, now = Date.now()) {
  return {
    ep: epoch,
    t: now,
    c: { e: 0, s: 0 },
    b: { undo: { e: 0, s: 0 }, bomb: { e: 0, s: 0 }, refresh: { e: 0, s: 0 } },
    xp: 0,
    lr: 1,
    st: { games: 0, totalScore: 0, lines: 0, perfect: 0, blocks: 0, time: 0, moves: 0, clears: 0, friends: 0, weekly: 0, advwins: 0 },
    mx: { best: 0, bestCombo: 0, maxLines: 0, maxLinesGame: 0, longestGame: 0 },
    th: ['prism'],
    // Səyahət: səviyyə → ulduz (maksimum), açılmış ulduz sandıqları, mükafatı alınmış dünyalar
    av: { s: {}, c: [], w: [] },
    // Səs paketləri, lövhə görünüşləri, effektlər (açılanlar — artan çoxluqlar)
    sp: ['prism'],
    bs: ['theme'],
    ef: ['classic'],
    lw: { theme: ['prism', 0], name: [null, 0], avatar: [null, 0], sound: ['prism', 0], board: ['theme', 0], effect: ['classic', 0] },
    dl: { last: null, streak: 0 },
    ms: { day: null, g: 0, list: [], p: {}, cl: {} },
    // Həftəlik tapşırıqlar: həftə (bazar ertəsinin tarixi), siyahı, irəliləyiş, alınanlar, sandıq
    wk: { day: null, g: 0, list: [], p: {}, cl: {}, ch: false },
    // Son oyunlar: { t: başlama vaxtı (ms), s: xal, l: xətt, d: müddət (s), m: gediş }
    // (Firestore iç-içə massivləri qəbul etmir — obyektlər siyahısı)
    rg: [],
    // Gündəlik çağırış: bugünkü rekord və oynanılan günlər (UTC tarixləri)
    dy: { d: null, b: 0 },
    dd: [],
    // Gündəlik çağırış cəhdləri: cəhd BAŞLAYAN kimi tarix əlavə olunur (hesab üzrə gündə 1 cəhd)
    da: [],
    // Seriya qoruyucusu: qazanılan/xərclənən (PN-sayğac) və qoruyucunun xilas etdiyi günlər (UTC)
    fr: { e: 0, s: 0 },
    fz: [],
    // Dəvət: dəvət hədiyyəsi alınıb (bir dəfə), mükafatı alınmış dəvət olunanlar (uid-lər, artan çoxluq)
    ig: false,
    ir: [],
    // Uğurlar: açılanlar və mükafatı alınanlar (artan çoxluqlar)
    au: [],
    ac: [],
    rv: null,
    tu: false,
  };
}

function idList(v, max) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) if (typeof x === 'string' && /^[a-z0-9_]{1,32}$/.test(x) && !out.includes(x)) out.push(x);
  return out.slice(-max);
}
// Firebase istifadəçi identifikatorları (dəvət olunanlar)
function uidList(v, max) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) if (typeof x === 'string' && /^[A-Za-z0-9]{6,64}$/.test(x) && !out.includes(x)) out.push(x);
  return out.slice(0, max);
}
function dateList(v, max) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) if (dateStr(x) && !out.includes(x)) out.push(x);
  return out.sort().slice(-max);
}

export function sanitizeRecent(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const g of list.slice(-RECENT_MAX * 2)) {
    if (!g || typeof g !== 'object' || Array.isArray(g)) continue;
    out.push({ t: num(g.t), s: Math.floor(num(g.s, 1e8)), l: Math.floor(num(g.l, 1e6)), d: Math.round(num(g.d, 1e7)), m: Math.floor(num(g.m, 1e6)) });
  }
  return out.slice(-RECENT_MAX);
}

// Son oyunları birləşdir: başlama vaxtına görə, təkrarsız, ən yenisi sonda
export function mergeRecent(lists) {
  const byT = new Map();
  for (const list of lists) for (const g of list) {
    const prev = byT.get(g.t);
    if (!prev || g.s > prev.s) byT.set(g.t, g);
  }
  return [...byT.values()].sort((a, b) => a.t - b.t).slice(-RECENT_MAX);
}

// Tapşırıq qeydi (gündəlik "ms" və həftəlik "wk" eyni formadadır)
function sanitizeMissions(m, max) {
  const list = Array.isArray(m.list) ? m.list.slice(0, max) : [];
  const out = {
    day: dateStr(m.day),
    g: num(m.g),
    list: list
      .filter((x) => x && typeof x.type === 'string')
      .map((x) => ({ type: str(x.type, 16), goal: Math.max(1, num(x.goal, 1e9)), reward: num(x.reward, 1e5) })),
    p: {},
    cl: {},
  };
  if (m.p && typeof m.p === 'object') for (const k of Object.keys(m.p).slice(0, 16)) out.p[k] = num(m.p[k], 1e9);
  if (m.cl && typeof m.cl === 'object') for (const k of Object.keys(m.cl).slice(0, 16)) out.cl[k] = m.cl[k] === true;
  return out;
}

function intList(v, max, hi) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) if (Number.isInteger(x) && x >= 0 && x <= hi && !out.includes(x)) out.push(x);
  return out.slice(-max);
}
export function sanitizeAdv(a) {
  const out = { s: {}, c: intList(a.c, 500, 9999), w: intList(a.w, 200, 9999) };
  if (a.s && typeof a.s === 'object' && !Array.isArray(a.s)) {
    let n = 0;
    for (const k of Object.keys(a.s)) {
      if (!/^\d{1,4}$/.test(k) || +k < 1 || n >= 3000) continue;
      const v = Number(a.s[k]);
      if (Number.isInteger(v) && v >= 1 && v <= 3) {
        out.s[k] = v;
        n++;
      }
    }
  }
  return out;
}

// Buluddan gələn (etibarsız ola biləcək) replikanı təmizlə
export function sanitizeReplica(r) {
  const out = emptyReplica(0, 0);
  if (!r || typeof r !== 'object') return out;
  out.ep = Math.floor(num(r.ep, 1e9));
  out.t = num(r.t);
  if (r.c) out.c = { e: num(r.c.e), s: num(r.c.s) };
  for (const id of BOOSTER_IDS) {
    const b = r.b && r.b[id];
    if (b) out.b[id] = { e: num(b.e, 1e6), s: num(b.s, 1e6) };
  }
  out.xp = num(r.xp);
  out.lr = Math.max(1, Math.floor(num(r.lr, 1e5)));
  for (const k of ADD_STATS) out.st[k] = num(r.st && r.st[k]);
  for (const k of MAX_STATS) out.mx[k] = num(r.mx && r.mx[k], 1e9);
  for (const [k, def] of Object.entries(OWN_SETS)) {
    if (Array.isArray(r[k])) out[k] = Array.from(new Set([def, ...r[k].map((x) => str(x, 24)).filter(Boolean)])).slice(0, 64);
  }
  for (const k of LWW_KEYS) {
    const v = r.lw && r.lw[k];
    if (Array.isArray(v)) out.lw[k] = [str(v[0], k === 'avatar' ? 512 : 32), num(v[1])];
  }
  if (r.dl) out.dl = { last: dateStr(r.dl.last), streak: Math.floor(num(r.dl.streak, 1e5)) };
  if (r.ms) out.ms = sanitizeMissions(r.ms, 6);
  if (r.wk) {
    out.wk = sanitizeMissions(r.wk, 8);
    out.wk.ch = r.wk.ch === true;
  }
  out.rg = sanitizeRecent(r.rg);
  if (r.dy) out.dy = { d: dateStr(r.dy.d), b: Math.floor(num(r.dy.b, 1e8)) };
  out.dd = dateList(r.dd, 400);
  out.da = dateList(r.da, 60);
  if (r.fr) out.fr = { e: Math.floor(num(r.fr.e, 1e5)), s: Math.floor(num(r.fr.s, 1e5)) };
  out.fz = dateList(r.fz, 60);
  out.ig = r.ig === true;
  out.ir = uidList(r.ir, 50);
  if (r.av && typeof r.av === 'object') out.av = sanitizeAdv(r.av);
  out.au = idList(r.au, 300);
  out.ac = idList(r.ac, 300);
  out.rv = dateStr(r.rv);
  out.tu = r.tu === true;
  return out;
}

// ─── Aqreqasiya: replikalar → hesab görünüşü ───
export function emptyAgg() {
  return {
    n: 0,
    c: { e: 0, s: 0 },
    b: { undo: { e: 0, s: 0 }, bomb: { e: 0, s: 0 }, refresh: { e: 0, s: 0 } },
    xp: 0,
    lr: 1,
    st: { games: 0, totalScore: 0, lines: 0, perfect: 0, blocks: 0, time: 0, moves: 0, clears: 0, friends: 0, weekly: 0, advwins: 0 },
    mx: { best: 0, bestCombo: 0, maxLines: 0, maxLinesGame: 0, longestGame: 0 },
    th: new Set(['prism']),
    av: { s: {}, c: new Set(), w: new Set() },
    sp: new Set(['prism']),
    bs: new Set(['theme']),
    ef: new Set(['classic']),
    wkRecs: [],
    rgLists: [],
    dy: { d: null, b: 0 },
    dd: new Set(),
    da: new Set(),
    fr: { e: 0, s: 0 },
    fz: new Set(),
    ig: false,
    ir: new Set(),
    au: new Set(),
    ac: new Set(),
    lw: { theme: ['prism', 0], name: [null, 0], avatar: [null, 0], sound: ['prism', 0], board: ['theme', 0], effect: ['classic', 0] },
    dl: { last: null, streak: 0 },
    msRecs: [],
    rv: null,
    tu: false,
  };
}

function lwwWins(a, b) {
  // b qalib gəlirmi? (vaxt möhürü, bərabərlikdə dəyərin sətir müqayisəsi — deterministik)
  if (b[1] !== a[1]) return b[1] > a[1];
  return String(b[0]) > String(a[0]);
}

export function addToAgg(agg, r) {
  agg.n++;
  agg.c.e += r.c.e;
  agg.c.s += r.c.s;
  for (const id of BOOSTER_IDS) {
    agg.b[id].e += r.b[id].e;
    agg.b[id].s += r.b[id].s;
  }
  agg.xp += r.xp;
  if (r.lr > agg.lr) agg.lr = r.lr;
  for (const k of ADD_STATS) agg.st[k] += r.st[k];
  for (const k of MAX_STATS) if (r.mx[k] > agg.mx[k]) agg.mx[k] = r.mx[k];
  for (const k of Object.keys(OWN_SETS)) for (const id of r[k]) agg[k].add(id);
  if (r.wk && r.wk.day) agg.wkRecs.push(r.wk);
  for (const k of LWW_KEYS) if (r.lw[k][1] > 0 && lwwWins(agg.lw[k], r.lw[k])) agg.lw[k] = r.lw[k];
  // Gündəlik hədiyyə: ən son tarix qalib; bərabərlikdə ən böyük seriya
  if (r.dl.last && (!agg.dl.last || r.dl.last > agg.dl.last || (r.dl.last === agg.dl.last && r.dl.streak > agg.dl.streak))) {
    agg.dl = { last: r.dl.last, streak: r.dl.streak };
  }
  if (r.ms.day) agg.msRecs.push(r.ms);
  if (r.rg && r.rg.length) agg.rgLists.push(r.rg);
  agg.dy = mergeDaily(agg.dy, r.dy);
  for (const d of r.dd) agg.dd.add(d);
  for (const d of r.da) agg.da.add(d);
  agg.fr.e += r.fr.e;
  agg.fr.s += r.fr.s;
  for (const d of r.fz) agg.fz.add(d);
  agg.ig = agg.ig || r.ig;
  for (const u of r.ir) agg.ir.add(u);
  mergeAdvInto(agg.av, r.av);
  for (const a of r.au) agg.au.add(a);
  for (const a of r.ac) agg.ac.add(a);
  if (r.rv && (!agg.rv || r.rv > agg.rv)) agg.rv = r.rv;
  agg.tu = agg.tu || r.tu;
  return agg;
}

export function aggregate(replicas, epoch) {
  const agg = emptyAgg();
  for (const r of replicas) if (r && r.ep === epoch) addToAgg(agg, r);
  return agg;
}

// İki aqreqatı birləşdir (digər cihazlar + bu cihaz)
export function combineAgg(a, b) {
  const out = emptyAgg();
  out.n = a.n + b.n;
  out.c = { e: a.c.e + b.c.e, s: a.c.s + b.c.s };
  for (const id of BOOSTER_IDS) out.b[id] = { e: a.b[id].e + b.b[id].e, s: a.b[id].s + b.b[id].s };
  out.xp = a.xp + b.xp;
  out.lr = Math.max(a.lr, b.lr);
  for (const k of ADD_STATS) out.st[k] = a.st[k] + b.st[k];
  for (const k of MAX_STATS) out.mx[k] = Math.max(a.mx[k], b.mx[k]);
  for (const k of Object.keys(OWN_SETS)) out[k] = new Set([...a[k], ...b[k]]);
  out.wkRecs = a.wkRecs.concat(b.wkRecs);
  for (const k of LWW_KEYS) out.lw[k] = a.lw[k][1] > 0 && !(b.lw[k][1] > 0 && lwwWins(a.lw[k], b.lw[k])) ? a.lw[k] : b.lw[k];
  const dls = [a.dl, b.dl].filter((d) => d.last);
  out.dl = dls.reduce((best, d) => (!best.last || d.last > best.last || (d.last === best.last && d.streak > best.streak) ? d : best), { last: null, streak: 0 });
  out.msRecs = a.msRecs.concat(b.msRecs);
  out.rgLists = a.rgLists.concat(b.rgLists);
  out.dy = mergeDaily(a.dy, b.dy);
  out.dd = new Set([...a.dd, ...b.dd]);
  out.da = new Set([...a.da, ...b.da]);
  out.fr = { e: a.fr.e + b.fr.e, s: a.fr.s + b.fr.s };
  out.fz = new Set([...a.fz, ...b.fz]);
  out.ig = a.ig || b.ig;
  out.ir = new Set([...a.ir, ...b.ir]);
  mergeAdvInto(out.av, a.av);
  mergeAdvInto(out.av, b.av);
  out.au = new Set([...a.au, ...b.au]);
  out.ac = new Set([...a.ac, ...b.ac]);
  out.rv = [a.rv, b.rv].filter(Boolean).sort().pop() || null;
  out.tu = a.tu || b.tu;
  return out;
}

// Səyahət: ulduzlar — hər səviyyə üçün maksimum; sandıq/dünya — birləşmə
function mergeAdvInto(dst, src) {
  if (!src) return;
  for (const k in src.s) if (!(dst.s[k] >= src.s[k])) dst.s[k] = src.s[k];
  for (const c of src.c) dst.c.add(c);
  for (const w of src.w) dst.w.add(w);
}

// Bugünkü rekord: ən son gün qalib, eyni gündə maksimum
export function mergeDaily(a, b) {
  if (!b || !b.d) return a;
  if (!a || !a.d || b.d > a.d) return { d: b.d, b: b.b };
  if (b.d === a.d && b.b > a.b) return { d: a.d, b: b.b };
  return a;
}

// ─── Görünüş köməkçiləri ───
export function coinsOf(agg) {
  return Math.max(0, Math.round(BASE.coins + agg.c.e - agg.c.s));
}

export function boosterOf(agg, id) {
  return Math.max(0, Math.round((BASE.boosters[id] || 0) + agg.b[id].e - agg.b[id].s));
}

export function levelFromXp(total) {
  let level = 1;
  let rest = Math.max(0, Math.floor(total));
  while (rest >= xpForLevel(level) && level < 10000) {
    rest -= xpForLevel(level);
    level++;
  }
  return { level, xp: rest, need: xpForLevel(level) };
}

export function totalXpFor(level, xp) {
  let total = xp;
  for (let l = 1; l < level; l++) total += xpForLevel(l);
  return total;
}

// Gündəlik tapşırıqlar: ən son gün; həmin günün kanonik siyahısı ən tez yaradılan qeyddən götürülür
export function mergeMissions(msRecs) {
  let day = null;
  for (const m of msRecs) if (m.day && (!day || m.day > day)) day = m.day;
  if (!day) return { day: null, list: [] };
  const recs = msRecs.filter((m) => m.day === day);
  let canon = null;
  for (const m of recs) {
    if (!m.list.length) continue;
    if (!canon || m.g < canon.g || (m.g === canon.g && JSON.stringify(m.list) < JSON.stringify(canon.list))) canon = m;
  }
  if (!canon) return { day, list: [] };
  const list = canon.list.map((def) => {
    let progress = 0;
    let claimed = false;
    for (const m of recs) {
      const v = m.p[def.type] || 0;
      progress = MAX_MISSIONS.has(def.type) ? Math.max(progress, v) : progress + v;
      if (m.cl[def.type]) claimed = true;
    }
    return { type: def.type, goal: def.goal, reward: def.reward, progress: Math.min(def.goal, progress), claimed };
  });
  // Həftəlik sandıq: hər hansı cihazda açılıbsa — açılıb
  const chest = recs.some((m) => m.ch === true);
  return { day, list, chest };
}

// Replikada "əhəmiyyətli" irəliləyiş varmı? (qonaq → hesab toqquşması üçün)
export function hasMeaningfulProgress(agg) {
  return agg.st.games > 0 || agg.xp > 0 || agg.c.e > 0 || agg.mx.best > 0 || agg.th.size > 1;
}

// Qısa xülasə (toqquşma pəncərəsində göstərmək üçün)
export function summary(agg) {
  const lv = levelFromXp(agg.xp);
  return { level: lv.level, best: agg.mx.best, coins: coinsOf(agg), games: agg.st.games, themes: agg.th.size };
}

// Buluddakı sənədi oxu: { epoch, replicas: {rid: replika} }
export function parseCloudDoc(data) {
  const epoch = data && Number.isInteger(data.epoch) ? data.epoch : 0;
  const replicas = {};
  const devs = data && data.devices && typeof data.devices === 'object' ? data.devices : {};
  for (const rid of Object.keys(devs).slice(0, 500)) {
    if (!/^r[a-z0-9]{6,20}$/.test(rid)) continue;
    replicas[rid] = sanitizeReplica(devs[rid]);
  }
  return { epoch, replicas };
}
