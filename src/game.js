// La boucle solo (GDD étape 2) : trouver de la viande, la porter dans l'inventaire et la donner au cadavre de la baignoire
// avant la fin du temps. Inventaire de 5 cases, meubles à fouiller (fenêtre avec le contenu), objets rares qui aident,
// sacrifice de soi, paliers de tension (grand texte + horloge), fin de partie. Réglages : src/rules.js.
import * as THREE from 'three';
import { icon, html, say, setHold, setObjective, setBattery, rosterHTML } from './hudkit.js';
import * as R from './rules.js';
import { loadModel } from './models.js';
import { makeRng } from './rng.js';
import { createGameUI, renderIcon } from './gameui.js';
import { createActivities } from './activities.js';
import { loadCharacter } from './characters.js';
import { createHunter } from './hunter.js';
import { createMouths } from './mouths.js';
import { createPallets } from './pallets.js';
import { createChimneys } from './chimney.js';
import { createHatch } from './hatch.js';
import { applyLook, DEFAULT_LOOK } from './cosmetics.js';
import { loadModel as loadProp, hasModel as hasProp } from './models.js';
import { initialMeat } from './meat.js';
import { createRemoteHunter } from './remotehunter.js';
import { segCross, segDist } from './geom.js';
import { stateCode, snapshot, SNAP_HZ } from './remote.js';

