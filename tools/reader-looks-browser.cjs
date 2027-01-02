'use strict';
// npm run verify:themes [-- --chrome --offline --settled]. Set JOURNEY_SCREENSHOTS to keep captures.
// --settled leaves out the checks that must catch a frame while it moves. CI passes it: its software
// renderer can take so long over one frame that a one-second move is over before the next.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { createApp } = require('../server');
const { failsGate } = require('./console-gate.cjs');
const file = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const shots = process.env.JOURNEY_SCREENSHOTS;
const useChrome = process.argv.includes('--chrome');
const offline = process.argv.includes('--offline');
const settled = process.argv.includes('--settled');
const stats = page => page.evaluate(() => window.__oneToken.stageStats);
const frame = async page => (await stats(page)).frame;

async function testPage(browser, options) {
  if (!offline) return browser.newPage(options);
  const page = await browser.newPage({ ...options, offline: true, serviceWorkers: 'block' });
  await page.route(/^https?:/, r => r.abort());
  return page;
}

async function shot(page, label) {
  const { width } = page.viewportSize();
  const issues = await page.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page overflow');
    const pathName = document.getElementById('barPath');
    if (pathName.clientWidth && pathName.scrollWidth > pathName.clientWidth + 1) bad.push('clipped path name');
    const rects = [];
    for (const el of document.querySelectorAll('#bar button, .hero-rail button, .model-tools :is(button,input,select), .caption, #figChapter, #figTitle, #begin')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      if (r.right > innerWidth + 1 || r.left < -1) bad.push('outside screen ' + el.id);
      for (const other of rects) {
        if (other.right > r.left + 1 && other.left < r.right - 1 && other.bottom > r.top + 1 && other.top < r.bottom - 1) {
          bad.push('overlap ' + el.outerHTML.slice(0, 70));
        }
      }
      rects.push(r);
    }
    return bad;
  });
  assert.deepEqual(issues, [], label);
  if (['studio', 'schematic', 'studio-arc', 'schematic-arc', 'picker', 'story', 'quick', 'quick-studio', 'deep', 'deep-schematic'].includes(label)) {
    if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    const issues = await page.evaluate(async () => (await axe.run(document, {
      // Local styles are already applied. A second XHR for file: CSS fails the browser's origin check.
      ...(location.protocol === 'file:' ? { preload: false } : {}),
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
    })).violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])]));
    assert.deepEqual(issues, [], label + ' accessibility');
  }
  if (shots) await page.screenshot({ path: path.join(shots, [useChrome ? 'chrome' : 'chromium', width, label].join('-') + '.png') });
}
async function theme(page, value, save = false) {
  await page.click('#themeButton');
  await page.check('#themePanel input[value="' + value + '"]');
  if (save) await page.click('#saveTheme');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'themeButton');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme || 'original'), value);
}
async function ready(page, target, look) {
  await page.waitForFunction(([beat, theme]) => {
    const s = window.__oneToken?.stageStats;
    return s?.engine === 'restaged' && s.frame.beat === beat && s.frame.look === theme &&
      document.querySelector('.spine-stage-slot.is-live[data-explore] .spine-pool-canvas');
  }, [target, look]);
}
async function idle(page) {
  await page.waitForFunction(() => !window.__oneToken.rafActive && !window.__oneToken.stageStats.rafActive);
  await page.waitForTimeout(240);
  const s = await stats(page);
  await page.waitForTimeout(300);
  const t = await stats(page);
  assert.equal(s.frames, t.frames, 'idle stage kept drawing');
  assert.ok(!t.rafActive && !t.failed && t.revision === '160');
  assert.equal(await page.locator('.spine-pool-canvas').count(), 1);
}
async function attention(page, look) {
  const touch = page.viewportSize().width < 900;
  const slot = page.locator('#heroSlot');
  const box = await slot.boundingBox();
  const before = await frame(page);
  const sources = page.locator('.source-set .source:visible');
  assert.deepEqual(await sources.allTextContents(), ['The', 'cat']);
  const hit = (dx, y) => {
    const position = { x: box.width / 2 + box.height * dx, y: box.height * y };
    return touch ? slot.tap({ position }) : slot.click({ position });
  };
  // These are the visible crossing and the isolated left flank of the
  // shorter arc in the still shot. Neither point is on a label or a key.
  await hit(.082, .38);
  assert.equal(await page.locator('.source-set [aria-pressed=true]').count(), 0, 'ambiguous crossing');
  await hit(-.01, .44);
  await page.waitForFunction(() => window.__oneToken.stageStats.frame.connection?.source === 1);
  const selected = await frame(page);
  assert.equal(selected.traced, 'sat');
  assert.deepEqual(selected.camera, before.camera);
  assert.deepEqual(await slot.boundingBox(), box);
  assert.equal(selected.connection.query, 2);
  assert.equal(selected.connection.preset, 'sat');
  assert.equal((selected.connection.weight * 100).toFixed(2), '20.18');
  assert.equal(selected.arrival, null, 'reduced motion has no pulse');
  assert.equal(await page.locator('.caption').innerText(), '“sat” assigns 20.18% of its illustrative attention to “cat”.');
  await idle(page);
  await shot(page, look + '-arc');
  await hit(-.35, .12);
  await hit(.082, .38);
  assert.equal(await sources.nth(1).getAttribute('aria-pressed'), 'true');
  const clear = page.getByRole('button', { name: 'Clear connection' });
  if (touch) await clear.tap();
  else await clear.press('Enter');
  await page.waitForFunction(() => !window.__oneToken.stageStats.frame.connection);
  assert.deepEqual((await frame(page)).camera, before.camera);
  if (touch) {
    await sources.first().tap();
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.connection?.source === 0);
  }
  await sources.nth(1).press('Enter');
  await page.waitForFunction(() => window.__oneToken.stageStats.frame.connection?.source === 1);
  assert.deepEqual((await frame(page)).connection, selected.connection);
  assert.deepEqual((await frame(page)).camera, before.camera);
}
async function matrix(browser, base, width, height) {
  const page = await testPage(browser, { viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 900 });
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (failsGate(m)) errors.push(m.text()); });
  page.on('request', r => requests.push(r.url()));
  page.setDefaultTimeout(60000);
  try {
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await stats(page), null);
    await shot(page, 'original');
    await theme(page, 'studio', true);
    await page.reload();
    await ready(page, 'attend', 'studio');
    await idle(page);
    await shot(page, 'studio');
    const quick = await page.locator('[data-path="quick"]').boundingBox();
    assert.ok(quick.y + quick.height <= height, 'Quick should fit in the initial viewport');
    assert.ok(quick.y < (await page.locator('#journey').boundingBox()).y);
    assert.deepEqual(await page.locator('.word-set [data-source]').allTextContents(), ['The', 'cat']);
    assert.equal(await page.locator('.word-set [data-focus]').innerText(), 'sat');
    await page.click('#themeButton');
    await shot(page, 'picker');
    await page.keyboard.press('Escape');
    await attention(page, 'studio');
    await theme(page, 'schematic');
    await ready(page, 'attend', 'schematic');
    assert.equal((await frame(page)).connection.source, 1);
    await page.locator('.source-set .clear').press('Space');
    await page.waitForFunction(() => !window.__oneToken.stageStats.frame.connection);
    await attention(page, 'schematic');
    await theme(page, 'studio');
    await ready(page, 'attend', 'studio');
    // Hit the visible "cat" label in the reduced-motion composition, then
    // compare its result with activating the corresponding keyboard control.
    const box = await page.locator('#heroSlot').boundingBox();
    const target = { x: box.width * .47, y: box.height * .6 + 18 };
    if (width < 900) await page.tap('#heroSlot', { position: target });
    else await page.click('#heroSlot', { position: target });
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.traced === 'cat');
    assert.equal((await frame(page)).connection, null);
    assert.deepEqual(await page.locator('.source-set .source:visible').allTextContents(), ['The']);
    assert.deepEqual((await frame(page)).links, [0, 1]);
    assert.deepEqual(await page.locator('.word-set [data-source]').allTextContents(), ['The']);
    await page.locator('.word-set button').first().press('Enter');
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.traced === 'The');
    assert.equal(await page.locator('.word-set [data-source]').count(), 0);
    assert.equal(await page.locator('.source-set').isVisible(), false);
    assert.match(await page.locator('.caption').innerText(), /only read itself/);
    await shot(page, 'studio-self');
    await page.locator('.word-set button').nth(1).press('Enter');
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.traced === 'cat');
    assert.deepEqual((await frame(page)).links, [0, 1]);
    await page.locator('.source-set .source').first().press('Enter');
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.connection?.source === 0);
    await page.mouse.move(box.x + 60, box.y + 90);
    await page.mouse.down();
    await page.mouse.move(box.x + 125, box.y + 90, { steps: 3 });
    await page.mouse.up();
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.yaw > 10);
    assert.equal((await frame(page)).connection.source, 0);
    await page.selectOption('.views select', 'Engineer');
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.depth === 2);
    await page.getByText('Reset', { exact: true }).click();
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.yaw === 0);
    assert.equal((await frame(page)).connection, null);
    await page.click('[data-shot="route"]');
    await ready(page, 'route', 'studio');
    const first = page.locator('.word-set button').first();
    const n = Number((await first.innerText()).slice(1));
    await first.press('Enter');
    await page.waitForFunction(id => window.__oneToken.stageStats.frame.expert === id, n);
    assert.equal((await frame(page)).signal, null, 'landing inspections have no narrated signal');
    await shot(page, 'routing');
    await page.click('[data-shot="stack"]');
    await page.locator('#layerNumber').press('ArrowRight');
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.split);
    await shot(page, 'layers');
    await page.click('.split');
    await page.waitForFunction(() => !window.__oneToken.stageStats.frame.split);
    await page.click('[data-shot="predict"]');
    await ready(page, 'predict', 'studio');
    await shot(page, 'scores');
    await page.click('[data-shot="stream"]');
    await ready(page, 'stream', 'studio');
    await idle(page);
    const texture = (await frame(page)).texture;
    const expected = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.setAttribute('content', 'drawable');
      return c.content === 'drawable' && c.requestPaint && c.getContext('2d').drawElementImage ? 'html' : 'canvas2d';
    });
    assert.equal(texture, expected);
    await shot(page, 'reply');
    await page.click('[data-shot="attend"]');
    await theme(page, 'schematic');
    await ready(page, 'attend', 'schematic');
    await shot(page, 'schematic');
    await page.goto(base + '?theme=original&keep=1#quick');
    await page.waitForFunction(() => window.__ready && window.__oneToken.route === 'quick');
    assert.equal(await stats(page), null);
    requests.length = 0;
    await theme(page, 'studio');
    await shot(page, 'quick-studio');
    await theme(page, 'schematic');
    assert.ok(!requests.some(s => /three-r160|restaged.js|scene-studio/.test(s)));
    await shot(page, 'quick');
    await page.goto(base + '?at=15#story');
    await page.waitForFunction(() => window.__ready && window.__oneToken.stopIndex === 15);
    await page.evaluate(() => window.__oneToken.setPaused(true));
    if (width < 900) {
      assert.equal(await page.isVisible('#lessonTools'), false);
      await page.tap('#mobFlip');
    }
    await ready(page, 'attend', 'studio');
    assert.equal((await frame(page)).word, 'sat');
    await idle(page);
    await shot(page, 'story');
    if (width < 900) {
      await page.tap('#mobFlip');
      assert.equal(await page.isVisible('#lessonTools'), false);
    }
    await page.goto(base + '?theme=schematic&at=25#deep');
    await page.waitForFunction(() => window.__ready && window.__oneToken.stopIndex === 25);
    await ready(page, 'attend', 'schematic');
    assert.equal((await frame(page)).word, 'Paris');
    assert.equal((await frame(page)).phase, .48, 'reduced motion keeps the still frame');
    assert.ok(!(await stats(page)).moving);
    assert.equal(await page.evaluate(() => window.__oneToken.stopCount), 48);
    if (await page.isVisible('#begin')) await page.click('#begin');
    await page.waitForFunction(() => window.__oneToken.playbackTime > .1);
    const openedDrawer = !(await page.isVisible('#mute')) && (await page.isVisible('.ot-dock-more'));
    if (openedDrawer) await page.click('.ot-dock-more');
    await page.click('#mute');
    if (openedDrawer) await page.click('.ot-dock-more');
    const time = await page.evaluate(() => window.__oneToken.playbackTime);
    await theme(page, 'studio');
    await ready(page, 'attend', 'studio');
    await page.waitForFunction(t => window.__oneToken.playbackTime > t, time);
    await page.click('#pauseBtn');
    await page.evaluate(() => {
      const active = document.querySelector('.stop.is-here');
      window.originalStop = active;
      active.querySelector('details').open = true;
    });
    await idle(page);
    const snapshot = () => page.evaluate(() => {
      const t = window.__oneToken;
      return [location.href, t.route, t.stopIndex, t.paused, t.muted, t.playbackTime,
        !!window.originalStop.querySelector('details[open]'), window.originalStop === document.querySelector('.stop.is-here'), scrollY];
    });
    const before = await snapshot();
    assert.deepEqual(before.slice(1, 5), ['deep', 25, true, true]);
    await shot(page, 'deep');
    for (const choice of ['schematic', 'original', 'studio', 'schematic']) {
      await theme(page, choice);
      if (choice === 'original') await page.waitForFunction(() => window.__oneToken.stageStats.engine === 'studio');
      else await ready(page, 'attend', choice);
      assert.deepEqual(await snapshot(), before, 'a theme change moved the lesson');
    }
    await idle(page);
    await shot(page, 'deep-schematic');
    await page.evaluate(() => window.__oneToken.go(27));
    await ready(page, 'route', 'schematic');
    assert.equal((await frame(page)).signal, null, 'reduced motion keeps the routing wall still');
    assert.equal(await page.locator('#lessonTools .word-set [data-focus]').count(), 0);
    await shot(page, 'deep-routing');
    await page.evaluate(() => window.__oneToken.go(39));
    await ready(page, 'stream', 'schematic');
    await idle(page);
    assert.match((await frame(page)).reply, /Paris/);
    await shot(page, 'deep-reply');
    await page.evaluate(() => { location.hash = 'quick'; });
    await page.waitForFunction(() => window.__oneToken.route === 'quick');
    assert.equal(await page.locator('.reply-source').count(), 0);
    await page.evaluate(() => { location.hash = ''; });
    await ready(page, 'attend', 'schematic');
    await page.click('#themeButton');
    await page.click('#clearTheme');
    await page.goto(base + '?theme=bogus');
    assert.equal(await stats(page), null);
    assert.equal(await page.isVisible('#modelHero'), false);
    assert.deepEqual(errors, []);
    console.log(browser.version(), width + 'x' + height, 'passed ·', texture, '· preferences, controls, live playback, paused continuity, routes, layout and idle');
  } finally {
    if (errors.length) console.error(errors);
    await page.close();
  }
}

