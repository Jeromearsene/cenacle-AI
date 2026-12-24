---
'cenacle-ai': patch
---

The diagnostics journal now also notes what a service page does about notifications and web push (permission asked or checked, service worker registered, push subscription tried and how it ended, whether the page believes it is on screen, notification raised), the requests it sends to its own service about notifications or their settings and those its service worker sends to the push servers (method, address with every identifier masked, status), the kind of message between the page and its worker, and the warnings and errors of the worker's console that are about push, to find out why a service's own notification does not show. Pages are only observed, never changed, and no notification text, query, header or content is kept.
