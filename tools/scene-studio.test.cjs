'use strict';
// Unit tests for the studio scene's pure helpers and its beat table. The WebGL scene itself is
// exercised by the browser gates; this file needs neither THREE nor a DOM.
const test = require('node:test');
const assert = require('node:assert/strict');
const Studio = require('../shared/engine/scene-studio.js');
const ModelSpec = require('../shared/model-spec.js');
const TokenSpec = require('../shared/token-spec.js');

const IDS = ['embed', 'attend', 'compressed', 'residual', 'route', 'stack', 'predict', 'frozen'];

test('module requires cleanly in node without THREE or a DOM', () => {
  assert.equal(typeof window, 'undefined');
  assert.equal(typeof Studio.create, 'function');
  assert.ok(Object.isFrozen(Studio));
});

test('BEATS lists the eight beats in order', () => {
  assert.deepEqual(Studio.BEATS.map((b) => b.id), IDS);
  assert.ok(Object.isFrozen(Studio.BEATS));
  Studio.BEATS.forEach((b) => { assert.ok(Object.isFrozen(b)); assert.ok(Object.isFrozen(b.tags)); });
});

test('pins are short concept labels with no digits', () => {
  for (const b of Studio.BEATS) {
    assert.ok(b.pin.length > 0 && b.pin.length <= 28, `${b.id} pin "${b.pin}" is ${b.pin.length} chars`);
    assert.ok(!/\d/.test(b.pin), `${b.id} pin has a digit`);
  }
  assert.equal(new Set(Studio.BEATS.map((b) => b.pin)).size, Studio.BEATS.length, 'pins are unique');
});

test('every tag says illustrative, and the beats that show invented values carry one', () => {
  for (const b of Studio.BEATS) b.tags.forEach((tag) => assert.match(tag, /illustrative/));
  for (const id of ['embed', 'attend', 'route', 'predict']) {
    assert.ok(Studio.BEATS.find((b) => b.id === id).tags.length >= 1, `${id} needs a tag`);
  }
});

test('the causal mask never links forward', () => {
  for (const n of [1, 2, 6, 7]) {
    const m = Studio.causalMask(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) assert.equal(m[i][j], j <= i);
  }
  for (const f of [0, 2, 5]) {
    const links = Studio.causalLinks(f);
    assert.ok(links.every((j) => j <= f));
    assert.deepEqual(links, Array.from({ length: f + 1 }, (_, j) => j));
  }
});

test('attention weights cover only itself and earlier tokens and sum to one', () => {
  for (const focus of [0, 2, 5]) {
    const w = Studio.attnWeights(focus, 3825);
    assert.equal(w.length, focus + 1);
    assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
    assert.ok(w.every((x) => x > 0));
  }
});

test('the expert pick is the active count of distinct ids in range, for the spec and for any seed', () => {
  const total = ModelSpec.get('experts.routed'), active = ModelSpec.get('experts.active');
  for (const seed of [0, 1, 3825, 11111, 987654321]) {
    const pick = Studio.pickExperts(seed, total, active);
    assert.equal(pick.length, active);
    assert.equal(new Set(pick).size, active);
    assert.ok(pick.every((id) => Number.isInteger(id) && id >= 0 && id < total));
    assert.deepEqual(pick, Studio.pickExperts(seed, total, active), 'deterministic for one seed');
  }
  assert.deepEqual(Studio.pickExperts(1, 3, 99).length, 3, 'never more than exist');
});

test('vocabulary scores rank descending with one clear winner', () => {
  const s = Studio.vocabScores(56, 11111);
  assert.equal(s.length, 56);
  for (let i = 1; i < s.length; i++) assert.ok(s[i] <= s[i - 1]);
  assert.ok(s[0] > s[1] * 1.4, 'the winner clears the field');
});

test('token info follows the tracked token and keeps later words out of the prefix', () => {
  const sat = Studio.tokenInfo('sat', TokenSpec);
  assert.equal(sat.word, 'sat');
  assert.deepEqual(sat.words, ['The', 'cat', 'sat']);
  assert.deepEqual(sat.future, ['on', 'the', 'mat']);
  assert.equal(sat.next, ' on');
  const paris = Studio.tokenInfo({ word: 'Paris', spaced: ' Paris', id: 11111 }, TokenSpec);
  assert.equal(paris.words.at(-1), 'Paris');
  assert.equal(paris.words.length, paris.f + 1);
  assert.deepEqual(paris.future, ['.'], 'with nothing after it, the next token stands in as the hidden future');
  assert.notEqual(sat.key, paris.key);
});

test('create() declines clearly when THREE is unusable instead of drawing nothing', () => {
  assert.throws(() => Studio.create({}, {}, null));
});
