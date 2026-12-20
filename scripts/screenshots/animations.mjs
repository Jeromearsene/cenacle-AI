// Records the animations of the README and the website, from the built app.
//
//   yarn animations                         every animation, in English and French
//   yarn animations --lang fr               one language (fr or en)
//   yarn animations --only tour             some animations only (grid-loop, grid-loop-dark, tour)
//   yarn animations --force                 encode again, even if no frame changed
//   yarn animations --frames some/folder    keep the pictures there, to see what changed
//
// Needs ffmpeg, and img2webp and cwebp (the "webp" package) on the PATH.
//
//   grid-loop, grid-loop-dark   a short loop: the grid, then a cell moved below another one.
//                               docs/images/*.webp (README) and site/assets/*.mp4 (website)
//   tour                        a longer tour of the app, for the website: site/assets/tour.mp4
//
// This is not a screen recording: the script drives the app (same fake local service as
// `yarn screenshots`), takes one picture per step, and draws the mouse pointer and the pressed
// keys over it. The clock of the app is frozen. Two runs still differ by a few shades here and
// there (antialiasing), so the files of the repository are only replaced when the new video
// really looks different from theirs (see `looksDifferent`): the release workflow would
// otherwise commit new binaries at every release.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  addAccount,
  fillViews,
  freezeClock,
  launch,
  ROOT,
  renameFirst,
  runInView,
  setDarkTheme,
  sleep,
  startService,
  TEXTS,
  visibleViews,
  WINDOW,
  waitUntil,
  widenSidebar,
} from './demo-app.mjs';

const DOCS = path.join(ROOT, 'docs/images');
const SITE = path.join(ROOT, 'site/assets');
/** Time between two pictures while the pointer moves. */
const STEP = 0.05;

/**
 * The pictures are taken on Linux but shown to everyone: every shortcut is written both ways, "⌘"
 * for macOS first, then "Ctrl" for Windows and Linux. The app only writes the ones of the system it
 * runs on, so the script rewrites them before each picture. Ctrl+Tab is left
 * alone: macOS uses the Control key for it too.
 */
function writeBothShortcuts() {
  const shortcuts = /^(Ctrl\+\S+|F11)(\s+(…\s+)?(Ctrl\+\S+|F11))*$/;
  const toMac = (text) =>
    text
      .replace(/Ctrl\+Shift\+/g, '⌘⇧')
      .replace(/Ctrl\+Alt\+/g, '⌘⌥')
      .replace(/Ctrl\+/g, '⌘')
      .replace(/F11/g, '⌘⌃F');
  // `.name + span`: the shortcut of a tile of the account switcher, which is not a <kbd>.
  for (const el of document.querySelectorAll('kbd, .name + span')) {
    // The text node itself: replacing it would detach it from the interface, which updates it.
    const node = el.firstChild;
    const text = node?.nodeType === Node.TEXT_NODE ? node.data.trim() : '';
    if (text === 'Ctrl+Tab' || !shortcuts.test(text)) continue;
    // Shorter next to an account, where the name needs the room.
    const account = /^Ctrl\+([1-9])$/.exec(text);
    node.data = account ? `⌘/Ctrl ${account[1]}` : `${toMac(text)} / ${text}`;
    // The tiles are narrow: smaller, so that the name of the account is not cut.
    if (el.tagName === 'SPAN') el.style.fontSize = '9px';
  }
}

/** The labels the tour needs on top of those of the screenshots (src/shared/i18n.ts). */
const LABELS = {
  en: {
    single: 'Single',
    colorOption: 'Color 6',
    resize: 'Resize',
    toIcons: 'Collapse the sidebar to icons',
    toHidden: 'Hide the sidebar',
    toFull: 'Show the sidebar',
    newName: 'Research',
  },
  fr: {
    single: 'Un seul',
    colorOption: 'Couleur 6',
    resize: 'Redimensionner',
    toIcons: 'Réduire la barre latérale aux icônes',
    toHidden: 'Masquer la barre latérale',
    toFull: 'Afficher la barre latérale',
    newName: 'Recherche',
  },
};

// ------------------------------------------------------------------ the camera

const CURSOR = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="26" viewBox="0 0 22 26"><path d="M2 2v19l5-4.5 3.5 7.5 3.8-1.7-3.4-7.3h7z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

