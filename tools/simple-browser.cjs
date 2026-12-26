'use strict';
// End-to-end Playwright verification for the simplified single-entry 3-path + Appendix architecture,
// Labs Hub, Sources & Glossary, Everyday, 3D Observatory (+ flythrough), offline file://, and WARP.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { failsGate } = require('./console-gate.cjs');

const ROOT = path.resolve(__dirname, '..');
const axePath = require.resolve('axe-core/axe.min.js');

async function blockGoogleFonts(page) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
}

async function attachErrorGate(page) {
  const errors = [];
  page.on('console', (msg) => { if (failsGate(msg)) errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function runAxe(page, label) {
  await page.addScriptTag({ path: axePath });
  const issues = await page.evaluate(async () => (await axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
  })).violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ target: n.target, failure: n.failureSummary })) })));
  assert.deepEqual(issues, [], `${label} accessibility violations: ${JSON.stringify(issues)}`);
}

async function verifyLayoutAndAxe(browser, base, artifacts) {
  const routes = [
    ['Entry', '', 'window.__ready'],
    ['Quick', '?rm=1#quick', 'window.__ready && window.__oneToken.route === "quick"'],
    ['Story', '?rm=1&at=16#story', 'window.__ready && window.__oneToken.route === "story"'],
    ['Deep', '?rm=1&at=27#deep', 'window.__ready && window.__oneToken.route === "deep"'],
    ['Appendix', '#appendix', 'window.__ready && window.__oneToken.route === "appendix"'],
    ['Labs', 'labs/index.html#moe', 'window.__ready'],
    ['Scenes', 'scenes/index.html#diagram-7.2', 'window.__ready && window.__scenes.stage.frames > 0'],
    ['Sources', 'sources/index.html', 'window.__ready'],
    ['Everyday', 'everyday/index.html', 'document.querySelector(".ot-nav")'],
    ['Observatory', 'shared/obs-core.html', 'window.__ready'],
  ];

  for (const [width, height] of [[1440, 900], [390, 844]]) {
    for (const [name, route, cond] of routes) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      try {
        const errors = await attachErrorGate(page);
        await blockGoogleFonts(page);
        await page.goto(base + route, { waitUntil: 'load' });
        await page.waitForFunction(cond, null, { timeout: 60000 });
        await page.evaluate(() => document.fonts.ready);

        // Pause any running path so layout & axe run on a settled view
        if (['Quick', 'Story', 'Deep'].includes(name)) {
          await page.evaluate(() => window.__oneToken?.setPaused(true));
        }

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
        assert.equal(overflow, true, `${name} ${width}x${height} horizontal overflow`);

        await runAxe(page, `${name} ${width}x${height}`);
        if (artifacts) {
          await page.screenshot({ path: path.join(artifacts, `${name}-${width}.png`) });
        }
        assert.deepEqual(errors, [], `${name} ${width}x${height} console errors: ${errors.join('; ')}`);
        console.log(`${name} ${width}×${height}: layout, axe, and console passed`);
      } finally {
        await page.close();
      }
    }
  }
}

