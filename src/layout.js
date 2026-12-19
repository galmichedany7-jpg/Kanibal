// ============================================================================
//  GÉNÉRATION DE LA CARTE (à partir d'une graine)
// ----------------------------------------------------------------------------
//  Chaque partie tire au sort : la largeur et le type des pièces, les portes,
//  l'emplacement des escaliers, de la cave, de la baignoire du rituel et
//  la place des bâtiments autour du manoir. Même graine = même carte.
//
//  Les bâtiments sont des grilles de cases de 25 cm, une grille par étage.
// ============================================================================
import { makeRng } from './rng.js';

export const CELL = 0.25;
export const T = 0.2;   // épaisseur des planchers
export const OUT = 0, FLOOR = 1, WALL = 2, DOOR = 3, WIN = 4, VOID = 5;
export const GROUND = 270;   // la carte fait GROUND × GROUND mètres
export const FENCE = 120;    // clôture à ±FENCE

// Pièces : nom affiché, matériaux, type de lampe et probabilité qu'elle marche.
export const ROOM_TYPES = {
  hall:          { name: "Hall d'entrée", floor: 'tileCheck', wall: 'wpRed', wainscot: true, light: 'chandelier', lit: 0.7 },
  couloir:       { name: 'Couloir', floor: 'parquet', wall: 'wpGreen', wainscot: true, light: 'sconces', lit: 0.45 },
  palier:        { name: 'Palier', floor: 'parquet', wall: 'wpRed', wainscot: true, light: 'chandelier', lit: 0.4 },
  escalier:      { name: 'Escalier de service', floor: 'woodFloor', wall: 'wpBeige', light: 'pendant', lit: 0.3 },
  escalierCave:  { name: 'Descente à la cave', floor: 'stoneFloor', wall: 'plasterWall', light: 'bulb', lit: 0.5 },
  escalierCaveExt: { name: 'Accès extérieur de la cave', floor: 'stoneFloor', wall: 'stoneWall', light: 'bulb', lit: 0.6 },
  cuisine:       { name: 'Cuisine', floor: 'tileCheck', wall: 'plasterWall', light: 'pendant', lit: 0.5 },
  salleAManger:  { name: 'Salle à manger', floor: 'parquet', wall: 'wpRed', wainscot: true, light: 'chandelier', lit: 0.4 },
  salon:         { name: 'Grand salon', floor: 'parquet', wall: 'wpGreen', wainscot: true, light: 'chandelier', lit: 0.35 },
  petitSalon:    { name: 'Petit salon', floor: 'parquet', wall: 'wpBlue', light: 'pendant', lit: 0.3 },
  bibliotheque:  { name: 'Bibliothèque', floor: 'parquet', wall: 'wpBrown', wainscot: true, light: 'pendant', lit: 0.35 },
  bureau:        { name: 'Bureau', floor: 'parquet', wall: 'wpBrown', wainscot: true, light: 'pendant', lit: 0.35 },
  salleMusique:  { name: 'Salle de musique', floor: 'parquet', wall: 'wpBeige', wainscot: true, light: 'chandelier', lit: 0.3 },
  chapelle:      { name: 'Chapelle', floor: 'stoneFloor', wall: 'stoneWall', light: 'candles', lit: 0.85 },
  billard:       { name: 'Salle de billard', floor: 'parquet', wall: 'wpGreen', wainscot: true, light: 'pendant', lit: 0.4 },
  trophees:      { name: 'Salle des trophées', floor: 'parquet', wall: 'wpBrown', wainscot: true, light: 'chandelier', lit: 0.3 },
  gardeManger:   { name: 'Garde-manger', floor: 'stoneFloor', wall: 'plasterWall', light: 'bulb', lit: 0.3 },
  buanderie:     { name: 'Buanderie', floor: 'stoneFloor', wall: 'plasterWall', light: 'bulb', lit: 0.4 },
  toilettes:     { name: 'Toilettes', floor: 'tileFloor', wall: 'tileWall', light: 'bulb', lit: 0.3 },
  debarras:      { name: 'Débarras', floor: 'woodFloor', wall: 'plasterWall', light: 'bulb', lit: 0.15 },
  chambre:       { name: 'Chambre', floor: 'woodFloor', wall: ['wpRed', 'wpBeige', 'wpBlue', 'wpFloral'], light: 'pendant', lit: 0.3 },
  chambreMaitre: { name: 'Chambre du maître', floor: 'parquet', wall: 'wpRed', wainscot: true, light: 'chandelier', lit: 0.3 },
  chambreEnfant: { name: "Chambre d'enfant", floor: 'woodFloor', wall: 'wpFloral', light: 'pendant', lit: 0.25 },
  salleDeBain:   { name: 'Salle de bain', floor: 'tileFloor', wall: 'tileWall', light: 'pendant', lit: 0.5 },
  lingerie:      { name: 'Lingerie', floor: 'woodFloor', wall: 'plasterWall', light: 'bulb', lit: 0.2 },
  cabinet:       { name: 'Cabinet de curiosités', floor: 'parquet', wall: 'wpBlue', wainscot: true, light: 'pendant', lit: 0.3 },
  couloirCave:   { name: 'Couloir de la cave', floor: 'stoneFloor', wall: 'stoneWall', light: 'bulb', lit: 0.5 },
  caveEscalier:  { name: 'Cave', floor: 'stoneFloor', wall: 'stoneWall', light: 'bulb', lit: 0.4 },
  boucherie:     { name: 'Boucherie', floor: 'stoneFloor', wall: 'tileWall', light: 'bulb', lit: 0.8 },
  chambreFroide: { name: 'Chambre froide', floor: 'tileFloor', wall: 'tileWall', light: 'bulbCold', lit: 0.7 },
  caveAVin:      { name: 'Cave à vin', floor: 'stoneFloor', wall: 'stoneWall', light: 'bulb', lit: 0.3 },
  chaufferie:    { name: 'Chaufferie', floor: 'stoneFloor', wall: 'stoneWall', light: 'bulb', lit: 0.5 },
  cellier:       { name: 'Cellier', floor: 'stoneFloor', wall: 'stoneWall', light: 'bulb', lit: 0.3 },
  cachot:        { name: 'Cachot', floor: 'stoneFloor', wall: 'stoneWall', light: null, lit: 0 },
  grange:        { name: 'Grange', floor: 'hay', wall: 'barnWood', light: 'lantern', lit: 0.5, ceil: 'oldWood' },
  sellerie:      { name: 'Sellerie', floor: 'woodFloor', wall: 'barnWood', light: 'bulb', lit: 0.3, ceil: 'oldWood' },
  cuisineGardien:{ name: 'Cuisine du gardien', floor: 'woodFloor', wall: 'plasterWall', light: 'pendant', lit: 0.5 },
  chambreGardien:{ name: 'Chambre du gardien', floor: 'woodFloor', wall: 'wpFloral', light: 'pendant', lit: 0.3 },
  bainGardien:   { name: 'Salle de bain du gardien', floor: 'tileFloor', wall: 'tileWall', light: 'bulb', lit: 0.4 },
  atelier:       { name: 'Atelier', floor: 'woodFloor', wall: 'barnWood', light: 'bulb', lit: 0.5, ceil: 'oldWood' },
  crypte:        { name: 'Crypte', floor: 'stoneFloor', wall: 'stoneWall', light: 'candles', lit: 0.6, ceil: 'stoneCeil' },
};

