# Kanibal : équilibre secte / exorciste

Étude faite en comparant Kanibal à Dead by Daylight (DbD), version 0.4. **Les 18 points sont traités** : 3, 6 et 7 en v0.6, tous les autres en v0.7 (détails plus bas). Les valeurs sont des premiers réglages, à ajuster en jouant.

## Ce que DbD fait, en bref

| Mécanique DbD | Ce qu'elle équilibre |
|---|---|
| **5 générateurs sur 7**, éparpillés ; ~80-90 s chacun | Le tueur ne peut pas tout garder : il doit choisir où mettre la pression. |
| **Tests d'habileté** pendant la réparation ; un raté fait exploser le générateur et envoie une **notification de bruit** au tueur | Réparer est risqué : l'erreur donne de l'info au tueur. |
| **Le tueur va ~15 % plus vite** que les survivants | Il gagne toujours en ligne droite : la poursuite se joue sur le terrain. |
| **Palettes** (assommer le tueur, puis il doit la casser) et **fenêtres** (sauter) | Les survivants ont des outils de poursuite : chaque obstacle « achète » du temps. |
| **« Économie de la poursuite »** : combien de temps un coup doit coûter | Les développeurs ont mis des années à la régler : c'est le cœur de l'équilibre. |
| **Rayon de terreur** : battement de cœur quand le tueur approche | Le survivant a toujours une info sur la menace. |
| **Traces** (griffures, sang, gémissements) | Le tueur a toujours une piste. |
| **2 coups**, puis **porté** (le survivant se débat ~16 s) jusqu'à un **crochet** ; **6 à 10 crochets** partout sur la carte | Il n'y a jamais un crochet trop loin, mais le survivant peut tomber de l'épaule. |
| **3 étapes de crochet** (~60 s chacune) ; les coéquipiers décrochent ; se décrocher seul : 4 % de chance | Le sauvetage est le moment d'équipe. |
| **Anti-camping** : si le tueur reste près du crochet, une jauge se remplit et le survivant se libère seul | On ne peut pas garder une seule cible. |
| **Anti-tunnel** : après un décrochage, Endurance (le coup suivant ne compte pas) + vitesse ; bonus pour le tueur s'il accroche quelqu'un d'autre | On ne s'acharne pas sur la même personne. |
| **Fin de partie** : portes de sortie ; une trappe pour le dernier survivant ; effondrement de 2 min | Le dernier survivant a toujours une chance. |

## Les erreurs dans Kanibal