// Phone: Deep's stage bar scrolls so the current stage stays in view, and while autoplay is blocked
// "Start narration" is the only play control (the bar's Pause/Resume returns once narration plays).
async function verifyStageBarAndPlayControl(browser, base) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    const errors = await attachErrorGate(page);
    await blockGoogleFonts(page);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = function play() {
        return window.__allowPlay ? Promise.resolve() : Promise.reject(new DOMException('autoplay blocked (test)', 'NotAllowedError'));
      };
    });
    await page.goto(base + '?rm=1&at=27#deep', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__oneToken.route === 'deep');
    await page.waitForFunction(() => !document.getElementById('begin').hidden);
    const controls = async () => page.locator('#begin:visible, #pauseBtn:visible').evaluateAll((ns) => ns.map((n) => n.id));
    assert.deepEqual(await controls(), ['begin'], 'autoplay blocked: Start narration is the only play control');

    const m = await page.locator('.stage-bar').evaluate((bar) => {
      const cur = bar.querySelectorAll('.sb[aria-current="step"]'), b = bar.getBoundingClientRect();
      const r = cur[0] && cur[0].getBoundingClientRect();
      return { count: cur.length, inView: Boolean(r) && r.left >= b.left - 1 && r.right <= b.right + 1, scrolls: bar.scrollWidth > bar.clientWidth,
        h: r ? r.height : 0, px: Math.min(...[...bar.querySelectorAll('.sb-n, .sb-l')].map((n) => parseFloat(getComputedStyle(n).fontSize))) };
    });
    assert.ok(m.count === 1 && m.inView && m.scrolls && m.h >= 36 && m.px >= 12, `phone stage bar ${JSON.stringify(m)}`);

    // Narrow two-column layout: the sole play control takes its own row rather than being clipped.
    await page.setViewportSize({ width: 1024, height: 768 });
    const fit = await page.evaluate(() => { const b = document.getElementById('begin').getBoundingClientRect(), p = document.querySelector('#figure .fig-plate').getBoundingClientRect();
      return b.width > 0 && b.left >= p.left - 1 && b.right <= p.right + 1; });
    assert.equal(fit, true, '1024 px: Start narration sits inside the figure plate');
    assert.deepEqual(await controls(), ['begin']);

    // Laptop: all twelve stages in one row, and no name breaks inside a word (a break after a hyphen is fine).
    await page.setViewportSize({ width: 1280, height: 800 });
    const lap = await page.locator('.stage-bar').evaluate((bar) => {
      const labs = [...bar.querySelectorAll('.sb-l')];
      const broken = labs.filter((lab) => { const t = lab.firstChild; let at = 0;
        return t.textContent.split(/(?<=[ -])/).some((w) => { const r = document.createRange(); r.setStart(t, at); r.setEnd(t, at + w.trimEnd().length); at += w.length; return r.getClientRects().length > 1; })
          || lab.scrollWidth > lab.clientWidth + 1; }).map((lab) => lab.textContent);
      return { rows: new Set([...bar.querySelectorAll('.sb')].map((b) => Math.round(b.getBoundingClientRect().top))).size, broken };
    });
    assert.deepEqual(lap, { rows: 1, broken: [] }, `1280 px stage bar ${JSON.stringify(lap)}`);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.evaluate(() => { window.__allowPlay = true; });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.getElementById('begin').hidden);
    assert.deepEqual(await controls(), ['pauseBtn'], 'narration playing: Pause is the only play control');
    assert.equal(await page.locator('#pauseLbl').textContent(), 'Pause');

    // A click leaves focus on the stage-bar button; the arrow keys must still step from the stop it opened.
    await page.locator('.stage-bar .sb').nth(5).click();
    await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('sb'));
    const clicked = await page.evaluate(() => window.__oneToken.stopIndex);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((from) => window.__oneToken.stopIndex === from + 1, clicked);
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction((from) => window.__oneToken.stopIndex === from, clicked);
    assert.deepEqual(errors, [], `Stage bar / play control console errors: ${errors.join('; ')}`);
    console.log('Deep stage bar (phone) and single play control passed');
  } finally {
    await page.close();
  }
}

