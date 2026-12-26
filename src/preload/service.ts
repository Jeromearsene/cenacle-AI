/// <reference lib="dom" />
import { ipcRenderer, webFrame } from 'electron';

// Preload for service pages (Claude, ChatGPT, Gemini…). It exposes NOTHING to the page: it
// dresses up web notifications with the account's name and color dot, so you can tell which
// account they come from, and it reports three things to the app: the text of the service's
// usage-limit banner, the fact that a reply started to stream, and whether its side panel is open
// or closed (nothing else is read, nothing leaves the machine). The one thing it does in a page is
// to close that panel again when the user had closed it. This file is self-contained (no local
// imports): a sandboxed preload cannot load other modules.

const CLICK_EVENT = 'cenacle:notification-click';
const SHOWN_EVENT = 'cenacle:notification-shown';
const PROBE_EVENT = 'cenacle:push-probe';

interface Identity {
  name: string;
  icon: string;
  /** The page's notifications are not to be shown. */
  quiet?: boolean;
}

// Asked at each load: the account may have been renamed or recolored since the view was created,
// and a reload must not bring the old name back. Synchronous: it has to be there before the page's
// own scripts run.
function readIdentity(): Identity {
  const answer = ipcRenderer.sendSync('account:identity') as Partial<Identity> | null;
  return { name: String(answer?.name ?? ''), icon: String(answer?.icon ?? '') };
}

// Runs in the page's main world, before its own scripts. Idempotent: a second call (account
// renamed) only updates the name.
const script = (identity: Identity, clickEvent: string, shownEvent: string) => `(() => {
  const KEY = Symbol.for('cenacle.notifications');
  const w = window;
  if (!Object.hasOwn(w, KEY)) Object.defineProperty(w, KEY, { value: {}, enumerable: false });
  const cfg = w[KEY];
  cfg.name = ${JSON.stringify(identity.name)};
  cfg.icon = ${JSON.stringify(identity.icon)};
  cfg.quiet = ${identity.quiet === true};
  if (cfg.installed) return;
  cfg.installed = true;
  const decorate = (title, options) => [
    cfg.name ? cfg.name + ' · ' + title : String(title),
    cfg.icon ? { ...options, icon: cfg.icon } : options,
  ];
  const Native = w.Notification;
  if (Native) {
    class Notification extends Native {
      constructor(title, options) {
        // Held back: the page gets a stand-in that shows nothing. The app is still told, so
        // the account is marked as having something unseen. "Test notifications" goes through.
        if (cfg.quiet && !cfg.testing) {
          w.dispatchEvent(new CustomEvent(${JSON.stringify(shownEvent)}));
          return Object.assign(new EventTarget(), { title: String(title), close() {} });
        }
        super(...decorate(title, options));
        w.dispatchEvent(new CustomEvent(${JSON.stringify(shownEvent)}));
        this.addEventListener('click', () => w.dispatchEvent(new CustomEvent(${JSON.stringify(clickEvent)})));
      }
    }
    w.Notification = Notification;
  }
  const proto = w.ServiceWorkerRegistration?.prototype;
  const show = proto?.showNotification;
  if (show) {
    proto.showNotification = function (title, options) {
      w.dispatchEvent(new CustomEvent(${JSON.stringify(shownEvent)}));
      if (cfg.quiet) return Promise.resolve();
      return show.call(this, ...decorate(title, options));
    };
  }
})();`;