| # | Problème | Pourquoi c'est un problème | Correctif proposé |
|---|---|---|---|
| 1 ✅ | **Un seul objectif : la baignoire.** | L'exorciste n'a qu'à garder la baignoire (camping). C'est la stratégie dominante. | Plusieurs points de dépôt : 3 « bouches » (puits, autel, chaudière) qui envoient la viande au cadavre, dont 2 actives à la fois et qui changent pendant la partie. |
| 2 ✅ | **Pas d'anti-camping** autour de la baignoire ni des cages. | Même problème que DbD avant ses correctifs. | Jauge : si l'exorciste reste à moins de 12 m de la baignoire ou d'une cage, le cadavre s'agite ; s'il reste trop longtemps, il le repousse (étourdi 3 s) ou le prisonnier gagne +50 % de crochetage. |
| 3 ✅ | **L'exorciste est plus lent que la secte** : 3,6 m/s contre 4,2 m/s, et la course est infinie. | En multijoueur, un humain qui court ne sera jamais rattrapé, et l'exorciste ne joue qu'à distance (eau bénite). | Exorciste à 4,6 m/s (≈ +10 %), ou une **endurance** pour la secte (course 8 s, récupération 12 s). Je recommande les deux, dosés. |
| 4 ✅ | **Pas d'outils de poursuite pour la secte** (rien à faire tomber, rien à sauter). | Sans terrain, la poursuite n'a pas de stratégie : c'est l'IA ou la vitesse qui décide. | **Meubles à renverser** (bibliothèques, armoires : l'exorciste est assommé 2 s, puis doit les casser 2,5 s), **fenêtres basses à enjamber** (la secte vite, l'exorciste lentement), **portes à claquer**. |
| 5 ✅ | **Pas de rayon de terreur.** | La secte n'a pas d'info sur l'exorciste à part ses pas. | Battement de cœur dans un rayon de 24 m (32 m quand il court), muet quand il prie. Il pourrait l'étouffer avec un outil. |
| 6 ✅ | **Les cages sont toutes au manoir (3) et dans la crypte (1). Aucune dehors.** | Porter quelqu'un depuis la forêt (jusqu'à 150 m) à 72 % de sa vitesse : impossible. | 8 à 10 cages réparties (2-3 au manoir, 1 par grand bâtiment, 4-5 dans les lieux de la forêt), avec au moins une à moins de 25 m de chaque point jouable. |
| 7 ✅ | **En solo, le membre de la secte est téléporté directement dans la cage.** | Il n'y a pas de phase portée, donc pas de chance de s'échapper. En mode exorciste, la phase portée existe : les deux modes ne suivent pas les mêmes règles. | Mêmes règles partout : à terre → porté → **se débattre** (alterner Q / D) 16 s pour tomber de l'épaule. |
| 8 ✅ | **Se libérer seul est trop facile** (crocheter 4 fois). | Une capture ne coûte presque que du temps : l'exorciste n'est jamais récompensé. | Seul : seulement avec un **objet** (crochet, pied-de-biche) ou une petite chance par essai. Sinon, c'est un **coéquipier** qui libère (5 s). |
| 9 ✅ | **Un membre à terre se relève seul en 25 s** (mode exorciste). | L'exorciste qui s'éloigne perd sa prise. | Rester à terre (saigne 3 min) ; se relever seul jusqu'à 95 % seulement ; un coéquipier relève en 8 s. |
| 10 ✅ | **Pas d'anti-tunnel.** | Un membre libéré peut être repris tout de suite. | Après une libération : 15 s de « grâce » (le prochain coup ne compte pas) et +10 % de vitesse ; l'exorciste gagne un bonus pour capturer quelqu'un d'autre. |
| 11 ✅ | **L'exorciste gagne si le temps s'écoule (15 min).** | Ça récompense l'attente et le camping, pas la chasse. | Garder un temps limite, mais l'exorciste doit avoir **capturé ou purifié** au moins la moitié de la secte pour gagner. Sinon : match nul ou défaite. |
| 12 ✅ | **Pas de « dernière chance »** pour le dernier membre libre. | Une fin jouée d'avance est ennuyeuse. | Le dernier membre peut faire un **rituel de fuite** : la trappe du cachot s'ouvre quelque part. Le trouver = survivre (victoire partielle). |
| 13 ✅ | **Deux tableaux d'objectifs différents** (`MEAT_TARGET` et `EXO.target`). | La même partie n'a pas le même objectif selon le rôle joué. | Un seul tableau, réglé une fois : environ **12 portions par membre** (3 membres = 36), avec la contribution de chaque membre au rituel affichée. |
| 14 ✅ | **La viande au sol suffit presque** (20 morceaux au départ, un nouveau toutes les 30 s). | Les épreuves des lieux deviennent optionnelles. Sans exorciste, les IA avaient déjà fait 22 portions en 4 min. | Moins de viande au sol (10 au départ, une toutes les 60 s) ; les épreuves rapportent l'essentiel. |
| 15 ✅ | **L'exorciste n'a pas d'info sur la progression.** | Il ne sait pas où mettre la pression. | Un « glas » à chaque dépôt de 5 portions, comme un générateur fini : il entend la direction de la bouche utilisée. |
| 16 ✅ | **Les sacrifices de soi** (+8 portions) peuvent finir la partie d'un coup. | En multijoueur, 3 membres × 8 portions, c'est un tiers de l'objectif. | Plafonner : un sacrifice par membre, +5 portions, et l'exorciste est prévenu (révélation de 8 s). |
| 17 ✅ | **Révélé 8 s** sur échec d'épreuve. | Plus fort que DbD (une notification ponctuelle). | Garder, mais tester **5 s** en multijoueur. |
| 18 ✅ | **Les outils de l'exorciste retirent des capacités pour toute la partie** (jambe, œil, bouche). | Effet boule de neige : un membre touché 2 fois devient presque injouable. | Effets temporaires (60-90 s) ou soignables à l'autel (30 s, bruyant). |

