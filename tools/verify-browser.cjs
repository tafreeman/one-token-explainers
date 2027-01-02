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
  verifySceneLibrary,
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

// The Observatory's orbit and zoom must stay proportionate: a normal wheel notch feels as before, a line-mode wheel (Firefox)
// matches it, sub-pixel jitter is ignored, an inertial flick cannot run the zoom away, and one jumpy pointer event cannot
// spin the view. Pose comes from the public window.obs.getPose(), so this reads the camera the page really drew with.
async function verifyObservatoryControls(browser, base) {
  const ZOOM_OUT_NOTCH = [1.10, 1.17];          // 0.95 ** -2.5 = 1.137 for a 100 px notch
  const FLICK_FLOOR = 0.95 ** 15;               // the queue holds at most 15 steps
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion });
    try {
      const errors = [];
      page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
      page.on('pageerror', (err) => errors.push(err.message));
      await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
      await page.goto(base + 'shared/obs-core.html', { waitUntil: 'load' });
      await page.waitForFunction(() => window.__ready && window.obs && window.obs.getPose, null, { timeout: 60000 });
      const pose = () => page.evaluate(() => {
        const p = window.obs.getPose();
        const d = [0, 1, 2].map((i) => p.pos[i] - p.target[i]);
        return { r: Math.hypot(d[0], d[1], d[2]), theta: Math.atan2(d[0], d[2]), moving: p.moving };
      });
      // Software rendering can take several hundred ms per frame, so wait until three reads in a row agree.
      const settle = async () => {
        await page.waitForTimeout(600);
        let prev = await pose();
        let calm = 0;
        for (let i = 0; i < 80 && calm < 3; i += 1) {
          await page.waitForTimeout(250);
          const cur = await pose();
          calm = !cur.moving && Math.abs(cur.r - prev.r) + Math.abs(cur.theta - prev.theta) < 1e-4 ? calm + 1 : 0; // a stalled frame is not a settled camera
          prev = cur;
        }
        return prev;
      };
      const burst = (deltaY, deltaMode, n) => page.evaluate(({ deltaY, deltaMode, n }) => {
        const c = document.getElementById('threeCanvas');
        for (let i = 0; i < n; i += 1) c.dispatchEvent(new WheelEvent('wheel', { deltaY, deltaMode, bubbles: true, cancelable: true, clientX: 720, clientY: 450 }));
      }, { deltaY, deltaMode, n });
      const tag = `Observatory controls (${reducedMotion})`;

      await page.mouse.move(720, 450);
      await page.mouse.wheel(0, 1); // a first input hands the camera over from any opening flight
      let base0 = await settle();
      assert.ok(base0.r > 9 && base0.r < 100, `${tag}: opening distance ${base0.r.toFixed(1)} leaves room to zoom both ways`);

      await page.mouse.wheel(0, 100);
      let now = await settle();
      assert.ok(now.r / base0.r > ZOOM_OUT_NOTCH[0] && now.r / base0.r < ZOOM_OUT_NOTCH[1], `${tag}: one 100 px notch zooms out by ${(now.r / base0.r).toFixed(3)}`);

      let before = now;
      await burst(3, 1, 1); // Firefox reports 3 lines for a notch
      now = await settle();
      assert.ok(now.r / before.r > ZOOM_OUT_NOTCH[0] && now.r / before.r < ZOOM_OUT_NOTCH[1], `${tag}: a 3-line notch matches a pixel notch (${(now.r / before.r).toFixed(3)})`);

      before = now;
      await burst(0.2, 0, 100);
      now = await settle();
      assert.ok(Math.abs(now.r / before.r - 1) < 0.002, `${tag}: sub-pixel wheel jitter does not zoom (${(now.r / before.r).toFixed(4)})`);

      before = now;
      await burst(-240, 0, 40); // an inertial flick delivered inside one frame
      now = await settle();
      const floor = Math.max(4.0, before.r * FLICK_FLOOR);
      assert.ok(now.r >= floor * 0.98, `${tag}: a 40-event flick stops at ${now.r.toFixed(2)}, not below ${floor.toFixed(2)}`);
      assert.ok(now.r < before.r * 0.9, `${tag}: the flick still zooms in (${(now.r / before.r).toFixed(3)})`);

      before = now;
      await page.mouse.move(720, 450);
      await page.mouse.down();
      await page.mouse.move(820, 450, { steps: 10 });
      await page.mouse.up();
      now = await settle();
      const turn = Math.abs(Math.atan2(Math.sin(now.theta - before.theta), Math.cos(now.theta - before.theta)));
      assert.ok(turn > 0.5 && turn < 0.75, `${tag}: a 100 px drag turns the view ${turn.toFixed(2)} rad`);

      before = now;
      const startX = await page.evaluate(() => [100, 200, 300, 400].find((x) => document.elementFromPoint(x, 450)?.id === 'threeCanvas'));
      assert.ok(startX, `${tag}: the canvas is reachable at the left of the viewport`);
      await page.mouse.move(startX, 450);
      await page.mouse.down();
      await page.mouse.move(startX + 1000, 450, { steps: 1 }); // one jumpy 1000 px event
      await page.mouse.up();
      now = await settle();
      const jump = Math.abs(Math.atan2(Math.sin(now.theta - before.theta), Math.cos(now.theta - before.theta)));
      assert.ok(jump > 0.9 && jump < 1.1, `${tag}: a 1000 px single-event jump turns the view ${jump.toFixed(2)} rad, capped`);
      assert.deepEqual(errors, [], `${tag} errors: ${errors.join('; ')}`);
    } finally {
      await page.close();
    }
  }
  console.log('Observatory orbit and zoom stayed proportionate (normal and reduced motion)');
}

