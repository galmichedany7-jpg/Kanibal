// Menus : hub (Jouer, Personnaliser, Profil, Paramètres, Commandes, Crédits, Quitter), création de profil,
// pause (Échap), briefing avant la partie et écran de fin (expérience gagnée, déblocages).
import { settings, SETTINGS_UI } from './settings.js';
import { profiles, EMBLEMS, levelOf, xpFor, MAX_LEVEL } from './profile.js';
import { CULT, EXO, DEFAULT_LOOK, fullLook } from './cosmetics.js';
import { fillThumbs } from './thumbs.js';
import { DIFFICULTIES, VERSION, END_REASON } from './rules.js';
import { net, Net, defaultServer, webAddress, wakeServer } from './net.js';
import { feedback } from './feedback.js';
import { icon } from './hudkit.js';

export const IS_APP = /Electron/i.test(navigator.userAgent);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min ${String(s % 60).padStart(2, '0')}`; };
const hex = (c) => `#${(c ?? 0x888888).toString(16).padStart(6, '0')}`;

// ---------------------------------------------------------------- textes partagés
export const ROLES = {
  cult: {
    name: 'La secte', icon: icon('secte'),
    pitch: 'Fouillez le domaine, rapportez la viande au cadavre de la baignoire avant l’aube. Et ne croisez pas l’exorciste.',
    goal: (o) => `Apporter la viande au cadavre avant la fin de la cassette (15 min).${o.diff === 'paisible' ? '' : ' L’exorciste arrive au bout d’un moment : cachez-vous, éteignez la lampe, fuyez.'}`,
  },
  exo: {
    name: 'L’exorciste', icon: icon('crucifix'),
    pitch: 'Une secte nourrit un cadavre. Frappez ses membres, enfermez-les, bénissez la baignoire. Tenez jusqu’à l’aube.',
    goal: (o) => o.net ? 'La secte nourrit le cadavre. Enfermez tous ses membres ou tenez 15 minutes.' : `${o.cultists || 3} membres de la secte (joués par l’ordinateur) nourrissent le cadavre. Enfermez-les tous ou tenez 15 minutes.`,
  },
};
const KEYS = {
  common: [['Z Q S D', 'se déplacer'], ['Souris', 'regarder'], ['Maj', 'courir'], ['Ctrl / C', "s'accroupir"], ['Espace', 'sauter · escalader ce qui est devant soi'], ['F', 'lampe torche'], ['V', 'couper le micro'], ['B', 'parler (si « appuyer pour parler »)'], ['Échap', 'pause']],
  cult: [['E', 'ramasser · fouiller (maintenir) · nourrir'], ['1 à 5 / molette', 'choisir un objet (même chiffre : le ranger)'], ['Tab / I', 'ouvrir et fermer le sac'], ['Clic / R', 'utiliser l’objet'], ['G', 'lâcher'], ['X', 'se sacrifier (à la baignoire)'], ['Q', 'sentir le cadavre'], ['T', 'se cacher dans une armoire, un cercueil']],
  exo: [['Clic / R', 'frapper au crucifix (2 coups : à terre)'], ['1 · 2 · 3', 'devant une cage : blesser (jambe · œil · bouche)'], ['E', 'porter un corps · l’enfermer · fouiller une cachette · bénir'], ['Q', 'prière (révèle la secte)'], ['G', 'ligne de sel'], ['T', 'le double (puis échanger)']],
  dev: [['F2', 'mode dieu (outils de test)'], ['N', 'marche · vol · noclip'], ['F3', 'infos techniques']],
};
const STEPS = {
  cult: ['<b>Fouillez</b>La viande est cachée partout dans le domaine : meubles, coffres, tombes.', '<b>Nourrissez</b>Portez-la au cadavre de la baignoire avant la fin des 15 minutes.', '<b>Cachez-vous</b>Éteignez la lampe, parlez bas : l’exorciste vous voit et vous entend.'],
  exo: ['<b>Traquez</b>Frappez au crucifix. Au dernier coup, le membre de la secte s’effondre.', '<b>Enfermez</b>Portez-le jusqu’à une cage de purification avant qu’il se dégage.', '<b>Bénissez</b>Retardez le rituel à la baignoire, et tenez jusqu’à l’aube.'],
};
const CATS = {
  cult: [['robe', 'Bure'], ['motif', 'Motif'], ['mask', 'Masque'], ['eyes', 'Yeux'], ['extra', 'Coiffe'], ['main', 'Main gauche'], ['dos', 'Dos']],
  exo: [['coat', 'Soutane'], ['motif', 'Motif'], ['stole', 'Étole'], ['cross', 'Crucifix'], ['hat', 'Chapeau'], ['face', 'Visage'], ['belt', 'Ceinture']],
};
export function controlsHTML(role = null) {
  const block = (title, list) => `<div class="kb"><h4>${title}</h4>${list.map(([k, v]) => `<div><b>${k.split(' / ').map((x) => `<kbd>${x}</kbd>`).join(' / ')}</b><span>${v}</span></div>`).join('')}</div>`;
  return `<div class="kbs">${block('Déplacements', KEYS.common)}${!role || role === 'cult' ? block('La secte', KEYS.cult) : ''}${!role || role === 'exo' ? block("L'exorciste", KEYS.exo) : ''}${role ? '' : block('Tests', KEYS.dev)}</div>`;
}

