// KANIBAL — point d'entrée : scène, boucle de jeu, hub et menus.
import * as THREE from 'three';
import * as R from './rules.js';
import './fonts.css';
import './style.css';
import './hud.css';
import './hub.css';
import { say } from './hudkit.js';
import { buildWorld } from './world.js';
import { Player } from './player.js';
import { createHands } from './hands.js';
import { VHS } from './post.js';
import { Sound } from './audio.js';
import { randomSeed, makeRng } from './rng.js';
import { createGodMode } from './godmode.js';
import { createGame } from './game.js';
import { createExoGame } from './exogame.js';
import { createVoiceMeter } from './voice.js';
import { createProximityChat } from './proximity.js';
import { createMotion } from './motion.js';
import { buildNav } from './nav.js';
import { cultSpawn, exoSpawn, groupAround } from './spawns.js';
import { net, Net } from './net.js';
import { createRemotes } from './remote.js';
import { createVoiceNet } from './rtc.js';
import { settings } from './settings.js';
import { profiles } from './profile.js';
import { createMenus, ROLES } from './hub.js';
import { loadCharacter } from './characters.js';
import { applyLook, fullLook } from './cosmetics.js';

// ?start&role=cult|exo&diff=…&cultists=3&seed=123 : la partie démarre directement (après « Recommencer »)
const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? (parseInt(params.get('seed'), 10) >>> 0) : randomSeed();
const debug = params.has('debug');
// ?net : page rechargée par une partie en ligne (la session est dans sessionStorage, voir net.js)
let online = null;   // en partie en ligne : { remotes, voice }

// ---------------------------------------------------------------- rendu
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06080d);
scene.fog = new THREE.FogExp2(0x06080d, 0.042);
const hemiLight = new THREE.HemisphereLight(0x1c2436, 0x080604, 0.06);
scene.add(hemiLight);
let torchPower = 1;

// clair de lune : son ombre suit le joueur
const moon = new THREE.DirectionalLight(0x8098c8, 3.5);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
moon.shadow.bias = -0.0015;
moon.shadow.normalBias = 0.05;
moon.shadow.camera.updateProjectionMatrix();
const MOON_DIR = new THREE.Vector3(-0.35, 1, 0.6).normalize();
scene.add(moon, moon.target);

const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 90);
scene.add(camera);
const world = buildWorld(scene, seed);
const player = new Player(camera, world);
const vhs = new VHS(renderer);
const sound = new Sound();
let game = null, nav = null, role = null, opts = null;
player.onStep = (loud) => { sound.footstep(world.surfaceAt(player.pos), loud); game?.onStep?.(loud); };
player.onLand = (force) => { sound.footstep(world.surfaceAt(player.pos), force * 1.4, true); game?.onLand?.(force); };
player.onFall = (drop) => game?.onFall?.(drop);
player.onJump = () => { sound.effort(0.25); };
player.onClimb = (rise) => { sound.effort(0.5); sound.footstep(world.surfaceAt(player.pos), 0.8); game?.onClimb?.(rise); };
const hands = createHands(camera, () => role);   // nos mains : gestes, escalade, objet tenu
player.hands = hands;
const motion = world.motion = createMotion({ world, scene, camera, player, sound });   // vent, lampes, débris, corbeaux…
motion.actors = () => (online ? online.remotes.list.filter((r) => r.shown).map((r) => r.pos) : game?.hunter?.active ? [game.hunter.pos] : (game?.bots || []).filter((b) => b.state !== 'dead' && b.state !== 'hidden').map((b) => b.pos));

// ---------------------------------------------------------------- lampe torche
const torch = new THREE.SpotLight(0xfff0d0, 28, 22, 0.48, 0.55, 1.6);
torch.castShadow = true;
torch.shadow.mapSize.set(512, 512);
torch.shadow.camera.near = 0.15;
torch.shadow.camera.far = 22;
torch.shadow.bias = -0.0008;
torch.shadow.normalBias = 0.02;
scene.add(torch, torch.target);
const torchDir = new THREE.Vector3(0, 0, -1);
let torchOn = true, torchFlick = 0;
const torchCfg = { flicker: true };

