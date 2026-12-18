// Takes the screenshots of the README, the docs and the website, from the built app.
// The website uses lighter copies: run `yarn site:images` afterwards.
//
//   yarn screenshots                      every screenshot, in English and French, at 2×
//   yarn screenshots --lang fr            one language (fr or en)
//   yarn screenshots --only grid,quota    some scenes only (grid, grid-dark, grid-drag, quota)
//   yarn screenshots --scale 1            another pixel density (2 by default: sharp on any screen)
//   yarn screenshots --out some/folder    another destination (docs/images by default)
//
// A file is only replaced by a picture that really differs from it: two runs never give exactly
// the same pixels (see `NOISE`), and a release should not commit that.
//
// The app runs against a fake local "service" that shows demo conversations (no account, no
// network, no personal data), with its own temporary data folder. Nothing of the real settings of
// the machine is read or changed.
//
// How the window is captured: the service pages are views laid over the interface window, which a
// screenshot of the interface page alone does not contain. So each visible view is captured on its
// own, then laid over the interface page at its position, and the whole page is captured once.
// The native window frame (macOS traffic lights) is not part of the image.

import fs from 'node:fs';
import path from 'node:path';
import {
  fillViews,
  freezeClock,
  launch,
  ROOT,
  runInView,
  setDarkTheme,
  setGrid,
  setUpAccounts,
  sleep,
  startService,
  TEXTS,
  WINDOW,
} from './demo-app.mjs';

// ------------------------------------------------------------------ options

function parseArgs(argv) {
  const options = {
    langs: ['en', 'fr'],
    only: null,
    scale: 2,
    out: path.join(ROOT, 'docs/images'),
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
    else if (arg === '--scale') options.scale = Number(value());
    else if (arg === '--out') options.out = path.resolve(value());
    else throw new Error(`Unknown option ${arg}`);
  }
  for (const lang of options.langs) {
    if (!(lang in TEXTS)) throw new Error(`Unknown language ${lang} (en or fr)`);
  }
  if (!(options.scale >= 1 && options.scale <= 4)) throw new Error('--scale takes 1 to 4');
  return options;
}

// ------------------------------------------------------------------ capture

/** Takes the focus off whatever has it (a clicked account shows its buttons while focused). */
const blurSidebar = (sidebar) => sidebar.evaluate(() => document.activeElement?.blur());

/** The whole window, service pages included, as a PNG file. */
async function captureWindow(session, file) {
  const { app, sidebar } = session;
  await blurSidebar(sidebar);
  // Nothing under the mouse: no hover highlight on the picture.
  if (!session.keepMouse) await sidebar.mouse.move(2, WINDOW.height - 2);
  await sleep(300);
  const views = await app.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    const shots = [];
    for (const view of win.contentView.children) {
      if (!view.webContents || !view.getVisible()) continue;
      const image = await view.webContents.capturePage();
      shots.push({ bounds: view.getBounds(), url: image.toDataURL() });
    }
    return shots;
  });
  await sidebar.evaluate(async (shots) => {
    const loaded = shots.map(({ bounds, url }) => {
      const img = document.createElement('img');
      img.dataset.screenshotOverlay = '';
      img.style.cssText = `position:fixed;left:${bounds.x}px;top:${bounds.y}px;width:${bounds.width}px;height:${bounds.height}px;z-index:2147483647;pointer-events:none`;
      img.src = url;
      document.body.append(img);
      return img.decode();
    });
    await Promise.all(loaded);
  }, views);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sidebar.screenshot({ path: file, animations: 'disabled' });
  await sidebar.evaluate(() => {
    for (const img of document.querySelectorAll('[data-screenshot-overlay]')) img.remove();
  });
}

/**
 * The largest difference a color channel of a pixel may have between two pictures of the same
 * interface (0 to 255). Measured on Linux runners: 23, in the antialiasing of one icon of the
 * header, from one run to the next. A changed word, icon or color goes far beyond.
 */
const NOISE = 48;

/**
 * Whether two PNG files show the same interface, give or take the noise above. Compared in the
 * main process of the app, which can decode PNG files (the script itself has no image library).
 */
