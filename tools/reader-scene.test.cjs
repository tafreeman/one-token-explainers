const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const THREE = require('../shared/vendor/three-r160.min.js');
const {stops} = require('../shared/engine/stops-manifest.js');

function representation(view = 'spatial', width = 390, clock, specPatch, windowExtras = {}) {
  const drawing = new Proxy({}, {get: (_, key) => key === 'measureText'
    ? text => ({width: text.length * 8})
    : /Gradient$/.test(key) ? () => ({addColorStop() {}}) : () => {}});
  const window = {innerWidth: width, ...windowExtras};
  const document = {documentElement: {style: {setProperty() {}}},
    createElement: () => ({width: 1, height: 1, getContext: () => drawing})};
  const context = vm.createContext({window, document, console, innerWidth: width, ...windowExtras,
    ...(clock ? {performance: {now: () => clock.now}} : {})});
  const files = ['shared/model-spec.js', 'shared/theme-tokens.js', ...(view === 'spatial'
    ? ['shared/engine/spatial-models.js', 'shared/engine/spatial-materials.js'] : []), 'shared/engine/scene-' + view + '.js'];
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
    if (specPatch && file === 'shared/model-spec.js') window.OneTokenModelSpec = window.OneTokenModelSpec.with(specPatch);
  }
  return window[view === 'spatial' ? 'ReaderSpatial' : 'ReaderDiagram'].create(THREE, window.ReaderTheme);
}
const spatial = width => representation('spatial', width);

function cameraValues(api) {
  api.camera.updateMatrixWorld();
  return [...api.camera.matrixWorld.elements, ...api.camera.projectionMatrix.elements];
}

test('Spatial camera uses elapsed time, settles exactly, and survives an interrupted flight', () => {
  const clock = {now: 100};
  const api = representation('spatial', 1440, clock);
  const start = position('2.1', {present: true});
  const end = position('12.1', {present: true});
  api.update(start, 1.5, 1000);
  const original = cameraValues(api);
  clock.now += 5000;
  let result = api.update(end, 1.5, 1000);
  assert.deepEqual(cameraValues(api), original, 'idle time before a new flight must not advance the camera');
  assert.equal(result.moving, true);
  for (let i = 0; i < 12; i++) { clock.now += 1000 / 60; api.update(end, 1.5, 1000); }
  const interrupted = cameraValues(api);
  api.update(start, 1.5, 1000);
  assert.deepEqual(cameraValues(api), interrupted, 'retargeting must begin at the displayed pose');
  for (let i = 0; i < 180; i++) {
    clock.now += 1000 / 60;
    result = api.update(start, 1.5, 1000);
    if (!result.moving) break;
  }
  assert.equal(result.moving, false, 'the render loop can halt after settling');
  assert.deepEqual(cameraValues(api), original, 'settling reconstructs the exact authored pose');
});

test('Spatial camera follows the same flight at 30, 60 and 120 Hz', () => {
  const samples = [30, 60, 120].map(hz => {
    const clock = {now: 100};
    const api = representation('spatial', 1440, clock);
    api.update(position('7.2', {present: true}), 1.5, 1000);
    const next = position('7.3', {present: true, camera: 'overhead'});
    api.update(next, 1.5, 1000);
    for (let i = 0; i < hz / 2; i++) { clock.now += 1000 / hz; api.update(next, 1.5, 1000); }
    return cameraValues(api);
  });
  for (const values of samples.slice(1)) values.forEach((value, i) =>
    assert.ok(Math.abs(value - samples[0][i]) < 1e-8, `frame-rate drift at matrix entry ${i}`));
});

test('Spatial phone opening preserves its complete lens at the start of a lesson transition', () => {
  const clock = {now: 100};
  const api = representation('spatial', 390, clock);
  api.update(position('1.1', {opening: true}), 390 / 210, 390);
  const opening = cameraValues(api);
  const next = position('1.1');
  api.update(next, 390 / 210, 390);
  assert.deepEqual(cameraValues(api), opening, 'opening zoom and lens shift must not jump');
  clock.now += 16;
  assert.equal(api.update(next, 390 / 210, 390).moving, true);
  const reduced = api.update({...next, reducedMotion: true}, 390 / 210, 390);
  const exact = spatial(); exact.update(next, 390 / 210, 390);
  assert.deepEqual(cameraValues(api), cameraValues(exact));
  assert.equal(reduced.moving, false, 'reduced motion removes the flight');
});

function position(id, extra = {}) {
  const stop = stops.find(stop => stop.id === id);
  const state = {...stop, stepId: id, localT: 0, camera: 'director', settings: {}, ...extra};
  state.diagramPose = stop.diagramPose[0] + (stop.diagramPose[1] - stop.diagramPose[0]) * state.localT;
  return state;
}

