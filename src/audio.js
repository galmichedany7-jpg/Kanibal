// Sons générés par code (aucun fichier audio) : ambiance, pas, craquements, gouttes,
// avec un écho qui change selon l'endroit (pièce, grand hall, cave, grange, dehors).
const ENVS = {
  outside: { len: 0.35, decay: 4, wet: 0.05, damp: 2500 },
  room:    { len: 0.7,  decay: 3, wet: 0.22, damp: 3500 },
  hall:    { len: 1.6,  decay: 2.4, wet: 0.38, damp: 3000 },
  cellar:  { len: 1.9,  decay: 2.2, wet: 0.5, damp: 1800 },
  barn:    { len: 1.1,  decay: 2.6, wet: 0.3, damp: 2200 },
};

// ------------------------------------------------------------------ synthèse hors-ligne des pas
// Chaque sol a 6 variantes calculées au démarrage, jouées ensuite avec un léger changement de hauteur.
const rnd = (a, b) => a + Math.random() * (b - a);
function lowpass(x, fc, sr) {
  const k = 1 - Math.exp(-2 * Math.PI * fc / sr);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += (x[i] - y) * k; x[i] = y; }
  return x;
}
function band(n, lo, hi, sr) {          // bruit filtré passe-bande (différence de deux passe-bas)
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = Math.random() * 2 - 1;
  const a = lowpass(Float32Array.from(w), hi, sr), b = lowpass(Float32Array.from(w), lo, sr);
  for (let i = 0; i < n; i++) a[i] -= b[i];
  return a;
}
// impact résonant : quelques sinusoïdes amorties + un claquement de bruit
function knock(out, t0, sr, modes, amp, click = 0.4) {
  const s0 = Math.floor(t0 * sr);
  for (const [f, tau, a] of modes) {
    const ff = f * rnd(0.9, 1.1), n = Math.min(out.length - s0, Math.floor(tau * 6 * sr)), ph = Math.random() * 6.28;
    for (let i = 0; i < n; i++) out[s0 + i] += amp * a * Math.exp(-i / (tau * sr)) * Math.sin(ph + 2 * Math.PI * ff * i / sr);
  }
  const n = Math.min(out.length - s0, Math.floor(0.012 * sr));
  const c = band(n, 1500, 9000, sr);
  for (let i = 0; i < n; i++) out[s0 + i] += amp * click * c[i] * 3 * Math.exp(-i / (0.0025 * sr));
}
// enveloppe de bruit filtré (frottement, froissement)
function swish(out, t0, sr, lo, hi, attack, decay, amp, jitter = 0) {
  const s0 = Math.floor(t0 * sr), n = Math.min(out.length - s0, Math.floor((attack + decay * 4) * sr));
  const b = band(n, lo, hi, sr);
  let j = 1, jt = 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
    if (jitter && i % 64 === 0) jt = 1 - jitter + Math.random() * jitter * 2;
    j += (jt - j) * 0.02;
    out[s0 + i] += amp * env * b[i] * 3 * j;
  }
}
// grains : craquements de cailloux, brindilles
function grains(out, t0, sr, count, span, peak, lo, hi, amp) {
  for (let k = 0; k < count; k++) {
    const u = Math.random();
    const t = t0 + span * (u < 0.5 ? Math.pow(u * 2, 1.6) * peak : peak + (1 - peak) * Math.pow((u - 0.5) * 2, 0.7));
    const s0 = Math.floor(t * sr), len = Math.floor(rnd(0.0008, 0.005) * sr);
    if (s0 + len >= out.length) continue;
    const g = band(len, lo * rnd(0.7, 1.3), hi, sr), a = amp * Math.pow(Math.random(), 2.2);
    for (let i = 0; i < len; i++) out[s0 + i] += a * g[i] * 4 * Math.exp(-i / (len * 0.3));
  }
}
function thud(out, t0, sr, cut, decay, amp) {
  const s0 = Math.floor(t0 * sr), n = Math.min(out.length - s0, Math.floor(decay * 5 * sr));
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = Math.random() * 2 - 1;
  lowpass(w, cut, sr); lowpass(w, cut, sr);
  for (let i = 0; i < n; i++) out[s0 + i] += amp * w[i] * 12 * Math.min(1, i / (0.002 * sr)) * Math.exp(-i / (decay * sr));
}

