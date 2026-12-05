// One focal callout per beat: every drawing stop on Quick and Story has one focus box and one short label.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (f) => readFileSync(path.join(root, f), 'utf8');
const focus = require('../shared/figure-focus.js');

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
const JD = loadDrawings();
const NAR = loadNarration();

// Mirrors index.html journeyStop(): the figure a Quick/Story clip shows, with the stop index the focus table keys on.
function journeyVis(c) {
  const id = c.from || c.id;
  const m = /^(?:key-)?(\d{2})-/.exec(id);
  const n = m ? +m[1] : null;
  if (id === 'release-gate') return { mode: '2d', gate: true };
  if (n === 0 || n === 31) return { mode: 'bridge' };
  const si = c.stop != null ? c.stop : n - 1;
  return { mode: '2d', ch: JD.stops[si].ch, si };
}
const viewBoxOf = (key) => {
  const name = key === 'gate' ? null : 'ch' + (JD.stops[+key].ch + 1);
  return (name ? JD.chapterSvgs[name].viewBox : '0 0 480 400').split(/\s+/).map(Number);
};

test('every Quick and Story drawing stop has exactly one focus entry; bridges and Deep 3D have none', () => {
  const missing = [];
  for (const k of ['quick', 'story']) {
    for (const c of NAR[k].clips) {
      const v = journeyVis(c);
      const e = focus.entryFor(v);
      if (v.mode === '2d' && !e) missing.push(`${k}/${c.id}`);
      if (v.mode !== '2d') assert.equal(e, null, `${k}/${c.id} is a bridge`);
    }
  }
  assert.deepEqual(missing, []);
  for (const c of NAR.deep.clips) assert.equal(focus.entryFor({ mode: '3d', stepId: c.stepId }), null, `deep/${c.id}`);
  assert.deepEqual(Object.keys(focus.STOPS).sort(), [...JD.stops.map((s) => String(s.i)), 'gate'].sort(), 'one entry per Journey stop plus the gate');
});

test('boxes sit inside their drawing and stay focused (no more than half of a 480 × 400 drawing)', () => {
  for (const [k, e] of Object.entries(focus.STOPS)) {
    const [vx, vy, vw, vh] = viewBoxOf(k);
    const [x, y, w, h] = e.box;
    assert.ok([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0, `${k} box ${e.box}`);
    assert.ok(x >= vx && y >= vy && x + w <= vx + vw && y + h <= vy + vh, `${k} box ${e.box} leaves the drawing ${vw} × ${vh}`);
    if (vw === 480 && vh === 400) assert.ok(w * h <= 0.5 * vw * vh, `${k} box covers ${Math.round(100 * w * h / (vw * vh))}% of the drawing`);
  }
});

test('labels are short and name concepts, never numbers', () => {
  for (const [k, e] of Object.entries(focus.STOPS)) {
    assert.ok(e.label.trim().length > 0 && e.label.length <= focus.LABEL_MAX, `${k} label "${e.label}" is ${e.label.length} chars`);
    assert.ok(!/\d/.test(e.label), `${k} label "${e.label}" states a number; numbers stay in the drawing, under its provenance chip`);
  }
});

test('the focus moves between consecutive stops of one chapter', () => {
  for (let i = 1; i < JD.stops.length; i++) {
    if (JD.stops[i].ch !== JD.stops[i - 1].ch) continue;
    const a = focus.STOPS[i - 1], b = focus.STOPS[i];
    assert.ok(a.box.join() !== b.box.join() || a.label !== b.label, `stops ${i - 1} and ${i} share one focus`);
  }
});

test('with() returns a new table and leaves the shipped one unchanged', () => {
  const before = focus.STOPS[0];
  const next = focus.with({ 0: { box: [1, 2, 3, 4], label: 'preview' } });
  assert.deepEqual(next.STOPS[0].box, [1, 2, 3, 4]);
  assert.equal(focus.STOPS[0], before);
  assert.ok(Object.isFrozen(focus.STOPS) && Object.isFrozen(focus.STOPS[0].box));
});