// What the page does about notifications and push, observed and not changed: the diagnostics
// journal then says whether a service that never notifies asked for it, and by which way. Electron
// has no push service, so a page that relies on one cannot subscribe (`pushManager.subscribe` is
// refused with "push service not available"). Nothing is read from a notification or a message:
// only whether each call worked, and a few plain facts (see src/main/push-probe.ts, which also
// bounds whatever a page says). Runs in the page's main world, before its own scripts, and what
// the page gets back is the same value or the same error.
const probeScript = (
  probeEvent: string,
  firstRun: boolean,
  fake: boolean,
  native: boolean
) => `(() => {
  const KEY = Symbol.for('cenacle.pushProbe');
  const w = window;
  if (Object.hasOwn(w, KEY)) return;
  Object.defineProperty(w, KEY, { value: true, enumerable: false });
  const last = {};
  const report = (event, detail) => {
    try {
      const text = JSON.stringify({ event, detail });
      // The same answer again (a page that asks every few seconds) is told once in a while: a page
      // that asks again when a switch is flipped must show.
      const before = last[event];
      const at = Date.now();
      if (before && before.text === text && at - before.at < 5000) return;
      last[event] = { text, at };
      w.dispatchEvent(new CustomEvent(${JSON.stringify(probeEvent)}, { detail: text }));
    } catch {}
  };
  const why = (error) =>
    error && typeof error === 'object'
      ? String(error.name || 'Error') + (error.message ? ': ' + error.message : '')
      : 'rejected';
  // Wraps \`holder[name]\`: \`call\` reads the arguments, \`done\` the outcome.
  const watch = (holder, name, call, done) => {
    const original = holder && holder[name];
    if (typeof original !== 'function') return null;
    holder[name] = function (...args) {
      let seen = {};
      try {
        seen = call(args) || {};
      } catch {}
      let result;
      try {
        result = original.apply(this, args);
      } catch (error) {
        try {
          done(false, seen, error);
        } catch {}
        throw error;
      }
      if (!result || typeof result.then !== 'function') return result;
      return result.then(
        (value) => {
          try {
            done(true, seen, value);
          } catch {}
          return value;
        },
        (error) => {
          try {
            done(false, seen, error);
          } catch {}
          throw error;
        }
      );
    };
    return original;
  };
  // The start of the public key that names the service's push server, and its size in bytes.
  const keyOf = (key) => {
    if (typeof key === 'string') return { keyStart: key.slice(0, 8), keyBytes: Math.floor((key.length * 3) / 4) };
    const bytes = ArrayBuffer.isView(key)
      ? new Uint8Array(key.buffer, key.byteOffset, key.byteLength)
      : new Uint8Array(key);
    const start = btoa(String.fromCharCode(...bytes.slice(0, 6))).split('+').join('-').split('/').join('_');
    return { keyStart: start, keyBytes: bytes.length };
  };
  const hostOf = (url) => {
    try {
      return new URL(url).hostname;
    } catch {
      return undefined;
    }
  };
  const scopeOf = (args) => {
    try {
      const options = args[1];
      const scope = options && options.scope
        ? new URL(options.scope, location.href)
        : new URL('.', new URL(String(args[0]), location.href));
      return scope.pathname === '/' ? 'root' : 'path';
    } catch {
      return 'default';
    }
  };
  const outcome = (ok, seen, value, extra) =>
    ok ? { ok: true, ...seen, ...extra } : { ok: false, ...seen, error: why(value) };

  // A test (Notifications → Ask the site to subscribe): the page sees what a browser shows before
  // the permission was ever asked, "default" until the page asks and "granted" after, so that it
  // goes through its own first steps to subscribe. Off, nothing here runs.
  if (${firstRun}) {
    let permission = 'default';
    const shown = () => (permission === 'default' ? 'prompt' : permission);
    try {
      Object.defineProperty(w.Notification, 'permission', { get: () => permission, configurable: true });
      w.Notification.requestPermission = function (callback) {
        permission = 'granted';
        if (typeof callback === 'function') {
          try { callback(permission); } catch {}
        }
        return Promise.resolve(permission);
      };
      const query = w.Permissions && w.Permissions.prototype.query;
      if (typeof query === 'function') {
        w.Permissions.prototype.query = function (descriptor) {
          const name = descriptor && descriptor.name;
          if (name !== 'notifications' && name !== 'push') return query.call(this, descriptor);
          const status = new EventTarget();
          Object.defineProperties(status, {
            state: { get: shown },
            name: { value: name },
            onchange: { value: null, writable: true },
          });
          return Promise.resolve(status);
        };
      }
      if (w.PushManager && typeof w.PushManager.prototype.permissionState === 'function') {
        w.PushManager.prototype.permissionState = () => Promise.resolve(shown());
      }
      // Later: the app has not yet started to listen when this script runs.
      setTimeout(() => report('first-run-emulation', { fake: ${fake} }), 0);
    } catch {}
  }

  // A second test (Notifications → Give the site a test push subscription): where the page asks
  // the browser to subscribe to push, it is given a subscription of the right shape, with its own
  // keys and an address that leads nowhere, to see what the page does with one: the requests it then
  // makes (the shape of what they hold is journaled) and whether it ends up setting the device up.
  if (${fake} || ${native}) {
    try {
      const encode = (bytes) =>
        btoa(String.fromCharCode(...bytes)).split('+').join('-').split('/').join('_').split('=').join('');
      const decode = (text) => {
        const plain = text.split('-').join('+').split('_').join('/');
        const raw = atob(plain + '='.repeat((4 - (plain.length % 4)) % 4));
        return Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer;
      };
      const toBuffer = (key) =>
        typeof key === 'string'
          ? decode(key)
          : ArrayBuffer.isView(key)
            ? key.buffer.slice(key.byteOffset, key.byteOffset + key.byteLength)
            : key;
      const pushes = w.PushManager.prototype;
      const getReal = pushes.getSubscription;
      let current = null;
      // The app makes a subscription (an address on a push service, keys that stay in the app) when
      // the page asks for one: the question goes to the preload, which asks the app.
      const ask = (key) =>
        new Promise((resolve) => {
          const id = String(Math.random()).slice(2);
          const done = (value) => {
            w.removeEventListener(${JSON.stringify(`${probeEvent}:subscribed`)}, on);
            clearTimeout(timer);
            resolve(value);
          };
          const on = (event) => {
            try {
              const answer = JSON.parse(event.detail);
              if (answer.id === id) done(answer.result);
            } catch {}
          };
          const timer = setTimeout(() => done(null), 25000);
          w.addEventListener(${JSON.stringify(`${probeEvent}:subscribed`)}, on);
          w.dispatchEvent(new CustomEvent(${JSON.stringify(`${probeEvent}:subscribe`)}, { detail: JSON.stringify({ id, key }) }));
        });
      pushes.subscribe = async function (options) {
        if (current) return current;
        const keyBuffer = options && options.applicationServerKey ? toBuffer(options.applicationServerKey) : null;
        let p256dh;
        let auth;
        let endpoint;
        if (${native}) {
          const given = keyBuffer ? encode(new Uint8Array(keyBuffer)) : '';
          const answer = await ask(given);
          if (!answer) throw new DOMException('Registration failed - push service not available', 'AbortError');
          endpoint = answer.endpoint;
          p256dh = new Uint8Array(decode(answer.p256dh));
          auth = new Uint8Array(decode(answer.auth));
        } else {
          const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
          p256dh = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
          auth = crypto.getRandomValues(new Uint8Array(16));
          endpoint = 'https://push.cenacle.invalid/wpush/v2/' + encode(crypto.getRandomValues(new Uint8Array(24)));
        }
        const made = Object.create(w.PushSubscription.prototype);
        Object.defineProperties(made, {
          endpoint: { value: endpoint, enumerable: true },
          expirationTime: { value: null, enumerable: true },
          options: { value: { userVisibleOnly: true, applicationServerKey: keyBuffer } },
          getKey: {
            value: (name) => (name === 'p256dh' ? p256dh.buffer.slice(0) : name === 'auth' ? auth.buffer.slice(0) : null),
          },
          toJSON: {
            value: () => ({ endpoint, expirationTime: null, keys: { p256dh: encode(p256dh), auth: encode(auth) } }),
          },
          unsubscribe: {
            value: () => {
              current = null;
              return Promise.resolve(true);
            },
          },
        });
        current = made;
        return made;
      };
      pushes.getSubscription = function () {
        return current ? Promise.resolve(current) : getReal.call(this);
      };
    } catch {}
  }

  // What a page sends and is answered about notifications and their settings, as the names of the
  // fields and the kind of each value (a string by its length, a switch by its value), never a value
  // that is text: how the page registers a device is what is looked for.
  const shapeOf = (value, path, out, depth) => {
    if (out.length >= 40 || depth > 5) return;
    const name = path || 'body';
    if (value === null) out.push(name + '=null');
    else if (typeof value === 'string') out.push(name + '=str(' + Math.min(value.length, 999) + ')');
    else if (typeof value === 'number') out.push(name + '=num');
    else if (typeof value === 'boolean') out.push(name + '=' + value);
    else if (Array.isArray(value)) {
      out.push(name + '=list(' + Math.min(value.length, 99) + ')');
      if (value.length > 0) shapeOf(value[0], name + '.item', out, depth + 1);
    } else if (typeof value === 'object') {
      for (const key of Object.keys(value).slice(0, 14)) {
        const safe = /^[A-Za-z_][A-Za-z0-9_]{0,29}$/.test(key) ? key : '?';
        shapeOf(value[key], path ? path + '.' + safe : safe, out, depth + 1);
      }
    }
  };
  const SHAPED = /device_check_token|notification|push|subscri|device/i;
  // The servers a page registers a push address with: what it sends them is looked at like the rest.
  const PUSH_HOSTS = /^(fcmregistrations|firebaseinstallations|fcm)\\.googleapis\\.com$/;
  const shaped = (what, where, status, text) => {
    try {
      const out = [];
      shapeOf(JSON.parse(text), '', out, 0);
      report('notification-body', {
        what,
        path: where,
        status,
        shape: out.join(';').slice(0, 1000),
      });
    } catch {}
  };
  const realFetch = w.fetch;
  if (typeof realFetch === 'function') {
    w.fetch = function (input, init) {
      let target = '';
      let method = 'GET';
      try {
        const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href);
        const ours = url.origin === location.origin && SHAPED.test(url.pathname);
        const theirs = url.protocol === 'https:' && PUSH_HOSTS.test(url.hostname);
        if (ours || theirs) {
          target = (theirs ? url.hostname : '') + url.pathname.split('/').map((part) => (/[0-9]/.test(part) || part.length > 24 ? ':id' : part)).join('/');
          method = String((init && init.method) || (typeof input === 'object' && input.method) || 'GET').toUpperCase();
          if (init && typeof init.body === 'string') shaped(method + ' request', target, 0, init.body);
        }
      } catch {}
      const result = realFetch.apply(this, arguments);
      if (!target) return result;
      return result.then((response) => {
        try {
          response.clone().text().then((text) => shaped(method + ' response', target, response.status, text), () => {});
        } catch {}
        return response;
      });
    };
  }

  watch(
    w.PushManager && w.PushManager.prototype,
    'subscribe',
    (args) => {
      const options = args[0] || {};
      return {
        userVisibleOnly: !!options.userVisibleOnly,
        ...(options.applicationServerKey ? keyOf(options.applicationServerKey) : {}),
      };
    },
    (ok, seen, value) => report('push-subscribe', outcome(ok, seen, value))
  );
  const getSubscription = watch(
    w.PushManager && w.PushManager.prototype,
    'getSubscription',
    () => ({}),
    (ok, seen, value) =>
      report('push-subscription', outcome(ok, seen, value, { has: !!value, host: value ? hostOf(value.endpoint) : undefined }))
  );
  const permissionState = watch(
    w.PushManager && w.PushManager.prototype,
    'permissionState',
    () => ({}),
    (ok, seen, value) => report('push-permission-state', outcome(ok, seen, value, { state: value }))
  );
  // What the page asks of its service worker (a service that sends push messages has the worker
  // subscribe: the call is made in the worker, which this script cannot see). Only the kind of
  // message, never what it holds.
  watch(
    w.ServiceWorker && w.ServiceWorker.prototype,
    'postMessage',
    (args) => {
      const data = args[0];
      const kind = data && typeof data === 'object' && typeof data.type === 'string' ? data.type.slice(0, 40) : 'other';
      report('sw-post-message', { kind });
      return {};
    },
    () => {}
  );
  // What the worker answers (only its kind). Listening this way does not start the page's message
  // queue: a page that has not started it sees no more than before.
  try {
    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data;
      const kind = data && typeof data === 'object' && typeof data.type === 'string' ? data.type.slice(0, 40) : 'other';
      report('sw-reply', { kind });
    });
  } catch {}
  // Only the questions about notifications and push: a page asks about many other things.
  watch(
    w.Permissions && w.Permissions.prototype,
    'query',
    (args) => {
      const name = args[0] && args[0].name;
      return name === 'notifications' || name === 'push' ? { name } : {};
    },
    (ok, seen, value) => {
      if (seen.name) report('permissions-query', outcome(ok, seen, value, { state: value && value.state }));
    }
  );
  watch(
    w.ServiceWorkerContainer && w.ServiceWorkerContainer.prototype,
    'register',
    (args) => ({ scope: scopeOf(args) }),
    (ok, seen, value) => report('sw-register', outcome(ok, seen, value))
  );
  watch(
    w.Notification,
    'requestPermission',
    () => ({}),
    (ok, seen, value) => report('notification-permission', ok ? { result: value } : { error: why(value) })
  );

  const pathOf = (url) => {
    try {
      return new URL(url).pathname;
    } catch {
      return undefined;
    }
  };
  // Whether the page believes it is on screen: a hidden page may hold its notifications back.
  const visibility = () =>
    report('page-visibility', {
      state: document.visibilityState === 'visible' ? 'visible' : 'hidden',
      focus: document.hasFocus(),
    });
  document.addEventListener('visibilitychange', visibility);
  w.addEventListener('focus', visibility);
  w.addEventListener('blur', visibility);

  // What the page could use and what it had set up already, once it has loaded.
  const snapshot = async () => {
    visibility();
    const detail = {
      permission: w.Notification ? w.Notification.permission : 'none',
      notification: 'Notification' in w,
      serviceWorker: 'serviceWorker' in navigator,
      pushManager: 'PushManager' in w,
    };
    try {
      const registrations = await Promise.race([
        navigator.serviceWorker.getRegistrations(),
        new Promise((resolve) => setTimeout(resolve, 3000, null)),
      ]);
      if (registrations) {
        detail.registrations = registrations.length;
        for (const registration of registrations.slice(0, 3)) {
          const worker = registration.active || registration.waiting || registration.installing;
          report('sw-registration', {
            scope: pathOf(registration.scope) === '/' ? 'root' : 'path',
            script: worker ? pathOf(worker.scriptURL) : undefined,
            state: registration.active
              ? 'active'
              : registration.waiting
                ? 'waiting'
                : registration.installing
                  ? 'installing'
                  : 'none',
          });
        }
        if (permissionState && registrations[0]) {
          try {
            detail.pushPermission = await permissionState.call(registrations[0].pushManager, {
              userVisibleOnly: true,
            });
          } catch {}
        }
        if (getSubscription) {
          let subscribed = 0;
          for (const registration of registrations) {
            if (await getSubscription.call(registration.pushManager)) subscribed++;
          }
          detail.subscribed = subscribed;
        }
      }
    } catch {}
    report('notification-support', detail);
  };
  const start = () => void snapshot().catch(() => {});
  if (document.readyState === 'complete') start();
  else w.addEventListener('load', start, { once: true });
})();`;

