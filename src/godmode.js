// Mode dieu (outil de développement) : F2 ouvre le panneau, N change de mode de déplacement.
// Vol, noclip, téléportation dans chaque pièce et chaque lieu, éclairage, filtre, nouvelle graine.
import * as THREE from 'three';
import { CELL } from './layout.js';
import * as R from './rules.js';

import { loadCharacter } from './characters.js';
import { applyLook, CULT, EXO } from './cosmetics.js';

export function createGodMode(g) {
  const { player, world, scene, camera } = g;
  const opts = { fullbright: false, fog: true, vhs: true, torchFlicker: true, meat: false };

  // ---------------------------------------------------------- liste des lieux
  const places = [];
  const add = (group, name, p, yaw = 0) => places.push({ group, name, p: new THREE.Vector3(p.x, p.y, p.z), yaw });
  add('Dehors', 'Départ (cour)', world.spawn.pos, world.spawn.yaw);
  if (world.ritual) add('Dehors', '★ Baignoire du rituel', world.ritual.pos.clone().add(new THREE.Vector3(0, -0.5, 0)).addScaledVector(new THREE.Vector3(Math.sin(world.ritual.angle), 0, Math.cos(world.ritual.angle)), 1.4), world.ritual.angle);
  for (const poi of world.pois || []) add('Dehors', poi.name, poi, poi.tx != null ? Math.atan2(-(poi.tx - poi.x), -(poi.tz - poi.z)) : 0);
  for (const b of world.layout.buildings) {
    for (const r of b.rooms) {
      const lv = b.levels[r.level];
      const x = b.ox + ((r.x0 + r.x1 + 1) / 2) * CELL, z = b.oz + ((r.z0 + r.z1 + 1) / 2) * CELL;
      add(`${b.name} — ${lv.name}`, r.name + (r.ritual ? ' ★' : ''), { x, y: lv.y, z });
    }
  }

  // ---------------------------------------------------------- panneau
  const el = document.createElement('div');
  el.id = 'god';
  el.hidden = true;
  el.innerHTML = `
    <h2>MODE DIEU <small>F2 fermer</small></h2>
    <div class="row" data-k="mode">
      <button data-mode="normal">Marche</button><button data-mode="fly">Vol</button><button data-mode="noclip">Noclip</button>
    </div>
    <label>Vitesse de vol <input type="range" min="2" max="40" value="8" data-k="speed"><span data-k="speedv">8</span></label>
    <div class="row toggles">
      <label><input type="checkbox" data-o="fullbright"> Tout éclairer</label>
      <label><input type="checkbox" data-o="fog" checked> Brouillard</label>
      <label><input type="checkbox" data-o="vhs" checked> Filtre caméscope</label>
      <label><input type="checkbox" data-o="torchFlicker" checked> Lampe qui clignote</label>
      <label><input type="checkbox" data-o="meat"> Voir les points de viande</label>
    </div>
    <div class="row" data-k="stage">Cadavre :
      <button data-stage="0">Pourri</button><button data-stage="1">Chair</button><button data-stage="2">Peau</button><button data-stage="3">Réveil</button>
    </div>
    <div class="row">Personnages : <button data-k="chars">Faire apparaître devant moi</button><button data-k="looks">Tenues au hasard</button><button data-k="poses">Pose suivante</button></div>
    <h3>PARTIE</h3>
    <div class="row" data-k="cheat">Temps :
      <button data-c="skip:60">−1 min</button><button data-c="skip:300">−5 min</button><button data-c="time:10">Fin dans 10 s</button><button data-c="time:900">Remettre 15 min</button>
    </div>
    <div class="row" data-k="cheat2">Rituel :
      <button data-c="add:1">+1 portion</button><button data-c="add:5">+5</button><button data-c="tier">Palier suivant</button><button data-c="win">Victoire</button><button data-c="lose">Défaite</button>
    </div>
    <div class="row" data-k="cheat3">Viande :
      <button data-c="fill">Remplir l'inventaire</button><button data-c="spawn">5 morceaux autour de moi</button>
    </div>
    <div class="row" data-k="cheat4">Donner :
      <button data-c="give:meat">Viande</button><button data-c="give:meatBig">Gros morceau</button><button data-c="give:jar">Bocal</button><button data-c="give:battery">Piles</button><button data-c="give:adrenaline">Adrénaline</button><button data-c="give:eye">Œil du culte</button><button data-c="give:trap">Piège</button><button data-c="give:junk">Objet inutile</button><button data-c="give:sack">Sac de jute</button><button data-c="give:hook">Crochet</button><button data-c="give:pendulum">Pendule</button><button data-c="give:lantern">Lanterne</button><button data-c="give:watch">Montre</button><button data-c="give:incense">Encens</button><button data-c="give:musicbox">Boîte à musique</button>
    </div>
    <div class="row">Corps : <button data-c="heal">Rendre les parties sacrifiées</button></div>
    <div class="row">Frayeurs : <button data-c="scare">Au hasard</button><button data-c="scare:ghost">Silhouette</button><button data-c="scare:steps">Pas</button><button data-c="scare:knock">Coups</button><button data-c="scare:breath">Souffle</button><button data-c="scare:laugh">Rire</button><button data-c="scare:lights">Lumières</button><button data-c="scare:word">Mot</button><button data-c="scare:crawl">Rampeur</button><button data-c="scare:torch">Lampe</button><button data-c="scare:slam">Porte</button></div>
    <div class="row">Exorciste IA : <button data-c="hArrive">Le faire venir</button><button data-c="hHere">Près de moi</button><button data-c="hAway">L'éloigner 60 s</button><button data-c="capture">Me capturer</button><button data-c="hit:leg">Coup (en cage : jambe)</button><button data-c="hit:eye">Coup (en cage : œil)</button><button data-c="freeCage">Sortir de la cage</button></div>
    <div class="row">Épreuves des lieux : <button data-c="trialNext">Épreuve suivante</button><button data-c="trialWin">Réussir l'épreuve en cours</button><button data-c="trialFail">Rater l'épreuve en cours (révèle)</button></div>
    <div class="row">Chat de proximité : <button data-c="echo">Écho de ma voix (5 m devant moi)</button> <small>parlez, tournez autour, passez derrière un mur</small></div>
    <div class="row">Équilibrage : <button data-c="hatch">Ouvrir la trappe</button><button data-c="mouths">Changer les bouches d'ombre</button><button data-c="pallet">Aller au volet le plus proche</button></div>
    <div class="row">Passages : <button data-c="goChimney">Aller à une cheminée</button><button data-c="goPond">Aller à l'étang</button><button data-c="goWindow">Aller à une fenêtre</button><button data-c="trapOff">Désarmer un piège devant moi</button><button data-c="shutter">Volet tombé devant moi</button></div>
    <div class="row">Animations : <button data-c="fxCrows">Corbeaux devant moi</button><button data-c="fxRat">Rat</button><button data-c="fxLamps">Secouer les lampes</button><button data-c="fxGlass">Éclats de verre</button><button data-c="fxAct">Geste suivant</button><button data-c="fxNoise">Vitre brisée à 25 m</button></div>
    <div class="row">Mode exorciste : <button data-c="downAll">Mettre la secte à terre</button><button data-c="bringBots">Amener la secte</button><button data-c="resetCd">Recharger mes pouvoirs</button></div>
    <div class="row">Divers :<button data-c="games">Remettre les mini-jeux</button><button data-c="sense">Recharger « sentir »</button></div>
    <div class="row toggles">
      <label><input type="checkbox" data-g="freeze"> Figer le chrono</label>
      <label><input type="checkbox" data-g="infiniteMeat"> Viande infinie (pas consommée)</label>
      <label><input type="checkbox" data-g="infiniteBattery"> Pile infinie</label>
      <label><input type="checkbox" data-g="xray"> Viande / secte à travers les murs</label>
      <label><input type="checkbox" data-g="invisible"> Invisible pour l'IA</label>
    </div>
    <div class="row">
      <input data-k="seed" placeholder="graine" size="10"><button data-k="go">Charger</button><button data-k="rand">Nouveau domaine</button>
    </div>
    <input data-k="filter" placeholder="chercher une pièce ou un lieu…">
    <div class="places" data-k="list"></div>
    <p class="hint">N : marche → vol → noclip · Espace monter · Ctrl descendre · Maj plus vite</p>`;
  document.body.appendChild(el);
  const $ = (k) => el.querySelector(`[data-k="${k}"]`);
  $('seed').value = world.seed;
  const syncStage = () => el.querySelectorAll('[data-stage]').forEach((b) => b.classList.toggle('on', +b.dataset.stage === (world.getCorpseStage?.() ?? 0)));
  $('stage').addEventListener('click', (e) => {
    const n = e.target.dataset?.stage;
    if (n == null || !world.setCorpseStage) return;
    world.setCorpseStage(+n); syncStage();
  });
  syncStage();

  // outils de la partie (voir game.js → cheat)
  let tierN = -1, trialN = -1, actN = -1;
  function fx(k) {
    const m = world.motion, p = g.player || window.kanibal?.player; if (!m || !p) return;
    const at = (d, y = 1.4) => p.pos.clone().add({ x: -Math.sin(p.yaw) * d, y, z: -Math.cos(p.yaw) * d });
    if (k === 'fxCrows') { const f = m.flocks[0]; f.pos.copy(at(7, 0)); f.fly = -1; }
    if (k === 'fxRat') m.forceRat();
    if (k === 'fxLamps') m.shake(p.pos, 2, 14);
    if (k === 'fxGlass') { m.burst(at(1.6), 'glass', 40, { floor: p.pos.y }); m.burst(at(1.6), 'wood', 14, { floor: p.pos.y }); }
    if (k === 'fxAct') { const L = ['grab', 'smash', 'pull', 'throw', 'use', 'pray'], a = L[++actN % L.length]; p.hands?.act(a); for (const b of g.game.bots || []) b.model?.play?.(a); }
    if (k === 'fxNoise') window.kanibal.sound.shatter(at(25), 1);
  }
  el.addEventListener('click', (e) => {
    const c = e.target.dataset?.c;
    if (!c || !g.game) return;
    const [k, v] = c.split(':'), C = g.game.cheat;
    if (k === 'echo') { g.echo?.().then((m) => { e.target.textContent = m === 'écho actif' ? "Couper l'écho" : 'Écho de ma voix (5 m devant moi)'; if (m && m !== 'écho actif' && m !== 'écho coupé') e.target.textContent += ` (${m})`; }); return; }
    if (['goChimney', 'goPond', 'goWindow', 'trapOff', 'shutter'].includes(k)) C[k]?.();
    if (k.startsWith('fx')) fx(k);
    if (k === 'skip') C.skip(+v);
    if (k === 'time') C.setTime(+v);
    if (k === 'add') C.addPortions(+v);
    if (k === 'tier') C.tier(++tierN);
    if (k === 'win') C.win();
    if (k === 'lose') C.lose();
    if (k === 'fill') C.fillMeat();
    if (k === 'spawn') C.spawnMeat(5);
    if (k === 'give') C.give(v);
    if (k === 'heal') C.heal();
    if (k === 'scare') C.scare(v);
    if (k === 'hArrive') C.hunterArrive?.();
    if (k === 'hHere') C.hunterHere?.();
    if (k === 'hAway') C.hunterAway?.();
    if (k === 'capture') C.capture?.();
    if (k === 'hit') C.hit?.(v);
    if (k === 'freeCage') C.freeCage?.();
    if (k === 'trialNext') { const n = C.trial?.(++trialN); e.target.textContent = n ? `Épreuve suivante (${n} — F2 pour jouer)` : 'Épreuve suivante'; }
    if (k === 'trialFail') C.trialFail?.();
    if (k === 'trialWin') C.trialWin?.();
    if (k === 'hatch') C.hatch?.();
    if (k === 'mouths') C.mouths?.();
    if (k === 'pallet') C.pallet?.();
    if (k === 'downAll') C.downAll?.();
    if (k === 'bringBots') C.bringBots?.();
    if (k === 'resetCd') C.resetCd?.();
    if (k === 'games') C.resetGames();
    if (k === 'sense') C.resetSense();
    syncStage();
    e.target.classList.add('on'); setTimeout(() => e.target.classList.remove('on'), 200);
  });
  el.querySelectorAll('[data-g]').forEach((c) => c.addEventListener('change', () => g.game?.cheat.set(c.dataset.g, c.checked)));

  // aperçu des personnages : ils marchent en aller-retour devant le joueur
  const actors = [];
  const anyLook = () => { const L = {}; for (const [r, C] of [['cult', CULT], ['exo', EXO]]) { L[r] = {}; for (const k in C) L[r][k] = C[k][Math.floor(Math.random() * C[k].length)].id; } return L; };
  const POSES = [{}, { crouch: true }, { limp: true }, { carry: true }, { mode: 'down' }, { mode: 'caged' }, { mode: 'stunned' }, { mode: 'bless' }, { mode: 'feed' }, { mode: 'aim' }];
  let pose = 0;
  $('looks').addEventListener('click', () => actors.forEach((a) => applyLook(a, anyLook())));
  $('poses').addEventListener('click', () => { pose = (pose + 1) % POSES.length; actors.forEach((a) => a.set({ mode: 'stand', crouch: false, limp: false, carry: false, ...POSES[pose] })); });
  $('chars').addEventListener('click', async () => {
    for (const a of actors.splice(0)) scene.remove(a.root);
    const yaw = player.yaw, fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const kinds = ['exorciste', 'secte'];
    for (let i = 0; i < kinds.length; i++) {
      const a = await loadCharacter(kinds[i]);
      if (!a) continue;
      applyLook(a, anyLook());
      a.base = player.pos.clone().addScaledVector(fwd, 3).addScaledVector(side, (i - 0.5) * 1.6);
      a.base.y = player.pos.y;
      a.dir = fwd.clone(); a.t0 = i * 1.3;
      scene.add(a.root); actors.push(a);
    }
    g.close();
  });

  const renderList = () => {
    const f = $('filter').value.trim().toLowerCase();
    let html = '', last = '';
    for (let i = 0; i < places.length; i++) {
      const p = places[i];
      if (f && !(p.name + ' ' + p.group).toLowerCase().includes(f)) continue;
      if (p.group !== last) { html += `<h3>${p.group}</h3>`; last = p.group; }
      html += `<button data-i="${i}">${p.name}</button>`;
    }
    $('list').innerHTML = html;
  };
  renderList();
  $('filter').addEventListener('input', renderList);
  $('list').addEventListener('click', (e) => {
    const i = e.target.dataset?.i;
    if (i == null) return;
    const p = places[+i];
    player.teleport(p.p, p.yaw);
    g.close();
  });

  const syncMode = () => el.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === player.mode));
  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { player.setMode(b.dataset.mode); syncMode(); }));
  $('speed').addEventListener('input', (e) => { player.flySpeed = +e.target.value; $('speedv').textContent = e.target.value; });
  el.querySelectorAll('[data-o]').forEach((c) => c.addEventListener('change', () => { opts[c.dataset.o] = c.checked; apply(); }));
  const reload = (s) => { const u = new URL(location.href); u.searchParams.set('seed', s); u.searchParams.set('god', '1'); location.href = u.toString(); };
  $('go').addEventListener('click', () => reload(parseInt($('seed').value, 10) >>> 0));
  $('rand').addEventListener('click', () => reload(Math.floor(Math.random() * 1e9)));
  syncMode();

  // ---------------------------------------------------------- options
  const hemi = scene.children.find((c) => c.isHemisphereLight);
  let meatMesh = null;
  const fullLight = new THREE.AmbientLight(0xffffff, 6);
  fullLight.visible = false;
  scene.add(fullLight);
  function apply() {
    fullLight.visible = opts.fullbright;
    const exo = document.body.classList.contains('exo');   // l'exorciste voit mieux (rules.js → EXO_VISION)
    const V = exo ? R.EXO_VISION : R.CULT_VISION;
    if (hemi) hemi.intensity = V.ambient;
    scene.fog.density = opts.fog ? V.fog : 0.0005;
    g.vhs.enabled = opts.vhs;
    g.torch.flicker = opts.torchFlicker;
    if (opts.meat && !meatMesh) {
      const geo = new THREE.OctahedronGeometry(0.12);
      meatMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xff2020, depthTest: false }), world.meatSpots.length);
      meatMesh.renderOrder = 999;
      const m = new THREE.Matrix4();
      world.meatSpots.forEach((s, i) => meatMesh.setMatrixAt(i, m.makeTranslation(s.x, s.y + 0.15, s.z)));
      scene.add(meatMesh);
    }
    if (meatMesh) meatMesh.visible = opts.meat;
  }

  // ---------------------------------------------------------- touches
  const MODES = ['normal', 'fly', 'noclip'];
  return {
    el,
    open() { el.hidden = false; syncMode(); $('filter').focus(); },
    close() { el.hidden = true; },
    get isOpen() { return !el.hidden; },
    cycleMode() { player.setMode(MODES[(MODES.indexOf(player.mode) + 1) % 3]); syncMode(); return player.mode; },
    update(t = 0, dt = 0) {
      for (const a of actors) {   // aller-retour de 4 m vers le joueur, demi-tour au bout
        const u = ((t + a.t0) % 8) / 8, back = u > 0.5, f = back ? 1 - (u - 0.5) * 2 : u * 2;
        a.root.position.copy(a.base).addScaledVector(a.dir, -f * 2.5);
        a.root.rotation.y = Math.atan2(a.dir.x, a.dir.z) + (back ? Math.PI : 0) + Math.PI;
        const still = POSES[pose].mode; if (still) a.root.position.copy(a.base);
        a.update(t, dt, still ? 0 : 1.2);
      }
      if (meatMesh?.visible) meatMesh.material.color.setHSL(0, 1, 0.45 + 0.15 * Math.sin(performance.now() / 150));
      void camera;
    },
  };
}