## Ce qui a été fait en v0.6

- **Vitesses (point 3)** :
  - l'exorciste court à 4,5 m/s en Normal (×1,08 de la secte ; 4,0 en Facile, 4,8 en Cauchemar) ;
  - la secte a une **endurance** de 9 s de course, qui se recharge en 7 s ; à bout de souffle, il faut attendre 35 % de la jauge pour recourir ;
  - l'adrénaline ne fatigue pas ;
  - l'exorciste joué par un humain court aussi à ×1,08 ;
  - réglages : `STAMINA`, `EXO_SPEED`, `HUNTER.levels.run` dans `src/rules.js`.
- **Cages (point 6)** : 30 à 35 cages par partie :
  - 3 au manoir, 1 dans chaque grand bâtiment, 1 près de chaque lieu de la forêt, 4 autour du manoir, et des cages pour combler les trous ;
  - les cages du dehors ont une lanterne bleue ;
  - sur la graine 7, la moitié des points du domaine sont à moins de 16 m d'une cage, et aucun à plus de 42 m.
- **Être porté (point 7)**, mêmes règles dans les deux modes :
  - à terre, l'exorciste vous charge sur l'épaule et marche (2,6 m/s) vers la cage la plus proche ;
  - **se débattre** : appuyer sur la flèche affichée (← ou →, elle change à chaque fois), au moins 0,25 s entre deux secousses, 34 bonnes touches ; une erreur fait reculer la jauge ;
  - réussi : l'exorciste est sonné 3 s, et vous avez **12 s de grâce** (le prochain coup ne compte pas, +10 % de vitesse) ;
  - en mode exorciste, le membre porté s'échappe au bout de 16 s ;
  - réglages : `CARRY` et `EXO.wiggle`.
- La capture ne compte qu'une fois **enfermé** : s'échapper de l'épaule n'use pas une des 3 vies.

## Ce qui a été fait en v0.7

| # | Ce qui a été fait | Réglages (`src/rules.js`) |
|---|---|---|
| 1 | **Bouches d'ombre** : 3 vasques (2 dans le manoir, 1 dans un autre bâtiment). 2 sont ouvertes à la fois (lueur rouge), elles changent toutes les 2 min 30. On y verse la viande comme à la baignoire, qui reste un point de dépôt. [Q] donne aussi la liste des bouches ouvertes. L'exorciste peut **sceller** une bouche (E maintenu 3 s) : elle se ferme 90 s et une autre s'ouvre. | `MOUTHS` |
| 2 | **Anti-camping** : 20 s cumulées à moins de 12 m d'une cage occupée, et la cage se rouvre. 30 s à moins de 10 m de la baignoire, et le cadavre repousse l'exorciste (sonné 4 s). La jauge redescend quand il s'éloigne ; en mode exorciste, elle s'affiche dès 25 %. | `ANTICAMP` |
| 4 | **Volets** : au-dessus d'environ 1 porte sur 5, un volet roulé. [E] le fait tomber : il bloque la porte. L'exorciste dessous est sonné 2,2 s ; pour passer, il le casse en 2,5 s. **Murets** : environ 90 murets bas (0,45 m) dehors, près des cages et des lieux. La secte les saute (Espace) ; l'exorciste ne saute pas et doit faire le tour. | `PALLET` |
| 5 | **Rayon de terreur** : battement de cœur quand l'exorciste est à moins de 24 m (32 m quand il poursuit), plus rapide et plus fort quand il approche. | `TERROR` |
| 8 | **Se libérer seul** : une vraie serrure à deux crans (pencher le crochet, tourner). Insister au mauvais angle fait riper le crochet, et l'exorciste l'entend. Le **crochet de serrurier** : un seul cran, plus large. | `PRISON.lock`, `PRISON.lockpick` |
| 9 | **À terre** (mode exorciste) : se relève seul au bout de 60 s (25 avant), ou un coéquipier le relève en 8 s. | `EXO.downTime`, `EXO.revive` |
| 10 | **Anti-tunnel** : en sortant d'une cage (crochetage, coéquipier ou anti-camping), 15 s de grâce et +10 % de vitesse. L'exorciste qui enferme un **autre** membre que le précédent gagne +10 % de vitesse pendant 15 s. | `ANTITUNNEL` |
| 11 | **Fin du temps** : l'exorciste ne gagne que s'il a enfermé ou purifié au moins la moitié de la secte ; sinon, **match nul**. En solo : il faut avoir été enfermé au moins une fois. | `ENDGAME` |
| 12 | **La trappe** : en solo, elle s'ouvre à 2 min 30 de la fin si le rituel est sous 75 %. En mode exorciste, elle s'ouvre quand il ne reste qu'un membre vivant. L'atteindre ([E]) = « ÉVADÉ » (match nul). [Q] la montre. L'exorciste la referme (E maintenu 2,5 s). | `HATCH` |
| 13 | **Un seul tableau d'objectifs** pour les deux rôles : 20 portions en solo, puis 28 / 38 / 48 / 58 / 68 de 2 à 6 membres. | `MEAT_TARGET` |
| 14 | **Moins de viande au sol** : 12 au départ (20 avant), un morceau toutes les 55 s (30 avant), 14 au maximum. La secte IA du mode exorciste garde l'ancienne quantité, car elle ne sait pas faire les casse-têtes. | `MEAT`, `EXO.meat` |
| 15 | **Glas** : toutes les 5 portions déposées, un glas sonne. L'exorciste IA va voir ; en mode exorciste, un bandeau donne la direction, la distance et le lieu. | `MOUTHS.bell` |
| 16 | **Sacrifices** : un seul sacrifice d'une partie du corps par membre, +5 portions (8 avant) ; la dernière partie donne +12 (15 avant). L'exorciste est prévenu (révélé). | `SACRIFICE` |
| 17 | **Révélé 5 s** au lieu de 8 sur échec d'épreuve. | `REVEAL` |
| 18 | **Blessures temporaires** : jambe, œil et bouche guérissent seuls au bout de 80 s. Les sacrifices, eux, restent toute la partie. | `INJURY` |

