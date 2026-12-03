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
- In development builds only, diagnostic tools under **View → Development** can be triggered manually. “Capture conversation DOM” saves a cleaned, shortened copy of the visible conversation page to a local file and the clipboard; “Capture search DOM” saves the visible search-results panel locally and copies it to the clipboard; “Capture send requests” records request method, a path with identifiers masked, status and response content type, never request bodies or query strings. These tools are not present in the distributed app. Check a capture before sharing it.

## Connections outside Cénacle

- The desktop app checks GitHub Releases for updates and downloads updates from GitHub. The showcase website requests release information from the GitHub API to select the right installer. GitHub therefore receives these update and download requests; they are not analytics sent to Cénacle.
- The website stores your language and theme choices in your browser's local storage.
- The app loads provider websites directly. If a provider icon is not bundled, it may also retrieve that icon from the provider's website.

## Permissions

Service pages are websites, so the app grants them only what a chat needs: notifications, copy and paste, full screen and the **microphone** (voice mode). The camera, screen capture, location and every other permission are refused. Only the page itself, not an embedded third-party frame, can use notifications or the microphone. The policy is in `src/main/permissions.ts`.

## Messages sent by the app

Cénacle never writes in a service by itself, except for what you ask for: the **automatic greeting** you tick for an account (Settings), and a **message you schedule** yourself, which is stored in `state.json` until it is sent. For the greeting: when its usage window ends, it types one short word in a hidden page that uses that account's own session, and in the conversation it used the last time. Nothing is read from the conversation: only whether the message box was found, the text went in, and a reply started. A scheduled message goes the same way, in the conversation you wrote it for. By default nothing is ever sent: both are off until you ask.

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
- Account list, layout, window size, the address of the last conversation of each account, the address of the conversation of its automatic greeting if you ticked it, the message you scheduled with its conversation, and the small icon of each service (the favicon its page announces, looked up on the service's start page or at `/favicon.ico`, through the account's own session): `state.json` in the same folder.
- Session data is never stored in the project folder.
