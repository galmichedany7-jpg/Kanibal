# KANIBAL — Document de conception

> Document vivant : il fait référence pendant le développement et on l'ajuste au fur et à mesure.
> Les valeurs chiffrées (temps, vitesses, quantités) sont des **valeurs de départ**, à régler en jouant.
> Les points marqués **[À VALIDER]** sont mes propositions, pas encore confirmées.

---

## 1. Le pitch

Une secte s'est introduite dans un vieux manoir. Dans la baignoire de la salle de bain repose un corps en décomposition. Par un rite maléfique, les membres de la secte veulent le ramener à la vie, et le corps a faim : il lui faut de la **viande**.

Un **exorciste**, seul, arpente le manoir pour empêcher la résurrection.

- **Genre** : horreur asymétrique multijoueur, 1 exorciste contre plusieurs membres de la secte
- **Vue** : première personne pour tout le monde
- **Style** : found-footage low-poly, rendu rétro granuleux (grain, filtre VHS, basse résolution, lampe torche, beaucoup de noir)
- **Durée d'une partie** : 15 minutes
- **Plateformes** : Windows (puis Mac si besoin), via un lanceur qui installe et met à jour le jeu

---

## 2. Conditions de victoire

| Camp | Gagne si... |
|---|---|
| **La secte** | le corps de la baignoire **ressuscite** (jauge de viande pleine) |
| **L'exorciste** | **tous** les membres de la secte sont morts ou enfermés en même temps, **ou** le **chrono de 15 min** arrive à zéro |

---

## 3. Joueurs et équilibrage

- **Format idéal** : 1 exorciste contre 4 membres de la secte
- **Modulable** : de **1 contre 2** à **1 contre 6**. L'hôte choisit à la création de la room.
- **La difficulté s'adapte au nombre de membres** :

| Membres de la secte | Viande à apporter | Temps de prison (1re / 2e capture) | Recharge des pouvoirs de l'exorciste |
|---|---|---|---|
| 2 | 30 | 75 s / 40 s | ×1,3 (plus lente) |
| 3 | 45 | 70 s / 35 s | ×1,15 |
| 4 | 60 | 60 s / 30 s | ×1 (référence) |
| 5 | 75 | 55 s / 25 s | ×0,9 |
| 6 | 90 | 50 s / 20 s | ×0,8 (plus rapide) |

*(La viande se compte en « portions » ; voir section 5.)*

---

## 4. Le domaine (généré à chaque partie)

**Aucune partie ne se ressemble** : au lancement, une *graine* tire au sort tout le domaine. Même graine = même domaine (indispensable pour le multijoueur : tous les joueurs reçoivent la graine et construisent la même carte).

Ce qui change d'une partie à l'autre :
- la **disposition du manoir** : place et taille des pièces, côté de l'escalier de service, de la descente à la cave, portes entre pièces, fenêtres ;
- les **types de pièces** (~45 par manoir, tirées parmi une quarantaine de types) et leur décoration (papier peint, sols, lambris, lumières allumées ou éteintes) ;
- l'**ameublement** de chaque pièce ;
- la **baignoire du rituel** : l'une des salles de bain du manoir, ou celle de la maison du gardien ;
- les **emplacements de la viande** (des centaines de points possibles : crochets, plans de travail, auges, tombes... la partie en choisit une partie) ;
- la **place des bâtiments annexes** autour de la cour.

Le domaine (environ 190 × 190 m, clôturé, entouré de forêt) :
- **Manoir** (≈ 52 × 30 m) sur 3 niveaux :
  - **Cave** : boucherie et chambre froide toujours présentes, plus cave à vin, chaufferie, cellier, cachot...
  - **Rez-de-chaussée** : hall, cuisine, salle à manger, salons, bibliothèque, bureau, chapelle, billard, salle des trophées, salle de musique...
  - **Étage** : palier, chambres (maître, enfant...), salles de bain, lingerie, cabinet de curiosités.
  - Grand escalier, escalier de service, descente à la cave.
- **Grange** (avec sellerie), **maison du gardien**, **atelier**, **mausolée** au milieu du **cimetière**, **porcherie**, **verger mort**, **puits** dans la cour.
- *Plus tard* : grenier (table de Ouija, lucarnes).

Principes de level design :
- **Plusieurs chemins** vers la salle de bain (deux escaliers, un escalier de service, un monte-plats) pour éviter que l'exorciste camp un seul passage
- Des **cachettes** : armoires, sous les lits, placards
- Des **portes** que l'on ferme (bruit) et que l'exorciste ouvre plus lentement qu'il ne marche
- Des **boucles** (couloirs circulaires, pièces à deux portes) pour les poursuites

