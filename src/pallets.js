// Volets à faire tomber (EQUILIBRAGE.md §4) : l'équivalent des palettes de Dead by Daylight.
// Au-dessus de certaines portes, un volet de bois roulé retenu par une corde. [E] près de la porte : il tombe et la bloque.
// L'exorciste pris dessous est sonné ; pour passer, il doit le casser. Réglages : rules.js → PALLET.
import * as THREE from 'three';
import * as R from './rules.js';

export function createPallets({ world, scene, grid, rng }) {
  const P = R.PALLET;
  // le volet se déroule d'un coup, rebondit et soulève la poussière
  function fall(p) {
    p.rolled.visible = false; p.cord.visible = false; p.panel.visible = true;
    const fx = world.motion; if (!fx) return;
    fx.tween(0.34, (k) => { const f = Math.min(1, k / 0.55); p.panel.position.y = 1.9 * (1 - f * f) + (k > 0.55 ? Math.sin(((k - 0.55) / 0.45) * Math.PI) * 0.07 : 0); p.panel.rotation.x = Math.sin(k * 14) * 0.05 * (1 - k); }, () => { p.panel.position.y = 0; p.panel.rotation.x = 0; });
    setTimeout(() => { fx.burst(p.pos.clone().setY(p.floor + 0.1), 'dust', 22, { spread: 0.4, floor: p.floor }); fx.shake(p.pos, 1); }, 180);
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3e26, roughness: 0.95 });
  const rope = new THREE.MeshStandardMaterial({ color: 0xb8a070, roughness: 1 });
  const doors = (world.doorways || []).filter((d) => {
    const w = Math.max(d.x1 - d.x0, d.z1 - d.z0), t = Math.min(d.x1 - d.x0, d.z1 - d.z0);
    return w >= 0.7 && w <= 2.2 && t <= 0.6;
  });
  const chosen = rng.shuffle(doors.slice()).slice(0, Math.min(P.max, Math.round(doors.length * P.share)));
  const list = chosen.map((d) => {
    const alongX = d.x1 - d.x0 > d.z1 - d.z0;
    const cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2;
    const w = alongX ? d.x1 - d.x0 : d.z1 - d.z0;
    const g = new THREE.Group();
    g.position.set(cx, d.y, cz);
    if (!alongX) g.rotation.y = Math.PI / 2;
    const rolled = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, w, 8).rotateZ(Math.PI / 2), wood);
    rolled.position.y = 2.05;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 4), rope);
    cord.position.set(w / 2 - 0.08, 1.45, 0.1);
    const panel = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, 0.06), wood);
      plank.position.y = 0.22 + i * 0.41;
      panel.add(plank);
    }
    for (const x of [-w / 3, w / 3]) { const brace = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.04), wood); brace.position.set(x, 1.05, 0.05); panel.add(brace); }
    panel.visible = false;
    g.add(rolled, cord, panel);
    scene.add(g);
    const half = alongX ? new THREE.Vector3(w / 2, 0, 0.12) : new THREE.Vector3(0.12, 0, w / 2);
    const box = new THREE.Box3(new THREE.Vector3(cx - half.x, d.y, cz - half.z), new THREE.Vector3(cx + half.x, d.y + 2.1, cz + half.z));
    box.noClimb = true;   // un volet tombé ne s'escalade pas
    // normale de la porte (pour pousser le joueur du bon côté)
    const normal = alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    return { pos: new THREE.Vector3(cx, d.y + 1, cz), floor: d.y, box, normal, g, rolled, cord, panel, state: 'up', breakT: 0, name: d.building };
  });

  // others : les autres membres de la secte ({ pos, stun(s), name }) — tir ami (rules FRIENDLY_FIRE.palletStun)
  function drop(p, player, hunter, others = []) {
    if (p.state !== 'up') return false;
    p.state = 'down';
    fall(p);
    // le joueur reste de son côté
    const side = Math.sign(player.pos.clone().sub(p.pos).dot(p.normal)) || 1;
    const inBox = p.box.clone().expandByScalar(0.35).containsPoint(new THREE.Vector3(player.pos.x, p.floor + 0.5, player.pos.z));
    if (inBox) player.teleport(p.pos.clone().setY(p.floor + 0.02).addScaledVector(p.normal, side * 0.65), player.yaw);
    grid.dyn.add(p.box);
    if (R.FRIENDLY_FIRE.on) for (const o of others) if (p.box.clone().expandByScalar(0.35).containsPoint(new THREE.Vector3(o.pos.x, p.floor + 0.5, o.pos.z))) o.stun?.(R.FRIENDLY_FIRE.palletStun);
    // l'exorciste dessous : sonné, puis il casse le volet
    let stunned = false;
    if (hunter?.active && hunter.pos.distanceTo(p.pos.clone().setY(p.floor)) < 1.5 && Math.abs(hunter.pos.y - p.floor) < 1) {
      stunned = true; hunter.stun(P.stun + P.breakTime); p.state = 'breaking'; p.breakT = P.stun + P.breakTime;
    }
    return stunned ? 'stun' : true;
  }
  // volet tombé chez un autre joueur (multijoueur) : même effet ici, sans rejouer les règles
  function dropRemote(p) {
    if (p.state !== 'up') return false;
    p.state = 'down'; fall(p);
    grid.dyn.add(p.box);
    return true;
  }
  // ce corps est-il sous le volet ?
  const under = (p, pos) => p.box.clone().expandByScalar(0.35).containsPoint(new THREE.Vector3(pos.x, p.floor + 0.5, pos.z)) && Math.abs(pos.y - p.floor) < 1.2;
  // le pousser hors du volet, du côté où il est
  function pushOut(p, player) {
    const side = Math.sign(player.pos.clone().sub(p.pos).dot(p.normal)) || 1;
    player.teleport(p.pos.clone().setY(p.floor + 0.02).addScaledVector(p.normal, side * 0.65), player.yaw);
  }
  function destroy(p) {
    if (p.state === 'broken') return;
    p.state = 'broken'; grid.dyn.delete(p.box); scene.remove(p.g);
    world.motion?.burst(p.pos, 'wood', 34, { spread: 0.55, floor: p.floor }); world.motion?.shake(p.pos, 1.2);
  }
  return {
    destroy, dropRemote, under, pushOut,
    list,
    // le volet « debout » le plus proche, à portée
    near(pos, reach = P.reach) {
      let best = null, bd = reach;
      for (const p of list) {
        if (p.state !== 'up' || Math.abs(pos.y - p.floor) > 1.2) continue;
        const d = Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    },
    drop,
    // l'exorciste IA bute sur un volet tombé : il le casse (immobile breakTime s)
    update(dt, hunter, onBreak) {
      for (const p of list) {
        if (p.state === 'breaking') {
          p.panel.position.x = Math.sin(performance.now() / 40) * 0.02;
          if ((p.breakT -= dt) <= 0) { destroy(p); onBreak?.(p); }
        } else if (p.state === 'down' && hunter?.active && !hunter.carrying) {
          const hp = hunter.pos;
          if (Math.abs(hp.y - p.floor) < 1 && Math.hypot(hp.x - p.pos.x, hp.z - p.pos.z) < 1.25) { p.state = 'breaking'; p.breakT = P.breakTime; hunter.stun(P.breakTime); }
        }
      }
    },
  };
}