// au menu, la lampe du caméscope éclaire le hall, ou le personnage quand on l'habille
function hubLight(want) {
  const at = preview.at;
  torch.position.copy(camera.position); torch.position.y += 0.25;
  if (at) torch.target.position.set(at.x, camera.position.y - 0.55, at.z);
  else torch.target.position.copy(torch.position).addScaledVector(want, 5);
  torch.intensity = at ? 9.5 * Math.max(1, camera.position.distanceTo(at)) ** 1.6 : 34 + Math.sin(t * 9) * Math.sin(t * 3.1) * 3;
}
function updateTorch(dt) {
  const want = new THREE.Vector3();
  camera.getWorldDirection(want);
  if (state === 'hub' || state === 'brief') { hubLight(want); return; }
  torchDir.lerp(want, Math.min(1, dt * 14)).normalize();   // la lampe suit le regard avec un léger retard
  const right = new THREE.Vector3().crossVectors(want, camera.up).normalize();
  torch.position.copy(camera.position).addScaledVector(right, 0.18).add(new THREE.Vector3(0, -0.15, 0));
  torch.target.position.copy(torch.position).addScaledVector(torchDir, 5);
  // de temps en temps la lampe faiblit : une rafale de clignotements
  if (torchFlick > 0) torchFlick -= dt;
  else if (torchCfg.flicker && Math.random() < dt * 0.06) torchFlick = 0.15 + Math.random() * (Math.random() < 0.25 ? 1.6 : 0.5);
  const on = torchOn && state !== 'hub';
  const base = on ? 26 * torchPower * (game ? game.torch(dt, on) : 1) : 0;   // la pile s'use (rules.js → BATTERY)
  let k = 1;
  if (torchFlick > 0) {
    const stutter = Math.sin(t * 47) * Math.sin(t * 23.7);
    k = stutter > 0.2 ? 0.02 : 0.25 + Math.random() * 0.6;
  }
  if (game?.torchKilled) k = 0;
  torch.intensity = base * k;
}

// ---------------------------------------------------------------- entrées
const keys = new Set();
const input = { down: (code) => keys.has(code) };
const noInput = { down: () => false };   // fenêtre ouverte : le joueur ne bouge plus
let state = 'hub';            // hub | brief | play | pause | god | end
let wasLocked = false;
let dragging = false;
const BASE_SENS = 0.0022;
let sens = BASE_SENS, invY = 1;

// après un rechargement de page, le navigateur bloque le son jusqu'au premier clic ou à la première touche
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (state === 'play' && sound.ctx?.state === 'suspended') sound.ctx.resume(); });
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'F2' && !online && (state === 'play' || state === 'god')) { e.preventDefault(); setState(state === 'god' ? 'play' : 'god'); return; }
  if (e.code === 'Escape') {
    if (state === 'pause') { if (!menus.pauseBack()) setState('play'); return; }
    if (state === 'god') { setState('play'); return; }
    if (state === 'hub' && menus.modalOpen) { menus.closeModal(); return; }
  }
  if (state !== 'play') return;
  if (!e.repeat && game.onKey(e.code)) { e.preventDefault(); return; }
  if (e.code === 'Escape' && !game.ui && !document.pointerLockElement) { setState('pause'); return; }
  if (game.ui) return;
  if (e.code === 'KeyV' && !e.repeat) { voice.toggle(); sound.click(); }
  if (e.code === 'KeyF' && !e.repeat) { torchOn = !torchOn; sound.click(); }
  if (e.code === 'KeyN' && !e.repeat && !online) god.cycleMode();
  if (e.code === 'F3') { e.preventDefault(); debugEl.hidden = !debugEl.hidden; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('mousemove', (e) => {
  if (state === 'hub' && dragging && preview.active) { preview.spin(e.movementX); return; }
  if (state !== 'play' || game.ui) return;
  if (document.pointerLockElement || dragging) player.look(e.movementX * sens, e.movementY * sens * invY);
});
// Sans verrouillage de la souris (aperçu web), on peut regarder en maintenant le clic.
renderer.domElement.addEventListener('mousedown', (e) => {
  if (state === 'play' && document.pointerLockElement && e.button === 0) game.onClick();   // utiliser l'objet en main
  else { dragging = true; if (state === 'play' && !document.pointerLockElement) lock(); }
});
addEventListener('wheel', (e) => { if (state === 'play') game.onWheel(e.deltaY); }, { passive: true });
addEventListener('mouseup', () => { dragging = false; });

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) { wasLocked = true; return; }
  if (state === 'play' && wasLocked && !game.ui) setState('pause');
});