---

## 5. La secte

### 5.1 La viande
- **Trouvée** dans la maison : frigo, chambre froide, garde-manger, crochets de la boucherie. Elle réapparaît lentement.
- **Gagnée** avec les mini-jeux (section 7).
- **Types** :
  - *Morceau* : 1 portion, porté sans malus notable
  - *Gros morceau* : 3 portions, **ralentit** (−20 % de vitesse) et laisse une **traînée de sang** que l'exorciste peut suivre
- On porte **un seul objet à la fois**.
- Un membre attrapé **lâche sa viande** au sol. Les autres peuvent la ramasser.

### 5.2 La baignoire
- On y **dépose** la viande : le cadavre se **reconstruit à vue d'œil** (os, puis muscles, puis peau). C'est la jauge de progression, visible par tous.
- Le manoir **réagit** aux paliers de progression (section 9).

### 5.3 Le sacrifice de soi
Un membre de la secte peut s'agenouiller devant la baignoire et **donner une partie de lui-même**. Ça rapporte beaucoup de viande, mais le malus dure **toute la partie**.

| Partie donnée | Viande | Malus définitif |
|---|---|---|
| **Une jambe** | 8 portions | marche et course plus lentes (−35 %), plus de sprint |
| **Un œil** | 8 portions | **la moitié de l'écran devient noire** |
| **La bouche** | 8 portions | **muet** : ne peut plus parler au chat vocal de proximité |
| **La troisième et dernière partie** | 15 portions | **le joueur meurt** (sacrifice ultime) |

Règles :
- **Une partie perdue ne se récupère jamais.**
- **Une partie abîmée par l'exorciste ne peut plus être donnée.**
- Perdre ses **trois parties**, que ce soit par sacrifice ou par blessure, **tue le joueur**. **[À VALIDER]** : si la dernière partie est abîmée par l'exorciste, le joueur meurt sans rapporter de viande.

---

## 6. L'exorciste

Seul, plus lent qu'un membre de la secte en pleine forme, mais plus rapide qu'un membre qui porte un gros morceau ou qui n'a plus qu'une jambe.

### 6.1 Blesser : les mêmes zones que le sacrifice
Les outils de l'exorciste **frappent** : **2 coups mettent un membre à terre** (3 en Facile). Après un coup, le membre a un sursaut de vitesse ; sans nouveau coup pendant 90 s, il reprend des forces (v0.8).

Les **blessures** (mêmes malus que le sacrifice, sans viande) ne se font **que sur un membre en cage** : l'outil en main choisit la blessure, une par capture. Elle dure 120 s après la sortie de cage.

| Outil | En poursuite | Devant la cage |
|---|---|---|
| **Crucifix** (mêlée) | un coup | jambe brisée |
| **Eau bénite** (projectile court) | un coup | œil brûlé |
| **Sceau de silence** (sort à courte portée) | un coup | bouche scellée |