async function verifyPathsAndInteractions(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const errors = await attachErrorGate(page);
    await blockGoogleFonts(page);
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready);

    // 1. Entry metadata computed dynamically from offline UMD manifests (no #loadError)
    assert.equal(await page.locator('#loadError').isHidden(), true);
    const metaQuick = await page.locator('[data-meta="quick"]').textContent();
    const metaStory = await page.locator('[data-meta="story"]').textContent();
    const metaDeep = await page.locator('[data-meta="deep"]').textContent();
    assert.match(metaQuick, /20 stops/, metaQuick);
    assert.match(metaStory, /33 stops/, metaStory);
    assert.match(metaDeep, /48 stops/, metaDeep);
    // Reference card renders the spec's counts; every figure carries a provenance chip.
    assert.match(await page.locator('.ref-card .ref-nums').textContent(), /61 layers/);
    const chipOn = async (where) => {
      const chip = page.locator('#figure .prov:visible');
      assert.equal(await chip.count(), 1, `${where}: exactly one provenance chip visible`);
      const kind = await chip.getAttribute('data-kind');
      assert.ok(['published', 'mixed', 'illustrative'].includes(kind), `${where}: chip kind ${kind}`);
      assert.ok(((await page.locator('#figProvNote').textContent()) || '').length > 8, `${where}: provenance note`);
    };
    // One focal callout per beat: a drawing stop shows one lit box and one legible label inside the stage; 3D shows none.
    const focusOn = async (where, expected) => {
      const box = page.locator('#stage2d .stage-focus:not([hidden])');
      if (!expected) { assert.equal(await box.count(), 0, `${where}: no focal callout on a 3D figure`); return; }
      await page.waitForFunction(() => { const f = document.querySelector('#stage2d .stage-focus'); return f && !f.hidden; });
      assert.equal(await box.count(), 1, `${where}: exactly one focal callout`);
      const m = await box.evaluate((f) => {
        const lab = f.querySelector('.stage-focus-lab'), s = f.parentElement.getBoundingClientRect(), r = lab.getBoundingClientRect();
        return { text: lab.textContent, px: parseFloat(getComputedStyle(lab).fontSize), inside: r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1 };
      });
      assert.ok(m.text.length > 0 && m.px >= 12 && m.inside, `${where}: focal label ${JSON.stringify(m)}`);
    };

    // 2. Click Quick -> verify Training -> Weights freeze -> Inference phase boundary, Pause, zero idle RAF, and clickable track
    await page.locator('a[data-path="quick"]').click();
    await page.waitForFunction(() => window.__oneToken.route === 'quick');
    assert.equal(await page.locator('#figRealm').getAttribute('data-realm'), 'training');
    await chipOn('Quick start');
    await focusOn('Quick start', true);
    assert.equal(await page.locator('.phase-shift').count(), 1, 'Quick has Training-to-Inference phase shift card');
    assert.match(await page.locator('.phase-shift').textContent(), /Weights freeze \(θ\*\)/);

    // Jump to Inference via clickable track station button ("Inside" = station index 3)
    await page.locator('.track button.st[data-station="3"]').click();
    await page.waitForFunction(() => document.getElementById('figRealm').dataset.realm === 'inference');
    assert.equal(await page.locator('#ride').evaluate((el) => el.classList.contains('is-inference')), true);

    // Pause stops RAF completely (0 idle RAF callbacks)
    await page.locator('#pauseBtn').click();
    assert.equal(await page.evaluate(() => window.__oneToken.paused), true);
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => window.__oneToken.rafActive), false, 'Paused path keeps 0 idle RAF');

    // Mute toggles cleanly and persists across paths
    await page.locator('#mute').click();
    assert.equal(await page.evaluate(() => window.__oneToken.muted), true);

    // End of Quick offers Continue to Story + Jump to Deep + Appendix
    assert.match(await page.locator('#end .btn').textContent(), /Continue to Story/);

    // 3. Switch to Story -> verify 3D band opens on Ch 4 (stop 17) with "sat" token
    await page.locator('#end .btn').click();
    await page.waitForFunction(() => window.__oneToken.route === 'story');
    assert.equal(await page.evaluate(() => window.__oneToken.token.word), 'sat');
    // Story starts in 2D: three.js and the 3D stage load only as chapter 4 approaches (or on a jump there).
    const loaded3d = () => page.evaluate(() => Boolean(window.SpineStagePool) || performance.getEntriesByType('resource').some((e) => /three-r160|spine-stage-pool\.js/.test(e.name)));
    assert.equal(await loaded3d(), false, 'Story start loads no 3D code');
    await page.evaluate(() => window.__oneToken.go(17));
    await page.waitForFunction(() => document.getElementById('stage').classList.contains('has-band'));
    await page.waitForFunction(() => window.__oneToken.stageStats && !document.getElementById('stage').classList.contains('is-loading-3d'), null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.__oneToken.stopIndex), 17);
    await chipOn('Story band stop 17');
    await page.waitForFunction(() => window.__oneToken.stageStats.engine === 'studio', null, { timeout: 30000 });
    assert.equal(await page.evaluate(() => window.__oneToken.stageStats.engine), 'studio', 'Story band stop 17 renders in the Studio engine');
    await focusOn('Story band stop 17', true);

    // 4. Switch to Deep -> verify "Paris" token, expandable Math/Specs/Lab details, augmented-math tooltip, and stage navigation
    await page.locator('#end .btn').click();
    await page.waitForFunction(() => window.__oneToken.route === 'deep');
    assert.equal(await page.evaluate(() => window.__oneToken.token.word), 'Paris');
    await chipOn('Deep start');
    // Deep shows the visible 01–12 stage bar: twelve numbered, named stages in one row, one current, click to jump.
    const deepBar = await page.locator('.track.is-stages .sb').evaluateAll((bs) => bs.map((b) => ({
      n: b.querySelector('.sb-n').textContent, name: b.querySelector('.sb-l').textContent, top: Math.round(b.getBoundingClientRect().top),
      px: Math.min(...[...b.children].map((c) => parseFloat(getComputedStyle(c).fontSize))), w: b.getBoundingClientRect().width })));
    assert.deepEqual(deepBar.map((b) => b.n), Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')));
    assert.ok(deepBar.every((b) => b.name.length > 1 && b.px >= 11 && b.w > 0), `Deep stage bar items ${JSON.stringify(deepBar)}`);
    assert.equal(new Set(deepBar.map((b) => b.top)).size, 1, 'all twelve stages sit in one row on desktop');
    await page.locator('.track button.sb[data-station="6"]').click();
    await page.waitForFunction(() => { const c = document.querySelectorAll('.sb[aria-current="step"]'); return c.length === 1 && c[0].dataset.station === '6'; });
    assert.equal(await page.locator('#figRealm').getAttribute('data-realm'), 'inference');
    assert.equal(await page.locator('.sb.is-past').count(), 6, 'stages before the current one read as done');
    await focusOn('Deep start', false);
    // Deep 5e (the router) renders in the Studio engine; found by id through the manifest, then return to where we were.
    const deepBack = await page.evaluate(() => window.__oneToken.stopIndex);
    const stop5e = await page.evaluate(() => window.OneTokenNarration.deep.clips.findIndex((c) => c.id === '5e'));
    assert.ok(stop5e >= 0, 'the Deep manifest has a 5e stop');
    await page.evaluate((i) => window.__oneToken.go(i), stop5e);
    await page.waitForFunction(() => window.__oneToken.stageStats && window.__oneToken.stageStats.engine === 'studio', null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.__oneToken.stageStats.engine), 'studio', 'Deep 5e renders in the Studio engine');
    await chipOn('Deep 5e Studio stop');
    await page.evaluate((i) => window.__oneToken.go(i), deepBack);
    assert.ok(await page.locator('details.deep-more').count() >= 25, 'Deep has expandable Math/Specs disclosures');

    // Expand MoE step disclosure and click an interactive augmented-math term
    const firstExp = page.locator('details.deep-more').first();
    // The narrated stop opens its own disclosure; open it by hand only if it is still folded.
    if (!(await firstExp.evaluate((d) => d.open))) await firstExp.locator('summary').click();
    assert.equal(await firstExp.evaluate((d) => d.open), true);
    const eqTerm = firstExp.locator('button.eq-term').first();
    if (await eqTerm.count()) {
      await eqTerm.click();
      assert.ok((await firstExp.locator('.eq-gloss').textContent()).length > 5);
    }

    // 5. Appendix navigation & Labs Hub + Sources Hub
    await page.locator('#end .btn').click();
    await page.waitForFunction(() => window.__oneToken.route === 'appendix');
    await page.locator('#appendix a[href="./labs/index.html#moe"]').click();
    await page.waitForFunction(() => window.__ready && location.pathname.endsWith('/labs/index.html'));
    assert.equal(await page.locator('#lab-moe').evaluate((d) => d.open), true, 'Deep-linked MoE lab opens automatically');
    assert.ok(await page.locator('.lab-item').count() >= 20, 'Labs Hub exposes all interactive labs & concept checks');

    // Back to Appendix -> Sources & Glossary search
    await page.locator('.ot-nav-back').click();
    await page.waitForFunction(() => window.__ready && window.__oneToken.route === 'appendix');
    await page.locator('#appendix a[href="./sources/index.html"]').click();
    await page.waitForFunction(() => window.__ready && location.pathname.endsWith('/sources/index.html'));
    const sourceCount = require('../shared/engine/deep-details.js').sources.length;
    assert.equal(await page.locator('#srcList li').count(), sourceCount, `All ${sourceCount} primary sources rendered`);
    await page.locator('#glossFilter').fill('RoPE');
    assert.equal(await page.locator('#glossList .gloss-row').count(), 1, 'Glossary search filters live');

    // Legacy redirect check (?tour=key -> #quick, #concept=moe-router -> labs)
    await page.goto(base + 'journey-story/index.html?tour=key', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__oneToken.route === 'quick');
    await page.goto(base + 'one-token/index.html#concept=moe-router', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && location.pathname.endsWith('/labs/index.html'));
    assert.equal(await page.locator('#lab-moe').evaluate((d) => d.open), true);

    // A legacy ?lab= link opens its lab once; a later phase link must not be pulled back to it.
    await page.goto(base + 'labs/index.html?lab=bpe', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready);
    assert.equal(await page.locator('#lab-bpe').evaluate((d) => d.open), true, '?lab=bpe opens the BPE lab');
    await page.evaluate(() => { window.__scrolled = []; const orig = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (o) { window.__scrolled.push(this.id); return orig.call(this, o); }; });
    await page.locator('.phase-nav a[href="#phase-serving"]').click();
    await page.waitForFunction(() => location.hash === '#phase-serving');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await page.evaluate(() => window.__scrolled), [], 'phase link is not overridden by the ?lab= query');

    // Muon (window.JourneyMath), handover (bare container) and steering labs must draw a figure. verifyLabsHub opens the rest.
    for (const id of ['optimizer', 'handover', 'steering']) {
      await page.evaluate((labId) => { document.getElementById('lab-' + labId).open = true; }, id);
      await page.waitForFunction((labId) => document.querySelector('#lab-' + labId + ' .lab-host svg'), id);
    }
    assert.equal(await page.locator('#lab-handover .lab-host .learning-handover button').count(), 3, 'handover lab renders its three phase buttons');

    assert.deepEqual(errors, [], `Interaction check console errors: ${errors.join('; ')}`);
    console.log('Paths, Training->Inference shift, Pause/0-RAF, Deep expandable specs, Labs, Sources & redirects passed');
  } finally {
    await page.close();
  }
}