const hudEl = document.getElementById('hud');
const debugEl = document.getElementById('debug');

function lock() {
  try { renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch { /* aperçu sans souris verrouillée */ }
}

function setState(s) {
  const prev = state;
  state = s;
  hudEl.classList.toggle('playing', s === 'play' || s === 'god' || s === 'pause');
  document.body.classList.toggle('paused', s === 'pause' || s === 'end');
  if (s === 'pause') menus.openPause({ ...opts, role, status: statusLine(), net: !!online });
  else if (prev === 'pause') menus.closePause();
  if (s === 'god') { god.open(); keys.clear(); document.exitPointerLock?.(); return; }
  god?.close();
  if (s === 'play') { sound.start(); lock(); voice.start(); }
  else keys.clear();
  if (s === 'end' || s === 'hub') document.exitPointerLock?.();
}
function statusLine() {
  if (!game) return '';
  const g = game.state, m = Math.floor(g.time / 60), sec = String(Math.floor(g.time % 60)).padStart(2, '0');
  return `${role === 'cult' ? 'Portions' : 'Rituel de la secte'} : ${g.portions} / ${g.target ?? game.state.target} · temps restant ${m}:${sec}`;
}

// ---------------------------------------------------------------- réglages du joueur
const Q = { low: [false, 512], medium: [true, 512], high: [true, 1024] };
let lastQuality = null;
settings.on((S) => {
  sens = BASE_SENS * S.sens; invY = S.invertY ? -1 : 1;
  camera.fov = S.fov; camera.updateProjectionMatrix();
  sound.setVolumes(S.master, S.ambience);
  vhs.enabled = S.vhs !== 'off';
  const rh = S.vhs === 'light' ? 540 : 360;
  if (vhs.resH !== rh) { vhs.resH = rh; if (vhs.size) vhs.setSize(...vhs.size); }
  renderer.domElement.style.filter = Math.abs(S.brightness - 1) > 0.01 ? `brightness(${S.brightness})` : '';
  document.documentElement.style.setProperty('--hud-scale', S.hudScale);
  if (debugEl) debugEl.hidden = !(S.showFps || debug);
  if (S.quality !== lastQuality) {
    lastQuality = S.quality;
    const [shadows, size] = Q[S.quality] || Q.high;
    renderer.shadowMap.enabled = shadows;
    moon.shadow.mapSize.set(size, size); moon.shadow.map?.dispose(); moon.shadow.map = null;
    torch.castShadow = shadows;
    scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }
});

// ---------------------------------------------------------------- HUD caméscope
const stampEl = document.getElementById('stamp');
let tape = 3 * 3600 + 12 * 60 + 44;  // 03:12:44
function updateStamp(dt) {
  tape += dt;
  const s = Math.floor(tape), p = (n) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600) % 12 || 12;
  stampEl.textContent = `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)} AM   13 NOV 1997`;
}

