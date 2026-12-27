// Réglages du joueur (gardés dans le navigateur / l'application) : contrôles, son, micro, image.
// settings.get() renvoie l'objet courant ; settings.set(k, v) l'enregistre et prévient les abonnés.

const KEY = 'kanibal.settings.v1';

export const DEFAULTS = {
  // contrôles
  sens: 1,            // sensibilité de la souris (×)
  invertY: false,
  fov: 72,
  // son
  master: 0.8,
  ambience: 1,
  // micro (chat de proximité)
  micSens: 0.45,      // 0 = peu sensible, 1 = très sensible
  micMode: 'open',    // open : voix ouverte · ptt : appuyer pour parler (B)
  micOut: 'speakers', // speakers : haut-parleurs, l'anti-écho coupe le micro quand les autres parlent · headset : casque
  voiceVol: 1,        // volume des voix des autres joueurs (chat de proximité)
  // image
  quality: 'high',    // low | medium | high
  vhs: 'normal',      // off | light | normal
  brightness: 1,
  photoTex: true,     // textures détaillées (Krea) ; sinon les motifs dessinés
  // interface
  hudScale: 1,
  showFps: false,
  hints: true,        // bulles d'aide au début de la partie
};

let current = { ...DEFAULTS };
try { Object.assign(current, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* réglages abîmés : on garde ceux par défaut */ }
const subs = new Set();

export const settings = {
  get: () => current,
  set(k, v) {
    current[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* stockage plein ou interdit */ }
    for (const f of subs) f(current, k);
  },
  reset() {
    current = { ...DEFAULTS };
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* idem */ }
    for (const f of subs) f(current, null);
  },
  on(f) { subs.add(f); f(current, null); return () => subs.delete(f); },
};

// Description des réglages pour l'écran « Paramètres » (onglets, libellés, bornes)
export const SETTINGS_UI = [
  { tab: 'Contrôles', items: [
    { k: 'sens', label: 'Sensibilité de la souris', type: 'range', min: 0.2, max: 3, step: 0.05, fmt: (v) => `×${v.toFixed(2)}` },
    { k: 'invertY', label: "Inverser l'axe vertical", type: 'toggle' },
    { k: 'fov', label: 'Champ de vision', type: 'range', min: 60, max: 100, step: 1, fmt: (v) => `${v}°` },
  ] },
  { tab: 'Son', items: [
    { k: 'master', label: 'Volume général', type: 'range', min: 0, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)} %` },
    { k: 'ambience', label: 'Ambiance (vent, bruits du manoir)', type: 'range', min: 0, max: 1.5, step: 0.01, fmt: (v) => `${Math.round(v * 100)} %` },
  ] },
  { tab: 'Micro', items: [
    { k: 'micSens', label: 'Sensibilité du micro', type: 'range', min: 0, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)} %`, test: true },
    { k: 'micMode', label: 'Mode du micro', type: 'select', options: [['open', 'Voix ouverte'], ['ptt', 'Appuyer pour parler (B)']] },
    { k: 'micOut', label: 'Vous entendez les autres sur', type: 'select', options: [['speakers', 'Haut-parleurs (anti-écho)'], ['headset', 'Casque ou écouteurs']] },
    { k: 'voiceVol', label: 'Volume des voix (chat de proximité)', type: 'range', min: 0, max: 2, step: 0.05, fmt: (v) => `${Math.round(v * 100)} %` },
  ] },
  { tab: 'Image', items: [
    { k: 'quality', label: 'Qualité', type: 'select', options: [['low', 'Basse (sans ombres)'], ['medium', 'Moyenne'], ['high', 'Haute']] },
    { k: 'vhs', label: 'Filtre caméscope', type: 'select', options: [['normal', 'Normal'], ['light', 'Léger (image plus nette)'], ['off', 'Désactivé']] },
    { k: 'photoTex', label: 'Textures détaillées (au prochain lancement de partie)', type: 'toggle' },
    { k: 'brightness', label: 'Luminosité', type: 'range', min: 0.6, max: 1.8, step: 0.01, fmt: (v) => `${Math.round(v * 100)} %` },
  ] },
  { tab: 'Interface', items: [
    { k: 'hudScale', label: "Taille de l'interface", type: 'range', min: 0.75, max: 1.5, step: 0.05, fmt: (v) => `${Math.round(v * 100)} %` },
    { k: 'hints', label: "Bulles d'aide en début de partie", type: 'toggle' },
    { k: 'showFps', label: 'Afficher les infos techniques (F3)', type: 'toggle' },
  ] },
];
