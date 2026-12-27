// Règles de la partie : toutes les valeurs à régler en jouant sont ici (voir GDD.md).

// Durée d'une partie (s) : à zéro, le rituel échoue (l'exorciste gagne)
export const DURATION = 15 * 60;

// Viande à apporter selon le nombre de membres de la secte (GDD §3) : UN SEUL tableau pour les deux rôles
// (EQUILIBRAGE.md §13), ≈ 10 portions par membre en plus d'une base. La boucle solo utilise SOLO.
export const MEAT_TARGET = { 1: 20, 2: 28, 3: 38, 4: 48, 5: 58, 6: 68 };
export const SOLO = 1;

// Viande dans le domaine
export const MEAT = {
  // EQUILIBRAGE.md §14 : moins de viande au sol, les épreuves des lieux rapportent l'essentiel
  start: 12,            // morceaux posés au début
  max: 14,              // jamais plus de morceaux en même temps
  respawn: 55,          // un nouveau morceau toutes les N secondes (loin du joueur)
  respawnMinDist: 15,   // … à au moins N m du joueur
  minDistFromTub: 8,    // pas de viande juste à côté de la baignoire
  bigChance: 0.25,      // proportion de gros morceaux
  bigSlow: 0.82,        // vitesse × 0.82 par gros morceau dans l'inventaire (minimum 0.6)
  flies: 7,             // on entend les mouches à N m de la viande
};

// Inventaire
export const SLOTS = 5;          // cases de l'inventaire
export const CONTAINER_SLOTS = 6; // cases d'un meuble fouillé

// Objets : portions = viande pour le cadavre ; use = ce que fait l'objet quand on l'utilise (clic gauche)
export const ITEMS = {
  meat:       { name: 'Morceau de viande', portions: 1, model: 'viande', size: 0.26, desc: 'Une portion pour le cadavre. À verser dans la baignoire ou une bouche d’ombre.' },
  meatBig:    { name: 'Gros morceau de viande', portions: 3, model: 'viande_grosse', size: 0.55, heavy: true, desc: 'Trois portions d’un coup, mais son poids ralentit et il laisse une trace de sang.' },
  jar:        { name: 'Bocal de viande', portions: 2, model: 'bocal', size: 0.22, desc: 'Deux portions bien conservées, sans poids ni traces de sang.' },
  battery:    { name: 'Piles neuves', use: 'battery', desc: 'Recharge la lampe torche.' },
  adrenaline: { name: "Seringue d'adrénaline", use: 'adrenaline', desc: 'Course très rapide pendant 10 s.' },
  eye:        { name: "L'œil du culte", use: 'eye', desc: 'Voir la viande à travers les murs pendant 25 s.' },
  trap:       { name: 'Piège à loup', use: 'trap', desc: "Posé au sol : immobilise l'exorciste (et la secte !). Refermé, il se réarme avec [E]." },
  sack:       { name: 'Sac de jute', use: 'sack', desc: "+2 cases d'inventaire pour toute la partie." },
  lockpick:   { name: 'Crochet de serrurier', passive: true, desc: "Tant qu'il est dans l'inventaire : la serrure d'une cage n'a plus qu'un cran, bien plus facile à trouver." },
  hook:       { name: 'Crochet de boucher', passive: true, desc: "Tant qu'il est dans l'inventaire : les gros morceaux ne ralentissent plus et ne saignent plus." },
  pendulum:   { name: 'Pendule de sourcier', use: 'pendulum', desc: 'Montre la viande la plus proche pendant 40 s.' },
  lantern:    { name: 'Lanterne à huile', use: 'lantern', desc: 'Posée au sol, elle éclaire toute une pièce pour le reste de la partie, même sans courant.' },
  watch:      { name: 'Montre à gousset', use: 'watch', desc: 'Le rituel gagne 90 secondes, pour toute la secte.' },
  incense:    { name: 'Encens noir', use: 'incense', desc: 'Un nuage de fumée épaisse autour de vous (20 s).' },
  musicbox:   { name: 'Boîte à musique', use: 'musicbox', desc: "Posée, elle joue 25 s : de quoi attirer l'exorciste ailleurs." },
  junk:       { name: '', desc: 'Un souvenir des anciens occupants. Ne sert à rien.' },
};
export const EFFECTS = { adrenaline: { time: 10, speed: 1.6 }, eye: { time: 25 }, pendulum: { time: 40 }, watch: 90, watchMax: 4, incense: 20, musicbox: 25, sack: 2 };

