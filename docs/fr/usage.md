# Utiliser Cénacle

[English](../usage.md) · **Français**

← [Retour au README](../../README.fr.md)

▶ [Voir le tour de l’application](https://jeromearsene.github.io/cenacle-AI/fr/#tour) (une minute, conversations de démonstration).

## Les bases

- **+ Ajouter un compte** (« + Add account » en anglais) demande le service, puis crée une session vide. Connecte-toi une fois, elle est conservée entre deux lancements.
- **Single / Grid** (« Un seul / Grille ») : un compte à la fois, ou plusieurs en même temps selon l'organisation que tu définis (pratique pour comparer des réponses). Voir [La grille](grid.md).
- Double-clic sur un nom (ou ✎) pour le renommer et choisir sa couleur (8 au choix, visible sur le badge et dans la grille) ; Entrée valide, Échap annule. Le nom et les couleurs se trouvent aussi dans **⚙ Paramètres → Comptes**, quel que soit le mode de la barre latérale : choisis un compte en haut de la page pour voir tout ce qui lui est propre (nom, couleur, reprise, salutation, notifications). ✕ supprime la session d'un compte.
- **Réordonner les comptes** : glisse un compte vers le haut ou le bas dans la liste ; une ligne montre où il va atterrir. Sur un compte sélectionné au clavier, **Alt+↑ / Alt+↓** le déplace d'un cran. L'ordre est conservé d'un lancement à l'autre, et les numéros de raccourci (⌘1…⌘9 / Ctrl+1…9) ainsi que le menu **Comptes** le suivent. En vue groupée, un compte se déplace dans le groupe de son service, et glisser l'en-tête d'un groupe (ou **Alt+↑ / Alt+↓** dessus) déplace tout le groupe.
- **Filtrer et grouper par service** : dès que tu as des comptes d'au moins deux services, des pastilles au-dessus de la liste affichent chaque service avec son nombre de comptes. Clique sur l'une pour ne lister que les comptes de ce service (clique à nouveau dessus, ou sur **Tous**, pour tout revoir), et passe l'affichage de **Liste** à **Groupé** pour rapprocher les comptes d'un même service sous un en-tête avec l'icône du service et son nombre de comptes. Les numéros de raccourci suivent l'ordre de la vue affichée (liste ou groupée) ; le filtre ne les change pas, et aucune des deux vues ne modifie la grille ni l'ordre de ta vue **Liste**. Le filtre et le regroupement sont conservés d'un lancement à l'autre.
- **Modes de la barre latérale** : la barre latérale a trois modes. **Complète** est celle décrite ci-dessus. **Icônes** la réduit à un rail étroit : une icône par compte (survole-la pour voir son nom ; clic, glisser pour réordonner ou déposer sur la grille, et Alt+↑ / Alt+↓ fonctionnent comme d'habitude), puis **+**, tes [conversations épinglées](#conversations-épinglées) (survole-les pour voir leur titre ; glisse-les sur la grille, ou désépingle-les avec le ✕), la mise en page un seul / grille et ⚙ Paramètres. **Masquée** donne toute la fenêtre aux pages, avec un petit bouton à gauche de la barre du haut pour faire revenir la barre latérale. Change de mode avec le raccourci (**⌘⇧B** / **Ctrl+Maj+B** par défaut), qui passe de complète à icônes, à masquée, puis revient à complète, avec les boutons de la barre latérale et de la barre du haut, avec **Affichage → Barre latérale**, ou dans **⚙ Paramètres → Affichage**. Le mode est conservé d'un lancement à l'autre. Dans **⚙ Paramètres → Raccourcis**, tu peux aussi changer le raccourci (clique sur **Modifier**, puis tape la nouvelle combinaison ; une combinaison déjà utilisée par l'application est refusée) ou rétablir celui par défaut.
- **Redimensionner la barre latérale** : en mode Complète, une fine poignée se trouve sur son bord droit — glisse-la, ou donne-lui le focus (Tab) et utilise les flèches, pour régler sa largeur entre 180 et 420 px (220 px au premier lancement). Double-clique sur la poignée pour revenir à cette largeur par défaut, avec un court glissement animé. La largeur est conservée d'un lancement à l'autre. Le rail d'icônes a une largeur fixe et aucune poignée.
- **Fenêtre** : au premier lancement elle occupe toute la zone utile de l'écran (sous la barre de menus et le Dock, ou la barre des tâches). Ensuite, l'app retrouve sa dernière taille, ou son état agrandi / plein écran. Si l'écran utilisé a été débranché, elle revient sur l'écran principal.
- Plein écran : bouton vert (macOS), ⌃⌘F / F11 ou menu Affichage. Agrandir : double-clic sur la barre du haut (macOS) ou sur la barre de titre (Windows, Linux).
- Les comptes masqués restent chargés : leurs conversations continuent en arrière-plan.
- **Conversation mémorisée** : chaque compte se rouvre sur la conversation où il était à la fermeture, et non sur la page d'accueil du service. Seule son adresse est conservée (dans `state.json`) ; les pages de connexion et les autres sites ne sont jamais rouverts.
- **Panneau latéral (Claude)** : le panneau latéral de Claude (celui qui montre les artefacts) se rouvre tout seul à chaque chargement d'une conversation. Si tu le fermes, Cénacle le remarque et le referme après un redémarrage ou un rechargement — il surveille seulement si le bouton du panneau le montre ouvert ou fermé, jamais ce que montre le panneau lui-même. Claude uniquement, pour l'instant.
- **Affichage → Développement → Utilisation des ressources** montre la mémoire et le CPU pris par chaque compte, la part commune (interface, graphismes, réseau) et le total, actualisés toutes les 2 secondes. Pratique pour voir quel compte pèse le plus ; un compte dont la page n’est pas encore chargée affiche un tiret. Les chiffres sont approximatifs.
- **Maintiens ⌘ (macOS) ou Ctrl (Windows, Linux)** un instant : le numéro de raccourci de chaque compte (⌘1…⌘9 / Ctrl+1…9) s'affiche à côté de son nom, dans la barre latérale (sur l'icône, dans le rail d'icônes) et au-dessus de chaque case de la grille. Le bouton des paramètres affiche le sien (**⌘,** / **Ctrl+,**, ou seulement **,** dans le rail d'icônes). Le raccourci qui bascule entre un seul compte et la grille (**⌘⇧L** / **Ctrl+Maj+L** par défaut) s'affiche aussi, à côté du sélecteur de mise en page en bas de la barre latérale (sur le bouton de mise en page, sans ⌘ / Ctrl, dans le rail d'icônes). Tu peux le changer dans **⚙ Paramètres → Raccourcis** (clique sur **Modifier**, puis tape la nouvelle combinaison ; une combinaison déjà utilisée par l'application, ou par le raccourci de la barre latérale, est refusée) ou rétablir celui par défaut.
- **Notifications** : une notification web émise par un service affiche le nom du compte dans son titre et la pastille de couleur du compte en guise d'icône, pour savoir de quel compte elle vient. Un clic dessus ramène l'app au premier plan sur ce compte. Si tu ne regardes pas ce compte quand il notifie, une pastille apparaît à côté de son nom (et au-dessus de sa colonne) jusqu'à ce que tu l'ouvres, l'icône du Dock rebondit (macOS) ou l'entrée de la barre des tâches clignote (Windows, Linux), et le badge de l'app indique combien de comptes attendent (Dock macOS, lanceur Unity sous Linux). Rien n'apparaît ? **Affichage → Développement → Tester les notifications…** indique si le système les affiche. **Les notifications propres à Claude** (une réponse terminée, avec le titre de la conversation et le début de la réponse) arrivent comme dans un navigateur : la page de Claude s'abonne au push, et comme Electron n'a pas de service push, l'app fait l'abonnement pour elle, sur le service push de Mozilla, et garde une connexion avec lui, qui reste fermée tant qu'aucun compte ne s'est abonné. Quand Claude pousse un message pour un compte que tu ne regardes pas, l'app l'affiche en notification système avec le nom du compte et sa pastille de couleur ; un clic te ramène sur ce compte, sur la conversation quand le message la désigne. Elles suivent le réglage **Notifications des sites** de Réglages → Notifications, pour tous les comptes ou pour un seul. Pour commencer à les recevoir sur un compte, ouvre les réglages de notifications de Claude dans ce compte (Paramètres → Notifications dans Claude) et mets **Réponses terminées** sur off, attends deux secondes, puis sur on : la page de Claude s'abonne alors, une fois, et l'app garde l'abonnement d'un lancement à l'autre. Tant qu'un compte n'a pas d'abonnement, l'app présente sa page comme n'ayant jamais été interrogée sur l'autorisation de notifier, ce qui pousse Claude à s'abonner quand tu actives l'option. Si rien n'arrive malgré tout (le compte était abonné avant et Claude ne le connaît plus, par exemple), coche **Affichage → Développement → Test : demander au site de s’abonner au push**, recharge le compte et recommence. Quand beaucoup arrivent d'un coup (l'app était fermée un moment et le service push donne tout ce qu'il avait gardé), les trois premières sont affichées et les autres sont annoncées en une ligne, « Autre activité dans tes comptes », quand elles ont cessé d'arriver ; la pastille de la barre latérale reste sur chaque compte. La première fois que tu envoies un message depuis un compte Claude qui n'est pas activé, un bandeau sous son en-tête le dit et propose **Comment faire** (les réglages de notifications, sur ce compte) ou **Ne plus demander** ; il disparaît de lui-même quand le compte est activé. Réglages → Notifications dit, sous **Notifications des sites** (ligne **Réception dans l’app**), quels comptes Claude sont activés et quand la dernière notification est arrivée pour chacun, et propose d'ouvrir un compte qui ne l'est pas. Le journal de diagnostic dit ce qui s'est passé (`push-subscribed`, `push-received`). **Perplexity** fonctionne de la même façon : active ses notifications depuis ses propres réglages (sa page ne peut pas s'abonner toute seule, l'app lui donne donc l'abonnement). Une notification affiche le titre et le début du texte, et un clic ouvre la page concernée (pour l'instant, celle d'une tâche Computer). Pour un message qu'elle ne comprend pas, l'app dit qu'il y a du nouveau dans le compte, et le journal indique quels champs il avait.
- **Choisir ce qui te notifie** : **⚙ Paramètres → Notifications** coupe toutes les bannières, ou un type seulement : quota retrouvé, message programmé envoyé, discussion reprise, salutation envoyée, envoi impossible, et les notifications des services. Règle-les pour tous les comptes, puis choisis un compte pour faire autrement (un type pour lequel le compte a son propre réglage est signalé, et **Rétablir** le rend au réglage commun). L'interrupteur du haut coupe tout, quoi que disent les comptes. Une bannière coupée garde la pastille à côté du compte et le badge de l'app ; une notification de service coupée ne fait ni rebondir le Dock ni clignoter la barre des tâches. Sur macOS, Cénacle a deux sons à lui : un pour ce que dit un service (les réponses terminées de Claude, par exemple), un autre pour ce que dit Cénacle (quota retrouvé, messages envoyés ou non). C'est macOS qui les joue : un mode de concentration comme « Ne pas déranger » et le réglage du son dans Réglages Système s'appliquent donc. Au lancement, l'app copie les deux fichiers dans `~/Library/Sounds`, où macOS les trouve. Une notification web émise directement par la page d'un service garde le son du système, comme sous Windows et Linux. Seuls les comptes Claude ont d'autres types que les notifications du service.
- **Clic droit** dans une page de service : menu contextuel avec couper / copier / coller, suggestions d'orthographe, ouvrir ou copier un lien, copier une image, inspecter l'élément.

## Recherche globale

**⌘⇧F** / **Ctrl+Maj+F** (ou **Affichage → Rechercher dans tous les espaces…**) ouvre un panneau unique qui cherche dans les conversations de chaque compte, en direct : il pilote directement la recherche propre à chaque service — les mêmes frappes que tu taperais toi-même — et ne lit que ce que cette recherche affiche déjà.

- La frappe est temporisée ; une recherche encore en cours pour un mot que tu as depuis changé est abandonnée dès qu'une plus récente se termine, jamais affichée après coup.
- Les résultats arrivent au fur et à mesure que la recherche de chaque compte se termine, groupés sous son nom avec un compteur, le mot trouvé surligné dans le titre et, quand la recherche de ce service en donne un, un court extrait ; la date est celle du service, affichée telle quelle.
- **↑ / ↓** déplace la sélection, **Entrée** ouvre le résultat sélectionné — en amenant ce compte au premier plan et en y naviguant directement, ou, pour un résultat Perplexity (qui n'a pas d'adresse propre), en rouvrant sa recherche, en retapant la requête et en cliquant dessus — et **Échap** ferme le panneau.
- Un compte qui n'est pas affiché actuellement (exclu de la grille, ou simplement pas ouvert depuis un moment) est quand même cherché : Cénacle charge sa page hors écran pour l'occasion.
- Intégré pour Claude, ChatGPT, Gemini et Perplexity. Un service que tu ajoutes toi-même ([Ajouter un service](services.md#ajouter-un-service)) n'en a pas encore, donc il ne contribue à aucun résultat tant qu'une recherche n'a pas été écrite pour lui (voir [Limites connues](services.md#limites-connues)).

## Conversations épinglées

Épingle une conversation d'un compte pour la garder à portée de main, quoi que la page de ce compte affiche ensuite.

- **L'épingler** : survole l'en-tête d'une case sur la conversation à garder et clique sur l'icône punaise qui apparaît (ou, depuis un résultat de la [recherche globale](#recherche-globale), la même icône sur sa ligne). Une conversation épinglée affiche un badge **Épinglé** dans l'en-tête de sa propre case, à la place de la pastille d'usage ; clique sur le badge, ou sur **Désépingler**, pour la retirer.
- Elle est listée dans une section **Épinglé** de la barre latérale, sous la section **Espaces** de tes comptes — chacune a sa propre flèche de repli, pour masquer celle dont tu ne te sers pas.
- **Glisse-la sur la grille**, depuis la barre latérale ou le rail d'icônes, comme tu le ferais pour un compte ([La grille](grid.md)) : elle devient sa propre case, avec le titre de la conversation dans son en-tête et la couleur du compte d'où elle vient comme pastille — mais jamais le compte actif, et jamais reconstruite toute seule quand la grille est réorganisée.
- **La retirer de la grille** (le **✕** de son en-tête) ne fait que la sortir de la grille ; l'épingle elle-même, et sa place dans la barre latérale, restent. **La désépingler** — depuis son badge, sa ligne dans la barre latérale, ou son en-tête dans la grille — la retire partout.
- Si une conversation épinglée ne peut plus être atteinte, sa ligne et sa case (si elle est dans la grille) l'indiquent en italique avec une courte explication, au lieu de proposer de la glisser ou de la rouvrir ; **Retirer** l'efface.
- Pas proposé sur **Perplexity** : sa recherche n'a pas d'adresse directe et stable vers un résultat.
- Les épingles sont conservées d'un lancement à l'autre, comme le reste de `state.json`.

## Raccourcis

Sur macOS, ⌘ est la touche Commande ; sous Windows et Linux, utilise Ctrl à la place.

| Raccourci                 | Action                                                                    |
| ------------------------- | ------------------------------------------------------------------------- |
| ⌘1 … ⌘9 / Ctrl+1 … 9      | Aller au compte n                                                         |
| Ctrl+Tab / Ctrl+Maj+Tab   | Changer de compte (modifiable)                                            |
| ⌘Maj+L / Ctrl+Maj+L       | Basculer un seul / grille (modifiable)                                    |
| ⌘Maj+B / Ctrl+Maj+B       | Changer le mode de la barre latérale (modifiable)                         |
| ⌘Maj+F / Ctrl+Maj+F       | Rechercher dans tous les espaces                                          |
| Au choix, par disposition | Afficher une [disposition enregistrée](grid.md#dispositions-enregistrées) |
| ⌘R / Ctrl+R               | Recharger le compte actif                                                 |
| ⌘+ ⌘- ⌘0 / Ctrl+ + - 0    | Zoom du compte actif                                                      |
| ⌘⌥I / Ctrl+Alt+I          | Outils de développement du compte actif                                   |
| ⌃⌘F (macOS) / F11         | Plein écran                                                               |
| ⌘, / Ctrl+,               | Ouvrir les paramètres                                                     |

Nouveau compte : menu Comptes → Nouveau compte, ou bouton de la barre latérale.

Le raccourci pour changer de compte (**Ctrl+Tab** par défaut) va au compte utilisé juste avant ; un second appui revient, et avec Maj ajouté il va à celui utilisé le plus anciennement. Dans **⚙ Paramètres → Affichage** (Ordre au changement de compte), tu peux lui faire suivre à la place l'ordre de la barre latérale (dans la grille : de gauche à droite et de haut en bas), où Maj va au compte précédent. Tu peux changer le raccourci dans **⚙ Paramètres → Raccourcis** (clique sur **Modifier**, puis tape la nouvelle combinaison ; une combinaison déjà utilisée par l'application, ou par un autre raccourci modifiable, est refusée) ou rétablir celui par défaut. Une combinaison qui contient déjà Maj n'a pas de retour en arrière.

**Maintiens les touches du raccourci** (Ctrl pour celui par défaut) un instant : un panneau affiche tous les comptes vers lesquels tu peux aller, avec leur nom, leur numéro de raccourci, une marque sur celui qui est à l’écran, sur ceux qui ont atteint (ou presque) leur limite d’usage, et sur ceux qui ont une notification que personne n’a regardée. Dans la grille, la case où mènerait le changement est entourée de la couleur de son compte, et le reste de la fenêtre est assombri. Tant que les touches sont maintenues :

- appuie à nouveau sur le raccourci (ou sur **→**) pour sélectionner le compte suivant, avec Maj (ou **←**) le précédent, et sur **↑** / **↓** pour passer à la rangée du dessus ou du dessous quand les comptes tiennent sur plusieurs rangées ;
- **relâche** les touches, ou appuie sur **Entrée**, pour aller au compte sélectionné ;
- appuie sur **Échap**, ou clique à côté du panneau, pour rester où tu es ;
- ou clique sur un compte du panneau pour y aller.

Un appui rapide, sans maintenir les touches, va directement au compte sans afficher le panneau, tout comme un raccourci qui n’a aucune touche à maintenir (une touche de fonction, par exemple). Les autres raccourcis de l’app (⌘1…⌘9, Paramètres…) ne font rien tant que les touches sont maintenues. Le panneau se ferme si la fenêtre perd le focus, et il est recréé, un instant plus tard, quand un changement survient après quelques minutes sans usage. Dans la grille, seuls les comptes qui s’y trouvent sont listés.

## Limites d'utilisation (Claude)

Quand la page de Claude t'indique que tu approches de ta limite d'utilisation, ou que tu l'as atteinte, Cénacle l'affiche pour ce compte, dans la barre latérale et dans l'en-tête de la case :

![Un compte Claude à sa limite : pastille « Plein », heure de retour et barre sablier dans la barre latérale et l'en-tête de la case](../images/fr-quota.png)

_Un compte à sa limite, dans la barre latérale et dans son en-tête. Le contenu des pages est un texte de démonstration._

- une **pastille** : « 90 %+ » (plus de 90 % de la limite consommés) ou « Plein » (limite atteinte) ;
- l'heure à laquelle la limite **revient**, le temps restant, et une barre en forme de sablier dessinée sur la fenêtre de 5 heures (elle passe au vert quand la limite est sur le point de revenir) ;
- une **notification**, avec le nom et la couleur du compte, quand une limite atteinte est réinitialisée.

Le bandeau est reconnu à ce qu'il dit (un court texte qui nomme une limite et donne une heure), et non à la structure de la page, en anglais comme en français. Seule cette phrase est lue ; elle est analysée sur ton ordinateur et n'en sort jamais. La limite reste affichée jusqu'à l'heure de réinitialisation même si la page n'affiche plus le bandeau. Si l'ordinateur était en veille quand la limite est revenue, Cénacle le remarque dès qu'il se réveille. Claude uniquement, pour l'instant.

### Salutation automatique

Une fenêtre d'utilisation démarre à ton premier message : une limite qui revient à 15 h ne recommence à compter que quand tu écris de nouveau. Pour que la fenêtre suivante démarre toute seule, active la salutation d'un compte Claude dans **⚙ Paramètres → Automatisation → Salutation** (ou sous **Comptes**, une fois le compte choisi) : dès que son quota est réinitialisé, Cénacle envoie un court message (« Bonjour ») dans ce compte pour relancer le décompte, et envoie une notification avec l'heure de fin de la nouvelle fenêtre.

- On l'active ou on la coupe sans ouvrir les Paramètres depuis le **bouton des messages automatiques** du compte, dans son en-tête ou au bout de sa ligne dans la barre latérale ; les Paramètres montrent le même interrupteur. Quand la salutation est la prochaine à partir, le bouton montre une **icône cercle et lecture** au contour seul.
- C'est **toujours la même conversation**, réutilisée à chaque fois pour ne pas en créer une nouvelle à chaque fenêtre. Une nouvelle n'est ouverte (puis réutilisée) que si l'ancienne a été supprimée ou n'accepte plus de messages.
- Le message est écrit depuis une page cachée qui utilise la session du compte, exactement comme tu l'écrirais : pas d'API, pas de rejeu de requêtes. Comme un message que tu écrirais toi-même, il est **réel** et compte dans la nouvelle fenêtre : l'activer **utilise un message de la limite d'utilisation** qu'elle est censée relancer.
- Son texte est **fixe** — « Bonjour », ou « Hello » si la langue de l'interface est l'anglais — et ne peut pas être changé.
- Si l'ordinateur était en veille à la fin de la fenêtre, la salutation part dès son réveil. Une fenêtre terminée pendant que Cénacle était **fermé** ne reçoit pas de salutation : la fenêtre suivante démarre alors à ton propre message.
- En cas d'échec (hors ligne, déconnecté, page modifiée), il réessaie quelques fois pendant environ 15 minutes, puis une notification t'en donne la raison ; la fenêtre démarre alors à ton prochain message.
- Rien n'est envoyé pour une fenêtre que tu as déjà ouverte toi-même, ni quand la case est décochée. Il ne part que d'une fenêtre que Cénacle a vue se terminer : un compte jamais vu à sa limite, et qui n'a pas envoyé de message depuis, n'en a pas encore.
- Envoyer un message en ton nom comme ça peut aller contre les conditions d'utilisation du service : lis-les avant d'activer cette fonction. Comme pour le reste de l'app (voir [Projet non officiel](../../README.fr.md#projet-non-officiel)), c'est à tes propres risques.

### Messages automatiques

Chaque compte Claude a **un seul bouton** pour ce qu'il envoie de lui-même à la fin de sa fenêtre d'utilisation : un message programmé, une reprise et la salutation. Il se trouve dans son en-tête et au bout de sa ligne dans la barre latérale, et montre le prochain à partir : une horloge, une flèche de reprise ou une lecture cerclée, fond plein pour ce qui part une fois, contour seul pour la salutation. Sans rien de prévu, c'est une horloge discrète, que la barre latérale n'affiche qu'au survol de la ligne. Un clic ouvre le menu des trois, dans l'ordre d'envoi : **seul le premier activé part**, celui qui est surligné.

### Message programmé

**Écrire…**, sur la première ligne de ce menu, ouvre « Programmer un message » : écris un message maintenant, il part **une seule fois**, à la fin de la fenêtre d'utilisation de ce compte, ce qui démarre aussi la fenêtre suivante.

- Il va dans **la discussion que la page du compte affiche** au moment où tu le programmes (une nouvelle discussion si elle n'en affiche aucune), écrit depuis une page cachée qui utilise la session du compte : comme un message que tu écrirais toi-même, il est **réel** et **utilise un message de la limite d'utilisation** de la fenêtre qu'il ouvre.
- Le bouton du compte affiche alors **Programmé**. Un message par compte : programmer de nouveau le remplace.
- Son menu montre le message et l'heure d'envoi prévue, avec de quoi le **modifier** (la même fenêtre, sur le message) et l'**annuler**. L'annulation est immédiate ; **Annulé · Rétablir** apparaît à côté du bouton pendant quelques secondes et remet le message exactement comme il était, discussion comprise.
- Il passe **avant une reprise et la salutation automatique**, qui n'ont alors plus rien à démarrer.
- Contrairement à la salutation, il est aussi **rattrapé au lancement** : si la fenêtre s'est terminée pendant que Cénacle était fermé, il part dès l'ouverture de l'app.
- S'il ne peut pas partir (déconnecté, hors ligne, discussion supprimée ou pleine), une notification en donne la raison et le message **reste programmé** pour la fenêtre suivante ; il n'est jamais déplacé dans une autre discussion. La discussion n'affiche le nouveau message qu'après un rechargement de la page (↻).
- Sans fenêtre d'utilisation connue (compte jamais vu à sa limite et sans message envoyé depuis), il attend la fin de la prochaine que Cénacle verra.
- Même réserve que pour la salutation automatique : envoyer un message en ton nom peut aller contre les conditions d'utilisation du service, donc lis-les d'abord ; c'est à tes propres risques, comme pour le reste de l'app (voir [Projet non officiel](../../README.fr.md#projet-non-officiel)).

### Reprise après une interruption

Quand la limite d'utilisation coupe une réponse de Claude, Cénacle peut écrire dans **la même discussion** dès que le quota revient, pour que Claude continue. Il voit la coupure quand la bannière de limite apparaît juste après (ou pendant) l'écriture d'une réponse.

- Par défaut Cénacle **demande** : une bande sous l'en-tête du compte indique « Interrompu par la limite d'utilisation » et propose **Reprendre** ou **Non merci**. Rien n'est envoyé sans ton accord. La bande est bleue, comme le bouton en pointillés du compte dans son en-tête et dans la barre latérale, pour qu'on ne la prenne jamais pour une erreur.
- **⚙ Paramètres → Automatisation → Reprise** choisit ce que font tous les comptes : _Jamais_, _Me demander_ ou _Automatique_ (la reprise est prévue tout de suite, sans bande). Chaque compte peut suivre ce choix ou avoir le sien. Le message envoyé est « Continue », sauf si tu en écris un autre.
- Une reprise acceptée affiche **Reprise** sur le bouton, et c'est un interrupteur dans son menu. Une reprise désactivée (ou refusée dans la bande) reste dans le menu pour être réactivée, jusqu'au retour du quota ou jusqu'à ce que tu écrives dans le compte. Elle part une seule fois, à la fin de la fenêtre, dans la discussion qui a été coupée, **pas dans celle qui est ouverte à ce moment-là** : ouvrir une autre discussion n'y change rien.
- Ordre à la fin d'une fenêtre : **message programmé, puis reprise, puis salutation** ; seul le premier qui existe part. Avec un message programmé en attente, on te demande toujours, même en mode automatique : la bande propose **Reprendre à la place** (le message est annulé, et peut être rétabli) ou **Garder mon message**.
- Comme un message programmé, une reprise armée est rattrapée au lancement. Elle est abandonnée si tu écris toi-même dans le compte avant, ou si elle ne peut pas partir (une notification en donne la raison).
- Cénacle ne peut pas distinguer une réponse coupée d'une dernière réponse qui vient de se terminer quand la limite a été atteinte : c'est pourquoi demander est le choix par défaut. Rien n'est proposé sur la page qui démarre une nouvelle discussion.

### Réveil du Mac (macOS)

Un Mac en veille à la fin d'une fenêtre d'utilisation n'envoie rien avant de se réveiller. **⚙ Paramètres → Automatisation → Réveil du Mac** fait que Cénacle le réveille juste après la plus proche fin parmi les comptes qui ont quelque chose à envoyer (un message programmé, une reprise ou une salutation cochée), le garde éveillé jusqu'à l'envoi, et annule le réveil quand tu quittes l'app.

- **Une seule fois**, macOS demande ton mot de passe administrateur. Cénacle ajoute alors une règle sudo, `/etc/sudoers.d/cenacle-wake`, qui permet à ton utilisateur de lancer `pmset schedule wake` et `pmset schedule cancel wake` avec une date et le nom « Cenacle », **et rien d'autre**, sans mot de passe. Le fichier est vérifié par `visudo` avant de remplacer quoi que ce soit.
- **Retirer l'autorisation**, dans les mêmes paramètres, supprime ce fichier (le mot de passe est redemandé). Désactiver le réglage la garde, pour éviter une demande la fois suivante.
- Le réveil prévu se vérifie avec `pmset -g sched` dans un terminal ; si le Mac ne se réveille pas, ça dit si l'événement a bien été planifié.
- Il réveille le Mac pour les fenêtres dont Cénacle connaît déjà la fin (lue dans la bannière du service, ou déduite du premier message). Si le Mac ne peut pas être réveillé (capot fermé sur batterie, par exemple), ce qui est dû part quand il se réveille de lui-même, comme avant.

### Journal de diagnostic

Un journal de ce que l'app a décidé à propos des fenêtres d'utilisation, des messages programmés, des reprises et des réveils, et de ce que font les pages des services à propos des notifications — pas de ce que tu écris — pour comprendre pourquoi un message n'est pas parti ou une notification ne s'est pas affichée. Il garde les **7 derniers jours** (et 5 000 entrées au plus).

- Trouve-le dans **⚙ Paramètres → Diagnostic**.
- La page affiche ses lignes, les plus récentes en bas, et les suit à mesure qu'elles arrivent. Sélectionnes-en pour ne copier que celles-là.
- **Copier** met tout le journal dans le presse-papiers.
- **Exporter le journal** enregistre `cenacle-diagnostics-<date>.txt` dans ton dossier Téléchargements.
- Chaque entrée garde une heure, le compte tel qu'affiché (son nom, son service et son id) ou aucun pour l'app elle-même, et ce qui a été décidé — une fenêtre d'utilisation qui se termine, un message retenu ou envoyé, un réveil planifié, etc. — jamais le texte d'un message ni l'adresse d'une conversation. Quand une bannière d'usage n'a pas pu être comprise, l'entrée garde aussi un court extrait de son début (voir [Confidentialité](privacy.md#où-sont-les-données)).
- Quand le champ de message de Claude est introuvable sur une nouvelle discussion ou une conversation, le journal le dit (`landmark-missing`, puis `lost=true` après deux pages de suite) : les messages automatiques risquent d'échouer, le plus souvent parce que la page de Claude a changé. `landmark-found` signale son retour.
- Côté notifications, il note si une page demande l'autorisation de notifier, enregistre un service worker ou tente de s'abonner au push web (et comment cela s'est terminé), et quand elle affiche une notification ou reçoit un push de Claude (sa taille, son codage, et s'il contenait un titre, un texte et une conversation) et quand tu la cliques (si elle connaissait la conversation). Il note aussi les requêtes que la page envoie à son propre service à propos des notifications ou de leurs réglages, et celles que son service worker envoie aux serveurs de push (Firebase Cloud Messaging) : la méthode, l'adresse dont chaque identifiant est masqué, et le statut de la réponse — jamais une requête (query), un en-tête ni un contenu. Le type de message qu'une page envoie à son service worker (et la réponse du worker) est noté aussi, ainsi qu'un avertissement ou une erreur que le worker écrit dans sa console à propos du push — une ligne sur autre chose n'est pas gardée. Cénacle ne garde aucun titre ni texte de notification, seulement les noms et les types des champs d'un push (un texte, un nombre, un identifiant), jamais leurs valeurs.
- Relis un export avant de le coller dans un rapport de bug : il est pensé pour être sûr à partager, mais vérifie-le toi-même d'abord.

## Langue et thème

L'interface existe en anglais et en français, et en thème clair, sombre ou système. Les deux suivent le système par défaut (anglais pour toute autre langue système) ; ouvre **⚙ Paramètres** (en bas de la barre latérale, **⌘,** / **Ctrl+,**, ou le menu de l'application — le menu de l'app elle-même sous macOS, Fichier ailleurs) pour les régler indépendamment. Le choix est enregistré et s'applique immédiatement, sans redémarrage.