// Deep's Technical reading: the switch is off and remembered per browser, the extra paragraph shows only when it is on,
// and a stop with it runs its plain clip and then the technical cues before the next stop (no audio: the silent reader).
async function verifyTechnicalSwitch(browser, base) {
  const deep = require('../shared/narration/scripts/deep.json');
  const tech = require('../shared/narration/tech-deep.js');
  const at = deep.clips.findIndex((c) => c.id === '1b');
  const clip = deep.clips[at];
  const plain = clip.dur;
  const extra = tech.clips['1b'].dur;
  assert.ok(at >= 0 && extra > 0, 'clip 1b carries a technical reading');
  const open = async (ctx, query) => {
    const page = await ctx.newPage();
    const errors = [];
    // The aborted audio logs one failed load per clip; that is the point of the route, anything else still fails.
    page.on('console', (msg) => { if (failsGate(msg) && !/Failed to load resource: net::ERR_FAILED/.test(msg.text())) errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    await page.route('**/shared/narration/audio/**', (r) => r.abort()); // no audio: the silent reader sets the pace
    await page.goto(base + query, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__oneToken && window.__oneToken.route === 'deep', null, { timeout: 60000 });
    return { page, errors };
  };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    // Off by default; the switch is there on Deep and the technical paragraph is not shown.
    let { page, errors } = await open(ctx, `?rm=1&at=${at}#deep`);
    assert.equal(await page.locator('#techBtn').isVisible(), true, 'Technical switch shows on Deep');
    assert.equal(await page.locator('#techBtn').getAttribute('aria-pressed'), 'false', 'Technical is off by default');
    assert.equal(await page.locator('.stop.is-here p.spoken.tech').isVisible(), false, 'technical paragraph hidden while off');
    // On: the paragraph shows with the step's own prose, and the choice is remembered after a reload.
    await page.locator('#techBtn').click();
    assert.equal(await page.locator('#techBtn').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.stop.is-here p.spoken.tech').isVisible(), true, 'technical paragraph shows while on');
    assert.match(await page.locator('.stop.is-here p.spoken.tech').innerText(), /MinHash signatures/);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__oneToken && window.__oneToken.route === 'deep', null, { timeout: 60000 });
    assert.equal(await page.locator('#techBtn').getAttribute('aria-pressed'), 'true', 'Technical stays on after a reload');
    assert.deepEqual(errors, [], `Technical errors: ${errors.join('; ')}`);
    await page.close();

    // Timing, on a fake clock: with it on, the stop outlasts its plain clip by the technical duration; off, it does not.
    for (const on of [true, false]) {
      const timed = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      try {
        await timed.addInitScript((v) => { try { localStorage.setItem('ot-tech', v); } catch { /* storage off: the reader keeps its default */ } }, on ? '1' : '0');
        const run = await open(timed, `?rm=1&at=${at}#deep`);
        await run.page.clock.install();
        await run.page.evaluate(() => window.__oneToken.setPaused(false));
        await run.page.clock.runFor((plain + 2) * 1000);
        const here = await run.page.evaluate(() => window.__oneToken.stopIndex);
        assert.equal(here, on ? at : at + 1, on ? 'with Technical on the stop is still reading after its plain clip' : 'with Technical off the next stop follows the plain clip');
        if (on) {
          assert.equal(await run.page.locator('.stop.is-here p.spoken.tech .cue.is-now').count(), 1, 'a technical cue is the current one');
          await run.page.clock.runFor((extra + 1) * 1000);
          assert.equal(await run.page.evaluate(() => window.__oneToken.stopIndex), at + 1, 'the next stop follows the technical cues');
        }
        assert.deepEqual(run.errors, [], `Technical timing errors: ${run.errors.join('; ')}`);
        await run.page.close();
      } finally {
        await timed.close();
      }
    }
    console.log('Deep Technical switch passed');
  } finally {
    await ctx.close();
  }
}

// A narrated clip can cover several lesson steps; in the Original theme its figure plays each one as the audio reaches it.
async function verifyDeepStepsPlay(browser, base) {
  const { clips } = require('../shared/narration/manifests/deep.js');
  const RATE = 4;
  // Stage 7 is left out: the Studio engine draws those clips and has no lesson steps.
  const several = clips.map((clip, at) => ({ clip, at })).filter(({ clip }) => clip.stage !== 7 && clip.stepIds?.length > 1);
  assert.deepEqual(several.flatMap(({ clip }) => clip.stepIds.slice(1)),
    ['1.3', '2.2', '3.2', '4.4', '5.2', '6.3', '8.2', '9.2', '10.4', '11.2', '11.3']);
  const open = async (hash, options = {}) => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 760 }, ...options });
    const errors = [];
    page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    await page.addInitScript((rate) => {
      window.Audio = new Proxy(window.Audio, {
        construct(Audio, args) {
          window.lessonAudio = new Audio(...args);
          window.lessonAudio.defaultPlaybackRate = window.lessonAudio.playbackRate = rate;
          return window.lessonAudio;
        }
      });
      // Every step the Diagram draws, with the first and last pose it drew there.
      window.drawn = [];
      let diagram;
      Object.defineProperty(window, 'ReaderDiagram', {
        get: () => diagram,
        set(real) {
          diagram = { create(...args) {
            const api = real.create(...args);
            return { ...api, update(state, ...rest) {
              const last = window.drawn.at(-1);
              const at = window.__oneToken?.stopIndex;
              if (last?.step === state.stepId && last.at === at) last.to = state.diagramPose;
              else window.drawn.push({ at, step: state.stepId, from: state.diagramPose, to: state.diagramPose });
              return api.update(state, ...rest);
            } };
          } };
        }
      });
    }, RATE);
    await page.goto(base + hash, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__oneToken.route === 'deep' && window.drawn.length, null, { timeout: 60000 });
    return { page, errors };
  };
  const cue = async (page, at, time) => {
    await page.evaluate((i) => { window.__oneToken.setPaused(true); if (window.__oneToken.stopIndex !== i) window.__oneToken.go(i); window.__oneToken.setPaused(true); }, at);
    await page.waitForFunction(() => window.lessonAudio.readyState >= 1);
    await page.evaluate((t) => { window.lessonAudio.currentTime = t; }, time);
  };
  const drew = (page, step) => page.waitForFunction((id) => window.drawn.at(-1).step === id, step);
  const idle = (page) => page.waitForFunction(() => !window.__oneToken.rafActive && !window.__oneToken.stageStats.rafActive);

  const { page, errors } = await open('?theme=original#deep');
  try {
    for (const { clip, at } of several) {
      await cue(page, at, 0);
      await drew(page, clip.stepIds[0]);
      await page.evaluate(() => { window.drawn.length = 0; window.__oneToken.setPaused(false); });
      await page.waitForFunction((i) => window.__oneToken.stopIndex > i, at, { timeout: 60000 });
      const played = (await page.evaluate(() => window.drawn)).filter((d) => d.at === at);
      assert.deepEqual(played.map((d) => d.step), clip.stepIds, `${clip.id} plays its steps in order`);
      for (const { step, from, to } of played) assert.ok(to - from > 0.05, `${clip.id} moves through ${step} (${from} to ${to})`);
    }
    // Paused, a seek redraws one frame of the step the narration is on, and the stage goes quiet again.
    const { clip, at } = several.at(-1);
    await cue(page, at, clip.dur * 0.95);
    await drew(page, clip.stepIds.at(-1));
    await idle(page);
    await cue(page, at, 0.5);
    await drew(page, clip.stepIds[0]);
    await idle(page);
    const labCode = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((name) => /real-traces|bpe-merges|micro-labs/.test(name)));
    assert.deepEqual(labCode, [], 'the journey never loads the lab code');
    assert.deepEqual(errors, [], `Deep steps errors: ${errors.join('; ')}`);
  } finally {
    await page.close();
  }

  // A link to a step opens the clip that narrates it; with reduced motion the still frame changes with the step.
  const still = await open('?theme=original#step-11.3', { reducedMotion: 'reduce' });
  try {
    const { clip, at } = several.at(-1);
    assert.equal(await still.page.evaluate(() => window.__oneToken.stopIndex), at, '#step-11.3 opens the clip that covers it');
    await cue(still.page, at, 0);
    await drew(still.page, clip.stepIds[0]);
    await still.page.evaluate(() => { window.drawn.length = 0; window.__oneToken.setPaused(false); });
    await still.page.waitForFunction((i) => window.__oneToken.stopIndex > i, at, { timeout: 60000 });
    const played = (await still.page.evaluate(() => window.drawn)).filter((d) => d.at === at);
    assert.deepEqual(played.map((d) => d.step), clip.stepIds, 'reduced motion shows each step');
    assert.deepEqual(still.errors, [], `Deep steps, reduced motion errors: ${still.errors.join('; ')}`);
  } finally {
    await still.page.close();
  }
  console.log('Deep figures played every step their clip narrates');
}

