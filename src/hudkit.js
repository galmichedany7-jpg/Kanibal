// Briques communes aux overlays de la secte et de l'exorciste : pictogrammes, touches, anneau de maintien,
// objectif (temps + rituel), cartes des joueurs. Un seul langage visuel, un accent de couleur par camp (hud.css).
const P = {   // pictogrammes 24 × 24, pleins (fill) ou au trait (classe « l »)
  crucifix: '<path d="M10.2 2h3.6v5.2H19v3.6h-5.2V22h-3.6V10.8H5V7.2h5.2z"/>',
  secte: '<g class="l"><circle cx="12" cy="12" r="9.2"/><path d="M12 21.2 6.6 4.6l14.2 10.2H3.2L17.4 4.6z"/></g>',
  pray: '<path d="M12 7.5c-4 0-7.3 2.4-9 5.5 1.700 3.100 5 5.500 9 5.500s7.300-2.400 9-5.500c-1.700-3.100-5-5.500-9-5.500zm0 9a3.500 3.500 0 1 1 0-7 3.500 3.500 0 0 1 0 7z"/><circle cx="12" cy="13" r="1.500"/><path class="l" d="M12 1.500v3M5.500 3.200 7 5.800M18.500 3.200 17 5.800"/>',
  salt: '<path d="M8.500 2h7l1 3.500h-9zM7 7h10l1 7H6z"/><circle cx="3.500" cy="20" r="1.300"/><circle cx="8" cy="18.500" r="1.300"/><circle cx="12" cy="20.500" r="1.300"/><circle cx="16" cy="18.500" r="1.300"/><circle cx="20.500" cy="20" r="1.300"/>',
  double: '<circle cx="8.500" cy="6.500" r="3.500"/><path d="M2 21c0-6 2.500-9.500 6.500-9.500S15 15 15 21z"/><path class="l" d="M14 3.400a3.400 3.400 0 0 1 1.500 6.400M16.500 12c3.300.9 5.300 4.200 5.300 8.900h-3.500"/>',
  bless: '<path fill-rule="evenodd" d="M12 1.500S4.500 10 4.500 15a7.500 7.500 0 0 0 15 0C19.500 10 12 1.500 12 1.500zm1 9.500v2.500h2.500v2H13V20h-2v-4.500H8.500v-2H11V11z"/>',
  mic: '<rect x="8.500" y="2" width="7" height="12" rx="3.500"/><path class="l" d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
  mute: '<rect x="8.500" y="2" width="7" height="12" rx="3.500"/><path class="l" d="M5 11a7 7 0 0 0 14 0M12 18v4M3 3l18 18"/>',
  leg: '<path d="M8 2h6l-.5 8 1 6.500 5 2.500v3H8.500L8 16 7 10z"/><path class="l cut" d="M3 13.500l15-5"/>',
  eye: '<path d="M2 12c2-4 5.700-6.500 10-6.500S20 8 22 12c-2 4-5.700 6.500-10 6.500S4 16 2 12zm10 4a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" fill-rule="evenodd"/><circle cx="12" cy="12" r="1.800"/>',
  mouth: '<path d="M2 12c3-4.500 6-6.500 8-6.500 1 0 1.500.8 2 .8s1-.8 2-.8c2 0 5 2 8 6.500-3 4.500-6 6.500-10 6.500S5 16.500 2 12z"/><path class="l cut" d="M6 9v6M10 9v6M14 9v6M18 9v6"/>',
  lamp: '<path d="M2 9h11l4-3.500v13L13 15H2z"/><path class="l" d="M19.500 8.500 22 7M19.800 12H22.500M19.500 15.500 22 17"/>',
  run: '<circle cx="15" cy="4" r="2.300"/><path class="l" d="M6 9.500 10.500 7l4 2-3 5 3.500 3-1 5M11.500 14l-2 3.500H4.500M14.500 9l2 3h3.500"/>',
  meat: '<path fill-rule="evenodd" d="M15 3c-5 0-10 3.500-10.500 8.500-.2 2-2 3-2 5S4.500 21 7 21c5.500 0 14.500-3.500 14.500-11C21.500 6 19 3 15 3zm1 4.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/><circle cx="16" cy="10.500" r="1.200"/>',
  tub: '<path d="M2 11h20v2.500c0 3.500-2.500 6-6 6H8c-3.500 0-6-2.500-6-6z"/><path class="l" d="M6 19.500 5 22M18 19.500l1 2.500M5 10V5.500a2.500 2.500 0 0 1 5 0"/>',
  free: '<circle cx="12" cy="6.500" r="4"/><path d="M4 21.500c0-6 3-9 8-9s8 3 8 9z"/>',
  hidden: '<path class="l" d="M3 12c2-3.700 5.300-6 9-6s7 2.300 9 6c-2 3.700-5.300 6-9 6s-7-2.300-9-6zM4 20 20 4"/>',
  down: '<circle cx="4.800" cy="14" r="3"/><path d="M9 12.500c5-1 9-.5 13 3V19H9z"/><path class="l" d="M12 3v5M9.500 6 12 8.500 14.500 6"/>',
  carried: '<circle cx="9" cy="5" r="3"/><path d="M5 22V13c0-2.500 1.500-4 4-4s4 1.500 4 4v9z"/><path d="M11 8h8.500c1.500 0 2.500 1 2.500 2.500V16h-3v-4h-6z"/>',
  caged: '<path class="l" d="M4 8.500C4 5 7.500 2.500 12 2.500S20 5 20 8.500V21H4zM8 7v14M12 6v15M16 7v14M4 12h16"/>',
  dead: '<path fill-rule="evenodd" d="M12 2c-5 0-9 3.600-9 8.500 0 3 1.500 5 3.500 6.300V20h11v-3.200c2-1.300 3.500-3.300 3.500-6.300C21 5.600 17 2 12 2zM8.500 13a2.200 2.200 0 1 1 0-4.400 2.200 2.200 0 0 1 0 4.400zm7 0a2.200 2.200 0 1 1 0-4.400 2.200 2.200 0 0 1 0 4.400zM12 13l1.300 2.800h-2.600z"/>',
  escaped: '<path d="M4 2h10v20H4zM11 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" fill-rule="evenodd"/><path class="l" d="M16 12h6M19.500 9l3 3-3 3"/>',
  arrow: '<path d="M12 2 20 21 12 16.500 4 21z"/>',
  bolt: '<path d="M13.500 1.500 4 14h6.500L9 22.500 19.500 9.500H13z"/>',
  quit: '<path class="l" d="M10 4H4v16h6M9 12h12M17 8l4 4-4 4"/>',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// n'écrit dans la page que si le contenu change (appelé à chaque image)
const last = new WeakMap();
export function html(el, s) { if (last.get(el) !== s) { last.set(el, s); el.innerHTML = s; } }
// texte du jeu : « [E] Fouiller » devient une touche dessinée ; tout le reste est échappé (les pseudos passent par ici)
export const keys = (t) => esc(t).replace(/\[([^\]]{1,8})\]/g, '<kbd>$1</kbd>');
export const say = (el, t) => html(el, keys(t || ''));

