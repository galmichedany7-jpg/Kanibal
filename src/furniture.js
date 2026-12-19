// ============================================================================
//  MEUBLES ET OBJETS : chaque objet est construit pièce par pièce.
//  Repère local : centré en x/z, y = 0 au sol, l'avant regarde vers +z,
//  le dos est contre le mur (z = -d/2).
//  w = largeur (x), d = profondeur (z), h = hauteur.
// ============================================================================
import * as THREE from 'three';

// Petits outils de construction
const legs = (P, w, d, h, r, mat, inset = 0.06, seg = 6) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    P.cyl(sx * (w / 2 - inset), 0, sz * (d / 2 - inset), r, h, mat, seg, r * 0.8);
  }
};
const knob = (P, x, y, z, mat = 'brass') => P.sphere(x, y, z, 0.022, mat, 6);

// Façade de tiroirs / portes sur l'avant d'un meuble
function drawers(P, x0, x1, y0, y1, zf, rows, cols, mat) {
  const dw = (x1 - x0) / cols, dh = (y1 - y0) / rows;
  for (let rI = 0; rI < rows; rI++) for (let c = 0; c < cols; c++) {
    const ax = x0 + c * dw + 0.02, bx = x0 + (c + 1) * dw - 0.02;
    const ay = y0 + rI * dh + 0.02, by = y0 + (rI + 1) * dh - 0.02;
    P.box(ax, ay, zf, bx, by, zf + 0.02, mat);
    knob(P, (ax + bx) / 2, (ay + by) / 2 + (rows === 1 ? 0.1 : 0), zf + 0.035);
  }
}

// ---------------------------------------------------------------- lumières
// ctx.light(point, options) crée une lampe ; ctx.bulb(P, x, y, z, r) dessine une ampoule
// qui s'allume / s'éteint avec elle.
const LIGHT = {
  warm: { color: 0xffb070, power: 3.2, range: 8 },
  street: { color: 0xffb060, power: 30, range: 20 },
  candle: { color: 0xff8a3a, power: 1.4, range: 5 },
  cold: { color: 0xb8d4ff, power: 3, range: 8 },
  bulb: { color: 0xffc890, power: 2.6, range: 7 },
};