test('Spatial opening fitting is stable across repeated draws and restores the lesson camera', () => {
  const api = spatial();
  const opening = position('1.1', {opening: true});
  const draws = Array.from({length: 4}, () => {
    api.update(opening, 390 / 210, 390);
    return {zoom: api.camera.zoom, projection: api.camera.projectionMatrix.elements.slice()};
  });
  for (const draw of draws.slice(1)) {
    assert.ok(Math.abs(draw.zoom - draws[0].zoom) < 1e-9, 'unchanged opening must retain its zoom');
    draw.projection.forEach((value, index) => assert.ok(Math.abs(value - draws[0].projection[index]) < 1e-9));
  }
  api.update(position('7.2', {present: true}), 390 / 638, 390);
  assert.equal(api.camera.zoom, 1, 'opening zoom must not leak into a lesson stop');
});

test('Spatial portrait presentation keeps the complete tracked token inside the plate', () => {
  const api = spatial();
  let token;
  api.scene.traverse(object => { if (object.userData.trackedToken) token = object; });
  for (const {id} of stops) {
    for (const localT of [0, .5, .95]) {
      api.update(position(id, {present: true, localT}), 390 / 638, 390);
      if (!token.visible) continue;
      api.scene.updateMatrixWorld(true);
      api.camera.updateMatrixWorld();
      const core = token.children[0];
      const bounds = new THREE.Box3().setFromObject(core);
      for (let corner = 0; corner < 8; corner++) {
        const p = new THREE.Vector3(corner & 1 ? bounds.max.x : bounds.min.x,
          corner & 2 ? bounds.max.y : bounds.min.y, corner & 4 ? bounds.max.z : bounds.min.z).project(api.camera);
        assert.ok(Math.abs(p.x) <= .92 && Math.abs(p.y) <= .92 && p.z >= -1 && p.z <= 1,
          id + ' at ' + localT + ': tracked token outside safe frame ' + p.toArray());
      }
    }
  }
});

function renderedPose(api) {
  api.scene.updateMatrixWorld(true);
  api.camera.updateMatrixWorld();
  const hash = createHash('sha256');
  const values = array => Array.from(array, value => Math.round(value * 1e6) / 1e6);
  api.scene.traverseVisible(object => {
    if (!object.geometry || object.count === 0) return;
    hash.update(JSON.stringify({
      matrix: values(object.matrixWorld.elements),
      instances: object.instanceMatrix && values(object.instanceMatrix.array.subarray(0, object.count * 16)),
      colors: object.instanceColor && values(object.instanceColor.array.subarray(0, object.count * 3)),
      range: object.geometry.drawRange,
      material: [object.material.color?.getHex(), object.material.opacity],
      // Reconstructed line endpoints matter as well as instance transforms.
      line: object.isLine && values(object.geometry.attributes.position.array)
    }));
  });
  hash.update(JSON.stringify([values(api.camera.matrixWorld.elements), values(api.camera.projectionMatrix.elements)]));
  return hash.digest('hex');
}

for (const view of ['diagram', 'spatial']) {
  test(view + ' reconstructs every canonical stop on repeat and reverse navigation', () => {
    const api = representation(view);
    for (const {id} of stops) {
      for (const localT of [0, .5, .95]) {
        const state = position(id, {present: true, localT});
        api.update(state, 390 / 638, 390);
        const expected = renderedPose(api);
        api.update(state, 390 / 638, 390);
        assert.equal(renderedPose(api), expected, id + ': unchanged progress must not drift');
        api.update(position('12.4', {present: true, localT: .95}), 390 / 638, 390);
        api.update(state, 390 / 638, 390);
        assert.equal(renderedPose(api), expected, id + ' at ' + localT + ': reverse seek must reconstruct the same pose');
      }
    }
  });

  test(view + ' reduced motion retains connection direction without travelling signals', () => {
    const api = representation(view);
    const signalMatrices = localT => {
      api.update(position('7.2', {localT, reducedMotion: true}), 1.2, 900);
      const signals = [];
      api.scene.traverseVisible(object => {
        if (object.userData.connectionSignal && object.count) {
          signals.push(Array.from(object.instanceMatrix.array.subarray(0, object.count * 16)));
        }
      });
      return signals;
    };
    // Both points are after the diagram's links finish revealing and before the
    // spatial sparse-attention beat changes to its causal-mask cutaway.
    const before = signalMatrices(view === 'diagram' ? .99 : .50);
    assert.ok(before.length, 'active attention connections retain directional markers');
    assert.deepEqual(signalMatrices(view === 'diagram' ? 1 : .54), before);
  });
}