// The Appendix's scene links open a viewer that really shows the scene. The plate is compared as pixels because the pooled
// canvas can render behind the page with healthy stats.
async function verifySceneLibrary(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  try {
    const errors = await attachErrorGate(page);
    await page.goto(base + '#appendix', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__oneToken.route === 'appendix');
    await page.locator('#apScenes a[href$="#hall-1a"]').click();
    await page.waitForFunction(() => window.__scenes?.id === 'hall-1a' && window.__scenes.stage.frames > 0, null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.__scenes.playing), false, 'reduced motion opens a scene paused');

    const settled = async () => {
      await page.waitForFunction(() => document.getElementById('slot').classList.contains('is-live') && !window.__scenes.stage.moving);
      await page.waitForTimeout(300);
      return page.locator('.plate').screenshot();
    };
    const hall = await settled();
    await page.locator('#index a[href="#diagram-7.2"]').click();
    await page.waitForFunction(() => window.__scenes.id === 'diagram-7.2' && window.__scenes.stage.step === '7.2');
    assert.equal(hall.equals(await settled()), false, 'the plate shows the chosen scene');

    await page.locator('#next').click();
    await page.waitForFunction(() => window.__scenes.id === 'diagram-7.3');
    await page.locator('#play').click();
    await page.waitForFunction(() => window.__scenes.playing && window.__scenes.position > 0.55);
    await page.locator('#scrub').fill('250');
    assert.deepEqual(await page.evaluate(() => [window.__scenes.playing, window.__scenes.position]), [false, 0.25], 'dragging pauses and seeks');
    assert.equal(await page.locator('#deepLink').getAttribute('href'), '../index.html#step-7.3');
    assert.deepEqual(errors, [], `Scene library console errors: ${errors.join('; ')}`);
    console.log('Scene library: Appendix link, drawing, play, drag and Deep link passed');
  } finally {
    await page.close();
  }
}

