'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const THREE_ORIG = require('../shared/vendor/three-r160.min.js');

function createInstrumentedSpatial() {
  const counts = {
    vec3: 0,
    box3: 0,
    setMatrixAt: 0,
    setColorAt: 0,
    needsUpdate: 0
  };
  let active = false;

  const OrigVector3 = THREE_ORIG.Vector3;
  const OrigBox3 = THREE_ORIG.Box3;

  class TrackedVector3 extends OrigVector3 {
    constructor(x, y, z) {
      super(x, y, z);
      if (active) counts.vec3++;
    }
    clone() {
      return new TrackedVector3(this.x, this.y, this.z);
    }
  }

  class TrackedBox3 extends OrigBox3 {
    constructor(min, max) {
      super(min, max);
      if (active) counts.box3++;
    }
    clone() {
      return new TrackedBox3(this.min.clone(), this.max.clone());
    }
  }

  const THREE = Object.create(THREE_ORIG);
  THREE.Vector3 = TrackedVector3;
  THREE.Box3 = TrackedBox3;

  const drawing = new Proxy({}, {
    get: (_, key) => key === 'measureText'
      ? text => ({ width: text.length * 8 })
      : /Gradient$/.test(key) ? () => ({ addColorStop() {} }) : () => {}
  });
  const win = { innerWidth: 1440 };
  const doc = {
    documentElement: { style: { setProperty() {} } },
    createElement: () => ({ width: 1, height: 1, getContext: () => drawing })
  };
  const context = vm.createContext({ window: win, document: doc, console, innerWidth: 1440 });
  for (const file of [
    'shared/model-spec.js',
    'shared/theme-tokens.js',
    'shared/engine/spatial-models.js',
    'shared/engine/spatial-materials.js',
    'shared/engine/scene-spatial.js'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context);
  }
  const api = win.ReaderSpatial.create(THREE, win.ReaderTheme);

  const instrumentBufferAttr = (attr) => {
    if (!attr || attr.__instrumented) return;
    attr.__instrumented = true;
    const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(attr), 'needsUpdate');
    Object.defineProperty(attr, 'needsUpdate', {
      configurable: true,
      set(val) {
        if (active && val) counts.needsUpdate++;
        if (desc && desc.set) desc.set.call(this, val);
        else this.version++;
      },
      get() {
        return desc && desc.get ? desc.get.call(this) : undefined;
      }
    });
  };

  api.scene.traverse(obj => {
    if (obj.isInstancedMesh) {
      const origSetMatrixAt = obj.setMatrixAt.bind(obj);
      obj.setMatrixAt = function (index, matrix) {
        if (active) counts.setMatrixAt++;
        return origSetMatrixAt(index, matrix);
      };
      const origSetColorAt = obj.setColorAt.bind(obj);
      obj.setColorAt = function (index, color) {
        if (active) counts.setColorAt++;
        const res = origSetColorAt(index, color);
        if (obj.instanceColor) instrumentBufferAttr(obj.instanceColor);
        return res;
      };
      if (obj.instanceMatrix) instrumentBufferAttr(obj.instanceMatrix);
      if (obj.instanceColor) instrumentBufferAttr(obj.instanceColor);
    }
  });

  function measure(fn) {
    counts.vec3 = 0;
    counts.box3 = 0;
    counts.setMatrixAt = 0;
    counts.setColorAt = 0;
    counts.needsUpdate = 0;
    active = true;
    try {
      const result = fn();
      return { result, counts: { ...counts } };
    } finally {
      active = false;
    }
  }

  return { api, measure };
}

function instancedSnapshot(api) {
  api.scene.updateMatrixWorld(true);
  api.camera.updateMatrixWorld();
  const hash = createHash('sha256');
  const round = arr => Array.from(arr, v => Math.round(v * 1e6) / 1e6);
  api.scene.traverseVisible(obj => {
    if (!obj.isInstancedMesh || obj.count === 0) return;
    hash.update(JSON.stringify({
      name: obj.name,
      count: obj.count,
      matrices: obj.instanceMatrix ? round(obj.instanceMatrix.array.subarray(0, obj.count * 16)) : null,
      colors: obj.instanceColor ? round(obj.instanceColor.array.subarray(0, obj.count * 3)) : null
    }));
  });
  hash.update(JSON.stringify([
    round(api.camera.matrixWorld.elements),
    round(api.camera.projectionMatrix.elements)
  ]));
  return hash.digest('hex');
}