const install = (identity: Identity) => {
  void webFrame.executeJavaScript(script(identity, CLICK_EVENT, SHOWN_EVENT));
};

const pushTests = ipcRenderer.sendSync('account:probe-first-run') as
  | { firstRun?: boolean; fake?: boolean; native?: boolean }
  | undefined;
// Installed first, so that the page's own notification wrapper (below) sits on top of it.
void webFrame.executeJavaScript(
  probeScript(
    PROBE_EVENT,
    pushTests?.firstRun === true || pushTests?.fake === true || pushTests?.native === true,
    pushTests?.fake === true,
    pushTests?.native === true
  )
);
// A page that is given subscriptions by the app (see probeScript) asks for one through here.
window.addEventListener(`${PROBE_EVENT}:subscribe`, (event) => {
  const detail = (event as CustomEvent).detail;
  if (typeof detail !== 'string' || detail.length > 400) return;
  let asked: { id?: unknown; key?: unknown };
  try {
    asked = JSON.parse(detail);
  } catch {
    return;
  }
  if (typeof asked.id !== 'string' || typeof asked.key !== 'string') return;
  const id = asked.id.slice(0, 40);
  const reply = (result: unknown) =>
    window.dispatchEvent(
      new CustomEvent(`${PROBE_EVENT}:subscribed`, { detail: JSON.stringify({ id, result }) })
    );
  ipcRenderer.invoke('account:push-subscribe', asked.key).then(
    (result) => reply(result ?? null),
    () => reply(null)
  );
});
// What the probe saw goes to the app, which checks it and writes it in the diagnostics journal.
window.addEventListener(PROBE_EVENT, (event) => {
  const detail = (event as CustomEvent).detail;
  if (typeof detail === 'string' && detail.length <= 1500) {
    ipcRenderer.send('account:web-push-probe', detail);
  }
});

