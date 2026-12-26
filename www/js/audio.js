// Səs mühərriki — bütün səslər Web Audio ilə real vaxtda sintez olunur (heç bir fayl lazım deyil)

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
// Pentatonik (major) — hər təmizləmədə ahəngdar səslənir
const PENTA = [0, 2, 4, 7, 9];
function pentaNote(base, step) {
  const oct = Math.floor(step / PENTA.length);
  const idx = ((step % PENTA.length) + PENTA.length) % PENTA.length;
  return base + oct * 12 + PENTA[idx];
}

// ─── Səs paketləri: alət, gamma, yerləşdirmə səsi və fon musiqisi ───
// sfxGain / musicGain: paketlər arası həcm balansı (OfflineAudioContext ilə ölçülüb,
// hədəf — Kuboland paketinin səviyyəsi)
// inst: bell | glass | box | marimba | chip | koto | fm | saw
// place: thud | tink | tick | wood | blip | taiko | warp | kick
// Hər paketin öz "imzası" var (eyni səslənməsinlər — tools: scratch simil ölçüsü):
//   clearStyle — təmizləmə notlarının naxışı, sparkle — parıltı qatı, boom — çox xətt zərbəsi,
//   comboStyle — seriya səsi
const PACKS = {
  prism: {
    sfxGain: 1,
    musicGain: 1,
    inst: 'bell',
    scale: [0, 2, 4, 7, 9],
    base: 72,
    place: 'thud',
    clearStyle: 'run',
    sparkle: 'shimmer',
    boom: 'sub',
    comboStyle: 'rise',
    music: {
      bpm: 72,
      chords: [
        { root: 45, pad: [57, 60, 64, 71] },
        { root: 41, pad: [53, 57, 60, 64] },
        { root: 48, pad: [55, 60, 62, 64] },
        { root: 43, pad: [55, 59, 62, 66] },
      ],
      melody: [69, 72, 74, 76, 79, 81, 84, 86],
      lead: 'pluck',
      pad: 'triangle',
      prob: [0.55, 0.28],
    },
  },
  // Kristal: şüşə zəngləri, uzun əks-səda, səmavi ambient
  crystal: {
    sfxGain: 1,
    musicGain: 1,
    inst: 'glass',
    scale: [0, 2, 4, 7, 11],
    base: 84,
    place: 'tink',
    clearStyle: 'chord',
    sparkle: 'glass',
    boom: null,
    comboStyle: 'gliss',
    music: {
      bpm: 64,
      arp: true,
      chords: [
        { root: 40, pad: [56, 59, 63, 66] },
        { root: 37, pad: [52, 56, 59, 63] },
        { root: 45, pad: [57, 61, 64, 68] },
        { root: 42, pad: [54, 57, 61, 66] },
      ],
      melody: [76, 78, 80, 83, 85, 87, 88, 90],
      lead: 'glass',
      pad: 'sine',
      prob: [0.45, 0.2],
    },
  },
  // Tropik marimba: taxta çəkiclər, şən ritm, şeyker
  marimba: {
    sfxGain: 1,
    musicGain: 3,
    inst: 'marimba',
    scale: [0, 2, 4, 7, 9],
    base: 60,
    place: 'wood',
    clearStyle: 'tumble',
    sparkle: 'shaker',
    boom: 'log',
    comboStyle: 'roll',
    music: {
      bpm: 100,
      chords: [
        { root: 48, pad: [60, 64, 67] },
        { root: 45, pad: [57, 60, 64] },
        { root: 41, pad: [57, 60, 65] },
        { root: 43, pad: [59, 62, 67] },
      ],
      melody: [67, 69, 72, 74, 76, 79, 81, 84],
      lead: 'marimba',
      pad: null,
      arp: true,
      bass: true,
      drums: 'shaker',
      prob: [0.5, 0.25],
    },
  },
  // Musiqi qutusu: metal dilçiklər, vals ritmi (3/4)
  musicbox: {
    sfxGain: 1,
    musicGain: 5,
    inst: 'box',
    scale: [0, 2, 4, 5, 7, 9, 11],
    base: 76,
    place: 'tick',
    clearStyle: 'waltz',
    sparkle: 'ratchet',
    boom: 'clock',
    comboStyle: 'waltz',
    music: {
      bpm: 92,
      bar: 12,
      chords: [
        { root: 48, pad: [60, 64, 67] },
        { root: 43, pad: [59, 62, 67] },
        { root: 45, pad: [57, 60, 64] },
        { root: 41, pad: [57, 60, 65] },
      ],
      melody: [72, 74, 76, 79, 81, 83, 84, 88],
      lead: 'box',
      pad: null,
      waltz: true,
      prob: [0.6, 0.3],
    },
  },
  // Kosmos: FM sintez zəngləri, dərin kosmik fon
  cosmic: {
    sfxGain: 1.15,
    musicGain: 1,
    inst: 'fm',
    scale: [0, 2, 7, 9, 14],
    base: 74,
    place: 'warp',
    clearStyle: 'sweep',
    sparkle: 'warp',
    boom: 'deep',
    comboStyle: 'laser',
    echo: true,
    music: {
      bpm: 84,
      arp: true,
      bass: true,
      chords: [
        { root: 38, pad: [50, 57, 62, 64] },
        { root: 41, pad: [53, 60, 65, 67] },
        { root: 36, pad: [48, 55, 60, 62] },
        { root: 43, pad: [55, 62, 67, 69] },
      ],
      melody: [74, 76, 79, 81, 86, 88, 91, 93],
      lead: 'fm',
      pad: 'sine',
      prob: [0.4, 0.18],
    },
  },
  // Arkada: 8-bit kvadrat dalğalar, arpecio, çip baraban
  arcade: {
    sfxGain: 2.6,
    musicGain: 3.6,
    inst: 'chip',
    scale: [0, 4, 7, 12, 16],
    base: 72,
    place: 'blip',
    clearStyle: 'arp',
    sparkle: 'chipnoise',
    boom: 'chipdrop',
    comboStyle: 'powerup',
    music: {
      bpm: 128,
      chords: [
        { root: 45, pad: [57, 60, 64] },
        { root: 41, pad: [53, 57, 60] },
        { root: 48, pad: [55, 60, 64] },
        { root: 43, pad: [55, 59, 62] },
      ],
      melody: [69, 72, 76, 79, 81, 84, 88, 91],
      lead: 'chip',
      pad: null,
      arp: true,
      bass: true,
      drums: 'chip',
      prob: [0.45, 0.22],
    },
  },
  // Zen: koto simləri, taiko, sakit nəfəs kimi fon
  zen: {
    sfxGain: 1.2,
    musicGain: 1.1,
    inst: 'koto',
    scale: [0, 1, 5, 7, 8],
    base: 62,
    place: 'taiko',
    clearStyle: 'sparse',
    sparkle: 'breath',
    boom: 'taiko',
    comboStyle: 'bowl',
    music: {
      bpm: 56,
      chords: [
        { root: 45, pad: [57, 64] },
        { root: 41, pad: [53, 60] },
        { root: 43, pad: [55, 62] },
        { root: 40, pad: [52, 59] },
      ],
      melody: [69, 71, 72, 76, 77, 81, 83, 84],
      lead: 'koto',
      pad: 'sine',
      drums: 'taiko',
      prob: [0.4, 0.16],
    },
  },
  // Retro sintez: 80-ci illər, mişar dalğası, filtr, nəbz
  synth: {
    sfxGain: 2.5,
    musicGain: 3.2,
    inst: 'saw',
    scale: [0, 3, 5, 7, 10],
    base: 57,
    place: 'kick',
    clearStyle: 'stab',
    sparkle: 'gate',
    boom: 'kick',
    comboStyle: 'echo',
    music: {
      bpm: 104,
      chords: [
        { root: 45, pad: [57, 60, 64, 67] },
        { root: 41, pad: [53, 57, 60, 64] },
        { root: 43, pad: [55, 59, 62, 66] },
        { root: 40, pad: [52, 55, 59, 62] },
      ],
      melody: [69, 72, 74, 76, 79, 81, 84, 86],
      lead: 'saw',
      pad: 'sawtooth',
      arp: true,
      bass: true,
      drums: 'synth',
      prob: [0.35, 0.15],
    },
  },
};
export const PACK_IDS = Object.keys(PACKS);

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.musicVolume = 0.5;
    this._music = null;
    this._lastTick = 0;
    this.packId = 'prism';
    this.pack = PACKS.prism;
  }

  get _sfxLevel() {
    return 0.85 * (this.pack.sfxGain || 1);
  }
  get _musicLevel() {
    return 0.16 * this.musicVolume * 2 * (this.pack.musicGain || 1);
  }

  // Səs paketini dəyiş: oyun səsləri dərhal, fon musiqisi növbəti xanədən yeni üslubda
  setPack(id) {
    const next = PACKS[id] ? id : 'prism';
    if (next === this.packId) return;
    this.packId = next;
    this.pack = PACKS[next];
    if (this.ctx && this.sfx) this.sfx.gain.setTargetAtTime(this.sfxOn ? this._sfxLevel : 0, this.ctx.currentTime, 0.02);
    if (this._music && this.ctx) {
      clearInterval(this._music);
      this._music = null;
      this._startMusic();
    }
  }

  // Paketin qısa nümunəsi (seçim ekranında "Dinlə"): paket 2 saniyəlik keçir, sonra geri qayıdır
  preview(id) {
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.sfxOn) return;
    const P = PACKS[id] || PACKS.prism;
    const home = this._homePack || this.packId;
    this._homePack = home;
    clearTimeout(this._prevT);
    const use = () => {
      this.pack = P;
      this.sfx.gain.setTargetAtTime(this._sfxLevel, this.ctx.currentTime, 0.01);
    };
    use();
    this.place(4);
    setTimeout(() => (use(), this.clear(2, 2)), 260);
    setTimeout(() => (use(), this.combo(4)), 900);
    this._prevT = setTimeout(() => {
      this._homePack = null;
      this.pack = PACKS[this.packId];
      this.sfx.gain.setTargetAtTime(this.sfxOn ? this._sfxLevel : 0, this.ctx.currentTime, 0.05);
    }, 2400);
  }

  // İlk toxunuşda çağırılmalıdır (brauzer siyasəti)
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch {
        return;
      }
      this._build();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.musicOn) this._startMusic();
  }

  _build() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxOn ? this._sfxLevel : 0;
    this.sfx.connect(this.master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    this.musicBus.connect(this.master);

    // Reverb (yaradılmış impuls)
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(1.8, 2.6);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0.22;
    this.reverb.connect(this.reverbWet);
    this.reverbWet.connect(this.master);

    this.sfxVerb = ctx.createGain();
    this.sfxVerb.gain.value = this.sfxOn ? 1 : 0;
    this.sfxVerb.connect(this.reverb);

    // Musiqi üçün gecikmə (echo)
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.42;
    this.delayFb = ctx.createGain();
    this.delayFb.gain.value = 0.32;
    const delayLp = ctx.createBiquadFilter();
    delayLp.type = 'lowpass';
    delayLp.frequency.value = 2400;
    this.delay.connect(delayLp);
    delayLp.connect(this.delayFb);
    this.delayFb.connect(this.delay);
    delayLp.connect(this.musicBus);

    // Küy buferi (bir dəfə yaradılır, təkrar istifadə olunur)
    const len = ctx.sampleRate * 1;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  setSfx(on) {
    this.sfxOn = on;
    if (this.ctx) {
      this.sfx.gain.setTargetAtTime(on ? this._sfxLevel : 0, this.ctx.currentTime, 0.02);
      this.sfxVerb.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
    }
  }

  setMusic(on) {
    this.musicOn = on;
    if (!this.ctx) return;
    if (on) this._startMusic();
    else this._stopMusic();
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  // ─── Əsas qurucular ───
  _tone({ type = 'sine', freq = 440, freqEnd = 0, t = 0, dur = 0.2, attack = 0.005, gain = 0.2, verb = 0, detune = 0, dest = null }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + t;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    if (detune) osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest || this.sfx);
    if (verb > 0) {
      const v = ctx.createGain();
      v.gain.value = verb;
      g.connect(v);
      v.connect(this.sfxVerb);
    }
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ t = 0, dur = 0.2, type = 'bandpass', freq = 1000, freqEnd = 0, q = 1, gain = 0.2, attack = 0.005, verb = 0 }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + t;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    if (verb > 0) {
      const v = ctx.createGain();
      v.gain.value = verb;
      g.connect(v);
      v.connect(this.sfxVerb);
    }
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.02);
  }

  _bell(midi, t, gain = 0.16, dur = 0.7, verb = 0.5) {
    const f = mtof(midi);
    this._tone({ type: 'sine', freq: f, t, dur, attack: 0.004, gain, verb });
    this._tone({ type: 'sine', freq: f * 2.0, t, dur: dur * 0.55, attack: 0.003, gain: gain * 0.35, verb });
    this._tone({ type: 'triangle', freq: f * 3.01, t, dur: dur * 0.25, attack: 0.002, gain: gain * 0.12, verb });
  }

  // Ümumi səs (osilyator + istəyə görə filtr + əks-səda)
  _voice({ type = 'sine', freq = 440, bend = 0, t = 0, dur = 0.3, attack = 0.004, gain = 0.1, verb = 0, filter = null, dest = null, detune = 0 }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + t;
    const osc = ctx.createOscillator();
    osc.type = type;
    if (bend) {
      osc.frequency.setValueAtTime(freq * bend, t0);
      osc.frequency.exponentialRampToValueAtTime(freq, t0 + Math.min(0.08, dur * 0.4));
    } else osc.frequency.setValueAtTime(freq, t0);
    if (detune) osc.detune.value = detune;
    let node = osc;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type || 'lowpass';
      f.Q.value = filter.q || 0.8;
      f.frequency.setValueAtTime(filter.freq, t0);
      if (filter.freqEnd) f.frequency.exponentialRampToValueAtTime(filter.freqEnd, t0 + dur);
      osc.connect(f);
      node = f;
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    node.connect(g);
    g.connect(dest || this.sfx);
    if (verb > 0) {
      const v = ctx.createGain();
      v.gain.value = verb;
      g.connect(v);
      v.connect(dest === this.musicBus ? this.reverb : this.sfxVerb);
    }
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  // Paketin aləti ilə bir not
  _note(midi, t = 0, gain = 0.14, dur = 0.7, verb = 0.5, inst = this.pack.inst, dest = null) {
    const f = mtof(midi);
    switch (inst) {
      case 'glass':
        // şüşə harmonika: yavaş giriş, iki azca fərqli ton (döyünmə), qeyri-harmonik obertonlar
        this._voice({ freq: f, t, dur: dur * 1.6, attack: 0.014, gain: gain * 0.8, verb: verb + 0.35, dest });
        this._voice({ freq: f * 1.0042, t, dur: dur * 1.6, attack: 0.02, gain: gain * 0.55, verb: verb + 0.35, dest });
        this._voice({ freq: f * 2.76, t, dur: dur * 0.45, attack: 0.006, gain: gain * 0.22, verb: verb + 0.3, dest });
        this._voice({ freq: f * 5.4, t, dur: dur * 0.18, gain: gain * 0.08, verb, dest });
        break;
      case 'marimba':
        // taxta lövhə + rezonator borusu: isti, qısa, "tıq" zərbəsi ilə
        this._voice({ freq: f, t, dur: Math.min(0.6, dur * 0.65), attack: 0.003, gain: gain * 1.25, verb: verb * 0.4, dest });
        this._voice({ freq: f, t, dur: Math.min(0.9, dur), attack: 0.03, gain: gain * 0.35, dest });
        this._voice({ freq: f * 4, t, dur: 0.05, attack: 0.002, gain: gain * 0.3, dest });
        this._voice({ freq: f * 9.9, t, dur: 0.018, attack: 0.001, gain: gain * 0.12, dest });
        break;
      case 'chip':
        this._voice({ type: 'square', freq: f, t, dur: Math.min(0.32, dur * 0.4), attack: 0.002, gain: gain * 0.42, filter: { freq: 5200 }, dest });
        this._voice({ type: 'square', freq: f * 2, t: t + 0.04, dur: 0.06, attack: 0.002, gain: gain * 0.18, filter: { freq: 6000 }, dest });
        break;
      case 'koto':
        // koto simi: dırnaq zərbəsi (qısa parlaq keçid) + yumşaq üçbucaq ton, yuxarıdan sürüşən (oshide)
        this._voice({ type: 'triangle', freq: f, bend: 1.06, t, dur: dur * 1.2, attack: 0.003, gain: gain * 1.1, verb: verb + 0.15, dest });
        this._voice({ type: 'sine', freq: f * 3, bend: 1.06, t, dur: dur * 0.3, attack: 0.002, gain: gain * 0.18, verb, dest });
        this._voice({ type: 'square', freq: f, t, dur: 0.05, attack: 0.001, gain: gain * 0.12, filter: { freq: f * 10, freqEnd: f * 3, q: 3 }, dest });
        break;
      case 'saw':
        // 80-ci illər: iki mişar (geniş) + oktava aşağı kvadrat, rezonanslı filtr "bvau" süpürməsi
        this._voice({ type: 'sawtooth', freq: f, t, dur: dur * 0.6, attack: 0.003, gain: gain * 0.42, verb, filter: { freq: 5200, freqEnd: 420, q: 7 }, detune: -12, dest });
        this._voice({ type: 'sawtooth', freq: f, t, dur: dur * 0.6, attack: 0.003, gain: gain * 0.34, verb, filter: { freq: 5200, freqEnd: 420, q: 7 }, detune: 12, dest });
        this._voice({ type: 'square', freq: f / 2, t, dur: dur * 0.45, attack: 0.003, gain: gain * 0.16, filter: { freq: 900, q: 1 }, dest });
        break;
      case 'box':
        // musiqi qutusu: barabanın mexaniki "çıqqıltısı" + bir-birindən azca fərqli iki dilçik (titrəyən səs)
        if (dest !== this.musicBus) this._noise({ type: 'bandpass', freq: 5200, q: 6, t, dur: 0.014, attack: 0.001, gain: gain * 0.7 });
        this._voice({ freq: f, t, dur: dur * 1.3, attack: 0.001, gain: gain * 0.75, verb: verb + 0.2, dest });
        this._voice({ freq: f * 1.0065, t, dur: dur * 1.1, attack: 0.001, gain: gain * 0.4, verb, dest });
        this._voice({ freq: f * 3.98, t, dur: dur * 0.3, attack: 0.001, gain: gain * 0.2, verb, dest });
        this._voice({ freq: f * 7.2, t, dur: dur * 0.1, attack: 0.001, gain: gain * 0.07, dest });
        break;
      case 'fm':
        this._fm(f, t, dur, gain, verb, dest);
        // kosmik əks-səda: eyni not azca sonra, sakit (yalnız oyun səslərində)
        if (this.pack.echo && dest !== this.musicBus) this._fm(f, t + 0.19, dur * 0.8, gain * 0.32, verb + 0.3, dest);
        break;
      case 'pluck':
        this._pluck(f, this.ctx.currentTime + t);
        break;
      default:
        this._bell(midi, t, gain, dur, verb);
    }
  }

  // FM sintez: modulyator daşıyıcının tezliyini titrədir — kosmik "metal" zəng səsi
  _fm(f, t, dur, gain, verb, dest) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + t;
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const mg = ctx.createGain();
    car.frequency.value = f;
    mod.frequency.value = f * 1.4;
    mg.gain.setValueAtTime(f * 2.2, t0);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t0 + dur);
    mod.connect(mg);
    mg.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain * 0.8, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.2);
    car.connect(g);
    g.connect(dest || this.sfx);
    if (verb > 0) {
      const v = ctx.createGain();
      v.gain.value = verb + 0.2;
      g.connect(v);
      v.connect(dest === this.musicBus ? this.reverb : this.sfxVerb);
    }
    car.start(t0);
    mod.start(t0);
    car.stop(t0 + dur * 1.2 + 0.05);
    mod.stop(t0 + dur * 1.2 + 0.05);
  }

  // Paketin gammasında n-ci pillə
  _deg(step, base = this.pack.base) {
    const sc = this.pack.scale;
    const oct = Math.floor(step / sc.length);
    const idx = ((step % sc.length) + sc.length) % sc.length;
    return base + oct * 12 + sc[idx];
  }

  _can() {
    return this.ctx && this.sfxOn && this.ctx.state === 'running';
  }

  // ─── Oyun səsləri ───
  click() {
    if (!this._can()) return;
    this._tone({ type: 'sine', freq: 880, freqEnd: 1320, dur: 0.05, gain: 0.08 });
  }

  pick() {
    if (!this._can()) return;
    const inst = this.pack.inst;
    if (inst === 'bell') {
      this._tone({ type: 'sine', freq: 480, freqEnd: 820, dur: 0.09, gain: 0.16 });
      this._tone({ type: 'triangle', freq: 1640, dur: 0.05, gain: 0.025, t: 0.01 });
    } else if (inst === 'chip') {
      this._tone({ type: 'square', freq: 520, freqEnd: 1040, dur: 0.06, gain: 0.05 });
    } else {
      this._note(this._deg(5), 0, 0.07, 0.25, 0.1);
    }
  }

  tick() {
    if (!this._can()) return;
    const now = this.ctx.currentTime;
    if (now - this._lastTick < 0.045) return;
    this._lastTick = now;
    this._tone({ type: 'sine', freq: 1500 + Math.random() * 120, dur: 0.025, gain: 0.025 });
  }

  place(size = 4) {
    if (!this._can()) return;
    const v = 1 + (Math.random() - 0.5) * 0.08;
    const low = 200 - Math.min(size, 9) * 8;
    switch (this.pack.place) {
      case 'tink':
        // şüşələrin toqquşması: yalnız yüksək, qeyri-harmonik "cing"
        this._tone({ type: 'sine', freq: 2637 * v, dur: 0.16, gain: 0.22, verb: 0.5 });
        this._tone({ type: 'sine', freq: 2637 * 1.51 * v, dur: 0.09, gain: 0.12, verb: 0.5 });
        this._tone({ type: 'sine', freq: 2637 * 2.73 * v, dur: 0.05, gain: 0.07, verb: 0.4 });
        this._tone({ type: 'sine', freq: 330 * v, freqEnd: 220, dur: 0.06, gain: 0.12 });
        this._noise({ type: 'highpass', freq: 6000, dur: 0.02, gain: 0.08 });
        break;
      case 'wood':
        // taxta blok: boş, səsli "tok"
        this._tone({ type: 'sine', freq: 540 * v, freqEnd: 470 * v, dur: 0.07, gain: 0.3 });
        this._tone({ type: 'sine', freq: 1260 * v, dur: 0.03, gain: 0.08 });
        this._noise({ type: 'bandpass', freq: 1100, q: 9, dur: 0.05, gain: 0.32 });
        break;
      case 'blip':
        // 8-bit "bip-bop": iki pilləli kvadrat not
        this._tone({ type: 'square', freq: 392 * v, dur: 0.045, gain: 0.042 });
        this._tone({ type: 'square', freq: 196 * v, t: 0.045, dur: 0.06, gain: 0.05 });
        this._tone({ type: 'triangle', freq: 98 * v, t: 0.045, dur: 0.08, gain: 0.11 });
        break;
      case 'taiko':
        // taiko + bambuk "kon"
        this._tone({ type: 'sine', freq: 110 * v, freqEnd: 52, dur: 0.28, gain: 0.26 });
        this._noise({ type: 'lowpass', freq: 600, freqEnd: 200, dur: 0.12, gain: 0.1 });
        this._noise({ type: 'bandpass', freq: 820 * v, q: 12, dur: 0.06, gain: 0.15 });
        break;
      case 'tick':
        // saat mexanizmi: "tik-tak" iki çıqqıltı
        this._noise({ type: 'bandpass', freq: 4400 * v, q: 5, dur: 0.022, attack: 0.001, gain: 0.9 });
        this._noise({ type: 'bandpass', freq: 3000 * v, q: 5, t: 0.075, dur: 0.022, attack: 0.001, gain: 0.7 });
        this._tone({ type: 'sine', freq: 1900 * v, dur: 0.04, gain: 0.12 });
        this._tone({ type: 'sine', freq: 260 * v, freqEnd: 180, dur: 0.05, gain: 0.16 });
        break;
      case 'warp':
        // kosmik "blup": yuxarı sürüşən ton + FM parıltı
        this._tone({ type: 'sine', freq: 85 * v, freqEnd: 240 * v, dur: 0.14, gain: 0.32 });
        this._fm(1320 * v, 0.02, 0.12, 0.05, 0.4);
        break;
      case 'kick':
        // 808 baraban + qapalı "çık"
        this._tone({ type: 'sine', freq: 170 * v, freqEnd: 42, dur: 0.2, gain: 0.15 });
        this._tone({ type: 'square', freq: 900 * v, freqEnd: 300, dur: 0.02, gain: 0.015 });
        this._noise({ type: 'highpass', freq: 7000, t: 0.02, dur: 0.04, gain: 0.022 });
        break;
      default:
        this._tone({ type: 'triangle', freq: low * v, freqEnd: low * 0.5 * v, dur: 0.13, gain: 0.42 });
        this._tone({ type: 'sine', freq: 340 * v, freqEnd: 260 * v, dur: 0.07, gain: 0.12 });
        this._noise({ type: 'bandpass', freq: 2600, q: 1.2, dur: 0.035, gain: 0.12 });
    }
  }

  invalid() {
    if (!this._can()) return;
    this._tone({ type: 'sine', freq: 320, freqEnd: 170, dur: 0.16, gain: 0.12 });
  }

  clear(lines, combo) {
    if (!this._can()) return;
    const P = this.pack;
    const base = P.base + Math.min(combo, 10) * 2; // seriyaya görə tonu qaldır
    const n = 2 + Math.min(lines, 5);
    const g = 0.13 + lines * 0.012;
    const D = (k) => this._deg(k, base);
    switch (P.clearStyle) {
      case 'chord': // kristal: bütün notlar bir anda "çalınır" (geniş akkord)
        for (let i = 0; i < n; i++) this._note(D(i * 2 - 1), i * 0.022, g * 0.8, 1.3, 0.8);
        break;
      case 'waltz': // musiqi qutusu: üçlük qruplar (vals)
        for (let i = 0; i < n + 1; i++) this._note(D(i), Math.floor(i / 3) * 0.27 + (i % 3) * 0.09, g * (i % 3 === 0 ? 1.1 : 0.75), 1.0, 0.6);
        break;
      case 'tumble': // marimba: hər not iki zərbə (tremolo)
        for (let i = 0; i < n; i++) {
          const m = D(i * 2 - 2);
          this._note(m, i * 0.075, g, 0.5, 0.3);
          this._note(m, i * 0.075 + 0.036, g * 0.55, 0.4, 0.3);
        }
        break;
      case 'arp': // arkada: sürətli arpecio
        for (let i = 0; i < n + 3; i++) this._note(D(i), i * 0.034, g * 0.85, 0.2, 0.1);
        break;
      case 'sparse': // zen: seyrək, sakit notlar
        for (let i = 0; i < Math.min(n, 4); i++) this._note(D(i * 2 - 1), i * 0.13, g * 1.05, 1.6, 0.8);
        break;
      case 'sweep': // kosmos: yuxarı sürüşmə + FM zənglər
        this._tone({ type: 'sine', freq: mtof(base - 12), freqEnd: mtof(base + 12), dur: 0.32, gain: 0.07, verb: 0.7 });
        for (let i = 0; i < n; i++) this._note(D(i * 2 - 2), 0.08 + i * 0.06, g * 0.9, 1.0, 0.8);
        break;
      case 'stab': {
        // retro: akkord "zərbələri" (iki dəfə, ikincisi oktava yuxarı)
        const ch = [0, 2, 4].map((k) => D(k));
        ch.forEach((m) => this._note(m, 0, g, 0.5, 0.35));
        ch.forEach((m) => this._note(m + 12, 0.13, g * 0.8, 0.45, 0.45));
        if (lines >= 3) ch.forEach((m) => this._note(m + 7, 0.26, g * 0.55, 0.6, 0.5));
        break;
      }
      default:
        for (let i = 0; i < n; i++) this._note(D(i * 2 - 2), i * 0.055, g, 0.8, 0.6);
    }
    this._sparkle(P.sparkle, lines);
    if (lines >= 2) this._boom(P.boom, lines);
  }

  // Təmizləmənin parıltı qatı (paketə görə)
  _sparkle(kind, lines) {
    const L = Math.min(lines, 5);
    switch (kind) {
      case 'glass':
        for (let i = 0; i < 4 + L * 2; i++) this._tone({ type: 'sine', freq: 3000 + Math.random() * 4200, t: Math.random() * 0.45, dur: 0.12, gain: 0.018, verb: 0.7 });
        break;
      case 'ratchet': // qutunun yayını qurmaq: kiçik çıqqıltılar
        for (let i = 0; i < 5 + L * 2; i++) this._noise({ type: 'bandpass', freq: 3600, q: 8, t: 0.05 + i * 0.032, dur: 0.01, attack: 0.001, gain: 0.08 });
        break;
      case 'shaker':
        for (let i = 0; i < 3 + L; i++) this._noise({ type: 'bandpass', freq: 5500, q: 1.5, t: i * 0.085, dur: 0.06, attack: 0.01, gain: i % 2 ? 0.04 : 0.065 });
        break;
      case 'chipnoise':
        for (let i = 0; i < 4 + L; i++) this._tone({ type: 'square', freq: 900 + Math.random() * 2400, t: 0.04 + i * 0.03, dur: 0.025, gain: 0.025 });
        break;
      case 'breath': // bambuk fleyta nəfəsi
        this._noise({ type: 'bandpass', freq: 900, freqEnd: 1500, q: 2.5, dur: 0.9, attack: 0.25, gain: 0.05 + L * 0.008, verb: 0.7 });
        break;
      case 'warp':
        this._tone({ type: 'sine', freq: 2400, freqEnd: 240, t: 0.05, dur: 0.45, gain: 0.03, verb: 0.8 });
        this._noise({ type: 'bandpass', freq: 600, freqEnd: 6000, q: 3, dur: 0.6, attack: 0.2, gain: 0.04 + L * 0.008, verb: 0.6 });
        break;
      case 'gate': // qapalı reverb tələsi (80-ci illər)
        this._noise({ type: 'bandpass', freq: 1800, q: 0.8, t: 0.13, dur: 0.16, attack: 0.002, gain: 0.16 + L * 0.02, verb: 0.5 });
        break;
      default:
        this._noise({ type: 'highpass', freq: 3500, freqEnd: 9000, q: 0.7, dur: 0.45, attack: 0.05, gain: 0.06 + L * 0.012, verb: 0.4 });
    }
  }

  // Bir neçə xətt birdən — dərin zərbə (paketə görə)
  _boom(kind, lines) {
    const k = Math.min(lines, 4) * 0.05;
    switch (kind) {
      case null:
      case undefined:
        if (kind === null) this._note(this.pack.base - 24, 0, 0.1 + k * 0.5, 1.6, 0.9);
        else this._tone({ type: 'sine', freq: 120, freqEnd: 48, dur: 0.35, gain: 0.32 + k });
        break;
      case 'clock':
        this._note(this.pack.base - 24, 0.02, 0.13, 1.2, 0.6);
        break;
      case 'log':
        this._tone({ type: 'sine', freq: 170, freqEnd: 120, dur: 0.25, gain: 0.3 + k });
        this._noise({ type: 'bandpass', freq: 480, q: 6, dur: 0.1, gain: 0.2 });
        break;
      case 'chipdrop':
        this._tone({ type: 'square', freq: 320, freqEnd: 60, dur: 0.22, gain: 0.07 + k * 0.3 });
        break;
      case 'taiko':
        this._tone({ type: 'sine', freq: 100, freqEnd: 44, dur: 0.5, gain: 0.34 + k });
        this._noise({ type: 'lowpass', freq: 500, freqEnd: 150, dur: 0.2, gain: 0.12 });
        break;
      case 'deep':
        this._tone({ type: 'sine', freq: 72, freqEnd: 26, dur: 0.95, gain: 0.36 + k });
        break;
      case 'kick':
        this._tone({ type: 'sine', freq: 150, freqEnd: 40, dur: 0.28, gain: 0.34 + k });
        this._noise({ type: 'highpass', freq: 6000, dur: 0.05, gain: 0.04 });
        break;
      default:
        this._tone({ type: 'sine', freq: 120, freqEnd: 48, dur: 0.35, gain: 0.32 + k });
    }
  }

  combo(n) {
    if (!this._can()) return;
    const P = this.pack;
    const base = P.base + 4 + Math.min(n, 12);
    switch (P.comboStyle) {
      case 'gliss': // kristal: sürətli qlissando
        for (let i = 0; i < 6; i++) this._note(this._deg(i + 3), 0.1 + i * 0.03, 0.07, 0.8, 0.7);
        break;
      case 'waltz':
        for (let i = 0; i < 3; i++) this._note(base + [0, 4, 7][i], 0.12 + i * 0.13, i === 0 ? 0.11 : 0.08, 0.7, 0.6);
        break;
      case 'roll': // marimba tremolo, sonra kvinta
        for (let i = 0; i < 6; i++) this._note(i < 4 ? base : base + 7, 0.1 + i * 0.04, i % 2 ? 0.06 : 0.09, 0.35, 0.3);
        break;
      case 'powerup': // arkada: "güc artdı" pillələri
        for (let i = 0; i < 8; i++) this._tone({ type: 'square', freq: mtof(base - 12 + i * 2), t: 0.08 + i * 0.028, dur: 0.04, gain: 0.04 });
        break;
      case 'bowl': // zen: oxuyan kasa (uzun, döyünən)
        this._voice({ freq: mtof(base + 12), t: 0.1, dur: 2.2, attack: 0.02, gain: 0.07, verb: 0.9 });
        this._voice({ freq: mtof(base + 12) * 1.006, t: 0.1, dur: 2.2, attack: 0.03, gain: 0.05, verb: 0.9 });
        this._voice({ freq: mtof(base + 12) * 2.71, t: 0.1, dur: 0.9, attack: 0.01, gain: 0.015, verb: 0.9 });
        break;
      case 'laser': // kosmos: lazer atəşləri
        for (let i = 0; i < 3; i++) this._tone({ type: 'sawtooth', freq: 2600 - i * 300, freqEnd: 260, t: 0.1 + i * 0.09, dur: 0.13, gain: 0.055, verb: 0.5 });
        this._note(base + 7, 0.36, 0.14, 0.6, 0.7);
        break;
      case 'echo': // retro: əks-sədalı arpecio
        [0, 7, 12, 19].forEach((m, i) => {
          this._note(base + m - 12, 0.1 + i * 0.09, 0.08, 0.3, 0.3);
          this._note(base + m - 12, 0.1 + i * 0.09 + 0.18, 0.03, 0.3, 0.4);
        });
        break;
      default:
        for (let i = 0; i < 3; i++) this._note(base + i * 4, 0.12 + i * 0.06, 0.09, 0.5, 0.6);
    }
  }

  perfect() {
    if (!this._can()) return;
    for (let i = 0; i < 8; i++) this._note(this._deg(i - 4), i * 0.07, 0.14, 1.2, 0.8);
    this._noise({ type: 'highpass', freq: 4000, freqEnd: 11000, dur: 1.2, attack: 0.2, gain: 0.08, verb: 0.6 });
    this._tone({ type: 'sine', freq: 90, freqEnd: 40, dur: 0.6, gain: 0.4 });
  }

  record() {
    if (!this._can()) return;
    [-5, 0, 4, 7, 12].forEach((m, i) => this._note(this.pack.base + m, i * 0.09, 0.15, 1.0, 0.7));
    this._note(this.pack.base + 16, 0.5, 0.12, 1.4, 0.9);
  }

  coin() {
    if (!this._can()) return;
    const inst = this.pack.inst;
    if (inst === 'chip') {
      this._tone({ type: 'square', freq: mtof(95), dur: 0.07, gain: 0.05 });
      this._tone({ type: 'square', freq: mtof(100), t: 0.07, dur: 0.2, gain: 0.05 });
      return;
    }
    if (inst === 'bell') {
      this._bell(95, 0, 0.08, 0.25, 0.3);
      this._bell(100, 0.07, 0.08, 0.4, 0.3);
      return;
    }
    // qalan paketlər: öz aləti ilə iki yüksək not
    const top = this.pack.base + 12 + (this.pack.base < 70 ? 12 : 0);
    this._note(top + 7, 0, 0.075, 0.3, 0.3);
    this._note(top + 12, 0.07, 0.075, 0.45, 0.35);
  }

  reward() {
    if (!this._can()) return;
    [0, 4, 7, 12, 16].forEach((m, i) => this._note(this.pack.base + m, i * 0.06, 0.12, 0.9, 0.7));
  }

  bomb() {
    if (!this._can()) return;
    this._noise({ type: 'lowpass', freq: 1800, freqEnd: 90, q: 0.8, dur: 0.75, attack: 0.004, gain: 0.55 });
    this._tone({ type: 'sine', freq: 95, freqEnd: 28, dur: 0.6, gain: 0.6 });
    this._tone({ type: 'triangle', freq: 220, freqEnd: 60, dur: 0.25, gain: 0.2 });
  }

  whoosh() {
    if (!this._can()) return;
    this._noise({ type: 'bandpass', freq: 400, freqEnd: 2600, q: 1.5, dur: 0.35, attack: 0.08, gain: 0.18 });
    this._bell(84, 0.18, 0.06, 0.4, 0.5);
  }

  undo() {
    if (!this._can()) return;
    this._noise({ type: 'bandpass', freq: 2400, freqEnd: 500, q: 1.5, dur: 0.3, attack: 0.05, gain: 0.15 });
    this._tone({ type: 'sine', freq: 700, freqEnd: 420, dur: 0.2, gain: 0.1 });
  }

  gameOver() {
    if (!this._can()) return;
    if (this.pack.inst !== 'bell') {
      [4, 0, -3, -8, -12].forEach((m, i) => this._note(this.pack.base + m, i * 0.16, 0.12, 0.7, 0.6));
      return;
    }
    const seq = [76, 72, 69, 64, 60];
    seq.forEach((m, i) => {
      this._tone({ type: 'triangle', freq: mtof(m), t: i * 0.16, dur: 0.6, gain: 0.12, verb: 0.6 });
      this._tone({ type: 'sine', freq: mtof(m - 12), t: i * 0.16, dur: 0.6, gain: 0.08, verb: 0.4 });
    });
  }

  levelUp() {
    if (!this._can()) return;
    [-12, -5, 0, 4, 7, 12].forEach((m, i) => this._note(this.pack.base + m, i * 0.07, 0.13, 1.1, 0.8));
  }

  // ─── Fon musiqisi (generativ; üslubu səs paketindən gəlir) ───
  _startMusic() {
    if (!this.ctx || this._music) {
      if (this._music && this.ctx) this.musicBus.gain.setTargetAtTime(this._musicLevel, this.ctx.currentTime, 0.8);
      return;
    }
    const ctx = this.ctx;
    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setTargetAtTime(this._musicLevel, ctx.currentTime, 1.2);
    const M = this.pack.music;
    const eighth = 60 / M.bpm / 2;
    const BAR = M.bar || 16;
    const melody = M.melody;
    const state = { next: ctx.currentTime + 0.1, step: 0, mel: 3, rest: 0 };
    const mus = this.musicBus;
    const schedule = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      // arxa planda gecikmə olarsa, buraxılmış notları çalma (səs partlayışı olmasın)
      if (state.next < ctx.currentTime - 0.05) state.next = ctx.currentTime + 0.05;
      while (state.next < ctx.currentTime + 0.5) {
        const t = state.next;
        const rel = t - ctx.currentTime;
        const bar = Math.floor(state.step / BAR) % M.chords.length;
        const inBar = state.step % BAR;
        const ch = M.chords[bar];
        if (inBar === 0) {
          if (M.pad) ch.pad.forEach((m, i) => this._pad(mtof(m), t + i * 0.04, eighth * BAR, M.pad === 'sawtooth' ? 0.022 : 0.05, M.pad));
          if (!M.bass && !M.waltz) this._pad(mtof(ch.root), t, eighth * BAR, 0.09, 'sine');
        }
        if (inBar === 8 && !M.bass && !M.waltz) this._pad(mtof(ch.root + 12), t, eighth * 8, 0.04, 'sine');
        // vals: "um-pa-pa" (bas + iki akkord)
        if (M.waltz && inBar % 4 === 0) {
          const beat = inBar / 4;
          if (beat === 0) this._note(ch.root + 12, rel, 0.05, 0.9, 0.3, M.lead, mus);
          else ch.pad.forEach((m) => this._note(m, rel, 0.018, 0.5, 0.3, M.lead, mus));
        }
        // bas xətti (ritmik paketlər)
        if (M.bass && inBar % 4 === 0) {
          const bm = ch.root + (inBar % 8 === 4 ? 12 : 0);
          if (M.lead === 'chip') this._voice({ type: 'triangle', freq: mtof(bm), t: rel, dur: eighth * 1.8, gain: 0.12, dest: mus });
          else if (M.lead === 'saw') this._voice({ type: 'sawtooth', freq: mtof(bm), t: rel, dur: eighth * 1.8, gain: 0.07, filter: { freq: 500, q: 2 }, dest: mus });
          else this._voice({ type: 'sine', freq: mtof(bm), t: rel, dur: eighth * 1.6, gain: 0.13, dest: mus });
        }
        // akkord arpecio (səkkizlik notlar)
        if (M.arp && inBar % 2 === 1) {
          const notes = ch.pad;
          const m = notes[((state.step - 1) / 2) % notes.length | 0] + 12;
          this._note(m, rel, 0.035, eighth * 2.2, 0.2, M.lead, mus);
        }
        // zərb alətləri
        if (M.drums) this._drum(M.drums, inBar, rel);
        // melodiya
        if (state.rest > 0) state.rest--;
        else if (Math.random() < (inBar % 4 === 0 ? M.prob[0] : M.prob[1])) {
          state.mel = Math.max(0, Math.min(melody.length - 1, state.mel + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
          if (M.lead === 'pluck') this._pluck(mtof(melody[state.mel]), t);
          else this._note(melody[state.mel], rel, 0.06, 0.9, 0.5, M.lead, mus);
          if (Math.random() < 0.3) state.rest = 2;
        }
        state.next += eighth;
        state.step++;
      }
    };
    schedule();
    this._music = setInterval(schedule, 150);
  }

  // Yüngül zərb: şeyker (marimba), çip baraban (arkada), sintez nəbzi (retro)
  _drum(kind, inBar, t) {
    const mus = this.musicBus;
    const ctx = this.ctx;
    const hat = (gain, freq = 8000, dur = 0.04) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = freq;
      const g = ctx.createGain();
      const t0 = ctx.currentTime + t;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(mus);
      src.start(t0, Math.random() * 0.5);
      src.stop(t0 + dur + 0.02);
    };
    if (kind === 'shaker') {
      hat(inBar % 2 ? 0.025 : 0.04, 6000, 0.05);
      if (inBar === 0 || inBar === 10) this._voice({ type: 'sine', freq: 90, t, dur: 0.18, gain: 0.12, dest: mus });
    } else if (kind === 'chip') {
      if (inBar % 2 === 1) hat(0.03, 9000, 0.03);
      if (inBar % 8 === 0) this._voice({ type: 'square', freq: 110, t, dur: 0.07, gain: 0.05, filter: { freq: 900 }, dest: mus });
      if (inBar % 8 === 4) hat(0.06, 2000, 0.09);
    } else if (kind === 'taiko') {
      if (inBar === 0 || inBar === 6) this._voice({ type: 'sine', freq: inBar ? 70 : 58, bend: 1.6, t, dur: 0.45, gain: inBar ? 0.08 : 0.12, dest: mus });
      if (inBar === 12) hat(0.03, 900, 0.08);
    } else if (kind === 'synth') {
      if (inBar % 4 === 0) {
        const t0 = ctx.currentTime + t;
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(140, t0);
        o.frequency.exponentialRampToValueAtTime(42, t0 + 0.16);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
        o.connect(g);
        g.connect(mus);
        o.start(t0);
        o.stop(t0 + 0.25);
      }
      if (inBar % 4 === 2) hat(0.035, 8000, 0.05);
      if (inBar % 8 === 4) hat(0.05, 1500, 0.12);
    }
  }

  _stopMusic() {
    if (this._music) {
      clearInterval(this._music);
      this._music = null;
    }
    if (this.ctx) {
      this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    }
  }

  _pad(freq, t0, dur, gain = 0.05, type = 'triangle') {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1100;
    f.Q.value = 0.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(1.6, dur * 0.3));
    g.gain.setValueAtTime(gain, t0 + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 1.2);
    f.connect(g);
    g.connect(this.musicBus);
    const send = ctx.createGain();
    send.gain.value = 0.5;
    g.connect(send);
    send.connect(this.reverb);
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(f);
      o.start(t0);
      o.stop(t0 + dur + 1.3);
    }
  }

  _pluck(freq, t0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = freq * 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(this.musicBus);
    g.connect(this.delay);
    const send = ctx.createGain();
    send.gain.value = 0.6;
    g.connect(send);
    send.connect(this.reverb);
    o.start(t0);
    o2.start(t0);
    o.stop(t0 + 1);
    o2.stop(t0 + 1);
  }
}

export const audio = new AudioEngine();
