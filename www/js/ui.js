// İstifadəçi interfeysi (DOM): ana menyu, HUD, modallar, bildirişlər
import { ICON, ACH_ICON } from './icons.js';
import { t, fmt, LANGS, getLang } from './i18n.js';
import { progress } from './progress.js';
import { THEMES, THEME_BY_ID, BOOSTERS, REVIVE_PRICE, DAILY_REWARDS, VERSION, PRIVACY_URL, SOUND_PACKS, WEEKLY_CHEST, BOARDS, EFFECTS, FREEZE_MAX, FREEZE_PRICE, FREEZE_EVERY } from './config.js';
import { drawPreview, drawEffectSnapshot, EffectDemo } from './preview.js';
import { audio } from './audio.js';
import { haptics } from './haptics.js';
import { drawThemePreview } from './renderer.js';
import { rewards } from './services/rewards.js';
import { analytics } from './services/analytics.js';
import { reminders, REMINDER_HOURS, hourLabel } from './services/reminders.js';
import { shiftUtcDay } from './profile-model.js';
import { leaderboard } from './services/leaderboard.js';
import { storage } from './storage.js';
import { renderCard, shareText, shareContent, loadChallenge, clearChallenge, STANDING_MIN, DAILY_SHOT_KEY } from './share.js';

import { $, el, tap, esc } from './dom.js';
import { dailyKey } from './generator.js';
import { achievements } from './services/achievements.js';


const DAILY_BONUS_SHOWN = 60;

