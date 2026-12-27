// Construit toute la carte en 3D à partir de la génération (layout.js).
import * as THREE from 'three';
import { CELL, T, OUT, FLOOR, WALL, DOOR, WIN, VOID, GROUND, FENCE, generate, locate, cellAt } from './layout.js';
import { makeMaterials } from './textures.js';
import { Builder, Placer } from './builder.js';
import { furnishRoom } from './furnish.js';
import { ITEMS, makeCorpse } from './furniture.js';
import { loadModel, loadInstanced, hasModel } from './models.js';
import { MODEL_FIT } from './modelfit.js';
import { makeRng } from './rng.js';
import { SEARCHABLE } from './rules.js';
import { JUMP } from './player.js';

const SIDES = [['px', 1, 0], ['nx', -1, 0], ['pz', 0, 1], ['nz', 0, -1]];
const SURFACE = {
  woodFloor: 'wood', parquet: 'wood', oldWood: 'wood', carpet: 'carpet',
  tileFloor: 'tile', tileCheck: 'tile', stoneFloor: 'stone', hay: 'hay',
};
const POOL = 10;   // lampes réellement allumées en même temps (les plus proches)

// Rectangles maximaux de cases ayant la même clé (non nulle)
function rects(W, D, keyAt) {
  const used = new Uint8Array(W * D), out = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    if (used[z * W + x]) continue;
    const k = keyAt(x, z);
    if (k == null) continue;
    let x1 = x;
    while (x1 + 1 < W && !used[z * W + x1 + 1] && keyAt(x1 + 1, z) === k) x1++;
    let z1 = z;
    grow: while (z1 + 1 < D) {
      for (let i = x; i <= x1; i++) if (used[(z1 + 1) * W + i] || keyAt(i, z1 + 1) !== k) break grow;
      z1++;
    }
    for (let j = z; j <= z1; j++) for (let i = x; i <= x1; i++) used[j * W + i] = 1;
    out.push({ x0: x, z0: z, x1, z1, key: k });
  }
  return out;
}

// Poutre entre deux points (rampes d'escalier...)
function beam(B, mat, a, b, t) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.BoxGeometry(t, t, len);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  B.geom(mat, g, m, len);
}

// Le cadavre évolue en 4 stades à mesure qu'on le nourrit (0 = pourri … 3 = sur le point de se relever).
// Placement dans la baignoire (repère : tête vers +x, baignoire 1,75 m). rot = [x, y, z] en ordre ZYX.
const CORPSE_STAGES = [
  // offset y : le corps baigne dans le sang (surface à +0.08), seuls le visage, les genoux et une main dépassent
  { file: 'cadavre', size: 1.5, rot: [0, Math.PI / 2, -0.2], offset: [0.05, -0.36, 0], breath: 0.012 },
  { file: 'cadavre_1', size: 1.5, rot: [0, -1.7, -0.2], offset: [0.05, -0.38, 0], breath: 0.02 },
  { file: 'cadavre_2', size: 1.52, rot: [0, -1.7, -0.2], offset: [0.05, -0.38, 0], breath: 0.03 },
  { file: 'reveil_b', size: 1.6, rot: [0, -Math.PI / 2, 0], offset: [0, -0.26, 0], breath: 0.045 },   // réveil : la goule allongée dans le sang
];

let world_materials = null;
export function buildWorld(scene, seed) {
  const layout = generate(seed);
  const { materials, scale } = makeMaterials();
  world_materials = materials;
  const B = new Builder(scale);
  const group = new THREE.Group();
  const rng = makeRng(seed ^ 0x5bd1e995);

  const world = {
    layout, seed, colliders: B.colliders, meatSpots: [], modelSpots: [], searchables: [], activities: [], rugs: [], gravel: [], stairsAreas: [],
    sources: [], ritual: null, dripPos: new THREE.Vector3(), pois: [],
  };
  world.materials = world_materials;

  // modèle Krea posé dans le monde (chargé en différé) ; alongZ : le plus long côté tourné vers z
  world.addProp = (file, { size, axis = 'max', alongZ = false, y = 0, yaw = 0, tilt = 0, tint = null }, x, z, onFail) => {
    const holder = { mesh: null };
    loadModel(file, { size, axis, texSize: 256, tint }).then((m) => {
      if (!m) { onFail?.(); return; }
      const d = m.userData.size;
      if (alongZ && d.x > d.z) m.children[0].rotation.y = Math.PI / 2;
      m.position.set(x, y, z); m.rotation.set(tilt, yaw, 0, 'YXZ'); m.userData.prop = file;
      group.add(m); holder.mesh = m;
    }).catch(() => onFail?.());
    return holder;
  };

  // ------------------------------------------------------------------ lampes
  world.flickerBoost = 0;
  // coupure de courant : une part des lampes s'éteint pour de bon (tirage reproductible)
  world.powerCut = (share, rnd = Math.random) => { for (const s of world.sources) if (!s.own && rnd() < share) s.cut = true; };
  world.addLight = (p, opts) => {
    const src = { pos: new THREE.Vector3(p.x, p.y, p.z), color: new THREE.Color(opts.color), power: opts.power, range: opts.range,
      flicker: opts.flicker || 0, off: 0, phase: Math.random() * 100, glow: [], k: 1, own: !!opts.own };   // own : flamme indépendante du courant (lampe à huile)
    world.sources.push(src);
    return src;
  };
  world.addGlow = (src, P, x, y, z, r, flame) => {
    const g = new THREE.SphereGeometry(r, 6, 4);
    if (flame) g.scale(1, 1.9, 1);
    g.translate(x, y, z).applyMatrix4(P.matrix);
    src.glow.push(g);
  };
  world.setRitual = (p, angle, room, b) => {
    world.ritual = { pos: new THREE.Vector3(p.x, p.y, p.z), angle, room: room.name, building: b.name };
  };

  // ------------------------------------------------------------------ bâtiments
  for (const b of layout.buildings) buildBuilding(B, b, world);

  // ------------------------------------------------------------------ ameublement
  for (const b of layout.buildings) {
    for (const room of b.rooms) furnishRoom(B, b, room, rng.fork(room.id + b.W * 31 + b.levels[room.level].index * 7), world);
  }

  // ------------------------------------------------------------------ extérieur
  buildOutdoor(B, layout, world, rng.fork(999));

  // ------------------------------------------------------------------ cages de purification (l'exorciste y enferme la secte)
  buildCages(B, layout, world, rng.fork(4242));
  buildMouths(B, layout, world, rng.fork(777));
  buildLowWalls(B, layout, world, rng.fork(888));
  buildHideouts(B, layout, world, rng.fork(1999));
  for (const s of world.searchables) {   // positions en Vector3 partout (cachettes : distanceTo, clone)
    if (!s.pos.isVector3) s.pos = new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z);
    if (s.inner && !s.inner.isVector3) s.inner = new THREE.Vector3(s.inner.x, s.inner.y, s.inner.z);
  }

  B.build(materials, group);
  scene.add(group);
  buildGlass(world, group);

  // ampoules et flammes : un maillage par lampe (pour qu'il s'éteigne avec elle)
  for (const s of world.sources) {
    if (!s.glow.length) continue;
    const mat = new THREE.MeshBasicMaterial({ color: s.color.clone().lerp(new THREE.Color(0xffffff), 0.45) });
    const geo = mergeGeometries(s.glow);
    s.mesh = new THREE.Mesh(geo, mat);
    s.baseColor = mat.color.clone();
    group.add(s.mesh);
  }

  // meubles remplacés par des modèles 3D : une instance par meuble, un appel de dessin par modèle
  {
    const byName = new Map();
    for (const sp of world.modelSpots) (byName.get(sp.name) || byName.set(sp.name, []).get(sp.name)).push(sp);
    for (const [name, spots] of byName) {
      const fit = MODEL_FIT[name] || {};
      // taille du modèle : celle du meuble, sauf si modelfit.js la précise (w / h / d)
      const it = { ...ITEMS[name], w: fit.w ?? ITEMS[name].w, h: fit.h ?? ITEMS[name].h, d: fit.d ?? ITEMS[name].d };
      // luminaires : le haut du modèle est accroché au plafond de la pièce
      const mats = spots.map((sp) => it.ceiling ? sp.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, sp.ceil - it.h, 0)) : sp.matrix);
      loadInstanced(name, it, fit, mats)
        .then((obj) => { if (!obj) return; group.add(obj); obj.userData.base = mats; (world.instanced ||= {})[name] = obj; })
        .catch((e) => console.warn('Modèle illisible :', name, e));
    }
  }

  // le cadavre du rituel
  let corpse = null;
  if (world.ritual) {
    corpse = makeCorpse(materials);
    corpse.position.copy(world.ritual.pos).add(new THREE.Vector3(0, 0.02, 0));
    corpse.rotation.y = world.ritual.angle;
    group.add(corpse);
    // modèles Krea : un par stade, tous chargés d'avance, un seul visible
    const stages = [];
    let stage = 0;
    const show = () => {
      const m = stages[stage] || stages.slice(0, stage).reverse().find(Boolean);
      corpse.children.forEach((c) => { if (!c.userData.stage) c.visible = !m; });
      stages.forEach((s) => s && (s.visible = s === m));
    };
    CORPSE_STAGES.forEach((cfg, i) => {
      loadModel(cfg.file, { size: cfg.size, axis: 'max', texSize: 256 }).then((m) => {
        if (!m) return;
        m.rotation.order = 'ZYX'; m.rotation.set(...cfg.rot);
        m.position.set(...cfg.offset);
        m.userData.stage = true; m.userData.breath = cfg.breath;
        corpse.add(m); stages[i] = m; show();
      }).catch((e) => console.warn('Modèle du cadavre illisible', cfg.file, e));
    });
    corpse.update = (t) => {
      const m = stages[stage];
      if (!m) return;
      m.scale.y = 1 + Math.sin(t * (0.7 + stage * 0.25)) * m.userData.breath;
      // agitation (tension) : le corps tressaille par à-coups
      const a = world.corpseAgitation || 0, cfg = CORPSE_STAGES[stage];
      const jerk = a > 0 ? Math.max(0, Math.sin(t * 0.9) * Math.sin(t * 2.3 + 1) - 0.55) * a : 0;
      m.rotation.x = cfg.rot[0] + jerk * 0.5 * Math.sin(t * 37);
      m.rotation.z = cfg.rot[2] + jerk * 0.3 * Math.sin(t * 23);
    };
    // stade 0..3, ou progression 0..1 de l'objectif (viande apportée / viande nécessaire)
    world.corpseStages = CORPSE_STAGES.length;
    world.setCorpseStage = (n) => { stage = Math.max(0, Math.min(CORPSE_STAGES.length - 1, n | 0)); show(); return stage; };
    world.setCorpseProgress = (p) => world.setCorpseStage(Math.floor(Math.max(0, Math.min(0.999, p)) * CORPSE_STAGES.length));
    world.getCorpseStage = () => stage;
    world.dripPos.copy(world.ritual.pos).add(new THREE.Vector3(Math.cos(world.ritual.angle) * -0.7, 0.35, -Math.sin(world.ritual.angle) * -0.7));
  }
  world.corpse = corpse;

  // ------------------------------------------------------------------ réserve de lampes
  const pool = [];
  for (let k = 0; k < POOL; k++) {
    const l = new THREE.PointLight(0xffffff, 0, 8, 2);
    l.castShadow = false;
    scene.add(l);
    pool.push(l);
  }
  let poolTimer = 0, active = [];

  world.update = (t, dt, cam) => {
    for (const s of world.sources) {
      const fl = s.own ? s.flicker : s.flicker + world.flickerBoost;   // la tension fait vaciller toutes les lampes
      if (fl > 0) {
        if (s.off > 0) s.off -= dt;
        else if (!s.own && Math.random() < fl * dt * 1.2) s.off = 0.03 + Math.random() * 0.3 * Math.min(1, fl);
      }
      const hum = 1 + Math.sin(t * 11 + s.phase) * 0.05 * fl + Math.sin(t * 29 + s.phase * 2) * 0.03;
      s.k = s.cut ? 0 : s.off > 0 ? 0.04 + Math.random() * 0.12 : hum;
      if (s.mesh) s.mesh.material.color.copy(s.baseColor).multiplyScalar(s.cut || s.off > 0 ? 0.15 : 1);
    }
    poolTimer -= dt;
    if (poolTimer <= 0) {
      poolTimer = 0.2;
      active = world.sources
        .map((s) => ({ s, d: s.pos.distanceToSquared(cam) }))
        .filter((e) => e.d < 45 * 45)
        .sort((a, b) => a.d - b.d).slice(0, POOL).map((e) => e.s);
    }
    pool.forEach((l, k) => {
      const s = active[k];
      if (!s) { l.intensity = 0; return; }
      l.position.copy(s.pos); l.color.copy(s.color); l.distance = s.range;
      l.intensity = s.power * s.k;
    });
    corpse?.update(t);
  };

  // ------------------------------------------------------------------ questions sur le monde
  world.locate = (p) => locate(layout, p);
  world.surfaceAt = (p) => {
    for (const r of world.rugs) if (p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1 && Math.abs(p.y - r.y) < 0.3) return 'carpet';
    for (const s of world.stairsAreas) if (p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && p.y > s.y0 - 0.2 && p.y < s.y1 + 0.2) return s.surface;
    const loc = world.locate(p);
    if (loc && loc.room) return SURFACE[loc.room.floor] || 'wood';
    if (loc) return 'wood';
    for (const g of world.gravel) if (p.x > g.x0 && p.x < g.x1 && p.z > g.z0 && p.z < g.z1) return 'gravel';
    return 'grass';
  };
  world.envAt = (p) => {
    const loc = world.locate(p);
    if (!loc) return 'outside';
    const k = loc.building.kind;
    if (k === 'crypt' || (k === 'manor' && loc.level.index === 0)) return 'cellar';
    if (k === 'barn') return 'barn';
    if (loc.room && ['hall', 'palier', 'chapelle', 'salon'].includes(loc.room.type)) return 'hall';
    return 'room';
  };
  world.roomAt = (p) => {
    const loc = world.locate(p);
    if (!loc) return { level: 'Dehors', room: '' };
    return { level: `${loc.building.name} — ${loc.level.name}`, room: loc.room?.name || '' };
  };

  // point de départ : dans la cour, face au manoir
  world.spawn = { pos: new THREE.Vector3(rng.range(-3, 3), 0, 9), yaw: 0 };
  world.group = group;
  world.materials = materials;
  return world;
}

function mergeGeometries(list) {
  let n = 0, ni = 0;
  for (const g of list) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(n * 3), idx = [];
  let off = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, off * 3);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(off + g.index.getX(i));
    off += g.attributes.position.count;
  }
  void ni;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}