// Paliers de tension (GDD §9) : part de la jauge
export const TENSION = { flicker: 0.25, agitation: 0.5, powerCut: 0.75, powerCutShare: 0.45 };

// Interactions
export const REACH = 2.0;        // distance pour ramasser / fouiller (m)
export const TUB_REACH = 2.4;    // distance pour nourrir le cadavre
export const SEARCH_TIME = 1.0;  // temps pour ouvrir un meuble (s, touche maintenue)
export const FEED_TIME = 1.2;    // temps pour déposer la viande

// Lampe torche : durée d'une pile pleine allumée (s). Vide : la lampe n'éclaire presque plus.
export const BATTERY = { life: 9 * 60, emptyLight: 0.18 };

// Meubles que l'on peut fouiller (nom du meuble → nom affiché)
export const SEARCHABLE = {
  wardrobe: "l'armoire", dresser: 'la commode', nightstand: 'la table de nuit', desk: 'le bureau', sideboard: 'le buffet',
  chest: 'le coffre', toyBox: 'le coffre à jouets', icebox: 'la glacière', crate: 'la caisse', barrel: 'le tonneau',
  cabinet: 'le meuble', workbench: "l'établi", counter: 'le placard', coffin: 'le cercueil', washstand: 'la table de toilette',
  bookshelf: 'la bibliothèque', sinkCounter: "le dessous d'évier", stove: 'le four', sleepingBag: 'le sac de couchage',
  bush: 'le buisson', log: 'le tronc creux', hay: 'la meule de foin',   // cachettes dehors (v0.8), pas de fouille
};

// Ce qu'on trouve en fouillant : chaque meuble tire 0 à 3 objets.
// Chances par objet tiré (le reste : un objet inutile).
export const LOOT = {
  count: [0.25, 0.4, 0.25, 0.1],   // chances d'avoir 0, 1, 2 ou 3 objets
  meat: 0.1, jar: 0.08, battery: 0.1,
  adrenaline: 0.03, eye: 0.025, trap: 0.025, pendulum: 0.03, lantern: 0.025, watch: 0.02,
  incense: 0.02, musicbox: 0.02, sack: 0.012, hook: 0.012, lockpick: 0.02,
};

// Sacrifice de soi (GDD §5.3) : à genoux devant la baignoire. EQUILIBRAGE.md §16 : UN seul sacrifice d'une partie
// du corps par membre (plus « la dernière partie », qui tue), et l'exorciste est prévenu (révélé REVEAL.time s).
export const SACRIFICE = {
  leg:   { name: 'Une jambe', portions: 5, desc: 'Marche plus lente (−35 %), plus de course. Pour toute la partie.' },
  eye:   { name: 'Un œil', portions: 5, desc: "La moitié de l'écran devient noire. Pour toute la partie." },
  mouth: { name: 'La bouche', portions: 5, desc: 'Muet : plus de chat vocal. Pour toute la partie.' },
  last:  { name: 'La dernière partie', portions: 12, desc: 'Vous mourez.' },
  legSpeed: 0.65,
  max: 1,               // sacrifices de parties du corps par membre
};

