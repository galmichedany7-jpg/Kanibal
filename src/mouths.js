// Bouches d'ombre en jeu (EQUILIBRAGE.md §1 et §15) : quelles bouches sont ouvertes, leur lueur, le glas.
// Utilisé par game.js (secte) et exogame.js (exorciste). Positions : world.mouths (world.js → buildMouths).
import * as THREE from 'three';
import * as R from './rules.js';

// remote : en multijoueur, c'est la partie de l'exorciste qui choisit les bouches ouvertes ; les autres suivent (setOpen).
export function createMouths({ world, scene, rng, remote = false }) {
  const M = R.MOUTHS;
  const list = (world.mouths || []).map((m) => {
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2a10, transparent: true, opacity: 0.85 }));
    glow.position.copy(m.pos).add(new THREE.Vector3(0, 0.005, 0));
    const light = new THREE.PointLight(0xff3a1a, 0, 6, 1.8);
    light.position.copy(m.pos).add(new THREE.Vector3(0, 0.5, 0));
    scene.add(glow, light);
    return { ...m, open: false, sealed: 0, glow, light };
  });
  let rotateT = 0, fed = 0;
  function reshuffle() {
    const can = list.filter((m) => !(m.sealed > 0));
    const pick = rng ? rng.shuffle(can.slice()) : can.slice().sort(() => Math.random() - 0.5);
    const want = new Set(pick.slice(0, M.active));
    for (const m of list) m.open = want.has(m);
    rotateT = M.rotate;
  }
  reshuffle();
  return {
    list,
    get openIdx() { return list.map((m, i) => (m.open ? i : -1)).filter((i) => i >= 0); },
    setOpen(idx) { const w = new Set(idx); list.forEach((m, i) => { m.open = w.has(i); }); },
    get open() { return list.filter((m) => m.open); },
    // point de dépôt ouvert le plus proche (bouches seulement)
    nearest(p, maxD = Infinity) {
      let best = null, bd = maxD;
      for (const m of list) if (m.open) { const d = m.pos.distanceTo(p); if (d < bd) { bd = d; best = m; } }
      return best;
    },
    seal(m) { m.sealed = M.sealFor; m.open = false; reshuffle(); },
    // n portions déposées à pos (baignoire ou bouche) : renvoie true quand le glas sonne
    fed(n) { const before = Math.floor(fed / M.bell); fed += n; return Math.floor(fed / M.bell) > before; },
    update(dt, t) {
      let changed = false;
      for (const m of list) if (m.sealed > 0 && (m.sealed -= dt) <= 0) m.sealed = 0;
      if (!remote && (rotateT -= dt) <= 0) { reshuffle(); changed = true; }
      for (const m of list) {
        m.glow.visible = m.open;
        m.glow.material.opacity = 0.65 + Math.sin(t * 2.2 + m.pos.x) * 0.2;
        m.light.intensity = m.open ? 1.6 + Math.sin(t * 3.1 + m.pos.z) * 0.4 : 0;
      }
      return changed;
    },
    dispose() { for (const m of list) { scene.remove(m.glow, m.light); m.glow.geometry.dispose(); } },
  };
}