async function verifyOfflineFileMode(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.setOffline(true);
  const page = await context.newPage();
  try {
    const errors = await attachErrorGate(page);
    const rootUrl = pathToFileURL(path.join(ROOT, 'index.html')).href;
    await page.goto(rootUrl, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready);
    assert.equal(await page.locator('#loadError').isHidden(), true, 'file:// loads offline UMD narration manifests cleanly');
    assert.match(await page.locator('[data-meta="quick"]').textContent(), /20 stops/);

    // Story's lazy 3D band loads over file:// too.
    await page.locator('a[data-path="story"]').click();
    await page.waitForFunction(() => window.__oneToken.route === 'story');
    await page.evaluate(() => window.__oneToken.go(17));
    await page.waitForFunction(() => window.__oneToken.stageStats && window.__oneToken.stageStats.frames > 0, null, { timeout: 60000 });
    assert.equal(await page.locator('#stage').evaluate((n) => n.classList.contains('has-band') && !n.classList.contains('is-loading-3d')), true, 'file:// Story band shows 3D');

    await page.locator('a.mark').click();
    await page.waitForFunction(() => window.__oneToken.route === 'entry');
    await page.locator('#entry a[data-path="deep"]').click();
    await page.waitForFunction(() => window.__oneToken.route === 'deep');
    assert.equal(await page.evaluate(() => window.__oneToken.token.word), 'Paris');

    const labsUrl = pathToFileURL(path.join(ROOT, 'labs/index.html')).href + '#bpe';
    await page.goto(labsUrl, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready);
    assert.equal(await page.locator('#lab-bpe').evaluate((d) => d.open), true);

    const scenesUrl = pathToFileURL(path.join(ROOT, 'scenes/index.html')).href + '#hall-7c';
    await page.goto(scenesUrl, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__scenes.id === 'hall-7c' && window.__scenes.stage.frames > 0, null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.__scenes.stage.failed), false, 'file:// scene library draws');

    const sourcesUrl = pathToFileURL(path.join(ROOT, 'sources/index.html')).href;
    await page.goto(sourcesUrl, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready);
    assert.equal(await page.locator('#srcList li').count(), require('../shared/engine/deep-details.js').sources.length);

    assert.deepEqual(errors, [], `Offline file:// console errors: ${errors.join('; ')}`);
    console.log('Offline file:// verification passed for root, Story 3D band, Deep, Labs, Scenes, and Sources');
  } finally {
    await context.close();
  }
}

