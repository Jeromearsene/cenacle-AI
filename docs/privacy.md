# Privacy, permissions and sign-in

**English** · [Français](fr/privacy.md)

← [Back to the README](../README.md)

## Isolation

Each account lives in its own browser partition: cookies, local storage, cache and service workers are never shared, not even between two accounts of the same service. Deleting an account clears its partition. The application uses no API and no key, and has no server of its own: the pages you see are the services' own websites, and your sessions stay on your computer.

## No telemetry or conversation collection

Cénacle has no backend or account system of its own. The distributed app sends no analytics, usage telemetry, account identifiers or conversation content to the project author or to a Cénacle-operated server. The showcase website contains no analytics or advertising scripts.

Messages are sent directly from the app's embedded browser to the website of the service you chose. That service receives and processes them under its own terms and privacy policy. Cénacle does not send your conversations to its author or to a Cénacle server, and cannot control what a provider does with information you submit to it.

A few local observations support app features:

- For Claude's usage indicator, Cénacle reads the short text of the usage-limit banner displayed by Claude. It also detects the fact that an assistant reply has started streaming. These observations stay on the device; the reply's text is not read for this feature.
- On the Claude pages you open (a new chat or a conversation), Cénacle checks that the message box is still where it looks for it, so that a change of Claude's page shows up in the diagnostics journal. Only whether it is there: nothing in it is read, and nothing is sent or typed. When it is gone, a strip says so; **Copy the diagnostic** puts on the clipboard only the version of Cénacle, the system, the site and since when, and sends nothing.
- The global search panel (**⌘⇧F** / **Ctrl+Shift+F**) drives each account's own page to run that service's own search — the same keystrokes you would type — and reads back only what that service's own results already show (a title, an excerpt when the service's search gives one, and a date, as it displays them). Nothing is stored: a result lives only in the panel, for as long as it stays open.
- In development builds only, diagnostic tools under **View → Development** can be triggered manually. “Capture conversation DOM” saves a cleaned, shortened copy of the visible conversation page to a local file and the clipboard; “Capture search DOM” saves the visible search-results panel locally and copies it to the clipboard; “Capture send requests” records request method, a path with identifiers masked, status and response content type, never request bodies or query strings. These tools are not present in the distributed app. Check a capture before sharing it.

## Connections outside Cénacle