Mode dieu (F2) : boutons « Ouvrir la trappe », « Changer les bouches d'ombre » et « Aller au volet le plus proche ».

**Pas encore fait** (proposés dans la liste des outils ci-dessous, hors des 18 points) :
- les empreintes fraîches de la secte pour l'exorciste ;
- un pouvoir actif propre à chaque exorciste ;
- la secte IA du mode exorciste ne fait jamais tomber de volets et ne saute pas les murets : ce sera pour les joueurs humains en multijoueur.

## Ce qui a été fait en v0.9 (retours de test)

| Retour | Ce qui a été fait | Réglages (`src/rules.js`) |
|---|---|---|
| Les 3 objets en main ne servent plus | L'exorciste n'a plus que le **crucifix** (clic). Devant un membre en cage, **1 · 2 · 3** choisit la blessure : jambe brisée, œil brûlé, bouche scellée. L'exorciste ordinateur ne frappe plus qu'au crucifix. | `INJURY`, `EXO` |
| La ligne de sel ne marche pas | Le passage est testé à chaque image, sur le trajet parcouru (avant : 4 à 5 fois par seconde, un membre qui courait passait au travers). Qui la franchit est paralysé 5 s, lâche sa viande et est révélé ; la ligne brûle. Testé : un membre en fuite est bien paralysé. | `EXO.salt` |
| Les autres pouvoirs | Testés : prière (révèle 3 membres à 45 m), double (il veille, puis T échange les corps), coups (2 = à terre), porter, enfermer, blesser (une seule blessure par capture). | — |
| Trop court pour porter jusqu'à la cage | 30 s avant que le membre se dégage (16 avant). L'écran affiche les secondes restantes et la cage la plus proche. | `EXO.wiggle` |
| L'œil perdu laisse voir à travers | Une moitié de l'écran, gauche ou droite au hasard à chaque blessure, devient **entièrement noire**. Les textes du HUD restent lisibles par-dessus. | — |
| La serrure est impossible | Le curseur faisait un aller-retour très rapide (zone visible 0,06 s), un raté remettait tout à zéro et, même réussie, la serrure « tenait bon » 7 fois sur 10. Maintenant : curseur régulier (0,85 largeur/s), zone de 20 %, **3 réussites**, un raté retire une seule réussite (et l'exorciste l'entend), plus de hasard. Testé : libéré en 1,7 s en visant bien. | `PRISON` |
| Casse-têtes trop durs | Photos du campement : 4,5 s pour regarder (2,6), 10 erreurs (7). Barreaux pourris : 5 s pour retenir (3,2). Vitrail : chaque morceau a un repère (pointe en haut), aucun n'est ambigu. | `src/puzzles.js` |
| Chat de proximité | `src/proximity.js` : voix en 3D (HRTF) depuis la tête de chacun, portée selon la voix (chuchoter 3 m, parler 12 m, fort 25 m, crier 50 m), étouffée et plus faible derrière un mur, muette si la bouche est scellée ; liste « qui parle ». Volume des voix dans Paramètres → Micro. Test seul : mode dieu → « Écho de ma voix ». Il reste à brancher les flux WebRTC du serveur multijoueur (`addPeer` / `removePeer`). | `PROXIMITY`, `VOICE` |
| Récupérer les retours des tests | Fenêtre « Axes d'amélioration » en fin de partie. Chaque retour est gardé avec le joueur, le rôle, la difficulté, le résultat, les portions, la durée, la graine et la version ; export en .md (écran de fin et Profil). Avec un webhook Discord dans `FEEDBACK.url`, ils arrivent tous dans un salon. | `FEEDBACK` |

