// Personnages jouables : modèles avec squelette (fichiers src/assets/personnages/<nom>.glb, faits par outils/rig.py).
// Aucune animation dans les fichiers : tout est calculé ici, os par os.
//   c.set({ mode, crouch, pitch, torch, carry, limp })   état du corps (voir MODES)
//   c.play('swing' | 'hit' | 'point')                     geste court par-dessus l'état
//   c.update(t, dt, vitesse)                              à chaque image ; dt = 0 : prend la pose d'un coup
// Les angles sont donnés dans le repère du personnage (il regarde vers +z, sa gauche est +x, le haut est +y) :
//   rotation x négative = un membre pendant part vers l'avant ; x positive = la tête et le dos se penchent en avant.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGltf, ps2ify } from './models.js';

const FILES = import.meta.glob('./assets/personnages/*.glb', { eager: true, query: '?url', import: 'default' });

// rot : quarts de tour pour que le personnage regarde vers +z ; height : taille en jeu (m)
// arm : bras ramenés le long du corps ; twist : paumes tournées vers le corps (le modèle de la secte a les paumes en avant)
export const CHARACTERS = {
  exorciste: { file: 'exorciste', name: "L'exorciste", height: 1.84, rot: 0, arm: 0.1, twist: 0 },
  secte: { file: 'secte', name: 'Membre de la secte', height: 1.76, rot: 0, arm: 0.16, twist: 0.75 },
};
export const MODES = ['stand', 'down', 'caged', 'carried', 'stunned', 'bless', 'feed', 'aim', 'jump', 'climb', 'vault'];

const WALK = { cycle: 1.45, thigh: 0.42, knee: 0.85, arm: 0.34, elbow: 0.3, bob: 0.028, lean: 0.03 };
const RUN = { cycle: 2.5, thigh: 0.78, knee: 1.35, arm: 0.75, elbow: 1.25, bob: 0.06, lean: 0.26 };
const mix = (a, b, k) => a + (b - a) * k;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const hash = (n) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };

// Poses fixes : os → [x, y, z] ; body : [hauteur, avance, bascule du corps entier]. Mélangées en douceur.
const POSES = {
  // à terre : il rampe sur le ventre, appuyé sur les avant-bras
  down: { body: [0.17, -0.95, 1.5], spine: [-0.2], chest: [-0.28], neck: [-0.35], head: [-0.3], upperarmL: [-1.9, 0, 0.1], upperarmR: [-2.35, 0, -0.1], forearmL: [-0.9], forearmR: [-0.25], thighL: [0.05], thighR: [-0.5, 0, -0.25], shinR: [0.9] },
  // en cage : à genoux, dos rond, mains aux barreaux
  caged: { body: [-0.44, 0.1, 0], spine: [0.28], chest: [0.2], neck: [0.2], head: [0.18], thighL: [-0.12], thighR: [-0.05], shinL: [1.62], shinR: [1.58], footL: [0.9], footR: [0.9], upperarmL: [-0.75, 0, 0.05], upperarmR: [-0.6, 0, -0.05], forearmL: [-1.0], forearmR: [-1.15], hemFL: [0.9], hemFR: [0.9], hemBL: [1.2], hemBR: [1.2] },
  // sur l'épaule de l'exorciste (racine = l'épaule, le corps pend de part et d'autre)
  carried: { body: [0, -0.95, 1.5], spine: [0.5], chest: [0.45], neck: [0.3], head: [0.3], thighL: [-0.85], thighR: [-0.7], shinL: [0.25], shinR: [0.4], upperarmL: [-1.3, 0, 0.1], upperarmR: [-1.1, 0, -0.1], forearmL: [-0.3], forearmR: [-0.2], skirtFL: [-0.8], skirtFR: [-0.75], skirtBL: [-0.75], skirtBR: [-0.75] },
  // sonné : plié en deux, mains au visage
  stunned: { spine: [0.35], chest: [0.3], neck: [0.25], head: [0.2], upperarmL: [-1.1, 0, -0.25], upperarmR: [-1.0, 0, 0.25], forearmL: [-1.7], forearmR: [-1.75], thighL: [-0.25], thighR: [-0.12], shinL: [0.4], shinR: [0.3], body: [-0.04, 0, 0] },
  // bénédiction : bras levés au-dessus de la baignoire
  bless: { chest: [-0.12], neck: [0.1], head: [0.18], upperarmL: [-1.75, 0, 0.35], upperarmR: [-2.0, 0, -0.25], forearmL: [-0.45], forearmR: [-0.4] },
  // offrande : penché, les deux mains tendues
  feed: { body: [-0.1, 0, 0], spine: [0.4], chest: [0.25], neck: [0.1], head: [0.1], upperarmL: [-1.05, 0, -0.12], upperarmR: [-1.05, 0, 0.12], forearmL: [-0.45], forearmR: [-0.45], thighL: [-0.5], thighR: [-0.45], shinL: [0.7], shinR: [0.65], footL: [-0.2], footR: [-0.2] },
  // crucifix brandi, prêt à frapper
  aim: { chest: [0, 0.3, 0], upperarmR: [-2.25, 0, -0.15], forearmR: [-0.75], upperarmL: [-0.8, 0, 0.1], forearmL: [-0.8], spine: [-0.08] },
  crouch: { body: [-0.33, -0.04, 0], spine: [0.38], chest: [0.16], neck: [-0.2], head: [-0.26], thighL: [-1.25], thighR: [-0.85], shinL: [1.65], shinR: [1.55], footL: [-0.4], footR: [-0.6], upperarmL: [-0.45], upperarmR: [-0.4], forearmL: [-0.85], forearmR: [-0.8], hemFL: [0.75], hemFR: [0.6], hemBL: [0.5], hemBR: [0.7] },
  // saut : genoux remontés, bras lancés vers le haut
  jump: { body: [0.04, 0, 0.1], spine: [0.16], chest: [-0.1], head: [-0.12], thighL: [-1.15, 0, 0.05], thighR: [-0.35, 0, -0.05], shinL: [1.35], shinR: [0.95], footL: [0.35], footR: [0.6], upperarmL: [-1.5, 0, 0.45], upperarmR: [-1.15, 0, -0.5], forearmL: [-0.6], forearmR: [-0.75] },
  // escalade : mains à plat sur le rebord, un genou qui monte
  climb: { body: [-0.12, 0.05, 0.38], spine: [0.3], chest: [0.18], neck: [-0.3], head: [-0.3], thighL: [-1.75, 0, 0.2], thighR: [-0.1], shinL: [1.75], shinR: [0.5], footR: [0.5], upperarmL: [-1.35, 0, 0.18], upperarmR: [-1.35, 0, -0.18], forearmL: [-0.35], forearmR: [-0.35] },
  // fenêtre : ramassé en boule, une main sur l'appui, une jambe passée devant
  vault: { body: [-0.3, 0, 0.32], spine: [0.5], chest: [0.3], neck: [-0.25], head: [-0.2], thighL: [-1.95, 0, 0.12], thighR: [-0.95, 0, -0.3], shinL: [1.3], shinR: [1.7], footL: [0.2], footR: [0.5], upperarmL: [-0.75, 0, 0.3], upperarmR: [-1.0, 0, -0.45], forearmL: [-0.4], forearmR: [-0.3] },
  carry: { chest: [0, -0.08, -0.06], upperarmR: [-1.35, 0, -0.35], forearmR: [-1.75], spine: [0.1] },
};