// ---------------------------------------------------------------- aperçu du personnage (Personnaliser)
const preview = (() => {
  const cache = {}, light = new THREE.PointLight(0xff4a30, 0, 6, 1.5);
  const head = { d: 1.6, y: 1.58 }, FOCUS = { all: { d: 3.25, y: 1.06 }, mask: head, eyes: { d: 1.05, y: 1.63 }, extra: { d: 1.6, y: 1.68 }, hat: { d: 1.45, y: 1.66 }, face: { d: 1.05, y: 1.63 }, cross: { d: 1.7, y: 1.2 }, stole: { d: 2, y: 1.2 }, belt: { d: 1.6, y: 0.95 }, main: { d: 1.8, y: 1 }, dos: { d: 2.1, y: 1.2 } };
  const BACK = new Set(['cult/dos', 'exo/motif']);
  let want = FOCUS.all, now = { ...FOCUS.all }, spinTo = 0, turning = false, lastCat = null;
  scene.add(light);
  let cur = null, spin = 0, kind = null;
  const get = (r) => (cache[r] ||= loadCharacter(r === 'cult' ? 'secte' : 'exorciste').then((c) => { if (c) { c.root.visible = false; scene.add(c.root); } return c; }).catch(() => null));
  return {
    get active() { return !!kind; },
    get at() { return cur && kind ? cur.root.position : null; },
    show(r, look, cat) {
      kind = r; want = FOCUS[cat] || FOCUS.all; spinTo = BACK.has(`${r}/${cat}`) ? Math.PI * 0.86 : 0;
      if (cat !== lastCat) { spin = ((spin % 6.2832) + 9.4248) % 6.2832 - 3.1416; lastCat = cat; turning = true; }
      get(r).then((c) => {
        if (!c || kind !== r) return;
        if (cur && cur !== c) cur.root.visible = false;
        cur = c; applyLook(c, look); c.root.visible = true;
      });
    },
    act(r) { if (cur && r === kind) cur.play(r === 'cult' ? 'point' : 'swing'); },
    hide() { if (!kind) return; kind = null; if (cur) cur.root.visible = false; cur = null; light.intensity = 0; camera.fov = settings.get().fov; camera.updateProjectionMatrix(); },
    spin(dx) { spin += dx * 0.01; turning = false; },
    update(t, dt) {
      if (!cur) return;
      const k = Math.min(1, dt * 5);
      for (const x in want) now[x] += (want[x] - now[x]) * k;
      if (turning) spin += (spinTo - spin) * k;
      if (Math.abs(camera.fov - 40) > 0.1) { camera.fov = 40; camera.updateProjectionMatrix(); }
      const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
      const r = new THREE.Vector3(-f.z, 0, f.x), half = Math.tan(20 * Math.PI / 180) * now.d;
      const left = document.querySelector('#hub main')?.getBoundingClientRect().left || 0, side = left > innerWidth * 0.25 ? left / innerWidth - 1 : 0;
      const p = camera.position.clone().addScaledVector(f, now.d).addScaledVector(r, side * half * camera.aspect);   // au milieu de la place laissée libre par le panneau
      p.y = player.pos.y;
      player.pitch = Math.atan2(now.y + player.pos.y - camera.position.y, now.d);
      cur.root.position.copy(p);
      cur.root.rotation.y = Math.atan2(-f.x, -f.z) + spin + Math.sin(t * 0.5) * 0.18;
      cur.update(t, dt, 0);
      light.position.copy(p).addScaledVector(f, 0.9).addScaledVector(r, 0.8).setY(p.y + 2);   // contre-jour rouge
      light.intensity = 14;
    },
  };
})();