function looksSame({ app }, before, after) {
  return app.evaluate(
    ({ nativeImage }, [a, b, noise]) => {
      const first = nativeImage.createFromPath(a);
      const second = nativeImage.createFromPath(b);
      const size = first.getSize();
      if (size.width !== second.getSize().width || size.height !== second.getSize().height) {
        return false;
      }
      const x = first.toBitmap();
      const y = second.toBitmap();
      for (let i = 0; i < x.length; i++) {
        if (Math.abs(x[i] - y[i]) > noise) return false;
      }
      return true;
    },
    [before, after, NOISE]
  );
}

// ------------------------------------------------------------------ scenes

/** The time shown by a banner. Fixed, like the clock of the app (`freezeClock`). */
function resetTime() {
  return '14:24';
}

const SCENES = {
  /** Three accounts side by side. */
  async grid(session, texts, file) {
    await setUpAccounts(session, texts);
    await setGrid(session, texts);
    await captureWindow(session, file);
  },

  /** The same, in the dark theme. */
  async 'grid-dark'(session, texts, file) {
    await setUpAccounts(session, texts);
    await setGrid(session, texts);
    await setDarkTheme(session, texts);
    await captureWindow(session, file);
  },

  /** An account being dragged over another one (the service pages hide meanwhile). */
  async 'grid-drag'(session, texts, file) {
    const { sidebar } = session;
    await setUpAccounts(session, texts);
    await setGrid(session, texts);
    const heads = sidebar.locator('.cell-head');
    const box = async (locator) => {
      const b = await locator.boundingBox();
      if (!b) throw new Error('element not visible');
      return b;
    };
    const grip = await box(heads.nth(0).getByRole('button', { name: texts.move }));
    const target = await box(heads.nth(2));
    await sidebar.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await sidebar.mouse.down();
    await sidebar.mouse.move(target.x + target.width / 2, target.y + 220, { steps: 14 });
    await sleep(500);
    session.keepMouse = true;
    await captureWindow(session, file);
    await sidebar.mouse.up();
  },

  /** A Claude account at its limit: pill, return time and hourglass bar. */
  async quota(session, texts, file) {
    const { app, sidebar } = session;
    await setUpAccounts(session, texts);
    await sidebar.locator('.account').first().click();
    // The pill hides while the mouse is over its account or the row has the focus (the row shows
    // its buttons instead).
    await sidebar.mouse.move(2, WINDOW.height - 2);
    await blurSidebar(sidebar);
    const [view] = await fillViews(app, texts, 1);
    const banner = texts.banner(resetTime());
    await runInView(
      app,
      view.index,
      `(() => { const el = document.createElement('div');
        el.setAttribute('data-testid', 'message-warning');
        el.textContent = ${JSON.stringify(banner)};
        document.body.append(el); })()`
    );
    await sidebar.locator('.account .quota-pill').first().waitFor();
    await sidebar.locator('.account .quota-at').first().waitFor();
    await captureWindow(session, file);
  },
};

// ------------------------------------------------------------------ main

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const scenes = options.only ?? Object.keys(SCENES);
  for (const name of scenes) {
    if (!(name in SCENES))
      throw new Error(`Unknown scene ${name} (${Object.keys(SCENES).join(', ')})`);
  }
  if (!fs.existsSync(path.join(ROOT, 'out/main/index.js'))) {
    throw new Error(
      'The app is not built: run `yarn screenshots` (it builds first) or `yarn build`.'
    );
  }
  const service = await startService();
  try {
    for (const lang of options.langs) {
      const texts = TEXTS[lang];
      for (const name of scenes) {
        const file = path.join(options.out, `${texts.prefix}${name}.png`);
        process.stdout.write(`${path.relative(ROOT, file)} … `);
        const session = await launch({ serviceUrl: service.url, lang, scale: options.scale });
        // Taken beside the current file, which is only replaced by a picture that really differs.
        const taken = file.replace(/\.png$/, '.new.png');
        let unchanged = false;
        try {
          await freezeClock(session);
          await SCENES[name](session, texts, taken);
          unchanged = fs.existsSync(file) && (await looksSame(session, file, taken));
        } catch (error) {
          fs.rmSync(taken, { force: true });
          throw error;
        } finally {
          await session.close();
        }
        if (unchanged) {
          fs.rmSync(taken);
          console.log('unchanged');
        } else {
          fs.renameSync(taken, file);
          const { width, height } = pngSize(file);
          console.log(`${width}×${height}`);
        }
      }
    }
  } finally {
    await service.close();
  }
}

function pngSize(file) {
  const head = fs.readFileSync(file).subarray(16, 24);
  return { width: head.readUInt32BE(0), height: head.readUInt32BE(4) };
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