// --------------------------------------------------------------------- bâtiment
function makeBuilding(name, kind, ox, oz, W, D, levels, facade) {
  return {
    name, kind, ox, oz, W, D, facade,
    levels: levels.map((l, k) => ({
      ...l, index: k,
      grid: new Uint8Array(W * D),
      room: new Int16Array(W * D).fill(-1),
    })),
    rooms: [], stairs: [],
  };
}

export const cellAt = (b, L, x, z) => (x < 0 || z < 0 || x >= b.W || z >= b.D ? OUT : b.levels[L].grid[z * b.W + x]);
const setCell = (b, L, x, z, v) => { if (x >= 0 && z >= 0 && x < b.W && z < b.D) b.levels[L].grid[z * b.W + x] = v; };

function fill(b, L, x0, z0, x1, z1, v) {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) setCell(b, L, x, z, v);
}

function addRoom(b, rng, L, type, x0, z0, x1, z1) {
  const t = ROOM_TYPES[type];
  const room = {
    id: b.rooms.length, level: L, type, name: t.name, x0, z0, x1, z1,
    floor: t.floor, wall: Array.isArray(t.wall) ? rng.pick(t.wall) : t.wall,
    ceil: t.ceil || (L === 0 && b.kind === 'manor' ? 'stoneCeil' : 'plaster'),
    wainscot: !!t.wainscot, light: t.light, lit: rng.chance(t.lit),
  };
  b.rooms.push(room);
  const lv = b.levels[L];
  for (let z = z0 + 1; z < z1; z++) for (let x = x0 + 1; x < x1; x++) {
    lv.grid[z * b.W + x] = FLOOR; lv.room[z * b.W + x] = room.id;
  }
  return room;
}

function retype(b, rng, room, type) {
  const t = ROOM_TYPES[type];
  Object.assign(room, {
    type, name: t.name, floor: t.floor, wall: Array.isArray(t.wall) ? rng.pick(t.wall) : t.wall,
    wainscot: !!t.wainscot, light: t.light, lit: rng.chance(t.lit),
  });
  if (t.ceil) room.ceil = t.ceil;
}

// Perce une ouverture (porte ou fenêtre) dans un mur, sur toute son épaisseur.
// axis 'h' : mur horizontal à z = line, de x = a à b.  axis 'v' : mur vertical à x = line, de z = a à b.
function opening(b, L, axis, line, a, c, type) {
  for (let k = a; k <= c; k++) {
    const [x, z] = axis === 'h' ? [k, line] : [line, k];
    if (cellAt(b, L, x, z) !== WALL) continue;
    setCell(b, L, x, z, type);
    for (const s of [-1, 1]) {
      for (let step = 1; step <= 2; step++) {
        const [nx, nz] = axis === 'h' ? [x, z + s * step] : [x + s * step, z];
        if (cellAt(b, L, nx, nz) !== WALL) break;
        setCell(b, L, nx, nz, type);
      }
    }
  }
}

// Fenêtres régulières le long d'une façade
function windowsAlong(b, rng, L, axis, line, from, to, spacing = 15) {
  const len = to - from + 1;
  if (len < 9) return;
  const n = Math.max(1, Math.floor(len / spacing));
  for (let k = 0; k < n; k++) {
    const c = Math.round(from + (len * (k + 0.5)) / n);
    let ok = true;
    for (let d = -3; d <= 3; d++) {
      const [x, z] = axis === 'h' ? [c + d, line] : [line, c + d];
      if (cellAt(b, L, x, z) === DOOR) ok = false;
    }
    if (ok) opening(b, L, axis, line, c - 2, c + 2, WIN);
  }
}

