// Gündəlik xatırlatma — yalnız Android tətbiqi (yerli bildiriş: server, push və hesab lazım deyil).
// Hər açılışda və gündəlik çağırış başlayanda/bitəndə növbəti günlərin bildirişləri yenidən qurulur:
// bu gün artıq oynanılıbsa bugünkü bildiriş göndərilmir; seriya varsa — "seriyan təhlükədədir".
// Dəqiq zəngli saat (SCHEDULE_EXACT_ALARM) istənmir: Android bildirişi bir neçə dəqiqə gec göstərə bilər.
import { t } from '../i18n.js';
import { progress } from '../progress.js';
import { dailyKey } from '../generator.js';
import { analytics } from './analytics.js';

export const REMINDER_IDS = [7101, 7102, 7103, 7104];
export const REMINDER_HOURS = [9, 13, 19, 21];
export const DEFAULT_HOUR = 19;
const CHANNEL = 'daily';

export const hourLabel = (h) => `${String(h).padStart(2, '0')}:00`;

function shiftKey(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dailyKey(new Date(Date.UTC(y, m - 1, d + n)));
}

// Növbəti xatırlatmalar (saf funksiya — test olunur).
// now: indiki vaxt, hour: yerli saat, attempted(key): həmin UTC günün çağırışı başlanıbmı,
// streak: { count, today } — bu günə görə seriya.
// "Seriya təhlükədədir" yalnız seriyanı davam etdirən növbəti gün üçün (sonrakı günlərdə seriya artıq qırılıb).
export function planReminders(now, hour, attempted, streak, days = REMINDER_IDS.length) {
  const today = dailyKey(now);
  const riskKey = streak && streak.count > 0 ? (streak.today ? shiftKey(today, 1) : today) : null;
  const out = [];
  for (let i = 0; i <= days && out.length < days; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, 0, 0, 0);
    if (at.getTime() <= now.getTime() + 60000) continue;
    const key = dailyKey(at);
    if (attempted(key)) continue;
    const risk = out.length === 0 && key === riskKey;
    out.push({ id: REMINDER_IDS[out.length], at, key, kind: risk ? 'risk' : 'daily', variant: at.getDate() % 3 });
  }
  return out;
}

function plugin() {
  const C = typeof window !== 'undefined' ? window.Capacitor : null;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
  return (C.Plugins && C.Plugins.LocalNotifications) || (C.registerPlugin ? C.registerPlugin('LocalNotifications') : null);
}

class Reminders {
  constructor() {
    this._q = Promise.resolve();
    this._channel = false;
    this._listening = false;
  }

  get available() {
    return !!plugin();
  }
  get enabled() {
    return progress.settings.reminder === true;
  }
  get hour() {
    const h = progress.settings.reminderHour;
    return REMINDER_HOURS.includes(h) ? h : DEFAULT_HOUR;
  }

  async permission() {
    const p = plugin();
    if (!p) return 'denied';
    try {
      return (await p.checkPermissions()).display;
    } catch {
      return 'denied';
    }
  }
  // Android 13+: sistem icazə pəncərəsi; köhnə Android-də dərhal "granted"
  async request() {
    const p = plugin();
    if (!p) return false;
    try {
      if ((await this.permission()) === 'granted') return true;
      return (await p.requestPermissions()).display === 'granted';
    } catch {
      return false;
    }
  }

  // Ardıcıl: açılış + davam etmə + oyun sonu eyni anda çağırsa belə bir-birini pozmasın
  reschedule() {
    this._q = this._q.then(() => this._reschedule()).catch(() => {});
    return this._q;
  }

  async _reschedule() {
    const p = plugin();
    if (!p) return;
    try {
      await p.cancel({ notifications: REMINDER_IDS.map((id) => ({ id })) });
    } catch {
      /* hələ heç nə planlanmayıb */
    }
    if (!this.enabled || (await this.permission()) !== 'granted') return;
    if (!this._channel) {
      try {
        await p.createChannel({ id: CHANNEL, name: t('set_reminder'), description: t('rm_channel'), importance: 3, visibility: 1, vibration: true });
        this._channel = true;
      } catch {
        /* köhnə Android: kanal yoxdur */
      }
    }
    const streak = progress.dailyStreak();
    const plan = planReminders(new Date(), this.hour, (k) => progress.dailyAttempted(k), streak);
    if (!plan.length) return;
    await p.schedule({
      notifications: plan.map((r) => ({
        id: r.id,
        title: 'KUBOLAND',
        body: r.kind === 'risk' ? t('nt_risk', { n: streak.count }) : t('nt_daily' + (r.variant + 1)),
        channelId: CHANNEL,
        schedule: { at: r.at, allowWhileIdle: true },
        // dəqiq zəngli saat icazəsi istənmir (Play siyasəti; xatırlatma üçün lazım deyil)
        isExactNotification: false,
        autoCancel: true,
        extra: { kind: 'daily', key: r.key },
      })),
    });
  }

  // Bildirişə toxunanda (tətbiq bağlı olsa belə — plaqin hadisəni dinləyici qoşulana qədər saxlayır)
  listen(onOpen) {
    const p = plugin();
    if (!p || this._listening) return;
    this._listening = true;
    try {
      p.addListener('localNotificationActionPerformed', (a) => {
        const extra = (a && a.notification && a.notification.extra) || {};
        analytics.track('notif_open', { kind: extra.kind || 'unknown' });
        onOpen(extra);
      });
    } catch {
      /* plaqin yoxdur */
    }
  }
}

export const reminders = new Reminders();