// Coups de l'exorciste (v0.8) : un coup ne blesse plus une partie du corps. Il faut hits coups (rules HUNTER.levels) pour
// mettre un membre à terre. Après un coup : sursaut de vitesse (burst s, ×burstSpeed). Sans nouveau coup pendant recover s,
// le membre reprend des forces (compteur de coups remis à zéro).
export const HIT = { recover: 90, burst: 2, burstSpeed: 1.35 };
// Blessures (jambe / œil / bouche) : SEULEMENT sur un membre en cage. L'exorciste choisit son outil devant la cage
// (crucifix → jambe, eau bénite → œil, sceau → bouche), une blessure par capture. Elle dure time s après la sortie de cage.
// L'exorciste IA en inflige une au hasard en enfermant. Les sacrifices, eux, restent toute la partie.
export const INJURY = { time: 120, perCapture: 1 };
// Chute (v0.8) : tomber de plus de leg m (sauter d'une fenêtre d'étage) casse la jambe pour legTime s.
export const FALL = { leg: 3.2, legTime: 90 };
// Fenêtres (v0.8) : la secte brise une vitre ([E], bruit entendu à noise m) puis passe par la fenêtre ([E], vault s).
// L'exorciste ne passe pas par les fenêtres : il fait le tour par les portes.
// Tir ami dans la secte (v0.8) : les pièges et les volets de la secte touchent aussi la secte.
// Piège à loup : armé arm s après la pose (le temps de s'écarter), il prend n'importe quel membre qui marche dessus :
// immobilisé hold s, jambe blessée legTime s, cri entendu à scream m. Volet qui tombe sur un membre : sonné palletStun s.
export const FRIENDLY_FIRE = { on: true, arm: 2, hold: 3, legTime: 30, scream: 35, palletStun: 2 };
// noise : distance (m) à laquelle l'exorciste entend une vitre se briser et voit d'où ça vient, mark s
export const WINDOW = { noise: 60, mark: 5, vault: 0.85, reach: 1.4 };
// Piège à loup refermé : un membre le réarme en maintenant [E] hold s (il redevient dangereux après FRIENDLY_FIRE.arm s).
// Lampe à huile posée au sol : éclaire toute une pièce, même pendant une coupure de courant.
export const LANTERN = { color: 0xffa050, power: 95, range: 20, flicker: 0.12, own: true };
export const TRAP = { rearm: 1.5 };
// Passages secrets des cheminées (secte) : hold s pour s'y glisser, dark s dans le conduit, bruit à noise m aux deux bouts,
// et la même cheminée ne resservira pas à ce joueur avant cooldown s.
export const CHIMNEY = { reach: 1.1, hold: 0.8, dark: 1.4, noise: 14, cooldown: 20 };

// Paliers : grand texte et coups d'horloge
export const TIERS = [
  { at: 0.25, title: "LA MAISON S'ÉVEILLE", sub: 'Les lumières vacillent. Quelque chose murmure dans les murs.', strikes: 1 },
  { at: 0.5,  title: 'LE CADAVRE BOUGE', sub: 'Il tressaille dans la baignoire. Il a faim.', strikes: 2 },
  { at: 0.75, title: 'LES PLOMBS SAUTENT', sub: 'Une partie de la maison plonge dans le noir.', strikes: 3 },
  { at: 0.9,  title: 'PRESQUE…', sub: 'Encore un peu de viande.', strikes: 4 },
];

export const JUNK = [
  'un dentier', 'une poupée sans tête', 'une cuillère tordue', 'des lettres jamais envoyées', 'un chapelet cassé',
  'une boîte à musique qui ne joue plus', 'une mèche de cheveux nouée', 'un ticket de cinéma de 1974', 'un œil de verre',
  'des boutons de manchette', 'un livre de prières aux pages collées', 'une photo de famille, les visages grattés',
  'une clé qui n\'ouvre rien', 'un rasoir rouillé', 'des chaussettes d\'enfant', 'un flacon de laudanum vide',
  'une dent de lait dans une boîte d\'allumettes', 'un jeu de cartes sans les rois', 'un carnet rempli du même mot',
  'une montre arrêtée à 3 h 12', 'un mouchoir brodé V.', 'un sachet de sel', 'des ongles coupés dans une enveloppe',
  'une cassette vidéo sans étiquette', 'une cloche de vache', 'un bocal de billes', 'un vieux journal : DISPARITION À VASSEUR',
  'une paire de lunettes fêlées', 'un oiseau empaillé', 'un crucifix retourné', 'une liste de courses : « sel, chaux, scie »',
];