let identity = readIdentity();
identity.quiet = ipcRenderer.sendSync('account:is-quiet') === true;
install(identity);

// The account was renamed.
ipcRenderer.on('account:renamed', (_event, name: unknown) => {
  if (typeof name !== 'string') return;
  identity = { ...identity, name };
  install(identity);
});

// The account was given another color: its notifications carry it as their icon.
ipcRenderer.on('account:recolored', (_event, icon: unknown) => {
  if (typeof icon !== 'string') return;
  identity = { ...identity, icon };
  install(identity);
});

// The notification choices changed.
ipcRenderer.on('account:quiet', (_event, quiet: unknown) => {
  identity = { ...identity, quiet: quiet === true };
  install(identity);
});

// A notification was raised (at load, from the page or from its service worker): the app marks
// the account as having something unseen.
window.addEventListener(SHOWN_EVENT, () => ipcRenderer.send('account:notification-shown'));

// A click on the notification (triggered by the page): ask the app to show the account.
window.addEventListener(CLICK_EVENT, () => ipcRenderer.send('account:notification-click'));

// Usage-limit banner (Claude shows one near and at the limit). The page is only observed, never
// modified; the main process parses the text and decides what to show.
//
// The banner has no marker we can count on (its markup is the service's to change), so it is
// recognized by what it says: a short piece of text that names a limit and gives a time of day
// ("Vous n'avez plus de messages gratuits jusqu'à 06:00."). The text of a conversation is never
// sent: only that short block, and only when it looks like this.
const BANNER_SELECTOR = '[data-testid="message-warning"]';
const CLOCK_RE = /\b\d{1,2}\s?[:h]\s?\d{2}\b|\b\d{1,2}\s*[ap]\.?m\b/i;
const LIMIT_RE = /free messages?|messages? gratuits?|usage limit|message limit|limite|limit/i;
const MAX_BANNER_CHARS = 240;