// ---------------------------------------------------------------- panneau des réglages (hub et pause)
export function settingsPanel(root, { voice } = {}) {
  let tab = 0, raf = 0;
  const draw = () => {
    const S = settings.get(), T = SETTINGS_UI[tab];
    root.innerHTML = `<div class="tabs">${SETTINGS_UI.map((t, i) => `<button class="tab${i === tab ? ' on' : ''}" data-tab="${i}">${t.tab}</button>`).join('')}</div>
      <div class="rows">${T.items.map((it) => {
        let ctl = '';
        if (it.type === 'range') ctl = `<input type="range" min="${it.min}" max="${it.max}" step="${it.step}" value="${S[it.k]}" data-k="${it.k}"><output>${it.fmt(+S[it.k])}</output>`;
        else if (it.type === 'toggle') ctl = `<button class="switch${S[it.k] ? ' on' : ''}" data-k="${it.k}" role="switch" aria-checked="${!!S[it.k]}"><i></i></button>`;
        else ctl = `<div class="seg">${it.options.map(([v, l]) => `<button class="${S[it.k] === v ? 'on' : ''}" data-k="${it.k}" data-v="${v}">${l}</button>`).join('')}</div>`;
        return `<div class="row"><label>${it.label}</label><div class="ctl">${ctl}</div></div>${it.test ? '<div class="row mic"><label>Test du micro</label><div class="ctl"><button class="small" data-mic>Activer le micro</button><div class="meter"><i></i><em></em></div><small data-mict></small></div></div>' : ''}`;
      }).join('')}</div>
      <div class="foot"><button class="ghost small" data-reset>Réglages par défaut</button><small>Enregistré automatiquement.</small></div>`;
  };
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.k; if (!k || e.target.type !== 'range') return;
    const it = SETTINGS_UI[tab].items.find((x) => x.k === k);
    settings.set(k, +e.target.value); e.target.nextElementSibling.textContent = it.fmt(+e.target.value);
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { tab = +b.dataset.tab; draw(); return; }
    if (b.dataset.reset != null) { settings.reset(); draw(); return; }
    if (b.dataset.mic != null) { voice?.start?.(); b.textContent = 'Parlez…'; return; }
    const k = b.dataset.k; if (!k) return;
    if (b.classList.contains('switch')) settings.set(k, !settings.get()[k]);
    else settings.set(k, b.dataset.v);
    draw();
  });
  // jauge du test micro : les seuils de chuchotement / parole / cri
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const m = root.querySelector('.meter'); if (!m || !voice) return;
    const l = voice.level?.() ?? 0;
    m.querySelector('i').style.width = `${Math.round(l * 100)}%`;
    const st = voice.state;
    root.querySelector('[data-mict]').textContent = st === 'on' ? (l < 0.1 ? 'silence' : l < 0.35 ? 'chuchotement' : l < 0.65 ? 'parole' : l < 0.85 ? 'fort' : 'CRI') : st === 'denied' ? 'micro refusé par le système' : '';
  };
  draw(); tick();
  return { redraw: draw, dispose: () => cancelAnimationFrame(raf) };
}

