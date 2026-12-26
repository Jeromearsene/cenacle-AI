---
'cenacle-ai': patch
---

A test in **View → Development** ("Test: receive the site's push notifications") has the app make the push subscription of a service itself, on Mozilla's push service, instead of the browser (Electron has none): the page is given an address and keys, the app keeps a connection to the push service, reads what the service pushes there and shows a system notification with the account's name and color dot, as the service's own notification would. It is off at every launch.
