# Kanibal : multijoueur, notes pour le dev du studio

## Réponses rapides

**Le multijoueur passe par un serveur ou en local ?**
Par un **serveur**. Tous les messages de jeu transitent par un petit serveur WebSocket. En LAN, il suffit de lancer ce même serveur sur un PC du réseau.
Seule la **voix** passe en direct d'un joueur à l'autre (WebRTC). Le serveur ne fait que mettre les joueurs en relation. Pour les réseaux stricts, il faut un serveur TURN.

**Le backend, c'est du Node ?**
Oui. Node 18 ou plus, avec une seule dépendance (`ws`). Le code est dans `server/`.
```
cd server
npm install
cp .env.example .env   # puis le remplir
npm start              # écoute sur PORT (8080 par défaut)
```
Un seul port sert à la fois l'HTTP (`/health`, `/config` et, si besoin, le jeu compilé via `STATIC_DIR=../dist`) et le WebSocket `/ws`.

**Le serveur stocke quoi ?**
- **Les salons et les parties : en mémoire seulement.** Rien n'est en base. Il faut une seule instance, ou un routage collant par code de salon.
- Dans `DATA_DIR` (des fichiers, pas de base de données) :
  - `results.jsonl` : un résultat par partie (gagnant, raison, portions, durée, joueurs) ;
  - `feedback.jsonl` : les retours de fin de partie ;
  - `profiles/<compte>.json` : la sauvegarde du profil Kanibal (niveau, apparences) par compte KSV.
- Optionnel : chaque résultat et retour peut être renvoyé à l'API du studio (`KSV_RESULTS_URL`, `KSV_FEEDBACK_URL`, avec `KSV_API_KEY`).

**Comment le relier au compte global KSV ?**
- Le jeu envoie le jeton du compte KSV dans son premier message (`hello`). Il le cherche dans cet ordre :
  1. `?ksv_token=…` dans l'adresse (le jeu le retire aussitôt de la barre d'adresse) ;
  2. `window.KSV_TOKEN` (posé par le site ou le launcher) ;
  3. `ksv.token` en sessionStorage ou localStorage.
- Le serveur vérifie ce jeton de l'une de ces deux façons :
  - **JWT HS256** : `KSV_JWT_SECRET` (et `KSV_JWT_ISSUER` si besoin). L'identifiant est lu dans `sub`, `id`, `userId` ou `uid`, et le pseudo dans `name`, `username` ou `displayName` ;
  - **URL de vérification** : `KSV_AUTH_URL`. Le serveur fait un `GET` avec `Authorization: Bearer <jeton>` et attend `{ id, name }` en réponse.
- Sans jeton valide : joueur invité, sauf si `ALLOW_GUESTS=false`.
- **À nous dire :** le format du jeton KSV (JWT ou pas), et soit le secret, soit l'URL qui le vérifie.

## Mise en ligne
- À envoyer sur le serveur : `server/` (sans `node_modules`), `src/rules.js` (durée, objectifs, version : le serveur les lit dans le jeu) et `dist/`, en gardant la même arborescence. `dist/` se fabrique avec `npm install` puis `npm run build` à la racine.
- Derrière nginx, il faut laisser passer la mise à niveau WebSocket :
  ```
  location /ws { proxy_pass http://127.0.0.1:8080; proxy_http_version 1.1;
                 proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";
                 proxy_read_timeout 120s; }
  ```
- En HTTPS, le jeu se connecte en `wss://<même domaine>/ws`. Une autre adresse peut être fixée à la compilation avec `VITE_KANIBAL_SERVER=wss://…`.
- `ALLOWED_ORIGINS` : les domaines autorisés à se connecter.
- `ICE_SERVERS` : la liste STUN et TURN en JSON, envoyée aux clients pour la voix.
- `/health` sert au monitoring et donne la version et le protocole.
- Le serveur vérifie que la version du protocole est la même des deux côtés : un client trop ancien est refusé avec un message.
- Débit : environ 15 instantanés/s par joueur, soit environ 2 Ko/s par joueur et par adversaire. 6 joueurs au plus par salon.

