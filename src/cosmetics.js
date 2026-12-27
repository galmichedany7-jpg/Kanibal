// Personnalisation des personnages. Chaque élément se débloque à un niveau du profil (profile.js, niveau max 20).
//   · vêtement et motif : un shader reconnaît le tissu dans la texture et ne teinte QUE lui (peau, corde, visage intacts) ;
//   · objets (masques, coiffes, dos, mains, ceinture) : petits modèles accrochés aux os, ils suivent l'animation.
// applyLook(personnage, tenue) habille un personnage de characters.js. Ajouter un élément = une ligne dans la liste
// + (si c'est un objet) sa fonction dans HEAD / FACE / BACK / HAND / BELT.
// Les tenues sont envoyées telles quelles aux autres joueurs : un identifiant inconnu donne le premier de la liste.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModel, hasModel } from './models.js';

export const CULT = {
  robe: [
    { id: 'gris', name: 'Bure grise', color: 0x9a968c, lvl: 1 },
    { id: 'brun', name: 'Bure de bure', color: 0x6a5238, lvl: 1 },
    { id: 'noir', name: 'Bure noire', color: 0x2e2b28, lvl: 1 },
    { id: 'bordeaux', name: 'Bure lie-de-vin', color: 0x6a2026, lvl: 2 },
    { id: 'cendre', name: 'Bure de cendre', color: 0x5a5856, lvl: 2 },
    { id: 'mousse', name: 'Bure de mousse', color: 0x4a5636, lvl: 3 },
    { id: 'ivoire', name: 'Bure de lin sale', color: 0xd8cfb6, lvl: 4 },
    { id: 'rouille', name: 'Bure rouille', color: 0x7a4020, lvl: 4 },
    { id: 'nuit', name: 'Bure bleu nuit', color: 0x232c46, lvl: 5 },
    { id: 'eveque', name: 'Bure violette', color: 0x4a2050, lvl: 6 },
    { id: 'sang', name: 'Bure trempée de sang', color: 0x6e0e0c, lvl: 7 },
    { id: 'ocre', name: 'Bure ocre', color: 0x9a7a3a, lvl: 9 },
    { id: 'linceul', name: 'Linceul', color: 0xeeeae0, lvl: 12 },
    { id: 'ecorche', name: "Peau d'écorché", color: 0x8a4438, lvl: 16 },
  ],
  motif: [
    { id: 'aucun', name: 'Tissu nu', lvl: 1 },
    { id: 'boue', name: 'Ourlet boueux', pat: 1, color: 0x2a1c10, lvl: 1 },
    { id: 'pieces', name: 'Rapiécée', pat: 4, color: 0x5a4a34, lvl: 2 },
    { id: 'sang', name: 'Éclaboussures', pat: 2, color: 0x5a0606, lvl: 3 },
    { id: 'lambeaux', name: 'En lambeaux', pat: 6, color: 0x1a1410, lvl: 5 },
    { id: 'galon', name: 'Galon doré', pat: 3, color: 0xb88a30, lvl: 6 },
    { id: 'sceau', name: 'Œil de la Chair', pat: 5, color: 0x9a1410, lvl: 8 },
    { id: 'litanie', name: 'Litanie écrite', pat: 7, color: 0x1a0c08, lvl: 10 },
    { id: 'mains', name: 'Mains sanglantes', pat: 8, color: 0x6e0808, lvl: 13 },
    { id: 'braise', name: 'Ourlet de braise', pat: 9, color: 0xff5010, lvl: 17 },
    { id: 'veines', name: 'Chair vivante', pat: 10, color: 0xc81a10, lvl: 20 },
  ],
  mask: [
    { id: 'aucun', name: 'Visage nu', lvl: 1 },
    { id: 'sac', name: 'Sac de jute', file: 'masque_sac', lvl: 1 },
    { id: 'bandeau', name: 'Bandeau rouge', lvl: 2 },
    { id: 'cochon', name: 'Masque de cochon', file: 'masque_cochon', rot: Math.PI, lvl: 3 },
    { id: 'porcelaine', name: 'Masque de porcelaine', file: 'masque_porcelaine', rot: Math.PI, lvl: 4 },
    { id: 'bandes', name: 'Bandages', lvl: 5 },
    { id: 'bouc', name: 'Crâne de bouc', file: 'masque_bouc', lvl: 6 },
    { id: 'voile', name: 'Voile de deuil', lvl: 7 },
    { id: 'bec', name: 'Bec de médecin', file: 'masque_bec', lvl: 8 },
    { id: 'cerf', name: 'Crâne de cerf', file: 'masque_cerf', lvl: 10 },
    { id: 'bois', name: 'Masque de bois fendu', file: 'masque_bois', lvl: 13 },
    { id: 'cameraman', name: 'Le Témoin (caméscope)', lvl: 15 },
    { id: 'gueule', name: 'La Gueule', lvl: 18 },
  ],
  extra: [
    { id: 'aucun', name: 'Rien', lvl: 1 },
    { id: 'corde', name: 'Corde au cou', lvl: 2 },
    { id: 'bougies', name: 'Couronne de bougies', lvl: 3 },
    { id: 'chapelet', name: "Chapelet d'os", lvl: 4 },
    { id: 'bois', name: 'Bois de cerf', lvl: 5 },
    { id: 'epines', name: "Couronne d'épines", lvl: 6 },
    { id: 'clous', name: 'Couronne de clous', lvl: 8 },
    { id: 'halo', name: 'Auréole noire', lvl: 11 },
    { id: 'cornes', name: 'Cornes', lvl: 14 },
    { id: 'mainscrane', name: 'Mains jointes', lvl: 19 },
  ],
  eyes: [
    { id: 'aucun', name: 'Éteints', lvl: 1 },
    { id: 'rouge', name: 'Braises', color: 0xff2010, lvl: 3 },
    { id: 'blanc', name: 'Yeux blancs', color: 0xf0f0ff, lvl: 6 },
    { id: 'vert', name: 'Lueur verte', color: 0x40ff60, lvl: 9 },
    { id: 'or', name: 'Yeux dorés', color: 0xffb020, lvl: 15 },
  ],
  main: [
    { id: 'aucun', name: 'Main vide', lvl: 1 },
    { id: 'bougie', name: 'Cierge', lvl: 1 },
    { id: 'couteau', name: 'Couteau de boucher', lvl: 2 },
    { id: 'lanterne', name: 'Lanterne sourde', lvl: 4 },
    { id: 'crochet', name: 'Croc de viande', lvl: 5 },
    { id: 'clochette', name: "Clochette d'appel", lvl: 7 },
    { id: 'grimoire', name: 'Livre de la Chair', lvl: 9 },
    { id: 'coeur', name: 'Cœur battant', lvl: 12 },
    { id: 'encensoir', name: 'Encensoir', lvl: 16 },
  ],
  dos: [
    { id: 'aucun', name: 'Dos nu', lvl: 1 },
    { id: 'fagot', name: 'Fagot', lvl: 2 },
    { id: 'sac', name: 'Besace de viande', lvl: 3 },
    { id: 'pelle', name: 'Pelle de fossoyeur', lvl: 5 },
    { id: 'poupees', name: 'Poupées pendues', lvl: 7 },
    { id: 'cierges', name: 'Autel portatif', lvl: 9 },
    { id: 'croix', name: 'Croix renversée', lvl: 11 },
    { id: 'cotes', name: 'Côtes écartées', lvl: 14 },
    { id: 'ailes', name: "Ailes d'os", lvl: 18 },
  ],
};