const STEP_SYNTH = {
  // talon puis pointe de chaussure sur dalle : un « toc » sec, un peu de frottement
  stone(o, sr) {
    const heel = [[rnd(140, 200), 0.025, 0.5], [rnd(380, 520), 0.014, 0.4], [rnd(900, 1200), 0.006, 0.3], [rnd(1900, 2600), 0.003, 0.18], [rnd(3500, 4500), 0.0018, 0.1]];
    knock(o, 0.005, sr, heel, 0.55, 0.5);
    thud(o, 0.005, sr, 180, 0.02, 0.35);
    swish(o, 0.02, sr, 1800, 6000, 0.015, 0.03, 0.05);
    const toe = heel.map(([f, t, a]) => [f * 1.15, t * 0.8, a]);
    knock(o, rnd(0.075, 0.1), sr, toe, 0.3, 0.45);
    swish(o, 0.1, sr, 2000, 7000, 0.02, 0.04, 0.04);
    grains(o, 0.01, sr, 6, 0.12, 0.2, 3000, 9000, 0.06);
  },
  // gravier : écrasement des cailloux, en deux temps (talon, pointe)
  gravel(o, sr) {
    thud(o, 0.004, sr, 260, 0.05, 0.22);
    grains(o, 0.004, sr, 160, 0.16, 0.18, 1200, 8000, 0.32);
    swish(o, 0.004, sr, 700, 3500, 0.02, 0.05, 0.08, 0.6);
    grains(o, rnd(0.11, 0.14), sr, 110, 0.13, 0.25, 1500, 9000, 0.24);
    swish(o, 0.12, sr, 900, 4000, 0.015, 0.04, 0.06, 0.6);
  },
  // herbe humide : froissement doux, quelques brindilles, sol mou
  grass(o, sr) {
    thud(o, 0.006, sr, 140, 0.035, 0.28);
    swish(o, 0.0, sr, 1800, 7000, 0.045, 0.07, 0.11, 0.7);
    swish(o, 0.09, sr, 2500, 8000, 0.03, 0.06, 0.07, 0.7);
    grains(o, 0.01, sr, 18, 0.2, 0.3, 2500, 9000, 0.09);
    grains(o, 0.02, sr, 3, 0.15, 0.4, 800, 3000, 0.12);   // une brindille qui casse
  },
};

// ------------------------------------------------------------------ vrais enregistrements (facultatifs)
// Déposer des fichiers dans src/assets/sons/pas/<sol>/ : ils remplacent les pas synthétisés de ce sol.
// Un long enregistrement de marche est découpé automatiquement en pas séparés.
const FOLDERS = { bois: 'wood', tapis: 'carpet', carrelage: 'tile', pierre: 'stone', gravier: 'gravel', herbe: 'grass', foin: 'hay' };
const STEP_FILES = import.meta.glob('./assets/sons/pas/*/*.{mp3,ogg,wav,MP3,OGG,WAV}', { eager: true, query: '?url', import: 'default' });

function loadArrayBuffer(url) {         // XHR : marche aussi en file:// dans l'application
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest();
    x.open('GET', url); x.responseType = 'arraybuffer';
    x.onload = () => (x.status === 200 || x.status === 0) && x.response ? ok(x.response) : ko(new Error(url));
    x.onerror = () => ko(new Error(url));
    x.send();
  });
}

// Réglages de découpage par sol (l'herbe est un froissement long et doux : pas plus longs, fondus lents)
const SPLIT = {
  default: { gap: 0.22, maxLen: 0.5, minLen: 0.06, thr: 0.25, fadeIn: 0.003, fadeOut: 0.05 },
  grass: { gap: 0.42, maxLen: 0.8, minLen: 0.34, thr: 0.4, fadeIn: 0.015, fadeOut: 0.18 },
  carpet: { gap: 0.3, maxLen: 0.6, minLen: 0.15, thr: 0.3, fadeIn: 0.008, fadeOut: 0.1 },
};
// Volume de chaque sol enregistré (1 = normal)
const REC_VOL = { gravel: 0.42, grass: 0.8, stone: 0.85, wood: 0.85, tile: 0.8, carpet: 0.9 };