async function animated(browser, base) {
  const page = await testPage(browser, { viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (failsGate(m)) errors.push(m.text()); });
  try {
    await page.goto(base + '?theme=studio');
    await ready(page, 'attend', 'studio');
    await page.locator('.word-set button').nth(2).click();
    await page.waitForFunction(() => {
      const s = window.__oneToken.stageStats;
      return s.moving && s.frame.phase > .22 && s.frame.phase < .85;
    }, null, { timeout: 5000 });
    await shot(page, 'moving-word');
    await idle(page);
    assert.equal((await frame(page)).phase, 1);
    const settled = await frame(page);
    await page.getByRole('button', { name: 'Choose source cat at position 2' }).press('Enter');
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.arrival > 0);
    await idle(page);
    const selected = await frame(page);
    assert.equal(selected.arrival, null, 'one landing pulse settles without another animation loop');
    assert.equal(selected.connection.source, 1);
    assert.deepEqual(selected.camera, settled.camera);
    await page.goto(base + '?theme=studio&at=25#deep');
    await ready(page, 'attend', 'studio');
    if (await page.isVisible('#begin')) await page.click('#begin');
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.phase > .02);
    await page.click('#pauseBtn');
    await idle(page);
    const { phase: position, camera } = await frame(page);
    assert.ok(position > 0 && position < 1);
    assert.ok(camera.distance < 19.4, 'the narrated lesson should already be moving in');
    await theme(page, 'schematic');
    await ready(page, 'attend', 'schematic');
    assert.equal((await frame(page)).phase, position);
    assert.deepEqual((await frame(page)).camera, camera, 'changing the look preserved the paused composition');
    await page.selectOption('.views select', 'Engineer');
    await page.waitForFunction(start => {
      const s = window.__oneToken.stageStats;
      return s.moving && s.frame.camera.distance < start && s.frame.camera.distance > 6;
    }, camera.distance, { timeout: 5000 });
    await idle(page);
    const close = await frame(page);
    assert.equal(close.phase, position);
    assert.ok(close.camera.distance < camera.distance);
    await page.getByText('Reset', { exact: true }).click();
    await idle(page);
    assert.deepEqual((await frame(page)).camera, camera);
    await page.click('#pauseBtn');
    await page.waitForFunction(before => window.__oneToken.stageStats.frame.phase > before, position);
    await page.waitForFunction(before => window.__oneToken.stageStats.frame.camera.distance < before, camera.distance);
    assert.deepEqual(errors, []);
    console.log('Animated text, camera tracking, depth change, reset, pause, theme change and resume passed');
  } finally { await page.close(); }
}

