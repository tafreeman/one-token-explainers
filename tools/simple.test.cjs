'use strict';
// Unit tests for the simplified single-entry 3-path + Appendix architecture, design-system tokens,
// offline UMD narration manifests, Deep expandable details, Appendix targets, and legacy redirects.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const TokenSpec = require('../shared/token-spec.js');
const DeepDetails = require('../shared/engine/deep-details.js');
const quickMan = require('../shared/narration/manifests/quick.js');
const storyMan = require('../shared/narration/manifests/story.js');
const deepMan = require('../shared/narration/manifests/deep.js');
const everydayMan = require('../shared/narration/manifests/everyday.js');
const { createApp } = require('../server.js');

test('design-system token spec exposes sat & Paris presets and supports arbitrary token swapping', () => {
  assert.equal(TokenSpec.PRESETS.sat.word, 'sat');
  assert.equal(TokenSpec.PRESETS.sat.id, 3825);
  assert.equal(TokenSpec.PRESETS.paris.word, 'Paris');
  assert.equal(TokenSpec.PRESETS.paris.id, 11111);

  assert.equal(TokenSpec.rewriteLabel('“ Paris” · ID 11111', 'sat'), '“ sat” · ID 3825');
  assert.equal(TokenSpec.rewriteLabel('“ Paris” · ID 11111', 'paris'), '“ Paris” · ID 11111');

  const custom = TokenSpec.resolve({ word: 'Tokyo', id: 25610 });
  assert.equal(custom.word, 'Tokyo');
  assert.equal(custom.spaced, ' Tokyo');
  assert.equal(TokenSpec.rewriteLabel('“ Paris” · ID 11111', custom), '“ Tokyo” · ID 25610');
});

test('all four unified UMD manifests are monotonic, forward-only, and every MP3 exists on disk', () => {
  assert.equal(quickMan.clips.length, 20);
  assert.equal(storyMan.clips.length, 33);
  assert.equal(deepMan.clips.length, 48);
  assert.equal(everydayMan.clips.length, 6);

  assert.equal(quickMan.token, 'sat');
  assert.equal(storyMan.token, 'sat');
  assert.equal(deepMan.token, 'paris');
  assert.equal(everydayMan.token, 'paris');

  // Quick has zero Training Line rewind stops
  assert.ok(quickMan.clips.every((c) => !/^tl-\d/.test(c.id) && !/^tl-\d/.test(c.from || '')));

  // Deep stages are non-decreasing across all 12 stages and include all 3 supplements
  let prevStage = 0;
  for (const c of deepMan.clips) {
    assert.ok(c.stage >= prevStage, `Deep stage regressed at ${c.id}: ${c.stage} < ${prevStage}`);
    prevStage = c.stage;
  }
  const deepIds = new Set(deepMan.clips.map((c) => c.id));
  for (const sup of ['3f-classifiers', '6b-tool', '6c-draft']) {
    assert.ok(deepIds.has(sup), `Deep includes supplement ${sup}`);
  }

  for (const man of [quickMan, storyMan, deepMan, everydayMan]) {
    for (const c of man.clips) {
      const abs = path.join(ROOT, c.src);
      assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 500, `Missing/empty MP3: ${c.src}`);
      assert.ok(Array.isArray(c.cues) && c.cues.length > 0, `Missing cues: ${man.track}/${c.id}`);
    }
  }
});

test('DeepDetails provides all 43 engineering steps, 19 primary citations, 25 augmented-math tooltips, and 26 glossary terms', () => {
  assert.equal(Object.keys(DeepDetails.steps).length, 43);
  assert.equal(DeepDetails.sources.length, 19);
  assert.equal(DeepDetails.eqSpecs.length, 25);
  assert.ok(DeepDetails.glossary.length >= 25);
  assert.ok(DeepDetails.steps['7.3'].specs.some((s) => s.rep));
  assert.ok(DeepDetails.steps['7.3'].lab.id === 'moe');
});

test('every Appendix link in root index.html resolves on disk (file://-safe) and returns HTTP 200', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appendix = html.match(/<section class="appendix"[\s\S]*?<\/section>/)[0];
  const hrefs = [...appendix.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length >= 10, `expected >=10 Appendix links, got ${hrefs.length}`);

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();

  try {
    for (const href of hrefs) {
      assert.ok(!href.includes('README.md'), `broken README.md link: ${href}`);
      const cleanPath = href.replace(/^\.\//, '').split(/[?#]/)[0];
      assert.ok(cleanPath.endsWith('.html'), `file://-safe explicit .html target required: ${href}`);
      assert.ok(fs.existsSync(path.join(ROOT, cleanPath)), `Appendix target missing on disk: ${cleanPath}`);
      const res = await fetch(`http://127.0.0.1:${port}/${cleanPath}`);
      assert.equal(res.status, 200, `Appendix target returned ${res.status}: /${cleanPath}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('all 11 legacy redirect stubs point in a single hop to valid file://-safe HTML targets', () => {
  const stubs = [
    'simple/index.html',
    'journey-story/index.html',
    'one-token/index.html',
    'end-to-end-swiss/index.html',
    'end-to-end-beamline/index.html',
    'journey-tour/index.html',
    'one-token-end-to-end/index.html',
    'one-tokens-journey/index.html',
    'one-tokens-journey/one-token-journey-3d.html',
    'one-tokens-journey/tour-v4.html',
    'one-tokens-journey/obs-core.html',
  ];
  for (const rel of stubs) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const m = html.match(/<meta http-equiv="refresh" content="0; url=([^"]+)">/);
    assert.ok(m, `${rel} has meta refresh`);
    const targetFile = m[1].split(/[?#]/)[0];
    assert.ok(targetFile.endsWith('.html'), `${rel} targets explicit .html file (${m[1]})`);
    const resolved = path.resolve(path.dirname(path.join(ROOT, rel)), targetFile);
    assert.ok(fs.existsSync(resolved), `${rel} target exists: ${resolved}`);
    // No double-hop to another stub
    assert.ok(!/journey-story|end-to-end-swiss|journey-tour/.test(targetFile), `${rel} avoids double hop (${m[1]})`);
  }
});

test('the Reader stub keeps #s-N and #step-S.T so legacy Reader links reach their Deep stage', () => {
  const html = fs.readFileSync(path.join(ROOT, 'one-token/index.html'), 'utf8');
  const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const run = (search, hash) => {
    let replaced = null;
    vm.runInNewContext(src, { URLSearchParams, location: { search, hash, replace: (u) => { replaced = u; } } });
    return replaced;
  };
  assert.equal(run('', '#step-7.3'), '../index.html#step-7.3');
  assert.equal(run('?from=tour&pos=17', '#step-7.5'), '../index.html?from=tour&pos=17#step-7.5');
  assert.equal(run('', '#s-7'), '../index.html#s-7');
  assert.equal(run('', '#whatever'), '../index.html#deep');
  assert.equal(run('', ''), '../index.html#deep');
});