## Ce qui a été fait en v0.8 (retours de test)

| Retour | Ce qui a été fait | Réglages (`src/rules.js`) |
|---|---|---|
| Les épreuves passent inaperçues | Chaque épreuve pas encore faite a une **colonne de lueur rouge**, visible de loin. À moins de 30 m, un **losange rouge** flotte au-dessus et se voit à travers les murs et les arbres. La première fois qu'on s'approche, un message annonce l'épreuve. **Q** indique aussi l'épreuve la plus proche : la flèche montre le cadavre, puis l'épreuve. Une épreuve faite éteint sa balise. | `BEACON` |
| Blessures n'importe quand | Un coup ne blesse plus la jambe, l'œil ou la bouche : **2 coups = à terre** (3 en Facile). Après un coup, un sursaut de vitesse (2 s). Sans nouveau coup pendant 90 s, le compteur repart à zéro. **Les blessures se font seulement en cage** : en mode exorciste, clic devant la cage, l'outil en main choisit la blessure (crucifix → jambe, eau bénite → œil, sceau → bouche), une par capture. L'exorciste IA en inflige une au hasard en enfermant. La blessure dure 120 s après la sortie. | `HIT`, `INJURY` |
| Cachettes dehors | ~70 cachettes dehors : **buissons**, **troncs creux**, **meules de foin**, près des lieux, des cages et un peu partout. **E** ou **T** pour s'y cacher. L'exorciste IA qui cherche vérifie les cachettes proches et en arrache le joueur. En mode exorciste, un membre qui fuit peut se cacher (armoire, cercueil, buisson…) : **E** sur une cachette pour la fouiller ; s'il y a quelqu'un, vous le chargez directement sur l'épaule. | `HIDE` |
| Passer par les fenêtres | **E** devant une fenêtre : la secte brise la vitre (très bruyant : l'exorciste l'entend jusqu'à 60 m, avec la direction, la distance et une marque sur place pendant 5 s ; `WINDOW.noise`, `WINDOW.mark`), puis **E** pour passer par la fenêtre. L'exorciste ne passe pas par les fenêtres : il fait le tour. Sauter d'une fenêtre d'étage (chute de plus de 3,2 m) **casse la jambe** pendant 90 s. | `WINDOW`, `FALL` |
| L'exorciste doit mieux voir | En mode exorciste : brume moins épaisse (0,027 au lieu de 0,042), nuit un peu plus claire, lampe qui porte à 34 m (22 pour la secte), plus large et 1,5 fois plus forte. | `EXO_VISION` |
| Tir ami dans la secte | Les **pièges à loup** de la secte prennent aussi la secte, le joueur compris : armés 2 s après la pose, ils bloquent 3 s, blessent la jambe 30 s et font crier (entendu à 35 m). Un **volet** qui tombe sur un autre membre le sonne 2 s (prêt pour le multijoueur). | `FRIENDLY_FIRE` |

## Les outils de chaque côté, après correctifs

**Secte**
- **Déjà là** : cachettes (armoire, cercueil), objets (adrénaline, encens, boîte à musique, piège, lanterne, œil, pendule, montre), sacrifice.
- **À ajouter** : meubles à renverser, fenêtres à enjamber, portes à claquer, rayon de terreur, libérer et relever un coéquipier, se débattre quand on est porté, grâce après libération.

**Exorciste**
- **Déjà là** : crucifix, eau bénite, sceau, prière, ligne de sel, double, bénir la baignoire.
- **À ajouter** :
  - vitesse supérieure à la secte ;
  - traces (sang de la grosse viande, mais aussi empreintes fraîches pendant 6 s) ;
  - glas à chaque dépôt ;
  - cages proches partout ;
  - un **pouvoir actif par exorciste**, comme les tueurs de DbD : par exemple l'encensoir (dévoile tout dans un rayon) ou la chaîne bénie (traverse les portes).

## Ordre conseillé

1. Vitesses et endurance (3).
2. Cages dehors (6).
3. Phase portée commune aux deux modes (7).
4. Plusieurs points de dépôt et anti-camping (1, 2).
5. Libération par coéquipier, anti-tunnel, membre à terre (8, 9, 10).
6. Meubles, fenêtres et portes (4).
7. Rayon de terreur et glas (5, 15).
8. Économie de la viande et objectif unique (13, 14, 16).
9. Condition de victoire et dernière chance (11, 12).

## Retour de playtest à deux (décembre 2026)

| Retour | Réponse | Réglage |
|---|---|---|
| Pièges à usage unique | La secte réarme un piège déclenché en maintenant [E]. | `TRAP` |
| Volets bloquants pour tous | La secte peut casser un volet tombé : 4 s et beaucoup de bruit. | `PALLET.cultBreak`, `cultNoise` |
| Passages secrets | Les cheminées du manoir communiquent (secte seulement, bruit et suie). | `CHIMNEY` |
| Saut et relief | Saut plus haut, escalade des obstacles de 0,45 à 1,55 m, fenêtres enjambées. L'exorciste saute et escalade aussi, mais ne passe ni par les fenêtres ni par les cheminées. | `JUMP`, `CLIMB` (player.js), `WINDOW` |
| Trop sombre | Lampe torche et lumière ambiante plus fortes, ombres éclaircies, lampe à huile qui éclaire une pièce entière. | `CULT_VISION`, `EXO_VISION`, `NIGHT_GAMMA`, `LANTERN` |
| Montre à gousset sans effet en ligne | Le serveur ajoute les 90 s, 4 fois au plus par partie. | `EFFECTS.watch`, `watchMax` |
| Seul membre en cage : partie finie, membre invisible | À un seul membre, la partie continue pendant la cage. | `server/lib/room.js` |

Sources :
- [Hook Stages (wiki DbD)](https://deadbydaylight.wiki.gg/wiki/Hook_Stages)
- [Scourge Hook Perks (wiki DbD)](https://deadbydaylight.wiki.gg/wiki/Scourge_Hook_Perks)
- [Loud Noise Notifications (wiki DbD)](https://deadbydaylight.wiki.gg/wiki/Loud_Noise_Notifications)
- [Hooks (wiki officiel DbD)](https://deadbydaylight.fandom.com/wiki/Hooks)
- [Anti-Tunnel and Anti-Camp adjustments (forum BHVR)](https://forums.bhvr.com/dead-by-daylight/discussion/468992/anti-tunnel-and-anti-camp-adjustments)
- [Dead by Daylight (Wikipédia)](https://en.wikipedia.org/wiki/Dead_by_Daylight)
- [Embrace chaos : the origin of Dead by Daylight (Shacknews)](https://www.shacknews.com/article/150907/embrace-chaos-the-origin-of-dead-by-daylight?page=7)
- [Dead by Daylight review (PC Gamer)](https://www.pcgamer.com/uk/dead-by-daylight-review/)