export const EXO = {
  coat: [
    { id: 'noire', name: 'Soutane noire', color: 0x222226, lvl: 1 },
    { id: 'grise', name: 'Soutane grise', color: 0x5a5854, lvl: 2 },
    { id: 'brune', name: 'Bure de moine', color: 0x5a3e24, lvl: 3 },
    { id: 'pourpre', name: 'Soutane pourpre', color: 0x4a1428, lvl: 4 },
    { id: 'blanche', name: 'Aube blanche', color: 0xc4beae, lvl: 6 },
    { id: 'bleue', name: 'Soutane bleu nuit', color: 0x1c2a48, lvl: 8 },
    { id: 'cuir', name: 'Manteau de chasseur', color: 0x3c2616, lvl: 11 },
    { id: 'cardinal', name: 'Rouge cardinal', color: 0x640c10, lvl: 15 },
  ],
  motif: [
    { id: 'aucun', name: 'Tissu nu', lvl: 1 },
    { id: 'poussiere', name: 'Poussière de route', pat: 1, color: 0x6a5a44, lvl: 1 },
    { id: 'sang', name: 'Sang des autres', pat: 2, color: 0x5a0606, lvl: 3 },
    { id: 'lisere', name: 'Liseré pourpre', pat: 3, color: 0x8a1430, lvl: 4 },
    { id: 'pieces', name: 'Cuir rapiécé', pat: 4, color: 0x3a2a1c, lvl: 5 },
    { id: 'croix', name: 'Grande croix', pat: 11, color: 0xc8b890, lvl: 7 },
    { id: 'psaumes', name: 'Psaumes brodés', pat: 7, color: 0xb89040, lvl: 10 },
    { id: 'brulee', name: 'Brûlée', pat: 6, color: 0x0c0806, lvl: 12 },
    { id: 'braise', name: 'Feu sacré', pat: 9, color: 0xffa030, lvl: 18 },
  ],
  stole: [
    { id: 'violette', name: 'Étole violette', color: 0x6a2460, lvl: 1 },
    { id: 'aucune', name: 'Sans étole', lvl: 1 },
    { id: 'rouge', name: 'Étole rouge', color: 0x9a1414, lvl: 2 },
    { id: 'noire', name: 'Étole noire', color: 0x0e0e10, lvl: 3 },
    { id: 'verte', name: 'Étole verte', color: 0x1e5a34, lvl: 4 },
    { id: 'or', name: 'Étole dorée', color: 0xb88a30, lvl: 5 },
    { id: 'blanche', name: 'Étole blanche', color: 0xd8d2c2, lvl: 7 },
  ],
  cross: [
    { id: 'bois', name: 'Crucifix de bois', color: 0x5a3a20, lvl: 1 },
    { id: 'fer', name: 'Crucifix de fer', color: 0x4a4a50, lvl: 2 },
    { id: 'argent', name: "Crucifix d'argent", color: 0xc8c8d0, lvl: 4 },
    { id: 'os', name: "Crucifix d'os", color: 0xd8ccb0, lvl: 7 },
    { id: 'or', name: "Crucifix d'or", color: 0xd8a830, lvl: 10 },
    { id: 'noir', name: 'Crucifix noirci', color: 0x1a1a1a, lvl: 13 },
    { id: 'ardent', name: 'Crucifix ardent', color: 0xff6a20, glow: true, lvl: 19 },
  ],
  hat: [
    { id: 'aucun', name: 'Tête nue', lvl: 1 },
    { id: 'barrette', name: 'Barrette', lvl: 2 },
    { id: 'capuche', name: 'Capuche', lvl: 3 },
    { id: 'chapeau', name: 'Chapeau de prêtre', lvl: 5 },
    { id: 'chasseur', name: 'Chapeau de chasseur', lvl: 9 },
    { id: 'mitre', name: 'Mitre', lvl: 14 },
    { id: 'aureole', name: 'Auréole de fer', lvl: 17 },
  ],
  face: [
    { id: 'aucun', name: 'Visage nu', lvl: 1 },
    { id: 'lunettes', name: 'Lunettes rondes', lvl: 2 },
    { id: 'cacheoeil', name: 'Cache-œil', lvl: 4 },
    { id: 'foulard', name: 'Foulard', lvl: 6 },
    { id: 'bec', name: 'Bec de médecin', file: 'masque_bec', lvl: 9 },
    { id: 'fer', name: 'Masque de fer', lvl: 13 },
    { id: 'lentilles', name: 'Lentilles infrarouges', lvl: 16 },
  ],
  belt: [
    { id: 'aucun', name: 'Rien', lvl: 1 },
    { id: 'chapelet', name: 'Chapelet', lvl: 1 },
    { id: 'fioles', name: "Fioles d'eau bénite", lvl: 3 },
    { id: 'cles', name: 'Trousseau de geôlier', lvl: 5 },
    { id: 'bible', name: 'Bible enchaînée', lvl: 7 },
    { id: 'masques', name: 'Masques de la secte', lvl: 12 },
    { id: 'chaines', name: 'Chaînes', lvl: 15 },
  ],
};

export const DEFAULT_LOOK = {
  cult: { robe: 'gris', motif: 'aucun', mask: 'sac', extra: 'aucun', eyes: 'aucun', main: 'aucun', dos: 'aucun' },
  exo: { coat: 'noire', motif: 'aucun', stole: 'violette', cross: 'bois', hat: 'aucun', face: 'aucun', belt: 'aucun' },
};

export const find = (list, id) => list.find((x) => x.id === id) || list[0];
// une tenue incomplète (ancienne sauvegarde, autre version) reçoit les valeurs par défaut des catégories manquantes
export const fullLook = (l) => ({ cult: { ...DEFAULT_LOOK.cult, ...l?.cult }, exo: { ...DEFAULT_LOOK.exo, ...l?.exo } });

// un habillage au hasard (secte IA)
export function randomLook(rnd = Math.random) {
  const pick = (l) => l[Math.floor(rnd() * l.length)].id;
  const maybe = (l, p) => (rnd() < p ? pick(l) : 'aucun');
  return { cult: { robe: pick(CULT.robe), motif: maybe(CULT.motif, 0.7), mask: pick(CULT.mask.filter((m) => m.id !== 'aucun')), extra: maybe(CULT.extra, 0.6), eyes: maybe(CULT.eyes, 0.3), main: maybe(CULT.main, 0.5), dos: maybe(CULT.dos, 0.5) }, exo: DEFAULT_LOOK.exo };
}

