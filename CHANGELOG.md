# cenacle-ai

## 1.7.1

### Patch Changes

- [#348](https://github.com/Jeromearsene/cenacle-AI/pull/348) [`894e304`](https://github.com/Jeromearsene/cenacle-AI/commit/894e3043a3f342450c6587080e9307a77b0a9927) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Show pinned conversations in the sidebar collapsed to icons.

- [#350](https://github.com/Jeromearsene/cenacle-AI/pull/350) [`399f22e`](https://github.com/Jeromearsene/cenacle-AI/commit/399f22ece0c4c7600f0e69f26ec86b38cf973725) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - In the icon rail, an account near or at its usage limit no longer gets a colored dot: the time the limit comes back is written under its icon ("90%+" before it is reached, the minutes left during the last quarter of an hour).

## 1.7.0

### Minor Changes

- [#344](https://github.com/Jeromearsene/cenacle-AI/pull/344) [`27af988`](https://github.com/Jeromearsene/cenacle-AI/commit/27af988f8fa31008d56fbd567b1318d1db3fde0d) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Perplexity's notifications can reach the app like Claude's: its page fails to subscribe to push by itself (Electron has no push service), so the app makes the subscription for it, shows what arrives with the account's name and color dot, and opens the thread when the message names it. Messages are read more widely (other names for the title and the text, a sentence on its own, more fields for a page address), and the journal keeps the kind of each field of a message to learn what Perplexity sends.

### Patch Changes

- [#339](https://github.com/Jeromearsene/cenacle-AI/pull/339) [`f7a1799`](https://github.com/Jeromearsene/cenacle-AI/commit/f7a1799cb5f0b20f650cede4116166cbc7837f30) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The arrow of the automatic messages button is easier to see.

- [#343](https://github.com/Jeromearsene/cenacle-AI/pull/343) [`c861ff1`](https://github.com/Jeromearsene/cenacle-AI/commit/c861ff1815ef43cd65d05bb058dea9bd56491b2c) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - macOS: the app no longer uses the Keychain, so it stops asking for your password after each update.

- [#342](https://github.com/Jeromearsene/cenacle-AI/pull/342) [`8e25bae`](https://github.com/Jeromearsene/cenacle-AI/commit/8e25baee6b1fbd0ee87ae6068adf1b503c7ea233) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - "Open the account" in the notification settings now shows the account, even when it is not in the grid.

- [#340](https://github.com/Jeromearsene/cenacle-AI/pull/340) [`accbbfd`](https://github.com/Jeromearsene/cenacle-AI/commit/accbbfd8d10903ab82694d2ca6ea27e2249d2759) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The arrows of the layout menu and of the foldable blocks in Settings are easier to see.

- [#344](https://github.com/Jeromearsene/cenacle-AI/pull/344) [`ff9330a`](https://github.com/Jeromearsene/cenacle-AI/commit/ff9330aba66e1dda85e05955c8f570c8f711a316) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - A Perplexity notification about a computer task opens that task's page when clicked.

- [#344](https://github.com/Jeromearsene/cenacle-AI/pull/344) [`86c13d8`](https://github.com/Jeromearsene/cenacle-AI/commit/86c13d8170af558b9fc3a0771500353930b1a91c) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The journal tells how a push message writes the page it is about (where it points, the shape of its path and the names of its query, never its words), and a message that writes the service's address with or without `www.` is taken as the service's own.

## 1.6.0

### Minor Changes

- [#323](https://github.com/Jeromearsene/cenacle-AI/pull/323) [`600a683`](https://github.com/Jeromearsene/cenacle-AI/commit/600a6835518af98b5f7302a2c53f1bdef370c787) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - On macOS, notifications have their own sounds: one for what the services say, another for what Cénacle says.

### Patch Changes

- [#334](https://github.com/Jeromearsene/cenacle-AI/pull/334) [`de03c87`](https://github.com/Jeromearsene/cenacle-AI/commit/de03c8706ebd525f623460174d954a6bbc4bdfd6) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The diagnostics journal no longer fills up with connection errors of the push service while the computer sleeps (they were 97 % of the lines), and tells how long a real trouble lasted once the connection is back.

## 1.5.1

### Patch Changes

- [#331](https://github.com/Jeromearsene/cenacle-AI/pull/331) [`15b823b`](https://github.com/Jeromearsene/cenacle-AI/commit/15b823b25c1c364672146a3f24e2a1d0cd681145) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - A system notification now closes by itself once you are back on the conversation it was about, instead of staying in the notification center until you dismiss it by hand. A notification with no conversation of its own (a quota, a scheduled message…) closes as soon as you look at the account again.

## 1.5.0

### Minor Changes

- [#322](https://github.com/Jeromearsene/cenacle-AI/pull/322) [`b20902f`](https://github.com/Jeromearsene/cenacle-AI/commit/b20902fe1e5da81947cd05f927222631310a5cb4) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The Diagnostics page of the settings now shows the lines of the journal, live, with a button to copy it. Exporting saves the file without touching the clipboard any more.

### Patch Changes

- [#327](https://github.com/Jeromearsene/cenacle-AI/pull/327) [`8dc09c5`](https://github.com/Jeromearsene/cenacle-AI/commit/8dc09c5715a6e9dda8e0982672a5988b126219d6) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - A service's settings page is no longer reopened at the next load or launch: an account left on one (ChatGPT's "Back to the app" does nothing on a page that was reloaded) reopens on its last conversation or on the home page instead of staying stuck there.

- [#311](https://github.com/Jeromearsene/cenacle-AI/pull/311) [`d41262b`](https://github.com/Jeromearsene/cenacle-AI/commit/d41262bf09f2fa1a0ebc0d6e14ae14fd122b83f2) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - A strip offers to set up Claude's own notifications the first time a message is sent from an account that has none (with the steps, or "do not ask again").

## 1.4.0

### Minor Changes

- [#310](https://github.com/Jeromearsene/cenacle-AI/pull/310) [`58b8d6b`](https://github.com/Jeromearsene/cenacle-AI/commit/58b8d6b25a91be92edd5396f31d698197fdbc2eb) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - One button per account now holds the scheduled message, the resume and the automatic greeting. It shows the next one to go out, stays in the same place, and opens a menu with all three in the order they are sent.

- [#297](https://github.com/Jeromearsene/cenacle-AI/pull/297) [`eed84d7`](https://github.com/Jeromearsene/cenacle-AI/commit/eed84d7a553a22ec20b2d1db7e0faa8e867eeff3) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Pin a conversation within an account to keep it in the sidebar's own "Pinned" section, and arrange it on the grid the same way as an account.

### Patch Changes

- [#309](https://github.com/Jeromearsene/cenacle-AI/pull/309) [`9b5f1bf`](https://github.com/Jeromearsene/cenacle-AI/commit/9b5f1bfa5c97b581e519fbe1f57816e9a26dce46) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The keys of the push subscriptions are now encrypted with the key the system keeps for the app (Keychain, DPAPI, keyring) when there is one.

- [#305](https://github.com/Jeromearsene/cenacle-AI/pull/305) [`6e4d0ee`](https://github.com/Jeromearsene/cenacle-AI/commit/6e4d0ee184cc80d6dd1bb4482d612b5ec0a6f1e9) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Settings → Notifications now says which Claude accounts have their own notifications set up, when the last one came for each, and offers to open an account that is not set up yet.

- [#306](https://github.com/Jeromearsene/cenacle-AI/pull/306) [`21a10b0`](https://github.com/Jeromearsene/cenacle-AI/commit/21a10b0d88f9c311643f0433d42b32cd6d6eeac5) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - When many notifications of the services come at once (the app was closed for a while), the first three are shown and the others are told in one line, so a long absence does not bury the screen.

- [#304](https://github.com/Jeromearsene/cenacle-AI/pull/304) [`f73b45f`](https://github.com/Jeromearsene/cenacle-AI/commit/f73b45f3cb0d5db4c38990f2f4ecbc41602ec38f) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The "Full" / "90%+" pill now ends the line of the usage bar, so it no longer wraps in a narrow sidebar.

- [#312](https://github.com/Jeromearsene/cenacle-AI/pull/312) [`8542ed6`](https://github.com/Jeromearsene/cenacle-AI/commit/8542ed600e47742684c54a2bd52c0fe0c2f1b2fc) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The notification diagnostics are lighter: the page's visibility is no longer journaled, and a page that keeps asking whether it may notify is noted once per answer instead of at every question.

- [#315](https://github.com/Jeromearsene/cenacle-AI/pull/315) [`ca77254`](https://github.com/Jeromearsene/cenacle-AI/commit/ca77254de457b841609b56648e13117ea23e72ee) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The usage banner is read in two more forms: a reset time that the page's text runs into the following words ("à 11:30Mettre à niveau"), and a reset given as a duration ("dans 2 h 30", "in 45 min"), which used to be taken for a time of day.

## 1.3.0

### Minor Changes

- [#295](https://github.com/Jeromearsene/cenacle-AI/pull/295) [`34c784e`](https://github.com/Jeromearsene/cenacle-AI/commit/34c784e9f8a1da935f8084641990ac5cb411c062) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Claude's own notifications now reach Cénacle: when an answer is finished in an account you are not looking at, a system notification shows the conversation's title and the start of the reply, with the account's name and color dot, and clicking it brings you back to that account, on the conversation when the message names it. Electron has no push service, so the app makes Claude's page's push subscription itself on Mozilla's push service and keeps a connection to it (nothing is connected until a Claude page subscribes). They follow the "Notifications from the services" switch of the notification settings, for every account or for one. To start receiving them in an account, switch "Completed replies" off and on in Claude's own notification settings (an account without a subscription is shown to Claude as one that was never asked, so that it subscribes).

### Patch Changes

- [#301](https://github.com/Jeromearsene/cenacle-AI/pull/301) [`cda6195`](https://github.com/Jeromearsene/cenacle-AI/commit/cda6195f3ec8454045ca25cd1fbcff2b6c5dee21) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The active account keeps its highlight in the sidebar when the pointer is over it.

- [#295](https://github.com/Jeromearsene/cenacle-AI/pull/295) [`8d8f9ac`](https://github.com/Jeromearsene/cenacle-AI/commit/8d8f9ac04ee0503af85dbe98317bf81dc41509e7) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The diagnostics journal now also notes what a service page does about notifications and web push (permission asked or checked, service worker registered, push subscription tried and how it ended, whether the page believes it is on screen, notification raised), the requests it sends to its own service about notifications or their settings and those its service worker sends to the push servers (method, address with every identifier masked, status), the kind of message between the page and its worker, and the warnings and errors of the worker's console that are about push, to find out why a service's own notification does not show. A test in **View → Development** ("Test: ask the site to subscribe to push") makes the pages of the accounts loaded afterwards believe they have never been asked for the permission to notify, so that they go through their own first steps to subscribe; it is off at every launch. A second one ("Test: give the site a test push subscription") also gives such a page, where it asks the browser to subscribe to push, a subscription of its own making with keys of its own and an address that leads nowhere, and the journal keeps the field names of what the page then sends to the servers it registers a push address with. The journal then also keeps, for the requests of a page about notifications and their settings, the names of the fields sent and answered and the kind of each value (a string by its length, a switch by its value), never a value that is text. Apart from that test, pages are only observed, never changed, and no notification text, query, header or content is kept.

- [#298](https://github.com/Jeromearsene/cenacle-AI/pull/298) [`0abb256`](https://github.com/Jeromearsene/cenacle-AI/commit/0abb256794af2d3d44725aed4dd74f4086690403) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The outlines of the grid cells no longer run across the dialogs (search, scheduling, saving a layout): they stay on the veil, behind them.

- [#302](https://github.com/Jeromearsene/cenacle-AI/pull/302) [`5704eac`](https://github.com/Jeromearsene/cenacle-AI/commit/5704eac98606c223a93f97dedd1d7c48fb217d9d) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Hovering an account in the sidebar no longer slides its icons: the buttons take the place of the marks. The "Full" pill now sits at the end of the reset line, and the time left is plain text.

## 1.2.1

### Patch Changes

- [#292](https://github.com/Jeromearsene/cenacle-AI/pull/292) [`872d888`](https://github.com/Jeromearsene/cenacle-AI/commit/872d8881113cd2239ed0aaebed5c2fc0e165e000) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - macOS: releases are signed with the same self-signed certificate from one version to the next, so Homebrew stops reporting a changed signer at each upgrade (it does one last time when you move to this version).

## 1.2.0

### Minor Changes

- [#286](https://github.com/Jeromearsene/cenacle-AI/pull/286) [`db08067`](https://github.com/Jeromearsene/cenacle-AI/commit/db08067418a8ddd17a3fdb2e0e2f6f44ac100e50) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Settings > Accounts shows one account at a time, picked at the top of the page, and its card now also chooses what that account does when the usage limit cuts an answer short.

### Patch Changes

- [#279](https://github.com/Jeromearsene/cenacle-AI/pull/279) [`a8b61fb`](https://github.com/Jeromearsene/cenacle-AI/commit/a8b61fbe866019b1faa3dc0fa9955a25d2de17bc) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Settings > Notifications: each account button now shows the icon of its service.

- [#282](https://github.com/Jeromearsene/cenacle-AI/pull/282) [`983fff7`](https://github.com/Jeromearsene/cenacle-AI/commit/983fff7cccae41dff1d54d833de665b61a5793cc) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Settings > Automation: the resume choices of an account no longer wrap onto a second line in French.

## 1.1.0

### Minor Changes

- [#281](https://github.com/Jeromearsene/cenacle-AI/pull/281) [`6435492`](https://github.com/Jeromearsene/cenacle-AI/commit/6435492ca3dc1e67145b73c1e7b4d7310b5625cc) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Settings > Automation is split into tabs (Resume, Greeting, Wake the Mac), with the order of sending on one line above them and the explanations folded away until asked for.

### Patch Changes

- [#280](https://github.com/Jeromearsene/cenacle-AI/pull/280) [`0af7fbe`](https://github.com/Jeromearsene/cenacle-AI/commit/0af7fbe5818f16d01dc95829eb533c61814852e3) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Settings > Automation: each account of the resume and relaunch lists now shows the icon of its service.

## 1.0.1

### Patch Changes

- [#270](https://github.com/Jeromearsene/cenacle-AI/pull/270) [`f512bc5`](https://github.com/Jeromearsene/cenacle-AI/commit/f512bc5e07295b0781633df5964769b8bf2c7e84) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Reloading a service page no longer brings back the former name or color of a renamed or recolored account in its notifications.

- [#275](https://github.com/Jeromearsene/cenacle-AI/pull/275) [`654651f`](https://github.com/Jeromearsene/cenacle-AI/commit/654651fa38ef30fd693433ca8d2483ee80f1c8d7) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The settings button shows a gear the same size as the other icons of the sidebar.

- [#276](https://github.com/Jeromearsene/cenacle-AI/pull/276) [`ad2ecdc`](https://github.com/Jeromearsene/cenacle-AI/commit/ad2ecdc6c961e1cadbb3cd79b76387f1682486c6) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Holding ⌘ / Ctrl now shows the shortcut of the settings button too.

## 1.0.0

### Major Changes

- [#269](https://github.com/Jeromearsene/cenacle-AI/pull/269) [`f02db4e`](https://github.com/Jeromearsene/cenacle-AI/commit/f02db4e24dc7d8edb77072d38bb279c2a477d81c) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - First stable release of Cénacle: several AI accounts side by side in one window, each in its own isolated session. Nothing breaks when you upgrade: your accounts, sessions and settings are kept.

### Minor Changes

- [#266](https://github.com/Jeromearsene/cenacle-AI/pull/266) [`10a651b`](https://github.com/Jeromearsene/cenacle-AI/commit/10a651ba3687253f1debdf139657afa014fd2be8) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - See which accounts are in the grid from the sidebar: each one carries a small drawing of the grid with its cell filled in its color. In the icon rail they have a bar in their color, and the others stay dimmed.

- [#261](https://github.com/Jeromearsene/cenacle-AI/pull/261) [`1cff183`](https://github.com/Jeromearsene/cenacle-AI/commit/1cff18328b59f1012a20099da9e55697c74badc2) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Give a saved layout its own shortcut, and reach the layouts from View → Layouts.

- [#261](https://github.com/Jeromearsene/cenacle-AI/pull/261) [`cbc9b80`](https://github.com/Jeromearsene/cenacle-AI/commit/cbc9b8036dfbc923c6ed1ad95115c25e49451703) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - See which saved layout is on screen and switch to another from the sidebar, save the grid there with a name and a shortcut, and update a layout you changed.

- [#264](https://github.com/Jeromearsene/cenacle-AI/pull/264) [`f830a38`](https://github.com/Jeromearsene/cenacle-AI/commit/f830a389a301c7f4376b96b80b28d2eb456a65dd) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Settings → Notifications: choose which notifications are shown, for every account and for each account. The test button moved there from Diagnostics.

- [#261](https://github.com/Jeromearsene/cenacle-AI/pull/261) [`21a012c`](https://github.com/Jeromearsene/cenacle-AI/commit/21a012c648ee34ef10d9ed980821eaca7a0a467e) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Save the grid as named layouts and show them again from Settings → Layouts, with a thumbnail of each. In French, the single / grid choice is now called "Mise en page".

- [#257](https://github.com/Jeromearsene/cenacle-AI/pull/257) [`7a258e8`](https://github.com/Jeromearsene/cenacle-AI/commit/7a258e847cbb07623fe73d2bcc73ddb9d4100c7f) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Fewer controls per session: the header holds one "once" mark (the scheduled message, else the resume, which becomes a switch in the message's menu when both exist) and the greeting as a ringed icon; the sidebar holds a single mark, the next to go out. The proposal of a resume is blue, and the tooltip of a resume says it targets the conversation that was cut off.

- [#262](https://github.com/Jeromearsene/cenacle-AI/pull/262) [`7b10a92`](https://github.com/Jeromearsene/cenacle-AI/commit/7b10a929467ae50a09e7ac13e946a07613065c50) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Settings now opens as a full window page instead of a dialog: the categories have grown too long to fit a centered box without the bottom of each page being cut off by a scrollbar. The back arrow and Escape close it; there is no backdrop to click outside of anymore.

### Patch Changes

- [#254](https://github.com/Jeromearsene/cenacle-AI/pull/254) [`937c9b5`](https://github.com/Jeromearsene/cenacle-AI/commit/937c9b53bd9bdb9681376009da45cd63778a8adb) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Fixed: an account could keep showing "usage limit reached, back at …" for hours after it had
  actually started answering again, several messages running. The first message after "reached"
  is still excused, as the reply already in flight when the banner appeared; a further one now
  corrects the state instead of leaving it standing until its (possibly mistaken) reset time.

- [#268](https://github.com/Jeromearsene/cenacle-AI/pull/268) [`3c4b717`](https://github.com/Jeromearsene/cenacle-AI/commit/3c4b717bca3106e90bea4a411cda2e1c97c3452d) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - If the settings file cannot be read whole, Cénacle now keeps a copy of it before writing a new one and says so at launch, instead of silently starting over and erasing the list of accounts.

- [#265](https://github.com/Jeromearsene/cenacle-AI/pull/265) [`3860b81`](https://github.com/Jeromearsene/cenacle-AI/commit/3860b81cb066b4fccc54eca7c33dc5dd5ae76ced) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - In the collapsed (icon-only) sidebar, the active account is now tinted with its own color, so it can be told apart from the others.

- [#260](https://github.com/Jeromearsene/cenacle-AI/pull/260) [`6960874`](https://github.com/Jeromearsene/cenacle-AI/commit/696087448c67d99e6e45e23cdab2b5e98f209880) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - A thin sliver of a service page could keep showing through the Settings dialog, the search panel or a drag, right at the gutter between two cells, most noticeable in dark mode. Hiding the pages now also asks the window to repaint, so nothing is left over from before they were hidden.

- [#255](https://github.com/Jeromearsene/cenacle-AI/pull/255) [`30d3b76`](https://github.com/Jeromearsene/cenacle-AI/commit/30d3b769d1a2343120bb23871c013144cef48161) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The resume is now a switch like the greeting: turned off, or refused in the strip, it stays in the header as a button to turn it on again until the quota comes back, instead of disappearing.

- [#263](https://github.com/Jeromearsene/cenacle-AI/pull/263) [`d77f67c`](https://github.com/Jeromearsene/cenacle-AI/commit/d77f67ccc5fcb0bfbe5b1f24076680d93c46b501) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The sidebar no longer writes the service's name at the end of each account: the icon already says it, and the account's name gets the room.

- [#250](https://github.com/Jeromearsene/cenacle-AI/pull/250) [`a056e68`](https://github.com/Jeromearsene/cenacle-AI/commit/a056e6837889754ccfb582b8ad02bcef23b8f51d) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The "Wake the Mac" setting and its mention in the usage-window tips no longer say "(experimental)": it has been confirmed working on a real Mac.

## 0.23.0

### Minor Changes

- [#240](https://github.com/Jeromearsene/cenacle-AI/pull/240) [`dca2305`](https://github.com/Jeromearsene/cenacle-AI/commit/dca23055cd893e1d97433147df8cee3f6e1657a3) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The automatic relaunch is now called the automatic greeting, so it no longer sounds like resuming a conversation. The menu of a scheduled message shows the order things go out in when a usage window ends (the scheduled message first, the greeting waiting behind it), the greeting is drawn as an outlined pill (a standing setting) next to the full pill of a one-off message, and Settings → Automation opens with a short explanation of what goes out and in which order.

- [#241](https://github.com/Jeromearsene/cenacle-AI/pull/241) [`bbbdabc`](https://github.com/Jeromearsene/cenacle-AI/commit/bbbdabca7e82c62ea2b3f3cb78efc807312a27f6) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Resume after an interruption: when the usage limit cuts a Claude answer short, Cénacle offers (or, if an account is set to automatic, plans) to write in the same conversation once the quota is back, so that Claude carries on. A strip under the header asks first by default; Settings → Automation chooses what every account does, per account if needed, and the message sent. A scheduled message still goes first, then the resume, then the greeting.

## 0.22.1

### Patch Changes

- [#225](https://github.com/Jeromearsene/cenacle-AI/pull/225) [`17dffcc`](https://github.com/Jeromearsene/cenacle-AI/commit/17dffccaf61dfb706c74d40fa5255106010ffe04) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Hovering an account in the sidebar no longer shows the automatic relaunch icon twice (the mark and the button): the button takes the mark's place.

- [#235](https://github.com/Jeromearsene/cenacle-AI/pull/235) [`fab7348`](https://github.com/Jeromearsene/cenacle-AI/commit/fab734803eec625ce3816cb252612384bc7184c2) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Dialogs and menus that cover the window (search, settings, scheduling, and the menu of a scheduled message) now share the same veil, which dims everything including the cell headers and the focus frame, and each cell keeps its outline on it. The menu of a scheduled message used to have no veil at all.

## 0.22.0

### Minor Changes

- [#189](https://github.com/Jeromearsene/cenacle-AI/pull/189) [`35272e1`](https://github.com/Jeromearsene/cenacle-AI/commit/35272e198ac36f2893695e1512c1070a4e23069e) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Added global search across all spaces: ⌘⇧F / Ctrl+Shift+F (or View → Search all spaces…) opens a panel that searches every account's own conversations live, grouped by space, with matches highlighted and the original dates shown. Opening a result brings that space to the front, on the matching conversation.

### Patch Changes

- [#214](https://github.com/Jeromearsene/cenacle-AI/pull/214) [`151d558`](https://github.com/Jeromearsene/cenacle-AI/commit/151d55879c6978652c85ef8354db8c22e3973e68) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The keyboard focus ring of the "Schedule" button is now visible: it was drawn in the button's own color.

## 0.21.2

### Patch Changes

- [#208](https://github.com/Jeromearsene/cenacle-AI/pull/208) [`6baca03`](https://github.com/Jeromearsene/cenacle-AI/commit/6baca036690bf59a4aa815308779017141d8e8ba) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The diagnostics journal now keeps more of a usage banner it could not understand (the first 160 characters instead of 80) when the page found it by its marker, so that its wording can be read.

- [#207](https://github.com/Jeromearsene/cenacle-AI/pull/207) [`9360edd`](https://github.com/Jeromearsene/cenacle-AI/commit/9360edd3b6c1a7003d5e44ae0ab465e9a239bd07) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The diagnostics journal's estimate check now also tells how far the estimate would have been if it were rounded down to 10 minutes, since the two window ends read on real pages were both a multiple of 10 minutes.

- [#196](https://github.com/Jeromearsene/cenacle-AI/pull/196) [`e56af7c`](https://github.com/Jeromearsene/cenacle-AI/commit/e56af7cf0cac66bd52004bfe966b77d5fd16048e) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - When Claude refuses a message because a usage limit is reached, its answer tells the weekly window too, which the page's banner does not. Cénacle now reads that answer through the page's debugger (only the refused messages, only the times and how much is used), keeps the weekly reset, and tells both windows in the diagnostics journal. Nothing is shown for it yet.

## 0.21.1

### Patch Changes

- [#201](https://github.com/Jeromearsene/cenacle-AI/pull/201) [`10c7995`](https://github.com/Jeromearsene/cenacle-AI/commit/10c7995325b3e8f2d8abe5eeb78039d9053df340) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The icons of the header and row buttons now all have the same size and stroke.

## 0.21.0

### Minor Changes

- [#194](https://github.com/Jeromearsene/cenacle-AI/pull/194) [`3bbffe0`](https://github.com/Jeromearsene/cenacle-AI/commit/3bbffe04c3caba03445ac859c8d3de0f04768baa) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The account shortcuts (⌘1…⌘9 / Ctrl+1…9) now follow the order shown in the sidebar, in the grouped view too, and a service's group can be moved by dragging its header (or Alt+↑ / Alt+↓).

- [#191](https://github.com/Jeromearsene/cenacle-AI/pull/191) [`53cc13f`](https://github.com/Jeromearsene/cenacle-AI/commit/53cc13f8dd887421f9214e66eca9e136d4ed8dc8) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Claude's side panel (the one that shows artifacts) stays closed after a restart or a reload when you had closed it.

### Patch Changes

- [#185](https://github.com/Jeromearsene/cenacle-AI/pull/185) [`2a353a8`](https://github.com/Jeromearsene/cenacle-AI/commit/2a353a8fa90515c12dab3606a0c953814d0e2e44) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The diagnostics journal now tells how far an estimated usage window was from the end the page showed afterwards, how long an account stayed idle before the message that opened a window, and how a usage banner was found, so that a week of use shows how well the estimate holds.

## 0.20.0

### Minor Changes

- [#181](https://github.com/Jeromearsene/cenacle-AI/pull/181) [`b241b13`](https://github.com/Jeromearsene/cenacle-AI/commit/b241b13f047ad1e4739c0d1d50d1ad3872bbac66) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Reorganize the settings into categories (General, Display, Accounts, Automation, Shortcuts, Diagnostics). The automations now explain what happens on your account and on your Mac, the shortcuts shown on other pages follow the ones you set and link to where to change them, the fixed shortcuts are listed, and the notifications can be tested from the settings.

- [#182](https://github.com/Jeromearsene/cenacle-AI/pull/182) [`a01ac62`](https://github.com/Jeromearsene/cenacle-AI/commit/a01ac624812061640cbfc676799e422e1c94e958) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Illustrate the settings with small drawings: the themes, sidebar modes and switching orders are shown as cards, the layout and the account switcher are drawn with your own shortcuts, and timelines show what the automatic relaunch and the Mac wake-up do. They move on hover only, and not at all when the system asks for less motion.

### Patch Changes

- [#183](https://github.com/Jeromearsene/cenacle-AI/pull/183) [`feededf`](https://github.com/Jeromearsene/cenacle-AI/commit/feededf50fd23f10f6b1dea5f8e470020badde6d) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - In the sidebar, the reset line of an estimated usage window now starts under the account logo, like the one of a reached limit, instead of being indented under the name.

- [#188](https://github.com/Jeromearsene/cenacle-AI/pull/188) [`547191e`](https://github.com/Jeromearsene/cenacle-AI/commit/547191e0606f38fcbd3d62d41ef1d423cb8ca4d3) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Show the shortcut numbers sooner when ⌘ / Ctrl is held: after 100 ms instead of 250.

- [#180](https://github.com/Jeromearsene/cenacle-AI/pull/180) [`de12060`](https://github.com/Jeromearsene/cenacle-AI/commit/de12060c85bc36891aaa84011c6f5c97b0bcd479) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - In the sidebar, the hatched bar of an estimated usage window now spans the whole row, like the bar of a reached limit, instead of being indented and stopping short of the right edge.

## 0.19.0

### Minor Changes

- [#170](https://github.com/Jeromearsene/cenacle-AI/pull/170) [`0f56e95`](https://github.com/Jeromearsene/cenacle-AI/commit/0f56e95906276efdf945fd497bf16f1357097056) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Add a diagnostics journal: the last 7 days of what the app decided about usage windows, scheduled messages and wake-ups (never message text), exportable from the settings to find out why a message did not go out.

### Patch Changes

- [#174](https://github.com/Jeromearsene/cenacle-AI/pull/174) [`3f8fb48`](https://github.com/Jeromearsene/cenacle-AI/commit/3f8fb48ff0bffb85807949bc6c8cc0a932b8dc98) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Notify when a scheduled message is not sent because a usage window was already open when the previous one ended (it stays scheduled for the next one).

## 0.18.0

### Minor Changes

- [#149](https://github.com/Jeromearsene/cenacle-AI/pull/149) [`b4b394a`](https://github.com/Jeromearsene/cenacle-AI/commit/b4b394a385476155d9b134b8c6dd963bab2230d7) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The color of an account can be changed: the rename field of the sidebar now has a row of colors under it (Enter saves, Esc cancels). The color follows everywhere: the badge, the frame and header of the grid cell, and the icon of the account's notifications.

- [#158](https://github.com/Jeromearsene/cenacle-AI/pull/158) [`c2a18a2`](https://github.com/Jeromearsene/cenacle-AI/commit/c2a18a24c84889c38f2783407ef8a57cd2feb6e9) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The settings have an "Accounts" section: the name and the color of every account, changed as soon as they are edited. It is the way to change them when the sidebar shows only icons or is hidden.

### Patch Changes

- [#144](https://github.com/Jeromearsene/cenacle-AI/pull/144) [`adb14a8`](https://github.com/Jeromearsene/cenacle-AI/commit/adb14a884ae785b453025a36ed08035276b55901) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The focused cell of the grid is easier to see, mostly in the light theme: its header has a ribbon of the account's color on top, a stronger tint and a bold name, the frame is darkened when the color would not stand out from the gaps between cells, and the headers of the other cells step back.

- [#148](https://github.com/Jeromearsene/cenacle-AI/pull/148) [`ac3a480`](https://github.com/Jeromearsene/cenacle-AI/commit/ac3a480a37949378ebeed3010d283e4b1b59d4e2) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Accounts that had the old grey color now get the lime green that replaced it in the default palette.

- [#147](https://github.com/Jeromearsene/cenacle-AI/pull/147) [`9c4cbf7`](https://github.com/Jeromearsene/cenacle-AI/commit/9c4cbf76a54976e5a4415c7b289247a99a8c1a8e) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The eighth default account color is now a lime green instead of a grey, which looked like an inactive account. Accounts that already have the grey keep it.

- [#145](https://github.com/Jeromearsene/cenacle-AI/pull/145) [`f89f219`](https://github.com/Jeromearsene/cenacle-AI/commit/f89f219040ea1ed8d7eefebe21f23ec76ec35d4f) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - In the grid, the focused cell's header no longer takes the color wash of its usage state on top of its own tint: the pill and the bar still show it.

- [#146](https://github.com/Jeromearsene/cenacle-AI/pull/146) [`71bc3eb`](https://github.com/Jeromearsene/cenacle-AI/commit/71bc3ebd47458b691d86e37b3282c7bd34bd94fd) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The text of the "Relaunch" and "Scheduled" pills is darker in the light theme and lighter in the dark one, so it can be read on any account's header.

## 0.17.1

### Patch Changes

- [#133](https://github.com/Jeromearsene/cenacle-AI/pull/133) [`f41d624`](https://github.com/Jeromearsene/cenacle-AI/commit/f41d6240c538656bd43bee61732b9334ce836462) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The account switcher's page, when it crashes, is now closed instead of being kept in memory until the app quits.

- [#138](https://github.com/Jeromearsene/cenacle-AI/pull/138) [`db32f40`](https://github.com/Jeromearsene/cenacle-AI/commit/db32f40d149f32463b130bc567b78acfc14e4926) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The "Sidebar" setting now shows an icon on each of its options (full, icons, hidden), like the language and theme settings.

## 0.17.0

### Minor Changes

- [#122](https://github.com/Jeromearsene/cenacle-AI/pull/122) [`a9883f6`](https://github.com/Jeromearsene/cenacle-AI/commit/a9883f62a3a0defc028c8493063cafbd16fe71e6) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The shortcut to switch account (Ctrl+Tab by default) now goes to the account used just before, and a second press comes back; with Shift added it goes to the one used the longest ago. Settings → "Order when switching accounts" brings back the order of the sidebar and the grid.

- [#120](https://github.com/Jeromearsene/cenacle-AI/pull/120) [`257446e`](https://github.com/Jeromearsene/cenacle-AI/commit/257446ecbd15ce77ff3e40a9f6c963c3354a397f) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The shortcut that goes to the next account (Ctrl+Tab by default, with Shift to go back) can now be changed in Settings, like the sidebar and layout shortcuts.

- [#123](https://github.com/Jeromearsene/cenacle-AI/pull/123) [`17db7da`](https://github.com/Jeromearsene/cenacle-AI/commit/17db7da07ce1a5637c53404e4e8d51e47c3753c1) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Holding the shortcut to switch account (Ctrl+Tab by default) now shows a panel with every account: press the shortcut again, or use the arrow keys, to select one, and let go to switch (Esc cancels, a click on an account goes to it). In the grid, the cell the switch would go to is framed. A quick press still goes straight to the account, without the panel.

### Patch Changes

- [#127](https://github.com/Jeromearsene/cenacle-AI/pull/127) [`10ae4c6`](https://github.com/Jeromearsene/cenacle-AI/commit/10ae4c6fde1deaab01fdc606207ae53c5dcb566e) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The order the switch shortcut goes through the accounts in (the one used just before first) is now kept between launches, instead of starting again from the order of the list.

## 0.16.0

### Minor Changes

- [#117](https://github.com/Jeromearsene/cenacle-AI/pull/117) [`ed9108e`](https://github.com/Jeromearsene/cenacle-AI/commit/ed9108e9d26fc05b638ceac72f70de2a9a04710a) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The accounts that relaunch their usage window by themselves are now visible (an icon in the sidebar, a "Relaunch" button in the header), and the relaunch can be turned on or off from there or from the sidebar row, without going through Settings.

- [#115](https://github.com/Jeromearsene/cenacle-AI/pull/115) [`97daaa7`](https://github.com/Jeromearsene/cenacle-AI/commit/97daaa7c0b155c0aac99798b372187d662c545bd) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The "Scheduled" mark is now a button: it opens a menu to edit the scheduled message or cancel it. Cancelling is immediate, with a few seconds to undo it (the message comes back as it was, for the same conversation).

### Patch Changes

- [#116](https://github.com/Jeromearsene/cenacle-AI/pull/116) [`5eab964`](https://github.com/Jeromearsene/cenacle-AI/commit/5eab964dbf86c5247965d9ef57729fc7cb9be162) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The automatic greeting is now called "automatic relaunch" (Settings, notifications and docs): as soon as the quota resets, it sends a short message to start the count again.

## 0.15.0

### Minor Changes

- [#110](https://github.com/Jeromearsene/cenacle-AI/pull/110) [`3c66acb`](https://github.com/Jeromearsene/cenacle-AI/commit/3c66acba0ecf3122d275591ab446dd6bebd349f8) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Add an optional, experimental setting to wake the Mac from sleep at the end of a usage window (Settings → Wake the Mac, macOS only), so that a scheduled message or a greeting goes out while the Mac sleeps. It asks for the administrator password once to add a sudo rule that only allows scheduling and cancelling a `pmset` wake named "Cenacle", keeps the Mac awake until the message is out, and cancels the wake when the app quits.

### Patch Changes

- [#111](https://github.com/Jeromearsene/cenacle-AI/pull/111) [`9ac3e2c`](https://github.com/Jeromearsene/cenacle-AI/commit/9ac3e2c5f8ce9356d1fb86eec41f0a8fd822b4d2) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Fix the "Schedule" button of the scheduled message dialog, which was nearly invisible: its accent background lost against the transparent one of the other buttons.

- [#102](https://github.com/Jeromearsene/cenacle-AI/pull/102) [`01188d9`](https://github.com/Jeromearsene/cenacle-AI/commit/01188d93500682808c46ea888fc437d204306d09) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Fix the account you selected being replaced by another one when that account's page was still loading for the first time.

## 0.14.0

### Minor Changes

- [#106](https://github.com/Jeromearsene/cenacle-AI/pull/106) [`3e43eeb`](https://github.com/Jeromearsene/cenacle-AI/commit/3e43eebc0f8b013ef7285fe97b38299ae81d1959) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Add an automatic greeting for Claude accounts (Settings → Automatic greeting). When the usage window of a ticked account ends, Cénacle says hello from a hidden page of that account, always in the same conversation, which starts the next window without waiting for you. It is sent as soon as the computer wakes if it was asleep, and a notification tells the time the new window ends (or why the greeting could not be sent).

- [#108](https://github.com/Jeromearsene/cenacle-AI/pull/108) [`408caee`](https://github.com/Jeromearsene/cenacle-AI/commit/408caee0903bc1b176235d1ed82c21f480469623) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Add scheduled messages for Claude accounts: the ◷ button in the header of an account writes a message that is sent once, in the conversation the page shows (or a new one), when the account's usage window ends, which also starts the next window. It goes before the automatic greeting, is caught up with at launch if the window ended while the app was closed, and stays scheduled when it cannot be sent.

### Patch Changes

- [#105](https://github.com/Jeromearsene/cenacle-AI/pull/105) [`49f1d44`](https://github.com/Jeromearsene/cenacle-AI/commit/49f1d44de8497f2bea2d6c6408c95334e772cab1) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Add a development tool (View → Development → Send test message, left out of packaged builds) that sends a message in a new conversation of an account from a window nobody sees, and tells which step worked (page loaded, signed in, message box found, text typed, reply started), to check on the real service the way an automatic message will be sent.

- [#103](https://github.com/Jeromearsene/cenacle-AI/pull/103) [`ea1e7aa`](https://github.com/Jeromearsene/cenacle-AI/commit/ea1e7aa07a1e78335f3193729633e07e3078f6b5) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - When the computer wakes from sleep, a usage limit that came back meanwhile is noticed right away: the "usage limit is back" notification and the sidebar no longer wait for a timer that the sleep left late.

## 0.13.0

### Minor Changes

- [#93](https://github.com/Jeromearsene/cenacle-AI/pull/93) [`087e56f`](https://github.com/Jeromearsene/cenacle-AI/commit/087e56f7e6cb663281a08bee28cc40328098def1) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - In grid mode, the focused cell is now easier to spot: a thin frame in the color of its account surrounds it and slides to the next cell when the focus changes, and its header is tinted and bold.

- [#91](https://github.com/Jeromearsene/cenacle-AI/pull/91) [`27bf616`](https://github.com/Jeromearsene/cenacle-AI/commit/27bf61626c94b08af980645b81a0413418b6e882) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The shortcut that switches between a single account and the grid (⌘⇧L / Ctrl+Shift+L by default) is now shown next to the layout switch while ⌘ / Ctrl is held, like the account numbers, and can be changed in Settings.

## 0.12.0

### Minor Changes

- [#87](https://github.com/Jeromearsene/cenacle-AI/pull/87) [`8fc6b41`](https://github.com/Jeromearsene/cenacle-AI/commit/8fc6b41792e1243a4860debc83c6c9159a2462cd) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The sidebar now has three modes: full, a narrow rail of icons, or hidden. A shortcut (⌘⇧B / Ctrl+Shift+B by default, changeable in Settings) switches between them, as do the buttons in the sidebar and top bar, View → Sidebar, and Settings. The mode is kept between launches.

## 0.11.2

### Patch Changes

- [#84](https://github.com/Jeromearsene/cenacle-AI/pull/84) [`a13f8e5`](https://github.com/Jeromearsene/cenacle-AI/commit/a13f8e59e87029f2c1bb3058405118f49bf9e3fa) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Add a development tool (View → Development → Capture conversation DOM, left out of packaged builds) that copies the cleaned markup of the conversation open in an account's page, to build the detection of a sent message on the real page.

- [#82](https://github.com/Jeromearsene/cenacle-AI/pull/82) [`78e2b2c`](https://github.com/Jeromearsene/cenacle-AI/commit/78e2b2cd7e6c5c670b7878ccdf5940b78a8ae2d7) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Add a development tool (View → Development → Capture send requests, left out of packaged builds) that lists the POST requests an account's page made and which of them were taken for a message sent, to check or adjust how a message is recognized.

- [#86](https://github.com/Jeromearsene/cenacle-AI/pull/86) [`af72255`](https://github.com/Jeromearsene/cenacle-AI/commit/af722555dfd80f413010de56331d026e90f53e38) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Tell that a message was sent from a Claude account by the page itself (a reply starts to stream), since the requests of the current claude.ai no longer say it. The estimated reset time of the next usage window shows again after a limit was reset.

## 0.11.1

### Patch Changes

- [#77](https://github.com/Jeromearsene/cenacle-AI/pull/77) [`0b74600`](https://github.com/Jeromearsene/cenacle-AI/commit/0b74600b190df2e11742d7675a4422874a406ba4) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Recognize a message sent from a Claude account by the way the service answers it (a stream) rather than by the name of its route, so the estimated reset time keeps working if the route is renamed.

## 0.11.0

### Minor Changes

- [#74](https://github.com/Jeromearsene/cenacle-AI/pull/74) [`a6613ff`](https://github.com/Jeromearsene/cenacle-AI/commit/a6613ff6e8a7528fbc79885990b9614a616758f5) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Show when a Claude account's usage window will reset, even when the page does not say. After a limit is reset, the first message sent opens a new 5-hour window: the sidebar and the grid headers show the estimated reset time, the time left and a hatched bar. The exact time read from the page replaces the estimate when it appears.

### Patch Changes

- [#75](https://github.com/Jeromearsene/cenacle-AI/pull/75) [`3e891f4`](https://github.com/Jeromearsene/cenacle-AI/commit/3e891f43e1586da52f973542042e6e7c0c77aa0f) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Keep the estimated reset time of a Claude account when the app is closed and opened again. A window that ended, or a limit that was reset, while the app was closed is known too, so the first message sent after it still opens the next window.

## 0.10.1

### Patch Changes

- [#64](https://github.com/Jeromearsene/cenacle-AI/pull/64) [`3c388e5`](https://github.com/Jeromearsene/cenacle-AI/commit/3c388e5cf30f9908868737990c176d4bd3b6d9eb) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - In the sidebar, the "back at" line and the progress bar of an account near its usage limit now use the full width of the row, starting under the logo.

- [#67](https://github.com/Jeromearsene/cenacle-AI/pull/67) [`83228af`](https://github.com/Jeromearsene/cenacle-AI/commit/83228af24361e01ecb0fd5fcbbbcab20d6ee98c1) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Double-clicking the sidebar's resize handle now glides back to the default width, the same way double-clicking a grid divider glides to equal sizes, instead of snapping there instantly.

## 0.10.0

### Minor Changes

- [#61](https://github.com/Jeromearsene/cenacle-AI/pull/61) [`28095b5`](https://github.com/Jeromearsene/cenacle-AI/commit/28095b52fa183a0e79f37b8d03cf3dac1457f4ff) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Accounts can now be reordered in the sidebar: drag one up or down (a line shows where it will land), or press Alt+↑ / Alt+↓ on a focused account. The order is kept between launches and the account shortcuts follow it.

## 0.9.0

### Minor Changes

- [#56](https://github.com/Jeromearsene/cenacle-AI/pull/56) [`180b7a4`](https://github.com/Jeromearsene/cenacle-AI/commit/180b7a4281467f61279447babecb4a3994e0251e) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The sidebar can now be resized: drag the thin handle at its right edge (or use the arrow keys once it is focused, and double-click to reset it). Its width is kept between launches.

## 0.8.1

### Patch Changes

- [#54](https://github.com/Jeromearsene/cenacle-AI/pull/54) [`5627659`](https://github.com/Jeromearsene/cenacle-AI/commit/5627659b2e49d147669e1d12eff81095c4ae6b0a) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Arrow keys on a grid divider no longer lose presses: several presses in quick succession (a held key, or a busy computer) now add up instead of each starting from the share still drawn.

## 0.8.0

### Minor Changes

- [#55](https://github.com/Jeromearsene/cenacle-AI/pull/55) [`2e1b717`](https://github.com/Jeromearsene/cenacle-AI/commit/2e1b717588b19c6a4e97773ebb0ace1c879263ee) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The app now ships the icon of Claude, ChatGPT, Gemini and Perplexity: they show up from the first frame, with no network lookup. Files named after the service (`claude.png`, `perplexity.svg`…) in `resources/provider-icons/` are used as is; a service without such a file keeps the icon its site announces.

- [#47](https://github.com/Jeromearsene/cenacle-AI/pull/47) [`64364c6`](https://github.com/Jeromearsene/cenacle-AI/commit/64364c6553596b67374e818a92624d4e757e1263) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Each service now shows its own icon in the sidebar, in front of its accounts and in the provider filter. The icon is the one the service's page announces (its favicon), kept for the next launch; a letter stands in until it is known. The color of an account moves to a small badge on the corner of the icon.

- [#48](https://github.com/Jeromearsene/cenacle-AI/pull/48) [`29d9c2b`](https://github.com/Jeromearsene/cenacle-AI/commit/29d9c2bc46adc207f77a394013adadffac4b02b8) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The "Group" button of the sidebar, which looked like one more service, is replaced by a "List | Grouped" switch of its own shape under the filters. When the list is grouped, each service now has a header with its icon and its number of accounts.

### Patch Changes

- [#51](https://github.com/Jeromearsene/cenacle-AI/pull/51) [`44873e4`](https://github.com/Jeromearsene/cenacle-AI/commit/44873e40dbbf726756de8f57a9f8fba741ed69ba) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The icon of a service now shows up even when none of its accounts has been opened yet (an account outside the grid, for example): the app looks for it on the service's start page, then at `/favicon.ico`, instead of waiting for a page to announce it. Icons that a server labels badly (an `.ico` sent as `application/octet-stream`) are now recognized from their bytes, and multi-size icons up to about 75 KB are accepted.

## 0.7.0

### Minor Changes

- [#44](https://github.com/Jeromearsene/cenacle-AI/pull/44) [`92d1c41`](https://github.com/Jeromearsene/cenacle-AI/commit/92d1c4188324e8febc000b1851d41b900a23bd27) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Perplexity is now available as a service: add Perplexity accounts next to Claude, ChatGPT and Gemini, each in its own isolated session.

### Patch Changes

- [#46](https://github.com/Jeromearsene/cenacle-AI/pull/46) [`f9886e3`](https://github.com/Jeromearsene/cenacle-AI/commit/f9886e302a70ddf0ae7491ce6577ebe9dbb78e78) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - In the sidebar, numbers now stand out from the words around them: the account count of each filter chip is a round badge, the time left before an account can be used again is a pill, and the ⌘ / Ctrl shortcuts are rounded.

- [#45](https://github.com/Jeromearsene/cenacle-AI/pull/45) [`b5e0ab4`](https://github.com/Jeromearsene/cenacle-AI/commit/b5e0ab4cfbbd5c39c0cca8136b6ecc127071cf02) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The app name now sits at the very top of the sidebar, larger and next to the app mark, instead of below an empty band (on macOS it shares the line of the window buttons, and takes their place in full screen).

## 0.6.0

### Minor Changes

- [#42](https://github.com/Jeromearsene/cenacle-AI/pull/42) [`f93dcc4`](https://github.com/Jeromearsene/cenacle-AI/commit/f93dcc43f9eaf7d4e20049cc27de60711a90291a) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Each account now reopens on the conversation it was on when the app was closed, instead of the service's home page.

- [#22](https://github.com/Jeromearsene/cenacle-AI/pull/22) [`07faff3`](https://github.com/Jeromearsene/cenacle-AI/commit/07faff389098403b79446f5b50c6595f970f4743) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Added a Settings dialog (gear button at the bottom of the sidebar, also reachable with ⌘, / Ctrl+, or from the application menu) to choose the interface language and a light / dark / system theme, independently of the operating system.
  
  The Layout toggle and the new Settings dialog share a fully keyboard-accessible segmented control (arrow keys to pick an option, a visible focus ring, and focus kept inside the open dialog).

- [#30](https://github.com/Jeromearsene/cenacle-AI/pull/30) [`f088f74`](https://github.com/Jeromearsene/cenacle-AI/commit/f088f740f7848819aa19d70c9f126617ad989611) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - An account that raises a notification while you are looking elsewhere now shows a dot in the sidebar and above its column, bounces the Dock icon (macOS) or flashes the taskbar (Windows, Linux), and updates the app badge. The dot goes away when you open the account. On Windows, notifications are now named after the app when it is run from source.

## 0.5.0

### Minor Changes

- [#39](https://github.com/Jeromearsene/cenacle-AI/pull/39) [`957e171`](https://github.com/Jeromearsene/cenacle-AI/commit/957e1713f8b85eba317dbea477eeb04f1df6fb6f) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Filter the sidebar by service and group accounts by service

- [#38](https://github.com/Jeromearsene/cenacle-AI/pull/38) [`4a93684`](https://github.com/Jeromearsene/cenacle-AI/commit/4a93684048ae509d013d890b07d278ef3c29472d) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The developer tools and the resource usage panel now live in a new View → Development submenu, which also has a "Test notifications…" entry: it raises a system and a web notification and tells whether the system displays them (on macOS, only a signed app gets its notifications shown).

### Patch Changes

- [#40](https://github.com/Jeromearsene/cenacle-AI/pull/40) [`2e65ccd`](https://github.com/Jeromearsene/cenacle-AI/commit/2e65ccd823c99787cbe176f86ec65a6465f09093) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Keep the sidebar service filter and grouping between launches

## 0.4.0

### Minor Changes

- [#36](https://github.com/Jeromearsene/cenacle-AI/pull/36) [`9a48953`](https://github.com/Jeromearsene/cenacle-AI/commit/9a4895311a12376d6d349029cabb8bd7e202a65e) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Added View → Resource usage: a small panel that shows the memory and CPU taken by each account, what is shared (interface, graphics, network) and the total, to see which account weighs the most.

### Patch Changes

- [#35](https://github.com/Jeromearsene/cenacle-AI/pull/35) [`3180fd5`](https://github.com/Jeromearsene/cenacle-AI/commit/3180fd596dfd84f0409b37937a9f8ae3d6b8367d) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - macOS: the app is now signed ad hoc, so the system displays its notifications, and is built as `Cenacle.app` (without the accent), which avoids a crash at launch seen on macOS 26. The name shown in the app is still "Cénacle". macOS still warns at the first launch, and the app still does not update itself there.

## 0.3.0

### Minor Changes

- [#24](https://github.com/Jeromearsene/cenacle-AI/pull/24) [`6c537ff`](https://github.com/Jeromearsene/cenacle-AI/commit/6c537ff42a82cc5975494a55f47c7ce125b15a9b) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Claude accounts now show when their usage limit is close or reached: a pill in the sidebar and in the column header ("90%+" or "Full"), the reset time, an hourglass bar that drains until the reset, and a notification when the limit is back.

## 0.2.0

### Minor Changes

- [#20](https://github.com/Jeromearsene/cenacle-AI/pull/20) [`505aee2`](https://github.com/Jeromearsene/cenacle-AI/commit/505aee23b454bceb6f0a84d11adf5666c850450f) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The "Columns" mode is now "Grid": drag accounts onto the edges of a cell, onto its center (swap) or along the border of the grid to arrange them in rows and columns, resize cells with the handles between them (or equalize them), and take an account out of the grid with its ✕ button. Cells never get smaller than a readable size, and the arrangement is kept between launches.

### Patch Changes

- [#23](https://github.com/Jeromearsene/cenacle-AI/pull/23) [`047e7ad`](https://github.com/Jeromearsene/cenacle-AI/commit/047e7adf52d147da382d635ec183aeef22fa75c3) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Fixed: pressing Tab while the "Add account" menu is open no longer moves focus out to the rest of the sidebar behind it; it now cycles within the open menu until Escape or an outside click closes it.

- [#21](https://github.com/Jeromearsene/cenacle-AI/pull/21) [`3331b9c`](https://github.com/Jeromearsene/cenacle-AI/commit/3331b9c0595ab1ac58007083d074215dc06a3e02) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - Layout changes in the grid (dropping, removing, resetting, equalizing) glide instead of jumping, unless the system asks for reduced motion.

## 0.1.0

### Minor Changes

- [#16](https://github.com/Jeromearsene/cenacle-AI/pull/16) [`8cdaede`](https://github.com/Jeromearsene/cenacle-AI/commit/8cdaedea5176856be8bb4286bf644f7ac6b2248b) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - The interface is available in English and French, following the system language (English for any other language).

- [#11](https://github.com/Jeromearsene/cenacle-AI/pull/11) [`3e0c8c1`](https://github.com/Jeromearsene/cenacle-AI/commit/3e0c8c1c5e3ace313839fa1bb33c8713b0378d5c) Thanks [@Jeromearsene](https://github.com/Jeromearsene)! - First installable release: Windows, macOS and Linux packages built from GitHub, a changelog kept with changesets, and automatic update checks.
