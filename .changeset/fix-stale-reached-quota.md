---
'cenacle-ai': patch
---

Fixed: an account could keep showing "usage limit reached, back at …" for hours after it had
actually started answering again. A message going through now corrects a "reached" state that a
message getting through proves wrong, instead of leaving it standing until its (possibly
mistaken) reset time.
