// Mini-jeux des lieux extérieurs (chaque lieu rapporte de la viande) :
//  étang : parcours de sauts jusqu'au radeau (tomber = on patauge jusqu'à la rive) · cimetière : creuser les tombes fraîches
//  pendus : couper les cordes · charnier : plonger les mains au bon moment · voiture : forcer le coffre
//  cercle de pierres : retenir l'ordre des pierres qui chantent · mirador : grimper, longue-vue.
// Les positions viennent de world.activities (world.js) ; les réglages de rules.js → MINIGAMES.
import * as THREE from 'three';
import { html, say } from './hudkit.js';
import * as R from './rules.js';
import { createPuzzle } from './puzzles.js';
import { createWater } from './water.js';
import { createLockGame } from './lockgame.js';

export function createActivities({ world, scene, player, sound, rng, spawnDrops, openLoot, toast, flash, effects, game, noise = () => {}, reveal = (pos, what) => noise(pos, 999, what) }) {
  const MG = R.MINIGAMES;
  const acts = world.activities.map((a) => ({ ...a, done: false }));
  const random = () => rng.next();

  // résultats tirés au début (même graine = mêmes tombes pleines)
  const graves = acts.filter((a) => a.kind === 'grave');
  graves.forEach((a) => { a.meat = random() < MG.grave.meatChance; a.scare = !a.meat && random() < 0.4; });
  if (graves.length && !graves.some((a) => a.meat)) graves[Math.floor(random() * graves.length)].meat = true;
  const hanged = acts.filter((a) => a.kind === 'hanged');
  hanged.forEach((a) => { a.meat = random() < MG.hanged.meatChance; });
  if (hanged.length) hanged[Math.floor(random() * hanged.length)].big = true;

  // ---------------------------------------------------------------- balises des épreuves (v0.8)
  // Chaque épreuve pas encore faite a une colonne de lueur rouge (visible de loin, même dans la brume) ;
  // à moins de BEACON.near m, un losange rouge flotte au-dessus et se voit à travers les murs et les arbres,
  // et un message annonce l'épreuve la première fois. Faite, la balise s'éteint. Réglages : rules.js → BEACON.
  const BC = R.BEACON;
  const TRIAL_KIND = new Set(['grave', 'hanged', 'qte', 'pit', 'trunk', 'simon', 'climb', 'water']);
  const TRIAL_NAME = { grave: 'Creuser la tombe fraîche', hanged: 'Couper la corde du pendu', pit: 'Plonger les mains dans le charnier', trunk: 'Forcer le coffre de la voiture', simon: "L'autel du cercle de pierres", climb: "Grimper à l'échelle du mirador", water: "Traverser l'étang noir" };
  const grad = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#000'); gr.addColorStop(0.55, '#5a5a5a'); gr.addColorStop(1, '#fff'); x.fillStyle = gr; x.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(c); return t; })();
  const beamGeo = new THREE.CylinderGeometry(0.35, 0.7, BC.height, 12, 1, true).translate(0, BC.height / 2, 0);
  const ringGeo = new THREE.RingGeometry(0.75, 1.0, 24).rotateX(-Math.PI / 2);
  const markGeo = new THREE.OctahedronGeometry(0.32, 0);
  const beacons = [];
  for (const a of acts) {
    if (!TRIAL_KIND.has(a.kind)) continue;
    const at = a.kind === 'climb' ? a.bottom || a.pos : a.pos;
    const beamMat = new THREE.MeshBasicMaterial({ color: BC.color, alphaMap: grad, transparent: true, opacity: BC.far, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(at.x, (a.kind === 'water' ? 0 : at.y - 1.2), at.z); beam.frustumCulled = false;
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: BC.color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    ring.position.set(at.x, beam.position.y + 0.05, at.z); ring.visible = a.kind !== 'water' && a.kind !== 'hanged';
    const mark = new THREE.Mesh(markGeo, new THREE.MeshBasicMaterial({ color: BC.color, transparent: true, opacity: 0.85, depthTest: false, fog: false }));
    mark.renderOrder = 998; mark.visible = false;
    scene.add(beam, ring, mark);
    beacons.push({ a, at: new THREE.Vector3(at.x, at.y, at.z), beam, ring, mark, seen: false, fade: 1, label: a.title || a.label || TRIAL_NAME[a.kind] || a.name });
  }
  function updateBeacons(dt, t) {
    for (const b of beacons) {
      const off = b.a.done || b.a.beaconOff;
      if (off) {
        if (b.fade > 0) { b.fade = Math.max(0, b.fade - dt * 0.6); b.beam.material.opacity = BC.far * b.fade * 2; b.ring.material.opacity = 0.5 * b.fade; b.mark.visible = false; if (b.fade === 0) { b.beam.visible = b.ring.visible = false; } }
        continue;
      }
      const d = Math.hypot(player.pos.x - b.at.x, player.pos.z - b.at.z);
      const pulse = 0.75 + Math.sin(t * 2.2 + b.at.x) * 0.25;
      b.beam.material.opacity = (d < BC.near ? BC.close : BC.far) * pulse;
      b.ring.material.opacity = 0.35 + pulse * 0.3;
      b.mark.visible = d < BC.near && !game.ui;
      if (b.mark.visible) { b.mark.position.set(b.at.x, b.beam.position.y + 2.6 + Math.sin(t * 3) * 0.12, b.at.z); b.mark.rotation.y = t * 1.6; }
      if (!b.seen && d < BC.announce) { b.seen = true; toast(`Épreuve : ${b.label}. Suivez le losange rouge.`, 4); sound.chime?.(); }
    }
  }
  // l'épreuve pas encore faite la plus proche (pour [Q])
  function nearestTrial(from) {
    let best = null, bd = 1e9;
    for (const b of beacons) { if (b.a.done || b.a.beaconOff) continue; const d = b.at.distanceTo(from); if (d < bd) { bd = d; best = b; } }
    return best && { pos: b2v(best.at), label: best.label, left: beacons.filter((b) => !b.a.done && !b.a.beaconOff).length };
  }
  const b2v = (v) => v.clone();

  // ---------------------------------------------------------------- QTE : les épreuves des lieux
  // Types : timing (E dans la zone) · mash (marteler ESPACE) · balance (garder le curseur au centre avec Q / D)
  //         seq (retenir puis refaire une suite de flèches) · alt (alterner Q et D sans se tromper)
  // Tout échec RÉVÈLE le joueur : reveal(pos, quoi) → l'exorciste sait où il est (rules.js → REVEAL).
  const box = document.createElement('div');
  box.id = 'qte'; box.hidden = true;
  box.innerHTML = '<h3></h3><canvas class="pz" width="560" height="300"></canvas><div class="seq"></div><div class="track"><div class="zone"></div><div class="cursor"></div><div class="fill"></div></div><p></p>';
  document.getElementById('hud').appendChild(box);
  const $q = (s2) => box.querySelector(s2);
  let qte = null;
  const held = new Set();
  const onDown = (e) => held.add(e.code), onUp = (e) => held.delete(e.code);
  addEventListener('keydown', onDown); addEventListener('keyup', onUp); addEventListener('blur', () => held.clear());
  const ARROWS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
  const SYM = ['↑', '→', '↓', '←'];

  // cfg : { type, title, ...réglages, onOk(), failText, failWhat, onDone(ok) (serrure) }
  function startGame(a, cfg) {
    qte = { a, cfg, type: cfg.type, t: 0, hits: 0, progress: 0, cursor: 0.5, vel: 0, out: 0, last: null, input: [], zone: 0.3 + random() * 0.4 };
    if (cfg.type === 'mash' || cfg.type === 'alt') qte.time = cfg.time;
    if (cfg.type === 'seq') { qte.seq = Array.from({ length: cfg.len }, () => Math.floor(random() * 4)); qte.show = cfg.show; }
    if (cfg.type === 'balance') { qte.zone = 0.5; qte.cursor = 0.5 + (random() < 0.5 ? -0.05 : 0.05); }
    if (cfg.type === 'puzzle') qte.pz = cfg.lock ? createLockGame({ ...cfg, held, rnd: Math.random }) : createPuzzle(cfg.puzzle, random);
    box.hidden = false; box.className = cfg.type;
    $q('h3').textContent = qte.pz ? qte.pz.title : cfg.title;
    game.ui = 'qte';
    drawQte();
  }
  // compatibilité : charnier / coffre de la voiture
  function startQte(a, type) {
    if (type === 'pit') startGame(a, { type: 'puzzle', puzzle: 'skulls', onOk: () => { sound.squelch(a.pos, 1); spawnDrops(a.pos, a.loot); toast('Vous arrachez de la viande au charnier.'); }, failText: 'Vos mains glissent dans la pourriture.', failWhat: 'le charnier' });
    else startGame(a, { type: 'puzzle', puzzle: 'mastermind', onOk: () => { sound.slam(a.pos, 0.7); openLoot('Le coffre de la voiture', a.loot, a); }, failText: 'Le coffre résiste et claque.', failWhat: 'le coffre de la voiture' });
  }
  // la serrure de la cage : cfg { title, stages, zone, strain, onMiss, onStage, onTurn, onDone(ok) }
  function startLock(cfg) {
    startGame({ pos: player.pos.clone() }, { ...cfg, type: 'puzzle', lock: true });
  }
  function endQte(ok, failed = false) {
    const { a, cfg } = qte;
    qte.pz?.dispose?.();
    qte = null; box.hidden = true; game.ui = null;
    if (cfg.lock) { cfg.onDone?.(ok); return; }
    if (failed) {
      sound.slam(a.pos, 0.5); flash('rgba(140,0,0,0.55)');
      toast(cfg.failText || 'Raté.');
      reveal(a.pos, cfg.failWhat || a.name || 'mini-jeu');
      return;
    }
    if (!ok) return;
    if (!cfg.repeat) a.done = true;
    cfg.onOk?.();
  }
  const fail = () => endQte(false, true);
  function drawQte() {
    if (!qte) return;
    const c = qte.cfg, seqEl = $q('.seq'), track = $q('.track');
    if (qte.pz) {
      html(seqEl, ''); track.style.display = 'none';
      const cv = $q('canvas.pz'), g2 = cv.getContext('2d');
      g2.clearRect(0, 0, cv.width, cv.height);
      g2.fillStyle = 'rgba(0,0,0,0.78)'; g2.fillRect(0, 0, cv.width, cv.height);
      qte.pz.draw(g2, cv.width, cv.height, qte.t);
      say($q('p'), `${qte.pz.help} · Échap : renoncer`);
      return;
    }
    html(seqEl, ''); track.style.display = '';
    $q('.fill').style.cssText = '';
    const zoneEl = $q('.zone'), cur = $q('.cursor'), p = $q('p');
    if (qte.type === 'timing') {
      zoneEl.style.cssText = `left:${(qte.zone - c.zone / 2) * 100}%;width:${c.zone * 100}%`;
      cur.style.left = `${qte.cursor * 100}%`;
      say(p, `[E] quand le curseur est dans la zone · ${qte.hits} / ${c.hits} · Échap : renoncer`);
    } else if (qte.type === 'mash') {
      zoneEl.style.cssText = 'display:none'; cur.style.left = '-10%';
      $q('.fill').style.width = `${Math.min(1, qte.progress) * 100}%`;
      say(p, `Martelez [ESPACE] ! · ${Math.max(0, qte.time).toFixed(1)} s · Échap : renoncer`);
    } else if (qte.type === 'balance') {
      zoneEl.style.cssText = `left:${(0.5 - c.zone / 2) * 100}%;width:${c.zone * 100}%`;
      cur.style.left = `${qte.cursor * 100}%`;
      $q('.fill').style.cssText = `width:${Math.min(1, qte.progress) * 100}%;top:auto;height:3px;background:var(--bone)`;
      say(p, `Maintenez [Q] / [D] pour garder le curseur dans la zone${qte.out > 0 ? ` · ATTENTION ${Math.max(0, c.grace - qte.out).toFixed(1)} s` : ''} · Échap : renoncer`);
    } else if (qte.type === 'seq') {
      track.style.display = 'none';
      html(seqEl, qte.seq.map((k, i) => (qte.show > 0 || i < qte.input.length ? `<kbd class="on">${SYM[k]}</kbd>` : '<kbd>·</kbd>')).join(''));
      say(p, qte.show > 0 ? `Retenez la suite… ${qte.show.toFixed(1)} s` : 'Refaites la suite avec les flèches ou [Z][Q][S][D] · Échap : renoncer');
    } else if (qte.type === 'alt') {
      zoneEl.style.cssText = 'display:none'; cur.style.left = '-10%';
      $q('.fill').style.width = `${Math.min(1, qte.hits / c.presses) * 100}%`;
      say(p, `Alternez [Q] puis [D] sans vous tromper · ${Math.max(0, qte.time).toFixed(1)} s · Échap : renoncer`);
    }
  }

  // ---------------------------------------------------------------- pierres qui chantent
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xff5020, transparent: true, opacity: 0.9, depthWrite: false });
  for (const a of acts.filter((x) => x.kind === 'simon')) {
    a.glows = a.stones.map((p) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), glowMat.clone());
      m.position.copy(p); m.visible = false; scene.add(m);
      return m;
    });
    a.state = 'idle'; a.cool = 0;
    a.touch = a.stones.map((p) => new THREE.Vector3(p.x, 1.1, p.z));   // on touche la pierre à hauteur de main
  }
  function simonStart(a) {
    a.seq = Array.from({ length: MG.simon.length }, () => Math.floor(random() * a.stones.length));
    a.state = 'show'; a.step = 0; a.timer = 0.8; a.input = 0;
    toast('Les pierres vont chanter. Retenez leur ordre.');
  }
  function simonLight(a, i, dur = MG.simon.show) {
    const g = a.glows[i]; g.visible = true; g.userData.off = dur;
    sound.tone(i, a.stones[i], 0.5, dur + 0.3);
  }
  function simonTouch(a, i) {
    simonLight(a, i, 0.35);
    if (a.seq[a.input] !== i) {
      sound.screech(a.stones[i], 0.8); flash('rgba(120,0,0,0.6)'); reveal(a.pos, 'les pierres');
      toast('Mauvaise pierre. Le cercle se tait.');
      a.state = 'idle'; a.cool = MG.simon.cooldown;
      return;
    }
    a.input++;
    if (a.input >= a.seq.length) {
      a.state = 'won'; a.done = true;
      setTimeout(() => { sound.chime(); sound.groan(a.pos, 0.6, 2); spawnDrops(a.pos, a.reward); toast("Le cercle s'ouvre : de la viande apparaît sur l'autel."); }, 500);
    }
  }

  // ---------------------------------------------------------------- pendus qui tombent
  const falling = [];
  function cut(a) {
    a.done = true;
    sound.creak(a.pos, 0.8);
    const m = a.holder?.mesh;
    if (m) falling.push({ m, v: 0, y0: m.position.y });
    setTimeout(() => {
      sound.squelch(a.pos, 0.9);
      if (a.meat) { spawnDrops(new THREE.Vector3(a.pos.x, 0.1, a.pos.z), a.big ? ['meatBig', 'meat'] : ['meat']); toast('Le linceul se déchire : il est plein de viande.'); }
      else { spawnDrops(new THREE.Vector3(a.pos.x, 0.1, a.pos.z), ['junk']); toast('Le linceul ne contient que des os.'); if (random() < 0.4) { sound.groan(a.pos, 0.9, 1.6); flash('rgba(40,0,0,0.6)'); } }
    }, 700);
  }

  // ---------------------------------------------------------------- tombes
  function dig(a) {
    a.done = true;
    if (a.meat) { spawnDrops(a.pos, ['meatBig']); sound.squelch(a.pos, 0.8); toast('Au fond de la tombe : un corps encore frais.'); }
    else if (a.scare) { sound.screech(a.pos, 0.6); sound.groan(a.pos, 1, 2); flash('rgba(90,0,0,0.7)'); toast('Une main jaillit de la terre et vous agrippe… puis retombe.'); }
    else { spawnDrops(a.pos, ['junk']); toast('Des os, rien que des os.'); }
  }

  // ---------------------------------------------------------------- étang : pieux qui s'enfoncent (mousse sombre) ou qui cassent (bois pâle)
  const water = acts.filter((a) => a.kind === 'water');
  const pondWater = createWater({ world, scene, player, sound });
  const wood = world.materials?.oldWood;
  for (const w of water) {
    w.reached = false; w.landed = false;
    for (const p of w.dyn || []) {
      const mat = wood ? wood.clone() : new THREE.MeshStandardMaterial();
      mat.color = new THREE.Color(p.type === 'sink' ? 0x3a4a2a : 0xb8a888);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.9, p.r, p.h + 0.3, 7), mat);
      m.position.set(p.x, (p.h + 0.3) / 2 - 0.3, p.z); m.rotation.y = random() * 3;
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      Object.assign(p, { m, top: p.h, on: 0, gone: 0 });
    }
  }
  const onPile = (p) => player.grounded && Math.abs(player.pos.x - p.x) < p.r + 0.28 && Math.abs(player.pos.z - p.z) < p.r + 0.28 && Math.abs(player.pos.y - p.top) < 0.08;
  function updatePiles(dt) {
    for (const w of water) for (const p of w.dyn || []) {
      if (p.gone > 0) {   // pieu cassé : il repousse plus tard
        if ((p.gone -= dt) <= 0) { p.top = p.h; p.box.max.y = p.h; p.m.visible = true; p.m.position.y = (p.h + 0.3) / 2 - 0.3; }
        continue;
      }
      const on = onPile(p);
      p.on = on ? p.on + dt : 0;
      if (p.type === 'sink') {
        if (on && p.on > 0.5) { p.top = Math.max(-0.4, p.top - dt * 0.4); if (Math.random() < dt * 4) sound.squelch({ x: p.x, y: p.top, z: p.z }, 0.15); }
        else if (!on) p.top = Math.min(p.h, p.top + dt * 0.3);
        p.box.max.y = p.top; p.m.position.y = (p.h + 0.3) / 2 - 0.3 - (p.h - p.top);
      } else if (on && p.on > 0.9) {
        sound.creak({ x: p.x, y: p.top, z: p.z }, 0.9); sound.splash({ x: p.x, y: 0, z: p.z });
        p.gone = 6; p.box.max.y = -5; p.m.visible = false;
      } else if (on && p.on > 0.3 && p.on - dt <= 0.3) sound.creak({ x: p.x, y: p.top, z: p.z }, 0.5);
    }
  }

  // ---------------------------------------------------------------- cibles pour la visée (game.js)
  let spyCool = 0;
  function targets() {
    const out = [];
    for (const a of acts) {
      if (a.done) {
        if (a.kind === 'trunk' && !a.remote) out.push({ a, pos: a.pos, hold: 0, label: 'Fouiller le coffre de la voiture', done: () => openLoot('Le coffre de la voiture', a.loot, a) });
        continue;
      }
      if (a.kind === 'grave') out.push({ a, pos: a.pos, hold: 0, label: 'Creuser la tombe fraîche', done: () => startGame(a, { type: 'puzzle', puzzle: 'logic', onOk: () => dig(a), failText: 'La pelle heurte une pierre : le choc résonne dans tout le cimetière.', failWhat: 'la tombe' }) });
      if (a.kind === 'hanged' && (a.holder?.mesh || !a.holder)) out.push({ a, pos: a.pos, hold: 0, label: 'Couper la corde du pendu', done: () => startGame(a, { type: 'puzzle', puzzle: 'ropes', onOk: () => cut(a), failText: 'Le corps vous échappe et cogne contre l’arbre.', failWhat: 'le pendu' }) });
      if (a.kind === 'qte') out.push({ a, pos: a.pos, hold: 0, label: a.label, done: () => startGame(a, { type: 'puzzle', puzzle: MG[a.game]?.puzzle, title: a.title, onOk: () => { if (a.loot) spawnDrops(a.pos, a.loot); if (a.okText) toast(a.okText); sound.squelch(a.pos, 0.6); }, failText: a.failText, failWhat: a.name }) });
      if (a.kind === 'pit') out.push({ a, pos: a.pos, hold: 0, label: 'Plonger les mains dans le charnier', done: () => startQte(a, 'pit') });
      if (a.kind === 'trunk') out.push({ a, pos: a.pos, hold: 0, label: 'Forcer le coffre de la voiture', done: () => startQte(a, 'trunk') });
      if (a.kind === 'climb') {
        out.push({ a, pos: a.pos, hold: 0, label: "Grimper à l'échelle", done: () => startGame(a, { type: 'puzzle', puzzle: 'ladder', repeat: true, onOk: () => { a.beaconOff = true; player.teleport(a.top, player.yaw); sound.creak(a.pos, 0.6); }, failText: "Un barreau casse : vous retombez dans un fracas de bois.", failWhat: "l'échelle" }) });
      }
      if (a.kind === 'water' && a.reached && player.sink > 0.2 && Math.hypot(player.pos.x - a.checkpoint.x, player.pos.z - a.checkpoint.z) < 2) out.push({ a, pos: a.checkpoint, hold: 0, reach: 3, label: 'Se hisser sur le rocher plat', done: () => {
        player.startMove({ to: a.checkpoint.clone().setY(a.checkpoint.y + 0.01), dur: 1, kind: 'climb', eye: 1.15 }); sound.splash(player.pos, 0.5);
      } });
      if (a.kind === 'spyglass') out.push({ a, pos: a.pos, hold: 0, label: spyCool > 0 ? `Longue-vue (encore ${Math.ceil(spyCool)} s)` : 'Regarder à la longue-vue', done: () => {
        if (spyCool > 0) return;
        spyCool = MG.spyglass.cooldown; effects.eye = Math.max(effects.eye, MG.spyglass.time);
        toast('Par la longue-vue, vous repérez la viande dans tout le domaine.');
      } });
      if (a.kind === 'simon') {
        if (a.state === 'idle') out.push({ a, pos: a.pos, hold: 0, label: a.cool > 0 ? `L'autel est froid (${Math.ceil(a.cool)} s)` : "Toucher l'autel", done: () => { if (a.cool <= 0) simonStart(a); } });
        if (a.state === 'input') a.stones.forEach((p, i) => out.push({ a, idx: i, pos: a.touch[i], reach: 2.4, hold: 0, label: 'Toucher la pierre', done: () => simonTouch(a, i) }));
      }
    }
    return out;
  }

  return {
    acts,
    targets,
    get qte() { return !!qte; },
    get qteState() { return qte; },   // pour les tests (console)
    startLock,
    failNow() { if (qte && !qte.cfg.lock) fail(); },
    winNow() { if (qte && !qte.cfg.lock) endQte(true); },
    nearestTrial,
    beacons,
    onKey(code) {
      if (!qte) return false;
      if (code === 'Escape') { endQte(false); return true; }
      const c = qte.cfg;
      if (qte.pz) {
        const r = qte.pz.key(code);
        if (r === 'ok') { sound.chime?.(); endQte(true); return true; }
        if (r === 'fail') { fail(); return true; }
        sound.click();
        drawQte();
        return true;
      }
      if (qte.type === 'timing') {
        if (code !== 'KeyE') return true;
        if (Math.abs(qte.cursor - qte.zone) < c.zone / 2) {
          qte.hits++; c.lock ? sound.click() : sound.squelch(qte.a.pos, 0.4);
          qte.zone = 0.15 + random() * 0.7;
          if (qte.hits >= c.hits) { endQte(true); return true; }
        } else if (c.lock) { qte.hits = Math.max(0, qte.hits - 1); c.onMiss?.(); flash('rgba(60,60,80,0.5)'); toast('Le crochet ripe dans la serrure (une goupille retombe).'); }
        else { fail(); return true; }
      } else if (qte.type === 'mash') {
        if (code !== 'Space') return true;
        qte.progress += 1 / c.presses; sound.stomp(qte.a.pos, 0.4);
        if (qte.progress >= 1) { endQte(true); return true; }
      } else if (qte.type === 'seq') {
        if (qte.show > 0 || ARROWS[code] == null) return true;
        const want = qte.seq[qte.input.length];
        if (ARROWS[code] !== want) { fail(); return true; }
        qte.input.push(want); sound.click();
        if (qte.input.length >= qte.seq.length) { endQte(true); return true; }
      } else if (qte.type === 'alt') {
        const k = code === 'KeyA' || code === 'ArrowLeft' ? 'L' : code === 'KeyD' || code === 'ArrowRight' ? 'R' : null;
        if (!k) return true;
        if (k === qte.last) { fail(); return true; }
        qte.last = k; qte.hits++; sound.creak(qte.a.pos, 0.25);
        if (qte.hits >= c.presses) { endQte(true); return true; }
      }
      drawQte();
      return true;
    },
    update(dt, t) {
      if (spyCool > 0) spyCool -= dt;
      updateBeacons(dt, t);
      // QTE
      if (qte) {
        const c = qte.cfg;
        qte.t += dt;
        if (qte.pz) { const r = qte.pz.update(dt); if (r === 'ok') { sound.chime?.(); endQte(true); return; } if (r === 'fail') { fail(); return; } }
        else if (qte.type === 'timing') {
          // v0.9 : aller-retour à vitesse constante (c.speed largeurs / s), sans saut quand on réussit un coup
          qte.phase = (qte.phase || 0) + dt * c.speed * (1 + qte.hits * (c.speedUp ?? 0));
          const ph = qte.phase % 2; qte.cursor = ph < 1 ? ph : 2 - ph;
        }
        else if (qte.type === 'mash' || qte.type === 'alt') {
          qte.time -= dt;
          if (qte.type === 'mash') qte.progress = Math.max(0, qte.progress - dt / (c.decay || 2.5) * 0.25);
          if (qte.time <= 0) { fail(); return; }
        } else if (qte.type === 'seq') { if (qte.show > 0) qte.show -= dt; }
        else if (qte.type === 'balance') {
          // le curseur dérive (de plus en plus fort) ; Q / D le repoussent
          const push = (held.has('KeyA') || held.has('ArrowLeft') ? -1 : 0) + (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0);
          qte.vel += ((random() - 0.5) * 3.2 * (1 + qte.t * 0.25) + Math.sign(qte.cursor - 0.5) * 0.6) * dt + push * 2.4 * dt;
          qte.vel *= Math.pow(0.35, dt);
          qte.cursor = Math.max(0, Math.min(1, qte.cursor + qte.vel * dt));
          const inside = Math.abs(qte.cursor - 0.5) < c.zone / 2;
          if (inside) { qte.progress += dt / c.time; qte.out = Math.max(0, qte.out - dt * 0.5); } else qte.out += dt;
          if (qte.out >= c.grace) { fail(); return; }
          if (qte.progress >= 1) { endQte(true); return; }
        }
        drawQte();
      }
      // pierres
      for (const a of acts) {
        if (a.kind !== 'simon') continue;
        if (a.cool > 0) a.cool -= dt;
        for (const g of a.glows) if (g.visible && (g.userData.off -= dt) <= 0) g.visible = false;
        for (const g of a.glows) if (g.visible) g.material.opacity = 0.6 + 0.3 * Math.sin(t * 20);
        if (a.state === 'show' && (a.timer -= dt) <= 0) {
          if (a.step < a.seq.length) { simonLight(a, a.seq[a.step]); a.step++; a.timer = MG.simon.show + 0.25; }
          else { a.state = 'input'; toast('À vous : touchez les pierres dans le même ordre.'); }
        }
      }
      // pendus qui tombent
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i];
        f.v += 12 * dt; f.m.position.y -= f.v * dt;
        if (f.m.position.y <= -0.35) { f.m.position.y = -0.35; f.m.rotation.x = -1.45; falling.splice(i, 1); }
      }
      // l'étang noir : pieux, rocher plat, radeau ; dans l'eau on patauge (water.js)
      updatePiles(dt);
      const fell = pondWater.update(dt, t);
      for (const w of water) {
        const near = (p, r) => player.grounded && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < r && Math.abs(player.pos.y - p.y) < 0.15;
        if (w.checkpoint && !w.reached && near(w.checkpoint, 0.9)) {
          w.reached = true; toast('Le rocher plat : si vous tombez, vous pourrez y remonter depuis l’eau.'); sound.chime();
        }
        if (!w.landed && near(w.raft, 1.3)) {
          w.landed = true; w.beaconOff = true; sound.chime();
          toast('Le radeau du noyé : fouillez la caisse. Pour repartir, sautez à l’eau et marchez jusqu’à la rive.', 6);
        }
        if (fell && fell.x === w.pos.x && fell.z === w.pos.z) {
          flash('rgba(4,16,18,0.85)');
          if (w.landed) continue;   // une fois le radeau atteint, l'eau ne trahit plus
          toast(w.reached ? 'À l’eau ! Regagnez la rive à pied, ou remontez sur le rocher plat. Le plongeon a résonné jusqu’au manoir.' : 'À l’eau ! Regagnez la rive à pied. Le plongeon a résonné jusqu’au manoir.', 4);
          reveal(player.pos.clone(), "l'étang");
          setTimeout(() => sound.groan(w.pos, 0.5, 1.5), 400);
        }
      }
    },
    cancel() { if (qte) endQte(false); },
    // multijoueur : un autre membre a réussi l'épreuve n° i (elle n'est faite qu'une fois par partie)
    remoteDone(i) {
      const a = acts[i]; if (!a || a.done) return;
      if (qte && qte.a === a) endQte(false);
      a.done = true; a.remote = true;
      if (a.kind === 'hanged' && a.holder?.mesh) falling.push({ m: a.holder.mesh, v: 0, y0: a.holder.mesh.position.y });
    },
  };
}