const squash = (text: string) => text.replace(/\s+/g, ' ').trim();

/** How a banner was found: by its marker, or by reading the text of the page. */
type BannerFound = 'marked' | 'scan';

/** The text of the usage banner shown right now, and how it was found, or null. */
function findBanner(): { text: string; how: BannerFound } | null {
  const marked = document.querySelector(BANNER_SELECTOR)?.textContent;
  if (marked) return { text: squash(marked).slice(0, 400), how: 'marked' };
  if (!document.body) return null;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const own = node.nodeValue ?? '';
    if (own.length > MAX_BANNER_CHARS || !CLOCK_RE.test(own)) continue;
    // The sentence is often cut in several pieces (a link inside it): go up while the block
    // stays short.
    let block = node.parentElement;
    for (let i = 0; i < 3 && block?.parentElement; i++) {
      if ((block.parentElement.textContent ?? '').length > MAX_BANNER_CHARS) break;
      block = block.parentElement;
    }
    const text = squash(block?.textContent ?? own);
    if (text.length <= MAX_BANNER_CHARS && LIMIT_RE.test(text)) return { text, how: 'scan' };
  }
  return null;
}

// A message sent (Claude): a reply that starts to stream means the service accepted a message and
// is answering it, so the usage window is open. Sent, retried or edited, it all uses the quota the
// same way. The page is observed, never modified, and only the fact is reported: no text of the
// conversation leaves the page.
//
// This is read in the page because the requests cannot say it: the web client sends a message
// through a request that is the same as other actions of the page (see View → Development →
// Capture send requests). The markup is the service's to change: it is recaptured with View →
// Development → Capture conversation DOM (see src/main/dom-capture.ts) when this stops working.
const STREAMING_REPLY = '[data-testid="assistant-message"][data-is-streaming="true"]';