// ====================================================================== BÂTIMENT
function buildBuilding(B, b, world) {
  const wx = (x) => b.ox + x * CELL, wz = (z) => b.oz + z * CELL;
  const facade = b.facade;
  const nLv = b.levels.length;

  b.levels.forEach((lv, L) => {
    const y = lv.y;
    const ceilY = L < nLv - 1 ? b.levels[L + 1].y - T : y + lv.h;
    const at = (x, z) => cellAt(b, L, x, z);
    const roomOf = (x, z) => { const id = lv.room[z * b.W + x]; return id >= 0 ? b.rooms[id] : null; };
    const underground = b.kind === 'manor' && L === 0;

    // ---------- faces verticales, fusionnées le long des murs
    const runs = new Map();
    const addFace = (dir, x, z, y0, y1, mat) => {
      if (!mat || y1 - y0 < 0.005) return;
      const horiz = dir === 'pz' || dir === 'nz';
      const line = horiz ? z : x, along = horiz ? x : z;
      const key = `${dir}|${line}|${mat}|${y0.toFixed(3)}|${y1.toFixed(3)}`;
      let r = runs.get(key);
      if (!r) { r = { dir, line, mat, y0, y1, horiz, list: [] }; runs.set(key, r); }
      r.list.push(along);
    };
    // face intérieure : plinthe, lambris, papier peint, corniche
    const interior = (dir, x, z, y0, y1, room, full) => {
      const wall = room?.wall || 'plasterWall';
      if (!full) { addFace(dir, x, z, y0, y1, wall); return; }
      addFace(dir, x, z, y0, Math.min(y1, y0 + 0.14), 'baseboard');
      let base = y0 + 0.14;
      if (room?.wainscot) {
        addFace(dir, x, z, base, y0 + 1.0, 'wainscot');
        addFace(dir, x, z, y0 + 1.0, y0 + 1.05, 'trim');
        base = y0 + 1.05;
        addFace(dir, x, z, base, y1 - 0.12, wall);
        addFace(dir, x, z, y1 - 0.12, y1, 'trim');
      } else addFace(dir, x, z, base, y1, wall);
    };
    const outward = (dir, x, z, y0, y1) => {
      if (underground) return;
      addFace(dir, x, z, y0, y1, facade);
    };

    for (let z = 0; z < b.D; z++) for (let x = 0; x < b.W; x++) {
      const c = at(x, z);
      if (c === OUT) continue;
      const pieces = c === WALL ? [[y, ceilY, true]]
        : c === WIN ? [[y, y + 0.9, true], [y + 2.3, ceilY, false]]
        : c === DOOR ? [[y + 2.2, ceilY, false]] : null;
      if (pieces) {
        for (const [dir, dx, dz] of SIDES) {
          const n = at(x + dx, z + dz);
          if (n === WALL || n === c) continue;
          for (const [y0, y1, full] of pieces) {
            if (n === OUT) {
              outward(dir, x, z, y0, y1);
              if (L === 1 && b.kind === 'manor' || (nLv === 1 && L === 0)) { /* soubassement plus bas */ }
            } else if (n === FLOOR || n === VOID) interior(dir, x, z, y0, y1, roomOf(x + dx, z + dz), full);
            else addFace(dir, x, z, y0, y1, 'trim');   // tableau de porte / fenêtre
          }
        }
        // dessus de l'appui, dessous des linteaux
        if (c === WIN) {
          B.face('trim', [wx(x), y, wz(z)], [wx(x + 1), y + 0.9, wz(z + 1)], 'py');
          B.face('trim', [wx(x), y + 2.3, wz(z)], [wx(x + 1), ceilY, wz(z + 1)], 'ny');
          windowPane(B, b, L, x, z, y, world);
        }
        if (c === DOOR) B.face('trim', [wx(x), y + 2.2, wz(z)], [wx(x + 1), ceilY, wz(z + 1)], 'ny');
      }
    }
    // soubassement : du sol extérieur jusqu'au plancher, et bandeau entre les étages
    const lowest = b.levels.findIndex((l) => !(b.kind === 'manor' && l.index === 0));
    if (L === lowest && y > 0.02) {
      for (let z = 0; z < b.D; z++) for (let x = 0; x < b.W; x++) {
        if (at(x, z) === OUT) continue;
        for (const [dir, dx, dz] of SIDES) if (at(x + dx, z + dz) === OUT) addFace(dir, x, z, 0, y - T, 'stoneWall');
      }
    }
    for (const r of runs.values()) {
      r.list.sort((p, q) => p - q);
      let s = r.list[0], prev = s;
      const flush = (a, e) => {
        const min = r.horiz ? [wx(a), r.y0, wz(r.line)] : [wx(r.line), r.y0, wz(a)];
        const max = r.horiz ? [wx(e + 1), r.y1, wz(r.line + 1)] : [wx(r.line + 1), r.y1, wz(e + 1)];
        B.face(r.mat, min, max, r.dir);
      };
      for (let k = 1; k < r.list.length; k++) {
        if (r.list[k] === prev + 1) { prev = r.list[k]; continue; }
        flush(s, prev); s = prev = r.list[k];
      }
      flush(s, prev);
    }

    // ---------- sols et plafonds (un rectangle par pièce)
    const floorKey = (x, z) => {
      const c = at(x, z);
      if (c === FLOOR) return `r${lv.room[z * b.W + x]}`;
      if (c === DOOR) return 'door';
      return null;
    };
    for (const r of rects(b.W, b.D, floorKey)) {
      const room = r.key === 'door' ? null : b.rooms[+r.key.slice(1)];
      const min = [wx(r.x0), y - T, wz(r.z0)], max = [wx(r.x1 + 1), y, wz(r.z1 + 1)];
      B.face(room ? room.floor : 'trim', min, max, 'py');
    }
    const ceilKey = (x, z) => {
      const c = at(x, z);
      if (c !== FLOOR && c !== DOOR && c !== VOID) return null;
      if (L < nLv - 1 && cellAt(b, L + 1, x, z) === VOID) return null;
      const id = lv.room[z * b.W + x];
      return id >= 0 ? `r${id}` : 'door';
    };
    for (const r of rects(b.W, b.D, ceilKey)) {
      const room = r.key === 'door' ? null : b.rooms[+r.key.slice(1)];
      B.face(room ? room.ceil : 'plaster', [wx(r.x0), ceilY, wz(r.z0)], [wx(r.x1 + 1), ceilY + 0.01, wz(r.z1 + 1)], 'ny');
    }
    // bords des planchers (trémies, façades)
    for (let z = 0; z < b.D; z++) for (let x = 0; x < b.W; x++) {
      const c = at(x, z);
      if (c === OUT || c === VOID) continue;
      for (const [dir, dx, dz] of SIDES) {
        const n = at(x + dx, z + dz);
        if (n === VOID || (n === OUT && !underground)) B.face(n === OUT ? 'trim' : 'woodFloor', [wx(x), y - T, wz(z)], [wx(x + 1), y, wz(z + 1)], dir);
      }
    }
    // ---------- collisions
    for (const r of rects(b.W, b.D, (x, z) => (at(x, z) === WALL ? 1 : null))) {
      B.collider([wx(r.x0), y, wz(r.z0)], [wx(r.x1 + 1), ceilY, wz(r.z1 + 1)]);
    }
    // fenêtres (v0.8) : appui et linteau fixes ; l'ouverture est un obstacle à part, qui disparaît quand on brise la vitre
    for (const r of rects(b.W, b.D, (x, z) => (at(x, z) === WIN ? 1 : null))) {
      B.collider([wx(r.x0), y, wz(r.z0)], [wx(r.x1 + 1), y + 0.9, wz(r.z1 + 1)]);
      B.collider([wx(r.x0), y + 2.3, wz(r.z0)], [wx(r.x1 + 1), ceilY, wz(r.z1 + 1)]);
      B.collider([wx(r.x0), y + 0.9, wz(r.z0)], [wx(r.x1 + 1), y + 2.3, wz(r.z1 + 1)]);
      const box = B.colliders[B.colliders.length - 1];
      const panes = [];
      let normal = null;
      for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) { const gl = world.glassAt?.get(`${b.name}|${L}|${x}|${z}`); if (gl) { panes.push(gl); normal ||= gl.n; } }
      if (!normal || underground) continue;
      const center = new THREE.Vector3((box.min.x + box.max.x) / 2, y, (box.min.z + box.max.z) / 2);
      (world.windows ||= []).push({ box, panes, normal: new THREE.Vector3(normal[0], 0, normal[1]), pos: center, y, level: L, building: b.name, broken: false, width: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) });
    }
    for (const r of rects(b.W, b.D, (x, z) => (at(x, z) === DOOR ? 1 : null))) {
      B.collider([wx(r.x0), y + 2.2, wz(r.z0)], [wx(r.x1 + 1), ceilY, wz(r.z1 + 1)]);
      (world.doorways ||= []).push({ x0: wx(r.x0), z0: wz(r.z0), x1: wx(r.x1 + 1), z1: wz(r.z1 + 1), y, building: b.name, level: L });   // volets (pallets.js)
    }
    for (const r of rects(b.W, b.D, (x, z) => { const c = at(x, z); return c !== OUT && c !== VOID ? 1 : null; })) {
      B.collider([wx(r.x0), y - T, wz(r.z0)], [wx(r.x1 + 1), y, wz(r.z1 + 1)]);
    }
    if (L === nLv - 1) {
      for (const r of rects(b.W, b.D, (x, z) => (at(x, z) !== OUT ? 1 : null))) {
        B.collider([wx(r.x0), ceilY, wz(r.z0)], [wx(r.x1 + 1), ceilY + T, wz(r.z1 + 1)]);
        B.face('trim', [wx(r.x0), ceilY, wz(r.z0)], [wx(r.x1 + 1), ceilY + T, wz(r.z1 + 1)], 'py');
      }
      // bandeau de toiture
      for (let z = 0; z < b.D; z++) for (let x = 0; x < b.W; x++) {
        if (at(x, z) === OUT) continue;
        for (const [dir, dx, dz] of SIDES) if (at(x + dx, z + dz) === OUT) B.face('trim', [wx(x), ceilY, wz(z)], [wx(x + 1), ceilY + T, wz(z + 1)], dir);
      }
      buildRoof(B, b, ceilY + T);
    }
  });

  // ---------- escaliers
  for (const s of b.stairs) buildStair(B, b, s, world);

  // ---------- marches devant les portes extérieures
  const ground = b.levels.find((l) => !(b.kind === 'manor' && l.index === 0));
  for (const e of b.exits || []) {
    if (ground.y < 0.12) continue;
    const n = Math.ceil(ground.y / 0.2), rise = ground.y / n, depth = 0.34;
    const half = (e.w * CELL) / 2 + 0.3;
    for (let k = 0; k < n; k++) {
      const top = ground.y - k * rise, out0 = k * depth, out1 = (k + 1) * depth;
      let min, max;
      const cx = wx(e.x), cz = wz(e.z);
      if (e.side === 's') { min = [cx - half, 0, wz(b.D) + out0]; max = [cx + half, top, wz(b.D) + out1]; }
      if (e.side === 'n') { min = [cx - half, 0, wz(0) - out1]; max = [cx + half, top, wz(0) - out0]; }
      if (e.side === 'e') { min = [wx(b.W) + out0, 0, cz - half]; max = [wx(b.W) + out1, top, cz + half]; }
      if (e.side === 'w') { min = [wx(0) - out1, 0, cz - half]; max = [wx(0) - out0, top, cz + half]; }
      B.box(min, max, (d) => (d === 'ny' ? null : d === 'py' ? 'stoneFloor' : 'stoneWall'), { collide: true });
    }
    // lanterne au-dessus de la porte
    const lp = e.side === 's' ? [wx(e.x), wz(b.D) + 0.15] : e.side === 'n' ? [wx(e.x), wz(0) - 0.15] : e.side === 'e' ? [wx(b.W) + 0.15, wz(e.z)] : [wx(0) - 0.15, wz(e.z)];
    world.porches = world.porches || [];
    world.porches.push({ x: lp[0], y: ground.y + 2.6, z: lp[1], side: e.side });
  }
}

// Vitre, croisillons et rideaux d'une case de fenêtre (seulement côté extérieur)
function windowPane(B, b, L, x, z, y, world) {
  const at = (i, j) => cellAt(b, L, i, j);
  const wx = (i) => b.ox + i * CELL, wz = (j) => b.oz + j * CELL;
  let outDir = null;
  for (const [dir, dx, dz] of SIDES) if (at(x + dx, z + dz) === OUT) outDir = [dir, dx, dz];
  if (!outDir) return;
  const [, dx, dz] = outDir;
  const alongX = dz !== 0;
  const y0 = y + 0.9, y1 = y + 2.3;
  if (alongX) {
    const zc = dz > 0 ? wz(z + 1) - 0.08 : wz(z) + 0.08;
    addGlass(world, b, L, x, z, [wx(x), y0, zc], [wx(x + 1), y1, zc], 'pz', [0, dz]);
    B.box([wx(x), y0 + 0.66, zc - 0.03], [wx(x + 1), y0 + 0.7, zc + 0.03], 'furnDark');
    if (at(x - 1, z) !== WIN) B.box([wx(x), y0, zc - 0.04], [wx(x) + 0.06, y1, zc + 0.04], 'furnDark');
    if (at(x + 1, z) !== WIN) B.box([wx(x + 1) - 0.06, y0, zc - 0.04], [wx(x + 1), y1, zc + 0.04], 'furnDark');
    if (x % 2 === 0) B.box([wx(x) - 0.015, y0, zc - 0.025], [wx(x) + 0.015, y1, zc + 0.025], 'furnDark');
  } else {
    const xc = dx > 0 ? wx(x + 1) - 0.08 : wx(x) + 0.08;
    addGlass(world, b, L, x, z, [xc, y0, wz(z)], [xc, y1, wz(z + 1)], 'px', [dx, 0]);
    B.box([xc - 0.03, y0 + 0.66, wz(z)], [xc + 0.03, y0 + 0.7, wz(z + 1)], 'furnDark');
    if (at(x, z - 1) !== WIN) B.box([xc - 0.04, y0, wz(z)], [xc + 0.04, y1, wz(z) + 0.06], 'furnDark');
    if (at(x, z + 1) !== WIN) B.box([xc - 0.04, y0, wz(z + 1) - 0.06], [xc + 0.04, y1, wz(z + 1)], 'furnDark');
    if (z % 2 === 0) B.box([xc - 0.025, y0, wz(z) - 0.015], [xc + 0.025, y1, wz(z) + 0.015], 'furnDark');
  }
}