// ---------------------------------------------------------------- le hub
export function createMenus({ sound, voice, preview, onPlay, onResume, onRestart, onQuitToHub, onOnlineStart, onView, seed }) {
  const root = document.createElement('div');
  root.id = 'ui';
  document.body.appendChild(root);
  const click = () => sound?.uiClick?.();
  let view = 'play', playOpts = { role: 'cult', diff: 'normal', cultists: 3, seed: '' }, custRole = 'cult', custCat = 'robe';
  try { Object.assign(playOpts, JSON.parse(localStorage.getItem('kanibal.lastplay') || '{}'), { seed: '' }); } catch { /* rien */ }

  // -------------------------------------------------------------- squelette
  root.innerHTML = `
    <div id="hub" class="ui-screen" hidden>
      <header>
        <div class="logo"><h1>KANIBAL</h1></div>
        <nav aria-label="Menu principal">
        <button data-nav="play">Jouer</button>
        <button data-nav="online">En ligne</button>
        <button data-nav="custom">Personnaliser</button>
        <button data-nav="profile">Profil</button>
        <button data-nav="settings">Paramètres</button>
        <button data-nav="keys">Commandes</button>
        <button data-nav="credits">Crédits</button>
        <button data-nav="quit" class="quit" title="Quitter" aria-label="Quitter">${icon('quit')}</button>
      </nav>
        <button class="chip" data-nav="profile" title="Votre profil"></button>
      </header>
      <main></main>
      <footer><span class="osd"><kbd>↑ ↓ ← →</kbd> choisir <kbd>Entrée</kbd> valider <kbd>Échap</kbd> retour</span><span>v${import.meta.env.VITE_KANIBAL_BUILD || VERSION}</span><span data-seed></span></footer>
    </div>
    <div id="modal" class="ui-modal" hidden></div>
    <div id="pause" class="ui-screen ui-pause" hidden></div>
    <div id="briefing" class="ui-screen" hidden></div>
    <div id="end" class="ui-screen" hidden></div>`;
  const $ = (s) => root.querySelector(s);
  const hub = $('#hub'), main = $('#hub main'), modal = $('#modal'), pauseEl = $('#pause'), briefEl = $('#briefing'), endEl = $('#end');
  $('[data-seed]').textContent = `domaine n° ${seed}`;
  let settingsUI = null;
  const freeSettings = () => { settingsUI?.dispose(); settingsUI = null; };

  function chip() {
    const p = profiles.active;
    const c = $('.chip');
    if (!p) { c.innerHTML = '<span class="em">?</span><span><b>Aucun profil</b><small>Créer un profil</small></span>'; return; }
    const l = levelOf(p.xp), a = xpFor(l), b = xpFor(Math.min(MAX_LEVEL, l + 1));
    const k = l >= MAX_LEVEL ? 1 : (p.xp - a) / (b - a);
    c.innerHTML = `<span class="em">${esc(p.emblem)}</span><span><b>${esc(p.name)}</b><small>Niveau ${l}${l >= MAX_LEVEL ? ' (max)' : ` · ${p.xp - a} / ${b - a} XP`}</small><em><u style="width:${Math.round(k * 100)}%"></u></em></span>`;
  }

  // -------------------------------------------------------------- vues
  // -------------------------------------------------------------- en ligne : serveur, code du salon, rôles, lancement
  let netErr = '', netBusy = false, joinCode = (new URLSearchParams(location.search).get('join') || '').toUpperCase().slice(0, 5);
  wakeServer();
  const myLook = () => fullLook(profiles.active?.look);
  // profil du compte KSV : s'il est plus avancé que celui de cet ordinateur, on le reprend
  function cloudProfile() {
    const c = net.profile; if (!c || typeof c.xp !== 'number') return;
    if (!profiles.active) profiles.create(net.me.name, EMBLEMS[0]);
    if (c.xp > profiles.active.xp) { profiles.update((p) => { p.xp = c.xp; p.stats = { ...p.stats, ...c.stats }; p.look = fullLook({ cult: { ...p.look?.cult, ...c.look?.cult }, exo: { ...p.look?.exo, ...c.look?.exo } }); if (Array.isArray(c.history)) p.history = c.history; }); chip(); }
  }
  async function netConnect() {
    const url = (main.querySelector('[data-neturl]')?.value || '').trim() || defaultServer();
    if (url !== defaultServer()) localStorage.setItem('kanibal.server', url);
    netErr = ''; netBusy = true; render();
    const S = Net.session();
    try { await net.connect(url, { name: profiles.active?.name || 'Invité', resume: S?.url === url ? S.key : null, patient: true }); cloudProfile(); } catch (e) { netErr = e.message; }
    netBusy = false;
    if (net.connected && joinCode.length === 5) setTimeout(() => {   // lien d'invitation : il l'emporte sur un ancien salon
      if (net.room?.code === joinCode) return;
      if (net.inRoom) net.leave();
      net.join(joinCode, myLook());
    }, 200);
    if (view === 'online') render();
  }
  const redraw = () => { if (view === 'online' && !hub.hidden) render(); };
  net.on('room', () => { netErr = ''; redraw(); });
  net.on('left', redraw);
  net.on('close', () => { net.room = null; netErr = 'Connexion au serveur perdue.'; redraw(); });
  net.on('error', (m) => { netErr = m.msg; if (m.code === 'kicked') net.room = null; redraw(); });
  net.on('start', (m) => { if (!hub.hidden && net.room?.phase === 'lobby') onOnlineStart?.(m); });

  // les 6 places du salon : 1 exorciste, 5 membres de la secte
  function slots(room, host) {
    const card = (p) => `<div class="pslot ${p.role}${p.id === net.me.id ? ' me' : ''}${p.ready || p.id === room.host ? ' ready' : ''}">${ROLES[p.role].icon}<b>${esc(p.name)}</b>
      <small>${p.id === room.host ? 'Hôte' : p.ready ? 'Prêt' : 'Pas prêt'}${p.id === net.me.id ? ' · vous' : ''}</small>${host && p.id !== net.me.id && room.phase === 'lobby' ? `<button class="small ghost" data-kick="${esc(p.id)}">Retirer</button>` : ''}</div>`;
    const list = (r, n) => { const L = room.players.filter((p) => p.role === r); return L.map(card).join('') + `<div class="pslot ${r} empty">${ROLES[r].icon}<b>Place libre</b><small>${r === 'exo' ? 'exorciste' : 'secte'}</small></div>`.repeat(Math.max(0, n - L.length)); };
    return list('exo', 1) + list('cult', 5);
  }

  const views = {
    online() {
      const room = net.room, err = netErr ? `<p class="neterr">${esc(netErr)}</p>` : '';
      if (!net.connected) {
        main.innerHTML = `<h2>En ligne</h2>
          <p>1 exorciste contre 1 à 5 membres de la secte, avec le chat vocal de proximité.</p>${err}
          <div class="opts"><div class="opt"><label>Serveur</label><div class="seedrow"><input class="wide" data-neturl value="${esc(defaultServer())}" spellcheck="false"><small>Déjà réglé pour les playtests : n’y touchez que si on vous donne une autre adresse.</small></div></div></div>
          <div class="go"><button class="big" data-netgo ${netBusy ? 'disabled' : ''}>${netBusy ? 'Connexion…' : 'Se connecter'}</button><span class="mp">${netBusy ? 'Si personne n’a joué récemment, le serveur met jusqu’à une minute à se réveiller.' : profiles.active ? `Pseudo : ${esc(profiles.active.name)}` : 'Sans profil, vous serez « Invité ».'}</span></div>`;
        return;
      }
      if (!room) {
        main.innerHTML = `<h2>En ligne</h2><p>Connecté : <b>${esc(net.me.name)}</b> ${net.me.guest ? '(invité)' : '(compte KSV)'}.</p>${err}
          <div class="opts">
            <div class="opt"><label>Créer un salon</label><div class="seedrow"><button class="big" data-mk>Créer</button><small>Vous recevez un code à donner à vos amis.</small></div></div>
            <div class="opt"><label>Rejoindre</label><div class="seedrow"><input data-code placeholder="CODE" maxlength="5" value="${esc(joinCode)}" spellcheck="false"><button class="big" data-joingo>Rejoindre</button></div></div>
          </div>
          <div class="row2"><button class="ghost small" data-netoff>Se déconnecter</button></div>`;
        return;
      }
      const me = room.players.find((p) => p.id === net.me.id) || {}, host = net.isHost;
      const exos = room.players.filter((p) => p.role === 'exo').length, cult = room.players.length - exos, wait = room.players.filter((p) => p.id !== room.host && !p.ready);
      const why = room.phase !== 'lobby' ? 'La partie précédente se termine…' : exos !== 1 ? 'Il faut un exorciste.' : cult < 1 ? 'Il faut au moins un membre de la secte.' : wait.length ? `On attend : ${wait.map((p) => p.name).join(', ')}.` : '';
      const web = webAddress(net.url), link = web ? `${web}?join=${room.code}` : '';
      main.innerHTML = `<h2>Salon <span class="code">${esc(room.code)}</span></h2>${err}
        <div class="slots">${slots(room, host)}</div>
        <div class="opts">
          <div class="opt"><label>Votre rôle</label><div class="seg">${['cult', 'exo'].map((r) => `<button class="${me.role === r ? 'on' : ''}" data-nrole="${r}">${ROLES[r].icon} ${ROLES[r].name}</button>`).join('')}</div></div>
          <div class="opt"><label>Difficulté</label><div class="seg">${Object.entries(DIFFICULTIES).filter(([k]) => k !== 'paisible').map(([k, d]) => `<button class="${room.settings.difficulty === k ? 'on' : ''}" ${host ? `data-ndiff="${k}"` : 'disabled'}>${d.name}</button>`).join('')}</div>
            <p class="desc">${{ facile: 'La secte encaisse 3 coups avant de tomber.', normal: 'La secte tombe en 2 coups.', cauchemar: 'La secte tombe en 2 coups.' }[room.settings.difficulty] || ''}</p></div>
        </div>
        <div class="row2">${link ? `<button class="small" data-copylink="${esc(link)}">Copier le lien d’invitation</button>` : `<button class="small" data-copylink="${esc(room.code)}">Copier le code</button>`}<button class="small ghost" data-nleave>Quitter le salon</button></div>
        <div class="go">${host ? `<button class="big" data-nstart ${why ? 'disabled' : ''}>Lancer la partie</button>` : `<button class="big" data-nready>${me.ready ? 'Prêt (annuler)' : 'Je suis prêt'}</button>`}<span class="mp">${esc(why || (host ? 'Tout le monde est prêt.' : 'L’hôte lance la partie.'))}</span></div>`;
    },
    play() {
      const o = playOpts;
      const diffs = Object.entries(DIFFICULTIES).filter(([k]) => o.role === 'cult' || k !== 'paisible');
      if (o.role === 'exo' && o.diff === 'paisible') o.diff = 'normal';
      main.innerHTML = `
        <h2>Nouvelle partie</h2>
        <div class="roles">
          ${['cult', 'exo'].map((r) => `<button class="role ${r}${o.role === r ? ' on' : ''}" data-role="${r}" aria-pressed="${o.role === r}">
            ${ROLES[r].icon}<b>${ROLES[r].name}</b><p>${ROLES[r].pitch}</p></button>`).join('')}
        </div>
        <div class="opts">
          <div class="opt"><label>Difficulté</label><div class="seg">${diffs.map(([k, d]) => `<button class="${o.diff === k ? 'on' : ''}" data-diff="${k}">${d.name}</button>`).join('')}</div>
            <p class="desc">${DIFFICULTIES[o.diff].desc}</p></div>
          ${o.role === 'exo' ? `<div class="opt"><label>Membres de la secte</label><div class="seg">${[2, 3, 4, 5].map((n) => `<button class="${o.cultists === n ? 'on' : ''}" data-cult="${n}">${n}</button>`).join('')}</div></div>` : ''}
          <div class="opt"><label>Domaine</label><div class="seedrow"><input data-seedin placeholder="au hasard" aria-label="Graine du domaine" value="${esc(o.seed)}" maxlength="9" inputmode="numeric"><small>Le même numéro donne toujours le même manoir.</small></div></div>
        </div>
        <div class="go"><button class="big" data-start>Commencer</button><span class="mp">Partie solo. Pour jouer avec vos amis : «&nbsp;En&nbsp;ligne&nbsp;».</span></div>`;
    },
    custom() {
      const p = profiles.active, lvl = p ? levelOf(p.xp) : 1;
      const look = myLook(), cats = CATS[custRole];
      if (!cats.some(([k]) => k === custCat)) custCat = cats[0][0];
      const list = (custRole === 'cult' ? CULT : EXO)[custCat], cur = look[custRole][custCat];
      const top = main.querySelector('.items')?.scrollTop || 0;
      main.innerHTML = `
        <h2>Personnaliser</h2>
        <div class="cust">
          <div class="seg big2">${['cult', 'exo'].map((r) => `<button class="${custRole === r ? 'on' : ''}" data-crole="${r}">${ROLES[r].icon} ${ROLES[r].name}</button>`).join('')}</div>
          <div class="cats">${cats.map(([k, n]) => `<button class="${custCat === k ? 'on' : ''}" data-cat="${k}">${n}</button>`).join('')}</div>
          <div class="items">${list.map((it) => {
            const locked = it.lvl > lvl;
            return `<button class="item${it.id === cur ? ' on' : ''}${locked ? ' locked' : ''}" data-item="${it.id}" ${locked ? 'aria-disabled="true"' : ''} aria-pressed="${it.id === cur}">
              <img data-th="${custRole}/${custCat}/${it.id}" alt=""><b>${it.name}</b>${locked ? `<small>niveau ${it.lvl}</small>` : it.id === cur ? '<small>porté</small>' : ''}</button>`;
          }).join('')}</div>
          <div class="row2"><button class="small" data-rand>Tenue au hasard</button><button class="small ghost" data-plain>Tenue de départ</button><small>${p ? `Niveau ${lvl}. Jouez pour débloquer la suite.` : 'Créez un profil pour garder votre apparence.'}</small></div>
        </div>`;
      main.querySelector('.items').scrollTop = top;
      fillThumbs(main);
      preview?.show(custRole, look, custCat);
    },
    profile() {
      const p = profiles.active;
      if (!p) { main.innerHTML = '<h2>Profil</h2><p>Aucun profil.</p><button class="big" data-newprof>Créer un profil</button>'; return; }
      const l = levelOf(p.xp), s = p.stats;
      const stat = (n, v) => `<div><b>${v}</b><small>${n}</small></div>`;
      main.innerHTML = `
        <h2>Profil</h2>
        <div class="prof">
          <div class="card"><span class="em big">${esc(p.emblem)}</span><div><input data-pname value="${esc(p.name)}" maxlength="18" aria-label="Pseudo"><small>Niveau ${l} · ${p.xp} XP au total · créé le ${new Date(p.created).toLocaleDateString('fr-FR')}</small></div></div>
          <div class="emblems">${EMBLEMS.map((e) => `<button class="${e === p.emblem ? 'on' : ''}" data-emb="${e}">${e}</button>`).join('')}</div>
          <h3>Statistiques</h3>
          <div class="stats">${stat('parties', s.games)}${stat('victoires (secte)', `${s.cultWins} / ${s.cultGames}`)}${stat('victoires (exorciste)', `${s.exoWins} / ${s.exoGames}`)}${stat('portions données', s.portions)}${stat('sacrifices', s.sacrifices)}${stat('captures subies', s.captures)}${stat('évasions', s.escapes)}${stat('membres enfermés', s.caged)}${stat('temps de jeu', fmtTime(s.playTime))}${stat('meilleur rituel', s.bestCultTime ? fmtTime(s.bestCultTime) : '—')}</div>
          <h3>Dernières parties</h3>
          <div class="hist">${p.history.length ? p.history.slice(0, 8).map((h) => `<div class="${h.won ? 'w' : h.draw ? 'd' : 'l'}"><b>${h.won ? 'Victoire' : h.draw ? 'Match nul' : 'Défaite'}</b><span>${h.role === 'cult' ? 'Secte' : 'Exorciste'} · ${DIFFICULTIES[h.difficulty]?.name || ''}</span><small>+${h.xp} XP · ${new Date(h.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</small></div>`).join('') : '<small>Aucune partie pour l’instant.</small>'}</div>
          <h3>Comptes</h3>
          <div class="accts">${profiles.list.map((q) => `<div class="${q.id === p.id ? 'on' : ''}"><span class="em">${esc(q.emblem)}</span><b>${esc(q.name)}</b><small>niv. ${levelOf(q.xp)}</small>${q.id === p.id ? '<small>actif</small>' : `<button class="small" data-use="${q.id}">Utiliser</button>`}<button class="small ghost" data-del="${q.id}" title="Supprimer">✕</button></div>`).join('')}</div>
          <div class="row2"><button class="small" data-newprof>+ Nouveau profil</button><button class="small ghost" data-export>Exporter (code)</button><button class="small ghost" data-import>Importer un code</button></div>
          <h3>Retours de test</h3>
          <div class="row2"><button class="small" data-fbexport>Exporter les retours (${feedback.list().length})</button><button class="small ghost" data-fbclear>Effacer les retours</button></div>
          <p class="hint">Les retours écrits en fin de partie sont gardés ici. Le fichier exporté (.md) se lit dans n’importe quel éditeur de texte.</p>
          <p class="hint">Les profils sont gardés sur cet ordinateur. Avec un compte KSV, votre niveau est aussi gardé sur le serveur après chaque partie en ligne. Sans compte, le code d’export permet de changer de machine.</p>
        </div>`;
    },
    settings() {
      main.innerHTML = '<h2>Paramètres</h2><div class="settings"></div>';
      settingsUI = settingsPanel(main.querySelector('.settings'), { voice });
    },
    keys() { main.innerHTML = `<h2>Commandes</h2>${controlsHTML()}<p class="hint">Les lettres suivent votre clavier (AZERTY : Z Q S D).</p>`; },
    credits() {
      main.innerHTML = `<h2>Crédits</h2><div class="credits">
        <p><b>KANIBAL</b> — horreur asymétrique : la secte contre l’exorciste.</p>
        <p>Conception et direction : KSV Studio.<br>Code, sons de synthèse, génération du domaine : Claude (Anthropic).<br>Bruits de pas : Pixabay (freesound_community).<br>Modèles 3D : générés avec Krea (Trellis), retouchés pour un rendu PS2.<br>Polices : Barlow Condensed, Anton et VT323 (licence OFL).</p>
        <p>Moteur : Three.js · Vite · Electron.</p>
        <p class="hint">Aucun son ni image d’un autre jeu n’est utilisé. Chaque domaine est créé à partir d’une graine.</p></div>`;
    },
    quit() {
      confirmBox('Quitter Kanibal ?', IS_APP ? 'La fenêtre va se fermer.' : 'Dans un navigateur, fermez simplement l’onglet.', IS_APP ? 'Quitter' : null, () => window.close());
      view = 'play'; render();
    },
  };
  let lastView = null;
  function render() {
    freeSettings();
    if (view === 'play') preview?.show(playOpts.role, myLook(), 'all');
    else if (view === 'online' && net.inRoom) preview?.show(net.room.players.find((p) => p.id === net.me.id)?.role || 'cult', myLook(), 'all');
    else if (view !== 'custom') preview?.hide();
    hub.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.nav === view));
    main.dataset.view = view; views[view](); chip();
    if (view !== lastView) { main.scrollTop = 0; main.classList.remove('track'); void main.offsetWidth; main.classList.add('track'); onView?.(view); lastView = view; }
  }

  // -------------------------------------------------------------- boîtes de dialogue
  function confirmBox(title, text, okLabel, onOk, cancelLabel = 'Annuler') {
    modal.innerHTML = `<div class="box"><h3>${title}</h3><p>${text}</p><div class="row2">${okLabel ? `<button class="big" data-ok>${okLabel}</button>` : ''}<button class="ghost" data-cancel>${okLabel ? cancelLabel : 'OK'}</button></div></div>`;
    modal.hidden = false;
    modal.querySelector('[data-ok]')?.addEventListener('click', () => { modal.hidden = true; onOk(); });
    modal.querySelector('[data-cancel]').addEventListener('click', () => { modal.hidden = true; });
  }
  function newProfile(first = false) {
    let emb = EMBLEMS[Math.floor(Math.random() * EMBLEMS.length)];
    modal.innerHTML = `<div class="box"><h3>${first ? 'Bienvenue' : 'Nouveau profil'}</h3>
      <p>${first ? 'Choisissez un nom et un emblème. Votre profil garde votre niveau, vos statistiques et votre apparence.' : 'Un profil par joueur sur cet ordinateur.'}</p>
      <input data-n placeholder="Votre pseudo" maxlength="18" autofocus>
      <div class="emblems">${EMBLEMS.map((e) => `<button class="${e === emb ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}</div>
      <div class="row2"><button class="big" data-ok>Créer</button><button class="ghost" data-cancel>${first ? 'Plus tard (invité)' : 'Annuler'}</button></div></div>`;
    modal.hidden = false;
    const inp = modal.querySelector('[data-n]'); setTimeout(() => inp.focus(), 50);
    modal.querySelector('.emblems').addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (!b) return; emb = b.dataset.e; modal.querySelectorAll('[data-e]').forEach((x) => x.classList.toggle('on', x === b)); });
    const ok = () => { if (!inp.value.trim()) { inp.classList.add('bad'); inp.focus(); return; } profiles.create(inp.value, emb); modal.hidden = true; render(); };
    modal.querySelector('[data-ok]').addEventListener('click', ok);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); e.stopPropagation(); });
    modal.querySelector('[data-cancel]').addEventListener('click', () => { modal.hidden = true; if (first) { profiles.create('Invité', '?'); render(); } });
  }

  // -------------------------------------------------------------- clics du hub
  hub.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    click();
    const d = b.dataset;
    if (d.nav) { view = d.nav; render(); if (view === 'online' && !net.connected && !netBusy) netConnect(); return; }
    if (d.netgo != null) { netConnect(); return; }
    if (d.netoff != null) { net.close(); net.room = null; net.forget(); render(); return; }
    if (d.mk != null) { netErr = ''; net.create(myLook()); return; }
    if (d.joingo != null) { joinCode = (main.querySelector('[data-code]').value || '').toUpperCase().trim(); netErr = ''; net.join(joinCode, myLook()); return; }
    if (d.nrole) { net.setRole(d.nrole); return; }
    if (d.ndiff) { net.setSettings({ difficulty: d.ndiff }); return; }
    if (d.nready != null) { net.setReady(!net.room?.players.find((p) => p.id === net.me.id)?.ready); return; }
    if (d.nstart != null) { net.start(); return; }
    if (d.nleave != null) { joinCode = ''; net.leave(); render(); return; }
    if (d.kick) { net.kick(d.kick); return; }
    if (d.copylink) { navigator.clipboard?.writeText(d.copylink).then(() => { b.textContent = 'Copié !'; }).catch(() => { b.textContent = d.copylink; }); return; }
    if (d.role) { playOpts.role = d.role; render(); return; }
    if (d.diff) { playOpts.diff = d.diff; render(); return; }
    if (d.cult) { playOpts.cultists = +d.cult; render(); return; }
    if (d.start != null) {
      playOpts.seed = (main.querySelector('[data-seedin]')?.value || '').replace(/\D/g, '');
      localStorage.setItem('kanibal.lastplay', JSON.stringify({ ...playOpts, seed: '' }));
      onPlay({ ...playOpts, look: myLook() });
      return;
    }
    if (d.crole) { custRole = d.crole; custCat = CATS[custRole][0][0]; render(); return; }
    if (d.cat) { custCat = d.cat; render(); return; }
    if (d.item) {
      if (b.classList.contains('locked')) { b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); return; }
      if (!profiles.active) { newProfile(); return; }
      profiles.update((p) => { p.look = fullLook(p.look); p.look[custRole][custCat] = d.item; });
      preview?.act(custRole);
      if (net.inRoom) net.setLook(myLook());
      render(); return;
    }
    if (d.rand != null) {
      const p = profiles.active; if (!p) { newProfile(); return; }
      const lvl = levelOf(p.xp), L = custRole === 'cult' ? CULT : EXO;
      profiles.update((q) => { q.look = fullLook(q.look); for (const k in L) { const ok = L[k].filter((x) => x.lvl <= lvl); q.look[custRole][k] = ok[Math.floor(Math.random() * ok.length)].id; } });
      if (net.inRoom) net.setLook(myLook());
      render(); return;
    }
    if (d.plain != null) {
      if (!profiles.active) { newProfile(); return; }
      profiles.update((q) => { q.look = fullLook({ ...q.look, [custRole]: { ...DEFAULT_LOOK[custRole] } }); });
      if (net.inRoom) net.setLook(myLook());
      render(); return;
    }
    if (d.emb) { profiles.update((p) => { p.emblem = d.emb; }); render(); return; }
    if (d.newprof != null) { newProfile(); return; }
    if (d.use) { profiles.select(d.use); render(); return; }
    if (d.del) {
      const q = profiles.list.find((x) => x.id === d.del);
      confirmBox('Supprimer ce profil ?', `« ${esc(q.name)} », niveau ${levelOf(q.xp)}. Son niveau et ses statistiques seront perdus (exportez-le d’abord pour le garder).`, 'Supprimer', () => { profiles.remove(d.del); render(); });
      return;
    }
    if (d.fbexport != null) { if (feedback.list().length) feedback.download(); return; }
    if (d.fbclear != null) { confirmBox('Effacer les retours ?', `${feedback.list().length} retour(s) gardé(s) sur cet ordinateur. Exportez-les d’abord pour les garder.`, 'Effacer', () => { feedback.clear(); render(); }); return; }
    if (d.export != null) {
      const code = profiles.exportCode();
      modal.innerHTML = `<div class="box"><h3>Code du profil</h3><p>Copiez ce code et collez-le dans « Importer » sur l’autre ordinateur.</p><textarea readonly rows="4">${code}</textarea><div class="row2"><button class="big" data-copy>Copier</button><button class="ghost" data-cancel>Fermer</button></div></div>`;
      modal.hidden = false;
      const ta = modal.querySelector('textarea'); ta.select();
      modal.querySelector('[data-copy]').addEventListener('click', (ev) => { navigator.clipboard?.writeText(code).catch(() => {}); ta.select(); ev.target.textContent = 'Copié ✓'; });
      modal.querySelector('[data-cancel]').addEventListener('click', () => { modal.hidden = true; });
      return;
    }
    if (d.import != null) {
      modal.innerHTML = '<div class="box"><h3>Importer un profil</h3><textarea rows="4" placeholder="Collez le code ici"></textarea><p class="err"></p><div class="row2"><button class="big" data-ok>Importer</button><button class="ghost" data-cancel>Annuler</button></div></div>';
      modal.hidden = false;
      const ta = modal.querySelector('textarea');
      ta.addEventListener('keydown', (ev) => ev.stopPropagation());
      modal.querySelector('[data-ok]').addEventListener('click', () => { try { profiles.importCode(ta.value); modal.hidden = true; render(); } catch { modal.querySelector('.err').textContent = 'Ce code ne correspond à aucun profil.'; } });
      modal.querySelector('[data-cancel]').addEventListener('click', () => { modal.hidden = true; });
    }
  });
  hub.addEventListener('change', (e) => {
    if (e.target.dataset.pname != null) { const v = e.target.value.trim().slice(0, 18); if (v) profiles.update((p) => { p.name = v; }); chip(); }
  });
  hub.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') e.stopPropagation(); });
  hub.addEventListener('mouseover', (e) => { if (e.target.closest('button')) sound?.uiHover?.(); });

  // -------------------------------------------------------------- flèches du clavier : on va au bouton le plus proche dans cette direction
  document.addEventListener('keydown', (e) => {
    const scope = [modal, pauseEl, briefEl, endEl, hub].find((x) => !x.hidden); if (!scope) return;
    const at = document.activeElement, typing = at && (at.tagName === 'TEXTAREA' || at.tagName === 'INPUT');
    if (e.key === 'Escape' && scope === hub) { hub.querySelector('nav .on')?.focus(); return; }
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!dir || (typing && (at.type === 'range' ? dir[0] : true))) return;
    e.preventDefault();
    const all = [...scope.querySelectorAll('button:not(:disabled), input, textarea')].filter((x) => x.offsetParent);
    if (!scope.contains(at) || at === document.body) { (scope.querySelector('nav .on, .big') || all[0])?.focus(); return; }
    const c = (x) => { const b = x.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
    const [x0, y0] = c(at); let best = null, score = Infinity;
    for (const x of all) {
      if (x === at) continue;
      const [x1, y1] = c(x), along = (x1 - x0) * dir[0] + (y1 - y0) * dir[1], off = Math.abs((x1 - x0) * dir[1]) + Math.abs((y1 - y0) * dir[0]);
      if (along > 4 && along + off * 2.2 < score) { score = along + off * 2.2; best = x; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); sound?.uiHover?.(); }
  });

  // -------------------------------------------------------------- pause
  let pauseView = 'main', pauseCtx = null;
  function drawPause() {
    freeSettings();
    const c = pauseCtx || {};
    if (pauseView === 'settings') {
      pauseEl.innerHTML = '<div class="panel"><h2>Paramètres</h2><div class="settings"></div><button class="ghost" data-p="back">← Retour</button></div>';
      settingsUI = settingsPanel(pauseEl.querySelector('.settings'), { voice });
      return;
    }
    if (pauseView === 'keys') { pauseEl.innerHTML = `<div class="panel"><h2>Commandes</h2>${controlsHTML(c.role)}<button class="ghost" data-p="back">← Retour</button></div>`; return; }
    pauseEl.innerHTML = `<div class="panel narrow">
      <h2 class="pz">Pause</h2>
      <p class="goal">${c.role ? `<b>${ROLES[c.role].name}</b> — ${ROLES[c.role].goal(c)}` : ''}</p>
      ${c.status ? `<p class="status">${c.status}</p>` : ''}
      <div class="menu">
        <button class="big" data-p="resume">Reprendre</button>
        <button data-p="settings">Paramètres</button>
        <button data-p="keys">Commandes</button>
        ${c.net ? '' : '<button data-p="restart">Recommencer</button>'}
        <button data-p="hub">Quitter la partie</button>
        ${IS_APP ? '<button class="ghost" data-p="exit">Quitter le jeu</button>' : ''}
      </div>
      <small>Échap : reprendre · ${c.net ? 'en ligne, la partie continue !' : 'le chrono est arrêté'}</small></div>`;
  }
  pauseEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    click();
    const k = b.dataset.p;
    if (k === 'resume') onResume();
    else if (k === 'settings' || k === 'keys') { pauseView = k; drawPause(); }
    else if (k === 'back') { pauseView = 'main'; drawPause(); }
    else if (k === 'restart') confirmBox('Recommencer ?', 'La partie en cours sera perdue (pas d’expérience gagnée).', 'Recommencer', onRestart);
    else if (k === 'hub') confirmBox('Quitter la partie ?', pauseCtx?.net ? 'Votre place est perdue, et la partie continue sans vous.' : 'Retour au menu principal. La partie en cours sera perdue.', 'Quitter la partie', onQuitToHub);
    else if (k === 'exit') confirmBox('Quitter le jeu ?', 'La partie en cours sera perdue.', 'Quitter', () => window.close());
  });

  // -------------------------------------------------------------- briefing
  function showBriefing(o, onGo) {
    const d = DIFFICULTIES[o.diff] || DIFFICULTIES.normal;
    briefEl.innerHTML = `<div class="brief ${o.role}">
      <div class="top">${ROLES[o.role].icon}<div><h2>${ROLES[o.role].name}</h2>
        <p class="meta">${d.name} · domaine n° ${o.seedNum} · 13 novembre 1997, 3 h 12</p></div></div>
      <ol>${STEPS[o.role].map((x) => `<li>${x}</li>`).join('')}</ol>
      ${controlsHTML(o.role)}
      <div class="go"><span class="mp">Casque conseillé. Le micro sert au chat de proximité.</span><button class="big" data-go>Entrer dans le manoir</button></div></div>`;
    briefEl.hidden = false;
    briefEl.querySelector('[data-go]').focus({ preventScroll: true });
    briefEl.querySelector('[data-go]').addEventListener('click', () => { click(); briefEl.hidden = true; onGo(); }, { once: true });
  }

  // -------------------------------------------------------------- fin de partie
  function showEnd(r, xp, actions) {
    const won = r.role === 'cult' ? r.won : r.won;
    const title = r.net && r.why === 'forfeit' ? 'VICTOIRE PAR FORFAIT' : r.draw ? (r.escaped ? (r.role === 'cult' ? 'ÉVADÉ' : 'LA SECTE S’ENFUIT') : 'MATCH NUL') : r.role === 'cult'
      ? (r.won ? 'LE CORPS SE RELÈVE' : r.dead ? 'VOUS ÊTES MORT' : "L'AUBE SE LÈVE")
      : (r.won ? 'LA SECTE EST VAINCUE' : 'LE CORPS SE RELÈVE');
    const sub = r.net
      ? (r.escaped === true ? 'Vous vous êtes évadé par la trappe.' : `${END_REASON[r.why] || ''} ${r.portions} portions sur ${r.target}.`)
      : r.draw
      ? (r.role === 'cult'
        ? (r.escaped ? `Le rituel a échoué (${r.portions} / ${r.target}), mais vous vous êtes évadé par la trappe.` : `Le rituel a échoué (${r.portions} / ${r.target}), mais l’exorciste ne vous a jamais enfermé.`)
        : (r.escaped ? `${r.escaped} s’est enfui par la trappe.` : `Le rituel a échoué, mais vous n’avez pas enfermé assez de membres (${r.caged} capture(s)).`))
      : r.role === 'cult'
      ? (r.won ? (r.dead ? 'Vous avez tout donné. Le rituel est accompli sans vous.' : 'Le rituel est accompli. La secte a gagné.')
        : r.dead ? ({ cage: 'L’exorciste vous a purifié.', blessures: 'Vos blessures ont eu raison de vous.' }[r.reason] || `Votre sacrifice n’a pas suffi : ${r.portions} portions sur ${r.target}.`)
          : `Le rituel a échoué : ${r.portions} portions sur ${r.target}.`)
      : (r.won ? `L’aube se lève sur un rituel brisé. ${r.caged} capture(s).` : `La secte a apporté ${r.target} portions. Le cadavre s’est relevé.`);
    const m = Math.floor(r.time / 60), s = String(Math.floor(r.time % 60)).padStart(2, '0');
    const stats = r.role === 'cult'
      ? [[`${r.portions} / ${r.target}`, 'portions'], [r.trips ?? 0, 'allers-retours'], [r.searched ?? 0, 'meubles fouillés'], [r.sacrifices ?? 0, 'sacrifices'], [r.captures ?? 0, 'captures'], [`${m}:${s}`, 'durée']]
      : [[`${r.portions} / ${r.target}`, 'portions de la secte'], [r.caged ?? 0, 'enfermés'], [r.kills ?? 0, 'purifiés'], [r.blessings ?? 0, 'bénédictions'], [r.hits ?? 0, 'coups portés'], [`${m}:${s}`, 'durée']];
    endEl.innerHTML = `<div class="panel end ${won ? 'win' : r.draw ? 'draw' : 'lose'}">
      <h2>${title}</h2><p class="sub">${sub}</p>
      <div class="stats">${stats.map(([v, n]) => `<div><b>${v}</b><small>${n}</small></div>`).join('')}</div>
      ${xp ? `<div class="xp"><h3>Expérience <b>+${xp.xp} XP</b></h3>
        <div class="lines">${xp.lines.map(([n, v]) => `<div><span>${n}</span><b>${v ? `+${v}` : ''}</b></div>`).join('')}</div>
        <div class="lvl"><span>Niveau ${xp.before}</span><em><u></u></em><span data-lv>Niveau ${xp.after}</span></div>
        ${xp.after > xp.before ? `<p class="up">Niveau ${xp.after} atteint !</p>` : ''}
        ${xp.unlocked.length ? `<div class="unl"><b>Débloqué :</b> ${xp.unlocked.map(esc).join(' · ')}</div>` : ''}</div>` : '<p class="hint">Créez un profil pour gagner de l’expérience et débloquer des apparences.</p>'}
      <div class="fb"><h3>Un avis sur cette partie ?</h3>
        <textarea data-fb maxlength="2000" rows="2" placeholder="Ce qui vous a gêné, ce qui manque, ce qui est trop dur ou trop facile… (facultatif)"></textarea>
        <div class="fbrow"><button class="small" data-fbsend>Envoyer le retour</button><button class="small ghost" data-fbexp>Exporter tous les retours (.md)</button><small data-fbmsg></small></div></div>
      <div class="row2 acts"><button class="big" data-again>${actions.online ? 'Retour au salon' : 'Rejouer'}</button><button data-hub>Menu principal</button></div></div>`;
    endEl.hidden = false;
    // retour de test : envoyé aussi en quittant l'écran s'il est écrit mais pas envoyé
    const fbBox = endEl.querySelector('[data-fb]'), fbMsg = endEl.querySelector('[data-fbmsg]');
    let fbSent = false;
    fbBox.addEventListener('keydown', (e) => e.stopPropagation());
    const sendFb = async () => {
      const text = fbBox.value.trim(); if (!text || fbSent) return;
      fbSent = true; fbMsg.textContent = 'Envoi…';
      if (r.net) net.feedback({ text, role: r.role, difficulty: r.difficulty, result: r.draw ? 'match nul' : r.won ? 'victoire' : 'défaite', portions: r.portions, target: r.target, time: Math.round(r.time), seed: r.seed, version: VERSION });
      const res = await feedback.add({ text, role: r.role, difficulty: DIFFICULTIES[r.difficulty]?.name || r.difficulty, result: r.draw ? 'match nul' : r.won ? 'victoire' : 'défaite', portions: r.portions, target: r.target, time: r.time, seed: r.seed, player: profiles.active?.name, version: VERSION });
      fbMsg.textContent = res === 'sent' || (r.net && net.connected) ? 'Merci ! Retour envoyé.' : 'Merci ! Retour gardé sur cet ordinateur (« Exporter tous les retours » pour le fichier).';
      fbBox.disabled = true; endEl.querySelector('[data-fbsend]').disabled = true;
    };
    endEl.querySelector('[data-fbsend]').addEventListener('click', () => { click(); sendFb(); });
    endEl.querySelector('[data-fbexp]').addEventListener('click', async () => { click(); await sendFb(); if (feedback.list().length) feedback.download(); else fbMsg.textContent = 'Aucun retour pour l’instant.'; });
    if (xp) {   // la barre d'expérience se remplit
      const u = endEl.querySelector('.lvl u'), p = profiles.active;
      const l = levelOf(p.xp), a = xpFor(l), b = xpFor(Math.min(MAX_LEVEL, l + 1));
      requestAnimationFrame(() => { u.style.width = '0%'; setTimeout(() => { u.style.width = `${l >= MAX_LEVEL ? 100 : Math.round(((p.xp - a) / (b - a)) * 100)}%`; }, 300); });
    }
    endEl.querySelector('[data-again]').addEventListener('click', async () => { click(); await sendFb(); actions.again(); });
    endEl.querySelector('[data-hub]').addEventListener('click', async () => { click(); await sendFb(); actions.hub(); });
  }

  return {
    showHub(v = 'play', err = '') {
      hub.hidden = false; view = v; netErr = err; render();
      if (v === 'online' && !net.connected && !err) netConnect();   // lien d'invitation ou retour de partie
      if (!profiles.active) newProfile(true);
    },
    hideHub() { hub.hidden = true; freeSettings(); preview?.hide(); },
    get hubOpen() { return !hub.hidden; },
    get modalOpen() { return !modal.hidden; },
    closeModal() { modal.hidden = true; },
    openPause(ctx) { pauseCtx = ctx; pauseView = 'main'; pauseEl.hidden = false; drawPause(); },
    closePause() { pauseEl.hidden = true; freeSettings(); modal.hidden = true; },
    pauseBack() { if (!modal.hidden) { modal.hidden = true; return true; } if (pauseView !== 'main') { pauseView = 'main'; drawPause(); return true; } return false; },
    showBriefing, showEnd,
    get custRole() { return custRole; },
  };
}
