// Ameublement des pièces : chaque type de pièce a sa « recette », les positions sont tirées au sort.
import { CELL, FLOOR, WALL, WIN, DOOR, VOID, cellAt } from './layout.js';
import { Placer } from './builder.js';
import { ITEMS, rug, runner } from './furniture.js';
import { SEARCHABLE } from './rules.js';
import { hasModel } from './models.js';

// Constructeur « fantôme » : les meubles remplacés par un modèle 3D ne dessinent rien,
// mais leur recette tourne quand même (points de viande, tirages aléatoires identiques)
const GHOST = { box() {}, geom() {}, quad() {}, collider() {} };

const ROT = { n: 0, s: 2, w: 1, e: 3 };

export function furnishRoom(B, b, room, rng, world) {
  const L = room.level, lv = b.levels[L];
  const ceilY = (b.levels[L + 1]?.y ?? lv.y + lv.h + 0.2) - 0.2;
  const ceilH = ceilY - lv.y;
  const ix0 = room.x0 + 1, ix1 = room.x1 - 1, iz0 = room.z0 + 1, iz1 = room.z1 - 1;
  const RW = ix1 - ix0 + 1, RD = iz1 - iz0 + 1;
  const occ = new Uint8Array(RW * RD);
  const wallUsed = new Set();
  const wx = (x) => b.ox + x * CELL, wz = (z) => b.oz + z * CELL;

  const free = (x, z) => x >= ix0 && x <= ix1 && z >= iz0 && z <= iz1 && !occ[(z - iz0) * RW + (x - ix0)];
  const mark = (xa, za, xb, zb, m = 0) => {
    for (let z = za - m; z <= zb + m; z++) for (let x = xa - m; x <= xb + m; x++) {
      if (x >= ix0 && x <= ix1 && z >= iz0 && z <= iz1) occ[(z - iz0) * RW + (x - ix0)] = 1;
    }
  };
  const rectFree = (xa, za, xb, zb) => {
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) if (!free(x, z)) return false;
    return true;
  };

  // cases interdites : vides, escaliers, abords des portes
  for (let z = iz0; z <= iz1; z++) for (let x = ix0; x <= ix1; x++) {
    if (cellAt(b, L, x, z) !== FLOOR) mark(x, z, x, z);
  }
  for (const s of b.stairs) {
    const lo = s.dir === '-z' ? s.z0 + s.len : s.z0 - 6, hi = s.dir === '-z' ? s.z0 + s.len + 5 : s.z0 - 1;
    if (s.from === L) { mark(s.x0, s.z0, s.x0 + s.w - 1, s.z0 + s.len - 1, 1); mark(s.x0, lo, s.x0 + s.w - 1, hi); }
    if (s.to === L) {
      const a = s.dir === '-z' ? s.z0 - 6 : s.z0 + s.len, c = s.dir === '-z' ? s.z0 - 1 : s.z0 + s.len + 5;
      mark(s.x0 - 1, Math.min(a, c), s.x0 + s.w, Math.max(a, c));
    }
  }
  const isDoor = (x, z) => cellAt(b, L, x, z) === DOOR;
  for (let x = ix0 - 1; x <= ix1 + 1; x++) {
    if (isDoor(x, iz0 - 1)) mark(x - 2, iz0, x + 2, iz0 + 6);
    if (isDoor(x, iz1 + 1)) mark(x - 2, iz1 - 6, x + 2, iz1);
  }
  for (let z = iz0 - 1; z <= iz1 + 1; z++) {
    if (isDoor(ix0 - 1, z)) mark(ix0, z - 2, ix0 + 6, z + 2);
    if (isDoor(ix1 + 1, z)) mark(ix1 - 6, z - 2, ix1, z + 2);
  }

  // ------------------------------------------------------------ contexte des objets
  let currentLight = null;
  const ctx = {
    ceil: ceilH, room, cold: room.light === 'bulbCold', ritual: false,
    meat: (p) => world.meatSpots.push({ ...p, room: room.name, building: b.name }),
    light: (p, opts) => {
      currentLight = room.lit ? world.addLight(p, opts) : null;
      return currentLight;
    },
    bulb: (P, x, y, z, r, flame) => {
      if (currentLight) world.addGlow(currentLight, P, x, y, z, r, flame);
      else P.sphere(x, y, z, r, flame ? 'wax' : 'bulbOff', 6, flame ? 1.8 : 1);
    },
    ritualTub: (p, angle) => world.setRitual(p, angle, room, b),
  };

  const build = (name, P, extra = {}) => {
    const it = ITEMS[name];
    const local = { ...ctx, ...extra };
    // meubles à fouiller : point d'interaction devant le meuble, à hauteur de main
    if (SEARCHABLE[name]) world.searchables.push({ name, pos: P.point(0, Math.min(it.h, 1.2) * 0.55, it.d / 2 + 0.05), room: room.name, inner: P.point(0, 0, 0) });
    local.onTopItem = (sub, lx, ly) => {
      const pt = P.point(lx, ly, 0);
      build(sub, new Placer(B, pt.x, pt.y, pt.z, P.rot), { onTop: 0 });
    };
    if (hasModel(name) && !extra.noModel) {
      world.modelSpots.push({ name, matrix: P.matrix.clone(), ceil: local.ceil });
      it.build(new Placer(GHOST, P.x, P.y, P.z, P.rot, P.angle - P.rot * Math.PI / 2 || 1e-9), rng, local);
      return it;
    }
    it.build(P, rng, local);
    return it;
  };

  const collide = (it, P) => {
    if (it.collide === false || it.collide === 'none') return;
    const h = it.collide === 'low' ? Math.min(it.h, 1.0) : it.h;
    P.colliderFromLocal(-it.w / 2 + 0.03, 0, -it.d / 2 + 0.03, it.w / 2 - 0.03, h, it.d / 2 - 0.03);
  };

  // ------------------------------------------------------------ placement
  // Contre un mur. Renvoie le Placer, ou null si rien ne convient.
  const wall = (name, opts = {}) => {
    const it = ITEMS[name];
    const w = opts.w ?? it.w, d = opts.d ?? it.d;
    const wc = Math.ceil(w / CELL), dc = Math.ceil(d / CELL);
    for (let tries = 0; tries < (opts.tries || 40); tries++) {
      const side = opts.side || rng.pick(['n', 's', 'w', 'e']);
      let xa, za, xb, zb, wallCells;
      if (side === 'n' || side === 's') {
        if (RW < wc) continue;
        xa = rng.int(ix0, ix1 - wc + 1); xb = xa + wc - 1;
        za = side === 'n' ? iz0 : iz1 - dc + 1; zb = za + dc - 1;
        const zl = side === 'n' ? iz0 - 1 : iz1 + 1;
        wallCells = []; for (let x = xa; x <= xb; x++) wallCells.push([x, zl]);
      } else {
        if (RD < wc) continue;
        za = rng.int(iz0, iz1 - wc + 1); zb = za + wc - 1;
        xa = side === 'w' ? ix0 : ix1 - dc + 1; xb = xa + dc - 1;
        const xl = side === 'w' ? ix0 - 1 : ix1 + 1;
        wallCells = []; for (let z = za; z <= zb; z++) wallCells.push([xl, z]);
      }
      if (!rectFree(xa, za, xb, zb)) continue;
      const tall = (opts.tall ?? it.tall) || it.h > 0.85;
      let ok = true;
      for (const [x, z] of wallCells) {
        const c = cellAt(b, L, x, z);
        if (c === DOOR || (tall && c === WIN) || (c !== WALL && c !== WIN)) { ok = false; break; }
      }
      if (!ok) continue;
      mark(xa, za, xb, zb, opts.margin ?? 1);
      if (tall) for (const [x, z] of wallCells) wallUsed.add(`${x},${z}`);
      const P = new Placer(B, wx((xa + xb + 1) / 2), lv.y, wz((za + zb + 1) / 2), ROT[side]);
      P.side = side;
      if (!opts.group) { build(name, P, opts.ctx); collide(it, P); }
      return P;
    }
    return null;
  };

  // Au milieu de la pièce
  const center = (name, opts = {}) => {
    const it = ITEMS[name];
    const w = opts.w ?? it.w, d = opts.d ?? it.d, m = opts.margin ?? 4;
    for (let tries = 0; tries < (opts.tries || 40); tries++) {
      const rot = opts.rot ?? (RW >= RD ? rng.pick([0, 2]) : rng.pick([1, 3]));
      const along = rot % 2 === 0;
      const wc = Math.ceil((along ? w : d) / CELL), dc = Math.ceil((along ? d : w) / CELL);
      if (RW - 2 * m < wc || RD - 2 * m < dc) return null;
      const xa = opts.cx != null ? Math.round(opts.cx - wc / 2) : rng.int(ix0 + m, ix1 - m - wc + 1);
      const za = opts.cz != null ? Math.round(opts.cz - dc / 2) : rng.int(iz0 + m, iz1 - m - dc + 1);
      const xb = xa + wc - 1, zb = za + dc - 1;
      if (!rectFree(xa, za, xb, zb)) { if (opts.cx != null) return null; continue; }
      mark(xa, za, xb, zb, opts.pad ?? 1);
      const P = new Placer(B, wx((xa + xb + 1) / 2), lv.y, wz((za + zb + 1) / 2), rot, opts.yaw ? rng.range(-opts.yaw, opts.yaw) : 0);
      if (!opts.group) { build(name, P, opts.ctx); collide(it, P); }
      return P;
    }
    return null;
  };

  // Sur un mur, en hauteur (tableaux, appliques...)
  const deco = (name, opts = {}) => {
    const it = ITEMS[name];
    const wc = Math.ceil(it.w / CELL);
    for (let tries = 0; tries < 30; tries++) {
      const side = opts.side || rng.pick(['n', 's', 'w', 'e']);
      const horiz = side === 'n' || side === 's';
      const span = horiz ? RW : RD;
      if (span < wc + 2) continue;
      const a = opts.at != null ? Math.round(opts.at) : rng.int((horiz ? ix0 : iz0) + 1, (horiz ? ix1 : iz1) - wc);
      let ok = true;
      const cells = [];
      for (let k = a - 1; k < a + wc + 1; k++) {        // une case libre de chaque côté
        const [x, z] = horiz ? [k, side === 'n' ? iz0 - 1 : iz1 + 1] : [side === 'w' ? ix0 - 1 : ix1 + 1, k];
        const edge = k === a - 1 || k === a + wc;
        if (wallUsed.has(`${x},${z}`) || (!edge && cellAt(b, L, x, z) !== WALL)) { ok = false; break; }
        if (!edge) cells.push(`${x},${z}`);
      }
      if (!ok) { if (opts.at != null) return null; continue; }
      cells.forEach((c) => wallUsed.add(c));
      const mid = a + wc / 2;
      let x, z;
      if (side === 'n') { x = wx(mid); z = wz(iz0) + 0.05; }
      if (side === 's') { x = wx(mid); z = wz(iz1 + 1) - 0.05; }
      if (side === 'w') { x = wx(ix0) + 0.05; z = wz(mid); }
      if (side === 'e') { x = wx(ix1 + 1) - 0.05; z = wz(mid); }
      const P = new Placer(B, x, lv.y + (opts.y ?? it.y ?? 1.6), z, ROT[side]);
      build(name, P, opts.ctx);
      return P;
    }
    return null;
  };

  const many = (fn, name, a, c, opts) => { const n = rng.int(a, c); for (let k = 0; k < n; k++) fn(name, opts); };
  const cxRoom = (ix0 + ix1 + 1) / 2, czRoom = (iz0 + iz1 + 1) / 2;
  const long = Math.max(RW, RD) * CELL;

  const ceilOk = (x, z) => {
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      if (b.levels[L + 1] && cellAt(b, L + 1, x + dx, z + dz) === VOID) return false;
      if (cellAt(b, L, x + dx, z + dz) === VOID) return false;
    }
    for (const st of b.stairs) if (st.to === L + 1 && x >= st.x0 - 3 && x < st.x0 + st.w + 3 && z >= st.z0 - 3 && z < st.z0 + st.len + 3) return false;
    return x >= ix0 + 2 && x <= ix1 - 2 && z >= iz0 + 2 && z <= iz1 - 2;
  };
  const ceilSpot = (x, z) => {
    for (let r = 0; r < Math.max(RW, RD); r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      if (ceilOk(x + dx, z + dz)) return [x + dx, z + dz];
    }
    return null;
  };
  const ceilingFixture = (kind) => {
    const name = { chandelier: 'chandelier', pendant: 'pendant', bulb: 'bulb', bulbCold: 'bulb', lantern: 'lantern' }[kind];
    if (!name) return;
    const n = long > 11 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const t = n === 1 ? 0.5 : (k + 0.5) / n;
      let x = RW >= RD ? ix0 + RW * t : cxRoom, z = RW >= RD ? czRoom : iz0 + RD * t;
      // jamais au-dessus d'une trémie d'escalier (le plafond y est ouvert) : on cherche la case la plus proche qui convient
      const spot = ceilSpot(Math.floor(x), Math.floor(z));
      if (!spot) continue;
      if (spot[0] !== Math.floor(x) || spot[1] !== Math.floor(z)) { x = spot[0] + 0.5; z = spot[1] + 0.5; }
      const P = new Placer(B, wx(x), lv.y, wz(z), 0);
      const n0 = world.sources.length, i = world.modelSpots.filter((s) => s.name === name).length;
      build(name, P);
      // motion.js les fait se balancer (seulement les modèles : un par lampe)
      if (world.modelSpots.filter((s) => s.name === name).length > i) (world.swing ||= []).push({ name, i, x: P.x, z: P.z, top: P.y + ctx.ceil, src: world.sources.slice(n0) });
    }
  };

  const floorRug = (w, d, cx = cxRoom, cz = czRoom) => {
    const P = new Placer(B, wx(cx), lv.y, wz(cz), RW >= RD ? 0 : 1);
    rug(P, Math.min(w, RW * CELL - 1.2), Math.min(d, RD * CELL - 1.2), rng.int(0, 3));
    const hw = (RW >= RD ? w : d) / 2, hd = (RW >= RD ? d : w) / 2;
    world.rugs.push({ x0: wx(cx) - hw, x1: wx(cx) + hw, z0: wz(cz) - hd, z1: wz(cz) + hd, y: lv.y });
  };

  // Table entourée de chaises
  const tableSet = (tableName, chairName, nPerSide) => {
    const it = ITEMS[tableName];
    const P = center(tableName, { w: it.w + 1.1, d: it.d + 1.3, group: true, margin: 3 });
    if (!P) return null;
    build(tableName, P); collide(it, P);
    const chair = ITEMS[chairName];
    const sideZ = it.d / 2 + 0.32;
    for (let k = 0; k < nPerSide; k++) {
      const x = -it.w / 2 + (it.w * (k + 0.5)) / nPerSide;
      for (const s of [-1, 1]) {
        if (rng.chance(0.12)) continue;
        const pt = P.point(x, 0, s * sideZ);
        const C = new Placer(B, pt.x, pt.y, pt.z, (P.rot + (s > 0 ? 2 : 0)) & 3, rng.range(-0.25, 0.25));
        build(chairName, C); collide(chair, C);
      }
    }
    for (const s of [-1, 1]) {
      if (it.w < 2 || rng.chance(0.3)) continue;
      const pt = P.point(s * (it.w / 2 + 0.32), 0, 0);
      const C = new Placer(B, pt.x, pt.y, pt.z, (P.rot + (s > 0 ? 3 : 1)) & 3, rng.range(-0.2, 0.2));
      build(chairName, C); collide(chair, C);
    }
    return P;
  };

  const bedSet = (bedName = 'bed') => {
    const it = ITEMS[bedName];
    const P = wall(bedName, { w: it.w + 1.15, group: true, tall: false });
    if (!P) return null;
    build(bedName, P); collide(it, P);
    for (const s of [-1, 1]) {
      if (bedName !== 'bed' && rng.chance(0.5)) continue;
      const pt = P.point(s * (it.w / 2 + 0.3), 0, -it.d / 2 + 0.22);
      const N = new Placer(B, pt.x, pt.y, pt.z, P.rot);
      build('nightstand', N); collide(ITEMS.nightstand, N);
    }
    return P;
  };

  const sittingSet = (fabric) => {
    const P = center('coffeeTable', { w: 3.4, d: 3.0, group: true, margin: 3 });
    if (!P) return;
    rug(P, 3.0, 2.4, rng.int(0, 3));
    const c = P.point(0, 0, 0);
    world.rugs.push({ x0: c.x - 1.5, x1: c.x + 1.5, z0: c.z - 1.5, z1: c.z + 1.5, y: lv.y });
    build('coffeeTable', P); collide(ITEMS.coffeeTable, P);
    for (const s of [-1, 1]) {
      const pt = P.point(s * 1.25, 0, 0);
      const A = new Placer(B, pt.x, pt.y, pt.z, (P.rot + (s > 0 ? 3 : 1)) & 3, rng.range(-0.3, 0.3));
      build('armchair', A, { fabric }); collide(ITEMS.armchair, A);
    }
    const pt = P.point(0, 0, -1.15);
    const S = new Placer(B, pt.x, pt.y, pt.z, P.rot);
    build('sofa', S, { fabric }); collide(ITEMS.sofa, S);
  };

  const paintings = (a, c) => many(deco, 'painting', a, c);

  // ------------------------------------------------------------ recettes
  const R = {
    hall() {
      floorRug(4, 6);
      if (rng.chance(0.6)) center('smallTable', { margin: 6 });
      wall('fireplace');
      many(wall, 'bench', 1, 2); wall('grandfatherClock'); wall('sideboard'); many(wall, 'plant', 2, 3);
      many(wall, 'bust', 1, 2); wall('coatRack');
      paintings(3, 5); if (rng.chance(0.5)) deco('trophy'); deco('mirror');
    },
    couloir() {
      const horiz = RW >= RD, len = (horiz ? RW : RD) * CELL;
      const P = new Placer(B, wx(cxRoom), lv.y, wz(czRoom), horiz ? 1 : 0);
      runner(P, 1.1, len - 1);
      world.rugs.push({ x0: wx(horiz ? ix0 : cxRoom - 2.2), x1: wx(horiz ? ix1 : cxRoom + 2.2), z0: wz(horiz ? czRoom - 2.2 : iz0), z1: wz(horiz ? czRoom + 2.2 : iz1), y: lv.y });
      const n = Math.floor(len / 6);
      for (let k = 0; k < n; k++) {
        const at = (horiz ? ix0 : iz0) + ((horiz ? RW : RD) * (k + 0.5)) / n;
        deco('sconce', { side: horiz ? (k % 2 ? 'n' : 's') : (k % 2 ? 'w' : 'e'), at });
      }
      const pool = ['sideboard', 'chair', 'plant', 'bust', 'chest', 'grandfatherClock', 'bench', 'covered'];
      for (let k = 0; k < Math.floor(len / 7); k++) wall(rng.pick(pool), { margin: 2 });
      paintings(Math.floor(len / 5), Math.floor(len / 3.5));
    },
    palier() { floorRug(3, 4); many(wall, 'bust', 1, 2); many(wall, 'plant', 1, 2); wall('sideboard'); many(wall, 'chair', 0, 2); paintings(2, 4); },
    escalier() { wall('plant'); paintings(1, 2); },
    escalierCave() { wall('shelves'); many(center, 'barrel', 1, 2, { margin: 2 }); many(center, 'crate', 0, 2, { margin: 2 }); },
    cuisine() {
      wall('stove'); wall('sinkCounter'); many(wall, 'counter', 2, 4); wall('icebox'); wall('shelves');
      tableSet('kitchenTable', 'kitchenChair', 2);
      if (rng.chance(0.6)) center('butcherBlock', { margin: 3 });
      many(deco, 'wallShelf', 1, 3); deco('wallClock'); many(center, 'barrel', 0, 1, { margin: 2 });
    },
    salleAManger() {
      const P = tableSet('diningTable', 'chair', 3);
      if (P) { const c = P.point(0, 0, 0); const RP = new Placer(B, c.x, lv.y, c.z, P.rot); rug(RP, 3.6, 2.4, rng.int(0, 3)); world.rugs.push({ x0: c.x - 1.8, x1: c.x + 1.8, z0: c.z - 1.8, z1: c.z + 1.8, y: lv.y }); }
      wall('sideboard'); many(wall, 'cabinet', 1, 2); if (rng.chance(0.5)) wall('fireplace');
      wall('grandfatherClock'); many(wall, 'plant', 0, 2); paintings(2, 4); deco('mirror');
    },
    salon() {
      wall('fireplace'); sittingSet(rng.pick(['velvetRed', 'velvetGreen', 'leather']));
      many(wall, 'bookshelf', 0, 2); wall('grandfatherClock'); wall('sideboard'); many(wall, 'plant', 1, 2);
      if (rng.chance(0.4)) wall('piano'); if (rng.chance(0.4)) center('gramophone', { margin: 3 });
      many(center, 'smallTable', 0, 1, { margin: 3 }); paintings(3, 5); deco('mirror');
    },
    petitSalon() {
      sittingSet(rng.pick(['velvetGreen', 'velvetRed']));
      if (rng.chance(0.3)) wall('piano'); wall('cabinet'); many(wall, 'plant', 1, 2); wall('chest'); paintings(2, 3);
    },
    bibliotheque() {
      for (let k = 0; k < 9; k++) wall('bookshelf', { margin: 0 });
      center('desk', { margin: 4 }); many(center, 'armchair', 1, 2, { margin: 3, yaw: 0.5 }); center('globe', { margin: 3 });
      floorRug(3, 4); paintings(0, 1); deco('wallClock');
    },
    bureau() {
      const P = wall('desk'); if (P) { const pt = P.point(0, 0, 0.75); const C = new Placer(B, pt.x, pt.y, pt.z, (P.rot + 2) & 3, rng.range(-0.3, 0.3)); build('chair', C); collide(ITEMS.chair, C); }
      many(wall, 'bookshelf', 1, 3); wall('cabinet'); wall('chest'); center('armchair', { margin: 3, yaw: 0.6 }); center('globe', { margin: 3 });
      floorRug(2.5, 3.5); deco('trophy'); paintings(1, 2); deco('wallClock');
    },
    salleMusique() {
      const P = wall('piano'); if (P) { const pt = P.point(0, 0, 0.75); const S = new Placer(B, pt.x, pt.y, pt.z, P.rot); build('harpsichordStool', S); }
      many(center, 'chair', 3, 5, { margin: 3, yaw: 0.6 }); center('gramophone', { margin: 3 }); wall('bookshelf'); many(wall, 'plant', 1, 2);
      floorRug(3, 4); paintings(2, 4);
    },
    chapelle() {
      const A = wall('altar', { side: RW >= RD ? rng.pick(['w', 'e']) : rng.pick(['n', 's']) });
      if (A) {
        deco('cross', { side: A.side, y: 2.0 });
        const pew = ITEMS.pew;
        for (let k = 0; k < 6; k++) {
          const pt = A.point(rng.range(-0.1, 0.1), 0, 1.9 + k * 1.15);
          for (const s of [-1, 1]) {
            const c = new Placer(B, pt.x, pt.y, pt.z, A.rot);
            const q = c.point(s * 1.6, 0, 0);
            const cx = Math.floor((q.x - b.ox) / CELL), cz = Math.floor((q.z - b.oz) / CELL);
            if (!free(cx, cz) || !free(cx + 4, cz) || !free(cx - 4, cz) || !free(cx, cz + 4) || !free(cx, cz - 4)) continue;
            const Q = new Placer(B, q.x, q.y, q.z, (A.rot + 2) & 3, rng.range(-0.04, 0.04));
            build('pew', Q); collide(pew, Q); mark(cx - 5, cz - 3, cx + 5, cz + 3);
          }
        }
      }
      wall('lectern'); many(wall, 'bust', 1, 2); paintings(1, 2);
    },
    billard() {
      center('billiard', { margin: 5 }); wall('cabinet'); many(wall, 'armchair', 1, 2); wall('coatRack');
      many(deco, 'trophy', 1, 2); paintings(1, 3); deco('wallClock');
    },
    trophees() {
      many(deco, 'trophy', 4, 7); wall('fireplace'); sittingSet('leather'); wall('cabinet'); many(wall, 'bust', 0, 1); wall('bookshelf');
    },
    gardeManger() { for (let k = 0; k < 6; k++) wall('shelves', { margin: 0 }); many(center, 'barrel', 1, 2, { margin: 2 }); many(center, 'sacks', 1, 3, { margin: 2 }); many(center, 'crate', 1, 2, { margin: 2 }); },
    buanderie() { many(wall, 'washtub', 1, 2); center('clothesline', { margin: 3 }); wall('shelves'); many(center, 'bucket', 1, 2, { margin: 2 }); wall('chest'); many(center, 'crate', 0, 2, { margin: 2 }); },
    toilettes() { wall('toilet'); wall('washstand'); deco('mirror'); },
    debarras() { many(center, 'covered', 2, 5, { margin: 2, yaw: 0.3 }); many(center, 'crate', 1, 3, { margin: 2 }); many(wall, 'chest', 0, 2); wall('shelves'); many(center, 'barrel', 0, 1, { margin: 2 }); paintings(0, 1); },
    chambre() {
      bedSet(rng.chance(0.75) ? 'bed' : 'bedSingle'); wall('wardrobe'); wall('dresser'); many(wall, 'chair', 0, 1); many(wall, 'chest', 0, 1);
      if (rng.chance(0.3)) wall('plant'); floorRug(2.4, 3.2); paintings(1, 2); if (rng.chance(0.5)) deco('mirror');
    },
    chambreMaitre() {
      bedSet('bed'); many(wall, 'wardrobe', 1, 2); wall('dresser'); wall('fireplace'); many(center, 'armchair', 1, 2, { margin: 3, yaw: 0.6 });
      center('smallTable', { margin: 3 }); if (rng.chance(0.5)) wall('desk'); floorRug(3, 4); paintings(2, 4); deco('mirror');
    },
    chambreEnfant() {
      bedSet('bedSingle'); if (rng.chance(0.5)) wall('crib'); wall('toyBox'); center('rockingHorse', { margin: 3, yaw: 0.8 }); wall('wardrobe');
      wall('chair'); floorRug(2.2, 2.8); paintings(1, 2);
    },
    salleDeBain() {
      const tub = { ritual: !!room.ritual };
      const ok = wall('bathtub', { tries: 120, ctx: tub }) || wall('bathtub', { tries: 200, margin: 0, ctx: tub })
        || center('bathtub', { margin: 1, tries: 200, ctx: tub });
      if (!ok && room.ritual) console.warn('Baignoire du rituel impossible à placer', room);
      wall('toilet'); wall('washstand'); wall('towelRack'); deco('mirror'); if (rng.chance(0.5)) wall('chair'); if (rng.chance(0.4)) wall('cabinet');
    },
    bainGardien() { R.salleDeBain(); },
    lingerie() { for (let k = 0; k < 3; k++) wall('shelves'); many(wall, 'chest', 1, 2); center('clothesline', { margin: 3 }); wall('washtub'); center('covered', { margin: 2 }); },
    cabinet() { many(wall, 'cabinet', 2, 4); many(wall, 'bookshelf', 1, 2); center('globe', { margin: 3 }); many(wall, 'bust', 1, 2); many(deco, 'trophy', 2, 3); wall('desk'); center('armchair', { margin: 3, yaw: 0.6 }); },
    couloirCave() { many(wall, 'barrel', 2, 4); many(wall, 'crate', 1, 3); many(deco, 'chains', 0, 2); },
    caveEscalier() { many(wall, 'barrel', 1, 3); many(wall, 'crate', 1, 2); wall('shelves'); },
    boucherie() {
      many(center, 'meatHooks', 1, 2, { margin: 3 }); many(center, 'butcherBlock', 1, 2, { margin: 2 }); wall('workbench'); wall('counter');
      many(center, 'bucket', 2, 3, { margin: 2 }); wall('washtub'); many(deco, 'chains', 1, 2);
    },
    chambreFroide() { many(center, 'meatHooks', 2, 3, { margin: 2 }); for (let k = 0; k < 3; k++) wall('shelves', { ctx: { metalShelves: true } }); many(center, 'crate', 1, 2, { margin: 2 }); },
    caveAVin() { for (let k = 0; k < 8; k++) wall('wineRack', { margin: 0 }); many(center, 'barrel', 2, 4, { margin: 3 }); center('smallTable', { margin: 3 }); },
    chaufferie() { center('boiler', { margin: 3 }); wall('coalPile'); wall('workbench'); many(center, 'bucket', 1, 2, { margin: 2 }); wall('shelves'); deco('chains'); },
    cellier() { for (let k = 0; k < 3; k++) wall('shelves'); many(center, 'crate', 2, 4, { margin: 2 }); many(center, 'sacks', 1, 3, { margin: 2 }); many(center, 'barrel', 1, 2, { margin: 2 }); },
    cachot() { wall('cot'); center('bucket', { margin: 2 }); many(deco, 'chains', 2, 4, { y: 1.3 }); center('sacks', { margin: 2 }); },
    grange() {
      for (let k = 0; k < 3; k++) wall('stall', { side: rng.pick(['n', 's']), margin: 0 });
      many(center, 'hayStack', 2, 3, { margin: 3 }); many(center, 'hayBale', 3, 7, { margin: 2, yaw: 0.5 });
      center('cart', { margin: 4 }); wall('ladder'); many(deco, 'tools', 2, 3, { y: 1.3 }); wall('trough'); many(center, 'barrel', 1, 3, { margin: 2 }); wall('workbench');
    },
    sellerie() { wall('workbench'); wall('shelves'); wall('chest'); many(deco, 'tools', 1, 2, { y: 1.3 }); many(center, 'crate', 1, 2, { margin: 2 }); center('barrel', { margin: 2 }); },
    cuisineGardien() { wall('stove'); wall('sinkCounter'); wall('counter'); tableSet('kitchenTable', 'kitchenChair', 2); wall('shelves'); deco('wallShelf'); },
    chambreGardien() { bedSet(rng.chance(0.5) ? 'bed' : 'bedSingle'); wall('wardrobe'); wall('chair'); wall('chest'); paintings(0, 1); deco('cross'); },
    atelier() { many(wall, 'workbench', 1, 2); wall('shelves'); many(deco, 'tools', 2, 3, { y: 1.3 }); many(center, 'crate', 1, 3, { margin: 2 }); center('barrel', { margin: 2 }); wall('ladder'); },
    crypte() {
      const n = rng.int(2, 3);
      for (let k = 0; k < n; k++) {
        const P = center('coffin', { margin: 2, rot: RW >= RD ? 1 : 0 });
        if (P && k === 0) { build('candelabra', new Placer(B, P.point(0, 0.6, 0.6).x, lv.y + 0.6, P.point(0, 0.6, 0.6).z, P.rot), { onTop: 0 }); }
      }
      many(deco, 'chains', 0, 2); deco('cross', { y: 2.0 });
    },
  };

  ceilingFixture(room.light);
  (R[room.type] || (() => {}))();

  // Pièces grandes : on complète avec des meubles du même univers, selon la surface
  const FILL = {
    hall: [['wall', 'bench'], ['wall', 'plant'], ['wall', 'chair'], ['wall', 'chest'], ['wall', 'sideboard'], ['center', 'smallTable'], ['deco', 'painting'], ['wall', 'bust'], ['wall', 'covered']],
    salon: [['wall', 'cabinet'], ['wall', 'plant'], ['center', 'armchair'], ['wall', 'chair'], ['deco', 'painting'], ['wall', 'bookshelf'], ['center', 'smallTable']],
    petitSalon: [['center', 'armchair'], ['wall', 'plant'], ['wall', 'cabinet'], ['deco', 'painting'], ['wall', 'chair']],
    salleAManger: [['wall', 'cabinet'], ['wall', 'chair'], ['wall', 'plant'], ['deco', 'painting'], ['wall', 'sideboard']],
    cuisine: [['wall', 'counter'], ['wall', 'shelves'], ['center', 'barrel'], ['center', 'sacks'], ['center', 'crate'], ['deco', 'wallShelf'], ['wall', 'kitchenChair']],
    bibliotheque: [['wall', 'bookshelf'], ['center', 'armchair'], ['center', 'smallTable'], ['wall', 'chair']],
    bureau: [['wall', 'bookshelf'], ['wall', 'cabinet'], ['wall', 'chair'], ['deco', 'painting']],
    salleMusique: [['center', 'chair'], ['wall', 'plant'], ['wall', 'cabinet'], ['deco', 'painting']],
    chapelle: [['wall', 'bust'], ['wall', 'plant'], ['wall', 'bench'], ['deco', 'painting']],
    billard: [['wall', 'chair'], ['center', 'armchair'], ['wall', 'cabinet'], ['deco', 'painting'], ['wall', 'plant']],
    trophees: [['deco', 'trophy'], ['wall', 'cabinet'], ['center', 'armchair'], ['wall', 'chest']],
    chambre: [['wall', 'chest'], ['wall', 'chair'], ['wall', 'dresser'], ['wall', 'plant'], ['deco', 'painting'], ['center', 'armchair']],
    chambreMaitre: [['wall', 'chest'], ['wall', 'chair'], ['wall', 'plant'], ['deco', 'painting'], ['wall', 'cabinet']],
    chambreEnfant: [['wall', 'chest'], ['center', 'rockingHorse'], ['wall', 'toyBox'], ['deco', 'painting']],
    salleDeBain: [['wall', 'cabinet'], ['wall', 'chair'], ['wall', 'towelRack'], ['wall', 'washtub'], ['wall', 'plant']],
    lingerie: [['wall', 'shelves'], ['wall', 'chest'], ['center', 'washtub']],
    cabinet: [['wall', 'cabinet'], ['wall', 'bust'], ['deco', 'trophy'], ['wall', 'bookshelf']],
    debarras: [['center', 'covered'], ['center', 'crate'], ['wall', 'chest'], ['center', 'barrel']],
    gardeManger: [['wall', 'shelves'], ['center', 'sacks'], ['center', 'barrel'], ['center', 'crate']],
    buanderie: [['wall', 'washtub'], ['center', 'bucket'], ['wall', 'shelves'], ['center', 'crate']],
    couloirCave: [['wall', 'barrel'], ['wall', 'crate'], ['deco', 'chains']],
    cellier: [['center', 'crate'], ['center', 'sacks'], ['wall', 'shelves'], ['center', 'barrel']],
    caveAVin: [['wall', 'wineRack'], ['center', 'barrel']],
    boucherie: [['center', 'meatHooks'], ['center', 'bucket'], ['wall', 'workbench'], ['deco', 'chains']],
    chambreFroide: [['center', 'meatHooks'], ['wall', 'shelves'], ['center', 'crate']],
    chaufferie: [['center', 'barrel'], ['wall', 'shelves'], ['center', 'bucket'], ['wall', 'coalPile']],
    cachot: [['wall', 'cot'], ['deco', 'chains'], ['center', 'bucket']],
    grange: [['center', 'hayBale'], ['center', 'barrel'], ['center', 'crate'], ['wall', 'stall'], ['center', 'hayStack']],
    atelier: [['wall', 'workbench'], ['center', 'crate'], ['wall', 'shelves'], ['deco', 'tools']],
  };
  const fill = FILL[room.type];
  if (fill) {
    const area = RW * RD * CELL * CELL;
    const extra = Math.floor(Math.max(0, area - 22) / 9);
    const fn = { wall, center: (n) => center(n, { margin: 3, yaw: 0.4 }), deco };
    for (let k = 0; k < extra; k++) { const [how, name] = rng.pick(fill); fn[how](name); }
  }
}