async function verifySimpleWarp(browser, base, budgetMs = 160, trials = 5) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const errors = await attachErrorGate(page);
    await blockGoogleFonts(page);

    // Measure Deep 3D (Studio, Diagram, Spatial) and Story Ch 4 (2D + Studio band) under WARP
    for (const [label, url, targetStop] of [
      ['Story Ch4 3D band (Studio)', base + '?rm=1&at=17#story', 17],
      ['Deep Studio', base + '?rm=1&at=27#deep', 27],
      ['Deep Diagram', base + '?rm=1&at=32#deep', 32],
      ['Deep Spatial', base + '?rm=1&at=23#deep', 23],
    ]) {
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__ready && window.__oneToken.stageStats && window.__oneToken.stageStats.frames > 0, null, { timeout: 60000 });
      await page.evaluate(() => window.__oneToken.setPaused(true));
      await page.waitForTimeout(250);

      const statsBefore = await page.evaluate(() => window.__oneToken.stageStats);
      assert.ok(statsBefore.calls < 150, `${label} draw calls ${statsBefore.calls} >= 150`);
      assert.ok(statsBefore.triangles <= 320000, `${label} triangles ${statsBefore.triangles} > 320k`);

      // Measure 0 idle frames & 0 idle RAF callbacks over 500ms while paused
      await page.waitForTimeout(500);
      const statsAfter = await page.evaluate(() => ({
        stage: window.__oneToken.stageStats,
        rafActive: window.__oneToken.rafActive
      }));
      assert.equal(statsAfter.stage.frames, statsBefore.frames, `${label} drew idle WebGL frames while paused`);
      assert.equal(statsAfter.rafActive, false, `${label} kept RAF loop alive while paused`);

      // Trial p95 step-switch latency
      const p95s = [];
      for (let t = 0; t < trials; t++) {
        const samples = await page.evaluate(async (baseStop) => {
          const out = [];
          for (let k = 0; k < 4; k++) {
            const t0 = performance.now();
            window.__oneToken.go(baseStop + (k % 2));
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            out.push(performance.now() - t0);
          }
          out.sort((a, b) => a - b);
          return out[Math.ceil(0.95 * out.length) - 1];
        }, targetStop);
        p95s.push(samples);
      }
      p95s.sort((a, b) => a - b);
      const medianP95 = p95s[Math.floor(p95s.length / 2)];
      assert.ok(medianP95 < budgetMs, `${label} WARP median p95 ${medianP95.toFixed(1)} ms >= ${budgetMs} ms`);
      console.log(`WARP ${label}: calls=${statsBefore.calls}, tris=${statsBefore.triangles}, idleFrames=0, medianP95=${medianP95.toFixed(1)}ms (<${budgetMs}ms)`);
    }

    assert.deepEqual(errors, [], `WARP console errors: ${errors.join('; ')}`);
  } finally {
    await page.close();
  }
}

