# Development

[![CI](https://github.com/Jeromearsene/cenacle-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/Jeromearsene/cenacle-AI/actions/workflows/ci.yml)
![Electron](https://img.shields.io/github/package-json/dependency-version/Jeromearsene/cenacle-AI/dev/electron?label=Electron&logo=electron&logoColor=white&color=47848F)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Preact](https://img.shields.io/badge/Preact-673AB8?logo=preact&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Lint: Biome](https://img.shields.io/badge/lint-Biome-60A5FA?logo=biome&logoColor=white)

**English** · [Français](fr/development.md)

← [Back to the README](../README.md)

## Run from source

```bash
yarn install
yarn dev        # development, with hot reload of the interface
yarn build      # build into out/
yarn start      # run the built app
```

The project uses Yarn 4 (4.18.1) with `nodeLinker: node-modules` in `.yarnrc.yml`: Electron does not work with Plug'n'Play.

Run from source, the app shows a different icon (the mark with a "DEV" pill) in the Dock, the taskbar and the window switcher, so you can tell it from an installed Cénacle. Packaged builds (`yarn dist`, `yarn dist:dir`) keep the real icon.

**Pinned versions**

- With [Volta](https://volta.sh): the `volta` key in `package.json` pins Node (22.23.5) and Yarn (4.18.1).
- Without Volta: `corepack enable` is enough, the `packageManager` field names the Yarn version.
- Volta only clearly documents Yarn 1.x and 3+. If Volta cannot fetch Yarn 4, remove the `"yarn"` line from the `volta` key and use Corepack.

**Yarn quarantine**: by default Yarn 4 refuses versions published less than 24 hours ago (`npmMinimalAgeGate`); `yarn up <package>` updates a dependency once its latest release is old enough.

The Electron binary (about 100 MB) is downloaded by `yarn install` (the `postinstall` script). If that download failed or did not happen, `node node_modules/electron/install.js` runs it again; without it, `yarn dev` and `yarn start` stop with "Electron uninstall".

## Tooling, tests and releases

Stack: Electron, TypeScript (strict), [electron-vite](https://electron-vite.org), Preact, Tailwind CSS 4, [Biome](https://biomejs.dev) (lint and format), Playwright. The service pages are real web pages, with no code of ours.

```bash
yarn dist        # build the installers for the current system into release/
yarn dist:dir    # same, unpacked (quick check of the packaging)
yarn changeset   # describe a change for the changelog (see below)
yarn lint        # Biome: lint + format check (yarn lint:fix to fix, yarn format to format)
yarn typecheck   # TypeScript, main process + interface
yarn check       # lint + typecheck
yarn test:e2e    # builds the app, then runs the end-to-end tests
yarn test:scripts # tests of the scripts/ folder (the Homebrew cask updater, the dev signing)
yarn branches:clean   # lists the merged branches, local and on GitHub (--delete removes them; needs gh)
yarn sign:electron   # macOS: signs the Electron.app of `yarn dev` so notifications show (run by `yarn install`)
yarn screenshots  # builds the app, then retakes the screenshots of the docs and the website, records the animations
yarn animations   # builds the app, then records the animations of the README and the website
yarn site:images  # lighter WebP copies of those screenshots for the website (needs ImageMagick)
yarn site:dev     # builds the website and serves it on http://localhost:8080/cenacle-AI/
```

The tests drive the Electron app with Playwright against a fake local service (the `MULTI_TEST_URL` variable, ignored in a packaged app): no network access, no real account. They are not exhaustive, but cover (among others) adding and renaming an account, the grid layout (dragging, removing, resizing), the three sidebar modes and sidebar resizing, cookie and storage isolation between accounts, the browser identifier of each service, the account switcher and its shortcuts, usage limits, the automatic greeting and scheduled messages, waking the Mac, notifications, the diagnostics journal, settings, i18n, permissions, and the right-click context menu. On Linux without a display: `xvfb-run -a yarn test:e2e` (the tests add `--no-sandbox` by themselves when running as root or in CI). On Linux, if Electron stops at startup with a "SUID sandbox helper" error (common on recent Ubuntu), run `yarn dev --no-sandbox`.

**Continuous integration** (`.github/workflows/ci.yml`) runs on every push to `main` and on every pull request: lint and format, type check and build on Linux, and the end-to-end tests on macOS, Linux and Windows at the same time, the suite of each system split across several machines (see the matrix in `.github/workflows/ci.yml`; `yarn test:e2e --shard=1/2` runs the first half locally). A pull request that only touches `docs/**`, `site/**`, `.changeset/**`, `**.md`, `LICENSE` or `NOTICE` skips CI, and the "Version packages" branch (`changeset-release/main`) is not tested again on every push to it. The Homebrew cask pull request (`chore/homebrew-cask-*`) skips the end-to-end tests: the cask workflow below is what checks it. Dependabot proposes weekly dependency updates. A second workflow (`.github/workflows/cask.yml`) runs when the Homebrew cask changes: on Apple Silicon and Intel runners it taps the repository, runs `brew style` and `brew audit`, installs the app, checks its version, architecture, signature and quarantine flag, launches it, then uninstalls it with `--zap`.

**Releases and changelog** use [Changesets](https://github.com/changesets/changesets). A change that users can notice comes with a changeset (`yarn changeset`, one line describing it). Once merged on `main`, a bot keeps a "Version packages" pull request up to date; merging it bumps the version, updates `CHANGELOG.md`, tags the release and builds the installers for the three systems (`.github/workflows/release.yml`). The new release stays a pre-release until all the installers are attached, then `scripts/ci/promote-release.mjs` makes it the latest one, unless a newer one already is: until then the website, the app's updater and Homebrew stay on the previous release. If a build fails, run the workflow by hand (Actions > Release > Run workflow) with the tag: it builds the installers again and promotes the release. The app checks for updates on startup when packaged (`src/main/updater.ts`).

**Homebrew**: this repository is also a Homebrew _tap_ (users run `brew tap Jeromearsene/cenacle <this repository's URL>`, then `brew install --cask jeromearsene/cenacle/cenacle`). The cask is `Casks/cenacle.rb`, edited by hand except for three values: the version and the SHA-256 of the two macOS `.dmg` files. Once the installers of a release are attached, the release workflow runs `scripts/homebrew/update-cask.mjs`, which reads those values from the release and opens a pull request; merging it is what publishes the new version to Homebrew users. The pull request merges itself once its checks pass. For that, the repository needs a `CASK_PR_TOKEN` secret (Settings > Secrets and variables > Actions): a fine-grained personal access token limited to this repository, with read and write access to Contents and Pull requests. GitHub holds back the checks of a pull request opened with the workflow's own token until somebody approves them, so without the secret, or once the token has expired, the pull request has to be approved and merged by hand. The "Version packages" pull request is opened with the same secret, so that its checks (skipped, see above) start without an approval; without the secret they wait for one, and show as failed when the pull request is merged first: there is nothing to approve. The release job tries the token first: if it has expired or was revoked, the workflow's own token is used and a warning says so, so the versioning and the tagging never depend on it. To do the update by hand: `node scripts/homebrew/update-cask.mjs --tag v0.8.0`. The workflow leaves the cask alone when the tag is not the latest release (a manual run on an old release). If the installers' names (`artifactName` in `electron-builder.yml`) or the app bundle's name change, change the cask too: `yarn test:scripts` checks that they agree. A signed and notarized app would let the cask drop its `postflight_steps` block that removes the quarantine flag.

**macOS signature**: there is no Apple Developer ID. Releases are signed with a self-signed certificate kept in the `MAC_SIGN_P12` (the `.p12` in base64) and `MAC_SIGN_P12_PASSWORD` secrets: without a certificate, each build is a new signer for macOS, and `brew upgrade` says so. electron-builder only picks up certificates the system trusts, so it signs ad hoc and `scripts/signing/sign-mac.mjs` (its `afterSign` hook) signs again. Without the secrets the app stays ad hoc, with a warning in the workflow. Create the certificate once with `sh scripts/signing/create-mac-cert.sh <new folder>` and keep a copy: replacing it changes the signer for every user. CI packages the app with a throwaway certificate to check all this. It does not remove Gatekeeper's warning, which only a notarized app avoids. Nor does it give a Team ID: without one, the Keychain ties an item to a single build and asks for the password after every update, so the app never calls `safeStorage` on macOS (see `systemSecrets` in `src/main/secret-file.ts`).

**Development tools** (View → Development, only when the app is run from source, never in an installed one) help to keep up with the services' pages, which change without notice: _Capture send requests_ lists the POST requests of the active account's page and which ones were taken for a message sent, _Capture conversation DOM_ saves the cleaned markup of the open conversation, _Capture search DOM_ does the same for the search panel, and _Send test message_ sends a message from a hidden window to check that step on the real service. _Record session_ is for refining what the app detects (the estimated reset of a usage window, for one): start it, do what you want to observe in the page (send a message, wait for the usage banner), then stop it. The report puts on one timeline every request (method, path with ids masked, the names of the query parameters, status, type), the shape of each JSON, event-stream or protobuf answer read through the page's debugger (field names and kinds, or field numbers for protobuf; a moment shows as its distance from now, `time(+4h52m)`), the elements of the page that appeared, went away or changed (tag, `data-testid`, role, a few state attributes) and the entries of the diagnostics journal. It never holds a text, a query value or a body; if the debugger cannot be attached (DevTools is open on the page), the answers are left out and the rest is still recorded. The report is copied to the clipboard and saved in the `session-recordings` folder of the data folder.

**Screenshots** (`yarn screenshots`, script in `scripts/screenshots/`) are retaken from the built app, against a fake service that shows demo conversations: no account and no personal data, in a temporary data folder. It writes `grid`, `grid-dark`, `grid-drag` and `quota` in English and in French (`fr-` prefix) into `docs/images/`, at twice the pixel density (2560 × 1600 px) whatever the screen. A file is only replaced by a picture that really differs from it (two runs never give exactly the same pixels), like the animations. The workflow `captures.yml` runs the smallest scene of each script on the pull requests that can break them, so a broken script does not wait for a release to be noticed. Options: `--lang fr`, `--only grid,quota`, `--scale 1` and `--out <folder>`. Run it on a machine with a display (`xvfb-run -a -s "-screen 0 2800x1800x24" yarn screenshots` on Linux). The images are identical from one run to the next (the clock shown in the quota banner is fixed). On Linux, to get the look of the repository's images, install the Inter font (`apt install fonts-inter`) and copy `scripts/screenshots/fonts.conf` to `~/.config/fontconfig/fonts.conf`. You do not have to run it for a release: the Release workflow retakes the screenshots on a Linux runner each time the "Version packages" pull request is opened or updated, runs `yarn site:images` if any of them changed, and pushes them to that pull request as a `chore: update the screenshots` commit (nothing is pushed when they did not change). Review the images in that pull request before merging it, and wait for the Screenshots job of the Release workflow to finish: if the pull request is merged first, the branch is gone, so the job retakes the images from `main` and opens a pull request of its own (`chore/update-screenshots`) with them. Merge that one too: otherwise the images are only retaken with the next version. That job has its own lock, so it does not hold up the releases behind it. Commits pushed with the workflow's token do not start the CI checks; push an empty commit to the branch if you need them. The service pages are views laid over the window, so the script captures each one and lays it over the interface page before taking the picture; the native window frame is not in the images.

**Animations** (`yarn animations`, script in `scripts/screenshots/animations.mjs`) use the same fake service as the screenshots. It writes `grid-loop` and `grid-loop-dark` (a WebP in `docs/images/` for the README, an MP4 and its poster in `site/assets/` for the website) and `tour` (website only), in English and in French. It needs `ffmpeg`, `img2webp` and `cwebp` (`brew install ffmpeg webp`, or `apt install ffmpeg webp`). Options: `--lang fr`, `--only tour`, `--force`. It is not a screen recording: the script takes one picture per step and draws the pointer and the pressed keys over it, so the transitions of the app do not show. Shortcuts are written both ways, `⌘` for macOS and `Ctrl` for Windows and Linux, whatever the system that records. The clock of the app is frozen, and the files of the repository are only replaced when the new video looks different from theirs: two runs differ by a few shades, which would otherwise mean new binaries at every release. The Screenshots job of the Release workflow records them after the screenshots; if that fails, the previous animations are kept and the job shows a warning.

**Busy macOS runners**: GitHub's macOS runners are sometimes all busy. After about 15 minutes a job is cancelled with the message "The job was not acquired by Runner"; the code is not at fault. The workflow `retry-unacquired.yml` runs those jobs again (at most 3 attempts in all) when this is the only thing that went wrong. A CI run is run again at once; a release waits 30 minutes before its 2nd attempt and 60 before its 3rd. When a release has no attempt left, the workflow opens an issue with the tag to run by hand (one per tag). It leaves alone a run with a failed test, a run stopped by hand or by a newer push, and a CI run whose commit is no longer the newest of its branch. To see what it would do for a run, start the workflow by hand (Actions > Retry unacquired jobs) with a run id and the dry run box ticked.

**Website** (`site/`, published on GitHub Pages): `site/index.html` is the template, in English, and `site/i18n.js` holds the texts in both languages. `yarn site:build` (or `yarn site:dev` to also serve it) writes `_site/` with one complete static page per language, `/` and `/fr/`, each with its own title, description, canonical and `hreflang` links, share image and structured data, plus `sitemap.xml`; the GitHub Pages workflow runs the same build. That workflow also runs once a day to count the installer downloads (`scripts/site/downloads.mjs`, published under `badges/` for the README badges). The page loads no font and no dependency: `main.js` only adds the OS detection, the GitHub numbers (version, stars), the carousel and the theme. After retaking the screenshots, run `yarn site:images` (WebP copies in `site/assets/`, full size and 1280 px, needs ImageMagick) and, if the grid capture or the hero changed, `yarn site:og` (the 1200 × 630 share cards; needs `npx playwright install chromium` once). The Release workflow runs both when it retakes the screenshots, the share cards only if the grid capture changed: run `yarn site:og` by hand when only the text of the hero changed.

```
src/main/index.ts                  main process: window, one view per account, layout, menu
src/main/providers.ts              supported services (URL, browser identifier, sign-in domains)
src/main/permissions.ts            permissions granted to service pages
src/main/state.ts                  reading / validating / writing state.json
src/main/context-menu*.ts          right-click menu (pure template + wiring)
src/main/account-notifications.ts  notification title and color dot of an account
src/main/app-icon.ts               which icon the app shows, real build or dev (pure)
src/main/quota.ts                  usage-limit state per account, reset timers
src/main/diagnostics-log.ts        7-day journal of usage-window / scheduled-message / resume / wake decisions, shown, copied and exported in the settings (pure, tested)
src/main/landmark-alert.ts         which accounts have lost their message box, and the diagnostic to copy (pure, tested)
src/main/landmark-check.ts         passive check that Claude's message box is still found, for the diagnostics journal (pure, tested)
src/main/estimate-accuracy.ts      how good an estimated usage window was, for the diagnostics journal
src/main/auto-message.ts           sends a message by itself when a usage window ends (a scheduled message, a resume, or a greeting)
src/main/auto-send.ts              sends a message from a service's own page, in a hidden window
src/main/hidden-window.ts          the window a message is sent from, never shown
src/main/sent-message.ts           tells when a message was sent from a service page
src/main/wake.ts                   wakes the Mac from sleep when a usage window ends (macOS, experimental)
src/main/wake-run.ts               runs wake.ts's commands, for real or against a fake Mac (tests)
src/main/switcher-view.ts          the account switcher's panel, on the Electron side
src/main/switcher-session.ts       one use of the switcher: shortcut held, Tab, release
src/main/shortcut-hint.ts          detects the shortcut key being held (pure)
src/main/unread.ts                 which accounts raised a notification not yet seen (pure)
src/main/last-url.ts               remembers the conversation each account was on (pure)
src/main/provider-icons.ts         each service's small icon (favicon), kept as a data URL
src/main/key-input.ts              a keyboard event as the main process reads it (pure)
src/main/menu-guard.ts             holds the app menu's shortcuts back while the switcher holds the keys
src/main/limit-answer.ts           what a service answers when a usage limit refuses a message
src/main/limit-reader.ts           reads that refused answer through the page's debugger
src/main/updater.ts                checks GitHub Releases for an update (packaged app only; AppImage and Windows)
src/main/dom-capture.ts            dev tool: captures the open conversation's DOM
src/main/search-capture.ts         dev tool: captures the search panel's DOM
src/main/send-capture.ts           dev tool: lists POST requests and which were a message sent
src/main/session-recorder.ts       dev tool: records one timeline of a service page's requests and DOM changes
src/main/response-probe.ts         reads the shape of JSON / event-stream / protobuf answers, for the session recorder
src/main/json-shape.ts             shape of a JSON answer, for the session recorder
src/main/proto-shape.ts            shape of a protobuf answer, for the session recorder
src/main/notification-test.ts      dev tool: "Test notifications"
src/main/web-push.ts               the push subscriptions the app makes for service pages, and what a push says
src/main/autopush.ts               connection to Mozilla's push service (WebSocket, Electron-free)
src/main/web-push-crypto.ts        keys and decryption of Web Push messages (aes128gcm and aesgcm)
src/preload/index.ts               minimal bridge to the interface (contextBridge)
src/preload/service.ts             preload of service pages: exposes nothing; dresses up notifications, reads the usage banner, keeps the side panel closed
src/shared/grid.ts                 grid layout tree: drops, resizing, geometry (pure, tested)
src/shared/layouts.ts              library of saved grid layouts (pure, tested)
src/shared/quota.ts                reading the usage-limit banner, hourglass maths (pure, tested)
src/shared/metrics.ts              memory / CPU per account from the process list (pure, tested)
src/shared/types.ts                types shared by the three
src/shared/i18n.ts                 English and French interface strings
src/shared/shortcuts.ts            "go to account n" shortcuts (pure)
src/shared/sidebar.ts              sidebar width bounds and persistence (pure)
src/shared/switcher.ts             the order accounts are cycled through by the switcher
src/shared/account-order.ts        reordering the sidebar's accounts (pure, tested)
src/shared/provider-view.ts        filtering and grouping the sidebar's account list (pure)
src/shared/relaunch-status.ts      what the settings say about one account's automatic greeting
src/shared/resume.ts               what an account does when the usage limit cuts a reply short: never, ask, or automatic (pure, tested)
src/shared/contrast.ts             WCAG contrast maths for account colors (pure)
src/shared/focus-ring.ts           the two themes' gutter and ink, kept in step with styles.css
src/shared/id.ts                   account id rules (used in file names and messages)
src/renderer/                      Preact + Tailwind interface (sidebar, cell headers, grid overlay)
resources/                         app icon (SVG source, PNG, ICO, ICNS) and its dev variant (icon-dev.*, icon-mac-dev.png)
e2e/                               Playwright tests
Casks/cenacle.rb                   Homebrew cask (this repository is its own tap)
scripts/ci/                        runs CI jobs again when GitHub gave them no runner, with its tests
scripts/dev/                       signs the dev Electron.app after install so notifications show, with its tests
scripts/git/                       deletes the merged branches, with its tests
scripts/homebrew/                  updates the cask after a release, with its tests
scripts/signing/                   signs the macOS releases with the self-signed certificate, with its tests
scripts/screenshots/               retakes the screenshots of the docs and the website
scripts/site/                      builds the website (EN/FR pages), its images and share cards
.github/                           CI, release and cask workflows, Dependabot
docs/                              the documentation (English; French in docs/fr/)
```

## Adding a language

To add a language to the app's interface, add its code to `LOCALES`, its own name to `LOCALE_LABELS`, and a full set of messages in `src/shared/i18n.ts` (TypeScript refuses an incomplete set), then add a test line in `e2e/i18n.spec.ts`. That's all the app itself needs. To also offer it on the website, add a full set of messages to `site/i18n.js`'s `messages` object and its code to `LANGS` in `scripts/site/build.mjs`. To also offer the docs in it, add a `docs/<code>/` folder mirroring every `docs/*.md` page, and a `README.<code>.md` at the root mirroring `README.md`. To try a language without changing the system one, start the app unpackaged with `CENACLE_LANG=fr yarn dev` (see [Environment variables](#environment-variables)).

## Automation (Playwright / Puppeteer), off by default

```bash
CENACLE_DEBUG_PORT=9222 yarn dev
```

This opens the Chrome debugging protocol on `127.0.0.1:9222` only (see [Environment variables](#environment-variables)). Example:

```js
const { chromium } = require('playwright-core');

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
for (const context of browser.contexts()) {
  for (const page of context.pages()) console.log(page.url());
}
```

Careful: any local process that can reach this port controls every signed-in session. Do not leave the variable set permanently. Also check the services' terms of use before automating anything.

## Environment variables

Every variable the app reads from `process.env`, what it does, and whether it still has an effect once the app is packaged (`app.isPackaged`):

| Variable                        | Effect                                                                                                    | Where it works                                                                                               |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `CENACLE_LANG`                  | Starts the app in that language without changing the system locale, e.g. `CENACLE_LANG=fr yarn dev`       | Dev only                                                                                                     |
| `CENACLE_DEBUG_PORT`            | Opens the Chrome DevTools Protocol on `127.0.0.1` at that port, for Playwright/Puppeteer automation       | Dev and packaged builds                                                                                      |
| `CENACLE_DISABLE_UPDATES`       | Turns off the GitHub Releases update check                                                                | Packaged builds only — the check itself never runs from source, so the variable has nothing to disable there |
| `MULTI_TEST_URL`                | Points every service at this address instead of its real one, for tests against a local server            | Dev only                                                                                                     |
| `CENACLE_ICONS_DIR`             | Reads service icons from this folder instead of the bundled `resources/provider-icons`, for tests         | Dev only                                                                                                     |
| `CENACLE_TEST_WAKE_LOG`         | Replaces the Mac wake check with a line appended to this log file, for tests                              | Dev only                                                                                                     |
| `CENACLE_ANIMATIONS`            | Forces CSS animations on (`1`) or off (`0`); the CI machines set it to turn animations off                | Dev and packaged builds                                                                                      |
| `CENACLE_TEST_SWITCHER_IDLE_MS` | Overrides the account switcher panel's idle delay, so a test does not wait minutes for its page to settle | Dev and packaged builds                                                                                      |

`CENACLE_DEBUG_PORT`, `CENACLE_ANIMATIONS` and `CENACLE_TEST_SWITCHER_IDLE_MS` are not guarded by `app.isPackaged`, so they also work in an installed build, even though only the first is meant to be used that way. The others are read only when `!app.isPackaged` and are ignored once the app is packaged.
