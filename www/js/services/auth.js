// Giriş xidməti: Google ilə giriş (native plagin və ya veb popup), çıxış, hesabın silinməsi.
// Qonaq rejimi üçün Firebase heç vaxt yüklənmir.
import { loadFirebase, isNative, nativePlugin } from './firebase.js';
import { describeAuthError } from '../auth-errors.js';
import { storage } from '../storage.js';
import { VERSION } from '../config.js';

const REDIRECT_FLAG = 'kuboland.authRedirect';
const DIAG_KEY = 'kuboland.authDiag';

// Giriş xətası: dəqiq mərhələ, kod, mesaj və məsləhət (auth-errors.js)
export class AuthError extends Error {
  constructor(diag, cause) {
    const d = typeof diag === 'string' ? { kind: diag, stage: 'app', code: diag.toUpperCase(), message: '', hint: 'unknown' } : diag;
    super(`${d.stage}: ${d.code}`);
    this.kind = d.kind; // 'cancelled' | 'network' | 'unavailable' | 'failed'
    this.diag = d;
    this.cause = cause;
  }
}

function fail(raw, stage) {
  if (raw instanceof AuthError) return raw;
  return new AuthError(describeAuthError(raw, stage), raw);
}

// Son xətanı yadda saxla və loga yaz (Android: adb logcat-da "KubolandAuth" ilə görünür)
export function recordAuthError(err) {
  const d = err && err.diag;
  if (!d || d.kind === 'cancelled') return;
  const entry = { ...d, time: new Date().toISOString(), app: VERSION, platform: isNative() ? 'android/ios' : 'web' };
  console.error('[KubolandAuth] ' + JSON.stringify(entry));
  storage.set(DIAG_KEY, entry);
}

export function lastAuthError() {
  return storage.get(DIAG_KEY);
}

export function clearAuthError() {
  storage.remove(DIAG_KEY);
}

function toAccount(u) {
  return { uid: u.uid, email: u.email || '', name: u.displayName || '', photo: u.photoURL || '' };
}

