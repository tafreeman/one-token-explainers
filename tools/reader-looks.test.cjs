'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { resolve, shotFor } = require('../shared/reader-looks.js');
const { experts, layerY, reply, planShot, pickSource, connectionFor } = require('../shared/engine/restaged.js');
const { attnWeights } = require('../shared/engine/scene-studio.js');
const { PRESETS } = require('../shared/token-spec.js');
const spec = require('../shared/model-spec.js');

test('attention pairs use the normalized teaching weights, including self, for the right preset', () => {
  for (const token of Object.values(PRESETS)) {
    for (let query = 0; query < token.words.length; query++) {
      const weights = attnWeights(query, token.id);
      let total = weights[query];
      for (let source = 0; source < query; source++) {
        const pair = connectionFor(token, query, source);
        assert.deepEqual(pair, { kind: 'attention', preset: token.key, query, source, weight: weights[source] });
        total += pair.weight;
      }
      assert.ok(Math.abs(total - 1) < 1e-12);
      for (const invalid of [query, query + 1, -1, .5]) assert.equal(connectionFor(token, query, invalid), null);
    }
  }
  assert.equal((100 * connectionFor(PRESETS.sat, 2, 1).weight).toFixed(2), '20.18');
});

test('arc hits compare visible segments per source in CSS pixels, rejecting joins and crossings', () => {
  const pt = (x, y, z = 0) => ({ x, y, z });
  const arc = (d1, ...pts) => ({ d1, pts });
  const a = arc(0, pt(-.8, 0), pt(-.5, 0), pt(.8, 0));
  const b = arc(1, pt(0, -.6), pt(0, .6), pt(.8, 0));
  const pick = (x, y, arcs = [a, b]) => pickSource(arcs, p => p, x, y, 400, 200);
  assert.equal(pick(-.5, 0), 0, 'same source on both sides of a bend');
  assert.equal(pick(-.3, .08), 0);
  assert.equal(pick(-.3, .1), -1);
  assert.equal(pick(.04, -.25), 1);
  assert.equal(pick(.05, -.25), -1);
  assert.equal(pick(.8, 0), -1, 'shared endpoint');
  assert.equal(pick(0, 0), -1, 'exact crossing');
  assert.equal(pick(.01, 0), -1, 'nearly tied');
  assert.equal(pick(0, 0, []), -1);
  assert.equal(pick(0, 0, [arc(2, pt(-1, 0, 2), pt(1, 0, 2))]), -1);
  assert.equal(pick(.99, 0, [arc(2, pt(1.01, 0), pt(1.2, 0))]), -1);
});

test('theme resolution validates every level and permits explicit Original overrides', () => {
  const bootstrap = require('../shared/theme-bootstrap.js');
  assert.equal(bootstrap.key, 'one-token.reader.theme');
  assert.deepEqual(bootstrap.themes, ['original', 'studio', 'schematic']);
  assert.equal(bootstrap.name('studio'), 'Studio');
  assert.equal(bootstrap.getStagePalette(), null);
  assert.equal(bootstrap.resolve, resolve);
  assert.equal(resolve(), 'original');
  assert.equal(resolve('original', 'studio', 'schematic'), 'original');
  assert.equal(resolve('studio', 'schematic', 'original'), 'studio');
  assert.equal(resolve('unknown', 'schematic', 'studio'), 'schematic');
  assert.equal(resolve('', 'toString', 'studio'), 'studio');
  assert.equal(resolve(null, '__proto__', 'invalid'), 'original');
});

