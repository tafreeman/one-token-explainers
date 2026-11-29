'use strict';
// Navigation and everyday-pathway gate: the grouped suite menu mounts on every view (Swiss keeps
// its original menu), first visits open in plain mode, and /everyday/ stays calm on phones.
const assert = require('node:assert/strict');
const {failsGate} = require('./console-gate.cjs');

const MOBILE_CHROME_LIMIT = 0.15;
const GROUP_HEADINGS = ['Start by Goal', 'All Formats', 'Hands-on Labs'];
const VIEWS = [
  ['Everyday', 'everyday/', true],
  ['Story', '', true],
  ['Reader', 'one-token/', true],
  ['Beamline', 'end-to-end-beamline/', true],
  ['Tour', 'journey-tour/', true],
  ['Observatory', 'shared/obs-core.html', true],
  ['Swiss', 'end-to-end-swiss/', false],
];
// Bars that stay on screen while reading. The Reader's sticky figure is lesson content, not chrome.
const CHROME = {Everyday: ['.suite-orientation', '.beat-bar'], Story: ['.studio-bar', '#rail'], Reader: ['.mast', '.rail']};

async function open(browser, url, viewport) {
  const page = await browser.newPage({viewport, reducedMotion: 'reduce'});
  const errors = [];
  page.on('console', msg => { if (failsGate(msg)) errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));
  await page.route('https://fonts.googleapis.com/**', r => r.fulfill({contentType: 'text/css', body: ''}));
  await page.goto(url, {waitUntil: 'load'});
  await page.waitForFunction(() => document.querySelector('.suite-menu'), null, {timeout: 60000});
  return {page, errors};
}

function chromeShare(page, selectors) {
  return page.evaluate(sels => {
    const spans = sels.flatMap(sel => [...document.querySelectorAll(sel)])
      .map(el => el.getBoundingClientRect())
      .filter(r => r.height > 0 && r.bottom > 0 && r.top < innerHeight)
      .map(r => [Math.max(r.top, 0), Math.min(r.bottom, innerHeight)])
      .sort((a, b) => a[0] - b[0]);
    let total = 0, end = -Infinity;
    for (const [top, bottom] of spans) {
      if (bottom <= end) continue;
      total += bottom - Math.max(top, end);
      end = bottom;
    }
    return total / innerHeight;
  }, selectors);
}

async function suiteMenus(browser, base) {
  for (const [name, route, grouped] of VIEWS) {
    const {page, errors} = await open(browser, base + route + '?rm=1', {width: 1440, height: 900});
    try {
      const headings = await page.locator('.suite-menu .suite-menu-heading, .suite-menu .suite-menu-labs-hd').allTextContents();
      if (grouped) assert.deepEqual(headings, GROUP_HEADINGS, name + ' suite menu groups');
      else assert.ok(!headings.includes('Start by Goal'), name + ' must keep its original menu');
      assert.equal(await page.locator('#views-panel').count(), 0, name + ' still has the retired #views-panel');
      if (grouped) {
        const goals = await page.locator('.suite-goals a').evaluateAll(as => as.map(a => a.getAttribute('href')));
        assert.match(goals[1], /index\.html\?(?:.*&)?depth=basic.*#ch1$/, name + ' Guided Story opens the Journey in plain mode');
        assert.match(goals[2], /one-token\/index\.html\?(?:.*&)?depth=deep/, name + ' Deep Dive opens the Reader in depth');
      }
      assert.deepEqual(errors, [], name + ' console errors');
    } finally { await page.close(); }
  }
  console.log('Suite menu: grouped on Everyday, Story, Reader, Beamline, Tour and Observatory; Swiss unchanged');
}

async function plainFirstVisit(browser, base) {
  for (const [name, route] of [['Story', ''], ['Reader', 'one-token/']]) {
    const {page} = await open(browser, base + route, {width: 1440, height: 900});
    try {
      assert.equal(await page.locator('body').getAttribute('data-depth'), 'basic', name + ' first visit depth');
      const openLabs = await page.locator('main details.micro-lab[open]').count();
      assert.equal(openLabs, 0, name + ' opens technical labs on first visit');
      await page.goto(base + route + '?depth=deep');
      assert.equal(await page.locator('body').getAttribute('data-depth'), 'deep', name + ' ?depth=deep');
    } finally { await page.close(); }
  }
  {
    const {page} = await open(browser, base, {width: 1440, height: 900});
    try {
      await page.waitForFunction(() => window.__ready, null, {timeout: 60000});
      const plain = page.locator('.ch-head .plain');
      assert.equal(await plain.count(), 6, 'one plain-English callout per Journey chapter');
      assert.ok(await plain.first().isVisible(), 'plain callouts show in plain mode');
      const terms = page.locator('section.chapter .card p button.plain-term');
      assert.ok(await terms.count() >= 12, 'Journey cards carry inline glossary terms');
      const term = terms.first();
      await term.focus();
      assert.ok(await page.locator('#plain-gloss-pop').evaluate(pop => pop.matches(':popover-open')), 'focusing a term shows its definition');
      assert.equal(await term.getAttribute('aria-describedby'), 'plain-gloss-pop', 'the definition describes the focused term');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#plain-gloss-pop').evaluate(pop => pop.matches(':popover-open')), false, 'Escape closes the definition');
      await page.evaluate(() => scrollTo(0, 0));
      await page.click('#storyDepth');
      assert.equal(await plain.first().isVisible(), false, 'Technical mode hides the plain callouts');
    } finally { await page.close(); }
  }
  {
    // On touch the tap's own hover and focus must not undo it: one tap opens, the next closes.
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, reducedMotion: 'reduce'});
    try {
      await page.goto(base, {waitUntil: 'load'});
      await page.waitForFunction(() => window.__ready, null, {timeout: 60000});
      const isOpen = () => page.locator('#plain-gloss-pop').evaluate(pop => pop.matches(':popover-open'));
      const term = page.locator('section.chapter .card p button.plain-term').nth(2);
      await term.evaluate(el => el.scrollIntoView({block: 'center'}));
      await term.tap();
      assert.ok(await isOpen(), 'a tap opens the definition');
      await term.tap();
      assert.equal(await isOpen(), false, 'a second tap closes it');
    } finally { await page.close(); }
  }
  const {page} = await open(browser, base + 'one-token/', {width: 1440, height: 900});
  try {
    await page.click('#depth-btn');
    await page.reload();
    assert.equal(await page.locator('body').getAttribute('data-depth'), 'deep', 'Reader keeps a returning reader in Deep');
    await page.goto(base + 'one-token/?depth=basic');
    assert.equal(await page.locator('body').getAttribute('data-depth'), 'basic', 'Reader ?depth=basic overrides the saved choice');
  } finally { await page.close(); }
  console.log('Story and Reader open in plain mode with plain callouts and an inline glossary; ?depth and the saved Reader choice are honoured');
}

