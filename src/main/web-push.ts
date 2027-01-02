// Push subscriptions of the accounts, made here instead of by the browser (Electron has none): an
// account's page asks for one, gets an address on Mozilla's push service (autopush.ts) with keys
// that stay in the app, and the messages sent there are read here (web-push-crypto.ts) and told to
// the app, which shows a notification. Nothing here needs Electron; the file the subscriptions are
// kept in is given by the caller.

import { randomUUID } from 'node:crypto';
import { type Autopush, createAutopush, type PushMessage } from './autopush';
import {
  createSubscriptionKeys,
  decryptPush,
  fromBase64Url,
  type SubscriptionKeys,
} from './web-push-crypto';

export interface StoredSubscription {
  channelID: string;
  endpoint: string;
  /** The public key of the application server it was made for (base64url). */
  key: string;
  keys: SubscriptionKeys;
  /** When the last message came for it (epoch milliseconds). */
  lastAt?: number;
}

export interface WebPushStore {
  /** The identity the push service gave this installation. */
  uaid?: string;
  /** By account. */
  subscriptions: Record<string, StoredSubscription>;
}

/** What a page needs to build its subscription. */
export interface SubscriptionInfo {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** What came for an account: the message if it could be read, and how it came, without its content. */
export interface PushReceived {
  /** The message; null when it carried nothing or could not be read. */
  plain: Buffer | null;
  /** The coding the service named (`aes128gcm`, `aesgcm`), if it did. */
  encoding?: string;
  /** The size of what was delivered (encrypted), 0 when nothing was. */
  bytes: number;
  /** The names of the headers that came with it. */
  headers: string[];
  /** Why it could not be read, if it could not. */
  problem?: string;
}

export interface WebPushOptions {
  load: () => WebPushStore | undefined;
  save: (store: WebPushStore) => void;
  /** A message came for an account. */
  onMessage: (accountId: string, received: PushReceived) => void;
  onProblem?: (what: string) => void;
  /** The connection to the push service is up (or down, or being made). */
  onState?: (state: 'connecting' | 'connected' | 'closed') => void;
  url?: string;
  newSocket?: Parameters<typeof createAutopush>[0]['newSocket'];
}

export interface WebPush {
  start(): void;
  stop(): void;
  reconnect(): void;
  subscribe(accountId: string, applicationServerKey: string): Promise<SubscriptionInfo>;
  forget(accountId: string): void;
  /** Whether the account has a subscription (for the interface and the tests). */
  has(accountId: string): boolean;
  /** The accounts that have a subscription, with when a message last came for each (or null). */
  subscribed(): Record<string, { lastAt: number | null }>;
  readonly connected: boolean;
}

const info = (sub: StoredSubscription): SubscriptionInfo => ({
  endpoint: sub.endpoint,
  p256dh: sub.keys.publicKey,
  auth: sub.keys.auth,
});

/** The public key of an application server, as a page gives it: base64url, 65 bytes. */
export const isServerKey = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[A-Za-z0-9_-]{86,88}$/.test(value) &&
  fromBase64Url(value).length === 65;

export function createWebPush(options: WebPushOptions): WebPush {
  const loaded = options.load();
  const store: WebPushStore = {
    ...(loaded?.uaid ? { uaid: loaded.uaid } : {}),
    subscriptions: { ...(loaded?.subscriptions ?? {}) },
  };
  const save = () => options.save(store);
  const byChannel = (channelID: string) =>
    Object.entries(store.subscriptions).find(([, sub]) => sub.channelID === channelID);

  const push: Autopush = createAutopush({
    url: options.url,
    uaid: store.uaid,
    channels: () => Object.values(store.subscriptions).map((sub) => sub.channelID),
    newSocket: options.newSocket,
    onProblem: options.onProblem,
    onState: options.onState,
    onIdentity: (uaid, reset) => {
      store.uaid = uaid;
      // The service forgot this installation: the addresses it gave no longer lead here.
      if (reset) store.subscriptions = {};
      save();
    },
    onMessage: (message: PushMessage) => {
      const found = byChannel(message.channelID);
      if (!found) {
        push.unregister(message.channelID);
        return;
      }
      const [accountId, sub] = found;
      sub.lastAt = Date.now();
      save();
      const received: PushReceived = {
        plain: null,
        bytes: message.data?.length ?? 0,
        headers: Object.keys(message.headers).slice(0, 8),
        ...(message.encoding ? { encoding: message.encoding.slice(0, 16) } : {}),
      };
      if (message.data) {
        try {
          received.plain = decryptPush(message.data, message.headers, sub.keys);
        } catch (error) {
          received.problem = error instanceof Error ? error.message.slice(0, 40) : 'unreadable';
          options.onProblem?.('a message could not be read');
        }
      }
      options.onMessage(accountId, received);
    },
  });

  return {
    start: () => push.start(),
    stop: () => push.stop(),
    reconnect: () => push.reconnect(),
    has: (accountId) => accountId in store.subscriptions,
    get connected() {
      return push.connected;
    },
    async subscribe(accountId, applicationServerKey) {
      const existing = store.subscriptions[accountId];
      if (existing && existing.key === applicationServerKey) return info(existing);
      const channelID = randomUUID();
      const keys = createSubscriptionKeys();
      push.start();
      const endpoint = await push.register(channelID, applicationServerKey);
      if (existing) push.unregister(existing.channelID);
      const made: StoredSubscription = { channelID, endpoint, key: applicationServerKey, keys };
      store.subscriptions[accountId] = made;
      save();
      return info(made);
    },
    subscribed: () =>
      Object.fromEntries(
        Object.entries(store.subscriptions).map(([id, sub]) => [id, { lastAt: sub.lastAt ?? null }])
      ),
    forget(accountId) {
      const existing = store.subscriptions[accountId];
      if (!existing) return;
      push.unregister(existing.channelID);
      delete store.subscriptions[accountId];
      save();
    },
  };
}

// ------------------------------------------------------------------ what a message holds

export interface PushContent {
  title?: string;
  body?: string;
  /** The page the message is about, as a path (`/chat/<uuid>`). */
  chat?: string;
  /** Which fields there were, by name only: to learn what a service sends. */
  shape: string;
  /** The fields of its `data` and of the text inside it, each with the kind of its value (never the value). */
  data: string;
  inner: string;
  /** The same for the `request` inside that text, where Claude keeps what the message is about. */
  request: string;
  /** How each address-like field of the message is written (see `linkShape`), by name. */
  links: string;
  /** The same for the fields of the message itself, where a service has no `data` around them. */
  top: string;
}

const clean = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' && value.trim().length > 0
    ? value.replace(/\s+/g, ' ').trim().slice(0, max)
    : undefined;

const asObject = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

/**
 * How a service names a conversation: the path of its page, and, where its messages carry only an
 * id, the path that id makes.
 */
export interface ChatShape {
  path: RegExp;
  fromId?: (id: string) => string;
}

const CLAUDE_CHAT: ChatShape = {
  path: /^\/chat\/[0-9a-fA-F-]{8,64}$/,
  fromId: (id) => `/chat/${id}`,
};

/** The conversations of each service that has push. What Perplexity's messages hold is not known yet: its thread pages and the pages of its computer tasks (`/computer/<kind>/<uuid>`, seen in a message). */
const CHAT_SHAPES: Record<string, ChatShape> = {
  claude: CLAUDE_CHAT,
  // A ChatGPT conversation (`/c/<uuid>`, in a GPT too). What its messages hold is not known yet.
  chatgpt: {
    path: /^\/(g\/[A-Za-z0-9-]{1,80}\/)?c\/[0-9a-fA-F-]{8,64}$/,
    fromId: (id) => `/c/${id}`,
  },
  perplexity: {
    path: /^\/((search|page)\/[A-Za-z0-9._~-]{3,200}|computer\/[a-z]{2,20}\/[0-9a-fA-F-]{8,64})$/,
  },
};

export const chatShapeOf = (provider: string): ChatShape => CHAT_SHAPES[provider] ?? CLAUDE_CHAT;

// The same site, with or without `www.` (a service may write its own address either way).
const sameSite = (a: URL, b: URL): boolean =>
  a.protocol === b.protocol &&
  a.port === b.port &&
  a.hostname.replace(/^www\./, '') === b.hostname.replace(/^www\./, '');

/**
 * What an address looks like, never what it says: where it points (this site, its `www.` twin, or
 * another host), the shape of its path (a first word, then only the length of each part) and the
 * names of its query. To learn how a service writes the page a message is about.
 */
export function linkShape(target: unknown, origin: string): string {
  if (typeof target !== 'string' || target.length > 600) return '?';
  try {
    const base = new URL(origin);
    const url = new URL(target, base);
    const where = url.origin === base.origin ? 'same' : sameSite(url, base) ? 'www' : url.hostname;
    const parts = url.pathname.split('/').filter(Boolean);
    const path = parts
      .slice(0, 6)
      .map((part, index) => (index === 0 && /^[a-z]{1,20}$/i.test(part) ? part : `:${part.length}`))
      .join('/');
    const query = [...new Set(url.searchParams.keys())]
      .slice(0, 6)
      .map((name) => (/^[A-Za-z_][A-Za-z0-9_]{0,29}$/.test(name) ? name : '?'))
      .join('&');
    return `${where} /${path}${url.hash ? ' #' : ''}${query ? ` ?${query}` : ''}`;
  } catch {
    return '?';
  }
}

/** Only a conversation of the service itself: a path, or an address on its own origin. */
export function chatPath(
  target: unknown,
  origin: string,
  shape: ChatShape = CLAUDE_CHAT
): string | undefined {
  if (typeof target !== 'string' || target.length > 300) return undefined;
  try {
    const url = new URL(target, origin);
    if (!sameSite(url, new URL(origin))) return undefined;
    return shape.path.test(url.pathname) ? url.pathname : undefined;
  } catch {
    return undefined;
  }
}

// The names of the fields of a message, each once (a value is never kept): to learn what a service
// sends, in as few characters as the journal allows.
const fieldNames = (value: unknown, out: Set<string>, depth: number): void => {
  const object = asObject(value);
  if (!object || out.size >= 40) return;
  for (const [name, inner] of Object.entries(object).slice(0, 25)) {
    out.add(/^[A-Za-z_][A-Za-z0-9_]{0,29}$/.test(name) ? name : '?');
    if (depth < 2) fieldNames(inner, out, depth + 1);
  }
};

// What a value is, not what it says: enough to tell where a service puts a conversation.
const kindOf = (value: unknown): string => {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return 'bool';
  if (typeof value === 'number') return 'num';
  if (Array.isArray(value)) return 'list';
  if (typeof value === 'object') return 'obj';
  if (typeof value !== 'string') return '?';
  if (UUID.test(value)) return 'uuid';
  if (/\/chat\/[0-9a-fA-F-]{8,}/.test(value)) return 'chat';
  if (/^https?:\/\//.test(value)) return 'url';
  if (value.startsWith('/')) return 'path';
  if (value === 'true' || value === 'false') return 'bool';
  if (/^[0-9]+$/.test(value)) return 'num';
  if (value.startsWith('{') || value.startsWith('[')) return 'json';
  return 'str';
};

const kinds = (object: Record<string, unknown> | undefined): string =>
  Object.entries(object ?? {})
    .slice(0, 30)
    .map(
      ([name, value]) =>
        `${/^[A-Za-z_][A-Za-z0-9_]{0,29}$/.test(name) ? name : '?'}=${kindOf(value)}`
    )
    .join(' ')
    .slice(0, 190);

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

// An object written as a text.
const json = (text: string): Record<string, unknown> | undefined => {
  if (text.length > 20_000 || !text.startsWith('{')) return undefined;
  try {
    return asObject(JSON.parse(text));
  } catch {
    return undefined;
  }
};

// Some services put the message's own fields in a JSON text inside it (`data.payload`).
const inner = (place: Record<string, unknown> | undefined): Record<string, unknown> | undefined => {
  const text = place?.payload;
  return typeof text === 'string' ? json(text) : undefined;
};

// The fields where a service puts the page a message is about.
const LINK_FIELDS = [
  'targetUrl',
  'click_action',
  'link',
  'url',
  'path',
  'deep_link',
  'deeplink',
  'deeplink_path',
];

// The conversation a message is about: an address of the service itself in the usual fields or in
// any text of the message, or else the id of a conversation named as such.
function findChat(
  places: Array<Record<string, unknown>>,
  origin: string,
  shape: ChatShape
): string | undefined {
  for (const name of LINK_FIELDS) {
    for (const place of places) {
      const chat = chatPath(place[name], origin, shape);
      if (chat) return chat;
    }
  }
  for (const place of places) {
    const chat = searchChat(place, origin, shape, 0);
    if (chat) return chat;
  }
  return undefined;
}

// Any text that is a conversation of the service, or the id of a conversation named as such, in
// the object and in the objects (or JSON texts) inside it.
function searchChat(
  object: Record<string, unknown>,
  origin: string,
  shape: ChatShape,
  depth: number
): string | undefined {
  for (const [name, value] of Object.entries(object).slice(0, 40)) {
    if (typeof value === 'string') {
      const chat = chatPath(value, origin, shape);
      if (chat) return chat;
      if (shape.fromId && /^(conversation|chat)_?(uuid|id)$/i.test(name) && UUID.test(value))
        return shape.fromId(value);
    }
  }
  if (depth >= 3) return undefined;
  for (const value of Object.values(object).slice(0, 40)) {
    const nested = asObject(value) ?? (typeof value === 'string' ? json(value) : undefined);
    const chat = nested ? searchChat(nested, origin, shape, depth + 1) : undefined;
    if (chat) return chat;
  }
  return undefined;
}

// Printable text with no structure in it (nothing that starts like JSON, no control character).
const isSentence = (text: string): boolean =>
  text.length > 0 &&
  text.length <= 500 &&
  !'{['.includes(text[0] as string) &&
  [...text].every((char) => (char.codePointAt(0) ?? 0) >= 32);

/**
 * What a push message says, whichever of the usual places a service puts it in (the message itself,
 * its `data`, its `notification`): a title, a text, and the conversation. Anything unreadable
 * gives nothing.
 */
export function readContent(
  plain: Uint8Array,
  origin: string,
  shape: ChatShape = CLAUDE_CHAT
): PushContent | undefined {
  const text = Buffer.from(plain).toString('utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // A message that is only a sentence: it is the text to show.
    const sentence = isSentence(text) ? clean(text, 300) : undefined;
    return sentence
      ? { body: sentence, shape: 'text', data: '', inner: '', request: '', top: '', links: '' }
      : undefined;
  }
  const root = asObject(parsed);
  if (!root) return undefined;
  const data = asObject(root.data);
  const places = [
    asObject(root.notification),
    data,
    inner(data),
    asObject(data?.notification),
    root,
  ].filter((place): place is Record<string, unknown> => place !== undefined);
  const find = (...names: string[]) => {
    for (const name of names) {
      const found = places.map((place) => place[name]).find((v) => v !== undefined);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  const names = new Set<string>();
  fieldNames(root, names, 0);
  fieldNames(inner(data), names, 1);
  const content: PushContent = {
    shape: [...names].join(' ').slice(0, 400),
    data: kinds(data),
    inner: kinds(inner(data)),
    request: kinds(asObject(inner(data)?.request)),
    top: kinds(root),
    links: LINK_FIELDS.flatMap((name) =>
      places.flatMap((place) =>
        typeof place[name] === 'string' ? [`${name}=${linkShape(place[name], origin)}`] : []
      )
    )
      .slice(0, 4)
      .join(' | ')
      .slice(0, 190),
  };
  const title = clean(find('title', 'heading', 'headline'), 200);
  const body = clean(find('body', 'message', 'text', 'description'), 300);
  const chat = findChat(places, origin, shape);
  if (title) content.title = title;
  if (body) content.body = body;
  if (chat) content.chat = chat;
  return content;
}
