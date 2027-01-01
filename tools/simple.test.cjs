'use strict';
// Unit tests for the simplified single-entry 3-path + Appendix architecture, design-system tokens,
// offline UMD narration manifests, Deep expandable details, Appendix targets, and legacy redirects.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const TokenSpec = require('../shared/token-spec.js');
const GlossaryData = require('../shared/glossary-data.js');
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

// Where a legacy URL lands: the final redirect target after the stub's inline script runs (null if it never redirects).
function stubTarget(rel, search, hash) {
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  let replaced = null;
  vm.runInNewContext(src, { URLSearchParams, location: { search, hash, replace: (u) => { replaced = u; } } });
  return replaced;
}

test('the Tour stub opens #stop-N at the matching Story stop and keeps rm/token', () => {
  const run = (search, hash) => stubTarget('journey-tour/index.html', search, hash);
  assert.equal(run('?rm=1', '#stop-17'), '../index.html?rm=1#step-17');
  assert.equal(run('', '#stop-14'), '../index.html#step-14');
  assert.equal(run('?token=paris', '#stop-1'), '../index.html?token=paris#step-1');
  assert.equal(run('', '#stop-30'), '../index.html#step-30');
  // Out-of-range or unknown positions start Story instead of clamping to an end or throwing.
  for (const hash of ['#stop-0', '#stop-31', '#stop-999', '#stop-', '#stop-x', '#whatever', '']) {
    assert.equal(run('?rm=1', hash), '../index.html?rm=1#story', `Tour ${hash || '(none)'} starts Story`);
  }
  assert.equal(run('?mode=flythrough', ''), '../shared/obs-core.html?mode=flythrough');
  assert.equal(run('?lab=moe', '#stop-17'), '../labs/index.html?lab=moe');
  assert.equal(run('', '#concept=moe-router'), '../labs/index.html#concept=moe-router');
});

test('the Story stub keeps #chN and #step-N with the query, and starts Story for anything else', () => {
  const run = (search, hash) => stubTarget('journey-story/index.html', search, hash);
  assert.equal(run('?rm=1', '#ch4'), '../index.html?rm=1#ch4');
  assert.equal(run('', '#step-13'), '../index.html#step-13');
  assert.equal(run('?rm=1', '#step-999'), '../index.html?rm=1#story');
  assert.equal(run('', '#step-0'), '../index.html#story');
  assert.equal(run('', '#bogus'), '../index.html#story');
  assert.equal(run('', ''), '../index.html#story');
  assert.equal(run('?tour=key&rm=1', ''), '../index.html?tour=key&rm=1#quick');
});

test('the Beamline stub opens ?beat= and ?pos= in Deep and keeps the rest of the query', () => {
  const run = (search, hash = '') => stubTarget('end-to-end-beamline/index.html', search, hash);
  assert.equal(run('?beat=5e'), '../index.html#beat-5e');
  assert.equal(run('?beat=5E&rm=1'), '../index.html?rm=1#beat-5e');
  assert.equal(run('?from=reader&pos=7.3&fromLabel=Step+7.3&beat=5e'), '../index.html?from=reader&pos=7.3&fromLabel=Step+7.3#beat-5e');
  // Reader links without a beat carry only the written step.
  assert.equal(run('?from=reader&pos=7.3'), '../index.html?from=reader&pos=7.3#step-7.3');
  // Unusable positions start Deep.
  for (const search of ['?beat=%3Cscript%3E', '?beat=', '?pos=abc', '?pos=7.3.1', '?beat=' + 'a'.repeat(30), '']) {
    assert.match(run(search), /#deep$/, `Beamline ${search || '(none)'} starts Deep`);
  }
  assert.equal(run('?lab=moe'), '../labs/index.html?lab=moe');
  assert.equal(run('', '#concept=moe-router'), '../labs/index.html#concept=moe-router');
});

test('the Swiss and one-token-end-to-end stubs open #s-N and #step-S.N in Deep, with the query', () => {
  for (const rel of ['end-to-end-swiss/index.html', 'one-token-end-to-end/index.html']) {
    const run = (search, hash) => stubTarget(rel, search, hash);
    assert.equal(run('', '#s-7'), '../index.html#s-7', rel);
    assert.equal(run('?rm=1&token=paris', '#s-12'), '../index.html?rm=1&token=paris#s-12', rel);
    assert.equal(run('', '#step-4.2'), '../index.html#step-4.2', rel);
    assert.equal(run('', '#step-7.3'), '../index.html#step-7.3', rel);
    // Unknown or out-of-range positions start Deep.
    for (const hash of ['#s-0', '#s-13', '#s-99', '#step-0.1', '#step-13.1', '#step-99.9', '#step-7', '#whatever', '']) {
      assert.equal(run('?rm=1', hash), '../index.html?rm=1#deep', `${rel} ${hash || '(none)'} starts Deep`);
    }
    assert.equal(run('?g=120', '#concept=moe'), '../labs/index.html#concept=moe', rel);
  }
});

test('the Reader stub still forwards #s-N and #step-S.T with its query (regression for the shared Deep mapping)', () => {
  assert.equal(stubTarget('one-token/index.html', '?rm=1', '#step-4.2'), '../index.html?rm=1#step-4.2');
  assert.equal(stubTarget('one-tokens-journey/index.html', '?rm=1', '#story'), '../index.html?rm=1#story');
});

test('shared/glossary-data.js exports 26 structured entries with exact DeepDetails.glossary parity and loads before deep-details', () => {
  assert.ok(Array.isArray(GlossaryData));
  assert.equal(GlossaryData.length, 26);
  assert.deepEqual(DeepDetails.glossary, GlossaryData);
  for (const entry of GlossaryData) {
    assert.equal(typeof entry.term, 'string');
    assert.ok(entry.term.length > 0);
    assert.equal(typeof entry.definition, 'string');
    assert.ok(entry.definition.length > 0);
    assert.ok(entry.group === 'Plain language' || entry.group === 'Technical', `unexpected group: ${entry.group}`);
  }
  const rootHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(rootHtml.includes('<script src="./shared/glossary-data.js"></script>'), 'index.html loads shared/glossary-data.js');
  const srcHtml = fs.readFileSync(path.join(ROOT, 'sources/index.html'), 'utf8');
  const gIdx = srcHtml.indexOf('<script src="../shared/glossary-data.js"></script>');
  const dIdx = srcHtml.indexOf('<script src="../shared/engine/deep-details.js"></script>');
  assert.ok(gIdx >= 0 && gIdx < dIdx, 'sources/index.html loads glossary-data.js before deep-details.js');
});