export const ITEMS = {
  // ============================================================== éclairage
  chandelier: { w: 1.2, d: 1.2, h: 1.1, ceiling: true, collide: false, build(P, r, ctx) {
    const top = ctx.ceil;
    P.cyl(0, top - 0.7, 0, 0.012, 0.7, 'iron', 4);
    P.cyl(0, top - 0.95, 0, 0.05, 0.25, 'brass', 8, 0.03);
    P.geom('brass', new THREE.TorusGeometry(0.42, 0.018, 4, 16).rotateX(Math.PI / 2).translate(0, top - 0.9, 0));
    ctx.light(P.point(0, top - 0.85, 0), { ...LIGHT.candle, power: 4.5, range: 10, flicker: 0.25 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, x = Math.cos(a) * 0.42, z = Math.sin(a) * 0.42;
      P.cyl(x, top - 0.9, z, 0.03, 0.04, 'brass', 6);
      P.cyl(x, top - 0.86, z, 0.012, 0.1, 'wax', 5);
      ctx.bulb(P, x, top - 0.74, z, 0.014, 2);
    }
  } },
  pendant: { w: 0.5, d: 0.5, h: 1, ceiling: true, collide: false, build(P, r, ctx) {
    const top = ctx.ceil, drop = 0.6 + r.next() * 0.3;
    P.cyl(0, top - drop, 0, 0.006, drop, 'iron', 4);
    P.cyl(0, top - drop - 0.22, 0, 0.32, 0.22, 'shadeFabric', 10, 0.12, true);
    ctx.light(P.point(0, top - drop - 0.2, 0), { ...LIGHT.warm, flicker: 0.12 });
    ctx.bulb(P, 0, top - drop - 0.14, 0, 0.04);
  } },
  bulb: { w: 0.3, d: 0.3, h: 0.5, ceiling: true, collide: false, build(P, r, ctx) {
    const top = ctx.ceil;
    P.cyl(0, top - 0.45, 0, 0.005, 0.45, 'iron', 4);
    P.cyl(0, top - 0.5, 0, 0.025, 0.06, 'metal', 6);
    ctx.light(P.point(0, top - 0.58, 0), { ...(ctx.cold ? LIGHT.cold : LIGHT.bulb), flicker: 0.5 });
    ctx.bulb(P, 0, top - 0.56, 0, 0.045);
  } },
  lantern: { w: 0.4, d: 0.4, h: 0.6, ceiling: true, collide: false, build(P, r, ctx) {
    const top = ctx.ceil;
    P.cyl(0, top - 1.1, 0, 0.008, 1.1, 'iron', 4);
    P.box(-0.1, top - 1.45, -0.1, 0.1, top - 1.42, 0.1, 'iron');
    P.box(-0.1, top - 1.18, -0.1, 0.1, top - 1.15, 0.1, 'iron');
    for (const [x, z] of [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]]) P.box(x - 0.01, top - 1.45, z - 0.01, x + 0.01, top - 1.15, z + 0.01, 'iron');
    ctx.light(P.point(0, top - 1.3, 0), { ...LIGHT.candle, power: 2.6, range: 9, flicker: 0.35 });
    ctx.bulb(P, 0, top - 1.32, 0, 0.035, 2);
  } },
  sconce: { w: 0.3, d: 0.2, h: 0.4, wallDeco: true, y: 1.75, collide: false, build(P, r, ctx) {
    P.box(-0.06, -0.12, -0.1, 0.06, 0.12, -0.08, 'brass');
    P.box(-0.012, -0.02, -0.08, 0.012, 0.0, 0.08, 'brass');
    P.cyl(0, 0, 0.08, 0.04, 0.03, 'brass', 6);
    P.cyl(0, 0.03, 0.08, 0.13, 0.17, 'shadeFabric', 8, 0.07, true);
    ctx.light(P.point(0, 0.1, 0.2), { ...LIGHT.warm, power: 1.6, range: 5.5, flicker: 0.2 });
    ctx.bulb(P, 0, 0.07, 0.08, 0.03);
  } },
  candelabra: { w: 0.4, d: 0.4, h: 0.6, collide: false, build(P, r, ctx) {
    const y = ctx.onTop || 0;
    P.cyl(0, y, 0, 0.08, 0.03, 'brass', 8);
    P.cyl(0, y + 0.03, 0, 0.015, 0.35, 'brass', 6);
    P.box(-0.16, y + 0.36, -0.012, 0.16, y + 0.39, 0.012, 'brass');
    ctx.light(P.point(0, y + 0.55, 0.15), { ...LIGHT.candle, flicker: 0.4 });
    for (const x of [-0.16, 0, 0.16]) {
      P.cyl(x, y + 0.39, 0, 0.012, 0.12, 'wax', 5);
      ctx.bulb(P, x, y + 0.53, 0, 0.012, 2);
    }
  } },

  // ============================================================== tables et sièges
  diningTable: { w: 2.6, d: 1.1, h: 0.78, build(P, r) {
    P.box(-1.3, 0.72, -0.55, 1.3, 0.78, 0.55, 'furnWood', false);
    P.box(-1.2, 0.62, -0.45, 1.2, 0.72, 0.45, 'furnDark');
    legs(P, 2.6, 1.1, 0.72, 0.05, 'furnDark', 0.12, 8);
  } },
  kitchenTable: { w: 1.7, d: 0.95, h: 0.8, build(P, r) {
    P.box(-0.85, 0.74, -0.47, 0.85, 0.8, 0.47, 'oldWood');
    P.box(-0.75, 0.64, -0.38, 0.75, 0.74, 0.38, 'oldWood');
    legs(P, 1.7, 0.95, 0.74, 0.045, 'oldWood', 0.1, 4);
  } },
  smallTable: { w: 0.7, d: 0.7, h: 0.75, build(P, r) {
    P.cyl(0, 0.71, 0, 0.36, 0.04, 'furnWood', 12);
    P.cyl(0, 0.08, 0, 0.04, 0.63, 'furnDark', 6);
    P.cyl(0, 0, 0, 0.25, 0.08, 'furnDark', 8, 0.08);
  } },
  coffeeTable: { w: 1.1, d: 0.6, h: 0.45, build(P) {
    P.box(-0.55, 0.4, -0.3, 0.55, 0.45, 0.3, 'furnWood');
    P.box(-0.48, 0.1, -0.24, 0.48, 0.13, 0.24, 'furnDark');
    legs(P, 1.1, 0.6, 0.4, 0.03, 'furnDark', 0.06, 6);
  } },
  desk: { w: 1.6, d: 0.8, h: 0.78, wall: true, build(P, r, ctx) {
    P.box(-0.8, 0.74, -0.4, 0.8, 0.78, 0.4, 'furnWood');
    P.box(0.75, 0.74, -0.4, 0.78, 0.76, 0.4, 'leather');
    for (const sx of [-1, 1]) {
      P.box(sx * 0.78 - 0.22 * (sx < 0 ? 0 : 1), 0, -0.38, sx * 0.78 + 0.22 * (sx < 0 ? 1 : 0), 0.74, 0.38, 'furnDark');
      drawers(P, sx < 0 ? -0.78 : 0.56, sx < 0 ? -0.56 : 0.78, 0.05, 0.7, 0.38, 3, 1, 'furnWood');
    }
    P.box(-0.55, 0.78, -0.3, -0.25, 0.8, -0.1, 'sheet');
    P.cyl(0.3, 0.78, -0.2, 0.05, 0.12, 'brass', 6);
    ctx.meat(P.point(0.0, 0.8, 0.05));
  } },
  chair: { w: 0.48, d: 0.48, h: 1.0, build(P, r) {
    P.box(-0.22, 0.44, -0.22, 0.22, 0.49, 0.22, 'furnWood');
    P.box(-0.2, 0.49, -0.2, 0.2, 0.53, 0.18, 'velvetRed');
    legs(P, 0.44, 0.44, 0.44, 0.022, 'furnDark', 0.03, 5);
    for (const sx of [-1, 1]) P.box(sx * 0.2 - 0.02, 0.49, -0.22, sx * 0.2 + 0.02, 1.0, -0.18, 'furnDark');
    P.box(-0.18, 0.9, -0.22, 0.18, 0.98, -0.19, 'furnDark');
    for (const x of [-0.09, 0, 0.09]) P.box(x - 0.015, 0.53, -0.215, x + 0.015, 0.9, -0.195, 'furnDark');
  } },
  kitchenChair: { w: 0.45, d: 0.45, h: 0.95, build(P) {
    P.box(-0.21, 0.43, -0.21, 0.21, 0.47, 0.21, 'oldWood');
    legs(P, 0.42, 0.42, 0.43, 0.02, 'oldWood', 0.03, 4);
    for (const sx of [-1, 1]) P.box(sx * 0.19 - 0.02, 0.47, -0.21, sx * 0.19 + 0.02, 0.95, -0.17, 'oldWood');
    for (const y of [0.62, 0.78, 0.92]) P.box(-0.18, y, -0.205, 0.18, y + 0.04, -0.185, 'oldWood');
  } },
  armchair: { w: 0.95, d: 0.9, h: 1.05, build(P, r, ctx) {
    const m = ctx.fabric || 'velvetRed';
    P.box(-0.42, 0.12, -0.4, 0.42, 0.42, 0.42, m);
    P.box(-0.36, 0.42, -0.3, 0.36, 0.52, 0.4, m);
    P.box(-0.42, 0.42, -0.45, 0.42, 1.05, -0.28, m);
    for (const sx of [-1, 1]) P.box(sx * 0.47 - 0.06, 0.12, -0.42, sx * 0.47 + 0.06, 0.68, 0.42, m);
    legs(P, 0.85, 0.8, 0.12, 0.03, 'furnDark', 0.06, 6);
  } },
  sofa: { w: 2.1, d: 0.92, h: 1.0, wall: true, build(P, r, ctx) {
    const m = ctx.fabric || 'velvetRed';
    P.box(-1.0, 0.13, -0.42, 1.0, 0.42, 0.44, m);
    for (const x of [-0.6, 0, 0.6]) P.box(x - 0.29, 0.42, -0.28, x + 0.29, 0.53, 0.42, m);
    P.box(-1.0, 0.42, -0.46, 1.0, 1.0, -0.28, m);
    for (const sx of [-1, 1]) P.box(sx * 1.0 - 0.08, 0.13, -0.46, sx * 1.0 + 0.08, 0.7, 0.44, m);
    legs(P, 2.0, 0.85, 0.13, 0.03, 'furnDark', 0.06, 6);
  } },
  bench: { w: 1.4, d: 0.4, h: 0.48, build(P) {
    P.box(-0.7, 0.42, -0.2, 0.7, 0.48, 0.2, 'oldWood');
    for (const sx of [-1, 1]) P.box(sx * 0.6 - 0.03, 0, -0.17, sx * 0.6 + 0.03, 0.42, 0.17, 'oldWood');
  } },
  pew: { w: 2.6, d: 0.62, h: 1.0, build(P) {
    P.box(-1.3, 0.42, -0.25, 1.3, 0.47, 0.25, 'furnWood');
    P.box(-1.3, 0.47, -0.31, 1.3, 1.0, -0.26, 'furnWood');
    for (const sx of [-1, 1]) P.box(sx * 1.3 - 0.04, 0, -0.31, sx * 1.3 + 0.04, 0.95, 0.31, 'furnDark');
    P.box(-1.25, 0.12, 0.2, 1.25, 0.16, 0.3, 'furnDark');
  } },
  stool: { w: 0.4, d: 0.4, h: 0.6, build(P) {
    P.cyl(0, 0.56, 0, 0.17, 0.04, 'oldWood', 10);
    for (let k = 0; k < 3; k++) { const a = k * 2.094; P.cyl(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12, 0.02, 0.56, 'oldWood', 4); }
  } },

  // ============================================================== lits
  bed: { w: 1.6, d: 2.15, h: 1.2, wall: true, build(P, r, ctx) {
    P.box(-0.8, 0.15, -1.05, 0.8, 0.4, 1.05, 'furnDark');
    P.box(-0.76, 0.4, -1.0, 0.76, 0.6, 1.02, 'linen');
    P.box(-0.8, 0.5, -0.3, 0.8, 0.64, 1.07, 'blanket');
    P.box(-0.8, 0.18, 1.05, 0.8, 0.52, 1.08, 'blanket');
    for (const x of [-0.38, 0.38]) P.box(x - 0.3, 0.6, -0.95, x + 0.3, 0.72, -0.62, 'linen');
    P.box(-0.82, 0, -1.08, 0.82, 1.2, -1.02, 'furnDark');
    for (const sx of [-1, 1]) {
      P.cyl(sx * 0.8, 0, -1.05, 0.045, 1.35, 'furnDark', 6);
      P.cyl(sx * 0.8, 0, 1.05, 0.045, 0.75, 'furnDark', 6);
    }
    P.box(-0.82, 0.3, 1.04, 0.82, 0.7, 1.08, 'furnDark');
    if (r.chance(0.4)) P.box(-0.2, 0.62, 0.1, 0.25, 0.66, 0.6, 'meat');
    ctx.meat(P.point(0.3, 0.66, 0.4));
  } },
  bedSingle: { w: 1.0, d: 2.0, h: 1.0, wall: true, build(P, r) {
    P.box(-0.5, 0.2, -0.98, 0.5, 0.42, 0.98, 'iron');
    P.box(-0.47, 0.42, -0.95, 0.47, 0.56, 0.95, 'linen');
    P.box(-0.5, 0.5, -0.2, 0.5, 0.6, 1.0, 'blanket');
    P.box(-0.3, 0.56, -0.9, 0.3, 0.66, -0.6, 'linen');
    for (const z of [-0.98, 0.98]) {
      for (const sx of [-1, 1]) P.cyl(sx * 0.48, 0, z, 0.02, z < 0 ? 1.0 : 0.75, 'iron', 4);
      P.box(-0.48, z < 0 ? 0.95 : 0.7, z - 0.01, 0.48, z < 0 ? 0.98 : 0.73, z + 0.01, 'iron');
      for (let k = -2; k <= 2; k++) P.box(k * 0.16 - 0.006, 0.42, z - 0.006, k * 0.16 + 0.006, z < 0 ? 0.96 : 0.71, z + 0.006, 'iron');
    }
  } },
  crib: { w: 0.7, d: 1.2, h: 0.95, wall: true, build(P) {
    P.box(-0.33, 0.35, -0.58, 0.33, 0.45, 0.58, 'linen');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.cyl(sx * 0.33, 0, sz * 0.58, 0.02, 0.95, 'furnLight', 4);
    for (const sx of [-1, 1]) { P.box(sx * 0.33 - 0.01, 0.88, -0.58, sx * 0.33 + 0.01, 0.92, 0.58, 'furnLight'); for (let k = -4; k <= 4; k++) P.box(sx * 0.33 - 0.008, 0.3, k * 0.12 - 0.008, sx * 0.33 + 0.008, 0.9, k * 0.12 + 0.008, 'furnLight'); }
    for (const sz of [-1, 1]) { P.box(-0.33, 0.88, sz * 0.58 - 0.01, 0.33, 0.92, sz * 0.58 + 0.01, 'furnLight'); for (let k = -2; k <= 2; k++) P.box(k * 0.12 - 0.008, 0.3, sz * 0.58 - 0.008, k * 0.12 + 0.008, 0.9, sz * 0.58 + 0.008, 'furnLight'); }
  } },
  cot: { w: 0.8, d: 1.9, h: 0.5, wall: true, build(P) {
    P.box(-0.4, 0.3, -0.95, 0.4, 0.4, 0.95, 'oldWood');
    P.box(-0.37, 0.4, -0.9, 0.37, 0.46, 0.9, 'sheet');
    legs(P, 0.8, 1.9, 0.3, 0.03, 'oldWood', 0.05, 4);
  } },

  // ============================================================== rangements
  wardrobe: { w: 1.4, d: 0.62, h: 2.25, wall: true, tall: true, build(P, r, ctx) {
    P.box(-0.7, 0.08, -0.31, 0.7, 2.1, 0.28, 'furnDark');
    P.box(-0.75, 2.1, -0.33, 0.75, 2.25, 0.33, 'furnWood');
    P.box(-0.72, 0, -0.3, 0.72, 0.08, 0.3, 'furnWood');
    for (const sx of [-1, 1]) {
      P.box(sx > 0 ? 0.01 : -0.68, 0.15, 0.28, sx > 0 ? 0.68 : -0.01, 2.0, 0.3, 'furnWood');
      P.box(sx > 0 ? 0.08 : -0.61, 0.25, 0.3, sx > 0 ? 0.61 : -0.08, 1.9, 0.31, 'furnDark');
      knob(P, sx * 0.05, 1.05, 0.32);
    }
    ctx.meat(P.point(0, 0.12, 0.1));
  } },
  dresser: { w: 1.2, d: 0.52, h: 0.95, wall: true, build(P, r, ctx) {
    P.box(-0.6, 0.06, -0.26, 0.6, 0.9, 0.24, 'furnDark');
    P.box(-0.63, 0.9, -0.27, 0.63, 0.95, 0.27, 'furnWood');
    drawers(P, -0.58, 0.58, 0.1, 0.88, 0.24, 3, 2, 'furnWood');
    if (ctx.mirror !== false && r.chance(0.6)) {
      P.box(-0.4, 0.95, -0.25, 0.4, 1.75, -0.22, 'furnWood');
      P.panel(-0.35, 1.0, 0.35, 1.7, -0.215, 'mirror', [0, 0, 1, 0, 1, 1, 0, 1]);
    }
    ctx.meat(P.point(-0.3, 0.95, 0));
  } },
  nightstand: { w: 0.5, d: 0.42, h: 0.62, wall: true, build(P, r, ctx) {
    P.box(-0.24, 0.08, -0.2, 0.24, 0.58, 0.19, 'furnDark');
    P.box(-0.26, 0.58, -0.21, 0.26, 0.62, 0.21, 'furnWood');
    drawers(P, -0.22, 0.22, 0.38, 0.56, 0.19, 1, 1, 'furnWood');
    legs(P, 0.46, 0.38, 0.08, 0.02, 'furnDark', 0.03, 4);
    if (r.chance(0.6)) { P.cyl(0.08, 0.62, -0.02, 0.06, 0.03, 'brass', 8); P.cyl(0.08, 0.65, -0.02, 0.015, 0.22, 'brass', 5); P.cyl(0.08, 0.83, -0.02, 0.12, 0.14, 'shadeFabric', 8, 0.07, true); }
  } },
  bookshelf: { w: 1.7, d: 0.42, h: 2.4, wall: true, tall: true, build(P) {
    P.box(-0.85, 0, -0.21, -0.81, 2.4, 0.2, 'furnDark');
    P.box(0.81, 0, -0.21, 0.85, 2.4, 0.2, 'furnDark');
    P.box(-0.85, 2.35, -0.21, 0.85, 2.4, 0.21, 'furnWood');
    P.box(-0.81, 0, -0.21, 0.81, 2.35, -0.18, 'furnDark');
    for (let k = 0; k < 5; k++) {
      const y = 0.06 + k * 0.46;
      P.box(-0.81, y, -0.18, 0.81, y + 0.03, 0.2, 'furnWood');
      P.panel(-0.81, y + 0.03, 0.81, y + 0.41, 0.12, 'books', [Math.random(), k * 0.25, Math.random() + 1.6, k * 0.25, Math.random() + 1.6, k * 0.25 + 0.24, Math.random(), k * 0.25 + 0.24]);
    }
  } },
  cabinet: { w: 1.4, d: 0.5, h: 2.1, wall: true, tall: true, build(P, r, ctx) {
    P.box(-0.7, 0, -0.25, 0.7, 0.9, 0.23, 'furnDark');
    P.box(-0.72, 0.9, -0.26, 0.72, 0.94, 0.26, 'furnWood');
    drawers(P, -0.66, 0.66, 0.08, 0.86, 0.23, 1, 2, 'furnWood');
    P.box(-0.66, 0.94, -0.22, 0.66, 2.0, -0.18, 'furnDark');
    for (const sx of [-1, 1]) P.box(sx * 0.66 - 0.03, 0.94, -0.22, sx * 0.66 + 0.03, 2.0, 0.0, 'furnDark');
    P.box(-0.7, 2.0, -0.24, 0.7, 2.1, 0.04, 'furnWood');
    for (const y of [1.3, 1.65]) P.box(-0.63, y, -0.18, 0.63, y + 0.02, 0.0, 'furnWood');
    for (let k = 0; k < 6; k++) P.cyl(-0.5 + k * 0.2, 0.96, -0.1, 0.07, 0.01, 'porcelain', 10);
    P.panel(-0.63, 0.96, 0.63, 1.98, 0.0, 'glass', [0, 0, 1, 0, 1, 1, 0, 1]);
    ctx.meat(P.point(0, 0.94, 0.1));
  } },
  sideboard: { w: 1.9, d: 0.52, h: 0.95, wall: true, build(P, r, ctx) {
    P.box(-0.95, 0.1, -0.26, 0.95, 0.9, 0.24, 'furnDark');
    P.box(-0.98, 0.9, -0.27, 0.98, 0.95, 0.27, 'furnWood');
    drawers(P, -0.9, 0.9, 0.15, 0.88, 0.24, 1, 3, 'furnWood');
    legs(P, 1.9, 0.48, 0.1, 0.03, 'furnDark', 0.06, 6);
    ctx.meat(P.point(0.4, 0.95, 0));
    ctx.onTopItem?.('candelabra', -0.5, 0.95);
  } },
  chest: { w: 1.0, d: 0.55, h: 0.55, wall: true, build(P, r, ctx) {
    P.box(-0.5, 0, -0.27, 0.5, 0.42, 0.27, 'oldWood');
    P.box(-0.51, 0.42, -0.28, 0.51, 0.55, 0.28, 'oldWood');
    for (const x of [-0.35, 0.35]) P.box(x - 0.03, 0, -0.29, x + 0.03, 0.56, 0.29, 'iron');
    P.box(-0.05, 0.35, 0.27, 0.05, 0.47, 0.3, 'iron');
    ctx.meat(P.point(0, 0.55, 0));
  } },
  shelves: { w: 1.5, d: 0.45, h: 2.0, wall: true, tall: true, build(P, r, ctx) {
    const m = ctx.metalShelves ? 'metal' : 'oldWood';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.box(sx * 0.73 - 0.02, 0, sz * 0.2 - 0.02, sx * 0.73 + 0.02, 2.0, sz * 0.2 + 0.02, m);
    for (let k = 0; k < 4; k++) {
      const y = 0.15 + k * 0.6;
      P.box(-0.75, y, -0.22, 0.75, y + 0.03, 0.22, m);
      if (k < 3 && !ctx.bareShelves) P.panel(-0.7, y + 0.03, 0.7, y + 0.33, 0.05, 'goods', [r.next(), k * 0.25, r.next() + 1.4, k * 0.25, r.next() + 1.4, k * 0.25 + 0.24, r.next(), k * 0.25 + 0.24]);
      ctx.meat(P.point(r.range(-0.5, 0.5), y + 0.03, 0.05));
    }
  } },
  wineRack: { w: 1.6, d: 0.42, h: 2.0, wall: true, tall: true, build(P) {
    P.box(-0.8, 0, -0.21, 0.8, 2.0, -0.17, 'oldWood');
    for (const x of [-0.8, -0.27, 0.27, 0.8]) P.box(x - 0.025, 0, -0.21, x + 0.025, 2.0, 0.21, 'oldWood');
    P.panel(-0.78, 0.05, 0.78, 1.95, 0.15, 'bottles', [0, 0, 1.6, 0, 1.6, 2, 0, 2]);
    for (let k = 0; k <= 4; k++) P.box(-0.8, k * 0.48, -0.21, 0.8, k * 0.48 + 0.03, 0.21, 'oldWood');
  } },
  crate: { w: 0.8, d: 0.8, h: 0.7, build(P, r, ctx) {
    P.box(-0.4, 0, -0.4, 0.4, 0.7, 0.4, 'oldWood');
    for (const y of [0.03, 0.62]) { P.box(-0.41, y, -0.41, 0.41, y + 0.06, -0.39, 'furnDark'); P.box(-0.41, y, 0.39, 0.41, y + 0.06, 0.41, 'furnDark'); }
    ctx.meat(P.point(0, 0.7, 0));
  } },
  barrel: { w: 0.7, d: 0.7, h: 0.95, build(P, r, ctx) {
    const g = new THREE.CylinderGeometry(0.3, 0.3, 0.95, 10);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), k = 1 + 0.12 * (1 - (y / 0.475) ** 2);
      pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k);
    }
    g.computeVertexNormals(); g.translate(0, 0.475, 0);
    P.geom('oldWood', g);
    for (const y of [0.12, 0.8]) P.geom('iron', new THREE.CylinderGeometry(0.335, 0.335, 0.04, 10, 1, true).translate(0, y, 0));
    ctx.meat(P.point(0, 0.95, 0));
  } },
  sacks: { w: 0.9, d: 0.6, h: 0.5, collide: true, build(P, r) {
    for (let k = 0; k < 3; k++) P.sphere(-0.25 + k * 0.25 + r.range(-0.05, 0.05), 0.2 + (k === 1 ? 0.15 : 0), r.range(-0.05, 0.05), 0.22, 'sheet', 7, 0.8);
  } },

  // ============================================================== cuisine
  counter: { w: 1.3, d: 0.65, h: 0.92, wall: true, build(P, r, ctx) {
    P.box(-0.65, 0.08, -0.32, 0.65, 0.88, 0.28, 'oldWood');
    P.box(-0.67, 0.88, -0.33, 0.67, 0.92, 0.33, 'marble');
    drawers(P, -0.6, 0.6, 0.12, 0.84, 0.28, 1, 2, 'oldWood');
    P.box(-0.65, 0, -0.3, 0.65, 0.08, 0.24, 'furnDark');
    if (r.chance(0.5)) { P.cyl(-0.3, 0.92, 0, 0.12, 0.14, 'metal', 10); P.cyl(0.25, 0.92, -0.1, 0.08, 0.25, 'porcelain', 8); }
    ctx.meat(P.point(r.range(-0.4, 0.4), 0.92, 0.05));
  } },
  sinkCounter: { w: 1.3, d: 0.65, h: 0.92, wall: true, build(P, r) {
    P.box(-0.65, 0.08, -0.32, 0.65, 0.82, 0.28, 'oldWood');
    P.box(-0.67, 0.82, -0.33, -0.3, 0.92, 0.33, 'marble');
    P.box(0.3, 0.82, -0.33, 0.67, 0.92, 0.33, 'marble');
    P.box(-0.3, 0.82, -0.33, 0.3, 0.92, -0.22, 'marble'); P.box(-0.3, 0.82, 0.22, 0.3, 0.92, 0.33, 'marble');
    P.box(-0.3, 0.62, -0.22, 0.3, 0.64, 0.22, 'porcelain');
    for (const sx of [-1, 1]) P.box(sx * 0.3 - 0.01, 0.62, -0.22, sx * 0.3 + 0.01, 0.92, 0.22, 'porcelain');
    P.cyl(0, 0.92, -0.28, 0.015, 0.35, 'metal', 5);
    P.box(-0.015, 1.24, -0.28, 0.015, 1.27, -0.1, 'metal');
    drawers(P, -0.6, 0.6, 0.12, 0.78, 0.28, 1, 2, 'oldWood');
  } },
  stove: { w: 1.1, d: 0.72, h: 0.95, wall: true, build(P, r, ctx) {
    P.box(-0.55, 0.12, -0.34, 0.55, 0.85, 0.32, 'iron');
    P.box(-0.57, 0.85, -0.36, 0.57, 0.92, 0.36, 'iron');
    for (const x of [-0.27, 0.27]) P.cyl(x, 0.92, 0.02, 0.16, 0.015, 'rust', 10);
    P.box(-0.45, 0.25, 0.32, -0.05, 0.6, 0.34, 'rust'); P.box(0.05, 0.25, 0.32, 0.45, 0.6, 0.34, 'rust');
    P.box(-0.45, 0.66, 0.32, 0.45, 0.68, 0.38, 'brass');
    legs(P, 1.05, 0.62, 0.12, 0.04, 'iron', 0.06, 6);
    P.cyl(0.35, 0.92, -0.25, 0.07, (ctx.ceil || 3) - 0.92, 'iron', 8);
    if (r.chance(0.7)) { P.cyl(-0.27, 0.935, 0.02, 0.14, 0.18, 'metal', 10); ctx.meat(P.point(-0.27, 1.12, 0.02)); }
  } },
  icebox: { w: 0.85, d: 0.62, h: 1.75, wall: true, tall: true, build(P, r, ctx) {
    P.box(-0.42, 0.08, -0.31, 0.42, 1.75, 0.28, 'furnLight');
    P.box(-0.38, 0.95, 0.28, 0.38, 1.68, 0.3, 'furnLight');
    P.box(-0.38, 0.15, 0.28, 0.38, 0.88, 0.3, 'furnLight');
    for (const y of [1.3, 0.5]) P.box(0.26, y - 0.08, 0.3, 0.3, y + 0.08, 0.34, 'brass');
    legs(P, 0.8, 0.56, 0.08, 0.03, 'iron', 0.05, 4);
    ctx.meat(P.point(0, 1.75, 0));
  } },
  butcherBlock: { w: 0.85, d: 0.85, h: 0.9, build(P, r, ctx) {
    P.box(-0.42, 0.55, -0.42, 0.42, 0.9, 0.42, 'furnLight');
    legs(P, 0.84, 0.84, 0.55, 0.05, 'oldWood', 0.08, 4);
    P.box(-0.2, 0.9, -0.12, 0.15, 0.92, 0.1, 'meat');
    P.box(0.15, 0.9, 0.1, 0.35, 0.91, 0.14, 'metal');
    ctx.meat(P.point(-0.05, 0.92, 0));
  } },

  // ============================================================== salle de bain
  bathtub: { w: 1.75, d: 0.82, h: 0.72, wall: true, build(P, r, ctx) {
    const g = new THREE.CylinderGeometry(0.5, 0.46, 0.55, 18, 1, true);
    g.scale(1.7, 1, 0.8); g.translate(0, 0.42, 0);
    P.geom('porcelainIn', g);
    P.geom('porcelain', new THREE.TorusGeometry(0.5, 0.025, 4, 18).scale(1.7, 0.8, 1).rotateX(Math.PI / 2).translate(0, 0.695, 0));
    const bottom = new THREE.CircleGeometry(0.46, 18).scale(1.7, 0.8, 1).rotateX(-Math.PI / 2).translate(0, 0.16, 0);
    P.geom('porcelainIn', bottom);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.sphere(sx * 0.62, 0.08, sz * 0.24, 0.07, 'brass', 6, 1.2);
    P.cyl(-0.78, 0.6, 0, 0.02, 0.35, 'brass', 5);
    P.box(-0.8, 0.93, -0.02, -0.68, 0.96, 0.02, 'brass');
    if (ctx.ritual) {
      const liquid = new THREE.CircleGeometry(0.47, 18).scale(1.65, 0.78, 1).rotateX(-Math.PI / 2).translate(0, 0.58, 0);
      P.geom('blood', liquid);
      ctx.ritualTub(P.point(0, 0.5, 0), P.angle);
    } else if (r.chance(0.5)) {
      P.geom('blood', new THREE.CircleGeometry(0.44, 18).scale(1.65, 0.78, 1).rotateX(-Math.PI / 2).translate(0, 0.2, 0));
    }
  } },
  toilet: { w: 0.5, d: 0.72, h: 1.9, wall: true, build(P) {
    P.cyl(0, 0, 0.08, 0.13, 0.32, 'porcelain', 10, 0.16);
    P.geom('porcelain', new THREE.CylinderGeometry(0.2, 0.18, 0.1, 12).scale(1, 1, 1.3).translate(0, 0.37, 0.12));
    P.geom('black', new THREE.CircleGeometry(0.15, 12).scale(1, 1.25, 1).rotateX(-Math.PI / 2).translate(0, 0.421, 0.12));
    P.box(-0.2, 0.3, -0.36, 0.2, 0.42, -0.1, 'porcelain');
    P.box(-0.22, 1.6, -0.36, 0.22, 1.9, -0.18, 'porcelain');
    P.cyl(0.18, 0.42, -0.3, 0.015, 1.2, 'metal', 4);
    P.box(0.17, 1.2, -0.24, 0.19, 1.6, -0.22, 'iron');
  } },
  washstand: { w: 0.65, d: 0.5, h: 0.9, wall: true, build(P) {
    P.cyl(0, 0, -0.05, 0.08, 0.72, 'porcelain', 8, 0.06);
    P.box(-0.32, 0.72, -0.25, 0.32, 0.88, 0.22, 'porcelain');
    P.geom('porcelainIn', new THREE.CylinderGeometry(0.22, 0.16, 0.1, 12).translate(0, 0.84, 0));
    P.cyl(0, 0.88, -0.2, 0.012, 0.14, 'brass', 5);
  } },
  towelRack: { w: 0.7, d: 0.3, h: 0.95, wall: true, build(P) {
    for (const sx of [-1, 1]) P.box(sx * 0.33 - 0.015, 0, -0.03, sx * 0.33 + 0.015, 0.95, 0.03, 'brass');
    P.box(-0.33, 0.9, -0.012, 0.33, 0.92, 0.012, 'brass');
    P.box(-0.25, 0.35, -0.03, 0.25, 0.92, 0.03, 'linen');
  } },

  // ============================================================== salon, prestige
  fireplace: { w: 1.9, d: 0.6, h: 1.45, wall: true, tall: true, build(P, r, ctx) {
    P.box(-0.95, 0, -0.3, -0.5, 1.25, 0.3, 'marble');
    P.box(0.5, 0, -0.3, 0.95, 1.25, 0.3, 'marble');
    P.box(-0.5, 0.9, -0.3, 0.5, 1.25, 0.3, 'marble');
    P.box(-1.0, 1.25, -0.32, 1.0, 1.32, 0.36, 'marble');
    P.box(-0.5, 0, -0.3, 0.5, 0.05, 0.3, 'coal');
    P.box(-0.5, 0.05, -0.3, 0.5, 0.9, -0.26, 'black');
    P.box(-0.5, 0, 0.3, 0.5, 0.03, 0.6, 'marble');
    for (let k = 0; k < 3; k++) P.cyl(-0.2 + k * 0.2, 0.05, 0, 0.05, 0.08, 'oldWood', 5);
    for (const x of [-0.7, 0.7]) P.cyl(x, 1.32, 0, 0.04, 0.18, 'brass', 6, 0.02);
    P.box(-0.15, 1.32, -0.1, 0.15, 1.6, 0.05, 'furnDark');
    P.cyl(0, 1.45, 0.05, 0.09, 0.01, 'porcelain', 10);
  } },
  grandfatherClock: { w: 0.55, d: 0.38, h: 2.15, wall: true, tall: true, build(P) {
    P.box(-0.27, 0, -0.19, 0.27, 0.35, 0.19, 'furnDark');
    P.box(-0.2, 0.35, -0.15, 0.2, 1.5, 0.15, 'furnWood');
    P.box(-0.27, 1.5, -0.19, 0.27, 2.0, 0.19, 'furnDark');
    P.box(-0.3, 2.0, -0.21, 0.3, 2.15, 0.21, 'furnWood');
    P.cyl(0, 1.58, 0.19, 0.18, 0.005, 'porcelain', 14);
    P.geom('porcelain', new THREE.CircleGeometry(0.17, 14).translate(0, 1.75, 0.195));
    P.box(-0.004, 1.75, 0.2, 0.004, 1.88, 0.205, 'black');
    P.box(-0.004, 1.7, 0.2, 0.06, 1.756, 0.205, 'black');
    P.panel(-0.14, 0.5, 0.14, 1.4, 0.152, 'glass', [0, 0, 1, 0, 1, 1, 0, 1]);
    P.cyl(0, 0.7, 0.1, 0.07, 0.01, 'brass', 10);
    P.box(-0.006, 0.71, 0.09, 0.006, 1.3, 0.1, 'brass');
  } },
  piano: { w: 1.55, d: 0.65, h: 1.3, wall: true, tall: true, build(P) {
    P.box(-0.77, 0, -0.32, 0.77, 1.3, -0.05, 'furnDark');
    P.box(-0.77, 0.65, -0.05, 0.77, 0.78, 0.22, 'furnDark');
    P.box(-0.7, 0.78, -0.05, 0.7, 0.8, 0.18, 'porcelain');
    for (let k = 0; k < 36; k++) { if ([1, 3, 6, 8, 10].includes(k % 12)) continue; }
    for (let k = 0; k < 24; k++) P.box(-0.68 + k * 0.058, 0.8, -0.03, -0.66 + k * 0.058, 0.82, 0.08, 'black');
    for (const sx of [-1, 1]) P.box(sx * 0.74 - 0.03, 0, -0.05, sx * 0.74 + 0.03, 0.78, 0.28, 'furnDark');
    P.box(-0.6, 0.95, -0.07, 0.6, 1.25, -0.04, 'furnWood');
    P.box(-0.3, 0.82, -0.08, 0.3, 1.1, -0.06, 'sheet');
  } },
  billiard: { w: 2.7, d: 1.5, h: 0.85, build(P, r, ctx) {
    P.box(-1.35, 0.68, -0.75, 1.35, 0.85, 0.75, 'furnDark');
    P.box(-1.22, 0.85, -0.62, 1.22, 0.86, 0.62, 'velvetGreen');
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) P.cyl(sx * 1.22, 0.85, sz * 0.62, 0.05, 0.012, 'black', 8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.cyl(sx * 1.1, 0, sz * 0.55, 0.09, 0.68, 'furnDark', 8, 0.06);
    for (let k = 0; k < 6; k++) P.sphere(r.range(-0.9, 0.9), 0.89, r.range(-0.45, 0.45), 0.03, k === 0 ? 'porcelain' : 'velvetRed', 6);
    P.box(-0.8, 0.86, 0.3, 0.6, 0.875, 0.32, 'furnLight');
    ctx.meat(P.point(0.3, 0.86, 0));
  } },
  altar: { w: 2.1, d: 0.9, h: 1.05, wall: true, build(P, r, ctx) {
    P.box(-1.0, 0, -0.42, 1.0, 1.0, 0.42, 'marble');
    P.box(-1.05, 1.0, -0.45, 1.05, 1.05, 0.45, 'marble');
    P.box(-0.95, 0.4, 0.42, 0.95, 1.06, 0.47, 'velvetRed');
    P.box(-0.06, 1.05, -0.3, 0.06, 1.75, -0.2, 'brass');
    P.box(-0.25, 1.48, -0.3, 0.25, 1.58, -0.2, 'brass');
    ctx.onTopItem?.('candelabra', -0.7, 1.05);
    ctx.onTopItem?.('candelabra', 0.7, 1.05);
    P.box(-0.25, 1.05, 0.05, 0.25, 1.09, 0.3, 'meat');
    ctx.meat(P.point(0, 1.05, 0.15));
  } },
  lectern: { w: 0.6, d: 0.5, h: 1.2, build(P) {
    P.box(-0.25, 0, -0.2, 0.25, 0.06, 0.2, 'furnDark');
    P.box(-0.06, 0.06, -0.06, 0.06, 1.05, 0.06, 'furnDark');
    P.geom('furnWood', new THREE.BoxGeometry(0.55, 0.05, 0.42).rotateX(0.35).translate(0, 1.12, 0));
    P.geom('sheet', new THREE.BoxGeometry(0.4, 0.03, 0.3).rotateX(0.35).translate(0, 1.16, 0.01));
  } },
  bust: { w: 0.5, d: 0.5, h: 1.75, build(P) {
    P.cyl(0, 0, 0, 0.2, 0.12, 'marble', 8);
    P.cyl(0, 0.12, 0, 0.13, 1.0, 'marble', 8, 0.11);
    P.box(-0.2, 1.12, -0.2, 0.2, 1.18, 0.2, 'marble');
    P.geom('marble', new THREE.CylinderGeometry(0.1, 0.2, 0.25, 8).translate(0, 1.3, 0));
    P.sphere(0, 1.58, 0.02, 0.13, 'marble', 8, 1.25);
  } },
  plant: { w: 0.55, d: 0.55, h: 1.3, build(P, r) {
    P.cyl(0, 0, 0, 0.18, 0.4, 'rust', 8, 0.24);
    P.cyl(0, 0.38, 0, 0.21, 0.02, 'dirt', 8);
    for (let k = 0; k < 5; k++) {
      const a = r.next() * 6.28, l = r.range(0.5, 0.9);
      P.geom('leaves', new THREE.ConeGeometry(0.04, l, 3).rotateZ(Math.cos(a) * 0.4).rotateX(Math.sin(a) * 0.4).translate(Math.cos(a) * 0.05, 0.4 + l / 2, Math.sin(a) * 0.05));
    }
  } },
  coatRack: { w: 0.5, d: 0.5, h: 1.85, build(P, r) {
    P.cyl(0, 0, 0, 0.025, 1.85, 'furnDark', 6);
    for (let k = 0; k < 3; k++) { const a = k * 2.094; P.geom('furnDark', new THREE.BoxGeometry(0.04, 0.03, 0.4).rotateY(a).translate(Math.sin(a) * 0.18, 0.02, Math.cos(a) * 0.18)); }
    for (let k = 0; k < 4; k++) { const a = k * 1.57; P.sphere(Math.sin(a) * 0.1, 1.72, Math.cos(a) * 0.1, 0.03, 'brass', 5); }
    if (r.chance(0.7)) P.cyl(0.08, 1.05, 0.05, 0.16, 0.65, 'velvetGreen', 6, 0.1);
  } },
  gramophone: { w: 0.5, d: 0.5, h: 1.2, build(P) {
    P.box(-0.25, 0, -0.25, 0.25, 0.75, 0.25, 'furnDark');
    P.box(-0.2, 0.75, -0.2, 0.2, 0.9, 0.2, 'furnWood');
    P.cyl(0, 0.9, 0, 0.16, 0.01, 'black', 12);
    P.geom('brass', new THREE.ConeGeometry(0.2, 0.4, 10, 1, true).rotateX(-1.2).translate(0.05, 1.08, 0.12));
  } },
  harpsichordStool: { w: 0.4, d: 0.4, h: 0.5, build(P) {
    P.cyl(0, 0.42, 0, 0.18, 0.08, 'velvetRed', 10); legs(P, 0.34, 0.34, 0.42, 0.02, 'furnDark', 0.03, 4);
  } },
  globe: { w: 0.55, d: 0.55, h: 1.05, build(P) {
    P.cyl(0, 0, 0, 0.05, 0.75, 'furnDark', 6); legs(P, 0.5, 0.5, 0.06, 0.03, 'furnDark', 0.05, 4);
    P.geom('brass', new THREE.TorusGeometry(0.25, 0.012, 4, 16).translate(0, 0.98, 0));
    P.sphere(0, 0.98, 0, 0.22, 'paintings', 10);
  } },
  covered: { w: 1.3, d: 0.9, h: 1.2, build(P, r) {
    // meuble recouvert d'un drap : forme irrégulière
    const g = new THREE.SphereGeometry(0.6, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0, p.getY(i)) * r.range(1.4, 2.0) + Math.random() * 0.04);
    g.computeVertexNormals(); g.scale(1.05, 1, 0.75);
    P.geom('sheet', g);
    P.cyl(0, 0, 0, 0.62, 0.06, 'sheet', 9, 0.62, true);
  } },
  rockingHorse: { w: 0.9, d: 0.35, h: 0.8, build(P) {
    P.geom('furnLight', new THREE.TorusGeometry(0.5, 0.025, 4, 12, 1.2).rotateZ(Math.PI + 0.97).translate(0, 0.5, -0.12));
    P.geom('furnLight', new THREE.TorusGeometry(0.5, 0.025, 4, 12, 1.2).rotateZ(Math.PI + 0.97).translate(0, 0.5, 0.12));
    for (const x of [-0.25, 0.25]) for (const z of [-0.1, 0.1]) P.box(x - 0.02, 0.05, z - 0.02, x + 0.02, 0.42, z + 0.02, 'furnLight');
    P.box(-0.32, 0.42, -0.1, 0.25, 0.6, 0.1, 'furnLight');
    P.box(0.22, 0.5, -0.06, 0.4, 0.78, 0.06, 'furnLight');
    P.box(0.32, 0.7, -0.055, 0.5, 0.78, 0.055, 'furnLight');
  } },
  toyBox: { w: 0.8, d: 0.45, h: 0.5, wall: true, build(P, r) {
    P.box(-0.4, 0, -0.22, 0.4, 0.45, 0.22, 'velvetRed');
    P.box(-0.41, 0.45, -0.23, 0.41, 0.5, 0.23, 'furnLight');
    P.sphere(-0.1, 0.62, 0, 0.1, 'linen', 6); P.sphere(-0.1, 0.78, 0, 0.07, 'porcelain', 6);
  } },

  // ============================================================== cave, boucherie
  meatHooks: { w: 2.2, d: 0.6, h: 2.4, collide: 'low', build(P, r, ctx) {
    const top = Math.min(ctx.ceil || 2.6, 2.5);
    P.box(-1.1, top - 0.08, -0.03, 1.1, top - 0.04, 0.03, 'rust');
    for (const sx of [-1, 1]) P.box(sx * 1.1 - 0.03, top - 0.3, -0.03, sx * 1.1 + 0.03, top, 0.03, 'rust');
    const n = r.int(2, 4);
    for (let k = 0; k < n; k++) {
      const x = -0.8 + (1.6 * k) / Math.max(1, n - 1);
      P.box(x - 0.005, top - 0.38, -0.005, x + 0.005, top - 0.05, 0.005, 'metal');
      const len = r.range(0.7, 1.1);
      P.geom('meat', new THREE.CylinderGeometry(0.13, 0.2, len, 7).translate(x, top - 0.38 - len / 2, 0));
      P.geom('flesh', new THREE.CylinderGeometry(0.05, 0.08, 0.3, 5).translate(x + 0.08, top - 0.38 - len - 0.1, 0));
      ctx.meat(P.point(x, top - 0.38 - len / 2, 0.2));
    }
  } },
  workbench: { w: 1.8, d: 0.75, h: 0.92, wall: true, build(P, r, ctx) {
    P.box(-0.9, 0.85, -0.37, 0.9, 0.92, 0.37, 'oldWood');
    legs(P, 1.8, 0.74, 0.85, 0.045, 'oldWood', 0.06, 4);
    P.box(-0.85, 0.2, -0.33, 0.85, 0.24, 0.33, 'oldWood');
    P.box(-0.9, 0.92, -0.37, 0.9, 1.6, -0.34, 'oldWood');
    for (let k = 0; k < 5; k++) P.box(-0.7 + k * 0.3, 1.2, -0.34, -0.66 + k * 0.3, 1.45, -0.3, 'metal');
    P.box(0.3, 0.92, -0.1, 0.6, 1.02, 0.1, 'iron');
    ctx.meat(P.point(-0.3, 0.92, 0.1));
  } },
  boiler: { w: 1.3, d: 1.3, h: 2.2, tall: true, build(P, r, ctx) {
    P.cyl(0, 0, 0, 0.55, 1.8, 'rust', 12);
    P.cyl(0, 1.8, 0, 0.55, 0.25, 'rust', 12, 0.2);
    P.box(-0.25, 0.25, 0.5, 0.25, 0.6, 0.58, 'iron');
    P.cyl(0, 2.05, 0, 0.1, (ctx.ceil || 2.6) - 2.05, 'iron', 6);
    for (const y of [0.5, 1.3]) P.geom('iron', new THREE.TorusGeometry(0.56, 0.02, 4, 12).rotateX(Math.PI / 2).translate(0, y, 0));
    P.cyl(0.35, 1.2, 0.45, 0.08, 0.02, 'porcelain', 10);
  } },
  coalPile: { w: 1.4, d: 1.2, h: 0.7, collide: 'low', build(P, r) {
    const g = new THREE.ConeGeometry(0.7, 0.7, 7, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + (Math.random() - 0.5) * 0.08);
    g.computeVertexNormals(); g.translate(0, 0.35, 0); g.scale(1, 1, 0.85);
    P.geom('coal', g);
  } },
  chains: { w: 1.0, d: 0.1, h: 1.2, wallDeco: true, y: 1.3, collide: false, build(P, r) {
    for (const x of [-0.35, 0.35]) {
      P.box(x - 0.04, 0.3, -0.05, x + 0.04, 0.38, -0.02, 'iron');
      for (let k = 0; k < 8; k++) P.geom('iron', new THREE.TorusGeometry(0.025, 0.007, 3, 6).rotateY(k % 2 ? 1.57 : 0).translate(x, 0.28 - k * 0.045, -0.02));
      P.geom('iron', new THREE.TorusGeometry(0.06, 0.012, 3, 8).rotateX(1.57).translate(x, -0.1, 0));
    }
  } },
  bucket: { w: 0.35, d: 0.35, h: 0.35, collide: false, build(P, r) {
    P.cyl(0, 0, 0, 0.12, 0.3, 'metal', 8, 0.15, true);
    P.cyl(0, 0.0, 0, 0.12, 0.01, 'metal', 8);
    if (r.chance(0.5)) P.cyl(0, 0.2, 0, 0.14, 0.01, 'blood', 8);
  } },
  washtub: { w: 1.0, d: 0.7, h: 0.75, build(P, r, ctx) {
    P.geom('metal', new THREE.CylinderGeometry(0.45, 0.38, 0.45, 12, 1, true).scale(1, 1, 0.7).translate(0, 0.5, 0));
    P.geom('metal', new THREE.CircleGeometry(0.38, 12).scale(1, 0.7, 1).rotateX(-Math.PI / 2).translate(0, 0.28, 0));
    legs(P, 0.75, 0.5, 0.3, 0.02, 'iron', 0.05, 4);
    ctx.meat(P.point(0, 0.3, 0));
  } },
  clothesline: { w: 2.4, d: 0.3, h: 2.0, collide: false, build(P, r) {
    for (const sx of [-1, 1]) P.cyl(sx * 1.15, 0, 0, 0.025, 1.9, 'oldWood', 5);
    P.box(-1.15, 1.8, -0.004, 1.15, 1.808, 0.004, 'linen');
    for (let k = 0; k < 3; k++) P.box(-0.8 + k * 0.6, 1.1 + r.next() * 0.2, -0.01, -0.4 + k * 0.6, 1.8, 0.01, r.chance(0.3) ? 'blood' : 'sheet');
  } },

  // ============================================================== grange, extérieur
  hayBale: { w: 1.2, d: 0.55, h: 0.45, build(P, r, ctx) {
    P.box(-0.6, 0, -0.27, 0.6, 0.45, 0.27, 'hay');
    for (const x of [-0.3, 0.3]) P.box(x - 0.01, -0.005, -0.28, x + 0.01, 0.455, 0.28, 'oldWood');
    ctx.meat(P.point(0, 0.45, 0));
  } },
  hayStack: { w: 2.5, d: 1.2, h: 1.4, build(P, r, ctx) {
    for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) for (let z = 0; z < 2; z++) {
      if (y === 2 && r.chance(0.5)) continue;
      P.box(-1.2 + x * 1.2, y * 0.46, -0.55 + z * 0.55, -0.02 + x * 1.2, y * 0.46 + 0.45, -0.01 + z * 0.55, 'hay');
    }
    ctx.meat(P.point(0, 1.4, 0));
  } },
  stall: { w: 3.0, d: 2.6, h: 1.4, collide: 'none', build(P, r, ctx) {
    // box d'animal : deux cloisons et un abreuvoir, contre le mur
    for (const sx of [-1, 1]) {
      P.box(sx * 1.5 - 0.04, 0, -1.3, sx * 1.5 + 0.04, 1.4, 1.3, 'oldWood', true);
      P.cyl(sx * 1.5, 0, 1.3, 0.07, 1.6, 'oldWood', 6);
    }
    P.box(-1.2, 0, -1.25, 0.2, 0.5, -0.8, 'oldWood', true);
    P.box(-1.15, 0.38, -1.2, 0.15, 0.42, -0.85, 'blood');
    P.box(0.5, 0, -1.2, 1.4, 0.06, 0.6, 'hay');
    ctx.meat(P.point(0.8, 0.06, -0.3));
  } },
  cart: { w: 2.6, d: 1.4, h: 1.2, build(P, r, ctx) {
    P.box(-1.0, 0.55, -0.6, 1.0, 0.62, 0.6, 'oldWood');
    for (const sz of [-1, 1]) P.box(-1.0, 0.62, sz * 0.6 - 0.03, 1.0, 0.95, sz * 0.6 + 0.03, 'oldWood');
    P.box(-1.0, 0.62, -0.6, -0.96, 0.95, 0.6, 'oldWood');
    for (const sz of [-1, 1]) {
      P.geom('oldWood', new THREE.TorusGeometry(0.45, 0.04, 4, 12).translate(0, 0.45, sz * 0.7));
      for (let k = 0; k < 6; k++) P.geom('oldWood', new THREE.BoxGeometry(0.03, 0.85, 0.03).rotateZ(k * 0.524).translate(0, 0.45, sz * 0.7));
    }
    P.box(1.0, 0.55, -0.4, 2.0, 0.6, -0.35, 'oldWood'); P.box(1.0, 0.55, 0.35, 2.0, 0.6, 0.4, 'oldWood');
    ctx.meat(P.point(0, 0.62, 0));
  } },
  ladder: { w: 0.55, d: 0.2, h: 3.2, wall: true, collide: false, build(P) {
    for (const sx of [-1, 1]) P.geom('oldWood', new THREE.BoxGeometry(0.05, 3.3, 0.05).rotateX(-0.12).translate(sx * 0.24, 1.62, 0.1));
    for (let k = 0; k < 10; k++) P.geom('oldWood', new THREE.BoxGeometry(0.48, 0.03, 0.04).translate(0, 0.25 + k * 0.3, 0.13 - k * 0.036));
  } },
  tools: { w: 1.2, d: 0.1, h: 1.6, wallDeco: true, y: 1.0, collide: false, build(P) {
    P.box(-0.6, 0.5, -0.05, 0.6, 0.55, -0.02, 'oldWood');
    P.geom('oldWood', new THREE.BoxGeometry(0.03, 1.4, 0.03).translate(-0.4, 0.0, -0.01));
    P.box(-0.48, -0.72, -0.02, -0.32, -0.62, 0.0, 'metal');
    P.geom('oldWood', new THREE.BoxGeometry(0.03, 1.2, 0.03).translate(0.0, -0.05, -0.01));
    for (let k = -1; k <= 1; k++) P.box(k * 0.05 - 0.006, -0.9, -0.02, k * 0.05 + 0.006, -0.65, 0.0, 'metal');
    P.geom('oldWood', new THREE.BoxGeometry(0.03, 0.8, 0.03).translate(0.4, 0.1, -0.01));
    P.geom('rust', new THREE.TorusGeometry(0.18, 0.02, 3, 10, 3.1).rotateZ(2.4).translate(0.42, 0.45, -0.01));
  } },
  trough: { w: 2.0, d: 0.6, h: 0.55, build(P) {
    P.box(-1.0, 0.1, -0.3, 1.0, 0.55, -0.26, 'oldWood'); P.box(-1.0, 0.1, 0.26, 1.0, 0.55, 0.3, 'oldWood');
    P.box(-1.0, 0.1, -0.3, -0.96, 0.55, 0.3, 'oldWood'); P.box(0.96, 0.1, -0.3, 1.0, 0.55, 0.3, 'oldWood');
    P.box(-0.96, 0.1, -0.26, 0.96, 0.14, 0.26, 'oldWood'); P.box(-0.95, 0.14, -0.25, 0.95, 0.4, 0.25, 'blood');
    legs(P, 1.9, 0.55, 0.1, 0.04, 'oldWood', 0.08, 4);
  } },
  coffin: { w: 0.75, d: 2.0, h: 0.6, build(P, r, ctx) {
    const s = new THREE.Shape([[-0.25, -1], [0.25, -1], [0.37, 0.45], [0.27, 1], [-0.27, 1], [-0.37, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.5, 0);
    P.geom('furnDark', g);
    P.geom('furnWood', new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.6, 0));
    ctx.meat(P.point(0, 0.6, 0));
  } },

  // ============================================================== décor mural
  painting: { w: 1.05, d: 0.08, h: 1.1, wallDeco: true, y: 1.65, collide: false, build(P, r) {
    const big = r.chance(0.35), w = big ? 0.45 : r.range(0.25, 0.35), h = big ? 0.6 : r.range(0.32, 0.45), k = r.int(0, 3);
    const u0 = (k % 2) * 0.5, v0 = k < 2 ? 0.5 : 0;
    P.box(-w - 0.07, -h - 0.07, -0.05, w + 0.07, h + 0.07, -0.02, 'brass');
    P.panel(-w, -h, w, h, -0.015, 'paintings', [u0, v0, u0 + 0.5, v0, u0 + 0.5, v0 + 0.5, u0, v0 + 0.5]);
    P.geom('brass', new THREE.BoxGeometry(2 * w + 0.14, 0.05, 0.03).translate(0, h + 0.05, -0.02));
  } },
  mirror: { w: 0.7, d: 0.06, h: 1.0, wallDeco: true, y: 1.55, collide: false, build(P) {
    P.box(-0.35, -0.5, -0.05, 0.35, 0.5, -0.03, 'furnWood');
    P.panel(-0.3, -0.45, 0.3, 0.45, -0.025, 'mirror', [0, 0, 1, 0, 1, 1, 0, 1]);
  } },
  trophy: { w: 0.8, d: 0.5, h: 0.9, wallDeco: true, y: 2.1, collide: false, build(P, r) {
    P.geom('furnWood', new THREE.CylinderGeometry(0.22, 0.22, 0.04, 8).rotateX(Math.PI / 2).translate(0, 0, -0.03));
    P.geom('leather', new THREE.ConeGeometry(0.1, 0.4, 6).rotateX(Math.PI / 2 + 0.3).translate(0, -0.05, 0.18));
    P.sphere(0, 0.02, 0.06, 0.13, 'leather', 6, 1.1);
    for (const sx of [-1, 1]) {
      P.geom('porcelain', new THREE.CylinderGeometry(0.012, 0.02, 0.45, 4).rotateZ(-sx * 0.6).translate(sx * 0.17, 0.3, 0.02));
      P.geom('porcelain', new THREE.CylinderGeometry(0.01, 0.015, 0.2, 4).rotateZ(sx * 0.2).translate(sx * 0.28, 0.48, 0.02));
      P.geom('porcelain', new THREE.CylinderGeometry(0.01, 0.015, 0.18, 4).rotateZ(-sx * 1.2).translate(sx * 0.12, 0.4, 0.02));
    }
    P.sphere(-0.05, 0.05, 0.16, 0.015, 'black', 4); P.sphere(0.05, 0.05, 0.16, 0.015, 'black', 4);
  } },
  cross: { w: 0.6, d: 0.06, h: 1.0, wallDeco: true, y: 1.9, collide: false, build(P) {
    P.box(-0.04, -0.5, -0.05, 0.04, 0.5, -0.01, 'furnDark');
    P.box(-0.28, 0.12, -0.05, 0.28, 0.2, -0.01, 'furnDark');
  } },
  wallShelf: { w: 1.0, d: 0.25, h: 0.4, wallDeco: true, y: 1.4, collide: false, build(P, r, ctx) {
    P.box(-0.5, 0, -0.06, 0.5, 0.03, 0.2, 'oldWood');
    for (const x of [-0.4, 0.4]) P.box(x - 0.015, -0.15, -0.06, x + 0.015, 0.0, 0.12, 'iron');
    for (let k = 0; k < 4; k++) P.cyl(-0.35 + k * 0.23, 0.03, 0.06, 0.05, r.range(0.1, 0.22), r.chance(0.5) ? 'porcelain' : 'goods', 7);
  } },
  wallClock: { w: 0.4, d: 0.06, h: 0.4, wallDeco: true, y: 2.0, collide: false, build(P) {
    P.geom('furnDark', new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14).rotateX(Math.PI / 2).translate(0, 0, -0.04));
    P.geom('porcelain', new THREE.CircleGeometry(0.17, 14).translate(0, 0, -0.012));
    P.box(-0.005, 0, -0.012, 0.005, 0.13, -0.008, 'black'); P.box(0, -0.005, -0.012, 0.09, 0.005, -0.008, 'black');
  } },
};

