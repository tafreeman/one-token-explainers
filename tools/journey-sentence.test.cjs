'use strict';

// The Journey follows the token " sat" in "The cat sat on the mat". Drawings show the whole sentence around it, so
// " on" appears as the real word after "sat" (a later token), never as the token being tracked. These checks pin that
// reading to the token spec so a drawing cannot drift from it, and tie the spec's IDs to the shipped tokenizer.
const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
globalThis.DeepSeekBPE = require('../shared/bpe-merges.js');
const lab = require('../shared/micro-labs.js');
const TokenSpec = require('../shared/token-spec.js');

const SAT = TokenSpec.PRESETS.sat;
const drawings = readFileSync(path.join(__dirname, '..', 'shared', 'journey-drawings.js'), 'utf8');

test('every sentence strip in the drawings is the sat sentence, with the tracked slot at the focus index', () => {
  const found = [...drawings.matchAll(/\b(LB|PL|KVL|CL|TK)\s*=\s*\[((?:'[^']*'\s*,?\s*)+)\]/g)]
    .map(m => ({ name: m[1], words: [...m[2].matchAll(/'([^']*)'/g)].map(w => w[1]) }));
  assert.ok(found.length > 0, 'the strips were found');
  for (const { name, words } of found) {
    words.forEach((w, i) => {
      if (w === '') assert.equal(i, SAT.focusIndex, `${name}: only the tracked slot may be blank`);
      else assert.equal(w, SAT.words[i], `${name}[${i}] follows the sentence "${SAT.sentence}"`);
    });
  }
});

test('the tower drawing names the real next word after the tracked token', () => {
  const label = drawings.match(/real next token “([^”]*)”/);
  assert.ok(label, 'the loss label is present');
  assert.equal(label[1], SAT.nextWord);
  assert.equal(SAT.words[SAT.focusIndex + 1], SAT.nextWord.trim());
});

test('token-spec IDs and pieces match the shipped DeepSeek tokenizer', () => {
  const decode = id => new TextDecoder().decode(Uint8Array.from(lab.pieces[id]));
  for (const spec of Object.values(TokenSpec.PRESETS)) {
    const text = spec.key === 'sat' ? spec.sentence.split(' ').slice(0, spec.bpeIds.length).join(' ') : 'is in Paris.';
    const { ids } = lab.tokenize(text);
    assert.deepEqual([...spec.bpeIds], ids, `${spec.key}: bpeIds`);
    assert.deepEqual(ids.map(decode), [...spec.bpeSample], `${spec.key}: bpeSample keeps leading spaces`);
    assert.equal(ids[spec.key === 'sat' ? spec.focusIndex : 2], spec.id, `${spec.key}: the tracked token's ID`);
  }
});