### 6.2 Attraper et enfermer
1. Un membre de la secte est **à terre** après **2 coups** (ou un coup sur une zone déjà perdue).
2. L'exorciste le **ramasse et le porte** vers la cage la plus proche. Le membre porté **se débat** : appuyer sur la flèche affichée, qui change à chaque fois, 34 fois. S'il y arrive, l'exorciste est sonné 3 s et le membre a 12 s de grâce (v0.6, `CARRY`).
3. Il l'enferme dans une **cage de purification** : 30 à 35 cages par partie, dans les bâtiments et dehors (v0.6). Seule la mise en cage compte comme une capture.
4. **Le temps de prison s'écoule** (60 s à 4 joueurs) : au bout, le prisonnier **meurt**.
5. Un autre membre de la secte peut le **libérer** (3 s d'interaction, bruyant).
6. À la **2e capture**, le temps est **beaucoup plus court** (30 s à 4 joueurs).
7. À la **3e capture** : **mort immédiate**.

### 6.3 Le double (pouvoir signature)
- L'exorciste peut **se dédoubler** : il laisse un **double** immobile à l'endroit où il est, et part avec son vrai corps.
- À tout moment, il peut **échanger** et reprendre le contrôle du double (son ancien corps devient alors le double).
- **Le double surveille** : si un membre de la secte entre dans son champ de vision, l'exorciste est **alerté** (silhouette affichée quelques secondes).
- **La secte ne sait pas lequel est le vrai.** Le double peut être frappé ou poussé pour révéler son identité : il se dissout en fumée, et le pouvoir passe en recharge.
- Recharge : 60 s.

### 6.4 Autres pouvoirs
| Pouvoir | Effet | Recharge |
|---|---|---|
| **Ligne de sel** | trace une ligne au sol : la secte ne peut pas la franchir pendant 20 s | 45 s |
| **Prière** | révèle les membres de la secte proches (rayon 20 m) pendant 4 s | 40 s |
| **Bénir la baignoire** | fait **reculer** la jauge de 3 portions. Long à lancer (5 s), interruptible | 90 s |

### 6.5 Ce qu'il entend
L'exorciste **entend le chat vocal de proximité** quand il est près des joueurs. Les membres de la secte doivent chuchoter, se taire ou s'éloigner. Perdre la bouche devient presque un avantage pour se cacher.

---

## 7. Les mini-jeux (gagner de la viande)

**Chaque lieu extérieur a son épreuve (v0.4)**, et **tout échec révèle le joueur** : l'exorciste sait exactement où il est (en solo, l'IA y court ; en multijoueur, il verra sa silhouette à travers les murs pendant 5 s, `REVEAL` dans `src/rules.js`). À l'écran : bandeau « RÉVÉLÉ » et œil rouge qui clignote avec le décompte. Renoncer (Échap) ne révèle pas.

Depuis la v0.5, ce sont de **petits casse-têtes** (`src/puzzles.js`) : un peu de réflexion, pas de calcul, pas de martèlement. Ils sont générés à chaque partie et ont toujours une solution. Chacun tolère quelques erreurs : la dernière fait échouer l'épreuve.

| Lieu | Casse-tête | Ce qu'il faut faire | Échec |
|---|---|---|---|
| Cimetière | Les épitaphes | lire 2 à 4 indices et déduire quelle tombe est la fraîche | mauvaise tombe |
| Voiture accidentée | Le cadenas du coffre | trouver 3 symboles sur 5 avec des indices ●/○ | 6 essais ratés |
| Cabane du chasseur | Le ressort du piège | tourner des tuyaux pour relier le ressort au loquet | plus de tours |
| Campement | Les photos | retrouver les 6 paires après un éclair de lampe | 7 erreurs |
| Les pendus | Les cordes emmêlées | suivre des yeux la corde du corps taché de sang | mauvais nœud |
| Scierie | Le tas de grumes | faire glisser les grumes pour sortir la caisse | plus de déplacements |
| Roulotte | Le bonneteau | suivre des yeux la carte de viande pendant que trois cartes se mélangent, 3 manches de plus en plus rapides | 2 erreurs |
| Charnier | Les crânes | trouver le crâne différent, 3 fois | mauvais crâne |
| Autel sauvage | Le miroir | allumer les bougies vues dans un miroir (gauche et droite inversées) | mauvaise offrande |
| Cimetière des bêtes | Le portrait | taquin 3 × 3 | plus de glissements |
| Mirador | Les barreaux pourris | retenir le côté pourri de chaque barreau, puis monter | mauvais pied |
| Chapelle en ruine | Le vitrail brisé | remettre chaque morceau à l'endroit | prière sur un vitrail faux |
| Cercle de pierres | Simon | refaire l'ordre des pierres | mauvaise pierre |
| Étang noir | Parcours de pieux | sauter de pieu en pieu | tomber à l'eau |

Un coup de l'exorciste interrompt le casse-tête.

Réglages : `MINIGAMES` dans `src/rules.js`. Mode dieu : « Épreuve suivante », « Réussir l'épreuve en cours » et « Rater l'épreuve en cours ». En mode exorciste, un membre de la secte IA qui ramasse de la viande dehors a 30 % de chances de « rater » et d'être révélé (marque rouge).

Idées pour l'intérieur (à faire) :

