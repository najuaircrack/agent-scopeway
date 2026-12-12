import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { assert, exists, id, readJson, safePath, writeAtomic } from './lib.mjs';

function optional(root, name) {
  const require = createRequire(path.join(root, 'package.json'));
  try { return require(name); }
  catch (error) { throw new Error('Install ' + name + ' in your project for visual tests. ' + error.message); }
}

function readPng(root, file) {
  const target = safePath(root, file, { allowMissing: false });
  const stat = fs.statSync(target);
  assert(stat.isFile() && stat.size <= 64 * 1024 * 1024, 'Invalid PNG file size');
  return fs.readFileSync(target);
}

function decode(PNG, bytes) {
  assert(bytes.length >= 24 && bytes.readUInt32BE(16) * bytes.readUInt32BE(20) <= 16000000, 'PNG must be at most 16 MP');
  return PNG.sync.read(bytes);
}

export function comparePixels(actual, baseline, tolerance = 0) {
  if (actual.width !== baseline.width || actual.height !== baseline.height) {
    return { mismatch: 'dimensions', changed: null, ratio: 1, diff: null };
  }
  const diff = Buffer.alloc(actual.data.length);
  let changed = 0;
  for (let i = 0; i < diff.length; i += 4) {
    let different = false;
    for (let c = i; c < i + 4; c++) {
      if (Math.abs(actual.data[c] - baseline.data[c]) > tolerance) different = true;
    }
    if (different) {
      changed++;
      diff[i] = 255;
      diff[i + 2] = 96;
      diff[i + 3] = 255;
    } else {
      actual.data.copy(diff, i, i, i + 3);
      diff[i + 3] = 64;
    }
  }
  return { changed, ratio: changed / (actual.width * actual.height), diff };
}

function validate(scenes) {
  assert(Array.isArray(scenes) && scenes.length && scenes.length <= 100, 'Expected 1 to 100 visual scenes');
  const names = new Set();
  for (const scene of scenes) {
    const name = id(scene.id, 'scene id');
    assert(!names.has(name), 'Duplicate scene id ' + name);
    names.add(name);
    assert(Boolean(scene.png) !== Boolean(scene.url), 'Specify either png or url per scene');
    if (scene.url) {
      const url = new URL(scene.url);
      assert(['http:', 'https:'].includes(url.protocol) && !url.username && !url.password, 'Expected an HTTP(S) page');
    }
    for (const dimension of [scene.width ?? 1280, scene.height ?? 800]) {
      assert(Number.isInteger(dimension) && dimension > 0 && dimension <= 4000, 'Invalid viewport');
    }
    const { maxDiff = 0, tolerance = 0 } = scene;
    assert(Number.isFinite(maxDiff) && maxDiff >= 0 && maxDiff <= 1, 'maxDiff must be a fraction from 0 to 1');
    assert(Number.isInteger(tolerance) && tolerance >= 0 && tolerance <= 255, 'Expected tolerance from 0 to 255');
  }
}

async function capture(browser, { url, width = 1280, height = 800, ready }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce',
    locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light' });
  try {
    const response = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    assert(response?.ok(), 'Page failed to load: ' + response?.status());
    if (ready) await page.locator(ready).waitFor({ state: 'visible', timeout: 15000 });
    return await page.screenshot({ animations: 'disabled', caret: 'hide', timeout: 15000 });
  } finally {
    await page.close();
  }
}

export async function visual(root, { config = '.scopeway/visual.json', update = false } = {}) {
  const { scenes } = readJson(root, config);
  validate(scenes);
  const { PNG } = optional(root, 'pngjs');
  const results = [];
  let browser;
  try {
    for (const scene of scenes) {
      const baseline = '.scopeway/baselines/' + scene.id + '.png';
      const output = '.work/visual/' + scene.id;
      if (scene.url && !browser) {
        const { chromium } = optional(root, 'playwright');
        browser = await chromium.launch({ executablePath: process.env.SCOPEWAY_CHROMIUM });
      }
      const bytes = scene.png ? readPng(root, scene.png) : await capture(browser, scene);
      const actual = decode(PNG, bytes);
      const row = { id: scene.id, baseline, width: actual.width, height: actual.height };
      if (update) {
        writeAtomic(root, baseline, bytes);
        results.push({ ...row, passed: true, updated: true });
        continue;
      }
      writeAtomic(root, output + '.actual.png', bytes);
      row.actual = output + '.actual.png';
      if (!exists(safePath(root, baseline))) {
        results.push({ ...row, passed: false, mismatch: 'missing-baseline' });
        continue;
      }
      const expected = decode(PNG, readPng(root, baseline));
      const { diff, ...comparison } = comparePixels(actual, expected, scene.tolerance);
      const passed = !comparison.mismatch && comparison.ratio <= (scene.maxDiff ?? 0);
      if (diff && !passed) {
        row.diff = output + '.diff.png';
        writeAtomic(root, row.diff, PNG.sync.write({ width: actual.width, height: actual.height, data: diff }));
      }
      results.push({ ...row, ...comparison, passed });
    }
  } finally {
    await browser?.close();
  }
  return { schemaVersion: 2, kind: 'visual', passed: results.every(r => r.passed), results };
}
