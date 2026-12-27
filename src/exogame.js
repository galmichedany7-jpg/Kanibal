// Jouer l'exorciste (GDD §6) contre des membres de la secte joués par l'ordinateur.
// Outils : 1 crucifix (mêlée → jambe), 2 eau bénite (projectile → œil), 3 sceau de silence (courte portée → bouche).
// Deux coups : à terre. [E] porter le corps, [E] près d'une cage : l'enfermer. Prison : 60 s puis mort (2e : 30 s, 3e : mort).
// Pouvoirs : [Q] prière (révèle la secte proche), [G] ligne de sel (paralyse qui la franchit), [T] le double, bénir la baignoire.
// L'exorciste gagne si toute la secte est morte ou enfermée en même temps, ou si le temps s'écoule.
import * as THREE from 'three';
import { icon, html, say, setHold, setObjective, rosterHTML } from './hudkit.js';
import * as R from './rules.js';
import { makeRng } from './rng.js';
import { Bot } from './bot.js';
import { randomLook, DEFAULT_LOOK, EXO, find, fullLook, crossMesh, applyLook } from './cosmetics.js';
import { loadModel, hasModel } from './models.js';
import { loadCharacter } from './characters.js';
import { cultSpawn, groupAround } from './spawns.js';
import { createMouths } from './mouths.js';
import { createHatch } from './hatch.js';
import { createPallets } from './pallets.js';
import { createChimneys } from './chimney.js';
import { createWater } from './water.js';
import { initialMeat } from './meat.js';
import { segCross, segDist } from './geom.js';
import { snapshot, SNAP_HZ, stateCode } from './remote.js';

const NAMES = ['Frère Anselme', 'Sœur Mathilde', 'Frère Octave', 'Sœur Bénédicte', 'Frère Lucien', 'Sœur Agathe', 'Frère Gaspard', 'Sœur Clémence'];

