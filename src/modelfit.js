// Réglages des modèles 3D de meubles (fichiers src/assets/modeles/<nom>.glb, <nom> = nom du meuble dans furniture.js)
// Repère du jeu : face avant vers +z, dos contre le mur en -z, posé au sol.
//   rot   : quarts de tour appliqués au modèle pour le remettre face à +z (Tripo sort les objets face à +x → -1 ; TRELLIS et Rodin sont déjà dans l'axe → 0, ou 2 s'ils sont de dos)
//   pad   : marge (m) retirée de la largeur / profondeur pour éviter de rentrer dans les murs
//   tex   : résolution de texture en jeu (PS2 : 128 à 256)
//   w/h/d : taille du modèle si elle diffère de celle du meuble (luminaires : h = du plafond au bas de la lampe)
export const MODEL_FIT = {
  bed: { rot: -1 },
  wardrobe: { rot: -1 },
  dresser: { rot: -1 },
  armchair: { rot: -1 },
  sofa: { rot: -1 },
  chair: { rot: -1 },
  fireplace: { rot: -1 },
  grandfatherClock: { rot: -1 },
  piano: { rot: -1 },
  // série 2 (TRELLIS / Rodin)
  bookshelf: { rot: 0 },
  diningTable: { rot: 0 },
  kitchenTable: { rot: 0 },
  desk: { rot: 0 },
  sideboard: { rot: 0 },
  nightstand: { rot: 0 },
  smallTable: { rot: 0 },
  coffeeTable: { rot: 0 },
  cabinet: { rot: 0 },
  chest: { rot: 0 },
  stove: { rot: 0 },
  icebox: { rot: 0 },
  coffin: { rot: 0 },
  bedSingle: { rot: 0 },
  toilet: { rot: 0 },
  washstand: { rot: 0 },
  barrel: { rot: 0 },
  crate: { rot: 0 },
  // luminaires (accrochés au plafond) et décor mural (dos contre le mur) : orientation automatique
  chandelier: { h: 1.1 },
  pendant: { h: 1.0 },
  bulb: { h: 0.62, w: 0.2, d: 0.2 },
  lantern: { h: 1.5, w: 0.3, d: 0.3 },
};