async function everydayPathway(browser, base) {
  for (const viewport of [{width: 1440, height: 900}, {width: 390, height: 844}]) {
    const label = viewport.width + 'x' + viewport.height;
    const {page, errors} = await open(browser, base + 'everyday/?from=story', viewport);
    try {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ' everyday horizontal overflow');
      assert.equal(await page.locator('main > section').count(), 5, label + ' everyday beats');
      for (const section of await page.locator('main > section').all()) {
        assert.ok(await section.locator('button, input, a').count() <= 4, label + ' a beat shows more than 4 controls');
      }
      await assert.doesNotReject(page.locator('.suite-orientation', {hasText: 'sat → Paris'}).waitFor(), label + ' orientation banner');
      if (viewport.width < 768) {
        for (const [name, route] of [['Everyday', 'everyday/?from=story'], ['Story', ''], ['Reader', 'one-token/']]) {
          if (name !== 'Everyday') {
            await page.goto(base + route);
            await page.waitForFunction(() => document.querySelector('.suite-menu'), null, {timeout: 60000});
          }
          const share = await chromeShare(page, CHROME[name]);
          assert.ok(share <= MOBILE_CHROME_LIMIT, `${label} ${name} sticky chrome ${(share * 100).toFixed(1)}%`);
        }
        await page.goto(base + 'everyday/?from=story');
      }
      // Track 01 chrome: beat stepper, narration and Go deeper in one bar.
      assert.equal(await page.locator('#beat-pos').textContent(), 'Start · 4 min', label + ' stepper starts at the opening');
      await page.click('#beat-next');
      await page.waitForFunction(() => document.getElementById('beat-pos').textContent === 'Beat 1 of 5');
      await page.click('.beat-deeper summary');
      assert.equal(await page.locator('.beat-deeper-menu a:visible').count(), 3, label + ' Go deeper offers three routes');
      assert.equal(await page.locator('#deeper-beat').getAttribute('href'), '../one-token/index.html#concept=tokenization', label + ' Go deeper follows the current beat');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.beat-deeper').evaluate(d => d.open), false, label + ' Escape closes Go deeper');
      await page.locator('.suite-orientation button').click();
      assert.equal(await page.locator('.suite-orientation').count(), 0, label + ' banner dismisses');
      await page.click('#guess');
      assert.match(await page.locator('#answer').textContent(), /^In Paris it \S+/, label + ' next-word guess');
      assert.deepEqual(errors, [], label + ' everyday console errors');
    } finally { await page.close(); }
  }
  console.log('Everyday: 5 beats, at most 4 controls each, stepper, narration and Go deeper work, no overflow, banner and guess work, mobile chrome within 15%');
}