// Android tətbiqi (Capacitor) yoxsa brauzer/PWA
export function isNativeApp() {
  const C = window.Capacitor;
  return !!(C && C.isNativePlatform && C.isNativePlatform());
}
// Yığma nömrəsi: CI version.json-a commit SHA-nı yazır (Pages və APK). Yerli işdə fayl yoxdur → ''.
let buildIdP = null;
export function buildId() {
  if (!buildIdP)
    buildIdP = fetch('version.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && typeof j.sha === 'string' ? j.sha.slice(0, 7) : ''))
      .catch(() => '');
  return buildIdP;
}
// Səs paketlərinin rəngi (kartdakı ikon)
// Lövhə ikonu (şəbəkə)
const BOARD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/></svg>';
const PACK_COLORS = { prism: '#b77bff', crystal: '#3fd0ff', musicbox: '#ff7eb6', marimba: '#ff9a2b', arcade: '#f5c400', zen: '#ff5f6d', cosmic: '#5b6bff', synth: '#ff3df2' };
const LEAF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20c0-8.5 5.3-14.6 15-16 0 10.4-6.1 15.6-14 15.6z" fill="currentColor"/><path d="M5.5 19.5l8-8" stroke="#000" stroke-opacity=".3" stroke-width="1.8" stroke-linecap="round"/></svg>';
const PACK_ICON = () => ({ prism: ACH_ICON.perfect, crystal: ACH_ICON.sounds, musicbox: ICON.gift, marimba: ICON.music, arcade: ACH_ICON.games, zen: LEAF, cosmic: ICON.star, synth: ICON.motion });

// Növbəti gündəlik çağırışa (UTC gecə yarısı) qalan vaxt: "5:07"
export function timeToUtcMidnight(now = Date.now()) {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  const s = Math.max(0, Math.floor((next - now) / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
}

export class UI {
  constructor() {
    this.game = null;
    this.modalStack = [];
    this.handlers = {};
    this.screen = 'home';
  }

  attach(game, handlers) {
    this.game = game;
    this.handlers = handlers;
    this.hud = {
      score: $('#score'),
      best: $('#bestVal'),
      coins: $('#coinVal'),
      combo: $('#combo'),
      comboText: $('#comboText'),
      comboDots: $('#comboDots'),
    };
    $('#btnPause').innerHTML = ICON.pause;
    $('.hud-best .crown').innerHTML = ICON.crown;
    $('#coinBox .gem').innerHTML = ICON.gem;
    document.querySelectorAll('#boosters .booster').forEach((b) => {
      $('.ic', b).innerHTML = ICON[b.dataset.b];
      $('.lbl', b).textContent = t(b.dataset.b);
    });
    tap($('#btnPause'), () => this.openPause());
    tap($('#stuckPanel .rs-end'), () => this.game && this.game.endStuck());
    tap($('#stuckPanel .rs-opts'), (e) => {
      const b = e.target.closest('.rs-opt');
      if (b) this.rescueUse(b.dataset.b);
    });
    $('#coinBox').addEventListener('click', () => {
      audio.click();
      this.openShop();
    });
    document.querySelectorAll('#boosters .booster').forEach((b) => tap(b, () => this.onBooster(b.dataset.b)));
    progress.on((type, data) => {
      if (type === 'coins') this.updateCoins();
      if (type === 'boosters') this.updateBoosters();
      if (type === 'levelup') this.levelUp(data);
      if (type === 'mission') this.missionDone(data);
      if (type === 'weekly') this.toast(t('weeklyDone'), 'calendar');
    });
    this.updateCoins();
    this.updateBoosters();
    this.renderHome();
    // Ekran ölçüsü dəyişəndə (fırlatma, klaviatura, pəncərə) menyunu yenidən sığdır
    // Gündəlik çağırışın geri sayımı və gün dəyişməsi (UTC gecə yarısı) ana menyuda görünsün
    setInterval(() => {
      if (this.screen === 'home' && !document.hidden) this._updateHome();
    }, 30000);
    const refit = () => requestAnimationFrame(() => this.fitHome());
    window.addEventListener('resize', refit);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);
  }

  // ─── Mətnləri yenilə (dil dəyişəndə) ───
  refreshTexts() {
    this.renderHome(true);
    // Açıq pəncərələr bağlanıb-açılmır — mətnləri yerində yenilənir
    for (const w of this.modalStack) if (w._relang) w._relang();
    document.querySelectorAll('#boosters .booster').forEach((b) => {
      $('.lbl', b).textContent = t(b.dataset.b);
    });
    $('#bombHint').textContent = t('bombHint');
    this._stuckTexts();
  }

  _stuckTexts() {
    const p = $('#stuckPanel');
    $('#rsTitle', p).textContent = t('gameOver');
    $('.rs-sub', p).textContent = t('stuckText');
    $('.rs-end', p).textContent = t('stuckEnd');
  }

  // ─── Yer qalmadı: xilas kartı ───
  // Lövhənin üstündə açılır (lövhə onsuz da doludur; səbətdəki sığmayan fiqurlar görünür qalır).
  // Hər seçim: var (× say) → işlət; yoxdur, kristal çatır (◆ qiymət) → al və işlət; mümkün deyil → sönük.
  updateStuck() {
    const g = this.game;
    const on = !!(g && g.stuck && g.stuckShown && g.state === 'play' && !g.bombMode && this.screen === 'game');
    const p = $('#stuckPanel');
    if (on) {
      if (!p.classList.contains('show')) this._stuckTexts();
      this._renderRescue();
      const L = g.L;
      if (L) {
        p.style.left = L.boardX + 'px';
        p.style.top = L.boardY + 'px';
        p.style.width = L.B + 'px';
        p.style.height = L.B + 'px';
      }
    }
    p.classList.toggle('show', on);
    p.setAttribute('aria-hidden', on ? 'false' : 'true');
    this.updateBoosters();
  }

  _renderRescue() {
    const g = this.game;
    const box = $('#stuckPanel .rs-opts');
    box.innerHTML = ['bomb', 'refresh', 'undo']
      .map((id) => {
        const st = g.rescueOption(id);
        const n = progress.booster(id);
        const price = BOOSTERS[id].price;
        const cost =
          st === 'own'
            ? `<em class="rs-cost own">× ${n}</em>`
            : id === 'undo' && !g.undoSnap
              ? `<em class="rs-cost na">—</em>`
              : `<em class="rs-cost ${st === 'buy' ? 'buy' : 'poor'}">${ICON.gem}${price}</em>`;
        return `<button class="rs-opt b-${id} ${st ? '' : 'off'}" type="button" data-b="${id}" aria-disabled="${st ? 'false' : 'true'}">
          <span class="rs-ic">${ICON[id]}</span><b>${t(id)}</b><small>${t('rs_' + id)}</small>${cost}</button>`;
      })
      .join('');
  }

  // Xilas kartında seçim: lazımdırsa kristalla al, sonra işlət
  rescueUse(id) {
    const g = this.game;
    if (!g || !g.stuck || g.state !== 'play') return;
    const st = g.rescueOption(id);
    if (!st) {
      haptics.light();
      if (id === 'undo' && !g.undoSnap) this.toast(t('noUndo'));
      else {
        this.toast(t('noCoins'));
        this.shakeCoins();
      }
      return;
    }
    if (st === 'buy') {
      if (!rewards.buyBooster(id)) {
        this.toast(t('noCoins'));
        this.shakeCoins();
        return;
      }
      audio.coin();
      this.updateCoins && this.updateCoins();
    }
    if (id === 'bomb') g.startBomb();
    else if (id === 'undo') {
      if (progress.useBooster('undo')) g.undo();
    } else if (id === 'refresh') {
      if (progress.useBooster('refresh')) g.refresh();
    }
    analytics.track('booster_use', { id, how: st, stuck: true, mode: g.mode });
    this.updateStuck();
  }

  // ─── HUD ───
  updateScore(v) {
    this.hud.score.textContent = fmt(v);
  }

  bump() {
    const s = this.hud.score;
    s.classList.remove('bump');
    void s.offsetWidth;
    s.classList.add('bump');
  }

  updateBest(v) {
    this.hud.best.textContent = fmt(v);
  }

  updateCoins() {
    const v = fmt(progress.coins);
    this.hud.coins.textContent = v;
    const hc = $('#homeCoins');
    if (hc) hc.textContent = v;
  }

  updateCombo(combo, life) {
    const c = this.hud.combo;
    if (combo >= 2) {
      this.hud.comboText.textContent = `${t('combo')} x${combo}`;
      let dots = '';
      for (let i = 0; i < 3; i++) dots += `<i class="${i < life ? 'on' : ''}"></i>`;
      this.hud.comboDots.innerHTML = dots;
      c.classList.add('show');
      c.style.setProperty('--heat', Math.min(1, (combo - 2) / 8).toFixed(2));
      document.documentElement.style.setProperty('--heat', Math.min(1, (combo - 1) / 10).toFixed(2));
    } else {
      c.classList.remove('show');
      document.documentElement.style.setProperty('--heat', '0');
    }
  }

  updateBoosters() {
    const g = this.game;
    document.querySelectorAll('#boosters .booster').forEach((b) => {
      const id = b.dataset.b;
      const n = progress.booster(id);
      const badge = $('.count', b);
      badge.textContent = n > 0 ? n : '+';
      badge.classList.toggle('buy', n <= 0);
      let disabled = false;
      if (g && id === 'undo') disabled = !g.canUndo();
      if (g && g.isDaily) disabled = true;
      b.classList.toggle('disabled', disabled);
      b.classList.toggle('active', id === 'bomb' && g && g.bombMode);
    });
  }

  liveRecord() {
    const lr = $('#liveRecord');
    lr.textContent = t('newRecord');
    lr.classList.remove('show');
    void lr.offsetWidth;
    lr.classList.add('show');
    $('#hud').classList.add('record');
  }

  tutorial(show, from, to, textY) {
    const h = $('#tutorialHand');
    if (!show) {
      h.classList.remove('show');
      $('#tutorialText').classList.remove('show');
      return;
    }
    h.style.setProperty('--fx', from.x + 'px');
    h.style.setProperty('--fy', from.y + 'px');
    h.style.setProperty('--tx', to.x + 'px');
    h.style.setProperty('--ty', to.y + 'px');
    h.classList.add('show');
    const tt = $('#tutorialText');
    if (textY) tt.style.setProperty('--hy', textY + 'px');
    tt.innerHTML = `<b>${t('tutorial1')}</b><span>${t('tutorial2')}</span>`;
    tt.classList.add('show');
  }

  bombHint(show) {
    const b = $('#bombHint');
    b.textContent = t('bombHint');
    b.classList.toggle('show', show);
    // bomba seçiləndə "Yer qalmadı" paneli gizlənir, ləğv olunanda geri gəlir
    this.updateStuck();
  }

  // ─── Gücləndiricilər ───
  onBooster(id) {
    const g = this.game;
    if (!g || g.state !== 'play') return;
    if (g.isDaily) {
      this.toast(t('dailyNoBoosters'));
      return;
    }
    if (id === 'bomb' && g.bombMode) {
      g.cancelBomb(true);
      return;
    }
    if (progress.booster(id) <= 0) {
      this.openBuyBooster(id);
      return;
    }
    if (id === 'undo') {
      if (!g.canUndo()) {
        this.toast(t('noUndo'));
        return;
      }
      if (progress.useBooster('undo')) g.undo();
    } else if (id === 'refresh') {
      if (progress.useBooster('refresh')) g.refresh();
    } else if (id === 'bomb') {
      g.startBomb();
    }
    analytics.track('booster_use', { id, how: 'own', stuck: !!g.stuck, mode: g.mode });
    this.updateBoosters();
  }

  openBuyBooster(id) {
    const price = BOOSTERS[id].price;
    const body = el(`<div class="buy">
      <div class="buy-icon b-${id}">${ICON[id]}</div>
      <div class="buy-price">${ICON.gem}<span>${price}</span></div>
      <div class="buy-have">${ICON.gem} ${fmt(progress.coins)}</div>
    </div>`);
    const bwrap = this.modal({
      title: t('buyTitle', { name: t(id) }),
      body,
      buttons: [
        {
          label: t('buy'),
          cls: 'primary',
          onClick: () => {
            if (!rewards.buyBooster(id)) {
              this.toast(t('noCoins'));
              this.shakeCoins();
              return false;
            }
            audio.coin();
            return true;
          },
        },
        ...(rewards.ads.isAvailable('free_booster')
          ? [
              {
                label: t('adFreeBooster'),
                cls: 'secondary ad',
                icon: 'ad',
                onClick: () => {
                  this._watchAd('free_booster', () => {
                    rewards.grant('ad:free_booster', { [id]: 1 });
                    audio.reward();
                    haptics.success();
                    this.closeModal(bwrap);
                    this.updateBoosters();
                  });
                  return false;
                },
              },
            ]
          : []),
        { label: t('cancel'), cls: 'ghost' },
      ],
    });
  }

  openShop() {
    // Kristal qutusuna toxunanda — gücləndiricilər mağazası
    const body = el(`<div class="shop">${['undo', 'bomb', 'refresh']
      .map(
        (id) => `<button class="shop-item" data-id="${id}">
          <span class="buy-icon b-${id}">${ICON[id]}</span>
          <span class="si-name">${t(id)}<small>× ${progress.booster(id)}</small></span>
          <span class="si-price">${ICON.gem}${BOOSTERS[id].price}</span>
        </button>`
      )
      .join('')}</div>`);
    body.querySelectorAll('.shop-item').forEach((b) =>
      tap(b, () => {
        const id = b.dataset.id;
        if (!rewards.buyBooster(id)) {
          this.toast(t('noCoins'));
          this.shakeCoins();
          return;
        }
        audio.coin();
        $('small', b).textContent = '× ' + progress.booster(id);
        b.classList.remove('pop');
        void b.offsetWidth;
        b.classList.add('pop');
      })
    );
    const off = progress.on((type) => {
      const tl = $('#shopTitle');
      if (type === 'coins' && tl) tl.innerHTML = `${ICON.gem} ${fmt(progress.coins)}`;
    });
    this.modal({ title: `${ICON.gem} ${fmt(progress.coins)}`, titleId: 'shopTitle', body, buttons: [{ label: t('close'), cls: 'ghost' }], onClose: off });
  }

  shakeCoins() {
    document.querySelectorAll('.coin-box').forEach((c) => {
      c.classList.remove('shake');
      void c.offsetWidth;
      c.classList.add('shake');
    });
  }

  // ─── Ana menyu ───
  // Ana menyu: skelet (loqo, düymələr) yalnız dil/vəziyyət dəyişəndə qurulur,
  // dinamik hissələr isə yerində yenilənir — animasiyalar sıfırlanmır, şəkil yenidən yüklənmir.
  renderHome(force = false) {
    const home = $('#home');
    const hasSave = !!(this.game && this.game.hasSave('classic'));
    const key = `${getLang()}|${hasSave}`;
    if (force || this._homeKey !== key || !$('.home-play', home)) {
      this._homeKey = key;
      this._homeParts = {};
      this._fitKey = null;
      home.innerHTML = `
      <div class="home-top">
        <div class="slot slot-chip"></div>
        <div class="coin-box home-coins">${ICON.gem}<span id="homeCoins"></span></div>
      </div>
      <div class="slot slot-gift"></div>
      <div class="logo">
        <div class="logo-gems"><i></i><i></i><i></i><i></i></div>
        <h1 class="logo-title"><span class="lt-glow" aria-hidden="true">KUBOLAND</span><span class="lt-text">KUBOLAND</span></h1>
        <p class="logo-sub">${t('subtitle')}</p>
      </div>
      <div class="home-best">${ICON.crown}<span>${t('best')}</span><b id="homeBest"></b></div>
      <div class="slot slot-missions"></div>
      <div class="home-play">
        <button class="btn-play" id="btnPlay">${ICON.play}<span>${hasSave ? t('continue') : t('play')}</span></button>
        ${hasSave ? `<button class="btn-link" id="btnNew">${ICON.restart}<span>${t('newGame')}</span></button>` : ''}
        <div class="slot slot-daily"></div>
      </div>
      <nav class="home-nav">
        <button data-act="missions">${ICON.missions}<span>${t('missions')}</span><em class="dot" hidden></em></button>
        <button data-act="themes">${ICON.themes}<span>${t('themes')}</span></button>
        <button data-act="leaderboard">${ICON.trophy}<span>${t('leaderboard')}</span></button>
        <button data-act="profile">${ICON.user}<span>${t('profile')}</span><em class="dot" hidden></em></button>
      </nav>`;
      tap($('#btnPlay', home), () => (this.game.hasSave('classic') ? this.handlers.resume() : this.handlers.play()));
      const bn = $('#btnNew', home);
      if (bn) tap(bn, () => this.handlers.play(true));
      home.querySelectorAll('.home-nav button').forEach((b) =>
        tap(b, () => {
          const a = b.dataset.act;
          if (a === 'missions') this.openMissions();
          else if (a === 'themes') this.openThemes();
          else if (a === 'leaderboard') this.openLeaderboard();
          else if (a === 'profile') this.openProfile();
        })
      );
      $('.home-coins', home).addEventListener('click', () => this.openShop());
    }
    this._updateHome();
  }

  // Yalnız dəyişən hissələri yenilə
  _setHomePart(sel, html, bind) {
    const node = $(sel, $('#home'));
    if (!node || this._homeParts[sel] === html) return;
    this._homeParts[sel] = html;
    node.innerHTML = html;
    if (bind && html) bind(node);
  }

  _updateHome() {
    const home = $('#home');
    if (!$('.home-play', home)) return;
    if (!this.updateProfileChip()) {
      this._homeParts['.slot-chip'] = null;
      this._setHomePart('.slot-chip', this.profileChipHTML());
    }
    const daily = progress.dailyStatus();
    this._setHomePart('.slot-gift', daily.available ? `<button class="gift-fab" id="btnGift">${ICON.gift}<em class="dot">!</em></button>` : '', (n) =>
      tap($('#btnGift', n), () => this.openDaily())
    );
    this._setHomePart('.slot-missions', this._homeMissions(), (n) => tap($('.home-missions', n), () => this.openMissions()));
    this._setHomePart('.slot-daily', `<div class="mode-row">${this._homeJourney()}${this._homeDaily()}</div>`, (n) => {
      tap($('#btnDaily', n), () => this.handlers.playDaily());
      tap($('#btnJourney', n), () => this.openJourney());
    });
    const coins = $('#homeCoins', home);
    const c = fmt(progress.coins);
    if (coins.textContent !== c) coins.textContent = c;
    const best = $('#homeBest', home);
    const b = fmt(progress.best);
    if (best.textContent !== b) best.textContent = b;
    const ready = progress.missionsReady() + progress.weeklyReady();
    const dot = $('.home-nav [data-act="missions"] .dot', home);
    dot.hidden = !ready;
    dot.textContent = ready || '';
    const achReady = achievements.readyCount();
    const pdot = $('.home-nav [data-act="profile"] .dot', home);
    pdot.hidden = !achReady;
    pdot.textContent = achReady || '';
    this.updateSyncStatus();
    this.fitHome();
  }

  // Ana menyu hər ekrana sığsın: məzmun daşırsa, mərhələ-mərhələ yığcamlaşdır.
  // Ölçmə yalnız menyu dəyişəndə / ekran ölçüsü dəyişəndə aparılır (ucuzdur).
  fitHome() {
    const home = $('#home');
    if (!home || !$('.home-play', home)) return;
    const LEVELS = ['fit1', 'fit2', 'fit3', 'fit4'];
    const key = `${window.innerWidth}x${window.innerHeight}|${home.childElementCount}|${Object.values(this._homeParts || {}).join('').length}`;
    if (this._fitKey === key) return;
    this._fitKey = key;
    home.classList.remove(...LEVELS, 'fit-scroll');
    const over = () => home.scrollHeight - home.clientHeight > 1;
    for (const c of LEVELS) {
      if (!over()) return;
      home.classList.add(c);
    }
    if (over()) home.classList.add('fit-scroll');
  }

  // Gündəlik çağırış kartı (ana menyuda Səyahət kartının yanında)
  _homeDaily() {
    const key = dailyKey();
    const played = progress.dailyPlayed(key);
    const st = this.game ? this.game.dailyState() : 'new';
    const sub =
      st === 'done'
        ? `${ICON.lock}<span class="bd-cd">${timeToUtcMidnight()}</span>`
        : st === 'resume'
          ? `<span>${t('dailyContinueShort')}</span>`
          : played
            ? `<span>${t('dailySame')}</span>`
            : `${ICON.gem}<span>+${DAILY_BONUS_SHOWN}</span>`;
    const sk = progress.dailyStreak();
    return `<button class="mode-card mc-daily ${st === 'done' ? 'done' : ''}" id="btnDaily">
      ${sk.count > 0 ? `<i class="mc-streak ${sk.today ? '' : 'risk'}">${ICON.fire}<b>${sk.count}</b></i>` : ''}
      <span class="mc-ic">${ICON.calendar}</span>
      <span class="mc-txt"><b>${t('dailyShort')}</b><small>${sub}</small></span>
      ${st === 'done' ? `<i class="bd-ok">${ICON.check}</i>` : ''}
    </button>`;
  }

  // Gündəlik çağırışa başlamazdan əvvəl: qaydalar (1 cəhd, gücləndirici yoxdur)
  confirmDailyStart(onStart) {
    const body = el(`<div class="dstart">
      <div class="dstart-ic">${ICON.calendar}</div>
      <ul class="dstart-rules">
        <li>${ICON.star}<span>${t('dailyRule1')}</span></li>
        <li>${ICON.lock}<span>${t('dailyRule2')}</span></li>
        <li>${ICON.trophy}<span>${t('dailyRule3')}</span></li>
        <li>${ICON.gem}<span>${t('dailyRule4', { n: DAILY_BONUS_SHOWN })}</span></li>
      </ul>${this._streakRow()}</div>`);
    this._bindStreakRow(body);
    this.modal({
      title: t('dailyChallenge'),
      body,
      cls: 'small dstart-modal',
      buttons: [
        { label: t('dailyStart'), cls: 'primary big', icon: 'play', onClick: () => (setTimeout(onStart, 120), true) },
        { label: t('cancel'), cls: 'ghost' },
      ],
    });
  }

  // Bugünkü cəhd istifadə olunub: nəticə + növbəti çağırışa qalan vaxt
  openDailyDone() {
    const key = dailyKey();
    const best = progress.dailyBest(key);
    const shot = storage.get(DAILY_SHOT_KEY, null);
    const ch = loadChallenge(storage);
    const vs = ch && ch.kind === 'daily' && ch.key === key ? ch : null;
    const share = { kind: 'daily', key, score: best, name: progress.name || '', board: shot && shot.key === key ? shot.board : null, vs, standing: null, streak: progress.dailyStreak().count };
    const body = el(`<div class="ddone">
      <div class="ddone-ic">${ICON.check}</div>
      <p>${t('dailyDoneText')}</p>
      <div class="ddone-score"><span>${t('dailyResult')}</span><b>${fmt(best)}</b></div>
      ${best > 0 ? `<button class="go-standing" type="button">${ICON.trophy}<span>${t('sh_loading')}</span></button>` : ''}
      ${vs && best > 0 ? this._vsChip(vs, best) : ''}
      ${this._streakRow()}
      <div class="ddone-next">${ICON.lock}<span>${t('dailyNextIn', { t: timeToUtcMidnight() })}</span></div>
    </div>`);
    const buttons =
      best > 0
        ? [
            { label: t('sh_share'), cls: 'primary', icon: 'share', onClick: (b) => (this.shareResult(share, b), false) },
            { label: t('leaderboard'), cls: 'secondary', icon: 'trophy', onClick: () => (this.replaceModals(() => this.openLeaderboard('day')), false) },
            { label: t('close'), cls: 'ghost' },
          ]
        : [
            { label: t('leaderboard'), cls: 'primary', icon: 'trophy', onClick: () => (this.replaceModals(() => this.openLeaderboard('day')), false) },
            { label: t('close'), cls: 'ghost' },
          ];
    this._bindStreakRow(body);
    this.modal({ title: t('dailyDoneTitle'), body, cls: 'small ddone-modal', buttons });
    const stBtn = $('.go-standing', body);
    if (stBtn) {
      tap(stBtn, () => this.replaceModals(() => this.openLeaderboard('day')));
      this._loadStanding(stBtn, key, best).then((st) => (share.standing = st));
    }
  }

  // ─── Gündəlik seriya ───
  // Seriya sətri (gündəlik pəncərələrdə): 🔥 say · vəziyyət · 🧊 qoruyucular; toxunanda — seriya pəncərəsi
  _streakRow() {
    const sk = progress.dailyStreak();
    const sub = sk.count === 0 ? t('st_start') : sk.today ? t('st_safe') : t('st_risk');
    return `<button class="streak-row ${sk.count > 0 ? 'on' : ''} ${sk.count > 0 && !sk.today ? 'risk' : ''}" type="button">
      <span class="sr-fire">${ICON.fire}<b>${sk.count}</b></span>
      <span class="sr-txt"><b>${t('st_days', { n: sk.count })}</b><small>${sub}</small></span>
      <span class="sr-fz">${ICON.ice}<b>${progress.freezes()}</b></span></button>`;
  }
  _bindStreakRow(body) {
    const sr = $('.streak-row', body);
    if (sr) tap(sr, () => this.replaceModals(() => this.openStreak()));
  }

  // Seriya pəncərəsi: son 7 gün, ən uzun seriya, qoruyucu (al)
  openStreak() {
    const today = dailyKey();
    const sk = progress.dailyStreak();
    const fz = progress.freezes();
    const st = this.game ? this.game.dailyState() : 'new';
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const k = shiftUtcDay(today, -i);
      const cls = progress.dailyAttempted(k) ? 'ok' : progress.dayFrozen(k) ? 'fz' : k === today ? 'now' : 'miss';
      days.push(`<i class="${cls}">${cls === 'ok' ? ICON.fire : cls === 'fz' ? ICON.ice : ''}<b>${+k.slice(8)}</b></i>`);
    }
    const sub = sk.count === 0 ? t('st_start') : sk.today ? t('st_safe') : t('st_risk');
    const body = el(`<div class="streak">
      <div class="sk-hero ${sk.count > 0 ? 'on' : ''}">${ICON.fire}<b>${sk.count}</b></div>
      <p class="sk-title">${t('st_days', { n: sk.count })}</p>
      <p class="sk-sub ${sk.count > 0 && !sk.today ? 'risk' : ''}">${sub}</p>
      <div class="sk-week">${days.join('')}</div>
      ${sk.best > 0 ? `<p class="sk-best">${ICON.crown}<span>${t('st_bestStreak', { n: sk.best })}</span></p>` : ''}
      <div class="sk-fz">
        <span class="sk-fz-ic">${ICON.ice}</span>
        <span class="sk-fz-txt"><b>${t('st_freeze')} <em class="sk-fz-n">${fz}/${FREEZE_MAX}</em></b><small>${t('st_freezeHint', { n: FREEZE_EVERY })}</small></span>
        <button class="sk-buy" type="button" ${fz >= FREEZE_MAX ? 'disabled' : ''}>${ICON.gem}<b>${FREEZE_PRICE}</b></button>
      </div>
    </div>`);
    const buttons = [];
    if (st !== 'done') buttons.push({ label: t('st_play'), cls: 'primary big', icon: 'play', onClick: () => this._dailyFromModal() });
    buttons.push({ label: t('close'), cls: 'ghost' });
    this.modal({ title: t('st_title'), body, cls: 'small streak-modal', buttons });
    const buy = $('.sk-buy', body);
    tap(buy, () => {
      if (progress.freezes() >= FREEZE_MAX) return this.toast(t('st_freezeFull', { n: FREEZE_MAX }), 'ice');
      if (!rewards.buyFreeze()) {
        audio.invalid();
        return this.toast(t('noCoins'), 'gem');
      }
      audio.reward();
      haptics.success();
      analytics.track('streak_freeze', { how: 'buy', streak: sk.count });
      this.updateCoins();
      const n = progress.freezes();
      $('.sk-fz-n', body).textContent = `${n}/${FREEZE_MAX}`;
      buy.disabled = n >= FREEZE_MAX;
      this.toast(t('st_freezeBought'), 'ice');
    });
  }

  // Xatırlatmanı aç/söndür (Android 13+: icazə soruşulur). Nəticəni qaytarır.
  async setReminder(on, input, hours) {
    if (on && !(await reminders.request())) {
      if (input) input.checked = false;
      on = false;
      this.toast(t('rm_denied'), 'bell');
    }
    this.handlers.setting('reminder', on);
    if (hours) hours.classList.toggle('off', !on);
    analytics.track('reminder_set', { on: on ? 1 : 0, hour: reminders.hour });
    if (on) this.toast(t('rm_on', { h: hourLabel(reminders.hour) }), 'bell');
    return on;
  }

  // ─── Paylaşım və müqayisə ───
  // Bu gün neçənci yerdəsən: "#12 / 230 · oyunçuların 95%-dən yaxşı". Oflayn — "Liderborda bax".
  _loadStanding(node, key, score) {
    return leaderboard
      .dailyStanding(key, score)
      .then((st) => {
        if (node.isConnected) {
          node.innerHTML =
            `${ICON.trophy}<span>${t('sh_place', { r: st.rank, n: st.total })}</span>` +
            (st.total >= STANDING_MIN ? `<em>${t('sh_better', { p: st.pct })}</em>` : '') +
            `<i class="chev">›</i>`;
          node.classList.add('ready');
        }
        return st;
      })
      .catch(() => {
        if (node.isConnected) node.innerHTML = `${ICON.trophy}<span>${t('sh_seeBoard')}</span><i class="chev">›</i>`;
        return null;
      });
  }

  // Link ilə gələn çağırışla müqayisə (oyun sonunda)
  _vsChip(vs, score, compact = false) {
    const res = score > vs.score ? 'win' : score === vs.score ? 'tie' : 'lose';
    const txt = res === 'win' ? t('ch_won') : res === 'tie' ? t('ch_tie') : t('ch_lostBy', { n: fmt(vs.score - score) });
    return `<div class="go-chip vs ${res} show">${ICON.flag}<span class="gc-txt">${compact ? '' : `<small>${esc(vs.name || t('ch_friend'))}: ${fmt(vs.score)}</small>`}<b>${txt}</b></span></div>`;
  }

  // Nəticəni paylaş: şəkil kartı + mətn + link (tətbiqdə — Android paylaşım pəncərəsi)
  async shareResult(info, btn) {
    if (this._sharing) return;
    this._sharing = true;
    if (btn) btn.classList.add('busy');
    try {
      let blob = null;
      try {
        blob = await renderCard(info);
      } catch {
        /* şəkilsiz — yalnız mətn və link */
      }
      const method = await shareContent({ text: shareText(info), blob, title: 'KUBOLAND' });
      analytics.track('share', { content_type: info.kind, method });
      if (method === 'copy') this.toast(t('sh_copied'), 'check');
    } finally {
      this._sharing = false;
      if (btn) btn.classList.remove('busy');
    }
  }

  // Pəncərədən gündəlik çağırışa: yeni/bitmiş halda növbəti pəncərə (qaydalar/nəticə) köhnəsini əvəz edir,
  // yarımçıq oyun isə dərhal açılır (true — bu pəncərə bağlansın)
  _dailyFromModal() {
    if (this.game && this.game.dailyState() === 'resume') {
      this.handlers.playDaily();
      return true;
    }
    this.replaceModals(() => this.handlers.playDaily());
    return false;
  }

  // Dostdan gələn link: ?d=GÜN&s=XAL&n=AD və ya ?r=XAL&n=AD
  openChallenge(ch) {
    const name = esc(ch.name || t('ch_friend'));
    const today = dailyKey();
    const h = this.handlers;
    let html;
    let buttons;
    if (ch.kind === 'daily' && ch.key !== today) {
      html = `<div class="chal"><div class="chal-ic">${ICON.calendar}</div><p class="chal-txt">${t('ch_expired')}</p></div>`;
      buttons = [
        { label: t('ch_playToday'), cls: 'primary big', icon: 'play', onClick: () => this._dailyFromModal() },
        { label: t('ch_later'), cls: 'ghost' },
      ];
    } else if (ch.kind === 'daily' && this.game && this.game.dailyState() === 'done') {
      // bugünkü çağırışı artıq oynamısan — nəticələr müqayisə olunur
      const mine = progress.dailyBest(today);
      const shot = storage.get(DAILY_SHOT_KEY, null);
      const share = { kind: 'daily', key: today, score: mine, name: progress.name || '', board: shot && shot.key === today ? shot.board : null, vs: ch, standing: null, streak: progress.dailyStreak().count };
      html = `<div class="chal">
        <div class="chal-vs"><div><small>${name}</small><b>${fmt(ch.score)}</b></div><i>VS</i><div class="me"><small>${t('ch_you')}</small><b>${fmt(mine)}</b></div></div>
        ${this._vsChip(ch, mine, true)}</div>`;
      buttons = [
        { label: t('sh_share'), cls: 'primary big', icon: 'share', onClick: (b) => (this.shareResult(share, b), false) },
        { label: t('close'), cls: 'ghost' },
      ];
    } else {
      const daily = ch.kind === 'daily';
      html = `<div class="chal">
        <div class="chal-ic">${ICON.flag}</div>
        <div class="chal-score">${fmt(ch.score)}</div>
        <p class="chal-txt">${t(daily ? 'ch_daily' : 'ch_record', { name, s: fmt(ch.score) })}</p>
        <p class="chal-sub">${t(daily ? 'ch_dailySub' : 'ch_recordSub')}</p></div>`;
      buttons = [
        {
          label: t('ch_accept'),
          cls: 'primary big',
          icon: 'play',
          onClick: () => {
            analytics.track('challenge_accept', { kind: ch.kind });
            if (daily) return this._dailyFromModal();
            if (this.game && this.game.hasSave('classic')) h.resume();
            else h.play();
            return true;
          },
        },
        { label: t('ch_later'), cls: 'ghost' },
      ];
    }
    this.modal({ title: t('ch_title'), body: el(html), cls: 'small chal-modal', buttons });
  }

  // Oyun zamanı rejim nişanı (gündəlik çağırış)
  updateModeBadge() {
    this.updateAdvHud && this.updateAdvHud();
    const b = $('#modeBadge');
    if (!b) return;
    if (this.game && this.game.isDaily) {
      const [y, m, d] = this.game.dailyKey.split('-');
      b.textContent = t('dailyBadge', { d: `${d}.${m}` });
      b.hidden = false;
    } else b.hidden = true;
  }

  _homeMissions() {
    progress.ensureMissions();
    const list = progress.missions().list;
    const done = list.filter((m) => m.progress >= m.goal).length;
    const rows = list
      .map((m) => {
        const pct = Math.min(100, (m.progress / m.goal) * 100);
        const st = m.claimed ? 'claimed' : m.progress >= m.goal ? 'done' : '';
        return `<div class="hm-row ${st}"><span>${t('m_' + m.type, { n: fmt(m.goal) })}</span><div class="hm-bar"><i style="width:${pct}%"></i></div>${
          m.claimed ? `<em class="hm-ok">${ICON.check}</em>` : `<em class="hm-rw">${ICON.gem}${m.reward}</em>`
        }</div>`;
      })
      .join('');
    const w = progress.weekly();
    const wdone = w.list.filter((m) => m.claimed).length;
    const wready = progress.weeklyReady();
    const wk = w.list.length ? `<em class="hm-wk${wready ? ' rd' : ''}">${ICON.calendar}${t('weekly')} ${wdone}/${w.list.length}</em>` : '';
    return `<button class="home-missions"><div class="hm-head">${ICON.missions}<b>${t('dailyMissions')}</b>${wk}<span>${done}/${list.length}</span></div>${rows}</button>`;
  }

  showScreen(name) {
    if (this.screen !== name) analytics.track('screen_view', { firebase_screen: name, firebase_screen_class: name });
    this.screen = name;
    const app = $('#app');
    app.dataset.screen = name;
    if (name === 'home') {
      this.renderHome();
      setTimeout(() => this.screen === 'home' && this.maybePromptSignIn(), 900);
    }
    if (name === 'journey') this.renderJourney();
    $('#hud').classList.remove('record');
  }

  // ─── Modal sistemi ───
  modal({ title, titleId, body, buttons = [], cls = '', dismissable = true, onClose }) {
    const root = $('#modalRoot');
    const head = title ? `<h2 class="modal-title" ${titleId ? `id="${titleId}"` : ''}>${title}</h2>` : '';
    const wrap = el(`<div class="modal-wrap ${cls}${dismissable && title ? ' has-head' : ''}">
      <div class="modal-backdrop"></div>
      <div class="modal" role="dialog" aria-modal="true">
        ${dismissable ? `<button class="modal-x" aria-label="${t('close')}">${ICON.close}</button>${head}` : ''}
        <div class="modal-scroll">
          ${dismissable ? '' : head}
          <div class="modal-body"></div>
          <div class="modal-btns"></div>
        </div>
      </div>
    </div>`);
    // Başlıq və "x" yerində qalır, yalnız altındakı məzmun sürüşür; sürüşəndə başlığın altında nazik xətt görünür
    const sc = $('.modal-scroll', wrap);
    sc.addEventListener('scroll', () => wrap.classList.toggle('scrolled', sc.scrollTop > 2), { passive: true });
    if (body) $('.modal-body', wrap).appendChild(typeof body === 'string' ? el(`<div>${body}</div>`) : body);
    const close = () => this.closeModal(wrap);
    wrap._onClose = onClose;
    wrap._dismissable = dismissable;
    const btns = $('.modal-btns', wrap);
    for (const b of buttons) {
      const node = el(`<button class="btn ${b.cls || ''}">${b.icon ? ICON[b.icon] : ''}<span>${b.label}</span>${b.sub ? `<small>${b.sub}</small>` : ''}</button>`);
      tap(node, () => {
        const r = b.onClick ? b.onClick(node) : true;
        if (r !== false) close();
      });
      btns.appendChild(node);
    }
    if (!buttons.length) btns.remove();
    if (dismissable) {
      tap($('.modal-x', wrap), close);
      $('.modal-backdrop', wrap).addEventListener('click', close);
    }
    // Pəncərə pəncərənin üstündə açılırsa: alttakı gizlənir, ikinci qaranlıq fon əlavə olunmur
    // (iki pəncərə üst-üstə görünüb "gedib-gəlmə" effekti yaratmasın)
    const parent = this.modalStack[this.modalStack.length - 1];
    if (parent) {
      parent.classList.add('under');
      wrap.classList.add('stacked');
    }
    root.appendChild(wrap);
    this.modalStack.push(wrap);
    $('#app').classList.add('modal-open');
    requestAnimationFrame(() => wrap.classList.add('open'));
    return wrap;
  }

  closeModal(wrap) {
    wrap = wrap || this.modalStack[this.modalStack.length - 1];
    if (!wrap || wrap._closing) return;
    wrap._closing = true;
    this.modalStack = this.modalStack.filter((w) => w !== wrap);
    wrap.classList.remove('open');
    wrap.classList.add('closing');
    setTimeout(() => wrap.remove(), 220);
    const top = this.modalStack[this.modalStack.length - 1];
    if (top) top.classList.remove('under');
    // Arxa fondakı fasiləsiz animasiyalar pəncərə tam bağlanandan SONRA davam edir:
    // bağlanma kadrlarında GPU həm sönən pəncərəni, həm də fonu yenidən çəkməyə məcbur olmasın
    else
      setTimeout(() => {
        if (!this.modalStack.length) $('#app').classList.remove('modal-open');
      }, 230);
    if (wrap._onClose) wrap._onClose();
  }

  // Pəncərəni başqası ilə əvəz et: yeni pəncərə köhnəsinin ÜSTÜNDƏ açılır, köhnəsi yalnız yenisi
  // tam görünəndən sonra götürülür — keçid zamanı arxadakı ekran heç bir kadrda görünmür.
  // all=true: yığındakı bütün pəncərələr əvəz olunur.
  replaceModals(open, all = false) {
    const olds = all ? [...this.modalStack] : this.modalStack.slice(-1);
    open();
    const top = this.modalStack[this.modalStack.length - 1];
    if (!top || olds.includes(top) || !olds.length) return;
    top.classList.add('swap');
    for (const w of olds) w.classList.add('gone');
    setTimeout(() => {
      for (const w of olds) {
        if (!this.modalStack.includes(w)) continue;
        this.modalStack = this.modalStack.filter((x) => x !== w);
        w.remove();
        if (w._onClose) w._onClose();
      }
      // köhnə fonla yeninin fonu eyni kadrda yer dəyişir (eyni qaranlıq — görünən dəyişiklik yoxdur)
      if (this.modalStack[0] === top) top.classList.remove('stacked', 'swap');
    }, 300);
  }

  hasModal() {
    return this.modalStack.length > 0;
  }

  // Android "geri" düyməsi
  back() {
    const top = this.modalStack[this.modalStack.length - 1];
    if (top) {
      if (top._dismissable) this.closeModal(top);
      return true;
    }
    if (this.game && this.game.bombMode) {
      this.game.cancelBomb(true);
      return true;
    }
    if (this.screen === 'game') {
      this.openPause();
      return true;
    }
    if (this.screen === 'journey') {
      this.handlers.home();
      return true;
    }
    return false;
  }

  // ─── Fasilə ───
  openPause() {
    if (this.hasModal()) return;
    const g = this.game;
    g.cancelBomb(true);
    const body = el(`<div class="pause-toggles"></div>`);
    body.appendChild(this._toggleRow('sound', t('soundFx'), 'sfx'));
    body.appendChild(this._toggleRow('music', t('music'), 'music'));
    body.appendChild(this._toggleRow('vibrate', t('vibration'), 'vibration'));
    const wrap = this.modal({
      title: t('pause'),
      body,
      cls: 'pause',
      buttons: [
        { label: t('resume'), cls: 'primary big', icon: 'play' },
        // Qrafika: oyunun görünüşünü (temanı) fasilədən dəyişmək
        { label: t('graphics'), cls: 'secondary', icon: 'themes', onClick: () => (this.openThemes('theme'), false) },
        // Gündəlik çağırışda yenidən başlamaq yoxdur (gündə 1 cəhd)
        ...(g.isDaily
          ? []
          : [
              {
                label: t('restart'),
                cls: 'secondary',
                icon: 'restart',
                onClick: () => {
                  this.confirm(t(g.mode === 'adv' ? 'restartLevelConfirm' : 'restartConfirm'), () => {
                    while (this.hasModal()) this.closeModal();
                    this.handlers.restart();
                  });
                  return false;
                },
              },
            ]),
        g.mode === 'adv'
          ? { label: t('map'), cls: 'ghost', icon: 'flag', onClick: () => (this.handlers.home(), true) }
          : { label: t('home'), cls: 'ghost', icon: 'home', onClick: () => (this.handlers.home(), true) },
      ],
    });
    if (g.isDaily) $('.modal-body', wrap).appendChild(el(`<p class="pause-note">${ICON.lock}<span>${t('dailyOneTry')}</span></p>`));
  }

  confirm(text, onYes) {
    this.modal({
      title: '',
      body: `<p class="confirm-text">${text}</p>`,
      cls: 'small',
      buttons: [
        { label: t('yes'), cls: 'danger', onClick: () => (onYes(), true) },
        { label: t('no'), cls: 'ghost' },
      ],
    });
  }

  _toggleRow(icon, label, key, onChange) {
    const s = progress.settings;
    const row = el(`<label class="toggle-row"><span class="tr-ic">${ICON[icon]}</span><span class="tr-lbl">${label}</span>
      <input type="checkbox" ${s[key] ? 'checked' : ''}><i class="switch"></i></label>`);
    $('input', row).addEventListener('change', (e) => {
      audio.unlock();
      if (onChange) onChange(e.target.checked, e.target);
      else this.handlers.setting(key, e.target.checked);
      audio.click();
      haptics.light();
    });
    return row;
  }

  // ─── Oyun sonu ───
  // ─── Oyun sonu bildirişləri ───
  // Oyun bitəndə səviyyə artımı və yeni uğurlar yuxarıda lövhə/bildiriş kimi çıxanda pəncərənin
  // başlığını örtürdü. İndi oyun sonu pəncərəsi açıqdırsa (və ya açılmaq üzrədirsə) onun İÇİNDƏ
  // göstərilir. Qaytarır: true — pəncərəyə yönəldildi (adi bildiriş göstərilməsin).
  _goNotice(html, fallback) {
    const body = this._goBody && this._goBody.isConnected && !this._goBody.closest('.closing') ? this._goBody : null;
    if (body) {
      this._goAppend(body, html);
      return true;
    }
    const g = this.game;
    if (g && g.finished && g.state === 'over' && g.mode !== 'adv') {
      // _finishGame XP-ni pəncərədən bir an əvvəl verir — növbəyə qoy, pəncərə açılanda göstərilir
      (this._goPending = this._goPending || []).push({ html, fallback });
      clearTimeout(this._goPendingT);
      this._goPendingT = setTimeout(() => {
        // pəncərə açılmadısa (məs. Səyahət) — adi bildiriş
        const left = this._goPending || [];
        this._goPending = [];
        left.forEach((n) => n.fallback && n.fallback());
      }, 1500);
      return true;
    }
    return false;
  }

  _goAppend(body, html) {
    const box = $('.go-extra', body);
    if (!box) return;
    const n = el(html);
    if (n.dataset.act === 'invited') tap(n, () => this.openInvited());
    box.appendChild(n);
    requestAnimationFrame(() => n.classList.add('show'));
  }

  showGameOver(info) {
    const { score, best, isRecord, earned, canRevive, reviveFree, toRecord, daily, dailyBonus, dailyTodayOpen, dailyKey: dKey, board, streak } = info;
    // Gündəlik oyundan sonra (tətbiqdə): "Xatırlat" — ən çox 3 dəfə, istifadəçi seçim edənə qədər
    const askRemind = daily && reminders.available && progress.settings.reminder == null && (progress.settings.reminderAsks || 0) < 3;
    if (askRemind) {
      progress.settings.reminderAsks = (progress.settings.reminderAsks || 0) + 1;
      progress.save();
    }
    // Link ilə gələn çağırış: gündəlikdə — həmin günün oyunu, klassikdə — rekord çağırışı (bir dəfəlik)
    const ch = loadChallenge(storage);
    const vs = ch && ((daily && ch.kind === 'daily' && ch.key === dKey) || (!daily && ch.kind === 'record')) ? ch : null;
    if (vs && !daily) clearChallenge(storage);
    // Paylaşım məlumatı (müqayisə yüklənəndə standing əlavə olunur)
    const share = { kind: daily ? 'daily' : 'record', key: dKey, score, name: progress.name || '', board, vs, standing: null, streak: streak ? streak.count : 0 };
    const body = el(`<div class="go">
      ${daily ? `<div class="go-daily">${ICON.calendar}<span>${t('dailyChallenge')}</span>${streak && streak.count > 0 ? `<b class="gd-streak">${ICON.fire}${streak.count}</b>` : ''}</div>` : ''}
      ${isRecord ? `<div class="go-ribbon">${ICON.crown}<span>${t('newRecord')}</span></div>` : ''}
      <div class="go-label">${t('score')}</div>
      <div class="go-score" id="goScore">0</div>
      <div class="go-best">${ICON.crown}<span>${daily ? t('dailyResult') : t('best')}</span><b>${fmt(best)}</b></div>
      ${daily ? `<button class="go-standing" type="button">${ICON.trophy}<span>${t('sh_loading')}</span></button>` : ''}
      ${vs ? this._vsChip(vs, score) : ''}
      ${isRecord && !daily ? `<button class="go-sharepill" type="button">${ICON.share}<span>${t('sh_shareRecord')}</span></button>` : ''}
      ${dailyBonus ? `<div class="go-earned bonus">${ICON.gift}<span>${t('dailyBonus', { n: dailyBonus })}</span></div>` : ''}
      ${!isRecord && toRecord > 0 && toRecord < Math.max(1500, best * 0.35) ? `<div class="go-near">${t('toRecord', { n: fmt(toRecord) })}</div>` : ''}
      ${earned > 0 ? `<div class="go-earned">${ICON.gem}<span>${t('earned', { n: earned })}</span>${!daily && rewards.ads.isAvailable('gameover_double') ? `<button class="go-x2" aria-label="${t('adX2')}">${ICON.ad}<b>${t('adX2')}</b></button>` : ''}</div>` : ''}
      <div class="go-extra"></div>
      ${daily ? (dailyTodayOpen ? `<div class="go-next open">${ICON.calendar}<span>${t('dailyTodayReady')}</span></div>` : `<div class="go-next">${ICON.lock}<span>${t('dailyNextIn', { t: timeToUtcMidnight() })}</span>${askRemind ? `<button class="go-remind" type="button">${ICON.bell}<b>${t('rm_short')}</b></button>` : ''}</div>`) : ''}
    </div>`);
    // səviyyə artımı / yeni uğurlar bu pəncərənin içində göstərilir (yuxarıdakı başlığı örtməsin)
    this._goBody = body;
    const pend = this._goPending || [];
    this._goPending = [];
    clearTimeout(this._goPendingT);
    pend.forEach((n) => this._goAppend(body, n.html));
    const buttons = [];
    if (canRevive) {
      buttons.push({
        label: t('revive'),
        sub: reviveFree ? t('reviveFree') : `${REVIVE_PRICE}`,
        cls: 'revive' + (reviveFree ? ' free' : ''),
        icon: reviveFree ? 'play' : 'gem',
        onClick: () => {
          if (!rewards.payRevive(reviveFree)) {
            this.toast(t('noCoins'));
            this.shakeCoins();
            return false;
          }
          this.handlers.revive();
          return true;
        },
      });
      // Reklama baxıb pulsuz davam et (pulsuz dirçəliş qalmayıbsa)
      if (!reviveFree && rewards.ads.isAvailable('revive'))
        buttons.push({
          label: t('adRevive'),
          cls: 'revive ad',
          icon: 'ad',
          onClick: () => {
            this._watchAd('revive', () => {
              this.closeModal(wrap);
              this.handlers.revive();
            });
            return false;
          },
        });
    }
    if (daily) {
      // Gündəlik çağırış təkrarlanmır: nəticəni paylaş (hamı eyni fiqurlarla oynayır), liderborda bax, klassik oyna.
      // Liderbord — yuxarıdakı "yer" düyməsində.
      buttons.push({ label: t('sh_share'), cls: 'primary big', icon: 'share', onClick: (b) => (this.shareResult(share, b), false) });
      // yarımçıq klassik oyun varsa — "Klassik oyunu davam et" (silinmir)
      const resumeClassic = this.game && this.game.hasSave('classic');
      buttons.push({ label: t(resumeClassic ? 'continueClassic' : 'playClassic'), cls: 'secondary', icon: 'play', onClick: () => (this.betweenGames(() => this.handlers.playAgain()), true) });
    } else buttons.push({ label: t('playAgain'), cls: 'primary big', icon: 'restart', onClick: () => (this.betweenGames(() => this.handlers.playAgain()), true) });
    buttons.push({ label: t('home'), cls: 'ghost', icon: 'home', onClick: () => (this.betweenGames(() => this.handlers.home()), true) });
    const wrap = this.modal({ title: t('gameOver'), body, buttons, cls: 'gameover' + (isRecord ? ' record' : ''), dismissable: false });
    // Gündəlik: bu gün neçənci yerdəsən (hamı eyni fiqurlarla oynayıb) — toxunanda liderbord
    const stBtn = $('.go-standing', body);
    if (stBtn) {
      tap(stBtn, () => this.openLeaderboard('day'));
      this._loadStanding(stBtn, dKey, score).then((st) => (share.standing = st));
    }
    const sp = $('.go-sharepill', body);
    if (sp) tap(sp, () => this.shareResult(share, sp));
    const rb = $('.go-remind', body);
    if (rb)
      tap(rb, () =>
        this.setReminder(true).then((on) => {
          analytics.track('reminder_prompt', { result: on ? 'granted' : 'denied' });
          if (on) rb.remove();
        })
      );
    // 7 günlük seriya: pulsuz qoruyucu
    if (streak && streak.earned) setTimeout(() => this.toast(t('st_freezeEarned', { n: streak.count }), 'ice'), 1200);
    const x2 = $('.go-x2', body);
    if (x2)
      tap(x2, () =>
        this._watchAd('gameover_double', () => {
          rewards.grant('ad:gameover_double', { coins: earned });
          x2.remove();
          const sp = $('.go-earned span', body);
          if (sp) sp.textContent = t('earned', { n: earned * 2 });
          audio.reward();
          haptics.success();
          this.toast(t('adDoubled'), 'gem');
          this.flyCoins($('.go-earned', body), 8);
          this.updateCoins();
        })
      );
    // xal sayğacı
    const node = $('#goScore');
    const t0 = performance.now();
    const dur = Math.min(1400, 400 + score / 20);
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      node.textContent = fmt(score * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    if (earned > 0) setTimeout(() => this.flyCoins($('.go-earned'), Math.min(10, 3 + Math.floor(earned / 5))), 500);
  }

  // ─── Kristal uçuşu ───
  flyCoins(fromNode, n = 6) {
    if (!fromNode) return;
    const target = document.querySelector('[data-screen="home"] .home-coins') || $('#coinBox');
    const a = fromNode.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const c = el(`<div class="fly-gem">${ICON.gem}</div>`);
      const sx = a.left + a.width / 2 + (Math.random() - 0.5) * 60;
      const sy = a.top + a.height / 2 + (Math.random() - 0.5) * 20;
      c.style.transform = `translate(${sx}px, ${sy}px) scale(0.4)`;
      document.body.appendChild(c);
      setTimeout(() => {
        c.style.transform = `translate(${b.left + 12}px, ${b.top + b.height / 2}px) scale(0.9)`;
        c.style.opacity = '0.2';
      }, 30 + i * 60);
      setTimeout(() => {
        c.remove();
        if (i % 2 === 0) audio.coin();
        target.classList.remove('pulse');
        void target.offsetWidth;
        target.classList.add('pulse');
      }, 680 + i * 60);
    }
  }

  // ─── Gündəlik hədiyyə ───
  openDaily(auto = false) {
    const st = progress.dailyStatus();
    if (!st.available) return;
    const cur = st.dayIdx;
    const cards = DAILY_REWARDS.map((r, i) => {
      const parts = [];
      if (r.coins) parts.push(`<span class="rw">${ICON.gem}${r.coins}</span>`);
      for (const b of ['bomb', 'undo', 'refresh']) if (r[b]) parts.push(`<span class="rw b-${b}">${ICON[b]}×${r[b]}</span>`);
      const state = i < cur ? 'done' : i === cur ? 'today' : '';
      return `<div class="day ${state} ${i === 6 ? 'big' : ''}"><b>${t('day', { n: i + 1 })}</b><div class="rws">${parts.join('')}</div>${i < cur ? `<i class="ok">${ICON.check}</i>` : ''}</div>`;
    }).join('');
    const body = el(`<div class="daily"><div class="days">${cards}</div><p class="daily-note">${t('comeBack')}</p></div>`);
    const dwrap = this.modal({
      title: t('dailyReward'),
      body,
      cls: 'daily-modal',
      buttons: [
        {
          label: t('collect'),
          cls: 'primary big glow',
          icon: 'gift',
          onClick: () => {
            const r = rewards.claimDaily();
            if (r) {
              audio.reward();
              haptics.success();
              if (r.coins) this.flyCoins($('.day.today') || $('#home'), 8);
              this.renderHome();
            }
            return true;
          },
        },
        ...(rewards.ads.isAvailable('daily_double')
          ? [
              {
                label: t('adDailyX2'),
                cls: 'secondary ad',
                icon: 'ad',
                onClick: () => {
                  this._watchAd('daily_double', () => {
                    const r = rewards.claimDaily();
                    if (!r) return;
                    rewards.grant('ad:daily_double', r);
                    audio.reward();
                    haptics.success();
                    this.toast(t('adDoubled'), 'gem');
                    if (r.coins) this.flyCoins($('.day.today') || $('#home'), 12);
                    this.closeModal(dwrap);
                    this.renderHome();
                  });
                  return false;
                },
              },
            ]
          : []),
      ],
    });
  }

  // ─── Reklam ───
  // Mükafatlı reklam: oyunçu düyməni basıb sona qədər baxsa onGranted() (reklam bağlanandan sonra)
  async _watchAd(placement, onGranted) {
    if (this._adBusy) return false;
    this._adBusy = true;
    document.body.classList.add('ad-wait');
    try {
      const r = await rewards.watchAd(placement, onGranted);
      if (r.rewarded) analytics.track('ad_reward', { placement });
      if (!r.rewarded) this.toast(t(r.reason === 'cancelled' ? 'adCancelled' : 'adNotReady'));
      return r.rewarded;
    } finally {
      this._adBusy = false;
      document.body.classList.remove('ad-wait');
    }
  }

  // Oyunlar arası keçid: oyun bitdi sayılır, şərtlər ödənirsə tam ekran reklam, sonra davam
  betweenGames(next) {
    rewards.ads.gameFinished();
    rewards.ads.maybeInterstitial().then(next, next);
  }

  onAdsChange() {}

  // ─── Tapşırıqlar: gündəlik və həftəlik (iki bölmə) ───
  openMissions(tab = 'daily') {
    const body = el(`<div class="mset">
      <div class="seg store-tabs">
        <button data-tab="daily">${ICON.missions}<span>${t('dailyTab')}</span><em class="dot" hidden></em></button>
        <button data-tab="weekly">${ICON.calendar}<span>${t('weekly')}</span><em class="dot" hidden></em></button>
      </div>
      <div class="store-pane missions" data-pane="daily"></div>
      <div class="store-pane missions weekly" data-pane="weekly"></div>
    </div>`);
    const dPane = $('[data-pane="daily"]', body);
    const wPane = $('[data-pane="weekly"]', body);
    const row = (m, i, kind) => {
      const pct = Math.min(100, (m.progress / m.goal) * 100);
      const done = m.progress >= m.goal;
      return `<div class="mission ${done ? 'done' : ''} ${m.claimed ? 'claimed' : ''}">
        <div class="m-main"><div class="m-text">${t('m_' + m.type, { n: fmt(m.goal) })}</div>
          <div class="m-bar"><i style="width:${pct}%"></i><span>${fmt(m.progress)} / ${fmt(m.goal)}</span></div></div>
        <button class="m-claim" data-k="${kind}" data-i="${i}" ${!done || m.claimed ? 'disabled' : ''}>${m.claimed ? ICON.check + `<span>${t('claimed')}</span>` : `${ICON.gem}<span>${m.reward}</span>`}</button>
      </div>`;
    };
    const dots = () => {
      const d = $('[data-tab="daily"] .dot', body);
      const w = $('[data-tab="weekly"] .dot', body);
      const dr = progress.missionsReady();
      const wr = progress.weeklyReady();
      d.hidden = !dr;
      d.textContent = dr || '';
      w.hidden = !wr;
      w.textContent = wr || '';
    };
    const renderDaily = () => {
      const list = progress.missions().list;
      dPane.innerHTML = list.map((m, i) => row(m, i, 'd')).join('') + `<p class="m-reset">${t('resetsIn', { t: this._timeToMidnight() })}</p>`;
    };
    const renderWeekly = () => {
      const w = progress.weekly();
      const done = w.list.filter((m) => m.claimed).length;
      const ready = progress.weeklyChestReady();
      const c = WEEKLY_CHEST;
      wPane.innerHTML = `
        <div class="wk-chest ${ready ? 'ready' : ''} ${w.chest ? 'opened' : ''}">
          <span class="wk-ic">${ACH_ICON.weekly}</span>
          <div class="wk-info">
            <b>${t('weeklyChest')}</b>
            <small>${w.chest ? t('chestOpened') : ready ? t('chestReady') : t('weeklyChestHint')}</small>
            <div class="wk-bar"><i style="width:${w.list.length ? (done / w.list.length) * 100 : 0}%"></i><span>${done} / ${w.list.length}</span></div>
            <div class="wk-loot"><span>${ICON.gem}${c.coins}</span><span class="b-bomb">${ICON.bomb}×${c.bomb}</span><span class="b-undo">${ICON.undo}×${c.undo}</span><span class="b-refresh">${ICON.refresh}×${c.refresh}</span></div>
          </div>
        </div>
        ${ready ? `<button class="btn primary big glow wk-open">${ICON.gift}<span>${t('openChest')}</span></button>` : ''}
        ${w.list.map((m, i) => row(m, i, 'w')).join('')}
        <p class="m-reset">${t('weeklyResets', { t: this._timeToMonday() })}</p>`;
      const ob = $('.wk-open', wPane);
      if (ob)
        tap(ob, () => {
          const r = rewards.openWeeklyChest();
          if (!r) return;
          audio.record();
          haptics.success();
          this.flyCoins(ob, 10);
          this.toast(t('chestOpened'), 'gift');
          render();
          this.renderHome();
        });
    };
    const render = () => {
      renderDaily();
      renderWeekly();
      dots();
      body.querySelectorAll('.m-claim').forEach((b) =>
        tap(b, () => {
          const r = b.dataset.k === 'w' ? rewards.claimWeekly(+b.dataset.i) : rewards.claimMission(+b.dataset.i);
          if (r) {
            audio.reward();
            haptics.success();
            this.flyCoins(b, 6);
            render();
            this.renderHome();
          }
        })
      );
    };
    const show = (name) => {
      body.querySelectorAll('.store-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
      body.querySelectorAll('.store-pane').forEach((p) => (p.hidden = p.dataset.pane !== name));
    };
    render();
    body.querySelectorAll('.store-tabs button').forEach((b) => tap(b, () => show(b.dataset.tab)));
    // Həftəlik bölməsində alınacaq mükafat varsa və gündəlikdə yoxdursa — birbaşa ora aç
    show(tab === 'daily' && !progress.missionsReady() && progress.weeklyReady() ? 'weekly' : tab);
    this.modal({ title: t('missions'), body, cls: 'missions-modal' });
  }

  // Növbəti bazar ertəsinə (həftəlik tapşırıqların yenilənməsi) qalan vaxt
  _timeToMonday() {
    const now = new Date();
    const m = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    m.setDate(m.getDate() + (7 - ((m.getDay() + 6) % 7)));
    const s = Math.max(0, Math.floor((m - now) / 1000));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    return d > 0 ? `${d}${t('dShort')} ${h}${t('hShort')}` : `${h}${t('hShort')} ${Math.floor((s % 3600) / 60)}${t('mShort')}`;
  }

  _timeToMidnight() {
    const now = new Date();
    const m = new Date(now);
    m.setHours(24, 0, 0, 0);
    const s = Math.max(0, Math.floor((m - now) / 1000));
    const h = Math.floor(s / 3600);
    const mm = Math.floor((s % 3600) / 60);
    return `${h}:${String(mm).padStart(2, '0')}`;
  }

  // ─── Kolleksiya: temalar, lövhə görünüşləri, effektlər, səs paketləri ───
  // Seçim/alış zamanı kartlar yenidən qurulmur: yalnız vəziyyət yazıları və siniflər yerində dəyişir.
  // Alınmamış elementə toxunanda — böyük önizləmə (effektlər canlı oynayır) və "Al" düyməsi.
  openThemes(tab = 'theme') {
    if (tab === 'looks') tab = 'theme';
    if (tab === 'sounds') tab = 'sound';
    const body = el(`<div class="store">
      <div class="seg store-tabs st4">
        <button data-tab="theme">${ICON.themes}<span>${t('themes')}</span></button>
        <button data-tab="board">${BOARD_ICON}<span>${t('boardsTab')}</span></button>
        <button data-tab="effect">${ACH_ICON.perfect}<span>${t('effectsTab')}</span></button>
        <button data-tab="sound">${ICON.music}<span>${t('sounds')}</span></button>
      </div>
      <div class="store-pane" data-pane="theme"><div class="themes"></div></div>
      <div class="store-pane" data-pane="board"><div class="themes boards"></div></div>
      <div class="store-pane" data-pane="effect"><div class="themes effects"></div></div>
      <div class="store-pane" data-pane="sound"><div class="packs"></div></div>
    </div>`);
    const NEW = new Set(['forest', 'aurora', 'arcade', 'lava', 'sakura', 'frost', 'galaxy']);
    const demos = [];
    const curTheme = () => THEME_BY_ID[progress.theme] || THEMES[0];

    // ── Kartlar (tema, lövhə, effekt) ──
    const cardHTML = (kind, it) => {
      const tag = kind === 'theme' ? `<em class="tc-style">${t('st_' + it.style)}</em>` : '';
      const nw = kind === 'theme' ? NEW.has(it.id) : it.price > 0;
      return `<button class="theme-card k-${kind}" data-kind="${kind}" data-id="${it.id}">
        <canvas></canvas>${tag}
        ${nw ? `<em class="tc-new">${t('newTag')}</em>` : ''}
        ${kind === 'effect' ? `<i class="tc-play">${ICON.play}</i>` : ''}
        <div class="tc-foot"><b>${this._itemName(kind, it.id)}</b><span class="tc-state"></span></div>
      </button>`;
    };
    const grids = { theme: $('[data-pane="theme"] .themes', body), board: $('.boards', body), effect: $('.effects', body) };
    grids.theme.innerHTML = THEMES.map((it) => cardHTML('theme', it)).join('');
    grids.board.innerHTML = BOARDS.map((it) => cardHTML('board', it)).join('');
    grids.effect.innerHTML = EFFECTS.map((it) => cardHTML('effect', it)).join('');

    const stateHTML = (kind, id) => {
      const owned = progress.owns(kind, id);
      const sel = progress.selected(kind) === id;
      return { owned, sel, html: sel ? ICON.check + t('selected') : owned ? t('select') : `${ICON.gem}${fmt(progress.priceOf(kind, id))}` };
    };
    const patch = () => {
      body.querySelectorAll('.theme-card').forEach((card) => {
        const { owned, sel, html } = stateHTML(card.dataset.kind, card.dataset.id);
        card.classList.toggle('sel', sel);
        card.classList.toggle('owned', owned);
        card.classList.toggle('locked', !owned);
        const st = $('.tc-state', card);
        if (st.innerHTML !== html) st.innerHTML = html;
        const nw = $('.tc-new', card);
        if (nw) nw.hidden = owned;
      });
      patchPacks();
    };
    // Önizləmələr: bölmə ilk dəfə açılanda çəkilir (gizli bölmədə ölçü yoxdur)
    const drawn = new Set();
    const drawPane = (kind, force = false) => {
      if (kind === 'sound' || (drawn.has(kind) && !force)) return;
      drawn.add(kind);
      requestAnimationFrame(() =>
        grids[kind].querySelectorAll('.theme-card').forEach((card) => {
          const cv = $('canvas', card);
          const id = card.dataset.id;
          if (kind === 'theme') drawThemePreview(cv, THEME_BY_ID[id]);
          else if (kind === 'board') drawPreview(cv, curTheme(), id);
          else drawEffectSnapshot(cv, curTheme(), progress.board, id);
        })
      );
    };
    body.querySelectorAll('.theme-card').forEach((card) => {
      const kind = card.dataset.kind;
      const id = card.dataset.id;
      const play = $('.tc-play', card);
      if (play)
        play.addEventListener('click', (e) => {
          e.stopPropagation();
          audio.unlock();
          const d = new EffectDemo($('canvas', card), curTheme(), progress.board, id, { fill: 1.7 });
          demos.push(d);
          d.play();
          audio.clear(2, 2);
        });
      tap(card, () => {
        if (!progress.owns(kind, id)) {
          this.openItemPreview(kind, id, patch);
          return;
        }
        if (progress.selected(kind) !== id) {
          progress.select(kind, id);
          haptics.medium();
        }
        if (kind === 'effect') {
          const d = new EffectDemo($('canvas', card), curTheme(), progress.board, id, { fill: 1.7 });
          demos.push(d);
          d.play();
          audio.clear(2, 2);
        }
        patch();
      });
    });

    // ── Səslər ──
    const packs = $('.packs', body);
    packs.innerHTML = SOUND_PACKS.map(
      (pk) => `<div class="pack" data-id="${pk.id}" style="--pc:${PACK_COLORS[pk.id] || '#b77bff'}">
        <span class="pack-ic">${PACK_ICON()[pk.id] || ICON.music}</span>
        <div class="pack-txt"><b>${t('sp_' + pk.id)}</b><small>${t('spd_' + pk.id)}</small></div>
        <button class="pack-play" aria-label="${t('listen')}">${ICON.play}</button>
        <button class="pack-state"></button>
      </div>`
    ).join('');
    function patchPacks() {
      packs.querySelectorAll('.pack').forEach((row) => {
        const { owned, sel, html } = stateHTML('sound', row.dataset.id);
        row.classList.toggle('sel', sel);
        row.classList.toggle('locked', !owned);
        const b = $('.pack-state', row);
        const h = `<span>${html}</span>`.replace('<span>' + ICON.check, ICON.check + '<span>');
        if (b.innerHTML !== h) b.innerHTML = h;
      });
    }
    packs.querySelectorAll('.pack').forEach((row) => {
      const id = row.dataset.id;
      $('.pack-play', row).addEventListener('click', (e) => {
        e.stopPropagation();
        this._previewSound(id, row);
      });
      tap($('.pack-state', row), () => {
        if (!progress.owns('sound', id)) {
          this.openItemPreview('sound', id, patch);
          return;
        }
        if (progress.selected('sound') !== id) {
          progress.select('sound', id);
          audio.preview(id);
        }
        patch();
      });
    });

    // ── Bölmələr ──
    const show = (name) => {
      body.querySelectorAll('.store-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
      body.querySelectorAll('.store-pane').forEach((p) => (p.hidden = p.dataset.pane !== name));
      drawPane(name);
    };
    body.querySelectorAll('.store-tabs button').forEach((b) => tap(b, () => show(b.dataset.tab)));
    patch();
    // Başqa cihazdan alış/seçim gələrsə və ya tema dəyişərsə — yerində yenilə
    const off = progress.on((type) => {
      if (['theme', 'sound', 'board', 'effect', 'cloud', 'coins'].includes(type)) patch();
      if (type === 'theme' || type === 'board') {
        drawn.delete('board');
        drawn.delete('effect');
        const cur = body.querySelector('.store-tabs button.on');
        if (cur) drawPane(cur.dataset.tab);
      }
    });
    this.modal({
      title: t('storeTitle'),
      titleId: 'themesTitle',
      body,
      cls: 'themes-modal',
      onClose: () => {
        off();
        demos.forEach((d) => d.stop());
      },
    });
    requestAnimationFrame(() => show(tab));
  }

  _itemName(kind, id) {
    return t({ theme: 't_', board: 'b_', effect: 'e_', sound: 'sp_' }[kind] + id);
  }

  _previewSound(id, row) {
    audio.unlock();
    if (!progress.settings.sfx) {
      this.toast(t('sfxOffHint'));
      return;
    }
    audio.preview(id);
    haptics.light();
    if (row) {
      row.classList.remove('playing');
      void row.offsetWidth;
      row.classList.add('playing');
    }
  }

  // Böyük önizləmə + alış
  openItemPreview(kind, id, onDone) {
    const price = progress.priceOf(kind, id);
    const theme = kind === 'theme' ? THEME_BY_ID[id] : THEME_BY_ID[progress.theme] || THEMES[0];
    const visual =
      kind === 'sound'
        ? `<div class="ipv-sound" style="--pc:${PACK_COLORS[id] || '#b77bff'}"><span class="pack-ic">${PACK_ICON()[id] || ICON.music}</span><i class="ipv-wave"></i></div>`
        : `<canvas class="ipv-canvas"></canvas>`;
    const desc = { theme: () => t('st_' + theme.style), board: () => t('bd_' + id), effect: () => t('ed_' + id), sound: () => t('spd_' + id) }[kind]();
    const body = el(`<div class="ipv">
      ${visual}
      <p class="ipv-desc">${desc}</p>
      <div class="ipv-have">${ICON.gem}<span>${t('youHave', { n: fmt(progress.coins) })}</span></div>
    </div>`);
    let demo = null;
    const buttons = [
      {
        label: `${t('buy')} · ${fmt(price)}`,
        cls: 'primary big',
        icon: 'gem',
        onClick: () => {
          if (progress.coins < price) {
            this.toast(t('noCoins'));
            this.shakeCoins();
            return false;
          }
          if (!rewards.buyCosmetic(kind, id)) return false;
          progress.select(kind, id);
          audio.reward();
          haptics.success();
          this.toast(t('unlockedItem', { name: this._itemName(kind, id) }), 'check');
          if (kind === 'sound') audio.preview(id);
          if (onDone) onDone();
          return true;
        },
      },
    ];
    if (kind === 'sound') buttons.push({ label: t('listen'), cls: 'secondary', icon: 'play', onClick: () => (this._previewSound(id), false) });
    if (kind === 'effect') buttons.push({ label: t('playAgainShort'), cls: 'secondary', icon: 'restart', onClick: () => (demo && demo.play(), false) });
    buttons.push({ label: t('close'), cls: 'ghost' });
    this.modal({ title: this._itemName(kind, id), body, cls: 'ipv-modal', buttons, onClose: () => demo && demo.stop() });
    requestAnimationFrame(() => {
      const cv = $('.ipv-canvas', body);
      if (kind === 'sound') this._previewSound(id);
      else if (kind === 'effect') {
        demo = new EffectDemo(cv, theme, progress.board, id, { loop: true });
        setTimeout(() => demo.alive && demo.play(), 250);
      } else drawPreview(cv, theme, kind === 'board' ? id : progress.board);
    });
  }

  // ─── Ayarlar ───
  openSettings() {
    const body = el(`<div class="settings"></div>`);
    const fill = () => {
      body.textContent = '';
      body.appendChild(this._toggleRow('sound', t('soundFx'), 'sfx'));
      body.appendChild(this._toggleRow('music', t('music'), 'music'));
      body.appendChild(this._toggleRow('vibrate', t('vibration'), 'vibration'));
      body.appendChild(this._toggleRow('motion', t('reducedMotion'), 'reducedMotion'));
      body.appendChild(this._toggleRow('stats', t('set_analytics'), 'analytics'));
      body.appendChild(el(`<p class="set-hint">${t('set_analyticsHint')}</p>`));
      // Gündəlik xatırlatma (yalnız tətbiqdə): açar + saat
      if (reminders.available) {
        const hours = el(
          `<div class="set-hours ${progress.settings.reminder === true ? '' : 'off'}">${REMINDER_HOURS.map((h) => `<button type="button" data-h="${h}" class="${h === reminders.hour ? 'on' : ''}">${hourLabel(h)}</button>`).join('')}</div>`
        );
        body.appendChild(this._toggleRow('bell', t('set_reminder'), 'reminder', (on, input) => this.setReminder(on, input, hours)));
        body.appendChild(hours);
        body.appendChild(el(`<p class="set-hint">${t('set_reminderHint')}</p>`));
        for (const b of hours.querySelectorAll('button'))
          tap(b, () => {
            const h = +b.dataset.h;
            this.handlers.setting('reminderHour', h);
            for (const x of hours.querySelectorAll('button')) x.classList.toggle('on', x === b);
            if (reminders.enabled) this.toast(t('rm_on', { h: hourLabel(h) }), 'bell');
          });
      }
      const langRow = el(`<div class="lang-row"><span class="tr-ic">${ICON.globe}</span><span class="tr-lbl">${t('language')}</span>
        <div class="seg">${LANGS.map((l) => `<button data-l="${l.id}" class="${getLang() === l.id ? 'on' : ''}">${l.id.toUpperCase()}</button>`).join('')}</div></div>`);
      langRow.querySelectorAll('button').forEach((b) =>
        tap(b, () => {
          if (b.dataset.l === getLang()) return;
          haptics.light();
          this.handlers.setting('lang', b.dataset.l);
        })
      );
      body.appendChild(langRow);
      const reset = el(`<button class="btn danger-ghost">${ICON.trash}<span>${t('resetProgress')}</span></button>`);
      tap(reset, () =>
        this.confirm(t('resetConfirm'), () => {
          this.handlers.resetAll();
        })
      );
      body.appendChild(reset);
      if (rewards.ads.privacyRequired()) {
        const pv = el(`<button class="btn ghost">${ICON.lock}<span>${t('privacyOptions')}</span></button>`);
        tap(pv, () => rewards.ads.showPrivacyOptions());
        body.appendChild(pv);
      }
      const lang = getLang();
      body.appendChild(el(`<a class="privacy-link" href="${PRIVACY_URL}?lang=${lang}" target="_blank" rel="noopener">${t('privacyPolicy')}</a>`));
      // Versiya · platforma (veb / tətbiq) · yığma nömrəsi — telefonda hansı versiyanın açıq olduğunu görmək üçün
      const ver = el(`<p class="version">KUBOLAND · ${t('version')} ${VERSION} · ${isNativeApp() ? t('platApp') : t('platWeb')}<span class="v-build"></span></p>`);
      body.appendChild(ver);
      buildId().then((b) => {
        if (b && ver.isConnected) $('.v-build', ver).textContent = ' · ' + b;
      });
    };
    fill();
    const wrap = this.modal({ title: t('settings'), body, cls: 'settings-modal' });
    wrap._relang = () => {
      this.retitle(wrap, t('settings'));
      fill();
    };
  }

  retitle(wrap, title) {
    const h = $('.modal-title', wrap);
    if (h) h.innerHTML = title;
    const x = $('.modal-x', wrap);
    if (x) x.setAttribute('aria-label', t('close'));
  }

  // ─── Bildirişlər ───
  toast(msg, icon = '') {
    const root = $('#toasts');
    const n = el(`<div class="toast">${icon ? ICON[icon] : ''}<span>${msg}</span></div>`);
    root.appendChild(n);
    while (root.children.length > 3) root.firstElementChild.remove();
    requestAnimationFrame(() => n.classList.add('show'));
    setTimeout(() => {
      n.classList.remove('show');
      setTimeout(() => n.remove(), 300);
    }, 2200);
  }

  levelUp({ level, reward }) {
    audio.levelUp();
    haptics.success();
    const show = () => this.toast(`${t('levelUp', { n: level })} +${reward}`, 'star');
    const html = `<div class="go-chip lvl">${ICON.star}<span class="gc-txt">${t('levelUp', { n: level })}</span><em>${ICON.gem}+${fmt(reward)}</em></div>`;
    if (!this._goNotice(html, show)) show();
  }

  missionDone() {
    this.toast(t('missionDone'), 'check');
    audio.coin();
  }
}

// Profil, giriş və hesab pəncərələri (ui-profile.js)
import { installProfileUI } from './ui-profile.js';
installProfileUI(UI);

// Liderbord və geniş statistika (ui-social.js)
import { installSocialUI } from './ui-social.js';
installSocialUI(UI);

// Səyahət: xəritə, səviyyə girişi, HUD (ui-journey.js)
import { installJourneyUI } from './ui-journey.js';
installJourneyUI(UI);