// ---------------------------------------------------------------- tissu : teinte + motif (vRest = position au repos, en mètres)
const CLOTH_FRAG = /* glsl */`
  uniform vec3 uCloth, uPatCol, uStole; uniform float uPat, uKind, uHasStole, uTime, uMasked;
  varying vec3 vRest;
  float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 7.0) * 0.3 + vn(p * 4.3 + 3.0) * 0.15; }
  float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
  float eyeSeal(vec2 p) {                         // cercle, triangle renversé, œil
    float d = abs(length(p) - 0.13);
    vec2 a = vec2(-0.112, 0.065), b = vec2(0.112, 0.065), c = vec2(0.0, -0.13);
    d = min(d, min(seg(p, a, b), min(seg(p, b, c), seg(p, c, a))));
    vec2 q = p - vec2(0.0, 0.015);
    d = min(d, abs(length(vec2(q.x * 0.62, abs(q.y) + 0.035)) - 0.048));
    d = min(d, max(0.0, length(q) - 0.012));
    return 1.0 - smoothstep(0.006, 0.012, d);
  }
  float hand(vec2 p) {                            // empreinte de main
    float d = length(p * vec2(1.0, 0.85)) - 0.036;
    for (int i = 0; i < 4; i++) { float a = -0.42 + float(i) * 0.28; vec2 u = vec2(sin(a), cos(a)); d = min(d, seg(p, u * 0.03, u * 0.092) - 0.0085); }
    d = min(d, seg(p, vec2(0.03, -0.012), vec2(0.066, 0.02)) - 0.009);
    return 1.0 - smoothstep(-0.002, 0.004, d);
  }
  float litany(vec2 p) {                          // colonnes d'écriture illisible
    vec2 g = p * vec2(38.0, 30.0); float col = floor(g.x / 3.0);
    g.y += h21(vec2(col, 1.0)) * 9.0; vec2 i = floor(g), f = fract(g);
    if (mod(i.x, 3.0) > 1.5) return 0.0;
    float r = h21(i); float a = step(abs(f.x - 0.5), 0.2) * step(0.12, f.y) * step(0.25, r), b = step(abs(f.y - 0.5), 0.17) * step(0.5, h21(i + 9.0));
    return clamp(a + b, 0.0, 1.0) * step(0.12, fract(p.y * 2.6 + h21(vec2(col, 5.0))));
  }
`;
const CLOTH_APPLY = /* glsl */`
  #include <map_fragment>
  vec3 glowAdd = vec3(0.0);
  {
    vec3 tx = pow(max(diffuseColor.rgb, 0.0), vec3(1.0 / 2.2));
    float mx = max(tx.r, max(tx.g, tx.b)), lm = dot(tx, vec3(0.3, 0.59, 0.11)), warm = (tx.r - tx.b) / max(mx, 0.04);
    vec3 P = vRest; float cloth, stole = 0.0; vec3 col;
    if (uKind < 0.5) {
      cloth = (1.0 - smoothstep(0.13, 0.26, warm)) * step(0.185, P.y) * step(0.16, mx);
      col = uCloth * clamp(pow(lm / 0.58, 1.6), 0.08, 1.5) * 0.8;
    } else {
      stole = smoothstep(0.05, 0.13, (min(tx.r, tx.b) - tx.g) / max(mx, 0.04)) * smoothstep(0.13, 0.18, mx) * step(0.5, P.y) * step(P.y, 1.56);
      cloth = (1.0 - smoothstep(0.2, 0.3, mx)) * (1.0 - smoothstep(0.24, 0.4, warm)) * step(0.19, P.y) * (1.0 - smoothstep(1.5, 1.53, P.y));
      col = uCloth * clamp(0.5 + lm * 5.5, 0.45, 1.7);
      if (uHasStole > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, uStole * clamp(lm / 0.3, 0.35, 1.6), stole); else cloth = max(cloth, stole);
      cloth *= uHasStole > 0.5 ? 1.0 - stole : 1.0;
    }
    float ang = atan(P.x, P.z), hem = P.y - 0.19; vec2 wrap = vec2(ang * 0.32, P.y);
    vec2 flat2 = vec2(P.x * sign(P.z + 0.0001), P.y);
    float ax = abs(P.x), sleeve = step(0.26, ax) * step(0.68, P.y);
    float pat = uPat, m = 0.0; vec3 pc = uPatCol;
    if (pat > 0.5 && pat < 1.5) m = smoothstep(0.42, 0.0, hem + (fbm(wrap * 14.0) - 0.5) * 0.32) * 0.92;
    else if (pat < 2.5 && pat > 1.5) { float n = fbm(wrap * 11.0 + 3.0); m = max(smoothstep(0.74, 0.8, n + 0.1 * vn(wrap * 40.0)), smoothstep(0.35, 0.05, hem + (n - 0.5) * 0.5)); m = max(m, sleeve * smoothstep(0.98, 0.85, P.y + (n - 0.5) * 0.2)); }
    else if (pat < 3.5 && pat > 2.5) { float z = fract(ang * 9.0), y = hem - 0.035; m = step(abs(hem - 0.02), 0.007) + step(abs(hem - 0.085), 0.007) + step(abs(y - 0.018 - abs(z - 0.5) * 0.05), 0.007) * step(hem, 0.085); m = max(m, sleeve * step(abs(P.y - 0.95 + 0.02), 0.012)); if (uKind < 0.5) m = max(m, step(abs(length(vec2(P.x * 1.15, P.y - 1.56)) - 0.15), 0.007) * step(0.0, P.z)); m = clamp(m, 0.0, 1.0); }
    else if (pat < 4.5 && pat > 3.5) { vec2 g = wrap * vec2(7.0, 6.0); vec2 i = floor(g), f = fract(g); float on = step(0.72, h21(i + 2.0)); vec2 a = abs(f - 0.5 - (h21(i) - 0.5) * 0.14); float bx = max(a.x, a.y); m = on * step(bx, 0.34); float st = on * step(abs(bx - 0.35), 0.035) * step(0.45, fract((f.x + f.y) * 7.0)); pc = mix(uPatCol * (0.7 + 0.8 * h21(i + 4.0)), vec3(0.45, 0.38, 0.25), st); m = max(m, st); }
    else if (pat < 5.5 && pat > 4.5) m = max(eyeSeal((flat2 - vec2(0.0, 1.2)) * 0.95), eyeSeal((flat2 - vec2(0.0, 0.52)) * 2.2)) * (0.75 + 0.25 * vn(wrap * 60.0)) * step(ax, 0.2);
    else if (pat < 6.5 && pat > 5.5) { float n = vn(vec2(ang * 7.0, 2.0)) * 0.65 + vn(vec2(ang * 19.0, 5.0)) * 0.35; float cut = hem - n * 0.3 + 0.04; if (cut < 0.0 && cloth > 0.5) discard; m = smoothstep(0.07, 0.0, cut); if (sleeve > 0.5 && cloth > 0.5 && P.y - 0.9 < vn(vec2(P.z * 60.0, P.x * 50.0)) * 0.07) discard; }
    else if (pat < 7.5 && pat > 6.5) m = litany(vec2(ang * 0.32, P.y)) * step(0.3, P.y) * step(P.y, 1.42) * 0.85;
    else if (pat < 8.5 && pat > 7.5) { m = max(hand(flat2 - vec2(0.07, 1.22)), hand((flat2 - vec2(-0.08, 1.1)) * vec2(-1.0, 1.0))); vec2 r = flat2 - vec2(-0.09, 0.66); m = max(m, hand(mat2(0.9, 0.43, -0.43, 0.9) * r)); r = flat2 - vec2(0.12, 0.48); m = max(m, hand(mat2(0.8, -0.6, 0.6, 0.8) * r)); m = max(m, step(abs(flat2.x - 0.075), 0.006) * step(1.05, P.y) * step(P.y, 1.2)); }
    else if (pat < 9.5 && pat > 8.5) { float n = vn(wrap * 22.0 + vec2(0.0, -uTime * 0.25)), e = smoothstep(0.34, 0.0, hem + (n - 0.5) * 0.28); m = e; pc = vec3(0.02, 0.012, 0.01); glowAdd = uPatCol * smoothstep(0.35, 0.75, e) * smoothstep(0.45, 0.8, vn(wrap * 46.0 + vec2(uTime * 0.15, -uTime * 0.5))) * 1.6 * cloth; }
    else if (pat < 10.5 && pat > 9.5) { vec2 v = wrap * 9.0; float n = abs(vn(v) - 0.5) + abs(vn(v * 2.3 + 4.0) - 0.5) * 0.45; float vein = 1.0 - smoothstep(0.02, 0.075, n); m = vein * 0.9; glowAdd = uPatCol * vein * cloth * (0.12 + 0.5 * pow(max(0.0, sin(uTime * 3.4 - P.y * 3.0)), 6.0)); }
    else if (pat < 11.5 && pat > 10.5) { float back = step(P.z, 0.0); m = max(step(ax, 0.026) * step(0.5, P.y) * step(P.y, 1.38), step(abs(P.y - 1.16), 0.026) * step(ax, 0.13)) * back; float w2 = step(ax, 0.012) * step(abs(P.y - 0.9), 0.06) + step(abs(P.y - 0.92), 0.012) * step(ax, 0.035); m = max(m, w2 * (1.0 - back)); m *= 0.7 + 0.3 * vn(wrap * 70.0); }
    if (pat > 0.5) col = mix(col, pc * (0.55 + lm * (uKind < 0.5 ? 0.8 : 4.0)), clamp(m, 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, col, cloth);
    if (uMasked > 0.5 && P.y > 1.5) diffuseColor.rgb *= mix(0.12, 1.0, cloth);   // l'ombre sous le masque
  }
`;
export const clothTime = { value: 0 };   // avancé par le jeu (braises, veines)

function clothMaterial(map, kind, cloth, motif, stoleColor, masked) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0 });
  const u = {
    uCloth: { value: new THREE.Color(cloth) }, uPatCol: { value: new THREE.Color(motif?.color ?? 0) }, uPat: { value: motif?.pat || 0 },
    uStole: { value: new THREE.Color(stoleColor ?? 0) }, uHasStole: { value: stoleColor == null ? 0 : 1 }, uKind: { value: kind === 'exorciste' ? 1 : 0 }, uMasked: { value: masked ? 1 : 0 }, uTime: clothTime,
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uMasked;').replace('#include <begin_vertex>', `#include <begin_vertex>
    vRest = position;   // sous un masque, le visage recule pour ne pas le traverser
    transformed.z -= uMasked * 0.075 * (1.0 - smoothstep(0.065, 0.09, abs(position.x))) * smoothstep(1.52, 1.57, position.y) * (1.0 - smoothstep(1.73, 1.76, position.y)) * smoothstep(-0.03, 0.05, position.z);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + CLOTH_FRAG).replace('#include <map_fragment>', CLOTH_APPLY)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowAdd;');
  };
  m.customProgramCacheKey = () => 'kanibal-tissu';
  return m;
}