// "Skip to content" is an in-page anchor: from the middle of a path it keeps the path, the stop and the hash.
async function verifySkipLinkKeepsPath(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const errors = await attachErrorGate(page);
    await blockGoogleFonts(page);
    await page.goto(base + '?rm=1#quick', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__oneToken.route === 'quick');
    await page.evaluate(() => { window.__oneToken.go(7); window.__oneToken.setMuted(true); window.__oneToken.setPaused(true); });
    await page.locator('.skip-link').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300); // a hashchange, if one were fired, arrives within a frame or two
    const after = await page.evaluate(() => ({ route: window.__oneToken.route, stop: window.__oneToken.stopIndex, hash: location.hash, focus: document.activeElement && document.activeElement.id }));
    assert.deepEqual(after, { route: 'quick', stop: 7, hash: '#quick', focus: 'mainContent' }, 'skip link stays on Quick stop 7 and moves focus to <main>');
    assert.deepEqual(errors, [], `skip link console errors: ${errors.join('; ')}`);
    console.log('Skip link keeps the active path and stop, and focuses <main>');
  } finally {
    await page.close();
  }
}

// Each legacy URL shape lands on the stop it names, with the preferences it carried (rm) and no console errors.
const LEGACY_LANDINGS = [
  ['journey-tour/index.html?rm=1#stop-17', { search: '?rm=1', hash: '#step-17', route: 'story', clip: '17-router', rm: true }],
  ['journey-tour/#stop-14', { hash: '#step-14', route: 'story', clip: '14-attention' }],
  ['journey-tour/#stop-999', { hash: '#story', route: 'story', stop: 0 }],
  ['journey-story/?rm=1#ch4', { search: '?rm=1', hash: '#ch4', route: 'story', clip: '13-embed', rm: true }],
  ['end-to-end-beamline/index.html?beat=5e&rm=1', { search: '?rm=1', hash: '#beat-5e', route: 'deep', clip: '5e', rm: true }],
  ['end-to-end-beamline/?from=reader&pos=7.3', { search: '?from=reader&pos=7.3', hash: '#step-7.3', route: 'deep', clip: '5e' }],
  ['end-to-end-beamline/?beat=nope', { hash: '#beat-nope', route: 'deep', stop: 0 }],
  ['end-to-end-swiss/index.html#s-7', { hash: '#s-7', route: 'deep', stage: 7 }],
  ['end-to-end-swiss/?rm=1#s-99', { search: '?rm=1', hash: '#deep', route: 'deep', stop: 0, rm: true }],
  ['one-token-end-to-end/#step-4.2', { hash: '#step-4.2', route: 'deep', clip: '3b' }],
  ['one-token-end-to-end/#step-7.3', { hash: '#step-7.3', route: 'deep', clip: '5e' }],
  ['one-token/#step-4.2', { hash: '#step-4.2', route: 'deep', clip: '3b' }],
];

async function verifyLegacyLandings(browser, base) {
  for (const [url, want] of LEGACY_LANDINGS) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    try {
      const errors = await attachErrorGate(page);
      await blockGoogleFonts(page);
      await page.goto(base + url, { waitUntil: 'load' });
      await page.waitForURL(/\/index\.html/, { timeout: 30000 });
      await page.waitForFunction((route) => window.__ready && window.__oneToken.route === route, want.route, { timeout: 60000 });
      const got = await page.evaluate(() => {
        const o = window.__oneToken, clips = window.OneTokenNarration[o.route].clips, clip = clips[o.stopIndex];
        return { path: location.pathname, search: location.search, hash: location.hash, route: o.route, stop: o.stopIndex, clip: clip.id, stage: clip.stage, rm: document.documentElement.classList.contains('rm') };
      });
      const label = `${url} -> ${got.path}${got.search}${got.hash} (${got.route} ${got.clip})`;
      assert.equal(got.path, '/index.html', label);
      assert.equal(got.search, want.search || '', label);
      assert.equal(got.hash, want.hash, label);
      if (want.clip) assert.equal(got.clip, want.clip, label);
      if (want.stop != null) assert.equal(got.stop, want.stop, label);
      if (want.stage != null) assert.equal(got.stage, want.stage, label);
      assert.equal(got.rm, Boolean(want.rm), `${label}: reduced-motion preference`);
      assert.deepEqual(errors, [], `${label} console errors: ${errors.join('; ')}`);
    } finally {
      await page.close();
    }
  }
  // Concept links leave for the labs, whatever else the legacy URL carried.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await blockGoogleFonts(page);
    await page.goto(base + 'end-to-end-swiss/?g=120#concept=moe', { waitUntil: 'load' });
    await page.waitForURL(/\/labs\/index\.html#concept=moe$/, { timeout: 30000 });
  } finally {
    await page.close();
  }
  console.log(`Legacy URLs land on their stop with preferences kept (${LEGACY_LANDINGS.length} shapes + concept link)`);
}

