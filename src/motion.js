// Tout ce qui bouge dans le décor : vent dans les arbres, lampes qui se balancent, pendus, débris, objets lancés et ramassés,
// corbeaux qui s'envolent, rats, feuilles et poussière. Rien ici ne change les règles : c'est de l'image et du son.
//   world.motion = createMotion({ world, scene, camera, player, sound })
//   .burst(pos, 'glass' | 'wood' | 'meat' | 'dust', n)   éclats        .toss(mesh, depuis)   objet qui tombe et rebondit
//   .take(mesh, vers)   objet ramassé qui file vers la main            .hop(mesh)   sursaut (piège)
//   .shake(pos, force)  les lampes proches se balancent                .tween(s, fn, fin)
import * as THREE from 'three';

const uWind = { value: 0 }, uGust = { value: 1 };
// Le vent : plus un sommet est haut, plus il bouge (rien sous 1,5 m, pour rester calé sur les collisions)
function windify(mat, leaf) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWind = uWind; s.uniforms.uGust = uGust;
    s.vertexShader = 'uniform float uWind; uniform float uGust;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float wH = max(0.0, transformed.y - 1.5), wA = min(wH * wH * 0.0026, 0.5) * uGust, wP = uWind + position.x * 0.13 + position.z * 0.1;
      transformed.x += (sin(wP) + 0.4 * sin(wP * 2.7 + 1.0)) * wA;
      transformed.z += (cos(wP * 0.8) + 0.3 * sin(wP * 2.1)) * wA * 0.7;
      ${leaf ? 'transformed.y += sin(uWind * 3.1 + position.x * 2.3 + position.z * 1.9) * 0.05 * uGust * step(0.01, wH);' : ''}`);
  };
  mat.customProgramCacheKey = () => 'vent' + leaf;
  mat.needsUpdate = true;
}

const DEBRIS = {
  glass: { color: [0x8fb0c4, 0x5a7688, 0xb8d0dc], size: [0.03, 0.1], flat: 0.12, speed: 2.6, up: 1.6, life: 2.2 },
  wood: { color: [0x5a3e26, 0x3c2816, 0x74532f], size: [0.05, 0.28], flat: 0.25, speed: 2.4, up: 2.2, life: 2.6 },
  meat: { color: [0x6a0a08, 0x8a1812, 0x3a0504], size: [0.015, 0.05], flat: 0.8, speed: 1.3, up: 1.7, life: 1.3 },
  dust: { color: [0x6a6055, 0x544a40, 0x7a7064], size: [0.015, 0.04], flat: 0.9, speed: 0.9, up: 0.7, life: 1.0 },
  water: { color: [0x3a5a5c, 0x587a7a, 0x2a4446], size: [0.02, 0.05], flat: 1, speed: 1.6, up: 2.8, life: 1.0 },
};
const rand = (a, b) => a + Math.random() * (b - a);

export function createMotion({ world, scene, camera, player, sound }) {
  const v = new THREE.Vector3(), box = new THREE.Box3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), c3 = new THREE.Color();
  let T = 0;

  // ---------------------------------------------------------------- vent
  for (const n of ['bark', 'leaves']) windify(world.materials[n], n === 'leaves');
  scene.traverse((o) => {
    if (o.isMesh && (o.name === 'bark' || o.name === 'leaves')) { o.customDepthMaterial = new THREE.MeshDepthMaterial(); windify(o.customDepthMaterial, o.name === 'leaves'); }
  });

  // ---------------------------------------------------------------- petites animations à durée fixe
  const tweens = [];
  const tween = (dur, fn, done) => { tweens.push({ t: 0, dur, fn, done }); fn(0); };

  // ---------------------------------------------------------------- éclats : une réserve de petites plaques
  const N = 160, bits = [];
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), N);
  inst.frustumCulled = false; inst.setColorAt(0, c3.set(0xffffff)); scene.add(inst);
  for (let i = 0; i < N; i++) { inst.setMatrixAt(i, m4.makeScale(0, 0, 0)); bits.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: new THREE.Vector3() }); }
  let next = 0;
  // dir : sens du choc ; spread : largeur de la zone d'où partent les éclats ; floor : hauteur du sol
  function burst(pos, kind = 'dust', n = 12, { dir = null, spread = 0.2, floor = null } = {}) {
    const D = DEBRIS[kind];
    if (camera.position.distanceTo(pos) > 45) return;
    for (let k = 0; k < n; k++) {
      const i = next++ % N, b = bits[i], L = rand(...D.size);
      b.p.set(pos.x + rand(-spread, spread), pos.y + rand(-spread, spread), pos.z + rand(-spread, spread));
      b.v.set(rand(-1, 1) * D.speed, rand(0.2, 1) * D.up, rand(-1, 1) * D.speed); if (dir) b.v.addScaledVector(dir, D.speed * rand(0.4, 1.4));
      b.r.set(rand(0, 6), rand(0, 6), rand(0, 6)); b.w.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
      b.s.set(L, Math.max(0.006, L * D.flat), L * rand(0.4, 1));
      b.life = b.max = D.life * rand(0.6, 1.1); b.floor = floor ?? -1e9;
      inst.setColorAt(i, c3.set(D.color[k % 3]));
    }
    inst.instanceColor.needsUpdate = true;
  }
  let liveBits = false;
  function updateBits(dt) {
    let any = false;
    for (let i = 0; i < N; i++) {
      const b = bits[i]; if (b.life <= 0) continue;
      any = true; b.life -= dt;
      b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.w, dt);
      if (b.p.y < b.floor + 0.01) { b.p.y = b.floor + 0.01; b.v.y = Math.abs(b.v.y) * 0.28; b.v.x *= 0.5; b.v.z *= 0.5; b.w.multiplyScalar(0.4); if (b.v.y < 0.3) { b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.r.x = b.r.z = 0; } }
      const k = b.life <= 0 ? 0 : Math.min(1, b.life / 0.35);
      inst.setMatrixAt(i, m4.compose(b.p, q.setFromEuler(e.set(b.r.x, b.r.y, b.r.z)), sc.copy(b.s).multiplyScalar(k)));
    }
    if (any || liveBits) inst.instanceMatrix.needsUpdate = true;
    liveBits = any; inst.visible = any;
  }

  // ---------------------------------------------------------------- objets : lâchés, ramassés, qui sursautent
  function toss(mesh, from, dur = 0.42) {
    const to = mesh.position.clone(), r0 = mesh.rotation.clone(), spin = rand(-4, 4), h = Math.max(0.25, from.y - to.y + 0.25);
    tween(dur, (k) => {
      if (!mesh.parent) return;
      const f = Math.min(1, k / 0.7), b = k > 0.7 ? Math.sin(((k - 0.7) / 0.3) * Math.PI) * 0.07 : 0;   // chute, puis un petit rebond
      mesh.position.set(from.x + (to.x - from.x) * f, k < 0.7 ? from.y + (to.y - from.y) * f * f + Math.sin(f * Math.PI) * h * 0.15 : to.y + b, from.z + (to.z - from.z) * f);
      mesh.rotation.set(r0.x + (1 - f) * spin, r0.y, r0.z + (1 - f) * spin * 0.5);
    });
  }
  // to() : où est la main qui ramasse (elle bouge pendant le geste)
  function take(mesh, to = hand) {
    if (camera.position.distanceTo(mesh.position) > 30) { scene.remove(mesh); return; }
    const from = mesh.position.clone(), s0 = mesh.scale.x || 1;
    tween(0.24, (k) => { const f = k * k * (3 - 2 * k); mesh.position.lerpVectors(from, to(v), f); mesh.position.y += Math.sin(k * Math.PI) * 0.12; mesh.scale.setScalar(s0 * (1 - f * 0.8)); mesh.rotation.y += 0.12; }, () => scene.remove(mesh));
  }
  const hand = (o) => o.set(0.2, -0.4, -0.35).applyQuaternion(camera.quaternion).add(camera.position);
  function hop(mesh, h = 0.22) {
    if (!mesh) return;
    const y = mesh.position.y, rz = mesh.rotation.z;
    tween(0.4, (k) => { mesh.position.y = y + Math.abs(Math.sin(k * Math.PI * 2)) * h * (1 - k); mesh.rotation.z = rz + Math.sin(k * 22) * 0.25 * (1 - k); }, () => { mesh.position.y = y; mesh.rotation.z = rz; });
  }

  // ---------------------------------------------------------------- lampes de plafond : elles se balancent autour de leur crochet
  const lamps = (world.swing || []).map((l) => ({ ...l, amp: 0, ph: Math.random() * 6, dir: Math.random() * 6, src: l.src.map((s) => ({ s, at: s.pos.clone() })) }));
  const R = new THREE.Matrix4(), axis = new THREE.Vector3();
  function shake(pos, force = 1, reach = 9) {
    for (const l of lamps) { const d = Math.hypot(l.x - pos.x, l.z - pos.z); if (d < reach && Math.abs(l.top - pos.y) < 4.5) l.amp = Math.min(0.32, l.amp + 0.22 * force * (1 - d / reach)); }
  }
  function updateLamps(dt) {
    for (const l of lamps) {
      const far = Math.hypot(l.x - camera.position.x, l.z - camera.position.z) > 22;
      l.amp *= Math.exp(-dt * 0.45);
      if (far) continue;
      const a = Math.sin(T * 2.3 + l.ph) * (0.022 + l.amp + 0.03 * Math.min(2, world.flickerBoost || 0)), w = l.dir + Math.sin(T * 0.21 + l.ph) * 0.7;
      R.makeRotationAxis(axis.set(Math.cos(w), 0, Math.sin(w)), a);
      m4.makeTranslation(l.x, l.top, l.z).multiply(R).multiply(R.makeTranslation(-l.x, -l.top, -l.z));
      const meshes = world.instanced?.[l.name];
      if (meshes) for (const im of meshes.children) { im.setMatrixAt(l.i, R.multiplyMatrices(m4, meshes.userData.base[l.i])); im.instanceMatrix.needsUpdate = true; }
      for (const { s, at } of l.src) { s.pos.copy(at).applyMatrix4(m4); if (s.mesh) { s.mesh.matrixAutoUpdate = false; s.mesh.matrix.copy(m4); } }
    }
  }

  // ---------------------------------------------------------------- pendus : ils tournent lentement au bout de leur corde
  const pendus = (world.activities || []).filter((a) => a.kind === 'hanged' && a.holder);
  function updatePendus() {
    for (const [i, a] of pendus.entries()) {
      const m = a.holder.mesh; if (!m || a.done) continue;
      const u = (m.userData.hang ||= { p: m.position.clone(), r: m.rotation.clone() });
      const top = 4 - u.p.y, x = Math.sin(T * 0.9 + i * 2) * 0.05 * uGust.value, z = Math.cos(T * 0.73 + i) * 0.04 * uGust.value;
      m.position.set(u.p.x + z * top, u.p.y, u.p.z - x * top);
      m.rotation.set(u.r.x + x, u.r.y + Math.sin(T * 0.23 + i) * 0.5, z, 'YXZ');
    }
  }

  // ---------------------------------------------------------------- corbeaux : posés dehors, ils s'envolent quand on arrive (tout le monde l'entend)
  const free = (x, y, z, r = 0.3, h = 1.6) => { box.min.set(x - r, y + 0.05, z - r); box.max.set(x + r, y + h, z + r); for (const c of player.grid.query(box)) if (c.intersectsBox(box)) return false; return true; };
  const crowMat = new THREE.MeshLambertMaterial({ color: 0x26262e, side: THREE.DoubleSide }), beakMat = new THREE.MeshLambertMaterial({ color: 0x8a7a5c }), eyeMat = new THREE.MeshBasicMaterial({ color: 0xa86a1c });   // l'œil brille dans le noir
  const bodyG = new THREE.ConeGeometry(0.075, 0.34, 5).rotateX(-Math.PI / 2), headG = new THREE.SphereGeometry(0.055, 5, 4), beakG = new THREE.ConeGeometry(0.02, 0.08, 4).rotateX(Math.PI / 2);
  const eyeG = new THREE.SphereGeometry(0.011, 4, 3);
  const wingG = new THREE.PlaneGeometry(0.3, 0.17).rotateX(-Math.PI / 2).translate(0.15, 0, 0);
  const crow = () => {
    const g = new THREE.Group(), body = new THREE.Mesh(bodyG, crowMat), head = new THREE.Group();
    head.add(new THREE.Mesh(headG, crowMat), new THREE.Mesh(beakG, beakMat)); head.children[1].position.z = 0.08;
    for (const s of [1, -1]) { const o = new THREE.Mesh(eyeG, eyeMat); o.position.set(s * 0.042, 0.015, 0.036); head.add(o); } head.position.set(0, 0.09, 0.15);
    body.position.y = 0.02; g.add(body, head);
    const wings = [1, -1].map((s) => { const w = new THREE.Group(); w.add(new THREE.Mesh(wingG, crowMat)); if (s < 0) w.children[0].rotation.y = Math.PI; w.position.set(s * 0.04, 0.05, 0); g.add(w); return w; });
    scene.add(g); return { g, head, wings, off: new THREE.Vector3(), ph: Math.random() * 6, yaw: Math.random() * 6 };
  };
  const flocks = [];
  function settle(f) {   // une place dégagée dehors, loin de nous
    for (let k = 0; k < 60; k++) {
      const x = rand(-56, 56), z = rand(-56, 56);
      if (Math.hypot(x - player.pos.x, z - player.pos.z) < 16 || world.locate({ x, y: 1, z }) || !free(x, 0, z, 1.1)) continue;
      if ((world.activities || []).some((a) => a.kind === 'water' && Math.hypot(x - a.pos.x, z - a.pos.z) < a.r + 2)) continue;
      f.pos.set(x, 0, z); f.fly = -1; f.t = 0;
      for (const c of f.birds) { c.off.set(rand(-1, 1), 0, rand(-1, 1)); c.yaw = Math.random() * 6; }
      return;
    }
    f.t = 10;
  }
  for (let i = 0; i < 6; i++) { const f = { pos: new THREE.Vector3(0, -50, 0), birds: Array.from({ length: 2 + i % 3 }, crow), fly: -1, t: 0, away: new THREE.Vector3() }; flocks.push(f); settle(f); }
  const others = () => api.actors?.() || [];
  function scatter(f, from) {
    f.fly = 0; f.away.copy(f.pos).sub(from).setY(0).normalize();
    sound.caw?.(f.pos.clone().setY(1), 2 + (Math.random() * 2 | 0));
  }
  function updateFlocks(dt) {
    for (const f of flocks) {
      const d = Math.hypot(f.pos.x - camera.position.x, f.pos.z - camera.position.z), show = f.fly >= 0 ? f.fly < 6 : d < 45;
      if (f.fly < 0) {
        if (d < (player.crouching ? 2.5 : player.running ? 9 : 5.5) && camera.position.y < 4) scatter(f, player.pos);
        else for (const o of others()) if (Math.hypot(o.x - f.pos.x, o.z - f.pos.z) < 6 && Math.abs(o.y) < 3) { scatter(f, o); break; }
      } else if ((f.fly += dt) > 45) settle(f);
      for (const c of f.birds) {
        c.g.visible = show; if (!show) continue;
        if (f.fly < 0) {   // au sol : il picore, regarde autour de lui, sautille
          const p = T * 0.8 + c.ph, peck = Math.max(0, Math.sin(p * 2)) ** 6, hopK = Math.max(0, Math.sin(p * 0.9)) ** 24;
          c.yaw += hopK * dt * 6; c.g.position.set(f.pos.x + c.off.x, 0.1 + hopK * 0.09, f.pos.z + c.off.z);
          c.g.rotation.set(peck * 0.7, c.yaw, 0); c.head.rotation.set(peck * 0.6, Math.sin(p * 1.7) > 0.3 ? 0.7 : -0.5, 0);
          c.wings[0].rotation.set(0, 1.42, 0); c.wings[1].rotation.set(0, -1.42, 0); c.wings[0].children[0].rotation.x = c.wings[1].children[0].rotation.x = -0.9;
        } else {
          const u = Math.max(0, f.fly - (c.ph % 1) * 0.35), sp = 3 + u * 2.2, yaw = Math.atan2(f.away.x + c.off.x * 0.5, f.away.z + c.off.z * 0.5);
          c.g.position.x += Math.sin(yaw) * sp * dt * Math.min(1, u * 3); c.g.position.z += Math.cos(yaw) * sp * dt * Math.min(1, u * 3); c.g.position.y += (u > 0 ? 2.6 : 0) * dt;
          c.g.rotation.set(-0.35, yaw, Math.sin(T * 3 + c.ph) * 0.2); c.head.rotation.set(0.2, 0, 0);
          c.wings[0].children[0].rotation.x = c.wings[1].children[0].rotation.x = 0; const flap = Math.sin(T * 24 + c.ph) * 0.95; c.wings[0].rotation.set(0, 0, flap); c.wings[1].rotation.set(0, 0, -flap);
        }
      }
    }
  }

  // ---------------------------------------------------------------- rats : de temps en temps, dans la maison, l'un d'eux file d'un meuble à l'autre
  const ratG = (() => {
    const fur = new THREE.MeshLambertMaterial({ color: 0x2a2320 }), skin = new THREE.MeshLambertMaterial({ color: 0x5a3a36 }), g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 5).scale(0.8, 0.75, 1.5), fur); b.position.y = 0.055;
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 6).rotateX(Math.PI / 2), fur); h.position.set(0, 0.06, 0.13);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.011, 0.22, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.11), skin); tail.position.set(0, 0.05, -0.09);
    g.add(b, h, tail); g.visible = false; scene.add(g); return { g, tail };
  })();
  let rat = null, ratT = 12;
  function startRat() {
    const f = -player.yaw - Math.PI / 2 + rand(-0.5, 0.5), r = rand(2.5, 5), x = player.pos.x + Math.cos(f) * r, z = player.pos.z + Math.sin(f) * r, y = player.pos.y;
    if (!world.locate({ x, y: y + 0.5, z })?.room || !free(x, y, z, 0.1, 0.3)) return false;
    const a = Math.random() * 6.28, dx = Math.cos(a), dz = Math.sin(a), run = (s) => { let d = 0; while (d < 4 && free(x + dx * s * d, y, z + dz * s * d, 0.08, 0.25)) d += 0.12; return d < 4 ? d : -1; };
    const A = run(1), B = run(-1); if (A < 0 || B < 0 || A + B < 1.6) return false;   // il lui faut un abri aux deux bouts
    box.min.set(x - 0.05, y - 0.3, z - 0.05); box.max.set(x + 0.05, y - 0.02, z + 0.05); if (!player.grid.query(box).length && !player.grounded) return false;
    rat = { a: new THREE.Vector3(x - dx * B, y, z - dz * B), b: new THREE.Vector3(x + dx * A, y, z + dz * A), len: A + B, d: 0, stop: Math.random() < 0.5 ? rand(0.3, 0.7) : 2, wait: 0 };
    ratG.g.rotation.y = Math.atan2(dx, dz); sound.rat?.(rat.a); return true;
  }
  function updateRat(dt) {
    if (!rat) { ratG.g.visible = false; if ((ratT -= dt) <= 0) ratT = startRat() ? rand(22, 55) : 0.7; return; }
    if (rat.d / rat.len > rat.stop && rat.wait < 0.7) rat.wait += dt; else rat.d += dt * 3.4;   // il s'arrête parfois pour flairer
    const k = rat.d / rat.len, still = rat.wait > 0 && rat.wait < 0.7;
    ratG.g.visible = true; ratG.g.position.lerpVectors(rat.a, rat.b, Math.min(1, k)); ratG.g.position.y += still ? 0 : Math.abs(Math.sin(T * 38)) * 0.018;
    ratG.g.rotation.x = still ? -0.35 + Math.sin(T * 20) * 0.05 : 0; ratG.tail.rotation.y = Math.sin(T * 16) * 0.5;
    if (k >= 1) rat = null;
  }

  // ---------------------------------------------------------------- feuilles mortes dehors, poussière dedans : autour de la caméra
  const M = 70, B = 7, dot = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), M), motes = [];
  dot.frustumCulled = false; dot.setColorAt(0, c3.set(0xffffff)); scene.add(dot);
  for (let i = 0; i < M; i++) motes.push({ x: rand(0, 2 * B), y: rand(0, 5), z: rand(0, 2 * B), ph: Math.random() * 6 });
  let outside = null;
  const wrap = (a, c) => c - B + ((((a - c + B) % (2 * B)) + 2 * B) % (2 * B));
  function updateMotes(dt) {
    const c = camera.position, out = !world.locate({ x: c.x, y: c.y - 1, z: c.z });
    if (out !== outside) { outside = out; for (let i = 0; i < M; i++) dot.setColorAt(i, c3.set(out ? [0x4a3418, 0x5a4020, 0x33260f][i % 3] : 0x8a8478)); dot.instanceColor.needsUpdate = true; }
    for (let i = 0; i < M; i++) {
      const p = motes[i], g = uGust.value;
      if (out) { p.y -= dt * (0.45 + (i % 5) * 0.09); p.x += dt * (0.5 + 0.5 * Math.sin(T + p.ph)) * g; p.z += dt * 0.35 * Math.sin(T * 0.8 + p.ph) * g; }
      else { p.y += dt * 0.03 * Math.sin(T * 0.5 + p.ph); p.x += dt * 0.05 * Math.sin(T * 0.3 + p.ph); p.z += dt * 0.05 * Math.cos(T * 0.37 + p.ph); }
      const base = out ? 0 : c.y - 1.5, H = out ? 5 : 2.6, y = base + (((p.y % H) + H) % H), x = wrap(p.x, c.x), z = wrap(p.z, c.z), s = i % (out ? 2 : 1) ? 0 : out ? 0.07 : 0.011;
      q.setFromEuler(e.set(T * 1.3 + p.ph, T * 0.9 + p.ph * 2, 0));
      const near = Math.hypot(x - c.x, z - c.z) < 0.7 ? 0 : 1;
      dot.setMatrixAt(i, m4.compose(v.set(x, y, z), out ? q : camera.quaternion, sc.setScalar(s * near)));
    }
    dot.instanceMatrix.needsUpdate = true;
  }

  // la viande frémit doucement quand on s'en approche
  function pulse(drops, dt) {
    for (const d of drops) {
      if (!d.portions && !/^meat/.test(d.it?.id || '')) continue;
      const near = d.pos.distanceTo(player.pos) < 7, m = d.mesh.children[0]; if (!m) continue;
      const s0 = (m.userData.s0 ||= m.scale.clone());
      if (!near) { if (m.userData.pulsing) { m.scale.copy(s0); m.userData.pulsing = false; } continue; }
      m.userData.pulsing = true;
      const b = Math.max(0, Math.sin(T * 3.4 + d.pos.x * 5)) ** 5; m.scale.set(s0.x * (1 + b * 0.05), s0.y * (1 + b * 0.13), s0.z * (1 + b * 0.05));
    }
  }

  const api = {
    tween, burst, toss, take, hop, shake, pulse,
    actors: null,     // () → positions des autres personnages (corbeaux)
    lamps, flocks, get rat() { return rat; }, forceRat: () => { ratT = 0; },   // pour les tests
    update(dt) {
      T += dt; uGust.value = 0.65 + 0.5 * Math.sin(T * 0.23) + 0.3 * Math.sin(T * 0.61 + 1); uWind.value += dt * (0.9 + uGust.value * 0.5);
      for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; w.fn(Math.min(1, w.t / w.dur)); if (w.t >= w.dur) { tweens.splice(i, 1); w.done?.(); } }
      updateBits(dt); updateLamps(dt); updatePendus(); updateFlocks(dt); updateRat(dt); updateMotes(dt);
    },
  };
  return api;
}
