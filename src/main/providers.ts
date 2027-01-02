// Supported services. To add one, a single entry in PROVIDERS is enough
// (see "Adding a service" in docs/services.md).
//
// ua: browser identifier sent to websites
//   'clean'  : without "Electron/x" or the app name, like a standard Chrome
//              (gets through anti-bot checks such as Cloudflare's more easily)
//   'native' : Electron's identifier left as is
//              (Google refuses sign-in with the "cleaned" identifier)
//
// usageBanner (optional): the service shows a usage-limit banner in its page that Cénacle can
// read (see quota.ts). Only Claude for now.
//
// sentMessageInPage (optional): the page tells when a reply starts to stream, which is how a message
// sent from it is told (see preload/service.ts and quota.ts). Only Claude for now.
//
// webPush (optional): the service's page subscribes to push by itself (as a browser would) and its
// server then pushes its notifications, such as a finished answer. Electron has no push service, so
// the app makes the subscription for the page and shows what is pushed (see web-push.ts). Claude,
// Perplexity, and ChatGPT (a trial: its page does not subscribe by itself when the permission is
// already given, see the journal).
//
// sidePanel (optional): the service's page has a side panel that it opens again by itself, and
// Cénacle keeps it closed once the user closed it (see preload/service.ts). Only Claude for now.
//
// sentMessage (optional): how the request the page makes to send a message looks like. Cénacle
// only looks at the request (its method, its address, whether it was accepted and the type of the
// answer), never at what it carries, to tell when a usage window opens (see sent-message.ts).
// `path` matches the requests of one conversation, `type` is the type of the streamed answer to a
// message. Only Claude for now.
//
// autoSend (optional): what the service's page looks like when a message is sent from it, so that
// Cénacle can send one from a window nobody sees (see auto-send.ts). `newChatPath` is a page that
// starts a conversation, `composer` the message box, `streamingReply` the mark of a reply being
// written. The page's markup is the service's to change: View → Development → Capture conversation
// DOM shows the real one, and View → Development → Send test message tells which step fails. Only
// Claude for now.
//
// authHosts (optional): sign-in domains specific to the service, in addition to the common
// identity providers (Google, Microsoft, Apple) already known to every service.

import type { AutoSendShape } from './auto-send';
import type { SentMessageShape } from './sent-message';

export interface Provider {
  id: string;
  label: string;
  url: string;
  ua: 'clean' | 'native';
  authHosts?: string[];
  usageBanner?: boolean;
  sentMessageInPage?: boolean;
  webPush?: boolean;
  sidePanel?: boolean;
  sentMessage?: SentMessageShape;
  autoSend?: AutoSendShape;
  /** This service's own search has no stable, direct URL to a result (see shared/pinned.ts): a
   * conversation of its accounts can never be pinned. Only Perplexity, for now. */
  noPin?: boolean;
}

export const PROVIDERS: Record<string, Provider> = {
  claude: {
    id: 'claude',
    label: 'Claude',
    url: 'https://claude.ai/',
    ua: 'clean',
    usageBanner: true,
    sentMessageInPage: true,
    webPush: true,
    sidePanel: true,
    // A message is a POST in a conversation, answered by a server-sent events stream. The route
    // as the web client calls it today is .../chat_conversations/{id}/completion.
    sentMessage: {
      path: /^\/api\/organizations\/[^/]+\/chat_conversations\/[^/]+\/[^/]+$/,
      type: 'text/event-stream',
    },
    // The message box is a rich-text editor (a contenteditable); a reply being written carries
    // data-is-streaming, which the preload already relies on.
    autoSend: {
      newChatPath: '/new',
      composer:
        '[data-testid="chat-input"], div.ProseMirror[contenteditable="true"], div[contenteditable="true"][role="textbox"], textarea',
      streamingReply: '[data-testid="assistant-message"][data-is-streaming="true"]',
    },
  },
  chatgpt: {
    id: 'chatgpt',
    label: 'ChatGPT',
    url: 'https://chatgpt.com/',
    ua: 'clean',
    authHosts: ['auth.openai.com', 'auth0.openai.com'],
    webPush: true,
  },
  gemini: { id: 'gemini', label: 'Gemini', url: 'https://gemini.google.com/app', ua: 'native' },
  perplexity: {
    id: 'perplexity',
    label: 'Perplexity',
    url: 'https://www.perplexity.ai/',
    ua: 'clean',
    webPush: true,
    noPin: true,
  },
};

export const DEFAULT_PROVIDER = 'claude';

export const isProviderId = (id: unknown): id is string =>
  typeof id === 'string' && Object.hasOwn(PROVIDERS, id);

/** The service of an account; an unknown id falls back to the default service. */
export const providerOf = (id: unknown): Provider =>
  (isProviderId(id) ? PROVIDERS[id] : undefined) ?? (PROVIDERS[DEFAULT_PROVIDER] as Provider);

// Common identity providers: popups opening there stay in the app, in the session of the
// matching account, so the sign-in ends up on the right account.
const COMMON_AUTH_HOSTS = [
  'accounts.google.com',
  'accounts.youtube.com',
  'login.microsoftonline.com',
  'login.live.com',
  'appleid.apple.com',
];

/** Is this domain a sign-in page, for this service (or in general)? */
export function isAuthHost(hostname: string, provider?: Provider): boolean {
  const h = hostname.toLowerCase();
  return [...COMMON_AUTH_HOSTS, ...(provider?.authHosts ?? [])].some(
    (a) => h === a || h.endsWith(`.${a}`)
  );
}
