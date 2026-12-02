---
'cenacle-ai': minor
---

Add an optional, experimental setting to wake the Mac from sleep at the end of a usage window (Settings → Wake the Mac, macOS only), so that a scheduled message or a greeting goes out while the Mac sleeps. It asks for the administrator password once to add a sudo rule that only allows scheduling and cancelling a `pmset` wake named "Cenacle", keeps the Mac awake until the message is out, and cancels the wake when the app quits.
