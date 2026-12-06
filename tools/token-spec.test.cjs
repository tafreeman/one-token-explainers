'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const TokenSpec = require('../shared/token-spec.js');

test('a custom token the tokenizer never saw does not wear the sat token ID', () => {
  const t = TokenSpec.resolve('aardvark');
  assert.equal(t.word, 'aardvark');
  assert.equal(t.idKnown, false, 'its ID is a layout stand-in, not a real one');
  assert.equal(TokenSpec.rewriteLabel('“ Paris” · ID 11111', t), '“ aardvark” · ID —', 'labels show no invented ID');
  assert.equal(TokenSpec.rewriteLabel('ID 11111', t).includes('3825'), false);
});

test('presets and tokens with a known ID keep a real ID in labels', () => {
  assert.notEqual(TokenSpec.resolve('sat').idKnown, false);
  assert.equal(TokenSpec.rewriteLabel('ID 11111', 'sat'), 'ID 3825');
  const known = TokenSpec.create({ word: 'aardvark', id: 42 });
  assert.equal(known.idKnown, true);
  assert.equal(TokenSpec.rewriteLabel('ID 11111', known), 'ID 42');
  assert.equal(TokenSpec.rewriteLabel('ID 11111', 'paris'), 'ID 11111', 'the Paris identity is unchanged');
});
