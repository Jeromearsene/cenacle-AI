# Installation

[English](../install.md) · **Français**

← [Retour au README](../../README.fr.md)

## Plateformes

| Plateforme | État                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| macOS      | plateforme principale, utilisée et testée au quotidien par l'auteur                                     |
| Linux      | prise en charge ; les tests de bout en bout tournent sous Linux en CI                                   |
| Windows    | prise en charge ; les tests de bout en bout tournent sous Windows en CI, mais l'auteur ne l'utilise pas |

Les installateurs (`.dmg` macOS, `.exe` Windows, AppImage et `.deb` Linux) sont joints à chaque [release](https://github.com/Jeromearsene/cenacle-AI/releases) ; sur un Mac tu peux aussi [l'installer avec Homebrew](#homebrew-macos), et tu peux [lancer l'app depuis les sources](development.md#lancer-depuis-les-sources). Les installateurs ne sont **pas encore signés** : macOS bloque le premier lancement d'un `.dmg` téléchargé (voir « Premier lancement sur macOS » ci-dessous), Windows affiche un avertissement SmartScreen, et macOS ne peut pas se mettre à jour tant que l'app n'est pas signée. Les remarques propres à une plateforme sont signalées « macOS », « Windows » ou « Linux ».

## Homebrew (macOS)

[Homebrew](https://brew.sh) installe l'app à partir du même `.dmg` que la page des releases, choisit Apple Silicon ou Intel à ta place, et la met à jour. Ce dépôt est son propre _tap_ : tu donnes une fois son adresse à Homebrew.

```bash
brew tap Jeromearsene/cenacle https://github.com/Jeromearsene/cenacle-AI
brew install --cask jeromearsene/cenacle/cenacle
```

- **Utilise le nom complet** (`jeromearsene/cenacle/cenacle`) : les versions récentes de Homebrew ne chargent un cask d'un tap tiers que si tu l'installes par son nom complet (c'est la « confiance dans les taps » de Homebrew ; `brew doctor` l'explique).
- **Aucun avertissement au premier lancement** : l'app est signée « ad hoc », pas avec un Developer ID Apple, donc macOS bloquerait une copie téléchargée. Le cask retire l'attribut de quarantaine après l'installation, c'est pourquoi tu peux passer « Premier lancement sur macOS » ci-dessous.
- **Mises à jour** : macOS ne peut pas encore mettre l'app à jour tout seul, lance donc `brew update && brew upgrade --cask cenacle`. Une nouvelle version arrive dans Homebrew un peu après la release : une pull request ouverte par le workflow de release met le cask à jour, et elle est fusionnée à la main.
- **Désinstallation** : `brew uninstall --cask cenacle` retire l'app et garde tes comptes et réglages. Ajoute `--zap` pour les supprimer aussi (le dossier `Cénacle` dans `~/Library/Application Support`, voir [Confidentialité](privacy.md)).
- Nécessite macOS 13 (Ventura) ou plus récent.

Homebrew ne concerne que macOS pour l'instant ; sous Linux et Windows, utilise les installateurs ci-dessus.

## Premier lancement sur macOS

Si tu as installé le `.dmg` à la main (l'app n'est pas encore signée ni notarisée) :

1. Ouvre le `.dmg`, glisse Cénacle dans Applications et lance-le. macOS refuse de l'ouvrir.
2. Ouvre Réglages Système → Confidentialité et sécurité, descends jusqu'au message concernant Cénacle, clique sur « Ouvrir quand même » et confirme. Sous macOS 15 (Sequoia) et plus récent, le raccourci clic droit → Ouvrir ne fonctionne plus.
3. Si macOS indique que l'app est « endommagée », retire l'attribut de quarantaine puis relance-la : `xattr -dr com.apple.quarantine /Applications/Cenacle.app`.

Tant que l'app n'est pas signée, macOS ne peut pas la mettre à jour : télécharge chaque nouvelle version depuis la page des releases, ou installe-la avec [Homebrew](#homebrew-macos) et lance `brew upgrade --cask cenacle`.

## Windows

L'installateur n'est pas encore signé, donc Windows peut afficher un avertissement SmartScreen à son lancement : clique sur « Informations complémentaires », puis « Exécuter quand même ». Les mises à jour s'installent ensuite seules (voir [Mises à jour](#mises-à-jour) ci-dessous). L'app est construite sur Electron, dont la prise en charge des plateformes couvre Windows 10 et plus récent.

## Linux

- **AppImage** : rends-le exécutable, puis lance-le — `chmod +x <fichier>.AppImage && ./<fichier>.AppImage`. S'il refuse de démarrer avec une erreur « SUID sandbox helper » (fréquent sur Ubuntu récent), ajoute `--no-sandbox` à cette commande (voir [development.md](development.md#outils-tests-et-versions) pour pourquoi ; c'est la même solution utilisée là-bas pour `yarn dev`). S'il signale l'absence de FUSE, installe-le — `libfuse2`, par exemple — si ta distribution ne l'inclut pas.
- **`.deb`** : installe-le avec l'outil de paquets de ton système, par exemple `sudo apt install ./<fichier>.deb`. Contrairement à l'AppImage, le `.deb` ne se met pas à jour tout seul : télécharge chaque nouvelle version depuis la page des releases.

Electron ne fixe pas de version minimale pour Linux : il prend en charge les distributions qui reçoivent encore des mises à jour, à la fois de leur éditeur et de Chromium, ce qui avance avec le temps plutôt qu'un numéro de version figé ici.

## Réinitialiser ou désinstaller (Windows et Linux)

Il n'y a pas d'équivalent au `--zap` de Homebrew ici : désinstalle l'app de la façon habituelle pour ton système (Windows : « Applications » dans les Réglages ; Linux : la commande de suppression de ton gestionnaire de paquets pour le `.deb`, ou supprime simplement le fichier AppImage), puis supprime toi-même le dossier de données de l'app pour une réinitialisation complète — voir [Confidentialité](privacy.md#où-sont-les-données) pour son chemin exact sur chaque plateforme.

## Mises à jour

Une app installée (et non lancée depuis les sources) cherche une nouvelle version sur GitHub Releases au démarrage et la télécharge en arrière-plan ; la mise à jour s'applique à la prochaine fermeture de l'app. Sous Linux, cela fonctionne pour l'AppImage, pas pour le `.deb`. Pour désactiver la vérification, définis la variable d'environnement `CENACLE_DISABLE_UPDATES` avec n'importe quelle valeur non vide avant de lancer l'app.
