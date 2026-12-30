<p align="center"><img src="resources/icon.png" alt="Cénacle icon" width="128"></p>

<h1 align="center">Cénacle</h1>

<p align="center">
  <strong>All your AI assistants, side by side, in a single window.</strong><br>
  Several Claude, ChatGPT, Gemini and Perplexity accounts, each in its own isolated session.
</p>

<p align="center"><strong>English</strong> · <a href="README.fr.md">Français</a> · <a href="https://jeromearsene.github.io/cenacle-AI/">Website</a></p>

<p align="center">
  <a href="https://github.com/Jeromearsene/cenacle-AI/releases/latest"><img src="https://img.shields.io/github/v/release/Jeromearsene/cenacle-AI?label=release" alt="Latest release"></a>
  <a href="https://github.com/Jeromearsene/cenacle-AI/releases"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fjeromearsene.github.io%2Fcenacle-AI%2Fbadges%2Fdownloads-total.json" alt="Downloads"></a>
  <a href="https://github.com/Jeromearsene/cenacle-AI/actions/workflows/ci.yml"><img src="https://github.com/Jeromearsene/cenacle-AI/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey" alt="Platforms: macOS, Windows, Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-CC%20BY--NC--SA%204.0-lightgrey" alt="License: CC BY-NC-SA 4.0"></a>
</p>

A free plan here, a work account there, a personal one on the side. Cénacle puts them all in one window: switch with a shortcut, or lay them out side by side to compare the answers of several assistants to the same question. Nothing gets mixed up: every account keeps its own session.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/grid-loop-dark.webp">
    <img src="docs/images/grid-loop.webp" alt="Cénacle: three accounts side by side in grid mode, then one cell dragged below another (demo conversations)" width="860">
  </picture>
</p>

<p align="center">
  <a href="https://jeromearsene.github.io/cenacle-AI/#tour">▶ Watch the one-minute tour</a>
</p>

## ✨ Features

