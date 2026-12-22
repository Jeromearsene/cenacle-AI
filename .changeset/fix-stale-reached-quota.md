---
'cenacle-ai': patch
---

Fixed: an account could keep showing "usage limit reached, back at …" for hours after it had
actually started answering again, several messages running. The first message after "reached"
is still excused, as the reply already in flight when the banner appeared; a further one now
corrects the state instead of leaving it standing until its (possibly mistaken) reset time.