- The desktop app checks GitHub Releases for updates (at launch, and again when Claude's message box is no longer found) and downloads updates from GitHub. The showcase website requests release information from the GitHub API to select the right installer. GitHub therefore receives these update and download requests; they are not analytics sent to Cénacle.
- The website stores your language and theme choices in your browser's local storage.
- The app loads provider websites directly. If a provider icon is not bundled, it may also retrieve that icon from the provider's website.

## Permissions

Service pages are websites, so the app grants them only what a chat needs: notifications, copy and paste, full screen and the **microphone** (voice mode). The camera, screen capture, location and every other permission are refused. Only the page itself, not an embedded third-party frame, can use notifications or the microphone. The policy is in `src/main/permissions.ts`.

## Messages sent by the app

Cénacle never writes in a service by itself, except for what you ask for: the **automatic greeting** you tick for an account (Settings), a **message you schedule** yourself, which is stored in `state.json` until it is sent, and the **resume** of a conversation that the usage limit cut short, only if you accept it or set an account to automatic (the address of that conversation is stored in `state.json` until it is sent). For the greeting: when its quota resets, it types one short word in a hidden page that uses that account's own session, and in the conversation it used the last time. Nothing is read from the conversation: only whether the message box was found, the text went in, and a reply started. A scheduled message goes the same way, in the conversation you wrote it for. By default nothing is ever sent: these are off until you ask (a resume is only offered, never sent without your answer).

## Waking the Mac

The optional **Wake the Mac** setting (off by default, macOS only) asks for your administrator password once and writes a sudo rule in `/etc/sudoers.d/cenacle-wake`. The rule only lets your user schedule or cancel a wake event named "Cenacle" with `pmset`: it cannot run anything else as administrator. Cénacle never stores your password (macOS handles the prompt). **Remove the permission** deletes the file.

## Passwords and passkeys

What does **not** work today, and why:

- **Password autofill from the system (macOS: Apple Passwords / iCloud Keychain)** is not offered in Electron apps. Electron has an open feature request for macOS system password providers on HTML fields ([electron/electron#54142](https://github.com/electron/electron/issues/54142)). For third-party browser engines, Apple's iCloud Passwords integration additionally requires a restricted entitlement (`com.apple.developer.browser`) that Apple grants on request, as another Chromium-based browser documented ([ego-lite#362](https://github.com/citrolabs/ego-lite/issues/362)).
- **Touch ID and passkeys**: Electron only offers them after `app.configureWebAuthn`, and they require a code-signed app with Apple entitlements. Passkeys already stored in your iCloud Keychain would not appear. On the Google sign-in screen, choose "Try another way" and use your password with two-step verification.

What you can do:

- Copy the password from your password manager, then paste with ⌘V or right-click → Paste (the context menu is there for this).
- Third-party password managers: 1Password's Universal Autofill (⌘\) is reported to work in some signed Electron apps (same issue #54142); it has **not** been tested with this app.

## Where the data lives

- Sessions: `Partitions/` folder inside the app's data folder. One partition per account.
  - macOS: `~/Library/Application Support/Cénacle/`
  - Windows: `%APPDATA%\Cénacle\`
  - Linux: `~/.config/Cénacle/`
- `state.json`, in the same folder: the account list and their settings (name, color, service, the address of the conversation each was on, whether you closed its side panel, whether it says hello by itself and to which conversation, the message you scheduled for it, the resume you accepted for it, what an interruption does and the text of the resume), window size and position, the sidebar's width, mode and shortcuts, the switcher's order and most-recently-used accounts, the layout (single account or grid), the interface's language override and theme, the small icon of each service (the favicon its page announces, looked up on the service's start page or at `/favicon.ico`, through the account's own session), what the usage tracker remembers of each account's usage window, and the "Wake the Mac" setting. If this file cannot be read whole (damaged, or edited by hand), Cénacle keeps a copy next to it (`state.unreadable-<date>.json`) before writing a new one, and tells you at launch; to restore it, quit the app, repair the copy and give it the name `state.json`.
- `web-push.json`, in the same folder, only once a service page has subscribed to push (Claude's and Perplexity's do): the push subscriptions the app made for your accounts (an address on Mozilla's push service, and the keys that only the app has to read what is sent there). The file is encrypted with the key the system keeps for the app (DPAPI on Windows, the keyring on Linux) when there is one, and readable by you only otherwise. On macOS it is not encrypted and the Keychain is not used: without an Apple Developer ID, macOS would ask for your password after every update. If the file cannot be decrypted (including one that an earlier version encrypted on macOS), it is set aside as `web-push.json.unreadable` and the accounts subscribe again. The app then keeps a connection to that service (`push.services.mozilla.com`), which tells it when a message came; a message is read inside the app, and only the names and kinds of its fields (a text, a number, an identifier) reach the diagnostics journal, never a value, a title or a text.
- `diagnostics.json`, in the same folder: the diagnostics journal (Settings → Diagnostics). It also notes what service pages do about notifications and web push (permission asked, service worker registered, push subscription tried and how it ended — only the host of a push service; the requests of the page to its own service about notifications, and of its service worker to the push servers, as a method, an address with every identifier masked and a status; the kind of message between a page and its service worker; the warnings and errors of the worker's console that are about push; for the requests of a page about notifications and their settings, the names of the fields and the kind of each value (a string by its length, a switch by its value), never a value that is text; never a title, a text, a query or a content). Entries older than 7 days, or past the newest 5,000, are dropped. When a usage banner cannot be understood, the entry keeps the start of its text — up to 160 characters if the page pointed it out by its own marker, 80 if found by scanning the page — and nothing more of it.
- Development tools, dev builds only — their menu items (`View → Development`) are absent from a packaged app, so none of this applies once installed:
  - **Capture search DOM**, **Capture send requests** and **Capture conversation DOM** each save, to `search-captures/`, `send-captures/` and `dom-captures/`, what they grab from the active account's page to keep the app's per-service code working against real markup: the first keeps a search-results panel's markup in full (only very long image or link addresses are shortened); the second keeps only the method, path (ids masked), status and answer type of each request the page made, never a body; the third keeps the open conversation's markup with every text and long attribute value cut to a short snippet (40 and 120 characters).
  - **Record session** saves one combined timeline — requests and page changes as above (a page change keeps only its tag, `data-testid`, role and a few watched attributes, never text), plus the journal's own decisions — to `session-recordings/`.
  - **Send test message** sends a real short message ("Bonjour") in a new conversation, from a hidden window, and asks first since it counts against the account's usage limit; it saves nothing to a file.
- Session data is never stored in the project folder.
