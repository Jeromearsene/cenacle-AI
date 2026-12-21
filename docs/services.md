# Services

**English** · [Français](fr/services.md)

← [Back to the README](../README.md)

## Services

| Service    | Status       | Notes                                                                                 |
| ---------- | ------------ | ------------------------------------------------------------------------------------- |
| Claude     | tested       | Magic-link sign-in recommended.                                                       |
| ChatGPT    | to be tested | Email sign-in. The "Continue with Google / Apple / Microsoft" buttons may be refused. |
| Gemini     | experimental | Google sign-in: see "Gemini and Google sign-in".                                      |
| Perplexity | to be tested | Email sign-in. The "Continue with Google / Apple" buttons may be refused.             |

## Adding a service

Services are plain data in `src/main/providers.ts`. To add one (Grok, a self-hosted chat…), add an entry:

```ts
example: {
  id: 'example',                    // lowercase key, same as the object key
  label: 'Example',                 // name shown in the sidebar and menus
  url: 'https://chat.example.com/', // https only
  ua: 'clean',                      // browser identifier policy, see below
  authHosts: ['login.example.com'], // optional: sign-in domains specific to this service
},
```

- `ua`: start with `'clean'`. If the service refuses to sign in (Google does), try `'native'`.
- `authHosts`: sign-in popups that open on these domains stay inside the app, in the right account's session. Google, Microsoft and Apple sign-in are already handled for every service.
- Run `yarn test:e2e`: a test checks that every entry is well-formed. Then open a pull request.

## Optional capabilities

A service gets no extra feature for free: each one switches on only when its own entry in `PROVIDERS` (`src/main/providers.ts`) sets the matching field. A new service's markup is its own to change at any time, so these all depend on reading the page's current markup, through the development tools below (dev builds only, `View → Development`).

- `usageBanner`: the service shows a usage-limit banner in its page, which Cénacle reads to show the limit's reset time (see `quota.ts`).
- `sentMessageInPage`: the page itself tells Cénacle when a reply starts to stream, which is how a message sent by hand from the page (not automated) is noticed (see `preload/service.ts`).
- `sentMessage`: what the network request behind a sent message looks like — a `path` matching the requests of one conversation, and the `type` of the streamed answer. Cénacle only looks at the request itself (its method, its address, whether it was accepted, and the answer's type), never at what it carries, to tell when a usage window opens (see `sent-message.ts`).
- `autoSend`: what the page looks like when a message is sent from it, so Cénacle can send one from a hidden window nobody sees, for the automatic greeting, scheduled messages and resumes (see `auto-send.ts`): `newChatPath` is a page that starts a conversation, `composer` the message box, `streamingReply` the mark of a reply being written. `View → Development → Capture conversation DOM` shows the page's real markup, and `View → Development → Send test message` tells which step fails.
- `sidePanel`: the service's page has a side panel that reopens itself (Claude: the one that shows artifacts). Cénacle only notices whether the panel is open or closed, through its button, and if the user had closed it, closes it again after a restart or a reload — it never reads what the panel shows (see `preload/service.ts`).
- `authHosts`: covered above, under "Adding a service".

## Features per service

Filled from the real `PROVIDERS` entries; a blank cell means the service does not have that field set today.

| Service    | Usage-limit banner | Message-sent detection | Side panel | Automatic greeting / scheduled messages / resume |
| ---------- | ------------------ | ---------------------- | ---------- | ------------------------------------------------ |
| Claude     | Yes                | Yes                    | Yes        | Yes                                              |
| ChatGPT    | —                  | —                      | —          | —                                                |
| Gemini     | —                  | —                      | —          | —                                                |
| Perplexity | —                  | —                      | —          | —                                                |

The automatic greeting, scheduled messages and resumes (see [`usage.md`](usage.md)) need `autoSend`, so they only work for Claude today. A resume also needs `usageBanner`, and tells a reply that was cut from one that finished by the same mark of a reply being written (`streamingReply`).

## Gemini and Google sign-in

Google refuses sign-in from an embedded browser ("This browser or app may not be secure"). In this app, the Claude and ChatGPT services send a "cleaned" browser identifier (no `Electron/x`), which gets through anti-bot checks better. For Google it is the opposite: reports from other Electron projects say Google accepts Electron's own identifier and refuses the cleaned one ([example](https://github.com/stablyai/orca/issues/11518)).

The Gemini service therefore uses Electron's native identifier (`ua: 'native'` in `src/main/providers.ts`). This is **experimental**: Google's rule is undocumented and may change. If sign-in still fails:

- open an issue with the message displayed;
- or set `ua` to `'clean'` in `src/main/providers.ts` to compare;
- "Continue with Google" inside Claude or ChatGPT uses that service's cleaned identifier and may be refused: prefer email.

## Known limitations

- Sign-in popups (domains listed in `src/main/providers.ts`, paths such as `/oauth`, `/authorize`, `/login`) open inside the app, in the right account's session. Other links open in the default browser. This is a heuristic: if a link opens on the wrong side, adjust `COMMON_AUTH_HOSTS` or a service's own `authHosts` (`src/main/providers.ts`) or `OAUTH_PATH` (`src/main/last-url.ts`).
- Websites change without notice: rendering may evolve, but the tool itself depends on no API.
- Services may require an anti-bot check (Cloudflare, for example) depending on your network.
- A service you add yourself (above) has no search driver of its own (`DRIVERS` in `src/main/search-drive.ts` only covers the four built-in services): the [global search panel](usage.md#global-search) still searches every other account, but silently finds nothing in that one, the same as if it had none.