async function center(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('element not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Takes the pictures of one animation into `folder`. */
function createCamera(session, folder) {
  const { app, sidebar } = session;
  const frames = [];
  let cursor = { x: WINDOW.width / 2, y: 560 };
  let keys = '';

  /**
   * The service pages and the switcher panel are views laid over the window, which a picture of
   * the interface page does not contain: lay a picture of each one over the page, in order.
   */
  const refresh = async () => {
    const shots = await app.evaluate(async ({ BrowserWindow }, source) => {
      const out = [];
      for (const view of BrowserWindow.getAllWindows()[0].contentView.children) {
        if (!view.webContents || !view.getVisible()) continue;
        // The account switcher is a view of its own, with shortcuts too.
        await view.webContents.executeJavaScript(
          `(${source})(); new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))`
        );
        const image = await view.webContents.capturePage();
        out.push({ bounds: view.getBounds(), url: image.toDataURL() });
      }
      return out;
    }, writeBothShortcuts.toString());
    await sidebar.evaluate(async (shots) => {
      for (const el of document.querySelectorAll('[data-demo-view]')) el.remove();
      await Promise.all(
        shots.map(({ bounds: b, url }) => {
          const img = document.createElement('img');
          img.dataset.demoView = '';
          img.style.cssText = `position:fixed;left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px;z-index:2147483646;pointer-events:none`;
          img.src = url;
          // A dialog is drawn above the whole page: the pictures of the views go inside it.
          (document.querySelector('dialog[open]') ?? document.body).append(img);
          return img.decode();
        })
      );
    }, shots);
  };

  /** One picture of what is on screen, shown for `seconds`. */
  const shoot = async (seconds, pressed = false) => {
    await sidebar.evaluate(writeBothShortcuts);
    await sidebar.evaluate(
      ({ svg, x, y, pressed, keys }) => {
        const layer = (id, css) => {
          let el = document.getElementById(id);
          if (!el) {
            el = document.createElement('div');
            el.id = id;
            el.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;${css}`;
          }
          (document.querySelector('dialog[open]') ?? document.body).append(el);
          return el;
        };
        const pointer = layer('demo-pointer', 'width:22px;height:26px');
        if (!pointer.firstChild) {
          pointer.innerHTML = `<i style="position:absolute;left:-12px;top:-12px;width:28px;height:28px;border-radius:50%;background:#d9775766"></i>${svg}`;
        }
        pointer.style.left = `${x - 2}px`;
        pointer.style.top = `${y - 2}px`;
        pointer.firstChild.style.display = pressed ? 'block' : 'none';
        const badge = layer(
          'demo-keys',
          'left:50%;bottom:150px;transform:translateX(-50%);padding:10px 18px;border-radius:12px;background:#1f1e1dee;color:#f5f4ee;font:600 22px/1.2 -apple-system,system-ui,sans-serif;white-space:pre;box-shadow:0 6px 24px #0004'
        );
        badge.textContent = keys;
        badge.style.display = keys ? 'block' : 'none';
      },
      { svg: CURSOR, ...cursor, pressed, keys }
    );
    const file = path.join(folder, `${String(frames.length).padStart(4, '0')}.png`);
    const png = await sidebar.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
    // The width of a PNG is at offset 16. A window narrower than asked would show another layout.
    const width = png.readUInt32BE(16);
    if (width !== WINDOW.width * 2) {
      throw new Error(`The window is ${width / 2} px wide instead of ${WINDOW.width}.`);
    }
    frames.push({ file, seconds });
  };

  /** Moves the pointer there; `each` runs at every step (a drag). */
  const glide = async (to, ms = 500, each) => {
    const from = { ...cursor };
    const steps = Math.round(ms / (STEP * 1000));
    for (let i = 1; i <= steps; i++) {
      const k = ease(i / steps);
      cursor = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
      if (each) await each(cursor);
      await shoot(STEP);
    }
  };

  return {
    frames,
    refresh,
    shoot,
    glide,
    /** Waits for the app to settle, takes it as it is now, and holds that picture. */
    async settle(seconds, ms = 400) {
      await sidebar.evaluate(() => {
        if (document.activeElement?.tagName !== 'INPUT') document.activeElement?.blur();
      });
      await sleep(ms);
      await refresh();
      await shoot(seconds);
    },
    async click(locator) {
      const to = await center(locator);
      await glide(to);
      await shoot(0.18, true);
      await sidebar.mouse.click(to.x, to.y);
    },
    /** Drags from the element to a point, the interface following the pointer. */
    async drag(locator, to, hold = 0.8) {
      const from = await center(locator);
      await glide(from);
      await sidebar.mouse.move(from.x, from.y);
      await sidebar.mouse.down();
      await sleep(200);
      await glide(to, 900, async (p) => {
        await sidebar.mouse.move(p.x, p.y);
        await sleep(40);
        await refresh();
      });
      await shoot(hold, true);
      await sidebar.mouse.up();
    },
    showKeys(label) {
      keys = label;
    },
  };
}

/** A key pressed or released, sent the way the system does (the main process hears it). */
const sendKey = (app, type, keyCode, modifiers = []) =>
  app.evaluate(
    ({ BrowserWindow }, event) => {
      BrowserWindow.getAllWindows()[0].webContents.sendInputEvent(event);
    },
    { type, keyCode, modifiers }
  );

// ------------------------------------------------------------------ the demo

/** Fills the demo page of each account: `order[i]` is the conversation of the i-th account. */
async function fillAccounts(session, texts, order) {
  const { app, sidebar } = session;
  for (let i = order.length - 1; i >= 0; i--) {
    await sidebar.locator('.account').nth(i).click();
    await sleep(300);
    await fillViews(app, { ...texts, scenes: [texts.scenes[order[i]]] }, 1);
  }
}

/** The page of the view just shown gets its conversation, and the dark theme if asked. */
async function fillShownView(session, texts, scene, dark = false) {
  const { app } = session;
  const [view] = await fillViews(app, { ...texts, scenes: [texts.scenes[scene]] }, 1);
  if (dark) await runInView(app, view.index, 'window.__dark(true)');
}

const themeViews = async (app, dark) => {
  for (const view of await visibleViews(app)) {
    await runInView(app, view.index, `window.__dark(${dark})`);
  }
};

async function toGrid(camera, session, texts, count) {
  const { sidebar, app } = session;
  await camera.click(sidebar.getByRole('radio', { name: texts.grid }));
  await sidebar
    .locator('.cell-head')
    .nth(count - 1)
    .waitFor();
  await waitUntil(async () => (await visibleViews(app)).length === count, 'the cells of the grid');
}

/** Moves the second cell below the third one: a column on the left, two cells stacked bottom right. */
async function stackBottomRight(camera, session, texts) {
  const { sidebar, app } = session;
  const grip = sidebar.locator('.cell-head').nth(1).getByRole('button', { name: texts.move });
  const views = await visibleViews(app);
  const right = views.at(-1);
  await camera.drag(grip, { x: right.x + right.width / 2, y: right.y + right.height * 0.86 }, 1.1);
  await waitUntil(async () => {
    const list = await visibleViews(app);
    return list.length === 3 && new Set(list.map((v) => v.y)).size === 2;
  }, 'two cells stacked on the right');
}

/** Drags the handle between the two cells stacked on the right. */
async function resizeStack(camera, session, labels) {
  const handles = session.sidebar.getByRole('separator', { name: labels.resize });
  for (let i = 0; i < (await handles.count()); i++) {
    const box = await handles.nth(i).boundingBox();
    if (box && box.width > box.height) {
      const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 - 120 };
      return camera.drag(handles.nth(i), to, 0.3);
    }
  }
  throw new Error('no horizontal handle in the grid');
}

// ------------------------------------------------------------------ the animations

/** The short loop: three columns, then one cell moved below another one. */
async function gridLoop(camera, session, texts, labels, { dark }) {
  const { sidebar } = session;
  await renameFirst(sidebar, texts.names[0]);
  await addAccount(sidebar, texts, 'ChatGPT', texts.names[1]);
  await addAccount(sidebar, texts, 'Gemini', texts.names[2]);
  await widenSidebar(sidebar);
  if (dark) await setDarkTheme(session, texts);
  await fillAccounts(session, texts, [0, 1, 2]);
  if (dark) {
    for (const i of [2, 1, 0]) {
      await sidebar.locator('.account').nth(i).click();
      await sleep(200);
      await themeViews(session.app, true);
    }
  }

  await camera.settle(1.4);
  await toGrid(camera, session, texts, 3);
  if (dark) await themeViews(session.app, true);
  await camera.settle(1.6);
  await stackBottomRight(camera, session, texts);
  await camera.settle(1.4);
  await resizeStack(camera, session, labels);
  await camera.settle(2.2);
}

/** The tour: accounts, switching, the grid, the usage limit, the search, the sidebar and the settings. */
async function tour(camera, session, texts, labels) {
  const { app, sidebar } = session;
  const accounts = sidebar.locator('.account');
  // The key held to show the numbers: ⌘ on macOS, Ctrl elsewhere.
  const held =
    process.platform === 'darwin'
      ? { key: 'Meta', code: 'meta' }
      : { key: 'Control', code: 'control' };

  await renameFirst(sidebar, texts.names[0]);
  await addAccount(sidebar, texts, 'ChatGPT', texts.names[1]);
  await widenSidebar(sidebar);
  await fillAccounts(session, texts, [0, 1]);
  await sidebar.locator('.account').first().click();
  await camera.settle(1.4);

  // Add an account, name it, give it a color.
  await camera.click(sidebar.getByRole('button', { name: texts.add }));
  await camera.settle(0.9);
  await camera.click(sidebar.getByRole('menuitem', { name: 'Gemini' }));
  const field = sidebar.locator('input.rename');
  await field.waitFor();
  await fillShownView(session, texts, 2);
  await camera.settle(0.5);
  await field.fill('');
  for (const letter of labels.newName) {
    await field.pressSequentially(letter);
    await camera.refresh();
    await camera.shoot(0.09);
  }
  await camera.click(sidebar.getByRole('radio', { name: labels.colorOption }));
  await camera.settle(0.9);
  await field.press('Enter');
  await camera.settle(1.3);

  // Switch: a click, then the shortcut held down.
  await camera.click(accounts.nth(0));
  await camera.settle(1);
  camera.showKeys('Ctrl + Tab');
  await sendKey(app, 'keyDown', 'Control', ['control']);
  for (let i = 0; i < 2; i++) {
    await sendKey(app, 'keyDown', 'Tab', ['control']);
    await sendKey(app, 'keyUp', 'Tab', ['control']);
    await camera.settle(1.2, 500);
  }
  await sendKey(app, 'keyUp', 'Control');
  camera.showKeys('');
  await camera.settle(1);

  // The number of each account, while ⌘ / Ctrl is held.
  camera.showKeys('⌘ / Ctrl');
  await sendKey(app, 'keyDown', held.key, [held.code]);
  await camera.settle(1.8, 700);
  await sendKey(app, 'keyUp', held.key);
  camera.showKeys('');
  await camera.settle(0.4);

  // The grid: columns, then rows too.
  await toGrid(camera, session, texts, 3);
  await camera.settle(1.6);
  await stackBottomRight(camera, session, texts);
  await camera.settle(1.4);
  await resizeStack(camera, session, labels);
  await camera.settle(1.6);

  // A Claude account at its usage limit.
  const views = await visibleViews(app);
  const claude = await (async () => {
    for (const view of views) {
      const text = await runInView(app, view.index, 'document.body.innerText');
      if (text.includes(texts.scenes[0].messages[0].text)) return view;
    }
    throw new Error('the Claude page is not on screen');
  })();
  await runInView(
    app,
    claude.index,
    `(() => { const el = document.createElement('div');
      el.setAttribute('data-testid', 'message-warning');
      el.textContent = ${JSON.stringify(texts.banner('14:24'))};
      document.body.insertBefore(el, document.getElementById('composer')); })()`
  );
  await sidebar.locator('.account .quota-pill').first().waitFor();
  await camera.settle(3);

  // The search across every account: one word, the conversations of all of them.
  camera.showKeys('⌘ ⇧ F  /  Ctrl + Shift + F');
  const mod = process.platform === 'darwin' ? 'meta' : 'control';
  await sendKey(app, 'keyDown', 'F', [mod, 'shift']);
  await sendKey(app, 'keyUp', 'F', [mod, 'shift']);
  const query = sidebar.locator('#global-search-input');
  await query.waitFor();
  camera.showKeys('');
  await camera.settle(1.1);
  // Typed in one go: the panel waits for the end of the word before it asks the accounts,
  // so the intermediate letters would only show an empty "no result" state.
  await query.pressSequentially(texts.searchQuery, { delay: 60 });
  await camera.refresh();
  await camera.shoot(0.3);
  // Each account answers on its own: wait for all of them (2 results each).
  await waitUntil(
    async () =>
      (await sidebar.locator('[data-testid="search-backdrop"] [role="option"]').count()) === 6,
    'the results of the three accounts',
    30_000
  );
  await camera.settle(3.2, 500);
  await sidebar.keyboard.press('Escape');
  await query.waitFor({ state: 'detached' });
  await waitUntil(async () => (await visibleViews(app)).length === 3, 'the pages are back');
  await camera.settle(1.2);

  // The three modes of the sidebar.
  for (const [name, seconds] of [
    [labels.toIcons, 1.5],
    [labels.toHidden, 1.5],
    [labels.toFull, 1],
  ]) {
    camera.showKeys('⌘ ⇧ B  /  Ctrl + Shift + B');
    await camera.click(sidebar.getByRole('button', { name }).first());
    await camera.settle(seconds, 700);
  }
  camera.showKeys('');

  // The settings: the theme, then the display, what Cénacle can do by itself and the shortcuts.
  await camera.click(sidebar.locator('#settings > button'));
  const dialog = sidebar.locator('[role="dialog"]');
  await dialog.waitFor();
  await camera.settle(1.6, 600);
  await camera.click(
    dialog.getByRole('radiogroup', { name: texts.theme }).getByRole('radio', { name: texts.dark })
  );
  await camera.settle(1.4, 700);
  for (const page of ['display', 'automation', 'shortcuts']) {
    await camera.click(dialog.locator(`#settings-tab-${page}`));
    await camera.settle(2.4);
  }
  await sidebar.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await waitUntil(async () => (await visibleViews(app)).length === 3, 'the pages are back');
  await themeViews(app, true);
  await camera.settle(2.5, 700);
}

/** `webp`: an animated picture for the README. `video`: an MP4 and its poster for the website. */
const ANIMATIONS = {
  'grid-loop': { run: gridLoop, webp: true, video: true },
  'grid-loop-dark': { run: gridLoop, webp: true, video: true, dark: true },
  tour: { run: tour, video: true },
};

// ------------------------------------------------------------------ encoding

const run = (command, args) => execFileSync(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });

function outputs(name, prefix, { webp, video }) {
  const files = {};
  if (webp) files.webp = path.join(DOCS, `${prefix}${name}.webp`);
  if (video) {
    files.mp4 = path.join(SITE, `${prefix}${name}.mp4`);
    files.poster = path.join(SITE, `${prefix}${name}-poster.webp`);
  }
  return files;
}

/** ffmpeg's list of pictures and their durations (the last one is named twice, as it asks). */
function writeList(file, frames) {
  const lines = frames.map((f) => `file '${f.file}'\nduration ${f.seconds}`);
  lines.push(`file '${frames.at(-1).file}'`);
  fs.writeFileSync(file, `${lines.join('\n')}\n`);
}

function encodeVideo(frames, file, folder) {
  const list = path.join(folder, 'list.txt');
  writeList(list, frames);
  const total = frames.reduce((sum, f) => sum + f.seconds, 0);
  run('ffmpeg', [
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    list,
    '-vf',
    'fps=20,scale=1920:-2:flags=lanczos,format=yuv420p',
    '-t',
    total.toFixed(2),
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '24',
    '-movflags',
    '+faststart',
    file,
  ]);
}

/** The animated picture of the README, and the poster of the video. */
function encodePictures(frames, files, folder) {
  if (files.webp) {
    const args = ['-loop', '0', '-o', files.webp];
    for (const [i, frame] of frames.entries()) {
      const small = path.join(folder, `small-${i}.png`);
      run('ffmpeg', ['-y', '-i', frame.file, '-vf', 'scale=1280:-2:flags=lanczos', small]);
      const ms = String(Math.round(frame.seconds * 1000));
      args.push('-lossy', '-q', '82', '-m', '4', '-d', ms, small);
    }
    run('img2webp', args);
  }
  // Shown before the video plays: the longest held picture after the first third, which shows
  // the app at work.
  const later = frames.slice(Math.floor(frames.length / 3));
  const still = later.reduce((best, f) => (f.seconds > best.seconds ? f : best), later[0]);
  run('cwebp', ['-q', '82', '-resize', '1920', '0', still.file, '-o', files.poster]);
}

/** Size and duration of a video. */
const shape = (file) =>
  execFileSync('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'v',
    '-show_entries',
    'stream=width,height,duration',
    '-of',
    'csv=p=0',
    file,
  ])
    .toString()
    .trim();

/**
 * The largest difference a pixel may have between two recordings of the same interface, for
 * brightness and for color (0 to 255). Measured on macOS runners: 32 and 23 at most, encoding
 * included. A changed word, icon or color goes far beyond.
 */
const NOISE = { Y: 64, U: 40, V: 40 };

/** Compares two videos picture by picture. */
function looksDifferent(before, after) {
  if (shape(before) !== shape(after)) return true;
  const size = 'scale=960:-2,format=yuv444p';
  const report = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      before,
      '-i',
      after,
      '-filter_complex',
      `[0:v]${size}[a];[1:v]${size}[b];[a][b]blend=all_mode=difference,signalstats,metadata=print:file=-`,
      '-f',
      'null',
      '-',
    ],
    { maxBuffer: 64 * 1024 * 1024 }
  ).toString();
  const found = [...report.matchAll(/signalstats\.([YUV])MAX=(\d+)/g)];
  if (found.length === 0) throw new Error('ffmpeg could not compare the videos.');
  return found.some(([, plane, value]) => Number(value) > NOISE[plane]);
}

// ------------------------------------------------------------------ main

function parseArgs(argv) {
  const options = {
    langs: ['en', 'fr'],
    only: Object.keys(ANIMATIONS),
    force: false,
    frames: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === '--lang') options.langs = value().split(',');
    else if (arg === '--only') options.only = value().split(',');
    else if (arg === '--frames') options.frames = path.resolve(value());
    else if (arg === '--force') options.force = true;
    else throw new Error(`Unknown option ${arg}`);
  }
  for (const lang of options.langs) {
    if (!(lang in TEXTS)) throw new Error(`Unknown language ${lang} (en or fr)`);
  }
  for (const name of options.only) {
    if (!(name in ANIMATIONS)) {
      throw new Error(`Unknown animation ${name} (${Object.keys(ANIMATIONS).join(', ')})`);
    }
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(path.join(ROOT, 'out/main/index.js'))) {
    throw new Error('The app is not built: run `yarn animations` (it builds first).');
  }
  // Fail before recording, not after.
  for (const [command, flag] of [
    ['ffmpeg', '-version'],
    ['ffprobe', '-version'],
    ['img2webp', '-version'],
    ['cwebp', '-version'],
  ]) {
    try {
      run(command, [flag]);
    } catch {
      throw new Error(`\`${command}\` was not found: install ffmpeg and webp.`);
    }
  }
  const service = await startService();
  try {
    for (const lang of options.langs) {
      const texts = TEXTS[lang];
      for (const name of options.only) {
        const animation = ANIMATIONS[name];
        const key = `${texts.prefix}${name}`;
        process.stdout.write(`${key} … `);
        const folder = options.frames
          ? path.join(options.frames, key)
          : fs.mkdtempSync(path.join(os.tmpdir(), 'cenacle-animation-'));
        fs.mkdirSync(folder, { recursive: true });
        const session = await launch({ serviceUrl: service.url, lang, scale: 2 });
        try {
          await freezeClock(session);
          const camera = createCamera(session, folder);
          await animation.run(camera, session, texts, LABELS[lang], animation);
          const files = outputs(name, texts.prefix, animation);
          const length = camera.frames.reduce((sum, f) => sum + f.seconds, 0).toFixed(1);
          const video = path.join(folder, 'video.mp4');
          encodeVideo(camera.frames, video, folder);
          const complete = Object.values(files).every((f) => fs.existsSync(f));
          if (complete && !options.force && !looksDifferent(files.mp4, video)) {
            console.log(`${length} s, unchanged`);
          } else {
            fs.mkdirSync(DOCS, { recursive: true });
            fs.mkdirSync(SITE, { recursive: true });
            fs.copyFileSync(video, files.mp4);
            encodePictures(camera.frames, files, folder);
            const sizes = Object.values(files).map(
              (f) => `${path.basename(f)} ${Math.round(fs.statSync(f).size / 1024)} kB`
            );
            console.log(`${length} s, ${sizes.join(', ')}`);
          }
        } finally {
          await session.close();
          if (!options.frames) fs.rmSync(folder, { recursive: true, force: true });
        }
      }
    }
  } finally {
    await service.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exit(1);
});