// ---------------------------------------------------------------- petits objets faits par code
const mats = new Map();
function mat(color, { glow = false, metal = 0, double = false } = {}) {
  const k = color + (glow ? 'g' : '') + metal + (double ? 'd' : '');
  if (!mats.has(k)) mats.set(k, glow ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: metal ? 0.5 : 0.85, metalness: metal, side: double ? THREE.DoubleSide : THREE.FrontSide }));
  return mats.get(k);
}
const WOOD = 0x5a3e24, BONE = 0xcabd9c, IRON = 0x4a4a4c, ROPE = 0x8a7448, WAX = 0xd8ccb0, FLAME = 0xffb040, FLESH = 0x8e2a24, BLOOD = 0x5a0808, GOLD = 0xb88a30, PAPER = 0xb0a484;
class Kit {   // construit un objet pièce par pièce, puis fusionne tout par matière (peu d'appels de rendu)
  constructor() { this.g = new THREE.Group(); }
  put(geo, color, p = [0, 0, 0], r = [0, 0, 0], o) { const m = new THREE.Mesh(geo, mat(color, o)); m.position.set(...p); m.rotation.set(...r); this.g.add(m); return this; }
  box(w, h, d, c, p, r, o) { return this.put(new THREE.BoxGeometry(w, h, d), c, p, r, o); }
  cyl(a, b, h, c, p, r, o, n = 6) { return this.put(new THREE.CylinderGeometry(a, b, h, n), c, p, r, o); }
  sph(rad, c, p, s = [1, 1, 1], o) { return this.put(new THREE.SphereGeometry(rad, 8, 6).scale(...s), c, p, [0, 0, 0], o); }
  cone(rad, h, c, p, r, o) { return this.put(new THREE.ConeGeometry(rad, h, 5), c, p, r, o); }
  ring(rad, tube, c, p, r = [Math.PI / 2, 0, 0], o, s = [1, 1, 1]) { return this.put(new THREE.TorusGeometry(rad, tube, 5, 18).scale(...s), c, p, r, o); }
  rod(a, b, r0, r1, c, o) {              // tige entre deux points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, L, 5), mat(c, o));
    m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); this.g.add(m); return this;
  }
  path(pts, r0, r1, c, o) { for (let i = 1; i < pts.length; i++) { const f = (k) => r0 + (r1 - r0) * (k / (pts.length - 1)); this.rod(pts[i - 1], pts[i], f(i - 1), f(i), c, o); } return this; }
  candle(p, h = 0.08, r = 0.012) { return this.cyl(r, r * 1.15, h, WAX, [p[0], p[1] + h / 2, p[2]]).sph(r * 0.85, FLAME, [p[0], p[1] + h + r * 1.7, p[2]], [0.8, 1.9, 0.8], { glow: true }); }
  bake() {
    const by = new Map();
    this.g.updateMatrixWorld(true);
    this.g.traverse((o) => { if (o.isMesh) { const g = o.geometry.applyMatrix4(o.matrixWorld); by.set(o.material, [...(by.get(o.material) || []), g]); } });
    const out = new THREE.Group();
    for (const [m, l] of by) { out.add(new THREE.Mesh(mergeGeometries(l), m)); l.forEach((g) => g.dispose()); }
    return out;
  }
}
const around = (n, f) => { for (let k = 0; k < n; k++) f((k / n) * Math.PI * 2, k); };