function facadeWindows(b, rng, L, room, spacing) {
  const { x0, z0, x1, z1 } = room;
  if (z0 <= 1) windowsAlong(b, rng, L, 'h', z0, x0 + 1, x1 - 1, spacing);
  if (z1 >= b.D - 2) windowsAlong(b, rng, L, 'h', z1, x0 + 1, x1 - 1, spacing);
  if (x0 <= 1) windowsAlong(b, rng, L, 'v', x0, z0 + 1, z1 - 1, spacing);
  if (x1 >= b.W - 2) windowsAlong(b, rng, L, 'v', x1, z0 + 1, z1 - 1, spacing);
}

// Découpe [a, b] en tranches de largeur minW..maxW
function splitRange(rng, a, b, minW, maxW) {
  const cuts = [a];
  let pos = a;
  while (b - pos > maxW) {
    let w = rng.int(minW, maxW);
    if (b - (pos + w) < minW) w = Math.floor((b - pos) / 2);
    pos += w; cuts.push(pos);
  }
  cuts.push(b);
  return cuts;
}

// Pièces d'une bande (nord ou sud du couloir), autour des pièces réservées
function stripSegments(rng, xa, xb, reserved, minW, maxW) {
  const res = reserved.slice().sort((p, q) => p.x0 - q.x0);
  const out = [];
  let pos = xa;
  const push = (a, c) => {
    if (c - a < 10) return;
    const cuts = splitRange(rng, a, c, minW, maxW);
    for (let k = 0; k < cuts.length - 1; k++) out.push([cuts[k], cuts[k + 1]]);
  };
  for (const r of res) { if (r.x0 > pos) push(pos, r.x0); pos = Math.max(pos, r.x1); }
  if (pos < xb) push(pos, xb);
  return out;
}


// Les pièces trop profondes (couloir → façade) sont coupées en deux pièces qui vont ensemble :
// « keep » garde le type d'origine (côté façade = fenêtres, ou côté couloir), l'autre reçoit un type associé.
const PAIRS = {
  cuisine: { keep: 'back', other: ['gardeManger', 'buanderie'] },
  salleAManger: { keep: 'back', other: ['petitSalon', 'gardeManger'] },
  salon: { keep: 'back', other: ['petitSalon', 'bibliotheque'] },
  petitSalon: { keep: 'back', other: ['debarras', 'toilettes'] },
  bibliotheque: { keep: 'back', other: ['bureau', 'cabinet'] },
  bureau: { keep: 'back', other: ['bibliotheque', 'debarras'] },
  salleMusique: { keep: 'back', other: ['petitSalon'] },
  chapelle: { keep: 'back', other: ['debarras'] },
  billard: { keep: 'back', other: ['trophees', 'petitSalon'] },
  trophees: { keep: 'back', other: ['billard', 'debarras'] },
  buanderie: { keep: 'back', other: ['debarras', 'gardeManger'] },
  gardeManger: { keep: 'front', other: ['cellier', 'debarras'] },
  debarras: { keep: 'front', other: ['debarras', 'toilettes'] },
  toilettes: { keep: 'front', other: ['debarras'] },
  chambre: { keep: 'back', other: ['salleDeBain', 'debarras', 'lingerie', 'cabinet'] },
  chambreMaitre: { keep: 'back', other: ['salleDeBain'] },
  chambreEnfant: { keep: 'back', other: ['lingerie', 'debarras'] },
  salleDeBain: { keep: 'front', other: ['chambre'] },
  lingerie: { keep: 'front', other: ['chambre'] },
  cabinet: { keep: 'back', other: ['debarras', 'bureau'] },
  cellier: { keep: 'front', other: ['cellier', 'caveAVin'] },
  boucherie: { keep: 'front', other: ['chambreFroide', 'cellier'] },
  chambreFroide: { keep: 'front', other: ['boucherie', 'cellier'] },
  caveAVin: { keep: 'front', other: ['caveAVin', 'cellier'] },
  chaufferie: { keep: 'front', other: ['cellier'] },
  cachot: { keep: 'front', other: ['cachot', 'cellier'] },
};

function splitDeep(b, rng, L, rooms, corridorAtStart, maxDepth = 36) {
  const added = [];
  for (const r of rooms) {
    const depth = r.z1 - r.z0;
    if (depth <= maxDepth || !PAIRS[r.type]) continue;
    const pair = PAIRS[r.type];
    const front = rng.int(18, Math.min(30, depth - 18));
    const zl = corridorAtStart ? r.z0 + front : r.z1 - front;
    // nouvelle cloison
    for (let x = r.x0; x <= r.x1; x++) {
      if (cellAt(b, L, x, zl) === FLOOR) { setCell(b, L, x, zl, WALL); b.levels[L].room[zl * b.W + x] = -1; }
    }
    const frontPart = corridorAtStart ? [r.z0, zl] : [zl, r.z1];
    const backPart = corridorAtStart ? [zl, r.z1] : [r.z0, zl];
    const [keepPart, otherPart] = pair.keep === 'back' ? [backPart, frontPart] : [frontPart, backPart];
    [r.z0, r.z1] = keepPart;
    const n = addRoom(b, rng, L, rng.pick(pair.other), r.x0, otherPart[0], r.x1, otherPart[1]);
    const xs = rng.int(r.x0 + 3, Math.max(r.x0 + 3, r.x1 - 7));
    opening(b, L, 'h', zl, xs, xs + 3, DOOR);
    added.push(n);
  }
  return added;
}