// ---------------------------------------------------------------- menus
let hubGlitch = 0;
// le plan du menu : la baignoire du rituel, filmée du côté où il y a le plus de recul
const tubShot = (() => {
  const c = world.ritual?.pos; if (!c) return { pos: world.spawn.pos, yaw: world.spawn.yaw, pitch: 0.08 };
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(c.x, c.y + 1.35, c.z), dir = new THREE.Vector3(); let best = 0, a0 = 0;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2; let d = 4; ray.far = 4;
    for (const [y, da] of [[1.75, 0], [1.35, 0.16], [1.35, -0.16], [0.95, 0]]) {   // dégagé en haut, en bas et sur les côtés
      from.y = c.y + y; ray.set(from, dir.set(Math.sin(a + da), 0, Math.cos(a + da)));
      d = Math.min(d, ray.intersectObject(world.group, true)[0]?.distance ?? 4);
    }
    if (d > best) { best = d; a0 = a; }
  }
  const d = Math.min(best - 0.35, 2.8);
  return { pos: new THREE.Vector3(c.x + Math.sin(a0) * d, c.y, c.z + Math.cos(a0) * d), yaw: a0, pitch: -Math.atan2(0.85, d) };
})();
let hubAt = null;
function hubCamera() {
  const at = preview.active ? world.spawn : tubShot;
  if (hubAt !== at) { hubAt = at; player.teleport(at.pos, at.yaw); }
  if (preview.active) return;   // l'aperçu règle lui-même la hauteur du regard
  player.yaw = at.yaw - 0.46 + Math.sin(t * 0.11) * 0.09; player.pitch = at.pitch + Math.sin(t * 0.17) * 0.03;   // la baignoire est à gauche du panneau
}
// au menu, la nuit est plus claire qu'en partie : on doit voir le manoir derrière les textes
function hubMood(on) { hemiLight.intensity = on ? 1.6 : R.CULT_VISION.ambient; hemiLight.color.set(on ? 0x5a6a90 : R.CULT_VISION.sky); scene.fog.density = on ? 0.018 : R.CULT_VISION.fog; }
const voice = createVoiceMeter(player);   // jauge du chat vocal de proximité (à gauche)
let proximity = null;                      // voix des autres en 3D (proximity.js), créé avec la partie
const go = (q) => { const u = new URLSearchParams(q); if (debug) u.set('debug', ''); location.search = u.toString().replace(/=(&|$)/g, '$1'); };
const runParams = (o, keepSeed) => ({ start: '', role: o.role, diff: o.diff, cultists: o.cultists, ...(keepSeed ? { seed } : {}) });
const menus = createMenus({
  sound, voice, preview, seed,
  onView: () => { hubGlitch = 0.7; },   // la bande saute quand on change d'écran
  onPlay(o) {
    if (o.seed && (+o.seed >>> 0) !== seed) { go({ ...runParams(o), seed: +o.seed >>> 0 }); return; }
    menus.hideHub();
    startGame(o);
  },
  onResume: () => setState('play'),
  onRestart: () => go(runParams(opts, true)),
  onQuitToHub: () => { if (online || net.inRoom) net.leave(); net.forget(); setTimeout(() => go({}), 60); },
  onOnlineStart: (m) => go({ net: '', seed: m.seed }),   // la partie en ligne commence : on recharge avec sa carte
});

function startGame(o) {
  opts = o; role = o.role;
  hubMood(false);
  nav = buildNav(world);
  const look = fullLook(profiles.active?.look);
  const common = { scene, camera, player, world, sound, seed, nav, grid: player.grid, difficulty: o.diff, look, lock: () => lock(), unlock: () => document.exitPointerLock?.(), torchOn: () => torchOn, onEnd };
  // départ « multijoueur » : la secte groupée dans une pièce du manoir, l'exorciste devant la maison
  if (role === 'cult' && o.net) {   // en ligne : tous les membres dans la même pièce (même tirage chez tout le monde), côte à côte
    const r = makeRng(seed).fork(4242), rnd = () => r.next(), mates = net.match.roster.filter((p) => p.role === 'cult');
    const den = cultSpawn(world, nav, rnd), at = groupAround(nav, den.pos, mates.length, rnd);
    player.teleport(at[mates.findIndex((p) => p.id === net.me.id)] || den.pos, Math.random() * Math.PI * 2);
  } else if (role === 'cult') { const s = cultSpawn(world, nav); player.teleport(s.pos, Math.random() * Math.PI * 2); }
  else { const s = exoSpawn(world); player.teleport(s.pos, s.yaw); }
  player.pitch = 0;
  const remotes = o.net ? createRemotes({ scene, sound, world, net, roster: net.match.roster, role }) : null;
  if (o.net) Object.assign(common, { net, remotes, players: o.cultists });
  game = role === 'exo' ? createExoGame({ ...common, cultists: o.cultists || 3 }) : createGame(common);
  // l'exorciste voit mieux que la secte (rules.js → EXO_VISION, CULT_VISION)
  {
    const V = role === 'exo' ? R.EXO_VISION : R.CULT_VISION;
    vhs.material.uniforms.uGamma.value = R.NIGHT_GAMMA;
    scene.fog.density = V.fog; hemiLight.intensity = V.ambient; hemiLight.color.set(V.sky);
    torch.distance = V.torchRange; torch.angle = V.torchAngle; torchPower = V.torchPower; torch.shadow.camera.far = V.torchRange;
  }
  godCtx.game = game; if (preview.active) preview.hide();
  document.body.classList.toggle('exo', role === 'exo');
  game.drawHud();
  setState('play');
  if (settings.get().hints) hints();
  window.kanibal.game = game; window.kanibal.nav = nav;
  proximity = createProximityChat({ sound, nav });
  window.kanibal.proximity = proximity;
  if (o.net) {
    online = { remotes, voice: null };
    window.kanibal.online = online;
    schedule();   // fenêtre déjà cachée (on a changé d'onglet pendant le chargement) : la boucle passe sur le minuteur
    try { online.voice = createVoiceNet({ net, voice, proximity, remotes, player }); } catch (e) { console.warn('[voix] indisponible', e); }
    net.on('left', (m) => online.voice?.drop(m.id));
  }
}
// ---------------------------------------------------------------- partie en ligne
const netMsg = document.createElement('div');
netMsg.id = 'netmsg'; netMsg.hidden = true; document.body.appendChild(netMsg);
const showNet = (text) => { netMsg.textContent = text || ''; netMsg.hidden = !text; };