function buildStair(B, b, s, world) {
  const wx = (x) => b.ox + x * CELL, wz = (z) => b.oz + z * CELL;
  const y0 = b.levels[s.from].y, y1 = b.levels[s.to].y, N = s.steps, rise = (y1 - y0) / N;
  const x0 = wx(s.x0), x1 = wx(s.x0 + s.w), z0 = wz(s.z0), z1 = wz(s.z0 + s.len);
  const tread = (z1 - z0) / N, sign = s.dir === '+z' ? 1 : -1;
  const stone = s.from === 0;
  world.stairsAreas.push({ x0, x1, z0, z1, y0, y1, surface: stone ? 'stone' : 'wood' });
  for (let k = 0; k < N; k++) {
    const top = y0 + (k + 1) * rise;
    const lo = sign > 0 ? z0 + k * tread : z1 - (k + 1) * tread;
    const hi = lo + tread;
    const front = sign > 0 ? 'nz' : 'pz';
    B.box([x0, y0, lo], [x1, top, hi], (d) => (d === 'py' ? (stone ? 'stoneFloor' : 'woodFloor') : d === front ? (stone ? 'stoneWall' : 'furnDark') : d === 'ny' ? null : stone ? 'stoneWall' : 'wainscot'), { collide: true });
    // nez de marche
    if (!stone) B.box([x0, top - 0.03, sign > 0 ? lo - 0.025 : hi], [x1, top, sign > 0 ? lo : hi + 0.025], 'furnDark');
  }
  // rampes : côtés qui ne touchent pas un mur
  const L = s.from;
  const sideFree = (xc) => {
    let free = 0;
    for (let z = s.z0; z < s.z0 + s.len; z++) if (cellAt(b, L, xc, z) === FLOOR) free++;
    return free > s.len / 2;
  };
  for (const [xs, xc] of [[x0 + 0.06, s.x0 - 1], [x1 - 0.06, s.x0 + s.w]]) {
    if (!sideFree(xc)) continue;
    const zb = sign > 0 ? z0 : z1, zt = sign > 0 ? z1 : z0;
    beam(B, 'furnDark', new THREE.Vector3(xs, y0 + 0.95, zb), new THREE.Vector3(xs, y1 + 0.95, zt), 0.07);
    for (let k = 0; k < N; k++) {
      const zc = sign > 0 ? z0 + (k + 0.5) * tread : z1 - (k + 0.5) * tread, top = y0 + (k + 1) * rise;
      B.box([xs - 0.02, top, zc - 0.02], [xs + 0.02, top + 0.95 - (0.5 * rise), zc + 0.02], 'furnDark');
    }
    B.box([xs - 0.06, y0, zb - 0.06], [xs + 0.06, y0 + 1.15, zb + 0.06], 'furnDark');
    B.collider([xs - 0.05, y0, Math.min(zb, zt)], [xs + 0.05, y1 + 1, Math.max(zb, zt)]);
  }
  // balustrade autour de la trémie à l'étage d'arrivée
  const rail = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.16));
    B.box([Math.min(ax, bx) - 0.04, y1 + 0.92, Math.min(az, bz) - 0.04], [Math.max(ax, bx) + 0.04, y1 + 1.0, Math.max(az, bz) + 0.04], 'furnDark');
    B.box([Math.min(ax, bx) - 0.04, y1, Math.min(az, bz) - 0.04], [Math.max(ax, bx) + 0.04, y1 + 0.06, Math.max(az, bz) + 0.04], 'furnDark');
    for (let k = 0; k <= n; k++) {
      const px = ax + ((bx - ax) * k) / n, pz = az + ((bz - az) * k) / n;
      B.box([px - 0.018, y1 + 0.06, pz - 0.018], [px + 0.018, y1 + 0.92, pz + 0.018], 'furnDark');
    }
    B.collider([Math.min(ax, bx) - 0.05, y1, Math.min(az, bz) - 0.05], [Math.max(ax, bx) + 0.05, y1 + 1.0, Math.max(az, bz) + 0.05]);
  };
  const upFree = (xc, zc) => cellAt(b, s.to, xc, zc) === FLOOR;
  if (upFree(s.x0 - 1, s.z0 + 2)) rail(x0 - 0.05, z0, x0 - 0.05, z1);
  if (upFree(s.x0 + s.w, s.z0 + 2)) rail(x1 + 0.05, z0, x1 + 0.05, z1);
  const zEnd = sign > 0 ? z0 - 0.05 : z1 + 0.05;
  rail(x0 - 0.05, zEnd, x1 + 0.05, zEnd);
}

function buildRoof(B, b, top) {
  const x0 = b.ox - 0.45, x1 = b.ox + b.W * CELL + 0.45, z0 = b.oz - 0.45, z1 = b.oz + b.D * CELL + 0.45;
  const h = b.roof.height;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const roofMat = b.kind === 'barn' || b.kind === 'shed' ? 'oldWood' : 'roofSlate';
  if (b.roof.axis === 'x') {
    const zm = (z0 + z1) / 2, span = (z1 - z0) / 2, rl = Math.hypot(span, h) / 2;
    const lu = (x1 - x0) / 2;
    B.quad(roofMat, V(x0, top, z1), V(x1, top, z1), V(x1, top + h, zm), V(x0, top + h, zm), [0, 0, lu, 0, lu, rl, 0, rl]);
    B.quad(roofMat, V(x1, top, z0), V(x0, top, z0), V(x0, top + h, zm), V(x1, top + h, zm), [0, 0, lu, 0, lu, rl, 0, rl]);
    B.quad('oldWood', V(x1, top, z1), V(x0, top, z1), V(x0, top + h, zm), V(x1, top + h, zm), [0, 0, lu, 0, lu, rl, 0, rl]);
    B.quad('oldWood', V(x0, top, z0), V(x1, top, z0), V(x1, top + h, zm), V(x0, top + h, zm), [0, 0, lu, 0, lu, rl, 0, rl]);
    for (const xe of [x0 + 0.45, x1 - 0.45]) {
      const s = xe < 0 ? -1 : 1, x = xe;
      B.quad(b.facade, V(x, top, z0 + 0.45), V(x, top, z1 - 0.45), V(x, top + h * 0.97, zm), V(x, top + h * 0.97, zm), [0, 0, 4, 0, 2, 2, 2, 2]);
      B.quad(b.facade, V(x, top, z1 - 0.45), V(x, top, z0 + 0.45), V(x, top + h * 0.97, zm), V(x, top + h * 0.97, zm), [0, 0, 4, 0, 2, 2, 2, 2]);
      void s;
    }
    if (b.kind === 'manor') {
      for (const f of [0.18, 0.5, 0.82]) {
        const cx = x0 + (x1 - x0) * f;
        B.box([cx - 0.5, top, zm - 1.4], [cx + 0.5, top + h + 1.4, zm - 0.6], 'brick');
        B.box([cx - 0.6, top + h + 1.4, zm - 1.5], [cx + 0.6, top + h + 1.55, zm - 0.5], 'stoneWall');
      }
    }
  } else {
    const xm = (x0 + x1) / 2, span = (x1 - x0) / 2, rl = Math.hypot(span, h) / 2, lu = (z1 - z0) / 2;
    B.quad(roofMat, V(x1, top, z1), V(x1, top, z0), V(xm, top + h, z0), V(xm, top + h, z1), [0, 0, lu, 0, lu, rl, 0, rl]);
    B.quad(roofMat, V(x0, top, z0), V(x0, top, z1), V(xm, top + h, z1), V(xm, top + h, z0), [0, 0, lu, 0, lu, rl, 0, rl]);
    B.quad('oldWood', V(x1, top, z0), V(x1, top, z1), V(xm, top + h, z1), V(xm, top + h, z0), [0, 0, lu, 0, lu, rl, 0, rl]);
    B.quad('oldWood', V(x0, top, z1), V(x0, top, z0), V(xm, top + h, z0), V(xm, top + h, z1), [0, 0, lu, 0, lu, rl, 0, rl]);
    for (const ze of [z0 + 0.45, z1 - 0.45]) {
      B.quad(b.facade, V(x0 + 0.45, top, ze), V(x1 - 0.45, top, ze), V(xm, top + h * 0.97, ze), V(xm, top + h * 0.97, ze), [0, 0, 4, 0, 2, 2, 2, 2]);
      B.quad(b.facade, V(x1 - 0.45, top, ze), V(x0 + 0.45, top, ze), V(xm, top + h * 0.97, ze), V(xm, top + h * 0.97, ze), [0, 0, 4, 0, 2, 2, 2, 2]);
    }
  }
}

