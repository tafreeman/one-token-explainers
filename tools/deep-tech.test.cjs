'use strict';
// Deep's Technical reading: the generator cuts cue text from the drawer prose, so these tests pin its failure modes and its timing.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const loadBuilder = () => import(pathToFileURL(path.join(__dirname, 'build-deep-tech.mjs')).href);

test('every spoken step rebuilds its drawer prose exactly', async () => {
  const { SPOKEN, stepCues } = await loadBuilder();
  const { steps } = require('../shared/engine/deep-details.js');
  for (const id of Object.keys(SPOKEN)) {
    const pieces = stepCues(id, steps[id].prose);
    assert.equal(pieces.map((p) => p.d).join(' '), steps[id].prose, `step ${id}`);
    assert.ok(pieces.length >= 1 && pieces.length <= 4, `step ${id} has ${pieces.length} cues`);
  }
});

test('a cue start that is missing, repeated or out of order is rejected', async () => {
  const { stepCues } = await loadBuilder();
  const prose = 'Alpha one. Beta two. Alpha three.';
  assert.throws(() => stepCues('x', prose, [{ from: 'Alpha', s: 'a' }]), /must appear once/);
  assert.throws(() => stepCues('x', prose, [{ from: 'Gamma', s: 'a' }]), /must appear once/);
  assert.throws(() => stepCues('x', prose, [{ from: 'Beta', s: 'a' }, { from: 'Alpha one', s: 'b' }]), /start at the prose|run in order/);
  assert.throws(() => stepCues('x', prose, [{ from: 'Alpha one', s: 'a' }, { from: 'Beta', s: 'b' }, { from: 'Alpha three', s: 'c' }, { from: 'Alpha one', s: 'd' }]), /must appear once|run in order/);
  assert.deepEqual(stepCues('x', prose, [{ from: 'Alpha one', s: 'a' }, { from: 'Beta', s: 'b' }, { from: 'Alpha three', s: 'c' }]).map((p) => p.d), ['Alpha one.', 'Beta two.', 'Alpha three.']);
});

test('timing follows the spoken words at 150 words a minute', async () => {
  const { build, WORDS_PER_MINUTE } = await loadBuilder();
  assert.equal(WORDS_PER_MINUTE, 150);
  const words = (s) => s.trim().split(/\s+/).length;
  for (const [id, clip] of Object.entries(build().clips)) {
    let spoken = 0;
    clip.cues.forEach((cue) => {
      assert.equal(cue.t, Math.round((spoken / 2.5) * 10) / 10, `${id}: cue start`);
      spoken += words(cue.s);
    });
    assert.equal(clip.dur, Math.round((spoken / 2.5) * 10) / 10, `${id}: duration`);
  }
});

test('the technical reading adds no audio and leaves the narration scripts alone', () => {
  const tech = require('../shared/narration/tech-deep.js');
  const deep = require('../shared/narration/scripts/deep.json');
  assert.ok(Object.keys(tech.clips).length > 0);
  assert.ok(deep.clips.every((clip) => !('tech' in clip)), 'no tech block in deep.json');
  assert.ok(Object.values(tech.clips).every((clip) => !('src' in clip)), 'no audio file is named');
});