// Coupe un enregistrement en pas : on repère chaque attaque (montée brusque du volume)
function splitSteps(ctx, buf, o = SPLIT.default) {
  const sr = buf.sampleRate, n = buf.length;
  const mono = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
  const hop = Math.floor(sr * 0.005), frames = Math.floor(n / hop), env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let e = 0; for (let i = f * hop; i < (f + 1) * hop; i++) e += mono[i] * mono[i]; env[f] = Math.sqrt(e / hop); }
  const sorted = Float32Array.from(env).sort();
  const floor = sorted[Math.floor(frames * 0.2)] || 0, peak = sorted[Math.floor(frames * 0.995)] || 0;
  const thr = Math.max(floor * 3, floor + (peak - floor) * o.thr);
  const onsets = [];
  const minGap = Math.floor(o.gap / 0.005);
  for (let f = 2; f < frames; f++) {
    if (env[f] > thr && env[f - 2] <= thr && (!onsets.length || f - onsets[onsets.length - 1] > minGap)) onsets.push(f);
  }
  const cut = (a, b) => {
    const len = b - a;
    if (len < sr * o.minLen) return null;
    const out = ctx.createBuffer(1, len, sr), d = out.getChannelData(0);
    let pk = 0;
    for (let i = 0; i < len; i++) { d[i] = mono[a + i]; pk = Math.max(pk, Math.abs(d[i])); }
    const fin = Math.floor(sr * o.fadeIn), fout = Math.min(Math.floor(sr * o.fadeOut), len >> 1);
    for (let i = 0; i < len; i++) {
      let g = 0.9 / (pk || 1);
      if (i < fin) g *= i / fin;
      if (i > len - fout) g *= (len - i) / fout;
      d[i] *= g;
    }
    return out;
  };
  if (n < sr * 0.9 || onsets.length < 2) {         // déjà un pas seul
    let a = 0; while (a < n && Math.abs(mono[a]) < (peak || 0.01) * 0.05) a++;
    return [cut(Math.max(0, a - Math.floor(sr * 0.005)), Math.min(n, a + Math.floor(sr * Math.max(0.6, o.maxLen))))].filter(Boolean);
  }
  const res = [];
  for (let k = 0; k < onsets.length && res.length < 24; k++) {
    const a = Math.max(0, onsets[k] * hop - Math.floor(sr * 0.008));
    const b = Math.min(n, (k + 1 < onsets.length ? onsets[k + 1] * hop - Math.floor(sr * 0.01) : n), a + Math.floor(sr * o.maxLen));
    const seg = cut(a, b);
    if (seg) res.push(seg);
  }
  return res;
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.dripTimer = 2;
    this.creakTimer = 8;
    this.env = 'outside';
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = this.ctx = new AudioContext();
    this.master = new GainNode(ctx, { gain: 0.9 * (this.volume ?? 0.8) / 0.8 });
    const comp = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 4 });
    this.master.connect(comp).connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      w[i] = Math.random() * 2 - 1;
      last = (last + 0.02 * w[i]) / 1.02;
      b[i] = last * 3.5;
    }
    // un écho par type de lieu, on passe de l'un à l'autre en fondu
    this.send = new GainNode(ctx, { gain: 1 });
    this.verbs = {};
    for (const [name, e] of Object.entries(ENVS)) {
      const conv = new ConvolverNode(ctx, { buffer: this.impulse(e.len, e.decay) });
      const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: e.damp });
      const g = new GainNode(ctx, { gain: name === this.env ? e.wet : 0 });
      this.send.connect(conv).connect(lp).connect(g).connect(this.master);
      this.verbs[name] = g;
    }
    this.steps = {};
    for (const [name, fn] of Object.entries(STEP_SYNTH)) {
      this.steps[name] = [];
      for (let v = 0; v < 6; v++) {
        const sr = ctx.sampleRate, buf = ctx.createBuffer(1, Math.floor(sr * 0.45), sr);
        const d = buf.getChannelData(0);
        fn(d, sr);
        let peak = 0;
        for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
        for (let i = 0; i < d.length; i++) d[i] *= 0.9 / (peak || 1);
        this.steps[name].push(buf);
      }
    }
    this.ambience();
    this.loadRecordings();
  }

  async loadRecordings() {
    this.recorded = {};
    const jobs = Object.entries(STEP_FILES).map(async ([path, url]) => {
      const folder = path.split('/').slice(-2, -1)[0].toLowerCase();
      const surface = FOLDERS[folder];
      if (!surface) return;
      try {
        const buf = await this.ctx.decodeAudioData(await loadArrayBuffer(url));
        const steps = splitSteps(this.ctx, buf, SPLIT[surface] || SPLIT.default);
        (this.recorded[surface] ||= []).push(...steps);
      } catch (e) { console.warn('Son de pas illisible :', path, e); }
    });
    await Promise.all(jobs);
    const summary = Object.entries(this.recorded).map(([k, v]) => `${k} ${v.length}`).join(', ');
    if (summary) console.info('Pas enregistrés chargés :', summary);
  }

  // Joue une variante pré-calculée (jamais deux fois la même d'affilée)
  playStep(name, loud, landing, pos = null) {
    const ctx = this.ctx, list = this.recorded?.[name]?.length ? this.recorded[name] : this.steps[name];
    let k = Math.floor(Math.random() * list.length);
    if (k === this.lastStep) k = (k + 1) % list.length;
    this.lastStep = k;
    const s = ctx.createBufferSource();
    s.buffer = list[k];
    s.playbackRate.value = rnd(0.9, 1.08) * (landing ? 0.85 : 1);
    const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2500 + loud * 9000 });   // accroupi = plus feutré
    const vol = this.recorded?.[name]?.length ? (REC_VOL[name] ?? 0.8) : ({ stone: 0.95, gravel: 1.0, grass: 0.6 }[name] ?? 1);
    const g = new GainNode(ctx, { gain: vol * (0.25 + loud * 0.55) * (landing ? 1.5 : 1) });
    s.connect(lp).connect(g);
    this.out(g, pos);
    s.start();
  }

  impulse(seconds, decay) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 80 ? i / 80 : 1);
    }
    return buf;
  }

  setEnv(env) {
    if (!this.ctx || env === this.env || !ENVS[env]) return;
    this.env = env;
    const t = this.ctx.currentTime;
    for (const [name, g] of Object.entries(this.verbs)) g.gain.setTargetAtTime(name === env ? ENVS[name].wet : 0, t, 0.25);
    const outside = env === 'outside';
    this.windGain?.gain.setTargetAtTime(outside ? 0.028 : 0.008, t, 0.8);
    this.roomTone?.gain.setTargetAtTime(outside ? 0.12 : 0.32, t, 0.8);
  }

  // réglages (settings.js) : volume général et ambiance
  setVolumes(master, ambience) {
    this.volume = master; this.ambienceVol = ambience;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(0.9 * master / 0.8, t, 0.05);
    if (this.ambBus) this.ambBus.gain.setTargetAtTime(ambience, t, 0.05);
  }

  // Respiration lourde juste derrière soi
  breath(pos = null, vol = 0.5, n = 3) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g, pos);
    for (let k = 0; k < n; k++) {
      this.burst(t + k * 1.3, 'bandpass', 700, 1.2, 0.5, 0.45, 0.5, g);          // inspiration
      this.burst(t + k * 1.3 + 0.6, 'bandpass', 420, 1.0, 0.65, 0.12, 0.7, g);   // expiration
    }
  }

  // Trois coups secs dans le mur
  knock(pos = null, vol = 0.8, n = 3) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g, pos);
    for (let k = 0; k < n; k++) { this.thump(t + k * 0.32, 160, 70, 0.9, 0.09, g); this.grains(t + k * 0.32, 3, 0.03, 1500, 3500, 0.2, g); }
  }

  // Rire d'enfant déformé (une suite de petits « ha » qui descendent)
  laugh(pos = null, vol = 0.4) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime, g = new GainNode(ctx, { gain: vol });
    this.out(g, pos);
    for (let k = 0; k < 6; k++) {
      const t = t0 + k * 0.17, o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 620 - k * 45 });
      const f = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1300, Q: 3 }), e = new GainNode(ctx, { gain: 0 });
      o.connect(f).connect(e).connect(g);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.35, t + 0.03); e.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      o.frequency.exponentialRampToValueAtTime(380 - k * 30, t + 0.13);
      o.start(t); o.stop(t + 0.15);
    }
  }

  // Bourdon de poursuite (l'exorciste vous a vu) : level 0..1, appelé à chaque image
  chase(level) {
    if (!this.ctx) return;
    if (!this.chaseNode) {
      const ctx = this.ctx, g = new GainNode(ctx, { gain: 0 });
      const o1 = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 55 }), o2 = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 58.3 });
      const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 380 });
      const n = this.src(this.white, true), bp = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 3200, Q: 2 }), ng = new GainNode(ctx, { gain: 0.08 });
      o1.connect(lp); o2.connect(lp); lp.connect(g); n.connect(bp).connect(ng).connect(g);
      g.connect(this.master);
      o1.start(); o2.start(); n.start();
      this.chaseNode = { g, lp };
    }
    const t = this.ctx.currentTime;
    this.chaseNode.g.gain.setTargetAtTime(level * 0.22, t, level > 0.5 ? 0.15 : 1.2);
    this.chaseNode.lp.frequency.setTargetAtTime(250 + level * 600, t, 0.3);
  }

  // sortie d'un son : direct + écho
  // carry : bruits qui portent loin (vitre, volet) — distance (m) jusqu'où le son garde presque toute sa force
  out(node, pos = null, carry = 0) {
    let n = node;
    if (pos) {
      const p = this.panner(pos);
      if (carry) { p.refDistance = carry; p.rolloffFactor = 0.9; p.maxDistance = 150; }
      n = n.connect(p);
    }
    n.connect(this.master);
    n.connect(this.send);
  }

  src(buf, loop = false) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf; s.loop = loop;
    if (!loop) s.playbackRate.value = 0.8 + Math.random() * 0.4;
    return s;
  }

  panner(p) {
    return new PannerNode(this.ctx, {
      panningModel: 'HRTF', distanceModel: 'inverse',
      refDistance: 1.2, maxDistance: 40, rolloffFactor: 1.4,
      positionX: p.x, positionY: p.y, positionZ: p.z,
    });
  }

  env_(gain, t, peak, attack, decay) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  // Un petit éclat de bruit filtré
  burst(t, type, freq, q, peak, attack, decay, dest) {
    const ctx = this.ctx;
    const s = this.src(this.white);
    const f = new BiquadFilterNode(ctx, { type, frequency: freq, Q: q });
    const g = new GainNode(ctx);
    this.env_(g, t, peak, attack, decay);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + attack + decay + 0.05);
  }

  thump(t, f0, f1, peak, decay, dest) {
    const ctx = this.ctx;
    const o = new OscillatorNode(ctx, { frequency: f0 });
    o.frequency.exponentialRampToValueAtTime(f1, t + decay);
    const g = new GainNode(ctx);
    this.env_(g, t, peak, 0.004, decay);
    o.connect(g).connect(dest);
    o.start(t); o.stop(t + decay + 0.05);
  }

  // Grains (gravier, herbe, foin) : plein de micro-éclats
  grains(t, n, span, fLo, fHi, peak, dest) {
    for (let k = 0; k < n; k++) {
      const tt = t + Math.random() * span;
      this.burst(tt, 'bandpass', fLo + Math.random() * (fHi - fLo), 2.5, peak * (0.3 + Math.random() * 0.7), 0.001, 0.008 + Math.random() * 0.02, dest);
    }
  }

  // pos : pas d'un autre joueur (multijoueur), joué en 3D depuis sa position
  footstep(surface, loud, landing = false, pos = null) {
    if (!this.ctx) return;
    if (this.recorded?.[surface]?.length || this.steps[surface]) {
      this.playStep(surface, loud, landing, pos);
      if (landing) this.thump(this.ctx.currentTime, 70, 40, 0.4 * loud, 0.12, this.master);
      return;
    }
    const ctx = this.ctx, t = ctx.currentTime + 0.005;
    const bus = new GainNode(ctx, { gain: loud });
    this.out(bus, pos);
    const toe = t + 0.05 + Math.random() * 0.03;
    const v = 0.8 + Math.random() * 0.4;
    switch (surface) {
      case 'wood':
        this.thump(t, 105 * v, 60, 0.5, 0.11, bus);
        this.burst(t, 'bandpass', 320 * v, 1.2, 0.45, 0.003, 0.08, bus);
        this.burst(toe, 'bandpass', 900 * v, 1.5, 0.16, 0.002, 0.04, bus);
        if (Math.random() < 0.14) this.creak(pos, 0.35 * loud + 0.1);
        break;
      case 'carpet':
        this.thump(t, 80 * v, 50, 0.25, 0.1, bus);
        this.burst(t, 'lowpass', 280, 0.7, 0.28, 0.01, 0.12, bus);
        this.burst(toe, 'lowpass', 400, 0.7, 0.1, 0.01, 0.08, bus);
        break;
      case 'tile':
        this.burst(t, 'bandpass', 3400 * v, 3, 0.5, 0.001, 0.035, bus);
        this.burst(t, 'bandpass', 700 * v, 2, 0.18, 0.002, 0.05, bus);
        this.burst(toe, 'bandpass', 4200 * v, 4, 0.22, 0.001, 0.025, bus);
        break;
      case 'stone':
        this.burst(t, 'bandpass', 1700 * v, 1.6, 0.42, 0.002, 0.05, bus);
        this.thump(t, 150 * v, 90, 0.18, 0.06, bus);
        this.grains(t, 4, 0.08, 3500, 6000, 0.12, bus);
        this.burst(toe, 'bandpass', 2400 * v, 2, 0.15, 0.002, 0.03, bus);
        break;
      case 'gravel':
        this.burst(t, 'lowpass', 450, 0.8, 0.3, 0.01, 0.12, bus);
        this.grains(t, 22, 0.2, 2000, 6500, 0.35, bus);
        break;
      case 'hay':
        this.burst(t, 'bandpass', 2600, 0.8, 0.22, 0.015, 0.14, bus);
        this.grains(t, 12, 0.18, 2500, 7000, 0.18, bus);
        this.thump(t, 70, 45, 0.12, 0.08, bus);
        break;
      case 'grass':
        this.burst(t, 'bandpass', 1800 * v, 0.6, 0.18, 0.02, 0.16, bus);
        this.grains(t, 6, 0.15, 3000, 6000, 0.08, bus);
        this.thump(t, 65, 40, 0.16, 0.08, bus);
        break;
      default:
        this.thump(t, 90, 50, 0.3, 0.1, bus);
        this.burst(t, 'lowpass', 600, 0.7, 0.25, 0.006, 0.1, bus);
    }
  }

  // Craquement de bois (positionné si `pos` est donné)
  creak(pos, vol = 0.4) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, dur = 0.25 + Math.random() * 0.7;
    const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 60 + Math.random() * 90 });
    o.frequency.linearRampToValueAtTime(45 + Math.random() * 70, t + dur);
    const lfo = new OscillatorNode(ctx, { frequency: 18 + Math.random() * 25 });
    const lfoG = new GainNode(ctx, { gain: 12 });
    lfo.connect(lfoG).connect(o.frequency);
    const bp = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 600 + Math.random() * 1000, Q: 8 });
    const g = new GainNode(ctx);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol * 0.16, t + 0.06);
    g.gain.setValueAtTime(vol * 0.16, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(bp).connect(g);
    this.out(g, pos);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }

  drip(pos) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = new OscillatorNode(ctx, { frequency: 1500 + Math.random() * 600 });
    o.frequency.exponentialRampToValueAtTime(420, t + 0.06);
    const g = new GainNode(ctx);
    this.env_(g, t, 0.45, 0.002, 0.07);
    o.connect(g);
    this.out(g, pos);
    o.start(t); o.stop(t + 0.12);
  }

  // sons des menus (le premier clic démarre aussi l'ambiance du hub)
  uiClick() {
    if (!this.ctx) this.start();
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: 0.55 });
    g.connect(this.master);
    this.burst(t, 'bandpass', 1800, 2, 0.5, 0.001, 0.03, g);
    this.burst(t + 0.05, 'lowpass', 400, 1, 0.5, 0.002, 0.06, g);
  }
  uiHover() {
    if (!this.ctx || (this._hov && this.ctx.currentTime - this._hov < 0.05)) return;
    const t = this._hov = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: 0.18 });
    g.connect(this.master);
    this.burst(t, 'highpass', 4000, 1, 0.3, 0.001, 0.012, g);
  }
  click(vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = new GainNode(this.ctx, { gain: vol });
    this.out(g);
    this.burst(t, 'highpass', 2500, 0.7, 0.4, 0.001, 0.025, g);
    this.burst(t + 0.04, 'highpass', 3000, 0.7, 0.2, 0.001, 0.02, g);
  }

  // ---------------------------------------------------------------- sons de la partie
  // Chair mouillée qu'on manipule (ramasser, déposer dans la baignoire)
  squelch(pos = null, vol = 0.6) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g, pos);
    for (let k = 0; k < 5; k++) {
      const tt = t + k * 0.05 + Math.random() * 0.04;
      this.burst(tt, 'bandpass', 280 + Math.random() * 500, 3, 0.5, 0.004, 0.06 + Math.random() * 0.08, g);
    }
    this.thump(t, 140, 50, 0.5, 0.18, g);
  }

  // Le cadavre gémit : voix grave, qui se tord (entendu de loin si `vol` est grand)
  groan(pos = null, vol = 0.7, dur = 2.2) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 70 + Math.random() * 20 });
    o.frequency.linearRampToValueAtTime(48 + Math.random() * 10, t + dur);
    const vib = new OscillatorNode(ctx, { frequency: 5 + Math.random() * 3 }), vibG = new GainNode(ctx, { gain: 4 });
    vib.connect(vibG).connect(o.frequency);
    const f1 = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 420, Q: 4 });
    f1.frequency.linearRampToValueAtTime(260, t + dur);
    const g = new GainNode(ctx);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol * 0.5, t + 0.4);
    g.gain.linearRampToValueAtTime(vol * 0.35, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f1).connect(g);
    this.out(g, pos);
    o.start(t); vib.start(t); o.stop(t + dur + 0.1); vib.stop(t + dur + 0.1);
  }

  // Murmures dans les murs : souffle filtré, haché comme des syllabes
  whisper(pos = null, vol = 0.35) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g, pos);
    const n = 6 + Math.floor(Math.random() * 8);
    for (let k = 0; k < n; k++) {
      const tt = t + k * (0.09 + Math.random() * 0.12);
      this.burst(tt, 'bandpass', 1800 + Math.random() * 2600, 6, 0.25 + Math.random() * 0.3, 0.02, 0.06 + Math.random() * 0.1, g);
    }
  }

  // Fouiller : froissements et bois qui cogne
  rummage(pos = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: 0.5 });
    this.out(g, pos);
    this.grains(t, 14, 0.5, 2000, 6000, 0.25, g);
    this.thump(t + Math.random() * 0.3, 180, 90, 0.35, 0.08, g);
  }

  // Vieille horloge de parquet : coups de cloche graves et longs (paliers du rituel)
  clockStrike(n = 3, vol = 0.6) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    for (let k = 0; k < n; k++) {
      const t = t0 + k * 1.7;
      const g = new GainNode(ctx, { gain: vol });
      this.out(g);
      // partiels inharmoniques d'une cloche (fondamentale grave, tierce mineure, quinte…)
      for (const [r, a, d] of [[1, 0.5, 4.5], [2.0, 0.3, 3], [2.4, 0.22, 2.2], [3.0, 0.14, 1.6], [4.2, 0.1, 1.1], [5.4, 0.06, 0.7]]) {
        const o = new OscillatorNode(ctx, { type: 'sine', frequency: 196 * r * (1 + (Math.random() - 0.5) * 0.004) });
        const og = new GainNode(ctx);
        this.env_(og, t, a, 0.004, d);
        o.connect(og).connect(g);
        o.start(t); o.stop(t + d + 0.2);
      }
      this.thump(t, 400, 120, 0.25, 0.05, g);   // le marteau
    }
  }

  // Tic-tac sec (horloge proche)
  tick(vol = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g);
    this.burst(t, 'bandpass', 2600 + Math.random() * 400, 8, 0.6, 0.001, 0.03, g);
  }

  // Sacrifice : os qui craque, chair déchirée, cri étouffé
  sacrifice(pos = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, g = new GainNode(ctx, { gain: 0.9 });
    this.out(g, pos);
    for (let k = 0; k < 9; k++) this.burst(t + k * 0.07 + Math.random() * 0.05, 'bandpass', 300 + Math.random() * 900, 2.5, 0.6, 0.003, 0.08 + Math.random() * 0.1, g);
    for (let k = 0; k < 3; k++) this.burst(t + 0.25 + k * 0.12, 'highpass', 2500, 1, 0.7, 0.001, 0.03, g);   // craquements
    this.thump(t + 0.2, 90, 35, 0.9, 0.35, g);
    const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 420 });
    o.frequency.exponentialRampToValueAtTime(180, t + 1.4);
    const f = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1100, Q: 3 });
    const sg = new GainNode(ctx); this.env_(sg, t + 0.15, 0.25, 0.05, 1.2);
    o.connect(f).connect(sg).connect(g); o.start(t + 0.1); o.stop(t + 1.6);
  }

  // Mouches qui bourdonnent autour de la viande la plus proche (boucle unique, déplacée)
  flies(pos, vol) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    if (!this.fly) {
      const out = new GainNode(ctx, { gain: 0 });
      const pan = this.panner(pos || { x: 0, y: 0, z: 0 });
      pan.refDistance = 0.6; pan.rolloffFactor = 2;
      out.connect(pan).connect(this.master);
      for (let k = 0; k < 3; k++) {
        const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 190 + k * 37 });
        const lfo = new OscillatorNode(ctx, { frequency: 0.7 + k * 0.53 }), lg = new GainNode(ctx, { gain: 25 + k * 10 });
        lfo.connect(lg).connect(o.frequency);
        const am = new GainNode(ctx, { gain: 0.5 }), al = new OscillatorNode(ctx, { frequency: 0.31 + k * 0.4 }), alg = new GainNode(ctx, { gain: 0.5 });
        al.connect(alg).connect(am.gain);
        const bp = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 900, Q: 1.2 });
        o.connect(bp).connect(am).connect(out);
        o.start(); lfo.start(); al.start();
      }
      this.fly = { out, pan };
    }
    if (pos) { this.fly.pan.positionX.setTargetAtTime(pos.x, t, 0.1); this.fly.pan.positionY.setTargetAtTime(pos.y, t, 0.1); this.fly.pan.positionZ.setTargetAtTime(pos.z, t, 0.1); }
    this.fly.out.gain.setTargetAtTime(pos ? vol * 0.06 : 0, t, 0.3);
  }

  // Battement de cœur sourd (le cadavre, près de la baignoire)
  heartbeat(pos = null, vol = 0.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g, pos);
    this.thump(t, 70, 38, 0.9, 0.16, g);
    this.thump(t + 0.24, 62, 34, 0.6, 0.2, g);
  }

  // Plouf dans l'eau noire
  splash(pos = null, vol = 0.8) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g, pos);
    this.burst(t, 'lowpass', 1400, 0.7, 0.9, 0.01, 0.6, g);
    this.grains(t + 0.1, 20, 0.9, 1500, 5000, 0.2, g);
    this.thump(t, 120, 40, 0.6, 0.25, g);
  }

  // Note pure (pierres qui chantent) : i = degré de la gamme
  tone(i = 0, pos = null, vol = 0.4, dur = 0.8) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const f = 220 * Math.pow(2, [0, 3, 5, 7, 10, 12, 15, 17, 19][i % 9] / 12);
    const g = new GainNode(ctx); this.env_(g, t, vol, 0.02, dur);
    this.out(g, pos);
    for (const [r, a] of [[1, 1], [2, 0.3], [3.01, 0.12]]) {
      const o = new OscillatorNode(ctx, { type: 'sine', frequency: f * r }), og = new GainNode(ctx, { gain: a });
      o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.1);
    }
  }

  // Crissement strident (échec, frayeur)
  screech(pos = null, vol = 0.7) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, g = new GainNode(ctx); this.env_(g, t, vol, 0.01, 1.2);
    this.out(g, pos);
    for (const f of [1180, 1251, 1663]) {
      const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: f }); o.frequency.linearRampToValueAtTime(f * 0.7, t + 1.2);
      const bp = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: f, Q: 6 });
      o.connect(bp).connect(g); o.start(t); o.stop(t + 1.3);
    }
  }

  // Accord de cordes dissonant (apparition)
  stinger(vol = 0.6) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, g = new GainNode(ctx); this.env_(g, t, vol, 0.005, 2.2);
    this.out(g);
    for (const f of [146.8, 155.6, 207.7, 311.1, 329.6]) {
      const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: f });
      const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2400 });
      o.connect(lp).connect(g); o.start(t); o.stop(t + 2.4);
    }
    this.thump(t, 90, 30, 1, 0.5, g);
  }

  // Porte qui claque au loin
  slam(pos = null, vol = 0.9, carry = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g, pos, carry);
    this.thump(t, 110, 45, 1, 0.3, g);
    this.burst(t, 'bandpass', 600, 1.5, 0.6, 0.002, 0.12, g);
    this.creak?.(pos, 0.3);
  }

  // Effort : souffle court et froissement de tissu (saut, escalade)
  effort(vol = 0.4) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g);
    this.burst(t, 'bandpass', 900, 1.2, 0.5, 0.05, 0.16, g);
    this.burst(t + 0.02, 'bandpass', 420, 2, 0.4, 0.04, 0.14, g);
    this.burst(t + 0.1, 'highpass', 2600, 0.7, 0.16, 0.05, 0.18, g);
  }

  // Vitre brisée : choc, fêlure, éclats qui tintent puis retombent
  shatter(pos = null, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol * 1.5 });
    this.out(g, pos, 10);   // s'entend dans tout le manoir et loin dehors
    // le choc, puis la vitre qui se fend
    this.thump(t, 210, 70, 0.8, 0.09, g);
    this.burst(t, 'highpass', 1800, 0.7, 1, 0.001, 0.07, g);
    this.burst(t + 0.012, 'bandpass', 4200, 0.8, 0.9, 0.001, 0.32, g);
    this.burst(t + 0.05, 'highpass', 6500, 0.7, 0.5, 0.002, 0.45, g);
    // gros éclats qui tintent, chacun à sa hauteur (partiels non harmoniques du verre)
    const ting = (tt, f, peak, dur) => {
      for (const [m, a] of [[1, 1], [2.32, 0.55], [4.25, 0.25]]) {
        if (f * m > 14000) continue;
        const o = new OscillatorNode(this.ctx, { frequency: f * m }), e = new GainNode(this.ctx);
        this.env_(e, tt, peak * a, 0.001, dur / Math.sqrt(m)); o.connect(e).connect(g); o.start(tt); o.stop(tt + dur + 0.1);
      }
    };
    for (let k = 0; k < 9; k++) ting(t + Math.random() * 0.09, 1700 + Math.random() * 3600, 0.13, 0.1 + Math.random() * 0.28);
    // la pluie d'éclats au sol, en deux vagues qui s'éteignent
    for (const [at, n, span, p] of [[0.24, 14, 0.3, 0.12], [0.55, 11, 0.7, 0.06]]) {
      this.grains(t + at, n * 2, span, 3000, 9500, p * 2.2, g);
      for (let k = 0; k < n; k++) { const u = Math.random(); ting(t + at + u * span, 2400 + Math.random() * 5200, p * (1 - u * 0.6), 0.05 + Math.random() * 0.13); }
    }
  }

  // Corbeau qui s'envole : un cri rauque et des battements d'ailes
  caw(pos, n = 2) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime, g = new GainNode(ctx, { gain: 0.5 });
    this.out(g, pos, 6);
    for (let k = 0; k < n; k++) {
      const t = t0 + k * (0.34 + Math.random() * 0.1), f = 430 + Math.random() * 90;
      const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: f }), bp = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1250, Q: 2.2 }), e = new GainNode(ctx);
      o.frequency.linearRampToValueAtTime(f * 0.72, t + 0.26);
      this.env_(e, t, 0.5, 0.03, 0.24); o.connect(bp).connect(e).connect(g); o.start(t); o.stop(t + 0.32);
      this.burst(t, 'bandpass', 1500, 1.5, 0.35, 0.03, 0.2, g);
    }
    for (let k = 0; k < 9; k++) this.burst(t0 + k * 0.085, 'bandpass', 500 + Math.random() * 300, 0.8, 0.3 * (1 - k / 11), 0.015, 0.05, g);
  }

  // Rat : trottinement et petit cri
  rat(pos) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, g = new GainNode(ctx, { gain: 0.5 });
    this.out(g, pos);
    for (let k = 0; k < 14; k++) this.burst(t + k * 0.055 + Math.random() * 0.02, 'bandpass', 2400 + Math.random() * 1400, 3, 0.16, 0.001, 0.014, g);
    for (let k = 0; k < 2; k++) { const o = new OscillatorNode(ctx, { frequency: 3400 }), e = new GainNode(ctx), tt = t + 0.1 + k * 0.13; o.frequency.linearRampToValueAtTime(4300, tt + 0.07); this.env_(e, tt, 0.07, 0.01, 0.07); o.connect(e).connect(g); o.start(tt); o.stop(tt + 0.12); }
  }

  // Pas lourds (quelqu'un marche derrière)
  stomp(pos = null, vol = 0.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = new GainNode(this.ctx, { gain: vol });
    this.out(g, pos);
    this.thump(t, 95, 50, 0.8, 0.12, g);
    this.grains(t, 4, 0.05, 800, 2000, 0.15, g);
  }

  // Boîte à musique : petite mélodie fausse qui ralentit
  musicbox(pos, dur = 20) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime, g = new GainNode(ctx, { gain: 0.5 });
    this.out(g, pos);
    const mel = [12, 15, 19, 17, 15, 12, 10, 12, 15, 14, 10, 7];
    let t = t0, k = 0, step = 0.32;
    while (t < t0 + dur) {
      const f = 523 * Math.pow(2, (mel[k % mel.length] - 12 + (Math.random() < 0.1 ? 0.5 : 0)) / 12);
      const o = new OscillatorNode(ctx, { type: 'triangle', frequency: f }), og = new GainNode(ctx);
      this.env_(og, t, 0.25, 0.003, 0.5); o.connect(og).connect(g); o.start(t); o.stop(t + 0.6);
      t += step; step *= 1.004; k++;
    }
  }

  // Petit signal (objet utile trouvé)
  chime() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const [f, d] of [[660, 0], [990, 0.09]]) {
      const o = new OscillatorNode(ctx, { type: 'triangle', frequency: f });
      const g = new GainNode(ctx);
      this.env_(g, t + d, 0.12, 0.005, 0.5);
      o.connect(g); this.out(g);
      o.start(t + d); o.stop(t + d + 0.6);
    }
  }

  // Bourdonnement de la maison + vent
  ambience() {
    const ctx = this.ctx;
    this.ambBus = new GainNode(ctx, { gain: this.ambienceVol ?? 1 });
    this.ambBus.connect(this.master);
    const rumble = this.src(this.brown, true);
    const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 150 });
    this.roomTone = new GainNode(ctx, { gain: 0.12 });
    rumble.connect(lp).connect(this.roomTone).connect(this.ambBus);
    rumble.start();

    const wind = this.src(this.white, true);
    const bp = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 420, Q: 0.7 });
    this.windGain = new GainNode(ctx, { gain: 0.028 });
    const gust = new GainNode(ctx, { gain: 0.6 });
    const lfo = new OscillatorNode(ctx, { frequency: 0.05 });
    const lfoAmt = new GainNode(ctx, { gain: 260 });
    lfo.connect(lfoAmt).connect(bp.frequency);
    const lfo2 = new OscillatorNode(ctx, { frequency: 0.09 });
    const lfo2Amt = new GainNode(ctx, { gain: 0.4 });
    lfo2.connect(lfo2Amt).connect(gust.gain);
    wind.connect(bp).connect(gust).connect(this.windGain).connect(this.ambBus);
    wind.start(); lfo.start(); lfo2.start();

    for (const [f, g] of [[41, 0.03], [61.7, 0.016]]) {
      const o = new OscillatorNode(ctx, { frequency: f });
      const og = new GainNode(ctx, { gain: g });
      o.connect(og).connect(this.ambBus);
      o.start();
    }
  }

  update(dt, camera, dripPos, env) {
    if (!this.ctx) return;
    this.setEnv(env);
    const L = this.ctx.listener, p = camera.position;
    const f = camera.getWorldDirection(this._dir || (this._dir = p.clone()));
    if (L.positionX) {
      L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
      L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else {
      L.setPosition(p.x, p.y, p.z);
      L.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
    if (dripPos && dripPos.distanceTo(p) < 30) {
      this.dripTimer -= dt;
      if (this.dripTimer <= 0) { this.dripTimer = 1.1 + Math.random() * 2.2; this.drip(dripPos); }
    }
    if (env !== 'outside') {
      this.creakTimer -= dt;
      if (this.creakTimer <= 0) {
        this.creakTimer = 7 + Math.random() * 14;
        const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 7;
        this.creak({ x: p.x + Math.cos(a) * r, y: p.y + (Math.random() - 0.3) * 3, z: p.z + Math.sin(a) * r }, 0.7);
      }
    }
  }
}
