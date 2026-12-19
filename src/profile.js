// Profils de joueur, gardés sur cette machine : pseudo, emblème, expérience, statistiques, apparence.
// (Les comptes en ligne viendront avec le serveur multijoueur : un profil s'exporte en code pour changer de PC.)
import { DEFAULT_LOOK, CULT, EXO } from './cosmetics.js';

const KEY = 'kanibal.profiles.v1';
export const EMBLEMS = ['☩', '⛧', '✠', '☠', '♆', '⚶', '☽', '✝', '⚚', '◉', '✶', '⌘'];
export const MAX_LEVEL = 20;

// expérience totale pour atteindre un niveau
export const xpFor = (lvl) => Math.round(250 * Math.pow(lvl - 1, 1.45));
export function levelOf(xp) {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++;
  return l;
}

const blankStats = () => ({ games: 0, cultGames: 0, exoGames: 0, cultWins: 0, exoWins: 0, portions: 0, sacrifices: 0, captures: 0, escapes: 0, caged: 0, playTime: 0, bestCultTime: 0 });

function makeProfile(name, emblem = EMBLEMS[0]) {
  return {
    id: Math.random().toString(36).slice(2, 10), name, emblem, created: Date.now(),
    xp: 0, stats: blankStats(), look: JSON.parse(JSON.stringify(DEFAULT_LOOK)), history: [],
  };
}

let store = { active: null, list: [] };
try { store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* rien d'enregistré */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* stockage indisponible */ } };

export const profiles = {
  get list() { return store.list; },
  get active() { return store.list.find((p) => p.id === store.active) || null; },
  create(name, emblem) {
    const p = makeProfile(name.trim().slice(0, 18) || 'Sans nom', emblem);
    store.list.push(p); store.active = p.id; save();
    return p;
  },
  select(id) { if (store.list.some((p) => p.id === id)) { store.active = id; save(); } },
  remove(id) {
    store.list = store.list.filter((p) => p.id !== id);
    if (store.active === id) store.active = store.list[0]?.id || null;
    save();
  },
  update(fn) { const p = this.active; if (!p) return; fn(p); save(); },
  // code à copier sur une autre machine
  exportCode() {
    const p = this.active; if (!p) return '';
    return btoa(unescape(encodeURIComponent(JSON.stringify(p))));
  },
  importCode(code) {
    const p = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
    if (!p || typeof p.name !== 'string' || typeof p.xp !== 'number') throw new Error('code invalide');
    p.id = Math.random().toString(36).slice(2, 10);
    p.stats = { ...blankStats(), ...p.stats }; p.look = { ...DEFAULT_LOOK, ...p.look };
    store.list.push(p); store.active = p.id; save();
    return p;
  },
  // fin de partie : expérience gagnée et nouvelles apparences débloquées
  record(r) {
    const p = this.active; if (!p) return null;
    const before = levelOf(p.xp);
    let xp = 60;
    const lines = [['Partie jouée', 60]];
    if (r.role === 'cult') {
      if (r.portionsFed) { lines.push([`${r.portionsFed} portions données`, r.portionsFed * 8]); xp += r.portionsFed * 8; }
      if (r.escapes) { lines.push([`${r.escapes} évasion(s)`, r.escapes * 60]); xp += r.escapes * 60; }
      if (r.won) { lines.push(['Le cadavre se relève', 300]); xp += 300; }
      if (r.draw) { lines.push([r.escaped ? 'Évadé par la trappe' : 'Jamais enfermé', 120]); xp += 120; }
    } else {
      if (r.caged) { lines.push([`${r.caged} membre(s) enfermé(s)`, r.caged * 70]); xp += r.caged * 70; }
      if (r.blessings) { lines.push([`${r.blessings} bénédiction(s)`, r.blessings * 30]); xp += r.blessings * 30; }
      if (r.won) { lines.push(['Le rituel est brisé', 300]); xp += 300; }
      if (r.draw) { lines.push(['Match nul', 100]); xp += 100; }
    }
    const mult = { paisible: 0.5, facile: 0.8, normal: 1, cauchemar: 1.5 }[r.difficulty] || 1;
    if (mult !== 1) lines.push([`Difficulté ×${mult}`, 0]);
    xp = Math.round(xp * mult);
    const s = p.stats;
    s.games++; s.playTime += r.time || 0;
    if (r.role === 'cult') { s.cultGames++; if (r.won) { s.cultWins++; if (!s.bestCultTime || r.time < s.bestCultTime) s.bestCultTime = Math.round(r.time); } }
    else { s.exoGames++; if (r.won) s.exoWins++; }
    s.portions += r.portionsFed || 0; s.sacrifices += r.sacrifices || 0; s.captures += r.captures || 0; s.escapes += r.escapes || 0; s.caged += r.caged || 0;
    p.xp += xp;
    p.history.unshift({ at: Date.now(), role: r.role, won: r.won, draw: !!r.draw, difficulty: r.difficulty, xp });
    p.history = p.history.slice(0, 20);
    save();
    const after = levelOf(p.xp);
    const unlocked = [];
    if (after > before) {
      for (const [cat, list] of [['Secte', CULT.robe], ['Secte', CULT.mask], ['Secte', CULT.extra], ['Secte', CULT.eyes], ['Exorciste', EXO.coat], ['Exorciste', EXO.stole], ['Exorciste', EXO.cross], ['Exorciste', EXO.hat]]) {
        for (const it of list) if (it.lvl > before && it.lvl <= after) unlocked.push(`${cat} : ${it.name}`);
      }
    }
    return { xp, lines, before, after, unlocked, total: p.xp };
  },
};