test('theme-bootstrap getStagePalette reads --stage-* tokens, caches per theme, and returns null for Original', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const src = fs.readFileSync(path.resolve(__dirname, '../shared/theme-bootstrap.js'), 'utf8');
  const tokens = {
    studio: {
      paper: '#080e1a', ink: '#f5f7ff', minor: '#b9c5dc', thread: '#a4c5ff', wire: '#679dff',
      hot: '#ff612c', case: '#242e3e', deck: '#68788f', lines: '#303e55', floor: '#09101d',
      key: '#fff1e0', rim: '#94c4ff', cache: '#eac27c', tool: '#76d9b0', fault: '#ff9879',
      light: '2.35', edge: '1.45', glass: '.11', gain: '1.18', width: '2'
    },
    schematic: {
      paper: '#f6f5ee', ink: '#142239', minor: '#44556e', thread: '#1c2d42', wire: '#1e4ec8',
      hot: '#d53712', case: '#fffef9', deck: '#b7c9df', lines: '#b2c0d2', floor: '#f6f5ee',
      key: '#ffffff', rim: '#eff5ff', cache: '#855d14', tool: '#1c6b4c', fault: '#9e3e22',
      light: '1.5', edge: '.65', glass: '.065', gain: '1', width: '1.7'
    }
  };
  let cssLoaded = true;
  const html = { dataset: {} };
  const sandbox = {
    URLSearchParams,
    location: { search: '?theme=studio' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { documentElement: html },
    getComputedStyle() {
      const map = cssLoaded ? (tokens[html.dataset.theme] || {}) : {};
      return {
        getPropertyValue(prop) {
          const name = prop.startsWith('--stage-') ? prop.slice(8) : '';
          return map[name] || '';
        }
      };
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(src, sandbox, { filename: 'shared/theme-bootstrap.js' });
  const api = sandbox.OneTokenThemeBootstrap;

  // Missing stylesheet returns null without caching null
  cssLoaded = false;
  assert.equal(api.getStagePalette(), null);
  cssLoaded = true;

  const studio = api.getStagePalette();
  assert.equal(studio.theme, 'studio');
  assert.equal(studio.paper, '#080e1a');
  assert.equal(studio.light, 2.35);
  assert.equal(studio.width, 2);
  assert.ok(Object.isFrozen(studio));
  assert.equal(api.getStagePalette(), studio, 'repeated reads return cached palette reference');

  api.setTheme('schematic');
  const schematic = api.getStagePalette();
  assert.equal(schematic.theme, 'schematic');
  assert.equal(schematic.paper, '#f6f5ee');
  assert.equal(schematic.light, 1.5);
  assert.notEqual(schematic, studio);

  api.setTheme('original');
  assert.equal(api.getStagePalette(), null);
});

test('ReaderLooks.configure sets explicit state.palette = null in Original mode', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const src = fs.readFileSync(path.resolve(__dirname, '../shared/reader-looks.js'), 'utf8');
  const makeEl = () => ({
    hidden: false,
    className: '',
    dataset: {},
    setAttribute() {},
    toggleAttribute() {},
    querySelectorAll: () => [],
    remove() {},
    append() {}
  });
  const els = {
    modelHero: makeEl(),
    heroSlot: makeEl(),
    lessonTools: makeEl(),
    slot3d: makeEl()
  };
  let onPickerChange = null;
  let currentPalette = null;
  const sandbox = {
    OneTokenThemeBootstrap: {
      themes: ['original', 'studio', 'schematic'],
      valid: v => ['original', 'studio', 'schematic'].includes(v) ? v : null,
      resolve: (q, s, d) => q || s || d || 'original',
      getStagePalette: () => currentPalette,
      mountPicker(_target, opts) { onPickerChange = opts.onChange; }
    },
    OneTokenModelSpec: { get: () => 61 },
    document: {
      getElementById: id => els[id] || makeEl(),
      createElement: () => makeEl()
    },
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    IntersectionObserver: class { observe() {} disconnect() {} },
    addEventListener() {}
  };
  sandbox.window = sandbox;
  vm.runInNewContext(src, sandbox, { filename: 'shared/reader-looks.js' });
  const looks = sandbox.ReaderLooks.mount({
    ensure3d: async () => false,
    ensurePool: () => null,
    hide3d() {},
    kickFrame() {},
    isReduced: () => true,
    loadModel: async () => {}
  });

  const state = { engine: 'studio' };
  looks.configure(state, false, 0, { dur: 1, cues: [] }, false, null);
  assert.ok(Object.hasOwn(state, 'palette'), 'Original mode explicitly owns state.palette');
  assert.equal(state.palette, null);

  // Switching to Studio populates state.palette; switching back to Original sets it to null again.
  currentPalette = Object.freeze({ theme: 'studio', paper: '#080e1a' });
  onPickerChange('studio');
  const studioState = { engine: 'studio' };
  looks.configure(studioState, false, 0, { dur: 1, cues: [] }, false, null);
  assert.equal(studioState.palette, currentPalette);

  currentPalette = null;
  onPickerChange('original');
  const restoredState = { engine: 'studio' };
  looks.configure(restoredState, false, 0, { dur: 1, cues: [] }, false, null);
  assert.ok(Object.hasOwn(restoredState, 'palette'));
  assert.equal(restoredState.palette, null);
});

test('suite-nav exports mountNav cleanly in Node without a DOM', () => {
  const nav = require('../shared/suite-nav.js');
  assert.equal(typeof nav.mountNav, 'function');
  assert.equal(nav.mountNav(null), null);
});

test('only the matching lesson beats gain the interactive model', () => {
  assert.equal(shotFor(null, '26-sample'), null);
  assert.equal(shotFor({ engine: 'diagram' }, '26-sample'), 'stream');
  assert.equal(shotFor({ engine: 'diagram' }, '6e'), 'stream');
  assert.equal(shotFor({ studioBeat: 'attend' }, '5c'), 'attend');
  assert.equal(shotFor({ studioBeat: 'residual' }, '5b'), null);
  assert.equal(shotFor({ engine: 'spatial' }, 'p5'), null);
});

const view = { depth: 1, focus: -1, expert: -1, yaw: 0, split: false };
const bead = { x: 2.8, y: 4.55, z: .04 };
const wall = { x: 6.3, y: 4.48, z: -.88 };
for (const shot of ['attend', 'route', 'stack', 'predict', 'stream']) {
  test(shot + ' camera eases into a detail, seeks deterministically and respects Glance and reduced motion', () => {
    const destination = shot === 'predict' ? { x: -2.34, y: 9.8, z: 0 } : wall;
    for (const aspect of [.65, 1.5, 2.2]) {
      const at = (t, changes, still = false) => planShot({ ...view, shot, ...changes }, aspect, t, bead, destination, still);
      const opening = at(0), close = at(shot === 'attend' || shot === 'stack' ? .55 : .94);
      assert.ok(close.distance < .94 * opening.distance);
      assert.ok(Math.abs(close.az - opening.az) > .05);
      assert.ok(at(.5, { depth: 0 }).distance > opening.distance);
      assert.deepEqual(at(.95, {}, true), at(0, {}, true));
      assert.deepEqual(at(0), opening);
      let previous = opening;
      for (let step = 1; step <= 300; step++) {
        const next = at(step / 300);
        assert.ok(Object.values(next).every(Number.isFinite));
        assert.ok(Math.abs(next.distance / previous.distance - 1) < .03);
        assert.ok(Math.abs(next.az - previous.az) < .02);
        previous = next;
      }
    }
  });
}

test('the camera tracks the bead, isolated plate and inspected expert without losing the user turn', () => {
  const track = (shot, y, changes = {}) => planShot({ ...view, shot, ...changes }, 1.5, .5, { ...bead, y }, wall, false);
  assert.equal(track('attend', 6).y - track('attend', 4).y, 2);
  assert.equal(track('stack', 7, { split: true }).y, 7);
  assert.ok(track('stack', 7, { split: true }).distance < track('stack', 7).distance);
  const route = track('route', 4, { expert: 2 });
  assert.equal(route.x, wall.x);
  assert.ok(route.distance < track('route', 4).distance);
  assert.ok(Math.abs(track('route', 4, { expert: 2, yaw: 15 }).az - route.az - Math.PI / 12) < 1e-9);
});

for (const token of Object.values(PRESETS)) {
  test(token.word + ' uses repeatable, distinct illustrative experts within the model bounds', () => {
    const picks = experts(token);
    assert.equal(new Set(picks).size, spec.get('experts.active'));
    assert.ok(picks.every(i => i >= 0 && i < spec.get('experts.routed')));
    assert.deepEqual(experts(token), picks);
  });
  test(token.word + ' reply can be replayed and sought without losing punctuation', () => {
    const frames = [0, .25, .5, .75, 1].map(p => reply(token, p));
    assert.equal(frames.at(-1), token.sentence);
    assert.ok(frames.every((v, k) => !k || v.startsWith(frames[k - 1])));
    assert.equal(reply(token, 0), token.words[0]);
  });
}

test('separation leaves the requested layer fixed and reassembly restores every position', () => {
  const L = spec.get('layers');
  const home = Array.from({ length: L }, (_, i) => layerY(i, 0, false));
  for (const selected of [0, Math.floor(L / 2), L - 1]) {
    home.forEach((y, i) => {
      assert.equal(Math.sign(layerY(i, selected, true) - y), Math.sign(i - selected));
      assert.equal(layerY(i, selected, false), y);
    });
  }
});

const camera = require('../shared/engine/reader-camera.js');
const deep = require('../shared/narration/manifests/deep.js');
const story = require('../shared/narration/manifests/story.js');

test('directed diagrams cover the production clips and match their narration cues', () => {
  const diagrams = deep.clips.filter(c => c.engine === 'diagram' && !c.overview && !/^5[a-g]$/.test(c.id) && c.id !== '6e');
  const bands = story.clips.slice(23, 32).filter(c => c.id !== '26-sample');
  assert.equal(diagrams.length, 30);
  for (const clip of [...diagrams, ...bands]) {
    const model = { id: clip.id, depth: 1, yaw: 0, duration: clip.dur, cues: clip.cues };
    const [station, start, end, phases, keys] = camera.diagramFor(clip.id);
    assert.equal(phases.length, clip.cues.length - 1, clip.id);
    assert.ok(station >= 0 && station < 12 && start >= 0 && end > start && end <= 1);
    assert.equal(keys[0][0], 0);
    assert.equal(keys.at(-1)[0], 1);
    assert.ok(keys.every(([t], i) => !i || keys[i-1][0] < t));
    for (const [i, mark] of phases.entries()) {
      const t = clip.cues[i + 1].t / clip.dur;
      assert.ok(Math.abs(camera.time(model, t, phases) - mark) < 1e-6, clip.id);
    }
    for (const aspect of [.63, 1.52, 2.44]) {
      const poses = [0,.27,.63,1].map(localT =>
        camera.diagram({ model, localT }, aspect, { x: station * 24, y: 3 }, station * 24));
      assert.ok(poses.every(p => Object.values(p).every(Number.isFinite) && p.distance > 0));
      assert.ok(new Set(poses.map(p => p.az)).size > 2, clip.id);
    }
  }
});

test('an interrupted orbit retargets from the displayed pose and stops while paused', () => {
  const rig = camera.createRig(), state = { model: { ...view, id: '5d', shot: 'explore', space: 'compressed' } };
  const a = { x: 2, y: 3, z: 1, distance: 22, az: -.6, elevation: .25 };
  const b = { ...a, x: -3, az: .6, distance: 6 };
  assert.deepEqual(rig.resolve(a, state, 0), { pose: a, moving: false });
  state.model.depth = 2;
  assert.deepEqual(rig.resolve(b, state, 50), { pose: a, moving: true });
  const interrupted = rig.resolve(b, state, 420);
  assert.ok(interrupted.pose.distance < 22 && interrupted.pose.distance > 6);
  state.model.depth = 1;
  assert.deepEqual(rig.resolve(a, state, 440), interrupted);
  assert.deepEqual(rig.resolve(a, state, 1700), { pose: a, moving: false });
  state.reducedMotion = true;
  state.model.depth = 0;
  assert.deepEqual(rig.resolve(b, state, 1710), { pose: b, moving: false });
});

test('joins within a set freeze on the narration clock, cuts between sets do not interpolate', () => {
  const rig = camera.createRig();
  const model = { ...view, space: 'tower', shot: 'stack', id: '5f', duration: 10, playing: true };
  const state = { model, localT: 0 };
  const a = { x: 1, y: 4, z: 1, distance: 10, az: .6, elevation: .25 };
  const b = { ...a, y: 9, az: -.25 };
  rig.resolve(a, state, 1);
  Object.assign(model, { id: '5g', shot: 'predict', continuation: true });
  assert.deepEqual(rig.resolve(b, state, 5), { pose: a, moving: false });
  state.localT = .06;
  model.playing = false;
  const paused = rig.resolve(b, state, 605);
  assert.ok(paused.pose.y > 4 && paused.pose.y < 9);
  assert.deepEqual(rig.resolve(b, state, 8300), paused);
  state.localT = .24;
  assert.deepEqual(rig.resolve(b, state, 10000), { pose: b, moving: false });
  Object.assign(model, { space: 'p6', id: 'p6', playing: true });
  state.localT = 0;
  assert.deepEqual(rig.resolve(a, state, 10001), { pose: a, moving: false });
});

// Same rig geometry as ReaderCamera.direct: 30° vertical lens, or a 170-unit
// orthographic arm whose pose distance is the visible height.
function project(pose, [px, py, pz], aspect, ortho = false) {
  const arm = (ortho ? 170 : pose.distance) / Math.hypot(1, pose.elevation);
  const eye = [pose.x + arm * Math.sin(pose.az), pose.y + arm * pose.elevation, pose.z + arm * Math.cos(pose.az)];
  const f = [pose.x - eye[0], pose.y - eye[1], pose.z - eye[2]];
  const n = Math.hypot(...f); f.forEach((v, i) => { f[i] = v / n; });
  const r = [-f[2], 0, f[0]], rn = Math.hypot(...r); r.forEach((v, i) => { r[i] = v / rn; });
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [px - eye[0], py - eye[1], pz - eye[2]];
  const dot = v => v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
  const half = ortho ? pose.distance / 2 : dot(f) * Math.tan(15 * Math.PI / 180);
  return [dot(r) / (half * aspect), dot(u) / half];
}
const inFrame = ([x, y]) => Math.abs(x) <= 1 && Math.abs(y) <= 1;

// Independent polyline reference. Use the actual wall transform but neither
// Three's curve sampler nor its cached distance table.
function routeReference(T, token, id) {
  const start = new T.Vector3((token.focusIndex - (token.words.length - 1) / 2) * 1.12, wall.y, 0);
  const end = new T.Vector3((id % 24 - 11.5) * .2, (Math.floor(id / 24) - 7.5) * .2, .08)
    .applyAxisAngle(new T.Vector3(0, 1, 0), -.55).add(wall);
  const points = [], length = [0];
  for (let i = 0; i <= 1000; i++) {
    const t = i / 1000, bend = 2 * t * (1 - t);
    points.push(start.clone().lerp(end, t).add(new T.Vector3(0, .85 * bend, 1.2 * bend)));
    if (i) length.push(length[i - 1] + points[i].distanceTo(points[i - 1]));
  }
  // The bend has no X component, so X gives the quadratic parameter directly.
  function fraction(x) {
    const step = 1000 * (x - start.x) / (end.x - start.x);
    const i = Math.max(0, Math.min(999, Math.floor(step)));
    return (length[i] + (step - i) * (length[i + 1] - length[i])) / length.at(-1);
  }
  function at(progress) {
    const distance = progress * length.at(-1);
    const i = Math.max(1, length.findIndex(d => d >= distance));
    return points[i - 1].clone().lerp(points[i], (distance - length[i - 1]) / (length[i] - length[i - 1]));
  }
  return { at, fraction };
}

test('the routed signal, highlight and camera replay the narrated journey by distance', t => {
  const T = require('../shared/vendor/three-r160.min.js');
  const { create } = require('../shared/engine/restaged.js');
  // Run the production scene, geometry and camera without a GPU. Only label
  // painting and the renderer's viewport are stand-ins.
  const ctx = {
    clearRect() {}, measureText: () => ({ width: 190 }), beginPath() {},
    roundRect() {}, fill() {}, stroke() {}, fillText() {}
  };
  const previous = global.document;
  global.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { if (previous) global.document = previous; else delete global.document; });
  const scene = create(T, null, { getPixelRatio: () => 1, getDrawingBufferSize: v => v.set(720, 480) });
  t.after(() => scene.dispose());
  const palette = { theme: 'schematic', width: 1.7, gain: 1, glass: .02, edge: .65, light: 1.5,
    paper: 0xf6f5ee, ink: 0x142239, deck: 0xb7c9df, floor: 0xf6f5ee, case: 0xfffef9,
    wire: 0x1e4ec8, hot: 0xd53712, thread: 0x1c2d42, key: 0xffffff, rim: 0xeff5ff };
  const routes = scene.scene.children.find(o => o.userData.role === 'trace');
  let maxError = 0;
  for (const [token, clip, first] of [[PRESETS.sat, story.clips.find(c => c.id === '17-router'), 27],
    [PRESETS.paris, deep.clips.find(c => c.id === '5e'), 73]]) {
    const model = { ...view, shot: 'route', layer: Math.ceil(spec.get('layers') / 2),
      id: clip.id, duration: clip.dur, cues: clip.cues };
    const state = { token, model, director: camera, rig: camera.createRig(), narrated: true, palette, look: palette.theme };
    function seek(phase, aspect = 1.5) {
      // Invert each lesson's real phrase timing, including backward seeks.
      let lo = 0, hi = 1;
      for (let i = 0; i < 48; i++) {
        const mid = (lo + hi) / 2;
        if (camera.phase(model, mid) < phase) lo = mid; else hi = mid;
      }
      state.localT = (lo + hi) / 2;
      return scene.update(state, aspect, 720).frame;
    }
    const picks = experts(token);
    assert.deepEqual(picks, [...picks].sort((a, b) => a - b));
    const mid = seek(.52);
    assert.equal(mid.expert, null);
    assert.equal(mid.signal.expert, first);
    const geometry = routes.geometry;
    const { position, aU, aD } = geometry.attributes;
    const { routeTravel, expert } = routes.material.uniforms;
    assert.equal(position.count, picks.length * 27 * 2);
    for (const aspect of [.65, 1.5, 2.2]) {
      const halfway = seek(.52, aspect);
      for (const phase of [.22, .35, .39, .44, .52, .55, .60, .65, .68, .7, .71, .81]) {
        const f = seek(phase, aspect);
        assert.ok(inFrame(project(f.camera, f.signal.position, aspect)), clip.id + ' phase ' + phase);
        if (phase >= .71) assert.ok(Math.hypot(f.camera.x - f.signal.position[0],
          f.camera.y - f.signal.position[1], f.camera.z - f.signal.position[2]) < 1e-9);
      }
      for (const from of [.77, .22]) {
        seek(from, aspect);
        const replay = seek(.52, aspect);
        assert.deepEqual(replay.signal, halfway.signal);
        assert.deepEqual(replay.camera, halfway.camera);
      }
    }
    state.snapCamera = true; // Inspect the settled view of each chosen expert.
    for (const [slot, id] of picks.entries()) {
      model.expert = slot;
      const { at, fraction } = routeReference(T, token, id);
      for (let j = 0; j <= 26; j++) {
        const v = (slot * 27 + j) * 2;
        assert.equal(aD.getX(v), slot);
        assert.ok(Math.abs(aU.getX(v) - j / 26) < 1e-6);
        assert.ok(new T.Vector3().fromBufferAttribute(position, v).distanceTo(at(j / 26)) < .0001);
      }
      for (const p of [0, .25, .5, .75, 1, .5, .25, 0]) {
        const inverse = .5 - Math.sin(Math.asin(1 - 2 * p) / 3);
        const f = seek(.34 + .36 * inverse);
        assert.equal(f.expert, id + 1);
        assert.equal(f.signal.expert, id + 1);
        assert.equal(expert.value, slot);
        assert.ok(Math.abs(routeTravel.value - p) < 1e-10);
        assert.equal(f.signal.progress, routeTravel.value);
        maxError = Math.max(maxError, Math.abs(fraction(f.signal.position[0]) - p));
        const error = at(p).distanceTo(new T.Vector3(...f.signal.position));
        assert.ok(error < (p === 0 || p === 1 ? 1e-9 : .0001), clip.id + ' #' + (id + 1) + ' at ' + p);
        assert.ok(inFrame(project(f.camera, f.signal.position, 1.5)), clip.id + ' #' + (id + 1) + ' lost the signal at ' + p);
      }
      assert.deepEqual(seek(.95).camera, seek(.76).camera, 'hold the chosen cell after arrival');
      assert.equal(routes.geometry, geometry, 'changing expert or seeking rebuilt the routes');
    }
    state.reducedMotion = true;
    assert.equal(seek(.52).signal, null);
    assert.equal(routeTravel.value, -1);
    state.reducedMotion = false;
    state.narrated = false;
    assert.equal(seek(.52).signal, null);
  }
  t.diagnostic('Worst distance error across 12 routes in percentage points ' + (100 * maxError).toFixed(5));
  assert.ok(maxError <= .01);
});