// Each beat plays its own demo once its panel is on screen. animate() is counted per beat, so
// the check does not depend on frame timing.
async function everydayArrival(browser, base) {
  for (const motion of ['no-preference', 'reduce']) {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: motion});
    try {
      await page.addInitScript(() => {
        const animate = Element.prototype.animate;
        window.__played = [];
        Element.prototype.animate = function (...args) {
          window.__played.push(this.closest('section')?.id || '');
          return animate.apply(this, args);
        };
      });
      await page.goto(base + 'everyday/', {waitUntil: 'load'});
      await page.waitForFunction(() => document.querySelector('.suite-menu'), null, {timeout: 60000});
      assert.deepEqual(await page.evaluate(() => window.__played), [], motion + ': nothing animates at load');
      for (const id of ['pieces', 'practice', 'clues', 'helpers', 'reply']) {
        await page.locator('#' + id + ' .workbench').evaluate(el => el.scrollIntoView({block: 'center'}));
        await page.waitForFunction(beat => window.__played.includes(beat), id, {timeout: 5000})
          .catch(() => assert.fail(motion + ': ' + id + ' did not play its demo on arrival'));
      }
    } finally { await page.close(); }
  }
  console.log('Everyday: each beat plays its demo on arrival, with and without reduced motion');
}

// A fake voice keeps narration checks independent of the runner's text-to-speech.
async function everydayNarration(browser, base) {
  for (const failing of [false, true]) {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'});
    try {
      await page.addInitScript(fails => {
        const voice = {
          current: null,
          speak(utterance) {
            this.current = utterance;
            if (fails) setTimeout(() => utterance.onerror?.({error: 'synthesis-failed'}), 0);
          },
          cancel() {
            const utterance = this.current;
            this.current = null;
            utterance?.onerror?.({error: 'canceled'});
          },
          getVoices: () => []
        };
        Object.defineProperty(window, 'speechSynthesis', {value: voice, configurable: true});
      }, failing);
      await page.goto(base + 'everyday/', {waitUntil: 'load'});
      await page.waitForFunction(() => document.querySelector('.suite-menu'), null, {timeout: 60000});
      const button = page.locator('#beat-narrate');
      await button.click();
      if (failing) {
        await page.waitForFunction(() => document.getElementById('beat-narrate').disabled);
        assert.equal(await button.textContent(), 'Narration unavailable', 'a device without a voice says so');
      } else {
        assert.equal(await button.textContent(), 'Stop narration', 'narration starts');
        await button.click();
        assert.equal(await button.textContent(), 'Play narration', 'narration stops');
      }
    } finally { await page.close(); }
  }
  console.log('Everyday narration starts, stops, and reports a device without a voice');
}

// The 3D stage follows each beat and stays inside the Reader's spatial budget.
const STAGE_CALLS = 150, STAGE_TRIANGLES = 320000;
async function everydayStages(browser, base) {
  for (const viewport of [{width: 1440, height: 900}, {width: 390, height: 844}]) {
    const {page, errors} = await open(browser, base + 'everyday/', viewport);
    try {
      for (const id of ['pieces', 'practice', 'clues', 'helpers', 'reply']) {
        await page.locator('#' + id).evaluate(section => scrollTo(0, section.getBoundingClientRect().top + scrollY - innerHeight * 0.1 + (section.offsetHeight - innerHeight * 0.9) * 0.5));
        await page.waitForFunction(beat => document.querySelector('#' + beat + ' .spine-stage-slot').classList.contains('is-live')
          && window.__everyday.stage.frames > 0 && !window.__everyday.stage.moving, id, {timeout: 20000});
        const stats = await page.evaluate(() => window.__everyday.stage);
        const label = viewport.width + ' ' + id;
        assert.equal(stats.failed, false, label + ' stage failed to load');
        assert.equal(stats.engine, 'spatial', label + ' stage engine');
        assert.ok(stats.calls < STAGE_CALLS, `${label} draw calls ${stats.calls}`);
        assert.ok(stats.triangles < STAGE_TRIANGLES, `${label} triangles ${stats.triangles}`);
      }
      assert.deepEqual(errors, [], viewport.width + ' everyday stage console errors');
    } finally { await page.close(); }
  }
  console.log('Everyday 3D stages: each beat goes live in the spatial engine within the draw-call and triangle budget at 1440 and 390');
}

async function verifyNavigation(browser, base) {
  await suiteMenus(browser, base);
  await plainFirstVisit(browser, base);
  await everydayPathway(browser, base);
  await everydayArrival(browser, base);
  await everydayNarration(browser, base);
  await everydayStages(browser, base);
}

module.exports = {verifyNavigation};
