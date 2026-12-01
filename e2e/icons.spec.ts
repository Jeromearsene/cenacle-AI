import fs from 'node:fs';
import path from 'node:path';
import { dockIconFile, windowIconFile } from '../src/main/app-icon';
import { expect, test } from './fixtures';

// The icons are generated from resources/icon.svg; check that no format is missing or
// corrupted (which the build would not detect).
const resources = path.resolve(__dirname, '../resources');
const read = (file: string) => fs.readFileSync(path.join(resources, file));

test.describe('app icons', () => {
  test('PNG: valid signature, square, 512 px', () => {
    const png = read('icon.png');
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.readUInt32BE(16)).toBe(512);
    expect(png.readUInt32BE(20)).toBe(512);
  });

  test('macOS PNG: 1024 px (margin included)', () => {
    const png = read('icon-mac.png');
    expect(png.readUInt32BE(16)).toBe(1024);
    expect(png.readUInt32BE(20)).toBe(1024);
  });

  test('ICO (Windows): contains 16 to 256 px', () => {
    const ico = read('icon.ico');
    expect(ico.readUInt16LE(0)).toBe(0); // reserved
    expect(ico.readUInt16LE(2)).toBe(1); // type: icon
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + i * 16] || 256);
    expect(sizes).toEqual(expect.arrayContaining([16, 32, 48, 256]));
  });

  test('ICNS (macOS): valid header and consistent size', () => {
    const icns = read('icon.icns');
    expect(icns.subarray(0, 4).toString('ascii')).toBe('icns');
    expect(icns.readUInt32BE(4)).toBe(icns.length);
  });

  test('the vector source is present', () => {
    expect(read('icon.svg').toString()).toContain('<svg');
  });
});

test.describe('dev icons (the app run from source)', () => {
  test('a package keeps its own icon, run from source gets the dev one', () => {
    expect(windowIconFile('win32', true)).toBe('icon.ico');
    expect(windowIconFile('linux', true)).toBe('icon.png');
    expect(windowIconFile('win32', false)).toBe('icon-dev.png');
    expect(windowIconFile('linux', false)).toBe('icon-dev.png');
    // macOS takes the window icon from the bundle, packaged or not
    expect(windowIconFile('darwin', true)).toBeNull();
    expect(windowIconFile('darwin', false)).toBeNull();
  });

  test('only macOS from source sets the Dock icon', () => {
    expect(dockIconFile('darwin', false)).toBe('icon-mac-dev.png');
    expect(dockIconFile('darwin', true)).toBeNull();
    expect(dockIconFile('win32', false)).toBeNull();
    expect(dockIconFile('linux', false)).toBeNull();
  });

  test('every icon file the app can ask for exists', () => {
    for (const platform of ['darwin', 'win32', 'linux']) {
      for (const packaged of [true, false]) {
        for (const file of [windowIconFile(platform, packaged), dockIconFile(platform, packaged)]) {
          if (file) expect(fs.existsSync(path.join(resources, file)), file).toBe(true);
        }
      }
    }
  });

  test('dev PNGs: valid signature, right size, and not the real icon', () => {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (const [dev, real, size] of [
      ['icon-dev.png', 'icon.png', 512],
      ['icon-mac-dev.png', 'icon-mac.png', 1024],
    ] as const) {
      const png = read(dev);
      expect([...png.subarray(0, 8)], dev).toEqual(signature);
      expect(png.readUInt32BE(16), dev).toBe(size);
      expect(png.readUInt32BE(20), dev).toBe(size);
      expect(png.equals(read(real)), `${dev} must differ from ${real}`).toBe(false);
    }
  });

  test('the dev icons are left out of the installers', () => {
    const builder = fs.readFileSync(path.resolve(__dirname, '../electron-builder.yml'), 'utf8');
    expect(builder).toContain('"!resources/icon-dev.*"');
    expect(builder).toContain('"!resources/icon-mac-dev.*"');
  });
});
