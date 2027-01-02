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
- Sur les pages Claude que tu ouvres (nouvelle discussion ou conversation), Cénacle vérifie que le champ de message est toujours là où il le cherche, pour qu'un changement de la page de Claude apparaisse dans le journal de diagnostic. Seulement sa présence : rien n'y est lu, rien n'est envoyé ni saisi. Quand il a disparu, un bandeau le dit ; **Copier le diagnostic** met dans le presse-papiers uniquement la version de Cénacle, le système, le site et depuis quand, sans rien envoyer.
- Le panneau de recherche globale (**⌘⇧F** / **Ctrl+Maj+F**) pilote la page de chaque compte pour lancer la recherche propre à ce service — les mêmes frappes que tu taperais toi-même — et ne lit que ce que les résultats de ce service affichent déjà (un titre, un extrait quand la recherche du service en donne un, et une date, tels qu'affichés). Rien n'est enregistré : un résultat ne vit que dans le panneau, tant qu'il reste ouvert.
- Dans les versions de développement uniquement, des outils de diagnostic du menu **Présentation → Développement** peuvent être lancés manuellement. « Capturer le DOM de la conversation » enregistre une copie nettoyée et raccourcie de la page visible dans un fichier local et le presse-papiers ; « Capturer le DOM de recherche » enregistre localement le panneau de résultats visible et le copie dans le presse-papiers ; « Capturer les requêtes d'envoi » ne conserve que la méthode, un chemin dont les identifiants sont masqués, le statut et le type de contenu de la réponse, jamais le corps des requêtes ni les paramètres d'URL. Ces outils ne sont pas présents dans l'application distribuée. Vérifie une capture avant de la partager.

## Connexions externes à Cénacle

- L'application de bureau consulte les versions GitHub pour rechercher les mises à jour (au lancement, et de nouveau quand le champ de message de Claude est introuvable) et les télécharge depuis GitHub. Le site vitrine interroge l'API GitHub pour connaître la dernière version et choisir le bon installateur. GitHub reçoit donc ces requêtes de mise à jour et de téléchargement ; ce ne sont pas des données d'analyse envoyées à Cénacle.
- Le site conserve tes choix de langue et de thème dans le stockage local de ton navigateur.
- L'application charge directement les sites des fournisseurs. Si l'icône d'un fournisseur n'est pas intégrée à l'application, elle peut aussi la récupérer depuis le site de ce fournisseur.

## Permissions

Les pages des services sont des sites web : l'app ne leur accorde que ce qu'un chat demande, c'est-à-dire les notifications, le copier-coller, le plein écran et le **micro** (mode vocal). La caméra, le partage d'écran, la localisation et toutes les autres permissions sont refusés. Seule la page elle-même, pas un cadre tiers qu'elle intègre, peut utiliser les notifications ou le micro. La règle est dans `src/main/permissions.ts`.

## Messages envoyés par l'application

Cénacle n'écrit jamais de lui-même dans un service, sauf pour ce que tu demandes : la **salutation automatique** que tu coches pour un compte (Paramètres), un **message que tu programmes** toi-même, conservé dans `state.json` jusqu'à son envoi, et la **reprise** d'une discussion que la limite d'utilisation a coupée, seulement si tu l'acceptes ou si tu règles un compte en automatique (l'adresse de cette discussion est conservée dans `state.json` jusqu'à l'envoi). Pour la salutation : quand son quota est réinitialisé, il tape un seul mot dans une page cachée qui utilise la session de ce compte, dans la conversation qu'il avait utilisée la fois d'avant. Rien n'est lu dans la conversation : seulement si la zone de message a été trouvée, si le texte y est entré et si une réponse a démarré. Un message programmé part de la même façon, dans la discussion pour laquelle tu l'as écrit. Par défaut rien n'est jamais envoyé : ces envois sont désactivés tant que tu ne le demandes pas (une reprise est seulement proposée, jamais envoyée sans ta réponse).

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
- `state.json`, dans le même dossier : la liste des comptes et leurs réglages (nom, couleur, service, adresse de la conversation où chacun en était, si tu as fermé son panneau latéral, s'il dit bonjour tout seul et vers quelle conversation, le message que tu lui as programmé, la reprise que tu as acceptée pour lui, ce que fait une interruption et le texte de la reprise), taille et position de la fenêtre, largeur, mode et raccourcis de la barre latérale, l'ordre du sélecteur et les comptes utilisés le plus récemment, la mise en page (un seul compte ou grille), la langue forcée manuellement et le thème de l'interface, la petite icône de chaque service (le favicon annoncé par sa page, cherché sur la page d'accueil du service ou à `/favicon.ico`, avec la session du compte), ce que le suivi d'usage retient de la fenêtre d'usage de chaque compte, et le réglage « Réveiller le Mac ». Si ce fichier ne peut pas être lu en entier (abîmé, ou modifié à la main), Cénacle en garde une copie à côté (`state.unreadable-<date>.json`) avant d'en écrire un nouveau, et te le dit au lancement ; pour le restaurer, quitte l'app, répare la copie et renomme-la `state.json`.
- `web-push.json`, dans le même dossier, seulement une fois que la page d'un service s'est abonnée au push (celles de Claude et de Perplexity le font) : les abonnements push que l'app a faits pour tes comptes (une adresse sur le service push de Mozilla, et les clés que seule l'app possède pour lire ce qui y est envoyé). Le fichier est chiffré avec la clé que le système garde pour l'app (DPAPI sur Windows, le trousseau de clés sur Linux) quand il y en a une, et lisible par toi seul sinon. Sur macOS, il n'est pas chiffré et le Trousseau n'est pas utilisé : sans Developer ID Apple, macOS demanderait ton mot de passe après chaque mise à jour. Si le fichier ne peut pas être déchiffré (y compris celui qu'une version précédente a chiffré sur macOS), il est mis de côté sous le nom `web-push.json.unreadable` et les comptes s'abonnent de nouveau. L'app garde alors une connexion à ce service (`push.services.mozilla.com`), qui lui dit quand un message est arrivé ; un message est lu dans l'app, et seuls les noms et les types de ses champs (un texte, un nombre, un identifiant) arrivent dans le journal de diagnostic, jamais une valeur, un titre ni un texte.
- `diagnostics.json`, dans le même dossier : le journal de diagnostic (Paramètres → Diagnostic). Il note aussi ce que font les pages des services à propos des notifications et du push web (autorisation demandée, service worker enregistré, abonnement push tenté et son issue — seulement l'hôte d'un service push ; les requêtes de la page vers son propre service à propos des notifications, et de son service worker vers les serveurs de push, sous forme de méthode, d'adresse dont chaque identifiant est masqué et de statut ; le type de message entre une page et son service worker ; les avertissements et erreurs de la console du worker qui concernent le push ; pour les requêtes d'une page à propos des notifications et de leurs réglages, les noms des champs et la nature de chaque valeur (une chaîne par sa longueur, un interrupteur par sa valeur), jamais une valeur qui est un texte ; jamais un titre, un texte, une requête (query) ni un contenu). Les entrées de plus de 7 jours, ou au-delà des 5 000 plus récentes, sont supprimées. Quand une bannière d'usage ne peut pas être comprise, l'entrée garde le début de son texte — jusqu'à 160 caractères si la page l'a signalé par son propre repère, 80 si trouvé en parcourant la page — et rien de plus.
- Outils de développement, versions de dev uniquement — leurs éléments de menu (`View → Development`) sont absents d'une app empaquetée, donc rien de tout ça ne s'applique une fois installée :
  - **Capture search DOM**, **Capture send requests** et **Capture conversation DOM** enregistrent chacun, dans `search-captures/`, `send-captures/` et `dom-captures/`, ce qu'ils récupèrent sur la page du compte actif pour garder le code propre à chaque service à jour avec le vrai balisage : le premier garde en entier le balisage d'un panneau de résultats de recherche (seules les très longues adresses d'image ou de lien sont raccourcies) ; le deuxième ne garde que la méthode, le chemin (identifiants masqués), le statut et le type de réponse de chaque requête faite par la page, jamais un corps ; le troisième garde le balisage de la conversation ouverte avec chaque texte et valeur d'attribut longue réduits à un court extrait (40 et 120 caractères).
  - **Record session** enregistre une seule chronologie combinée — requêtes et changements de page comme ci-dessus (un changement de page ne garde que sa balise, `data-testid`, son rôle et quelques attributs surveillés, jamais de texte), plus les décisions du journal lui-même — dans `session-recordings/`.
  - **Send test message** envoie un vrai message court (« Bonjour ») dans une nouvelle conversation, depuis une fenêtre cachée, et demande confirmation d'abord car cela compte dans la limite d'usage du compte ; rien n'est enregistré dans un fichier.
- Les données de session ne sont jamais dans le dossier du projet.
