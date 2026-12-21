# Services

[English](../services.md) · **Français**

← [Retour au README](../../README.fr.md)

## Services

| Service    | État         | Remarques                                                                                             |
| ---------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| Claude     | testé        | Connexion par lien magique conseillée.                                                                |
| ChatGPT    | à tester     | Connexion par e-mail. Les boutons « Continuer avec Google / Apple / Microsoft » peuvent être refusés. |
| Gemini     | expérimental | Connexion Google : voir « Gemini et la connexion Google ».                                            |
| Perplexity | à tester     | Connexion par e-mail. Les boutons « Continuer avec Google / Apple » peuvent être refusés.             |

## Ajouter un service

Les services sont de simples données dans `src/main/providers.ts`. Pour en ajouter un (Grok, un chat auto-hébergé…), ajoute une entrée :

```ts
example: {
  id: 'example',                    // clé en minuscules, identique à la clé de l'objet
  label: 'Example',                 // nom affiché dans la barre latérale et les menus
  url: 'https://chat.example.com/', // https uniquement
  ua: 'clean',                      // identifiant de navigateur, voir plus bas
  authHosts: ['login.example.com'], // facultatif : domaines de connexion propres au service
},
```

- `ua` : commence par `'clean'`. Si le service refuse la connexion (Google le fait), essaie `'native'`.
- `authHosts` : les popups de connexion qui s'ouvrent sur ces domaines restent dans l'app, dans la session du bon compte. Les connexions Google, Microsoft et Apple sont déjà gérées pour tous les services.
- Lance `yarn test:e2e` : un test vérifie que chaque entrée est bien formée. Puis ouvre une pull request.

## Capacités facultatives

Un service ne gagne aucune fonctionnalité en plus gratuitement : chacune ne s'active que si l'entrée du service dans `PROVIDERS` (`src/main/providers.ts`) définit le champ correspondant. Le balisage d'un nouveau service lui appartient et peut changer à tout moment, donc tout ceci dépend de la lecture du balisage actuel de la page, via les outils de développement ci-dessous (versions de dev uniquement, `View → Development`).

- `usageBanner` : le service affiche dans sa page une bannière de limite d'usage, que Cénacle lit pour afficher l'heure de réinitialisation de la limite (voir `quota.ts`).
- `sentMessageInPage` : la page elle-même indique à Cénacle quand une réponse commence à s'afficher au fil de l'eau, ce qui permet de repérer un message envoyé à la main depuis la page (non automatisé) (voir `preload/service.ts`).
- `sentMessage` : à quoi ressemble la requête réseau d'un message envoyé — un `path` qui correspond aux requêtes d'une conversation, et le `type` de la réponse diffusée. Cénacle ne regarde que la requête elle-même (sa méthode, son adresse, si elle a été acceptée, et le type de la réponse), jamais ce qu'elle transporte, pour savoir quand une fenêtre d'usage s'ouvre (voir `sent-message.ts`).
- `autoSend` : à quoi ressemble la page quand un message en est envoyé, pour que Cénacle puisse en envoyer un depuis une fenêtre que personne ne voit, pour la salutation automatique, les messages programmés et les reprises (voir `auto-send.ts`) : `newChatPath` est une page qui démarre une conversation, `composer` la zone de message, `streamingReply` la marque d'une réponse en cours d'écriture. `View → Development → Capture conversation DOM` montre le vrai balisage de la page, et `View → Development → Send test message` indique quelle étape échoue.
- `sidePanel` : la page du service a un panneau latéral qui se rouvre de lui-même (Claude : celui qui montre les artefacts). Cénacle remarque seulement si le panneau est ouvert ou fermé, via son bouton, et si l'utilisateur l'avait fermé, le referme après un redémarrage ou un rechargement — il ne lit jamais ce que montre le panneau (voir `preload/service.ts`).
- `authHosts` : couvert plus haut, dans « Ajouter un service ».

## Fonctionnalités par service

Rempli à partir des vraies entrées de `PROVIDERS` ; une cellule vide signifie que le service n'a pas ce champ défini aujourd'hui.

| Service    | Bannière de limite d'usage | Détection des messages envoyés | Panneau latéral | Salutation automatique / messages programmés / reprise |
| ---------- | -------------------------- | ------------------------------ | --------------- | ------------------------------------------------------ |
| Claude     | Oui                        | Oui                            | Oui             | Oui                                                    |
| ChatGPT    | —                          | —                              | —               | —                                                      |
| Gemini     | —                          | —                              | —               | —                                                      |
| Perplexity | —                          | —                              | —               | —                                                      |

La salutation automatique, les messages programmés et les reprises (voir [`usage.md`](usage.md)) nécessitent `autoSend`, donc ils ne fonctionnent que pour Claude aujourd'hui. Une reprise nécessite aussi `usageBanner`, et distingue une réponse coupée d'une réponse terminée grâce au même repère d'une réponse en cours d'écriture (`streamingReply`).

## Gemini et la connexion Google

Google refuse la connexion depuis un navigateur intégré (« Ce navigateur ou cette application ne sont peut-être pas sécurisés »). Dans cette application, les services Claude et ChatGPT envoient un identifiant de navigateur « nettoyé » (sans `Electron/x`), qui passe mieux les contrôles anti-robots. Pour Google, c'est l'inverse : des retours d'expérience d'autres projets Electron indiquent que Google accepte l'identifiant d'Electron laissé tel quel et refuse l'identifiant nettoyé ([exemple](https://github.com/stablyai/orca/issues/11518)).

Le service Gemini utilise donc l'identifiant natif d'Electron (`ua: 'native'` dans `src/main/providers.ts`). C'est **expérimental** : la règle de Google n'est pas documentée et peut changer. Si la connexion échoue quand même :

- ouvre une issue en précisant le message affiché ;
- ou passe `ua` à `'clean'` dans `src/main/providers.ts` pour comparer ;
- les connexions via « Continuer avec Google » dans Claude ou ChatGPT utilisent l'identifiant nettoyé du service et risquent d'être refusées : préfère l'e-mail.

## Limites connues

- Les popups de connexion (domaines listés dans `src/main/providers.ts`, chemins du type `/oauth`, `/authorize`, `/login`) s'ouvrent dans l'app, dans la session du bon compte. Les autres liens s'ouvrent dans le navigateur par défaut. C'est une heuristique : si un lien s'ouvre du mauvais côté, ajuste `COMMON_AUTH_HOSTS` ou le `authHosts` propre à un service (`src/main/providers.ts`) ou `OAUTH_PATH` (`src/main/last-url.ts`).
- Les sites changent sans prévenir : le rendu peut évoluer, mais l'outil lui-même ne dépend d'aucune API.
- Les services peuvent exiger une vérification anti-robot (Cloudflare, par exemple) selon ton réseau.
- Un service que tu ajoutes toi-même (ci-dessus) n'a pas de pilote de recherche propre (`DRIVERS`, dans `src/main/search-drive.ts`, ne couvre que les quatre services intégrés) : le [panneau de recherche globale](usage.md#recherche-globale) cherche quand même dans les autres comptes, mais n'y trouve silencieusement rien, comme s'il n'en avait aucun.