// Bouches d'ombre (EQUILIBRAGE.md §1) : 3 vasques (manoir et un autre bâtiment) qui envoient la viande au cadavre.
// active : combien sont ouvertes à la fois · rotate : elles changent toutes les N s · reach : distance pour y déposer
// seal : l'exorciste peut sceller une bouche ouverte (maintenir E sealTime s), elle se ferme sealFor s
// bell : un glas sonne toutes les N portions déposées : l'exorciste entend où (EQUILIBRAGE.md §15)
export const MOUTHS = { active: 2, rotate: 150, reach: 2.2, sealTime: 3, sealFor: 90, bell: 5 };

// Trouver le cadavre : touche Q (« sentir le cadavre ») et battements de cœur près de la baignoire
export const SENSE = { cooldown: 25, show: 6, heartbeat: 18 };

// Viande au départ : N morceaux dans les bâtiments, M dehors (sur les points « outdoor »)
export const START_OUTDOOR = 5;

// Mini-jeux des lieux extérieurs
// Chaque lieu a son épreuve ; TOUT échec révèle le joueur à l'exorciste (REVEAL).
// types : timing (E dans la zone) · mash (marteler ESPACE) · balance (garder le curseur au centre, Q / D)
//         seq (retenir puis refaire une suite de flèches) · alt (alterner Q et D) · simon (pierres) · étang (sauts)
export const MINIGAMES = {
  // casse-têtes (src/puzzles.js) : un peu de réflexion, pas de calcul. Une erreur de trop = échec = révélé.
  grave: { puzzle: 'logic', meatChance: 0.45 },   // les épitaphes : déduire quelle tombe est la fraîche
  hanged: { puzzle: 'ropes', meatChance: 0.5 },   // les cordes emmêlées : suivre une corde des yeux
  pit: { puzzle: 'skulls' },        // le charnier : trouver le crâne différent (3 fois)
  trunk: { puzzle: 'mastermind' },  // le coffre : cadenas à symboles, 6 essais
  climb: { puzzle: 'ladder' },      // le mirador : retenir les barreaux pourris
  trap: { puzzle: 'pipes' },        // la cabane : relier le ressort au loquet
  icebox: { puzzle: 'memory' },     // le campement : retrouver les paires de photos
  prayer: { puzzle: 'stained' },    // la chapelle en ruine : remettre le vitrail à l'endroit
  wagon: { puzzle: 'monte' },       // la roulotte : le bonneteau, suivre la carte de viande
  candles: { puzzle: 'mirror' },    // l'autel sauvage : allumer les bougies vues dans le miroir
  coffin: { puzzle: 'sliding' },    // le cimetière des bêtes : le portrait en taquin
  saw: { puzzle: 'rushhour' },      // la scierie : dégager la caisse du tas de grumes
  simon: { length: 5, show: 0.7, cooldown: 8 },   // le cercle de pierres
  spyglass: { time: 20, cooldown: 120 },
};
export const REVEAL = { time: 5 };   // EQUILIBRAGE.md §17 : 5 s (8 avant)
// Cachettes (v0.8) : armoires, cercueils et, dehors, buissons, troncs creux et meules de foin. L'exorciste IA qui
// cherche vérifie une cachette proche (à near m) avec la chance check ; il en arrache le joueur. En mode exorciste,
// un membre qui fuit se cache avec la chance botHide, pendant botTime s ; [E] sur une cachette pour la fouiller.
export const HIDE = { check: 0.45, near: 6, botHide: 0.5, botTime: [15, 30] };
// Balises des épreuves (v0.8) : colonne de lueur rouge au-dessus de chaque épreuve pas encore faite.
// far / close : opacité de loin / de près ; near : distance où le losange (vu à travers les murs) apparaît ;
// announce : distance où le message « Épreuve : … » s'affiche la première fois.
export const BEACON = { color: 0xff3020, height: 22, far: 0.55, close: 0.7, near: 30, announce: 26 };

// Frayeurs : apparitions et bruits (après le premier palier)
export const SCARES = { every: [50, 110], apparition: 0.45 };

