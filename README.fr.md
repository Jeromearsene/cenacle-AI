<p align="center"><img src="resources/icon.png" alt="Icône de Cénacle" width="128"></p>

<h1 align="center">Cénacle</h1>

<p align="center">
  <strong>Tous tes assistants IA, côte à côte, dans une seule fenêtre.</strong><br>
  Plusieurs comptes Claude, ChatGPT, Gemini et Perplexity, chacun dans sa session isolée.
</p>

<p align="center"><a href="README.md">English</a> · <strong>Français</strong> · <a href="https://jeromearsene.github.io/cenacle-AI/">Site</a></p>

<p align="center">
  <a href="https://github.com/Jeromearsene/cenacle-AI/releases/latest"><img src="https://img.shields.io/github/v/release/Jeromearsene/cenacle-AI?label=version" alt="Dernière version"></a>
  <a href="https://github.com/Jeromearsene/cenacle-AI/releases"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fjeromearsene.github.io%2Fcenacle-AI%2Fbadges%2Fdownloads-total.json&label=t%C3%A9l%C3%A9chargements" alt="Téléchargements"></a>
  <a href="https://github.com/Jeromearsene/cenacle-AI/actions/workflows/ci.yml"><img src="https://github.com/Jeromearsene/cenacle-AI/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/plateformes-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey" alt="Plateformes : macOS, Windows, Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-CC%20BY--NC--SA%204.0-lightgrey" alt="Licence : CC BY-NC-SA 4.0"></a>
</p>

Un forfait gratuit ici, un compte pro là, un compte perso à côté. Cénacle les réunit dans une seule fenêtre : passe de l'un à l'autre avec un raccourci, ou place-les côte à côte pour comparer les réponses de plusieurs assistants à la même question. Rien ne se mélange : chaque compte garde sa propre session.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/fr-grid-loop-dark.webp">
    <img src="docs/images/fr-grid-loop.webp" alt="Cénacle : trois comptes côte à côte en mode grille, puis une cellule glissée sous une autre (conversations de démonstration)" width="860">
  </picture>
</p>

<p align="center">
  <a href="https://jeromearsene.github.io/cenacle-AI/fr/#tour">▶ Voir la visite en une minute</a>
</p>

## ✨ Fonctionnalités