// Audio Studio with no TTS key: generating spends a key, so every action stays disabled, including after a filter or search re-renders the clips.
async function verifyAudioStudioWithoutKey(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const errors = [];
    page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('**/api/tts/plan', async (route) => {
      const res = await route.fetch();
      const plan = await res.json();
      await route.fulfill({ response: res, json: { ...plan, configured: false, providers: { gemini: false, elevenlabs: false } } });
    });
    await page.goto(base + 'audio-studio/', { waitUntil: 'load' });
    await page.waitForSelector('#clip-list [data-clip-audition]', { timeout: 30000 });
    const enabledActions = () => page.evaluate(() => [...document.querySelectorAll('#batch-btn, [data-audition-voice], [data-clip-audition], [data-clip-commit]')].filter((b) => !b.disabled).length);
    const total = await page.locator('#batch-btn, [data-audition-voice], [data-clip-audition], [data-clip-commit]').count();
    assert.ok(total > 0, 'the studio shows generate and audition actions');
    assert.equal(await enabledActions(), 0, 'with no key every action is disabled on load');
    await page.fill('#clip-search', 'the');
    await page.waitForSelector('#clip-list [data-clip-audition]');
    assert.equal(await enabledActions(), 0, 'still disabled after a search re-renders the clips');
    await page.fill('#clip-search', '');
    await page.locator('#track-tabs .tab-btn').nth(2).click();
    await page.waitForSelector('#clip-list [data-clip-audition]');
    assert.equal(await enabledActions(), 0, 'still disabled after a track tab re-renders the clips');
    assert.equal(await page.locator('#clip-list [data-clip-audition]').first().getAttribute('aria-describedby'), 'tts-key-reason', 're-rendered buttons say why');
    assert.deepEqual(errors, [], `Audio Studio errors: ${errors.join('; ')}`);
    console.log('Audio Studio keeps generation disabled without a key');
  } finally {
    await page.close();
  }
}

