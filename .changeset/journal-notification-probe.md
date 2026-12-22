---
'cenacle-ai': patch
---

The diagnostics journal now also notes what a service page does about notifications and web push (permission asked, service worker registered, push subscription tried and how it ended, notification raised), to find out why a service's own notification does not show. Pages are only observed, never changed, and no notification text is kept.
