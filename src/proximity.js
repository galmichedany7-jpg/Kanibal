// Chat de proximité (v0.9) : chaque voix est jouée en 3D (HRTF) depuis la tête de celui qui parle.
//  · Portée : celle de SA voix (rules.js → VOICE.range : chuchoter 3 m, parler 12 m, fort 25 m, crier 50 m).
//    Au-delà, on ne l'entend plus ; en approchant de la limite, elle s'éteint doucement.
//  · Derrière un mur (pas de ligne de vue) : étouffée (passe-bas) et plus faible (rules.js → PROXIMITY).
//  · Bouche scellée ou sacrifiée : muet. Volume des voix : Paramètres → Micro.
// Prêt pour le réseau : addPeer(id, stream, info) / removePeer(id), update(dt, écoute) à chaque image.
//   info = { name, pos() → tête (Vector3), range() → portée de sa voix (m), level() → 0..1, muted() → bool }
// Sans réseau : testEcho() fait parler votre propre micro depuis un point devant vous (mode dieu).
import * as THREE from 'three';
import * as R from './rules.js';
import { icon, esc } from './hudkit.js';
import { settings } from './settings.js';

export function createProximityChat({ sound, nav = null }) {
  const P = R.PROXIMITY;
  const peers = new Map();
  const tmp = new THREE.Vector3();
  const buf = new Float32Array(512);
  // qui parle : petite liste à droite de l'écran
  const el = document.createElement('div');
  el.id = 'talkers';
  document.getElementById('hud').appendChild(el);

  function addPeer(id, stream, info) {
    const ctx = sound.ctx;
    if (!ctx || !stream) return null;
    removePeer(id);
    // Chrome ne joue un flux WebRTC dans Web Audio que s'il est aussi branché sur un élément <audio> (muet)
    const tag = new Audio(); tag.muted = true; tag.srcObject = stream; tag.play?.().catch(() => {});
    const src = ctx.createMediaStreamSource(stream);
    const delay = new DelayNode(ctx, { delayTime: info.delay || 0, maxDelayTime: 1 });
    const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 18000, Q: 0.5 });
    const gain = new GainNode(ctx, { gain: 0 });
    const panner = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'linear', refDistance: 1, maxDistance: 1000, rolloffFactor: 0 });
    src.connect(delay).connect(lp).connect(gain).connect(panner).connect(sound.master);
    const meter = ctx.createAnalyser(); meter.fftSize = 512; gain.connect(meter);   // force de sa voix dans nos enceintes (anti-écho)
    const p = { meter, id, info, tag, src, delay, lp, gain, panner, vol: 0, occl: 0, losT: 0, heard: false };
    peers.set(id, p);
    return p;
  }
  function removePeer(id) {
    const p = peers.get(id); if (!p) return;
    try { p.src.disconnect(); p.panner.disconnect(); } catch { /* déjà débranché */ }
    p.tag.srcObject = null;
    p.marker?.parent?.remove(p.marker);
    peers.delete(id);
  }

  // listener : { pos (pieds) } — la tête est à +1,6 m
  function update(dt, listener) {
    if (!sound.ctx) return;
    const S = settings.get();
    const head = tmp.set(listener.pos.x, listener.pos.y + 1.6, listener.pos.z);
    const talking = [];
    for (const p of peers.values()) {
      const at = p.info.pos();
      const d = at.distanceTo(head);
      const range = p.info.muted?.() ? 0 : p.info.range?.() ?? P.defaultRange;
      // portée : pleine voix jusqu'à 60 % de la portée, puis elle s'éteint jusqu'à la limite
      let target = range > 0 ? 1 - THREE.MathUtils.smoothstep(d, range * 0.6, range) : 0;
      target *= Math.min(1, P.ref / Math.max(P.ref, d)) ** 0.5;   // un peu plus faible de loin, même dans la portée
      // mur entre nous : vérifié 5 fois par seconde
      if ((p.losT -= dt) <= 0) { p.losT = 0.2; p.blocked = nav ? !nav.los(head, at) : false; }
      p.occl += ((p.blocked ? 1 : 0) - p.occl) * Math.min(1, dt * 6);
      target *= 1 - p.occl * (1 - P.wallGain);
      target *= (S.voiceVol ?? 1) * P.gain;
      p.vol += (target - p.vol) * Math.min(1, dt * 10);
      const t = sound.ctx.currentTime;
      p.gain.gain.setTargetAtTime(p.vol, t, 0.03);
      p.lp.frequency.setTargetAtTime(p.occl > 0.5 ? P.wallCut : 18000, t, 0.05);
      p.panner.positionX.setTargetAtTime(at.x, t, 0.03); p.panner.positionY.setTargetAtTime(at.y, t, 0.03); p.panner.positionZ.setTargetAtTime(at.z, t, 0.03);
      if (p.vol > 0.03 && (p.info.level?.() ?? 0) > R.VOICE.silence) talking.push(`${p.info.name}${p.occl > 0.5 ? ' (derrière un mur)' : ''} · ${Math.round(d)} m`);
    }
    el.hidden = !talking.length;
    el.innerHTML = talking.map((n) => `<div>${icon('mic')}${esc(n)}</div>`).join('');
  }

  // ---------------------------------------------------------------- test sans réseau : l'écho
  // Votre micro est rejoué (avec un petit retard) depuis un point fixe : marchez autour, éloignez-vous,
  // passez derrière un mur pour entendre la portée et l'étouffement.
  let echo = null;
  function testEcho({ stream, at, scene, player }) {
    if (echo) { removePeer('echo'); echo = null; return false; }
    if (!stream) return null;
    const pos = at.clone();
    const p = addPeer('echo', stream, { name: 'Écho (votre voix)', pos: () => pos, range: () => player.voice?.range || 0, level: () => player.voice?.level || 0, delay: P.echoDelay });
    if (!p) return null;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: 0x80c0ff }));
    m.position.copy(pos); scene.add(m); p.marker = m;
    echo = p;
    return true;
  }

  return {
    addPeer, removePeer, update, testEcho,
    get peers() { return peers; },
    // voix des autres qui sortent de nos enceintes, en dB (voice.js s'en sert pour ne pas la renvoyer)
    outDb() {
      let sum = 0;
      for (const p of peers.values()) { if (p.vol < 0.005 || p.id === 'echo') continue; p.meter.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; sum += s / buf.length; }
      return 10 * Math.log10(sum + 1e-10);
    },
    get echoOn() { return !!echo; },
    dispose() { for (const id of [...peers.keys()]) removePeer(id); el.remove(); },
  };
}