// Coupe une pièce à la ligne zl ; la partie « newSide » (low : z < zl, high : z > zl) devient une nouvelle pièce
function splitAt(b, rng, L, r, zl, newSide, types, xMin) {
  if (zl - r.z0 < 14 || r.z1 - zl < 14) return null;
  for (let x = r.x0; x <= r.x1; x++) {
    if (cellAt(b, L, x, zl) === FLOOR) { setCell(b, L, x, zl, WALL); b.levels[L].room[zl * b.W + x] = -1; }
  }
  const [a, c] = newSide === 'low' ? [r.z0, zl] : [zl, r.z1];
  if (newSide === 'low') r.z0 = zl; else r.z1 = zl;
  const n = addRoom(b, rng, L, rng.pick(types), r.x0, a, r.x1, c);
  const lo = Math.max(r.x0 + 3, xMin), hi = Math.max(lo, r.x1 - 7);
  const xs = rng.int(lo, hi);
  opening(b, L, 'h', zl, xs, xs + 3, DOOR);
  return n;
}

const runCells = (rise) => {
  const n = Math.round(rise / 0.26);
  return { steps: n, len: Math.ceil((n * 0.3) / CELL) };
};

function addStair(b, s) {
  b.stairs.push(s);
  for (let z = s.z0; z < s.z0 + s.len; z++) for (let x = s.x0; x < s.x0 + s.w; x++) {
    if (cellAt(b, s.to, x, z) === FLOOR) setCell(b, s.to, x, z, VOID);
  }
}

// Porte vers le couloir, en évitant les colonnes occupées par un escalier
function corridorDoor(b, rng, L, room, line, avoid = null) {
  const w = room.x1 - room.x0 > 30 ? 5 : 4;
  let lo = room.x0 + 2, hi = room.x1 - 2 - w;
  if (avoid) lo = Math.max(lo, avoid + 2);
  if (hi < lo) hi = lo;
  const xs = rng.int(lo, hi);
  opening(b, L, 'h', line, xs, xs + w - 1, DOOR);
}

function linkNeighbours(b, rng, L, rooms, chance) {
  const sorted = rooms.slice().sort((p, q) => p.x0 - q.x0);
  for (let k = 0; k < sorted.length - 1; k++) {
    const a = sorted[k], c = sorted[k + 1];
    if (a.x1 !== c.x0 || !rng.chance(chance)) continue;
    const z0 = Math.max(a.z0, c.z0) + 3, z1 = Math.min(a.z1, c.z1) - 7;
    if (z1 <= z0) continue;
    const zs = rng.int(z0, z1);
    opening(b, L, 'v', a.x1, zs, zs + 3, DOOR);
  }
}

