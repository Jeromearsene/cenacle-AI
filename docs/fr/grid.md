# La grille

[English](../grid.md) · **Français**

← [Retour au README](../../README.fr.md)

En mode **Grille**, chaque compte est une case avec son en-tête. Au départ elles sont côte à côte (sur plusieurs rangées si elles ne tiennent pas toutes) ; tu les organises ensuite :

- **Déplacer** : glisse un compte depuis la barre latérale, ou un en-tête de case (la poignée de déplacement sur la rangée du haut sous macOS, où elle déplace la fenêtre), sur la grille. La zone en surbrillance montre où il ira :
  - sur un **bord de case** : coupe cette case (gauche / droite : côte à côte, haut / bas : empilées) ;
  - au **centre** d'une case : échange les deux cases (ou, pour un compte absent de la grille, remplace la case) ;
  - le long du **bord extérieur de la grille** : une nouvelle rangée ou colonne sur toute la grille.
- **Cases lisibles** : une case ne descend jamais sous 320 × 240 px. Un dépôt qui écraserait une case est signalé comme refusé (« Pas assez de place ») et ne fait rien ; la même limite bloque les poignées de redimensionnement.
- **Redimensionner** : glisse la poignée entre deux cases, ou donne-lui le focus (Tab) et utilise les flèches. Double-clic sur une poignée, bouton **Égaliser les tailles** dans la barre latérale, ou Affichage → Égaliser la taille des cases pour répartir l'espace à parts égales. Les tailles sont conservées d'un lancement à l'autre, comme l'organisation des cases.
- **Retirer** : le ✕ de l'en-tête retire le compte de la grille. Il reste dans la barre latérale (session conservée) et ne revient qu'en le glissant sur la grille : un clic dessus ne fait rien. La dernière case ne peut pas être retirée.
- **Qui est à l'écran** : dans la barre latérale, chaque compte de la grille porte un petit plan de celle-ci, sa case remplie de sa couleur. Dans le rail d'icônes, où la place manque, ces comptes ont un trait à leur couleur, et les autres sont grisés, avec une pastille creuse.
- **Réinitialiser** : Affichage → Réinitialiser la grille remet tous les comptes comme au départ.
- Un nouveau compte est ajouté à la grille s'il y a la place.
- **Focus** : la case qui a le focus est entourée d'un cadre de la couleur de son compte (plus foncé quand la couleur ne se détache pas assez des espaces entre les cases), avec un en-tête teinté, un ruban de cette couleur sur son bord haut et un nom en gras ; les en-têtes des autres cases s'effacent. La barre de quota, quand le compte en a une, longe le bord bas de l'en-tête. Le cadre glisse vers la case suivante quand le focus change. Avec une seule case, il n'y a pas de cadre.

Une [conversation épinglée](usage.md#conversations-épinglées) peut être glissée sur la grille de la même façon qu'un compte, depuis la barre latérale ou un en-tête de case, et retirée de la même façon aussi (le ✕ ne fait que la sortir de la grille ; elle reste épinglée). Contrairement à un compte, elle n'est jamais le compte actif, et n'est jamais ajoutée à la grille toute seule : seulement en l'y glissant toi-même.

Les changements d'organisation, et de focus, se font en douceur plutôt que d'un coup (sauf si le système demande de réduire les animations).

![Glissement d'un compte sur une case : la case est surlignée et propose l'échange](../images/fr-grid-drag.png)

_Glisser « Claude 1 » sur le centre de « ChatGPT 1 » propose de les échanger. Le contenu des pages est un texte de démonstration._

## Dispositions enregistrées

Quand la grille convient à une tâche, garde-la : dans la barre latérale, ouvre le bouton sous **Mise en page**, choisis **Enregistrer la grille…** et donne-lui un nom. Une disposition retient les comptes présents dans la grille, leur place et la taille de leurs cases. Tu peux en garder jusqu'à 20, par exemple une pour le travail et une pour comparer des réponses.

Ce bouton porte le nom de la disposition à l'écran, et sa liste affiche n'importe quelle autre en un clic. Quand tu déplaces ou redimensionnes des cases, il indique que la disposition est **modifiée** : **Mettre à jour** y écrit le changement, et la choisir à nouveau (**revenir**) la remet telle qu'enregistrée. Dans le rail d'icônes, la même liste s'ouvre depuis le bouton au-dessus de celui un seul / grille ; barre latérale masquée, passe par le menu Affichage ou les raccourcis.

À l'enregistrement, Cénacle propose un raccourci (**⌘⌥1**, **⌘⌥2**… sous macOS, **Ctrl+Maj+1**… sous Windows et Linux), que tu peux changer ou refuser.

**⚙ Paramètres → Dispositions** (ou **Gérer les dispositions…** dans la liste) les rassemble toutes ; **Enregistrer la grille actuelle** y fonctionne aussi. Chaque disposition a une miniature, dessinée avec les couleurs de ses comptes et leur numéro dans la barre latérale (leur initiale après le neuvième). **Appliquer** remet la grille telle qu'enregistrée, et passe en mode Grille au besoin ; la disposition à l'écran est marquée **Affichée**. Le menu **⋯** la renomme, remplace son contenu par la grille actuelle, la duplique ou la supprime.

- Une disposition peut avoir son propre raccourci : **+ Ajouter un raccourci** sous son nom, puis tape la combinaison (une combinaison déjà utilisée par l'application est refusée). Les dispositions enregistrées sont aussi listées dans **Affichage → Dispositions**. Les deux affichent la disposition de n'importe où dans l'app ; si la fenêtre est trop petite, un message le dit.
- Déplacer ou redimensionner des cases ensuite ne change pas une disposition enregistrée : utilise **Remplacer par la grille actuelle** pour garder le changement.
- Quand la fenêtre est trop petite pour une disposition (une case passerait sous 320 × 240 px), elle n'est pas appliquée et les Paramètres le disent.
- Supprimer un compte le retire de toutes les dispositions : ses voisins prennent sa place, et une disposition sans aucun compte est supprimée. Supprimer une disposition conserve les comptes et leurs sessions.

Les pages des services sont masquées pendant le glissement, pour que l'interface suive la souris ; elles reviennent au relâchement. Échap annule un glissement.