// tête : origine = centre du crâne, y vers le haut, visage vers +z
const HEAD = {
  corde: (k) => k.ring(0.108, 0.016, ROPE, [0, -0.165, 0.01], undefined, undefined, [1, 1.1, 1]).ring(0.11, 0.015, ROPE, [0, -0.14, 0.014], undefined, undefined, [1, 1.1, 1]).cyl(0.03, 0.026, 0.09, ROPE, [0.02, -0.2, 0.15], [0.3, 0, 0]).rod([0.02, -0.24, 0.165], [0.03, -0.55, 0.19], 0.013, 0.013, ROPE),
  bougies: (k) => { k.ring(0.125, 0.016, WOOD, [0, 0.07, -0.03]); around(8, (a, i) => k.candle([Math.cos(a) * 0.125, 0.07, Math.sin(a) * 0.125 - 0.03], 0.06 + (i % 3) * 0.025)); },
  chapelet: (k) => { around(20, (a) => k.sph(0.015, BONE, [Math.sin(a) * 0.14, -0.2 - (1 + Math.cos(a)) * 0.075, 0.01 + Math.cos(a) * 0.15])); k.sph(0.034, BONE, [0, -0.41, 0.175], [1, 1.15, 0.9]).sph(0.009, 0x0a0806, [-0.013, -0.405, 0.203]).sph(0.009, 0x0a0806, [0.013, -0.405, 0.203]); },
  bois: (k) => { for (const s of [-1, 1]) { const P = [[s * 0.07, 0.1, -0.02], [s * 0.15, 0.2, -0.05], [s * 0.24, 0.29, -0.06], [s * 0.27, 0.42, -0.03], [s * 0.24, 0.54, 0.02]]; k.path(P, 0.019, 0.006, 0x8a7458); k.rod(P[1], [s * 0.14, 0.31, 0.04], 0.011, 0.004, 0x8a7458).rod(P[2], [s * 0.35, 0.36, 0.0], 0.011, 0.004, 0x8a7458).rod(P[3], [s * 0.35, 0.5, -0.05], 0.009, 0.003, 0x8a7458); } },
  epines: (k) => { for (let j = 0; j < 2; j++) k.ring(0.125, 0.01, 0x3a2a18, [0, 0.055 + j * 0.018, -0.01], [Math.PI / 2 + (j ? 0.12 : -0.1), 0, 0]); around(16, (a, i) => k.cone(0.006, 0.05, 0x3a2a18, [Math.cos(a) * 0.14, 0.065 + (i % 2) * 0.02, Math.sin(a) * 0.14 - 0.01], [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1])); k.rod([-0.05, 0.06, 0.13], [-0.055, -0.03, 0.135], 0.004, 0.003, BLOOD).rod([0.04, 0.06, 0.135], [0.045, 0.0, 0.138], 0.004, 0.003, BLOOD); },
  clous: (k) => { k.ring(0.125, 0.015, 0x3a3a3a, [0, 0.06, -0.02], undefined, { metal: 0.7 }); around(14, (a, i) => k.cyl(0.004, 0.007, 0.09 + (i % 2) * 0.04, 0x7a7a7a, [Math.cos(a) * 0.145, 0.13, Math.sin(a) * 0.145 - 0.01], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], { metal: 0.7 }).cyl(0.011, 0.011, 0.006, 0x7a7a7a, [Math.cos(a) * 0.162, 0.18 + (i % 2) * 0.02, Math.sin(a) * 0.162 - 0.01], [0, 0, 0], { metal: 0.7 })); },
  halo: (k) => { k.ring(0.2, 0.012, 0x0c0c0e, [0, 0.1, -0.16], [0, 0, 0], { metal: 0.5 }).ring(0.16, 0.005, 0x0c0c0e, [0, 0.1, -0.16], [0, 0, 0], { metal: 0.5 }); around(16, (a, i) => { const L = i % 2 ? 0.05 : 0.11; k.cone(0.01, L, 0x0c0c0e, [Math.cos(a) * (0.21 + L / 2), 0.1 + Math.sin(a) * (0.21 + L / 2), -0.16], [0, 0, a - Math.PI / 2], { metal: 0.5 }); }); },
  cornes: (k) => { for (const s of [-1, 1]) k.path([[s * 0.06, 0.09, 0.0], [s * 0.15, 0.14, 0.0], [s * 0.24, 0.21, -0.03], [s * 0.26, 0.32, -0.02], [s * 0.22, 0.42, 0.05]], 0.032, 0.004, 0x2a2018); },
  mainscrane: (k) => { for (const s of [-1, 1]) { k.box(0.045, 0.1, 0.09, 0x8a7a68, [s * 0.122, 0.06, 0.0], [0, 0, s * 0.18]).rod([s * 0.135, 0.01, 0], [s * 0.165, -0.13, -0.05], 0.024, 0.02, 0x8a7a68); for (let i = 0; i < 4; i++) k.path([[s * 0.118, 0.1, -0.035 + i * 0.026], [s * 0.09, 0.155, -0.03 + i * 0.03], [s * 0.03, 0.165, -0.02 + i * 0.034]], 0.012, 0.008, 0x8a7a68); } },
  // exorciste
  barrette: (k) => { k.box(0.2, 0.09, 0.25, 0x161618, [0, 0.115, -0.012]); for (let i = -1; i <= 1; i++) k.box(0.009, 0.045, 0.2, 0x161618, [i * 0.062, 0.18, -0.02]); k.sph(0.024, 0x6a1430, [0, 0.21, -0.02]); },
  chapeau: (k) => k.cyl(0.27, 0.27, 0.014, 0x121214, [0, 0.09, -0.02], [-0.05, 0, 0], {}, 18).put(new THREE.SphereGeometry(0.128, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x121214, [0, 0.09, -0.02]).ring(0.128, 0.008, 0x4a1428, [0, 0.105, -0.02]),
  chasseur: (k) => k.cyl(0.24, 0.22, 0.014, 0x33261a, [0, 0.085, -0.01], [0.06, 0, 0.03], {}, 16).cyl(0.105, 0.128, 0.14, 0x33261a, [0, 0.155, -0.02], [0, 0, 0], {}, 12).cyl(0.13, 0.13, 0.028, 0x140c06, [0, 0.105, -0.02], [0, 0, 0], {}, 12).cone(0.012, 0.13, BONE, [0.125, 0.17, 0.0], [0.2, 0, -0.25]),
  mitre: (k) => { for (const s of [-1, 1]) k.put(new THREE.CylinderGeometry(0.02, 0.135, 0.3, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 0.42), 0xb8b0a0, [0, 0.2, s * 0.045 - 0.02], [-s * 0.13, 0, 0]); k.box(0.215, 0.03, 0.2, GOLD, [0, 0.075, -0.02], [0, 0, 0], { metal: 0.4 }).box(0.022, 0.18, 0.012, GOLD, [0, 0.19, 0.088], [-0.24, 0, 0], { metal: 0.4 }).box(0.08, 0.02, 0.012, GOLD, [0, 0.21, 0.085], [-0.24, 0, 0], { metal: 0.4 }).box(0.04, 0.26, 0.008, 0xb8b0a0, [-0.05, -0.05, -0.15]).box(0.04, 0.26, 0.008, 0xb8b0a0, [0.05, -0.05, -0.15]); },
  aureole: (k) => { k.ring(0.19, 0.01, IRON, [0, 0.08, -0.14], [0, 0, 0], { metal: 0.7 }); around(12, (a) => k.rod([Math.cos(a) * 0.19, 0.08 + Math.sin(a) * 0.19, -0.14], [Math.cos(a) * 0.29, 0.08 + Math.sin(a) * 0.29, -0.14], 0.007, 0.003, IRON, { metal: 0.7 })); around(6, (a) => k.candle([Math.cos(a) * 0.19, 0.08 + Math.sin(a) * 0.19, -0.12], 0.04, 0.008)); },
  capuche: (k) => k.put(new THREE.SphereGeometry(0.165, 14, 10, Math.PI * 0.76, Math.PI * 1.48, 0, Math.PI * 0.8).scale(1, 1.12, 1.08), 0x1c1c20, [0, 0.0, -0.02], [0.08, 0, 0], { double: true }).cyl(0.12, 0.2, 0.07, 0x1c1c20, [0, -0.17, -0.05], [0, 0, 0], {}, 12),
};
const FACE = {
  bandeau: (k) => k.ring(0.082, 0.02, 0x8a1010, [0, 0.005, 0.035], undefined, undefined, [0.95, 1.12, 1.3]).box(0.032, 0.2, 0.01, 0x8a1010, [0.03, -0.07, -0.15], [0.1, 0, 0.25]).box(0.028, 0.15, 0.01, 0x8a1010, [-0.01, -0.05, -0.15], [0.1, 0, -0.2]).sph(0.02, BLOOD, [-0.035, 0.003, 0.142], [1, 0.8, 0.4]).sph(0.02, BLOOD, [0.035, 0.003, 0.142], [1, 0.8, 0.4]),
  bandes: (k) => { for (let i = 0; i < 7; i++) k.ring(0.084 - Math.abs(i - 3) * 0.005, 0.017, i % 2 ? 0xb8ae94 : 0xa89c80, [0, -0.085 + i * 0.027, 0.035], [Math.PI / 2 + (i % 2 ? 0.16 : -0.13), i % 3 ? 0.08 : -0.06, 0], undefined, [0.95, 1.1, 1]); k.box(0.045, 0.014, 0.014, 0x0a0806, [-0.036, 0.012, 0.135]).box(0.02, 0.014, 0.012, BLOOD, [0.04, 0.012, 0.136]); },
  voile: (k) => k.put(new THREE.CylinderGeometry(0.1, 0.13, 0.27, 14, 1, true, -1.3, 2.6), 0x0c0c0e, [0, -0.04, 0.045], [-0.05, 0, 0], { double: true }).ring(0.105, 0.011, 0x0c0c0e, [0, 0.09, 0.04]).sph(0.02, 0x5a0a14, [0.09, 0.12, 0.09]),
  cameraman: (k) => k.box(0.17, 0.12, 0.15, 0x1a1a1c, [0, 0.02, 0.14]).cyl(0.045, 0.05, 0.08, 0x101012, [-0.025, 0.02, 0.25], [Math.PI / 2, 0, 0], {}, 12).cyl(0.034, 0.034, 0.01, 0x14283a, [-0.025, 0.02, 0.292], [Math.PI / 2, 0, 0], { metal: 0.6 }, 12).box(0.05, 0.035, 0.1, 0x26262a, [0.045, 0.1, 0.13]).sph(0.008, 0xff1a10, [0.06, 0.055, 0.218], [1, 1, 1], { glow: true }).ring(0.125, 0.01, 0x1a1a1c, [0, 0.02, 0.01]).box(0.03, 0.012, 0.004, 0xb8b0a0, [0.045, 0.0, 0.217]),
  gueule: (k) => { k.sph(0.115, 0x3a0f0c, [0, 0.0, 0.035], [0.95, 1.2, 0.85]).sph(0.082, 0x050202, [0, -0.01, 0.085], [0.8, 1.25, 0.6]); around(18, (a, i) => k.cone(0.0095, 0.045 + (i % 3) * 0.012, BONE, [Math.cos(a) * 0.058, -0.01 + Math.sin(a) * 0.092, 0.128], [1.2 - Math.sin(a) * 1.0, 0, Math.cos(a) * 1.2 * Math.sign(Math.sin(a) || 1) + (Math.sin(a) > 0 ? Math.PI : 0)])); },
  // regard de l'exorciste : y ≈ 0,002, surface des yeux z ≈ 0,075 (mesuré sur le modèle)
  lunettes: (k) => { for (const s of [-1, 1]) k.ring(0.026, 0.0035, 0x18181a, [s * 0.033, 0.002, 0.09], [0, s * 0.12, 0], { metal: 0.6 }).cyl(0.0245, 0.0245, 0.004, 0x0a1210, [s * 0.033, 0.002, 0.09], [Math.PI / 2, 0, -s * 0.12], { metal: 0.8 }, 12).rod([s * 0.058, 0.006, 0.086], [s * 0.094, 0.012, -0.045], 0.003, 0.003, 0x18181a); k.rod([-0.008, 0.007, 0.093], [0.008, 0.007, 0.093], 0.003, 0.003, 0x18181a); },
  cacheoeil: (k) => k.sph(0.027, 0x101012, [0.033, 0.002, 0.074], [1, 1.05, 0.5]).ring(0.1, 0.005, 0x101012, [0, 0.03, -0.015], [Math.PI / 2, -0.3, 0], undefined, [0.97, 1.1, 1]),
  foulard: (k) => k.put(new THREE.CylinderGeometry(0.09, 0.105, 0.12, 12, 1, true).scale(1, 1, 1.35), 0x3a1418, [0, -0.075, -0.005], [0.04, 0, 0], { double: true }).cone(0.09, 0.14, 0x3a1418, [0, -0.18, 0.06], [Math.PI - 0.15, 0, 0]),
  fer: (k) => { k.put(new THREE.SphereGeometry(0.128, 12, 10, 0, Math.PI, 0.4, 2.2).scale(0.9, 1.15, 1.0), 0x5a5a5e, [0, 0.0, 0.006], [0, 0, 0], { metal: 0.6, double: true }); for (const s of [-1, 1]) k.box(0.042, 0.011, 0.012, 0x050505, [s * 0.04, 0.03, 0.124], [0, s * 0.3, 0]); for (let i = -2; i <= 2; i++) k.box(0.005, 0.04, 0.012, 0x050505, [i * 0.015, -0.055, 0.12]); k.box(0.012, 0.2, 0.012, IRON, [0, 0.03, 0.13], [0, 0, 0], { metal: 0.6 }); },
  lentilles: (k) => { k.box(0.13, 0.044, 0.04, 0x1a1c1a, [0, 0.002, 0.08]).ring(0.1, 0.008, 0x1a1c1a, [0, 0.004, -0.015], undefined, undefined, [0.97, 1.1, 1]); for (const s of [-1, 1]) k.cyl(0.018, 0.022, 0.05, 0x1a1c1a, [s * 0.033, 0.002, 0.115], [Math.PI / 2, 0, 0], {}, 10).cyl(0.015, 0.015, 0.004, 0xff2a14, [s * 0.033, 0.002, 0.142], [Math.PI / 2, 0, 0], { glow: true }, 10); },
};
// dos : origine = os de la poitrine (1,24 m) ; le dos est vers −z (≈ −0,16 m)
const BACK = {
  fagot: (k) => { for (let i = 0; i < 9; i++) k.rod([-0.3 + (i % 2) * 0.05, -0.02 + (i % 3) * 0.055, -0.22 - Math.floor(i / 3) * 0.055], [0.28 + (i % 3) * 0.04, 0.02 + ((i * 2) % 3) * 0.055, -0.22 - Math.floor(i / 3) * 0.055], 0.022, 0.016, i % 2 ? 0x4a3420 : 0x5e4630); for (const s of [-1, 1]) k.ring(0.095, 0.012, ROPE, [s * 0.13, 0.035, -0.27], [0, Math.PI / 2, 0]).rod([s * 0.13, 0.12, -0.23], [s * 0.12, 0.2, 0.0], 0.012, 0.012, ROPE).rod([s * 0.12, 0.2, 0.0], [s * 0.14, -0.02, 0.15], 0.012, 0.012, ROPE); },
  sac: (k) => k.sph(0.17, 0x5a4a34, [0.03, -0.1, -0.27], [1.05, 1.2, 0.75]).cyl(0.05, 0.09, 0.09, 0x5a4a34, [0.03, 0.12, -0.25], [0.1, 0, 0]).ring(0.055, 0.011, ROPE, [0.03, 0.11, -0.25]).sph(0.075, BLOOD, [0.02, -0.22, -0.31], [1.3, 0.8, 0.9]).rod([0.03, 0.16, -0.23], [0.15, 0.2, 0.02], 0.014, 0.014, ROPE).rod([0.15, 0.2, 0.02], [-0.12, -0.2, 0.17], 0.014, 0.014, ROPE).rod([-0.05, 0.13, -0.26], [-0.1, 0.25, -0.28], 0.018, 0.013, BONE).sph(0.024, BONE, [-0.1, 0.26, -0.28]),
  pelle: (k) => k.rod([-0.25, -0.5, -0.2], [0.17, 0.32, -0.21], 0.017, 0.016, WOOD).box(0.17, 0.23, 0.014, IRON, [0.24, 0.45, -0.21], [0, 0, -0.47], { metal: 0.5 }).cone(0.1, 0.09, IRON, [0.31, 0.59, -0.21], [0, 0, -0.47], { metal: 0.5 }).box(0.12, 0.022, 0.022, WOOD, [-0.255, -0.51, -0.2], [0, 0, -0.47]).rod([0.15, 0.2, 0.02], [-0.14, -0.2, 0.17], 0.013, 0.013, 0x3a2818).rod([0.15, 0.2, 0.02], [0.05, 0.1, -0.2], 0.013, 0.013, 0x3a2818),
  poupees: (k) => { k.rod([-0.2, 0.14, -0.19], [0.2, 0.16, -0.19], 0.012, 0.012, WOOD); [[-0.15, 0.18, 0x8a7a5c], [0.0, 0.26, 0x6a2a26], [0.14, 0.2, 0x5c6048]].forEach(([x, L, c]) => { k.rod([x, 0.15, -0.2], [x, 0.15 - L + 0.08, -0.22], 0.005, 0.005, ROPE).sph(0.034, 0xa89878, [x, 0.15 - L + 0.05, -0.23]).cone(0.05, 0.13, c, [x, 0.15 - L - 0.04, -0.23]).rod([x - 0.06, 0.15 - L - 0.02, -0.23], [x + 0.06, 0.15 - L - 0.02, -0.23], 0.01, 0.01, 0xa89878).sph(0.006, 0x0a0806, [x - 0.012, 0.15 - L + 0.055, -0.263]).sph(0.006, 0x0a0806, [x + 0.012, 0.15 - L + 0.055, -0.263]); }); },
  cierges: (k) => { k.box(0.3, 0.32, 0.08, 0x3a2614, [0, -0.02, -0.23]).box(0.34, 0.025, 0.14, 0x3a2614, [0, 0.15, -0.25]).box(0.2, 0.2, 0.02, 0x0c0604, [0, -0.02, -0.265]).sph(0.05, BONE, [0, -0.04, -0.28], [0.9, 1.1, 0.8]).sph(0.013, 0x080402, [-0.02, -0.035, -0.318]).sph(0.013, 0x080402, [0.02, -0.035, -0.318]).candle([-0.12, 0.16, -0.25], 0.11, 0.016).candle([-0.05, 0.16, -0.27], 0.07, 0.016).candle([0.04, 0.16, -0.25], 0.14, 0.018).candle([0.12, 0.16, -0.26], 0.09, 0.015); for (const s of [-1, 1]) k.rod([s * 0.13, 0.12, -0.19], [s * 0.13, 0.2, 0.0], 0.014, 0.014, 0x2a1a0e).rod([s * 0.13, 0.2, 0.0], [s * 0.14, -0.04, 0.15], 0.014, 0.014, 0x2a1a0e); },
  croix: (k) => { k.box(0.07, 0.95, 0.05, WOOD, [0, -0.03, -0.21]).box(0.46, 0.07, 0.05, WOOD, [0, -0.24, -0.21]); [[0, -0.24], [-0.19, -0.24], [0.19, -0.24], [0, 0.38]].forEach(([x, y]) => k.cyl(0.013, 0.013, 0.03, 0x7a7a7a, [x, y, -0.245], [Math.PI / 2, 0, 0], { metal: 0.6 })); k.ring(0.06, 0.012, ROPE, [0, 0.08, -0.21]).ring(0.06, 0.012, ROPE, [0, 0.11, -0.21]); },
  cotes: (k) => { k.path([[0, 0.24, -0.17], [0, 0.05, -0.2], [0, -0.2, -0.19]], 0.022, 0.018, BONE); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const y = 0.18 - i * 0.08, L = 1 - Math.abs(i - 1.5) * 0.14; k.path([[s * 0.015, y, -0.19], [s * 0.13 * L, y + 0.03, -0.3], [s * 0.25 * L, y + 0.06, -0.34], [s * 0.33 * L, y + 0.13, -0.29]], 0.014, 0.004, BONE); } k.sph(0.06, FLESH, [0, 0.02, -0.17], [1.4, 2.4, 0.5]); },
  ailes: (k) => { for (const s of [-1, 1]) { const el = [s * 0.34, 0.36, -0.3]; k.path([[s * 0.06, 0.1, -0.17], [s * 0.2, 0.2, -0.26], el], 0.022, 0.016, BONE); [[0.62, 0.62], [0.72, 0.36], [0.68, 0.08], [0.54, -0.16], [0.36, -0.32]].forEach(([x, y], i) => k.path([i < 4 ? el : [s * 0.2, 0.2, -0.26], [s * (0.34 + x) / 2 * 1.04, (0.36 + y) / 2 + 0.05, -0.34], [s * x, y, -0.3]], 0.012, 0.003, BONE)); } },
};
// main gauche, bras plié ('up') : l'objet se construit vers +z ; bras pendant ('hang') : vers −y
const HAND = {
  bougie: { hold: 'up', make: (k) => k.cyl(0.02, 0.022, 0.2, WAX, [0, -0.07, 0.07], [Math.PI / 2, 0, 0]).sph(0.012, FLAME, [0, -0.07, 0.195], [0.8, 0.8, 1.9], { glow: true }).cyl(0.045, 0.04, 0.008, GOLD, [0, -0.07, 0.03], [Math.PI / 2, 0, 0], { metal: 0.5 }, 10) },
  // feuille de boucher : large lame rectangulaire, trou d'accroche, mitre, manche riveté, sang sur le tranchant
  couteau: { hold: 'hang', make: (k) => {
    const lame = new THREE.Shape([[0, 0], [0.012, -0.03], [0.012, -0.2], [0.03, -0.218], [0.112, -0.206], [0.122, -0.19], [0.116, -0.034], [0.1, -0.012], [0.03, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
    const trou = new THREE.Path(); trou.absarc(0.034, -0.186, 0.009, 0, Math.PI * 2, true); lame.holes.push(trou);
    const fil = new THREE.Shape([[0.108, -0.036], [0.132, -0.045], [0.136, -0.19], [0.112, -0.206]].map(([x, y]) => new THREE.Vector2(x, y)));
    const sang = new THREE.Shape([[0.137, -0.075], [0.09, -0.085], [0.1, -0.11], [0.066, -0.125], [0.085, -0.15], [0.06, -0.172], [0.08, -0.205], [0.114, -0.207], [0.137, -0.19]].map(([x, y]) => new THREE.Vector2(x, y)));
    const plat = (sh, d, c, o) => k.put(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 5 }).translate(-0.03, 0, -d / 2), c, [0, -0.135, 0.02], [0, -Math.PI / 2, 0], o);
    plat(lame, 0.007, 0x8f9294, { metal: 0.7 }); plat(fil, 0.003, 0xd2d6d8, { metal: 0.8 }); plat(sang, 0.0082, BLOOD);
    k.box(0.02, 0.022, 0.05, 0x5a5650, [0, -0.128, 0.025], [0, 0, 0], { metal: 0.6 }).box(0.022, 0.13, 0.034, 0x3a2414, [0, -0.055, 0.02]).box(0.024, 0.026, 0.044, 0x2c1a0e, [0, 0.012, 0.02]);
    for (const y of [-0.095, -0.055, -0.015]) k.cyl(0.0045, 0.0045, 0.026, 0xb0a888, [0, y, 0.02], [0, 0, Math.PI / 2], { metal: 0.7 });
  } },
  lanterne: { hold: 'hang', plumb: true, make: (k) => { k.ring(0.04, 0.005, IRON, [0, -0.13, 0], [0, 0, 0], { metal: 0.6 }).cone(0.065, 0.05, IRON, [0, -0.185, 0], [0, 0, 0], { metal: 0.6 }).cyl(0.035, 0.035, 0.1, 0xff9a40, [0, -0.26, 0], [0, 0, 0], { glow: true }).cyl(0.06, 0.065, 0.022, IRON, [0, -0.32, 0], [0, 0, 0], { metal: 0.6 }); around(4, (a) => k.rod([Math.cos(a) * 0.05, -0.2, Math.sin(a) * 0.05], [Math.cos(a) * 0.055, -0.32, Math.sin(a) * 0.055], 0.004, 0.004, IRON)); } },
  crochet: { hold: 'hang', make: (k) => k.box(0.12, 0.024, 0.024, WOOD, [0, -0.09, 0.01], [0, 1.57, 0]).path([[0, -0.1, 0.01], [0, -0.22, 0.01], [0, -0.3, 0.03], [0, -0.33, 0.08], [0, -0.29, 0.125], [0, -0.24, 0.12]], 0.009, 0.004, 0x7a7a7c, { metal: 0.7 }) },
  clochette: { hold: 'hang', plumb: true, make: (k) => k.cyl(0.012, 0.012, 0.08, WOOD, [0, -0.1, 0.01]).cyl(0.02, 0.055, 0.085, GOLD, [0, -0.18, 0.01], [0, 0, 0], { metal: 0.6 }, 12).sph(0.014, IRON, [0, -0.23, 0.01]) },
  grimoire: { hold: 'up', make: (k) => { k.box(0.13, 0.045, 0.18, 0x3a100c, [0.0, -0.09, 0.05]).box(0.12, 0.035, 0.17, PAPER, [0.006, -0.09, 0.052]).box(0.05, 0.004, 0.05, GOLD, [0, -0.115, 0.05], [0, 0.78, 0], { metal: 0.5 }).sph(0.014, 0xe8e0c8, [0, -0.117, 0.05]).sph(0.006, 0x3a0806, [0, -0.13, 0.05]); } },
  coeur: { hold: 'up', pulse: true, make: (k) => k.sph(0.05, FLESH, [0, -0.08, 0.06], [1, 0.95, 1.25]).sph(0.035, 0x6a1614, [0.025, -0.08, 0.1]).cyl(0.012, 0.014, 0.05, 0x5a1414, [-0.012, -0.08, 0.125], [Math.PI / 2, 0.2, 0]).cyl(0.009, 0.01, 0.05, 0x4a2030, [0.02, -0.08, 0.135], [Math.PI / 2, -0.3, 0]).rod([0, -0.11, 0.03], [0, -0.13, -0.05], 0.007, 0.004, BLOOD) },
  encensoir: { hold: 'hang', plumb: true, make: (k) => { for (const s of [-1, 0, 1]) k.rod([0, -0.08, 0.01], [s * 0.045, -0.33, 0.01 + (s ? 0.02 : -0.045)], 0.003, 0.003, GOLD, { metal: 0.6 }); k.sph(0.06, GOLD, [0, -0.36, 0.01], [1, 0.75, 1], { metal: 0.6 }).cone(0.05, 0.06, GOLD, [0, -0.3, 0.01], [0, 0, 0], { metal: 0.6 }).ring(0.055, 0.008, 0xff6a20, [0, -0.345, 0.01], undefined, { glow: true }); } },
};
// ceinture : origine = bassin (0,93 m) ; devant ≈ +0,15 m, côté gauche ≈ +0,17 m
const BELT = {
  chapelet: (k) => { for (let i = 0; i < 14; i++) { const u = i / 13; k.sph(0.013, 0x4a2a18, [-0.2 + u * 0.1, -0.02 - Math.sin(u * Math.PI) * 0.24, 0.11 + u * 0.075]); } k.box(0.012, 0.07, 0.008, GOLD, [-0.15, -0.31, 0.175], [0, 0, 0], { metal: 0.5 }).box(0.042, 0.012, 0.008, GOLD, [-0.15, -0.295, 0.175], [0, 0, 0], { metal: 0.5 }); },
  fioles: (k) => { k.ring(0.175, 0.012, 0x2a1a0e, [0, 0.03, 0.01], undefined, undefined, [1.08, 0.95, 1.6]); for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; k.cyl(0.016, 0.018, 0.07, 0x7aa8b8, [Math.sin(a) * 0.195, 0.0, 0.01 + Math.cos(a) * 0.175], [0, 0, 0], { metal: 0.4 }, 8).cyl(0.009, 0.009, 0.022, 0x6a5030, [Math.sin(a) * 0.195, 0.045, 0.01 + Math.cos(a) * 0.175]); } },
  cles: (k) => { k.ring(0.06, 0.007, 0x7a7466, [-0.2, -0.05, 0.13], [0, -0.75, 0], { metal: 0.6 }); for (let i = 0; i < 5; i++) { const u = i - 2, x = -0.21 + u * 0.017, z = 0.15 + u * 0.016; k.rod([x, -0.1, z], [x + u * 0.012, -0.23, z + 0.005], 0.007, 0.007, 0x8a8068, { metal: 0.5 }).box(0.03, 0.02, 0.007, 0x8a8068, [x + u * 0.012 + 0.012, -0.222, z + 0.005], [0, -0.75, 0], { metal: 0.5 }); } },
  bible: (k) => { const R = [0, -0.7, 0.05]; k.box(0.14, 0.18, 0.055, 0x3a1410, [-0.2, -0.15, 0.14], R).box(0.13, 0.165, 0.045, PAPER, [-0.195, -0.156, 0.143], R).box(0.013, 0.09, 0.006, GOLD, [-0.219, -0.145, 0.163], R, { metal: 0.5 }).box(0.05, 0.013, 0.006, GOLD, [-0.219, -0.127, 0.163], R, { metal: 0.5 }); for (let i = 0; i < 4; i++) k.ring(0.015, 0.0045, 0x6a6a6c, [-0.18, 0.035 - i * 0.025, 0.13], [0, i % 2 ? 1.57 : 0, 0], { metal: 0.6 }); },
  masques: (k) => { [[-0.21, 0.09, 0xb8ae98], [-0.12, 0.185, 0x8a6048], [0.02, 0.2, 0x8a7a58]].forEach(([x, z, c], i) => { const y = -0.12 - i * 0.02, r = Math.atan2(x, z); k.rod([x * 0.95, 0.02, z * 0.95], [x, y + 0.05, z], 0.004, 0.004, ROPE).put(new THREE.SphereGeometry(0.055, 8, 6).scale(0.85, 1.15, 0.45), c, [x, y, z], [0, r, 0]); for (const s of [-1, 1]) k.sph(0.011, 0x060303, [x + Math.sin(r) * 0.022 + Math.cos(r) * s * 0.019, y + 0.012, z + Math.cos(r) * 0.022 - Math.sin(r) * s * 0.019]); }); },
  chaines: (k) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 13; i++) { const a = -1.5 + (i / 12) * 3, d = Math.cos(a) * (0.09 + j * 0.08); k.ring(0.024, 0.0075, 0x6a6a6e, [Math.sin(a) * 0.225, 0.0 - d, 0.01 + Math.cos(a) * 0.205], [0, a + (i % 2 ? 1.57 : 0), 0.5], { metal: 0.7 }); } },
};

