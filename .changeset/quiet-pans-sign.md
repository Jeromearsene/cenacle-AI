---
"cenacle-ai": patch
---

macOS: releases are signed with the same self-signed certificate from one version to the next, so Homebrew stops reporting a changed signer at each upgrade (it does one last time when you move to this version).