// Tapis (pas de collision) : u0/v0 choisissent un des 4 motifs
export function rug(P, w, d, k, y = 0.005) {
  const u0 = (k % 2) * 0.5, v0 = Math.floor(k / 2) % 2 ? 0 : 0.5;
  P.flatQuad(-w / 2, -d / 2, w / 2, d / 2, y, 'rugs', [u0, v0, u0 + 0.5, v0, u0 + 0.5, v0 + 0.5, u0, v0 + 0.5]);
}

// Tapis de couloir : bande répétée
export function runner(P, w, d, y = 0.005) {
  const rep = Math.max(1, Math.round(d / w));
  P.flatQuad(-w / 2, -d / 2, w / 2, d / 2, y, 'carpet', [0, 0, 1, 0, 1, rep, 0, rep]);
}

// Le cadavre du rituel (provisoire, en attendant un vrai modèle)
export function makeCorpse(materials) {
  const g = new THREE.Group();
  const part = (geo, x, y, z, rx = 0, ry = 0, rz = 0, mat = materials.flesh) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    g.add(m); return m;
  };
  const torso = part(new THREE.CylinderGeometry(0.17, 0.15, 0.62, 8).rotateZ(Math.PI / 2), 0, 0.02, 0);
  for (let k = 0; k < 5; k++) part(new THREE.TorusGeometry(0.16, 0.012, 3, 8, Math.PI).rotateY(Math.PI / 2), -0.2 + k * 0.08, 0.06, 0, 0, 0, 0, materials.porcelain);
  part(new THREE.SphereGeometry(0.12, 8, 6).scale(1, 0.9, 1.1), 0.46, 0.12, 0, 0, 0, 0.5);
  part(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 6).rotateZ(Math.PI / 2), 0.34, 0.08, 0);
  part(new THREE.CylinderGeometry(0.045, 0.035, 0.55, 6).rotateZ(1.4), 0.08, 0.06, 0.22, 0.3);
  part(new THREE.CylinderGeometry(0.045, 0.035, 0.5, 6).rotateZ(1.7), 0.02, 0.0, -0.21);
  part(new THREE.CylinderGeometry(0.07, 0.045, 0.75, 6).rotateZ(Math.PI / 2 + 0.05), -0.62, -0.02, 0.09, 0, 0, 0, materials.meat);
  part(new THREE.CylinderGeometry(0.07, 0.045, 0.7, 6).rotateZ(Math.PI / 2 - 0.08), -0.6, -0.04, -0.1);
  part(new THREE.SphereGeometry(0.02, 4, 3), 0.55, 0.16, 0.05, 0, 0, 0, materials.black);
  part(new THREE.SphereGeometry(0.02, 4, 3), 0.55, 0.16, -0.05, 0, 0, 0, materials.black);
  g.update = (t) => { torso.scale.set(1, 1 + Math.sin(t * 0.7) * 0.04, 1 + Math.sin(t * 0.7) * 0.04); };
  return g;
}