// ====================================================================== EXTÉRIEUR
function buildOutdoor(B, layout, world, rng) {
  const G = GROUND / 2;
  const manor = layout.buildings[0];
  const mx0 = manor.ox, mx1 = manor.ox + manor.W * CELL, mz0 = manor.oz, mz1 = manor.oz + manor.D * CELL;
  const ground = (x0, z0, x1, z1) => {
    if (x1 <= x0 || z1 <= z0) return;
    B.face('grass', [x0, -0.2, z0], [x1, 0, z1], 'py');
    B.collider([x0, -0.4, z0], [x1, 0, z1]);
  };
  ground(-G, -G, G, mz0); ground(-G, mz1, G, G); ground(-G, mz0, mx0, mz1); ground(mx1, mz0, G, mz1);

  const blocked = [];   // zones où l'on ne plante pas d'arbres
  for (const b of layout.buildings) blocked.push({ x0: b.ox - 5, x1: b.ox + b.W * CELL + 5, z0: b.oz - 5, z1: b.oz + b.D * CELL + 5 });
  const gravel = (x0, z0, x1, z1) => {
    B.face('gravel', [x0, 0, z0], [x1, 0.012, z1], 'py');
    world.gravel.push({ x0, x1, z0, z1 });
    blocked.push({ x0: x0 - 2, x1: x1 + 2, z0: z0 - 2, z1: z1 + 2 });
  };
  const yard = { x0: -15, x1: 15, z0: mz1, z1: mz1 + 24 };
  gravel(yard.x0, yard.z0, yard.x1, yard.z1);
  gravel(-2.2, yard.z1, 2.2, FENCE);
  // allées vers chaque bâtiment
  for (const b of layout.buildings.slice(1)) {
    for (const e of (b.exits || []).slice(0, 1)) {
      const ex = b.ox + e.x * CELL, ez = b.oz + e.z * CELL;
      const tx = ex < 0 ? yard.x0 : yard.x1, tz = Math.max(yard.z0 + 2, Math.min(yard.z1 - 2, ez));
      if (e.side === 'e' || e.side === 'w') {
        gravel(Math.min(ex, tx), ez - 1.3, Math.max(ex, tx), ez + 1.3);
        if (Math.abs(ez - tz) > 1) gravel(tx - (ex < 0 ? 0 : 2.6), Math.min(ez, tz) - 1.3, tx + (ex < 0 ? 2.6 : 0), Math.max(ez, tz) + 1.3);
      } else {
        const zs = e.side === 'n' ? ez - 2 : ez + 2;
        gravel(ex - 1.3, Math.min(zs, yard.z1), ex + 1.3, Math.max(zs, yard.z1 - 1));
        gravel(Math.min(ex, 0), yard.z1 - 2.6, Math.max(ex, 0), yard.z1);
      }
    }
  }

  // ---------- clôture et portail
  const fenceLine = (ax, az, bx, bz, gapAt = null) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 2.5);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      if (gapAt && Math.hypot(x - gapAt[0], z - gapAt[1]) < 3) continue;
      B.box([x - 0.06, 0, z - 0.06], [x + 0.06, 1.9, z + 0.06], 'iron');
      B.box([x - 0.03, 1.9, z - 0.03], [x + 0.03, 2.05, z + 0.03], 'iron');
    }
    const horizontal = az === bz;
    for (const y of [0.3, 1.6]) {
      if (horizontal && gapAt) {
        B.box([Math.min(ax, bx), y, az - 0.03], [gapAt[0] - 3, y + 0.05, az + 0.03], 'iron');
        B.box([gapAt[0] + 3, y, az - 0.03], [Math.max(ax, bx), y + 0.05, az + 0.03], 'iron');
      } else B.box([Math.min(ax, bx) - 0.03, y, Math.min(az, bz) - 0.03], [Math.max(ax, bx) + 0.03, y + 0.05, Math.max(az, bz) + 0.03], 'iron');
    }
    for (let k = 0; k < len / 0.25; k++) {
      const x = ax + ((bx - ax) * k * 0.25) / len, z = az + ((bz - az) * k * 0.25) / len;
      if (gapAt && Math.hypot(x - gapAt[0], z - gapAt[1]) < 3) continue;
      B.box([x - 0.012, 0.3, z - 0.012], [x + 0.012, 1.75, z + 0.012], 'iron');
    }
  };
  const F = FENCE;
  fenceLine(-F, -F, F, -F); fenceLine(-F, F, F, F, [0, F]); fenceLine(-F, -F, -F, F); fenceLine(F, -F, F, F);
  for (const x of [-3, 3]) B.box([x - 0.45, 0, F - 0.45], [x + 0.45, 2.8, F + 0.45], 'stoneFacade', { collide: true });
  for (let k = 0; k < 20; k++) { const x = -2.5 + k * 0.25; B.box([x - 0.02, 0.1, F - 0.02], [x + 0.02, 2.4, F + 0.02], 'iron'); }
  B.box([-2.6, 2.3, F - 0.04], [2.6, 2.4, F + 0.04], 'iron'); B.box([-2.6, 0.4, F - 0.04], [2.6, 0.5, F + 0.04], 'iron');
  B.collider([-3, 0, F - 0.1], [3, 2.5, F + 0.1]);
  B.collider([-F - 0.2, -1, -F - 0.2], [F + 0.2, 4, -F]);
  B.collider([-F - 0.2, -1, F], [F + 0.2, 4, F + 0.2]);
  B.collider([-F - 0.2, -1, -F], [-F, 4, F]);
  B.collider([F, -1, -F], [F + 0.2, 4, F]);

  // ---------- lampadaires
  const post = (x, z, lit) => {
    B.box([x - 0.1, 0, z - 0.1], [x + 0.1, 0.25, z + 0.1], 'iron', { collide: true });
    B.box([x - 0.04, 0.25, z - 0.04], [x + 0.04, 3.0, z + 0.04], 'iron', { collide: true });
    B.box([x - 0.16, 3.0, z - 0.16], [x + 0.16, 3.04, z + 0.16], 'iron');
    B.box([x - 0.12, 3.45, z - 0.12], [x + 0.12, 3.5, z + 0.12], 'iron');
    B.face('glass', [x - 0.12, 3.04, z - 0.12], [x + 0.12, 3.45, z + 0.12], 'pz');
    B.face('glass', [x - 0.12, 3.04, z - 0.12], [x + 0.12, 3.45, z + 0.12], 'px');
    const P = new Placer(B, x, 0, z, 0);
    if (lit) {
      const src = world.addLight({ x, y: 3.25, z }, { color: 0xffa860, power: 600, range: 24, flicker: 0.25 });
      world.addGlow(src, P, 0, 3.22, 0, 0.05, true);
    } else P.sphere(0, 3.22, 0, 0.05, 'bulbOff', 6);
  };
  for (let z = yard.z1 + 8; z < F - 4; z += 18) post(rng.chance(0.5) ? -3.4 : 3.4, z, rng.chance(0.6));
  for (const [x, z] of [[yard.x0 + 0.5, yard.z0 + 3], [yard.x1 - 0.5, yard.z0 + 3], [yard.x0 + 0.5, yard.z1 - 1], [yard.x1 - 0.5, yard.z1 - 1]]) post(x, z, rng.chance(0.7));
  for (const p of world.porches || []) {
    const P = new Placer(B, p.x, p.y, p.z, { s: 0, n: 2, e: 1, w: 3 }[p.side] ?? 0);
    P.box(-0.03, -0.05, -0.15, 0.03, 0.05, 0.02, 'iron');
    if (rng.chance(0.5)) { const src = world.addLight({ x: p.x, y: p.y - 0.2, z: p.z }, { color: 0xffa860, power: 160, range: 14, flicker: 0.3 }); world.addGlow(src, P, 0, -0.2, 0.05, 0.05, true); }
    else P.sphere(0, -0.2, 0.05, 0.05, 'bulbOff', 6);
  }

  // ---------- puits au milieu de la cour
  {
    const x = rng.range(-6, 6), z = yard.z0 + rng.range(10, 16);
    const P = new Placer(B, x, 0, z, 0);
    P.cyl(0, 0, 0, 0.85, 0.8, 'stoneWall', 12);
    P.geom('black', new THREE.CircleGeometry(0.68, 12).rotateX(-Math.PI / 2).translate(0, 0.81, 0));
    for (const s of [-1, 1]) P.box(s * 0.75 - 0.06, 0.8, -0.06, s * 0.75 + 0.06, 2.4, 0.06, 'oldWood');
    P.geom('roofSlate', new THREE.ConeGeometry(1.2, 0.8, 4).rotateY(Math.PI / 4).translate(0, 2.75, 0));
    P.cyl(0, 1.7, 0, 0.012, 0.6, 'iron', 4);
    P.box(-0.75, 1.95, -0.04, 0.75, 2.03, 0.04, 'oldWood');
    P.cyl(0, 1.45, 0, 0.12, 0.22, 'oldWood', 8, 0.14);
    B.collider([x - 0.85, 0, z - 0.85], [x + 0.85, 1.0, z + 0.85]);
    blocked.push({ x0: x - 3, x1: x + 3, z0: z - 3, z1: z + 3 });
    world.meatSpots.push({ x, y: 0.8, z: z + 0.9, room: 'Puits', building: 'Cour' });
  }

  // ---------- cimetière : enceinte autour du mausolée, entrée devant, allée jusqu'à la porte
  {
    const crypt = layout.buildings.find((b) => b.kind === 'crypt');
    const cx = crypt.ox + (crypt.W * CELL) / 2;
    const zb = crypt.oz - 1.5, zf = crypt.oz + crypt.D * CELL + 13;
    const x0 = cx - 10, x1 = cx + 10;
    blocked.push({ x0: x0 - 2, x1: x1 + 2, z0: zb - 2, z1: zf + 4 });
    B.face('dirt', [x0, 0, zb], [x1, 0.01, zf], 'py');
    gravel(cx - 1, crypt.oz + crypt.D * CELL + 1.2, cx + 1, zf + 3);
    const low = (ax, az, bx, bz) => {
      B.box([Math.min(ax, bx) - 0.15, 0, Math.min(az, bz) - 0.15], [Math.max(ax, bx) + 0.15, 0.5, Math.max(az, bz) + 0.15], 'stoneWall', { collide: true });
      const len = Math.hypot(bx - ax, bz - az);
      for (let k = 0; k <= len / 0.3; k++) {
        const x = ax + ((bx - ax) * k * 0.3) / len, z = az + ((bz - az) * k * 0.3) / len;
        B.box([x - 0.015, 0.5, z - 0.015], [x + 0.015, 1.4, z + 0.015], 'iron');
      }
      B.box([Math.min(ax, bx), 1.33, Math.min(az, bz) - 0.02], [Math.max(ax, bx), 1.38, Math.max(az, bz) + 0.02], 'iron');
      B.collider([Math.min(ax, bx) - 0.15, 0, Math.min(az, bz) - 0.15], [Math.max(ax, bx) + 0.15, 1.4, Math.max(az, bz) + 0.15]);
    };
    low(x0, zb, x1, zb); low(x0, zb, x0, zf); low(x1, zb, x1, zf);
    low(x0, zf, cx - 1.6, zf); low(cx + 1.6, zf, x1, zf);
    for (const x of [cx - 1.6, cx + 1.6]) B.box([x - 0.25, 0, zf - 0.25], [x + 0.25, 1.9, zf + 0.25], 'stoneFacade', { collide: true });
    const cHalf = (crypt.W * CELL) / 2 + 1.2, cFront = crypt.oz + crypt.D * CELL + 2.5;
    const grave = (x, z) => {
      const P = new Placer(B, x, 0, z, 2, rng.range(-0.12, 0.12));
      const kind = rng.int(0, 2);
      if (kind === 0) {
        P.box(-0.3, 0, -0.08, 0.3, 0.75, 0.08, 'stoneWall');
        P.geom('stoneWall', new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0.75, 0));
      } else if (kind === 1) {
        P.box(-0.05, 0, -0.05, 0.05, 1.1, 0.05, 'iron'); P.box(-0.25, 0.75, -0.05, 0.25, 0.85, 0.05, 'iron');
      } else {
        P.box(-0.35, 0, -0.1, 0.35, 0.9, 0.1, 'stoneFacade'); P.box(-0.06, 0.9, -0.04, 0.06, 1.3, 0.04, 'stoneWall'); P.box(-0.2, 1.08, -0.04, 0.2, 1.16, 0.04, 'stoneWall');
      }
      P.box(-0.4, 0, -1.95, 0.4, rng.chance(0.25) ? 0.02 : 0.12, -0.15, rng.chance(0.2) ? 'blood' : 'dirt');
      B.collider([x - 0.36, 0, z - 0.12], [x + 0.36, 0.9, z + 0.12]);
      if (rng.chance(0.15)) world.meatSpots.push({ x, y: 0.12, z: z - 1.0, room: 'Cimetière', building: 'Dehors' });
      // tombes fraîches : terre retournée, une pelle plantée ; on peut creuser (mini-jeu du cimetière)
      if (fresh < 6 && rng.chance(0.18)) {
        fresh++;
        P.box(-0.45, 0, -1.95, 0.45, 0.32, -0.15, 'dirt');
        const sh = P.point(0.55, 0, -0.4); new Placer(B, sh.x, 0, sh.z, 0, 0.3).box(-0.02, 0, -0.02, 0.02, 1.0, 0.02, 'oldWood');
        const c = P.point(0, 0.4, -1.0);
        world.activities.push({ kind: 'grave', name: 'la tombe fraîche', pos: new THREE.Vector3(c.x, c.y, c.z) });
      }
    };
    let fresh = 0;
    for (let z = cFront + 2; z < zf - 1; z += 3) {
      for (let x = x0 + 1.4; x < x1 - 0.8; x += 2.2) {
        if (Math.abs(x - cx) < 1.9 || rng.chance(0.15)) continue;
        grave(x + rng.range(-0.25, 0.25), z);
      }
    }
    for (let z = zb + 2.5; z < cFront; z += 3) {
      for (let x = x0 + 1.4; x < x1 - 0.8; x += 2.2) {
        if (Math.abs(x - cx) < cHalf || rng.chance(0.2)) continue;
        grave(x, z);
      }
    }
    world.pois.push({ name: 'Cimetière', x: cx, y: 0, z: zf + 2, tx: cx, tz: zb });
  }

  // ---------- porcherie
  {
    const s = layout.outdoor.pigsty, x0 = s.x - 5, z0 = s.z - 4;
    blocked.push({ x0: x0 - 2, x1: x0 + 12, z0: z0 - 2, z1: z0 + 10 });
    B.face('dirt', [x0, 0, z0], [x0 + 10, 0.012, z0 + 8], 'py');
    B.face('blood', [x0 + 2, 0, z0 + 2], [x0 + 6, 0.016, z0 + 5], 'py');
    const wallLow = (min, max) => B.box(min, max, 'stoneWall', { collide: true });
    wallLow([x0, 0, z0], [x0 + 10, 1.0, z0 + 0.3]); wallLow([x0, 0, z0], [x0 + 0.3, 1.0, z0 + 8]);
    wallLow([x0 + 9.7, 0, z0], [x0 + 10, 1.0, z0 + 8]); wallLow([x0, 0, z0 + 7.7], [x0 + 4, 1.0, z0 + 8]); wallLow([x0 + 6, 0, z0 + 7.7], [x0 + 10, 1.0, z0 + 8]);
    wallLow([x0 + 5, 0, z0], [x0 + 5.3, 1.0, z0 + 4]);
    const T1 = new Placer(B, x0 + 2.5, 0, z0 + 1, 0); ITEMS.trough.build(T1, rng, { meat: (p) => world.meatSpots.push({ ...p, room: 'Porcherie', building: 'Dehors' }) });
    T1.colliderFromLocal(-1, 0, -0.3, 1, 0.55, 0.3);
    B.box([x0 + 5.5, 2.2, z0], [x0 + 10, 2.3, z0 + 3.5], 'oldWood');
    for (const [px, pz] of [[x0 + 5.6, z0 + 3.4], [x0 + 9.9, z0 + 3.4]]) B.box([px - 0.07, 0, pz - 0.07], [px + 0.07, 2.2, pz + 0.07], 'oldWood', { collide: true });
    world.meatSpots.push({ x: x0 + 7.5, y: 0, z: z0 + 2, room: 'Porcherie', building: 'Dehors' });
  }

  // ---------- objets épars : charrette, tas de bois, caisses
  const scatter = (name, x, z, rot) => {
    const it = ITEMS[name];
    const P = new Placer(B, x, 0, z, rot, rng.range(-0.3, 0.3));
    it.build(P, rng, { ceil: 3, meat: (p) => world.meatSpots.push({ ...p, room: 'Dehors', building: 'Dehors' }), light: () => null, bulb: () => {} });
    if (it.collide !== false) P.colliderFromLocal(-it.w / 2, 0, -it.d / 2, it.w / 2, it.h, it.d / 2);
    blocked.push({ x0: x - 2, x1: x + 2, z0: z - 2, z1: z + 2 });
  };
  for (const b of layout.buildings.slice(1)) {
    if (b.kind !== 'barn') continue;
    const e = b.exits[0];
    const ex = b.ox + e.x * CELL, ez = b.oz + e.z * CELL;
    const off = { w: [-4, 3], e: [4, 3], n: [3, -4], s: [3, 4] }[e.side];
    scatter('cart', ex + off[0], ez + off[1], rng.int(0, 3));
    scatter('hayBale', ex - off[1] * 0.8, ez + off[0] * 0.6, rng.int(0, 3));
    scatter('barrel', ex + off[0] * 0.5, ez - off[1], 0);
  }
  for (let k = 0; k < 8; k++) scatter(rng.pick(['crate', 'barrel', 'hayBale']), rng.range(-60, 60), rng.range(-70, 80), rng.int(0, 3));

  // ---------- arbres
  const isBlocked = (x, z) => blocked.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
  const tree = (x, z, dead) => {
    const P = new Placer(B, x, 0, z, 0, rng.range(0, 6.28));
    const h = rng.range(7, 13), r = rng.range(0.18, 0.32);
    P.cyl(0, 0, 0, r, h * (dead ? 0.85 : 0.45), 'bark', 6, r * 0.5);
    if (dead) {
      for (let k = 0; k < 5; k++) {
        const a = rng.range(0, 6.28), y = h * rng.range(0.35, 0.75), l = rng.range(1.2, 2.6);
        beam(B, 'bark', new THREE.Vector3(x, y, z), new THREE.Vector3(x + Math.cos(a) * l, y + l * 0.7, z + Math.sin(a) * l), 0.09);
      }
    } else {
      for (let k = 0; k < 4; k++) {
        const y = h * (0.25 + k * 0.17), rad = (1 - k * 0.22) * rng.range(1.8, 2.6);
        P.geom('leaves', new THREE.ConeGeometry(rad, h * 0.32, 7).translate(0, y + h * 0.16, 0));
      }
    }
    B.collider([x - r, 0, z - r], [x + r, 4, z + r]);
  };
  // ---------- la forêt : une bande dense entre le domaine et la clôture, avec des lieux à fouiller
  const INNER = 62;                                         // au-delà : la forêt
  const inForest = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > INNER;
  const octx = (label) => ({
    ceil: 2.6, cold: false, ritual: false, room: { name: label },
    meat: (p) => world.meatSpots.push({ ...p, room: label, building: 'Forêt' }),
    light: (p, o) => world.addLight(p, o), bulb: (P, x, y, z, r, flame) => { const s2 = world.sources[world.sources.length - 1]; if (s2) world.addGlow(s2, P, x, y, z, r, flame); },
    onTopItem: () => {},
  });
  const place = (name, x, z, rot, label, y = 0, yaw = 0, collide = true) => {
    const it = ITEMS[name];
    const P = new Placer(B, x, y, z, rot, yaw);
    it.build(P, rng, octx(label));
    if (collide && it.collide !== false) P.colliderFromLocal(-it.w / 2, 0, -it.d / 2, it.w / 2, it.h, it.d / 2);
    if (SEARCHABLE[name]) world.searchables.push({ name, pos: P.point(0, Math.min(it.h, 1.2) * 0.55, it.d / 2 + 0.05), room: label || 'Dehors' });
    return P;
  };
  const meat = (x, y, z, label) => world.meatSpots.push({ x, y, z, room: label, building: 'Forêt' });
  // épreuve d'un lieu (activities.js, réglages rules.js → MINIGAMES[game]) : la réussir rapporte `loot`, la rater révèle
  const trial = (game, p, o) => world.activities.push({ kind: 'qte', game, pos: new THREE.Vector3(p.x, p.y, p.z), ...o });

  // sentier de terre entre deux points
  const trail = (ax, az, bx, bz, w = 1.4) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(len / 6);
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n;
      const jx = k ? rng.range(-0.8, 0.8) : 0, jz = k ? rng.range(-0.8, 0.8) : 0;
      const x0 = ax + (bx - ax) * t0 + jx, z0 = az + (bz - az) * t0 + jz;
      const x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      const P = new Placer(B, (x0 + x1) / 2, 0, (z0 + z1) / 2, 0, Math.atan2(x1 - x0, z1 - z0));
      P.box(-w / 2, 0, -Math.hypot(x1 - x0, z1 - z0) / 2 - 0.4, w / 2, 0.014, Math.hypot(x1 - x0, z1 - z0) / 2 + 0.4, 'dirt');
      blocked.push({ x0: Math.min(x0, x1) - 1.2, x1: Math.max(x0, x1) + 1.2, z0: Math.min(z0, z1) - 1.2, z1: Math.max(z0, z1) + 1.2 });
    }
  };

  const bush = (x, z) => {
    const P = new Placer(B, x, 0, z, 0, rng.range(0, 6.28));
    const n = rng.int(2, 4);
    for (let k = 0; k < n; k++) P.sphere(rng.range(-0.4, 0.4), rng.range(0.2, 0.45), rng.range(-0.4, 0.4), rng.range(0.35, 0.7), 'leaves', 6, rng.range(0.6, 0.9));
  };
  const rock = (x, z, big = rng.chance(0.3)) => {
    const r = big ? rng.range(0.6, 1.3) : rng.range(0.15, 0.45);
    const g = new THREE.DodecahedronGeometry(r, 0).scale(rng.range(0.8, 1.4), rng.range(0.5, 0.9), rng.range(0.8, 1.3)).rotateY(rng.range(0, 6));
    new Placer(B, x, 0, z, 0).geom('stoneWall', g.translate(0, r * 0.35, 0));
    if (big) B.collider([x - r * 0.9, 0, z - r * 0.9], [x + r * 0.9, r * 0.9, z + r * 0.9]);
  };
  const log = (x, z) => {
    const len = rng.range(2.5, 6), r = rng.range(0.15, 0.3);
    const P = new Placer(B, x, 0, z, 0, rng.range(0, 6.28));
    P.geom('bark', new THREE.CylinderGeometry(r, r * 1.1, len, 7).rotateX(Math.PI / 2).translate(0, r, 0));
    for (let k = 0; k < 3; k++) P.geom('bark', new THREE.CylinderGeometry(0.03, 0.05, rng.range(0.5, 1.1), 4).rotateZ(rng.range(-1, 1)).translate(rng.range(-0.2, 0.2), r + 0.3, rng.range(-len / 2, len / 2)));
    const c1 = P.point(0, 0, -len / 2), c2 = P.point(0, 0, len / 2);
    B.collider([Math.min(c1.x, c2.x) - r, 0, Math.min(c1.z, c2.z) - r], [Math.max(c1.x, c2.x) + r, r * 2, Math.max(c1.z, c2.z) + r]);
  };
  const stump = (x, z) => {
    const r = rng.range(0.2, 0.4);
    new Placer(B, x, 0, z, 0).cyl(0, 0, 0, r, rng.range(0.3, 0.6), 'bark', 7, r * 0.9);
    B.collider([x - r, 0, z - r], [x + r, 0.5, z + r]);
  };

  // ---- lieux de la forêt
  const POI = {
    cabane(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot);
      const W2 = 2.2, D2 = 1.8, H = 2.3, t = 0.12;
      const wallBox = (x0, z0, x1, z1, y1 = H) => { P.box(x0, 0, z0, x1, y1, z1, 'barnWood'); P.colliderFromLocal(x0, 0, z0, x1, y1, z1); };
      P.box(-W2, 0, -D2, W2, 0.1, D2, 'oldWood'); P.colliderFromLocal(-W2, 0, -D2, W2, 0.1, D2);
      wallBox(-W2, -D2, W2, -D2 + t); wallBox(-W2, -D2, -W2 + t, D2); wallBox(W2 - t, -D2, W2, D2);
      wallBox(-W2, D2 - t, -0.5, D2); wallBox(0.5, D2 - t, W2, D2);
      P.box(-0.5, 2.0, D2 - t, 0.5, H, D2, 'barnWood');
      for (const sz of [-1, 1]) {
        const g = new THREE.BoxGeometry(2 * W2 + 0.6, 0.08, D2 * 1.25 + 0.3);
        g.rotateX(sz * 0.55).translate(0, H + 0.55, sz * D2 * 0.55);
        P.geom('oldWood', g);
      }
      for (const sx of [-1, 1]) {
        const tri = new THREE.BufferGeometry();
        const v = sx > 0 ? [W2, H, -D2, W2, H + 1.1, 0, W2, H, D2] : [-W2, H, -D2, -W2, H, D2, -W2, H + 1.1, 0];
        tri.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
        tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0.5, 0.5, 1, 0], 2));
        tri.computeVertexNormals();
        P.geom('barnWood', tri);
      }
      const inner = (name, lx, lz, r2) => { const q = P.point(lx, 0.1, lz); place(name, q.x, q.z, (rot + r2) & 3, label, 0.1); };
      inner('cot', -1.2, -0.9, 0); inner('smallTable', 1.2, -1.0, 0); inner('chair', 1.2, -0.3, 2); inner('chest', 1.5, 1.2, 3);
      world.searchables[world.searchables.length - 1].loot = ['meat', 'meat', rng.pick(['trap', 'battery', 'lantern', 'hook'])];   // le garde-manger du chasseur
      const lp = P.point(1.2, 0.95, -1.0);
      if (rng.chance(0.6)) { const src = world.addLight({ x: lp.x, y: lp.y + 0.2, z: lp.z }, { color: 0xff9a40, power: 2.2, range: 7, flicker: 0.4 }); world.addGlow(src, new Placer(B, lp.x, lp.y, lp.z, 0), 0, 0.2, 0, 0.04, true); }
      const m = P.point(-1.2, 0.5, -0.9); meat(m.x, m.y, m.z, label);
      P.cyl(0, 0.02, 2.6, 0.24, 0.03, 'iron', 10); for (let k = 0; k < 10; k++) P.box(-0.22 + k * 0.045, 0.02, 2.58, -0.2 + k * 0.045, 0.1, 2.62, 'iron');
      trial('trap', P.point(0, 0.4, 2.6), { name: 'le piège du chasseur', label: 'Désamorcer le piège devant la cabane', title: 'DÉSAMORCER LE PIÈGE', loot: ['meatBig', 'trap'], okText: 'Le piège est désarmé : la viande qui servait d’appât est à vous.', failText: 'Le piège claque dans un bruit de fer.' });
    },
    feuDeCamp(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot);
      for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.28; rock(x + Math.cos(a) * 0.7, z + Math.sin(a) * 0.7, false); }
      P.geom('coal', new THREE.CylinderGeometry(0.55, 0.6, 0.08, 10).translate(0, 0.04, 0));
      for (let k = 0; k < 4; k++) P.geom('bark', new THREE.CylinderGeometry(0.05, 0.06, 0.8, 5).rotateZ(Math.PI / 2 - 0.3).rotateY(k * 1.5).translate(0, 0.18, 0));
      for (const [lx, lz, yw] of [[0, -2.2, 0], [2.1, 0.4, 1.4], [-2, 0.6, -1.3]]) {
        const q = P.point(lx, 0, lz), L = new Placer(B, q.x, 0, q.z, rot, yw);
        L.geom('bark', new THREE.CylinderGeometry(0.22, 0.24, 1.8, 7).rotateZ(Math.PI / 2).translate(0, 0.22, 0));
        L.colliderFromLocal(-0.9, 0, -0.25, 0.9, 0.45, 0.25);
      }
      {   // sac de couchage abandonné devant le feu : toujours de la viande dedans
        const sb = P.point(1.6, 0, -1.6), S = new Placer(B, sb.x, 0, sb.z, rot, 0.4);
        S.box(-0.4, 0, -1.0, 0.4, 0.18, 1.0, 'linen'); S.box(-0.35, 0.18, 0.55, 0.35, 0.28, 0.95, 'linen');
        world.searchables.push({ name: 'sleepingBag', pos: S.point(0, 0.25, 0), room: label, loot: ['meatBig', rng.pick(['adrenaline', 'battery', 'watch', 'lantern'])] });
      }
      const T2 = P.point(-1.5, 0, -3.2);
      const tent = new THREE.ConeGeometry(1.3, 1.6, 4, 1, true).rotateY(Math.PI / 4).scale(1, 1, 1.6).translate(0, 0.8, 0);
      new Placer(B, T2.x, 0, T2.z, rot, 0.3).geom('linen', tent);
      B.collider([T2.x - 1.0, 0, T2.z - 1.4], [T2.x + 1.0, 1.4, T2.z + 1.4]);
      if (rng.chance(0.5)) { const src = world.addLight({ x, y: 0.5, z }, { color: 0xff7a2a, power: 90, range: 12, flicker: 0.9 }); world.addGlow(src, P, 0, 0.25, 0, 0.12, true); }
      const m = P.point(1.0, 0.1, -1.4); meat(m.x, m.y, m.z, label);
      place('bucket', P.point(1.6, 0, -1.8).x, P.point(1.6, 0, -1.8).z, 0, label);
      trial('icebox', P.point(0.3, 0.5, 2.4), { name: 'la glacière', label: 'Forcer la glacière rouillée', title: 'LA GLACIÈRE EST ROUILLÉE', loot: ['meat', 'meat', rng.pick(['battery', 'adrenaline'])], okText: 'Le couvercle cède : de la viande sous la glace fondue.', failText: 'Le couvercle claque et résonne dans les bois.' });
      { const q = P.point(0.3, 0, 2.4); new Placer(B, q.x, 0, q.z, rot).box(-0.35, 0, -0.22, 0.35, 0.42, 0.22, 'rust'); B.collider([q.x - 0.35, 0, q.z - 0.35], [q.x + 0.35, 0.42, q.z + 0.35]); }
    },
    voiture(x, z, rot, label) {
      const tilt = rng.range(-0.4, 0.4);
      const P = new Placer(B, x, 0, z, rot, tilt);
      // modèle Krea (voiture rouillée) ; sans modèle, la voiture en blocs
      if (hasModel('voiture')) world.addProp('voiture', { size: 4.4, alongZ: true, yaw: P.angle, tint: 0x7a6a58 }, x, z);
      else { P.box(-0.85, 0.35, -2.1, 0.85, 0.95, 2.1, 'rust'); P.box(-0.8, 0.95, -0.9, 0.8, 1.45, 0.9, 'rust'); }
      P.colliderFromLocal(-0.9, 0, -2.15, 0.9, 1.5, 2.15);
      for (let k = 0; k < 4; k++) { const q = P.point(rng.range(-2, 2), 0, rng.range(2.5, 5)); rock(q.x, q.z, false); }
      const m = P.point(0, 0.95, -1.6); meat(m.x, m.y, m.z, label);
      // mini-jeu : le coffre est coincé, il faut le forcer (marteler E)
      const tr = P.point(0, 0.8, 2.4);
      world.activities.push({ kind: 'trunk', name: 'le coffre de la voiture', pos: new THREE.Vector3(tr.x, tr.y, tr.z), loot: ['jar', 'meatBig', rng.pick(['adrenaline', 'pendulum', 'watch', 'sack'])] });
    },
    cercle(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot);
      const n = rng.int(7, 9);
      const stones = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.28, h = rng.range(1.4, 2.4);
        const q = P.point(Math.cos(a) * 4, 0, Math.sin(a) * 4);
        stones.push(new THREE.Vector3(q.x, h + 0.15, q.z));
        const S = new Placer(B, q.x, 0, q.z, 0, a + rng.range(-0.2, 0.2));
        S.box(-0.35, 0, -0.22, 0.35, h, 0.22, 'stoneWall');
        B.collider([q.x - 0.38, 0, q.z - 0.38], [q.x + 0.38, h, q.z + 0.38]);
      }
      P.box(-0.9, 0, -0.5, 0.9, 0.75, 0.5, 'stoneWall'); P.colliderFromLocal(-0.9, 0, -0.5, 0.9, 0.75, 0.5);
      P.flatQuad(-0.6, -0.35, 0.6, 0.35, 0.755, 'blood', [0, 0, 1, 0, 1, 1, 0, 1]);
      P.flatQuad(-2.5, -2.5, 2.5, 2.5, 0.012, 'dirt', [0, 0, 2, 0, 2, 2, 0, 2]);
      const lit = rng.chance(0.7);
      for (const sx of [-0.75, 0.75]) {
        P.cyl(sx, 0.75, 0.35, 0.03, 0.2, 'wax', 5);
        if (lit) { const pt = P.point(sx, 1.0, 0.35); const src = world.addLight(pt, { color: 0xff8a3a, power: 1.5, range: 6, flicker: 0.5 }); world.addGlow(src, P, sx, 0.98, 0.35, 0.02, true); }
      }
      const m = P.point(0, 0.76, 0); meat(m.x, m.y, m.z, label);
      // mini-jeu : les pierres s'allument dans un ordre, il faut les toucher dans le même ordre
      const alt = P.point(0, 0.9, 0.6);
      world.activities.push({ kind: 'simon', name: "l'autel", pos: new THREE.Vector3(alt.x, alt.y, alt.z), stones, reward: ['meatBig', 'meatBig', 'eye'] });
    },
    mirador(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot, rng.range(-0.3, 0.3));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { P.box(sx * 0.9 - 0.07, 0, sz * 0.9 - 0.07, sx * 0.9 + 0.07, 3.4, sz * 0.9 + 0.07, 'oldWood'); const q = P.point(sx * 0.9, 0, sz * 0.9); B.collider([q.x - 0.08, 0, q.z - 0.08], [q.x + 0.08, 3.4, q.z + 0.08]); }
      P.box(-1.1, 2.4, -1.1, 1.1, 2.5, 1.1, 'oldWood');
      P.box(-1.1, 2.5, -1.1, 1.1, 3.0, -1.0, 'oldWood'); P.box(-1.1, 2.5, -1.1, -1.0, 3.0, 1.1, 'oldWood'); P.box(1.0, 2.5, -1.1, 1.1, 3.0, 1.1, 'oldWood');
      P.geom('oldWood', new THREE.ConeGeometry(1.6, 0.8, 4).rotateY(Math.PI / 4).translate(0, 3.8, 0));
      for (let k = 0; k < 9; k++) P.box(-0.3, 0.25 + k * 0.27, 1.1 + k * 0.1, 0.3, 0.29 + k * 0.27, 1.16 + k * 0.1, 'oldWood');
      for (const sx of [-0.32, 0.32]) P.geom('oldWood', new THREE.BoxGeometry(0.05, 2.7, 0.05).rotateX(-0.36).translate(sx, 1.35, 1.5));
      const m = P.point(0.6, 0, -1.6); meat(m.x, 0, m.z, label);
      // on peut grimper : plancher et garde-corps solides, viande et longue-vue en haut
      P.colliderFromLocal(-1.1, 2.4, -1.1, 1.1, 2.5, 1.1);
      P.colliderFromLocal(-1.1, 2.5, -1.1, 1.1, 3.0, -1.0); P.colliderFromLocal(-1.1, 2.5, -1.1, -1.0, 3.0, 1.1); P.colliderFromLocal(1.0, 2.5, -1.1, 1.1, 3.0, 1.1);
      const top = P.point(0.4, 2.5, -0.5); meat(top.x, top.y, top.z, label);
      const lad = P.point(0, 1.2, 1.7), lo = P.point(0, 0, 2.3), up = P.point(0, 2.5, 0.4), spy = P.point(-0.6, 3.0, -0.9);
      P.cyl(-0.6, 2.5, -0.9, 0.03, 0.45, 'iron', 5); P.geom('brass', new THREE.CylinderGeometry(0.035, 0.05, 0.45, 8).rotateX(Math.PI / 2).translate(-0.6, 3.0, -1.0));
      world.activities.push({ kind: 'climb', name: "l'échelle", pos: new THREE.Vector3(lad.x, lad.y, lad.z), top: new THREE.Vector3(up.x, up.y, up.z), bottom: new THREE.Vector3(lo.x, 0, lo.z) });
      world.activities.push({ kind: 'spyglass', name: 'la longue-vue', pos: new THREE.Vector3(spy.x, spy.y, spy.z) });
    },
    etang(x, z, rot, label) {
      const r = rng.range(9, 11);
      const cx = x, cz = z;   // centre de l'eau (le radeau bouge plus bas) ; la surface est animée par water.js
      new Placer(B, x, 0, z, 0).geom('dirt', new THREE.RingGeometry(r, r + 1.2, 18).rotateX(-Math.PI / 2).translate(0, 0.02, 0));
      for (let k = 0; k < 40; k++) {
        const a = rng.range(0, 6.28), d = r + rng.range(-0.4, 0.8);
        const P = new Placer(B, x + Math.cos(a) * d, 0, z + Math.sin(a) * d, 0, rng.range(0, 3));
        for (let j = 0; j < 4; j++) P.geom('leaves', new THREE.CylinderGeometry(0.008, 0.015, rng.range(0.7, 1.4), 3).rotateZ(rng.range(-0.25, 0.25)).translate(rng.range(-0.15, 0.15), 0.5, rng.range(-0.15, 0.15)));
      }
      // parcours de sauts : du ponton, une longue spirale de pieux autour du radeau (si on tombe, on patauge jusqu'à la rive ou jusqu'au rocher plat).
      // Distances calculées sur le saut en courant : il faut viser et prendre de l'élan, avec de la marge.
      // Pieux « mous » (sombres, mousse) qui s'enfoncent, pieux « pourris » (pâles) qui cassent : objets à part (activities.js).
      const ponton = new Placer(B, x + r * 0.92, 0, z, 1);
      ponton.box(-0.6, 0.05, -0.2, 0.6, 0.25, 2.2, 'oldWood'); ponton.colliderFromLocal(-0.6, 0, -0.2, 0.6, 0.25, 2.2);
      const start = ponton.point(0, 0.25, 1.9);
      const piles = [], dyn = [];
      let px = start.x, pz = start.z, ph = 0.25;
      let ang = Math.atan2(pz - z, px - x), rad = Math.hypot(px - x, pz - z) - 0.6;
      const reach = (dh) => 4.2 * (JUMP + Math.sqrt(Math.max(0, JUMP * JUMP - 40 * dh))) / 20 + 0.3;   // saut en courant (player.js)
      const steps = rng.int(13, 16);
      let checkpoint = null;
      for (let k = 0; k < steps; k++) {
        const nh = Math.min(1.6, Math.max(0.3, ph + rng.range(-0.3, 0.32)));
        const d = reach(nh - ph) * rng.range(0.52, 0.66);
        rad = Math.max(2.3, rad - (r - 2.3) / steps);           // la spirale se resserre vers le radeau
        ang += d / rad;
        const nx = x + Math.cos(ang) * rad, nz = z + Math.sin(ang) * rad;
        px = nx; pz = nz; ph = nh;
        const rr = k === 7 ? 0.7 : rng.range(0.32, 0.4);
        const type = k === 7 || k < 2 ? 'solid' : rng.next() < 0.22 ? 'sink' : rng.next() < 0.25 ? 'rot' : 'solid';
        if (k === 7) {   // un rocher plat à mi-chemin : on y reprend si on tombe ensuite
          new Placer(B, px, 0, pz, 0, rng.range(0, 3)).cyl(0, -0.3, 0, rr, ph + 0.3, 'stoneWall', 7, rr * 0.85);
          B.collider([px - rr * 0.8, -1, pz - rr * 0.8], [px + rr * 0.8, ph, pz + rr * 0.8]);
          checkpoint = new THREE.Vector3(px, ph, pz);
        } else if (type === 'solid') {
          new Placer(B, px, 0, pz, 0, rng.range(0, 3)).cyl(0, -0.3, 0, rr, ph + 0.3, 'oldWood', 7, rr * 0.95);
          B.collider([px - rr, -1, pz - rr], [px + rr, ph, pz + rr]);
        } else {
          B.collider([px - rr, -1, pz - rr], [px + rr, ph, pz + rr]);
          dyn.push({ type, x: px, z: pz, h: ph, r: rr, box: B.colliders[B.colliders.length - 1] });
        }
        piles.push({ x: px, z: pz, h: ph });
      }
      // dernier saut jusqu'au radeau : on le place à portée du dernier pieu
      const lastA = Math.atan2(pz - z, px - x);
      const raftDist = Math.max(0, Math.hypot(px - x, pz - z) - 1.0 - reach(0.3) * 0.6);
      const rx = x + Math.cos(lastA) * raftDist, rz = z + Math.sin(lastA) * raftDist;
      x = rx; z = rz;
      // le radeau au centre, plus haut, avec la caisse du noyé
      const raftH = Math.min(1.8, ph + 0.25);
      const R2 = new Placer(B, x, 0, z, 0, rng.range(0, 3));
      R2.box(-1.0, raftH - 0.15, -1.0, 1.0, raftH, 1.0, 'oldWood');
      for (const sx of [-0.8, 0.8]) for (const sz of [-0.8, 0.8]) R2.cyl(sx, -0.3, sz, 0.1, raftH + 0.2, 'oldWood', 5);
      B.collider([x - 1.0, -1, z - 1.0], [x + 1.0, raftH, z + 1.0]);
      place('chest', x, z, 0, label, raftH);
      world.searchables[world.searchables.length - 1].loot = ['meatBig', 'meatBig', 'jar', rng.pick(['eye', 'sack', 'adrenaline'])];
      world.activities.push({ kind: 'water', name: 'Étang noir', pos: new THREE.Vector3(cx, 0, cz), r, raft: new THREE.Vector3(x, raftH, z), respawn: new THREE.Vector3(start.x, 0.25, start.z), checkpoint, piles, dyn });
      const m = ponton.point(0, 0.25, 0.6); meat(m.x, m.y, m.z, label);
      return r;
    },
    pendus(x, z, rot, label) {
      for (let k = 0; k < rng.int(3, 5); k++) {
        const px = x + rng.range(-4, 4), pz = z + rng.range(-4, 4);
        tree(px, pz, true);
        const yaw = rng.range(-0.5, 0.5);
        const P = new Placer(B, px + 0.9, 0, pz, 0, yaw);
        P.cyl(0, 2.4, 0, 0.008, 1.6, 'linen', 3);
        P.box(-0.3, 1.8, -0.03, 0.3, 1.86, 0.03, 'oldWood');
        // le corps pendu : modèle Krea, ou un linceul en blocs s'il manque
        let holder = null;
        if (hasModel('pendu')) holder = world.addProp('pendu', { size: 1.95, axis: 'y', y: 0.55, yaw: yaw + rng.range(0, 6.28), tilt: rng.range(-0.06, 0.06) }, px + 0.9, pz);
        else { P.box(-0.18, 1.2, -0.1, 0.18, 2.0, 0.1, 'linen'); P.sphere(0, 2.15, 0, 0.14, 'linen', 6); }
        // mini-jeu : couper la corde ; un des linceuls est plein de viande
        world.activities.push({ kind: 'hanged', name: 'le pendu', pos: new THREE.Vector3(px + 0.9, 1.4, pz), holder });
      }
      const m = { x: x + rng.range(-2, 2), z: z + rng.range(-2, 2) };
      new Placer(B, m.x, 0, m.z, 0).box(-0.4, 0, -0.3, 0.4, 0.015, 0.3, 'blood');
      meat(m.x, 0.02, m.z, label);
    },
    charnier(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot);
      P.geom('dirt', new THREE.SphereGeometry(1.8, 8, 4, 0, 6.28, 0, Math.PI / 2).scale(1, 0.35, 1));
      for (let k = 0; k < 30; k++) P.geom('porcelain', new THREE.CylinderGeometry(0.025, 0.03, rng.range(0.25, 0.5), 4).rotateZ(Math.PI / 2).rotateY(rng.range(0, 6)).translate(rng.range(-1.6, 1.6), rng.range(0.05, 0.5), rng.range(-1.6, 1.6)));
      for (let k = 0; k < 3; k++) P.sphere(rng.range(-1, 1), 0.55, rng.range(-1, 1), 0.11, 'porcelain', 6, 1.1);
      place('bucket', P.point(2.2, 0, 0).x, P.point(2.2, 0, 0).z, 0, label);
      const sh = new Placer(B, P.point(-2.2, 0, 0.5).x, 0, P.point(-2.2, 0, 0.5).z, 0, 0.4);
      sh.box(-0.02, 0, -0.02, 0.02, 1.1, 0.02, 'oldWood'); sh.box(-0.12, 0, -0.02, 0.12, 0.28, 0.01, 'iron');
      P.colliderFromLocal(-1.4, 0, -1.4, 1.4, 0.5, 1.4);
      const m = P.point(0, 0.62, 0); meat(m.x, m.y, m.z, label);
      // mini-jeu : plonger les mains dans le charnier au bon moment (3 réussites)
      const c = P.point(0, 0.5, 1.5);
      world.activities.push({ kind: 'pit', name: 'le charnier', pos: new THREE.Vector3(c.x, c.y, c.z), loot: ['meatBig', 'meat', 'meat'] });
    },
    // chapelle en ruine : murs de pierre écroulés, autel, bancs renversés
    chapelleRuinee(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot);
      const W2 = 3.2, D2 = 4.6, t = 0.4;
      P.box(-W2, 0, -D2, W2, 0.06, D2, 'stoneFloor');
      const wall = (x0, z0, x1, z1) => {
        // un mur cassé : des tronçons de hauteurs différentes
        const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = horiz ? x1 - x0 : z1 - z0, n = Math.ceil(Math.abs(len) / 1.1);
        for (let k = 0; k < n; k++) {
          if (rng.chance(0.18)) continue;
          const a = (horiz ? x0 : z0) + (len * k) / n, b2 = (horiz ? x0 : z0) + (len * (k + 1)) / n, h = rng.range(0.5, 3.4);
          const box = horiz ? [Math.min(a, b2), 0, z0, Math.max(a, b2), h, z1] : [x0, 0, Math.min(a, b2), x1, h, Math.max(a, b2)];
          P.box(...box, 'stoneWall'); P.colliderFromLocal(...box);
        }
      };
      wall(-W2, -D2, W2, -D2 + t); wall(-W2, -D2, -W2 + t, D2); wall(W2 - t, -D2, W2, D2);
      wall(-W2, D2 - t, -0.9, D2); wall(0.9, D2 - t, W2, D2);
      for (let k = 0; k < 14; k++) rock(x + rng.range(-W2 - 2, W2 + 2), z + rng.range(-D2 - 2, D2 + 2), false);
      const al = P.point(0, 0, -D2 + 1.3); place('altar', al.x, al.z, rot, label);
      for (const s2 of [-1, 1]) { const c = P.point(s2 * 1.4, 0, -D2 + 1.1); place('candelabra', c.x, c.z, rot, label); }
      for (let k = 0; k < 3; k++) { const q = P.point(rng.chance(0.5) ? -1.4 : 1.4, 0, -0.8 + k * 1.5); place('pew', q.x, q.z, (rot + (rng.chance(0.3) ? 1 : 0)) & 3, label, 0, rng.range(-0.3, 0.3)); }
      const cf = P.point(2.1, 0, 2.6); place('coffin', cf.x, cf.z, (rot + 1) & 3, label);
      if (rng.chance(0.7)) { const src = world.addLight(P.point(0, 1.4, -D2 + 1.1), { color: 0xffa040, power: 30, range: 8, flicker: 0.6 }); void src; }
      const m = P.point(0, 1.1, -D2 + 1.3); meat(m.x, m.y, m.z, label);
      trial('prayer', P.point(0, 1.0, -D2 + 2.4), { name: "la prière de l'autel", label: "Réciter la prière à l'envers", title: "LA PRIÈRE À L'ENVERS", loot: ['meatBig', 'meat'], okText: "L'autel saigne : de la viande apparaît sur la pierre.", failText: 'La cloche de la chapelle sonne toute seule.' });
      return 6;
    },
    // roulotte abandonnée au bord d'un chemin
    roulotte(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot, rng.range(-0.15, 0.15));
      P.box(-1.1, 0.7, -2.4, 1.1, 2.6, 2.4, 'barnWood');
      P.geom('roofSlate', new THREE.CylinderGeometry(1.25, 1.25, 5.0, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.45, 1).translate(0, 2.6, 0));
      for (const [lx, lz] of [[-1.15, -1.6], [1.15, -1.6], [-1.15, 1.6], [1.15, 1.6]]) {
        P.geom('oldWood', new THREE.CylinderGeometry(0.55, 0.55, 0.08, 10).rotateZ(Math.PI / 2).translate(lx, 0.55, lz));
      }
      P.box(-0.4, 0.2, 2.4, 0.4, 0.26, 2.9, 'oldWood'); P.box(-0.4, 0.45, 2.4, 0.4, 0.5, 2.7, 'oldWood');
      P.box(-0.45, 0.75, 2.41, 0.45, 2.2, 2.45, 'furnDark');
      P.colliderFromLocal(-1.2, 0, -2.5, 1.2, 2.7, 2.5);
      for (const [lx, lz, name] of [[2.2, 0.5, 'crate'], [2.0, -1.2, 'barrel'], [-2.1, 1.6, 'chest']]) { const q = P.point(lx, 0, lz); place(name, q.x, q.z, rot, label); }
      new Placer(B, P.point(2.6, 0, 3).x, 0, P.point(2.6, 0, 3).z, 0).box(-0.5, 0, -0.4, 0.5, 0.015, 0.4, 'blood');
      const m = P.point(2.2, 0.62, 0.5); meat(m.x, m.y, m.z, label);
      trial('wagon', P.point(0, 1.2, 2.9), { name: 'le bonneteau de la roulotte', label: 'Jouer au bonneteau de la roulotte', title: 'LE BONNETEAU', loot: ['meatBig', rng.pick(['jar', 'watch', 'pendulum'])], okText: 'La porte s’ouvre : une odeur de viande faisandée.', failText: 'Mauvaise carte : la roulotte entière se met à hurler.' });
      return 5;
    },
    // autel sauvage : une dalle sur des rochers, des crânes, des bougies
    autelSauvage(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot);
      rock(x - 0.7, z, true); rock(x + 0.7, z, true);
      P.box(-1.2, 0.85, -0.6, 1.2, 1.0, 0.6, 'stoneWall'); P.colliderFromLocal(-1.2, 0, -0.6, 1.2, 1.0, 0.6);
      for (let k = 0; k < 5; k++) P.sphere(-0.9 + k * 0.45, 1.1, -0.35, 0.09, 'porcelain', 6, 1.2);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.28; P.cyl(Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4, 0.04, rng.range(0.15, 0.35), 'wax', 5); }
      P.box(-0.6, 1.0, -0.2, 0.6, 1.012, 0.4, 'blood');
      for (let k = 0; k < 6; k++) { const a = rng.range(0, 6.28), d = rng.range(3, 4.5); const q = P.point(Math.cos(a) * d, 0, Math.sin(a) * d); const st = new Placer(B, q.x, 0, q.z, 0, rng.range(0, 3)); st.box(-0.04, 0, -0.04, 0.04, 2.2, 0.04, 'oldWood'); st.sphere(0, 2.3, 0, 0.12, 'porcelain', 6, 1.2); }
      const src = world.addLight(P.point(0, 0.5, 0), { color: 0xff6a2a, power: 40, range: 9, flicker: 0.8 }); world.addGlow(src, P, 0, 0.3, 2.4, 0.05, true);
      const sk = P.point(1.8, 0, 1.4); place('sacks', sk.x, sk.z, rot, label);
      const m = P.point(0.2, 1.05, 0.1); meat(m.x, m.y, m.z, label);
      trial('candles', P.point(0, 1.0, 1.2), { name: 'les bougies de l’autel', label: 'Garder les flammes droites', title: 'NE LAISSEZ PAS LES FLAMMES VACILLER', loot: ['meatBig', 'eye'], okText: 'Les flammes se couchent vers vous : une offrande vous attend.', failText: 'Les bougies s’éteignent d’un coup dans un hurlement.' });
      return 5;
    },
    // cimetière des bêtes : petites croix de bois, monticules, une tombe ouverte
    tombesAnimaux(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        if (rng.chance(0.15)) continue;
        const lx = -3 + i * 2 + rng.range(-0.3, 0.3), lz = -2 + j * 2 + rng.range(-0.3, 0.3);
        P.geom('dirt', new THREE.SphereGeometry(0.5, 6, 3, 0, 6.28, 0, Math.PI / 2).scale(0.8, 0.35, 1.3).translate(lx, 0, lz));
        const c = new Placer(B, P.point(lx, 0, lz - 0.7).x, 0, P.point(lx, 0, lz - 0.7).z, rot, rng.range(-0.25, 0.25));
        c.box(-0.025, 0, -0.025, 0.025, 0.6, 0.025, 'oldWood'); c.box(-0.16, 0.38, -0.02, 0.16, 0.43, 0.02, 'oldWood');
      }
      const hole = P.point(3.6, 0, 2.6);
      new Placer(B, hole.x, 0, hole.z, rot).box(-0.5, 0, -0.8, 0.5, 0.012, 0.8, 'black');
      P.geom('dirt', new THREE.SphereGeometry(0.7, 6, 3, 0, 6.28, 0, Math.PI / 2).scale(1, 0.5, 1.2).translate(4.9, 0, 2.6));
      const sh = P.point(5.2, 0, 1.2), spade = new Placer(B, sh.x, 0, sh.z, 0, 0.6); spade.box(-0.02, 0, -0.02, 0.02, 1.1, 0.02, 'oldWood'); spade.box(-0.12, 0, -0.02, 0.12, 0.28, 0.01, 'iron');
      const ch = P.point(-4.6, 0, 2.2); place('chest', ch.x, ch.z, rot, label);
      meat(hole.x, 0.03, hole.z, label);
      trial('coffin', P.point(3.6, 0.3, 1.4), { name: 'le petit cercueil', label: 'Arracher le couvercle du petit cercueil', title: 'LE COUVERCLE EST CLOUÉ', loot: ['meat', 'meat', 'meat'], okText: 'Dans le cercueil : de la viande, beaucoup trop pour un chien.', failText: 'Les clous grincent et le couvercle retombe.' });
      return 6;
    },
    // scierie : tas de grumes, établi, chevalets
    scierie(x, z, rot, label) {
      const P = new Placer(B, x, 0, z, rot);
      for (let k = 0; k < 6; k++) P.geom('bark', new THREE.CylinderGeometry(0.28, 0.3, 4.2, 7).rotateZ(Math.PI / 2).translate(-0.5, 0.28 + Math.floor(k / 3) * 0.5, -3 + (k % 3) * 0.6 + (k >= 3 ? 0.3 : 0)));
      P.colliderFromLocal(-2.6, 0, -3.4, 1.6, 1.0, -1.4);
      const wb = P.point(1.8, 0, 1.0); place('workbench', wb.x, wb.z, rot, label);
      const tl = P.point(-1.6, 0, 1.6); place('barrel', tl.x, tl.z, rot, label);
      for (const lx of [-0.4, 0.8]) { const h = new Placer(B, P.point(lx, 0, 3).x, 0, P.point(lx, 0, 3).z, rot); h.box(-0.5, 0.6, -0.05, 0.5, 0.7, 0.05, 'oldWood'); for (const s2 of [-1, 1]) h.box(s2 * 0.4 - 0.03, 0, -0.2, s2 * 0.4 + 0.03, 0.65, 0.2, 'oldWood'); }
      P.geom('oldWood', new THREE.BoxGeometry(2.6, 0.06, 0.4).translate(0.2, 0.75, 3));
      for (let k = 0; k < 20; k++) P.box(rng.range(-3, 3) - 0.05, 0, rng.range(-1, 4) - 0.05, rng.range(-3, 3) + 0.05, 0.02, rng.range(-1, 4) + 0.05, 'furnLight');
      const cr = P.point(-2.4, 0, -0.4); place('crate', cr.x, cr.z, rot, label);
      const m = P.point(0.2, 0.8, 3); meat(m.x, m.y, m.z, label);
      trial('saw', P.point(0.2, 0.8, 2.3), { name: 'la scie', label: 'Scier la grume', title: 'SCIER LA GRUME', loot: ['meatBig', 'meat'], okText: 'La grume s’ouvre : quelqu’un y avait caché de la viande.', failText: 'La scie se coince et hurle dans le métal.' });
      return 5;
    },
  };
  const NAMES = {
    cabane: 'Cabane du chasseur', feuDeCamp: 'Campement abandonné', voiture: 'Voiture accidentée', cercle: 'Cercle de pierres',
    mirador: 'Mirador', etang: 'Étang noir', pendus: 'Les pendus', charnier: 'Charnier',
    chapelleRuinee: 'Chapelle en ruine', roulotte: 'Roulotte abandonnée', autelSauvage: 'Autel sauvage',
    tombesAnimaux: 'Cimetière des bêtes', scierie: 'Scierie',
  };
  const kinds = rng.shuffle(Object.keys(POI));   // tous les lieux, chacun avec son mini-jeu
  const spots = [];
  for (const kind of kinds) {
    for (let tries = 0; tries < 200; tries++) {
      const side = rng.int(0, 3), along = rng.range(-F + 10, F - 10), depth = rng.range(INNER + 8, F - 9);
      const [x, z] = [[along, -depth], [along, depth], [-depth, along], [depth, along]][side];
      if (Math.abs(x) < 10 && z > 0) continue;                       // pas sur l'allée du portail
      if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 26)) continue;
      const label = NAMES[kind];
      const rot = [0, 2, 3, 1][side];                                // l'entrée regarde vers le manoir
      const size = Math.max(7, (POI[kind](x, z, rot, label) || 0) + 2.5);
      blocked.push({ x0: x - size, x1: x + size, z0: z - size, z1: z + size });
      spots.push({ x, z });
      // sentier jusqu'à la lisière
      const ex = Math.max(-INNER + 4, Math.min(INNER - 4, x)), ez = Math.max(-INNER + 4, Math.min(INNER - 4, z));
      const dl = Math.hypot(ex - x, ez - z) || 1;
      world.pois.push({ name: label, x: x + ((ex - x) / dl) * 9, y: 0, z: z + ((ez - z) / dl) * 9, kind, tx: x, tz: z });
      trail(x, z, ex, ez);
      break;
    }
  }

  // arbres : forêt dense dans la bande, quelques arbres dans le domaine, et une lisière au-delà de la clôture
  for (let k = 0; k < 4200; k++) {
    const x = rng.range(-F + 1.5, F - 1.5), z = rng.range(-F + 1.5, F - 1.5);
    const m = Math.max(Math.abs(x), Math.abs(z));
    const p = m > INNER ? 0.42 : m > INNER - 14 ? 0.08 : 0.015;
    if (!rng.chance(p) || isBlocked(x, z)) continue;
    tree(x, z, rng.chance(m > INNER ? 0.22 : 0.4));
  }
  for (let k = 0; k < 3600; k++) {
    const x = rng.range(-F + 1, F - 1), z = rng.range(-F + 1, F - 1);
    if (!inForest(x, z) || isBlocked(x, z)) continue;
    const r = rng.next();
    if (r < 0.45) bush(x, z);
    else if (r < 0.65) rock(x, z);
    else if (r < 0.75) log(x, z);
    else if (r < 0.85) stump(x, z);
    else if (r < 0.9) meat(x, 0.05, z, 'Sous-bois');
  }
  // viande dehors : au pied des arbres, dans les fourrés, au bord des sentiers (le domaine n'est plus vide)
  for (let k = 0, n = 0; k < 6000 && n < 60; k++) {
    const x = rng.range(-F + 6, F - 6), z = rng.range(-F + 6, F - 6);
    if (isBlocked(x, z) || Math.hypot(x, z) < 12) continue;
    if (world.colliders.some((c) => x > c.min.x - 0.6 && x < c.max.x + 0.6 && z > c.min.z - 0.6 && z < c.max.z + 0.6 && c.max.y > 0.2)) continue;
    world.meatSpots.push({ x, y: 0.02, z, room: inForest(x, z) ? 'Forêt' : 'Domaine', building: 'Dehors', outdoor: true });
    n++;
  }
  for (let k = 0; k < 500; k++) {
    const a = rng.range(0, Math.PI * 2), d = F + rng.range(2, 14);
    const x = Math.max(-G + 2, Math.min(G - 2, Math.cos(a) * d * 1.42)), z = Math.max(-G + 2, Math.min(G - 2, Math.sin(a) * d * 1.42));
    if (Math.abs(x) < F + 1.5 && Math.abs(z) < F + 1.5) continue;
    tree(x, z, rng.chance(0.2));
  }
  // verger mort
  {
    const o = layout.outdoor.orchard;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const x = o.x - 6 + i * 4 + rng.range(-0.4, 0.4), z = o.z - 4 + j * 4 + rng.range(-0.4, 0.4);
      if (!isBlocked(x, z)) tree(x, z, true);
    }
  }
}