async function verifyEverydayTour(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const errors = [];
    const requests = [];
    page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('request', (req) => requests.push(req.url()));
    await page.goto(base + 'everyday/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('.ot-nav') && window.__everyday);
    assert.ok(await page.locator('.ot-nav-back', { hasText: 'Appendix' }).count() === 1);
    assert.equal(await page.locator('#beat-pos').isVisible(), true);
    assert.ok(await page.locator('#puzzle span').count() > 0, 'Beat 1 workbench initialized');
    assert.ok((await page.locator('#practice-note').innerText()).length > 0, 'Beat 2 workbench initialized');
    assert.ok(await page.locator('#ribbon span').count() > 0, 'Beat 3 workbench initialized');
    assert.equal(await page.locator('#team-grid span').count(), 36, 'Beat 4 workbench initialized');
    assert.match(await page.locator('#answer').innerText(), /In Paris it/);
    const stageStats = await page.evaluate(() => window.__everyday.stage);
    assert.equal(stageStats.failed, false, 'Everyday 3D pool initialized cleanly');
    assert.equal(stageStats.engine, 'spatial', 'Everyday 3D pool uses spatial engine');
    assert.equal(requests.some((u) => /scene-diagram\.js/.test(u)), false, 'Everyday never requests unused scene-diagram.js');
    assert.deepEqual(errors, [], `Everyday errors: ${errors.join('; ')}`);
    console.log('Everyday plain-language pathway passed');
  } finally {
    await page.close();
  }

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    const mobileErrors = [];
    mobile.on('console', (msg) => { if (failsGate(msg)) mobileErrors.push(msg.text()); });
    mobile.on('pageerror', (err) => mobileErrors.push(err.message));
    await mobile.goto(base + 'everyday/index.html', { waitUntil: 'load' });
    await mobile.waitForFunction(() => document.querySelector('.ot-nav') && window.__everyday);

    // Beat jump from Start to Beat 1 (#pieces) lands below .ot-nav.
    await mobile.locator('#beat-next').click();
    const afterJump = await mobile.evaluate(() => {
      const nav = document.querySelector('.ot-nav').getBoundingClientRect();
      const pieces = document.getElementById('pieces').getBoundingClientRect();
      const stage = document.querySelector('#pieces .stage').getBoundingClientRect();
      return { navBottom: nav.bottom, piecesTop: pieces.top, stageTop: stage.top };
    });
    assert.ok(afterJump.piecesTop >= afterJump.navBottom - 1,
      `mobile #beat-next lands #pieces (${afterJump.piecesTop.toFixed(1)}) at or below .ot-nav (${afterJump.navBottom.toFixed(1)})`);
    assert.ok(afterJump.stageTop >= afterJump.navBottom - 1,
      `mobile #beat-next keeps #pieces .stage (${afterJump.stageTop.toFixed(1)}) below .ot-nav (${afterJump.navBottom.toFixed(1)})`);

    // Scrolling into Beat 2 pins the expanded .stage at or below .ot-nav.
    await mobile.evaluate(() => {
      const section = document.getElementById('practice');
      const y = section.getBoundingClientRect().top + window.scrollY + 180;
      window.scrollTo(0, y);
    });
    await mobile.waitForTimeout(100);
    const expanded = await mobile.evaluate(() => {
      const nav = document.querySelector('.ot-nav').getBoundingClientRect();
      const stage = document.querySelector('#practice .stage').getBoundingClientRect();
      return { navBottom: nav.bottom, stageTop: stage.top, stageHeight: stage.height };
    });
    assert.ok(expanded.stageTop >= expanded.navBottom - 1,
      `mobile sticky expanded .stage top (${expanded.stageTop.toFixed(1)}) clears .ot-nav bottom (${expanded.navBottom.toFixed(1)})`);

    // Collapsing the stage keeps .stage-toggle ("Show 3D") visible and hit-testable below .ot-nav while sticky.
    const toggle = mobile.locator('#practice .stage-toggle');
    await toggle.click();
    await mobile.evaluate(() => {
      const section = document.getElementById('practice');
      const y = section.getBoundingClientRect().top + window.scrollY + 220;
      window.scrollTo(0, y);
    });
    await mobile.waitForTimeout(100);
    const collapsed = await mobile.evaluate(() => {
      const nav = document.querySelector('.ot-nav').getBoundingClientRect();
      const stage = document.querySelector('#practice .stage').getBoundingClientRect();
      const btn = document.querySelector('#practice .stage-toggle');
      const rect = btn.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return {
        isCollapsed: document.body.classList.contains('stage-collapsed'),
        label: btn.textContent.trim(),
        navBottom: nav.bottom,
        stageTop: stage.top,
        btnTop: rect.top,
        hitSelf: Boolean(hit && (hit === btn || btn.contains(hit))),
        hitTag: hit ? hit.tagName + (hit.className ? '.' + String(hit.className).trim().replace(/\s+/g, '.') : '') : 'null',
      };
    });
    assert.equal(collapsed.isCollapsed, true, 'mobile Hide 3D collapses stage');
    assert.equal(collapsed.label, 'Show 3D', 'collapsed toggle reads Show 3D');
    assert.ok(collapsed.stageTop >= collapsed.navBottom - 1 && collapsed.stageTop <= collapsed.navBottom + 2,
      `mobile sticky collapsed .stage top (${collapsed.stageTop.toFixed(1)}) sits directly below .ot-nav bottom (${collapsed.navBottom.toFixed(1)})`);
    assert.equal(collapsed.hitSelf, true,
      `mobile Show 3D is hit-testable via elementFromPoint (got ${collapsed.hitTag})`);

    // Clicking Show 3D re-expands the stage cleanly.
    await toggle.click();
    assert.equal(await mobile.evaluate(() => document.body.classList.contains('stage-collapsed')), false, 'mobile Show 3D re-expands stage');
    assert.deepEqual(mobileErrors, [], `Everyday mobile errors: ${mobileErrors.join('; ')}`);
    console.log('Everyday mobile stage offset and beat jump check passed');
  } finally {
    await mobile.close();
  }
}