- **Plusieurs comptes, une fenêtre** : Claude, ChatGPT, Gemini et Perplexity, y compris plusieurs comptes du même service.
- **Sessions isolées** : chaque compte a ses propres cookies et son propre stockage. Tu te connectes une fois, c'est retenu.
- **Une grille que tu organises** : glisse-dépose les comptes pour former des rangées et des colonnes, échange-les, redimensionne-les. L'organisation est conservée d'un lancement à l'autre, et tu peux en enregistrer plusieurs sous un nom, chacune avec son raccourci et à un clic dans la barre latérale ([en savoir plus](docs/fr/grid.md#dispositions-enregistrées)).
- **Les limites d'utilisation d'un coup d'œil** : quand Claude annonce que tu approches de ta limite, le compte affiche une pastille, l'heure de retour et un sablier, et tu es notifié quand il est de nouveau utilisable.
- **Les notifications de Claude, sur le bon compte** : quand une réponse est terminée dans un compte que tu ne regardes pas, tu reçois la notification que Claude afficherait dans un navigateur (titre de la conversation, début de la réponse) avec le nom et la couleur du compte ; un clic t'y amène ([en savoir plus](docs/fr/usage.md#les-bases)).
- **Rapide à piloter** : ⌘1…⌘9 pour aller à un compte, Ctrl+Tab pour les parcourir (maintiens-le pour voir les comptes). Les comptes masqués continuent de tourner : une longue réponse n'est pas interrompue.
- **Recherche globale** : retrouve une conversation dans tous les comptes à la fois, en tapant (⌘⇧F / Ctrl+Maj+F) ([en savoir plus](docs/fr/usage.md#recherche-globale)).
- **Épingler une conversation** : garde une discussion précise d'un compte à portée de main dans la barre latérale, et dispose-la dans la grille comme un compte ([en savoir plus](docs/fr/usage.md#conversations-épinglées)).
- **Aucune télémétrie, aucune collecte des conversations** : Cénacle n'a pas de serveur applicatif et ne nous envoie aucune statistique, donnée d'usage ou contenu de conversation. Les messages vont directement au service choisi ; en local, l'app observe seulement la courte bannière de limite de Claude (pour afficher l'heure de réinitialisation), le début d'une réponse, l'ouverture du panneau latéral (pour le garder fermé si vous l'avez fermé) et, pendant une recherche, ce que les résultats de recherche de chaque service affichent déjà.
- **Multiplateforme, en français et en anglais** : macOS, Windows et Linux, avec un thème clair, sombre ou système ([⚙ Paramètres](docs/fr/usage.md#langue-et-thème)).
- **Salutation automatique** : fais démarrer la prochaine fenêtre d'utilisation d'un compte Claude tout seul, dès que le quota se réinitialise, sans attendre ton prochain message ([en savoir plus](docs/fr/usage.md#salutation-automatique)).
- **Messages programmés** : écris un message maintenant et fais-le envoyer une seule fois, à la fin de la fenêtre d'utilisation ([en savoir plus](docs/fr/usage.md#message-programmé)).
- **Reprise après une interruption** : quand la limite d'utilisation coupe une réponse, Cénacle propose de continuer dans cette même discussion dès que le quota revient ([en savoir plus](docs/fr/usage.md#reprise-après-une-interruption)).
- **Réveil du Mac** : fais réveiller un Mac en veille par Cénacle juste avant qu'un message programmé, une reprise ou une salutation soit dû ([en savoir plus](docs/fr/usage.md#réveil-du-mac-macos)).
- **Trois modes de barre latérale** : complète, icônes seules, ou masquée entièrement, à un raccourci près ([en savoir plus](docs/fr/usage.md#les-bases)).
- **Réordonner, filtrer et grouper les comptes** : glisse les comptes dans l'ordre que tu veux, ou filtre-les et groupe-les par service dès que tu en utilises plusieurs ([en savoir plus](docs/fr/usage.md#les-bases)).
- **Sélecteur de comptes** : maintiens le raccourci de changement de compte pour voir tous les comptes et en choisir un, avec une marque sur les limites d'utilisation et les notifications non lues ([en savoir plus](docs/fr/usage.md#raccourcis)).
- **Utilisation des ressources par compte** : vois la mémoire et le CPU pris par chaque compte, et ce qui est partagé entre eux ([en savoir plus](docs/fr/usage.md#les-bases)).
- **Panneau latéral (Claude)** : reste fermé après un redémarrage ou un rechargement si tu l'avais fermé ([en savoir plus](docs/fr/usage.md#les-bases)).

## ⬇️ Télécharger

Récupère le dernier installateur sur la [page des versions](https://github.com/Jeromearsene/cenacle-AI/releases/latest) :

| Système | Fichier                         | Téléchargements                                                                                                                                                                     |
| ------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS   | `.dmg` (Apple Silicon et Intel) | ![Téléchargements macOS](https://img.shields.io/endpoint?url=https%3A%2F%2Fjeromearsene.github.io%2Fcenacle-AI%2Fbadges%2Fdownloads-macos.json&label=t%C3%A9l%C3%A9chargements)     |
| Windows | installateur `.exe`             | ![Téléchargements Windows](https://img.shields.io/endpoint?url=https%3A%2F%2Fjeromearsene.github.io%2Fcenacle-AI%2Fbadges%2Fdownloads-windows.json&label=t%C3%A9l%C3%A9chargements) |
| Linux   | AppImage ou `.deb`              | ![Téléchargements Linux](https://img.shields.io/endpoint?url=https%3A%2F%2Fjeromearsene.github.io%2Fcenacle-AI%2Fbadges%2Fdownloads-linux.json&label=t%C3%A9l%C3%A9chargements)     |

Sur un Mac, tu peux aussi l'installer avec [Homebrew](https://brew.sh) :

```bash
brew tap Jeromearsene/cenacle https://github.com/Jeromearsene/cenacle-AI
brew install --cask jeromearsene/cenacle/cenacle
```

L'app n'est **pas encore signée** : macOS et Windows t'avertissent au premier lancement, voici [comment l'ouvrir](docs/fr/install.md#plateformes) (installée avec Homebrew, macOS ne t'avertit pas). Elle se met à jour toute seule sous Windows et sous Linux (AppImage uniquement) ; sous macOS, tant qu'elle n'est pas signée, lance `brew upgrade --cask cenacle` ou télécharge chaque nouvelle version. Tu préfères la construire toi-même ? Voir [Développement](docs/fr/development.md#lancer-depuis-les-sources).

## Services pris en charge

**Claude**, **ChatGPT**, **Gemini** et **Perplexity** aujourd'hui. Un autre service tient en une seule entrée dans le code ([comment en ajouter un](docs/fr/services.md#ajouter-un-service)) : Grok, un chat auto-hébergé…

## 📚 Documentation

- [Installation](docs/fr/install.md) : plateformes, Homebrew (macOS), premier lancement sous macOS, mises à jour.
- [Utiliser Cénacle](docs/fr/usage.md) : comptes, raccourcis, notifications, limites d'utilisation, langue.
- [La grille](docs/fr/grid.md) : organiser, redimensionner et retirer des cases.
- [Services](docs/fr/services.md) : ce qui est pris en charge, ajouter un service, Gemini et la connexion Google, limites connues.
- [Vie privée, permissions et connexion](docs/fr/privacy.md) : isolation, permissions, mots de passe et clés d'accès, où sont tes données.
- [Développement](docs/fr/development.md) : construire depuis les sources, tests, versions, organisation du projet.
- [Contribuer](CONTRIBUTING.md) · [Politique de sécurité](SECURITY.md) · [Journal des changements](CHANGELOG.md)

## Feuille de route

- Mémoire partagée entre les comptes via un serveur MCP commun.
- Limites d'utilisation pour ChatGPT, Gemini et Perplexity (Claude seulement pour l'instant).
- Icône dans la barre de menus.
- Signature et notarisation du code (nécessaires aux mises à jour macOS, à Touch ID et aux clés d'accès).
- D'autres services.

## ☕ Soutenir le projet

Si Cénacle te sert, tu peux soutenir son développement :

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/jeromearsene)
[![GitHub Sponsors](https://img.shields.io/badge/GitHub%20Sponsors-ea4aaa?style=for-the-badge&logo=github-sponsors&logoColor=white)](https://github.com/sponsors/jeromearsene)

## ⭐ Historique des étoiles

[![Star History Chart](https://api.star-history.com/svg?repos=jeromearsene/cenacle-AI&type=Date)](https://star-history.com/#jeromearsene/cenacle-AI&Date)

## Projet non officiel

Cénacle n'est affilié ni à Anthropic, ni à OpenAI, ni à Google. Les noms Claude, ChatGPT, Gemini et ceux de tout autre service appartiennent à leurs propriétaires respectifs. L'application n'utilise aucune API : elle affiche les sites publics, comme un navigateur. Lis les conditions d'utilisation de chaque service avant de t'en servir.

## Licence

[CC BY-NC-SA 4.0](LICENSE) (Creative Commons Attribution - Pas d'Utilisation Commerciale - Partage dans les Mêmes Conditions 4.0).

- **Attribution** : conserve le fichier [NOTICE](NOTICE) et cite le projet d'origine ([Cénacle](https://github.com/Jeromearsene/cenacle-AI)) et son auteur dans toute copie, fork ou dérivé.
- **Pas d'utilisation commerciale** : tout usage commercial exige un accord séparé et une juste rémunération. Pour demander une licence commerciale, ouvre une issue.
- **Partage dans les mêmes conditions** : si tu modifies le projet et distribues le résultat, tu dois publier tes modifications sous la même licence. Les pull requests sur ce dépôt sont bienvenues mais pas obligatoires.

À cause de la clause « pas d'utilisation commerciale », c'est une licence _à code source disponible_, pas une licence « open source » au sens de l'[OSI](https://opensource.org/osd). Pour proposer un changement, lis [CONTRIBUTING.md](CONTRIBUTING.md) (en anglais). En contribuant, tu acceptes que ta contribution soit publiée sous la même licence et que l'auteur puisse aussi la proposer sous une licence commerciale séparée.