// The replies that were streaming at the last look: a reply that was not is a new one.
let streamingReplies = new Set<string>();
// When a reply was last seen streaming: a limit banner that shows up right after means the reply
// was cut (see `reportBanner`).
let lastStreamingAt = 0;
const INTERRUPTED_WITHIN_MS = 20_000;

function reportStartedReplies(): void {
  const now = new Set<string>();
  let started = false;
  document.querySelectorAll(STREAMING_REPLY).forEach((reply, index) => {
    const key = reply.getAttribute('data-turn-key') || reply.id || String(index);
    now.add(key);
    if (!streamingReplies.has(key)) started = true;
  });
  streamingReplies = now;
  if (now.size > 0) lastStreamingAt = Date.now();
  if (started) ipcRenderer.send('account:message-sent');
}

// The side panel (Claude: the one that shows artifacts). The service opens it again by itself when a
// conversation is loaded, so Cénacle remembers that the user closed it, and closes it again after a
// restart or a reload. Its button is found by its test id, whatever the interface language; the
// markup is the service's to change, and nothing happens when it is not found.
const SIDE_PANEL_OPEN = '[data-testid="side-panel-toggle"][aria-expanded="true"]';
// A panel that goes away this long after a click or a key press was closed by the user. Without
// one, the service did it (the window got narrow, say), which is not a choice to remember.
const GESTURE_MS = 2000;
// Time the service is given to close the panel before its button is pressed again.
const CLOSE_RETRY_MS = 500;