async function verifyDeepTextBefore3d(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const errors = [];
    page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    let release3d;
    const held3d = new Promise((resolve) => { release3d = resolve; });
    await page.route(/\/shared\/(?:vendor\/three-r160\.min\.js|spine-stage-pool\.js)$/, async (route) => {
      await held3d;
      await route.continue();
    });
    await page.goto(base + '#deep', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__oneToken && window.__oneToken.route === 'deep' && document.querySelectorAll('#text .stop').length > 0, null, { timeout: 30000 });
    const before = await page.evaluate(() => ({
      loading: document.getElementById('stage').classList.contains('is-loading-3d'),
      hasPool: Boolean(window.__oneToken.stageStats),
      stops: document.querySelectorAll('#text .stop').length,
    }));
    assert.equal(before.loading, true, 'Deep stage shows loading state while 3D scripts are throttled');
    assert.equal(before.hasPool, false, 'Deep text mounted before 3D pool initialized');
    assert.ok(before.stops > 10, 'Deep written stops mounted');
    release3d();
    await page.waitForFunction(() => window.__oneToken.stageStats && !document.getElementById('stage').classList.contains('is-loading-3d'), null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.__oneToken.stageStats.failed), false, 'Deep 3D hydrated cleanly');
    assert.deepEqual(errors, [], `Deep decoupled mount errors: ${errors.join('; ')}`);
    console.log('Deep text mounts before 3D finishes downloading and hydrates cleanly');
  } finally {
    await page.close();
  }
}

// The labs mark a chosen or changed value in the token's orange. The pulse is read in the task that starts it,
// so a slow runner cannot miss it; the chosen chip is waited for, however long its own pulse takes to settle.
// WCAG contrast between two computed `rgb(r, g, b)` colors.
function contrast({ color, background }) {
  const [text, fill] = [color, background].map((rgb) => {
    const [r, g, b] = rgb.match(/[\d.]+/g).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  });
  return (Math.max(text, fill) + 0.05) / (Math.min(text, fill) + 0.05);
}

// Every concept link opens the lab the registry names, and every lab draws something when it opens.
async function verifyLabsHub(browser, base) {
  const { CONCEPTS } = require('../shared/concept-registry.js');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const errors = [];
    page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(base + 'labs/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready);
    for (const [slug, { lab }] of Object.entries(CONCEPTS)) {
      await page.evaluate((hash) => {
        for (const open of document.querySelectorAll('.lab-item[open]')) open.open = false;
        location.hash = hash;
      }, 'concept=' + slug);
      await page.waitForSelector('.lab-item[open]');
      const opened = await page.evaluate(() => [...document.querySelectorAll('.lab-item[open]')].map((d) => d.id));
      assert.deepEqual(opened, ['lab-' + lab], `#concept=${slug} opens its lab`);
    }
    await page.evaluate(() => { for (const item of document.querySelectorAll('.lab-item')) item.open = true; });
    // Mounting runs on the toggle event, one task after a lab opens.
    await page.evaluate(() => new Promise((done) => setTimeout(done, 500)));
    const blank = await page.evaluate(() => [...document.querySelectorAll('.lab-item')].filter((d) => !d.querySelector('.lab-host').textContent.trim()).map((d) => d.id));
    assert.deepEqual(blank, [], 'no lab opens blank');
    const nestedDetails = await page.evaluate(() => [...document.querySelectorAll('.lab-item')].filter((d) => d.querySelector('.lab-host > details')).map((d) => d.id));
    assert.deepEqual(nestedDetails, [], 'no mounted lab wraps its root in a nested <details>');
    const subDisclosure = await page.evaluate(() => Boolean(document.querySelector('#lab-bpe .lab-host details.ml-trace > summary')));
    assert.equal(subDisclosure, true, 'sub-disclosures inside a lab body (e.g. Show merge order) stay intact');
    const defaultsKeepDetails = await page.evaluate(() => {
      const scratch = document.createElement('div');
      window.MicroLabs.dock(scratch, ['bpe'], {});
      const docked = scratch.firstElementChild;
      const lp = [
        window.LearningPanels.lossLab('sat'),
        window.LearningPanels.dedupeLab('sat'),
        window.LearningPanels.yarnLab(),
        window.LearningPanels.grpoLab(),
        window.LearningPanels.samplerLab('Paris'),
      ];
      const vd = window.JourneyMath.vectorDrawer();
      const all = [docked, ...lp, vd];
      return all.every((n) => n && n.tagName === 'DETAILS' && Boolean(n.querySelector(':scope > summary')));
    });
    assert.equal(defaultsKeepDetails, true, 'default mount calls without { inline: true } keep <details> + <summary>');
    assert.deepEqual(errors, [], `Labs errors: ${errors.join('; ')}`);
  } finally {
    await page.close();
  }
  console.log('Every concept link opens its lab, and every lab draws');
}