// Une cage de barreaux de 1,4 m de côté, posée dans une pièce libre. Fermée de partout : on y entre et on en sort
// par téléportation (capture, évasion, libération). world.cages : { pos, inside, outside, name }.
function buildCages(B, layout, world, rng) {
  // Cages de purification (EQUILIBRAGE.md §6) : comme les crochets de Dead by Daylight, il y en a partout,
  // pour qu'aucun endroit jouable ne soit trop loin d'une cage : manoir (3), crypte, chaque bâtiment, chaque lieu de la forêt, la cour.
  world.cages = [];
  const manor = layout.buildings[0];
  const H = 0.7;   // demi-côté
  const ponds = world.activities.filter((a) => a.kind === 'water');   // jamais de cage dans l'étang
  const free = (x, y, z) => !ponds.some((w) => Math.hypot(x - w.pos.x, z - w.pos.z) < w.r + 2) && !B.colliders.some((c) => c.max.x > x - H - 0.5 && c.min.x < x + H + 0.5 && c.max.z > z - H - 0.5 && c.min.z < z + H + 0.5 && c.max.y > y + 0.05 && c.min.y < y + 2.2);
  const far = (x, z) => world.cages.every((c) => Math.hypot(c.pos.x - x, c.pos.z - z) > 6);
  function placeCage(x, y, z, name, light = true) {
    const P = new Placer(B, x, y, z, 0);
    for (let i = 0; i <= 8; i++) {   // barreaux, cadre haut et bas
      const u = -H + (2 * H * i) / 8;
      for (const [bx, bz] of [[u, -H], [u, H], [-H, u], [H, u]]) P.cyl(bx, 0, bz, 0.018, 2.05, 'iron', 5);
    }
    P.box(-H - 0.03, 2.0, -H - 0.03, H + 0.03, 2.1, H + 0.03, 'iron');
    P.box(-H - 0.03, 0, -H - 0.03, H + 0.03, 0.06, H + 0.03, 'iron');
    P.box(-0.06, 0.95, H - 0.02, 0.06, 1.1, H + 0.05, 'brass');   // serrure
    // murs invisibles (on ne passe pas entre les barreaux)
    B.collider([x - H - 0.03, y, z - H - 0.03], [x + H + 0.03, y + 2.1, z - H + 0.03]);
    B.collider([x - H - 0.03, y, z + H - 0.03], [x + H + 0.03, y + 2.1, z + H + 0.03]);
    B.collider([x - H - 0.03, y, z - H], [x - H + 0.03, y + 2.1, z + H]);
    B.collider([x + H - 0.03, y, z - H], [x + H + 0.03, y + 2.1, z + H]);
    B.collider([x - H, y + 2.0, z - H], [x + H, y + 2.1, z + H]);
    world.cages.push({
      pos: new THREE.Vector3(x, y, z), inside: new THREE.Vector3(x, y + 0.07, z), outside: new THREE.Vector3(x, y, z + H + 0.75),
      lock: new THREE.Vector3(x, y + 1.0, z + H + 0.05), name,
    });
    if (light) world.addLight({ x, y: y + 2.4, z }, { color: 0x9ab0ff, power: 50, range: 6, flicker: 0.3 });
    else {   // dehors : une lanterne bleue posée sur la cage, on la repère de loin
      P.box(-0.08, 2.1, -0.08, 0.08, 2.32, 0.08, 'iron');
      world.addLight({ x, y: y + 2.25, z }, { color: 0x7a9aff, power: 18, range: 7, flicker: 0.5 });
    }
  }
  function inRooms(b, level, rooms) {
    const lv = b.levels[level];
    for (const r of rooms) {
      const cx0 = b.ox + (r.x0 + 1) * CELL, cx1 = b.ox + r.x1 * CELL, cz0 = b.oz + (r.z0 + 1) * CELL, cz1 = b.oz + r.z1 * CELL;
      if (!(cx1 - cx0 > 2 * H + 1.2 && cz1 - cz0 > 2 * H + 1.2)) continue;
      for (let k = 0; k < 40; k++) {
        const x = rng.range(cx0 + H + 0.4, cx1 - H - 0.4), z = rng.range(cz0 + H + 0.4, cz1 - H - 0.4);
        if (!free(x, lv.y, z)) continue;
        placeCage(x, lv.y, z, `${r.name} (${b.name === 'Manoir' ? lv.name.toLowerCase() : b.name})`);
        return true;
      }
    }
    return false;
  }
  const prefs = [
    { b: manor, level: 0, types: ['cachot', 'cellier', 'caveAVin', 'couloirCave'] },
    { b: manor, level: 1, types: ['chapelle', 'salon', 'salleAManger', 'bibliotheque', 'billard', 'trophees'] },
    { b: manor, level: 2, types: ['chambreMaitre', 'cabinet', 'chambre', 'palier'] },
    { b: layout.buildings.find((x) => x.kind === 'crypt'), level: 0, types: ['crypte'] },
  ];
  for (const pref of prefs) {
    if (!pref.b) continue;
    let rooms = pref.b.rooms.filter((r) => r.level === pref.level && pref.types.includes(r.type));
    rooms.sort((r1, r2) => pref.types.indexOf(r1.type) - pref.types.indexOf(r2.type));
    if (!rooms.length) rooms = pref.b.rooms.filter((r) => r.level === pref.level && (r.x1 - r.x0) > 14 && (r.z1 - r.z0) > 14);
    inRooms(pref.b, pref.level, rooms);
  }
  // les autres bâtiments : la plus grande pièce du rez-de-chaussée
  for (const b of layout.buildings.slice(1)) {
    if (b.kind === 'crypt') continue;
    const rooms = b.rooms.filter((r) => r.level === 0).sort((r1, r2) => (r2.x1 - r2.x0) * (r2.z1 - r2.z0) - (r1.x1 - r1.x0) * (r1.z1 - r1.z0));
    inRooms(b, 0, rooms);
  }
  // dehors : près de chaque lieu de la forêt (entre le lieu et son sentier), puis quelques-unes dans la cour et le parc
  const outdoor = (cx, cz, r0, r1, name) => {
    for (let k = 0; k < 60; k++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(r0, r1), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (locate(layout, new THREE.Vector3(x, 0.5, z))) continue;
      if (!free(x, 0, z) || !free(x, 0, z + H + 0.75) || !far(x, z)) continue;
      placeCage(x, 0, z, name, false);
      return true;
    }
    return false;
  };
  for (const p of world.pois || []) outdoor((p.tx + p.x) / 2, (p.tz + p.z) / 2, 1, 7, `près de : ${p.name}`);
  const mx = manor.ox + (manor.W * CELL) / 2, mz = manor.oz + (manor.D * CELL) / 2;
  for (const [dx, dz, n] of [[0, 1, 'la cour'], [-1, 0, 'le parc ouest'], [1, 0, 'le parc est'], [0, -1, 'le jardin']]) {
    const R0 = Math.max(manor.W, manor.D) * CELL / 2 + 8;
    outdoor(mx + dx * R0, mz + dz * R0, 0, 8, n);
  }
  // trous : aucun point du domaine à plus de ~35 m d'une cage
  for (let gx = -FENCE + 12; gx <= FENCE - 12; gx += 18) {
    for (let gz = -FENCE + 12; gz <= FENCE - 12; gz += 18) {
      if (world.cages.some((c) => Math.hypot(c.pos.x - gx, c.pos.z - gz) < 35)) continue;
      outdoor(gx, gz, 0, 8, 'la forêt');
    }
  }
}