// Chat vocal de proximité : jauge de voix (micro). Portée selon le volume.
// gate : on ignore tout ce qui ne dépasse pas le bruit de fond de gate dB ; hold : durée minimale d'un son pour compter
export const VERSION = '1.0';
// Serveur des playtests (Render, voir render.yaml) : utilisé par l'application installée avec le lanceur.
// Si Render donne une autre adresse au service, la changer ici, puis envoyer sur GitHub.
export const PLAYTEST_SERVER = 'https://kanibal.onrender.com';
// multijoueur : pourquoi la partie s'est terminée (raison envoyée par le serveur, server/lib/room.js)
export const END_REASON = {
  ritual: 'Le rituel est accompli : le corps se relève.',
  dawn: "L'aube se lève : l'exorciste a enfermé assez de membres de la secte.",
  time: "L'aube se lève. Le rituel a échoué, mais l'exorciste n'a pas enfermé assez de monde.",
  caged: 'Toute la secte est en cage au même moment.',
  purge: 'Plus aucun membre de la secte ne tient debout.',
  escape: "Le rituel a échoué, mais la secte ne s'est pas laissé prendre jusqu'au dernier.",
  forfeit: "L'autre camp a quitté la partie.",
};
// Retours de test (feedback.js) : url vide = gardés sur l'ordinateur seulement (Profil → Exporter les retours).
// Pour les tests multijoueur, mettre ici un webhook Discord (Paramètres du salon → Intégrations → Webhooks) :
// les retours de tous les joueurs arrivent dans ce salon. Une autre adresse reçoit le retour en JSON (POST).
export const FEEDBACK = { url: '' };
// Chat de proximité (v0.9, proximity.js) : defaultRange si la portée d'une voix est inconnue ; ref : en deçà, plein
// volume ; derrière un mur : volume × wallGain et passe-bas à wallCut Hz ; gain : volume général des voix ;
// echoDelay : retard de l'écho de test (mode dieu).
export const PROXIMITY = { defaultRange: 12, ref: 4, wallGain: 0.35, wallCut: 700, gain: 1.4, echoDelay: 0.35 };
// Anti-écho (haut-parleurs) : quand la voix d'un autre sort de vos enceintes, votre micro ne s'ouvre que si vous parlez
// plus fort que margin dB sous cette voix ; hold : durée de l'écho dans la pièce (s) ; keep : on ne coupe pas entre deux mots.
export const ECHO = { floor: -55, margin: 10, hold: 0.35, keep: 0.45 };
export const VOICE = { minDb: -44, maxDb: -4, gate: 9, hold: 0.18, silence: 0.16, whisper: 0.32, talk: 0.64, shout: 0.86, range: { whisper: 3, talk: 12, loud: 25, shout: 50 } };

// ---------------------------------------------------------------- l'exorciste joué par l'ordinateur (hunter.js)
// walk / run : multiplicateurs de la marche (2,4 m/s) et de la course du joueur (4,2 m/s).
// view : portée du regard (m, ×1,5 si votre lampe est allumée) · fov : angle de vue · hear : portée de l'ouïe (×)
// react : vitesse à laquelle il vous repère · prayer : il vous « sent » toutes les N s · bless : recharge de la bénédiction
// cool : recharge de ses attaques à distance (×) · hits : coups avant d'être à terre
export const HUNTER = {
  arrive: { facile: 5, normal: 5, cauchemar: 5 },   // comme en multijoueur : l'exorciste entre 5 s après la secte
  levels: {
    facile: { walk: 0.75, run: 0.95, view: 14, fov: 90, hear: 0.75, react: 0.7, prayer: 80, bless: 150, cool: 1.4, hits: 3 },
    normal: { walk: 0.88, run: 1.08, view: 18, fov: 110, hear: 1, react: 1, prayer: 55, bless: 100, cool: 1, hits: 2 },
    cauchemar: { walk: 1.0, run: 1.15, view: 22, fov: 120, hear: 1.3, react: 1.4, prayer: 35, bless: 70, cool: 0.75, hits: 2 },
  },
  crossCd: 1.3, waterCd: 9, sealCd: 15, blessTime: 5, blessPortions: 3, loseSight: 3.5, trapStun: 7,
  // bruits qui l'attirent (rayon en m)
  noise: { run: 14, walk: 6, crouch: 1.5, land: 9, minigameFail: 25, feed: 10, sacrifice: 30, lockFail: 22 },
};