- **Many accounts, one window**: Claude, ChatGPT, Gemini and Perplexity, including several accounts of the same service.
- **Isolated sessions**: each account has its own cookies and storage. Sign in once, it is remembered.
- **A grid you arrange yourself**: drag and drop accounts to build rows and columns, swap them, resize them. The layout is kept between launches, and you can save several under a name, each with its own shortcut and one click away in the sidebar ([more](docs/grid.md#saved-layouts)).
- **Usage limits at a glance**: when Claude says you are close to your limit, the account shows a pill, the time it comes back and an hourglass, and you get a notification when it is usable again.
- **Claude's own notifications, on the right account**: when an answer is finished in an account you are not looking at, you get the notification Claude would show in a browser (conversation title, start of the reply) with the account's name and color; a click brings you to it ([more](docs/usage.md#the-basics)).
- **Fast to drive**: ⌘1…⌘9 to jump to an account, Ctrl+Tab to cycle (hold it to see the accounts). Hidden accounts keep running, so a long answer is not interrupted.
- **Global search**: find a conversation across every account at once, as you type (⌘⇧F / Ctrl+Shift+F) ([more](docs/usage.md#global-search)).
- **Pin a conversation**: keep one of an account's own conversations within reach in the sidebar, and arrange it on the grid like an account ([more](docs/usage.md#pinned-conversations)).
- **No telemetry, no conversation collection**: Cénacle has no backend and sends us no analytics, usage data or conversation content. Messages go directly to the service you choose; locally, the app only observes Claude's short usage-limit banner (to show its reset time), when a reply starts, whether the side panel is open (to keep it closed if you closed it), and, while you search, what each service's own search results already show.
- **Cross-platform, in English and French**: macOS, Windows and Linux, with a light, dark or system theme ([⚙ Settings](docs/usage.md#language-and-theme)).
- **Automatic greeting**: have a Claude account start its next usage window by itself as soon as the quota resets, instead of waiting for your next message ([more](docs/usage.md#automatic-greeting)).
- **Scheduled messages**: write a message now and have it sent once, when the usage window ends ([more](docs/usage.md#scheduled-message)).
- **Resume after an interruption**: when the usage limit cuts an answer short, Cénacle offers to carry on in that same conversation as soon as the quota is back ([more](docs/usage.md#resume-after-an-interruption)).
- **Wake the Mac**: have Cénacle wake a sleeping Mac just before a scheduled message, a resume or a greeting is due ([more](docs/usage.md#waking-the-mac-macos)).
- **Three sidebar modes**: full, icons only, or hidden entirely, one shortcut away ([more](docs/usage.md#the-basics)).
- **Reorder, filter and group accounts**: drag accounts into the order you want, or filter and group them by service once you use more than one ([more](docs/usage.md#the-basics)).
- **Account switcher**: hold the switch-account shortcut to see every account and pick one, with a mark on usage limits and unread notifications ([more](docs/usage.md#shortcuts)).
- **Per-account resource usage**: see the memory and CPU each account takes, and what is shared between them ([more](docs/usage.md#the-basics)).
- **Side panel (Claude)**: stays closed across restarts and reloads if you had closed it ([more](docs/usage.md#the-basics)).

## ⬇️ Download

Get the latest installer from the [releases page](https://github.com/Jeromearsene/cenacle-AI/releases/latest):

| System  | File                             | Downloads                                                                                                                                     |
| ------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS   | `.dmg` (Apple Silicon and Intel) | ![Downloads macOS](https://img.shields.io/endpoint?url=https%3A%2F%2Fjeromearsene.github.io%2Fcenacle-AI%2Fbadges%2Fdownloads-macos.json)     |
| Windows | `.exe` installer                 | ![Downloads Windows](https://img.shields.io/endpoint?url=https%3A%2F%2Fjeromearsene.github.io%2Fcenacle-AI%2Fbadges%2Fdownloads-windows.json) |
| Linux   | AppImage or `.deb`               | ![Downloads Linux](https://img.shields.io/endpoint?url=https%3A%2F%2Fjeromearsene.github.io%2Fcenacle-AI%2Fbadges%2Fdownloads-linux.json)     |

On a Mac you can also install it with [Homebrew](https://brew.sh):

```bash
brew tap Jeromearsene/cenacle https://github.com/Jeromearsene/cenacle-AI
brew install --cask jeromearsene/cenacle/cenacle
```

The app is **not code-signed yet**, so macOS and Windows warn you at the first launch: [here is how to open it](docs/install.md#platforms) (installed with Homebrew, macOS does not warn you). It updates itself on Windows and on Linux (AppImage only); on macOS, until it is signed, run `brew upgrade --cask cenacle` or download each new version. Prefer building it yourself? See [Development](docs/development.md#run-from-source).

## Works with

**Claude**, **ChatGPT**, **Gemini** and **Perplexity** today. Another service is a single entry in the code ([how to add one](docs/services.md#adding-a-service)): Grok, a self-hosted chat…

## 📚 Documentation

- [Installation](docs/install.md): platforms, Homebrew (macOS), first launch on macOS, updates.
- [Using Cénacle](docs/usage.md): accounts, shortcuts, notifications, usage limits, language.
- [The grid](docs/grid.md): arrange, resize and remove cells.
- [Services](docs/services.md): what is supported, adding a service, Gemini and Google sign-in, known limits.
- [Privacy, permissions and sign-in](docs/privacy.md): isolation, permissions, passwords and passkeys, where your data lives.
- [Development](docs/development.md): build from source, tests, releases, project layout.
- [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md)

## Roadmap

- Shared memory between accounts through a common MCP server.
- Usage limits for ChatGPT, Gemini and Perplexity (Claude only for now).
- Menu bar icon.
- Code signing and notarization (needed for macOS updates, Touch ID and passkeys).
- More services.

## ☕ Sponsors

If you find Cénacle useful, consider supporting its development:

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/jeromearsene)
[![GitHub Sponsors](https://img.shields.io/badge/GitHub%20Sponsors-ea4aaa?style=for-the-badge&logo=github-sponsors&logoColor=white)](https://github.com/sponsors/jeromearsene)

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=jeromearsene/cenacle-AI&type=Date)](https://star-history.com/#jeromearsene/cenacle-AI&Date)

## Unofficial project

Cénacle is not affiliated with Anthropic, OpenAI or Google. The names Claude, ChatGPT, Gemini and any other service name belong to their respective owners. The app uses no API: it displays the public websites, like a browser would. Read each service's terms of use before relying on it.

## License

[CC BY-NC-SA 4.0](LICENSE) (Creative Commons Attribution-NonCommercial-ShareAlike 4.0).

- **Attribution**: keep the [NOTICE](NOTICE) and credit the original project ([Cénacle](https://github.com/Jeromearsene/cenacle-AI)) and its author in any copy, fork or derivative.
- **NonCommercial**: you may not use it for commercial purposes without a separate agreement and fair payment. To ask for a commercial license, open an issue.
- **ShareAlike**: if you modify it and distribute the result, you must publish your changes under the same license. Pull requests to this repository are welcome but not required.

Because of the NonCommercial clause, this is a _source-available_ license, not an [OSI](https://opensource.org/osd) "open source" one. See [CONTRIBUTING.md](CONTRIBUTING.md) to propose a change. By contributing, you agree that your contribution is released under the same license and that the author may also offer it under a separate commercial license.
