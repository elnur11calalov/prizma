// Liderbord (bu ay / hər zaman / dostlar) və geniş statistika ekranı
import { ICON, ACH_ICON, avatarHTML, GOOGLE_G } from './icons.js';
import { t, fmt } from './i18n.js';
import { progress } from './progress.js';
import { audio } from './audio.js';
import { haptics } from './haptics.js';
import { leaderboard, SocialError } from './services/leaderboard.js';
import { achievements } from './services/achievements.js';
import { monthBoard, dayBoard, CODE_LEN } from './social.js';
import { INVITE_GAMES, INVITE_GIFT, INVITE_REWARD, INVITE_MAX } from './config.js';
import { inviteUrl, joinNames } from './invite.js';
import { invites } from './services/invites.js';
import { shareContent } from './share.js';
import { analytics } from './services/analytics.js';
import { dailyKey } from './generator.js';
import { $, el, tap, esc } from './dom.js';

const BAR = '#9a78ff'; // validasiyadan keçib: tünd fonda parlaqlıq zolağı + 3:1 kontrast
const BEST = '#ffcf4a';

function compact(v) {
  if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (v >= 1e4) return Math.round(v / 1e3) + 'K';
  return fmt(v);
}
function niceCeil(v) {
  if (v <= 10) return 10;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
function mmss(sec) {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
function ago(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 3600) return t('minAgo', { n: Math.max(1, Math.floor(s / 60)) });
  if (s < 86400) return t('hourAgo', { n: Math.floor(s / 3600) });
  return t('dayAgo', { n: Math.floor(s / 86400) });
}

// ─── Son oyunlar qrafiki (sütunlar + rekord xətti), SVG ───
function drawRecentChart(wrap, games, best) {
  const svgBox = $('.rc-svg', wrap);
  const tip = $('.rc-tip', wrap);
  const W = Math.max(240, svgBox.clientWidth || 320);
  const H = 140;
  const padL = 34;
  const padR = 8;
  const padT = 22;
  const padB = 8;
  const n = games.length;
  const maxV = Math.max(best, ...games.map((g) => g.s), 1);
  const yMax = niceCeil(maxV);
  const plotH = H - padT - padB;
  const y = (v) => padT + plotH * (1 - v / yMax);
  const slot = (W - padL - padR) / n;
  const bw = Math.min(24, Math.max(3, slot - 2));
  const base = y(0);
  let bars = '';
  let hits = '';
  games.forEach((g, i) => {
    const x = padL + slot * i + (slot - bw) / 2;
    const top = y(g.s);
    const h = base - top;
    const r = Math.min(4, bw / 2, h);
    if (h > 0.5) bars += `<path d="M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${base}Z" fill="${BAR}" data-i="${i}"/>`;
    hits += `<rect x="${padL + slot * i}" y="${padT - 6}" width="${slot}" height="${plotH + 6}" fill="transparent" data-i="${i}"/>`;
  });
  const by = y(best);
  const last = games[n - 1];
  const lx = padL + slot * (n - 1) + slot / 2;
  const showLast = last && Math.abs(y(last.s) - by) > 12;
  svgBox.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('st_recent', { n }))}">
    <line x1="${padL}" x2="${W - padR}" y1="${base}" y2="${base}" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>
    <text x="${padL - 6}" y="${base}" text-anchor="end" dominant-baseline="middle" class="rc-tick">0</text>
    <text x="${padL - 6}" y="${padT}" text-anchor="end" dominant-baseline="middle" class="rc-tick">${compact(yMax)}</text>
    <g class="rc-bars">${bars}</g>
    ${best > 0 ? `<line x1="${padL}" x2="${W - padR}" y1="${by}" y2="${by}" stroke="${BEST}" stroke-width="1.5"/>
    <text x="${W - padR}" y="${by - 6}" text-anchor="end" class="rc-label">${esc(t('chart_best'))} ${fmt(best)}</text>` : ''}
    ${showLast ? `<text x="${Math.min(W - padR, Math.max(padL, lx))}" y="${y(last.s) - 6}" text-anchor="${lx > W - 40 ? 'end' : 'middle'}" class="rc-label">${compact(last.s)}</text>` : ''}
    <g class="rc-hits">${hits}</g>
  </svg>`;
  const svg = $('svg', svgBox);
  let hovered = -1;
  const show = (i) => {
    if (i === hovered) return;
    hovered = i;
    svg.querySelectorAll('.rc-bars path').forEach((p) => p.classList.toggle('on', +p.dataset.i === i));
    if (i < 0) {
      tip.hidden = true;
      return;
    }
    const g = games[i];
    tip.innerHTML = '';
    const v = document.createElement('b');
    v.textContent = fmt(g.s);
    const d = document.createElement('span');
    d.textContent = `${t('st_linesN', { n: g.l })} · ${mmss(g.d)} · ${ago(g.t)}`;
    tip.append(v, d);
    tip.hidden = false;
    const x = padL + slot * i + slot / 2;
    const tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(W - tw, x - tw / 2)) + 'px';
  };
  const pick = (e) => {
    const r = svg.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - padL) / slot);
    show(i >= 0 && i < n ? i : -1);
  };
  svg.addEventListener('pointerdown', pick);
  svg.addEventListener('pointermove', (e) => e.pointerType === 'mouse' || e.buttons ? pick(e) : 0);
  svg.addEventListener('pointerleave', () => show(-1));
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const TIERS = ['bronze', 'silver', 'gold', 'diamond'];

// Qrup rəngindən çalarlar (CSS color-mix köhnə WebView-larda yoxdur — JS-də hesablanır)
const tintCache = new Map();
export function tint(hex) {
  let v = tintCache.get(hex);
  if (v) return v;
  const n = parseInt(String(hex).replace('#', ''), 16) || 0x9a78ff;
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const mixc = (k, to) => [r, g, b].map((c) => Math.round(c + (to - c) * k)).join(',');
  v = `--c:${hex};--cl:rgb(${mixc(0.45, 255)});--cd:rgb(${mixc(0.4, 0)});--ca:rgba(${r},${g},${b},0.3);--cb:rgba(${r},${g},${b},0.1);--cs:rgba(${r},${g},${b},0.5)`;
  tintCache.set(hex, v);
  return v;
}

function achName(a) {
  return `${t('ach_' + a.group)} ${ROMAN[a.tier - 1]}`;
}

// Medal: xarici halqa — dərəcə (bürünc/gümüş/qızıl/almaz), daxili disk — qrupun rəngi və ikonu
export function medalHTML(a, cls = '', attrs = '') {
  const tier = TIERS[Math.min(TIERS.length, a.tier) - 1];
  return `<span class="medal m-${tier}${a.unlocked ? '' : ' locked'} ${cls}" style="${tint(a.color)}" ${attrs}><i class="md-core">${ACH_ICON[a.icon] || ACH_ICON.trophy}</i>${
    a.unlocked ? '' : `<i class="md-lock">${ICON.lock}</i>`
  }</span>`;
}

const methods = {
  // ─── Uğurlar: başlıq kartı, kolleksiya, qruplar (alına bilənlər yuxarıda) ───
  openAchievements() {
    const body = el(`<div class="ach"></div>`);
    let popGroup = null;
    const render = () => {
      const list = achievements.list();
      const unlocked = list.filter((a) => a.unlocked);
      const ready = list.filter((a) => a.unlocked && !a.claimed);
      const readyCoins = ready.reduce((n, a) => n + a.coins, 0);
      const tierCount = TIERS.map((_, i) => unlocked.filter((a) => a.tier === i + 1).length);
      const pctAll = (unlocked.length / list.length) * 100;
      // Qrupların sırası: alına bilənlər → irəliləyiş faizinə görə → tamamlananlar
      const groups = achievements.summary().map((g) => {
        const target = g.claimable.length ? g.claimable[0] : g.next;
        return { ...g, target, pct: target ? Math.min(100, (g.value / target.goal) * 100) : 100 };
      });
      const rank = (g) => (g.claimable.length ? 0 : g.next ? 1 : 2);
      groups.sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? b.pct - a.pct : 0));
      body.innerHTML = `
        <div class="ach-hero">
          <div class="ah-cup">${ACH_ICON.trophy}<i class="ah-ray"></i></div>
          <div class="ah-info">
            <div class="ah-count"><b>${unlocked.length}</b><span>/ ${list.length}</span></div>
            <small>${t('achUnlockedLabel')}</small>
            <div class="ah-bar"><i style="width:${pctAll}%"></i></div>
            <div class="ah-tiers">${TIERS.map((tr, i) => `<span class="ah-t m-${tr}"><i></i>${tierCount[i]}</span>`).join('')}</div>
          </div>
        </div>
        ${
          ready.length > 1
            ? `<button class="ach-claim-all">${ICON.gift}<span>${t('achClaimAll', { n: ready.length })}</span><em>${ICON.gem}+${fmt(readyCoins)}</em></button>`
            : ''
        }
        <div class="ach-groups">${groups
          .map((g) => {
            const cur = g.claimable[0] || g.next || g.items[g.items.length - 1];
            const isReady = g.claimable.length > 0;
            const done = !g.next && !isReady;
            const steps = g.items
              .map((a) => `<i class="st-${TIERS[Math.min(4, a.tier) - 1]}${a.unlocked ? ' on' : ''}${a.unlocked && !a.claimed ? ' rd' : ''}">${ROMAN[a.tier - 1]}</i>`)
              .join('');
            const action = isReady
              ? `<button class="ach-get" data-id="${cur.id}"><b>${t('collect')}</b><span>${ICON.gem}${fmt(cur.coins)}</span></button>`
              : g.next
                ? `<span class="ach-reward"><b>${ICON.gem}${fmt(g.next.coins)}</b>${g.next.xp ? `<small>+${fmt(g.next.xp)} XP</small>` : ''}</span>`
                : `<span class="ach-done">${ICON.check}</span>`;
            return `<div class="ach-card${isReady ? ' ready' : ''}${done ? ' done' : ''}" data-g="${g.id}" style="${tint(g.color)}">
              ${medalHTML({ ...cur, unlocked: cur.unlocked }, popGroup === g.id ? 'pop' : '')}
              <div class="ach-main">
                <div class="ach-title"><b>${esc(t('ach_' + g.id))}</b><em>${ROMAN[cur.tier - 1]}</em></div>
                <small>${t('achd_' + g.id, { n: fmt(cur.goal) })}</small>
                <div class="ach-bar"><i style="width:${g.pct}%"></i><span>${g.target ? `${fmt(Math.min(g.value, g.target.goal))} / ${fmt(g.target.goal)}` : t('achAllDone')}</span></div>
                <div class="ach-steps">${steps}</div>
              </div>
              ${action}
            </div>`;
          })
          .join('')}</div>
        <h3 class="ach-h">${ACH_ICON.trophy}<span>${t('achCollection')}</span></h3>
        <div class="ach-medals">${list.map((a) => medalHTML(a, 'sm', `data-id="${a.id}"`)).join('')}</div>`;
      popGroup = null;
      const claimOne = (id, btn) => {
        const a = achievements.claim(id);
        if (!a) return null;
        if (btn) this.flyCoins(btn, 6);
        return a;
      };
      const after = () => {
        audio.reward();
        haptics.success();
        render();
        this._updateHome && this._updateHome();
        if (this._profileBody) this._renderProfile();
      };
      body.querySelectorAll('.ach-get').forEach((b) =>
        tap(b, () => {
          const a = claimOne(b.dataset.id, b);
          if (!a) return;
          popGroup = a.group;
          after();
        })
      );
      const all = $('.ach-claim-all', body);
      if (all)
        tap(all, () => {
          let n = 0;
          for (const a of achievements.list().filter((x) => x.unlocked && !x.claimed)) if (claimOne(a.id)) n++;
          if (!n) return;
          this.flyCoins(all, 10);
          after();
        });
      // Kolleksiyadakı nişana toxunanda — adı və şərti
      body.querySelectorAll('.ach-medals .medal').forEach((m) =>
        m.addEventListener('click', () => {
          const a = achievements.list().find((x) => x.id === m.dataset.id);
          if (a) this.toast(`<b>${esc(achName(a))}</b> · ${t('achd_' + a.group, { n: fmt(a.goal) })}`);
        })
      );
    };
    render();
    this.modal({ title: t('achievements'), body, cls: 'ach-modal' });
  },

  // Yeni açılan uğurlar: medal ilə yuxarıdan sürüşən lövhə (bir neçəsi ardıcıl)
  achievementToast(list) {
    if (!list || !list.length) return;
    // Çox uğur birdən açılırsa — bir lövhə (sayı ilə), az olsa — hər biri ardıcıl
    const show = list.length > 2 ? [list[list.length - 1]] : list;
    const total = list.length > 2 ? list.length : 0;
    // Oyun sonu pəncərəsi açıqdırsa — uğur onun içində göstərilir (yuxarıdakı lövhə başlığı örtməsin)
    const chips = show.map(
      (a) => `<div class="go-chip ach" style="${tint(a.color)}">${medalHTML({ ...a, unlocked: true }, 'sm')}<span class="gc-txt"><small>${total ? t('achUnlockedN', { n: total }) : t('achUnlockedLabel2')}</small><b>${esc(achName(a))}</b></span><em>${ICON.gem}+${fmt(a.coins)}</em></div>`
    );
    const banners = () => show.forEach((a, i) => setTimeout(() => this._achBanner(a, total), i * 1700));
    if (!this._goNotice || !chips.every((html, i) => this._goNotice(html, i === 0 ? banners : null))) banners();
    audio.levelUp();
    haptics.success();
    this._updateHome && this._updateHome();
  },

  _achBanner(a, total) {
    let root = document.getElementById('achBanners');
    if (!root) {
      root = el(`<div id="achBanners" aria-live="polite"></div>`);
      document.body.appendChild(root);
    }
    const n = el(`<div class="ach-banner" style="${tint(a.color)}">${medalHTML({ ...a, unlocked: true })}
      <div class="ab-txt"><small>${total ? t('achUnlockedN', { n: total }) : t('achUnlockedLabel2')}</small><b>${esc(achName(a))}</b></div>
      <em class="ab-rw">${ICON.gem}+${fmt(a.coins)}</em></div>`);
    n.addEventListener('click', () => {
      n.classList.remove('show');
      if (!this.hasModal()) this.openAchievements();
    });
    root.appendChild(n);
    requestAnimationFrame(() => n.classList.add('show'));
    setTimeout(() => {
      n.classList.remove('show');
      setTimeout(() => n.remove(), 400);
    }, 2900);
  },

  // ─── Geniş statistika ───
  openStats() {
    const s = progress.stats;
    const games = progress.recentGames();
    const avg = s.games ? Math.round(s.totalScore / s.games) : 0;
    const h = Math.floor(s.time / 3600);
    const m = Math.floor((s.time % 3600) / 60);
    const clearRate = s.moves ? Math.round((s.clears / s.moves) * 100) : 0;
    const avgLines = s.games ? (s.lines / s.games).toFixed(1) : '0';
    const avgTime = s.games ? mmss(s.time / s.games) : '0:00';
    const tile = (k, v, cls = '') => `<div class="st ${cls}"><span>${t(k)}</span><b>${v}</b></div>`;
    const body = el(`<div class="stats2">
      <div class="st hero"><span>${t('st_best')}</span><b>${fmt(progress.best)}</b></div>
      <section class="rc">
        <h3>${t('st_recent', { n: games.length || 30 })}</h3>
        ${
          games.length
            ? `<div class="rc-chart"><div class="rc-svg"></div><div class="rc-tip" hidden></div></div>
               <details class="rc-table"><summary>${t('st_table')}</summary><table><thead><tr><th>${t('st_when')}</th><th>${t('score')}</th><th>${t('st_maxLinesGameShort')}</th><th>${t('st_timeShort')}</th></tr></thead><tbody>
               ${games
                 .slice()
                 .reverse()
                 .map((g) => `<tr><td>${ago(g.t)}</td><td>${fmt(g.s)}</td><td>${g.l}</td><td>${mmss(g.d)}</td></tr>`)
                 .join('')}</tbody></table></details>`
            : `<p class="rc-empty">${t('st_recentEmpty')}</p>`
        }
      </section>
      <h3>${t('st_general')}</h3>
      <div class="st-grid">
        ${tile('st_games', fmt(s.games))}
        ${tile('st_total', compact(s.totalScore))}
        ${tile('st_avg', fmt(avg))}
        ${tile('st_time', h ? `${h}h ${m}m` : `${m}m`)}
      </div>
      <h3>${t('st_records')}</h3>
      <div class="st-grid">
        ${tile('st_combo', 'x' + (s.bestCombo || 0))}
        ${tile('st_maxLines', s.maxLines || 0)}
        ${tile('st_maxLinesGame', fmt(s.maxLinesGame || 0))}
        ${tile('st_longest', fmt(s.longestGame || 0))}
      </div>
      <h3>${t('st_style')}</h3>
      <div class="st-grid">
        ${tile('st_lines', fmt(s.lines))}
        ${tile('st_avgLines', avgLines)}
        ${tile('st_clearRate', clearRate + '%')}
        ${tile('st_avgTime', avgTime)}
        ${tile('st_perfect', fmt(s.perfect))}
        ${tile('st_blocks', compact(s.blocks))}
      </div>
    </div>`);
    this.modal({ title: t('stats'), body, cls: 'stats-modal' });
    if (games.length) requestAnimationFrame(() => drawRecentChart($('.rc-chart', body), games, progress.best));
  },

  // ─── Dostunu dəvət et ───
  // Dəvət banneri (Dostlar sekməsi və profil): toxunanda dəvət pəncərəsi
  _inviteBanner() {
    return `<button class="iv-banner" type="button" data-act="invite">${ICON.gift}<span><b>${t('iv_title')}</b><small>${t('iv_sub', { n: INVITE_REWARD, g: INVITE_GIFT })}</small></span><em>${ICON.gem}+${INVITE_REWARD}</em></button>`;
  },

  // Dəvət edən: qaydalar, qoşulanların sayı, dəvət linkini paylaş
  openInvite() {
    const guest = !leaderboard.canWrite;
    const count = progress.invitedCount();
    const body = el(`<div class="iv">
      <div class="iv-ic">${ICON.gift}</div>
      <p class="iv-sub">${t('iv_sub', { n: INVITE_REWARD, g: INVITE_GIFT })}</p>
      <ol class="iv-steps">
        <li><i>1</i><span>${t('iv_step1')}</span></li>
        <li><i>2</i><span>${t('iv_step2', { n: INVITE_GAMES, g: INVITE_GIFT })}</span></li>
        <li><i>3</i><span>${t('iv_step3', { n: INVITE_REWARD })}</span></li>
      </ol>
      ${
        guest
          ? this._lbGuest(t('iv_guest', { n: INVITE_REWARD }))
          : `<div class="iv-count"><span>${t('iv_count', { n: count, max: INVITE_MAX })}</span><div class="iv-bar"><b style="width:${Math.round((count / INVITE_MAX) * 100)}%"></b></div></div>
        ${count >= INVITE_MAX ? `<p class="iv-note">${t('iv_full')}</p>` : ''}
        <div class="fr-code iv-code"><span>${t('fr_code')}</span><b class="fr-code-val">…</b></div>`
      }
    </div>`);
    const buttons = guest
      ? [{ label: t('close'), cls: 'ghost' }]
      : [
          { label: t('iv_share'), cls: 'primary big', icon: 'share', onClick: (b) => (this.shareInvite(b), false) },
          { label: t('close'), cls: 'ghost' },
        ];
    this.modal({ title: t('iv_title'), body, cls: 'small iv-modal', buttons });
    const sb = $('[data-act="signin"]', body);
    if (sb)
      tap(sb, async (e) => {
        await this.doSignIn(e.currentTarget);
        if (!progress.isGuest) this.replaceModals(() => this.openInvite());
      });
    if (guest) return;
    const codeEl = $('.fr-code-val', body);
    leaderboard
      .myCode()
      .then((c) => codeEl.isConnected && (codeEl.textContent = c))
      .catch(() => codeEl.isConnected && (codeEl.textContent = '—'));
    // pəncərə açılanda yeni qoşulanları yoxla
    invites.claim(true).then((r) => r && this.inviteRewarded(r));
  },

  async shareInvite(btn) {
    if (btn) btn.disabled = true;
    try {
      const code = await leaderboard.myCode();
      const url = inviteUrl(code, progress.name || '');
      const method = await shareContent({ text: t('iv_shareText', { g: INVITE_GIFT, url }), title: t('iv_title') });
      analytics.track('share', { content_type: 'invite', method });
      if (method === 'copy') this.toast(t('dg_copied'), 'check');
    } catch (e) {
      this.toast(e instanceof SocialError && e.kind === 'network' ? t('netError') : t('lb_error'));
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  // Dəvət olunan: kim dəvət edib, hədiyyəyə qədər irəliləyiş, daxil olmaq təklifi
  openInvited() {
    const v = invites.local;
    if (!v) return;
    const gifted = v.gifted || progress.inviteGiftTaken;
    const games = Math.min(progress.stats.games, INVITE_GAMES);
    const askSignIn = !leaderboard.canWrite && !v.sent;
    const body = el(`<div class="iv">
      <div class="iv-ic">${ICON.gift}</div>
      <p class="iv-welcome">${v.name ? t('iv_welcome', { name: `<b>${esc(v.name)}</b>` }) : t('iv_welcomeAnon')}</p>
      ${
        gifted
          ? `<div class="iv-got">${ICON.check}<span>${t('iv_giftTitle')}</span><em>${ICON.gem}+${INVITE_GIFT}</em></div>`
          : `<div class="iv-goal"><b>${t('iv_goal', { n: INVITE_GAMES, g: INVITE_GIFT })}</b>
        <div class="iv-bar"><b style="width:${Math.round((games / INVITE_GAMES) * 100)}%"></b></div>
        <small>${t('iv_progress', { a: games, b: INVITE_GAMES })}</small></div>`
      }
      ${askSignIn ? `<p class="iv-note">${t('iv_note', { n: INVITE_REWARD })}</p><button class="btn-google" data-act="signin">${GOOGLE_G}<span>${t('signInGoogle')}</span></button>` : ''}
    </div>`);
    // oyun zamanı (və ya oyun sonu pəncərəsindən) açılıbsa — "Oyna" düyməsi yoxdur
    const playing = this.game && this.game.state !== 'menu';
    const buttons =
      gifted || playing
        ? [{ label: t('close'), cls: 'ghost' }]
        : [
            { label: t('iv_play'), cls: 'primary big', icon: 'play', onClick: () => (setTimeout(() => this.handlers.play(), 120), true) },
            { label: t('later'), cls: 'ghost' },
          ];
    const wrap = this.modal({ title: t('iv_gift'), body, cls: 'small iv-modal', buttons });
    const sb = $('[data-act="signin"]', body);
    if (sb)
      tap(sb, async (e) => {
        await this.doSignIn(e.currentTarget);
        if (!progress.isGuest) this.closeModal(wrap);
      });
  },

  // Oyun sonu: dəvət hədiyyəsi və ya ona qalan oyunlar (oyun sonu pəncərəsinin içində)
  inviteNotice(r) {
    if (!r) return;
    let html, msg;
    if (r.gift) {
      audio.reward();
      haptics.success();
      msg = `${t('iv_gift')} +${r.gift}`;
      html = `<div class="go-chip inv" data-act="invited">${ICON.gift}<span class="gc-txt">${t('iv_gift')}${r.needSignIn ? `<small>${t('iv_giftSignin', { n: INVITE_REWARD })}</small>` : ''}</span><em>${ICON.gem}+${fmt(r.gift)}</em></div>`;
    } else if (r.left) {
      msg = t('iv_left', { n: r.left });
      html = `<div class="go-chip inv" data-act="invited">${ICON.gift}<span class="gc-txt">${msg}</span><em>${ICON.gem}+${fmt(INVITE_GIFT)}</em></div>`;
    } else return;
    const show = () => this.toast(msg, 'gift');
    if (!this._goNotice(html, show)) show();
  },

  // Dəvət edən: dostlar qoşuldu — mükafat artıq verilib, burada göstərilir
  inviteRewarded(r) {
    if (!r || !r.n) return;
    const who = r.names.length === r.n ? joinNames(r.names.map((n) => `<b>${esc(n)}</b>`), t) : '';
    const text = who ? t('iv_reward', { names: who }) : t('iv_rewardN', { n: r.n });
    if (this.game && this.game.state === 'play') {
      this.toast(`${text} +${fmt(r.coins)}`, 'gift');
      return;
    }
    audio.reward();
    haptics.success();
    const body = el(`<div class="iv">
      <div class="iv-ic">${ICON.gift}</div>
      <p class="iv-welcome">${text}</p>
      <div class="iv-coins">${ICON.gem}<b>+${fmt(r.coins)}</b></div>
    </div>`);
    this.modal({ title: t('iv_rewardTitle'), body, cls: 'small iv-modal', buttons: [{ label: t('claim'), cls: 'primary big', icon: 'gem' }] });
    if (this._lb && this._lb.tab === 'friends') this._lbLoad();
  },

  // ─── Liderbord ───
  openLeaderboard(tab = 'month', prefillCode = '') {
    const body = el(`<div class="lb">
      <div class="seg lb-tabs" role="tablist">
        <button data-tab="day">${t('lb_day')}</button>
        <button data-tab="month">${t('lb_month')}</button>
        <button data-tab="all">${t('lb_all')}</button>
        <button data-tab="friends">${t('lb_friends')}</button>
      </div>
      <div class="lb-body"></div>
    </div>`);
    const content = $('.lb-body', body);
    this._lb = { tab, content, prefillCode, token: 0 };
    body.querySelectorAll('.lb-tabs button').forEach((b) =>
      tap(b, () => {
        this._lb.tab = b.dataset.tab;
        this._lbLoad();
      })
    );
    this.modal({ title: t('leaderboard'), body, cls: 'lb-modal', onClose: () => (this._lb = null) });
    this._lbLoad();
  },

  async _lbLoad() {
    const st = this._lb;
    if (!st) return;
    const token = ++st.token;
    const tab = st.tab;
    st.content.closest('.lb').querySelectorAll('.lb-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const board = tab === 'day' ? dayBoard(dailyKey()) : tab === 'month' ? monthBoard() : 'all';
    const cached = tab === 'friends' ? leaderboard.cached('friends:' + progress.owner) : leaderboard.cached(board);
    if (tab === 'friends' && !leaderboard.canWrite) {
      st.content.innerHTML = this._lbGuest(t('fr_signin')) + `<p class="lb-note">${t('iv_guest', { n: INVITE_REWARD })}</p>`;
      this._bindLbGuest(st.content);
      return;
    }
    if (tab === 'friends' && !st.claimed) {
      st.claimed = true;
      invites.claim(true).then((r) => r && this.inviteRewarded(r));
    }
    st.content.innerHTML = cached ? this._lbHtml(tab, cached, true) : `<div class="lb-loading"><i class="spin"></i></div>`;
    if (cached) this._bindLb(st.content, tab, cached);
    try {
      const data = tab === 'friends' ? await leaderboard.friendsBoard() : await leaderboard.top(board);
      if (!this._lb || token !== st.token) return;
      st.content.innerHTML = this._lbHtml(tab, data, false);
      this._bindLb(st.content, tab, data);
    } catch (e) {
      if (!this._lb || token !== st.token) return;
      if (!cached) {
        st.content.innerHTML = `<div class="lb-msg"><p>${e instanceof SocialError && e.kind === 'network' ? t('netError') : t('lb_error')}</p>
          <button class="btn secondary" data-act="retry">${ICON.restart}<span>${t('lb_retry')}</span></button></div>`;
        tap($('[data-act="retry"]', st.content), () => this._lbLoad());
      }
    }
  },

  _lbGuest(text) {
    return `<div class="lb-cta"><p>${text}</p><button class="btn-google" data-act="signin">${GOOGLE_G}<span>${t('signInGoogle')}</span></button></div>`;
  },

  _bindLbGuest(root) {
    const b = $('[data-act="signin"]', root);
    if (b)
      tap(b, async (e) => {
        await this.doSignIn(e.currentTarget);
        if (!progress.isGuest) this._lbLoad();
      });
  },

  _lbRow(r, i, meUid, removable) {
    const rank = i + 1;
    const medal = rank <= 3 ? ` m${rank}` : '';
    const me = r.uid === meUid;
    return `<li class="lb-row${me ? ' me' : ''}" data-uid="${esc(r.uid)}">
      <span class="lb-rank${medal}">${rank}</span>
      ${avatarHTML(r.avatar, r.photo, 'sm')}
      <span class="lb-name">${esc(r.name)}${me ? ` <em>${t('lb_you')}</em>` : ''}</span>
      <b class="lb-score">${fmt(r.score)}</b>
      ${removable && !me ? `<button class="lb-x" data-rm="${esc(r.uid)}" data-name="${esc(r.name)}" aria-label="${esc(t('fr_remove'))}">${ICON.close}</button>` : ''}
    </li>`;
  },

  _lbHtml(tab, data, loading) {
    const meUid = leaderboard.uid;
    const rows = data.rows || [];
    let html = '';
    if (data.offline) html += `<p class="lb-note">${t('lb_offline')}</p>`;
    if (tab !== 'friends' && !leaderboard.canWrite) html += this._lbGuest(t('lb_guestCta'));
    if (tab === 'friends') {
      html += `<div class="fr-card">
        ${this._inviteBanner()}
        <div class="fr-code"><span>${t('fr_code')}</span><b class="fr-code-val">…</b></div>
        <div class="fr-actions">
          <button class="btn secondary" data-act="copy">${ICON.copy}<span>${t('dg_copy')}</span></button>
          <button class="btn secondary" data-act="share">${ICON.share}<span>${t('fr_share')}</span></button>
        </div>
        <div class="fr-add"><input class="fr-input" maxlength="${CODE_LEN + 2}" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${esc(t('fr_addPh'))}">
          <button class="btn primary" data-act="add">${ICON.plus}<span>${t('fr_add')}</span></button></div>
      </div>`;
      if (rows.length <= 1) html += `<p class="lb-note">${t('fr_empty')}</p>`;
    }
    if (!rows.length) html += tab === 'friends' ? '' : `<p class="lb-empty">${t('lb_empty')}</p>`;
    else html += `<ol class="lb-list${loading ? ' loading' : ''}">${rows.map((r, i) => this._lbRow(r, i, meUid, tab === 'friends')).join('')}</ol>`;
    if (tab !== 'friends' && leaderboard.canWrite) {
      if (data.me && data.me.rank > rows.length) html += `<div class="lb-mine"><span>${t('lb_yourRank')}</span>${this._lbRow(data.me.row, data.me.rank - 1, meUid, false).replace('<li', '<div').replace('</li>', '</div>')}</div>`;
      else if (!data.me) html += `<p class="lb-note">${t('lb_notRanked')}</p>`;
    }
    return html;
  },

  _bindLb(root, tab, data) {
    this._bindLbGuest(root);
    if (tab !== 'friends') return;
    const codeEl = $('.fr-code-val', root);
    let code = null;
    leaderboard
      .myCode()
      .then((c) => {
        code = c;
        if (codeEl.isConnected) codeEl.textContent = c;
      })
      .catch(() => {
        if (codeEl.isConnected) codeEl.textContent = '—';
      });
    tap($('[data-act="copy"]', root), async () => {
      if (!code) return;
      await copyText(code);
      this.toast(t('dg_copied'), 'check');
    });
    tap($('[data-act="share"]', root), (e) => code && this.shareInvite(e.currentTarget));
    tap($('[data-act="invite"]', root), () => this.openInvite());
    const input = $('.fr-input', root);
    if (this._lb && this._lb.prefillCode) {
      input.value = this._lb.prefillCode;
      this._lb.prefillCode = '';
    }
    const add = async () => {
      const btn = $('[data-act="add"]', root);
      btn.disabled = true;
      try {
        const name = await leaderboard.addFriend(input.value);
        progress.stat('friends', 1);
        audio.reward();
        haptics.success();
        this.toast(t('fr_added', { name: esc(name) }), 'check');
        this._lbLoad();
      } catch (e) {
        const kind = e instanceof SocialError ? e.kind : 'failed';
        const key = { invalid: 'fr_invalid', notfound: 'fr_notfound', self: 'fr_self', exists: 'fr_exists', limit: 'fr_limit', network: 'netError' }[kind] || 'lb_error';
        this.toast(t(key));
        input.classList.remove('shake');
        void input.offsetWidth;
        input.classList.add('shake');
        haptics.light();
      } finally {
        btn.disabled = false;
      }
    };
    tap($('[data-act="add"]', root), add);
    input.addEventListener('keydown', (e) => e.key === 'Enter' && add());
    root.querySelectorAll('.lb-x').forEach((b) =>
      tap(b, () =>
        this.confirm(t('fr_removeConfirm', { name: esc(b.dataset.name) }), async () => {
          try {
            await leaderboard.removeFriend(b.dataset.rm);
            this._lbLoad();
          } catch {
            this.toast(t('netError'));
          }
        })
      )
    );
  },
};

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      /* dəstəklənmir */
    }
    ta.remove();
  }
}

export function installSocialUI(UI) {
  Object.assign(UI.prototype, methods);
}