// la cage de purification : temps avant de mourir (1re, 2e capture ; la 3e tue)
// Serrure (lockgame.js) : stages crans à passer, zone = largeur du bon angle, strain = temps avant que le crochet ripe
// (le bruit porte à HUNTER.noise.lockFail m). Le crochet de serrurier (item lockpick) rend la serrure plus facile.
export const PRISON = { times: [60, 30], lock: { stages: 2, zone: 0.07, strain: 0.7 }, lockpick: { stages: 1, zone: 0.13, strain: 1.1 } };   // serrure (lockgame.js) : crans à passer, largeur du bon angle (sur ±1), secondes avant que le crochet ripe ; lockpick : avec le crochet de serrurier

// Anti-camping (EQUILIBRAGE.md §2) : une jauge se remplit quand l'exorciste reste près d'une cage occupée ou de la baignoire.
// cage : s cumulées à moins de radius m → la cage s'ouvre · tub : s cumulées à moins de tubRadius m → le cadavre le repousse (sonné stun s)
// decay : vitesse à laquelle la jauge redescend quand il s'éloigne (× le temps)
// Rayon de terreur (EQUILIBRAGE.md §5) : la secte entend un battement de cœur quand l'exorciste approche
// (plus fort et plus rapide quand il est près). radius : en marche · chase : quand il vous poursuit
export const TERROR = { radius: 24, chase: 32 };

// Volets (EQUILIBRAGE.md §4, les palettes de Dead by Daylight) : au-dessus de certaines portes, un volet de bois retenu
// par une corde. [E] : il tombe et bloque la porte. L'exorciste pris dessous est sonné stun s ; pour passer, il le casse (breakTime s).
// share : part des portes qui en ont un (manoir et bâtiments)
export const PALLET = { share: 0.22, max: 28, reach: 1.8, stun: 2.2, breakTime: 2.5, cultBreak: 4, cultNoise: 22 };   // cultBreak : la secte démonte un volet tombé en maintenant [E]

// Fin de partie (EQUILIBRAGE.md §11 et §12)
// Au bout du temps, l'exorciste ne gagne que s'il a enfermé ou purifié au moins la moitié de la secte (captureShare) ;
// sinon : match nul. La trappe : une dernière chance pour le dernier membre (en solo : à lastMinutes de la fin si le
// rituel est sous ritualBelow). L'atteindre = s'évader (match nul « évadé »). L'exorciste la referme en closeTime s.
export const ENDGAME = { captureShare: 0.5 };
export const HATCH = { radius: 70, lastMinutes: 150, ritualBelow: 0.75, closeTime: 2.5, reach: 1.6 };

export const ANTICAMP = { radius: 12, tubRadius: 10, cage: 20, tub: 30, decay: 0.5, stun: 4 };

// Anti-tunnel (EQUILIBRAGE.md §10) : un membre libéré (cage ou épaule) a grace s pendant lesquelles le prochain coup ne compte pas,
// et court × haste. L'exorciste qui enferme un AUTRE membre que le précédent gagne × bonusSpeed pendant bonus s.
export const ANTITUNNEL = { grace: 15, haste: 1.1, bonus: 15, bonusSpeed: 1.1 };

// difficultés proposées au lancement (hub)
export const DIFFICULTIES = {
  paisible: { name: 'Paisible', desc: "Pas d'exorciste : explorer le manoir et apprendre." },
  facile: { name: 'Facile', desc: "L'exorciste est lent, voit mal et frappe trois fois avant de vous mettre à terre." },
  normal: { name: 'Normal', desc: "L'expérience prévue : il entend, il voit votre lampe, il prie pour vous sentir." },
  cauchemar: { name: 'Cauchemar', desc: 'Il arrive vite, court presque aussi vite que vous et sent tout.' },
};