// --------------------------------------------------------------------- manoir
function genManor(rng) {
  const W = 208, D = 120, base = 0.6;   // 52 m × 30 m
  const b = makeBuilding('Manoir', 'manor', -W * CELL / 2, -D * CELL - 2, W, D, [
    { name: 'Cave', y: base - 3.0, h: 2.8 },
    { name: 'Rez-de-chaussée', y: base, h: 3.4 },
    { name: 'Étage', y: base + 3.6, h: 3.4 },
  ], rng.pick(['brick', 'stoneFacade']));
  b.roof = { axis: 'x', height: 5.5 };

  const cz = 60 + rng.int(-8, 8), cz0 = cz - 5, cz1 = cz + 5;
  const hall = { x0: W / 2 - 24, x1: W / 2 + 24 };
  const svc = rng.chance(0.5) ? { x0: 1, x1: 23 } : { x0: W - 2 - 22, x1: W - 2 };
  const cStrip = rng.chance(0.5) ? 'n' : 's';
  let cel = null;
  for (let tries = 0; tries < 200 && !cel; tries++) {
    const x0 = rng.int(4, W - 2 - 22);
    const c = { x0, x1: x0 + 18 };
    const block = cStrip === 's' ? hall : svc;
    if (c.x1 + 12 < block.x0 || c.x0 > block.x1 + 12) cel = c;
  }
  const big = { steps: runCells(3.6), cellar: runCells(3.0) };
  // deux autres descentes : une depuis l'intérieur (de l'autre côté du couloir), une avec une porte sur l'extérieur
  const blocked = { n: [svc], s: [hall] };
  blocked[cStrip].push(cel);
  const pickWell = (strip) => {
    for (let tries = 0; tries < 300; tries++) {
      const x0 = rng.int(4, W - 2 - 22), c = { x0, x1: x0 + 18, strip };
      if (blocked[strip].every((o) => c.x1 + 12 < o.x0 || c.x0 > o.x1 + 12)) { blocked[strip].push(c); return c; }
    }
    return null;
  };
  const other = cStrip === 'n' ? 's' : 'n';
  const wells = [pickWell(other), pickWell(rng.chance(0.5) ? 'n' : 's') || pickWell(other)].filter(Boolean);
  if (wells[1]) wells[1].ext = true;

  // ---------------- rez-de-chaussée
  const L = 1;
  fill(b, L, 0, 0, W - 1, D - 1, WALL);
  const corr = addRoom(b, rng, L, 'couloir', 1, cz0, W - 2, cz1);
  const hallRoom = addRoom(b, rng, L, 'hall', hall.x0, cz1, hall.x1, D - 2);
  const svcRoom = addRoom(b, rng, L, 'escalier', svc.x0, 1, svc.x1, cz0);
  const celRoom = cStrip === 'n'
    ? addRoom(b, rng, L, 'escalierCave', cel.x0, 1, cel.x1, cz0)
    : addRoom(b, rng, L, 'escalierCave', cel.x0, cz1, cel.x1, D - 2);
  const north = [svcRoom], south = [hallRoom];
  (cStrip === 'n' ? north : south).push(celRoom);
  for (const w of wells) {
    w.room = w.strip === 'n'
      ? addRoom(b, rng, L, w.ext ? 'escalierCaveExt' : 'escalierCave', w.x0, 1, w.x1, cz0)
      : addRoom(b, rng, L, w.ext ? 'escalierCaveExt' : 'escalierCave', w.x0, cz1, w.x1, D - 2);
    w.room.lit = true;
    (w.strip === 'n' ? north : south).push(w.room);
  }
  const wellRooms = wells.map((w) => w.room);
  const free = [];
  for (const [x0, x1] of stripSegments(rng, 1, W - 2, north, 20, 36)) {
    const r = addRoom(b, rng, L, 'debarras', x0, 1, x1, cz0); north.push(r); free.push(r);
  }
  for (const [x0, x1] of stripSegments(rng, 1, W - 2, south, 20, 36)) {
    const r = addRoom(b, rng, L, 'debarras', x0, cz1, x1, D - 2); south.push(r); free.push(r);
  }
  // cuisine collée à la descente de cave, salle à manger à côté si possible
  const strip = cStrip === 'n' ? north : south;
  const kitchen = rng.shuffle(free.filter((r) => strip.includes(r) && (r.x1 === celRoom.x0 || r.x0 === celRoom.x1)))[0]
    || free[0];
  retype(b, rng, kitchen, 'cuisine');
  const dining = free.find((r) => r !== kitchen && strip.includes(r) && (r.x1 === kitchen.x0 || r.x0 === kitchen.x1));
  if (dining) retype(b, rng, dining, 'salleAManger');
  const pool = rng.shuffle(['salon', 'bibliotheque', 'bureau', 'salleMusique', 'chapelle', 'billard', 'trophees', 'petitSalon']);
  if (!dining) pool.unshift('salleAManger');
  const smallPool = rng.shuffle(['toilettes', 'gardeManger', 'buanderie', 'debarras']);
  for (const r of rng.shuffle(free.filter((r) => r !== kitchen && r !== dining))) {
    const narrow = r.x1 - r.x0 < 25;
    const t = narrow ? (smallPool.shift() || pool.shift()) : (pool.shift() || smallPool.shift());
    retype(b, rng, r, t || 'petitSalon');
  }

  const deepN = splitDeep(b, rng, L, north.filter((r) => r !== svcRoom && r !== celRoom && !wellRooms.includes(r)), false);
  const deepS = splitDeep(b, rng, L, south.filter((r) => r !== hallRoom && r !== celRoom && !wellRooms.includes(r)), true);
  // pièces derrière les escaliers (sinon de grands volumes vides)
  const behind = [
    splitAt(b, rng, L, svcRoom, 8 + big.steps.len + 7, 'high', ['buanderie', 'debarras', 'gardeManger'], svc.x0 + 7),
    cStrip === 's'
      ? splitAt(b, rng, L, celRoom, cz1 + 7 + big.cellar.len + 2, 'high', ['gardeManger', 'debarras'], cel.x0 + 7)
      : splitAt(b, rng, L, celRoom, cz0 - 7 - big.cellar.len - 2, 'low', ['gardeManger', 'debarras'], cel.x0 + 7),
  ].filter(Boolean);
  deepN.push(...behind);
  // la descente à la cave : toujours éclairée, et une porte depuis la pièce voisine (souvent la cuisine)
  celRoom.lit = true;
  {
    const za = cStrip === 's' ? cz1 + 2 : cz0 - 5, zb = za + 3;
    for (const xl of rng.shuffle([celRoom.x0, celRoom.x1])) {
      const xo = xl === celRoom.x0 ? xl - 1 : xl + 1;
      let ok = true;
      for (let z = za; z <= zb; z++) if (cellAt(b, L, xo, z) !== FLOOR) ok = false;
      if (!ok) continue;
      opening(b, L, 'v', xl, za, zb, DOOR);
      if (xl === kitchen.x0 || xl === kitchen.x1) break;
    }
  }

  // escaliers
  addStair(b, { name: 'Grand escalier', x0: W / 2 - 5, z0: cz1 + 7, w: 10, len: big.steps.len, steps: big.steps.steps, dir: '-z', from: 1, to: 2 });
  addStair(b, { name: 'Escalier de service', x0: svc.x0 + 1, z0: 8, w: 5, len: big.steps.len, steps: big.steps.steps, dir: '-z', from: 1, to: 2 });
  const cs = cStrip === 's'
    ? { x0: cel.x0 + 1, z0: cz1 + 7, dir: '-z' }
    : { x0: cel.x0 + 1, z0: cz0 - 7 - big.cellar.len, dir: '+z' };
  // la cave est construite d'abord (le vide de la trémie est percé au rez-de-chaussée)

  // portes du rez-de-chaussée
  for (const r of north) if (r !== svcRoom && r !== celRoom && !wellRooms.includes(r)) corridorDoor(b, rng, L, r, cz0);
  for (const r of south) if (r !== hallRoom && r !== celRoom && !wellRooms.includes(r)) corridorDoor(b, rng, L, r, cz1);
  // descentes supplémentaires : escalier, porte vers le couloir (intérieure) ou vers la façade (extérieure)
  for (const w of wells) {
    const n = w.strip === 'n';
    w.stair = w.ext
      ? (n ? { x0: w.x0 + 1, z0: 8, dir: '-z' } : { x0: w.x0 + 1, z0: D - 2 - 7 - big.cellar.len, dir: '+z' })
      : (n ? { x0: w.x0 + 1, z0: cz0 - 7 - big.cellar.len, dir: '+z' } : { x0: w.x0 + 1, z0: cz1 + 7, dir: '-z' });
    if (w.ext) {
      const line = n ? 1 : D - 2;
      opening(b, L, 'h', line, w.x0 + 9, w.x0 + 13, DOOR);
      w.exit = { x: w.x0 + 11, z: n ? 0 : D - 1, side: n ? 'n' : 's', w: 5, cellar: true };
    } else corridorDoor(b, rng, L, w.room, n ? cz0 : cz1, w.x0 + 6);
  }
  corridorDoor(b, rng, L, svcRoom, cz0, svc.x0 + 6);
  corridorDoor(b, rng, L, celRoom, cStrip === 'n' ? cz0 : cz1, cel.x0 + 6);
  opening(b, L, 'h', cz1, W / 2 - 5, W / 2 + 4, DOOR);            // hall → couloir
  opening(b, L, 'h', D - 2, W / 2 - 4, W / 2 + 3, DOOR);          // entrée principale
  for (const side of [hall.x0, hall.x1]) {
    if (rng.chance(0.6)) { const zs = rng.int(cz1 + 4, D - 8); opening(b, L, 'v', side, zs, zs + 3, DOOR); }
  }
  linkNeighbours(b, rng, L, north.filter((r) => r !== svcRoom && !(r.type === 'escalierCaveExt')), 0.35);
  linkNeighbours(b, rng, L, south.filter((r) => r !== hallRoom && !(r.type === 'escalierCaveExt')), 0.35);
  // porte de service de la cuisine et une porte au bout du couloir
  const kLine = kitchen.z0 <= 1 ? kitchen.z0 : kitchen.z1;
  const kx = rng.int(kitchen.x0 + 3, kitchen.x1 - 7);
  opening(b, L, 'h', kLine, kx, kx + 3, DOOR);
  const endX = svc.x0 === 1 ? W - 2 : 1;
  opening(b, L, 'v', endX, cz - 2, cz + 1, DOOR);
  b.exits = [
    { x: W / 2, z: D - 1, side: 's', w: 8 },
    { x: kx + 2, z: kLine <= 1 ? 0 : D - 1, side: kLine <= 1 ? 'n' : 's', w: 4 },
    { x: endX <= 1 ? 0 : W - 1, z: cz, side: endX <= 1 ? 'w' : 'e', w: 4 },
  ];
  for (const w of wells) if (w.exit) b.exits.push(w.exit);   // la porte extérieure de la cave (jamais la première : c'est l'entrée principale)
  for (const r of [...north, ...south, ...deepN, ...deepS, corr]) facadeWindows(b, rng, L, r, 16);

  // ---------------- étage
  const U = 2;
  fill(b, U, 0, 0, W - 1, D - 1, WALL);
  const corrU = addRoom(b, rng, U, 'couloir', 1, cz0, W - 2, cz1);
  const landing = addRoom(b, rng, U, 'palier', hall.x0, cz1, hall.x1, D - 2);
  const svcU = addRoom(b, rng, U, 'escalier', svc.x0, 1, svc.x1, cz0);
  const nU = [svcU], sU = [landing], freeU = [];
  for (const [x0, x1] of stripSegments(rng, 1, W - 2, [svcU], 18, 34)) {
    const r = addRoom(b, rng, U, 'chambre', x0, 1, x1, cz0); nU.push(r); freeU.push(r);
  }
  for (const [x0, x1] of stripSegments(rng, 1, W - 2, [landing], 18, 34)) {
    const r = addRoom(b, rng, U, 'chambre', x0, cz1, x1, D - 2); sU.push(r); freeU.push(r);
  }
  const bySize = freeU.slice().sort((p, q) => (p.x1 - p.x0) - (q.x1 - q.x0));
  const upPlan = [...rng.shuffle(bySize.slice(0, 4))];
  retype(b, rng, upPlan[0], 'salleDeBain');
  retype(b, rng, upPlan[1], 'salleDeBain');
  if (upPlan[2]) retype(b, rng, upPlan[2], 'lingerie');
  const rest = rng.shuffle(freeU.filter((r) => r.type === 'chambre'));
  if (rest.length) retype(b, rng, rest.sort((p, q) => (q.x1 - q.x0) - (p.x1 - p.x0))[0], 'chambreMaitre');
  const others = rng.shuffle(freeU.filter((r) => r.type === 'chambre'));
  if (others[0]) retype(b, rng, others[0], 'chambreEnfant');
  if (others[1]) retype(b, rng, others[1], 'cabinet');
  if (others[2] && rng.chance(0.5)) retype(b, rng, others[2], 'debarras');

  const deepNU = splitDeep(b, rng, U, nU.filter((r) => r !== svcU), false);
  const deepSU = splitDeep(b, rng, U, sU.filter((r) => r !== landing), true);
  const svcBehind = splitAt(b, rng, U, svcU, 8 + big.steps.len + 2, 'high', ['lingerie', 'debarras'], svc.x0 + 7);
  if (svcBehind) deepNU.push(svcBehind);
  for (const r of nU) if (r !== svcU) corridorDoor(b, rng, U, r, cz0);
  for (const r of sU) if (r !== landing) corridorDoor(b, rng, U, r, cz1);
  corridorDoor(b, rng, U, svcU, cz0, svc.x0 + 6);
  opening(b, U, 'h', cz1, hall.x0 + 3, hall.x1 - 3, DOOR);
  linkNeighbours(b, rng, U, nU.filter((r) => r !== svcU), 0.3);
  linkNeighbours(b, rng, U, sU.filter((r) => r !== landing), 0.3);
  for (const r of [...nU, ...sU, ...deepNU, ...deepSU, corrU]) facadeWindows(b, rng, U, r, 16);

  // ---------------- cave
  const C = 0;
  const xs = [cel, ...wells];
  const ex0 = Math.max(1, Math.min(...xs.map((c) => c.x0)) - 40), ex1 = Math.min(W - 2, Math.max(...xs.map((c) => c.x1)) + 40);
  fill(b, C, ex0 - 1, 0, ex1 + 1, D - 1, WALL);
  addRoom(b, rng, C, 'couloirCave', ex0, cz0, ex1, cz1);
  const celC = cStrip === 'n'
    ? addRoom(b, rng, C, 'caveEscalier', cel.x0, 1, cel.x1, cz0)
    : addRoom(b, rng, C, 'caveEscalier', cel.x0, cz1, cel.x1, D - 2);
  const nC = cStrip === 'n' ? [celC] : [], sC = cStrip === 's' ? [celC] : [], freeC = [];
  const wellC = wells.map((w) => {
    const r = w.strip === 'n' ? addRoom(b, rng, C, 'caveEscalier', w.x0, 1, w.x1, cz0) : addRoom(b, rng, C, 'caveEscalier', w.x0, cz1, w.x1, D - 2);
    (w.strip === 'n' ? nC : sC).push(r); w.cellar = r;
    return r;
  });
  for (const [x0, x1] of stripSegments(rng, ex0, ex1, nC, 18, 30)) {
    const r = addRoom(b, rng, C, 'cellier', x0, 1, x1, cz0); nC.push(r); freeC.push(r);
  }
  for (const [x0, x1] of stripSegments(rng, ex0, ex1, sC, 18, 30)) {
    const r = addRoom(b, rng, C, 'cellier', x0, cz1, x1, D - 2); sC.push(r); freeC.push(r);
  }
  const cavePool = ['boucherie', 'chambreFroide', ...rng.shuffle(['caveAVin', 'chaufferie', 'cachot', 'cellier', 'caveAVin', 'cachot'])];
  rng.shuffle(freeC).forEach((r, k) => retype(b, rng, r, cavePool[k] || 'cellier'));
  if (cStrip === 's') splitAt(b, rng, C, celC, cz1 + 7 + big.cellar.len + 7, 'high', ['cellier', 'cachot', 'caveAVin'], cel.x0 + 7);
  else splitAt(b, rng, C, celC, cz0 - 7 - big.cellar.len - 7, 'low', ['cellier', 'cachot', 'caveAVin'], cel.x0 + 7);
  splitDeep(b, rng, C, nC.filter((r) => r !== celC && !wellC.includes(r)), false);
  splitDeep(b, rng, C, sC.filter((r) => r !== celC && !wellC.includes(r)), true);
  const avoidC = (r) => (r === celC ? cel.x0 + 6 : wellC.includes(r) ? r.x0 + 6 : null);
  for (const r of nC) corridorDoor(b, rng, C, r, cz0, avoidC(r));
  for (const r of sC) corridorDoor(b, rng, C, r, cz1, avoidC(r));
  linkNeighbours(b, rng, C, nC, 0.3);
  linkNeighbours(b, rng, C, sC, 0.3);

  addStair(b, { name: 'Escalier de la cave', x0: cs.x0, z0: cs.z0, w: 5, len: big.cellar.len, steps: big.cellar.steps, dir: cs.dir, from: 0, to: 1 });
  for (const w of wells) addStair(b, { name: w.ext ? 'Escalier extérieur de la cave' : 'Second escalier de la cave', x0: w.stair.x0, z0: w.stair.z0, w: 5, len: big.cellar.len, steps: big.cellar.steps, dir: w.stair.dir, from: 0, to: 1 });
  return b;
}