// Bouches d'ombre (EQUILIBRAGE.md §1) : des vasques de pierre qui envoient la viande au cadavre.
// La baignoire reste un point de dépôt ; en plus, 3 bouches, dont MOUTHS.active ouvertes à la fois (elles changent).
function buildMouths(B, layout, world, rng) {
  world.mouths = [];
  const manor = layout.buildings[0];
  const tub = world.ritual?.pos;
  const H = 0.6;
  const free = (x, y, z) => !B.colliders.some((c) => c.max.x > x - H - 0.6 && c.min.x < x + H + 0.6 && c.max.z > z - H - 0.6 && c.min.z < z + H + 0.6 && c.max.y > y + 0.05 && c.min.y < y + 1.6);
  const tryRooms = (b, level, rooms) => {
    const lv = b.levels[level];
    for (const r of rooms) {
      if (world.ritual && r.name === world.ritual.room && b.name === world.ritual.building) continue;
      const cx0 = b.ox + (r.x0 + 1) * CELL, cx1 = b.ox + r.x1 * CELL, cz0 = b.oz + (r.z0 + 1) * CELL, cz1 = b.oz + r.z1 * CELL;
      if (cx1 - cx0 < 3.2 || cz1 - cz0 < 3.2) continue;
      for (let k = 0; k < 30; k++) {
        const x = rng.range(cx0 + 1.2, cx1 - 1.2), z = rng.range(cz0 + 1.2, cz1 - 1.2), y = lv.y;
        if (!free(x, y, z)) continue;
        if (tub && Math.hypot(tub.x - x, tub.z - z) + Math.abs(tub.y - y) * 6 < 16) continue;
        if (world.mouths.some((m) => m.pos.distanceTo(new THREE.Vector3(x, y, z)) < 16)) continue;
        const P = new Placer(B, x, y, z, 0);
        P.cyl(0, 0, 0, 0.42, 0.75, 'stoneWall', 10, 0.32);           // pied
        P.cyl(0, 0.75, 0, 0.55, 0.18, 'stoneWall', 12, 0.62);        // vasque
        P.cyl(0, 0.9, 0, 0.5, 0.02, 'blood', 12);                     // ce qu'il y a dedans
        B.collider([x - 0.5, y, z - 0.5], [x + 0.5, y + 0.95, z + 0.5]);
        world.mouths.push({ pos: new THREE.Vector3(x, y + 0.95, z), name: `${r.name} (${b.name === 'Manoir' ? lv.name.toLowerCase() : b.name})` });
        return true;
      }
    }
    return false;
  };
  const big = (b, level) => b.rooms.filter((r) => r.level === level).sort((r1, r2) => (r2.x1 - r2.x0) * (r2.z1 - r2.z0) - (r1.x1 - r1.x0) * (r1.z1 - r1.z0));
  for (let level = 0; level < manor.levels.length && world.mouths.length < 2; level++) tryRooms(manor, level, rng.shuffle(big(manor, level).slice(0, 6)));
  for (const b of rng.shuffle(layout.buildings.slice(1).filter((x) => x.kind !== 'crypt'))) { if (tryRooms(b, 0, big(b, 0))) break; }
  for (let level = 0; level < manor.levels.length && world.mouths.length < 3; level++) tryRooms(manor, level, big(manor, level));
}