1. **La boucherie** (cave) : découper une carcasse pendue au crochet. Une barre défile, il faut frapper au bon moment, 5 fois. Raté : bruit de couperet qui résonne. → 3 portions
2. **Le puits** (cour) : remonter un seau à la manivelle en alternant deux touches en rythme. Le seau remonte un sac de viande. La chaîne grince et s'entend de loin. → 3 portions
3. **Le piano** (salon) : le piano joue une courte mélodie, il faut la rejouer (type Simon, 4 à 6 notes). Fausse note : le piano hurle dans toute la maison. → 2 portions, et ouvre un passage secret vers le garde-manger
4. **La table de Ouija** (grenier, **à deux joueurs**) : les deux joueurs tiennent la planchette et doivent la guider ensemble vers des lettres qui épellent un mot. Récompense la coopération. → 5 portions
5. **Les rats de la cave** : attraper des rats qui détalent dans le noir, à la lampe torche. Petit butin, mais sans danger de bruit. → 1 portion par rat
6. **Les bocaux** (garde-manger) : un jeu de mémoire. Retourner des bocaux pour trouver les paires. Certains bocaux contiennent des insectes qui piquent (petite perte de temps). → 2 portions

Chaque mini-jeu a un **temps de recharge** avant d'être rejouable (sauf les rats).

---

## 8. Le chat vocal de proximité

**Fait** : la jauge de voix à gauche de l'écran (micro réel, 4 niveaux : chuchoter 3 m, parler 12 m, fort 25 m, crier 50 m en rouge). Reste à faire : transmettre la voix en réseau.

