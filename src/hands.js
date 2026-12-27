// Nos mains et l'objet tenu, en vue subjective. Les mains n'apparaissent que pour un geste : ramasser, fouiller, frapper une vitre,
// tirer un volet, nourrir, prier, boire, grimper… Les gestes partent aussi aux autres joueurs (net()), qui les voient sur notre personnage.
//   hands.act('grab' | 'smash' | 'pull' | 'throw' | 'use' | 'pray')   geste bref
//   hands.work = 'rummage' | 'pry' | 'pick' | 'feed' | 'heal' | null  geste continu ([E] maintenu, mini-jeu)
//   hands.sway(held, base, player, dt, t)                              l'objet tenu suit le corps avec un temps de retard
import * as THREE from 'three';

export const ACTS = [null, 'grab', 'smash', 'pull', 'throw', 'use', 'pray'], WORKS = [null, 'rummage', 'pry', 'pick', 'feed', 'heal'];
const DUR = { grab: 0.42, smash: 0.5, pull: 0.6, throw: 0.45, use: 0.85, pray: 1.5 };

export function createHands(camera, role) {
  // toujours présentes mais derrière la caméra au repos : pas de compilation de matière en pleine action
  // si près de la lampe torche, elles seraient toutes blanches : la lumière reçue plafonne en douceur
  const soft = (color) => {
    const m = new THREE.MeshLambertMaterial({ color });
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 d = max(diffuseColor.rgb, vec3(0.004)), l = outgoingLight / d; float k = max(l.r, max(l.g, l.b)); outgoingLight *= 0.9 / (1.0 + k * 0.9) ; }
      #include <opaque_fragment>`); };
    return m;
  };
  const skin = soft(0x8a5c46), cloth = soft(0x4a1512);
  const arms = [-1, 1].map((s) => {
    const g = new THREE.Group(), add = (geo, m, x, y, z, rx = 0, ry = 0, to = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.frustumCulled = false; to.add(o); return o; };
    add(new THREE.BoxGeometry(0.085, 0.03, 0.09), skin, 0, 0, 0);                                                             // paume
    const fingers = [];
    for (let i = 0; i < 4; i++) {   // doigts : ils se plient quand la main se ferme
      const f = new THREE.Group(); f.position.set((i - 1.5) * 0.022, 0, -0.042); g.add(f); fingers.push(f);
      add(new THREE.BoxGeometry(0.018, 0.02, 0.075 - Math.abs(i - 1.4) * 0.01), skin, 0, -0.002, -0.034, 0, 0, f);
    }
    add(new THREE.BoxGeometry(0.02, 0.022, 0.06), skin, -s * 0.05, -0.002, -0.02, 0, s * 0.7);                                 // pouce
    add(new THREE.CylinderGeometry(0.034, 0.045, 0.16, 7).rotateX(Math.PI / 2), skin, 0, -0.012, 0.11, 0.12);
    add(new THREE.CylinderGeometry(0.058, 0.085, 0.36, 8).rotateX(Math.PI / 2), cloth, 0, -0.045, 0.32, 0.16);                  // manche
    g.position.z = 2; camera.add(g);
    return { g, s, fingers, p: new THREE.Vector3(s * 0.28, -0.75, -0.25), r: new THREE.Vector3(), curl: 0.3, tp: new THREE.Vector3(), tr: new THREE.Vector3(), tc: 0.3 };
  });
  let act = null, k = 0, n = 0, code = 0, T = 0, work = null;
  const bell = (u) => Math.sin(Math.min(1, Math.max(0, u)) * Math.PI), ez = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

  // où vont les mains : [x (vers l'extérieur), y, z, inclinaison, lacet, roulis, doigts pliés]
  function pose(a) {
    const s = a.s, right = s > 0, to = (x, y, z, rx = 0, ry = 0, rz = 0, c = 0.3) => { a.tp.set(s * x, y, z); a.tr.set(rx, s * ry, s * rz); a.tc = c; return true; };
    if (act === 'grab') { if (right) return to(0.13, -0.62 + bell(k) * 0.34, -0.3 - bell(k) * 0.32, 0.1, 0.1, 0.2, k < 0.45 ? 0.1 : 1.2); }
    else if (act === 'smash') { if (right) { const w = k < 0.3 ? k / 0.3 : 0, h = k >= 0.3 ? bell((k - 0.3) / 0.7 * 0.8 + 0.2) : 0; return to(0.2 - h * 0.14, -0.4 + h * 0.2, -0.25 + w * 0.12 - h * 0.45, 0.35, 0.15, 0.3, 1.6); } }
    else if (act === 'pull') return to(0.13, 0.06 - ez(k / 0.8) * 0.75, -0.5 + k * 0.08, 1.15 - k * 0.9, 0, 0, 1.4);
    else if (act === 'throw') { if (right) return to(0.2, -0.6 + bell(k) * 0.42, -0.2 - ez(k) * 0.35, 0.5 - k, 0, 0, k < 0.45 ? 1.3 : 0); }
    else if (act === 'use') { if (right) return to(0.18 - bell(k) * 0.12, -0.6 + bell(k * 0.9) * 0.42, -0.36 + bell(k) * 0.06, 0.5 + bell(k) * 0.6, 0.5, 0.2, 1.3); }
    else if (act === 'pray') return to(0.045, -0.75 + bell(k) * 0.52, -0.4, 1.15, 0, 1.45, 0);
    if (work === 'rummage') { const u = T * 7 + (right ? 0 : 2.4); return to(0.16 + Math.sin(u) * 0.07, -0.37 + Math.cos(u * 0.8) * 0.05, -0.5 + Math.cos(u) * 0.09, 0.35, 0.1, Math.sin(u) * 0.25, 0.4 + Math.sin(u * 1.3) * 0.4); }
    if (work === 'pry') { const j = Math.max(0, Math.sin(T * 6)) ** 3; return to(0.19, -0.24 - j * 0.07, -0.52 + j * 0.13 + Math.sin(T * 40) * 0.004, -0.15 + j * 0.2, 0, 0.1, 1.5); }
    if (work === 'pick') return to(0.09 + (right ? 0.02 : 0), -0.3 + Math.sin(T * 5 + s) * 0.008, -0.42 + (right ? Math.sin(T * 9) * 0.014 : 0), 0.15, -0.25, 0.3, 1.1);
    if (work === 'feed') { const j = Math.sin(T * 5) * 0.02; return to(0.11, -0.33 + j, -0.52 - j, 0.25, -0.1, -0.9, 0.5); }
    if (work === 'heal') return to(0.12, -0.38 + Math.sin(T * 4) * 0.04, -0.48, 0.5, -0.1, 0.1, 0.5);
    a.tp.set(s * 0.28, -0.78, -0.25); a.tr.set(0.4, 0, 0); a.tc = 0.3; return false;
  }

  // ---------------------------------------------------------------- l'objet tenu
  let lx = 0, ly = 0, bobX = 0, bobY = 0, lastYaw = null, lastPitch = 0, raise = 0, shown = null, low = 0;
  function sway(held, base, player, dt, t) {
    if (shown !== held.children[0]) { shown = held.children[0]; raise = 1; }   // nouvel objet : il monte depuis le bas de l'écran
    if (lastYaw == null) { lastYaw = player.yaw; lastPitch = player.pitch; }
    let dy = player.yaw - lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const e = (r) => 1 - Math.exp(-dt * r), inv = 1 / Math.max(dt, 0.004);
    lx += (THREE.MathUtils.clamp(dy * inv * 0.012, -0.07, 0.07) - lx) * e(9); ly += (THREE.MathUtils.clamp((player.pitch - lastPitch) * inv * 0.012, -0.05, 0.05) - ly) * e(9);
    lastYaw = player.yaw; lastPitch = player.pitch;
    const mv = Math.min(1, player.speed / 2.4), run = player.running ? 1 : 0;
    bobX += (Math.cos(player.bob) * (0.012 + run * 0.018) * mv - bobX) * e(14); bobY += (-Math.abs(Math.sin(player.bob)) * (0.014 + run * 0.02) * mv - bobY) * e(14);
    raise *= Math.exp(-dt * 9);
    const busy = act && act !== 'use' && act !== 'throw' || work || player.move ? 1 : 0; low += (busy - low) * e(10);
    const u = act === 'use' ? bell(k) : 0, th = act === 'throw' ? bell(k) : 0;
    held.position.set(base.x + lx + bobX - u * 0.1, base.y - ly + bobY + Math.sin(t * 1.7) * 0.004 - raise * 0.35 - low * 0.42 - player.kick * 0.05 + u * 0.12 - run * mv * 0.03, base.z + u * 0.1 - th * 0.25);
    held.rotation.set(raise * 0.9 + ly * 2 + u * 0.7 - th * 0.8 + run * mv * 0.12, lx * 2.2, Math.sin(t * 2) * 0.03 + bobX * 2 - lx * 1.5);
  }

  const api = {
    act(name) { act = name; k = 0; code = ACTS.indexOf(name); n = (n + 1) % 1000; },
    get acting() { return act; },
    get work() { return work; }, set work(w) { work = w; },
    net: () => ({ ...(n ? { gn: n, gk: code } : {}), ...(work ? { wk: WORKS.indexOf(work) } : {}) }),
    sway,
    update(player, dt = 0.016) {
      T += dt;
      cloth.color.setHex(role() === 'exo' ? 0x1c1c24 : 0x4a1512);
      if (act && (k += dt / DUR[act]) >= 1) act = null;
      const m = player.move, on = m && (m.kind === 'climb' || m.kind === 'vault'), mk = on ? m.k || 0 : 0;
      for (const a of arms) {
        const s = a.s, g = a.g;
        if (on) {
          const reach = Math.min(1, mk / 0.22), push = Math.max(0, (mk - 0.3) / 0.7), late = s > 0 ? 0.06 : 0;
          // la main monte sur le rebord, puis reste en place pendant que le corps passe au-dessus
          a.p.set(s * (0.2 + push * 0.07), -0.62 + reach * 0.38 - push * 0.55 - late, -0.42 - reach * 0.12 + push * 0.12);
          a.r.set(0.35 - reach * 0.25 + push * 0.5, -s * 0.18, s * 0.08); a.curl = 0.18;
        } else {
          const vis = pose(a), f = 1 - Math.exp(-dt * (act === 'smash' ? 26 : 15));
          a.p.lerp(a.tp, f); a.r.lerp(a.tr, f); a.curl += (a.tc - a.curl) * f;
          if (!vis && a.p.y < -0.66) { g.position.z = 2; continue; }
        }
        g.position.copy(a.p); g.rotation.set(a.r.x, a.r.y, a.r.z);
        for (const fg of a.fingers) fg.rotation.x = -a.curl;
      }
    },
  };
  return api;
}