// --------------------------------------------------------------------- petits bâtiments
function doorOnSide(b, L, side, w, at = 0.5) {
  const { W, D } = b;
  if (side === 's' || side === 'n') {
    const x = Math.round((W - w) * at);
    opening(b, L, 'h', side === 's' ? D - 2 : 1, x, x + w - 1, DOOR);
    return { x: x + w / 2, z: side === 's' ? D - 1 : 0, side, w };
  }
  const z = Math.round((D - w) * at);
  opening(b, L, 'v', side === 'e' ? W - 2 : 1, z, z + w - 1, DOOR);
  return { x: side === 'e' ? W - 1 : 0, z: z + w / 2, side, w };
}

function genSmall(rng, def, cx, cz, face) {
  const { W, D } = def;
  const b = makeBuilding(def.name, def.kind, cx - (W * CELL) / 2, cz - (D * CELL) / 2, W, D,
    [{ name: def.name, y: def.y, h: def.h }], def.facade);
  b.roof = { axis: W >= D ? 'x' : 'z', height: def.roof };
  fill(b, 0, 0, 0, W - 1, D - 1, WALL);
  const rooms = [];
  const cuts = def.rooms.length > 1 ? splitRange(rng, 1, W - 2, def.minRoom, def.maxRoom) : [1, W - 2];
  // ajuste le nombre de pièces à la liste demandée
  const lines = [1];
  for (let k = 1; k < def.rooms.length; k++) lines.push(Math.round(1 + ((W - 3) * def.split[k - 1])));
  lines.push(W - 2);
  const order = rng.chance(0.5) ? def.rooms : def.rooms.slice().reverse();
  for (let k = 0; k < order.length; k++) rooms.push(addRoom(b, rng, 0, order[k], lines[k], 1, lines[k + 1], D - 2));
  void cuts;
  b.exits = [doorOnSide(b, 0, face, def.door, 0.5)];
  for (let k = 0; k < rooms.length - 1; k++) {
    const zs = rng.int(4, D - 9);
    opening(b, 0, 'v', rooms[k].x1, zs, zs + 3, DOOR);
  }
  if (def.backDoor) {
    const back = { n: 's', s: 'n', e: 'w', w: 'e' }[face];
    b.exits.push(doorOnSide(b, 0, back, 4, rng.range(0.2, 0.8)));
  }
  if (def.windows) for (const r of rooms) facadeWindows(b, rng, 0, r, def.windows);
  return b;
}