async function verifyLabFeedback(browser, base) {
  // One chip row per stylesheet rule: micro-labs.css, component-math.css, and the two in learning-panels.css.
  const chips = {
    mix: '.ml-tokens button',
    optimizer: '.component-math button',
    loss: '.learning-chip',
    handover: '.learning-handover .learning-chip',
  };
  for (const [mode, reducedMotion, still] of [['motion', 'no-preference', false], ['reduced motion', 'reduce', true], ['html.rm', 'no-preference', true]]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion });
    try {
      const errors = [];
      page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
      page.on('pageerror', (err) => errors.push(err.message));
      await page.goto(base + 'labs/index.html', { waitUntil: 'load' });
      await page.waitForFunction(() => window.__ready);
      const orange = await page.evaluate((rm) => {
        document.documentElement.classList.toggle('rm', rm);
        const probe = document.body.appendChild(document.createElement('i'));
        const read = (name) => { probe.style.backgroundColor = `var(${name})`; return getComputedStyle(probe).backgroundColor; };
        const colors = { changed: read('--ml-orange'), chosen: read('--ml-orange-hi') };
        probe.remove();
        return colors;
      }, mode === 'html.rm');
      assert.notEqual(orange.changed, orange.chosen, 'the two oranges are defined and differ');

      const background = (locator, color, what) => locator.evaluate((node, want) => new Promise((resolve) => {
        const until = performance.now() + 20000;
        const look = () => {
          const now = getComputedStyle(node).backgroundColor;
          if (now === want || performance.now() > until) resolve(now); else requestAnimationFrame(look);
        };
        look();
      }), color).then((seen) => assert.equal(seen, color, `${what} (${mode})`));

      for (const id of [...Object.keys(chips), 'kl']) {
        await page.evaluate((lab) => { document.getElementById('lab-' + lab).open = true; }, id);
        await page.waitForSelector(`#lab-${id} .lab-host svg`);
      }
      for (const [id, selector] of Object.entries(chips)) {
        const row = page.locator(`#lab-${id} ${selector}`);
        await row.first().click();
        await row.last().click();
        assert.equal(await row.last().getAttribute('aria-pressed'), 'true', `${id}: the clicked chip is chosen`);
        await background(row.last(), orange.chosen, `${id}: the chosen chip settles to its orange`);
        const chosen = contrast(await row.last().evaluate((node) => { const { color, backgroundColor } = getComputedStyle(node); return { color, background: backgroundColor }; }));
        assert.ok(chosen >= 4.5, `${id}: text on the chosen orange has contrast ${chosen.toFixed(2)} (${mode})`);
        assert.equal(await row.first().getAttribute('aria-pressed'), 'false', `${id}: the earlier choice is dropped`);
        assert.notEqual(await row.first().evaluate((node) => getComputedStyle(node).backgroundColor), orange.chosen, `${id}: only the chosen chip is orange (${mode})`);
      }
      for (const value of ['.ml-value', '.ml-num']) {
        await background(page.locator(`#lab-kl ${value}`).first(), orange.chosen, `${value} sits on the orange`);
      }

      const pulse = await page.evaluate(() => {
        const nodes = ['.ml-value', 'svg rect', 'svg text'].map((s) => document.querySelector('#lab-kl .lab-host ' + s));
        window.MicroLabs.flashAll(nodes);
        return { names: nodes.map((n) => getComputedStyle(n).animationName), background: getComputedStyle(nodes[0]).backgroundColor, color: getComputedStyle(nodes[0]).color };
      });
      if (still) assert.ok(contrast(pulse) >= 4.5, `${mode}: text on the changed orange has contrast ${contrast(pulse).toFixed(2)}`);
      if (still) assert.deepEqual([pulse.names, pulse.background], [['none', 'none', 'none'], orange.changed], `${mode}: a change is a static highlight`);
      else assert.deepEqual(pulse.names, ['ml-flash', 'ml-flash-fill', 'ml-flash-text'], 'a change pulses');
      assert.deepEqual(errors, [], `Lab feedback errors (${mode}): ${errors.join('; ')}`);
    } finally {
      await page.close();
    }
  }
  console.log('Labs mark chosen and changed values in orange, without animation under reduced motion');
}

function parseRgba(cssColor) {
  const s = String(cssColor || '');
  const rgb = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] === undefined ? 1 : Number(rgb[4])];
  const srgb = s.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i);
  if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255, srgb[4] === undefined ? 1 : Number(srgb[4])];
  return null;
}

