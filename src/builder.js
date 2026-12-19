// Assemblage de la géométrie : toutes les faces sont regroupées par matériau
// (quelques dizaines de maillages pour toute la carte) + boîtes de collision.
import * as THREE from 'three';

export const DIRS = {
  px: [1, 0, 0], nx: [-1, 0, 0], py: [0, 1, 0], ny: [0, -1, 0], pz: [0, 0, 1], nz: [0, 0, -1],
};
const AXES = {
  px: [[0, 0, -1], [0, 1, 0]], nx: [[0, 0, 1], [0, 1, 0]],
  py: [[1, 0, 0], [0, 0, -1]], ny: [[1, 0, 0], [0, 0, 1]],
  pz: [[1, 0, 0], [0, 1, 0]], nz: [[-1, 0, 0], [0, 1, 0]],
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();

export class Builder {
  constructor(scale) {
    this.scale = scale;          // nom de matériau → [m, m] par répétition de texture
    this.buckets = new Map();
    this.colliders = [];
  }

  bucket(mat) {
    let b = this.buckets.get(mat);
    if (!b) { b = { pos: [], nor: [], uv: [], idx: [] }; this.buckets.set(mat, b); }
    return b;
  }

  // Une face d'une boîte alignée sur les axes, UV calés sur le monde (textures continues)
  face(mat, min, max, dir) {
    if (!mat) return;
    const n = DIRS[dir], [u, v] = AXES[dir];
    const c = [0, 1, 2].map((k) => (min[k] + max[k]) / 2 + n[k] * (max[k] - min[k]) / 2);
    const h = [0, 1, 2].map((k) => (max[k] - min[k]) / 2);
    const hu = Math.abs(dot(u, h)), hv = Math.abs(dot(v, h));
    if (hu < 1e-6 || hv < 1e-6) return;
    const b = this.bucket(mat), base = b.pos.length / 3, [su0, sv0] = this.scale(mat);
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 1, 2].map((k) => c[k] + u[k] * su * hu + v[k] * sv * hv);
      b.pos.push(p[0], p[1], p[2]); b.nor.push(n[0], n[1], n[2]);
      b.uv.push(dot(p, u) / su0, dot(p, v) / sv0);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // mat : nom, ou fonction (dir) → nom (null = pas de face)
  box(min, max, mat, { skip = null, collide = false } = {}) {
    for (const dir in DIRS) {
      if (skip && skip.includes(dir)) continue;
      this.face(typeof mat === 'function' ? mat(dir) : mat, min, max, dir);
    }
    if (collide) this.collider(min, max);
  }

  // Quadrilatère libre avec UV imposés (tableaux, tapis...)
  quad(mat, p0, p1, p2, p3, uv) {
    const b = this.bucket(mat), base = b.pos.length / 3;
    const e1 = new THREE.Vector3().subVectors(p1, p0), e2 = new THREE.Vector3().subVectors(p2, p0);
    const n = e1.cross(e2).normalize();
    for (const [k, p] of [p0, p1, p2, p3].entries()) {
      b.pos.push(p.x, p.y, p.z); b.nor.push(n.x, n.y, n.z); b.uv.push(uv[k * 2], uv[k * 2 + 1]);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Géométrie Three.js quelconque (cylindres, cônes...) placée par une matrice
  geom(mat, geometry, matrix, uvScale = 1) {
    const g = geometry.index ? geometry : geometry;
    const b = this.bucket(mat), base = b.pos.length / 3;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    _nm.getNormalMatrix(matrix);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(matrix);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      b.pos.push(_v.x, _v.y, _v.z); b.nor.push(_n.x, _n.y, _n.z);
      b.uv.push(U ? U.getX(i) * uvScale : 0, U ? U.getY(i) * uvScale : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) b.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) b.idx.push(base + i);
  }

  collider(min, max) {
    this.colliders.push(new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)));
  }

  build(materials, group) {
    for (const [mat, b] of this.buckets) {
      if (!b.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setIndex(b.idx);
      g.computeBoundingSphere();
      const m = materials[mat];
      if (!m) { console.warn('Matériau inconnu :', mat); continue; }
      const mesh = new THREE.Mesh(g, m);
      const see = m.transparent || m.isMeshBasicMaterial;
      mesh.castShadow = !see;
      mesh.receiveShadow = !see;
      mesh.name = mat;
      group.add(mesh);
    }
  }
}

// Place un objet dans le monde : coordonnées locales centrées (x, z), y = 0 au sol,
// l'avant de l'objet regarde vers +z local. rot = quarts de tour (0..3).
export class Placer {
  constructor(B, x, y, z, rot = 0, yaw = 0) {
    this.B = B; this.x = x; this.y = y; this.z = z; this.rot = rot & 3;
    this.angle = this.rot * Math.PI / 2 + yaw;
    this.c = Math.round(Math.cos(this.angle) * 1e6) / 1e6;
    this.s = Math.round(Math.sin(this.angle) * 1e6) / 1e6;
    this.free = yaw !== 0;  // rotation libre : les boîtes deviennent des géométries tournées
    this.matrix = new THREE.Matrix4().makeRotationY(this.angle).setPosition(x, y, z);
  }

  w(lx, lz) {   // local → monde (x, z)
    return [this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c];
  }

  box(x0, y0, z0, x1, y1, z1, mat, collide = false) {
    if (this.free) {
      const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      this.B.geom(mat, g, this.matrix, Math.max(x1 - x0, z1 - z0, y1 - y0));
      if (collide) this.colliderFromLocal(x0, y0, z0, x1, y1, z1);
      return;
    }
    const [ax, az] = this.w(x0, z0), [bx, bz] = this.w(x1, z1);
    const min = [Math.min(ax, bx), this.y + y0, Math.min(az, bz)];
    const max = [Math.max(ax, bx), this.y + y1, Math.max(az, bz)];
    this.B.box(min, max, mat, { collide });
  }

  colliderFromLocal(x0, y0, z0, x1, y1, z1) {
    const pts = [this.w(x0, z0), this.w(x1, z0), this.w(x0, z1), this.w(x1, z1)];
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    this.B.collider([Math.min(...xs), this.y + y0, Math.min(...zs)], [Math.max(...xs), this.y + y1, Math.max(...zs)]);
  }

  // Géométrie Three.js en coordonnées locales
  geom(mat, geometry, uvScale = 1) { this.B.geom(mat, geometry, this.matrix, uvScale); }

  cyl(x, y0, z, r, h, mat, seg = 8, rTop = r, open = false) {
    const g = new THREE.CylinderGeometry(rTop, r, h, seg, 1, open);
    g.translate(x, y0 + h / 2, z);
    this.geom(mat, g);
  }

  sphere(x, y, z, r, mat, seg = 8, sy = 1) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg / 2));
    g.scale(1, sy, 1); g.translate(x, y, z);
    this.geom(mat, g);
  }

  // Quadrilatère vertical tourné vers +z local (tableaux)
  panel(x0, y0, x1, y1, z, mat, uv) {
    const p = (lx, ly) => { const [wx, wz] = this.w(lx, z); return new THREE.Vector3(wx, this.y + ly, wz); };
    this.B.quad(mat, p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1), uv);
  }

  // Quadrilatère horizontal (tapis)
  flatQuad(x0, z0, x1, z1, y, mat, uv) {
    const p = (lx, lz) => { const [wx, wz] = this.w(lx, lz); return new THREE.Vector3(wx, this.y + y, wz); };
    this.B.quad(mat, p(x0, z1), p(x1, z1), p(x1, z0), p(x0, z0), uv);
  }

  // Point local → monde (pour les emplacements de viande, lumières...)
  point(lx, ly, lz) { const [wx, wz] = this.w(lx, lz); return { x: wx, y: this.y + ly, z: wz }; }
}
