// Profil ekranı, avatar seçimi, ad dəyişmə, giriş/çıxış, hesabın silinməsi, toqquşma pəncərəsi
import { ICON, AVATARS, AVATAR_CATS, resolveAvatar, avatarHTML, GOOGLE_G, CLOUD_ICON } from './icons.js';
import { t, fmt } from './i18n.js';
import { progress } from './progress.js';
import { audio } from './audio.js';
import { haptics } from './haptics.js';
import { cloud } from './services/cloud-sync.js';
import { AuthError, recordAuthError, lastAuthError, clearAuthError } from './services/auth.js';
import { describeAuthError, diagText } from './auth-errors.js';
import { VERSION } from './config.js';
import { validateName, NAME_MAX } from './names.js';
import { $, el, tap, esc } from './dom.js';
import { achievements } from './services/achievements.js';
import { analytics } from './services/analytics.js';

function ago(ts) {
  if (!ts) return '';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return t('justNow');
  if (s < 3600) return t('minAgo', { n: Math.floor(s / 60) });
  if (s < 86400) return t('hourAgo', { n: Math.floor(s / 3600) });
  return t('dayAgo', { n: Math.floor(s / 86400) });
}

function syncText() {
  switch (cloud.status) {
    case 'syncing':
      return t('syncing');
    case 'offline':
      return t('syncOffline');
    case 'error':
      return t('syncError');
    case 'expired':
      return t('syncExpired');
    case 'synced':
      return t('syncOk', { t: ago(cloud.lastSync) });
    default:
      return cloud.lastSync ? t('syncOk', { t: ago(cloud.lastSync) }) : t('syncing');
  }
}

function photo() {
  return progress.account ? progress.account.photo : '';
}

// Avatarın açarı: dəyişməyibsə mövcud DOM elementi (yüklənmiş şəkli ilə) saxlanılır —
// yenidən qurulanda Google şəkli sıfırdan yüklənib "ulduz ↔ şəkil" kimi yanıb-sönmür
function avatarKey() {
  return `${progress.avatar || ''}|${progress.avatar === 'g' ? photo() || '' : ''}`;
}

