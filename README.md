# Kanibal

Horreur asymétrique : une secte tente de ressusciter le cadavre de la baignoire, un exorciste veut l'en empêcher.
La conception complète est dans [GDD.md](GDD.md).

## Jouer avec des amis

Il faut 2 à 6 joueurs : 1 exorciste et 1 à 5 membres de la secte. Un casque et un micro sont conseillés : on s'entend selon la distance, et l'exorciste aussi vous entend.

### 1. Installer le jeu (chaque joueur, une seule fois)

**Sur Windows**
1. Télécharger **[Kanibal-Launcher.exe](https://github.com/galmichedany7-jpg/Kanibal/releases/latest/download/Kanibal-Launcher.exe)** et l'ouvrir.
2. Si Windows affiche « Windows a protégé votre ordinateur » : *Informations complémentaires*, puis *Exécuter quand même* (le lanceur n'est pas signé).
3. Cliquer sur **Installer** (environ 180 Mo), puis sur **Jouer**.

Garder le lanceur : c'est lui qui ouvre le jeu et le met à jour. S'il affiche **Mettre à jour**, le faire avant de jouer.

**Sur Mac, Linux, ou sans rien installer** : ouvrir **https://kanibal.onrender.com** dans Chrome ou Edge, et autoriser le micro.

### 2. Ouvrir la partie (un seul joueur : l'hôte)

1. Choisir un pseudo, puis aller dans **En ligne**. Si personne n'a joué récemment, la connexion peut prendre une minute : le serveur se réveille.
2. Cliquer sur **Créer**, puis envoyer le code à 5 lettres aux autres (ou **Copier le lien d'invitation**, qui ouvre le jeu dans le navigateur).
3. Choisir son rôle et la difficulté. Il faut exactement un exorciste.
4. Quand tout le monde est prêt, cliquer sur **Lancer la partie**.

### 3. Rejoindre (les autres joueurs)

1. Aller dans **En ligne**, taper le code et cliquer sur **Rejoindre**.
2. Choisir son rôle, puis cliquer sur **Je suis prêt**.

### En jeu

- **La secte** fouille le domaine, rapporte la viande au cadavre de la baignoire avant la fin des 15 minutes, et évite l'exorciste.
- **L'exorciste** frappe au crucifix, porte les membres à terre jusqu'à une cage et bénit la baignoire pour retarder le rituel.
- Les touches sont affichées avant chaque partie et dans **Commandes**. **Échap** ouvre la pause, **F11** le plein écran.
- À la fin, écrire ce qui a gêné ou plu dans **Un avis sur cette partie ?**, puis **Retour au salon** pour relancer.

### En cas de souci

| Problème | Solution |
|---|---|
| « Connexion impossible » ou connexion longue | attendre une minute, puis réessayer |
| Personne ne m'entend | autoriser le micro (Windows : *Paramètres → Confidentialité → Microphone*), vérifier dans *Paramètres → Micro* que la jauge bouge, et la touche **V** qui coupe le micro |
| J'entends ma propre voix chez un autre | c'est le son de ses haut-parleurs qui repasse dans son micro : il doit laisser *Paramètres → Micro → Vous entendez les autres sur* à **Haut-parleurs (anti-écho)**, ou mettre un casque |
| Deux joueurs ne s'entendent pas entre eux | leurs connexions bloquent la voix directe : utiliser Discord en attendant, et le signaler |
| Coupure en pleine partie | le jeu se reconnecte seul : la place est gardée 30 secondes |
| Le jeu ne démarre plus | dans le lanceur, cliquer sur **Réparer** |

La voix passe directement d'un joueur à l'autre : les adresses IP sont donc visibles entre joueurs. Jouez avec des gens de confiance.

## Le projet

**Version : 0.2 — le domaine** : manoir généré au hasard à chaque partie (cave, rez-de-chaussée, étage, ~80 pièces meublées), grange, maison du gardien, atelier, mausolée dans son cimetière, porcherie, et une forêt à explorer (cabane, campement, voiture accidentée, cercle de pierres, mirador, étang, pendus, charnier : 6 à 8 de ces lieux par partie, reliés par des sentiers) ; nuit au clair de lune, lampe torche qui faiblit, filtre caméscope, pas selon le sol et écho selon le lieu.

**Version : 0.3 — le jeu complet en solo** : hub (Jouer, Personnaliser, Profil, Paramètres, Commandes, Crédits, Quitter), profils locaux avec niveaux et déblocages, menu pause, écran de fin avec expérience ; **jouer la secte** contre un exorciste joué par l'ordinateur, **jouer l'exorciste** contre 2 à 5 membres de la secte joués par l'ordinateur ; dix frayeurs différentes.

**Version : 0.4 — pensé pour le multijoueur** : la secte apparaît groupée dans une pièce du manoir tirée au sort, l'exorciste devant la maison et il entre au bout de 5 s ; domaine plus grand (clôture à ±120 m), chapelle du domaine et fumoir, 5 nouveaux lieux en forêt (chapelle en ruine, roulotte, autel sauvage, cimetière des bêtes, scierie) ; textures détaillées sans raccord générées par Krea ; nouveau rampant ; 3 nouveaux masques Krea et une trentaine d'éléments de personnalisation (yeux qui brillent, chapeaux de l'exorciste) ; micro bien moins sensible.

**Version : 1.0 — le multijoueur** : menu « En ligne », salons à code (1 exorciste, 1 à 5 membres de la secte), serveur Node dans `server/`, chat vocal de proximité, reprise de place après une coupure. Installation, compte KSV et état des tests : [MULTIJOUEUR.md](MULTIJOUEUR.md). Le mode dieu est coupé en ligne.

**Depuis la 1.0 (à tester)** : interface et affichages en jeu refaits (centre de l'écran dégagé, pictogrammes, une couleur par camp), lanceur Windows et serveur de playtest, personnages au nouveau squelette de 25 os avec poses (à terre, en cage, porté sur l'épaule, boiterie, coup, bénédiction), personnalisation élargie avec vignettes 3D, et `npm run heberger` pour les tests entre amis.

**Retours de test (v0.9)** :
- **exorciste** : un seul outil en main (le crucifix, clic) ; **1 · 2 · 3 seulement devant un membre en cage** pour choisir la blessure (jambe, œil, bouche) ; la **ligne de sel** paralyse vraiment qui la franchit (testée à chaque image, sur le trajet) ; 30 s pour porter un membre jusqu'à une cage (16 avant), avec le décompte à l'écran ;
- **œil perdu** : une moitié de l'écran (gauche ou droite, au hasard) devient entièrement noire ; les textes restent lisibles ;
- **serrure de la cage** faisable : curseur régulier et plus lent, zone plus large, 3 réussites ; un raté fait perdre une réussite (plus de remise à zéro, plus de « la serrure tient bon » au hasard). Casse-têtes de mémoire plus généreux (photos 4,5 s, barreaux 5 s), vitrail avec un repère sur chaque morceau ;
- **chat de proximité** (`src/proximity.js`) : chaque voix est jouée en 3D depuis la tête de celui qui parle, avec la portée de sa voix (chuchoter 3 m, parler 12 m, fort 25 m, crier 50 m), étouffée derrière un mur, muette si la bouche est scellée ; liste « qui parle » à l'écran ; volume des voix dans Paramètres → Micro. Branché sur le réseau en v1.0 (`src/rtc.js`). Test seul : mode dieu (F2) → « Écho de ma voix » ;
- **retours de test** : à la fin de chaque partie, une fenêtre « Axes d'amélioration ». Chaque retour est gardé avec le rôle, le résultat, la difficulté, la graine et la version ; « Exporter tous les retours » donne un fichier .md (aussi dans Profil). Pour les tests multijoueur, mettre un webhook Discord dans `FEEDBACK.url` (`src/rules.js`) : les retours de tous les joueurs arrivent dans un salon.

**Retours de test (v0.8)** :
- balises rouges au-dessus des épreuves, losange à travers les murs, [Q] indique l'épreuve la plus proche ;
- 2 coups = à terre, les blessures (jambe, œil, bouche) seulement en cage ;
- cachettes dehors (buissons, troncs creux, meules) et l'exorciste qui en arrache la secte ;
- fenêtres à briser et à traverser, chute de l'étage = jambe cassée ;
- l'exorciste voit mieux et plus loin ;
- tir ami : les pièges et volets de la secte touchent aussi la secte.

**Équilibrage (v0.7)** : tous les correctifs d'[EQUILIBRAGE.md](EQUILIBRAGE.md) sont en jeu :
- bouches d'ombre (dépôts qui tournent) et glas ;
- anti-camping et anti-tunnel ;
- volets à faire tomber sur les portes, murets à sauter ;
- battement de cœur quand l'exorciste approche ;
- cage plus dure à ouvrir seul (crochet de serrurier) ;
- blessures temporaires, sacrifices limités ;
- match nul si l'exorciste n'a pas assez capturé ;
- trappe pour le dernier survivant.

**Poursuite (v0.6)** : l'exorciste court un peu plus vite que la secte, qui a une jauge d'endurance (9 s de course). Mis à terre, on est porté sur son épaule vers la cage la plus proche : appuyer sur la flèche affichée pour se débattre. Réussir sonne l'exorciste et donne 12 s de grâce. Il y a 30 à 35 cages, dans les bâtiments et dehors. Détails dans [EQUILIBRAGE.md](EQUILIBRAGE.md).

**Épreuves** : chacun des 13 lieux extérieurs a son petit casse-tête (déduction, cadenas à symboles, tuyaux, paires, cordes à suivre, grumes à faire glisser, bonneteau, intrus, miroir, taquin, mémoire, vitrail), plus le Simon des pierres et le parcours de l'étang. **Rater une épreuve révèle le joueur à l'exorciste.** Tableau complet dans le GDD (section 7) ; l'étude d'équilibrage face à Dead by Daylight est dans [EQUILIBRAGE.md](EQUILIBRAGE.md).

**Graine** : chaque partie tire une graine (affichée au menu et avec F3). Même graine = même domaine. Pour rejouer un domaine précis : `http://localhost:5173/?seed=1234`.

## Lancer le jeu depuis le code

| Commande | Effet |
|---|---|
| `npm install` | installe Three.js, Vite et Electron (une seule fois) |
| `npm run app` | compile le jeu et l'ouvre dans sa fenêtre (F11 : plein écran) |
| `npm run paquet` | prépare dans `paquet/` ce que le lanceur installe (GitHub le fait seul à chaque envoi sur `main`) |
| `npm run heberger` | compile le jeu et héberge un test multijoueur depuis ce PC, sans compte KSV (`-- --lien` : lien internet temporaire) ; voir [MULTIJOUEUR.md](MULTIJOUEUR.md) |
| `npm run dev` | version navigateur sur http://localhost:5173, rechargée à chaque modification |

## Le hub (menu principal)

`src/hub.js` (écrans) + `src/hub.css` (style) ; `src/profile.js` (profils) ; `src/settings.js` (réglages).

- **Jouer** : choisir le rôle (secte / exorciste), la difficulté (Paisible = sans exorciste, Facile, Normal, Cauchemar), le nombre de membres de la secte (mode exorciste) et, au besoin, une graine. Sans graine, la partie se lance tout de suite dans le domaine affiché derrière le menu.
- **Personnaliser** : secte (bure, motif, masque, accessoire, yeux, objet en main, dos) ; exorciste (soutane, motif, étole, crucifix, chapeau, visage, ceinture). Vignettes 3D, aperçu en pied (glisser la souris pour tourner), tenue au hasard ou tenue simple. Le crucifix choisi est aussi celui qu'on tient en jeu. Les éléments se débloquent avec le niveau du profil.
- **Profil** : pseudo, emblème, niveau et expérience, statistiques, dernières parties, plusieurs profils sur la même machine, **export / import par code** pour changer d'ordinateur. Avec un compte KSV, le profil est aussi gardé par le serveur.
- **Paramètres** (aussi dans la pause) : sensibilité et inversion de la souris, champ de vision, volume général et d'ambiance, sensibilité du micro avec test en direct, micro ouvert ou **appuyer pour parler (B)**, qualité (ombres), filtre caméscope (normal / léger / désactivé), luminosité, taille de l'interface, bulles d'aide, infos techniques.
- **Pause (Échap)** : Reprendre, Paramètres, Commandes, Recommencer (même domaine), Quitter la partie (retour au hub), Quitter le jeu (application).
- **Fin de partie** : statistiques, expérience gagnée ligne par ligne, barre de niveau, apparences débloquées, Rejouer / Menu principal.

Adresses utiles : `?start&role=exo&diff=cauchemar&cultists=4&seed=7` lance directement une partie (écran de briefing), `?debug` affiche les infos techniques.

## Commandes

Z Q S D (W A S D en QWERTY) se déplacer · Souris regarder · Maj courir · Espace sauter ou escalader ce qui est devant soi · Tab ou I le sac · Ctrl ou C s'accroupir · F lampe torche · Q sentir le cadavre · V couper le micro · Échap pause · F3 infos (graine, position, sol)

**Mode dieu (outil de développement)** : F2 ouvre le panneau (vol, noclip, vitesse, téléportation dans chaque pièce et chaque lieu, tout éclairer, brouillard, filtre, points de viande, changer de graine). N passe de marche à vol puis noclip. En vol : Espace monte, Ctrl descend, Maj accélère.

## Sons de pas enregistrés

Déposer des fichiers .mp3 / .ogg / .wav dans `src/assets/sons/pas/<sol>/` (bois, tapis, carrelage, pierre, gravier, herbe, foin) puis relancer. Un long enregistrement de marche est découpé tout seul en pas séparés. Un dossier vide = pas synthétisés. Détails dans `src/assets/sons/pas/LISEZMOI.txt`.

## Modèles 3D (Krea)

Les modèles finaux sont dans `src/assets/modeles/<nom>.glb` et chargés par `src/models.js` (texture réduite et couleurs écrasées façon PS2). Les fichiers bruts générés par Krea sont gardés dans `modeles_bruts/` (non inclus dans le jeu).

Réduction d'un modèle brut avec Blender en arrière-plan (triangles visés, taille de texture) :

    "C:/Program Files/Blender Foundation/Blender 4.5/blender.exe" -b --factory-startup --python outils/decimate.py -- modeles_bruts/x.glb src/assets/modeles/x.glb 8000 512

Raccourci (télécharge depuis Krea puis réduit) : `sh outils/importer.sh <nom> <url> [triangles] [texture]`.

Un fichier `src/assets/modeles/<nom>.glb` dont le nom est celui d'un meuble de `src/furniture.js` remplace automatiquement ce meuble partout (étiré à sa taille, dessiné en instances). Orientation : `src/modelfit.js` (`rot` en quarts de tour) ; sans réglage, le côté le plus long du modèle suit celui du meuble.

**Cadavre qui évolue** : 4 modèles, `cadavre` (pourri), `cadavre_1` (chair à vif), `cadavre_2` (nouvelle peau), `cadavre_3` (sur le point de se relever). Placement de chacun dans `CORPSE_STAGES` en haut de `src/world.js`. Pour le jeu : `world.setCorpseProgress(viande apportée / viande nécessaire)` ou `world.setCorpseStage(0..3)`. Le mode dieu (F2) a des boutons pour voir chaque stade.

Luminaires (`ceiling: true`) : le haut du modèle est accroché au plafond de la pièce ; leur lumière et leur halo restent ceux de la recette. Décor mural : dos contre le mur, centré sur la hauteur de l'objet. Les tableaux restent dessinés par code (4 toiles différentes).

## Textures (Krea)

Les textures des murs, sols, toits et du sol extérieur sont des images Krea rendues raccordables : `textures_brutes/*.png` (images d'origine, non incluses dans le jeu) → `python outils/textures.py` → `src/assets/textures/*.png` (256 px). Le lien image → matériaux est la table `PHOTO` en bas de `src/textures.js` ; la teinte de chaque image est recalée sur celle du motif dessiné qu'elle remplace (un seul papier peint gris sert aux cinq couleurs). Paramètres → Image → « Textures détaillées » permet de revenir aux motifs dessinés.

## La partie (boucle solo)

`src/game.js` (logique) et `src/gameui.js` (inventaire, fenêtres, grand texte).

- **Inventaire de 5 cases** : **Tab ou I** ouvre le sac (nom et description de chaque objet), 1 à 5 ou molette pour choisir, le même chiffre pour ranger l'objet, **clic gauche / R** pour utiliser l'objet en main, **G** pour le lâcher. Tout se ramasse : viande, bocaux, piles, objets rares et objets inutiles.
- **Fouiller** : E maintenu 1 s ouvre le meuble. **Ctrl + clic** envoie un objet dans l'inventaire (ou le repose), **glisser-déposer** pour choisir la case. E ou Échap ferme. Le chrono continue pendant la fouille.
- **Objets rares** : bocal de viande (2 portions), piles neuves, seringue d'adrénaline (course très rapide 10 s), œil du culte (voir la viande à travers les murs 25 s), piège à loup (posé au sol, pour l'exorciste).
- **Nourrir** : E maintenu à la baignoire donne toute la viande de l'inventaire. Les mouches bourdonnent près de la viande.
- **Sacrifice** (X à la baignoire) : une jambe, un œil ou la bouche (8 portions chacun, malus définitif), puis la dernière partie (15 portions, mort).
- **Paliers** 25 / 50 / 75 / 90 % : grand texte, coups d'horloge, lampes qui vacillent et coupures, cadavre qui bouge, plombs qui sautent.
- **Objets utiles (nouveaux)** : sac de jute (+2 cases), crochet de boucher (gros morceaux sans ralentir ni saigner), pendule (flèche vers la viande 40 s), lanterne (posée, éclaire pour toujours), montre gousset (+90 s), encens noir (fumée 20 s), boîte à musique (posée, joue 25 s : un leurre).
- **Trouver le cadavre** : au début, un grand texte nomme la pièce de la baignoire. **Q** « sentir » affiche une flèche rouge avec la distance (et en haut / en bas) pendant 6 s, recharge 25 s. Battements de cœur de plus en plus forts à moins de 18 m.
- **Dehors** (`src/activities.js`) : 7 morceaux de départ dehors, 45 points de viande en forêt, et un mini-jeu par lieu : **étang** (parcours de saut sur des pilotis jusqu'au radeau et son coffre, dans l'eau on patauge jusqu'au bord ou jusqu'au rocher plat, d'où l'on repart), **tombes fraîches** (creuser, parfois une main vous agrippe), **pendus** (couper la corde, le linceul est plein de viande), **charnier** (3 coups au bon moment), **voiture** (forcer le coffre en martelant E), **cercle de pierres** (rejouer la mélodie des pierres, type Simon), **mirador** (grimper, viande en haut, longue-vue qui montre la viande 20 s).
- **Frayeurs** (dix variantes, plus fréquentes à chaque palier) : silhouette masquée au bout du couloir, pas derrière soi, porte qui claque, coups dans le mur, souffle à l'oreille, rire d'enfant et boîte à musique, toutes les lampes qui meurent, mot subliminal (« DERRIÈRE TOI »…), un cadavre qui rampe en travers du couloir, la lampe torche qui s'éteint.
- **L'exorciste (ordinateur, `src/hunter.js`)** : arrive après 25 à 75 s selon la difficulté. Il patrouille, **entend** vos pas (courir s'entend à 14 m, accroupi presque pas), votre voix au micro, les mini-jeux ratés, la baignoire ; il **voit** plus loin si votre lampe est allumée, moins si vous êtes accroupi, presque pas dans la fumée d'encens. Œil rouge en haut de l'écran : il vous a remarqué / il vous voit. En poursuite : le crucifix. Deux coups : à terre (v0.8 : les blessures de la jambe, de l'œil et de la bouche ne se font plus qu'en cage), vous lâchez la viande et vous êtes **enfermé dans une cage de purification** (cave, chapelle, étage, crypte) : 60 s pour crocheter la serrure (E, au bon moment), 30 s la 2e fois, la 3e capture tue. Il prie pour vous sentir, **bénit la baignoire** (−3 portions) quand vous êtes loin, tombe dans vos pièges à loup, suit la boîte à musique. **T** près d'une armoire, d'un cercueil ou, dehors, d'un buisson, d'un tronc creux ou d'une meule de foin : se cacher (s'il vous a vu y entrer, ou en fouillant les cachettes proches, il vous en sort).
- **Jouer l'exorciste (`src/exogame.js`)** : la secte (ordinateur) cherche la viande, la porte à la baignoire, fuit quand elle vous voit, libère ses prisonniers, se sacrifie vers la fin. Le **crucifix** en main : clic ou R pour frapper. Deux coups : à terre ; **E** pour le porter (30 s avant qu'il se dégage), **E** devant une cage pour l'enfermer, puis **1** jambe · **2** œil · **3** bouche pour le blesser (une blessure par capture). **Q** prière (révèle la secte à 45 m), **G** ligne de sel (paralyse), **T** le double (il veille et signale la secte ; T à nouveau pour échanger de corps), **E maintenu** à la baignoire pour la bénir. Victoire : toute la secte enfermée ou morte en même temps, ou l'aube. Défaite : le cadavre se relève.
- **Jauge de voix** (à gauche, `src/voice.js`) : niveau du micro en direct, chuchoter (vert, 3 m) → parler (12 m) → fort (25 m) → crier (rouge, 50 m). V coupe le micro, bouche sacrifiée = micro coupé. Electron autorise le micro.
- **Cave** : trois descentes dans chaque domaine (deux depuis le rez-de-chaussée, une porte extérieure sur la façade).

**Tous les réglages** (durée, viande, butin, objets, sacrifice, paliers, pile…) sont dans `src/rules.js`.

**Mode dieu (F2)** : animations (corbeaux, rat, lampes, éclats, gestes, vitre brisée à 25 m), temps (−1 min, −5 min, fin dans 10 s, figer), rituel (+1, +5, palier suivant, victoire, défaite), viande (remplir l'inventaire, en faire apparaître, viande infinie, à travers les murs), donner n'importe quel objet, pile infinie, rendre les parties sacrifiées, chaque frayeur à la demande, remettre les mini-jeux, recharger « sentir » ; **exorciste IA** : le faire venir, près de moi, l'éloigner, me capturer, coup à la jambe / à l'œil, sortir de la cage, invisible pour l'IA ; **mode exorciste** : mettre la secte à terre, l'amener, recharger mes pouvoirs.

## Personnages jouables

Fichiers `src/assets/personnages/<nom>.glb`, chargés par `src/characters.js` (`loadCharacter('exorciste' | 'secte')`) :
- **exorciste** : modèle unique (vieux prêtre, soutane, étole violette) ;
- **secte** : modèle de base (robe à capuche en lin gris clair, facile à teinter) qui servira de support à la personnalisation.

Ils ont un squelette de 25 os (`outils/rig.py`) ; marche, poses et gestes sont calculés dans `characters.js` : `set({ mode, crouch, limp, carry… })` et `play('swing' | 'hit' | 'point')`. Mode dieu (F2) → « Faire apparaître devant moi », « Tenues au hasard », « Pose suivante ». Galerie de toutes les apparences : `npm run dev` puis `http://localhost:5173/outils/galerie.html`.

Nouveau personnage à partir d'un modèle Krea (personnage debout, bras légèrement écartés) :

    blender -b --factory-startup --python outils/decimate.py -- modeles_bruts/x.glb modeles_bruts/x_low.glb 7000 512
    blender -b --factory-startup --python outils/rig.py -- modeles_bruts/x_low.glb src/assets/personnages/x.glb

## Où modifier quoi

| Fichier | Contenu |
|---|---|
| `src/layout.js` | **générateur du domaine** : types de pièces (sols, murs, lumières), plan du manoir, petits bâtiments, emplacements extérieurs, choix de la baignoire du rituel |
| `src/furnish.js` | **recettes d'ameublement** par type de pièce (quels meubles, combien, où) |
| `src/furniture.js` | **bibliothèque de meubles et luminaires** (~70 objets), cadavre de la baignoire |
| `src/world.js` | construction 3D (murs, plinthes, lambris, fenêtres, escaliers, toits), extérieur, lampes, collisions |
| `src/builder.js` | outils de géométrie (fusion par matière, placement d'objets) |
| `src/rng.js` | hasard reproductible à partir d'une graine |
| `src/player.js` | déplacement, vitesses, collisions, balancement de la caméra |
| `src/post.js` | filtre caméscope (grain, lignes, couleurs) et résolution interne (`RES_H`) |
| `src/audio.js` | sons générés par code : ambiance, pas par type de sol, écho par lieu, craquements, gouttes |
| `src/textures.js` | textures dessinées par code |
| `src/main.js` | boucle de jeu, lampe torche, lune, réglages appliqués, lancement des parties |
| `src/hub.js` · `src/hub.css` | hub, profils, personnalisation, réglages, pause, briefing, fin de partie |
| `src/hunter.js` | l'exorciste joué par l'ordinateur (vue, ouïe, attaques, bénédiction) |
| `src/exogame.js` | jouer l'exorciste contre la secte IA |
| `src/nav.js` · `src/bot.js` | carte de navigation du domaine (A*) et corps des personnages IA |
| `src/cosmetics.js` · `src/profile.js` | apparences et niveaux de déblocage · profils, expérience |
| `src/thumbs.js` · `src/fonts.css` | vignettes 3D des apparences · polices du jeu (libres, fournies avec le jeu) |
| `src/hudkit.js`, `src/hud.css` | affichages en jeu des deux camps : pictogrammes, objectif, liste des joueurs, anneaux |
| `outils/lanceur/Launcher.cs`, `outils/paquet.mjs`, `.github/workflows/playtest.yml` | le lanceur Windows et la publication des versions |
| `render.yaml`, `PLAYTEST_SERVER` dans `src/rules.js` | le serveur des playtests |
| `outils/heberger.mjs` | héberger un test multijoueur depuis ce PC |
| `src/settings.js` | réglages du joueur (enregistrés) |
| `src/motion.js` | tout ce qui bouge : vent, lampes, pendus, éclats, objets lancés et ramassés, corbeaux, rats, feuilles |
| `src/hands.js` | nos mains et l'objet tenu ; les gestes partent aussi aux autres joueurs |
| `src/godmode.js` | panneau du mode dieu (F2) |
| `electron/main.cjs` | fenêtre de l'application |