function blendOver(fg, bg, extraAlpha = 1) {
  const a = Math.max(0, Math.min(1, fg[3] * extraAlpha));
  return [
    fg[0] * a + bg[0] * (1 - a),
    fg[1] * a + bg[1] * (1 - a),
    fg[2] * a + bg[2] * (1 - a),
    1,
  ];
}

function contrastRgba(fg, bg, extraAlpha = 1) {
  const top = blendOver(fg, bg, extraAlpha);
  const lum = (rgb) => {
    const [r, g, b] = rgb.slice(0, 3).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(top);
  const l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// Verify --learn-* tokens, SVG stroke/fill resolution, and WCAG AA contrast across Original, Schematic, and Studio.
async function verifyLearningPanelsThemes(browser, base) {
  const labIds = ['dedupe', 'loss', 'yarn', 'grpo', 'handover', 'sampler'];
  for (const theme of ['original', 'schematic', 'studio']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    try {
      const errors = [];
      page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
      page.on('pageerror', (err) => errors.push(err.message));
      await page.goto(`${base}labs/index.html?theme=${theme}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__ready);

      for (const id of labIds) {
        await page.evaluate((lab) => { document.getElementById('lab-' + lab).open = true; }, id);
        await page.waitForSelector(`#lab-${id} .lab-host svg`);
      }

      const report = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('i'));
        const resolveVar = (name) => {
          probe.style.color = '';
          probe.style.color = `var(${name})`;
          return getComputedStyle(probe).color;
        };
        const tokens = {
          token: resolveVar('--learn-token'),
          value: resolveVar('--learn-value'),
          result: resolveVar('--learn-result'),
        };
        probe.remove();

        const semanticSelectors = [
          ['.learning-curve', 'stroke'],
          ['.learning-guide', 'stroke'],
          ['.learning-flow', 'stroke'],
          ['.learning-meter-val', 'fill'],
          ['.learning-meter-tok', 'fill'],
          ['.learning-meter-res', 'fill'],
          ['.learning-svg-tok', 'fill'],
          ['.learning-svg-val', 'fill'],
          ['.learning-svg-res', 'fill'],
          ['.lh-plate-train', 'stroke'],
          ['.lh-plate-train', 'fill'],
          ['.lh-plate-infer', 'stroke'],
          ['.lh-plate-infer', 'fill'],
          ['.lh-seal', 'stroke'],
          ['.lh-seal', 'fill'],
          ['.lh-kv', 'stroke'],
          ['.lh-kv', 'fill'],
        ];
        const semantics = semanticSelectors.map(([sel, prop]) => {
          const el = document.querySelector(sel);
          return { sel, prop, found: Boolean(el), value: el ? getComputedStyle(el)[prop] : '' };
        });

        // Graphical SVG strokes and borders across the six labs against their container surface.
        const strokeChecks = [];
        for (const id of ['dedupe', 'loss', 'yarn', 'grpo', 'handover', 'sampler']) {
          const host = document.querySelector(`#lab-${id} .lab-host`);
          const containerBg = id === 'handover'
            ? getComputedStyle(host.querySelector('.learning-handover')).backgroundColor
            : getComputedStyle(host).backgroundColor;
          const strokeSelectors = [
            '.learning-axis',
            '.learning-curve',
            '.learning-guide',
            '.learning-flow',
            '.learning-sieve',
            '.learning-chute',
            '.learning-doc.is-kept',
            '.learning-doc.is-dup',
            '.learning-ray-keep',
            '.learning-ray-drop',
            '.lh-zone',
            '.lh-plate-train',
            '.lh-plate-infer',
            '.lh-seal',
            '.lh-kv',
            '.lh-bridge',
          ];
          for (const sel of strokeSelectors) {
            for (const el of host.querySelectorAll(sel)) {
              const cs = getComputedStyle(el);
              let bg = containerBg;
              if (el.matches('.lh-plate-train, .lh-plate-infer, .lh-seal, .lh-kv') || (id === 'handover' && el.matches('.learning-curve, .learning-flow'))) {
                const zone = el.closest('[data-zone]')?.querySelector('.lh-zone');
                if (zone) bg = getComputedStyle(zone).fill;
              }
              strokeChecks.push({
                lab: id,
                sel,
                stroke: cs.stroke,
                strokeOpacity: parseFloat(cs.strokeOpacity) || 1,
                bg,
              });
            }
          }
        }

        return { tokens, semantics, strokeChecks };
      });

      for (const [name, color] of Object.entries(report.tokens)) {
        const rgba = parseRgba(color);
        assert.ok(rgba, `${theme}: --learn-${name} resolved to valid color (${color})`);
        assert.notEqual(color, 'rgb(0, 0, 0)', `${theme}: --learn-${name} must not fall back to black`);
      }

      for (const item of report.semantics) {
        assert.ok(item.found, `${theme}: expected element matching ${item.sel}`);
        assert.ok(item.value && item.value !== 'none', `${theme}: ${item.sel} ${item.prop} is empty or none (${item.value})`);
        assert.notEqual(item.value, 'rgb(0, 0, 0)', `${theme}: ${item.sel} ${item.prop} fell back to black`);
      }

      for (const s of report.strokeChecks) {
        const fg = parseRgba(s.stroke);
        const bg = parseRgba(s.bg);
        assert.ok(fg && bg, `${theme}: ${s.lab} ${s.sel} stroke/bg parse (${s.stroke} on ${s.bg})`);
        const ratio = contrastRgba(fg, bg, s.strokeOpacity);
        assert.ok(ratio >= 3.0, `${theme}: ${s.lab} ${s.sel} stroke contrast ${ratio.toFixed(2)} < 3.0 (${s.stroke} op ${s.strokeOpacity} on ${s.bg})`);
      }

      // Check all 14 SVG text elements and HTML copy in .learning-handover across all 3 phases.
      for (const phase of ['train', 'freeze', 'infer']) {
        await page.locator(`#lab-handover .learning-handover-tabs button[data-phase="${phase}"]`).click();
        await page.waitForFunction(() => !document.querySelector('#lab-handover .is-changed'));
        const handoverTexts = await page.evaluate(() => {
          const box = document.querySelector('#lab-handover .learning-handover');
          const boxBg = getComputedStyle(box).backgroundColor;
          const svgTexts = [...box.querySelectorAll('.learning-handover-svg text')].map((t) => {
            const zone = t.closest('[data-zone]');
            const zoneFill = getComputedStyle(zone.querySelector('.lh-zone')).fill;
            const y = parseFloat(t.getAttribute('y') || '0');
            const x = parseFloat(t.getAttribute('x') || '0');
            let bg = zoneFill;
            if (zone.dataset.zone === 'freeze' && y >= 48 && y <= 96) {
              bg = getComputedStyle(zone.querySelector('.lh-seal')).fill;
            } else if (zone.dataset.zone === 'infer' && x >= 548 && y >= 50 && y <= 96) {
              bg = getComputedStyle(zone.querySelector('.lh-kv')).fill;
            }
            const cs = getComputedStyle(t);
            return {
              label: t.textContent.trim(),
              color: cs.fill,
              opacity: parseFloat(cs.fillOpacity) || 1,
              bg,
            };
          });
          const htmlTexts = [];
          for (const cell of box.querySelectorAll('.learning-handover-readout > div')) {
            const cellBg = getComputedStyle(cell).backgroundColor;
            const sp = cell.querySelector('span');
            const st = cell.querySelector('strong');
            htmlTexts.push({ label: `readout span (${sp.textContent})`, color: getComputedStyle(sp).color, opacity: 1, bg: cellBg });
            htmlTexts.push({ label: `readout strong (${st.textContent})`, color: getComputedStyle(st).color, opacity: 1, bg: getComputedStyle(st).backgroundColor });
          }
          for (const sel of ['.learning-handover-note', '.learning-handover > .ml-try', '.learning-handover > .ml-why']) {
            const node = box.querySelector(sel);
            if (node) htmlTexts.push({ label: sel, color: getComputedStyle(node).color, opacity: 1, bg: boxBg });
          }
          return { svgTexts, htmlTexts };
        });

        assert.equal(handoverTexts.svgTexts.length, 14, `${theme}/${phase}: expected 14 handover SVG text labels`);
        for (const item of [...handoverTexts.svgTexts, ...handoverTexts.htmlTexts]) {
          const fg = parseRgba(item.color);
          const bg = parseRgba(item.bg);
          assert.ok(fg && bg, `${theme}/${phase}: ${item.label} color/bg parse (${item.color} on ${item.bg})`);
          const ratio = contrastRgba(fg, bg, item.opacity);
          assert.ok(ratio >= 4.5, `${theme}/${phase}: "${item.label}" contrast ${ratio.toFixed(2)} < 4.5 (${item.color} op ${item.opacity} on ${item.bg})`);
        }
      }

      assert.deepEqual(errors, [], `LearningPanels theme errors (${theme}): ${errors.join('; ')}`);
    } finally {
      await page.close();
    }
  }
  console.log('LearningPanels tokens, SVG visuals, and handover contrast pass across Original, Schematic, and Studio');
}