const methods = {
  // ─── Ana menyudakı profil düyməsi ───
  profileChipHTML() {
    const pct = Math.min(100, (progress.xp / progress.xpNeed) * 100);
    const name = progress.name || t('guest');
    // Sinxron statusu HTML-ə daxil edilmir (updateSyncStatus yerində dəyişir) — chip yenidən qurulmasın
    const dot = progress.isGuest ? '' : `<i class="sync-dot"></i>`;
    // Yalnız göstərici — profil aşağı menyudakı "Profil" düyməsindən açılır
    return `<div class="profile-chip" data-avk="${esc(`${avatarKey()}|${progress.isGuest ? 'g' : 'a'}`)}">
      ${avatarHTML(progress.avatar, photo(), 'sm')}${dot}
      <span class="pc-info"><b>${esc(name)}</b><span class="pc-lvl"><em>${t('levelShort', { n: progress.level })}</em><span class="xp"><i style="width:${pct}%"></i></span></span></span>
    </div>`;
  },

  // Ana menyudakı profil düyməsi: yalnız dəyişən hissələr yenilənir (şəkil yerində qalır)
  updateProfileChip() {
    const slot = document.querySelector('#home .slot-chip');
    if (!slot) return false;
    const chip = slot.querySelector('.profile-chip');
    const key = `${avatarKey()}|${progress.isGuest ? 'g' : 'a'}`;
    if (!chip || chip.dataset.avk !== key) return false;
    const name = progress.name || t('guest');
    const b = chip.querySelector('.pc-info b');
    if (b && b.textContent !== name) b.textContent = name;
    const em = chip.querySelector('.pc-lvl em');
    const lv = t('levelShort', { n: progress.level });
    if (em && em.textContent !== lv) em.textContent = lv;
    const bar = chip.querySelector('.pc-lvl .xp i');
    const pct = `${Math.min(100, (progress.xp / progress.xpNeed) * 100)}%`;
    if (bar && bar.style.width !== pct) bar.style.width = pct;
    return true;
  },

  updateSyncStatus() {
    const d = document.querySelector('.profile-chip .sync-dot');
    if (d) d.className = `sync-dot s-${cloud.status}`;
    const line = document.querySelector('.pf .sync-line');
    if (line) {
      const txt = syncText();
      if (line.textContent !== txt) line.textContent = txt;
      line.className = `sync-line s-${cloud.status}`;
    }
    if (this._profileBody) this._renderProfile();
  },

  // ─── Profil ───
  openProfile() {
    const body = el(`<div class="pf"></div>`);
    this._profileBody = body;
    this._profileHtml = null;
    this._renderProfile();
    const offP = progress.on((type) => {
      if (['profile', 'account', 'coins', 'cloud', 'synced', 'changed'].includes(type)) this._renderProfile();
    });
    const wrap = this.modal({
      title: t('profile'),
      body,
      cls: 'profile-modal',
      onClose: () => {
        offP();
        this._profileBody = null;
      },
    });
    wrap._relang = () => {
      this.retitle(wrap, t('profile'));
      this._profileHtml = null;
      this._renderProfile();
    };
  },

  _renderProfile() {
    const body = this._profileBody;
    if (!body) return;
    const guest = progress.isGuest;
    const acc = progress.account || {};
    const st = progress.stats;
    const pct = Math.min(100, (progress.xp / progress.xpNeed) * 100);
    const expired = !guest && cloud.status === 'expired';
    const achReady = achievements.readyCount();
    const html = `
      <div class="pf-head">
        <button class="pf-avatar" aria-label="${esc(t('chooseAvatar'))}">${avatarHTML(progress.avatar, photo(), 'lg')}<i class="pf-badge">${ICON.edit}</i></button>
        <button class="pf-name"><b>${esc(progress.name || t('guest'))}</b><i>${ICON.edit}</i></button>
        <div class="pf-level">
          <span class="lvl-star">${ICON.star}</span>
          <div class="pf-lv-info"><b>${t('level', { n: progress.level })}</b><div class="xp"><i style="width:${pct}%"></i></div>
          <small>${t('xpLabel', { a: fmt(progress.xp), b: fmt(progress.xpNeed) })}</small></div>
        </div>
      </div>
      <div class="pf-account ${guest ? 'guest' : ''}">
        ${
          guest
            ? `<p class="pf-note">${t('guestNote')}</p><p class="pf-why">${t('signInWhy')}</p>
               <button class="btn-google" data-act="signin">${GOOGLE_G}<span>${t('signInGoogle')}</span></button>`
            : `<div class="pf-acc-row"><span class="pf-cloud">${CLOUD_ICON}</span><div class="pf-acc-txt"><b>${esc(acc.email || acc.name || '')}</b>
               <small class="sync-line"></small></div></div>
               ${expired ? `<button class="btn-google" data-act="signin">${GOOGLE_G}<span>${t('signInGoogle')}</span></button>` : ''}
               <div class="pf-acc-actions"><button class="pf-small" data-act="signout">${t('signOut')}</button></div>`
        }
      </div>
      ${this._lastErrorRow(guest || expired)}
      <div class="pf-stats">
        <div class="st"><span>${t('st_best')}</span><b>${fmt(progress.best)}</b></div>
        <div class="st"><span>${t('st_games')}</span><b>${fmt(st.games)}</b></div>
        <div class="st"><span>${t('st_lines')}</span><b>${fmt(st.lines)}</b></div>
        <div class="st"><span>${t('st_combo')}</span><b>x${st.bestCombo || 0}</b></div>
      </div>
      <div class="pf-links">
        <button class="pf-link" data-act="stats">${ICON.stats}<span>${t('stats')}</span></button>
        <button class="pf-link" data-act="ach">${ICON.trophy}<span>${t('achievements')}</span>${achReady ? `<em class="dot">${achReady}</em>` : ''}</button>
        <button class="pf-link" data-act="settings">${ICON.settings}<span>${t('settings')}</span></button>
      </div>
      ${this._inviteBanner()}
      ${guest ? '' : `<div class="pf-danger"><button class="pf-small danger" data-act="delete">${ICON.trash}<span>${t('deleteAccount')}</span></button></div>`}
    `;
    // Eyni məzmunu yenidən qurma (şəkil yenidən yüklənməsin, ekran titrəməsin)
    if (html === this._profileHtml) return;
    this._profileHtml = html;
    // Avatar dəyişməyibsə — köhnə element (yüklənmiş şəkli ilə) yeni məzmuna köçürülür
    const oldAv = body.dataset.avk === avatarKey() ? $('.pf-avatar .avatar', body) : null;
    body.innerHTML = html;
    body.dataset.avk = avatarKey();
    if (oldAv) {
      const fresh = $('.pf-avatar .avatar', body);
      if (fresh) fresh.replaceWith(oldAv);
    }
    const le = $('.dg-last', body);
    if (le) tap(le, () => this.openAuthError(lastAuthError()));
    tap($('.pf-avatar', body), () => this.openAvatarPicker());
    tap($('.pf-name', body), () => this.openNameEdit());
    body.querySelectorAll('[data-act]').forEach((b) =>
      tap(b, () => {
        const a = b.dataset.act;
        if (a === 'signin') this.doSignIn(b);
        else if (a === 'signout') this.doSignOut();
        else if (a === 'delete') this.doDelete();
        else if (a === 'stats') this.openStats();
        else if (a === 'settings') this.openSettings();
        else if (a === 'ach') this.openAchievements();
        else if (a === 'invite') this.openInvite();
      })
    );
    const line = $('.sync-line', body);
    if (line) {
      line.textContent = syncText();
      line.className = `sync-line s-${cloud.status}`;
    }
  },

  // ─── Avatar seçimi ───
  openAvatarPicker() {
    const cur = progress.avatar === 'g' ? 'g' : resolveAvatar(progress.avatar);
    const lv = progress.level;
    const item = (id, html, label, need = 0) =>
      `<button class="av-item ${id === cur ? 'sel' : ''} ${need > lv ? 'locked' : ''}" data-id="${id}" data-need="${need}" aria-label="${esc(label)}">${html}${
        need > lv ? `<em class="av-lock">${ICON.lock}<span>${t('avLockedTag', { n: need })}</span></em>` : need ? `<em class="av-legend">★</em>` : ''
      }</button>`;
    let html = '';
    if (photo()) html += `<h4 class="av-cat">${t('avc_photo')}</h4><div class="av-grid">${item('g', avatarHTML('g', photo(), 'md'), t('googlePhoto'))}</div>`;
    for (const cat of AVATAR_CATS) {
      const list = AVATARS.filter((a) => a.cat === cat);
      html += `<h4 class="av-cat">${t('avc_' + cat)}</h4><div class="av-grid">${list.map((a) => item(a.id, avatarHTML(a.id, '', 'md'), t('avc_' + cat), a.lvl)).join('')}</div>`;
    }
    const body = el(`<div class="av-pick">${html}</div>`);
    const wrap = this.modal({ title: t('chooseAvatar'), body, cls: 'avatar-modal' });
    body.querySelectorAll('.av-item').forEach((b) =>
      tap(b, () => {
        const need = +b.dataset.need || 0;
        if (need > progress.level) {
          haptics.light();
          this.toast(t('avLocked', { n: need }), 'lock');
          b.classList.remove('nope');
          void b.offsetWidth;
          b.classList.add('nope');
          return;
        }
        progress.setAvatar(b.dataset.id);
        haptics.medium();
        this.closeModal(wrap);
        this.renderHome();
      })
    );
    // Seçilmiş avatar görünən yerdə olsun
    requestAnimationFrame(() => {
      const sel = $('.av-item.sel', body);
      const box = $('.modal-scroll', wrap);
      if (sel && box && sel.offsetTop > box.clientHeight * 0.6) box.scrollTop = sel.offsetTop - box.clientHeight / 2;
    });
  },

  // ─── Ad ───
  openNameEdit() {
    const body = el(`<div class="name-edit">
      <input class="name-input" type="text" maxlength="${NAME_MAX + 4}" autocomplete="nickname" spellcheck="false" placeholder="${esc(t('namePlaceholder'))}">
      <p class="name-err"></p></div>`);
    const input = $('input', body);
    input.value = progress.name || '';
    const err = $('.name-err', body);
    const save = () => {
      const r = validateName(input.value);
      if (!r.ok) {
        err.textContent = r.reason === 'length' ? t('nameLength') : r.reason === 'chars' ? t('nameChars') : t('nameBad');
        input.classList.remove('shake');
        void input.offsetWidth;
        input.classList.add('shake');
        haptics.light();
        return false;
      }
      progress.setName(r.value);
      this.renderHome();
      return true;
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && save()) this.closeModal(wrap);
    });
    input.addEventListener('input', () => (err.textContent = ''));
    const wrap = this.modal({
      title: t('editName'),
      body,
      cls: 'small',
      buttons: [
        { label: t('save'), cls: 'primary', onClick: save },
        { label: t('cancel'), cls: 'ghost' },
      ],
    });
    setTimeout(() => input.focus(), 300);
  },

  // ─── Giriş ───
  async doSignIn(btn) {
    if (this._signingIn) return;
    this._signingIn = true;
    if (btn) btn.classList.add('busy');
    try {
      const r = await cloud.signIn();
      if (r) {
        clearAuthError();
        audio.reward();
        haptics.success();
        this.toast(t('welcome', { name: esc(progress.name || '') }), 'check');
        analytics.track('login', { method: 'google' });
        this.renderHome();
        this._renderProfile();
      }
    } catch (e) {
      this._showAuthFailure(e, t('dg_title'));
    } finally {
      this._signingIn = false;
      if (btn) btn.classList.remove('busy');
    }
  },

  async doSignOut() {
    this.confirm(t('signOutConfirm'), async () => {
      const r = await cloud.signOut();
      if (r.unsynced) {
        setTimeout(
          () =>
            this.confirm(t('signOutUnsynced'), async () => {
              await cloud.signOut({ force: true });
              this._afterSignOut(t('signedOut'));
            }),
          240
        );
        return;
      }
      this._afterSignOut(t('signedOut'));
    });
  },

  _afterSignOut(msg) {
    while (this.hasModal()) this.closeModal();
    this.toast(msg);
    this.renderHome();
    this.updateCoins();
    this.updateBoosters();
  },

  async doDelete() {
    this.confirm(t('deleteConfirm1'), () =>
      setTimeout(
        () =>
          this.confirm(t('deleteConfirm2'), async () => {
            this.toast(t('deleting'));
            try {
              await cloud.deleteAccount();
              this._afterSignOut(t('deleted'));
            } catch (e) {
              this._showAuthFailure(e, t('deleteFailed'));
            }
          }),
        240
      )
    );
  },

  // ─── Giriş xətası: dəqiq kod + nə etməli ───
  _showAuthFailure(e, title) {
    const err = e instanceof AuthError ? e : new AuthError(describeAuthError(e, 'app'), e);
    recordAuthError(err);
    const d = err.diag;
    if (d.kind === 'cancelled') return;
    if (d.kind === 'network') {
      this.toast(`${t('netError')} · ${esc(d.code)}`);
      return;
    }
    this.openAuthError({ ...d, time: new Date().toISOString(), app: VERSION }, title);
  },

  _lastErrorRow(show) {
    const d = show ? lastAuthError() : null;
    if (!d || !d.code) return '';
    return `<button class="dg-last">${ICON.close}<span>${t('dg_last')}</span><code>${esc(d.code)}</code></button>`;
  },

  openAuthError(d, title = t('dg_title')) {
    if (!d) return;
    const stageKey = { native: 'native', 'native-legacy': 'legacy', firebase: 'firebase', firestore: 'firestore', init: 'init' }[d.stage] || 'app';
    const hintKey = 'dgh_' + (['config', 'apikey', 'provider', 'nocred', 'play', 'firestore', 'rules', 'network'].includes(d.hint) ? d.hint : 'unknown');
    const text = diagText(d, { time: d.time || new Date().toISOString(), app: d.app || VERSION, ua: navigator.userAgent.slice(0, 160) });
    const body = el(`<div class="dg">
      <div class="dg-code"><span>${t('dg_code')}</span><b>${esc(d.code)}</b></div>
      <div class="dg-stage">${t('dg_stage')}: <b>${t('dgs_' + stageKey)}</b></div>
      ${d.prev ? `<div class="dg-stage">↳ ${t('dgs_native')}: <b>${esc(d.prev.code)}</b></div>` : ''}
      <div class="dg-hint"><b>${t('dg_whatToDo')}</b><p>${t(hintKey)}</p></div>
      <details class="dg-tech" open><summary>${t('dg_details')}</summary><pre>${esc(text)}</pre></details>
    </div>`);
    const copy = async () => {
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
      this.toast(t('dg_copied'), 'check');
      return false;
    };
    this.modal({
      title,
      body,
      cls: 'auth-error-modal',
      buttons: [
        { label: t('dg_retry'), cls: 'primary', icon: 'restart', onClick: () => (setTimeout(() => this.doSignIn(), 250), true) },
        { label: t('dg_copy'), cls: 'secondary', onClick: copy },
        { label: t('close'), cls: 'ghost' },
      ],
    });
  },

  // ─── Qonaq ↔ hesab toqquşması ───
  askConflict(local, remote) {
    return new Promise((resolve) => {
      const card = (title, s) => `<div class="cf-card"><h4>${title}</h4>
        <div><span>${t('levelShort', { n: s.level })}</span></div>
        <div>${ICON.crown}<b>${fmt(s.best)}</b></div>
        <div>${ICON.gem}<b>${fmt(s.coins)}</b></div>
        <div><span>${t('games')}</span><b>${fmt(s.games)}</b></div></div>`;
      const body = el(`<div class="cf">
        <p class="cf-text">${t('conflictText')}</p>
        <div class="cf-cards">${card(t('thisDevice'), local)}${card(t('account'), remote)}</div>
        <div class="cf-opts">
          <button class="cf-opt" data-m="account"><b>${t('keepAccount')}</b><small>${t('accountNote')}</small></button>
          <button class="cf-opt" data-m="device"><b>${t('keepDevice')}</b><small>${t('deviceNote')}</small></button>
          <button class="cf-opt merge" data-m="merge"><b>${t('mergeBoth')}</b><small>${t('mergeNote')}</small></button>
        </div></div>`);
      let done = false;
      const finish = (v) => {
        if (done) return;
        done = true;
        resolve(v);
      };
      const wrap = this.modal({
        title: t('conflictTitle'),
        body,
        cls: 'conflict-modal',
        dismissable: false,
        buttons: [{ label: t('cancel'), cls: 'ghost', onClick: () => (finish(null), true) }],
      });
      body.querySelectorAll('.cf-opt').forEach((b) =>
        tap(b, () => {
          finish(b.dataset.m);
          this.closeModal(wrap);
        })
      );
    });
  },

  // ─── Yumşaq giriş təklifi (3-cü oyundan sonra bir dəfə) ───
  maybePromptSignIn() {
    if (!progress.isGuest || progress.meta.promptShown || progress.stats.games < 3 || this.hasModal()) return;
    progress.setMeta('promptShown', true);
    const body = el(`<div class="prompt">
      <div class="prompt-ic">${CLOUD_ICON}</div>
      <p>${t('promptText')}</p>
      <button class="btn-google" data-act="signin">${GOOGLE_G}<span>${t('signInGoogle')}</span></button>
    </div>`);
    const wrap = this.modal({ title: t('promptTitle'), body, cls: 'small', buttons: [{ label: t('later'), cls: 'ghost' }] });
    tap($('[data-act="signin"]', body), async (e) => {
      await this.doSignIn(e.currentTarget);
      if (!progress.isGuest) this.closeModal(wrap);
    });
  },
};

export function installProfileUI(UI) {
  Object.assign(UI.prototype, methods);
}