const SMALL = {
  grange: { name: 'Grange', kind: 'barn', W: 72, D: 44, y: 0.05, h: 5.6, roof: 3.6, facade: 'barnWood',
    rooms: ['grange', 'sellerie'], split: [0.75], door: 12, backDoor: true, windows: 22 },
  dependance: { name: 'Maison du gardien', kind: 'house', W: 48, D: 32, y: 0.35, h: 2.9, roof: 3.0, facade: 'stoneFacade',
    rooms: ['cuisineGardien', 'chambreGardien', 'bainGardien'], split: [0.42, 0.78], door: 4, backDoor: true, windows: 14 },
  atelier: { name: 'Atelier', kind: 'shed', W: 28, D: 22, y: 0.05, h: 3.0, roof: 2.0, facade: 'barnWood',
    rooms: ['atelier'], door: 5, windows: 16 },
  chapelle: { name: 'Chapelle du domaine', kind: 'chapel', W: 36, D: 56, y: 0.3, h: 4.2, roof: 3.4, facade: 'stoneFacade',
    rooms: ['chapelle'], door: 5, windows: 10 },
  fumoir: { name: 'Fumoir', kind: 'shed', W: 32, D: 24, y: 0.05, h: 3.0, roof: 2.0, facade: 'barnWood',
    rooms: ['boucherie'], door: 4, windows: 30 },
  crypte: { name: 'Mausolée', kind: 'crypt', W: 18, D: 22, y: 0.3, h: 3.2, roof: 2.2, facade: 'stoneFacade',
    rooms: ['crypte'], door: 4 },
};