const $ = (id) => document.getElementById(id);
const RING = 2 * Math.PI * 20;
export function setHold(k) {   // anneau autour du viseur tant qu'on maintient E
  const r = $('hold'), on = k > 0;
  $('holdbar').classList.toggle('on', on);
  r.style.strokeDashoffset = `${RING * (1 - Math.min(1, Math.max(0, k)))}`;
}
export function setObjective({ time, frozen, portions, target, label }) {
  const s = Math.max(0, time), t = $('tape'), k = Math.min(1, portions / target);
  html(t, `${frozen ? '<i>❚❚</i>' : ''}${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
  t.classList.toggle('urgent', s < 120);
  html($('ritual'), `${icon('tub')}<span class="nm">${label}</span><span class="tr"><i style="width:${(k * 100).toFixed(1)}%"></i></span><b>${portions}<small>/${target}</small></b>`);
}
export function setBattery(k, off) {
  const b = $('battery');
  html(b, `${icon('lamp')}<span><i style="width:${Math.round(k * 100)}%"></i></span>`);
  b.classList.toggle('low', k < 0.2); b.classList.toggle('off', !!off);
}
// carte d'un joueur : { name, state, note, secs, captures, injuries: ['leg'…], left }
const ICON_OF = { free: 'free', seek: 'free', hidden: 'hidden', tohide: 'free', down: 'down', carried: 'carried', caged: 'caged', dead: 'dead', escaped: 'escaped' };
export function rosterHTML(list) {
  return list.map((p) => `<div class="pc ${p.left ? 'dead' : p.state}"><span class="av">${icon(ICON_OF[p.state] || 'free')}</span>
    <span class="tx"><b>${esc(p.name)}</b><small>${esc(p.note || '')}</small></span>${p.secs != null ? `<span class="sec">${p.secs}</span>` : ''}
    <span class="ft">${(p.injuries || []).map((k) => icon(k)).join('')}<span class="pips" title="captures">${[0, 1, 2].map((i) => `<i class="${i < p.captures ? 'on' : ''}"></i>`).join('')}</span></span></div>`).join('');
}
