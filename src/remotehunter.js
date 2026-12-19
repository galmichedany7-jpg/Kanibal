// L'exorciste joué par un autre joueur, vu depuis la partie de la secte (game.js), en multijoueur.
// Même interface que l'IA (hunter.js) pour que game.js fonctionne pareil : position, distance, « il me voit » (pour la
// musique de poursuite et l'œil rouge), porter jusqu'à la cage… Les actions de l'exorciste (coups, porter, cage,
// blessures, prière) arrivent par le réseau : game.js les reçoit dans onNet().
import * as THREE from 'three';

export function createRemoteHunter({ remotes, net, nav, player, hooks }) {
  const s = { mode: 'patrol', lastSeenT: 99, detect: 0 };
  const eye = new THREE.Vector3(), pEye = new THREE.Vector3(), fwd = new THREE.Vector3(), nowhere = new THREE.Vector3(0, -100, 0);
  let onArrive = null, seeT = 0, sees = false, dist = 999;
  const exo = () => remotes.exo;

  function update(dt) {
    const r = exo();
    if (!r || !r.shown) { sees = false; dist = 999; s.detect = Math.max(0, s.detect - dt); s.mode = 'patrol'; s.lastSeenT += dt; return; }
    dist = r.pos.distanceTo(player.pos);
    // est-ce qu'il me voit ? (pour l'œil rouge et la musique : le vrai joueur, lui, voit ce qu'il voit)
    if ((seeT -= dt) <= 0) {
      seeT = 0.25; sees = false;
      if (dist < 24 && !hooks.hidden()) {
        eye.copy(r.head); pEye.set(player.pos.x, player.pos.y + (player.crouching ? 0.8 : 1.3), player.pos.z);
        fwd.set(-Math.sin(r.yaw), 0, -Math.cos(r.yaw));
        const dir = pEye.clone().sub(eye).setY(0).normalize();
        if ((dist < 2.5 || dir.dot(fwd) > 0.5) && nav.los(eye, pEye)) sees = true;
      }
    }
    s.lastSeenT = sees ? 0 : s.lastSeenT + dt;
    const near = Math.max(0, 1 - dist / 24);
    s.detect += ((sees ? 1 : near * 0.35) - s.detect) * Math.min(1, dt * 3);
    s.mode = sees && dist < 16 ? 'chase' : 'patrol';
  }

  return {
    state: s, bot: null, update,
    hear() {}, alert() {}, interruptBless() {}, retreat() {}, arriveNow() {}, teleportNear() {},
    stun() {},   // l'exorciste se sonne lui-même (volet, cadavre, piège) : c'est sa partie qui décide
    // épreuve ratée, sacrifice : l'exorciste voit votre silhouette quelques secondes
    reveal(pos) { net.event('reveal', { pos: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)] }); return true; },
    get active() { const r = exo(); return !!r && !r.gone && r.seen; },
    get chasing() { return s.mode === 'chase'; },
    get detect() { return s.detect; },
    get blessing() { return !!exo()?.blessing; },
    distance: () => dist,
    // il nous porte : la cage, c'est lui qui la choisit (arrive(cage) quand il nous y enferme)
    carry(cage, cb) { onArrive = cb; },
    arrive(cage) { const cb = onArrive; onArrive = null; cb?.(cage); return !!cb; },
    drop(sec) { onArrive = null; const r = exo(); if (r) net.event('escape', { stun: sec }, r.id); },
    get carrying() { return !!exo()?.carry; },
    get pos() { return exo()?.pos || nowhere; },
    get yaw() { return exo()?.yaw || 0; },
    dispose() {},
  };
}