// Exercise production audio time, including seeking when the RAF loop is asleep.
// Keep the reader's actual Audio instance and public controls in charge of playback.
async function directed(browser, base) {
  const page = await testPage(browser, { viewport: { width: 390, height: 844 }, hasTouch: true });
  const clips = require('../shared/narration/manifests/deep.js').clips;
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (failsGate(m)) errors.push(m.text()); });
  await page.addInitScript(() => {
    window.Audio = new Proxy(window.Audio, {
      construct(Audio, args) { return window.lessonAudio = new Audio(...args); }
    });
  });
  async function seek(index, progress) {
    const { id, dur } = clips[index];
    await page.evaluate(i => {
      if (window.__oneToken.stopIndex !== i) window.__oneToken.go(i);
    }, index);
    await page.waitForFunction(() => window.lessonAudio.readyState >= 1);
    await page.evaluate(t => { window.lessonAudio.currentTime = t; }, progress * dur);
    await page.waitForFunction(([id, t]) => {
      const f = window.__oneToken.stageStats?.frame;
      return f?.clip === id && Math.abs(f.localT - t) < .002;
    }, [id, progress]);
    const s = await stats(page);
    assert.ok(!s.failed && s.frame.camera.distance > 0, id);
    return s.frame.camera;
  }
  try {
    await page.goto(base + '?theme=studio&at=23#deep');
    if (await page.isVisible('#begin')) await page.click('#begin');
    await page.waitForFunction(() => window.__oneToken.playbackTime > 0);
    await page.evaluate(() => window.__oneToken.setPaused(true));
    const paused = await seek(25, .5);
    await page.getByRole('button', { name: 'Choose source Eiffel at position 2' }).tap();
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.connection?.source === 1);
    await idle(page);
    const pair = await frame(page);
    assert.deepEqual(pair.camera, paused);
    assert.equal(pair.traced, 'Paris');
    assert.equal(pair.connection.query, 5);
    assert.equal((100 * pair.connection.weight).toFixed(2), '13.53');
    await shot(page, 'deep-connection');
    for (const t of [.76, .2]) {
      await seek(25, t);
      assert.deepEqual(await seek(25, .5), paused);
      const replay = await frame(page);
      assert.deepEqual(replay.connection, pair.connection);
      assert.equal(replay.arrival, pair.arrival, 'the pulse follows the paused clip clock');
    }
    await page.setViewportSize({ width: 420, height: 844 });
    await idle(page);
    assert.deepEqual((await frame(page)).connection, pair.connection);
    await page.setViewportSize({ width: 390, height: 844 });
    await idle(page);
    assert.deepEqual((await frame(page)).camera, paused);
    for (const i of [23, 24, 25, 26, 27, 28, 29, 30, 33, 39]) {
      const first = await seek(i, .18);
      if (i === 25) assert.equal((await frame(page)).connection, null, 'leaving the beat clears the previous pair');
      const second = await seek(i, .71);
      assert.notDeepEqual(first, second, clips[i].id);
      const replay = await seek(i, .18);
      assert.deepEqual(replay, first, 'paused replay of ' + clips[i].id);
    }
    // Halfway along the route is action phase .52, within the second phrase
    // of 5e. The narration clock is not a direct percentage of path length.
    const router = clips.findIndex(c => c.id === '5e');
    const { dur, cues } = clips[router];
    const midpoint = (cues[1].t + (cues[2].t - cues[1].t) * (.52 - .28) / (.7 - .28)) / dur;
    await seek(router, midpoint);
    await idle(page);
    const ride = await frame(page);
    assert.equal(ride.expert, null, 'following an example is distinct from inspecting a cell');
    assert.equal(ride.signal.expert, 73);
    assert.ok(Math.abs(ride.signal.progress - .5) < .002);
    assert.match(await page.locator('#lessonTools .caption').innerText(), /Follow #73/);
    await shot(page, 'routing-midpoint-studio');
    for (const from of [.8, .13]) {
      await seek(router, from);
      assert.equal((await frame(page)).signal.progress, from > midpoint ? 1 : 0);
      assert.deepEqual(await seek(router, midpoint), ride.camera);
      assert.deepEqual((await frame(page)).signal, ride.signal);
    }
    await theme(page, 'schematic');
    await ready(page, 'route', 'schematic');
    await idle(page);
    assert.deepEqual((await frame(page)).signal, ride.signal);
    await shot(page, 'routing-midpoint-schematic');
    const other = page.getByRole('button', { name: 'Inspect expert 125', exact: true });
    await other.tap();
    await idle(page);
    const rerouted = await frame(page);
    assert.equal(rerouted.expert, 125);
    assert.equal(rerouted.signal.expert, 125);
    assert.equal(rerouted.signal.progress, ride.signal.progress);
    assert.notDeepEqual(rerouted.signal.position, ride.signal.position);
    await other.tap();
    await idle(page);
    assert.deepEqual((await frame(page)).signal, ride.signal);
    assert.deepEqual((await frame(page)).camera, ride.camera);
    await theme(page, 'studio');
    await ready(page, 'route', 'studio');
    const start = await seek(26, .46);
    await shot(page, 'compression');
    await page.selectOption('.views select', 'Engineer');
    if (!settled) await page.waitForFunction(d => {
      const s = window.__oneToken.stageStats;
      return s.moving && s.frame.camera.distance < d * .98;
    }, start.distance);
    await page.selectOption('.views select', 'Glance');
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.depth === 0);
    await idle(page);
    assert.ok((await frame(page)).camera.distance > start.distance);
    await page.locator('#lessonTools .views').getByText('Reset').click();
    await idle(page);
    assert.deepEqual((await frame(page)).camera, start);
    await theme(page, 'schematic');
    await idle(page);
    assert.deepEqual((await frame(page)).camera, start);
    await page.evaluate(() => window.__oneToken.setPaused(false));
    await page.waitForFunction(() => window.__oneToken.stageStats.frame.localT > .49);
    await page.evaluate(() => window.__oneToken.setPaused(true));
    await idle(page);
    assert.deepEqual(errors, []);
    console.log('Passed mobile camera replay, seeking, interrupted depth, paused switch and resume');
  } finally { await page.close(); }
}