// ---------------------------------------------------------------- jouer l'exorciste (exogame.js) contre la secte IA
// target : portions à apporter selon le nombre de membres · levels : difficulté de la secte
// speed : vitesse des membres (×) · sense : portée de leur regard (×) · rescue : envie de libérer un prisonnier
// respawn : réapparition de la viande (×) · prison : durée de la cage (×) · target : objectif (×)
export const EXO = {
  // l'objectif vient de MEAT_TARGET (même tableau que la secte) ; la secte IA ne sait pas résoudre les casse-têtes :
  // elle garde l'ancienne quantité de viande au sol (meat)
  meat: { start: 20, max: 22, respawn: 30 },
  levels: {
    facile: { speed: 0.8, sense: 0.75, rescue: 0.03, respawn: 1.3, prison: 1.25, target: 1.15 },
    normal: { speed: 0.92, sense: 1, rescue: 0.06, respawn: 1, prison: 1, target: 1 },
    cauchemar: { speed: 1.02, sense: 1.3, rescue: 0.12, respawn: 0.75, prison: 0.8, target: 0.9 },
  },
  cross: { range: 2.2, cd: 1.1 },
  water: { charges: 3, refill: 12, speed: 12 },
  seal: { range: 4.5, cd: 12 },
  pray: { range: 45, show: 8, cd: 40 },
  salt: { len: 2.6, stun: 5, time: 90, cd: 30 },
  double: { time: 60, cd: 45 },
  bless: { cd: 60 },
  downTime: 60,          // un membre à terre se relève seul au bout de N s (EQUILIBRAGE.md §9)
  revive: 8,             // … ou un coéquipier le relève en N s
  freeTime: 5,           // temps pour qu'un membre libère un prisonnier
  carrySlow: 0.72,       // l'exorciste ralentit quand il porte un corps
  wiggle: 30,            // v0.9 : 30 s (16 avant). Le membre porté se débat : au bout de N s, il s'échappe (l'exorciste est sonné CARRY.stun s)
  sacrificeBelow: 240,   // dans les 4 dernières minutes, la secte se sacrifie
};

// Départ d'une partie (comme en multijoueur) : la secte apparaît groupée dans une pièce du manoir,
// l'exorciste devant la maison, et il ne peut entrer qu'au bout de exoDelay secondes.
export const START = { exoDelay: 5 };

// Vitesses (EQUILIBRAGE.md §3) : comme dans Dead by Daylight, l'exorciste court un peu plus vite que la secte
// (run des niveaux de HUNTER : ×4,2 m/s), mais la secte a des cachettes, des objets… et une endurance à gérer.
// run : secondes de course avec une jauge pleine · regen : secondes pour la remplir · delay : pause avant de récupérer
// minToRun : à bout de souffle, il faut revenir à cette part de la jauge pour recourir
export const STAMINA = { run: 9, regen: 7, delay: 1.2, minToRun: 0.35 };
// Vision (retour de playtest : trop sombre) : brume (fog), clarté de la nuit (ambient, sky = couleur du ciel),
// lampe torche : portée (torchRange m), ouverture (torchAngle), force (torchPower). L'exorciste voit mieux que la secte.
export const NIGHT_GAMMA = 2.75;   // éclaircit les ombres de l'image pendant la partie (2,2 = neutre)
export const CULT_VISION = { fog: 0.029, ambient: 0.9, sky: 0x34466a, torchRange: 36, torchAngle: 0.62, torchPower: 2.7 };
export const EXO_VISION = { fog: 0.022, ambient: 1.15, sky: 0x3a4c70, torchRange: 44, torchAngle: 0.72, torchPower: 3.2 };
export const EXO_SPEED = 1.08;   // l'exorciste joué par un humain (mode exorciste) : ×4,2 m/s en course

// Être porté (EQUILIBRAGE.md §7) : à terre, l'exorciste vous charge sur l'épaule et marche vers la cage la plus proche.
// Se débattre : appuyez sur la flèche indiquée (← ou →, elle change à chaque fois) ; une erreur fait reculer la jauge.
// presses : bonnes touches pour lui échapper · gap : une bonne touche ne compte qu'après N s (au moins 8,5 s de lutte) · miss : recul sur erreur · carrySpeed : sa vitesse (×4,2 m/s)
// grace : après s'être échappé, le coup suivant ne compte pas pendant N s, et on court plus vite (haste)
export const CARRY = { presses: 34, gap: 0.25, miss: 0.08, carrySpeed: 0.62, stun: 3, grace: 12, haste: 1.1, pickup: 1.2 };