test('Spatial idle frames emit 0 instanced uploads and keep Vector3/Box3 allocations bounded', () => {
  const { api, measure } = createInstrumentedSpatial();
  for (const beat of ['3c', '5c', '1d', '4c', '2c']) {
    const state = { spatialBeat: beat, localT: 0.5, camera: 'director', settings: {} };
    // Warmup frame
    api.update(state, 16 / 9, 1440);
    // Steady-state identical frame
    const { counts } = measure(() => api.update(state, 16 / 9, 1440));
    assert.equal(counts.setMatrixAt, 0, `${beat}: idle setMatrixAt must be 0`);
    assert.equal(counts.setColorAt, 0, `${beat}: idle setColorAt must be 0`);
    assert.equal(counts.needsUpdate, 0, `${beat}: idle needsUpdate must be 0`);
    assert.equal(counts.box3, 0, `${beat}: hot-path Box3 allocations must be 0`);
    assert.ok(counts.vec3 <= 1, `${beat}: hot-path Vector3 allocations (${counts.vec3}) must be <= 1`);
  }
});

test('Spatial seeking A -> B -> A and settings toggles reproduce identical instanced matrices and colors', () => {
  const { api } = createInstrumentedSpatial();

  const transitions = [
    ['beat 3c -> 2c -> 3c',
      { spatialBeat: '3c', localT: 0.5, camera: 'director', settings: {} },
      { spatialBeat: '2c', localT: 0.4, camera: 'director', settings: {} }],
    ['beat 1d -> 5c -> 1d',
      { spatialBeat: '1d', localT: 0.35, camera: 'director', settings: {} },
      { spatialBeat: '5c', localT: 0.7, camera: 'director', settings: {} }],
    ['beat 4c -> 6d -> 4c (KV cache visibility gate)',
      { spatialBeat: '4c', localT: 0.5, camera: 'director', settings: {} },
      { spatialBeat: '6d', localT: 0.5, camera: 'director', settings: {} }],
    ['cache hit -> cache miss -> cache hit on 4c',
      { spatialBeat: '4c', localT: 0.5, camera: 'director', settings: { cache: 'hit' } },
      { spatialBeat: '4c', localT: 0.5, camera: 'director', settings: { cache: 'miss' } }],
    ['sparse -> dense -> sparse attention on 5d',
      { spatialBeat: '5d', localT: 0.5, camera: 'director', settings: { kv: 'sparse' } },
      { spatialBeat: '5d', localT: 0.5, camera: 'director', settings: { kv: 'dense' } }]
  ];

  for (const [label, stateA, stateB] of transitions) {
    api.update(stateA, 16 / 9, 1440);
    const snapA1 = instancedSnapshot(api);

    api.update(stateB, 16 / 9, 1440);
    const snapB = instancedSnapshot(api);
    assert.notEqual(snapB, snapA1, `${label}: B should differ from A`);

    api.update(stateA, 16 / 9, 1440);
    const snapA2 = instancedSnapshot(api);
    assert.equal(snapA2, snapA1, `${label}: A -> B -> A must reproduce identical matrices, colors, and camera`);
  }
});

test('Spatial pinState.anchor is not aliased across frames', () => {
  const { api } = createInstrumentedSpatial();
  const pin1 = api.update({ spatialBeat: '3c', localT: 0.5, camera: 'director', settings: {} }, 16 / 9, 1440);
  const firstCoords = pin1.anchor.toArray();
  const pin2 = api.update({ spatialBeat: '5c', localT: 0.5, camera: 'director', settings: {} }, 16 / 9, 1440);
  assert.notEqual(pin1.anchor, pin2.anchor, 'tagged pin anchors across beats must not alias the same Vector3');
  assert.deepEqual(pin1.anchor.toArray(), firstCoords, 'retained pin1.anchor must not be mutated by subsequent frames');
});

test('contextRestored invalidates cached dirty keys and forces fresh GPU uploads', () => {
  const { api, measure } = createInstrumentedSpatial();
  const state = { spatialBeat: '3c', localT: 0.5, camera: 'director', settings: {} };

  // Warmup and confirm idle is 0
  api.update(state, 16 / 9, 1440);
  const idleBefore = measure(() => api.update(state, 16 / 9, 1440));
  assert.equal(idleBefore.counts.needsUpdate, 0);

  // Restore context -> next frame must re-upload active instanced assemblies
  api.contextRestored();
  const afterRestore = measure(() => api.update(state, 16 / 9, 1440));
  assert.ok(afterRestore.counts.needsUpdate >= 15, `expected fresh uploads after contextRestored, got ${afterRestore.counts.needsUpdate}`);
  assert.ok(afterRestore.counts.setMatrixAt > 0, 'expected matrix writes after contextRestored');
  assert.ok(afterRestore.counts.setColorAt > 0, 'expected color writes after contextRestored');

  // Subsequent identical frame settles back to 0 uploads
  const idleAfter = measure(() => api.update(state, 16 / 9, 1440));
  assert.equal(idleAfter.counts.needsUpdate, 0, 'idle frame after context restore must return to 0 uploads');
});