async function fallbacks(browser, base) {
  for (const mode of ['offline', 'storage', 'asset', 'webgl', 'paint', 'restore']) {
    const page = await testPage(browser, { reducedMotion: 'reduce' });
    const errors = [];
    page.setDefaultTimeout(60000);
    page.on('pageerror', e => errors.push(e.message));
    try {
      if (mode === 'offline') await page.context().setOffline(true);
      if (mode === 'storage') await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw Error('blocked'); } }));
      if (mode === 'asset') await page.route('**/engine/restaged.js', r => r.abort());
      if (mode === 'webgl') await page.addInitScript(() => {
        const orig = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type.startsWith('webgl') ? null : orig.call(this, type, ...args);
        };
      });
      if (mode === 'paint') await page.addInitScript(() => {
        CanvasRenderingContext2D.prototype.drawElementImage = () => { throw Error('paint unavailable'); };
      });
      const missing = mode === 'asset' || mode === 'webgl';
      await page.goto((mode === 'offline' ? file : base) + '?theme=studio' + (missing ? '&at=25#deep' : ''));
      if (missing) {
        await page.waitForFunction(() => window.__ready && window.__oneToken.stopCount === 48);
        await page.waitForSelector(mode === 'webgl' ? '.stage.no-3d' : '#slot3d.is-live');
        assert.equal(await page.isVisible('#lessonTools'), false);
        assert.equal(await page.isVisible('.stop.is-here'), true);
      } else {
        await ready(page, 'attend', 'studio');
        if (mode === 'storage') {
          await theme(page, 'schematic');
          assert.equal(await page.isDisabled('#saveTheme'), true);
        }
        if (mode === 'restore') {
          const available = await page.evaluate(() => {
            const c = document.querySelector('.spine-pool-canvas');
            const ext = c.getContext('webgl2')?.getExtension('WEBGL_lose_context');
            if (!ext) return false;
            ext.loseContext();
            setTimeout(() => ext.restoreContext(), 200);
            return true;
          });
          if (available) {
            await page.waitForFunction(() => window.__oneToken.stageStats.lost);
            await ready(page, 'attend', 'studio');
            assert.ok(!(await stats(page)).lost);
          } else console.log('WebGL context loss extension unavailable');
        }
        await page.click('[data-shot=stream]');
        await ready(page, 'stream', mode === 'storage' ? 'schematic' : 'studio');
        await idle(page);
        if (mode === 'paint') assert.equal((await frame(page)).texture, 'canvas2d');
      }
      assert.deepEqual(errors, []);
      console.log(mode, 'passed');
    } finally { await page.close(); }
  }
}

async function main() {
  const server = !offline && await new Promise(resolve => {
    const s = createApp().listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = offline ? file : 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  try {
    browser = await chromium.launch({
      channel: useChrome ? 'chrome' : undefined,
      args: offline ? ['--disable-background-networking', '--disable-component-update', '--disable-domain-reliability',
        '--disable-sync', '--host-resolver-rules=MAP * ~NOTFOUND'] : []
    });
    console.log('Testing', browser.version(), offline ? 'offline' : 'localhost');
    for (const [w, h] of [[390, 844], [1440, 900]]) await matrix(browser, base, w, h);
    if (!settled) await animated(browser, base);
    await directed(browser, base);
    await fallbacks(browser, base);
  } finally {
    await browser?.close();
    if (server) await new Promise(resolve => server.close(resolve));
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
