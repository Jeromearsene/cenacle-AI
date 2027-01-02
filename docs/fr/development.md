# Développement

[![CI](https://github.com/Jeromearsene/cenacle-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/Jeromearsene/cenacle-AI/actions/workflows/ci.yml)
![Electron](https://img.shields.io/github/package-json/dependency-version/Jeromearsene/cenacle-AI/dev/electron?label=Electron&logo=electron&logoColor=white&color=47848F)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Preact](https://img.shields.io/badge/Preact-673AB8?logo=preact&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Lint : Biome](https://img.shields.io/badge/lint-Biome-60A5FA?logo=biome&logoColor=white)

[English](../development.md) · **Français**

← [Retour au README](../../README.fr.md)

## Lancer depuis les sources

```bash
yarn install
yarn dev        # développement : rechargement à chaud de l'interface
yarn build      # construit dans out/
yarn start      # lance l'app construite
```

Le projet utilise Yarn 4 (4.18.1), avec `nodeLinker: node-modules` dans `.yarnrc.yml` : Electron ne fonctionne pas avec le mode Plug'n'Play.

Lancée depuis les sources, l'app affiche une autre icône (la marque avec une pastille « DEV ») dans le Dock, la barre des tâches et le sélecteur de fenêtres, pour la distinguer d'un Cénacle installé. Les builds empaquetés (`yarn dist`, `yarn dist:dir`) gardent la vraie icône.

**Versions fixées**

- Avec [Volta](https://volta.sh) : la clé `volta` de `package.json` fixe Node (22.23.5) et Yarn (4.18.1).
- Sans Volta : `corepack enable` suffit, le champ `packageManager` indique la version de Yarn.
- Volta ne documente clairement que Yarn 1.x et 3 et plus. Si Volta n'arrive pas à récupérer Yarn 4, supprime la ligne `"yarn"` de la clé `volta` et passe par Corepack.

**Délai de sécurité de Yarn** : par défaut, Yarn 4 refuse les versions publiées depuis moins de 24 h (`npmMinimalAgeGate`) ; `yarn up <paquet>` met à jour une dépendance quand sa dernière version est assez ancienne.

Le binaire d'Electron (environ 100 Mo) est téléchargé par `yarn install` (script `postinstall`). Si le téléchargement a échoué ou n'a pas eu lieu, `node node_modules/electron/install.js` le relance ; sans lui, `yarn dev` et `yarn start` s'arrêtent avec « Electron uninstall ».

## Outils, tests et versions

Pile : Electron, TypeScript (strict), [electron-vite](https://electron-vite.org), Preact, Tailwind CSS 4, [Biome](https://biomejs.dev) (lint et formatage), Playwright. Les pages des services sont de vraies pages web, sans code de notre part.

```bash
yarn dist        # construit les installateurs du système courant dans release/
yarn dist:dir    # idem, non empaqueté (vérification rapide du packaging)
yarn changeset   # décrit un changement pour le changelog (voir plus bas)
yarn lint        # Biome : lint + vérification du format (yarn lint:fix pour corriger, yarn format pour formater)
yarn typecheck   # TypeScript, processus principal + interface
yarn check       # lint + typecheck
yarn test:e2e    # construit l'app puis lance les tests de bout en bout
yarn test:scripts # tests du dossier scripts/ (cask Homebrew, signature de dev)
yarn branches:clean   # liste les branches fusionnées, locales et sur GitHub (--delete les supprime ; demande gh)
yarn sign:electron   # macOS : signe l’Electron.app de `yarn dev` pour que les notifications s’affichent (lancé par `yarn install`)
yarn screenshots  # compile l'app, puis reprend les captures de la doc et du site
yarn animations   # compile l'app, puis enregistre les animations du README et du site
yarn site:images  # copies WebP plus légères de ces captures pour le site (demande ImageMagick)
yarn site:dev     # construit le site et le sert sur http://localhost:8080/cenacle-AI/
```

Les tests lancent l'app Electron avec Playwright, contre un faux service local (variable `MULTI_TEST_URL`, ignorée dans une app empaquetée) : aucun accès réseau ni compte réel. Ils ne sont pas exhaustifs, mais couvrent entre autres l'ajout et le renommage d'un compte, la grille (glisser-déposer, retrait, redimensionnement), les trois modes de la barre latérale et son redimensionnement, l'isolation des cookies et du stockage entre comptes, l'identifiant de navigateur de chaque service, le sélecteur de comptes et ses raccourcis, les limites d'utilisation, la salutation automatique et les messages programmés, le réveil du Mac, les notifications, le journal de diagnostic, les paramètres, l'i18n, les permissions et le menu du clic droit. Sous Linux sans écran : `xvfb-run -a yarn test:e2e` (les tests ajoutent `--no-sandbox` tout seuls quand ils tournent en root ou en CI). Sous Linux, si Electron s'arrête au démarrage avec une erreur « SUID sandbox helper » (fréquent sur Ubuntu récent), lance `yarn dev --no-sandbox`.

**Intégration continue** (`.github/workflows/ci.yml`) : à chaque envoi sur `main` et à chaque pull request, lint et format, vérification des types et build sous Linux, et tests de bout en bout sous macOS, Linux et Windows en même temps, la suite de chaque système répartie sur plusieurs machines (voir la matrice dans `.github/workflows/ci.yml` ; `yarn test:e2e --shard=1/2` lance la première moitié en local). Une pull request qui ne touche que `docs/**`, `site/**`, `.changeset/**`, `**.md`, `LICENSE` ou `NOTICE` saute la CI, et la branche « Version packages » (`changeset-release/main`) n'est pas retestée à chaque envoi. La pull request du cask Homebrew (`chore/homebrew-cask-*`) saute les tests de bout en bout : c'est le workflow du cask, ci-dessous, qui la vérifie. Dependabot propose chaque semaine les mises à jour des dépendances. Un second workflow (`.github/workflows/cask.yml`) tourne quand le cask Homebrew change : sur des machines Apple Silicon et Intel, il ajoute le dépôt comme tap, lance `brew style` et `brew audit`, installe l'app, vérifie sa version, son architecture, sa signature et l'attribut de quarantaine, la lance, puis la désinstalle avec `--zap`.

**Versions et changelog** passent par [Changesets](https://github.com/changesets/changesets). Un changement visible par les utilisateurs s'accompagne d'un changeset (`yarn changeset`, une ligne qui le décrit). Une fois fusionné sur `main`, un robot tient à jour une pull request « Version packages » ; la fusionner augmente la version, met à jour `CHANGELOG.md`, crée le tag et construit les installateurs pour les trois systèmes (`.github/workflows/release.yml`). La nouvelle release reste en pre-release tant que tous les installateurs ne sont pas joints, puis `scripts/ci/promote-release.mjs` en fait la dernière release (« latest »), sauf si une plus récente l'est déjà : d'ici là, le site, la mise à jour intégrée et Homebrew restent sur la release précédente. Si un build échoue, lancez le workflow à la main (Actions > Release > Run workflow) avec le tag : il reconstruit les installateurs et promeut la release. L'app cherche une mise à jour au démarrage quand elle est installée (`src/main/updater.ts`).

**Homebrew** : ce dépôt est aussi un _tap_ Homebrew (les utilisateurs lancent `brew tap Jeromearsene/cenacle <l'adresse de ce dépôt>`, puis `brew install --cask jeromearsene/cenacle/cenacle`). Le cask est `Casks/cenacle.rb`, modifié à la main sauf pour trois valeurs : la version et le SHA-256 des deux `.dmg` macOS. Une fois les installateurs d'une release joints, le workflow de release lance `scripts/homebrew/update-cask.mjs`, qui lit ces valeurs dans la release et ouvre une pull request ; la fusionner publie la nouvelle version pour les utilisateurs de Homebrew. La pull request se fusionne toute seule une fois ses vérifications réussies. Il faut pour cela un secret `CASK_PR_TOKEN` dans le dépôt (Settings > Secrets and variables > Actions) : un token d'accès personnel « fine-grained » limité à ce dépôt, avec l'accès en lecture et écriture à Contents et Pull requests. GitHub retient les vérifications d'une pull request ouverte avec le token du workflow tant que personne ne les approuve : sans le secret, ou une fois le token expiré, il faut approuver et fusionner la pull request à la main. La pull request « Version packages » est ouverte avec le même secret, pour que ses vérifications (ignorées, voir plus haut) démarrent sans approbation ; sans le secret, elles attendent une approbation et s'affichent en échec si la pull request est fusionnée avant : il n'y a rien à approuver. Le job de release essaie d'abord le jeton : s'il a expiré ou a été révoqué, le jeton du workflow est utilisé et un avertissement le dit, si bien que le versionnage et le tag ne dépendent jamais de lui. Pour faire la mise à jour à la main : `node scripts/homebrew/update-cask.mjs --tag v0.8.0`. Le workflow laisse le cask tranquille quand le tag n'est pas la dernière release (lancement manuel sur une ancienne release). Si les noms des installateurs (`artifactName` dans `electron-builder.yml`) ou celui du paquet de l'app changent, change aussi le cask : `yarn test:scripts` vérifie qu'ils concordent. Une app signée et notarisée permettrait de supprimer du cask le bloc `postflight_steps` qui retire l'attribut de quarantaine.

**Signature macOS** : il n'y a pas de Developer ID Apple. Les releases sont signées avec un certificat auto-signé gardé dans les secrets `MAC_SIGN_P12` (le `.p12` en base64) et `MAC_SIGN_P12_PASSWORD` : sans certificat, chaque build est un nouveau signataire pour macOS, et `brew upgrade` le signale. electron-builder ne prend que les certificats auxquels le système fait confiance : il signe donc « ad hoc » et `scripts/signing/sign-mac.mjs` (son hook `afterSign`) signe à nouveau. Sans les secrets, l'app reste signée « ad hoc », avec un avertissement dans le workflow. Crée le certificat une seule fois avec `sh scripts/signing/create-mac-cert.sh <nouveau dossier>` et gardes-en une copie : le remplacer change le signataire pour tous les utilisateurs. La CI empaquette l'app avec un certificat jetable pour vérifier tout cela. Cela ne supprime pas l'avertissement de Gatekeeper, que seule une app notarisée évite. Il ne donne pas non plus de Team ID : sans lui, le Trousseau lie un élément à un seul build et redemande le mot de passe après chaque mise à jour, donc l'app n'appelle jamais `safeStorage` sur macOS (voir `systemSecrets` dans `src/main/secret-file.ts`).

**Outils de développement** (Affichage → Développement, uniquement quand l'app est lancée depuis les sources, jamais dans une app installée) aident à suivre les pages des services, qui changent sans prévenir : _Capturer les requêtes d'envoi_ liste les requêtes POST de la page du compte actif et celles prises pour un message envoyé, _Capturer le DOM de la conversation_ enregistre le balisage nettoyé de la conversation ouverte, _Capturer le DOM de recherche_ fait de même pour le panneau de recherche, et _Envoyer un message de test_ envoie un message depuis une fenêtre cachée pour vérifier cette étape sur le vrai service. _Enregistrer une session_ sert à affiner ce que l'app détecte (l'estimation de la réinitialisation d'une fenêtre d'utilisation, par exemple) : on la lance, on fait dans la page ce qu'on veut observer (envoyer un message, attendre la bannière de limite), puis on l'arrête. Le rapport met sur une même chronologie chaque requête (méthode, chemin avec les identifiants masqués, noms des paramètres, statut, type), la forme de chaque réponse JSON, flux d'événements ou protobuf lue par le débogueur de la page (noms et sortes de champs, ou numéros de champs pour le protobuf ; un instant s'écrit comme sa distance à maintenant, `time(+4h52m)`), les éléments de la page apparus, disparus ou modifiés (balise, `data-testid`, rôle, quelques attributs d'état) et les entrées du journal de diagnostic. Il ne contient jamais un texte, une valeur de paramètre ou un corps ; si le débogueur ne peut pas s'attacher (DevTools est ouvert sur la page), les réponses sont omises et le reste est quand même enregistré. Le rapport est copié dans le presse-papiers et enregistré dans le dossier `session-recordings` du dossier de données.

**Captures d'écran** (`yarn screenshots`, script dans `scripts/screenshots/`) : elles sont reprises depuis l'app compilée, face à un faux service qui affiche des conversations de démonstration (aucun compte, aucune donnée personnelle, dossier de données temporaire). Le script écrit `grid`, `grid-dark`, `grid-drag` et `quota`, en anglais et en français (préfixe `fr-`), dans `docs/images/`, au double de la densité de pixels (2560 × 1600 px) quel que soit l'écran. Un fichier n'est remplacé que par une image qui en diffère vraiment (deux exécutions ne donnent jamais exactement les mêmes pixels), comme pour les animations. Le workflow `captures.yml` lance la plus petite scène de chaque script sur les PR qui peuvent les casser, pour qu'un script cassé soit vu sans attendre une release. Options : `--lang fr`, `--only grid,quota`, `--scale 1` et `--out <dossier>`. À lancer sur une machine avec un écran (`xvfb-run -a -s "-screen 0 2800x1800x24" yarn screenshots` sous Linux). Les images sont identiques d'une exécution à l'autre (l'heure du bandeau de quota est fixe). Sous Linux, pour obtenir le rendu des images du dépôt, installez la police Inter (`apt install fonts-inter`) et copiez `scripts/screenshots/fonts.conf` dans `~/.config/fontconfig/fonts.conf`. Inutile de le lancer pour une release : le workflow Release reprend les captures sur un runner Linux à chaque ouverture ou mise à jour de la PR « Version packages », lance `yarn site:images` si l'une d'elles a changé, et les pousse sur cette PR dans un commit `chore: update the screenshots` (rien n'est poussé si elles n'ont pas changé). Relisez les images dans cette PR avant de la fusionner, et attendez la fin du job Screenshots du workflow Release : si la PR est fusionnée avant, la branche n’existe plus : le job reprend alors les images depuis `main` et ouvre une PR à part (`chore/update-screenshots`) avec elles. Fusionnez-la aussi, sinon les images ne sont reprises qu’avec la version suivante. Ce job a son propre verrou : il ne retient donc pas les releases qui suivent. Les commits poussés avec le jeton du workflow ne déclenchent pas les vérifications de la CI ; poussez un commit vide sur la branche si vous en avez besoin. Les pages des services sont des vues posées sur la fenêtre : le script capture chacune d'elles et la superpose à la page de l'interface avant de prendre l'image ; le cadre natif de la fenêtre n'apparaît pas.

**Animations** (`yarn animations`, script dans `scripts/screenshots/animations.mjs`) : elles utilisent le même faux service que les captures. Le script écrit `grid-loop` et `grid-loop-dark` (un WebP dans `docs/images/` pour le README, un MP4 et son image d'attente dans `site/assets/` pour le site) et `tour` (site seulement), en anglais et en français. Il demande `ffmpeg`, `img2webp` et `cwebp` (`brew install ffmpeg webp`, ou `apt install ffmpeg webp`). Options : `--lang fr`, `--only tour`, `--force`. Ce n'est pas un enregistrement d'écran : le script prend une image par étape et dessine le pointeur et les touches enfoncées par-dessus, les transitions de l'app n'apparaissent donc pas. Les raccourcis sont écrits des deux façons, `⌘` pour macOS et `Ctrl` pour Windows et Linux, quel que soit le système qui enregistre. L'horloge de l'app est figée, et les fichiers du dépôt ne sont remplacés que si la nouvelle vidéo a un aspect différent : deux passes diffèrent de quelques nuances, ce qui donnerait sinon de nouveaux binaires à chaque release. Le job Screenshots du workflow Release les enregistre après les captures ; en cas d'échec, les animations précédentes sont gardées et le job affiche un avertissement.

**Runners macOS saturés** : les runners macOS de GitHub sont parfois tous occupés. Au bout d’environ 15 minutes, un job est annulé avec le message « The job was not acquired by Runner » ; le code n’y est pour rien. Le workflow `retry-unacquired.yml` relance ces jobs (3 tentatives au plus) quand c’est la seule chose qui a échoué. Un run de CI est relancé aussitôt ; une release attend 30 minutes avant sa 2e tentative et 60 avant la 3e. Quand une release n’a plus de tentative, le workflow ouvre une issue avec le tag à relancer à la main (une par tag). Il laisse de côté un run avec un test en échec, un run arrêté à la main ou par un push plus récent, et un run de CI dont le commit n’est plus le plus récent de sa branche. Pour voir ce qu’il ferait pour un run, lancez le workflow à la main (Actions > Retry unacquired jobs) avec un identifiant de run et la case « dry run » cochée.

**Site vitrine** (`site/`, publié sur GitHub Pages) : `site/index.html` est le gabarit, en anglais, et `site/i18n.js` contient les textes dans les deux langues. `yarn site:build` (ou `yarn site:dev` pour aussi le servir) écrit `_site/` avec une page statique complète par langue, `/` et `/fr/`, chacune avec son titre, sa description, son canonique et ses liens `hreflang`, son image de partage et ses données structurées, plus `sitemap.xml` ; le workflow GitHub Pages lance le même build. La page ne charge ni police ni dépendance : `main.js` ajoute seulement la détection du système, les chiffres GitHub (version, étoiles), le carrousel et le thème. Après avoir repris les captures, lancer `yarn site:images` (copies WebP dans `site/assets/`, taille réelle et 1280 px, demande ImageMagick) et, si la capture de la grille ou le hero a changé, `yarn site:og` (les cartes de partage 1200 × 630 ; demande `npx playwright install chromium` une fois). Le workflow Release lance les deux quand il reprend les captures, les cartes de partage seulement si la capture de la grille a changé : lancer `yarn site:og` à la main quand seul le texte du hero a changé.

```
src/main/index.ts                  processus principal : fenêtre, une vue par compte, mise en page, menu
src/main/providers.ts              services pris en charge (URL, identifiant de navigateur, domaines de connexion)
src/main/permissions.ts            permissions accordées aux pages des services
src/main/state.ts                  lecture / validation / écriture de state.json
src/main/context-menu*.ts          menu du clic droit (modèle pur + branchement)
src/main/account-notifications.ts  titre et pastille de couleur des notifications d'un compte
src/main/app-icon.ts               quelle icône l'app affiche, build réelle ou dev (pur)
src/main/quota.ts                  état de limite par compte, minuteurs de réinitialisation
src/main/diagnostics-log.ts        journal de 7 jours des décisions sur les fenêtres d'utilisation, messages programmés, reprises et réveils, affiché, copié et exporté dans les paramètres (pur, testé)
src/main/landmark-alert.ts         les comptes qui ont perdu leur champ de message, et le diagnostic à copier (pur, testé)
src/main/landmark-check.ts         vérification passive que le champ de message de Claude est toujours trouvé, pour le journal de diagnostic (pur, testé)
src/main/estimate-accuracy.ts      qualité d'une estimation de fenêtre d'utilisation, pour le journal de diagnostic
src/main/auto-message.ts           envoie un message tout seul quand une fenêtre d'utilisation se termine (message programmé, reprise, ou salutation)
src/main/auto-send.ts              envoie un message depuis la page propre d'un service, dans une fenêtre cachée
src/main/hidden-window.ts          la fenêtre d'où un message est envoyé, jamais affichée
src/main/sent-message.ts           dit quand un message a été envoyé depuis une page de service
src/main/wake.ts                   réveille le Mac du sommeil quand une fenêtre d'utilisation se termine (macOS, expérimental)
src/main/wake-run.ts               exécute les commandes de wake.ts, pour de vrai ou contre un faux Mac (tests)
src/main/switcher-view.ts          le panneau du sélecteur de comptes, côté Electron
src/main/switcher-session.ts       un usage du sélecteur : raccourci maintenu, Tab, relâchement
src/main/shortcut-hint.ts          détecte que la touche de raccourci est maintenue (pur)
src/main/unread.ts                 quels comptes ont une notification pas encore vue (pur)
src/main/last-url.ts               retient la conversation où en était chaque compte (pur)
src/main/provider-icons.ts         la petite icône de chaque service (favicon), gardée en data URL
src/main/key-input.ts              un événement clavier tel que le processus principal le lit (pur)
src/main/menu-guard.ts             retient les raccourcis du menu de l'app pendant que le sélecteur tient les touches
src/main/limit-answer.ts           ce qu'un service répond quand une limite d'utilisation refuse un message
src/main/limit-reader.ts           lit cette réponse refusée via le débogueur de la page
src/main/updater.ts                cherche une mise à jour sur GitHub Releases (app empaquetée seulement ; AppImage et Windows)
src/main/dom-capture.ts            outil de dev : capture le DOM de la conversation ouverte
src/main/search-capture.ts         outil de dev : capture le DOM du panneau de recherche
src/main/send-capture.ts           outil de dev : liste les requêtes POST et lesquelles sont un message envoyé
src/main/session-recorder.ts       outil de dev : enregistre une chronologie des requêtes et changements du DOM d'une page de service
src/main/response-probe.ts         lit la forme des réponses JSON / flux d'événements / protobuf, pour l'enregistreur de session
src/main/json-shape.ts             forme d'une réponse JSON, pour l'enregistreur de session
src/main/proto-shape.ts            forme d'une réponse protobuf, pour l'enregistreur de session
src/main/notification-test.ts      outil de dev : « Tester les notifications »
src/main/web-push.ts               les abonnements push que l'app fait pour les pages de service, et ce que dit un push
src/main/autopush.ts               connexion au service push de Mozilla (WebSocket, sans Electron)
src/main/web-push-crypto.ts        clés et déchiffrement des messages Web Push (aes128gcm et aesgcm)
src/preload/index.ts               pont minimal vers l'interface (contextBridge)
src/preload/service.ts             preload des pages de service : n'expose rien ; habille les notifications, lit le bandeau de limite, garde le panneau latéral fermé
src/shared/grid.ts                 arbre de la grille : dépôts, redimensionnement, géométrie (pur, testé)
src/shared/layouts.ts              bibliothèque des dispositions de grille enregistrées (pur, testé)
src/shared/quota.ts                lecture du bandeau de limite, calculs du sablier (pur, testé)
src/shared/metrics.ts              mémoire / CPU par compte à partir de la liste des processus (pur, testé)
src/shared/types.ts                types partagés entre les trois
src/shared/i18n.ts                 textes de l'interface en anglais et en français
src/shared/shortcuts.ts            raccourcis « aller au compte n » (pur)
src/shared/sidebar.ts              bornes de largeur de la barre latérale et persistance (pur)
src/shared/switcher.ts             l'ordre dans lequel le sélecteur parcourt les comptes
src/shared/account-order.ts        réordonner les comptes de la barre latérale (pur, testé)
src/shared/provider-view.ts        filtrer et grouper la liste des comptes de la barre latérale (pur)
src/shared/relaunch-status.ts      ce que les paramètres disent de la salutation automatique d'un compte
src/shared/resume.ts               ce que fait un compte quand la limite d'usage coupe une réponse : rien, demander, ou automatique (pur, testé)
src/shared/contrast.ts             calculs de contraste WCAG pour les couleurs de compte (pur)
src/shared/focus-ring.ts           la gouttière et l'encre des deux thèmes, alignées sur styles.css
src/shared/id.ts                   règles des identifiants de compte (utilisés dans des noms de fichiers et des messages)
src/renderer/                      interface Preact + Tailwind (barre latérale, en-têtes de cases, grille)
resources/                         icône de l'app (source SVG, PNG, ICO, ICNS) et sa variante dev (icon-dev.*, icon-mac-dev.png)
e2e/                               tests Playwright
Casks/cenacle.rb                   cask Homebrew (ce dépôt est son propre tap)
scripts/ci/                        relance les jobs de CI sans runner attribué par GitHub, avec ses tests
scripts/dev/                       signe l'Electron.app de dev après l'installation pour que les notifications s'affichent, avec ses tests
scripts/git/                       supprime les branches fusionnées, avec ses tests
scripts/homebrew/                  met à jour le cask après une release, avec ses tests
scripts/signing/                   signe les releases macOS avec le certificat auto-signé, avec ses tests
scripts/screenshots/               reprend les captures, enregistre les animations
scripts/site/                      construit le site (pages EN/FR), ses images et ses cartes de partage
.github/                           workflows CI, release et cask, Dependabot
docs/                              la documentation (anglais ; français dans docs/fr/)
```

## Ajouter une langue

Pour ajouter une langue à l'interface de l'app, ajoute son code à `LOCALES`, son propre nom à `LOCALE_LABELS`, et un jeu complet de messages dans `src/shared/i18n.ts` (TypeScript refuse un jeu incomplet), puis une ligne de test dans `e2e/i18n.spec.ts`. C'est tout ce dont l'app elle-même a besoin. Pour aussi l'offrir sur le site, ajoute un jeu complet de messages à l'objet `messages` de `site/i18n.js` et son code à `LANGS` dans `scripts/site/build.mjs`. Pour aussi offrir la documentation dans cette langue, ajoute un dossier `docs/<code>/` reprenant chaque page de `docs/*.md`, et un `README.<code>.md` à la racine reprenant `README.md`. Pour essayer une langue sans changer celle du système, lance l'app non empaquetée avec `CENACLE_LANG=fr yarn dev` (voir [Variables d'environnement](#variables-denvironnement)).

## Automatisation (Playwright / Puppeteer), désactivée par défaut

```bash
CENACLE_DEBUG_PORT=9222 yarn dev
```

Cela ouvre le protocole de débogage Chrome sur `127.0.0.1:9222` uniquement (voir [Variables d'environnement](#variables-denvironnement)). Exemple :

```js
const { chromium } = require('playwright-core');

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
for (const context of browser.contexts()) {
  for (const page of context.pages()) console.log(page.url());
}
```

Attention : tout processus local qui atteint ce port contrôle toutes les sessions connectées. Ne laisse pas la variable définie en permanence. Vérifie aussi les conditions d'utilisation des services avant d'automatiser quoi que ce soit.

## Variables d'environnement

Chaque variable lue par l'app depuis `process.env`, son effet, et si elle agit encore une fois l'app empaquetée (`app.isPackaged`) :

| Variable                        | Effet                                                                                                                                      | Où elle agit                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `CENACLE_LANG`                  | Démarre l'app dans cette langue sans changer la langue du système, par ex. `CENACLE_LANG=fr yarn dev`                                      | Dev uniquement                                                                                                                             |
| `CENACLE_DEBUG_PORT`            | Ouvre le protocole Chrome DevTools sur `127.0.0.1` à ce port, pour l'automatisation Playwright/Puppeteer                                   | Dev et versions empaquetées                                                                                                                |
| `CENACLE_DISABLE_UPDATES`       | Désactive la vérification de mise à jour sur GitHub Releases                                                                               | Versions empaquetées uniquement — la vérification elle-même ne tourne jamais depuis les sources, donc la variable n'a rien à désactiver là |
| `MULTI_TEST_URL`                | Fait pointer chaque service vers cette adresse au lieu de la vraie, pour tester contre un serveur local                                    | Dev uniquement                                                                                                                             |
| `CENACLE_ICONS_DIR`             | Lit les icônes des services depuis ce dossier au lieu de `resources/provider-icons` intégré, pour les tests                                | Dev uniquement                                                                                                                             |
| `CENACLE_TEST_WAKE_LOG`         | Remplace la vérification du réveil du Mac par une ligne ajoutée à ce fichier journal, pour les tests                                       | Dev uniquement                                                                                                                             |
| `CENACLE_ANIMATIONS`            | Force les animations CSS activées (`1`) ou désactivées (`0`) ; les machines de CI la définissent pour désactiver les animations            | Dev et versions empaquetées                                                                                                                |
| `CENACLE_TEST_SWITCHER_IDLE_MS` | Modifie le délai d'inactivité du panneau du sélecteur de comptes, pour qu'un test n'attende pas plusieurs minutes que sa page se stabilise | Dev et versions empaquetées                                                                                                                |

`CENACLE_DEBUG_PORT`, `CENACLE_ANIMATIONS` et `CENACLE_TEST_SWITCHER_IDLE_MS` ne sont pas protégées par `app.isPackaged` : elles agissent donc aussi dans une version installée, même si seule la première est prévue pour ça. Les autres ne sont lues que si `!app.isPackaged` et sont ignorées une fois l'app empaquetée.