// Murets (EQUILIBRAGE.md §4) : des murets bas dehors, près des cages et des lieux. La secte les saute (Espace),
// l'exorciste ne saute pas : il doit faire le tour. Comme les fenêtres de Dead by Daylight, ils font des boucles de poursuite.
function buildLowWalls(B, layout, world, rng) {
  world.lowWalls = [];
  const Hh = 0.45;
  const free = (x0, z0, x1, z1) => !B.colliders.some((c) => c.max.x > x0 - 1.2 && c.min.x < x1 + 1.2 && c.max.z > z0 - 1.2 && c.min.z < z1 + 1.2 && c.max.y > 0.05 && c.min.y < 2);
  const around = [...(world.cages || []).filter((c) => c.pos.y < 0.5).map((c) => c.pos), ...(world.pois || []).map((p) => new THREE.Vector3(p.x, 0, p.z))];
  for (const c of around) {
    for (let n = 0, tries = 0; n < 2 && tries < 30; tries++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(4, 9), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      const along = rng.chance(0.5), L = rng.range(2.6, 4);
      const x0 = along ? x - L / 2 : x - 0.2, x1 = along ? x + L / 2 : x + 0.2, z0 = along ? z - 0.2 : z - L / 2, z1 = along ? z + 0.2 : z + L / 2;
      if (locate(layout, new THREE.Vector3(x, 0.5, z))) continue;
      if (!free(x0, z0, x1, z1)) continue;
      B.box([x0, 0, z0], [x1, Hh, z1], 'stoneWall', { collide: true });
      world.lowWalls.push({ x0, z0, x1, z1 });
      n++;
    }
  }
}

