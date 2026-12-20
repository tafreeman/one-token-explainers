const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const spec = require('../shared/model-spec.js');
const root = path.resolve(__dirname, '..');

test('spec renders V4 facts, words and thousands formatting', () => {
  assert.equal(spec.render('Route to {experts.active} of {experts.routed} experts'), 'Route to 6 of 384 experts');
  assert.equal(spec.render('{layers|words} / {layers|Words} / {width|fmt}'), 'sixty-one / Sixty-one / 7,168');
  assert.equal(spec.words(7168), 'seven thousand, one hundred and sixty-eight');
  assert.throws(() => spec.get('nope'), /unknown fact/);
});

test('spec is deeply frozen and every fact has provenance and source', () => {
  assert.ok(Object.isFrozen(spec.spec.experts.routed));
  const walk = (n) => (n && 'value' in n ? [n] : Object.values(n).flatMap(walk));
  for (const f of walk(spec.spec)) {
    assert.ok(['documented', 'illustrative'].includes(f.provenance));
    assert.ok(f.source.length > 0);
  }
});

function loadManifest(s) {
  const ctx = { window: { OneTokenModelSpec: s, ReaderNarration: {}, ConceptRegistry: { resolve: () => null } } };
  vm.runInNewContext(readFileSync(path.join(root, 'shared/engine/stops-manifest.js'), 'utf8'), ctx);
  return ctx.window.ReaderManifest;
}

test('a changed spec flags the right narration clips and manifest labels', async () => {
  const { staleClips } = await import('./narration-templates.mjs');
  assert.deepEqual(staleClips(), []);
  const next = spec.with({ layers: 62, 'experts.routed': 256 });
  const clips = staleClips(next).map((s) => s.clip).sort();
  assert.deepEqual(clips, ['deep/5e', 'deep/5f', 'deep/p2', 'quick/key-17-router', 'quick/key-18-layers', 'story/17-router', 'story/18-layers']);
  const titles = (m) => Object.fromEntries(m.stops.filter((s) => ['7.3', '7.4'].includes(s.id)).map((s) => [s.id, s.title]));
  assert.deepEqual(titles(loadManifest(spec)), { '7.3': 'Route to 6 of 384 experts', '7.4': 'Add back, sixty-one times' });
  assert.deepEqual(titles(loadManifest(next)), { '7.3': 'Route to 6 of 256 experts', '7.4': 'Add back, sixty-two times' });
  assert.equal(loadManifest(spec.with({ width: 4096 })).stages[6].tokenForm, 'vector · float[4,096]');
});

test('stops-manifest fails clearly when the spec script is missing', () => {
  const ctx = { window: { ReaderNarration: {}, ConceptRegistry: {} } };
  assert.throws(() => vm.runInNewContext(readFileSync(path.join(root, 'shared/engine/stops-manifest.js'), 'utf8'), ctx), /model-spec\.js must load before/);
});

test('a width change flags every clip that speaks the width', async () => {
  const { staleClips } = await import('./narration-templates.mjs');
  const clips = staleClips(spec.with({ width: 4096 })).map((s) => s.clip).sort();
  assert.deepEqual(clips, ['deep/5a', 'quick/key-13-embed', 'story/13-embed']);
});
