'use strict';
// Unit tests for the studio finish's pure helpers (tier choice and tier table).
const test = require('node:test');
const assert = require('node:assert/strict');
const StageFinish = require('../shared/stage-finish.js');

test('software renderers and the low tier keep the direct render', () => {
  assert.equal(StageFinish.resolveTier({ quality: 'high', software: true }), 'off');
  assert.equal(StageFinish.resolveTier({ quality: 'low', software: false }), 'off');
});

test('hardware renderers follow the pool quality tier', () => {
  assert.equal(StageFinish.resolveTier({ quality: 'high', software: false }), 'high');
  assert.equal(StageFinish.resolveTier({ quality: 'medium', software: false }), 'medium');
  assert.equal(StageFinish.resolveTier({}), 'high');
});

test('?finish= overrides the automatic choice in both directions', () => {
  assert.equal(StageFinish.resolveTier({ quality: 'high', param: 'off' }), 'off');
  assert.equal(StageFinish.resolveTier({ quality: 'low', software: true, param: 'medium' }), 'medium');
  assert.equal(StageFinish.resolveTier({ quality: 'high', param: 'bogus' }), 'high');
});

test('medium is cheaper than high and every tier stays subtle', () => {
  const { high, medium } = StageFinish.TIERS;
  assert.ok(medium.glowMips < high.glowMips);
  assert.ok(medium.aoRadius <= high.aoRadius && medium.aoStrength <= high.aoStrength);
  for (const tier of [high, medium]) {
    assert.ok(tier.glowMips >= 1 && tier.glowMips <= 4);
    assert.ok(tier.aoStrength > 0 && tier.aoStrength < 1);
    assert.ok(!('vignette' in tier) && tier.grain <= 0.012, 'pale scenes take no vignette and only a light dither');
    assert.ok(Object.isFrozen(tier));
  }
});

test('create() declines without WebGL2 so the pool falls back to the direct render', () => {
  assert.equal(StageFinish.create(null, null), null);
  assert.equal(StageFinish.create({}, { capabilities: { isWebGL2: false } }), null);
  const noFloat = { capabilities: { isWebGL2: true }, extensions: { has: () => false } };
  assert.equal(StageFinish.create({}, noFloat), null);
});
