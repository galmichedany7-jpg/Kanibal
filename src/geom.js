// Petits calculs au sol (x/z) partagés par la secte et l'exorciste : la ligne de sel.
// deux segments se croisent-ils ?
export const segCross = (p, q, a, b) => {
  const d = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  const d1 = d(a.x, a.z, b.x, b.z, p.x, p.z), d2 = d(a.x, a.z, b.x, b.z, q.x, q.z);
  const d3 = d(p.x, p.z, q.x, q.z, a.x, a.z), d4 = d(p.x, p.z, q.x, q.z, b.x, b.z);
  return d1 * d2 < 0 && d3 * d4 < 0;
};
// distance d'un point à un segment
export const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
