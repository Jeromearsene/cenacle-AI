# Using Cénacle

**English** · [Français](fr/usage.md)

← [Back to the README](../README.md)

▶ [Watch a tour of the app](https://jeromearsene.github.io/cenacle-AI/#tour) (one minute, demo conversations).

## The basics

- **+ Add account** asks which service, then creates an empty session. Sign in once; it is kept between launches.
- **Single / Grid**: one account at a time, or several at once in a layout you arrange (handy to compare answers). See [The grid](grid.md).
- Double-click a name (or ✎) to rename it and pick its color (8 to choose from, shown on the badge and in the grid); Enter saves, Esc cancels. The same name and colors are in **⚙ Settings → Accounts**, whatever the sidebar mode: pick an account at the top of the page to see all that is its own (name, color, resume, greeting, notifications). ✕ deletes an account's session.
- **Reorder the accounts**: drag one up or down in the sidebar list; a line shows where it will land. With an account focused, **Alt+↑ / Alt+↓** moves it one place. The new order is kept between launches, and the shortcut numbers (⌘1…⌘9 / Ctrl+1…9) and the **Accounts** menu follow it. In the grouped view an account moves inside its service's group, and dragging a group's header (or **Alt+↑ / Alt+↓** on it) moves the whole group.
- **Filter and group by service**: once you have accounts of at least two services, chips above the list show each service with its account count. Click one to list only that service's accounts (click it again, or **All**, to see everything), and switch the view from **List** to **Grouped** to bring accounts of the same service together under a header with the service's icon and account count. The shortcut numbers follow the order of the view (list or grouped); filtering does not change them, and neither view changes the grid or the order of your **List** view. The filter and the grouping are kept between launches.
- **Sidebar modes**: the sidebar has three modes. **Full** is the sidebar described above. **Icons** shrinks it to a narrow rail: one icon per account (hover for its name; click, drag to reorder or onto the grid, and Alt+↑ / Alt+↓ work as usual), then **+**, your [pinned conversations](#pinned-conversations) (hover for the title; drag onto the grid, or unpin with the ✕), the single / grid layout and ⚙ Settings. **Hidden** gives the whole window to the pages, with a small button at the left of the top bar to bring the sidebar back. Switch with the shortcut (**⌘⇧B** / **Ctrl+Shift+B** by default), which goes full → icons → hidden → full, with the buttons in the sidebar and top bar, with **View → Sidebar**, or in **⚙ Settings → Display**. The mode is kept between launches. In **⚙ Settings → Shortcuts** you can also change the shortcut (press **Change**, then the new combination; one the application already uses is refused) or restore the default.
- **Resizing the sidebar**: in Full mode, a thin handle sits at its right edge — drag it, or focus it (Tab) and use the arrow keys, to set its width anywhere between 180 and 420 px (220 px on first launch). Double-click the handle to reset it to that default width, with a short glide. The width is kept between launches. The Icons rail has a fixed width and no handle.
- **Window**: on first launch it fills the usable area of the screen (below the menu bar and the Dock, or the taskbar). After that the app restores its last size, or its maximized / full-screen state. If the screen it was on has been unplugged, it comes back on the main display.
- Full screen: green button (macOS), ⌃⌘F / F11 or the View menu. Maximize: double-click the top bar (macOS) or the title bar (Windows, Linux).
- Hidden accounts stay loaded, so their conversations keep running in the background.
- **Conversations remembered**: each account reopens on the conversation it was on when you quit, instead of the service's home page. Only its address is kept (in `state.json`); sign-in pages and other sites are never reopened.
- **Side panel (Claude)**: Claude's side panel (the one that shows artifacts) reopens itself whenever a conversation loads. If you close it, Cénacle notices and closes it again after a restart or a reload — it only watches whether the panel's own button shows it open or closed, never what the panel itself shows. Claude only, today.
- **View → Development → Resource usage** shows the memory and CPU taken by each account, what is shared (interface, graphics, network) and the total, refreshed every 2 seconds. Useful to see which account weighs the most; an account whose page is not loaded yet shows a dash. Figures are approximate.
- **Hold ⌘ (macOS) or Ctrl (Windows, Linux)** for a moment: the shortcut number of each account (⌘1…⌘9 / Ctrl+1…9) appears next to its name, in the sidebar (on the icon, in the icon rail) and above each cell of the grid. The settings button shows its own (**⌘,** / **Ctrl+,**, or just **,** in the icon rail). The shortcut that switches between a single account and the grid (**⌘⇧L** / **Ctrl+Shift+L** by default) shows too, next to the layout switch at the bottom of the sidebar (on the layout button, without ⌘ / Ctrl, in the icon rail). You can change it in **⚙ Settings → Shortcuts** (press **Change**, then the new combination; one the application already uses, or the sidebar shortcut, is refused) or restore the default.
- **Notifications**: a web notification raised by a service shows the account's name in its title and the account's color dot as its icon, so you know which account it comes from. Clicking it brings the app forward on that account. If you are not looking at that account when it notifies, a dot appears next to its name (and above its column) until you open it, the Dock icon bounces (macOS) or the taskbar entry flashes (Windows, Linux), and the app badge shows how many accounts are waiting (macOS Dock, Linux Unity launcher). Nothing appears? **View → Development → Test notifications…** tells whether the system displays them. **Claude's own notifications** (a finished answer, with the title of the conversation and the start of the reply) arrive the way they do in a browser: Claude's page subscribes to push, and since Electron has no push service the app makes the subscription for it, on Mozilla's push service, and keeps a connection to it, which stays closed until an account has subscribed. When Claude pushes a message for an account you are not looking at, the app shows it as a system notification with the account's name and color dot; clicking it brings you back to that account, on the conversation when the message names it. They follow the **Notifications from the services** switch of Settings → Notifications, for every account or for one. To start receiving them for an account, open Claude's own notification settings in that account (Settings → Notifications in Claude) and switch **Completed replies** off, wait a couple of seconds, then on again: Claude's page then subscribes, once, and the app keeps the subscription between launches. Until an account has a subscription, the app shows its page as one that was never asked for the permission to notify, which is what makes Claude subscribe when you switch the option on. If nothing comes even so (the account was subscribed before and Claude no longer knows it, say), turn on **View → Development → Test: ask the site to subscribe to push**, reload the account and do it again. When many come at once (the app was closed for a while and the push service gives everything it kept), the first three are shown and the others are told in one line, "More activity in your accounts", once they have stopped coming; the dot in the sidebar stays on each account. The first time you send a message from a Claude account that is not set up, a strip under its header says so and offers **How to set up** (the Notifications settings, on that account) or **Do not ask again**; it goes by itself once the account is set up. Settings → Notifications says, under **Notifications from the services** (line **Reception in the app**), which Claude accounts are set up and when the last notification came for each, and offers to open an account that is not. The Diagnostics journal tells what happened (`push-subscribed`, `push-received`). **Perplexity** works the same way: switch its notifications on from its own settings (its page cannot subscribe by itself, so the app gives it the subscription). A notification shows the title and the start of the text, and a click opens the page it is about (so far, the page of a computer task). For a message it does not understand, the app says there is something new in the account, and the journal tells which fields it had.
- **Choosing what notifies you**: **⚙ Settings → Notifications** turns off all banners, or one kind of them: usage limit back, scheduled message sent, conversation resumed, greeting sent, message not sent, and the services’ own notifications. Choose for every account, then pick an account to set it otherwise (a kind an account has its own choice for is marked, and **Reset** gives it back to the common one). The switch at the top turns everything off, whatever the accounts say. A hidden banner keeps the dot next to the account and the app badge; a muted service notification does not bounce the Dock or flash the taskbar. On macOS, Cénacle has two sounds of its own: one for what a service says (such as Claude's finished answers), another for what Cénacle says (limit back, messages sent or not). macOS plays them, so a Focus mode such as Do Not Disturb and the sound switch of System Settings apply to them. At launch, the app copies the two files to `~/Library/Sounds`, where macOS finds them. A web notification raised directly by a service's page keeps the system sound, as do Windows and Linux. Only Claude accounts have the kinds other than the services’ own.
- **Right-click** in a service page opens a context menu: cut / copy / paste, spelling suggestions, open or copy a link, copy an image, inspect element.

## Global search

**⌘⇧F** / **Ctrl+Shift+F** (or **View → Search all spaces…**) opens one panel that searches every account's own conversations, live: it drives each service's own search dialog directly — the same keystrokes you would type — and reads back only what that service's own search already shows.

- Typing is debounced; a search still running for a word you have since changed is dropped once a newer one settles, never shown after the fact.
- Results stream in as each account's own search finishes, grouped under its name with a count, the matched word highlighted in the title and, when that service's own search gives one, a short excerpt; the date is the service's own, shown exactly as it displays it.
- **↑ / ↓** moves the selection, **Enter** opens it — bringing that account to the front and navigating straight to the result, or, for a Perplexity result (which has no address of its own), reopening its search, retyping the query and clicking through to it — and **Esc** closes the panel.
- An account that is not currently shown (excluded from the grid, or simply not opened in a while) is searched too: Cénacle loads its page off-screen just for this.
- Built in for Claude, ChatGPT, Gemini and Perplexity. A service you add yourself ([Adding a service](services.md#adding-a-service)) has none of its own yet, so it contributes nothing to a search until one is written for it (see [Known limitations](services.md#known-limitations)).

## Pinned conversations

Pin one conversation of an account to keep it within reach, whatever else that account's own page goes to afterwards.

- **Pin it**: hover a cell's header on the conversation you want to keep and click the pin icon that appears (or, from a [global search](#global-search) result, the same icon on its row). A pinned conversation gets a **Pinned** badge in its own cell header, in place of the usage pill; click the badge, or **Unpin**, to remove it.
- It is listed under a **Pinned** section of the sidebar, below your accounts' own **Spaces** section — each has its own collapse arrow, so you can fold away the one you are not using.
- **Drag it onto the grid**, from the sidebar or the icon rail, the same way you would an account ([The grid](grid.md)): it becomes its own cell, with the conversation's title in its header and the color of the account it came from as its dot — but never the active account, and never built back from scratch when the grid is rearranged.
- **Removing it from the grid** (its header's **✕**) only takes it off the grid; the pin itself, and its place in the sidebar, stay. **Unpinning** it — from its badge, the sidebar row, or its header on the grid — removes it everywhere.
- If a pinned conversation can no longer be reached, its row and its cell (if it is on the grid) show it in italics with a short explanation, instead of letting you drag or reopen it; **Remove** clears it.
- Not offered on **Perplexity**: its search has no stable, direct address for a result to pin.
- Pins are kept between launches, like everything else in `state.json`.

## Shortcuts

On macOS ⌘ is the Command key; on Windows and Linux use Ctrl instead.

| Shortcut                  | Action                                       |
| ------------------------- | -------------------------------------------- |
| ⌘1 … ⌘9 / Ctrl+1 … 9      | Go to account n                              |
| Ctrl+Tab / Ctrl+Shift+Tab | Switch account (changeable)                  |
| ⌘⇧L / Ctrl+Shift+L        | Toggle single / grid (changeable)            |
| ⌘⇧B / Ctrl+Shift+B        | Cycle the sidebar mode (changeable)          |
| ⌘⇧F / Ctrl+Shift+F        | Search all spaces                            |
| Yours, per layout         | Show a [saved layout](grid.md#saved-layouts) |
| ⌘R / Ctrl+R               | Reload the active account                    |
| ⌘+ ⌘- ⌘0 / Ctrl+ + - 0    | Zoom the active account                      |
| ⌘⌥I / Ctrl+Alt+I          | Developer tools of the active account        |
| ⌃⌘F (macOS) / F11         | Full screen                                  |
| ⌘, / Ctrl+,               | Open Settings                                |

New account: Accounts → New account in the menu, or the sidebar button.

The shortcut to switch account (**Ctrl+Tab** by default) goes to the account used just before; a second press comes back, and with Shift added it goes to the one used the longest ago. In **⚙ Settings → Display** (Order when switching accounts) you can have it follow the order of the sidebar instead (in the grid: left to right, top to bottom), where Shift goes to the previous account. You can change the shortcut in **⚙ Settings → Shortcuts** (press **Change**, then the new combination; one the application already uses, or another changeable shortcut, is refused) or restore the default. A combination that already uses Shift has no way back.

**Hold the shortcut's keys** (Ctrl for the default one) for a moment and a panel shows every account you can switch to: its name, its shortcut number, a mark on the one on screen, on the ones that are at (or close to) their usage limit, and on the ones with a notification nobody has looked at. In the grid, the cell the switch would go to is framed in its account's color, and the rest of the window is dimmed. While the keys are held:

- press the shortcut again (or **→**) to select the next account, with Shift (or **←**) the previous one, and **↑** / **↓** to go to the row above or below when the accounts take several rows;
- **let go** of the keys, or press **Enter**, to go to the selected account;
- press **Esc**, or click beside the panel, to stay where you are;
- or click an account of the panel to go to it.

A quick press, without holding the keys, goes straight to the account without showing the panel, and so does a shortcut that has no key to hold (a function key, say). The other shortcuts of the app (⌘1…⌘9, Settings…) do nothing while the keys are held. The panel closes if the window loses the focus, and it is made again, a moment later, when a switch comes after it has not been used for a few minutes. In the grid only the accounts that are in the grid are listed.

## Usage limits (Claude)

When Claude's page tells you that you are close to, or at, your usage limit, Cénacle shows it for that account, in the sidebar and in the cell header:

![A Claude account at its limit: "Full" pill, return time and hourglass bar in the sidebar and in the cell header](images/quota.png)

_An account at its limit, in the sidebar and in its cell header. Page content is demo text._

- a **pill**: "90%+" (more than 90 % of the limit used) or "Full" (limit reached);
- the time the limit **comes back**, the time left, and an hourglass bar drawn against the 5-hour window (it turns green when the limit is about to come back);
- a **notification**, with the account's name and color, when a limit that was reached is reset.

The banner is recognized by what it says (a short text that names a limit and gives a time of day), not by the page's markup, in English or in French. Only that sentence is read; it is parsed on your computer and never leaves it. The limit stays shown until its reset time even if the page stops displaying the banner. If the computer was asleep when the limit came back, Cénacle notices it as soon as the computer wakes. Claude only, for now.

### Automatic greeting

A usage window starts with your first message, so a limit that comes back at 3 p.m. only starts counting again when you next write. To have the next window start by itself, turn on the automatic greeting of a Claude account in **⚙ Settings → Automation → Greeting** (or under **Accounts**, once the account is picked): as soon as its quota resets, Cénacle sends a short message ("Hello") in that account to start the count again, and sends a notification with the time the new window ends.

- Turn it on or off without opening Settings from the **automatic messages button** of the account, in its header or at the end of its row in the sidebar; Settings shows the same switch. When the greeting is the next thing to go out, the button shows an outlined **ring-and-play icon**.
- It is **always the same conversation**, reused each time so that no new one is created for every window. A new one is started (and then reused) only if the old one was deleted or can no longer take messages.
- It is written from a hidden page that uses the account's own session, exactly as you would write it: no API, no replay of requests. Like a message you would type yourself, it is **real** and counts against the new window: turning this on **uses one message of the usage limit** it is meant to restart.
- Its text is **fixed** — "Hello", or "Bonjour" if the interface language is French — and cannot be changed.
- When the computer was asleep at the end of the window, the greeting goes out as soon as it wakes. A window that ended while Cénacle was **closed** gets no greeting: the next window then starts with your own message.
- If it fails (offline, signed out, the page changed), it tries again a few times over about 15 minutes, then a notification tells you why; the window then starts with your next message.
- It does nothing for a window you have already opened yourself, and never when the box is unticked. It only starts from a window Cénacle has seen end: an account that has never been seen at its limit, and has not sent a message since, has none yet.
- Sending a message on your behalf like this may be against the service's terms of use: read them before turning it on. As with the rest of the app (see [Unofficial project](../README.md#unofficial-project)), this is at your own risk.

### Automatic messages

Each Claude account has **one button** for what it sends by itself when its usage window ends: a scheduled message, a resume and the greeting. It sits in its header and at the end of its row in the sidebar, and shows the next one to go out: a clock, a resume arrow or a ringed play, filled for what is sent once, outlined for the greeting. With nothing planned it is a quiet clock, which the sidebar only shows when you hover the row. Click it for the menu of the three, in the order they go out: **only the first one that is on is sent**, the highlighted one.

### Scheduled message

**Write…**, on the first line of that menu, opens "Schedule a message": write a message now and it is sent **once**, when the usage window of that account ends, which also starts the next window.

- It goes to **the conversation the account's page shows** when you schedule it (a new conversation if the page shows none), written from a hidden page that uses the account's own session: like a message you would type yourself, it is **real** and **uses one message of the usage limit** of the window it opens.
- The button of the account then shows **Scheduled**. One message per account: scheduling again replaces it.
- Its menu shows the message and when it should go, with buttons to **edit** it (the same dialog, on the message) and to **cancel** it. Cancelling is immediate; **Cancelled · Undo** comes beside the button for a few seconds and gives the message back exactly as it was, conversation included.
- It goes **before a resume and the automatic greeting**, which then have nothing left to start.
- Unlike the greeting, it is also **caught up with at launch**: if the window ended while Cénacle was closed, it is sent as soon as the app opens.
- If it cannot be sent (signed out, offline, conversation deleted or full), a notification says why and the message **stays scheduled** for the next window; it is never moved to another conversation. Its conversation shows the new message only once the page is reloaded (↻).
- Without a known usage window (an account never seen at its limit, with no message sent since), it waits for the end of the next one Cénacle sees.
- The same caveat as the automatic greeting applies: sending a message on your behalf may be against the service's terms of use, so read them first; this is at your own risk, like the rest of the app (see [Unofficial project](../README.md#unofficial-project)).

### Resume after an interruption

When the usage limit cuts a Claude answer short, Cénacle can write in **the same conversation** once the quota is back, so that Claude carries on. It sees the cut when the limit banner appears right after (or while) a reply was being written.

- By default Cénacle **asks**: a strip under the header of the account says "Cut off by the usage limit" and offers **Resume** or **No thanks**. Nothing is sent unless you accept. The strip is blue, like the dashed button of the account in its header and in the sidebar, so that it is never mistaken for an error.
- **⚙ Settings → Automation → Resume** chooses what every account does: _Never_, _Ask me_ or _Automatic_ (the resume is planned at once, without a strip). Each account can follow that choice or have its own. The message sent is "Continue" unless you write another.
- An accepted resume shows **Resume** on the button, and is a switch in its menu. A resume you turned off (or refused in the strip) stays in the menu to be turned on again, until the quota comes back or you write in the account. It goes out once, when the window ends, in the conversation that was cut off, **not in the one that is open at that moment**: opening another conversation does not change it.
- Order at the end of a window: **scheduled message, then resume, then greeting**; only the first that exists goes out. With a scheduled message waiting, you are always asked, even in automatic mode: the strip offers **Resume instead** (the message is cancelled, and can be restored) or **Keep my message**.
- Like a scheduled message, an armed resume is caught up with at launch. It is dropped if you write in the account yourself first, or if it cannot be sent (a notification says why).
- Cénacle cannot tell a reply that was cut from a last reply that just finished as the limit was reached: that is why asking is the default. Nothing is offered on the page that starts a new conversation.

### Waking the Mac (macOS)

A Mac that sleeps at the end of a usage window sends nothing until it wakes. **⚙ Settings → Automation → Wake the Mac** makes Cénacle wake it just after the earliest end among the accounts that have something to send (a scheduled message, a resume or a ticked greeting), keeps it awake until the message is out, and cancels the wake when you quit the app.

- **Once**, macOS asks for your administrator password. Cénacle then adds a sudo rule, `/etc/sudoers.d/cenacle-wake`, that lets your user run `pmset schedule wake` and `pmset schedule cancel wake` with a date and the name "Cenacle", **and nothing else**, without a password. The file is checked with `visudo` before it replaces anything.
- **Remove the permission** in the same settings deletes that file (it asks for the password again). Turning the setting off keeps it, to avoid a prompt next time.
- The planned wake can be checked with `pmset -g sched` in a terminal; if the Mac does not wake, that tells whether the event was actually planned.
- It wakes the Mac for windows Cénacle already knows the end of (read from the service's banner, or deduced from the first message). If the Mac cannot be woken (lid closed on battery, for example), what is due goes out when it wakes by itself, as before.

### Diagnostics journal

A journal of what the app decided about usage windows, scheduled messages, resumes and wake-ups, and of what service pages do about notifications — not of what you write — so you can find out why a message did not go out or a notification did not show. It keeps the last **7 days** (and at most 5,000 entries).

- Find it in **⚙ Settings → Diagnostics**.
- The page shows its lines, the newest at the bottom, and follows them as they come. Select some to copy just those.
- **Copy** puts the whole journal in the clipboard.
- **Export the journal** saves `cenacle-diagnostics-<date>.txt` in your Downloads folder.
- Each entry holds a time, the account as shown (its name, service and id) or none for the app itself, and what was decided — a usage window ending, a message held back or sent, a wake being planned, and so on — never a message's text or a conversation's address. When a usage banner could not be understood, the entry also keeps a short fragment of its start (see [Privacy](privacy.md#where-the-data-lives)).
- When Claude's message box is not found on a new chat or a conversation, the journal says so (`landmark-missing`, and `lost=true` after two such pages in a row): automatic messages are likely to fail, most often because Claude's page changed. `landmark-found` says that it is back.
- After two such pages in a row, a strip under the header of the account says that the site seems to have changed. **Ignore** hides it for every account of that service until Cénacle is restarted, or until the box has been found again and is lost anew. **See details** opens this page of the settings, which lists the accounts concerned; **Copy the diagnostic** copies the version of Cénacle, the system, the site and since when, with no account name, address or content. When a newer version of Cénacle is known, **See the update** opens its download page. The strip goes by itself when the box is found again. A resume offered after a usage limit keeps the place of the strip.
- About notifications, it notes whether a page asks for the permission to notify, registers a service worker or tries to subscribe to web push (and how that ended), and when it raises a notification, or receives a push from Claude (its size and coding, and whether it held a title, a text and a conversation) and when you click it (whether it knew the conversation). It also notes the requests the page sends to its own service about notifications or their settings, and those its service worker sends to the push servers (Firebase Cloud Messaging): the method, the address with every identifier masked, and the answer's status — never a query, a header or a content. The kind of message a page sends to its service worker (and the worker's answer) is noted too, and so is a warning or an error that the worker writes in its console about push — a line about anything else is not kept. Cénacle keeps no title or text of a notification, only the names and the kinds of the fields of a push (a text, a number, an identifier), never their values.
- Read an export before pasting it in a bug report: it is meant to be safe to share, but check it yourself first.

## Language and theme

The interface is available in English and French, and in a light, dark or system theme. Both follow the system by default (English for any other system language); open **⚙ Settings** (bottom of the sidebar, **⌘,** / **Ctrl+,**, or the application menu — the app's own menu on macOS, File elsewhere) to override either one. The choice is saved and applies immediately, with no restart.
