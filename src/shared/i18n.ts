// Interface translations, shared by the main process (menus, dialogs, context menu) and the
// renderer (sidebar). Shared file: it must not import anything from Node or Electron.
//
// To add a language: add its tag to LOCALES, its name (in its own language) to LOCALE_LABELS,
// then add a `Record<MessageKey, string>` below. TypeScript refuses a translation that misses a
// key.

export const LOCALES = ['en', 'fr'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

/** Name of each language, in itself (never translated: a lost user must still recognize it). */
export const LOCALE_LABELS: Record<Locale, string> = { en: 'English', fr: 'Français' };

export const isLocale = (v: unknown): v is Locale =>
  typeof v === 'string' && (LOCALES as readonly string[]).includes(v);

const en = {
  // sidebar
  'sidebar.accounts': 'Accounts',
  'sidebar.addAccount': '+ Add account',
  'sidebar.resize': 'Resize the sidebar',
  'sidebar.resizeHint': 'Drag, or use the arrow keys; double-click to reset',
  'sidebar.toIcons': 'Collapse the sidebar to icons',
  'sidebar.toHidden': 'Hide the sidebar',
  'sidebar.toFull': 'Show the sidebar',
  'sidebar.addAccountLabel': 'Add an account',
  'account.rename': 'Rename',
  'account.notInGrid': 'Not in the grid: drag it onto the grid to add it',
  'account.delete': 'Delete',
  'account.unread': 'New notification',
  'account.nameLabel': 'Account name',
  'settings.accounts': 'Accounts',
  'settings.accountColor': 'Color of {name}',
  'account.color': 'Color',
  'account.colorOption': 'Color {n}',
  'account.editHint': 'Enter to save · Esc to cancel',
  'switcher.title': 'Switch account',
  'switcher.current': 'Current',
  'switcher.unread': 'Unread',
  'switcher.hint': '{shortcut} to browse · let go to switch · Esc to cancel',
  'filter.label': 'Filter accounts by service',
  'filter.all': 'All',
  'view.label': 'Display',
  'view.list': 'List',
  'view.grouped': 'Grouped',
  'layout.label': 'Layout',
  'layout.single': 'Single',
  'layout.grid': 'Grid',
  'cell.reload': 'Reload',
  'cell.move': 'Drag to rearrange',
  'cell.remove': 'Remove from the grid',
  'grid.resize': 'Resize',
  'grid.resizeHint': 'Drag, or use the arrow keys; double-click to equalize',
  'grid.equalize': 'Equalize sizes',
  'grid.swap': 'Swap',
  'grid.replace': 'Replace',
  'grid.noRoom': 'Not enough room',
  'quota.pillFull': 'Full',
  'quota.pillWarning': '90%+',
  'quota.back': 'back {time}',
  'quota.backAt': 'back at {time}',
  'quota.left': 'in {left}',
  'quota.tooltipFull': '{name} · usage limit reached',
  'quota.tooltipWarning': '{name} · over 90% of the usage limit used',
  'quota.tooltipDetail': '{left} left out of 5 h · resets at {time}',
  'quota.sessionAt': 'resets ≈ {time}',
  'quota.sessionTooltip': '{name} · usage window opened at {start}',
  'quota.sessionTooltipDetail': '{left} left out of 5 h · resets around {time} (estimated)',
  'quota.notifyTitle': 'Usage limit is back',
  'quota.notifyBody': 'Your usage limit has been reset. You can resume your conversation.',
  'scheduled.title': 'Schedule a message · {name}',
  'scheduled.label': 'Message',
  'scheduled.placeholder': 'What to send when the usage window ends',
  'scheduled.target':
    'It is written in the conversation this account is showing now, or in a new one if it shows none.',
  'scheduled.targetChat': 'It is written in the conversation it was scheduled from.',
  'scheduled.targetNewChat': 'It is written in a new conversation.',
  'scheduled.whenAt':
    'Sent once, at about {time}, when the current usage window ends. It goes before the automatic greeting.',
  'scheduled.whenNext':
    'Sent once, when the next usage window Cénacle sees comes to an end (none is open for this account yet).',
  'scheduled.failed': 'The message could not be scheduled.',
  'scheduled.save': 'Schedule',
  'scheduled.cancel': 'Cancel',
  'scheduled.remove': 'Remove',
  'scheduled.open': 'Schedule a message',
  'scheduled.edit': 'Scheduled message',
  'scheduled.badge': 'Scheduled',
  'scheduled.badgeTitle': 'A message will be sent when the usage window ends',
  'scheduled.badgeOpen': 'Scheduled message: edit or cancel',
  'scheduled.menuAt': 'Scheduled · sent around {time}',
  'scheduled.menuNext': 'Scheduled · sent when the next usage window ends',
  'scheduled.modify': 'Edit message…',
  'scheduled.cancelSchedule': 'Cancel scheduling',
  'scheduled.undo': 'Cancelled · Undo',
  'scheduled.undoLabel': 'Scheduling cancelled. Restore the scheduled message',
  'scheduled.sentTitle': 'Scheduled message sent',
  'scheduled.failedBody':
    'The usage window ended but the scheduled message could not be sent ({reason}). It stays scheduled for the next one.',
  'autoGreeting.text': 'Hello',
  'autoGreeting.sentTitle': 'Relaunch sent',
  'autoGreeting.sentBody': 'A new usage window is open, until about {time}.',
  'autoGreeting.sentBodyUnknown': 'A new usage window is open.',
  'autoGreeting.failedTitle': 'Relaunch not sent',
  'autoGreeting.failedBody':
    'The quota has reset but the relaunch message could not be sent ({reason}). The window will start with your next message.',
  'autoGreeting.reason.load-failed': 'the page did not load',
  'autoGreeting.reason.signed-out': 'you are signed out',
  'autoGreeting.reason.no-composer': 'the message box was not found',
  'autoGreeting.reason.not-typed': 'the text did not get into the message box',
  'autoGreeting.reason.not-sent': 'the service did not answer',

  // resource usage panel
  'usage.title': 'Resource usage',
  'usage.close': 'Close',
  'usage.account': 'Account',
  'usage.memory': 'Memory',
  'usage.cpu': 'CPU',
  'usage.notLoaded': 'Not loaded yet',
  'usage.shared': 'Shared',
  'usage.total': 'Total',
  'usage.note': 'Approximate. Shared: interface, graphics, network and frames from other sites.',

  // settings panel
  'settings.title': 'Settings',
  'settings.language': 'Language',
  'settings.theme': 'Theme',
  'settings.system': 'System',
  'settings.themeLight': 'Light',
  'settings.themeDark': 'Dark',
  'settings.close': 'Close',
  'settings.sidebar': 'Sidebar',
  'settings.sidebarFull': 'Full',
  'settings.sidebarIcons': 'Icons',
  'settings.sidebarHidden': 'Hidden',
  'settings.sidebarShortcut': 'Shortcut to switch the sidebar mode',
  'settings.sidebarShortcutHint': 'Each press goes to the next mode: full, icons, hidden.',
  'settings.layoutShortcut': 'Shortcut to switch the layout',
  'settings.layoutShortcutHint': 'Each press switches between a single account and the grid.',
  'settings.switcherShortcut': 'Shortcut to switch accounts',
  'settings.switcherShortcutHint':
    'Hold its keys to see every account: press it again to move, let go to switch. A quick press goes straight to the next account; with Shift added, to the previous one.',
  'settings.switcherOrder': 'Order when switching accounts',
  'settings.switcherOrderRecent': 'Most recent first',
  'settings.switcherOrderList': 'List and grid order',
  'settings.switcherOrderRecentHint':
    'Goes to the account used just before; a second press comes back. With Shift added, to the one used the longest ago.',
  'settings.switcherOrderListHint':
    'Goes through the accounts as in the sidebar, or in the grid from left to right and top to bottom.',
  'settings.wake': 'Wake the Mac (experimental)',
  'settings.wakeLabel': 'Wake the Mac from sleep at the end of a usage window',
  'settings.wakeHint':
    'So that a scheduled message or a greeting goes out even while the Mac sleeps. The first time, macOS asks for your administrator password to allow it; nothing else is asked afterwards.',
  'settings.wakeAt': 'Next wake: {time}',
  'settings.wakeNone': 'No wake planned: no account has a window to wait for.',
  'settings.wakeMissing':
    'The permission is no longer in place. Turn the setting off and on again.',
  'settings.wakeCancelled': 'The password prompt was closed: the Mac will not be woken.',
  'settings.wakeFailed': 'The permission could not be put in place.',
  'settings.wakeRemove': 'Remove the permission',
  'relaunch.label': 'Relaunch',
  'relaunch.turnOn': 'Turn on automatic relaunch',
  'relaunch.turnOff':
    'Automatic relaunch is on. As soon as the quota resets, a short message starts the count again. Click to turn it off',
  'relaunch.mark': 'Automatic relaunch is on',
  'settings.autoGreeting': 'Automatic relaunch',
  'settings.autoGreetingLabel': 'Relaunch when the quota resets',
  'settings.autoGreetingHint':
    'As soon as the quota resets, sends a short message (“Hello”) to start the count again. Always the same conversation, written from a hidden page.',
  'settings.shortcutChange': 'Change',
  'settings.shortcutReset': 'Restore the default shortcut',
  'settings.shortcutRecording': 'Press the new shortcut… (Esc to cancel)',
  'settings.shortcutInvalid': 'Add a modifier key (Ctrl, Alt or ⌘) to the key',
  'settings.shortcutTaken': '{shortcut} is already used by the application',

  // global search
  'search.placeholder': 'Search all spaces…',
  'search.close': 'Close search',
  'search.empty': 'No results in your spaces for “{query}”',
  'search.hintNavigate': 'Browse',
  'search.hintOpen': 'Open',
  'search.hintClose': 'Close',

  // delete confirmation
  'dialog.deleteTitle': 'Delete “{name}”?',
  'dialog.deleteDetail':
    'This account’s session (sign-in, cookies, local data) will be erased from this app. The account itself, at the service, is not affected.',
  'dialog.delete': 'Delete',
  'dialog.cancel': 'Cancel',

  // application menu
  'menu.file': 'File',
  'menu.settings': 'Settings',
  'menu.accounts': 'Accounts',
  'menu.newAccount': 'New account',
  'menu.nextAccount': 'Next account',
  'menu.previousAccount': 'Previous account',
  'menu.recentAccount': 'Last used account',
  'menu.oldestAccount': 'Least recently used account',
  'menu.reloadActive': 'Reload the active account',
  'menu.view': 'View',
  'menu.search': 'Search all spaces…',
  'menu.showSingle': 'Show a single account',
  'menu.showGrid': 'Show as a grid',
  'menu.sidebar': 'Sidebar',
  'menu.sidebarFull': 'Full',
  'menu.sidebarIcons': 'Icons only',
  'menu.sidebarHidden': 'Hidden',
  'menu.cycleSidebar': 'Switch the sidebar mode',
  'menu.equalizeGrid': 'Equalize cell sizes',
  'menu.resetGrid': 'Reset the grid',
  'menu.zoomIn': 'Zoom in',
  'menu.zoomOut': 'Zoom out',
  'menu.actualSize': 'Actual size',
  'menu.maximizeWindow': 'Maximize window',
  'menu.development': 'Development',
  'menu.devTools': 'Developer tools (active account)',
  'menu.resourceUsage': 'Resource usage',

  // right-click menu
  'context.noSuggestion': 'No suggestion',
  'context.addToDictionary': 'Add to dictionary',
  'context.openLink': 'Open link in browser',
  'context.copyLink': 'Copy link address',
  'context.copyImage': 'Copy image',
  'context.undo': 'Undo',
  'context.redo': 'Redo',
  'context.cut': 'Cut',
  'context.copy': 'Copy',
  'context.paste': 'Paste',
  'context.pasteMatchStyle': 'Paste and match style',
  'context.selectAll': 'Select all',
  'context.inspect': 'Inspect element',

  // notification test (see src/main/notification-test.ts)
  'menu.testNotifications': 'Test notifications…',
  'notifTest.title': 'Notification test',
  'notifTest.nativeLabel': 'System notification (app):',
  'notifTest.webLabel': 'Web notification (active account):',
  'notifTest.native.show': 'shown ✓',
  'notifTest.native.timeout': 'no answer after 5 s: check whether a banner appeared',
  'notifTest.native.unsupported': 'not supported on this system',
  'notifTest.nativeFailed': 'refused by the system ({error})',
  'notifTest.web.show': 'shown ✓',
  'notifTest.web.error': 'refused',
  'notifTest.web.timeout': 'no event after 5 s: check whether a banner appeared',
  'notifTest.web.throw': 'could not be created ({error})',
  'notifTest.web.unavailable': 'not available in this page',
  'notifTest.permission': 'permission: {permission}',
  'notifTest.webNone': 'no account page to test',
  'notifTest.hintSigning':
    'On macOS, the system only displays notifications of a signed app (an ad-hoc signature is enough). See “Testing notifications on macOS” in CONTRIBUTING.md.',

  // search DOM capture (see src/main/search-capture.ts) — dev builds only, temporary tool
  'menu.captureSearchDom': 'Capture search DOM (dev)…',
  'searchCapture.title': 'Search DOM capture',
  'searchCapture.noAccount': 'No account page to capture.',
  'searchCapture.notFound':
    'No search panel found with the known selectors. Open DevTools (⌘⌥I / Ctrl+Alt+I), right-click the results list → Inspect, then in the console run: copy($0)',
  'searchCapture.ok':
    '{provider}: {length} characters copied to the clipboard, and saved to:\n{path}\n\nPaste the clipboard content in the chat.',

  // send requests capture (see src/main/send-capture.ts) — dev builds only
  'menu.captureSendRequests': 'Capture send requests (dev)…',
  'sendCapture.title': 'Send requests capture',
  'sendCapture.noAccount': 'No account page to capture.',
  'sendCapture.none':
    'No POST request seen in this account’s page since the last capture (or since it was opened). Send a message from the page, then try again.',
  'sendCapture.found':
    '{count} POST requests since the last capture, {recognized} taken for a message sent.\n\nThe list is copied to the clipboard, and saved to:\n{path}',
  'sendCapture.notFound':
    '{count} POST requests, none taken for a message sent: the way the service takes a message has probably changed. Paste the list in the chat to adjust `sentMessage` in providers.ts.\n\nThe list is copied to the clipboard, and saved to:\n{path}',

  // conversation DOM capture (see src/main/dom-capture.ts) — dev builds only
  'menu.captureConversationDom': 'Capture conversation DOM (dev)…',
  'domCapture.title': 'Conversation DOM capture',
  'domCapture.noAccount': 'No account page to capture.',
  'domCapture.notFound': 'Nothing to capture in this page.',
  'domCapture.ok':
    '{provider}: {length} characters copied to the clipboard, and saved to:\n{path}\n\nTexts are cut to 40 characters. Use a short test conversation, and paste the clipboard content in the chat.',
  'domCapture.okTruncated':
    '{provider}: the page is large, the first {length} characters were copied to the clipboard, and saved to:\n{path}\n\nTexts are cut to 40 characters. Try again from a shorter test conversation.',

  // live search diagnosis (see src/main/search-diagnose.ts) — dev builds only, fully automatic:
  // every account with a known search is tested on its own, no account to pick and nothing to
  // copy first.
  'menu.diagnoseSearch': 'Diagnose search (dev)…',
  'searchDiagnose.title': 'Search diagnosis',
  'searchDiagnose.noAccount': 'No account with a known search to diagnose.',
  'searchDiagnose.running':
    'A diagnosis is already running: wait for it to finish, then try again.',
  'searchDiagnose.ok':
    '{count} account(s) diagnosed, every page hidden for the whole run (the same condition the live search panel puts them under). Copied to the clipboard, and saved to:\n{path}\n\nPaste the clipboard content in the chat.',

  // test message sent from a hidden window (see src/main/auto-send.ts) — dev builds only
  'menu.sendTestMessage': 'Send test message (dev)…',
  'sendTest.title': 'Send a test message',
  'sendTest.noAccount': 'No account page to send from.',
  'sendTest.unsupported': 'Sending from a hidden window is not set up for {provider}.',
  'sendTest.confirm':
    'This sends “{text}” in a new conversation of {name}, from a window you do not see. It uses a message of that account’s usage limit.',
  'sendTest.send': 'Send',
  'sendTest.cancel': 'Cancel',
  'sendTest.ok':
    '{name}: the message was sent, the reply started after {seconds} s and finished.\n\nConversation:\n{url}',
  'sendTest.okUnfinished':
    '{name}: the message was sent and the reply started after {seconds} s. It was still being written when the hidden window was closed.\n\nConversation:\n{url}',
  'sendTest.failed.load-failed': 'The page did not load. Check the connection and try again.',
  'sendTest.failed.signed-out': 'The account is signed out: sign in from its page first.',
  'sendTest.failed.no-composer':
    'The message box was not found in the page: the service’s markup has probably changed. Capture the conversation DOM and adjust `autoSend.composer` in providers.ts.',
  'sendTest.failed.not-typed': 'The text did not get into the message box.',
  'sendTest.failed.not-sent':
    'The message was typed but no reply started: it was refused (limit reached, conversation full) or lost.',
} as const;

export type MessageKey = keyof typeof en;

const fr: Record<MessageKey, string> = {
  'sidebar.accounts': 'Comptes',
  'sidebar.addAccount': '+ Ajouter un compte',
  'sidebar.resize': 'Redimensionner la barre latérale',
  'sidebar.resizeHint': 'Glisser, ou flèches du clavier ; double-clic pour réinitialiser',
  'sidebar.toIcons': 'Réduire la barre latérale aux icônes',
  'sidebar.toHidden': 'Masquer la barre latérale',
  'sidebar.toFull': 'Afficher la barre latérale',
  'sidebar.addAccountLabel': 'Ajouter un compte',
  'account.rename': 'Renommer',
  'account.notInGrid': 'Hors de la grille : glisse-le sur une case pour l’ajouter',
  'account.delete': 'Supprimer',
  'account.unread': 'Nouvelle notification',
  'account.nameLabel': 'Nom du compte',
  'settings.accounts': 'Comptes',
  'settings.accountColor': 'Couleur de {name}',
  'account.color': 'Couleur',
  'account.colorOption': 'Couleur {n}',
  'account.editHint': 'Entrée pour valider · Échap pour annuler',
  'switcher.title': 'Changer de compte',
  'switcher.current': 'Actuel',
  'switcher.unread': 'Non lu',
  'switcher.hint': '{shortcut} pour parcourir · relâcher pour changer · Échap pour annuler',
  'filter.label': 'Filtrer les comptes par service',
  'filter.all': 'Tous',
  'view.label': 'Affichage',
  'view.list': 'Liste',
  'view.grouped': 'Groupé',
  'layout.label': 'Mise en page',
  'layout.single': 'Un seul',
  'layout.grid': 'Grille',
  'cell.reload': 'Recharger',
  'cell.move': 'Glisser pour réorganiser',
  'cell.remove': 'Retirer de la grille',
  'grid.resize': 'Redimensionner',
  'grid.resizeHint': 'Glisser, ou flèches du clavier ; double-clic pour égaliser',
  'grid.equalize': 'Égaliser les tailles',
  'grid.swap': 'Échanger',
  'grid.replace': 'Remplacer',
  'grid.noRoom': 'Pas assez de place',
  'quota.pillFull': 'Plein',
  'quota.pillWarning': '90 %+',
  'quota.back': 'retour {time}',
  'quota.backAt': 'retour à {time}',
  'quota.left': 'dans {left}',
  'quota.tooltipFull': '{name} · limite d’utilisation atteinte',
  'quota.tooltipWarning': '{name} · plus de 90 % de la limite d’utilisation consommés',
  'quota.tooltipDetail': '{left} restantes sur 5 h · réinitialisation à {time}',
  'quota.sessionAt': 'réinit. ≈ {time}',
  'quota.sessionTooltip': '{name} · fenêtre d’utilisation ouverte à {start}',
  'quota.sessionTooltipDetail': '{left} restantes sur 5 h · réinitialisation vers {time} (estimée)',
  'quota.notifyTitle': 'Quota de retour',
  'quota.notifyBody':
    'Votre limite d’utilisation a été réinitialisée. Vous pouvez reprendre la conversation.',
  'scheduled.title': 'Programmer un message · {name}',
  'scheduled.label': 'Message',
  'scheduled.placeholder': 'Ce qui sera envoyé à la fin de la fenêtre d’utilisation',
  'scheduled.target':
    'Il est écrit dans la discussion que ce compte affiche maintenant, ou dans une nouvelle s’il n’en affiche aucune.',
  'scheduled.targetChat': 'Il est écrit dans la discussion d’où il a été programmé.',
  'scheduled.targetNewChat': 'Il est écrit dans une nouvelle discussion.',
  'scheduled.whenAt':
    'Envoyé une fois, vers {time}, à la fin de la fenêtre d’utilisation en cours. Il passe avant le bonjour automatique.',
  'scheduled.whenNext':
    'Envoyé une fois, à la fin de la prochaine fenêtre d’utilisation que Cénacle verra (aucune n’est ouverte pour ce compte).',
  'scheduled.failed': 'Le message n’a pas pu être programmé.',
  'scheduled.save': 'Programmer',
  'scheduled.cancel': 'Annuler',
  'scheduled.remove': 'Supprimer',
  'scheduled.open': 'Programmer un message',
  'scheduled.edit': 'Message programmé',
  'scheduled.badge': 'Programmé',
  'scheduled.badgeTitle': 'Un message sera envoyé à la fin de la fenêtre d’utilisation',
  'scheduled.badgeOpen': 'Message programmé : modifier ou annuler',
  'scheduled.menuAt': 'Programmé · envoi vers {time}',
  'scheduled.menuNext': 'Programmé · envoi à la fin de la prochaine fenêtre',
  'scheduled.modify': 'Modifier le message…',
  'scheduled.cancelSchedule': 'Annuler la programmation',
  'scheduled.undo': 'Annulé · Rétablir',
  'scheduled.undoLabel': 'Programmation annulée. Rétablir le message programmé',
  'scheduled.sentTitle': 'Message programmé envoyé',
  'scheduled.failedBody':
    'La fenêtre d’utilisation est terminée mais le message programmé n’a pas pu être envoyé ({reason}). Il reste programmé pour la suivante.',
  'autoGreeting.text': 'Bonjour',
  'autoGreeting.sentTitle': 'Relance envoyée',
  'autoGreeting.sentBody':
    'Une nouvelle fenêtre d’utilisation est ouverte, jusqu’à environ {time}.',
  'autoGreeting.sentBodyUnknown': 'Une nouvelle fenêtre d’utilisation est ouverte.',
  'autoGreeting.failedTitle': 'Relance impossible',
  'autoGreeting.failedBody':
    'Le quota est réinitialisé mais le message de relance n’a pas pu être envoyé ({reason}). La fenêtre redémarrera à votre prochain message.',
  'autoGreeting.reason.load-failed': 'la page ne s’est pas chargée',
  'autoGreeting.reason.signed-out': 'vous êtes déconnecté',
  'autoGreeting.reason.no-composer': 'la zone de message est introuvable',
  'autoGreeting.reason.not-typed': 'le texte n’est pas arrivé dans la zone de message',
  'autoGreeting.reason.not-sent': 'le service n’a pas répondu',

  'usage.title': 'Utilisation des ressources',
  'usage.close': 'Fermer',
  'usage.account': 'Compte',
  'usage.memory': 'Mémoire',
  'usage.cpu': 'CPU',
  'usage.notLoaded': 'Pas encore chargé',
  'usage.shared': 'Commun',
  'usage.total': 'Total',
  'usage.note':
    'Approximatif. Commun : interface, graphismes, réseau et cadres issus d’autres sites.',

  'settings.title': 'Paramètres',
  'settings.language': 'Langue',
  'settings.theme': 'Thème',
  'settings.system': 'Système',
  'settings.themeLight': 'Clair',
  'settings.themeDark': 'Sombre',
  'settings.close': 'Fermer',
  'settings.sidebar': 'Barre latérale',
  'settings.sidebarFull': 'Complète',
  'settings.sidebarIcons': 'Icônes',
  'settings.sidebarHidden': 'Masquée',
  'settings.sidebarShortcut': 'Raccourci pour changer de mode',
  'settings.sidebarShortcutHint': 'Chaque appui passe au mode suivant : complète, icônes, masquée.',
  'settings.layoutShortcut': 'Raccourci pour changer de disposition',
  'settings.layoutShortcutHint': 'Chaque appui bascule entre un seul compte et la grille.',
  'settings.switcherShortcut': 'Raccourci pour changer de compte',
  'settings.switcherShortcutHint':
    'Maintiens ses touches pour voir tous les comptes : appuie à nouveau pour avancer, relâche pour changer. Un appui rapide passe directement au compte suivant ; avec Maj ajouté, au compte précédent.',
  'settings.switcherOrder': 'Ordre au changement de compte',
  'settings.switcherOrderRecent': 'Plus récent d’abord',
  'settings.switcherOrderList': 'Ordre de la liste et de la grille',
  'settings.switcherOrderRecentHint':
    'Va au compte utilisé juste avant ; un second appui revient au point de départ. Avec Maj ajouté, va à celui utilisé le plus anciennement.',
  'settings.switcherOrderListHint':
    'Parcourt les comptes comme dans la barre latérale, ou dans la grille de gauche à droite et de haut en bas.',
  'settings.wake': 'Réveil du Mac (expérimental)',
  'settings.wakeLabel': 'Réveiller le Mac de veille à la fin d’une fenêtre d’utilisation',
  'settings.wakeHint':
    'Pour qu’un message programmé ou un bonjour parte même quand le Mac dort. La première fois, macOS demande ton mot de passe administrateur pour l’autoriser ; plus rien ensuite.',
  'settings.wakeAt': 'Prochain réveil : {time}',
  'settings.wakeNone': 'Aucun réveil prévu : aucun compte n’a de fenêtre à attendre.',
  'settings.wakeMissing': 'L’autorisation n’est plus en place. Désactive puis réactive le réglage.',
  'settings.wakeCancelled':
    'La demande de mot de passe a été fermée : le Mac ne sera pas réveillé.',
  'settings.wakeFailed': 'L’autorisation n’a pas pu être mise en place.',
  'settings.wakeRemove': 'Retirer l’autorisation',
  'relaunch.label': 'Relance',
  'relaunch.turnOn': 'Activer la relance automatique',
  'relaunch.turnOff':
    'Relance automatique activée. Dès que le quota est réinitialisé, un court message relance le décompte. Cliquer pour la désactiver',
  'relaunch.mark': 'Relance automatique activée',
  'settings.autoGreeting': 'Relance automatique',
  'settings.autoGreetingLabel': 'Relancer à la réinitialisation du quota',
  'settings.autoGreetingHint':
    'Dès que le quota est réinitialisé, envoie un court message (« Bonjour ») pour relancer le décompte. Toujours la même conversation, écrite depuis une page cachée.',
  'settings.shortcutChange': 'Modifier',
  'settings.shortcutReset': 'Rétablir le raccourci par défaut',
  'settings.shortcutRecording': 'Appuyez sur le nouveau raccourci… (Échap pour annuler)',
  'settings.shortcutInvalid': 'Ajoutez une touche de modification (Ctrl, Alt ou ⌘) à la touche',
  'settings.shortcutTaken': '{shortcut} est déjà utilisé par l’application',

  'search.placeholder': 'Rechercher dans tous les espaces…',
  'search.close': 'Fermer la recherche',
  'search.empty': 'Aucun résultat sur tes espaces pour « {query} »',
  'search.hintNavigate': 'Parcourir',
  'search.hintOpen': 'Ouvrir',
  'search.hintClose': 'Fermer',

  'dialog.deleteTitle': 'Supprimer « {name} » ?',
  'dialog.deleteDetail':
    'La session de ce compte (connexion, cookies, données locales) sera effacée de cet outil. Le compte lui-même, chez le service, n’est pas touché.',
  'dialog.delete': 'Supprimer',
  'dialog.cancel': 'Annuler',

  'menu.file': 'Fichier',
  'menu.settings': 'Paramètres',
  'menu.accounts': 'Comptes',
  'menu.newAccount': 'Nouveau compte',
  'menu.nextAccount': 'Compte suivant',
  'menu.previousAccount': 'Compte précédent',
  'menu.recentAccount': 'Dernier compte utilisé',
  'menu.oldestAccount': 'Compte utilisé le plus anciennement',
  'menu.reloadActive': 'Recharger le compte actif',
  'menu.view': 'Affichage',
  'menu.search': 'Rechercher dans tous les espaces…',
  'menu.showSingle': 'Afficher un seul compte',
  'menu.showGrid': 'Afficher en grille',
  'menu.sidebar': 'Barre latérale',
  'menu.sidebarFull': 'Complète',
  'menu.sidebarIcons': 'Icônes seules',
  'menu.sidebarHidden': 'Masquée',
  'menu.cycleSidebar': 'Changer le mode de la barre latérale',
  'menu.equalizeGrid': 'Égaliser la taille des cases',
  'menu.resetGrid': 'Réinitialiser la grille',
  'menu.zoomIn': 'Zoom avant',
  'menu.zoomOut': 'Zoom arrière',
  'menu.actualSize': 'Taille réelle',
  'menu.maximizeWindow': 'Agrandir la fenêtre',
  'menu.development': 'Développement',
  'menu.devTools': 'Outils de développement (compte actif)',
  'menu.resourceUsage': 'Utilisation des ressources',

  'context.noSuggestion': 'Aucune suggestion',
  'context.addToDictionary': 'Ajouter au dictionnaire',
  'context.openLink': 'Ouvrir le lien dans le navigateur',
  'context.copyLink': 'Copier l’adresse du lien',
  'context.copyImage': 'Copier l’image',
  'context.undo': 'Annuler',
  'context.redo': 'Rétablir',
  'context.cut': 'Couper',
  'context.copy': 'Copier',
  'context.paste': 'Coller',
  'context.pasteMatchStyle': 'Coller sans mise en forme',
  'context.selectAll': 'Tout sélectionner',
  'context.inspect': 'Inspecter l’élément',

  'menu.testNotifications': 'Tester les notifications…',
  'notifTest.title': 'Test des notifications',
  'notifTest.nativeLabel': 'Notification système (app) :',
  'notifTest.webLabel': 'Notification web (compte actif) :',
  'notifTest.native.show': 'affichée ✓',
  'notifTest.native.timeout': 'pas de réponse après 5 s : vérifie si une bannière est apparue',
  'notifTest.native.unsupported': 'non prise en charge sur ce système',
  'notifTest.nativeFailed': 'refusée par le système ({error})',
  'notifTest.web.show': 'affichée ✓',
  'notifTest.web.error': 'refusée',
  'notifTest.web.timeout': 'aucun événement après 5 s : vérifie si une bannière est apparue',
  'notifTest.web.throw': 'impossible à créer ({error})',
  'notifTest.web.unavailable': 'indisponible dans cette page',
  'notifTest.permission': 'permission : {permission}',
  'notifTest.webNone': 'aucune page de compte à tester',
  'notifTest.hintSigning':
    'Sur macOS, le système n’affiche que les notifications d’une app signée (une signature ad hoc suffit). Voir « Testing notifications on macOS » dans CONTRIBUTING.md.',

  'menu.captureSearchDom': 'Capturer le DOM de recherche (dev)…',
  'searchCapture.title': 'Capture du DOM de recherche',
  'searchCapture.noAccount': 'Aucune page de compte à capturer.',
  'searchCapture.notFound':
    'Aucun panneau de recherche trouvé avec les sélecteurs connus. Ouvre les DevTools (⌘⌥I / Ctrl+Alt+I), clic droit sur la liste de résultats → Inspecter, puis dans la console lance : copy($0)',
  'searchCapture.ok':
    '{provider} : {length} caractères copiés dans le presse-papiers, et enregistrés dans :\n{path}\n\nColle le contenu du presse-papiers dans le chat.',

  'menu.captureSendRequests': 'Capturer les requêtes d’envoi (dev)…',
  'sendCapture.title': 'Capture des requêtes d’envoi',
  'sendCapture.noAccount': 'Aucune page de compte à capturer.',
  'sendCapture.none':
    'Aucune requête POST vue dans la page de ce compte depuis la dernière capture (ou depuis son ouverture). Envoie un message depuis la page, puis réessaie.',
  'sendCapture.found':
    '{count} requêtes POST depuis la dernière capture, {recognized} prises pour un message envoyé.\n\nLa liste est copiée dans le presse-papiers, et enregistrée dans :\n{path}',
  'sendCapture.notFound':
    '{count} requêtes POST, aucune prise pour un message envoyé : la façon dont le service reçoit un message a sans doute changé. Colle la liste dans le chat pour ajuster `sentMessage` dans providers.ts.\n\nLa liste est copiée dans le presse-papiers, et enregistrée dans :\n{path}',

  'menu.captureConversationDom': 'Capturer le DOM de la conversation (dev)…',
  'domCapture.title': 'Capture du DOM de la conversation',
  'domCapture.noAccount': 'Aucune page de compte à capturer.',
  'domCapture.notFound': 'Rien à capturer dans cette page.',
  'domCapture.ok':
    '{provider} : {length} caractères copiés dans le presse-papiers, et enregistrés dans :\n{path}\n\nLes textes sont coupés à 40 caractères. Utilise une courte conversation de test, et colle le contenu du presse-papiers dans le chat.',
  'domCapture.okTruncated':
    '{provider} : la page est grande, les {length} premiers caractères ont été copiés dans le presse-papiers, et enregistrés dans :\n{path}\n\nLes textes sont coupés à 40 caractères. Réessaie depuis une conversation de test plus courte.',

  // diagnostic de recherche en direct (voir src/main/search-diagnose.ts) — builds de dev
  // uniquement, entièrement automatique : chaque compte avec une recherche connue est testé tout
  // seul, sans compte à choisir ni rien à copier d'abord.
  'menu.diagnoseSearch': 'Diagnostiquer la recherche (dev)…',
  'searchDiagnose.title': 'Diagnostic de recherche',
  'searchDiagnose.noAccount': 'Aucun compte avec une recherche connue à diagnostiquer.',
  'searchDiagnose.running':
    'Un diagnostic est déjà en cours : attends qu’il se termine, puis réessaie.',
  'searchDiagnose.ok':
    '{count} compte(s) diagnostiqué(s), chaque page étant cachée pendant toute la durée (la même condition que la recherche globale leur impose). Copié dans le presse-papiers, et enregistré dans :\n{path}\n\nColle le contenu du presse-papiers dans la conversation.',

  // message de test envoyé depuis une fenêtre cachée (voir src/main/auto-send.ts) — builds de dev uniquement
  'menu.sendTestMessage': 'Envoyer un message de test (dev)…',
  'sendTest.title': 'Envoyer un message de test',
  'sendTest.noAccount': 'Aucune page de compte depuis laquelle envoyer.',
  'sendTest.unsupported': 'L’envoi depuis une fenêtre cachée n’est pas prévu pour {provider}.',
  'sendTest.confirm':
    'Ceci envoie « {text} » dans une nouvelle conversation de {name}, depuis une fenêtre que tu ne vois pas. Cela consomme un message de la limite d’utilisation de ce compte.',
  'sendTest.send': 'Envoyer',
  'sendTest.cancel': 'Annuler',
  'sendTest.ok':
    '{name} : le message est parti, la réponse a démarré après {seconds} s et s’est terminée.\n\nConversation :\n{url}',
  'sendTest.okUnfinished':
    '{name} : le message est parti et la réponse a démarré après {seconds} s. Elle s’écrivait encore quand la fenêtre cachée a été fermée.\n\nConversation :\n{url}',
  'sendTest.failed.load-failed': 'La page ne s’est pas chargée. Vérifie la connexion et réessaie.',
  'sendTest.failed.signed-out': 'Le compte est déconnecté : connecte-toi d’abord depuis sa page.',
  'sendTest.failed.no-composer':
    'Le champ de saisie est introuvable dans la page : le balisage du service a sans doute changé. Capture le DOM de la conversation et ajuste `autoSend.composer` dans providers.ts.',
  'sendTest.failed.not-typed': 'Le texte n’est pas entré dans le champ de saisie.',
  'sendTest.failed.not-sent':
    'Le message a été saisi mais aucune réponse n’a démarré : il a été refusé (limite atteinte, conversation pleine) ou perdu.',
};

export const messages: Record<Locale, Record<MessageKey, string>> = { en, fr };

/** Picks the interface language from a system language tag ("fr-FR", "en_US"…). */
export function resolveLocale(tag: string | undefined): Locale {
  const base = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  return LOCALES.find((l) => l === base) ?? DEFAULT_LOCALE;
}

export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

/** A `t(key, { name })` function for a language; `{name}` in a message is replaced. */
export function translator(locale: Locale): Translate {
  const table = messages[locale];
  return (key, params) =>
    table[key].replace(/\{(\w+)\}/g, (whole, name: string) =>
      params && name in params ? String(params[name]) : whole
    );
}