test('the routing shot holds the token and the whole expert wall before closing on one cell', () => {
  const { lessonShot } = require('../shared/engine/restaged.js');
  const yaw = -.55, cos = Math.cos(yaw), sin = Math.sin(yaw);
  const corner = (lx, ly) => [wall.x + lx * cos, wall.y + ly, wall.z - lx * sin];
  const corners = [[-2.4, -1.6], [-2.4, 1.6], [2.4, -1.6], [2.4, 1.6]].map(([lx, ly]) => corner(lx, ly));
  const edge = { x: corners[3][0], y: wall.y, z: corners[3][2] };
  for (const lx of [-2, 0, 2]) {
    const destination = corner(lx, .4);
    const target = { x: destination[0], y: destination[1], z: destination[2] };
    for (const aspect of [.7, 1.46, 2.2]) {
      for (const t of [.22, .28, .35, .45, .55]) {
        const along = t < .4 ? .2 : .6;
        const courier = { x: bead.x + (target.x - bead.x) * along, y: bead.y + .5, z: .6 };
        const pose = lessonShot(camera, { shot: 'route' }, aspect, t, bead, target, courier, edge);
        // The token and whole wall hold until the signal leaves; the ride then
        // keeps the signal, its cell and the wall's far edge.
        const held = t < .4 ? [...corners, [bead.x, bead.y, bead.z]]
          : [corners[2], corners[3], destination, [courier.x, courier.y, courier.z]];
        for (const p of held) assert.ok(inFrame(project(pose, p, aspect)), `t ${t} aspect ${aspect} at ${p}`);
      }
    }
  }
});

test('prefill keeps the tower and the whole KV rack in view, then holds the full rack', () => {
  const model = { id: '6a', depth: 1, yaw: 0 };
  const x0 = 7 * 24;
  const rack = [3.95, 6.08].flatMap(x => [0, 12.9].flatMap(y => [-1.68, 1.68].map(z => [x0 + x, y, z])));
  for (const aspect of [.63, 1.38, 2.44]) {
    for (const localT of [.46, .64, .8, 1]) {
      const pose = camera.diagram({ model, localT }, aspect, { x: x0, y: 6 }, x0);
      for (const p of rack) assert.ok(inFrame(project(pose, p, aspect, true)), `t ${localT} aspect ${aspect}`);
    }
  }
});