## Comment ça marche
- Le **serveur décide** de l'horloge, des portions du rituel, de l'état de chaque joueur (libre, à terre, porté, en cage, mort, évadé), de la trappe et de la fin de partie.
- Il **relaie** le reste : positions, et événements comme les coups, les cages, la viande ramassée, les volets, les fenêtres et les objets.
- Le jeu recharge la page pour générer une nouvelle carte. Après le rechargement, le client reprend sa place avec une clé secrète. Le serveur garde la place 30 s.
- **Si un joueur recharge sa page ou perd la connexion**, il retrouve sa position, son sac, ses blessures et sa cage. Le serveur lui renvoie aussi tout ce qui a changé dans le domaine (viande prise, volets, vitres, objets posés, épreuves faites).
- Après la partie, tout le monde peut revenir au salon et relancer, en changeant de rôle.
- Limites actuelles :
  - les actions sont décidées par les clients (pas d'anti-triche côté serveur) ;
  - une déconnexion de plus de 30 s en pleine partie fait perdre la place. Si c'est l'exorciste, la secte gagne par forfait ;
  - on ne peut pas rejoindre une partie déjà commencée ;
  - redémarrer le serveur coupe les parties en cours ;
  - la voix est directe entre joueurs : chacun peut donc voir l'adresse IP des autres.

## Playtests

### Pour les joueurs
Tuto complet à envoyer aux joueurs : [README.md](README.md#jouer-avec-des-amis).

Télécharger `Kanibal-Launcher.exe` dans les **Releases** du dépôt GitHub et l'ouvrir : il installe le jeu (environ 180 Mo la première fois), le met à jour (environ 20 Mo) et le lance. Le lanceur n'est pas signé : Windows peut afficher « Windows a protégé votre ordinateur » → *Informations complémentaires* → *Exécuter quand même*. Sur Mac ou Linux, ou sans rien installer : ouvrir l'adresse du serveur dans un navigateur.

### Mise en place (une seule fois)
1. Envoyer le projet sur la branche `main` de GitHub. GitHub prépare la version tout seul (onglet *Actions*, quelques minutes) et la met dans les *Releases*.
2. Sur [render.com](https://render.com) : *New → Blueprint*, choisir le dépôt Kanibal. `render.yaml` règle le reste. `DISCORD_FEEDBACK_URL` et `ICE_SERVERS` peuvent rester vides.
3. Vérifier l'adresse donnée par Render. Si ce n'est pas `https://kanibal.onrender.com`, la mettre dans `PLAYTEST_SERVER` (`src/rules.js`) et renvoyer sur GitHub.

### Bon à savoir
- L'offre gratuite s'endort quand personne ne joue : la première connexion peut prendre une minute, le jeu patiente.
- Son disque est effacé à chaque redémarrage. Pour garder les avis de fin de partie, mettre l'adresse d'un webhook Discord dans `DISCORD_FEEDBACK_URL` (dans Render, jamais dans le dépôt).
- Chaque envoi sur `main` publie une nouvelle version et redémarre le serveur, ce qui coupe les parties en cours : ne rien envoyer pendant un test.
- La voix passe directement d'un joueur à l'autre : leurs adresses IP sont donc visibles entre eux.

## Héberger depuis son PC

Depuis le PC qui héberge (Node 18 ou plus) :

| Commande | Pour qui | Voix |
|---|---|---|
| `npm run heberger` | joueurs sur le même réseau (Wi-Fi ou câble), à l'adresse affichée | non : les navigateurs bloquent le micro sans HTTPS, sauf sur le PC qui héberge |
| `npm run heberger -- --lien` | joueurs par internet, avec un lien `https://….trycloudflare.com` | oui |

- Le lien demande **cloudflared** : `winget install Cloudflare.cloudflared`. Il change à chaque lancement et s'arrête avec la fenêtre (Ctrl + C). Toute personne qui a le lien peut entrer.
- Tout le monde joue en invité. Les résultats et les retours vont dans `server/data/`.
- Si Windows demande d'autoriser Node sur le réseau privé, il faut accepter, sinon les autres PC ne se connectent pas.
- Le mode `--lien` n'a pas encore été essayé.

## Jouer
1. Menu **En ligne** → Se connecter (l'adresse du serveur est déjà remplie si le jeu est servi par lui).
2. Un joueur crée le salon et donne le **code à 5 lettres**, ou le lien d'invitation (`https://…/?join=CODE`).
3. Chacun choisit son rôle (1 exorciste, 1 à 5 membres de la secte) et clique sur « Je suis prêt ». L'hôte lance.

Pour l'**application Electron**, il n'y a pas de domaine à deviner : il faut la compiler avec `VITE_KANIBAL_SERVER=wss://…/ws`, ou bien chaque joueur tape l'adresse une fois.

## À vérifier sur le serveur du studio
- Le micro exige le **HTTPS** (règle des navigateurs, sauf sur localhost).
- Faire une partie à plusieurs depuis des réseaux différents, avec la voix. Si des joueurs ne s'entendent pas, ajouter un TURN dans `ICE_SERVERS`.
- Brancher le compte KSV et vérifier que le pseudo du compte s'affiche dans le menu En ligne.

## Avancement (v1.0)

| Morceau | État |
|---|---|
| Serveur : salons, rôles, départ, portions, trappe, fin de partie, résultats, reprise de place | fait, testé |
| Partie côté secte et côté exorciste entre vrais joueurs | fait, testé en local : 2 fenêtres de jeu + 1 joueur simulé |
| Coups, à terre, porter, se débattre, cage, blessure, libération, viande, baignoire, bénédiction, volets, piège, glas, trappe qui s'ouvre, forfait | testé en jeu |
| Montre à gousset, serrure, piège réarmé, cheminée, membre visible en cage | testé en local avec 1 joueur simulé |
| Sel franchi, double et échange, relever un frère | testé en jeu |
| Fouille des cachettes, bouches d'ombre, épreuves partagées, évasion par la trappe | écrit, pas testé entre deux joueurs |
| Lanceur : installation, mise à jour, jeu installé contre navigateur | testé en local ; fichiers publiés sur GitHub contrôlés (empreintes) |
| Serveur Render | en ligne sur https://kanibal.onrender.com : page, connexion et salon à deux testés par internet |
| Chat vocal WebRTC | la voix passe (entendue pendant un playtest) ; un écho a été signalé, l'anti-écho ajouté depuis (`ECHO` dans `rules.js`) n'est testé qu'avec un faux micro |
| Compte KSV | écrit, pas testé avec un vrai jeton (format à nous donner) |
| Partie à 6 et partie par internet | pas testé |
