'use strict';
// Full stage contact sheets and finish regressions: npm run verify:graphics [-- --chrome].
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { createApp } = require('../server');
const { failsGate } = require('./console-gate.cjs');
const clips = require('../shared/narration/manifests/deep.js').clips;
const shots = process.env.JOURNEY_SCREENSHOTS;
const useChrome = process.argv.includes('--chrome');

async function settle(page) {
  await page.waitForFunction(() => window.__oneToken?.stageStats &&
    !window.__oneToken.rafActive && !window.__oneToken.stageStats.rafActive);
}
async function go(page, i) {
  const frames = await page.evaluate(() => window.__oneToken.stageStats.frames);
  await page.evaluate(i => window.__oneToken.go(i), i);
  await page.waitForFunction(([i, before]) => window.__oneToken.stopIndex === i &&
    window.__oneToken.stageStats.frames > before, [i, frames]);
  await settle(page);
}
async function selectTheme(page, value) {
  await page.click('#themeButton');
  await page.check('#themePanel input[value="' + value + '"]');
  await page.keyboard.press('Escape');
  await settle(page);
}
function inspect() {
  const stats = window.__oneToken.stageStats;
  const scene = window.__graphicsScenes[stats.engine].scene;
  const css = getComputedStyle(document.documentElement);
  const records = [], mats = new Set();
  let plateCount = 0, incompletePlates = 0;
  scene.traverse(object => {
    if (object.userData.role === 'rim' && object.geometry?.attributes.position) {
      const a = object.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 24) {
        plateCount++;
        const closed = a[i] === a[i + 21] && a[i + 1] === a[i + 22] && a[i + 2] === a[i + 23];
        const width = Math.abs(a[i + 3] - a[i]);
        const depth = Math.abs(a[i + 11] - a[i + 8]);
        if (!closed || width <= 0 || depth <= 0) incompletePlates++;
      }
    }
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material || mats.has(material)) continue;
      mats.add(material);
      records.push([material.uuid, material.color?.getHexString(), material.opacity,
        material.roughness, material.metalness, material.depthWrite]);
    }
  });
  const floor = scene.getObjectByName('lit-terrazzo-floor');
  return { engine: stats.engine, frames: stats.frames, failed: stats.failed, calls: stats.calls,
    background: scene.background.getHexString(), expectedBackground: css.getPropertyValue('--stage-paper').trim().slice(1),
    floor: floor?.material.color.getHexString(), expectedFloor: css.getPropertyValue('--stage-floor').trim().slice(1),
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    plateCount, incompletePlates,
    canvases: document.querySelectorAll('.spine-pool-canvas').length,
    materials: records.sort((a, b) => a[0].localeCompare(b[0])) };
}
async function instrument(page) {
  // Expose the existing scene references in this test only; production has no new debug API.
  await page.route('**/spine-stage-pool.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: fs.readFileSync(path.join(__dirname, '../shared/spine-stage-pool.js'), 'utf8')
      .replace('const scenes = {};', 'const scenes = window.__graphicsScenes = {};')
  }));
}
async function sweep(browser, base, look, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 900 });
  const errors = [], records = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (failsGate(m)) errors.push(m.text()); });
  try {
    await instrument(page);
    await page.goto(base + '?theme=' + look + '#deep');
    await page.waitForFunction(() => window.__ready && window.__oneToken?.stageStats);
    await page.evaluate(() => window.__oneToken.setPaused(true));
    await settle(page);
    for (const [i, clip] of clips.entries()) {
      await go(page, i);
      const actual = await page.evaluate(inspect);
      assert.equal(actual.failed, false, clip.id);
      assert.equal(actual.background, actual.expectedBackground, clip.id + ' background');
      if (actual.floor) assert.equal(actual.floor, actual.expectedFloor, clip.id + ' floor');
      assert.equal(actual.canvases, 1, clip.id + ' keeps the pooled viewport');
      if (actual.engine === 'restaged') {
        assert.equal(actual.plateCount, 61, clip.id + ' renders every model layer');
        assert.equal(actual.incompletePlates, 0, clip.id + ' has closed plate outlines');
      }
      assert.equal(actual.overflow, false, clip.id + ' overflow');
      records.push({ i, id: clip.id, stage: clip.stage, title: clip.title, ...actual, materials: undefined });
      if (shots) await page.locator('#slot3d').screenshot({
        path: path.join(shots, (useChrome ? 'chrome' : 'chromium') + '-' + look + '-' + width + '-' + String(i).padStart(2, '0') + '-' + clip.id + '.png')
      });
    }
    const before = await page.evaluate(() => window.__oneToken.stageStats.frames);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__oneToken.stageStats.frames), before, 'settled stages stay idle');
    assert.deepEqual(errors, []);
    console.log(look, width + 'x' + height, records.length + ' beats passed: palette, floor, geometry rendering, layout and idle');
    return records;
  } finally { await page.close(); }
}
async function restoration(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    await instrument(page);
    await page.goto(base + '?theme=original#deep');
    await page.waitForFunction(() => window.__ready && window.__oneToken?.stageStats);
    await page.evaluate(() => window.__oneToken.setPaused(true));
    await settle(page);
    for (const i of [1, 26, 27, 34]) {
      await go(page, i);
      const before = await page.evaluate(inspect);
      await selectTheme(page, 'studio');
      await selectTheme(page, 'schematic');
      await selectTheme(page, 'original');
      const after = await page.evaluate(inspect);
      assert.equal(after.background, before.background, clips[i].id + ' Original background');
      assert.deepEqual(after.materials, before.materials, clips[i].id + ' Original materials');
    }
    console.log('Original restored exactly across all four renderers');
  } finally { await page.close(); }
}
async function main() {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const server = await new Promise(resolve => { const s = createApp().listen(0, '127.0.0.1', () => resolve(s)); });
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  try {
    browser = await chromium.launch({ channel: useChrome ? 'chrome' : undefined });
    console.log('Graphics sweep', browser.version());
    const records = [];
    if (!process.argv.includes('--restoration-only')) {
      for (const look of ['studio', 'schematic']) for (const [w, h] of [[1440, 900], [390, 844]]) {
        records.push(...await sweep(browser, base, look, w, h));
      }
    }
    await restoration(browser, base);
    if (shots) fs.writeFileSync(path.join(shots, 'graphics-results.json'), JSON.stringify(records, null, 2));
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
