---
'cenacle-ai': minor
---

Claude's own notifications now reach Cénacle: when an answer is finished in an account you are not looking at, a system notification shows the conversation's title and the start of the reply, with the account's name and color dot, and clicking it brings you back to that account, on the conversation when the message names it. Electron has no push service, so the app makes Claude's page's push subscription itself on Mozilla's push service and keeps a connection to it (nothing is connected until a Claude page subscribes). They follow the "Notifications from the services" switch of the notification settings, for every account or for one. To start receiving them in an account, switch "Completed replies" off and on in Claude's own notification settings (an account without a subscription is shown to Claude as one that was never asked, so that it subscribes).