// page rechargée par une partie en ligne : on reprend sa place, puis on entre en partie (ou on retourne au salon)
async function enterOnline() {
  const S = Net.session();
  if (!S?.key) { menus.showHub('online'); return; }
  showNet('Connexion à la partie…');
  const starting = new Promise((res) => {
    net.on('start', (m) => res(m)); net.on('room', (m) => { if (m.phase === 'lobby') res(null); }); setTimeout(() => res(null), 3000);
  });
  const known = new Promise((res) => { net.on('state', () => res()); setTimeout(res, 4000); });   // état de la partie, envoyé juste après « start »
  try { await net.connect(S.url, { resume: S.key, name: S.name }); } catch (e) { showNet(''); net.forget(); menus.showHub('online', e.message); return; }
  if (!net.resumed) { showNet(''); menus.showHub('online', 'Votre place dans le salon a expiré.'); return; }
  await (net.match || starting);
  const m = net.match;   // pas le message reçu : « go » y note l’heure de départ
  if (!m || net.room?.phase === 'end' || net.room?.phase === 'lobby') { showNet(''); menus.showHub('online'); return; }
  if (m.seed !== seed) { go({ net: '', seed: m.seed }); return; }
  await known;
  menus.hideHub();
  startGame({ role: net.role, diff: m.difficulty, cultists: m.roster.filter((p) => p.role === 'cult').length, net: true });
  showNet('');
  if (m.startAt) {   // on revient en pleine partie
    let s = null; try { s = JSON.parse(sessionStorage.getItem('kanibal.resume')); } catch { /* rien */ }
    game.restore(s?.seed === seed ? s.data : null, net.status.get(net.me.id));
  }
  sessionStorage.removeItem('kanibal.resume');
  net.send({ t: 'loaded' });
  net.on('close', reconnect);
  addEventListener('pagehide', () => { if (state === 'play' || state === 'pause') sessionStorage.setItem('kanibal.resume', JSON.stringify({ seed, data: game.save() })); });
}
// coupure pendant la partie : on retente pendant 30 s (le serveur garde la place), la partie reste affichée
async function reconnect() {
  if (state === 'end' || state === 'hub') return;
  const until = Date.now() + 30000;
  while (Date.now() < until) {
    showNet(`Connexion perdue. Nouvelle tentative… (${Math.ceil((until - Date.now()) / 1000)} s)`);
    try {
      await net.connect(net.url, { resume: net.me.key, name: net.me.name });
      if (net.resumed) { showNet(''); net.send({ t: 'loaded' }); return; }
      break;
    } catch { await new Promise((r) => setTimeout(r, 1500)); }
  }
  showNet(''); net.forget();
  setState('hub'); menus.showHub('online', 'Connexion au serveur perdue : la partie continue sans vous.');
}
// petites bulles d'aide au début
function hints() {
  const list = role === 'cult'
    ? ['[Q] Sentir où est le cadavre.', 'Maintenez [E] pour fouiller les meubles : la viande est cachée partout.', '[F] Éteindre la lampe : l’exorciste vous voit de plus loin quand elle est allumée.', '[T] Se cacher, près d’une armoire.', '[Tab] Ouvrir le sac. Le chiffre de l’objet tenu le range.', '[Espace] Sauter, ou escalader la caisse ou le meuble devant vous.']
    : ['[Clic] Frapper au crucifix. Deux coups : le membre tombe. [E] pour le porter, puis [E] devant une cage.', 'Devant un membre en cage : [1] [2] [3] pour lui briser la jambe, brûler un œil ou sceller la bouche.', '[Q] Prière : révèle la secte proche. Maintenez [E] à la baignoire pour la bénir.'];
  list.forEach((h, i) => setTimeout(() => { if (state === 'play') { const el = document.getElementById('toast'); say(el, h); el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 4200); } }, 9000 + i * 6000));
}
function onEnd(r) {
  r.seed = world.seed;
  const xp = profiles.active ? profiles.record(r) : null;
  setTimeout(() => {
    setState('end');
    if (online) {   // retour au salon : on recharge, la place est gardée
      online.voice?.dispose(); if (profiles.active) net.saveProfile(profiles.active);
      menus.showEnd(r, xp, { online: true, again: () => go({ net: '' }), hub: () => { net.leave(); net.forget(); setTimeout(() => go({}), 60); } });
    } else menus.showEnd(r, xp, { again: () => go(runParams(opts, false)), hub: () => go({}) });
  }, r.won ? 600 : 0);
}