// Cachettes dehors (v0.8) : buisson épais, tronc creux, meule de foin. La secte s'y cache ([T]) comme dans une armoire ;
// l'exorciste peut l'en arracher. Près des lieux, des cages extérieures et un peu partout dans le domaine.
function buildHideouts(B, layout, world, rng) {
  const free = (x, z, r) => !B.colliders.some((c) => c.max.x > x - r && c.min.x < x + r && c.max.z > z - r && c.min.z < z + r && c.max.y > 0.05 && c.min.y < 2)
    && !world.searchables.some((s) => Math.hypot(s.pos.x - x, s.pos.z - z) < 5);
  const spots = [];
  for (const p of world.pois || []) spots.push([p.x, p.z, 2, 5, 12]);
  for (const c of (world.cages || []).filter((c) => c.pos.y < 0.5)) spots.push([c.pos.x, c.pos.z, 1, 6, 14]);
  for (let k = 0; k < 14; k++) spots.push([rng.range(-FENCE + 10, FENCE - 10), rng.range(-FENCE + 10, FENCE - 10), 1, 0, 6]);
  const NAMES = { bush: 'Buisson', log: 'Tronc creux', hay: 'Meule de foin' };
  for (const [cx, cz, want, r0, r1] of spots) {
    for (let n = 0, tries = 0; n < want && tries < 25; tries++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(r0, r1), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (Math.abs(x) > FENCE - 3 || Math.abs(z) > FENCE - 3) continue;
      if (locate(layout, new THREE.Vector3(x, 0.5, z))) continue;
      if (!free(x, z, 1.6)) continue;
      const kind = rng.chance(0.55) ? 'bush' : rng.chance(0.6) ? 'log' : 'hay';
      const rot = rng.range(0, Math.PI * 2);
      const P = new Placer(B, x, 0, z, rot);
      if (kind === 'bush') {
        for (let i = 0; i < 6; i++) P.sphere(rng.range(-0.5, 0.5), rng.range(0.5, 1.0), rng.range(-0.5, 0.5), rng.range(0.55, 0.8), 'leaves', 7, 0.8);
        P.sphere(0, 0.9, 0, 0.75, 'leaves', 8, 1.1);
      } else if (kind === 'log') {
        P.box(-1.3, 0, -0.45, 1.3, 0.12, 0.45, 'bark', true);
        P.box(-1.3, 0.78, -0.45, 1.3, 0.9, 0.45, 'bark', true);
        P.box(-1.3, 0.12, -0.45, 1.3, 0.78, -0.33, 'bark', true);
        P.box(-1.3, 0.12, 0.33, 1.3, 0.78, 0.45, 'bark', true);
        P.box(1.3, 0, -0.45, 1.42, 0.9, 0.45, 'bark', true);
      } else {
        P.box(-0.9, 0, -0.8, 0.9, 1.1, 0.8, 'hay', true);
        P.box(-0.7, 1.1, -0.6, 0.7, 1.5, 0.6, 'hay', true);
      }
      // on entre par le côté « ouvert » (le bout du tronc, le flanc du buisson ou de la meule)
      const ox = kind === 'log' ? -1.3 : 0;
      const inner = P.point(ox + (kind === 'log' ? 0.5 : 0), 0, kind === 'hay' ? 0.55 : 0);
      const front = kind === 'log' ? P.point(-2.0, 0, 0) : P.point(0, 0, kind === 'hay' ? 1.35 : 1.25);
      world.searchables.push({ name: kind, hideOnly: true, pos: new THREE.Vector3(front.x, 1.0, front.z), inner: new THREE.Vector3(inner.x, 0, inner.z), room: NAMES[kind] });
      n++;
    }
  }
}

// Vitres (v0.8) : une instance par case de fenêtre, pour pouvoir les briser une à une.
function addGlass(world, b, L, x, z, min, max, dir, n) {
  world.glass ||= [];
  world.glassAt ||= new Map();
  const g = { min, max, dir, n, i: world.glass.length };
  world.glass.push(g);
  world.glassAt.set(`${b.name}|${L}|${x}|${z}`, g);
}
function buildGlass(world, group) {
  const list = world.glass || [];
  if (!list.length) return;
  const mat = new THREE.MeshBasicMaterial({ color: 0x0c1622, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const g of list) {
    const [x0, y0, z0] = g.min, [x1, y1, z1] = g.max;
    const pos = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (g.dir === 'pz') { q.identity(); g.scale = new THREE.Vector3(x1 - x0, y1 - y0, 1); }
    else { q.setFromAxisAngle(up, Math.PI / 2); g.scale = new THREE.Vector3(z1 - z0, y1 - y0, 1); }
    g.pos = pos; g.q = q.clone();
    mesh.setMatrixAt(g.i, m4.compose(pos, q, g.scale));
  }
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  world.glassMesh = mesh;
  // briser : la vitre disparaît (échelle nulle) et laisse des éclats sur le cadre
  world.breakGlass = (win) => {
    const at = win.pos.clone().setY(win.y + 1.5);
    for (const s of [1, -1]) world.motion?.burst(at, 'glass', 26, { dir: win.normal.clone().multiplyScalar(s * 0.7), spread: 0.4, floor: win.y });
    world.motion?.shake(at, 0.8);
    const zero = new THREE.Vector3(0, 0, 0);
    for (const g of win.panes) mesh.setMatrixAt(g.i, m4.compose(g.pos, g.q, zero));
    mesh.instanceMatrix.needsUpdate = true;
    const shardMat = new THREE.MeshBasicMaterial({ color: 0x2a3a48, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    for (const g of win.panes) {
      for (const [sy, flip] of [[-0.5, 1], [0.5, -1]]) {
        const w = g.scale.x, h = g.scale.y;
        const geo = new THREE.BufferGeometry();
        const a = -w / 2, c = w / 2, base = sy * h, tip = base + flip * h * (0.15 + Math.random() * 0.25);
        geo.setAttribute('position', new THREE.Float32BufferAttribute([a, base, 0, c, base, 0, (a + c) / 2 + (Math.random() - 0.5) * w * 0.6, tip, 0], 3));
        const shard = new THREE.Mesh(geo, shardMat);
        shard.position.copy(g.pos); shard.quaternion.copy(g.q);
        group.add(shard);
      }
    }
  };
}
