# Vie privée, permissions et connexion

[English](../privacy.md) · **Français**

← [Retour au README](../../README.fr.md)

## Isolation

Chaque compte vit dans sa propre partition de navigateur : cookies, stockage local, cache et service workers ne sont jamais partagés, pas même entre deux comptes du même service. Supprimer un compte efface sa partition. L'application n'utilise ni API ni clé, et n'a pas de serveur à elle : les pages que tu vois sont les sites des services eux-mêmes, et tes sessions restent sur ton ordinateur.

## Aucune télémétrie ni collecte des conversations

Cénacle n'a ni serveur applicatif ni système de compte à lui. L'application distribuée n'envoie à l'auteur du projet ni statistiques, ni télémétrie d'utilisation, ni identifiants de compte, ni contenu de conversation. Le site vitrine n'intègre aucun script de mesure d'audience ou de publicité.

Les messages sont envoyés directement, depuis le navigateur intégré, au site du service que tu utilises. Ce service les reçoit et les traite selon ses propres conditions et sa politique de confidentialité. Cénacle n'envoie pas tes conversations à son auteur ni à un serveur Cénacle, et ne contrôle pas ce qu'un fournisseur fait des informations que tu lui transmets.

Quelques observations locales permettent le fonctionnement de certaines fonctions :

- Pour afficher les limites d'utilisation de Claude, Cénacle lit le court texte de la bannière de limite affichée par Claude. Il détecte aussi le fait qu'une réponse de l'assistant commence à être diffusée. Ces observations restent sur l'appareil ; le texte de la réponse n'est pas lu pour cette fonction.
- Dans les versions de développement uniquement, des outils de diagnostic du menu **Présentation → Développement** peuvent être lancés manuellement. « Capturer le DOM de la conversation » enregistre une copie nettoyée et raccourcie de la page visible dans un fichier local et le presse-papiers ; « Capturer le DOM de recherche » enregistre localement le panneau de résultats visible et le copie dans le presse-papiers ; « Capturer les requêtes d'envoi » ne conserve que la méthode, un chemin dont les identifiants sont masqués, le statut et le type de contenu de la réponse, jamais le corps des requêtes ni les paramètres d'URL. Ces outils ne sont pas présents dans l'application distribuée. Vérifie une capture avant de la partager.

## Connexions externes à Cénacle

- L'application de bureau consulte les versions GitHub pour rechercher les mises à jour et les télécharge depuis GitHub. Le site vitrine interroge l'API GitHub pour connaître la dernière version et choisir le bon installateur. GitHub reçoit donc ces requêtes de mise à jour et de téléchargement ; ce ne sont pas des données d'analyse envoyées à Cénacle.
- Le site conserve tes choix de langue et de thème dans le stockage local de ton navigateur.
- L'application charge directement les sites des fournisseurs. Si l'icône d'un fournisseur n'est pas intégrée à l'application, elle peut aussi la récupérer depuis le site de ce fournisseur.

## Permissions

Les pages des services sont des sites web : l'app ne leur accorde que ce qu'un chat demande, c'est-à-dire les notifications, le copier-coller, le plein écran et le **micro** (mode vocal). La caméra, le partage d'écran, la localisation et toutes les autres permissions sont refusés. Seule la page elle-même, pas un cadre tiers qu'elle intègre, peut utiliser les notifications ou le micro. La règle est dans `src/main/permissions.ts`.

## Messages envoyés par l'application

Cénacle n'écrit jamais de lui-même dans un service, sauf pour ce que tu demandes : le **bonjour automatique** que tu coches pour un compte (Paramètres), et un **message que tu programmes** toi-même, conservé dans `state.json` jusqu'à son envoi. Pour le bonjour : quand sa fenêtre d'utilisation se termine, il tape un seul mot dans une page cachée qui utilise la session de ce compte, dans la conversation qu'il avait utilisée la fois d'avant. Rien n'est lu dans la conversation : seulement si la zone de message a été trouvée, si le texte y est entré et si une réponse a démarré. Un message programmé part de la même façon, dans la discussion pour laquelle tu l'as écrit. Par défaut rien n'est jamais envoyé : les deux sont désactivés tant que tu ne le demandes pas.

## Réveil du Mac

Le réglage optionnel **Réveil du Mac** (désactivé par défaut, macOS uniquement) demande ton mot de passe administrateur une fois et écrit une règle sudo dans `/etc/sudoers.d/cenacle-wake`. Cette règle permet seulement à ton utilisateur de planifier ou d'annuler un réveil nommé « Cenacle » avec `pmset` : elle ne permet de rien lancer d'autre en administrateur. Cénacle ne conserve jamais ton mot de passe (macOS gère la demande). **Retirer l'autorisation** supprime le fichier.

## Mots de passe et clés d'accès

Ce qui **ne fonctionne pas** aujourd'hui, et pourquoi :

- **Le remplissage automatique des mots de passe du système (macOS : app Mots de passe d'Apple / trousseau iCloud)** n'est pas proposé dans les apps Electron. Electron a une demande de fonctionnalité ouverte pour les fournisseurs de mots de passe macOS sur les champs HTML ([electron/electron#54142](https://github.com/electron/electron/issues/54142)). Pour les moteurs de navigateur tiers, l'intégration d'iCloud Passwords exige en plus un droit restreint (`com.apple.developer.browser`) qu'Apple accorde sur demande, comme l'a documenté un autre navigateur basé sur Chromium ([ego-lite#362](https://github.com/citrolabs/ego-lite/issues/362)).
- **Touch ID et clés d'accès** : Electron ne les propose qu'après `app.configureWebAuthn`, et elles exigent une app signée avec des droits Apple. Les clés d'accès déjà enregistrées dans ton trousseau iCloud n'apparaîtraient pas. Sur l'écran de connexion Google, choisis « Essayer une autre méthode » et utilise ton mot de passe avec la validation en deux étapes.

Ce que tu peux faire :

- Copier le mot de passe depuis ton gestionnaire, puis coller avec ⌘V ou clic droit → Coller (le menu contextuel est là pour ça).
- Gestionnaires tiers : le remplissage universel de 1Password (⌘\) est signalé comme fonctionnel dans certaines apps Electron signées (même ticket #54142) ; il n'a **pas** été testé avec cette app.

## Où sont les données

- Sessions : dossier `Partitions/` dans le dossier de données de l'app. Une partition par compte.
  - macOS : `~/Library/Application Support/Cénacle/`
  - Windows : `%APPDATA%\Cénacle\`
  - Linux : `~/.config/Cénacle/`
- Liste des comptes, mise en page, taille de fenêtre, adresse de la dernière conversation de chaque compte, adresse de la conversation du bonjour automatique si tu l'as coché, message que tu as programmé avec sa discussion, et petite icône de chaque service (le favicon annoncé par sa page, cherché sur la page d'accueil du service ou à `/favicon.ico`, avec la session du compte) : `state.json` dans le même dossier.
- Les données de session ne sont jamais dans le dossier du projet.