export function createExoGame({ scene, camera, player, world, sound, seed, nav, grid, difficulty = 'normal', look = DEFAULT_LOOK, cultists = 3, onEnd, lock, unlock, torchOn = () => true, net = null, remotes = null }) {
  // net, remotes : multijoueur. La secte est alors jouée par de vrais joueurs (voir netBot plus bas), sans IA.
  const X = R.EXO;
  const DL = X.levels[difficulty] || X.levels.normal;
  const target = net?.match?.target || Math.round((R.MEAT_TARGET[cultists] || 38) * DL.target);
  const rng = makeRng(seed).fork(31337);
  const shared = makeRng(seed).fork(7177);   // le même hasard que la partie de la secte (game.js) : viande, bouches, trappe, volets
  const $ = (id) => document.getElementById(id);
  const hud = { prompt: $('prompt'), bar: $('hold'), toast: $('toast'), ritual: $('ritual'), tape: $('tape'), battery: $('battery') };
  const tub = world.ritual.pos.clone().add(new THREE.Vector3(0, 0.45, 0));

  const g = {
    role: 'exo', wait: R.START.exoDelay, time: R.DURATION, portions: 0, target, ended: false, ui: null, glitch: 0, torchKill: 0,
    tool: 0, carrying: null, charges: X.water.charges, chargeT: 0,
    cd: { cross: 0, water: 0, seal: 0, pray: 0, salt: 0, double: 0, bless: 0 },
    stats: { caged: 0, blessings: 0, hits: 0, kills: 0 },
    cheats: { freeze: false, infiniteMeat: false, infiniteBattery: true, xray: false, invisible: false },
    lost: { leg: false, eye: false, mouth: false },
  };
  player.speedMul = R.EXO_SPEED; player.canRun = true; player.canJump = true; player.slim = false; player.staminaCfg = null; player.tired = false;
  for (const id of ['stamina', 'wiggle']) document.getElementById(id)?.remove();

  // ---------------------------------------------------------------- viande (posée par terre, la secte la ramasse)
  const meatTpl = { meat: null, meatBig: null };
  const meatMesh = (id) => {
    if (meatTpl[id]) return meatTpl[id].clone(true);
    const s = id === 'meatBig' ? 0.22 : 0.11;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0).scale(1.3, 0.7, 1), new THREE.MeshStandardMaterial({ color: 0x6e1612, roughness: 0.45 }));
    m.position.y = s * 0.6; const grp = new THREE.Group(); grp.add(m); return grp;
  };
  for (const id of ['meat', 'meatBig']) loadModel(R.ITEMS[id].model, { size: R.ITEMS[id].size, tint: 0xb85a50 }).then((m) => {
    if (!m) return; meatTpl[id] = m;
    for (const d of drops) if (d.id === id) { d.mesh.clear(); d.mesh.add(m.clone(true)); }
  }).catch(() => {});
  const drops = [];
  function addMeat(id, p, spot = null, nid = null) {
    const mesh = new THREE.Group(); mesh.add(meatMesh(id));
    mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = Math.random() * 6.28; scene.add(mesh);
    const d = { id, portions: R.ITEMS[id].portions, pos: new THREE.Vector3(p.x, p.y, p.z), mesh, spot, nid, claimed: null };
    drops.push(d); return d;
  }
  function removeMeat(d, remote = false, from = null) { if (net && !remote && d.nid) net.event('take', { nid: d.nid }); { const r = from && remotes?.get(from); if (r?.shown && world.motion) world.motion.take(d.mesh, (o) => o.copy(r.pos).setY(r.pos.y + 1.1)); else scene.remove(d.mesh); } const i = drops.indexOf(d); if (i >= 0) drops.splice(i, 1); for (const b of bots) if (b.target === d) b.target = null; }
  const spots = world.meatSpots.filter((s) => Math.hypot(s.x - tub.x, s.z - tub.z) > R.MEAT.minDistFromTub && nav.nearest(new THREE.Vector3(s.x, s.y, s.z), 1.5) >= 0);
  if (net) for (const m of initialMeat(world, shared)) addMeat(m.id, m.spot, m.spot, m.nid);
  else for (const s of rng.shuffle(spots).slice(0, X.meat.start)) addMeat(rng.next() < R.MEAT.bigChance ? 'meatBig' : 'meat', s, s);
  let respawnT = X.meat.respawn;
  const mouths = createMouths({ world, scene, rng: (net ? shared : rng).fork(55) });   // bouches d'ombre (EQUILIBRAGE.md §1)
  const hatch = createHatch({ scene, nav, sound, rng: (net ? shared : rng).fork(88) });   // la trappe (EQUILIBRAGE.md §12)
  const pallets = net ? createPallets({ world, scene, grid, rng: shared.fork(66) }) : null;   // volets que la secte fait tomber
  const chimneys = createChimneys({ world, scene });   // passages de la secte : on les voit, on les entend
  const pondWater = createWater({ world, scene, player, sound });
  // point de dépôt le plus proche : la baignoire ou une bouche ouverte
  const depotFor = (b) => { const m = mouths.nearest(b.pos); return m && m.pos.distanceTo(b.pos) < tub.distanceTo(b.pos) ? m : null; };

  // ---------------------------------------------------------------- la secte (IA)
  const bots = [];
  // multijoueur : un vrai joueur de la secte, vu comme un membre par le reste de ce fichier. Son état vient du réseau.
  function netBot(r) {
    return {
      remote: r, id: r.id, name: r.name, state: 'seek', carry: null, hits: 0, captures: 0, injuries: r.injuries, punished: 0, revealed: 0,
      downT: 0, prison: 0, cage: null, camp: 0, grace: 0,
      get pos() { return r.pos; },
      eye: (out) => out.copy(r.head),
      setVisible() {}, teleport() {}, stop() {},
    };
  }
  const NET_STATE = { free: 'seek', hidden: 'hidden', down: 'down', carried: 'carried', caged: 'caged', dead: 'dead', escaped: 'dead' };
  function syncBots(dt) {
    for (const b of bots) {
      const r = b.remote;
      b.state = NET_STATE[r.state] || 'seek'; b.escaped = r.state === 'escaped';
      b.cage = r.cage >= 0 ? world.cages[r.cage] : null;
      if (b.state === 'caged' && !b.cage) b.state = 'carried';   // l'instantané arrive juste après
      b.downT = r.extra.dn || 0; b.prison = r.extra.pr || 0; b.hits = r.extra.hn || 0; b.grace = r.extra.gr ? 1 : 0;
      b.captures = net.status.get(r.id)?.captures || 0;
      if (b.revealed > 0) b.revealed -= dt;
    }
    // le membre porté nous a échappé (ou n'a jamais reçu l'ordre) : on ne porte plus personne
    const c = g.carrying;
    if (c) { g.carryT = (g.carryT || 0) + dt; if (c.state !== 'carried' && g.carryT > 1.5) { g.carrying = null; } }
  }
  const botNames = rng.shuffle(NAMES);   // chaque membre a un nom différent
  const den = cultSpawn(world, nav, () => rng.next());
  const denPos = groupAround(nav, den.pos, cultists, () => rng.next());
  if (net) for (const r of remotes.cult) bots.push(netBot(r));
  else for (let i = 0; i < cultists; i++) {
    const p = denPos[i];
    const b = new Bot({ world, nav, grid, scene, kind: 'secte', look: randomLook(() => rng.next()), pos: p, yaw: rng.range(0, 6) });
    Object.assign(b, {
      name: botNames[i % botNames.length], state: 'seek', carry: null, hits: 0, captures: 0, injuries: { leg: false, eye: false, mouth: false },
      think: Math.random(), bad: new Set(), downT: 0, cage: null, prison: 0, fleeT: 0, stun: 0, idleT: 0, revealed: 0, freeing: null, freeT: 0, whisperT: 5 + Math.random() * 10,
    });
    bots.push(b);
  }
  const alive = () => bots.filter((b) => b.state !== 'dead');

  // ---------------------------------------------------------------- outils tenus en main (vue à la première personne)
  if (!camera.parent) scene.add(camera);
  const held = new THREE.Group(); camera.add(held);
  const toolMeshes = [
    (() => { const grp = new THREE.Group(), m = crossMesh(find(EXO.cross, fullLook(look).exo.cross)); m.rotation.x = -Math.PI / 2; m.position.set(0, -0.03, -0.07); m.traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial) { const c = o.material.color.clone(); o.material = new THREE.MeshLambertMaterial({ color: c.multiplyScalar(0.03 / Math.max(c.r, c.g, c.b, 0.12)) }); } }); m.scale.setScalar(0.8); grp.add(m); return grp; })(),   // le crucifix choisi dans « Personnaliser »
    (() => { const grp = new THREE.Group(); grp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.11, 10), new THREE.MeshStandardMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.6, roughness: 0.1 }))); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.05, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a40 })); c.position.y = 0.08; grp.add(c); return grp; })(),
    (() => { const grp = new THREE.Group(); const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8a040, metalness: 0.7, roughness: 0.3, emissive: 0x201000 })); grp.add(disc); return grp; })(),
  ];
  if (hasModel('fiole')) loadModel('fiole', { size: 0.14, axis: 'max', texSize: 128 }).then((m) => { if (m) { m.position.y = -0.06; toolMeshes[1].clear(); toolMeshes[1].add(m); } }).catch(() => {});
  const SWING = 0.46;
  let swing = 0, swings = 0;   // swings : envoyé aux autres joueurs pour montrer le coup
  function refreshHeld() {
    held.clear();
    held.add(toolMeshes[g.tool]);
    held.position.set(0.24, -0.26, -0.48); held.scale.setScalar(0.75);
  }
  refreshHeld();

  // ---------------------------------------------------------------- interface : barre d'outils, pouvoirs, liste de la secte
  const bar = document.createElement('div');
  bar.id = 'exo-bar';
  const power = (k, key, ic, name) => `<div class="pw" data-k="${k}"><span class="disc">${icon(ic)}<em></em></span><kbd>${key}</kbd><span class="nm">${name}</span></div>`;
  bar.innerHTML = power('pray', 'Q', 'pray', 'Prière') + power('salt', 'G', 'salt', 'Sel') + power('double', 'T', 'double', 'Double') + power('bless', 'E', 'bless', 'Bénir') + power('cross', 'Clic', 'crucifix', 'Frapper');
  $('hud').appendChild(bar);
  const roster = document.createElement('div'); roster.id = 'roster'; $('hud').appendChild(roster);
  let toastT = 0;
  function toast(t, d = 3.5) { say(hud.toast, t); hud.toast.classList.add('on'); toastT = d; }
  const mk = (id) => { const e = document.createElement('div'); e.id = id; $('hud').appendChild(e); return e; };
  const flashEl = mk('flash'), tierEl = mk('tier');
  tierEl.innerHTML = '<h2></h2><p></p>';
  let tierTimer = 0;
  function banner(title, sub, dur = 5) {
    tierEl.querySelector('h2').textContent = title; tierEl.querySelector('p').textContent = sub;
    tierEl.classList.remove('on'); void tierEl.offsetWidth; tierEl.classList.add('on');
    clearTimeout(tierTimer); tierTimer = setTimeout(() => tierEl.classList.remove('on'), dur * 1000);
  }
  function flash(c = 'rgba(150,0,0,0.5)') { flashEl.style.background = c; flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on'); }

  // un bruit qui porte (vitre) : on nous dit d'où il vient, et une marque reste sur place quelques secondes
  const noises = [];
  function hearNoise(pos, text) {
    const d = pos.distanceTo(player.pos); if (d > R.WINDOW.noise) return;
    let a = Math.atan2(pos.x - player.pos.x, pos.z - player.pos.z) - (player.yaw + Math.PI); a = Math.atan2(Math.sin(a), Math.cos(a));
    const side = Math.abs(a) < 0.7 ? 'devant vous' : Math.abs(a) > 2.4 ? 'derrière vous' : a > 0 ? 'à gauche' : 'à droite', dy = pos.y - 1 - player.pos.y;
    toast(`${text} ${side}${dy > 2 ? ', plus haut' : dy < -2 ? ', plus bas' : ''} (${Math.round(d)} m).`, 4);
    noises.push({ pos, t: R.WINDOW.mark });
  }

  // marqueurs à travers les murs (prière, double)
  const marks = new THREE.InstancedMesh(new THREE.ConeGeometry(0.18, 0.4, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff3020, depthTest: false, transparent: true, opacity: 0.9 }), 8);
  marks.renderOrder = 999; marks.frustumCulled = false; marks.count = 0; scene.add(marks);
  // quand il porte un corps, l'exorciste voit les cages à travers les murs
  const cageMarks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0x7ac8ff, depthTest: false, transparent: true, opacity: 0.8 }), Math.max(1, (world.cages || []).length));
  cageMarks.renderOrder = 999; cageMarks.frustumCulled = false; cageMarks.count = 0; scene.add(cageMarks);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);

  // ---------------------------------------------------------------- perception de la secte
  const eyeA = new THREE.Vector3(), eyeB = new THREE.Vector3(), fwd = new THREE.Vector3();
  function botSees(b) {
    if (g.cheats.invisible) return false;
    b.eye(eyeA); eyeB.set(player.pos.x, player.pos.y + 1.4, player.pos.z);
    const d = eyeA.distanceTo(eyeB);
    const range = (b.injuries.eye ? 7 : 13) * (torchOn() ? 1.4 : 0.8) * (player.crouching ? 0.6 : 1) * DL.sense;
    if (d > range) return false;
    b.forward(fwd);
    if (d > 3 && eyeB.clone().sub(eyeA).setY(0).normalize().dot(fwd) < -0.1) return false;
    return nav.los(eyeA, eyeB);
  }
  // cachettes où la secte IA peut se glisser (armoires, cercueils, buissons, troncs, meules)
  const HIDE_IN = new Set(['wardrobe', 'coffin', 'bush', 'log', 'hay']);
  const hideSpots = world.searchables.filter((s) => HIDE_IN.has(s.name) && s.inner);
  function fleeFrom(b, from) {
    if (Math.random() < R.HIDE.botHide) {
      let best = null, bd = 14;
      for (const s of hideSpots) {
        if (s.occupant || Math.abs(s.pos.y - b.pos.y) > 1.5 || s.pos.distanceTo(from) < 5) continue;
        const d = s.pos.distanceTo(b.pos);
        if (d < bd && s.pos.distanceTo(from) > d) { bd = d; best = s; }
      }
      if (best && b.goTo(best.pos, true)) { b.state = 'tohide'; b.hideSpot = best; return; }
    }
    b.state = 'flee'; b.fleeT = 4 + Math.random() * 3;
    let best = null, bd = -1;
    for (let k = 0; k < 8; k++) {
      const p = nav.randomPoint(Math.random, b.pos, 22); if (!p) continue;
      const d = p.distanceTo(from) - p.distanceTo(b.pos) * 0.3;
      if (d > bd) { bd = d; best = p; }
    }
    if (best) b.goTo(best, true);
    if (!b.injuries.mouth && Math.random() < 0.6) sound.screech(b.eye(new THREE.Vector3()), 0.35);
  }

  // ---------------------------------------------------------------- comportement de la secte
  function nearestMeat(b) {
    let best = null, bd = 1e9;
    for (const d of drops) {
      if ((d.claimed && d.claimed !== b) || b.bad.has(d)) continue;
      const dd = Math.hypot(d.pos.x - b.pos.x, d.pos.z - b.pos.z) + Math.abs(d.pos.y - b.pos.y) * 3 - d.portions * 2;
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }
  function botUpdate(b, dt, t) {
    if (b.state === 'dead') return;
    b.pose = b.state === 'down' || b.state === 'caged' ? b.state : b.stun > 0 ? 'stunned' : 'stand';
    if (b.revealed > 0) b.revealed -= dt;
    if (b.grace > 0) b.grace -= dt;
    if (b.state !== 'caged') for (const k in b.injT || {}) if (b.injT[k] > 0 && (b.injT[k] -= dt) <= 0 && !b.sac?.[k]) b.injuries[k] = false;   // blessures temporaires
    if (b.hitT > 0 && (b.hitT -= dt) <= 0 && b.state !== 'down' && b.state !== 'carried') b.hits = 0;   // il reprend des forces
    if (b.burst > 0) b.burst -= dt;
    const speedBase = (b.injuries.leg ? 0.65 : 1) * DL.speed * (b.carry?.id === 'meatBig' ? R.MEAT.bigSlow : 1) * (b.grace > 0 ? R.ANTITUNNEL.haste : 1) * (b.burst > 0 ? R.HIT.burstSpeed : 1);
    if (b.state === 'down') {
      b.downT -= dt; b.update(dt, t, 0);
      if (b.downT <= 0) { standUp(b); toast(`${b.name} se relève seul.`); }
      return;
    }
    if (b.state === 'carried') { b.body.pos.copy(player.pos); return; }
    // cachette (v0.8) : il attend, invisible, puis ressort
    if (b.state === 'hidden') {
      if ((b.hideT -= dt) <= 0) { const s = b.hideSpot; b.hideSpot = null; if (s) s.occupant = null; b.setVisible(true); b.state = 'seek'; b.path = null; }
      return;
    }
    if (b.state === 'tohide') {
      const s = b.hideSpot;
      if (!s || s.occupant && s.occupant !== b) { b.state = 'seek'; b.hideSpot = null; }
      else if (b.pos.distanceTo(s.pos) < 1.3 || b.arrived) {
        s.occupant = b; b.state = 'hidden'; b.stop(); b.setVisible(false);
        b.hideT = R.HIDE.botTime[0] + Math.random() * (R.HIDE.botTime[1] - R.HIDE.botTime[0]);
        sound.creak(s.pos, 0.5);
        if (b.carry) { addMeat(b.carry.id, b.pos.clone().setY(b.pos.y + 0.02)); b.carry = null; }
      }
      b.update(dt, t, speedBase);
      return;
    }
    if (b.state === 'caged') {
      b.prison -= dt; b.update(dt, t, 0);
      if (b.prison <= 0) kill(b, 'consumé par la cage');
      return;
    }
    if (b.stun > 0) { b.stun -= dt; b.update(dt, t, 0); return; }

    // voit l'exorciste ?
    if ((b.think -= dt) <= 0) {
      b.think = 0.2 + Math.random() * 0.1;
      if (b.state !== 'flee' && b.state !== 'free' && b.state !== 'escape' && botSees(b)) { fleeFrom(b, player.pos); alertOthers(b); }
    }
    // ligne de sel (v0.9) : testée à chaque image, sur le trajet parcouru (avant, un membre qui courait passait au travers)
    if (b.prevPos && b.state !== 'hidden' && b.prevPos.distanceTo(b.pos) < 3) for (let i = salts.length - 1; i >= 0; i--) {
      const l = salts[i];
      if (l.until < t || Math.abs(b.pos.y - l.a.y) > 1) continue;
      if (segCross(b.prevPos, b.pos, l.a, l.b) || segDist(b.pos, l.a, l.b) < 0.3) {
        b.stun = X.salt.stun; b.stop(); if (b.carry) { addMeat(b.carry.id, b.pos.clone().setY(b.pos.y + 0.02)); b.carry = null; }
        sound.screech(b.pos, 0.6); flash('rgba(240,240,230,0.2)');
        toast(`${b.name} franchit la ligne de sel : paralysé ${X.salt.stun} s !`);
        b.revealed = Math.max(b.revealed || 0, X.salt.stun);
        scene.remove(l.mesh); salts.splice(i, 1);   // le sel brûle : la ligne disparaît
        break;
      }
    }
    (b.prevPos ||= new THREE.Vector3()).copy(b.pos);
    // chuchotements (on entend la secte de près)
    if ((b.whisperT -= dt) <= 0) { b.whisperT = 6 + Math.random() * 14; if (!b.injuries.mouth && b.pos.distanceTo(player.pos) < 18) sound.whisper(b.eye(new THREE.Vector3()), 0.45); }

    switch (b.state) {
      case 'flee':
        if ((b.fleeT -= dt) <= 0 || b.arrived) { b.state = b.carry ? 'deliver' : 'seek'; b.path = null; }
        break;
      case 'seek': {
        // libérer un prisonnier ?
        const hurt = bots.find((o) => o.state === 'down' && !bots.some((x) => x.reviving === o) && o.pos.distanceTo(b.pos) < 30);
        if (hurt && !b.carry && player.pos.distanceTo(hurt.pos) > 10 && Math.random() < dt * 0.5) { b.state = 'revive'; b.reviving = hurt; b.reviveT = 0; b.goTo(hurt.pos, true); break; }
        const pris = bots.find((o) => o.state === 'caged' && !bots.some((x) => x.freeing === o));
        if (pris && !b.carry && Math.random() < dt * DL.rescue) { b.state = 'free'; b.freeing = pris; b.freeT = 0; b.goTo(pris.cage.outside, true); break; }
        if (!b.target || !drops.includes(b.target)) {
          b.target = nearestMeat(b);
          b.tries = 0;
          if (b.target) { b.target.claimed = b; if (!b.goTo(b.target.pos, false)) { b.target.claimed = null; b.bad.add(b.target); b.target = null; } }
          else if (b.arrived) { const p = nav.randomPoint(Math.random, b.pos, 25); if (p) b.goTo(p); }
        } else if (b.distTo(b.target.pos) < 1.1 || (b.arrived && b.distTo(b.target.pos) < 2.7)) {
          b.carry = { id: b.target.id, portions: b.target.portions };
          // dehors, la viande se gagne par une épreuve ; un membre qui la rate est révélé (comme un joueur)
          if (world.locate?.(b.pos) == null && Math.random() < 0.3) {
            b.revealed = R.REVEAL.time; sound.slam(b.pos, 0.6);
            toast(`${b.name} a raté une épreuve dehors : révélé ${R.REVEAL.time} s (marque rouge).`, 3);
          }
          sound.squelch(b.target.pos, 0.4); removeMeat(b.target); b.target = null;
          b.state = 'deliver'; b.depot = depotFor(b); b.goTo(b.depot ? b.depot.pos : tub, false);
        } else if (b.arrived && ((b.tries = (b.tries || 0) + 1) > 3 || !b.goTo(b.target.pos, false))) { b.target.claimed = null; b.bad.add(b.target); b.target = null; b.tries = 0; }
        break;
      }
      case 'deliver': {
        if (b.depot && !b.depot.open) { b.depot = depotFor(b); b.goTo(b.depot ? b.depot.pos : tub, false); }   // la bouche s'est fermée
        const at = b.depot ? b.depot.pos : tub;
        if (b.distTo(at) < 1.8 || (b.arrived && b.distTo(at) < 3.2)) {
          feed(b, b.depot);
          b.state = 'seek'; b.depot = null;
        } else if (b.arrived && !b.goTo(at, false)) b.teleport(nav.randomPoint(Math.random, at, 2) || b.pos);
        break;
      }
      case 'revive': {   // relever un membre à terre (EQUILIBRAGE.md §9)
        const o = b.reviving;
        if (!o || o.state !== 'down') { b.reviving = null; b.state = 'seek'; break; }
        if (b.distTo(o.pos) < 1.3 || (b.arrived && b.distTo(o.pos) < 2.2)) {
          b.stop(); b.lookAt = o.pos; b.reviveT = (b.reviveT || 0) + dt;
          if (b.reviveT >= X.revive) { standUp(o); b.reviving = null; b.state = 'seek'; toast(`${b.name} a relevé ${o.name} !`); }
        } else if (b.arrived) b.goTo(o.pos, true);
        break;
      }
      case 'free': {
        const o = b.freeing;
        if (!o || o.state !== 'caged') { b.freeing = null; b.state = 'seek'; break; }
        if (b.distTo(o.cage.outside) < 1.2 || (b.arrived && b.distTo(o.cage.outside) < 2.5)) {
          b.stop(); b.lookAt = o.cage.pos; b.freeT += dt;
          if (Math.random() < dt * 3) sound.creak(o.cage.lock, 0.5);
          if (b.freeT >= X.freeTime) {
            releaseBot(o, b.pos.clone());
            b.freeing = null; b.state = 'seek';
            toast(`${b.name} a libéré ${o.name} !`); sound.slam(b.pos, 0.6);
          }
        } else if (b.arrived) b.goTo(o.cage.outside, true);
        break;
      }
    }
    b.update(dt, t, b.state === 'flee' ? speedBase * 0.95 : speedBase);
  }
  function alertOthers(src) { for (const o of bots) if (o !== src && o.state === 'seek' && o.pos.distanceTo(src.pos) < 14) fleeFrom(o, player.pos); }
  const compass = (d) => ['au nord', 'au nord-est', "à l'est", 'au sud-est', 'au sud', 'au sud-ouest', "à l'ouest", 'au nord-ouest'][Math.round(((Math.atan2(d.x, -d.z) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
  function feed(b, m = null) {
    if (!b.carry) return;
    const n = b.carry.portions;
    addPortions(n);
    // glas : l'exorciste entend où la secte nourrit le cadavre (EQUILIBRAGE.md §15)
    if (mouths.fed(n) && g.portions < target) {
      sound.clockStrike(1, 0.9);
      const at = m ? m.pos : tub, d = at.clone().sub(player.pos);
      const dir = compass(d);
      banner('UN GLAS SONNE', `La secte nourrit le cadavre ${m ? `par la bouche d'ombre : ${m.name}` : 'à la baignoire'}, ${dir}, à ${Math.round(d.length())} m.`, 3.5);
    }
    sound.squelch(m ? m.pos : tub, 0.8); setTimeout(() => sound.groan(tub, 0.7, 1.6), 300);
    if (player.pos.distanceTo(tub) < 30) toast(`${b.name} nourrit le cadavre (${g.portions} / ${target}).`, 2.5);
    b.carry = null;
    // vers la fin, un membre désespéré se sacrifie
    const parts = ['leg', 'eye', 'mouth'].filter((k) => !b.injuries[k]);
    if (g.time < X.sacrificeBelow && parts.length > 1 && (b.sacs || 0) < R.SACRIFICE.max && Math.random() < 0.35) {
      const part = parts[Math.floor(Math.random() * parts.length)];
      b.injuries[part] = true; b.sacs = (b.sacs || 0) + 1; (b.sac ||= {})[part] = true; addPortions(R.SACRIFICE[part].portions);
      b.revealed = R.REVEAL.time;
      sound.sacrifice(tub); banner('UN SACRIFICE', `${b.name} offre ${{ leg: 'sa jambe', eye: 'son œil', mouth: 'sa bouche' }[part]} au cadavre (+${R.SACRIFICE[part].portions}).`, 4);
    }
  }

  // ---------------------------------------------------------------- frapper, porter, enfermer
  function hitBot(b, part, msg) {
    if (b.state === 'down' || b.state === 'carried' || b.state === 'caged' || b.state === 'dead') return;
    if (net) {   // c'est sa partie qui décide (grâce, nombre de coups) ; on le verra tomber
      net.event('hit', {}, b.id);
      g.stats.hits++; sound.screech(b.eye(new THREE.Vector3()), 0.7); flash('rgba(255,255,255,0.15)');
      toast(b.grace > 0 ? `Le coup glisse sur ${b.name} : sa grâce est épuisée.` : `${msg} ${b.name} est touché.`);
      return;
    }
    if (b.grace > 0) { b.grace = 0; sound.screech(b.eye(new THREE.Vector3()), 0.4); toast(`Le coup glisse sur ${b.name} : sa grâce est épuisée.`); return; }
    g.stats.hits++; b.hits++;
    sound.screech(b.eye(new THREE.Vector3()), b.injuries.mouth ? 0.2 : 0.7); flash('rgba(255,255,255,0.15)');
    if (b.carry) { addMeat(b.carry.id, b.pos.clone().setY(b.pos.y + 0.02)); b.carry = null; }
    b.hitT = R.HIT.recover;
    if (b.hits >= 2) {
      b.state = 'down'; b.downT = X.downTime; b.stop();
      toast(`${b.name} : à terre ! [E] pour porter le corps.`);
      return;
    }
    // v0.8 : un coup ne blesse plus : il faut 2 coups pour mettre à terre. Les blessures, c'est en cage.
    b.burst = R.HIT.burst; b.model?.play('hit');
    toast(`${msg} ${b.name} encaisse un coup (1 / 2) : encore un et c'est à terre.`);
    fleeFrom(b, player.pos);
  }
  function kill(b, why) {
    b.state = 'dead'; b.setVisible(false);
    if (b.carry) b.carry = null;
    g.stats.kills++;
    sound.groan(b.pos, 0.8, 2); smokePuff(b.pos);
    banner('PURIFIÉ', `${b.name} est mort, ${why}.`, 3.5);
    checkWin();
  }
  function standUp(b) { b.state = 'seek'; b.hits = 1; }
  // sortir de cage (libéré par un membre, ou anti-camping) : grâce et vitesse (anti-tunnel, EQUILIBRAGE.md §10)
  function releaseBot(o, at) {
    o.state = 'seek'; o.camp = 0; const c = o.cage; o.cage = null; o.teleport(at || c.outside.clone()); o.hits = 0;
    o.grace = R.ANTITUNNEL.grace;
  }
  function wiggleFree() {
    const b = g.carrying; g.carrying = null; g.wiggleT = 0; g.stunT = R.CARRY.stun;
    const n = nav.nearest(player.pos, 2); const p = n != null ? nav.point(n) : player.pos;
    b.teleport(new THREE.Vector3(p.x, p.y + 0.05, p.z)); b.setVisible(true);
    b.hits = 0; b.grace = R.CARRY.grace;
    fleeFrom(b, player.pos);
    sound.screech(b.eye(new THREE.Vector3()), 0.7); flash('rgba(255,255,255,0.3)');
    banner('ÉCHAPPÉ', `${b.name} vous a échappé. Vous êtes sonné ${R.CARRY.stun} s, et son prochain coup ne comptera pas pendant ${R.CARRY.grace} s.`, 3.5);
  }
  function cageBot(b, cage) {
    if (!net) b.captures++;
    if (g.lastCaged && g.lastCaged !== b) { g.bonusT = R.ANTITUNNEL.bonus; toast(`Un autre membre : vous gagnez de la vitesse pendant ${R.ANTITUNNEL.bonus} s.`, 3); }
    g.lastCaged = b;
    g.carrying = null; player.speedMul = R.EXO_SPEED;
    if (net) {
      net.event('cage', { i: world.cages.indexOf(cage) }, b.id);
      b.camp = 0; g.stats.caged++; sound.slam(cage.lock, 0.9); sound.click();
      toast(`${b.name} est enfermé (${cage.name}). Devant la cage : [1] [2] [3] pour le blesser.`, 4);
      return;
    }
    b.setVisible(true);
    if (b.captures > R.PRISON.times.length) { b.teleport(cage.inside.clone()); kill(b, 'à sa troisième capture'); return; }
    b.state = 'caged'; b.cage = cage; b.prison = R.PRISON.times[b.captures - 1] * DL.prison;
    b.teleport(cage.inside.clone()); b.hits = 0;
    g.stats.caged++;
    sound.slam(cage.lock, 0.9); sound.click();
    toast(`${b.name} est enfermé : ${Math.round(b.prison)} s avant la purification.`);
    checkWin();
  }
  function checkWin() {
    const free = bots.filter((b) => b.state !== 'dead' && b.state !== 'caged');
    if (bots.length === 1 && bots[0].state === 'caged') return;   // un membre seul garde sa chance : la serrure, ou la purification
    if (!free.length && !g.ended) { banner('LA SECTE EST BRISÉE', 'Tous ses membres sont morts ou enfermés.', 4); g.winning = 3.5; g.won = true; }
  }

  // ---------------------------------------------------------------- projectiles d'eau bénite, sel, double, fumée
  let shots = [];
  const salts = [];
  let double = null, doubleModel = null, doubleSeen = 0;
  loadCharacter('exorciste').then((c) => { if (c) { doubleModel = c; applyLook(c, look); c.root.visible = false; scene.add(c.root); } }).catch(() => {});
  const smokes = [];
  function smokePuff(p, life = 2, size = 1) {
    for (let k = 0; k < 14; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x404040, transparent: true, opacity: 0.6, depthWrite: false }));
      sp.position.set(p.x + (Math.random() - 0.5), p.y + Math.random() * 1.6, p.z + (Math.random() - 0.5)); sp.scale.setScalar((0.6 + Math.random() * 0.6) * size);
      sp.userData.life = life + Math.random(); sp.userData.rise = life > 3 ? 0 : 0.4; scene.add(sp); smokes.push(sp);
    }
  }

  // ---------------------------------------------------------------- actions de l'exorciste
  const P3 = (p) => [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)];
  let saltSeq = 0;
  const sendDouble = () => net?.event('double', double ? { on: 1, pos: P3(double.pos), yaw: +double.yaw.toFixed(2) } : { on: 0 });
  const camPos = new THREE.Vector3(), camDir = new THREE.Vector3();
  function inFront(b, range, cone) {
    camera.getWorldPosition(camPos); camera.getWorldDirection(camDir);
    const c = new THREE.Vector3(b.pos.x, b.pos.y + 1.1, b.pos.z), v = c.clone().sub(camPos), d = v.length();
    if (d > range || b.state === 'hidden') return false;
    return v.normalize().dot(camDir) > cone && nav.los(camPos, c);
  }
  // Blesser un membre EN CAGE (v0.8) : l'outil en main choisit la blessure. Une par capture.
  // v0.9 : un seul outil en main (le crucifix). Devant la cage : [1] jambe, [2] œil, [3] bouche.
  function cagedNear() {
    let best = null, bd = 2.8;
    for (const b of bots) {
      if (b.state !== 'caged') continue;
      const d = Math.hypot(b.pos.x - player.pos.x, b.pos.z - player.pos.z);
      if (d < bd && Math.abs(b.pos.y - player.pos.y) < 1.5) { bd = d; best = b; }
    }
    return best;
  }
  function punishCaged(idx) {
    const best = cagedNear();
    if (!best) return false;
    const part = ['leg', 'eye', 'mouth'][idx];
    if ((best.punished || 0) >= best.captures * R.INJURY.perCapture) { toast(`${best.name} a déjà reçu sa blessure pour cette capture.`); return true; }
    if (best.injuries[part]) { toast(`${best.name} a déjà ${{ leg: 'la jambe brisée', eye: "l'œil brûlé", mouth: 'la bouche scellée' }[part]}. Choisissez une autre blessure.`); return true; }
    if (net) net.event('injure', { part }, best.id);
    best.injuries[part] = true; (best.injT ||= {})[part] = R.INJURY.time; best.punished = (best.punished || 0) + 1;
    swing = SWING; swings++; sound.screech(best.eye(new THREE.Vector3()), best.injuries.mouth && part !== 'mouth' ? 0.2 : 0.8); flash('rgba(160,0,0,0.25)');
    if (part === 'eye') sound.splash(best.eye(new THREE.Vector3())); else if (part === 'mouth') sound.whisper(null, 0.8);
    g.stats.injuries = (g.stats.injuries || 0) + 1;
    toast(`${best.name} : ${{ leg: 'jambe brisée (il ne court plus)', eye: 'œil brûlé (il voit moins loin)', mouth: 'bouche scellée (il ne parle plus)' }[part]} pendant ${R.INJURY.time} s après sa sortie.`);
    return true;
  }
  // v0.9 : un seul outil en main, le crucifix (clic). 2 coups = à terre. Les blessures se font devant la cage ([1] [2] [3]).
  function useTool() {
    if (g.carrying || g.ended || g.cd.cross > 0 || g.stunT > 0) return;
    g.cd.cross = X.cross.cd; swing = SWING; swings++; sound.stomp(player.pos, 0.4);
    const b = bots.find((o) => inFront(o, X.cross.range, 0.75));
    if (b) hitBot(b, 'leg', 'Coup de crucifix !');
  }
  function pray() {
    if (g.cd.pray > 0) { toast(`Prière : encore ${Math.ceil(g.cd.pray)} s.`); return; }
    g.cd.pray = X.pray.cd; player.hands?.act('pray'); net?.event('prayer', { pos: P3(player.pos) }); sound.whisper(null, 1); flash('rgba(255,230,180,0.2)');
    let n = 0;
    for (const b of bots) if (b.state !== 'dead' && b.pos.distanceTo(player.pos) < X.pray.range) { b.revealed = X.pray.show; n++; }
    toast(n ? `La prière révèle ${n} membre${n > 1 ? 's' : ''} de la secte.` : 'Personne dans les environs.');
  }
  function salt() {
    if (g.cd.salt > 0) { toast(`Ligne de sel : encore ${Math.ceil(g.cd.salt)} s.`); return; }
    g.cd.salt = X.salt.cd; player.hands?.act('throw');
    const f = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
    const c = player.pos.clone().addScaledVector(f, 1.2);
    const a = c.clone().addScaledVector(r, -X.salt.len / 2), b = c.clone().addScaledVector(r, X.salt.len / 2);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(X.salt.len, 0.025, 0.18), new THREE.MeshStandardMaterial({ color: 0xf4f4ec, roughness: 1, emissive: 0x303028 }));
    mesh.position.copy(c).setY(player.pos.y + 0.012); mesh.rotation.y = player.yaw; scene.add(mesh);
    const id = `sel${++saltSeq}`;
    salts.push({ id, a, b, mesh, until: tNow + X.salt.time });
    net?.event('salt', { id, a: P3(a), b: P3(b), until: Math.round(net.now() + X.salt.time * 1000) });
    sound.rummage(c); toast('Ligne de sel tracée : qui la franchit est paralysé.');
  }
  function doDouble() {
    if (double || !(g.cd.double > 0)) player.hands?.act('pray');
    if (double) {   // échanger : on reprend le corps du double
      const p = double.pos.clone(), yaw = double.yaw;
      double.pos.copy(player.pos); double.yaw = player.yaw;
      player.teleport(p, yaw);
      if (doubleModel) { doubleModel.root.position.copy(double.pos); doubleModel.root.rotation.y = double.yaw + Math.PI; }
      sound.whisper(null, 0.7); flash('rgba(255,255,255,0.3)'); sendDouble();
      return;
    }
    if (g.cd.double > 0) { toast(`Double : encore ${Math.ceil(g.cd.double)} s.`); return; }
    double = { pos: player.pos.clone(), yaw: player.yaw, until: tNow + X.double.time };
    if (doubleModel) { doubleModel.root.visible = true; doubleModel.root.position.copy(double.pos); doubleModel.root.rotation.y = double.yaw + Math.PI; doubleModel.update(0, 0, 0); }
    sendDouble(); toast('Votre double veille ici. [T] pour échanger de corps.');
  }
  function endDouble() { double = null; g.cd.double = X.double.cd; if (doubleModel) doubleModel.root.visible = false; sendDouble(); }

  function addPortions(n) {
    g.portions = Math.max(0, Math.min(target, g.portions + n));
    world.setCorpseProgress?.(g.portions / target);
    if (g.portions >= target && !g.ended && g.winning === undefined) {
      banner('LE CORPS SE RELÈVE', 'Le rituel est accompli. Vous avez échoué.', 4);
      sound.groan(tub, 1.2, 3.5); sound.clockStrike(6, 0.8);
      world.corpseAgitation = 3; world.flickerBoost = 3;
      g.winning = 3.5; g.won = false;
    }
  }

  // ---------------------------------------------------------------- cible visée ([E])
  function findTarget() {
    camera.getWorldPosition(camPos); camera.getWorldDirection(camDir);
    if (g.carrying) {
      const cage = (world.cages || []).find((c) => c.outside.distanceTo(player.pos) < 2.2);
      return cage ? { type: 'cage', cage } : null;
    }
    for (const b of bots) if (b.state === 'down' && b.pos.distanceTo(player.pos) < 2.2) return { type: 'body', b };
    const dTub = tub.distanceTo(camPos);
    if (dTub < 2.6) return { type: 'tub' };
    const mo = mouths.nearest(camPos, 2.6); if (mo) return { type: 'mouth', m: mo };
    { let hs = null, hd = 2.3; for (const s of hideSpots) { const d = s.pos.distanceTo(camPos); if (d < hd) { hd = d; hs = s; } } if (hs) return { type: 'hidespot', s: hs }; }
    if (hatch.open && hatch.pos.distanceTo(player.pos) < 2.2) return { type: 'hatch' };
    for (const d of drops) if (d.pos.distanceTo(player.pos) < 1.8 && d.pos.clone().sub(camPos).normalize().dot(camDir) > 0.85) return { type: 'meat', d };
    return null;
  }
  let hold = 0, holdKey = null;
  function setPrompt(t) {
    let s = '';
    if (t?.type === 'body') s = `[E] Porter ${t.b.name}`;
    else if (t?.type === 'cage') s = `[E] Enfermer ${g.carrying.name} dans la cage`;
    else if (t?.type === 'tub') s = g.cd.bless > 0 ? `La baignoire… (bénir dans ${Math.ceil(g.cd.bless)} s)` : '[E] Bénir la baignoire (maintenir) : −3 portions';
    else if (t?.type === 'meat') s = '[E] Bénir la viande (elle pourrit)';
    else if (t?.type === 'hatch') s = '[E] Refermer la trappe (maintenir)';
    else if (t?.type === 'hidespot') s = `[E] Fouiller ${R.SEARCHABLE[t.s.name]} (quelqu'un s'y cache ?)`;
    else if (t?.type === 'mouth') s = `[E] Sceller la bouche d'ombre (maintenir) : fermée ${R.MOUTHS.sealFor} s`;
    if (!s && !g.carrying) {
      const c = bots.find((b) => b.state === 'caged' && Math.hypot(b.pos.x - player.pos.x, b.pos.z - player.pos.z) < 2.8 && Math.abs(b.pos.y - player.pos.y) < 1.5);
      if (c) s = (c.punished || 0) >= c.captures * R.INJURY.perCapture ? `${c.name} est en cage (blessure déjà infligée).`
        : `Blesser ${c.name} : [1] crucifix → jambe brisée · [2] eau bénite → œil brûlé · [3] sceau → bouche scellée`;
    }
    else if (g.carrying && net) s = `Vous portez ${g.carrying.name}, qui se débat. Vite, une cage (${nearestCageName()}).`;
    else if (g.carrying) s = `Vous portez ${g.carrying.name} : ${Math.max(0, Math.ceil(X.wiggle - g.wiggleT))} s avant qu'il ou elle se dégage. Vite, une cage (${nearestCageName()}).`;
    else if (g.stunT > 0) s = `Sonné… ${g.stunT.toFixed(1)} s`;
    if (g.campWarn > 0.25) s += `${s ? '\n' : ''}Vous restez trop près (anti-camping) : ${Math.round(g.campWarn * 100)} %`;
    say(hud.prompt, s);
  }
  function nearestCageName() {
    let best = null, bd = 1e9;
    for (const c of world.cages || []) { const d = c.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = c; } }
    return best ? `${best.name}, ${Math.round(bd)} m` : 'aucune';
  }

  // ---------------------------------------------------------------- HUD
  const STATE = { seek: 'Libre', deliver: 'Porte de la viande', flee: 'Fuit', free: 'Libère un prisonnier', revive: 'Relève un membre', tohide: 'Va se cacher', hidden: 'Caché', escape: 'Fuit par la trappe', down: 'À terre', carried: 'Porté', caged: 'En cage', dead: 'Mort' };
  function drawHud() {
    setObjective({ time: g.time, frozen: g.cheats.freeze, portions: g.portions, target, label: 'Rituel de la secte' });
    for (const k of ['pray', 'salt', 'double', 'bless', 'cross']) {
      const el = bar.querySelector(`[data-k="${k}"]`), cd = Math.max(0, g.cd[k] || 0), max = X[k]?.cd || 1;
      el.style.setProperty('--k', (1 - Math.min(1, cd / max)).toFixed(3));   // anneau qui se remplit pendant la recharge
      html(el.querySelector('em'), cd > 0.95 ? `${Math.ceil(cd)}` : '');
      el.classList.toggle('ready', cd <= 0);
    }
    bar.querySelector('[data-k="double"]').classList.toggle('active', !!double);
    html(roster, rosterHTML(bots.map((b) => {
      const hid = net && b.state === 'hidden', st = hid ? 'seek' : b.state;   // en ligne, on ne dit pas qui est caché
      return {
        name: b.name, state: b.escaped ? 'escaped' : st, left: net && b.remote.left, captures: b.captures, injuries: ['leg', 'eye', 'mouth'].filter((k) => b.injuries[k]),
        note: net && b.remote.left ? 'Parti' : b.escaped ? 'Évadé' : STATE[st] || st,
        secs: b.state === 'caged' ? Math.ceil(b.prison) : b.state === 'down' ? Math.ceil(b.downT) : null,
      };
    })));
  }

  // ---------------------------------------------------------------- départ
  setTimeout(() => banner("L'EXORCISTE", `${cultists} membre${cultists > 1 ? 's' : ''} de la secte nourri${cultists > 1 ? 'ssent' : 't'} le cadavre (${world.ritual.room}, ${world.ritual.building}). Frappez-les, enfermez-les, bénissez la baignoire. Vous avez 15 minutes.`, 8), 1200);
  let tNow = 0;

  // ---------------------------------------------------------------- multijoueur
  const propMesh = (kind) => {   // objets posés par la secte (piège, lanterne, boîte à musique)
    const grp = new THREE.Group(), it = R.ITEMS[kind];
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.6, metalness: 0.4 })); m.position.y = 0.03; grp.add(m);
    if (it?.model) loadModel(it.model, { size: it.size }).then((x) => { if (x) { grp.clear(); grp.add(x.clone(true)); } }).catch(() => {});
    return grp;
  };
  const trapped = (tr) => {   // l'exorciste marche dans un piège à loup de la secte
    tr.armed = false; if (tr.mesh) tr.mesh.rotation.x = 0.3;
    g.stunT = R.HUNTER.trapStun; net.event('trapGone', { pos: P3(tr.pos) });
    sound.slam(tr.pos, 0.9); sound.screech(null, 0.8); flash('rgba(160,0,0,0.7)');
    banner('PRIS AU PIÈGE', `Un piège à loup de la secte : bloqué ${R.HUNTER.trapStun} s.`, 3);
  };
  const self = { active: true, get pos() { return player.pos; }, get carrying() { return !!g.carrying; }, stun: (s) => { g.stunT = Math.max(g.stunT || 0, s); } };
  let snapT = 0;
  function netUpdate(dt, t) {
    syncBots(dt);
    if ((snapT -= dt) <= 0) {
      snapT = 1 / SNAP_HZ;
      net.send(snapshot(net, player, { st: stateCode('free'), to: torchOn() ? 1 : 0, sw: swings, ...(g.carrying ? { cy: g.carrying.id } : {}), ...(g.blessing ? { bl: 1 } : {}) }));
    }
    if (g.wait > 0 || g.winning !== undefined) return;
    pallets.update(dt, self, (p) => { sound.slam(p.pos, 0.9); toast('Vous fracassez le volet.', 2); net.event('palletBreak', { i: pallets.list.indexOf(p) }); });
    for (const tr of world.traps || []) {
      if (tr.armT > 0) { tr.armT -= dt; continue; }
      if (tr.armed && Math.hypot(player.pos.x - tr.pos.x, player.pos.z - tr.pos.z) < 0.6 && Math.abs(player.pos.y - tr.pos.y) < 0.6) trapped(tr);
    }
  }
  if (net) {
    const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const props = new Set();
    const of = (id) => bots.find((b) => b.id === id);
    const setTotal = (n) => { g.portions = n; world.setCorpseProgress?.(n / target); };
    const setHatch = (st) => {
      if (st === 'open' && hatch.openUp()) banner("LA TRAPPE S'OUVRE", "La secte peut s'enfuir par une trappe, quelque part dans le domaine. Trouvez-la et refermez-la ([E] maintenu).", 5);
      if (st === 'closed') hatch.close();
    };
    net.on('portions', (m) => {
      setTotal(m.total);
      if (m.bell && m.total < target) {   // glas : où la secte a-t-elle nourri le cadavre ?
        const b = of(m.by), mo = b && mouths.list.find((x) => x.pos.distanceTo(b.pos) < 4), at = mo ? mo.pos : tub, d = at.clone().sub(player.pos);
        sound.clockStrike(1, 0.9);
        banner('UN GLAS SONNE', `La secte nourrit le cadavre ${mo ? `par la bouche d'ombre : ${mo.name}` : 'à la baignoire'}, ${compass(d)}, à ${Math.round(d.length())} m.`, 3.5);
      }
    });
    net.on('state', (m) => { setTotal(m.portions); if (m.hatch !== 'hidden') setHatch(m.hatch); });
    net.on('hatch', (m) => setHatch(m.state));
    net.on('status', (m) => {
      const b = of(m.id); if (!b) return;
      if (m.state === 'down') { toast(`${b.name} : à terre ! [E] pour le charger sur l'épaule.`); sound.screech(b.pos, 0.6); }
      if (m.state === 'dead') { g.stats.kills++; sound.groan(b.pos, 0.8, 2); smokePuff(b.pos); banner('PURIFIÉ', `${b.name} est mort.`, 3); if (g.carrying === b) g.carrying = null; }
      if (m.state === 'escaped') { g.escapedName = b.name; banner("LA SECTE S'ENFUIT", `${b.name} s'est glissé dans la trappe.`, 3.5); }
    });
    net.on('clock', (m) => { toast(`La secte ralentit le temps : le rituel dure ${R.EFFECTS.watch} s de plus.`, 4); sound.clockStrike(1, 0.6); });
    net.on('left', (m) => { const b = of(m.id); if (b) { if (g.carrying === b) g.carrying = null; toast(`${b.name} a quitté la partie.`); } });
    net.on('end', (m) => {
      if (g.ended || g.winning !== undefined) return;
      g.why = m.reason; g.won = m.winner === 'exo'; g.draw = m.winner === 'draw'; g.carrying = null;
      banner(g.won ? 'LA SECTE EST BRISÉE' : g.draw ? 'MATCH NUL' : 'LE CORPS SE RELÈVE', R.END_REASON[m.reason] || '', 3.5);
      if (m.reason === 'ritual') { sound.groan(tub, 1.2, 3.5); sound.clockStrike(6, 0.8); world.corpseAgitation = 3; world.flickerBoost = 3; }
      g.winning = 3.5;
    });
    net.on('e', (e) => {
      if (g.ended) return;
      const b = of(e.from), snd = e.r ? null : sound;   // e.r : rattrapage après une coupure
      switch (e.k) {
        case 'take': { const d = drops.find((x) => x.nid === e.nid); if (d) removeMeat(d, true, e.r ? null : e.from); break; }
        case 'drop': if ((e.it?.id === 'meat' || e.it?.id === 'meatBig') && !drops.some((d) => d.nid === e.nid)) addMeat(e.it.id, { x: e.pos[0], y: e.pos[1], z: e.pos[2] }, null, e.nid); { const d = drops.at(-1); if (d?.nid === e.nid && !e.r && !(e.spot >= 0)) world.motion?.toss(d.mesh, d.mesh.position.clone().add(new THREE.Vector3(0, 1.1, 0))); } break;
        case 'escape':
          if (g.carrying !== b || !b) break;
          g.carrying = null; g.stunT = R.CARRY.stun;
          sound.screech(b.eye(new THREE.Vector3()), 0.7); flash('rgba(255,255,255,0.3)');
          banner('ÉCHAPPÉ', `${b.name} vous a échappé. Vous êtes sonné ${R.CARRY.stun} s, et son prochain coup ne comptera pas pendant ${R.CARRY.grace} s.`, 3.5);
          break;
        case 'reveal': if (b) { b.revealed = R.REVEAL.time; toast(`${b.name} s'est trahi : révélé ${R.REVEAL.time} s (marque rouge).`, 3); sound.clockStrike(1, 0.5); } break;
        case 'saltHit': {
          const i = salts.findIndex((l) => l.id === e.id); if (i >= 0) { scene.remove(salts[i].mesh); salts.splice(i, 1); }
          if (b) { b.revealed = Math.max(b.revealed, X.salt.stun); sound.screech(b.pos, 0.6); toast(`${b.name} franchit la ligne de sel : paralysé ${X.salt.stun} s !`); }
          break;
        }
        case 'prop': {
          if (!R.ITEMS[e.kind] || (e.r && (e.kind === 'musicbox' || props.has(e.pos.join())))) break;
          props.add(e.pos.join());
          const m = propMesh(e.kind), pos = V3(e.pos); m.position.copy(pos); scene.add(m);
          if (e.kind === 'trap') (world.traps ||= []).push({ pos, mesh: m, armed: true, armT: R.FRIENDLY_FIRE.arm, cult: true });
          else if (e.kind === 'lantern') world.addLight({ x: pos.x, y: pos.y + 0.45, z: pos.z }, R.LANTERN);
          else if (e.kind === 'musicbox') sound.musicbox({ x: pos.x, y: pos.y + 0.2, z: pos.z }, R.EFFECTS.musicbox);
          break;
        }
        case 'trapGone': for (const tr of world.traps || []) if (tr.armed && tr.pos.distanceTo(V3(e.pos)) < 0.2) { tr.armed = false; tr.mesh.rotation.x = 0.3; world.motion?.hop(tr.mesh); } break;
        case 'trapArm': for (const tr of world.traps || []) if (!tr.armed && tr.pos.distanceTo(V3(e.pos)) < 0.2) { tr.armed = true; tr.armT = R.FRIENDLY_FIRE.arm; tr.mesh.rotation.x = 0; snd?.creak(tr.pos, 0.6); } break;
        case 'lockFail': { const c = world.cages?.[e.c]; if (c && !e.r) { snd.slam(c.lock, 0.7); if (c.lock.distanceTo(player.pos) < R.HUNTER.noise.lockFail) toast('Un crochet ripe dans une serrure : quelqu’un tente de sortir de sa cage.', 2.5); } break; }
        case 'chimney': for (const i of [e.a, e.b]) { const c = chimneys.list[i]; if (c && !e.r) { snd.rummage(c.pos); smokePuff(c.front.clone().setY(c.floor + 0.4), 3, 0.9); } } break;
        case 'smoke': { const p = V3(e.pos); for (let k = 0; k < 4; k++) smokePuff(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)), R.EFFECTS.incense, 2.4); break; }
        case 'window': { const w = world.windows?.[e.i]; if (w && !w.broken) { w.broken = true; w.box.off = true; { const b = w.box.clone(); b.noClimb = true; grid.dyn.add(b); } world.breakGlass?.(w); snd?.shatter(w.pos.clone().setY(w.y + 1.5), 1); if (!e.r) hearNoise(w.pos.clone().setY(w.y + 1), 'Une vitre se brise'); } break; }
        case 'pallet': {
          const pl = pallets.list[e.i]; if (!pl || pl.state !== 'up') break;
          const hit = pallets.under(pl, player.pos);
          pallets.dropRemote(pl); snd?.slam(pl.pos, 1, 6);
          if (hit) { pallets.pushOut(pl, player); g.stunT = R.PALLET.stun; flash('rgba(160,0,0,0.6)'); banner('SONNÉ', `Un volet s'abat sur vous : sonné ${R.PALLET.stun} s. Marchez contre le volet pour le casser.`, 3); }
          break;
        }
        case 'palletBreak': { const pl = pallets.list[e.i]; if (pl) { pallets.destroy(pl); snd?.slam(pl.pos, 0.9, 6); } break; }
        case 'mouths': if (e.r) mouths.setOpen(e.open); break;
      }
    });
    if (net.match?.portions) setTotal(net.match.portions);
    if (net.match?.hatch === 'open') setHatch('open');
  }

  const api = {
    save: () => ({ pos: P3(player.pos), yaw: player.yaw, cd: g.cd, stats: g.stats }),
    restore(s) { if (!s) return; player.teleport(new THREE.Vector3(...s.pos), s.yaw); Object.assign(g.cd, s.cd); Object.assign(g.stats, s.stats); },
    state: g, drops, bots, pallets, hatch,
    get ui() { return g.ui; },
    get frozen() { return g.wait > 0; },
    get glitch() { return g.glitch; },
    get torchKilled() { return false; },
    get hunter() { return null; },
    get acts() { return null; },
    update(dt, t, input) {
      tNow = t;
      if (toastT > 0 && (toastT -= dt) <= 0) hud.toast.classList.remove('on');
      if (g.ended) return;
      pondWater.update(dt, t);
      if (g.winning !== undefined) { if (net) netUpdate(dt, t); if ((g.winning -= dt) <= 0) end(); drawHud(); return; }
      if (net) netUpdate(dt, t);
      if (net) g.time = net.timeLeft(); else if (!g.cheats.freeze) g.time -= dt;
      if (!net && g.time <= 0) {
        // EQUILIBRAGE.md §11 : l'exorciste ne gagne au temps que s'il a enfermé ou purifié au moins la moitié de la secte
        g.time = 0;
        const got = bots.filter((b) => b.state === 'dead' || b.captures > 0).length;
        if (got >= Math.ceil(bots.length * R.ENDGAME.captureShare)) { g.won = true; banner("L'AUBE SE LÈVE", `Le rituel a échoué. ${got} membre(s) sur ${bots.length} ont connu la cage.`, 4); }
        else { g.won = false; g.draw = true; banner('MATCH NUL', `Le rituel a échoué, mais vous n'avez enfermé que ${got} membre(s) sur ${bots.length}.`, 4); }
        g.winning = 3; return;
      }
      // la trappe : quand il ne reste qu'un membre vivant (EQUILIBRAGE.md §12)
      if (!net && hatch.state === 'hidden' && bots.length > 1 && bots.filter((b) => b.state !== 'dead').length === 1) {
        hatch.openUp(); banner('LA TRAPPE S\'OUVRE', 'Le dernier membre de la secte peut s\'enfuir par une trappe. Trouvez-la et refermez-la ([E] maintenu).', 5);
      }
      hatch.update(dt);
      if (!net && hatch.open) for (const b of bots) {
        if (b.state === 'dead' || b.state === 'caged' || b.state === 'down' || b.state === 'carried') continue;
        if (b.state === 'hidden' || b.state === 'tohide') { if (b.hideSpot) b.hideSpot.occupant = null; b.hideSpot = null; b.setVisible(true); }
        if (b.state !== 'escape') { b.state = 'escape'; b.carry = null; b.goTo(hatch.pos, true); }
        if (b.pos.distanceTo(hatch.pos) < 1.2) { b.setVisible(false); b.state = 'dead'; g.draw = true; g.escapedName = b.name; banner('LA SECTE S\'ENFUIT', `${b.name} s'est glissé dans la trappe.`, 4); g.winning = 3; return; }
        else if (b.arrived) b.goTo(hatch.pos, true);
      }
      if (net) {   // tout le monde charge, puis la secte a quelques secondes d'avance
        const at = net.match?.startAt;
        g.wait = at ? Math.max(0, R.START.exoDelay - (net.now() - at) / 1000) : R.START.exoDelay;
        if (g.wait > 0) { say(hud.prompt, at ? `La secte s'est enfermée dans le manoir… vous entrez dans ${Math.ceil(g.wait)} s` : 'En attente des autres joueurs…'); drawHud(); return; }
      }
      if (g.wait > 0) { g.wait -= dt; for (const b of bots) botUpdate(b, dt, t); say(hud.prompt, `La secte s'est enfermée dans le manoir… vous entrez dans ${Math.ceil(g.wait)} s`); drawHud(); return; }
      for (const k in g.cd) if (g.cd[k] > 0) g.cd[k] -= dt * (g.time < 120 ? 1.25 : 1);   // GDD : les 2 dernières minutes accélèrent ses recharges
      if (g.charges < X.water.charges && (g.chargeT += dt) > X.water.refill) { g.chargeT = 0; g.charges++; }
      // viande qui réapparaît
      if (!net && (respawnT -= dt) <= 0) {
        respawnT = X.meat.respawn * DL.respawn;
        if (drops.length < X.meat.max) { const free = spots.filter((s) => !drops.some((d) => d.spot === s)); if (free.length) { const s = free[Math.floor(Math.random() * free.length)]; addMeat(Math.random() < R.MEAT.bigChance ? 'meatBig' : 'meat', s, s); } }
      }
      if (!net) for (const b of bots) botUpdate(b, dt, t);
      // eau bénite
      for (const s of shots) {
        s.v.y -= 6 * dt; s.m.position.addScaledVector(s.v, dt); s.life -= dt;
        for (const b of bots) {
          if (b.state === 'dead' || b.state === 'caged' || b.state === 'down') continue;
          if (s.m.position.distanceTo(b.eye(new THREE.Vector3()).setY(b.pos.y + 1.2)) < 0.6) { hitBot(b, 'eye', 'Eau bénite au visage !'); s.life = 0; break; }
        }
      }
      shots = shots.filter((s) => { if (s.life > 0) return true; scene.remove(s.m); return false; });
      for (let i = salts.length - 1; i >= 0; i--) if (salts[i].until < t) { scene.remove(salts[i].mesh); salts.splice(i, 1); }
      for (let i = smokes.length - 1; i >= 0; i--) { const sp = smokes[i]; sp.userData.life -= dt; sp.position.y += dt * sp.userData.rise; sp.material.opacity = Math.min(0.8, Math.max(0, sp.userData.life / 3)); if (sp.userData.life <= 0) { scene.remove(sp); smokes.splice(i, 1); } }
      // le double : il alerte quand il voit la secte
      if (double) {
        if (doubleModel) doubleModel.root.visible = double.pos.distanceTo(player.pos) > 0.8;   // on ne voit pas l'intérieur du double
        if (t > double.until) endDouble();
        else if ((doubleSeen -= dt) <= 0) {
          doubleSeen = 0.5;
          const e = double.pos.clone().setY(double.pos.y + 1.6);
          for (const b of bots) if (b.state !== 'dead' && b.state !== 'caged' && b.pos.distanceTo(double.pos) < 14 && nav.los(e, b.eye(new THREE.Vector3()))) {
            if (b.revealed <= 0) toast(`Votre double voit ${b.name} !`, 2); b.revealed = 3;
          }
        }
      }
      // marqueurs
      let n = 0;
      for (const b of bots) if ((b.revealed > 0 || g.cheats.xray) && b.state !== 'dead' && n < 8 && b.pos.distanceTo(player.pos) > 2.5) marks.setMatrixAt(n++, m4.compose(new THREE.Vector3(b.pos.x, b.pos.y + 2.2 + Math.sin(t * 4) * 0.08, b.pos.z), q, sc.setScalar(Math.min(1, b.pos.distanceTo(player.pos) / 9))));   // discret de près
      for (let i = noises.length - 1; i >= 0; i--) { const o = noises[i]; if ((o.t -= dt) <= 0) { noises.splice(i, 1); continue; } const k = 1.3 + Math.sin(t * 10) * 0.3; if (n < 8) marks.setMatrixAt(n++, m4.compose(o.pos.clone().setY(o.pos.y + 0.8), q.identity(), sc.setScalar(k))); }
      sc.setScalar(1); marks.count = n; marks.instanceMatrix.needsUpdate = true;
      let nc = 0;
      if (g.carrying) for (const c of world.cages || []) { q.setFromEuler(new THREE.Euler(0, t * 1.5, 0)); cageMarks.setMatrixAt(nc++, m4.compose(new THREE.Vector3(c.pos.x, c.pos.y + 1.9 + Math.sin(t * 3) * 0.1, c.pos.z), q, sc)); }
      q.identity();
      cageMarks.count = nc; cageMarks.instanceMatrix.needsUpdate = true;
      // l'outil en main se balance quand on frappe
      if (swing > 0) swing -= dt;
      if (player.hands) player.hands.sway(held, { x: 0.24, y: -0.26, z: -0.48 }, player, dt, t);
      if (swing > 0) {   // armé en haut à droite, abattu en travers, puis retour
        const u = 1 - swing / SWING, up = u < 0.22 ? u / 0.22 : Math.max(0, 1 - (u - 0.22) / 0.16), hit = u < 0.22 ? 0 : Math.sin(Math.min(1, (u - 0.22) / 0.78) * Math.PI) ;
        held.rotation.x += up * 0.7 - hit * 1.25; held.rotation.z += -up * 0.35 + hit * 0.75; held.rotation.y += hit * 0.35;
        held.position.x += up * 0.07 - hit * 0.2; held.position.y += up * 0.13 - hit * 0.02; held.position.z -= hit * 0.16;
      }
      world.motion?.pulse(drops, dt);
      if (mouths.update(dt, t)) { net?.event('mouths', { open: mouths.openIdx }); toast(`Les bouches d'ombre changent. Ouvertes : ${mouths.open.map((m) => m.name).join(', ')}.`, 4); }
      // le membre porté se débat (rules.js → EXO.wiggle) ; sonné : on ne bouge plus
      if (!net && g.carrying && (g.wiggleT = (g.wiggleT || 0) + dt) >= X.wiggle) wiggleFree();
      if (g.stunT > 0) g.stunT -= dt;
      if (g.bonusT > 0) g.bonusT -= dt;
      // anti-camping (EQUILIBRAGE.md §2) : rester près d'une cage occupée la rouvre ; rester près de la baignoire, le cadavre vous repousse
      {
        const A = R.ANTICAMP; g.campWarn = 0;
        for (const b of bots) if (b.state === 'caged') {
          const near = player.pos.distanceTo(b.cage.pos) < A.radius;
          b.camp = near ? (b.camp || 0) + dt : Math.max(0, (b.camp || 0) - dt * A.decay);
          if (near) g.campWarn = Math.max(g.campWarn, b.camp / A.cage);
          if (b.camp >= A.cage) { if (net) { b.camp = 0; net.event('free', { camp: 1 }, b.id); } else releaseBot(b); banner('LA CAGE SE ROUVRE', `Vous êtes resté trop près : ${b.name} est libre (et protégé ${R.ANTITUNNEL.grace} s).`, 3.5); sound.slam(b.pos, 0.8); }
        }
        const nearTub = player.pos.distanceTo(tub) < A.tubRadius;
        g.campTub = nearTub ? (g.campTub || 0) + dt : Math.max(0, (g.campTub || 0) - dt * A.decay);
        if (nearTub) g.campWarn = Math.max(g.campWarn, g.campTub / A.tub);
        if (g.campTub >= A.tub) { g.campTub = 0; g.stunT = A.stun; sound.groan(tub, 1.3, 3); flash('rgba(90,0,0,0.6)'); banner('LE CADAVRE VOUS REPOUSSE', `Vous êtes resté trop longtemps près de la baignoire : sonné ${A.stun} s.`, 3); }
      }
      player.speedMul = (g.stunT > 0 ? 0 : g.carrying ? X.carrySlow : 1) * R.EXO_SPEED * (g.bonusT > 0 ? R.ANTITUNNEL.bonusSpeed : 1); player.canRun = !g.carrying && !(g.stunT > 0); player.canJump = !g.carrying && !g.blessing;
      // visée et [E] maintenu (bénir)
      if (g.ui) { drawHud(); return; }
      const tgt = player.mode === 'normal' ? findTarget() : null;
      setPrompt(tgt);
      const key = tgt?.type || null;
      g.blessing = tgt?.type === 'tub' && input.down('KeyE') && g.cd.bless <= 0;
      if (key !== holdKey) { hold = 0; holdKey = key; }
      if (player.hands) player.hands.work = hold > 0 && !g.blessing ? 'pry' : null;
      if (tgt?.type === 'tub' && input.down('KeyE') && g.cd.bless <= 0) {
        hold += dt;
        if (hold > 0.1 && Math.random() < dt * 4) sound.whisper(tub, 0.5);
        if (hold >= R.HUNTER.blessTime) { hold = 0; g.cd.bless = X.bless.cd; g.stats.blessings++; if (net) net.send({ t: 'bless', n: R.HUNTER.blessPortions }); else addPortions(-R.HUNTER.blessPortions); sound.groan(tub, 1, 2.5); flash('rgba(255,240,200,0.4)'); toast(net ? `Baignoire bénie : −${R.HUNTER.blessPortions} portions.` : `Baignoire bénie : −${R.HUNTER.blessPortions} portions (${g.portions} / ${target}).`); }
      } else if (tgt?.type === 'hatch' && input.down('KeyE')) {
        hold += dt;
        if (hold >= R.HATCH.closeTime) { hold = 0; if (net) net.send({ t: 'hatchClose' }); hatch.close(); for (const b of bots) if (b.state === 'escape') b.state = 'seek'; toast('La trappe est refermée.', 3); }
      } else if (tgt?.type === 'mouth' && input.down('KeyE')) {
        hold += dt;
        if (hold > 0.1 && Math.random() < dt * 4) sound.whisper(tgt.m.pos, 0.5);
        if (hold >= R.MOUTHS.sealTime) { hold = 0; mouths.seal(tgt.m); net?.event('mouths', { open: mouths.openIdx }); sound.groan(tgt.m.pos, 0.8, 2); flash('rgba(255,240,200,0.4)'); toast(`Bouche d'ombre scellée pour ${R.MOUTHS.sealFor} s. Une autre s'ouvre ailleurs.`, 3.5); }
      } else if (!input.down('KeyE')) hold = 0;
      setHold(hold > 0 ? hold / (tgt?.type === 'mouth' ? R.MOUTHS.sealTime : tgt?.type === 'hatch' ? R.HATCH.closeTime : R.HUNTER.blessTime) : 0);
      drawHud();
    },
    onKey(code) {
      if (g.ended || g.winning !== undefined || g.wait > 0) return false;
      const d = /^Digit([1-3])$/.exec(code);
      if (d) { if (!punishCaged(+d[1] - 1)) toast('[1] [2] [3] : blesser un membre, seulement devant sa cage.'); return true; }
      if (code === 'KeyR') { useTool(); return true; }
      if (code === 'KeyQ') { pray(); return true; }
      if (code === 'KeyG') { salt(); return true; }
      if (code === 'KeyT') { doDouble(); return true; }
      if (code === 'KeyE') {
        const t = findTarget();
        if (t?.type === 'hidespot') {
          const b = net ? bots.find((o) => o.state === 'hidden' && world.searchables[o.remote.hide] === t.s) : t.s.occupant;
          sound.creak(t.s.pos, 0.8);
          if (b && b.state === 'hidden') {
            if (net) { net.event('pickup', {}, b.id); g.carryT = 0; }
            t.s.occupant = null; b.hideSpot = null; b.setVisible(true); b.teleport(t.s.pos.clone().setY(player.pos.y));
            g.carrying = b; g.wiggleT = 0; b.state = 'carried'; b.setVisible(false); b.stop(); g.stats.pulled = (g.stats.pulled || 0) + 1;
            flash('rgba(255,255,255,0.2)'); sound.screech(t.s.pos, 0.7);
            toast(`Vous arrachez ${b.name} de ${R.SEARCHABLE[t.s.name]} et le chargez sur l'épaule ! Vite, une cage : ${nearestCageName()}.`);
          } else toast(`Personne dans ${R.SEARCHABLE[t.s.name]}.`);
          return true;
        }
        if (t?.type === 'body') { player.hands?.act('grab'); if (net) { net.event('pickup', {}, t.b.id); g.carryT = 0; } g.carrying = t.b; g.wiggleT = 0; t.b.state = 'carried'; t.b.setVisible(false); t.b.stop(); toast(`Vous portez ${t.b.name}. Vite, une cage : ${nearestCageName()}.`); sound.squelch(t.b.pos, 0.5); return true; }
        if (t?.type === 'cage') { cageBot(g.carrying, t.cage); return true; }
        if (t?.type === 'meat') { player.hands?.act('grab'); world.motion?.burst(t.d.pos, 'meat', 14, { spread: 0.1, floor: t.d.pos.y - 0.05 }); removeMeat(t.d); sound.whisper(t.d.pos, 0.5); smokePuff(t.d.pos); toast('La viande bénie noircit et pourrit.'); return true; }
        return t?.type === 'tub';
      }
      return false;
    },
    onWheel() {},
    onClick() { useTool(); },
    onStep() {}, onLand() {},
    closeUI() {},
    torch() { return 1; },
    drawHud,
    cheat: {
      debug: () => ({ salts, double, tNow, doubleModel }),   // pour les tests et les captures (console)
      addPortions: (n) => addPortions(n),
      skip: (s) => { g.time = Math.max(1, g.time - s); },
      setTime: (s) => { g.time = s; },
      tier: () => {}, win: () => { for (const b of bots) if (b.state !== 'dead') kill(b, 'par le mode dieu'); }, lose: () => addPortions(target),
      heal: () => {}, give: () => {}, fillMeat: () => {}, spawnMeat: (n = 5) => { for (let k = 0; k < n; k++) { const a = Math.random() * 6.28; addMeat('meat', player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 2, 0.02, Math.sin(a) * 2))); } },
      set: (k, v) => { g.cheats[k] = v; },
      scare: () => {}, resetSense: () => {}, resetGames: () => {},
      downAll: () => { for (const b of bots) if (b.state === 'seek' || b.state === 'deliver' || b.state === 'flee' || b.state === 'free') { b.hits = 1; hitBot(b, 'leg', '(mode dieu)'); } },
      bringBots: () => { for (const b of bots) if (b.state !== 'dead' && b.state !== 'caged' && b.state !== 'carried') b.teleport(nav.randomPoint(Math.random, player.pos, 6) || player.pos.clone()); },
      hatch: () => { if (hatch.openUp()) banner('LA TRAPPE S\'OUVRE', '(mode dieu)', 3); },
      mouths: () => { mouths.seal(mouths.open[0] || mouths.list[0]); mouths.list.forEach((m) => { m.sealed = 0; }); },
      resetCd: () => { for (const k in g.cd) g.cd[k] = 0; g.charges = X.water.charges; },
    },
  };
  function end() {
    if (g.ended) return;
    g.ended = true;
    onEnd?.({ role: 'exo', difficulty, won: !!g.won, draw: !!g.draw, escaped: g.escapedName || null, dead: false, portions: g.portions, target, time: R.DURATION - g.time, caged: g.stats.caged, blessings: g.stats.blessings, kills: g.stats.kills, hits: g.stats.hits, cultists, net: !!net, why: g.why });
  }
  return api;
}
