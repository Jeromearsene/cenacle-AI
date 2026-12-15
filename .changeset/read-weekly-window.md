---
'cenacle-ai': patch
---

When Claude refuses a message because a usage limit is reached, its answer tells the weekly window too, which the page's banner does not. Cénacle now reads that answer through the page's debugger (only the refused messages, only the times and how much is used), keeps the weekly reset, and tells both windows in the diagnostics journal. Nothing is shown for it yet.
