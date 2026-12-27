// Chat vocal de proximité : jauge de la voix à gauche de l'écran (micro).
// Chuchoter = jauge basse, on vous entend à 3 m ; crier = jauge rouge, on vous entend de très loin.
// player.voice = { level 0..1, range en mètres } : servira à l'exorciste et au réseau.
import * as R from './rules.js';
import { icon } from './hudkit.js';
import { settings } from './settings.js';

export function createVoiceMeter(player) {
  const V = R.VOICE;
  const el = document.createElement('div');
  el.id = 'voice';
  el.innerHTML = `<span class="mi">${icon('mic')}${icon('mute')}</span><div class="bar"><div class="lvl"></div>${[V.whisper, V.talk, V.shout].map((x) => `<i style="left:${x * 100}%"></i>`).join('')}</div><p><b></b><small></small></p>`;
  document.getElementById('hud').appendChild(el);
  const lvl = el.querySelector('.lvl'), label = el.querySelector('b'), range = el.querySelector('small');

  let stream = null;
  let analyser = null, buf = null, state = 'off', muted = false, mute = false, smooth = 0, peak = 0, peakHold = 0;
  player.voice = { level: 0, range: 0 };

  async function start() {
    if (state !== 'off') return;
    state = 'asking';
    try {
      // « all » : l'anti-écho retire tout le son de l'ordinateur, y compris nos voix rejouées en 3D (navigateur ancien : simple « oui »)
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: 'all', noiseSuppression: true, autoGainControl: false } });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
      buf = new Float32Array(analyser.fftSize);
      src.connect(analyser);   // pas de sortie : on ne s'entend pas soi-même
      state = 'on';
    } catch { state = 'denied'; }
  }

  function read() {
    if (!analyser) return 0;
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    lastDb = 20 * Math.log10(Math.sqrt(sum / buf.length) + 1e-9);
    // sensibilité (Paramètres → Micro) : de −11 dB à +9 dB (v0.9 : +3 dB pour tout le monde, la voix passait trop peu)
    const db = lastDb + (settings.get().micSens - 0.55) * 20;
    return Math.max(0, Math.min(1, (db - V.minDb) / (V.maxDb - V.minDb)));
  }
  // bruit de fond (ventilateur, clavier…) : suit vite les baisses, lentement les hausses
  let floorDb = -60, lastDb = -100, loudFor = 0;
  // anti-écho : la voix des autres, sortie de nos enceintes, ne doit pas repartir dans notre micro (rules.js → ECHO)
  let playDb = -100, playT = 0, keepT = 0, over = 0, echo = false;

  return {
    start,
    get echo() { return echo; },   // on n'entend sans doute que nos enceintes : rien n'est envoyé
    get stream() { return stream; },   // le flux du micro (chat de proximité : réseau, écho de test)
    // niveau brut (0..1) pour le test du micro dans les Paramètres
    level: () => (state === 'on' ? read() : 0),
    get state() { return state; },
    toggle() { mute = !mute; return mute; },
    // la bouche sacrifiée : muet pour toute la partie
    setMuted(m) { muted = m; },
    // ptt : touche « parler » enfoncée (mode appuyer pour parler)
    // outDb : force des voix qui sortent de nos enceintes en ce moment (proximity.js)
    update(dt, ptt = false, outDb = -100) {
      const pttMode = settings.get().micMode === 'ptt';
      let raw = state === 'on' && !muted && !mute && (!pttMode || ptt) ? read() : 0;
      if (state === 'on') {
        floorDb = lastDb < floorDb ? floorDb + (lastDb - floorDb) * Math.min(1, dt * 4) : floorDb + dt * 0.8;
        // porte de bruit : il faut dépasser le bruit de fond, et assez longtemps (un clic de souris ne compte pas)
        const above = lastDb > floorDb + V.gate;
        loudFor = above ? loudFor + dt : 0;
        if (!above || loudFor < V.hold) raw = 0;
        const E = R.ECHO;
        if (outDb > E.floor && outDb >= playDb) { playDb = outDb; playT = E.hold; } else if ((playT -= dt) <= 0) playDb = outDb;
        over = lastDb > playDb - E.margin ? over + dt : 0;
        if (over > 0.06) keepT = E.keep; else keepT -= dt;
        echo = settings.get().micOut !== 'headset' && playDb > E.floor && keepT <= 0;
        if (echo) { raw = 0; loudFor = 0; }
      }
      smooth += (raw - smooth) * Math.min(1, dt * (raw > smooth ? 12 : 6));
      if (smooth > peak) { peak = smooth; peakHold = 0.6; } else if ((peakHold -= dt) <= 0) peak = Math.max(smooth, peak - dt * 0.8);
      const l = smooth;
      let name = '', r = 0, cls = '';
      if (l < V.silence) { name = 'Silence'; r = 0; }
      else if (l < V.whisper) { name = 'Chuchote'; r = V.range.whisper; cls = 'w'; }
      else if (l < V.talk) { name = 'Parle'; r = V.range.talk; cls = 't'; }
      else if (l < V.shout) { name = 'Fort'; r = V.range.loud; cls = 'l'; }
      else { name = 'Crie'; r = V.range.shout; cls = 's'; }
      player.voice.level = l; player.voice.range = r;
      lvl.style.width = `${l * 100}%`;
      el.className = cls;
      if (muted) { label.textContent = 'Muet'; range.textContent = 'bouche sacrifiée'; el.className = 'mute'; }
      else if (mute) { label.textContent = 'Micro coupé'; range.textContent = 'V pour réactiver'; el.className = 'mute'; }
      else if (state === 'denied') { label.textContent = 'Pas de micro'; range.textContent = 'accès refusé'; el.className = 'mute'; }
      else if (state !== 'on') { label.textContent = 'Micro…'; range.textContent = ''; }
      else if (pttMode && !ptt) { label.textContent = 'Silence'; range.textContent = 'B pour parler'; }
      else { label.textContent = name; range.textContent = r ? `entendu à ${r} m` : ''; }
    },
  };
}