// ---------------------------------------------------------------- boucle
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  vhs.setSize(w, h);
}
addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();
let t = 0, fpsAcc = 0, fpsN = 0, fps = 0;
// En ligne, la partie ne s'arrête jamais : fenêtre cachée, le navigateur coupe requestAnimationFrame, on continue avec un minuteur.
let frameId = 0;
function schedule() {
  const id = ++frameId, run = () => { if (id === frameId) frame(performance.now()); };
  if (!online || !document.hidden) requestAnimationFrame(run);
  if (online) setTimeout(run, document.hidden ? 60 : 120);   // le premier des deux gagne (fenêtre recouverte : pas toujours signalée comme cachée)
}
document.addEventListener('visibilitychange', () => { if (online) schedule(); });
function frame(now) {
  timer.update(now);
  const raw = Math.min(timer.getDelta(), 1.2), dt = Math.min(raw, 0.05);
  t += dt;
  god.update(t, dt);
  if (online && game && (state === 'play' || state === 'pause')) {
    // en ligne, le temps est celui du serveur : si l'image a pris du retard, on rattrape par petits pas (une pause ne gèle rien)
    const idle = state === 'pause' ? noInput : null;
    for (let left = raw; left > 0.0005; left -= 0.05) {
      const d = Math.min(0.05, left);
      player.update(d, idle || (game.ui || game.frozen ? noInput : input));
      game.update(d, t, idle || input);
    }
    online.remotes.update(dt, t);
    voice.setMuted(!!game.state.lost?.mouth || !!game.state.spectating);
    voice.update(dt, settings.get().micMode === 'ptt' ? keys.has('KeyB') : true, proximity?.outDb());
    online.voice?.update(dt);
    proximity?.update(dt, player);
  } else if (state === 'play') {
    player.update(dt, game.ui || game.frozen ? noInput : input);
    game.update(dt, t, input);
    voice.setMuted(!!game.state.lost?.mouth);
    voice.update(dt, settings.get().micMode === 'ptt' ? keys.has('KeyB') : true, proximity?.outDb());
    proximity?.update(dt, player);
  } else if (state === 'hub' || state === 'brief') {
    // au menu : la caméra respire doucement dans le hall
    hubCamera();
    player.applyCamera(dt);
    preview.update(t, dt);
  } else if (state === 'end' || state === 'pause') voice.update(dt, false);
  hands.update(player, dt);
  if (state !== 'pause' || online) motion.update(dt);
  world.update(t, dt, camera.position);
  moon.position.copy(player.pos).addScaledVector(MOON_DIR, 60);
  moon.target.position.copy(player.pos);
  updateTorch(dt);
  sound.update(dt, camera, world.dripPos, world.envAt(player.pos));
  updateStamp(dt);
  vhs.render(scene, camera, t, state === 'hub' || state === 'brief' ? 0.1 + (hubGlitch = Math.max(0, hubGlitch - dt * 2)) : state === 'play' ? (game?.glitch || 0) : 0);
  if (import.meta.env.DEV && window.__grab) { const g = window.__grab; window.__grab = null; g(renderer.domElement.toDataURL('image/jpeg', 0.85)); }   // dev : image du jeu pour l'export Figma

  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  if (!debugEl.hidden) {
    const p = player.pos, r = world.roomAt(p);
    const h = game?.hunter;
    debugEl.textContent = `${fps} img/s   graine ${seed}${player.mode !== 'normal' ? `   [${player.mode}]` : ''}\nx ${p.x.toFixed(2)}  y ${p.y.toFixed(2)}  z ${p.z.toFixed(2)}\n${r.level} ${r.room}\nsol : ${world.surfaceAt(p)}${h ? `\nexorciste : ${h.state.mode} · ${h.distance().toFixed(0)} m · repérage ${h.detect.toFixed(2)}` : ''}${online ? `\nréseau : ${Math.round(net.rtt)} ms · ${net.match?.roster.length} joueurs · voix ${online.voice ? [...online.voice.peers.values()].map((p) => p.pc.connectionState).join(', ') : 'non'}` : ''}`;
  }
  schedule();
}