// Deep's written content never depends on 3D: with the bundled Three.js gone it asks the loader's CDN mirrors
// (and shows 3D if one answers), and with no Three.js at all it still opens, readable, with a no-3d note.
async function verifyDeepWithoutBundledThree(browser, base) {
  const CDN = /^https:\/\/(cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net)\//;
  const bundled = require('node:fs').readFileSync(path.join(ROOT, 'shared/vendor/three-r160.min.js'));
  const open = async (cdn) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await blockGoogleFonts(page);
    await page.route('**/shared/vendor/three-r160.min.js', (r) => r.fulfill({ status: 404, body: 'missing' }));
    await page.route(CDN, (r) => (cdn ? r.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: bundled }) : r.abort()));
    await page.goto(base + '?rm=1#deep', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready && window.__oneToken.route === 'deep', null, { timeout: 60000 });
    return { page, errors };
  };
  const readable = async (page, where) => {
    assert.equal(await page.locator('#loadError').isHidden(), true, `${where}: no load error`);
    const stops = await page.evaluate(() => window.__oneToken.stopCount);
    assert.equal(await page.locator('#text > section.stop').count(), stops, `${where}: every written stop is mounted`);
    assert.ok(await page.locator('#text details.deep-more').count() > 0, `${where}: expandable math and specs are present`);
    await page.evaluate(() => window.__oneToken.go(10));
    assert.equal(await page.evaluate(() => window.__oneToken.stopIndex), 10, `${where}: stops are navigable`);
  };

  const none = await open(false);
  try {
    await none.page.waitForFunction(() => document.getElementById('stage').classList.contains('no-3d'), null, { timeout: 30000 });
    await readable(none.page, 'Deep with no Three.js');
    const note = await none.page.evaluate(() => getComputedStyle(document.querySelector('.stage-3d'), '::after').content);
    assert.match(note, /could not load/, `no-3d note is shown: ${note}`);
    assert.equal(await none.page.evaluate(() => window.__oneToken.stageStats), null, 'no 3D pool without Three.js');
    assert.deepEqual(none.errors, [], `no-Three page errors: ${none.errors.join('; ')}`);
  } finally {
    await none.page.close();
  }

  const mirror = await open(true);
  try {
    await mirror.page.waitForFunction(() => window.__oneToken.stageStats && !document.getElementById('stage').classList.contains('is-loading-3d'), null, { timeout: 60000 });
    assert.equal(await mirror.page.evaluate(() => window.THREE && window.THREE.REVISION), '160', 'Three.js r160 arrived from the mirror');
    assert.equal(await mirror.page.locator('#stage').evaluate((n) => n.classList.contains('no-3d')), false);
    await readable(mirror.page, 'Deep with Three.js from a mirror');
    assert.deepEqual(mirror.errors, [], `mirror page errors: ${mirror.errors.join('; ')}`);
  } finally {
    await mirror.page.close();
  }
  console.log('Deep opens without the bundled Three.js: text-only with no mirror, 3D when a CDN mirror answers');
}

module.exports = {
  verifyLayoutAndAxe,
  verifyPathsAndInteractions,
  verifyStageBarAndPlayControl,
  verifySkipLinkKeepsPath,
  verifyLegacyLandings,
  verifyDeepWithoutBundledThree,
  verifySceneLibrary,
  verifyOfflineFileMode,
  verifySimpleWarp,
};
