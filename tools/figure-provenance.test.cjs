// Every figure a path shows carries a provenance chip, and its note tracks the model spec.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (f) => readFileSync(path.join(root, f), 'utf8');
const spec = require('../shared/model-spec.js');
const prov = require('../shared/figure-provenance.js');
const CM = require('../shared/concept-map.js');

const NOTE_MAX = prov.NOTE_MAX;
const KIND_NAMES = Object.keys(prov.KINDS);

function loadDrawings() {
  const win = {};
  const fakeEl = { classList: { toggle() {} }, setAttribute() {}, style: { setProperty() {} } };
  vm.runInNewContext(read('shared/journey-drawings.js'), {
    window: win, document: { documentElement: fakeEl }, location: { search: '' },
    matchMedia: () => ({ matches: false, addEventListener() {} }), URLSearchParams, console,
  });
  return win.JourneyDrawings;
}
function loadNarration() {
  const win = {};
  for (const k of ['quick', 'story', 'deep']) vm.runInNewContext(read(`shared/narration/manifests/${k}.js`), { window: win });
  return win.OneTokenNarration;
}
// The Studio maps live in index.html's inline script; read them from source so the test tracks the page.
function studioMap(name) {
  const m = new RegExp('const ' + name + String.raw` = Object\.freeze\((\{[^}]*\})\)`).exec(read('index.html'));
  assert.ok(m, name + ' is declared in index.html');
  return vm.runInNewContext('(' + m[1] + ')');
}
const STUDIO_STORY = studioMap('STUDIO_STORY');
const STUDIO_DEEP = studioMap('STUDIO_DEEP');
const JD = loadDrawings();
const NAR = loadNarration();

// Mirrors index.html stepForStop() and journeyStop(): the figure each Quick/Story stop shows.
function stepForStop(si) {
  for (const id of JD.stops[si].ids) {
    const lesson = CM.COMPONENTS[id] && CM.COMPONENTS[id].lesson;
    if (lesson) return lesson.includes('.') ? lesson : lesson + '.1';
  }
  return null;
}
function journeyVis(c, withBands) {
  const id = c.from || c.id;
  const m = /^(?:key-)?(\d{2})-/.exec(id);
  const n = m ? +m[1] : null;
  if (id === 'release-gate') return { mode: '2d', gate: true };
  if (n === 0) return { mode: 'bridge', bridge: 'b0t' };
  if (n === 31) return { mode: 'bridge', bridge: 'b67' };
  const si = c.stop != null ? c.stop : n - 1;
  const step = withBands && si >= 12 ? stepForStop(si) : null;
  const sb = STUDIO_STORY[id];
  return { mode: '2d', ch: JD.stops[si].ch, band: step ? { stepId: step, ...(sb ? { engine: 'studio', studioBeat: sb } : {}) } : null };
}
const deepVis = (c) => STUDIO_DEEP[c.id]
  ? { mode: '3d', engine: 'studio', studioBeat: STUDIO_DEEP[c.id], stepId: c.stepId, beat: c.beat || c.id }
  : { mode: '3d', engine: c.engine || 'diagram', stepId: c.stepId, beat: c.beat || c.id };

const FIGURES = [
  ...NAR.quick.clips.map((c) => ['quick/' + c.id, journeyVis(c, false)]),
  ...NAR.story.clips.map((c) => ['story/' + c.id, journeyVis(c, true)]),
  ...NAR.deep.clips.map((c) => ['deep/' + c.id, deepVis(c)]),
];

test('every figure on every path resolves to a chip with a short rendered note', () => {
  assert.ok(FIGURES.length > 90, 'all three paths enumerated');
  const missing = FIGURES.filter(([, v]) => !prov.resolve(v, spec)).map(([id]) => id);
  assert.deepEqual(missing, [], 'figures without provenance');
  for (const [id, v] of FIGURES) {
    const r = prov.resolve(v, spec);
    assert.ok(KIND_NAMES.includes(r.kind), id);
    assert.ok(r.note.length > 0 && r.note.length <= NOTE_MAX, `${id} note is ${r.note.length} chars`);
    assert.ok(!/[{}]/.test(r.note), `${id} note has an unrendered placeholder`);
  }
});