// --------------------------------------------------------------------- carte complète
export function generate(seed) {
  const rng = makeRng(seed);
  const manor = genManor(rng.fork(1));
  const buildings = [manor];

  // Emplacements autour de la cour ; chaque partie les redistribue
  const slots = rng.shuffle([
    { x: 46, z: 4, face: 'w' }, { x: -46, z: 4, face: 'e' },
    { x: 44, z: -50, face: 'w' }, { x: -44, z: -50, face: 'e' },
    { x: 36, z: 46, face: 'n' }, { x: -36, z: 46, face: 'n' },
    { x: 18, z: -48, face: 's' }, { x: -18, z: -48, face: 's' },
  ]);
  const placed = {};
  ['grange', 'dependance', 'atelier', 'chapelle', 'fumoir'].forEach((k, i) => {
    const s = slots[i];
    const b = genSmall(rng.fork(10 + i), SMALL[k], s.x, s.z, s.face);
    buildings.push(b); placed[k] = s;
  });
  // Cimetière (avec son mausolée) et porcherie sur les emplacements restants
  const cem = slots[5], sty = slots[6], orchard = slots[7];
  const crypt = genSmall(rng.fork(20), SMALL.crypte, cem.x, cem.z - 5, 's');   // le mausolée au fond du cimetière, porte vers l'entrée
  buildings.push(crypt);

  // Trémies d'escalier : percées à la fin, une fois toutes les pièces posées
  for (const b of buildings) for (const s of b.stairs) {
    for (let z = s.z0; z < s.z0 + s.len; z++) for (let x = s.x0; x < s.x0 + s.w; x++) {
      const c = cellAt(b, s.to, x, z);
      if (c === FLOOR || c === DOOR) setCell(b, s.to, x, z, VOID);
    }
  }

  // La baignoire du rituel : une des salles de bain, tirée au sort
  const baths = [];
  for (const b of buildings) for (const r of b.rooms) if (r.type === 'salleDeBain' || r.type === 'bainGardien') baths.push({ b, r });
  const ritual = rng.pick(baths);
  ritual.r.ritual = true;
  ritual.r.lit = true;

  return {
    seed, buildings,
    outdoor: { cemetery: cem, pigsty: sty, orchard, slots: placed },
    ritual: { building: ritual.b.name, room: ritual.r.name },
  };
}

// Cellule monde → bâtiment / étage / pièce (pour les sons de pas, le débogage...)
export function locate(layout, p) {
  for (const b of layout.buildings) {
    const x = Math.floor((p.x - b.ox) / CELL), z = Math.floor((p.z - b.oz) / CELL);
    if (x < 0 || z < 0 || x >= b.W || z >= b.D) continue;
    let L = -1;
    b.levels.forEach((lv, k) => { if (p.y >= lv.y - 0.6) L = k; });
    if (L < 0) continue;
    const lv = b.levels[L];
    if (lv.grid[z * b.W + x] === OUT) continue;
    const id = lv.room[z * b.W + x];
    return { building: b, level: lv, room: id >= 0 ? b.rooms[id] : null, x, z };
  }
  return null;
}