- **Micro**, en **3D** : on entend les voix venir de la bonne direction, plus fort quand c'est près.
- **Portée** : 15 m, **étouffée** derrière les murs et les portes.
- Une touche « **chuchoter** » (portée réduite à 5 m).
- **Bouche perdue** : le micro est coupé, le joueur ne peut plus émettre que des **grognements** (bruit à une touche, qui s'entend).
- L'**exorciste** entend la secte à proximité. Les membres de la secte l'entendent aussi : il peut les **provoquer**.
- **Les morts** passent en spectateur et parlent entre eux sur un canal à part, que les vivants n'entendent pas.

---

## 9. Montée de la tension

La progression du cadavre transforme le manoir :

| Palier | Effets |
|---|---|
| **25 %** | les lumières vacillent, des murmures dans les murs |
| **50 %** | des portes claquent toutes seules, le cadavre commence à bouger dans la baignoire |
| **75 %** | coupure de courant partielle (lampe torche obligatoire dans certaines zones), le cadavre gémit et s'entend dans tout l'étage |
| **90 %** | l'exorciste est **alerté** à chaque dépôt de viande |

Côté exorciste, les **2 dernières minutes** accélèrent ses recharges (×0,8) pour qu'il ait une chance de renverser la partie.

---

## 10. Direction artistique

- **Rendu** : basse résolution volontaire, puis agrandi. Textures pixellisées, peu de polygones, légère imprécision des sommets (effet PS1).
- **Post-traitement** : grain, filtre VHS (lignes, léger flou couleur), aberration chromatique, vignettage, horodatage de caméscope en option.
- **Lumière** : lampe torche personnelle, ampoules qui grésillent, fenêtres à peine éclairées par la lune.
- **Son** : priorité absolue. Craquements de parquet, pas, respirations, gouttes dans la salle de bain, le cadavre qui se reconstruit.
- **Modèles** : générés avec **Krea**, simplifiés par code (moins de polygones, textures basse définition).
- **Personnages** : animations **par code**, raides et un peu dérangeantes, adaptées au style. Personnages découpés en morceaux (tête, torse, bras, jambes), ce qui permet d'afficher la **perte d'une jambe ou d'un œil** directement sur le modèle.

---

## 11. Technique

Même recette que GoofyTrack :

| Partie | Choix |
|---|---|
| Rendu 3D | **Three.js** |
| Application | **Electron** (.exe Windows) |
| Lanceur | **Kanibal Launcher** : installe et met à jour le jeu |
| Serveur | **Node.js** sur **Render** (offre gratuite) : liste des rooms et mise en relation |
| Réseau de jeu | **WebRTC** pair à pair, **l'hôte fait autorité** (il calcule la partie, les autres lui envoient leurs actions) |
| Chat vocal | **WebRTC audio**, spatialisé avec la Web Audio API (positions 3D, atténuation, murs) |
| Comptes / progression | **Gists GitHub** (comme GoofyTrack), plus tard |
| Modèles 3D | **Krea** (GLB), simplifiés par script |

---

## 12. Feuille de route

Chaque étape donne quelque chose de **jouable**.

1. **L'ambiance** ✅ : déplacement à la première personne, lampe torche, filtre VHS, sons. **Fait (v0.2)** : domaine généré à chaque partie, meublé, extérieur, nuit au clair de lune, pas selon le sol, écho.
2. **La boucle solo** ✅ : viande à ramasser, baignoire, cadavre qui se reconstruit, chrono de 15 min, victoire et défaite. **Fait** : morceaux (1 portion) et gros morceaux (3, −20 %, traînée de sang), réapparition, meubles à fouiller (bocal de viande et piles rares, objets inutiles), pile de lampe torche, paliers 25 / 50 / 75 %, écran de fin. Réglages dans `src/rules.js` (solo : 20 portions). **Ajouts** : inventaire de 5 cases, fenêtre de fouille (Ctrl+clic, glisser-déposer), objets rares (adrénaline, œil du culte, piège à loup, bocal, piles), sacrifice de soi, paliers avec grand texte et horloge, trois descentes de cave.
3. **L'exorciste** ✅ (v0.3) : exorciste joué par l'ordinateur contre la secte (vue, ouïe, prière, bénédiction, cages, crochetage) ; exorciste jouable contre une secte IA de 2 à 5 membres (coups, mise à terre, transport, cages, prison, libération, sacrifices). Réglages : `HUNTER`, `PRISON`, `EXO` dans `src/rules.js`.
4. **Le multijoueur** : rooms via le serveur, synchronisation pair à pair, chat vocal de proximité. **Préparé (v0.4)** : départs comme en multijoueur (secte groupée dans une pièce du manoir au hasard, exorciste devant la maison qui entre après 5 s, `START` dans `src/rules.js`, `src/spawns.js`). Les IA ne seront plus améliorées : elles servent à tester en solo.
5. **Le corps** ✅ (en partie) : sacrifices et blessures (jambe, œil, bouche) et leurs malus, perte visible sur les modèles.
6. **Les pouvoirs** ✅ : le double, ligne de sel, prière, bénir la baignoire (mode exorciste).
7. **Les mini-jeux** ✅ (dehors) : étang, tombes, pendus, charnier, voiture, cercle de pierres, mirador. Reste : boucherie, puits.
8. **Le contenu** : vrai manoir, modèles Krea, sons, paliers de tension. **v0.4** : domaine agrandi (±120 m), chapelle du domaine, fumoir, 13 lieux en forêt, textures Krea sans raccord, nouveau rampant, masques bec / crâne de cerf / bois fendu, yeux, chapeaux.
9. **La distribution** : lanceur, mises à jour, écran de création de room (nombre de joueurs). ✅ Hub, profils locaux, personnalisation, réglages, pause.

---

**Équilibrage (v0.6 → v0.7)** ✅ : les 18 points de l'étude face à Dead by Daylight sont en jeu. Voir [EQUILIBRAGE.md](EQUILIBRAGE.md) pour le détail et les réglages.

**Multijoueur (v1.0)** ✅ : serveur Node qui décide de l'horloge, des portions, de l'état des joueurs, de la trappe et de la fin ; salons à code ; 1 exorciste contre 1 à 5 membres. Reste à tester à plusieurs par internet, avec la voix. Détail dans [MULTIJOUEUR.md](MULTIJOUEUR.md).

**Retours de test (v0.9)** ✅ : exorciste à un seul outil (crucifix), blessures au choix devant la cage (1 · 2 · 3), ligne de sel réparée, 30 s pour porter, œil perdu = moitié d'écran noire, serrure et casse-têtes de mémoire rendus faisables, chat de proximité 3D prêt pour le réseau (`src/proximity.js`), fenêtre de retours en fin de partie (`src/feedback.js`). Détail dans [EQUILIBRAGE.md](EQUILIBRAGE.md).

**Retours de test (v0.8)** ✅ : balises des épreuves, 2 coups = à terre et blessures seulement en cage, cachettes dehors, fenêtres à briser (chute de l'étage = jambe cassée), vision de l'exorciste, tir ami dans la secte. Détail dans [EQUILIBRAGE.md](EQUILIBRAGE.md).

## 13. Questions ouvertes

- **[À VALIDER]** La dernière partie abîmée par l'exorciste tue-t-elle sans rapporter de viande ? (proposé : oui)
- Choix du **rôle** : l'hôte choisit l'exorciste, tirage au sort, ou chacun le demande ?
- **Progression** ✅ (proposé, v0.3) : niveaux 1 à 20 par profil, apparences débloquées par niveau (`src/cosmetics.js`, `src/profile.js`). À valider : en ligne, faut-il synchroniser les profils ?
- Plusieurs **exorcistes** avec des pouvoirs différents, plus tard ?
- Le **nom** final : *Kanibal* ?