// null until the app has answered; true until the user touches the page: from then on the panel is
// theirs, and what they do with it is what gets remembered.
let keepPanelClosed: boolean | null = null;
let lastGestureAt = 0;
let lastCloseAt = 0;
// The page the panel was last seen open on: going to another conversation closes it too.
let panelOpenOn: string | null = null;

/** The button that closes the side panel, when the panel is open. */
function openPanelButton(): HTMLElement | null {
  for (const button of document.querySelectorAll<HTMLElement>(SIDE_PANEL_OPEN)) {
    if (!button.closest('[inert], [hidden]')) return button;
  }
  return null;
}

function closeSidePanel(): void {
  const button = openPanelButton();
  if (!button || Date.now() - lastCloseAt < CLOSE_RETRY_MS) return;
  lastCloseAt = Date.now();
  button.click();
}

// Noted as soon as it shows: it can be closed again before the next scan.
function noteOpenPanel(): void {
  if (keepPanelClosed !== false || !openPanelButton()) return;
  if (panelOpenOn === null) ipcRenderer.send('account:side-panel', true);
  panelOpenOn = location.pathname;
}

// Told at the next scan only, once the page has settled: when the user goes to another
// conversation, the panel can go away a moment before the address changes.
function noteClosedPanel(): void {
  if (keepPanelClosed !== false || panelOpenOn === null || openPanelButton()) return;
  const closedByUser = panelOpenOn === location.pathname && Date.now() - lastGestureAt < GESTURE_MS;
  if (closedByUser) ipcRenderer.send('account:side-panel', false);
  panelOpenOn = null;
}

// Only real input counts (the click made above is not one), and a modifier alone is not: ⌘ / Ctrl
// is held to see the account numbers.
function noteGesture(event: Event): void {
  if (!event.isTrusted) return;
  if (event instanceof KeyboardEvent && ['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) {
    return;
  }
  lastGestureAt = Date.now();
  keepPanelClosed = false;
}

window.addEventListener('pointerdown', noteGesture, true);
window.addEventListener('keydown', noteGesture, true);

void ipcRenderer.invoke('account:side-panel-closed').then((closed: unknown) => {
  // A click made while waiting for the answer already settled it.
  keepPanelClosed ??= closed === true;
  if (keepPanelClosed) closeSidePanel();
  scheduleScan();
});

let lastBanner: string | null = null;
let scanTimer: ReturnType<typeof setTimeout> | undefined;

function reportBanner(): void {
  const banner = findBanner();
  const text = banner?.text ?? null;
  if (text === lastBanner) return;
  lastBanner = text;
  // A vanished banner says nothing: the limit stays until its reset time.
  if (banner) {
    // Only a fact: a reply was being written when the banner appeared, or just before.
    const interrupted =
      streamingReplies.size > 0 || Date.now() - lastStreamingAt < INTERRUPTED_WITHIN_MS;
    ipcRenderer.send('account:quota-banner', banner.text, banner.how, interrupted);
  }
}

function scan(): void {
  scanTimer = undefined;
  reportBanner();
  reportStartedReplies();
  if (keepPanelClosed) closeSidePanel();
  noteOpenPanel();
  noteClosedPanel();
}

function scheduleScan(): void {
  if (scanTimer === undefined) scanTimer = setTimeout(scan, 400);
}

document.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(() => {
    // At once: a panel to close is then hardly seen, and one that opens is not missed.
    if (keepPanelClosed) closeSidePanel();
    noteOpenPanel();
    scheduleScan();
  }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    // A reply starts to stream, or the side panel opens or closes, when an attribute changes.
    attributes: true,
    attributeFilter: ['data-is-streaming', 'aria-expanded', 'hidden', 'inert'],
  });
  scan();
});

// ---- Session recording (dev builds only).
//
// While View → Development → Record session runs, the main process asks (`recorder:set`) for what
// this page does to be reported: elements that appear, go away or change, told by tag, `data-testid`,
// role and a few state attributes, and whether the message box holds something. Never a text. A
// packaged app never asks, and ignores what it would be told (see src/main/session-recorder.ts).
const MARKED = '[data-testid],[role="alert"],[role="status"],[aria-live]';
const COMPOSER =
  '[data-testid="chat-input"], div[contenteditable="true"][role="textbox"], div.ProseMirror[contenteditable="true"]';