export function createGame({ scene, camera, player, world, sound, seed, players = R.SOLO, onEnd, lock, unlock, nav = null, grid = null, difficulty = 'normal', look = DEFAULT_LOOK, torchOn = () => true, net = null, remotes = null }) {
  // net, remotes : multijoueur (net.js, remote.js). Sans eux : la partie solo contre l'exorciste IA.
  const target = net?.match?.target || R.MEAT_TARGET[players] || R.MEAT_TARGET[1];
  const rng = makeRng(seed).fork(7177);            // même graine = même viande et mêmes meubles
  const $ = (id) => document.getElementById(id);
  const hud = { prompt: $('prompt'), bar: $('hold'), toast: $('toast'), ritual: $('ritual'), tape: $('tape'), battery: $('battery') };

  const g = {
    time: R.DURATION, portions: 0, target, ended: false,
    stats: { trips: 0, searched: 0, sacrifices: 0 },
    battery: 1, inv: new Array(R.SLOTS).fill(null), sel: 0,
    lost: { leg: false, eye: false, mouth: false },
    lostT: { leg: 0, eye: 0, mouth: 0 },     // blessures des coups : guérissent (INJURY.time)
    sac: { leg: false, eye: false, mouth: false }, sacs: 0,   // sacrifices : pour toute la partie
    effects: { adrenaline: 0, eye: 0, pendulum: 0, incense: 0 },
    cheats: { freeze: false, infiniteMeat: false, infiniteBattery: false, xray: false, invisible: false },
    hits: 0, captures: 0, caged: null, prison: 0, hide: null, glitch: 0, torchKill: 0, difficulty,
  };
  g.stats.captures = 0; g.stats.escapes = 0; g.stats.hitsTaken = 0; g.stats.portionsFed = 0;
  const DEF = (it) => R.ITEMS[it.id];
  const itemName = (it) => it.name || DEF(it).name;
  const portionsOf = (it) => (it ? DEF(it).portions || 0 : 0);

  // ------------------------------------------------------------------ apparence des objets (modèles ou formes simples)
  const templates = {};
  const iconCache = {};
  const ui = createGameUI({
    itemName,
    itemIcon: (it) => iconCache[it.id === 'junk' ? 'junk' : it.id] ?? null,
    onClose: () => closeUI(),
    onPick: (i) => { if (i < g.inv.length) select(i); },
    onBag: (a) => { if (a === 'drop') { dropSelected(); return; } if (g.inv[g.sel] && DEF(g.inv[g.sel]).use) { closeUI(); useSelected(); } },
    onSacrifice: (part) => sacrifice(part),
  });
  const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
  function procedural(id) {
    const grp = new THREE.Group();
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); grp.add(m); return m; };
    if (id === 'battery') {
      for (const x of [-0.018, 0.018]) { add(new THREE.CylinderGeometry(0.016, 0.016, 0.055, 10), M(0x2a2a2a), x, 0.028); add(new THREE.CylinderGeometry(0.0165, 0.0165, 0.02, 10), M(0xc07a20, { metalness: 0.6 }), x, 0.045); }
    } else if (id === 'adrenaline') {
      const s = new THREE.Group();
      s.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), M(0xd8e0e0, { transparent: true, opacity: 0.8 })));
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 8), M(0xd0b020, { emissive: 0x302000 })); liq.position.y = -0.01; s.add(liq);
      const n = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.05, 4), M(0xcccccc, { metalness: 0.8 })); n.position.y = -0.07; s.add(n);
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.012), M(0x222222)); p.position.y = 0.05; s.add(p);
      s.rotation.z = Math.PI / 2; s.position.y = 0.014; grp.add(s);
    } else if (id === 'eye') {
      add(new THREE.SphereGeometry(0.028, 12, 8), M(0xe8e0d0, { emissive: 0x200000 }), 0, 0.028);
      add(new THREE.CircleGeometry(0.013, 12), M(0x401010, { emissive: 0x300000 }), 0, 0.028, 0.0282);
      add(new THREE.CircleGeometry(0.006, 10), M(0x000000), 0, 0.028, 0.0285);
    } else if (id === 'trap') {
      const iron = M(0x4a4038, { metalness: 0.7, roughness: 0.5 });
      add(new THREE.TorusGeometry(0.11, 0.008, 4, 18).rotateX(Math.PI / 2), iron, 0, 0.01);
      add(new THREE.BoxGeometry(0.2, 0.01, 0.03), iron, 0, 0.006);
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; const c = add(new THREE.ConeGeometry(0.008, 0.03, 4), iron, Math.cos(a) * 0.105, 0.03, Math.sin(a) * 0.105); c.rotation.z = 0; }
    } else if (id === 'jar') {
      add(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12), M(0xa0b0a0, { transparent: true, opacity: 0.55 }), 0, 0.07);
      add(new THREE.CylinderGeometry(0.048, 0.048, 0.11, 10), M(0x7a1a14), 0, 0.06);
      add(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 12), M(0x8a8070, { metalness: 0.6 }), 0, 0.145);
    } else if (id === 'meat' || id === 'meatBig') {
      const s = id === 'meatBig' ? 0.22 : 0.11;
      add(new THREE.DodecahedronGeometry(s, 0).scale(1.3, 0.7, 1), M(0x6e1612, { roughness: 0.45 }), 0, s * 0.6);
    } else if (id === 'sack') {
      add(new THREE.SphereGeometry(0.09, 8, 6).scale(1, 0.8, 0.8), M(0x8a7048, { roughness: 0.95 }), 0, 0.07);
      add(new THREE.CylinderGeometry(0.03, 0.05, 0.05, 6), M(0x8a7048), 0, 0.15);
    } else if (id === 'hook') {
      const iron = M(0x5a5048, { metalness: 0.7, roughness: 0.4 });
      add(new THREE.TorusGeometry(0.05, 0.007, 5, 14, Math.PI * 1.4), iron, 0, 0.06);
      add(new THREE.CylinderGeometry(0.007, 0.007, 0.1, 5), iron, 0.05, 0.11);
      add(new THREE.CylinderGeometry(0.015, 0.015, 0.05, 8), M(0x4a2a18), 0.05, 0.18);
    } else if (id === 'lockpick') {
      const steel = M(0x9a9a98, { metalness: 0.8, roughness: 0.35 });
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 4), steel, -0.012, 0.08);
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 4).rotateZ(0.25), steel, 0.012, 0.07);
      add(new THREE.TorusGeometry(0.018, 0.004, 4, 10), steel, 0, 0.16);
    } else if (id === 'pendulum') {
      add(new THREE.ConeGeometry(0.02, 0.05, 8).rotateX(Math.PI), M(0xb08a40, { metalness: 0.8, roughness: 0.3 }), 0, 0.03);
      add(new THREE.CylinderGeometry(0.0015, 0.0015, 0.12, 3), M(0x302010), 0, 0.11);
    } else if (id === 'lantern') {
      add(new THREE.CylinderGeometry(0.05, 0.06, 0.02, 8), M(0x2a2a2a, { metalness: 0.6 }), 0, 0.01);
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.11, 8), M(0xffb060, { emissive: 0x804010, transparent: true, opacity: 0.8 }), 0, 0.075);
      add(new THREE.ConeGeometry(0.05, 0.05, 8), M(0x2a2a2a, { metalness: 0.6 }), 0, 0.155);
    } else if (id === 'watch') {
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 14), M(0xc0a050, { metalness: 0.8, roughness: 0.3 }), 0, 0.005);
      add(new THREE.CircleGeometry(0.025, 14).rotateX(-Math.PI / 2), M(0xf0e8d8), 0, 0.011);
    } else if (id === 'incense') {
      add(new THREE.ConeGeometry(0.03, 0.08, 6), M(0x1a1410), 0, 0.04);
      add(new THREE.CylinderGeometry(0.04, 0.045, 0.015, 8), M(0x6a5a40, { metalness: 0.5 }), 0, 0.007);
    } else if (id === 'musicbox') {
      add(new THREE.BoxGeometry(0.1, 0.06, 0.07), M(0x5a3020), 0, 0.03);
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), M(0xd0b070, { metalness: 0.7 }), 0, 0.075);
    } else {   // objet inutile : un petit paquet quelconque
      add(new THREE.BoxGeometry(0.08, 0.04, 0.06), M(0x6a5a48), 0, 0.02);
      add(new THREE.BoxGeometry(0.03, 0.03, 0.03), M(0x9a8a70), 0.02, 0.05, 0.01);
    }
    return grp;
  }
  const baseMesh = (id) => templates[id] || procedural(id);
  for (const id of Object.keys(R.ITEMS)) iconCache[id] = renderIcon(procedural(id));
  for (const [id, def] of Object.entries(R.ITEMS)) {
    if (!def.model) continue;
    loadModel(def.model, { size: def.size, tint: id === 'jar' ? null : 0xb85a50 }).then((m) => {
      if (!m) return;
      templates[id] = m;
      iconCache[id] = renderIcon(m) || iconCache[id];
      for (const d of drops) if (d.it.id === id) { d.mesh.clear(); d.mesh.add(m.clone(true)); }
      refreshHeld(); ui.redraw();
    }).catch(() => {});
  }

  // ------------------------------------------------------------------ objets posés au sol (viande, objets lâchés)
  const drops = [];
  const tub = world.ritual ? world.ritual.pos.clone().add(new THREE.Vector3(0, 0.45, 0)) : null;
  const mouths = createMouths({ world, scene, rng: rng.fork(55), remote: !!net });   // bouches d'ombre (EQUILIBRAGE.md §1)
  const hatch = nav && difficulty !== 'paisible' ? createHatch({ scene, nav, sound, rng: rng.fork(88) }) : null;
  const pallets = createPallets({ world, scene, grid: grid || player.grid, rng: rng.fork(66) });   // volets (EQUILIBRAGE.md §4)
  const chimneys = createChimneys({ world, scene });   // passages secrets
  const okSpot = (s) => !tub || Math.hypot(s.x - tub.x, s.z - tub.z) > R.MEAT.minDistFromTub;
  let dropSeq = 0; const dropTag = Date.now().toString(36).slice(-4);   // page rechargée : pas deux fois le même identifiant
  // nid : identifiant réseau du morceau (multijoueur). Un objet posé ici est annoncé aux autres joueurs.
  function addDrop(it, pos, spot = null, nid = null) {
    const mesh = new THREE.Group();
    mesh.add(baseMesh(it.id).clone(true));
    mesh.position.set(pos.x, pos.y, pos.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    scene.add(mesh);
    const d = { it, pos: new THREE.Vector3(pos.x, pos.y + (it.id === 'meatBig' ? 0.12 : 0.06), pos.z), mesh, spot, nid };
    if (net && !nid) { d.nid = `${net.me.id}-${dropTag}${++dropSeq}`; net.event('drop', { nid: d.nid, it, pos: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)], spot: spot ? world.meatSpots.indexOf(spot) : -1 }); }
    drops.push(d);
    return d;
  }
  // from : qui l'a ramassé en ligne (l'objet file vers sa main, ou vers la nôtre)
  function removeDrop(d, remote = false, from = null) {
    const r = from && remotes?.get(from);
    if (!world.motion || (remote && !r?.shown)) scene.remove(d.mesh); else world.motion.take(d.mesh, r ? (o) => o.copy(r.pos).setY(r.pos.y + 1.1) : undefined); const i = drops.indexOf(d); if (i >= 0) drops.splice(i, 1);
    if (net && !remote && d.nid) net.event('take', { nid: d.nid });
  }
  const meatDrops = () => drops.filter((d) => portionsOf(d.it) > 0);

  const spots = world.meatSpots.filter(okSpot);
  const randMeat = (r) => ({ id: r() < R.MEAT.bigChance ? 'meatBig' : 'meat' });
  for (const m of initialMeat(world, rng)) addDrop({ id: m.id }, m.spot, m.spot, m.nid);
  let respawnTimer = R.MEAT.respawn;
  function respawn() {
    if (meatDrops().length >= R.MEAT.max) return;
    const far = spots.filter((s) => !drops.some((d) => d.spot === s) && Math.hypot(s.x - player.pos.x, s.z - player.pos.z) > R.MEAT.respawnMinDist);
    if (far.length) { const s = far[Math.floor(Math.random() * far.length)]; addDrop(randMeat(Math.random), s, s); }
  }

  // ------------------------------------------------------------------ contenu des meubles (tiré au début : l'œil du culte le voit)
  const containers = new Map();
  for (const s of world.searchables) {
    const items = new Array(R.CONTAINER_SLOTS).fill(null);
    if (s.loot) { s.loot.forEach((id, k) => { items[k] = { id }; }); containers.set(s, { items, opened: false, s }); continue; }
    let n = 0, r = rng.next();
    for (const p of R.LOOT.count) { if (r < p) break; r -= p; n++; }
    const slots = rng.shuffle([...items.keys()]).slice(0, n);
    for (const k of slots) {
      let x = rng.next(), id = 'junk';
      for (const key of ['meat', 'jar', 'battery', 'adrenaline', 'eye', 'trap', 'pendulum', 'lantern', 'watch', 'incense', 'musicbox', 'sack', 'hook', 'lockpick']) { if (x < R.LOOT[key]) { id = key; break; } x -= R.LOOT[key]; }
      items[k] = id === 'junk' ? { id, name: rng.pick(R.JUNK) } : { id };
    }
    containers.set(s, { items, opened: false, s });
  }
  const boxIdx = new Map(world.searchables.map((s, i) => [s, i]));   // multijoueur : n° du meuble
  let openBox = null;

  // ------------------------------------------------------------------ inventaire
  const free = () => g.inv.indexOf(null);
  function give(it) {
    const i = g.inv[g.sel] ? free() : g.sel;
    if (i < 0) return false;
    if (i === g.sel) g.stowed = false;
    g.inv[i] = it; changed(); return true;
  }
  function changed() { ui.setInventory(g.inv); ui.select(g.sel); refreshHeld(); speed(); }
  function select(i) { g.stowed = false; g.sel = (i + g.inv.length) % g.inv.length; ui.select(g.sel); refreshHeld(); }

  // objet de la case choisie, tenu en main (en bas à droite de l'écran)
  if (!camera.parent) scene.add(camera);
  let held = new THREE.Group(), heldId = null;
  camera.add(held);
  function refreshHeld() {
    const it = g.stowed ? null : g.inv[g.sel], id = it ? it.id : null;
    if (id === heldId && held.userData.real === !!templates[id]) return;
    camera.remove(held);
    held = new THREE.Group(); heldId = id; held.userData.real = !!templates[id];
    if (it) {
      const m = baseMesh(id).clone(true);
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      const want = id === 'meatBig' ? 0.3 : id === 'trap' ? 0.2 : 0.14;
      m.scale.multiplyScalar(want / Math.max(size.x, size.y, size.z, 0.01));
      // tenu à 50 cm de la lampe : matière mate et assombrie, sinon l'objet devient une tache blanche
      m.traverse((o) => { if (o.isMesh) o.material = [].concat(o.material).map((x) => new THREE.MeshLambertMaterial({ map: x.map || null, color: x.color.clone().multiplyScalar(0.07), transparent: x.transparent, opacity: x.opacity, side: x.side }))[0]; });
      held.add(m);
      held.position.set(0.24, id === 'meatBig' ? -0.38 : -0.27, -0.5);
    }
    camera.add(held);
  }

  // vitesse : jambe perdue, gros morceaux portés, adrénaline
  function speed() {
    if (g.ended) { player.speedMul = 1; return; }
    if (g.spectating) { player.speedMul = 1.6; player.canRun = true; return; }
    let k = g.lost.leg ? R.SACRIFICE.legSpeed : 1;
    const hooked = g.inv.some((it) => it?.id === 'hook');
    const heavy = hooked ? 0 : g.inv.filter((it) => it && DEF(it).heavy).length;
    if (heavy) k *= Math.max(0.6, Math.pow(R.MEAT.bigSlow, heavy));
    if (g.effects.adrenaline > 0) k *= R.EFFECTS.adrenaline.speed;
    if (g.grace > 0) k *= R.ANTITUNNEL.haste;
    if (g.burst > 0) k *= R.HIT.burstSpeed;
    if (g.trapped > 0 || g.down || g.frozenT > 0) k = 0;
    player.speedMul = k;
    player.canRun = !g.lost.leg || g.effects.adrenaline > 0;
  }

  function dropSelected() {
    const it = g.inv[g.sel];
    if (!it) return;
    const dir = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const at = player.pos.clone().addScaledVector(dir, 0.6);
    const d = addDrop(it, { x: at.x, y: player.pos.y + 0.02, z: at.z });
    world.motion?.toss(d.mesh, camera.position.clone().addScaledVector(dir, 0.35).add(new THREE.Vector3(0, -0.3, 0)));
    player.hands?.act('throw');
    g.inv[g.sel] = null; changed();
    if (portionsOf(it)) sound.squelch(at, 0.4);
  }

  function useSelected() {
    const it = g.inv[g.sel];
    if (!it) return;
    const use = DEF(it).use;
    if (use) player.hands?.act(['trap', 'lantern', 'musicbox'].includes(use) ? 'throw' : 'use');
    const consume = () => { g.inv[g.sel] = null; changed(); };
    if (use === 'battery') { g.battery = 1; sound.click(); consume(); toast('Piles changées : la lampe torche éclaire à nouveau.'); }
    else if (use === 'adrenaline') { g.effects.adrenaline = R.EFFECTS.adrenaline.time; sound.groan(null, 0.3, 0.8); ui.flash('rgba(255,240,200,0.35)'); consume(); toast("L'adrénaline vous brûle les veines."); }
    else if (use === 'eye') { g.effects.eye = R.EFFECTS.eye.time; sound.whisper(null, 0.6); ui.flash('rgba(120,0,0,0.5)'); consume(); toast("L'œil s'ouvre : vous sentez la viande à travers les murs."); }
    else if (use === 'trap') {
      const dir = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      const at = player.pos.clone().addScaledVector(dir, 0.9);
      spawnProp('trap', { x: at.x, y: player.pos.y + 0.01, z: at.z });
      sound.click(); consume(); toast(`Piège posé, armé dans ${R.FRIENDLY_FIRE.arm} s. Attention : il prend aussi la secte (vous compris).`, 3.5);
    } else if (use === 'sack') { consume(); for (let k = 0; k < R.EFFECTS.sack; k++) g.inv.push(null); changed(); sound.rummage(); toast('Le sac de jute pend à votre épaule : deux cases de plus.'); }
    else if (use === 'pendulum') { g.effects.pendulum = R.EFFECTS.pendulum.time; consume(); sound.chime(); toast('Le pendule tire vers la viande la plus proche.'); }
    else if (use === 'watch' && net) {   // en ligne, l'horloge est au serveur : il rallonge la partie pour tous
      if ((net.match?.watches || 0) >= R.EFFECTS.watchMax) { toast(`La montre reste muette : le temps a déjà été ralenti ${R.EFFECTS.watchMax} fois.`); return; }
      net.send({ t: 'watch' }); consume(); sound.clockStrike(1, 0.5);
    }
    else if (use === 'watch') { g.time += R.EFFECTS.watch; consume(); sound.clockStrike(1, 0.5); toast(`Le temps ralentit : +${R.EFFECTS.watch} s pour le rituel.`); }
    else if (use === 'lantern') {
      const at = player.pos.clone().add(new THREE.Vector3(-Math.sin(player.yaw) * 0.6, 0, -Math.cos(player.yaw) * 0.6));
      spawnProp('lantern', { x: at.x, y: player.pos.y, z: at.z });
      consume(); sound.click(); toast('La lanterne éclaire les alentours.');
    } else if (use === 'incense') { g.effects.incense = R.EFFECTS.incense; smokeAt(player.pos.clone()); net?.event('smoke', { pos: [player.pos.x, player.pos.y, player.pos.z] }); consume(); toast("L'encens noir vous enveloppe d'une fumée épaisse."); }
    else if (use === 'musicbox') {
      const at = player.pos.clone().add(new THREE.Vector3(-Math.sin(player.yaw) * 0.8, 0, -Math.cos(player.yaw) * 0.8));
      spawnProp('musicbox', { x: at.x, y: player.pos.y, z: at.z });
      (world.lures ||= []).push({ pos: at, until: performance.now() / 1000 + R.EFFECTS.musicbox });
      consume(); toast('La boîte à musique joue toute seule…');
    } else if (DEF(it).passive) toast(DEF(it).desc);
    else if (portionsOf(it)) toast('Apportez-la au cadavre de la baignoire.');
    else toast(`${itemName(it)[0].toUpperCase() + itemName(it).slice(1)} : ça ne sert à rien.`);
    if (use) speed();
  }

  // ------------------------------------------------------------------ traînée de sang (gros morceau dans l'inventaire)
  const BLOOD = 400;
  const blood = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 6).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x3a0605, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 }), BLOOD);
  blood.count = 0; blood.frustumCulled = false;
  scene.add(blood);
  let bloodNext = 0;
  const lastDrop = new THREE.Vector3(1e9, 0, 0);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function bleed() {
    if (!g.inv.some((it) => it && DEF(it).heavy) || g.inv.some((it) => it?.id === 'hook') || player.mode !== 'normal') return;
    if (lastDrop.distanceTo(player.pos) < 0.7) return;
    lastDrop.copy(player.pos);
    const s = 0.6 + Math.random() * 0.9;
    m4.compose(new THREE.Vector3(player.pos.x + (Math.random() - 0.5) * 0.3, player.pos.y + 0.012, player.pos.z + (Math.random() - 0.5) * 0.3),
      q.setFromAxisAngle(UP, Math.random() * 6), sc.set(s, 1, s * (0.7 + Math.random() * 0.6)));
    blood.setMatrixAt(bloodNext, m4);
    bloodNext = (bloodNext + 1) % BLOOD;
    blood.count = Math.max(blood.count, bloodNext === 0 ? BLOOD : bloodNext);
    blood.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ voir la viande à travers les murs (œil du culte, mode dieu)
  const XR = 300;
  const xray = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial({ color: 0xff2020, depthTest: false, transparent: true, opacity: 0.85 }), XR);
  xray.renderOrder = 999; xray.frustumCulled = false; xray.count = 0;
  scene.add(xray);
  function drawXray(t) {
    const on = g.effects.eye > 0 || g.cheats.xray;
    xray.visible = on;
    if (!on) return;
    let n = 0;
    const put = (p, s) => { if (n < XR) xray.setMatrixAt(n++, m4.compose(p, q.setFromAxisAngle(UP, t * 2), sc.setScalar(s))); };
    for (const d of drops) if (portionsOf(d.it)) put(new THREE.Vector3(d.pos.x, d.pos.y + 0.35, d.pos.z), d.it.id === 'meatBig' ? 1.6 : 1);
    for (const c of containers.values()) if (c.items.some((it) => portionsOf(it))) put(new THREE.Vector3(c.s.pos.x, c.s.pos.y + 0.5, c.s.pos.z), 0.8);
    xray.count = n; xray.instanceMatrix.needsUpdate = true;
    xray.material.color.setHSL(0, 1, 0.4 + 0.15 * Math.sin(t * 6));
  }

  // ------------------------------------------------------------------ messages et touches
  let toastTimer = 0;
  function toast(text, dur = 3.5) { say(hud.toast, text); hud.toast.classList.add('on'); toastTimer = dur; }
  const keyName = { KeyA: 'Q', KeyD: 'D', KeyE: 'E', KeyG: 'G', KeyX: 'X', KeyR: 'R' };
  navigator.keyboard?.getLayoutMap?.().then((m) => { for (const k in keyName) keyName[k] = (m.get(k) || keyName[k]).toUpperCase(); }).catch(() => {});

  // ------------------------------------------------------------------ que vise-t-on ?
  const camPos = new THREE.Vector3(), camDir = new THREE.Vector3(), v = new THREE.Vector3();
  function aim(pos, reach) {
    v.subVectors(pos, camPos);
    const d = v.length();
    if (d > reach) return -1;
    const dot = v.dot(camDir) / (d || 1);
    if (dot < (d < 0.9 ? 0.35 : 0.8)) return -1;
    const feet = player.pos.y;
    if (pos.y < feet - 0.4 || pos.y > feet + 2.3) return -1;
    return dot - d * 0.04;
  }
  function findTarget() {
    camera.getWorldPosition(camPos); camera.getWorldDirection(camDir);
    if (g.caged) return { type: 'lock' };   // dans la cage : on ne peut que crocheter la serrure
    let best = null, bs = 0;
    const consider = (t, score) => { if (score > 0 && score > bs) { bs = score; best = t; } };
    for (const d of drops) consider({ type: 'drop', d }, aim(d.pos, R.REACH));
    for (const s of world.searchables) {
      if (Math.abs(s.pos.x - camPos.x) > R.REACH || Math.abs(s.pos.z - camPos.z) > R.REACH) continue;
      const sc2 = aim(s.pos, R.REACH);
      if (sc2 > 0) consider(s.hideOnly ? { type: 'hidespot', s } : { type: 'search', s }, sc2 - 0.02);
    }
    if (tub) { const sc2 = aim(tub, R.TUB_REACH); if (sc2 > 0) consider({ type: 'tub' }, sc2 + 0.05); }
    for (const m of mouths.open) { const sc2 = aim(m.pos, R.MOUTHS.reach); if (sc2 > 0) consider({ type: 'tub', m }, sc2 + 0.05); }
    if (hatch?.open && hatch.pos.distanceTo(player.pos) < R.HATCH.reach + 0.6) consider({ type: 'hatch', key: 'hatch' }, 2);
    for (const w of world.windows || []) {
      const v = player.pos.clone().sub(w.pos), across = Math.abs(v.dot(w.normal)), along = Math.abs(v.x * w.normal.z - v.z * w.normal.x);
      if (across > R.WINDOW.reach || along > w.width / 2 + 0.2 || player.pos.y < w.y - 1.7 || player.pos.y > w.y + 0.6) continue;
      consider({ type: 'window', w, key: 'win' + w.pos.x.toFixed(1) + w.pos.z.toFixed(1) }, 0.35 + (R.WINDOW.reach - across) * 0.2);
    }
    { const p = pallets.near(player.pos); if (p) consider({ type: 'pallet', p, key: 'pallet' + pallets.list.indexOf(p) }, Math.max(0.3, aim(p.pos, R.PALLET.reach + 0.5))); }
    for (const a of acts.targets()) {
      if (Math.abs(a.pos.x - camPos.x) > 4 || Math.abs(a.pos.z - camPos.z) > 4) continue;
      const sc2 = aim(a.pos, a.reach || R.REACH + 0.4);
      if (sc2 > 0) consider({ type: 'act', a, s: a.a, key: a.label + (a.idx ?? '') }, sc2 + 0.01);
    }
    // cheminée : se glisser dans le conduit
    { const c = chimneys.near(player.pos); if (c && camDir.dot(c.dir) < -0.2) consider({ type: 'act', key: 'chimney' + chimneys.list.indexOf(c) + (c.cool > 0), a: { pos: c.pos, hold: c.cool > 0 ? 0 : R.CHIMNEY.hold, label: c.cool > 0 ? `Le conduit est encore plein de suie (${Math.ceil(c.cool)} s)` : `Se glisser dans la cheminée (mène à : ${c.to.room})`, done: () => { if (c.cool <= 0) crawl(c); } } }, 0.6); }
    // volet tombé : la secte peut le démonter
    for (const p of pallets.list) {
      if (p.state !== 'down' || Math.abs(player.pos.y - p.floor) > 1.2 || Math.hypot(player.pos.x - p.pos.x, player.pos.z - p.pos.z) > R.PALLET.reach) continue;
      consider({ type: 'act', key: 'pb' + pallets.list.indexOf(p), a: { pos: p.pos, hold: R.PALLET.cultBreak, label: 'Arracher les planches du volet (bruyant)', tick: (h) => plankNoise(p, h), done: () => {
        pallets.destroy(p); sound.slam(p.pos, 0.9, 6); net?.event('palletBreak', { i: pallets.list.indexOf(p) }); hunter?.hear(p.pos.clone(), R.PALLET.cultNoise, 'volet'); toast('Le volet cède : la voie est libre.', 2);
      } } }, 0.45);
    }
    // piège à loup refermé : le réarmer
    for (const tr of world.traps || []) {
      if (tr.armed || tr.pos.distanceTo(player.pos) > R.REACH) continue;
      consider({ type: 'act', key: 'tr' + tr.pos.x.toFixed(1) + tr.pos.z.toFixed(1), a: { pos: tr.pos, hold: R.TRAP.rearm, label: 'Réarmer le piège à loup', done: () => {
        armTrap(tr); net?.event('trapArm', { pos: P3(tr.pos) }); toast(`Le piège est tendu, armé dans ${R.FRIENDLY_FIRE.arm} s : écartez-vous.`, 2.5);
      } } }, aim(tr.pos.clone().setY(tr.pos.y + 0.1), R.REACH) + 0.05);
    }
    // multijoueur : relever un frère à terre, ouvrir la cage d'un frère
    if (remotes) for (const r of remotes.cult) {
      if (r.state === 'down' && r.pos.distanceTo(player.pos) < 1.8) consider({ type: 'revive', r, key: `rv${r.id}` }, 1.5);
      else if (r.state === 'caged' && r.cage >= 0) { const c = world.cages?.[r.cage]; if (c && c.outside.distanceTo(player.pos) < 1.9) consider({ type: 'free', r, key: `fr${r.id}` }, 1.5); }
    }
    return best;
  }

  // ------------------------------------------------------------------ fenêtres (fouille, sacrifice)
  function openSearch(s, loose = null) {
    const c = loose || containers.get(s);
    openBox = loose ? null : c;
    if (!c.opened) { c.opened = true; g.stats.searched++; }
    if (c.items.some((it) => it && DEF(it).use)) sound.chime();
    ui.openSearch(c, loose ? loose.title : R.SEARCHABLE[s.name].replace(/^./, (m) => m.toUpperCase()));
    g.ui = 'search'; unlock?.();
  }
  function openBag() { ui.openBag(); g.ui = 'bag'; sound.rummage(); unlock?.(); }
  function closeUI() {
    if (!g.ui) return;
    if (net && openBox && g.ui === 'search') net.event('box', { i: boxIdx.get(openBox.s), items: openBox.items });   // ce qu'on a pris ou laissé
    openBox = null;
    ui.close(); g.ui = null;
    changed();
    if (!g.ended) lock?.();
  }
  function openSacrifice() {
    const left = ['leg', 'eye', 'mouth'].filter((k) => !g.sac[k]);
    const parts = left.length === 1 || g.sacs >= R.SACRIFICE.max
      ? [{ key: 'last', ...R.SACRIFICE.last }]
      : left.map((k) => ({ key: k, ...R.SACRIFICE[k] }));
    ui.openSacrifice(parts);
    g.ui = 'sacrifice'; unlock?.();
  }
  function sacrifice(part) {
    const cfg = R.SACRIFICE[part];
    if (!cfg) return;
    ui.close(); g.ui = null;
    g.stats.sacrifices++;
    sound.sacrifice(tub);
    hunter?.hear(tub, R.HUNTER.noise.sacrifice, 'sacrifice');
    setTimeout(() => sound.groan(tub, 1.0, 2.6), 600);
    ui.flash();
    player.pitch = Math.max(-1.2, player.pitch - 0.4);
    if (part === 'last') {
      for (const k in g.lost) g.lost[k] = true;
      ui.setBody(g.lost);
      if (net) { net.send({ t: 'feed', n: cfg.portions }); spectate('dead', 'Vous vous êtes donné tout entier au cadavre.'); return; }
      addPortions(cfg.portions, 'votre dernière partie', true);
      g.dead = true;
      if (g.portions < target) { g.winning = 2.5; g.deadLose = true; }
      return;
    }
    g.lost[part] = true; g.sac[part] = true; g.sacs++;
    ui.setBody(g.lost);
    speed();
    // l'exorciste est prévenu (EQUILIBRAGE.md §16)
    g.revealT = R.REVEAL.time;
    if (!g.cheats.invisible) hunter?.reveal(player.pos.clone());
    if (net) { net.send({ t: 'feed', n: cfg.portions }); toast(`Le cadavre dévore ${{ leg: 'votre jambe', eye: 'votre œil', mouth: 'votre bouche' }[part]} (+${cfg.portions}).`); }
    else addPortions(cfg.portions, { leg: 'votre jambe', eye: 'votre œil', mouth: 'votre bouche' }[part]);
    if (!g.ended) lock?.();
  }

  // ------------------------------------------------------------------ nourrir le cadavre
  function addPortions(n, what, silent = false) {
    g.portions = Math.max(0, Math.min(target, g.portions + n));
    world.setCorpseProgress?.(g.portions / target);
    if (!silent || what) toast(`Le cadavre dévore ${what}. (${g.portions} / ${target})`);
    checkTiers();
    if (g.portions >= target && g.winning === undefined) win();
  }
  function feed(m = null) {
    const at = m ? m.pos : tub;
    let n = 0, count = 0;
    for (let i = 0; i < g.inv.length; i++) {
      const p = portionsOf(g.inv[i]);
      if (!p) continue;
      n += p; count++;
      if (!g.cheats.infiniteMeat) g.inv[i] = null;
    }
    if (!n) return;
    g.stats.trips++;
    changed();
    { const p = new THREE.Vector3(at.x, at.y + 0.55, at.z); world.motion?.burst(p, 'meat', 30, { spread: 0.25, floor: at.y }); world.motion?.shake(at, 0.7); }
    sound.squelch(at, 0.9);
    setTimeout(() => sound.groan(tub, 0.8, 1.8), 350);
    g.stats.portionsFed += n;
    if (hunter) { if (tier >= 3) hunter.alert(at); else hunter.hear(at, R.HUNTER.noise.feed, m ? "bouche d'ombre" : 'baignoire'); }
    if (net) { net.send({ t: 'feed', n }); toast(`Vous nourrissez le cadavre (+${n}).`, 2.5); return; }   // le serveur compte les portions
    addPortions(n, count > 1 ? `${count} morceaux de viande` : 'la viande');
    // glas : toutes les MOUTHS.bell portions, l'exorciste entend où (EQUILIBRAGE.md §15)
    if (mouths.fed(n) && g.portions < target) {
      sound.clockStrike(1, 0.9);
      if (hunter && !g.cheats.invisible) hunter.hear(at.clone(), 999, 'glas');
      toast("Un glas sonne : l'exorciste a entendu où vous avez nourri le cadavre.", 3);
    }
  }

  // ------------------------------------------------------------------ paliers de tension (GDD §9) : grand texte + horloge
  let tier = -1, whisperTimer = 20, groanTimer = 45, blackoutTimer = 30, blackout = 0;
  function checkTiers() {
    const p = g.portions / target;
    while (tier + 1 < R.TIERS.length && p >= R.TIERS[tier + 1].at) enterTier(tier + 1);
  }
  function enterTier(i) {
    tier = i;
    const T = R.TIERS[i];
    ui.banner(T.title, T.sub);
    sound.clockStrike(T.strikes, 0.7);
    if (i === 0) { world.flickerBoost = 0.6; sound.whisper(null, 0.6); blackoutTimer = 6; }
    if (i === 1) { world.corpseAgitation = 1; world.flickerBoost = 0.8; setTimeout(() => sound.groan(null, 0.9, 3), 1500); }
    if (i === 2) { world.powerCut(R.TENSION.powerCutShare); world.flickerBoost = 1; setTimeout(() => sound.groan(null, 1.0, 3.2), 1200); }
    if (i === 3) { world.corpseAgitation = 2; world.flickerBoost = 1.4; }
  }

  // ------------------------------------------------------------------ fin de partie
  function end(won, extra = {}) {
    if (g.ended) return;
    g.ended = true;
    if (g.ui) { ui.close(); g.ui = null; }
    speed();
    sound.chase(0);
    onEnd?.({ role: 'cult', difficulty, net: !!net, players, won, ...extra, dead: !!g.dead, portions: g.portions, target, time: R.DURATION - g.time, reason: g.deathReason, ...g.stats });
  }
  function win() {
    world.flickerBoost = 3;
    world.corpseAgitation = 3;
    sound.groan(tub, 1.2, 3.5);
    sound.clockStrike(6, 0.8);
    setTimeout(() => sound.groan(null, 1.0, 4), 1200);
    g.winning = 3.5;
  }

  // ------------------------------------------------------------------ HUD
  function drawHud() {
    setObjective({ time: g.time, frozen: g.cheats.freeze, portions: g.portions, target, label: 'Rituel' });
    setBattery(g.battery, !torchOn());
    const fx = [];
    if (g.effects.adrenaline > 0) fx.push(['bolt', 'Adrénaline', Math.ceil(g.effects.adrenaline)]);
    if (g.effects.eye > 0) fx.push(['eye', 'Œil du culte', Math.ceil(g.effects.eye)]);
    ui.setEffects(fx);
  }

  function setPrompt(t) {
    const E = keyName.KeyE;
    const carried = g.inv.reduce((n, it) => n + portionsOf(it), 0);
    let text = '';
    if (t?.type === 'revive') text = `[${E}] Relever ${t.r.name} (maintenir)`;
    else if (t?.type === 'free') text = `[${E}] Ouvrir la cage de ${t.r.name} (maintenir)`;
    else if (t?.type === 'drop') text = g.inv.includes(null) ? `[${E}] Ramasser ${itemName(t.d.it).toLowerCase()}` + (portionsOf(t.d.it) ? ` (${portionsOf(t.d.it)} portion${portionsOf(t.d.it) > 1 ? 's' : ''})` : '') : 'Inventaire plein';
    else if (t?.type === 'window') {
      const outward = player.pos.clone().sub(t.w.pos).dot(t.w.normal) < 0;
      text = !t.w.broken ? `[${E}] Briser la vitre (bruyant : l'exorciste l'entendra)`
        : `[${E}] Passer par la fenêtre` + (outward && t.w.y > R.FALL.leg - 0.95 ? ' (de l’étage : la chute vous cassera la jambe)' : '');
    }
    else if (t?.type === 'hidespot') text = `[${E}] ou [T] Se cacher dans ${R.SEARCHABLE[t.s.name]}`;
    else if (t?.type === 'search') text = `[${E}] Fouiller ${R.SEARCHABLE[t.s.name]}` + (containers.get(t.s).opened ? ' (déjà ouvert)' : '') + (HIDE_IN.has(t.s.name) && t.s.inner ? `\n[T] Se cacher dedans` : '');
    else if (t?.type === 'lock') text = `[${E}] Crocheter la serrure${hasLockpick() ? ' (crochet de serrurier : ça s’ouvrira)' : ''} — ${Math.ceil(g.prison)} s avant la purification` + (g.campCage > 0.5 ? `\nL'exorciste rôde près de la cage : ${Math.round((g.campCage / R.ANTICAMP.cage) * 100)} % avant qu'elle se rouvre` : '');
    else if (t?.type === 'act') text = t.a.hold ? `[${E}] ${t.a.label} (maintenir)` : `[${E}] ${t.a.label}`;
    else if (t?.type === 'hatch') text = `[${E}] Descendre par la trappe : s'évader`;
    else if (t?.type === 'pallet') text = `[${E}] Faire tomber le volet (bloque la porte, sonne l'exorciste s'il est dessous)`;
    else if (t?.type === 'tub' && t.m) text = carried ? `[${E}] Verser la viande dans la bouche d'ombre (${carried} portion${carried > 1 ? 's' : ''})` : `Une bouche d'ombre : elle envoie la viande au cadavre. ${g.portions} / ${target}`;
    else if (t?.type === 'tub') {
      text = carried ? `[${E}] Nourrir le cadavre (${carried} portion${carried > 1 ? 's' : ''})` : `Le cadavre a faim… ${g.portions} / ${target}`;
      text += `\n[${keyName.KeyX}] Se sacrifier`;
    }
    say(hud.prompt, text);
  }

  // ------------------------------------------------------------------ mini-jeux dehors (activities.js)
  function spawnDrops(pos, ids) {
    ids.forEach((id, k) => {
      const a = (k / ids.length) * Math.PI * 2 + Math.random(), r = ids.length > 1 ? 0.45 : 0;
      addDrop(id === 'junk' ? { id, name: rng.pick(R.JUNK) } : { id }, { x: pos.x + Math.cos(a) * r, y: Math.max(0.02, pos.y - 0.12), z: pos.z + Math.sin(a) * r });
    });
  }
  // holder : objet qui garde le contenu (on peut rouvrir le coffre plus tard)
  function openLoot(title, ids, holder = {}) {
    if (!holder.box) {
      const items = new Array(R.CONTAINER_SLOTS).fill(null);
      ids.forEach((id, k) => { items[k] = { id }; });
      holder.box = { items, opened: false, title };
    }
    openSearch(null, holder.box);
  }
  const acts = createActivities({
    world, scene, player, sound, rng: rng.fork(99), spawnDrops, openLoot, toast,
    flash: (c) => ui.flash(c), effects: g.effects, game: g,
    noise: (pos, r, what) => hunter?.hear(pos, r, what),
    reveal: (pos, what) => {
      // échec d'un mini-jeu : l'exorciste sait où vous êtes (en multijoueur : votre silhouette à travers les murs)
      g.revealT = R.REVEAL.time; g.stats.reveals = (g.stats.reveals || 0) + 1;
      if (!g.cheats.invisible) hunter?.reveal(player.pos.clone());
      ui.banner('RÉVÉLÉ', `Épreuve ratée : ${what}. L'exorciste sait où vous êtes : fuyez ou cachez-vous (T).`, 3.5);
      sound.clockStrike(1, 0.7);
    },
  });

  // ------------------------------------------------------------------ fumée de l'encens
  const smokeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(40,40,40,0.9)'); gr.addColorStop(1, 'rgba(40,40,40,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const smokes = [];
  function smokeAt(p) {
    smokeOrigin = p.clone();
    for (let k = 0; k < 40; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
      sp.position.set(p.x + (Math.random() - 0.5) * 4, p.y + 0.3 + Math.random() * 2, p.z + (Math.random() - 0.5) * 4);
      sp.scale.setScalar(1.5 + Math.random() * 1.5);
      sp.userData = { life: R.EFFECTS.incense + Math.random() * 3, age: 0, v: Math.random() * 0.2 };
      scene.add(sp); smokes.push(sp);
    }
  }
  function updateSmoke(dt) {
    for (let i = smokes.length - 1; i >= 0; i--) {
      const sp = smokes[i], u = sp.userData;
      u.age += dt; sp.position.y += u.v * dt; sp.scale.multiplyScalar(1 + dt * 0.03);
      sp.material.opacity = Math.min(0.85, u.age * 2) * Math.min(1, (u.life - u.age) / 3);
      if (u.age >= u.life) { scene.remove(sp); smokes.splice(i, 1); }
    }
  }

  // ------------------------------------------------------------------ trouver le cadavre : Q « sentir », battements, pendule
  const arrow = document.createElement('div');
  arrow.id = 'sense'; arrow.innerHTML = `<span>${icon('arrow')}</span><b></b>`;
  document.getElementById('hud').appendChild(arrow);
  let senseCool = 0, senseShow = 0, beat = 0;
  const ritualRoom = world.ritual ? (world.roomAt?.(world.ritual.pos) || {}) : {};
  function sense() {
    if (!tub) return;
    if (senseCool > 0) { toast(`Vous ne sentez plus rien… (encore ${Math.ceil(senseCool)} s)`); return; }
    senseCool = R.SENSE.cooldown; senseShow = R.SENSE.show;
    sound.heartbeat(null, 0.9); setTimeout(() => sound.groan(tub, 1.2, 1.8), 300);
    ui.flash('rgba(90,0,0,0.35)');
    const tr = acts.nearestTrial?.(player.pos);
    const bits = [];
    if (mouths.open.length) bits.push(`Bouches d'ombre ouvertes : ${mouths.open.map((m) => m.name).join(' · ')}.`);
    if (tr) { const d = Math.round(Math.hypot(tr.pos.x - player.pos.x, tr.pos.z - player.pos.z)); bits.push(`Épreuve la plus proche : ${tr.label} (${d} m, colonne rouge). Il en reste ${tr.left}.`); }
    if (bits.length) toast(bits.join('\n'), 6);
  }
  function pointArrow(target, label) {
    const dx = target.x - player.pos.x, dz = target.z - player.pos.z;
    const ang = Math.atan2(-dx, -dz) - player.yaw;
    const dy = target.y - (player.pos.y + 1);
    arrow.hidden = false;
    arrow.querySelector('span').style.transform = `rotate(${-ang}rad)`;
    arrow.querySelector('b').textContent = `${label} · ${Math.round(Math.hypot(dx, dz))} m${dy > 2 ? ' · en haut' : dy < -2 ? ' · en bas' : ''}`;
  }
  function nearestMeat() {
    let best = null, bd = 1e9;
    for (const d of drops) if (portionsOf(d.it)) { const dd = d.pos.distanceTo(player.pos); if (dd < bd) { bd = dd; best = d.pos; } }
    for (const c of containers.values()) if (c.items.some(portionsOf)) { const dd = Math.hypot(c.s.pos.x - player.pos.x, c.s.pos.y - player.pos.y, c.s.pos.z - player.pos.z); if (dd < bd) { bd = dd; best = c.s.pos; } }
    return best;
  }
  function updateSense(dt) {
    if (senseCool > 0) senseCool -= dt;
    arrow.hidden = true;
    if (senseShow > 0 && hatch?.open) { senseShow -= dt; pointArrow(hatch.pos, 'LA TRAPPE'); arrow.className = 'corpse'; }
    else if (senseShow > 0) {
      senseShow -= dt;
      // première moitié : le cadavre ; seconde moitié : l'épreuve la plus proche pas encore faite (v0.8)
      const tr = senseShow < R.SENSE.show / 2 ? acts.nearestTrial?.(player.pos) : null;
      if (tr) pointArrow(tr.pos, 'ÉPREUVE'); else pointArrow(tub, 'LE CADAVRE');
      arrow.className = 'corpse';
    }
    else if (g.effects.pendulum > 0) { const m = nearestMeat(); if (m) { pointArrow(m, 'VIANDE'); arrow.className = 'meat'; } }
    // battements de cœur : plus forts et plus rapides près de la baignoire
    const d = tub ? tub.distanceTo(player.pos) : 1e9;
    if (d < R.SENSE.heartbeat && (beat -= dt) <= 0) {
      const k = 1 - d / R.SENSE.heartbeat;
      beat = 1.4 - k * 0.6 - Math.max(0, tier) * 0.08;
      sound.heartbeat(tub, 0.15 + k * 0.6);
    }
  }

  // ------------------------------------------------------------------ frayeurs (dix variantes, plus fréquentes avec les paliers)
  //  silhouette pâle au bout du couloir · pas derrière soi · porte qui claque · coups dans le mur · souffle à l'oreille
  //  rire d'enfant et boîte à musique · les lampes meurent · mot subliminal · quelque chose rampe · la lampe torche s'éteint
  let scareTimer = 70, ghost = null, ghostT = 0, crawler = null, crawlT = 0;
  loadCharacter('secte').then((c) => {
    if (!c) return;
    ghost = c; applyLook(c, { cult: { robe: 'ivoire', mask: 'porcelaine', extra: 'aucun' } });
    ghost.root.visible = false; scene.add(ghost.root);
  }).catch(() => {});
  // le rampant (modèle Krea « rampant », à défaut l'ancien corps) ; le modèle regarde vers +z
  (hasProp('rampant') ? loadProp('rampant', { size: 1.6, axis: 'max', texSize: 128 }) : loadProp('reveil_b', { size: 1.45, axis: 'max', texSize: 128 })).then((m) => {
    if (!m) return;
    const sz = m.userData.size;
    m.userData.headYaw = sz.x > sz.z ? Math.PI / 2 : 0;
    crawler = m; m.visible = false; scene.add(m);
  }).catch(() => {});
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  function clearLine(a, b) {
    if (nav) return nav.los(a, b);
    ray.origin.copy(a); ray.direction.subVectors(b, a); const len = ray.direction.length(); ray.direction.normalize();
    for (const c of world.colliders) {
      if (Math.max(a.x, b.x) < c.min.x || Math.min(a.x, b.x) > c.max.x || Math.max(a.z, b.z) < c.min.z || Math.min(a.z, b.z) > c.max.z) continue;
      if (ray.intersectBox(c, hit) && hit.distanceTo(a) < len - 0.3) return false;
    }
    return true;
  }
  const subliminal = document.createElement('div');
  subliminal.id = 'subliminal'; subliminal.hidden = true;
  document.getElementById('hud').appendChild(subliminal);
  const WORDS = ['DERRIÈRE TOI', 'IL A FAIM', 'TU ES À LUI', 'NOURRIS-LE', 'RESTE', 'IL TE VOIT', 'NE TE RETOURNE PAS'];
  const SCARES = ['ghost', 'steps', 'slam', 'knock', 'breath', 'laugh', 'lights', 'word', 'crawl', 'torch'];
  let lastScare = '';
  function scare(kind = null) {
    const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const eye = player.pos.clone().setY(player.pos.y + 1.5);
    const behind = (d, y = 1.5) => player.pos.clone().addScaledVector(fwd, -d).setY(player.pos.y + y);
    if (!kind) { do kind = SCARES[Math.floor(Math.random() * SCARES.length)]; while (kind === lastScare); }
    lastScare = kind;
    switch (kind) {
      case 'ghost': {
        if (!ghost) return scare('steps');
        for (let k = 0; k < 10; k++) {
          const dist = 6 + Math.random() * 9, side = (Math.random() - 0.5) * 0.4;
          const p = player.pos.clone().addScaledVector(fwd, dist).addScaledVector(right, side * dist);
          if (nav) { const n = nav.nearest(p, 1.2); if (n < 0) continue; p.copy(nav.point(n)); }
          if (!clearLine(eye, p.clone().setY(p.y + 1.5))) continue;
          ghost.root.position.copy(p); ghost.root.rotation.y = Math.atan2(player.pos.x - p.x, player.pos.z - p.z);
          ghost.root.visible = true; ghostT = 1.1; ghost.update(0, 0, 0);
          sound.stinger(0.7); g.glitch = 0.6;
          return;
        }
        return scare('knock');
      }
      case 'steps': for (let k = 0; k < 5; k++) setTimeout(() => sound.stomp(behind(3.5 - k * 0.5, 0), 0.5), k * 480); break;
      case 'slam': sound.slam(player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 20, 0, (Math.random() - 0.5) * 20)), 1); break;
      case 'knock': sound.knock(player.pos.clone().addScaledVector(right, Math.random() < 0.5 ? 1.5 : -1.5).setY(player.pos.y + 1.4), 0.9); break;
      case 'breath': sound.breath(behind(0.5), 0.6, 2); g.glitch = 0.35; break;
      case 'laugh': {
        const a = Math.random() * Math.PI * 2, p = player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 12, 1, Math.sin(a) * 12));
        sound.laugh(p, 0.5); setTimeout(() => sound.musicbox(p, 6), 1200);
        break;
      }
      case 'lights': world.flickerBoost = 7; blackout = 2.5; setTimeout(() => sound.whisper(behind(0.4), 0.8), 1200); break;
      case 'word':
        subliminal.textContent = WORDS[Math.floor(Math.random() * WORDS.length)];
        subliminal.hidden = false; g.glitch = 1;
        setTimeout(() => { subliminal.hidden = true; }, 140);
        break;
      case 'crawl': {
        // une chose traverse le couloir devant vous en se traînant, par à-coups, puis disparaît dans le noir
        if (!crawler) return scare('breath');
        let from = null, to = null;
        for (let k = 0; k < 10 && !from; k++) {
          const dist = 4.5 + Math.random() * 4, side = Math.random() < 0.5 ? 1 : -1;
          const mid = player.pos.clone().addScaledVector(fwd, dist);
          const a = mid.clone().addScaledVector(right, -3.2 * side), b = mid.clone().addScaledVector(right, 3.2 * side);
          if (nav) {
            const na = nav.nearest(a, 0.5), nb = nav.nearest(b, 0.5);
            if (na < 0 || nb < 0) continue;
            a.copy(nav.point(na)); b.copy(nav.point(nb));
            if (Math.abs(a.y - player.pos.y) > 0.3 || Math.abs(b.y - player.pos.y) > 0.3) continue;
          }
          const lo = (p) => p.clone().setY(p.y + 0.35);
          if (!clearLine(lo(a), lo(b)) || !clearLine(eye, lo(mid))) continue;
          from = a; to = b;
        }
        if (!from) return scare('knock');
        const dir = to.clone().sub(from); const len = dir.length(); dir.normalize();
        crawler.position.copy(from);
        crawler.rotation.set(0, Math.atan2(dir.x, dir.z) + crawler.userData.headYaw, 0);
        crawler.visible = true; crawlT = 0;
        crawler.userData.path = { from, dir, len, d: 0 };
        world.flickerBoost = 4; blackout = 2.2;
        sound.screech(from, 0.45); sound.squelch(from, 0.7); setTimeout(() => sound.breath(to, 0.5, 2), 500);
        break;
      }
      case 'torch': g.torchKill = 1.6; sound.click(); setTimeout(() => sound.breath(behind(0.6), 0.5, 1), 300); break;
    }
  }
  function updateScares(dt) {
    if (ghostT > 0) {
      ghostT -= dt;
      // elle disparaît dès qu'on la regarde en face, ou au bout d'un instant
      const v = ghost.root.position.clone().sub(player.pos); v.y = 0; v.normalize();
      const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      if (ghostT <= 0 || (v.dot(fwd) > 0.985 && ghostT < 0.8)) { ghost.root.visible = false; ghostT = 0; }
    }
    if (crawler?.visible && crawler.userData.path) {
      // à-coups : il tire son corps, s'arrête, recommence (plus vite à chaque fois)
      const P = crawler.userData.path; crawlT += dt;
      const pulse = Math.max(0, Math.sin(crawlT * 7.5));
      const v = (0.6 + crawlT * 1.6) * pulse * pulse * 2.2;
      P.d += v * dt;
      crawler.position.copy(P.from).addScaledVector(P.dir, P.d);
      crawler.position.y = P.from.y + 0.02 + pulse * 0.05;
      crawler.rotation.z = Math.sin(crawlT * 7.5) * 0.06;
      if (P.d > P.len || crawlT > 4) { crawler.visible = false; crawler.userData.path = null; sound.slam(crawler.position, 0.35); }
    }
    if (g.torchKill > 0) g.torchKill -= dt;
    if ((scareTimer -= dt) <= 0) {
      const [lo, hi] = tier < 0 ? [90, 160] : R.SCARES.every;
      scareTimer = (lo + Math.random() * (hi - lo)) * (1 - Math.max(0, tier) * 0.12);
      if (!g.caged && !hunter?.chasing) scare();
    }
  }

  // ------------------------------------------------------------------ l'exorciste (IA) : coups, mise à terre, cage, cachettes
  const D = R.HUNTER.levels[difficulty] || R.HUNTER.levels.normal;
  const eyeInd = document.createElement('div');
  eyeInd.id = 'eye-ind'; eyeInd.innerHTML = `<i>${icon('eye')}</i><b></b>`; eyeInd.hidden = true;
  document.getElementById('hud').appendChild(eyeInd);
  const hideEl = document.createElement('div');
  hideEl.id = 'hide-view'; hideEl.hidden = true;
  document.getElementById('hud').appendChild(hideEl);
  // endurance (STAMINA) et « se débattre » (CARRY)
  for (const id of ['stamina', 'wiggle']) document.getElementById(id)?.remove();
  const stamEl = document.createElement('div');
  stamEl.id = 'stamina'; stamEl.innerHTML = `${icon('run')}<span><i></i></span>`; stamEl.hidden = true;
  document.getElementById('hud').appendChild(stamEl);
  const wigEl = document.createElement('div');
  wigEl.id = 'wiggle'; wigEl.hidden = true;
  wigEl.innerHTML = '<h3>SE DÉBATTRE</h3><div class="dir"></div><div class="bar"><i></i></div><p>Appuyez sur la touche allumée (ou ← / →). Une erreur fait reculer la jauge.</p>';
  document.getElementById('hud').appendChild(wigEl);
  player.staminaCfg = R.STAMINA; player.stamina = 1; player.tired = false;
  const WIG = () => [`← ${keyName.KeyA}`, `${keyName.KeyD} →`];
  function drawWiggle() {
    const c = g.carried; wigEl.hidden = !c;
    if (!c) return;
    html(wigEl.querySelector('.dir'), WIG().map((k, i) => `<kbd class="${i === c.dir ? 'on' : ''}">${k}</kbd>`).join(''));
    wigEl.querySelector('.bar i').style.width = `${Math.min(1, c.wig) * 100}%`;
  }
  function wiggle(code) {
    const c = g.carried; if (!c) return;
    const k = code === 'KeyA' || code === 'ArrowLeft' ? 0 : code === 'KeyD' || code === 'ArrowRight' ? 1 : -1;
    if (k < 0) return;
    const now = performance.now() / 1000;
    if (k === c.dir && now - (c.last || 0) < R.CARRY.gap) return;   // trop vite : la secousse ne compte pas
    if (k === c.dir) { c.last = now; c.wig += 1 / R.CARRY.presses; c.dir = Math.random() < 0.5 ? 0 : 1; sound.creak(player.pos, 0.2); c.shake = 0.15; }
    else { c.wig = Math.max(0, c.wig - R.CARRY.miss); ui.flash('rgba(40,0,0,0.35)'); }
    if (c.wig >= 1) escapeCarry();
    drawWiggle();
  }
  function escapeCarry() {
    const c = g.carried; g.carried = null; g.ui = null; drawWiggle();
    hunter?.drop(R.CARRY.stun);
    const at = hunter ? hunter.pos.clone() : player.pos.clone();
    const n = nav?.nearest(at, 2); const p = n != null ? nav.point(n) : at;
    player.setMode('normal'); player.teleport(new THREE.Vector3(p.x, p.y + 0.05, p.z), player.yaw); player.pitch = 0;
    g.grace = R.CARRY.grace; g.stats.escapes++; speed();
    sound.screech(player.pos, 0.6); ui.flash('rgba(255,255,255,0.4)');
    ui.banner('ÉCHAPPÉ', `L'exorciste est sonné ${R.CARRY.stun} s. Pendant ${R.CARRY.grace} s, son prochain coup ne comptera pas : fuyez !`, 3.5);
  }
  let smokeOrigin = null;
  const hunter = net ? createRemoteHunter({ remotes, net, nav, player, hooks: { hidden: () => !!g.hide || !!g.caged || !!g.spectating } }) : nav && difficulty !== 'paisible' ? createHunter({
    world, nav, grid, scene, player, sound, difficulty, look,
    hooks: {
      hidden: () => !!g.hide || !!g.caged || g.cheats.invisible,
      torchOn: () => torchOn(),
      inSmoke: () => g.effects.incense > 0 && smokeOrigin && smokeOrigin.distanceTo(player.pos) < 4.5,
      hit: (part, msg) => takeHit(part, msg),
      arrive: () => { ui.banner("L'EXORCISTE ENTRE", "Il est devant la maison. Éteignez votre lampe (F), accroupissez-vous, cachez-vous dans une armoire (T).", 5); sound.slam(world.spawn.pos, 1); sound.clockStrike(1, 0.5); },
      spotted: () => { sound.stinger(0.8); g.glitch = 0.8; ui.flash('rgba(120,0,0,0.35)'); toast('IL VOUS A VU. Courez !', 2.5); },
      lost: () => toast('Il vous a perdu de vue…', 2.5),
      prayer: () => { g.glitch = 0.4; toast("Une prière vous cherche… l'exorciste sait où vous êtes.", 3); },
      blessStart: () => { ui.banner("IL BÉNIT LA BAIGNOIRE", "Le cadavre perd de sa chair. Empêchez-le : approchez-vous de la baignoire.", 4); sound.clockStrike(1, 0.6); },
      bless: () => { addPortions(-R.HUNTER.blessPortions, null, true); toast(`L'exorciste a béni la baignoire : −${R.HUNTER.blessPortions} portions (${g.portions} / ${target}).`, 4); sound.groan(tub, 1, 2.5); },
      progress: () => g.portions / target,
      pullOut: () => { toast(`Il vous arrache de ${R.SEARCHABLE[g.hide?.s.name] || 'votre cachette'} !`); leaveHide(); downed(); },
      // cachettes (v0.8) : il vérifie celles qui sont proches quand il cherche
      hideNear: (p, r) => { let best = null, bd = r; for (const s of world.searchables) { if (!HIDE_IN.has(s.name) || !s.inner || Math.abs(s.pos.y - p.y) > 1.5) continue; const d = s.pos.distanceTo(p); if (d < bd && !s.checked) { bd = d; best = s; } } if (best) { best.checked = true; setTimeout(() => { best.checked = false; }, 20000); } return best; },
      checkHide: (s) => { if (g.hide?.s === s) { toast(`Il ouvre ${R.SEARCHABLE[s.name]}… et vous en arrache !`); leaveHide(); downed(); return true; } return false; },
      lost_: (part) => g.lost[part],
      toast,
    },
  }) : null;

  function takeHit(part, msg) {
    if (g.caged || g.ended || g.winning !== undefined) return;
    if (acts.qte && g.ui === 'qte') acts.cancel();   // un coup interrompt le casse-tête
    if (g.carried || g.down || g.spectating) return;
    if (g.grace > 0) { g.grace = 0; speed(); sound.screech(null, 0.4); ui.flash('rgba(255,255,255,0.35)'); toast('Le coup glisse sur vous : votre grâce est épuisée.', 3); return; }
    g.stats.hitsTaken++; g.hits++; g.hitT = R.HIT.recover;
    sound.screech(null, 0.5); g.glitch = 1; ui.flash('rgba(160,0,0,0.6)');
    player.pitch = Math.max(-1.2, player.pitch - 0.25);
    if (g.hits >= D.hits) { toast(msg); downed(); return; }
    // v0.8 : un coup ne blesse plus la jambe, l'œil ou la bouche (ça, c'est seulement en cage). Sursaut de vitesse.
    g.burst = R.HIT.burst; speed();
    toast(`${msg} Vous êtes touché (${g.hits} / ${D.hits}) : encore ${D.hits - g.hits} coup${D.hits - g.hits > 1 ? 's' : ''} et vous êtes à terre. Fuyez !`, 4);
  }
  // L'exorciste blesse un membre EN CAGE (v0.8). part : 'leg' | 'eye' | 'mouth'
  function injureCaged(part, msg) {
    if (!g.caged || g.lost[part]) return false;
    g.lost[part] = true; g.lostT[part] = R.INJURY.time; ui.setBody(g.lost); speed();
    sound.screech(null, 0.6); ui.flash('rgba(160,0,0,0.7)'); g.glitch = 1;
    const effect = { leg: 'la jambe brisée : plus de course', eye: "un œil brûlé : la moitié de votre vue s'éteint", mouth: 'la bouche scellée : vous ne pouvez plus parler' }[part];
    toast(`${msg} Vous sortirez avec ${effect} (${R.INJURY.time} s).`, 5);
    if (g.lost.leg && g.lost.eye && g.lost.mouth) { g.deathReason = 'blessures'; die('Vos blessures vous achèvent.'); }
    return true;
  }
  function die(why) {
    if (net) { spectate('dead', why); return; }   // en ligne : on regarde la fin de la partie
    g.dead = true; g.deadLose = true;
    ui.banner('VOUS ÊTES MORT', why, 3);
    g.winning = 3; sound.chase(0);
  }
  function downed() {
    if (g.ended || g.caged) return;
    // il lâche tout ce qu'il porte
    for (let i = 0; i < g.inv.length; i++) if (portionsOf(g.inv[i])) { const it = g.inv[i]; g.inv[i] = null; const a = Math.random() * 6.28; addDrop(it, { x: player.pos.x + Math.cos(a) * 0.5, y: player.pos.y + 0.02, z: player.pos.z + Math.sin(a) * 0.5 }); }
    changed();
    g.hits = 0;
    if (g.carried) return;
    if (net) { goDown(); return; }   // en ligne : à terre, l'exorciste doit venir vous ramasser
    const cages = world.cages || [];
    if (!cages.length) { g.deathReason = 'cage'; die("L'exorciste vous achève."); return; }
    // la cage la plus proche (même étage de préférence) : il vous y porte, vous pouvez vous débattre
    const cage = cages.slice().sort((a, b) => (a.pos.distanceTo(player.pos) + Math.abs(a.pos.y - player.pos.y) * 20) - (b.pos.distanceTo(player.pos) + Math.abs(b.pos.y - player.pos.y) * 20))[0];
    if (!hunter) { cageNow(cage); return; }
    if (g.ui === 'hide') leaveHide();
    if (g.ui) { ui.close?.(); acts.cancel(); g.ui = null; }
    ui.flash('rgba(0,0,0,1)'); g.glitch = 1; sound.screech(null, 0.7);
    g.carried = { cage, wig: 0, dir: Math.random() < 0.5 ? 0 : 1, shake: 0 };
    g.ui = 'carry'; player.setMode('noclip');
    hunter.carry(cage, () => { if (g.carried) { g.carried = null; drawWiggle(); player.setMode('normal'); g.ui = null; cageNow(cage); } });
    drawWiggle();
    ui.banner('À TERRE', `L'exorciste vous charge sur son épaule et vous porte vers la cage (${cage.name}). Débattez-vous !`, 3.5);
  }
  function cageNow(cage) {
    g.captures++; g.stats.captures++;
    if (g.captures > R.PRISON.times.length) { g.deathReason = 'cage'; die("Troisième capture : l'exorciste vous purifie sur-le-champ."); return; }
    ui.flash('rgba(0,0,0,1)'); g.glitch = 1;
    sound.screech(null, 0.7);
    g.caged = cage; g.prison = R.PRISON.times[g.captures - 1];
    player.teleport(cage.inside.clone(), Math.atan2(-(cage.outside.x - cage.inside.x), -(cage.outside.z - cage.inside.z)));
    hunter?.retreat(16);
    // l'exorciste IA blesse le prisonnier avant de partir (une blessure par capture)
    if (hunter && !net) {
      const parts = ['leg', 'eye', 'mouth'].filter((k) => !g.lost[k]);
      if (parts.length) { const p = parts[Math.floor(Math.random() * parts.length)]; setTimeout(() => { if (g.caged === cage) injureCaged(p, { leg: 'Avant de partir, il vous frappe la jambe au crucifix entre les barreaux.', eye: "Avant de partir, il vous jette de l'eau bénite aux yeux.", mouth: 'Avant de partir, il vous appose un sceau de silence.' }[p]); }, 1800); }
    }
    ui.banner('ENFERMÉ', `Cage de purification — ${cage.name}. Crochetez la serrure avant ${g.prison} s ou vous mourrez. (Capture ${g.captures} / 3)`, 6);
  }
  const hasLockpick = () => g.inv.some((it) => it?.id === 'lockpick');
  function releaseCage(msg) {
    const c = g.caged; if (!c) return;
    g.caged = null; g.campCage = 0; g.stats.escapes++;
    if (g.ui === 'qte') acts.cancel();
    sound.creak(c.lock, 0.9); sound.click();
    player.teleport(c.outside.clone(), player.yaw);
    g.grace = R.ANTITUNNEL.grace; speed();   // anti-tunnel : le prochain coup ne compte pas
    toast(`${msg} Pendant ${R.ANTITUNNEL.grace} s, le prochain coup ne comptera pas.`, 4);
  }
  g.lockpick = () => lockpick();   // pour les tests (console)
  function lockpick() {
    const pick = hasLockpick(), C = pick ? R.PRISON.lockpick : R.PRISON.lock;
    acts.startLock({
      title: pick ? 'CROCHETER LA SERRURE (crochet de serrurier)' : 'CROCHETER LA SERRURE', ...C,
      onTurn: (k) => sound.click(0.15 + k * 0.3),
      onStage: () => { sound.click(); sound.creak(g.caged?.lock, 0.5); toast('Un cran cède. Encore un.', 2); },
      onMiss: () => { if (!g.caged) return; sound.slam(g.caged.lock, 0.4); hunter?.hear(g.caged.lock, R.HUNTER.noise.lockFail, 'serrure'); net?.event('lockFail', { c: world.cages.indexOf(g.caged) }); },
      onDone: (ok) => { if (ok && g.caged) releaseCage('La serrure cède. Vous êtes libre : fuyez !'); },
    });
  }
  // cachette : armoire (on voit entre les planches)
  const HIDE_IN = new Set(['wardrobe', 'coffin', 'bush', 'log', 'hay']);
  const HIDE_DY = { coffin: -1.1, bush: -0.55, log: -1.25, hay: -0.6 };
  function enterHide(s) {
    if (!s.inner) return;
    if (remotes?.cult.some((r) => r.state === 'hidden' && r.hide === boxIdx.get(s))) { toast("Quelqu'un s'y cache déjà."); return; }
    const out = new THREE.Vector3(s.pos.x - s.inner.x, 0, s.pos.z - s.inner.z).normalize();
    g.hide = { s, back: player.pos.clone(), yaw: player.yaw, seen: hunter?.chasing && hunter.state.lastSeenT < 0.5 };
    player.setMode('noclip');
    player.pos.set(s.inner.x + out.x * 0.05, s.inner.y + (HIDE_DY[s.name] || 0), s.inner.z + out.z * 0.05);
    player.yaw = Math.atan2(-out.x, -out.z); player.pitch = s.name === 'coffin' ? 1.2 : 0;
    hideEl.hidden = false; hideEl.className = s.name;
    g.ui = 'hide'; sound.creak(s.pos, 0.6);
    toast(`Caché dans ${R.SEARCHABLE[s.name]}. [T] ou [E] pour sortir.`, 3);
  }
  function leaveHide() {
    if (!g.hide) return;
    const h = g.hide; g.hide = null;
    player.setMode('normal'); player.teleport(h.back, player.yaw);
    hideEl.hidden = true; g.ui = null; sound.creak(h.s.pos, 0.5);
  }
  let voiceT = 0, terrorBeat = 0;
  function updateHunter(dt, t) {
    if (!hunter) return;
    hunter.update(dt, t);
    // il entend votre voix (chat de proximité)
    if ((voiceT -= dt) <= 0) { voiceT = 0.3; if (player.voice?.range > 0) hunter.hear(player.pos.clone(), player.voice.range, 'voix'); }
    // interrompre la bénédiction : il vous voit près de la baignoire
    if (hunter.blessing && tub && player.pos.distanceTo(tub) < 7) hunter.alert(player.pos.clone());
    // bourdon : il vous poursuit, ou il est tout près
    const dist = hunter.distance();
    // rayon de terreur : battement de cœur (EQUILIBRAGE.md §5)
    const tr = hunter.chasing ? R.TERROR.chase : R.TERROR.radius;
    if (hunter.active && !hunter.carrying && !g.caged && dist < tr && (terrorBeat -= dt) <= 0) {
      const k = 1 - dist / tr;
      terrorBeat = 1.4 - k * 1.0;
      sound.heartbeat(null, 0.2 + k * 0.65);
    }
    sound.chase(hunter.chasing ? 1 : hunter.active ? Math.max(0, 1 - dist / 22) * 0.5 : 0);
    const det = hunter.chasing ? 1 : hunter.detect;
    if (g.revealT > 0) g.revealT -= dt;
    eyeInd.hidden = (det < 0.12 || !hunter.active) && !(g.revealT > 0);
    eyeInd.style.opacity = g.revealT > 0 ? 1 : Math.min(1, 0.3 + det);
    eyeInd.className = hunter.chasing ? 'chase' : g.revealT > 0 ? 'reveal' : '';
    eyeInd.querySelector('b').textContent = hunter.chasing ? 'IL VOUS VOIT' : g.revealT > 0 ? `RÉVÉLÉ · ${Math.ceil(g.revealT)} s` : det > 0.5 ? 'IL VOUS A REMARQUÉ' : '';
  }

  ui.setInventory(g.inv);
  ui.setBody(g.lost);
  // au début : où est le cadavre
  setTimeout(() => ui.banner('LE CADAVRE A FAIM', `Il attend dans ${ritualRoom.room ? `« ${ritualRoom.room} »` : 'la baignoire'}${ritualRoom.building ? ` — ${ritualRoom.building}` : ''}. Q : le sentir.`, 4.5), 300);

  // ------------------------------------------------------------------ interface publique
  let hold = 0, current = null, holdDone = false;
  // geste des mains pendant que [E] est maintenu
  const workOf = (c) => (!c ? null : c.type === 'tub' ? 'feed' : c.type === 'revive' ? 'heal' : c.type === 'free' ? 'pick' : c.type === 'act' ? (/^pb/.test(c.key) ? 'pry' : /^tr/.test(c.key) ? 'pick' : 'rummage') : 'rummage');
  const same = (a, b) => a && b && a.type === b.type && a.d === b.d && a.s === b.s && a.key === b.key;
  const needsHold = (t) => (t.type === 'search' ? R.SEARCH_TIME : t.type === 'tub' ? R.FEED_TIME : t.type === 'act' ? t.a.hold : t.type === 'revive' ? R.EXO.revive : t.type === 'free' ? R.EXO.freeTime : 0);

  // ------------------------------------------------------------------ multijoueur (net, remotes : voir net.js, remote.js)
  const P3 = (p) => [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)];
  const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const props = new Set();   // objets posés, pour ne pas les poser deux fois au rattrapage
  function spawnProp(kind, at, remote = false) {
    props.add(P3(at).join());
    const m = baseMesh(kind).clone(true); m.position.set(at.x, at.y, at.z); scene.add(m);
    world.motion?.toss(m, new THREE.Vector3(at.x, at.y + 0.9, at.z), 0.36);
    const pos = new THREE.Vector3(at.x, at.y, at.z);
    if (kind === 'trap') (world.traps ||= []).push({ pos, mesh: m, armed: true, armT: R.FRIENDLY_FIRE.arm, cult: true });
    else if (kind === 'lantern') world.addLight({ x: at.x, y: at.y + 0.45, z: at.z }, R.LANTERN);
    else if (kind === 'musicbox') sound.musicbox({ x: at.x, y: at.y + 0.2, z: at.z }, R.EFFECTS.musicbox);
    if (net && !remote) net.event('prop', { kind, pos: P3(pos) });
  }
  function armTrap(tr) { tr.armed = true; tr.cult = true; tr.armT = R.FRIENDLY_FIRE.arm; if (tr.mesh) tr.mesh.rotation.x = 0; world.motion?.hop(tr.mesh, 0.08); sound.creak(tr.pos, 0.6); sound.click(); }
  function plankNoise(p, h) { if (h - (p.crack || 0) > 0.55 || h < (p.crack || 0)) { p.crack = h; sound.creak(p.pos, 0.9); sound.stomp?.(p.pos, 0.5); p.panel.rotation.z = (Math.random() - 0.5) * 0.04; hunter?.hear(p.pos.clone(), R.PALLET.cultNoise * 0.6, 'volet'); } }

  // passage secret : on rampe dans l'âtre, noir complet dans le conduit, on ressort par l'autre cheminée
  const soot = document.createElement('div');
  soot.style.cssText = 'position:absolute;inset:0;background:#030202;opacity:0;pointer-events:none;transition:opacity .3s'; hud.toast.parentElement.prepend(soot);
  function endCrawl() { g.crawl = null; soot.style.opacity = 0; }
  function crawl(c) {
    c.cool = c.to.cool = R.CHIMNEY.cooldown;
    g.ui = 'vault'; g.crawl = { t: 0 }; g.stats.chimneys = (g.stats.chimneys || 0) + 1;
    net?.event('chimney', { a: chimneys.list.indexOf(c), b: chimneys.list.indexOf(c.to) });
    sound.rummage(c.pos); hunter?.hear(c.pos.clone(), R.CHIMNEY.noise, 'cheminée');
    player.yaw = Math.atan2(c.dir.x, c.dir.z);
    player.startMove({ to: c.inside, dur: 0.75, kind: 'vault', eye: 0.45 }, () => {
      if (!g.crawl) return;
      soot.style.opacity = 1; g.crawl.dark = R.CHIMNEY.dark; g.crawl.to = c.to; sound.creak(null, 0.5);
      player.startMove({ to: c.inside, dur: R.CHIMNEY.dark, kind: 'hold', eye: 0.45 }, () => {
        if (!g.crawl) return;
        const o = c.to;
        player.pos.copy(o.inside); player.camY = o.inside.y + 0.45; player.yaw = Math.atan2(-o.dir.x, -o.dir.z); player.pitch = 0;
        soot.style.opacity = 0; sound.rummage(o.pos); hunter?.hear(o.pos.clone(), R.CHIMNEY.noise, 'cheminée'); g.crawl.dark = 0;
        const out = player.findFree(o.front, 1.5);
        player.startMove({ to: out, dur: 0.8, kind: 'vault', eye: 0.45 }, () => { endCrawl(); if (g.ui === 'vault') g.ui = null; toast(`Vous sortez de la cheminée, couvert de suie : ${o.room}.`, 2.5); });
      });
    });
  }
  const myState = () => (g.spectating ? g.spectating : g.carried ? 'carried' : g.caged ? 'caged' : g.down ? 'down' : g.hide || g.crawl?.dark > 0 ? 'hidden' : 'free');
  let lastState = 'free';
  function report() { const st = myState(); if (net && st !== lastState) { lastState = st; net.send({ t: 'status', state: st }); } }
  function dropMeat() {   // à terre ou mort : la viande portée tombe au sol
    for (let i = 0; i < g.inv.length; i++) if (portionsOf(g.inv[i])) { const it = g.inv[i]; g.inv[i] = null; const a = Math.random() * 6.28; addDrop(it, { x: player.pos.x + Math.cos(a) * 0.5, y: player.pos.y + 0.02, z: player.pos.z + Math.sin(a) * 0.5 }); }
    changed();
  }
  function closeAll() { if (g.hide) leaveHide(); if (g.ui === 'search') closeUI(); if (g.ui) { acts.cancel(); ui.close?.(); g.ui = null; } player.move = null; if (g.crawl) endCrawl(); if (player.mode === 'noclip') player.setMode('normal'); }
  function spectate(state, why) {
    if (g.spectating) return;
    closeAll();
    if (state === 'dead') { g.dead = true; dropMeat(); }
    g.spectating = state; g.caged = null; g.carried = null; g.down = null; g.grace = 0; drawWiggle();
    const bars = (world.cages || []).find((c) => c.inside.distanceTo(player.pos) < 1.5);
    if (bars) player.teleport(bars.outside.clone());   // sortir de la cage : le vol libre ne traverse pas les barreaux
    player.prone = false; player.setMode('fly'); speed(); report(); sound.chase(0);
    ui.banner(state === 'escaped' ? 'ÉVADÉ' : 'VOUS ÊTES MORT', `${why ? `${why} ` : ''}Vous regardez la fin de la partie (vol libre : Z Q S D, Espace, Ctrl).`, 5);
  }
  function goDown() {
    closeAll();
    g.down = { t: R.EXO.downTime }; player.prone = true; speed(); report();
    ui.banner('À TERRE', "Un frère peut vous relever (E maintenu). Sinon l'exorciste viendra vous ramasser.", 4);
  }
  function standUp(msg) { g.down = null; player.prone = false; g.hits = 1; g.hitT = R.HIT.recover; speed(); toast(msg, 3); report(); }
  // qui fait réapparaître la viande ? Le premier membre de la secte encore connecté
  function meatAuthority() {
    const mine = net.match?.roster.find((r) => r.id === net.me.id)?.num ?? 0;
    return !remotes.cult.some((r) => !r.left && r.num < mine);
  }
  // ligne de sel et double de l'exorciste (vus chez la secte)
  const salts = [];
  let decoy = null, decoyModel = null, prevPos = null;
  function setDecoy(e) {
    decoy = e.on ? e : null;
    if (decoy && !decoyModel) { decoyModel = 'load'; loadCharacter('exorciste').then((c) => { decoyModel = c; if (c) { applyLook(c, remotes.exo?.look || DEFAULT_LOOK); scene.add(c.root); placeDecoy(); } }).catch(() => {}); }
    placeDecoy();
  }
  function placeDecoy() {
    if (!decoyModel?.root) return;
    decoyModel.root.visible = !!decoy; if (!decoy) return;
    decoyModel.root.position.set(...decoy.pos); decoyModel.root.rotation.y = decoy.yaw + Math.PI; decoyModel.update(0, 0, 0);
  }
  // liste des frères, en haut à droite (même style que la liste de l'exorciste)
  const mates = net ? document.createElement('div') : null;
  if (mates) { mates.id = 'roster'; document.getElementById('hud').appendChild(mates); }
  function drawMates() {
    const L = { free: 'Libre', hidden: 'Caché', down: 'À terre', carried: 'Emporté', caged: 'En cage', dead: 'Mort', escaped: 'Évadé' };
    html(mates, rosterHTML(remotes.cult.map((r) => ({
      name: r.name, state: r.state, left: r.left, captures: net.status.get(r.id)?.captures || 0,
      note: (r.left ? 'Parti' : r.state === 'caged' ? world.cages[r.cage]?.name || L.caged : L[r.state] || r.state) + (r.gone || !r.seen ? '' : ` · ${Math.round(r.pos.distanceTo(player.pos))} m`),
      secs: r.state === 'caged' ? r.extra.pr : r.state === 'down' ? r.extra.dn : null,
    }))));
  }
  const doneActs = new Set();
  let snapT = 0, matesT = 0;
  function netUpdate(dt, t) {
    if (!net) return;
    if (g.down && (g.down.t -= dt) <= 0) standUp('Vous vous relevez seul.');
    if (g.frozenT > 0 && (g.frozenT -= dt) <= 0) { g.frozenT = 0; speed(); }
    report();
    if (g.winning !== undefined) { sendSnap(dt); return; }   // partie finie : les autres doivent encore nous voir (cage, à terre)
    acts.acts.forEach((a, i) => { if (a.done && !doneActs.has(i)) { doneActs.add(i); if (!a.remote) net.event('act', { i }); } });   // épreuve réussie : faite pour toute la secte
    // ligne de sel : franchie, elle paralyse et révèle
    for (let i = salts.length - 1; i >= 0; i--) {
      const l = salts[i];
      if (net.now() > l.until) { scene.remove(l.mesh); salts.splice(i, 1); continue; }
      if (myState() !== 'free' || player.mode !== 'normal' || !prevPos || prevPos.distanceTo(player.pos) > 3 || Math.abs(player.pos.y - l.a.y) > 1) continue;
      if (segCross(prevPos, player.pos, l.a, l.b) || segDist(player.pos, l.a, l.b) < 0.3) {
        scene.remove(l.mesh); salts.splice(i, 1);
        g.frozenT = R.EXO.salt.stun; speed(); dropMeat(); g.glitch = 1;
        sound.screech(null, 0.6); ui.flash('rgba(240,240,230,0.5)');
        toast(`Une ligne de sel vous brûle les pieds : paralysé ${R.EXO.salt.stun} s, et l'exorciste le sait !`, 4);
        net.event('saltHit', { id: l.id });
      }
    }
    (prevPos ||= new THREE.Vector3()).copy(player.pos);
    if ((matesT -= dt) <= 0) { matesT = 0.3; drawMates(); }
    sendSnap(dt);
  }
  function sendSnap(dt) {
    if ((snapT -= dt) <= 0) {
      snapT = 1 / SNAP_HZ;
      net.send(snapshot(net, player, {
        st: stateCode(myState()), to: torchOn() && g.battery > 0 ? 1 : 0, mu: g.lost.mouth ? 1 : 0,
        inj: (g.lost.leg ? 1 : 0) | (g.lost.eye ? 2 : 0) | (g.lost.mouth ? 4 : 0),
        h: g.hide ? boxIdx.get(g.hide.s) : -1, c: g.caged ? world.cages.indexOf(g.caged) : -1,
        hn: g.hits, ...(g.grace > 0 ? { gr: 1 } : {}), ...(g.caged ? { pr: Math.ceil(g.prison) } : {}), ...(g.down ? { dn: Math.ceil(g.down.t) } : {}),
      }));
    }
  }
  if (net) {
    const byNid = (nid) => drops.find((d) => d.nid === nid);
    const setHatch = (st) => {
      if (st === 'open' && hatch?.openUp()) { senseCool = 0; ui.banner("LA TRAPPE S'OUVRE", "Une trappe s'est ouverte quelque part : l'atteindre, c'est survivre. [Q] pour la sentir.", 5); }
      if (st === 'closed') hatch?.close();
    };
    const setTotal = (n) => { g.portions = n; world.setCorpseProgress?.(n / target); checkTiers(); };
    const offs = [
      net.on('portions', (m) => {
        setTotal(m.total);
        if (m.delta < 0) { ui.banner('LA BAIGNOIRE EST BÉNIE', `L'exorciste a fait perdre ${-m.delta} portions au cadavre.`, 3); sound.groan(tub, 1, 2.5); }
        if (m.bell) { sound.clockStrike(1, 0.9); if (m.by === net.me.id) toast("Un glas sonne : l'exorciste a entendu où vous avez nourri le cadavre.", 3); }
      }),
      net.on('state', (m) => { setTotal(m.portions); if (m.hatch !== 'hidden') setHatch(m.hatch); }),
      net.on('hatch', (m) => { setHatch(m.state); if (m.state === 'closed') toast("L'exorciste a refermé la trappe.", 3); }),
      net.on('status', (m) => {
        const r = remotes.get(m.id); if (!r || r.role !== 'cult') return;
        const T = { down: `${r.name} est à terre !`, caged: `${r.name} est en cage : allez l'ouvrir !`, dead: `${r.name} est mort.`, escaped: `${r.name} s'est enfui par la trappe.` }[m.state];
        if (T) toast(T, 3.5);
      }),
      net.on('clock', (m) => { toast(m.by === net.me?.id ? `Le temps ralentit : +${R.EFFECTS.watch} s pour le rituel.` : `Un frère a ralenti le temps : +${R.EFFECTS.watch} s.`, 3); sound.clockStrike(1, 0.4); }),
      net.on('end', (m) => {
        if (g.ended || g.netResult) return;
        closeAll(); g.carried = null; drawWiggle();
        g.netResult = { won: m.winner === 'cult', draw: m.winner === 'draw', escaped: g.spectating === 'escaped', why: m.reason };
        if (m.winner === 'cult' && m.reason === 'ritual') win();
        else { g.winning = 3.5; ui.banner(m.winner === 'cult' ? 'VICTOIRE' : m.winner === 'draw' ? 'MATCH NUL' : "L'EXORCISTE A GAGNÉ", R.END_REASON[m.reason] || '', 3.5); }
      }),
      net.on('e', (e) => {
        if (g.ended) return;
        const snd = e.r ? null : sound;   // e.r : rattrapage après une coupure (sans bruit ni message)
        const me = remotes.get(e.from)?.role === 'exo';   // certaines actions ne viennent que de l'exorciste
        switch (e.k) {
          case 'take': { const d = byNid(e.nid); if (d) removeDrop(d, true, e.r ? null : e.from); break; }
          case 'drop': if (!byNid(e.nid) && R.ITEMS[e.it?.id]) { const d = addDrop(e.it, { x: e.pos[0], y: e.pos[1], z: e.pos[2] }, e.spot >= 0 ? world.meatSpots[e.spot] : null, e.nid); if (!e.r && !(e.spot >= 0)) world.motion?.toss(d.mesh, d.mesh.position.clone().add(new THREE.Vector3(0, 1.1, 0))); } break;
          case 'box': {
            const s2 = world.searchables[e.i], c = s2 && containers.get(s2);
            if (c && Array.isArray(e.items)) { if (openBox === c) { openBox = null; closeUI(); if (!e.r) toast('Un frère a fouillé ce meuble en même temps que vous.', 2.5); } c.items.splice(0, c.items.length, ...e.items); c.opened = true; }
            break;
          }
          case 'act': doneActs.add(e.i); acts.remoteDone(e.i); break;
          case 'prop': if (R.ITEMS[e.kind] && !(e.r && (e.kind === 'musicbox' || props.has(e.pos.join())))) spawnProp(e.kind, { x: e.pos[0], y: e.pos[1], z: e.pos[2] }, true); break;
          case 'trapGone': { const p = V3(e.pos); for (const tr of world.traps || []) if (tr.armed && tr.pos.distanceTo(p) < 0.2) { tr.armed = false; if (tr.mesh) { tr.mesh.rotation.x = 0.3; world.motion?.hop(tr.mesh); world.motion?.burst(tr.pos.clone().setY(tr.pos.y + 0.25), 'meat', 22, { floor: tr.pos.y }); } if (me && !e.r) toast("L'exorciste hurle : il est pris dans un piège à loup !", 3); } break; }
          case 'trapArm': { const p = V3(e.pos); for (const tr of world.traps || []) if (!tr.armed && tr.pos.distanceTo(p) < 0.2) armTrap(tr); break; }
          case 'chimney': for (const i of [e.a, e.b]) { const c = chimneys.list[i]; if (c) { c.cool = Math.max(c.cool, 3); snd?.rummage(c.pos); } } break;
          case 'smoke': smokeAt(V3(e.pos)); break;
          case 'window': { const w = world.windows?.[e.i]; if (w && !w.broken) { w.broken = true; w.box.off = true; world.breakGlass?.(w); snd?.shatter(w.pos.clone().setY(w.y + 1.5), 1); } break; }
          case 'pallet': {
            const pl = pallets.list[e.i]; if (!pl || pl.state !== 'up') break;
            const hit = !g.caged && !g.carried && !g.spectating && player.mode === 'normal' && pallets.under(pl, player.pos);
            pallets.dropRemote(pl); snd?.slam(pl.pos, 1, 6);
            if (hit) { pallets.pushOut(pl, player); if (R.FRIENDLY_FIRE.on) { g.frozenT = R.FRIENDLY_FIRE.palletStun; speed(); ui.flash('rgba(160,0,0,0.4)'); toast(`Le volet d'un frère vous tombe dessus : sonné ${R.FRIENDLY_FIRE.palletStun} s.`, 3); } }
            break;
          }
          case 'palletBreak': { const pl = pallets.list[e.i]; if (pl) { pallets.destroy(pl); snd?.slam(pl.pos, 0.9, 6); if (me && !e.r && pl.pos.distanceTo(player.pos) < 25) toast("L'exorciste fracasse un volet.", 2); } break; }
          case 'mouths': mouths.setOpen(e.open); if (!e.r) toast(`Les bouches d'ombre changent. Ouvertes : ${mouths.open.map((m) => m.name).join(', ')}.`, 4); break;
          case 'salt': {
            if (!me) break;
            const a = V3(e.a), b = V3(e.b), c = a.clone().lerp(b, 0.5);
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(a.distanceTo(b), 0.025, 0.18), new THREE.MeshStandardMaterial({ color: 0xf4f4ec, roughness: 1, emissive: 0x303028 }));
            mesh.position.copy(c).setY(a.y + 0.012); mesh.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); scene.add(mesh);
            salts.push({ id: e.id, a, b, until: e.until, mesh });
            break;
          }
          case 'saltHit': { const i = salts.findIndex((l) => l.id === e.id); if (i >= 0) { scene.remove(salts[i].mesh); salts.splice(i, 1); } break; }
          case 'double': if (me) setDecoy(e); break;
          case 'hit': if (me) takeHit(null, "Le crucifix de l'exorciste vous frappe."); break;
          case 'pickup':
            if (!me || (!g.down && !g.hide)) break;
            if (g.hide) { toast("L'exorciste vous arrache de votre cachette !"); leaveHide(); dropMeat(); }
            closeAll(); g.hits = 0;
            g.down = null; player.prone = false; g.carried = { cage: null, wig: 0, dir: Math.random() < 0.5 ? 0 : 1, shake: 0 };
            g.ui = 'carry'; player.setMode('noclip'); speed(); drawWiggle(); report();
            hunter.carry(null, (cage) => { g.carried = null; drawWiggle(); player.setMode('normal'); g.ui = null; cageNow(cage); });
            ui.flash('rgba(0,0,0,1)'); ui.banner('EMPORTÉ', "L'exorciste vous charge sur son épaule. Débattez-vous !", 3.5);
            break;
          case 'cage': { const cage = world.cages[e.i]; if (me && cage && g.carried) { hunter.arrive(cage); speed(); report(); } break; }
          case 'injure': if (me && ['leg', 'eye', 'mouth'].includes(e.part)) injureCaged(e.part, "L'exorciste s'acharne sur vous entre les barreaux."); break;
          case 'free': if (g.caged) { releaseCage(e.camp ? "L'exorciste est resté trop près : la cage se rouvre d'elle-même." : `${remotes.get(e.from)?.name || 'Un frère'} ouvre votre cage !`); report(); } break;
          case 'revive': if (g.down) standUp(`${remotes.get(e.from)?.name || 'Un frère'} vous relève !`); break;
          case 'prayer': if (me && !g.spectating && V3(e.pos).distanceTo(player.pos) < R.EXO.pray.range) { g.glitch = 0.4; g.revealT = R.EXO.pray.show; toast("Une prière vous cherche… l'exorciste sait où vous êtes.", 3); } break;
        }
      }),
    ];
    if (net.match?.portions) setTotal(net.match.portions);
    if (net.match?.hatch === 'open') setHatch('open');
    g.netOff = () => offs.forEach((f) => f());
  }

  const api = {
    state: g,
    drops,
    containers,
    get acts() { return acts; },
    get ghost() { return ghost; },
    get hunter() { return hunter; },
    get glitch() { return g.glitch; },
    get torchKilled() { return g.torchKill > 0; },
    get hiding() { return !!g.hide; },
    // bruits de pas (player.onStep) : l'exorciste les entend
    onStep(loud) {
      if (!hunter || g.hide) return;
      const N = R.HUNTER.noise;
      hunter.hear(player.pos.clone(), loud >= 1 ? N.run : loud < 0.3 ? N.crouch : N.walk, 'pas');
    },
    onLand(force) { if (hunter && force > 0.6) hunter.hear(player.pos.clone(), R.HUNTER.noise.land, 'chute'); },
    // chute (v0.8) : sauter d'une fenêtre d'étage casse la jambe
    onFall(drop) {
      if (drop < R.FALL.leg || g.ended || g.caged || g.carried || g.spectating) return;
      sound.screech(null, 0.6); sound.slam(null, 0.7); ui.flash('rgba(160,0,0,0.6)'); g.glitch = 1;
      player.pitch = Math.max(-1.2, player.pitch - 0.4);
      hunter?.hear(player.pos.clone(), 25, 'chute');
      if (!g.lost.leg) { g.lost.leg = true; g.lostT.leg = Math.max(g.lostT.leg || 0, R.FALL.legTime); ui.setBody(g.lost); speed(); }
      toast(`Vous retombez mal de ${drop.toFixed(1)} m : jambe cassée, plus de course pendant ${R.FALL.legTime} s.`, 4);
    },
    get ui() { return g.ui; },
    get frozen() { return !!net && (!net.started || !!g.down); },   // en ligne : on attend le départ ; à terre, on ne bouge plus
    // appelé à chaque image pendant le jeu (pas en pause ni dans le mode dieu)
    update(dt, t, input) {
      if (toastTimer > 0 && (toastTimer -= dt) <= 0) hud.toast.classList.remove('on');
      drawXray(t);
      if (player.hands) player.hands.work = g.ended || g.spectating || g.down || g.carried ? null : g.ui === 'qte' ? 'pick' : hold > 0 && !g.ui ? workOf(current) : null;
      if (g.ended) return;
      if (net && !net.started && !g.netResult) {   // tout le monde charge la carte
        g.time = net.timeLeft(); say(hud.prompt, net.match?.startAt ? '' : 'En attente des autres joueurs…');
        netUpdate(dt, t); drawHud(); return;
      }
      if (g.winning !== undefined) { if (net) netUpdate(dt, t); if ((g.winning -= dt) <= 0) { if (g.netResult) end(g.netResult.won, g.netResult); else if (g.escaped) end(false, { draw: true, escaped: true }); else end(!g.deadLose); } drawHud(); return; }

      if (net) g.time = net.timeLeft();   // en ligne : l'horloge du serveur
      else if (!g.cheats.freeze) g.time -= dt;
      if (!net && g.time <= 0) {
        // EQUILIBRAGE.md §11 : sans capture, le temps écoulé n'est pas une victoire de l'exorciste
        g.time = 0; drawHud();
        if (!hunter || g.stats.captures > 0 || g.dead) end(false); else end(false, { draw: true });
        return;
      }
      // la trappe : dernière chance (EQUILIBRAGE.md §12)
      if (!net && hatch && hatch.state === 'hidden' && g.time < R.HATCH.lastMinutes && g.portions < target * R.HATCH.ritualBelow && !g.caged) {
        hatch.openUp(); senseCool = 0;
        ui.banner('LA TRAPPE S\'OUVRE', 'Le rituel ne sera pas fini à temps. Une trappe s\'est ouverte quelque part : l\'atteindre, c\'est survivre. [Q] pour la sentir.', 5);
      }
      hatch?.update(dt);
      if (g.cheats.infiniteBattery) g.battery = 1;

      // effets en cours
      for (const k in g.effects) if (g.effects[k] > 0) { g.effects[k] = Math.max(0, g.effects[k] - dt); if (!g.effects[k]) { speed(); toast({ eye: "L'œil se referme.", adrenaline: "L'adrénaline retombe.", pendulum: "Le pendule s'immobilise.", incense: "La fumée se dissipe." }[k] || ''); } }
      if (g.effects.adrenaline > 0) speed();

      // viande qui réapparaît, sang, mouches, objet tenu qui se balance
      if ((respawnTimer -= dt) <= 0) { respawnTimer = R.MEAT.respawn; if (!net || meatAuthority()) respawn(); }
      bleed();
      let near = null, nd = R.MEAT.flies;
      for (const d of drops) if (portionsOf(d.it)) { const dd = d.pos.distanceTo(player.pos); if (dd < nd) { nd = dd; near = d; } }
      sound.flies(near ? near.pos : null, near ? 1 - nd / R.MEAT.flies : 0);
      { const b = heldId === 'meatBig' ? -0.38 : -0.27; if (player.hands) player.hands.sway(held, { x: 0.24, y: b, z: -0.5 }, player, dt, t); }
      world.motion?.pulse(drops, dt);
      acts.update(dt, t);
      updateSmoke(dt);
      updateSense(dt);
      updateScares(dt);
      updateHunter(dt, t);
      netUpdate(dt, t);
      // anti-camping (EQUILIBRAGE.md §2) : l'exorciste ne peut pas rester près de votre cage ni de la baignoire
      if (!net && hunter?.active && !hunter.carrying) {   // en ligne : c'est la partie de l'exorciste qui le surveille
        const A = R.ANTICAMP, hp = hunter.pos;
        if (g.caged) {
          const near = hp.distanceTo(g.caged.pos) < A.radius;
          g.campCage = near ? (g.campCage || 0) + dt : Math.max(0, (g.campCage || 0) - dt * A.decay);
          if (g.campCage >= A.cage) releaseCage("L'exorciste est resté trop près : la cage se rouvre d'elle-même.");
        }
        if (tub) {
          const near = hp.distanceTo(tub) < A.tubRadius;
          g.campTub = near ? (g.campTub || 0) + dt : Math.max(0, (g.campTub || 0) - dt * A.decay);
          if (g.campTub >= A.tub) { g.campTub = 0; hunter.stun(A.stun); sound.groan(tub, 1.3, 3); toast(`Le cadavre se convulse et repousse l'exorciste : il est sonné ${A.stun} s.`, 3.5); }
        }
      }
      pallets.update(dt, net ? null : hunter, (p) => { sound.slam(p.pos, 0.9); if (p.pos.distanceTo(player.pos) < 25) toast("L'exorciste fracasse un volet.", 2); });
      for (const c of chimneys.list) if (c.cool > 0) c.cool -= dt;
      if (mouths.update(dt, t)) toast(`Les bouches d'ombre changent. Ouvertes : ${mouths.open.map((m) => m.name).join(', ')}.`, 4);
      if (g.carried && hunter) {   // sur l'épaule : on regarde derrière lui, la tête ballotte
        const c = g.carried, hy = hunter.yaw, sh = (c.shake = Math.max(0, c.shake - dt)) > 0 ? Math.sin(t * 60) * 0.05 : 0;
        player.teleport(new THREE.Vector3(hunter.pos.x + Math.sin(hy) * 0.35, hunter.pos.y + 0.35, hunter.pos.z + Math.cos(hy) * 0.35), hy + Math.PI + Math.sin(t * 3.1) * 0.15 + sh);
        player.pitch = -0.45 + Math.sin(t * 6.2) * 0.06;
      }
      if (g.hitT > 0 && (g.hitT -= dt) <= 0 && g.hits > 0 && !g.carried) { g.hits = 0; toast('Vous reprenez des forces : le prochain coup ne vous mettra pas à terre.', 3); }
      if (g.burst > 0 && (g.burst -= dt) <= 0) { g.burst = 0; speed(); }
      // tir ami (v0.8) : les pièges de la secte prennent aussi la secte
      for (const tr of world.traps || []) {
        if (tr.armT > 0) { tr.armT -= dt; continue; }
        if (!R.FRIENDLY_FIRE.on || !tr.armed || !tr.cult || g.hide || g.caged || g.carried || player.mode !== 'normal') continue;
        if (Math.hypot(player.pos.x - tr.pos.x, player.pos.z - tr.pos.z) > 0.5 || Math.abs(player.pos.y - tr.pos.y) > 0.6) continue;
        const F = R.FRIENDLY_FIRE;
        tr.armed = false; if (tr.mesh) tr.mesh.rotation.x = 0.3;
        world.motion?.hop(tr.mesh); world.motion?.burst(tr.pos.clone().setY(tr.pos.y + 0.25), 'meat', 22, { floor: tr.pos.y });
        net?.event('trapGone', { pos: P3(tr.pos) });
        g.trapped = F.hold; speed(); g.stats.friendly = (g.stats.friendly || 0) + 1;
        sound.slam(tr.pos, 0.9); sound.screech(null, 0.8); ui.flash('rgba(160,0,0,0.7)'); g.glitch = 1;
        hunter?.hear(player.pos.clone(), F.scream, 'cri');
        if (!g.lost.leg) { g.lost.leg = true; g.lostT.leg = F.legTime; ui.setBody(g.lost); }
        toast(`Vous marchez dans un piège à loup de la secte ! Bloqué ${F.hold} s, jambe blessée ${F.legTime} s. Votre cri porte loin.`, 4);
      }
      if (g.trapped > 0 && (g.trapped -= dt) <= 0) { g.trapped = 0; speed(); toast('Vous arrachez la mâchoire du piège.', 2); }
      if (!g.caged) for (const k in g.lostT) if (g.lostT[k] > 0 && (g.lostT[k] -= dt) <= 0 && !g.sac[k] && g.lost[k]) {
        g.lost[k] = false; ui.setBody(g.lost); speed();
        toast({ leg: 'Votre jambe ne vous fait plus mal : vous pouvez recourir.', eye: 'Votre vue revient.', mouth: 'Vos lèvres se décollent : vous pouvez reparler.' }[k], 3);
      }
      if (g.grace > 0 && (g.grace -= dt) <= 0) { g.grace = 0; speed(); toast('Votre grâce est passée.'); }
      player.staminaFree = g.effects.adrenaline > 0;
      stamEl.hidden = player.stamina >= 1 && !player.tired;
      if (!stamEl.hidden) { const i = stamEl.querySelector('i'); i.style.width = `${player.stamina * 100}%`; stamEl.classList.toggle('tired', player.tired); }
      g.glitch = Math.max(0, g.glitch - dt * 1.5);
      if (g.caged && !g.cheats.freeze) {
        g.prison -= dt;
        if (g.prison <= 0) { g.prison = 0; g.deathReason = 'cage'; acts.cancel(); g.caged = null; die('La cage de purification vous a consumé.'); }
      }

      // ambiance selon le palier
      if (tier >= 0 && (whisperTimer -= dt) <= 0) {
        whisperTimer = 18 + Math.random() * 25;
        const a = Math.random() * Math.PI * 2;
        sound.whisper({ x: player.pos.x + Math.cos(a) * 3, y: player.pos.y + 1.2, z: player.pos.z + Math.sin(a) * 3 }, 0.5);
      }
      if (tier >= 0) {   // coupures brèves : toutes les lampes s'éteignent une seconde
        if (blackout > 0) { if ((blackout -= dt) <= 0) world.flickerBoost = [0.6, 0.8, 1, 1.4][tier]; }
        else if ((blackoutTimer -= dt) <= 0) { blackoutTimer = 35 - tier * 7 + Math.random() * 20; blackout = 0.6 + Math.random() * 0.8; world.flickerBoost = 6; }
      }
      if (tier >= 1 && (groanTimer -= dt) <= 0) { groanTimer = 40 + Math.random() * 30; sound.groan(tub, 0.9, 2.4); }

      // visée et interaction (E maintenu pour fouiller / nourrir)
      if (g.ui || g.down || g.spectating) { say(hud.prompt, g.down ? `À TERRE · un frère peut vous relever · ${Math.ceil(g.down.t)} s` : ''); setHold(0); drawHud(); return; }
      const tgt = player.mode === 'normal' ? findTarget() : null;
      if (!same(tgt, current)) { current = tgt; hold = 0; holdDone = false; }
      setPrompt(tgt);
      const pressing = input.down('KeyE');
      const need = tgt ? needsHold(tgt) : 0;
      const can = tgt && (tgt.type !== 'tub' || g.inv.some(portionsOf));
      if (tgt?.type === 'lock' && pressing && !holdDone && g.ui !== 'qte') { holdDone = true; lockpick(); }
      if (tgt && pressing && need > 0 && can && !holdDone) {
        if (hold === 0 && tgt.type === 'search') sound.rummage(tgt.s.pos);
        hold += dt;
        if (tgt.type === 'act') tgt.a.tick?.(hold);
        if (hold >= need) {
          hold = 0; holdDone = true;
          if (tgt.type === 'search') openSearch(tgt.s); else if (tgt.type === 'act') tgt.a.done();
          else if (tgt.type === 'revive') { net.event('revive', {}, tgt.r.id); toast(`Vous relevez ${tgt.r.name}.`, 2.5); }
          else if (tgt.type === 'free') { net.event('free', {}, tgt.r.id); if (world.cages[tgt.r.cage]) sound.creak(world.cages[tgt.r.cage].lock, 0.9); toast(`Vous ouvrez la cage de ${tgt.r.name} !`, 2.5); }
          else feed(tgt.m);
        }
      } else if (!pressing) { hold = 0; holdDone = false; }
      setHold(hold > 0 && need ? hold / need : 0);
      drawHud();
    },
    // touches appuyées (une fois). Renvoie true si la touche est prise par la partie.
    onKey(code) {
      if (g.ended || g.winning !== undefined || (net && !net.started)) return false;
      if (g.spectating || g.down) return false;
      if (g.ui === 'qte') { acts.onKey(code); holdDone = true; return true; }
      if (g.ui === 'carry') { wiggle(code); holdDone = true; return true; }
      if (g.ui === 'vault') return true;
      if (g.ui === 'hide') { if (code === 'KeyT' || code === 'KeyE' || code === 'Escape') { leaveHide(); holdDone = true; return true; } return false; }
      if (g.ui) {
        if (code === 'KeyG' && g.ui === 'bag') { dropSelected(); return true; }
        if (code === 'KeyE' || code === 'Escape' || code === 'Tab' || code === 'KeyI') { closeUI(); holdDone = true; return true; }
        return true;
      }
      if (code === 'KeyE' && current?.type === 'hatch') {
        sound.slam(hatch.pos, 0.8); ui.flash('rgba(0,0,0,1)');
        ui.banner('ÉVADÉ', 'Vous vous glissez dans la trappe. Le rituel a échoué, mais vous vivez.', 3);
        if (net) spectate('escaped', null); else { g.winning = 3; g.escaped = true; }
        current = null; holdDone = true; return true;
      }
      if (code === 'KeyE' && current?.type === 'window') {
        const w = current.w;
        if (!w.broken) {
          w.broken = true; w.box.off = true; world.breakGlass?.(w); player.hands?.act('smash');
          net?.event('window', { i: world.windows.indexOf(w) });
          sound.shatter(w.pos.clone().setY(w.y + 1.5), 1); ui.flash('rgba(200,220,255,0.15)');
          hunter?.hear(w.pos.clone(), R.WINDOW.noise, 'vitre'); g.stats.windows = (g.stats.windows || 0) + 1;
          toast('La vitre vole en éclats. [E] pour passer par la fenêtre.', 2.5);
        } else {
          const side = Math.sign(player.pos.clone().sub(w.pos).dot(w.normal)) || 1;
          const outward = side < 0;
          const to = w.pos.clone().addScaledVector(w.normal, -side * 0.75);
          to.y = outward ? w.y + 0.95 : w.y + 0.02;
          // on s'accroupit sur l'appui (0,9 m) et on bascule de l'autre côté
          g.ui = 'vault';
          player.startMove({ to, dur: R.WINDOW.vault, kind: 'vault', eye: 0.8, arc: w.y + 0.95 - (player.pos.y + to.y) / 2 }, () => { if (g.ui === 'vault') g.ui = null; });
          sound.creak(w.pos, 0.5); hunter?.hear(w.pos.clone(), 10, 'fenêtre');
        }
        current = null; holdDone = true; return true;
      }
      if ((code === 'KeyE' || code === 'KeyT') && current?.type === 'hidespot') { enterHide(current.s); current = null; holdDone = true; return true; }
      if (code === 'KeyE' && current?.type === 'pallet') {
        const under = net && hunter.active && hunter.pos.distanceTo(current.p.pos.clone().setY(current.p.floor)) < 1.5;
        let r = pallets.drop(current.p, player, net ? null : hunter);
        if (r && net) { net.event('pallet', { i: pallets.list.indexOf(current.p) }); if (under) r = 'stun'; }
        if (r) {
          player.hands?.act('pull');
          sound.slam(current.p.pos, 1, 6); g.stats.pallets = (g.stats.pallets || 0) + 1;
          hunter?.hear(current.p.pos.clone(), 18, 'volet');
          toast(r === 'stun' ? `Le volet s'abat sur l'exorciste : il est sonné ${R.PALLET.stun} s !` : 'Le volet tombe et bloque la porte.', 2.5);
        }
        current = null; holdDone = true; return true;
      }
      if (code === 'KeyE' && current?.type === 'drop') {
        if (give(current.d.it)) { if (portionsOf(current.d.it)) { sound.squelch(current.d.pos, 0.5); world.motion?.burst(current.d.pos, 'meat', 10, { spread: 0.08, floor: current.d.pos.y - 0.1 }); } else sound.click(); player.hands?.act('grab'); removeDrop(current.d); current = null; }
        else toast('Inventaire plein : lâchez quelque chose (G).');
        return true;
      }
      if (code === 'KeyX' && current?.type === 'tub' && !current.m) { openSacrifice(); return true; }
      if (code === 'KeyE' && current?.type === 'act' && !current.a.hold) { current.a.done(); holdDone = true; current = null; return true; }
      if (code === 'KeyQ') { sense(); return true; }
      if (code === 'KeyT' && current?.type === 'search' && HIDE_IN.has(current.s.name) && current.s.inner) { enterHide(current.s); return true; }
      if ((code === 'Tab' || code === 'KeyI') && !g.ui && !g.caged) { openBag(); return true; }
      if (code === 'KeyG') { dropSelected(); return true; }
      if (code === 'KeyR') { useSelected(); return true; }
      const d = /^Digit([1-9])$/.exec(code);
      if (d && +d[1] <= g.inv.length) {
        const i = +d[1] - 1;
        if (i === g.sel && g.inv[i]) { g.stowed = !g.stowed; refreshHeld(); sound.click(0.5); toast(g.stowed ? 'Objet rangé : mains libres.' : 'Objet en main.', 1.5); } else select(i);
        return true;
      }
      return false;
    },
    onWheel(dy) { if (!g.ui && !g.ended && !g.down && !g.spectating) select(g.sel + Math.sign(dy)); },
    onClick() { if (!g.ui && !g.ended && !g.down && !g.spectating) { if (g.stowed) { g.stowed = false; refreshHeld(); } else useSelected(); } },
    dispose() { g.netOff?.(); },
    pallets, hatch,
    // page rechargée en pleine partie en ligne : on retrouve sa place, son sac, ses blessures et sa cage
    save: () => ({ pos: P3(player.pos), yaw: player.yaw, inv: g.inv, lost: g.lost, lostT: g.lostT, sac: g.sac, sacs: g.sacs, hits: g.hits, captures: g.captures, battery: g.battery, cage: g.caged ? world.cages.indexOf(g.caged) : -1, prison: g.prison, down: g.down?.t || 0, stats: g.stats }),
    restore(s, st) {
      if (s) {
        Object.assign(g.lost, s.lost); Object.assign(g.lostT, s.lostT); Object.assign(g.sac, s.sac); Object.assign(g.stats, s.stats);
        g.sacs = s.sacs; g.hits = s.hits; g.battery = s.battery; s.inv.forEach((it, i) => { g.inv[i] = it && R.ITEMS[it.id] ? it : null; });
        if (s.cage < 0) player.teleport(V3(s.pos), s.yaw);
      }
      g.captures = st?.captures || 0;
      lastState = st?.state || 'free';
      if (st?.state === 'dead' || st?.state === 'escaped') spectate(st.state);
      else if (st?.state === 'caged') { const c = world.cages[s?.cage >= 0 ? s.cage : 0]; g.captures = Math.max(0, g.captures - 1); g.stats.captures--; cageNow(c); if (s?.prison > 0) g.prison = Math.min(g.prison, s.prison); }
      else if (st?.state === 'down' || st?.state === 'carried') { goDown(); if (s?.down > 0) g.down.t = s.down; }
      changed(); speed(); report();
    },
    closeUI,
    // lampe torche : coefficient de lumière selon la pile (appelé par main.js)
    torch(dt, on) {
      if (on && !g.ended && !g.cheats.infiniteBattery) g.battery = Math.max(0, g.battery - dt / R.BATTERY.life);
      if (g.battery <= 0) return R.BATTERY.emptyLight * (Math.random() < 0.1 ? 0.3 : 1);
      if (g.battery < 0.15 && Math.random() < dt * 1.5) return 0.25;
      return 1;
    },
    drawHud,
    // ---------------------------------------------------------------- outils du mode dieu
    cheat: {
      addPortions: (n) => addPortions(n, `${n} portions (mode dieu)`),
      skip: (s) => { g.time = Math.max(1, g.time - s); drawHud(); },
      setTime: (s) => { g.time = s; drawHud(); },
      give: (id) => give(id === 'junk' ? { id, name: R.JUNK[Math.floor(Math.random() * R.JUNK.length)] } : { id }),
      fillMeat: () => { for (let i = 0; i < g.inv.length; i++) if (!g.inv[i]) g.inv[i] = { id: 'meatBig' }; changed(); },
      spawnMeat: (n = 5) => { for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, r = 1 + Math.random() * 2.5; addDrop(randMeat(Math.random), { x: player.pos.x + Math.cos(a) * r, y: player.pos.y + 0.02, z: player.pos.z + Math.sin(a) * r }); } },
      tier: (i) => { while (tier < i) enterTier(tier + 1); },
      win: () => addPortions(target, 'tout (mode dieu)'),
      lose: () => { g.time = 0.01; },
      heal: () => { for (const k in g.lost) g.lost[k] = false; ui.setBody(g.lost); speed(); },
      set: (k, v) => { g.cheats[k] = v; drawHud(); },
      scare: (k) => scare(k),
      hunterHere: () => hunter?.teleportNear(player.pos),
      hunterAway: () => hunter?.retreat(60),
      hunterArrive: () => hunter?.arriveNow(),
      capture: () => downed(),
      hit: (part) => { if (g.caged) injureCaged(part, '(mode dieu)'); else takeHit(part, '(mode dieu)'); },
      // épreuves : aller au lieu n° i (dans l'ordre de world.activities) et la lancer ; fail : rater l'épreuve en cours
      trial: (i) => {
        const list = acts.acts.filter((a) => !a.done && a.kind !== 'water' && a.kind !== 'spyglass');
        if (!list.length) return null;
        const a = list[((i % list.length) + list.length) % list.length];
        const n = nav?.nearest(a.pos, 3); if (n != null && n >= 0) player.teleport(nav.point(n)); else player.teleport(a.pos.clone());
        const t = acts.targets().find((x) => x.a === a); t?.done();
        return a.name;
      },
      trialFail: () => acts.failNow?.(),
      trialWin: () => acts.winNow?.(),
      hatch: () => { if (hatch?.openUp()) ui.banner('LA TRAPPE S\'OUVRE', '[Q] pour la sentir. (mode dieu)', 3); },
      mouths: () => { mouths.update(0, 0); for (const m of mouths.list) m.sealed = 0; mouths.seal(mouths.open[0] || mouths.list[0]); mouths.list.forEach((m) => { m.sealed = 0; }); toast(`Bouches ouvertes : ${mouths.open.map((m) => m.name).join(' · ')}`, 4); },
      goChimney: () => { const c = chimneys.list[(g.chimNext = ((g.chimNext ?? -1) + 1) % (chimneys.list.length || 1))]; if (c) player.teleport(c.front.clone().setY(c.floor + 0.05), Math.atan2(c.dir.x, c.dir.z)); },
      goPond: () => { const w = world.activities.find((a) => a.kind === 'water'); if (w) player.teleport(w.respawn.clone(), Math.atan2(w.respawn.x - w.pos.x, w.respawn.z - w.pos.z)); },
      goWindow: () => { const w = (world.windows || []).filter((x) => x.level !== 0 || x.pos.y < 3).sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos)).find((x) => !x.broken); if (w) player.teleport(w.pos.clone().setY((w.floor ?? w.y) + 0.05).addScaledVector(w.normal, 1), Math.atan2(w.normal.x, w.normal.z)); },
      trapOff: () => { const f = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); spawnProp('trap', player.pos.clone().addScaledVector(f, 1.2)); const tr = world.traps?.at(-1); if (tr) { tr.armed = false; if (tr.mesh) tr.mesh.rotation.x = 0.3; } },
      shutter: () => { const p = pallets.list.filter((x) => x.state === 'up').sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos))[0]; if (!p) return; player.teleport(p.pos.clone().setY(p.floor + 0.05).addScaledVector(p.normal, 1.2), Math.atan2(p.normal.x, p.normal.z)); pallets.drop(p, player, null); },
      pallet: () => { let best = null, bd = 1e9; for (const p of pallets.list) if (p.state === 'up') { const d = p.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = p; } } if (best) player.teleport(best.pos.clone().setY(best.floor + 0.05).addScaledVector(best.normal, 1.2), player.yaw); },
      freeCage: () => { if (g.caged) { const c = g.caged; g.caged = null; player.teleport(c.outside.clone()); } },
      resetSense: () => { senseCool = 0; },
      resetGames: () => { for (const a of acts.acts) { a.done = false; if (a.kind === 'simon') { a.state = 'idle'; a.cool = 0; } } },
    },
  };
  return api;
}