test('Spatial token contact shadow and halo follow the token and hide with it', () => {
  const api = spatial();
  let token;
  api.scene.traverse(object => { if (object.userData.trackedToken) token = object; });
  for (const id of ['1.2', '7.2', '12.4']) {
    api.update(position(id, {present: true, localT: .5}), 1.2, 900);
    const sprite = api.scene.children.find(object => object.isSprite);
    assert.ok(sprite, 'halo sprite exists');
    assert.equal(sprite.visible, token.visible, id + ': halo visibility tracks the token');
    if (token.visible) assert.ok(sprite.position.distanceTo(token.position) < 1e-9, id + ': halo sits on the token');
  }
});

test('a spec with more active experts and streams draws that many distinct parts', () => {
  const patch = {'experts.active': 8, streams: 6};
  // The Spatial tower merges its static rods, so only check that it builds; its rod angles step by 2π/streams.
  assert.ok(representation('spatial', 1440, undefined, patch).scene);

  const diagram8 = representation('diagram', 1440, undefined, patch);
  const housings = [];
  diagram8.scene.traverse(o => {
    if (o.isGroup && o.children.length === 2 && Math.abs(Math.hypot(o.position.x, o.position.z) - 4.95) < 1e-6) housings.push(o.position.x.toFixed(3) + ',' + o.position.z.toFixed(3));
  });
  assert.equal(housings.length, 8);
  assert.equal(new Set(housings).size, 8, 'every active expert housing sits on its own dial position');
});

test('live routing stays inside a smaller spec-sized expert bank', () => {
  // The lab's pool is fixed at 384; two of these six picks lie beyond a 256-expert bank.
  const picks = [279, 348, 41, 98, 171, 214].map(id => ({id, weight: 1 / 6, hot: false}));
  const api = representation('spatial', 1440, undefined, {'experts.routed': 256},
    {MicroLabs: {routeExperts: () => picks.map(p => ({...p}))}});
  const bank = api.scene.getObjectByName('256-expert-bank');
  assert.ok(bank, 'the bank is sized and named from the spec');
  api.setRouting(6, 1);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  let top = -Infinity, smallest = Infinity;
  for (let i = 0; i < bank.count; i++) {
    bank.getMatrixAt(i, m); m.decompose(p, q, sc);
    top = Math.max(top, p.y); smallest = Math.min(smallest, sc.x);
  }
  let lit = 0;
  for (let i = 0; i < bank.count; i++) { bank.getMatrixAt(i, m); m.decompose(p, q, sc); if (sc.x > smallest + 1e-6) lit++; }
  assert.equal(lit, 6, 'six picks light six distinct cells');
  const heroes = [];
  api.scene.traverse(o => { if (/^chosen-expert-\d+$/.test(o.name) && o.visible) heroes.push(o); });
  assert.equal(heroes.length, 6);
  for (const hero of heroes) assert.ok(hero.position.y <= top + 1e-6, hero.name + ' sits on the bank, not above it');
});

test('routing signals fit a spec with many active experts', () => {
  const api = representation('spatial', 1440, undefined, {'experts.active': 16});
  const signal = [];
  api.scene.traverse(o => { if (o.userData.connectionSignal) signal.push(o); });
  assert.equal(signal.length, 1);
  api.update(position('7.3', {present: true}), 1.5, 1440);
  const mesh = signal[0];
  assert.ok(mesh.count >= 17, 'all sixteen routed experts and the shared one get a signal');
  assert.ok(mesh.count <= mesh.instanceMatrix.count, 'draw count stays inside the instance buffer');
  assert.ok(!mesh.instanceColor || mesh.count <= mesh.instanceColor.count, 'and inside the colour buffer');
});

test('the Diagram draws one mHC conduit per configured residual stream', () => {
  const conduits = streams => {
    const api = representation('diagram', 1440, undefined, {streams});
    let lines = 0;
    api.scene.traverse(o => {
      if (!o.isLineSegments) return;
      const pos = o.geometry.attributes.position;
      if (!pos || pos.count !== streams * 2) return;
      let vertical = true;
      for (let i = 0; i < pos.count; i += 2) if (Math.abs(pos.getX(i) - pos.getX(i + 1)) > 1e-6 || Math.abs(pos.getZ(i) - pos.getZ(i + 1)) > 1e-6 || Math.abs(pos.getY(i) - 0.8) > 1e-6) vertical = false;
      if (vertical) lines = Math.max(lines, pos.count / 2);
    });
    return lines;
  };
  assert.equal(conduits(4), 4);
  assert.equal(conduits(6), 6);
});
