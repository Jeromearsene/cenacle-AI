// Texts of the showcase page. English is the reference: index.html carries the same English
// texts, so the page still reads correctly if this script does not run.
export const messages = {
  en: {
    titleTag: 'Cénacle: all your AI assistants in a single window',
    metaDesc:
      'Use several Claude, ChatGPT, Gemini and Perplexity accounts in a single window, each with its own isolated session. Free, unofficial, for macOS, Windows and Linux.',
    ogDesc: 'All your AI assistants, side by side, in a single window.',
    ogAlt: 'Cénacle: several AI accounts, one single window, with the grid of accounts on screen',
    skip: 'Skip to content',
    navLabel: 'Main navigation',
    navFeatures: 'Features',
    navPrivacy: 'Privacy',
    navDownload: 'Download',
    navFaq: 'FAQ',

    // Header
    githubStars: 'GitHub repository: {n} stars',
    githubPlain: 'GitHub repository',
    starsCount: '{n} stars',
    starsOne: '{n} star',
    langLabel: 'Language',
    themeLabel: 'Theme',
    themeAuto: 'Automatic theme',
    themeLight: 'Light theme',
    themeDark: 'Dark theme',

    // Hero
    badge: 'Free · No telemetry · Unofficial project',
    h1a: 'Several AI accounts.',
    h1b: 'One single window.',
    lead: 'Every account keeps its own isolated session. Switch between them with a shortcut, or show them all in a grid.',
    dlFor: 'Download for {os}',
    dlGeneric: 'Download Cénacle',
    dlMobile: 'Send the link to your computer',
    metaMac: 'Apple Silicon · .dmg',
    metaWin: '.exe · 64-bit',
    metaLinux: 'AppImage · 64-bit',
    metaGeneric: 'macOS, Windows and Linux',
    metaMobile: 'Cénacle is a desktop app',
    otherMac: 'Windows, Linux, Intel Mac, Homebrew',
    otherWin: 'macOS, Linux, other options',
    otherLinux: 'macOS, Windows, other options',
    otherGeneric: 'All downloads',
    linkCopied: 'Link copied',
    providersLabel: 'Supported services',
    providersWith: 'Works with',
    providersMore: 'and yours',
    previewAlt: 'Cénacle with three accounts side by side in grid mode: Claude, ChatGPT and Gemini',
    pin1: 'One account = one isolated session: nothing is shared between them',
    pin2: 'Drag and drop an account to move it or swap two cells',
    pin3: 'All your services side by side, each with its own color',

    // Screenshots carousel
    shotsTitle: 'All your accounts at a glance',
    shotsTabs: 'Cénacle previews',
    shot1t: 'Arrange them in a grid',
    shot1d:
      'Drag and drop accounts to build rows and columns. Save the layouts you use and switch between them.',
    shot1a:
      'Cénacle while an account is dragged: the target cell is highlighted and offers to swap the two',
    shot1v:
      'Animation: three accounts side by side, then one dragged to the bottom right and resized',
    tourTitle: 'A tour of the app',
    tourIntro:
      'One minute: accounts, shortcuts, the grid, usage limits, the search, the sidebar and the settings.',
    tourLabel: 'Video without sound: a tour of Cénacle with demo conversations',
    shot2t: 'Know when a Claude account is back',
    shot2d:
      'When Claude shows a limit, the account gets a pill, its return time and an hourglass bar. A notification tells you.',
    shot2a:
      'Cénacle with a Claude account at its limit: “Full · back at” pill in the sidebar and in the cell header',
    shot2lens:
      'Zoom on the sidebar: Claude account, “Full” pill, return time, time left and hourglass bar',
    shot3t: 'Jump from one to the other',
    shot3d: 'One shortcut per account (⌘1 to ⌘9), or every account at once in the grid.',
    shot3a: 'Cénacle with three accounts side by side in grid mode',
    pause: 'Pause',
    play: 'Play',
    pauseAria: 'Pause the automatic slideshow',
    playAria: 'Resume the automatic slideshow',
    shotsHint: 'Automatic slideshow, paused on hover. Off if you reduce motion.',
    enlarge: 'Enlarge',
    close: 'Close',

    // Features
    featuresTitle: 'Built to juggle several accounts',
    featuresIntro:
      'Everything you need to work with several assistants, with no tabs or browser profiles to manage.',
    f1t: 'Each account has its own session',
    f1: 'Separate cookies and local storage: two accounts of the same service never see each other, and sessions are kept between launches.',
    f2t: 'Know when a Claude account is back',
    f2: 'When Claude shows a limit, the account gets a pill, its return time and an hourglass bar. A notification tells you, and a cut-off answer can be resumed when the quota is back.',
    f3t: 'A grid you arrange yourself',
    f3: 'Drag and drop accounts to build rows and columns, swap them, resize them. Save several layouts and call one back with a shortcut.',
    f4t: 'Always on the right account',
    f4: '⌘1 to ⌘9 (Ctrl+1 to 9 elsewhere) to switch accounts, Ctrl+Tab to cycle. Claude’s notifications (conversation title, start of the reply) carry the account name and color; a click brings the app back on the right one.',
    ill1: 'Cookies · storage',
    ill1a: 'Personal · Claude',
    ill1b: 'Work · Claude',
    ill2a: 'Limit reached',
    ill2b: 'Back at 6:00 AM',
    ill2pill: 'Full · 6:00 AM',
    ill3a: 'Personal',
    ill3b: 'Work',
    ill4a: 'Personal · Trip plan',
    ill4b: 'Work · Weekly report',
    ill4c: 'Here is a three-day plan, starting with the old town and its market.',
    ill4d: 'The report is ready: three points to share before Friday.',
    alsoTitle: 'And also',
    a1t: '4 services, and yours',
    a1: 'Claude, ChatGPT, Gemini, Perplexity. Another service is a single entry in the code.',
    a2t: 'Groups and filters',
    a2: 'Group accounts under their service and filter the sidebar to see just one.',
    a3t: 'Limited permissions',
    a3: 'Notifications, copy and paste, full screen and the microphone. Camera, screen capture and location are refused.',
    a4t: 'Usage per account',
    a4: 'The Development menu shows the memory and CPU of each account, refreshed every 2 seconds.',
    a5t: 'Pin a conversation',
    a5: 'Keep a single conversation from an account pinned to the sidebar, and drag it onto the grid like an account.',

    // Privacy
    privacyEyebrow: 'Privacy',
    privacyTitle: 'Your conversations never go through us',
    privacyOnComputer: 'on your computer',
    privacyDirect: 'Direct',
    privacyService: 'the service’s website',
    privacyNoServer: 'No Cénacle server in between, no telemetry.',
    privacy1: 'No usage analytics, no collection of conversations.',
    privacy2: 'You sign in directly on each service’s website, as in a browser.',
    privacy3: 'The only connections outside the services: the update check on GitHub.',
    privacyLink: 'Read the details: privacy and permissions',

    // FAQ
    faqTitle: 'Frequently asked questions',
    q1: 'How is it different from browser tabs or profiles?',
    a1faq:
      'Browser tabs share a single session: you cannot stay signed in to two Claude or two ChatGPT accounts at once, short of juggling profiles and windows. Cénacle brings several accounts (Claude, ChatGPT, Gemini…) together in a single interface, each with its own isolated session.',
    q2: 'Is Cénacle free?',
    a2faq:
      'Yes. The source code is public (CC BY-NC-SA 4.0 license) and the project is built in spare time. Donations are optional.',
    q3: 'Why do macOS and Windows show a warning?',
    a3faq:
      'The installers are not code-signed yet. macOS blocks the first launch of a downloaded .dmg and Windows shows a SmartScreen warning. On a Mac, installing with Homebrew skips that step. The steps are in the Download section.',
    q4: 'Can the services object to it?',
    a4faq:
      'Cénacle is not affiliated with any service and uses no API: it displays their public websites. Each service stays subject to its own terms of use, which are yours to read.',
    q5: 'Where are my accounts and settings stored?',
    a5faq:
      'On your computer only, in the app’s data folder (on macOS: ~/Library/Application Support/Cénacle). Each account has its own partition; deleting an account clears it.',

    // Download
    dlTitle: 'Download Cénacle',
    dlSub:
      'Free. Windows and Linux (AppImage) update themselves; on macOS, use Homebrew or download each new version.',
    dlVersion: 'Latest version: {version}',
    dlTabs: 'Operating system',
    detected: 'Detected',
    dlMacArm: 'Apple Silicon (.dmg)',
    dlMacIntel: 'Intel Mac (.dmg)',
    dlWin: 'Windows installer (.exe)',
    dlAppImage: 'AppImage',
    dlDeb: 'Debian package (.deb)',
    releaseNotes: 'Release notes and all versions',
    brewTitle: 'Or with Homebrew',
    brewBadge: 'No manual approval',
    brewCopy: 'Copy both commands',
    brewCopied: 'Copied',
    brewNote:
      'Homebrew installs the version that suits your Mac (Apple Silicon or Intel). To update: brew update && brew upgrade --cask cenacle.',
    firstTitle: 'First launch with the .dmg',
    firstIntro:
      'Cénacle is not signed by Apple yet: macOS blocks the first launch. You only do this once.',
    first1:
      'Open the .dmg, drag Cénacle to Applications, then launch it. macOS refuses to open it.',
    first2:
      'System Settings → Privacy & Security, then “Open Anyway” next to the message about Cénacle.',
    first3: 'Confirm. Later launches are normal.',
    firstDamaged: 'A “damaged” message? See the detailed help',
    winNoteTitle: 'A SmartScreen warning?',
    winNote:
      'The installer is not signed yet, so Windows may warn you. Click “More info”, then “Run anyway”. Updates then install themselves.',
    linuxNoteTitle: 'Updates',
    linuxNote:
      'The AppImage updates itself. The .deb does not: download each new version from the releases page.',

    // Support
    supTitle: 'Support Cénacle',
    supText:
      'Cénacle is free and built in spare time. It will stay that way, with or without donations. A donation helps make it a priority:',
    sup1t: 'Time for Cénacle',
    sup1: 'new features and new services; there is no shortage of ideas.',
    sup2t: 'An Apple Developer account ($99 per year)',
    sup2: 'to sign the macOS app, remove the first-launch warning and enable automatic updates.',
    supLabel: 'Make a donation',
    supNoDonation: 'Can’t donate? A star helps too.',

    fSource: 'Source code',
    fDocs: 'Documentation',
    fReleases: 'Releases',
    fIssues: 'Report an issue',
    fLicense: 'CC BY-NC-SA 4.0 license',
    fDisclaimer:
      'Unofficial project, not affiliated with Anthropic, OpenAI, Google or Perplexity. Claude, ChatGPT, Gemini, Perplexity and any other service name belong to their respective owners. Read each service’s terms of use.',
  },
  fr: {
    titleTag: 'Cénacle : tous vos assistants IA dans une seule fenêtre',
    metaDesc:
      'Utilisez plusieurs comptes Claude, ChatGPT, Gemini et Perplexity dans une seule fenêtre, chacun avec sa session isolée. Gratuit, non officiel, pour macOS, Windows et Linux.',
    ogDesc: 'Tous vos assistants IA, côte à côte, dans une seule fenêtre.',
    ogAlt: 'Cénacle : plusieurs comptes IA, une seule fenêtre, avec la grille de comptes à l’écran',
    skip: 'Aller au contenu',
    navLabel: 'Navigation principale',
    navFeatures: 'Fonctionnalités',
    navPrivacy: 'Confidentialité',
    navDownload: 'Télécharger',
    navFaq: 'FAQ',

    githubStars: 'Dépôt GitHub : {n} étoiles',
    githubPlain: 'Dépôt GitHub',
    starsCount: '{n} étoiles',
    starsOne: '{n} étoile',
    langLabel: 'Langue',
    themeLabel: 'Thème',
    themeAuto: 'Thème automatique',
    themeLight: 'Thème clair',
    themeDark: 'Thème sombre',

    badge: 'Gratuit · Sans télémétrie · Projet non officiel',
    h1a: 'Plusieurs comptes IA.',
    h1b: 'Une seule fenêtre.',
    lead: 'Chaque compte garde sa session isolée. Passez de l’un à l’autre en un raccourci, ou affichez-les tous dans une grille.',
    dlFor: 'Télécharger pour {os}',
    dlGeneric: 'Télécharger Cénacle',
    dlMobile: 'Envoyer le lien vers votre ordinateur',
    metaMac: 'Apple Silicon · .dmg',
    metaWin: '.exe · 64 bits',
    metaLinux: 'AppImage · 64 bits',
    metaGeneric: 'macOS, Windows et Linux',
    metaMobile: 'Cénacle est une application de bureau',
    otherMac: 'Windows, Linux, Mac Intel, Homebrew',
    otherWin: 'macOS, Linux, autres options',
    otherLinux: 'macOS, Windows, autres options',
    otherGeneric: 'Tous les téléchargements',
    linkCopied: 'Lien copié',
    providersLabel: 'Services pris en charge',
    providersWith: 'Compatible avec',
    providersMore: 'et le vôtre',
    previewAlt: 'Cénacle avec trois comptes côte à côte en mode grille : Claude, ChatGPT et Gemini',
    pin1: 'Un compte = une session isolée : rien n’est partagé entre eux',
    pin2: 'Glissez-déposez un compte pour le déplacer ou échanger deux cellules',
    pin3: 'Tous vos services côte à côte, chacun avec sa couleur',

    shotsTitle: 'Tous vos comptes, un seul coup d’œil',
    shotsTabs: 'Aperçus de Cénacle',
    shot1t: 'Organisez en grille',
    shot1d:
      'Glissez-déposez les comptes pour former des lignes et des colonnes. Enregistrez vos dispositions et passez de l’une à l’autre.',
    shot1a:
      'Cénacle pendant le glisser-déposer d’un compte : la cellule visée est surlignée et propose d’échanger les deux',
    shot1v:
      'Animation : trois comptes côte à côte, puis l’un d’eux glissé en bas à droite et redimensionné',
    tourTitle: 'Le tour de l’application',
    tourIntro:
      'Une minute : comptes, raccourcis, grille, limites d’usage, recherche, barre latérale et paramètres.',
    tourLabel: 'Vidéo sans son : un tour de Cénacle avec des conversations de démonstration',
    shot2t: 'Sachez quand un compte Claude revient',
    shot2d:
      'Quand Claude indique une limite, le compte affiche une pastille, l’heure de retour et une barre sablier. Une notification vous prévient.',
    shot2a:
      'Cénacle avec un compte Claude à sa limite : pastille « Plein · retour à » dans la barre latérale et dans l’en-tête de la cellule',
    shot2lens:
      'Zoom sur la barre latérale : compte Claude, pastille « Plein », heure de retour, temps restant et barre sablier',
    shot3t: 'Passez de l’un à l’autre',
    shot3d: 'Un raccourci par compte (⌘1 à ⌘9), ou tous les comptes d’un coup dans la grille.',
    shot3a: 'Cénacle avec trois comptes côte à côte en mode grille',
    pause: 'Pause',
    play: 'Lecture',
    pauseAria: 'Mettre en pause le défilement automatique',
    playAria: 'Reprendre le défilement automatique',
    shotsHint:
      'Défilement automatique, en pause au survol. Désactivé si vous réduisez les animations.',
    enlarge: 'Agrandir',
    close: 'Fermer',

    featuresTitle: 'Pensé pour jongler entre plusieurs comptes',
    featuresIntro:
      'Tout ce qu’il faut pour travailler avec plusieurs assistants, sans onglets ni profils de navigateur à gérer.',
    f1t: 'Chaque compte, sa propre session',
    f1: 'Cookies et stockage local séparés : deux comptes d’un même service ne se voient jamais, et les sessions sont conservées entre deux lancements.',
    f2t: 'Sachez quand un compte Claude revient',
    f2: 'Quand Claude indique une limite, le compte affiche une pastille, l’heure de retour et une barre sablier. Une notification vous prévient, et une réponse coupée peut reprendre au retour du quota.',
    f3t: 'Une grille à votre main',
    f3: 'Glissez-déposez les comptes pour former des lignes et des colonnes, échangez-les, redimensionnez-les. Enregistrez plusieurs dispositions et rappelez-les d’un raccourci.',
    f4t: 'Toujours sur le bon compte',
    f4: '⌘1 à ⌘9 (Ctrl+1 à 9 ailleurs) pour changer de compte, Ctrl+Tab pour les parcourir. Les notifications de Claude (titre de la conversation, début de la réponse) portent le nom et la couleur du compte ; un clic ramène l’app sur le bon.',
    ill1: 'Cookies · stockage',
    ill1a: 'Perso · Claude',
    ill1b: 'Travail · Claude',
    ill2a: 'Limite atteinte',
    ill2b: 'Retour à 06:00',
    ill2pill: 'Plein · 06:00',
    ill3a: 'Perso',
    ill3b: 'Travail',
    ill4a: 'Perso · Plan du voyage',
    ill4b: 'Travail · Rapport hebdo',
    ill4c: 'Voici un plan sur trois jours, en commençant par la vieille ville et son marché.',
    ill4d: 'Le rapport est prêt : trois points à partager avant vendredi.',
    alsoTitle: 'Et aussi',
    a1t: '4 services, et le vôtre',
    a1: 'Claude, ChatGPT, Gemini, Perplexity. Un autre service tient en une seule entrée dans le code.',
    a2t: 'Groupes et filtres',
    a2: 'Regroupez les comptes sous leur service et filtrez la barre latérale pour n’en voir qu’un.',
    a3t: 'Permissions limitées',
    a3: 'Notifications, copier-coller, plein écran et micro. Caméra, capture d’écran et localisation sont refusées.',
    a4t: 'Consommation par compte',
    a4: 'Le menu Développement affiche la mémoire et le CPU de chaque compte, actualisés toutes les 2 secondes.',
    a5t: 'Épingler une conversation',
    a5: 'Gardez une conversation précise d’un compte épinglée dans la barre latérale, et glissez-la dans la grille comme un compte.',

    privacyEyebrow: 'Confidentialité',
    privacyTitle: 'Vos conversations ne passent jamais par nous',
    privacyOnComputer: 'sur votre ordinateur',
    privacyDirect: 'Direct',
    privacyService: 'le site du service',
    privacyNoServer: 'Aucun serveur Cénacle entre les deux, aucune télémétrie.',
    privacy1: 'Aucune analyse d’usage, aucune collecte des conversations.',
    privacy2:
      'Vous vous connectez directement sur le site de chaque service, comme dans un navigateur.',
    privacy3: 'Seules connexions hors des services : la recherche de mises à jour sur GitHub.',
    privacyLink: 'Lire le détail : confidentialité et permissions',

    faqTitle: 'Questions fréquentes',
    q1: 'Quelle différence avec des onglets ou des profils de navigateur ?',
    a1faq:
      'Les onglets d’un navigateur partagent une seule session : impossible d’y garder deux comptes Claude ou deux comptes ChatGPT connectés en même temps, sauf à multiplier profils et fenêtres. Cénacle réunit plusieurs comptes (Claude, ChatGPT, Gemini…) dans une seule interface, chacun avec sa session isolée.',
    q2: 'Cénacle est-il gratuit ?',
    a2faq:
      'Oui. Le code source est public (licence CC BY-NC-SA 4.0) et le projet est développé sur du temps libre. Les dons sont facultatifs.',
    q3: 'Pourquoi macOS et Windows affichent-ils un avertissement ?',
    a3faq:
      'Les installateurs ne sont pas encore signés. macOS bloque le premier lancement d’un .dmg téléchargé et Windows affiche un avertissement SmartScreen. Sur Mac, l’installation avec Homebrew évite cette étape. Les étapes sont dans la section Télécharger.',
    q4: 'Les services peuvent-ils s’y opposer ?',
    a4faq:
      'Cénacle n’est affilié à aucun service et n’utilise aucune API : il affiche leurs sites publics. Chaque service reste soumis à ses propres conditions d’utilisation, qu’il vous revient de lire.',
    q5: 'Où sont stockés mes comptes et mes réglages ?',
    a5faq:
      'Uniquement sur votre ordinateur, dans le dossier de données de l’app (sur macOS : ~/Library/Application Support/Cénacle). Chaque compte a sa propre partition ; supprimer un compte l’efface.',

    dlTitle: 'Télécharger Cénacle',
    dlSub:
      'Gratuit. Windows et Linux (AppImage) se mettent à jour seuls ; sous macOS, utilisez Homebrew ou téléchargez chaque nouvelle version.',
    dlVersion: 'Dernière version : {version}',
    dlTabs: 'Système d’exploitation',
    detected: 'Détecté',
    dlMacArm: 'Apple Silicon (.dmg)',
    dlMacIntel: 'Mac Intel (.dmg)',
    dlWin: 'Installateur Windows (.exe)',
    dlAppImage: 'AppImage',
    dlDeb: 'Paquet Debian (.deb)',
    releaseNotes: 'Notes de version et toutes les versions',
    brewTitle: 'Ou avec Homebrew',
    brewBadge: 'Aucune validation manuelle',
    brewCopy: 'Copier les deux commandes',
    brewCopied: 'Copié',
    brewNote:
      'Homebrew installe la version adaptée à votre Mac (Apple Silicon ou Intel). Pour mettre à jour : brew update && brew upgrade --cask cenacle.',
    firstTitle: 'Première ouverture avec le .dmg',
    firstIntro:
      'Cénacle n’est pas encore signé par Apple : macOS bloque le premier lancement. C’est à faire une seule fois.',
    first1:
      'Ouvrez le .dmg, glissez Cénacle dans Applications, puis lancez-le. macOS refuse de l’ouvrir.',
    first2:
      'Réglages Système → Confidentialité et sécurité, puis « Ouvrir quand même » à côté du message sur Cénacle.',
    first3: 'Confirmez. Les lancements suivants sont normaux.',
    firstDamaged: 'Un message « endommagée » ? Voir l’aide détaillée',
    winNoteTitle: 'Un avertissement SmartScreen ?',
    winNote:
      'L’installateur n’est pas encore signé, donc Windows peut vous avertir. Cliquez sur « Informations complémentaires », puis « Exécuter quand même ». Les mises à jour s’installent ensuite seules.',
    linuxNoteTitle: 'Mises à jour',
    linuxNote:
      'L’AppImage se met à jour seule. Le .deb non : téléchargez chaque nouvelle version sur la page des versions.',

    supTitle: 'Soutenir Cénacle',
    supText:
      'Cénacle est gratuit et développé sur du temps libre. Il le restera, avec ou sans don. Un don aide à en faire une priorité :',
    sup1t: 'Du temps pour Cénacle',
    sup1: 'de nouvelles fonctionnalités et de nouveaux services, les idées ne manquent pas.',
    sup2t: 'Un compte Apple Developer (99 $ par an)',
    sup2: 'signer l’app macOS, supprimer l’avertissement du premier lancement et activer les mises à jour automatiques.',
    supLabel: 'Faire un don',
    supNoDonation: 'Pas de don possible ? Une étoile aide aussi.',

    fSource: 'Code source',
    fDocs: 'Documentation',
    fReleases: 'Versions',
    fIssues: 'Signaler un problème',
    fLicense: 'Licence CC BY-NC-SA 4.0',
    fDisclaimer:
      'Projet non officiel, sans lien avec Anthropic, OpenAI, Google ou Perplexity. Claude, ChatGPT, Gemini, Perplexity et les autres noms de services appartiennent à leurs propriétaires. Lisez les conditions d’utilisation de chaque service.',
  },
};
