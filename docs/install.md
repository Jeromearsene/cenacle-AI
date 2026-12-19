# Installation

**English** · [Français](fr/install.md)

← [Back to the README](../README.md)

## Platforms

| Platform | Status                                                                               |
| -------- | ------------------------------------------------------------------------------------ |
| macOS    | primary platform, used and tested daily by the author                                |
| Linux    | supported; the end-to-end tests run on Linux in CI                                   |
| Windows  | supported; the end-to-end tests run on Windows in CI, but the author does not use it |

Installers (macOS `.dmg`, Windows `.exe`, Linux AppImage and `.deb`) are attached to each [release](https://github.com/Jeromearsene/cenacle-AI/releases); on a Mac you can also [install it with Homebrew](#homebrew-macos), and you can [run the app from source](development.md#run-from-source). The installers are **not code-signed yet**: macOS blocks the first launch of a downloaded `.dmg` (see "First launch on macOS" below), Windows shows a SmartScreen warning, and macOS cannot update itself until the app is signed. Platform-specific remarks are marked "macOS", "Windows" or "Linux" in this document.

## Homebrew (macOS)

[Homebrew](https://brew.sh) installs the app from the same `.dmg` as the releases page, picks Apple Silicon or Intel for you, and updates it. This repository is its own _tap_, so you give Homebrew its address once:

```bash
brew tap Jeromearsene/cenacle https://github.com/Jeromearsene/cenacle-AI
brew install --cask jeromearsene/cenacle/cenacle
```

- **Use the full name** (`jeromearsene/cenacle/cenacle`): recent Homebrew versions only load a cask from a third-party tap when you install it by its full name (this is Homebrew's "tap trust"; `brew doctor` explains it).
- **No warning at the first launch**: the app is signed ad hoc, not with an Apple Developer ID, so macOS would block a downloaded copy. The cask removes the quarantine flag after the install, which is why you can skip "First launch on macOS" below.
- **Updates**: macOS cannot update the app by itself yet, so run `brew update && brew upgrade --cask cenacle`. A new version reaches Homebrew a little after the release: a pull request opened by the release workflow points the cask at it, and it is merged by hand.
- **Uninstall**: `brew uninstall --cask cenacle` removes the app and keeps your accounts and settings. Add `--zap` to delete them too (the `Cénacle` folder in `~/Library/Application Support`, see [Privacy](privacy.md)).
- Needs macOS 13 (Ventura) or later.

Homebrew is for macOS only for now; on Linux and Windows, use the installers above.

## First launch on macOS

If you installed the `.dmg` by hand (the app is not signed or notarized yet):

1. Open the `.dmg`, drag Cénacle to Applications and launch it. macOS refuses to open it.
2. Open System Settings → Privacy & Security, scroll to the message about Cénacle, click "Open Anyway" and confirm. On macOS 15 (Sequoia) and later, the right-click → Open shortcut no longer works.
3. If macOS says the app is "damaged", remove the quarantine flag and launch it again: `xattr -dr com.apple.quarantine /Applications/Cenacle.app`.

Until the app is signed, macOS cannot update it: download each new version from the releases page, or install it with [Homebrew](#homebrew-macos) and run `brew upgrade --cask cenacle`.

## Windows

The installer is not code-signed yet, so Windows may show a SmartScreen warning when you launch it: click "More info", then "Run anyway". Updates then install themselves (see [Updates](#updates) below). The app is built on Electron, whose own platform support covers Windows 10 and later.

## Linux

- **AppImage**: make it executable, then run it — `chmod +x <file>.AppImage && ./<file>.AppImage`. If it refuses to start with a "SUID sandbox helper" error (common on recent Ubuntu), add `--no-sandbox` to that command (see [development.md](development.md#tooling-tests-and-releases) for why; it's the same fix used there for `yarn dev`). If it reports a missing FUSE library, install one — `libfuse2`, for example — if your distribution does not include it.
- **`.deb`**: install it with your system's package tool, for example `sudo apt install ./<file>.deb`. Unlike the AppImage, the `.deb` does not update itself: download each new version from the releases page.

Electron doesn't name a minimum Linux version: it supports distributions still receiving updates from both their maker and from Chromium, which moves forward over time rather than a version number fixed here.

## Reset or uninstall (Windows and Linux)

There is no Homebrew `--zap` here: uninstall the app the normal way for your system (Windows: "Apps" in Settings; Linux: your package manager's remove command for the `.deb`, or just delete the AppImage file), then delete the app's data folder yourself for a clean reset — see [Privacy](privacy.md#where-the-data-lives) for its exact path on each platform.

## Updates

An installed app (not one run from source) checks GitHub Releases at startup and downloads new versions in the background; the update is applied the next time the app quits. On Linux this works for the AppImage, not for the `.deb`. To turn the check off, set the environment variable `CENACLE_DISABLE_UPDATES` to any non-empty value before launching the app.