// Each check runs when --only names one of its sections, or when --only is absent.
const BROWSER_CHECKS = [
  [['layout', 'simple'], verifyLayoutAndAxe],
  [['paths', 'simple'], verifyPathsAndInteractions],
  [['paths', 'simple'], verifyStageBarAndPlayControl],
  [['paths', 'simple', 'legacy'], verifySkipLinkKeepsPath],
  [['paths', 'simple', 'legacy'], verifyLegacyLandings],
  [['paths', 'simple', 'legacy'], verifyDeepWithoutBundledThree],
  [['paths', 'simple', 'deep'], verifyDeepTextBefore3d],
  [['scenes', 'simple'], verifySceneLibrary],
  [['offline', 'simple'], verifyOfflineFileMode],
  [['observatory', 'simple'], verifyObservatoryFlythroughAndContext],
  [['observatory', 'simple'], verifyObservatoryControls],
  [['paths', 'simple'], verifyTechnicalSwitch],
  [['paths', 'simple', 'steps'], verifyDeepStepsPlay],
  [['paths', 'simple'], verifyAudioStudioWithoutKey],
  [['everyday', 'simple'], verifyEverydayTour],
  [['labs', 'simple'], verifyLabsHub],
  [['labs', 'simple'], verifyLabFeedback],
  [['labs', 'simple'], verifyLearningPanelsThemes],
];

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

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: launchArgs,
  });
  try {
    if (warp) {
      await verifySimpleWarp(browser, base, WARP_P95_BUDGET_MS, WARP_TRIALS);
    } else {
      for (const [sections, check] of BROWSER_CHECKS) {
        if (sections.some(runs)) await check(browser, base, shotDir);
      }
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