export async function loadCharacter(kind) {
  const cfg = CHARACTERS[kind];
  const url = FILES[`./assets/personnages/${cfg.file}.glb`];
  if (!url) return null;
  const gltf = await loadGltf(url);
  const model = cloneSkinned(gltf.scene);
  ps2ify(model, { texSize: 256 });
  model.traverse((o) => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.userData.body = true; } });

  // os par nom (Three.js retire les points : « upperarm.L » devient « upperarmL »), avec leur orientation de repos
  const bones = {};
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isBone) return;
    const world = o.getWorldQuaternion(new THREE.Quaternion());
    bones[o.name] = { bone: o, rest: o.quaternion.clone(), world, inv: world.clone().invert(), at: o.getWorldPosition(new THREE.Vector3()), cur: [0, 0, 0], tgt: [0, 0, 0] };
  });

  const inner = new THREE.Group();          // échelle + orientation du modèle
  inner.add(model);
  inner.rotation.y = (cfg.rot || 0) * Math.PI / 2;
  inner.scale.setScalar(cfg.height / 1.8);  // rig.py ramène tous les modèles à 1,8 m
  const tilt = new THREE.Group();           // bascule du corps entier (à terre, porté)
  tilt.add(inner);
  const root = new THREE.Group();           // à placer / tourner par le jeu (regarde vers +z)
  root.add(tilt);
  root.name = 'personnage:' + kind;

  const names = Object.keys(bones);
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  // fwd / side : sens du déplacement par rapport au corps (−1..1) · turn : pivot (rad/s) · work : geste continu · talk : force de la voix
  const S = { mode: 'stand', crouch: false, pitch: 0, torch: false, carry: false, limp: false, fwd: 1, side: 0, turn: 0, work: null, talk: 0 };
  const bodyCur = [0, 0, 0], bodyTgt = [0, 0, 0];
  const seed = Math.random() * 100;
  let breathT = 0, pant = 0, twist = 0, talk = 0, lastMode = 'stand', accel = 0, vLast = 0, fidget = null, fidgetT = 3 + Math.random() * 5, stepPh = 0;
  let phase = 0, walk = 0, run = 0, act = null, actT = 0, actLen = 1, pitch = 0, gaze = 0;

  const add = (n, x = 0, y = 0, z = 0, k = 1) => { const b = bones[n]; if (b) { b.tgt[0] += x * k; b.tgt[1] += y * k; b.tgt[2] += z * k; } };
  const usePose = (p, k = 1) => { for (const n in p) if (n === 'body') p.body.forEach((v, i) => { bodyTgt[i] += v * k; }); else add(n, p[n][0], p[n][1], p[n][2], k); };
  // geste rapide ajouté après le lissage (marche, coup) : pas d'inertie
  const fast = {};
  const quick = (n, x = 0, y = 0, z = 0) => { const f = (fast[n] ||= [0, 0, 0]); f[0] += x; f[1] += y; f[2] += z; };

  const char = {
    root, kind, cfg, bones, state: S,
    hold: { L: null, R: null },             // objets tenus : 'hang' (pend au bras) ou 'up' (brandi), voir cosmetics.js
    set(o) { Object.assign(S, o); return char; },
    play(name, len) { act = name; actT = 0; actLen = len || { swing: 0.55, hit: 0.4, point: 1.2, grab: 0.6, smash: 0.55, pull: 0.65, throw: 0.5, use: 1, pray: 1.6, land: 0.34 }[name] || 0.6; },
    // groupe accroché à un os, dans le repère du personnage (mètres pour un corps de 1,8 m, y vers le haut)
    mount(boneName) {
      const b = bones[boneName], g = new THREE.Group();
      if (!b) { inner.add(g); return g; }
      g.quaternion.copy(b.inv);
      b.bone.add(g);
      return g;
    },
    // speed : vitesse au sol (m/s) ; 0 = immobile
    update(t, dt, speed = 0) {
      const snap = dt === 0;
      const ease = (r) => (snap ? 1 : 1 - Math.exp(-dt * r));
      const standing = S.mode === 'stand' || S.mode === 'aim' || S.mode === 'bless' || S.mode === 'feed';
      const v = standing ? speed : 0;
      walk += (clamp(v / 0.9) - walk) * ease(8);
      run += (clamp((v - 2.7) / 1.4) - run) * ease(6);
      pitch += (S.pitch - pitch) * ease(10);
      const G = (k) => mix(WALK[k], RUN[k], run);
      const back = S.fwd < -0.35 ? -1 : 1;   // à reculons, les jambes marchent à l'envers
      phase += (back * v * dt / (G('cycle') * (S.crouch ? 0.75 : 1))) * Math.PI * 2;
      const s = Math.sin(phase), c = Math.cos(phase), w = walk;

      for (const n of names) bones[n].tgt.fill(0);
      bodyTgt.fill(0);
      for (const n in fast) fast[n].fill(0);

      // ---- pose de base : bras le long du corps, respiration, poids d'une jambe sur l'autre, regard qui se promène
      const T = t + seed, idle = (1 - w) * (standing ? 1 : 0);
      if (S.mode !== 'down' && S.mode !== 'carried') {
        add('upperarmL', 0, 0, -cfg.arm); add('upperarmR', 0, 0, cfg.arm);
        add('forearmL', -0.12, -cfg.twist * 0.5, 0); add('forearmR', -0.12, cfg.twist * 0.5, 0);
        add('handL', 0, -cfg.twist * 0.7, 0); add('handR', 0, cfg.twist * 0.7, 0);
      }
      // il s'essouffle en courant et halète encore après
      pant = clamp(pant + (run > 0.5 ? dt / 4 : -dt / 7)); breathT += dt * (1.5 + run + pant * 3.2);
      const breath = Math.sin(breathT + seed) * (0.02 + run * 0.02 + pant * 0.055);
      add('chest', breath); add('neck', -breath * 0.7); add('upperarmL', 0, 0, breath * 0.5); add('upperarmR', 0, 0, -breath * 0.5);
      const shift = Math.sin(T * 0.33) * idle;
      add('hips', 0, 0, shift * 0.025); add('spine', 0, 0, -shift * 0.04); add('chest', 0, shift * 0.05, 0);
      if (hash(Math.floor(T / 3.7)) > 0.55) gaze += ((hash(Math.floor(T / 3.7) + 5) - 0.5) * 1.1 - gaze) * ease(3); else gaze += (0 - gaze) * ease(2);
      if (S.mode === 'stand' || S.mode === 'caged') { add('head', 0.03 * Math.sin(T * 0.7), gaze * 0.6 * (1 - w * 0.8), 0); add('neck', 0, gaze * 0.35 * (1 - w * 0.8), 0); }

      // ---- états
      if (S.mode !== 'stand') usePose(POSES[S.mode] || {});
      if ((S.crouch || S.work === 'heal') && standing) usePose(POSES.crouch);
      if (standing) {
        // élan et freinage, buste qui penche dans les virages, tête qui part la première
        if (dt > 0) { accel += (clamp((v - vLast) / dt, -9, 9) - accel) * ease(7); vLast = v; }
        add('spine', accel * 0.022 * (back > 0 ? 1 : -1), 0, -S.turn * 0.028 * w); add('head', 0, clamp(S.turn * 0.09, -0.4, 0.4), 0);
        // gestes continus : fouiller, arracher des planches, crocheter, nourrir, relever quelqu'un
        const W = S.work;
        if (W === 'rummage' || W === 'heal') { const k = T * 7; add('spine', 0.34); add('chest', 0.18, Math.sin(k * 0.5) * 0.1, 0); add('upperarmL', -0.85 + Math.sin(k) * 0.22, -0.5, Math.cos(k) * 0.12); add('upperarmR', -0.85 - Math.sin(k) * 0.22, 0.5, Math.cos(k) * 0.12); add('forearmL', -0.55 - Math.cos(k) * 0.3); add('forearmR', -0.55 + Math.cos(k) * 0.3); add('head', 0.15, Math.sin(k * 0.4) * 0.15, 0); }
        else if (W === 'pry') { const j = Math.max(0, Math.sin(T * 6)) ** 2; add('spine', 0.22 - j * 0.35); add('upperarmL', -1.25, -0.55, 0); add('upperarmR', -1.25, 0.55, 0); add('forearmL', -0.35 - j * 0.9); add('forearmR', -0.35 - j * 0.9); add('thighL', -0.3); add('shinL', 0.45); }
        else if (W === 'pick') { add('spine', 0.25); add('head', 0.25); add('upperarmL', -0.75, -0.6, 0.1); add('upperarmR', -0.75, 0.6, -0.1); add('forearmL', -1.0 + Math.sin(T * 5) * 0.06); add('forearmR', -1.0 + Math.sin(T * 9) * 0.12); }
        else if (W === 'feed') { usePose(POSES.feed); add('forearmL', Math.sin(T * 5) * 0.1); add('forearmR', Math.sin(T * 5) * 0.1); }
        // il parle : la tête accompagne, la main libre aussi
        talk += (clamp(S.talk * 1.6) - talk) * ease(8);
        if (talk > 0.05) { add('head', Math.sin(T * 8.3) * 0.07 * talk, Math.sin(T * 2.7) * 0.1 * talk, Math.sin(T * 3.9) * 0.05 * talk); if (!W) { add('upperarmL', -0.35 * talk); add('forearmL', (-0.75 + Math.sin(T * 5.1) * 0.35) * talk); add('handL', 0, 0, Math.sin(T * 6.3) * 0.3 * talk); } }
        // immobile : de temps en temps il se retourne, se gratte le masque, roule des épaules, vacille, s'étire le cou
        if (idle > 0.9 && S.mode === 'stand' && !W && talk < 0.1 && !S.crouch) {
          if (fidget) {
            const u = (fidget.t += dt) / fidget.dur, k = Math.min(1, Math.sin(clamp(u) * Math.PI) * 2.2), z = fidget.z;
            if (fidget.n === 0) { add('chest', 0, 0.45 * k * z, 0); add('neck', 0, 0.4 * k * z, 0); add('head', 0, 0.55 * k * z, 0); add('hips', 0, 0.12 * k * z, 0); }
            else if (fidget.n === 1) { add('upperarmL', -1.2 * k, 0, -0.2 * k); add('forearmL', (-1.95 + Math.sin(T * 22) * 0.1) * k); add('head', 0.1 * k, -0.12 * k, 0.16 * k); }
            else if (fidget.n === 2) { const r2 = Math.sin(u * Math.PI * 4) * k; add('upperarmL', r2 * 0.18, 0, 0.12 * k); add('upperarmR', r2 * 0.18, 0, -0.12 * k); add('chest', -0.12 * k); add('head', -0.15 * k); }
            else if (fidget.n === 3) { add('hips', 0, 0, 0.07 * k * z); add('spine', 0.1 * k, 0, -0.14 * k * z); add('head', 0.3 * k, 0, 0.2 * k * z); }
            else { add('head', 0, 0, 0.38 * k * Math.sign(Math.sin(u * Math.PI * 2)) * z); add('neck', -0.08 * k); }
            if (u >= 1) fidget = null;
          } else if ((fidgetT -= dt) <= 0) { fidgetT = 4 + Math.random() * 7; fidget = { t: 0, dur: 1.7 + Math.random() * 1.2, n: Math.floor(Math.random() * 5), z: Math.random() < 0.5 ? 1 : -1 }; }
        } else fidget = null;
      }
      if (lastMode === 'jump' && S.mode === 'stand' && !act) char.play('land');
      lastMode = S.mode;
      if (S.carry) usePose(POSES.carry);
      if (standing) { add('head', -pitch * 0.45); add('neck', -pitch * 0.25); add('chest', -pitch * 0.18); }
      if (S.mode === 'down') { const k = Math.sin(T * 2.1); add('upperarmL', k * 0.22); add('upperarmR', -k * 0.22); add('thighR', k * 0.15); add('spine', 0, k * 0.08, 0); }
      if (S.mode === 'caged') { const k = Math.max(0, Math.sin(T * 0.9)) * Math.sin(T * 17) * 0.05; add('upperarmL', k); add('upperarmR', k); add('head', 0, k, 0); }
      if (S.mode === 'carried') { const k = Math.sin(T * 5) * 0.12; add('shinL', k); add('shinR', -k); add('forearmL', k); add('head', 0, k, 0); }
      if (S.mode === 'bless') { const k = Math.sin(T * 1.1) * 0.08; add('upperarmL', k); add('upperarmR', k); }
      if (S.mode === 'stunned') { const k = Math.sin(T * 6) * 0.05; add('spine', 0, 0, k); add('head', 0, k * 2, 0); }
      // objets tenus : le bras se plie pour les porter
      if (standing) {
        for (const side of ['L', 'R']) {
          const h = char.hold[side]; if (!h || (side === 'R' && S.carry) || S.mode !== 'stand') continue;
          const z = side === 'L' ? 1 : -1;
          if (h === 'up') { add('upperarm' + side, -0.35, 0, -z * 0.02); add('forearm' + side, -1.1, z * cfg.twist * 0.5, 0); add('hand' + side, 0, z * cfg.twist * 0.7, 0); }
          else { add('upperarm' + side, -0.12, 0, z * 0.05); add('forearm' + side, -0.3); }
        }
        if (S.torch && char.hold.R !== 'up' && !S.carry && S.mode === 'stand') { add('upperarmR', -0.45 - pitch * 0.6); add('forearmR', -0.95); }
      }

      // ---- marche et course (la phase suit la distance parcourue : les pieds ne glissent pas)
      // de côté : le bassin tourne vers la marche, le buste reste face au regard
      const tw = clamp(Math.atan2(S.side * back, Math.max(0.2, Math.abs(S.fwd))), -0.95, 0.95) * w;
      twist += (tw - twist) * ease(8);
      if (Math.abs(twist) > 0.01) { quick('hips', 0, twist, 0); quick('spine', 0, -twist * 0.6, 0); quick('chest', 0, -twist * 0.4, 0); }
      // il pivote sur place : de petits pas
      const pv = clamp((Math.abs(S.turn) - 0.6) / 2) * (1 - w) * (standing ? 1 : 0);
      stepPh += dt * 11 * pv;
      if (pv > 0.02) { const a = Math.max(0, Math.sin(stepPh)) * pv, b = Math.max(0, -Math.sin(stepPh)) * pv; quick('thighL', -0.4 * a); quick('shinL', 0.75 * a); quick('thighR', -0.4 * b); quick('shinR', 0.75 * b); }
      if (w > 0.002) {
        const kT = G('thigh') * w * (S.crouch ? 0.8 : 1), kK = G('knee') * w * (S.crouch ? 0.35 : 1), arm = G('arm') * w;
        const limp = S.limp ? 0.55 : 1;
        quick('thighL', -s * kT); quick('thighR', s * kT * limp);
        const kneeL = (0.1 * w + Math.max(0, c) * kK), kneeR = (0.1 * w + Math.max(0, -c) * kK * limp);
        quick('shinL', kneeL); quick('shinR', kneeR);
        quick('footL', (s * kT - kneeL) * 0.35); quick('footR', (-s * kT - kneeR) * 0.35);
        const aL = (char.hold.L && S.mode === 'stand') ? 0.3 : S.mode === 'stand' ? 1 : 0;
        const aR = (char.hold.R || S.torch || S.carry) ? 0.3 : S.mode === 'stand' ? 1 : 0;
        quick('upperarmL', s * arm * aL); quick('upperarmR', -s * arm * aR);
        quick('forearmL', -G('elbow') * w * aL * (0.75 - 0.25 * s)); quick('forearmR', -G('elbow') * w * aR * (0.75 + 0.25 * s));
        quick('hips', 0, -s * 0.09 * w, c * 0.03 * w); quick('chest', 0, s * 0.16 * w, -c * 0.03 * w); quick('head', 0, -s * 0.06 * w, 0);
        quick('spine', G('lean') * w); quick('neck', -G('lean') * 0.45 * w); quick('head', -G('lean') * 0.4 * w);
        if (S.limp) quick('spine', 0.05 * Math.max(0, c), 0, 0.09 * Math.max(0, c));
      }
      const bob = (Math.abs(c) - 1) * G('bob') * w - (S.limp ? Math.max(0, -s) * 0.04 * w : 0);

      // ---- gestes
      let dip = 0;
      if (act) {
        actT += dt; const u = actT / actLen;
        if (u >= 1) act = null;
        else if (act === 'swing') {        // armé vers l'arrière, puis abattu
          const k = u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65, hit = u < 0.35 ? k : k * k;
          quick('upperarmR', -2.3 * hit, 0, 0); quick('forearmR', u < 0.35 ? -1.1 * k : 0.2 * k); quick('chest', 0.12 * (u > 0.35 ? k : -k), (u < 0.35 ? -0.35 : 0.45) * k, 0); quick('spine', u > 0.35 ? 0.25 * k : 0);
        } else if (act === 'hit') { const k = Math.sin(u * Math.PI); quick('spine', -0.3 * k, 0.25 * k, 0.1 * k); quick('head', -0.35 * k, -0.3 * k, 0); quick('upperarmL', -0.7 * k, 0, 0.4 * k); quick('upperarmR', -0.6 * k, 0, -0.4 * k); }
        else if (act === 'grab') { const k = Math.sin(u * Math.PI), d = S.crouch ? 0.4 : 1; quick('spine', 0.5 * k * d, -0.15 * k, 0); quick('chest', 0.2 * k); quick('upperarmR', -1.0 * k, 0, 0.1 * k); quick('forearmR', -0.25 * k); quick('thighL', -0.45 * k * d); quick('shinL', 0.7 * k * d); quick('thighR', -0.25 * k * d); quick('shinR', 0.55 * k * d); }
        else if (act === 'smash') { const k = u < 0.35 ? -u / 0.35 : Math.sin(((u - 0.35) / 0.65) * Math.PI); quick('chest', 0, 0.5 * k, 0); quick('spine', 0.2 * Math.max(0, k)); quick('upperarmR', -1.35 * Math.abs(k), 0, 0.1 * k); quick('forearmR', k < 0 ? 1.4 * k : -0.35 * k); quick('upperarmL', -0.6 * Math.abs(k)); quick('forearmL', -1.2 * Math.abs(k)); }
        else if (act === 'pull') { const k = Math.sin(Math.min(1, u * 1.5) * Math.PI / 2) * (1 - Math.max(0, u - 0.7) / 0.3), h = u < 0.35 ? 1 : 1 - (u - 0.35) / 0.65; quick('upperarmL', -2.7 * h * k); quick('upperarmR', -2.7 * h * k); quick('forearmL', -0.6 * k); quick('forearmR', -0.6 * k); quick('spine', (0.4 - h * 0.55) * k); quick('head', -0.4 * h * k); }
        else if (act === 'throw') { const k = u < 0.35 ? -u / 0.35 : 1 - (u - 0.35) / 0.65; quick('upperarmR', k < 0 ? 0.7 * k : -1.5 * k); quick('forearmR', k < 0 ? 0.9 * k : -0.2 * k); quick('chest', 0, 0.35 * k, 0); quick('spine', 0.18 * k); }
        else if (act === 'use') { const k = Math.min(1, Math.sin(u * Math.PI) * 1.6); quick('upperarmR', -1.0 * k, 0, 0.15 * k); quick('forearmR', -1.75 * k); quick('head', -0.28 * k); quick('chest', -0.1 * k); }
        else if (act === 'pray') { const k = Math.min(1, Math.sin(u * Math.PI) * 2); quick('upperarmL', -0.85 * k, -0.7 * k, 0.1 * k); quick('upperarmR', -0.85 * k, 0.7 * k, -0.1 * k); quick('forearmL', -1.35 * k, 0, 0.35 * k); quick('forearmR', -1.35 * k, 0, -0.35 * k); quick('head', 0.35 * k); quick('spine', 0.12 * k); }
        else if (act === 'land') { const k = Math.sin(Math.sqrt(u) * Math.PI); dip = 0.16 * k; quick('thighL', -0.75 * k); quick('thighR', -0.6 * k); quick('shinL', 1.15 * k); quick('shinR', 1.0 * k); quick('footL', -0.4 * k); quick('footR', -0.4 * k); quick('spine', 0.35 * k); quick('upperarmL', -0.2 * k, 0, 0.35 * k); quick('upperarmR', -0.2 * k, 0, -0.35 * k); }
        else if (act === 'point') { const k = Math.min(1, Math.sin(u * Math.PI) * 1.8); quick('upperarmR', -1.4 * k); quick('chest', 0, 0.15 * k, 0); }
      }

      // ---- la robe suit les jambes : devant avec la cuisse qui avance, derrière avec celle qui recule
      if (S.mode !== 'carried') {
        for (const side of ['L', 'R']) {
          const th = bones['thigh' + side].tgt[0] + (fast['thigh' + side]?.[0] || 0), sh = bones['shin' + side].tgt[0] + (fast['shin' + side]?.[0] || 0);
          const front = Math.min(0, th), back = Math.max(0, th);
          quick('skirtF' + side, front * 0.92 + back * 0.25); quick('skirtB' + side, back * 0.9 + front * 0.3);
          const drag = Math.sin(phase * 2 + 0.8) * 0.06 * w;
          quick('hemF' + side, -front * 0.35 + drag); quick('hemB' + side, clamp(th + sh, 0, 1.1) * 0.3 - back * 0.2 + drag + run * 0.12 * w);
        }
        const sway = Math.sin(T * 0.9) * 0.012; for (const b of ['skirtFL', 'skirtFR', 'skirtBL', 'skirtBR']) quick(b, sway, 0, shift * 0.02);
      }

      // ---- application : pose lissée + mouvements rapides, dans le repère du personnage
      const quickPose = S.mode === 'jump' || S.mode === 'climb' || S.mode === 'vault';
      const r = ease(quickPose ? 16 : 9);
      for (const n of names) {
        const b = bones[n], f = fast[n];
        for (let i = 0; i < 3; i++) b.cur[i] += (b.tgt[i] - b.cur[i]) * r;
        q.setFromEuler(e.set(b.cur[0] + (f ? f[0] : 0), b.cur[1] + (f ? f[1] : 0), b.cur[2] + (f ? f[2] : 0), 'ZYX'));
        b.bone.quaternion.copy(b.rest).multiply(b.inv).multiply(q).multiply(b.world);
      }
      for (let i = 0; i < 3; i++) bodyCur[i] += (bodyTgt[i] - bodyCur[i]) * ease(quickPose ? 14 : 7);
      tilt.position.set(0, bodyCur[0] + bob - dip, bodyCur[1]);
      tilt.rotation.x = bodyCur[2];
    },
  };
  char.update(0, 0, 0);
  return char;
}