// ---------------------------------------------------------------- captures HD pour la présentation (mode dev)
// kanibal.shot('nom', { w, h, resH, glitch }) : rend une image à la taille voulue, avec le filtre caméscope du jeu,
// et l'enregistre dans presse/captures/nom.png (voir vite.config.js). Le HUD (texte HTML) n'y est pas.
if (import.meta.env.DEV) {
  window.__shot = async (name, { w = 1920, h = 1080, resH = 540, glitch = 0 } = {}) => {
    const oldRes = vhs.resH, pr = renderer.getPixelRatio();
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    vhs.resH = resH; vhs.setSize(w, h);
    player.applyCamera(0); camera.updateMatrixWorld(true);
    const fl = torchCfg.flicker; torchCfg.flicker = false; torchFlick = 0; updateTorch(1); torchCfg.flicker = fl;   // lampe dans l'axe, sans clignotement
    moon.position.copy(player.pos).addScaledVector(MOON_DIR, 60); moon.target.position.copy(player.pos);
    world.update(t, 0, camera.position);
    vhs.render(scene, camera, t, glitch);
    const data = renderer.domElement.toDataURL('image/png');
    renderer.setPixelRatio(pr); vhs.resH = oldRes; resize();
    const r = await fetch('/__capture', { method: 'POST', body: JSON.stringify({ name, data }) });
    return r.json();
  };
}

// ---------------------------------------------------------------- démarrage
const godCtx = {
  player, world, scene, camera, vhs, game: null, torch: torchCfg, close: () => setState('play'),
  // test du chat de proximité : votre voix rejouée depuis un point 5 m devant vous
  echo: async () => {
    if (!proximity) return 'pas de partie';
    if (proximity.echoOn) { proximity.testEcho({}); return 'écho coupé'; }
    await voice.start(); sound.start();
    if (!voice.stream) return 'pas de micro';
    const at = player.pos.clone().add(new THREE.Vector3(-Math.sin(player.yaw) * 5, 1.6, -Math.cos(player.yaw) * 5));
    proximity.testEcho({ stream: voice.stream, at, scene, player });
    return 'écho actif';
  },
};
const god = createGodMode(godCtx);
window.kanibal = { net, THREE, scene, camera, player, world, setState, input, keys, seed, renderer, god, game, sound, menus, profiles, settings, startGame, get state() { return state; } };
if (import.meta.env.DEV) window.kanibal.shot = window.__shot;   // captures HD (voir plus haut)
player.teleport(world.spawn.pos, world.spawn.yaw);
schedule();

if (params.has('net')) {
  state = 'hub'; hubMood(true);
  enterOnline();
} else if (params.has('start')) {
  const o = { role: params.get('role') === 'exo' ? 'exo' : 'cult', diff: params.get('diff') || 'normal', cultists: +(params.get('cultists') || 3), seedNum: seed };
  if (!ROLES[o.role]) o.role = 'cult';
  state = 'brief';
  menus.showBriefing(o, () => startGame(o));
} else {
  state = 'hub'; hubMood(true);
  menus.showHub(params.has('join') ? 'online' : 'play');   // ?join=CODE : lien d'invitation
}