const WATCHED_ATTRIBUTES = [
  'data-is-streaming',
  'aria-busy',
  'aria-disabled',
  'aria-expanded',
  'disabled',
  'data-state',
];
const MAX_QUEUED = 500;
const MAX_PER_ELEMENT = 8;

interface RecordedEvent {
  at: number;
  kind: 'added' | 'removed' | 'attr' | 'composer';
  selector: string;
  attr?: string;
  value?: string;
}

let recorderObserver: MutationObserver | undefined;
const recorderQueue: RecordedEvent[] = [];
let recorderTimer: ReturnType<typeof setTimeout> | undefined;
let composerFilled: boolean | undefined;

/** `div[data-testid=x][role=y]`: how the recorder names an element, or null if it says nothing. */
function describeElement(el: Element): string | null {
  const testId = el.getAttribute('data-testid');
  const role = el.getAttribute('role');
  const live = el.getAttribute('aria-live');
  if (!testId && !role && !live) return null;
  let text = el.tagName.toLowerCase();
  if (testId) text += `[data-testid=${testId}]`;
  if (role) text += `[role=${role}]`;
  if (live) text += `[aria-live=${live}]`;
  return text;
}

function queueEvent(event: RecordedEvent): void {
  if (recorderQueue.length < MAX_QUEUED) recorderQueue.push(event);
}

/** An element that came or went, and the marked elements inside it. */
function queueElement(node: Node, kind: 'added' | 'removed', at: number): void {
  if (!(node instanceof Element)) return;
  const own = describeElement(node);
  if (own) queueEvent({ at, kind, selector: own });
  let shown = 0;
  for (const inner of node.querySelectorAll(MARKED)) {
    if (shown++ >= MAX_PER_ELEMENT) break;
    const selector = describeElement(inner);
    if (selector) queueEvent({ at, kind, selector });
  }
}

function flushRecorder(): void {
  recorderTimer = undefined;
  const filled = (document.querySelector(COMPOSER)?.textContent ?? '').trim().length > 0;
  if (filled !== composerFilled) {
    composerFilled = filled;
    queueEvent({
      at: Date.now(),
      kind: 'composer',
      selector: 'composer',
      value: filled ? 'filled' : 'empty',
    });
  }
  while (recorderQueue.length > 0) {
    ipcRenderer.send('account:record-dom', recorderQueue.splice(0, 200));
  }
}

function scheduleFlush(): void {
  if (recorderTimer === undefined) recorderTimer = setTimeout(flushRecorder, 200);
}

function startRecorder(): void {
  if (recorderObserver) return;
  composerFilled = undefined;
  recorderObserver = new MutationObserver((mutations) => {
    const at = Date.now();
    for (const mutation of mutations) {
      if (mutation.type === 'attributes') {
        const target = mutation.target;
        const name = mutation.attributeName;
        if (!(target instanceof Element) || !name) continue;
        const value = target.getAttribute(name);
        const selector = describeElement(target);
        if (selector && value !== mutation.oldValue) {
          queueEvent({ at, kind: 'attr', selector, attr: name, value: value ?? '' });
        }
      } else if (mutation.type === 'childList') {
        for (const node of mutation.addedNodes) queueElement(node, 'added', at);
        for (const node of mutation.removedNodes) queueElement(node, 'removed', at);
      }
    }
    scheduleFlush();
  });
  recorderObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
    // What is typed in the message box changes its text: only whether it is empty is told.
    characterData: true,
    attributes: true,
    attributeOldValue: true,
    attributeFilter: WATCHED_ATTRIBUTES,
  });
  document.addEventListener('input', scheduleFlush, true);
  // A first look, so that the recording says what the page already shows.
  scheduleFlush();
}

function stopRecorder(): void {
  recorderObserver?.disconnect();
  recorderObserver = undefined;
  document.removeEventListener('input', scheduleFlush, true);
  if (recorderTimer !== undefined) clearTimeout(recorderTimer);
  flushRecorder();
}

ipcRenderer.on('recorder:set', (_event, on: unknown) => {
  if (on === true) startRecorder();
  else stopRecorder();
});
