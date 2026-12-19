// Viande posée au début de la partie (même graine = mêmes morceaux aux mêmes endroits, chez tous les joueurs).
// rng : le hasard de la partie de la secte (makeRng(seed).fork(7177)), pris AVANT le contenu des meubles.
// Chaque morceau a un identifiant réseau « i<n> » (multijoueur : ramasser un morceau le retire chez tout le monde).
import * as R from './rules.js';

export function initialMeat(world, rng) {
  const tub = world.ritual ? world.ritual.pos : null;
  const okSpot = (s) => !tub || Math.hypot(s.x - tub.x, s.z - tub.z) > R.MEAT.minDistFromTub;
  const spots = world.meatSpots.filter(okSpot);
  const outSpots = rng.shuffle(spots.filter((s) => s.outdoor || s.building === 'Forêt' || s.building === 'Dehors'));
  const inSpots = rng.shuffle(spots.filter((s) => !outSpots.includes(s)));
  return [...inSpots.slice(0, R.MEAT.start - R.START_OUTDOOR), ...outSpots.slice(0, R.START_OUTDOOR)]
    .map((s, k) => ({ nid: `i${k}`, id: rng.next() < R.MEAT.bigChance ? 'meatBig' : 'meat', spot: s }));
}