// Où sont les yeux sur chaque masque : [écart, hauteur, profondeur], mesurés sur les modèles (support « head »)
const EYES = {
  aucun: [0.03, -0.007, 0.104], sac: [0.028, 0.056, 0.119], bandeau: [0.034, 0.005, 0.149], cochon: [0.042, 0.035, 0.141], porcelaine: [0.041, 0.025, 0.127],
  bandes: [0.034, 0.012, 0.142], bouc: [0.033, -0.005, 0.106], voile: [0.034, 0.018, 0.146], bec: [0.029, 0.073, 0.087], cerf: [0.039, -0.022, 0.101],
  bois: [0.041, 0.024, 0.093], gueule: [0.026, 0.01, 0.124],
};
function eyesGlow(color, mask) {   // pas de vraie lampe : ajouter ou retirer une lumière oblige à recompiler tous les matériaux
  const k = new Kit();
  if (mask === 'cameraman') return k.cyl(0.02, 0.02, 0.006, color, [-0.025, 0.02, 0.297], [Math.PI / 2, 0, 0], { glow: true }, 12).bake();   // un seul œil : l'objectif
  const [x, y, z] = EYES[mask] || EYES.aucun;
  for (const s of [-1, 1]) k.sph(0.011, color, [s * x, y, z], [1.35, 0.75, 0.45], { glow: true });
  return k.bake();
}
export function crossMesh(item) {     // crucifix tenu : le long de +z (bras plié)
  const o = item.glow ? { glow: true } : { metal: /fer|argent|or/.test(item.id) ? 0.55 : 0 }, k = new Kit();
  k.box(0.03, 0.022, 0.32, item.color, [0, -0.07, 0.09], [0, 0, 0], o).box(0.17, 0.022, 0.03, item.color, [0, -0.07, 0.16], [0, 0, 0], o);
  if (!item.glow) k.box(0.018, 0.02, 0.1, BONE, [0, -0.085, 0.13]).box(0.1, 0.014, 0.014, BONE, [0, -0.085, 0.165]).sph(0.013, BONE, [0, -0.09, 0.19]);
  return k.bake();
}
const flashlight = () => new Kit().cyl(0.017, 0.017, 0.13, 0x18181a, [0, -0.09, 0.015], [0, 0, 0], { metal: 0.4 }, 8).cyl(0.02, 0.03, 0.05, 0x18181a, [0, -0.17, 0.015], [Math.PI, 0, 0], { metal: 0.4 }, 10).bake();