class AuthService {
  constructor() {
    this.user = null;
    this.ready = false;
    this.listeners = new Set();
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this.user);
  }

  // Tətbiq açılanda: əvvəllər daxil olunubsa, sessiyanı bərpa et
  async restore() {
    const { fb, auth } = await loadFirebase();
    let pending = false;
    try {
      pending = sessionStorage.getItem(REDIRECT_FLAG) === '1';
      sessionStorage.removeItem(REDIRECT_FLAG);
    } catch {
      /* sandbox */
    }
    let redirectUser = null;
    if (pending) {
      try {
        const res = await fb.getRedirectResult(auth);
        if (res && res.user) redirectUser = res.user;
      } catch (e) {
        console.warn('redirect', e);
      }
    }
    await this._listen(fb, auth);
    return redirectUser ? toAccount(redirectUser) : null;
  }

  // Firebase sessiya vəziyyətini izlə (token ləğvi, başqa yerdə çıxış və s.)
  _listen(fb, auth) {
    if (this._off) return Promise.resolve();
    return new Promise((resolve) => {
      this._off = fb.onAuthStateChanged(auth, (u) => {
        this.user = u ? toAccount(u) : null;
        this.ready = true;
        this._emit();
        resolve();
      });
    });
  }

  _signedIn(fb, auth, u) {
    this.user = toAccount(u);
    this._listen(fb, auth);
    this._emit();
    return this.user;
  }

  // Android: klassik Google Sign-In-in yadda saxladığı hesabı unut (GoogleAccountPlugin.java).
  // Firebase plagini çıxışda yalnız Credential Manager-i təmizləyir — bunsuz növbəti girişdə hesab
  // seçimi çıxmır, əvvəlki hesab avtomatik seçilir. Alınmasa və ya cavab gəlməsə, giriş davam edir.
  async _forgetGoogle() {
    try {
      const P = nativePlugin('KubolandGoogle');
      if (P && P.forget) await Promise.race([P.forget(), new Promise((res) => setTimeout(res, 3000))]);
    } catch (e) {
      console.warn('[KubolandAuth] forget: ' + String(e && e.message));
    }
  }

  // Native tərəfdən çıxış: növbəti girişdə hesab siyahısı açılsın
  async _nativeSignOut() {
    if (!isNative()) return;
    const FA = nativePlugin('FirebaseAuthentication');
    if (FA) await FA.signOut().catch(() => {});
    await this._forgetGoogle();
  }

  // Android: Google ID tokenini al. Əvvəl Credential Manager, alınmasa — klassik Google Sign-In.
  // pick: hesab seçimi mütləq göstərilsin (giriş); yenidən təsdiqdə lazım deyil — hesab artıq məlumdur.
  async _nativeGoogleIdToken({ pick = false } = {}) {
    const FA = nativePlugin('FirebaseAuthentication');
    if (!FA) throw new AuthError({ kind: 'unavailable', stage: 'native', code: 'PLUGIN_UNAVAILABLE', message: 'FirebaseAuthentication plugin not found', hint: 'unknown' });
    let res;
    try {
      res = await FA.signInWithGoogle();
    } catch (e1) {
      const first = fail(e1, 'native');
      if (first.kind === 'cancelled') throw first;
      console.warn('[KubolandAuth] Credential Manager alınmadı, klassik Google Sign-In yoxlanılır: ' + first.diag.code + ' · ' + first.diag.message);
      if (pick) await this._forgetGoogle();
      try {
        res = await FA.signInWithGoogle({ useCredentialManager: false });
      } catch (e2) {
        const second = fail(e2, 'native-legacy');
        second.diag.prev = first.diag;
        throw second;
      }
    }
    const idToken = res && res.credential && res.credential.idToken;
    if (!idToken) throw new AuthError({ kind: 'failed', stage: 'native', code: 'NO_ID_TOKEN', message: 'Plugin returned no idToken: ' + JSON.stringify(Object.keys((res && res.credential) || {})), hint: 'config' });
    return idToken;
  }

  async signInWithGoogle() {
    let fbx;
    try {
      fbx = await loadFirebase();
    } catch (e) {
      throw new AuthError({ kind: 'unavailable', stage: 'init', code: 'FIREBASE_LOAD_FAILED', message: String(e && e.message), hint: 'unknown' }, e);
    }
    const { fb, auth } = fbx;
    try {
      if (isNative()) {
        const idToken = await this._nativeGoogleIdToken({ pick: true });
        let r;
        try {
          r = await fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(idToken));
        } catch (e) {
          throw fail(e, 'firebase');
        }
        return this._signedIn(fb, auth, r.user);
      }
      const provider = new fb.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        const r = await fb.signInWithPopup(auth, provider);
        return this._signedIn(fb, auth, r.user);
      } catch (e) {
        const c = String(e && e.code);
        if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') {
          try {
            sessionStorage.setItem(REDIRECT_FLAG, '1');
          } catch {
            /* sandbox */
          }
          await fb.signInWithRedirect(auth, provider);
          return null; // səhifə yönləndirilir
        }
        throw e;
      }
    } catch (e) {
      throw fail(e, 'firebase');
    }
  }

  async signOut() {
    const { fb, auth } = await loadFirebase();
    await this._nativeSignOut();
    await fb.signOut(auth);
    this.user = null;
    this._emit();
  }

  // Həssas əməliyyatlardan əvvəl (hesabın silinməsi) yenidən təsdiq
  async reauthenticate() {
    const { fb, auth } = await loadFirebase();
    const u = auth.currentUser;
    if (!u) throw new AuthError({ kind: 'failed', stage: 'firebase', code: 'NO_CURRENT_USER', message: '', hint: 'unknown' });
    try {
      if (isNative()) {
        const idToken = await this._nativeGoogleIdToken();
        await fb.reauthenticateWithCredential(u, fb.GoogleAuthProvider.credential(idToken));
      } else {
        const provider = new fb.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await fb.reauthenticateWithPopup(u, provider);
      }
    } catch (e) {
      throw fail(e, 'firebase');
    }
  }

  async deleteUser() {
    const { fb, auth } = await loadFirebase();
    const u = auth.currentUser;
    if (!u) return;
    try {
      await fb.deleteUser(u);
    } catch (e) {
      throw fail(e, 'firebase');
    }
    await this._nativeSignOut();
    this.user = null;
    this._emit();
  }

  redirectPending() {
    try {
      return sessionStorage.getItem(REDIRECT_FLAG) === '1';
    } catch {
      return false;
    }
  }

  currentUid() {
    return this.user ? this.user.uid : null;
  }
}

export const auth = new AuthService();