test('every table entry has a known kind, a note, and placeholders the spec can render', () => {
  for (const [group, table] of Object.entries(prov.FIGURES)) {
    for (const [key, e] of Object.entries(table)) {
      assert.ok(KIND_NAMES.includes(e.kind), `${group}.${key} kind ${e.kind}`);
      assert.doesNotThrow(() => spec.render(e.note), `${group}.${key}`);
      assert.ok(spec.render(e.note).length <= NOTE_MAX, `${group}.${key} note is too long`);
    }
  }
});

test('notes state spec facts through placeholders, so a new model updates them', () => {
  const literal = /\b61\b|\b384\b|7,168|\b7168\b|129,280|\b129280\b|1\.6T|\b49B\b/;
  for (const [group, table] of Object.entries(prov.FIGURES)) {
    for (const [key, e] of Object.entries(table)) assert.ok(!literal.test(e.note), `${group}.${key} hard-codes a spec fact: ${e.note}`);
  }
  const withLayers = Object.entries(prov.FIGURES.steps).find(([, e]) => e.note.includes('{layers'));
  if (withLayers) {
    const next = spec.with({ layers: 62 });
    assert.notEqual(next.render(withLayers[1].note), spec.render(withLayers[1].note));
  }
});

test('a drawing whose labels say illustrative or example is never chipped Published', () => {
  const src = read('shared/journey-drawings.js');
  const fnFor = { ch1: 'buildS1', ch2: 'buildS2', ch3: 'buildS3', ch4: 'buildS4', ch5: 'buildS5', ch6: 'buildS6', gate: 'buildTR6' };
  for (const [key, fn] of Object.entries(fnFor)) {
    const start = src.indexOf('function ' + fn + '(');
    assert.ok(start >= 0, fn);
    const end = src.indexOf('\nfunction ', start + 10);
    const body = src.slice(start, end < 0 ? undefined : end);
    const e = prov.FIGURES.drawings[key];
    assert.ok(e, `drawing ${key} has an entry`);
    if (/illustrative|example/i.test(body)) assert.notEqual(e.kind, 'published', `${key} labels mark illustrative content`);
  }
});

test('a chip that says Published + example never carries a note that claims no numbers', () => {
  for (const [id, v] of FIGURES) {
    const r = prov.resolve(v, spec);
    if (r.kind === 'mixed') assert.ok(r.note.startsWith('Published:'), `${id}: ${r.note}`);
  }
});

test('a Story band stop is never chipped Published when its drawing is not', () => {
  for (const [id, v] of FIGURES) {
    if (!v.band) continue;
    const drawing = prov.FIGURES.drawings['ch' + (v.ch + 1)];
    if (drawing.kind !== 'published') assert.notEqual(prov.resolve(v, spec).kind, 'published', id);
  }
});

test('every Studio beat mapped in index.html has a provenance entry whose note fits', () => {
  const beats = new Set([...Object.values(STUDIO_STORY), ...Object.values(STUDIO_DEEP)]);
  assert.ok(beats.size >= 8, 'all eight Studio beats are mapped');
  for (const b of beats) {
    const e = prov.FIGURES.studio[b];
    assert.ok(e, `studio.${b} has a provenance entry`);
    const r = prov.resolve({ mode: '3d', engine: 'studio', studioBeat: b }, spec);
    assert.ok(r && r.note.length <= NOTE_MAX, `studio.${b} note is ${r && r.note.length} chars`);
    if (/Illustrative:/.test(e.note)) assert.ok(e.kind !== 'published', `studio.${b} marks invented parts but is chipped Published`);
  }
  const bandVis = { mode: '2d', ch: 3, band: { stepId: '7.3', engine: 'studio', studioBeat: 'route' } };
  assert.equal(prov.entryFor(bandVis).kind, 'mixed');
});