// hat et face : le crâne du modèle de l'exorciste est décalé de 2 cm par rapport à son os
const MOUNT = { head: ['head', 0, 0.11, 0], hat: ['head', 0.02, 0.098, 0.035], face: ['head', 0.02, 0.098, 0.05], chest: ['chest', 0, 0, 0], hips: ['hips', 0, 0, 0], L: ['handL', 0, 0, 0], R: ['handR', 0, 0, 0] };

const QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), EU = new THREE.Euler();

export function applyLook(char, look) {
  const isCult = char.kind !== 'exorciste', full = fullLook(look), L = isCult ? full.cult : full.exo;
  const motif = find((isCult ? CULT : EXO).motif, L.motif), robe = isCult ? find(CULT.robe, L.robe) : find(EXO.coat, L.coat);
  char.root.traverse((o) => {
    if (!o.userData.body) return;
    const map = o.material.map;
    o.material.dispose();
    o.material = clothMaterial(map, char.kind, robe.color, motif, isCult ? null : find(EXO.stole, L.stole).color, isCult ? find(CULT.mask, L.mask).file || L.mask === 'gueule' : !!find(EXO.face, L.face).file);
  });
  // on enlève les objets d'avant
  for (const a of char.accessories || []) { a.gone = true; a.removeFromParent(); a.traverse((o) => { if (o.userData.own) o.geometry.dispose(); }); }
  char.accessories = []; char.hold.L = char.hold.R = null; char.pulse = char.plumb = null;
  const add = (where, obj) => {
    const [bone, x, y, z] = MOUNT[where], g = char.mount(bone), at = new THREE.Group();
    at.position.set(x, y, z); at.add(obj); g.add(at);
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.own = true; } });
    char.accessories.push(g);
    return g;
  };
  const kit = (where, f) => { if (!f) return null; const k = new Kit(); f(k); const o = k.bake(); add(where, o); return o; };
  const file = (where, name, size, off, rot = 0) => {
    const holder = new THREE.Group(), g = add(where, holder);
    loadModel(name, { size, axis: 'max', texSize: 128 }).then((m) => {
      if (!m || g.gone) return;
      m.position.set(off[0], off[1] - m.userData.size.y / 2, off[2]); m.rotation.y = rot; holder.add(m);
    }).catch(() => {});
  };
  if (isCult) {
    const m = find(CULT.mask, L.mask);
    if (m.file && hasModel(m.file)) file('head', m.file, 0.28, [0, 0.005, 0.065], m.rot); else kit('head', FACE[m.id]);
    kit('head', HEAD[L.extra]);
    const ey = find(CULT.eyes, L.eyes); if (ey.color) add('head', eyesGlow(ey.color, m.id));
    kit('chest', BACK[L.dos]);
    const h = HAND[L.main]; if (h) { const o = kit('L', h.make); char.hold.L = h.hold; if (h.pulse) char.pulse = o; if (h.plumb) char.plumb = char.accessories.at(-1); }
    add('R', flashlight());
  } else {
    kit('hat', HEAD[L.hat]);
    const f = find(EXO.face, L.face); if (f.file && hasModel(f.file)) file('face', f.file, 0.3, [0, 0, 0.07]); else kit('face', FACE[f.id]);
    kit('hips', BELT[L.belt]);
    add('R', crossMesh(find(EXO.cross, L.cross))); char.hold.R = 'up';
    file('L', 'lantern', 0.3, [0, -0.25, 0.01]); char.hold.L = 'hang'; char.plumb = char.accessories.at(-1);
  }
  if (!char._lookWrapped) {
    const upd = char.update;
    char.update = (t, dt, v) => {
      upd(t, dt, v);
      if (t) clothTime.value = t;
      if (char.pulse) char.pulse.scale.setScalar(1 + Math.max(0, Math.sin(t * 7)) ** 4 * 0.14);
      if (char.plumb) {   // lanterne, encensoir : pendent à la verticale et se balancent en marchant
        char.plumb.parent.getWorldQuaternion(QA).invert(); char.root.getWorldQuaternion(QB);
        const w = Math.min(1, (v || 0) / 2);
        char.plumb.quaternion.copy(QA).multiply(QB).multiply(QA.setFromEuler(EU.set(Math.sin(t * 5.2) * 0.16 * w + Math.sin(t * 1.3) * 0.03, 0, Math.cos(t * 4.1) * 0.1 * w)));
      }
    };
    char._lookWrapped = true;
  }
  return char;
}
