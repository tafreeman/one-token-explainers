'use strict';
// Unified Playwright browser & Windows WARP verification gate for One Token Explainers.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { createApp } = require('../server');
const { failsGate } = require('./console-gate.cjs');
const {
  verifyLayoutAndAxe,
  verifyPathsAndInteractions,
  verifyStageBarAndPlayControl,
  verifySkipLinkKeepsPath,
  verifyLegacyLandings,
  verifyDeepWithoutBundledThree,
  verifyOfflineFileMode,
  verifySimpleWarp,
} = require('./simple-browser.cjs');

const warp = process.argv.includes('--warp');
const WARP_P95_BUDGET_MS = Number(process.env.WARP_P95_BUDGET_MS) || 160;
const WARP_TRIALS = 5;
const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg ? new Set(onlyArg.slice(7).split(',')) : null;
const runs = (section) => !only || only.has(section);

async function verifyObservatoryFlythroughAndContext(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const errors = [];
    page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    await page.goto(base + 'shared/obs-core.html?mode=flythrough', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
    assert.ok(await page.locator('#obsReturnSlot a', { hasText: 'Appendix' }).count() === 1, 'Observatory has ← Appendix return link');
    assert.ok(await page.locator('#obsReturnSlot button', { hasText: /flight/i }).count() === 1, 'Observatory flythrough control mounted');

    // On the narrowest phones the flight control must sit inside the viewport with its label readable and a click that works.
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 });
      const box = await page.locator('#obsReturnSlot button', { hasText: /flight/i }).boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width, `flight control inside the ${width}px viewport (x ${box && Math.round(box.x)}..${box && Math.round(box.x + box.width)})`);
      assert.ok(box.height >= 24, `flight control tall enough to tap at ${width}px`);
    }
    const fly = page.locator('#obsReturnSlot button', { hasText: /flight/i });
    const before = await fly.textContent();
    await fly.click();
    assert.notEqual(await fly.textContent(), before, 'the flight control toggles at phone width');
    await page.setViewportSize({ width: 1440, height: 900 });

    // Verify WebGL context loss and recovery stay clean
    await page.evaluate(() => {
      const c = document.getElementById('threeCanvas');
      const gl = c && (c.getContext('webgl2') || c.getContext('webgl'));
      const ext = gl && gl.getExtension('WEBGL_lose_context');
      if (ext) {
        ext.loseContext();
        setTimeout(() => ext.restoreContext(), 80);
      }
    });
    await page.waitForTimeout(250);
    assert.deepEqual(errors, [], `Observatory errors: ${errors.join('; ')}`);
    console.log('Observatory flythrough, ← Appendix nav, and WebGL context recovery passed');
  } finally {
    await page.close();
  }
}

async function verifyEverydayTour(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const errors = [];
    page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(base + 'everyday/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('.ot-nav') && window.__everyday);
    assert.ok(await page.locator('.ot-nav-back', { hasText: 'Appendix' }).count() === 1);
    assert.equal(await page.locator('#beat-pos').isVisible(), true);
    assert.deepEqual(errors, [], `Everyday errors: ${errors.join('; ')}`);
    console.log('Everyday plain-language pathway passed');
  } finally {
    await page.close();
  }
}

async function main() {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/`;
  const shotDir = process.env.JOURNEY_SCREENSHOTS
    ? path.resolve(process.env.JOURNEY_SCREENSHOTS)
    : await fs.mkdtemp(path.join(os.tmpdir(), 'one-token-shots-'));
  await fs.mkdir(shotDir, { recursive: true });

  const launchArgs = warp
    ? ['--use-gl=angle', '--use-angle=d3d11-warp', '--enable-unsafe-swiftshader']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

  const browser = await chromium.launch({ headless: true, args: launchArgs });
  try {
    if (warp) {
      await verifySimpleWarp(browser, base, WARP_P95_BUDGET_MS, WARP_TRIALS);
    } else {
      if (runs('layout') || runs('simple')) await verifyLayoutAndAxe(browser, base, shotDir);
      if (runs('paths') || runs('simple')) await verifyPathsAndInteractions(browser, base);
      if (runs('paths') || runs('simple')) await verifyStageBarAndPlayControl(browser, base);
      if (runs('paths') || runs('simple') || runs('legacy')) await verifySkipLinkKeepsPath(browser, base);
      if (runs('paths') || runs('simple') || runs('legacy')) await verifyLegacyLandings(browser, base);
      if (runs('paths') || runs('simple') || runs('legacy')) await verifyDeepWithoutBundledThree(browser, base);
      if (runs('offline') || runs('simple')) await verifyOfflineFileMode(browser);
      if (runs('observatory') || runs('simple')) await verifyObservatoryFlythroughAndContext(browser, base);
      if (runs('everyday') || runs('simple')) await verifyEverydayTour(browser, base);
    }
    console.log(warp ? 'verify:warp PASSED' : 'verify:browser PASSED');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    if (!process.env.JOURNEY_SCREENSHOTS) {
      await fs.rm(shotDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
