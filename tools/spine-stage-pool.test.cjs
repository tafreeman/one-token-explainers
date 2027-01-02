'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const POOL_SRC = fs.readFileSync(path.join(ROOT, 'shared/spine-stage-pool.js'), 'utf8');
const SCENES_HTML = fs.readFileSync(path.join(ROOT, 'scenes/index.html'), 'utf8');

function makeStyle(onSetProperty) {
  const props = new Map();
  return {
    setProperty(name, value) {
      props.set(name, value);
      if (onSetProperty) onSetProperty(name, value);
    },
    getPropertyValue(name) {
      return props.get(name) || '';
    }
  };
}

function makeElement(tag, hooks = {}) {
  const listeners = new Map();
  const classes = new Set();
  const attrs = new Map();
  const children = [];
  const el = {
    tagName: tag.toUpperCase(),
    className: '',
    hidden: false,
    dataset: {},
    isConnected: true,
    parentNode: null,
    style: makeStyle(hooks.onSetProperty),
    classList: {
      add(...names) { for (const n of names) classes.add(n); },
      remove(...names) { for (const n of names) classes.delete(n); },
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
        } else if (force) classes.add(name);
        else classes.delete(name);
      },
      contains(name) { return classes.has(name); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(child) {
      child.parentNode = el;
      children.push(child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) el.appendChild(n);
    },
    prepend(child) {
      child.parentNode = el;
      children.unshift(child);
    },
    remove() {
      el.parentNode = null;
      el.isConnected = false;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    getBoundingClientRect() {
      return { left: 20, top: 40, right: 660, bottom: 400, width: 640, height: 360 };
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = { preventDefault() {} }) {
      for (const fn of [...(listeners.get(type) || [])]) fn(event);
    }
  };
  return el;
}

function makeColor(hex) {
  let value = hex;
  return {
    isColor: true,
    setHex(next) { value = next; return this; },
    getHex() { return value; }
  };
}

function createPoolHarness(extraGlobals = {}) {
  const pinWrites = [];
  const winListeners = new Map();
  const docListeners = new Map();
  const rafQueue = new Map();
  let nextRafId = 1;
  let canvasEl = null;

  const body = makeElement('body');
  const slot = makeElement('div');
  slot.dataset.slotId = 'stage-0';
  slot.dataset.skin = 'light';
  slot.dataset.engine = 'diagram';

  const doc = {
    hidden: false,
    body,
    documentElement: { clientWidth: 1280, clientHeight: 800 },
    fonts: { ready: Promise.resolve() },
    createElement(tag) {
      const hooks = tag === 'div' ? {
        onSetProperty(name, value) {
          if (name.startsWith('--pin-')) pinWrites.push([name, value]);
        }
      } : {};
      const node = makeElement(tag, hooks);
      if (tag === 'canvas' && !canvasEl) {
        canvasEl = node;
        node.width = 640;
        node.height = 360;
        node.getContext = () => ({
          RENDERER: 0x1f01,
          getExtension() { return null; },
          getParameter() { return 'Mock WebGL'; }
        });
      } else if (tag === 'canvas') {
        node.getContext = () => ({
          RENDERER: 0x1f01,
          getExtension() { return null; },
          getParameter() { return 'Mock WebGL'; }
        });
      }
      return node;
    },
    createElementNS(_ns, tag) {
      return makeElement(tag);
    },
    querySelectorAll(sel) {
      return sel === '.spine-stage-slot' ? [slot] : [];
    },
    querySelector() { return slot; },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    }
  };

  function makeMockScene(engineName) {
    let traverseCount = 0;
    const objects = engineName === 'diagram'
      ? [
          { isHemisphereLight: true, color: makeColor(0xfffdf9), groundColor: makeColor(0xd4cfc4), intensity: 1.85 },
          { isLineSegments: true, material: { color: makeColor(0x16181a) } },
          { isMesh: true, material: { color: makeColor(0xffffff) } }
        ]
      : [
          { name: 'lit-terrazzo-floor', material: { color: makeColor(0xffffff) } },
          { type: 'GridHelper', material: { color: makeColor(0xffffff) } }
        ];
    const sceneObj = {
      background: makeColor(0xf6f5ef),
      fog: { color: makeColor(0xf6f5ef) },
      traverse(fn) {
        traverseCount += 1;
        for (const obj of objects) fn(obj);
      }
    };
    return {
      scene: sceneObj,
      camera: {},
      objects,
      get traverseCount() { return traverseCount; },
      qualityCalls: [],
      setQuality(tier) { this.qualityCalls.push(tier); },
      contextRestoredCalls: 0,
      contextRestored() { this.contextRestoredCalls += 1; },
      update() { return { moving: false }; },
      dispose() {}
    };
  }

  const diagramMock = makeMockScene('diagram');
  const spatialMock = makeMockScene('spatial');
  const appearanceCalls = [];
  let appearanceInvalidations = 0;
  let appearanceResets = 0;

  const THREE = {
    REVISION: '160',
    SRGBColorSpace: 'srgb',
    AgXToneMapping: 1,
    ACESFilmicToneMapping: 2,
    NoToneMapping: 0,
    PCFSoftShadowMap: 1,
    Color: function Color(hex) { return makeColor(hex); },
    WebGLRenderer: function WebGLRenderer() {
      return {
        shadowMap: { enabled: false, type: 0 },
        info: { render: { calls: 1, triangles: 100 } },
        setPixelRatio() {},
        setSize() {},
        render() {},
        dispose() {}
      };
    }
  };

  const sandbox = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    WeakMap,
    Promise,
    URLSearchParams,
    performance: { now: () => 1000 },
    location: { search: '' },
    navigator: {},
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    getComputedStyle() { return { borderRadius: '12px' }; },
    matchMedia() {
      return { matches: false, addEventListener() {}, removeEventListener() {} };
    },
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue.delete(id);
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    THREE,
    ReaderTheme: { colors: {} },
    ReaderDiagram: { create() { return diagramMock; } },
    ReaderSpatial: { create() { return spatialMock; } },
    ReaderAppearance: {
      create() {
        return {
          apply(sceneObj, palette, engine) {
            appearanceCalls.push({ scene: sceneObj, palette, engine });
          },
          invalidate() { appearanceInvalidations += 1; },
          reset() { appearanceResets += 1; },
          dispose() {}
        };
      }
    },
    ...extraGlobals
  };
  sandbox.window = sandbox;
  vm.runInNewContext(POOL_SRC, sandbox, { filename: 'shared/spine-stage-pool.js' });

  function flushRaf() {
    const callbacks = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of callbacks) cb(1016);
  }

  return {
    pool: sandbox.SpineStagePool.create({ parent: body }),
    slot,
    diagramMock,
    spatialMock,
    pinWrites,
    appearanceCalls,
    get appearanceInvalidations() { return appearanceInvalidations; },
    get appearanceResets() { return appearanceResets; },
    get canvas() { return canvasEl; },
    flushRaf
  };
}

test('applySkin skips redundant scene.traverse and --pin-* writes on unchanged frames and re-runs on visual or lifecycle changes', () => {
  const h = createPoolHarness();
  try {
    // 1. Repeated frames with identical visual inputs (only localT advances)
    h.pool.sync({ slot: h.slot, engine: 'diagram', skin: 'light', localT: 0.1 });
    h.flushRaf();
    assert.equal(h.diagramMock.traverseCount, 1, 'initial frame traverses diagram scene once');
    assert.equal(h.pinWrites.length, 3, 'initial frame writes 3 --pin-* custom properties');
    assert.equal(h.appearanceCalls.length, 1, 'initial frame calls appearance.apply once');

    for (let i = 2; i <= 6; i++) {
      h.pool.sync({ slot: h.slot, engine: 'diagram', skin: 'light', localT: i * 0.1 });
      h.flushRaf();
    }
    assert.equal(h.pool.stats().frames, 6, 'all 6 frames rendered');
    assert.equal(h.diagramMock.traverseCount, 1, 'unchanged visual inputs skip redundant scene.traverse');
    assert.equal(h.pinWrites.length, 3, 'unchanged visual inputs skip redundant --pin-* writes');
    assert.equal(h.appearanceCalls.length, 1, 'unchanged visual inputs skip redundant appearance.apply');

    // 2. Changing skin invalidates the cached tuple
    h.pool.sync({ slot: h.slot, engine: 'diagram', skin: 'key', localT: 0.7 });
    h.flushRaf();
    assert.equal(h.diagramMock.traverseCount, 2, 'skin change re-runs scene.traverse');
    assert.equal(h.pinWrites.length, 6, 'skin change updates --pin-* properties');
    assert.equal(h.diagramMock.objects[1].material.color.getHex(), 0xe2e8f0, 'diagram edge color updates for key skin');

    // 3. Changing bgHex (via data-room) invalidates the cached tuple
    h.slot.dataset.room = '#102030';
    h.pool.sync({ slot: h.slot, engine: 'diagram', skin: 'key', localT: 0.75 });
    h.flushRaf();
    assert.equal(h.diagramMock.traverseCount, 3, 'bgHex change re-runs scene.traverse');
    assert.equal(h.diagramMock.scene.background.getHex(), 0x102030, 'scene background updates to room hex');
    assert.equal(h.pinWrites.length, 6, 'unchanged pin colors do not rewrite --pin-* properties');

    // 4. Switching to a custom palette calls appearance.apply and skips fallback traverse
    const studioPalette = {
      theme: 'studio', paper: '#080e1a', ink: '#f0f4ff', wire: '#679dff',
      thread: '#a4c5ff', case: '#24334e', deck: '#7196d3', lines: '#334466',
      hot: '#ff612c', floor: '#09101d', key: '#fff1e0', rim: '#94c4ff', light: 2.35
    };
    h.pool.sync({ slot: h.slot, engine: 'diagram', skin: 'key', palette: studioPalette, localT: 0.8 });
    h.flushRaf();
    assert.equal(h.appearanceCalls.at(-1).palette, studioPalette);
    const appearanceAfterPalette = h.appearanceCalls.length;
    assert.equal(h.diagramMock.traverseCount, 3, 'custom palette returns after appearance.apply without fallback traverse');

    // Repeated frame with same palette is a no-op for applySkin
    h.pool.sync({ slot: h.slot, engine: 'diagram', skin: 'key', palette: studioPalette, localT: 0.85 });
    h.flushRaf();
    assert.equal(h.appearanceCalls.length, appearanceAfterPalette, 'repeated frame with same palette skips appearance.apply');

    // 5. Switching palette back to null restores via appearance.apply(null) and re-runs fallback traverse
    h.pool.sync({ slot: h.slot, engine: 'diagram', skin: 'key', palette: null, localT: 0.9 });
    h.flushRaf();
    assert.equal(h.appearanceCalls.at(-1).palette, null, 'palette=null invokes appearance.apply with null');
    assert.equal(h.diagramMock.traverseCount, 4, 'switching palette back to null re-runs fallback scene.traverse');

    // 6. setQuality invalidates cached scene skins (verified on spatial engine)
    h.pool.sync({ slot: h.slot, engine: 'spatial', skin: 'light', localT: 0.2 });
    h.flushRaf();
    assert.equal(h.spatialMock.traverseCount, 1, 'initial spatial frame traverses once');
    h.pool.sync({ slot: h.slot, engine: 'spatial', skin: 'light', localT: 0.3 });
    h.flushRaf();
    assert.equal(h.spatialMock.traverseCount, 1, 'repeated spatial frame skips traverse');

    h.pool.setQuality('low');
    h.flushRaf();
    assert.equal(h.spatialMock.traverseCount, 2, 'setQuality invalidates cached skin and re-runs traverse');
    assert.ok(h.appearanceResets >= 1, 'spatial quality change resets appearance');

    // 7. webglcontextlost + webglcontextrestored invalidates cached scene skins
    h.canvas.dispatch('webglcontextlost', { preventDefault() {} });
    h.canvas.dispatch('webglcontextrestored', {});
    h.flushRaf();
    assert.equal(h.spatialMock.traverseCount, 3, 'context restore invalidates cached skin and re-runs traverse');
    assert.equal(h.spatialMock.contextRestoredCalls, 1);
  } finally {
    h.pool.destroy();
  }
});

test('SpineStagePool defaults to OneTokenThemeBootstrap palette when omitted, preserves explicit overrides, and redraws on theme changes', () => {
  const studioPalette = Object.freeze({
    theme: 'studio', paper: '#080e1a', ink: '#f5f7ff', wire: '#679dff',
    thread: '#a4c5ff', case: '#242e3e', deck: '#68788f', lines: '#303e55',
    hot: '#ff612c', floor: '#09101d', key: '#fff1e0', rim: '#94c4ff', light: 2.35
  });
  const schematicPalette = Object.freeze({
    theme: 'schematic', paper: '#f6f5ee', ink: '#142239', wire: '#1e4ec8',
    thread: '#1c2d42', case: '#fffef9', deck: '#b7c9df', lines: '#b2c0d2',
    hot: '#d53712', floor: '#f6f5ee', key: '#ffffff', rim: '#eff5ff', light: 1.5
  });
  let currentPalette = studioPalette;
  const listeners = new Set();
  const bootstrap = {
    getStagePalette: () => currentPalette,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
  const h = createPoolHarness({ OneTokenThemeBootstrap: bootstrap });
  try {
    assert.equal(listeners.size, 1, 'pool subscribes to OneTokenThemeBootstrap');

    // Omitting palette inherits the active Studio palette
    h.pool.sync({ slot: h.slot, engine: 'spatial', localT: 0.25 });
    h.flushRaf();
    assert.equal(h.appearanceCalls.at(-1).palette, studioPalette);
    assert.deepEqual(h.pinWrites.slice(-3), [
      ['--pin-bg', '#080e1a'],
      ['--pin-ink', '#f5f7ff'],
      ['--pin-border', '#679dff']
    ]);

    // Switching theme via bootstrap notifies pool and triggers a single redraw
    currentPalette = schematicPalette;
    for (const fn of listeners) fn('schematic');
    h.flushRaf();
    assert.equal(h.appearanceCalls.at(-1).palette, schematicPalette);
    assert.equal(h.pool.stats().frames, 2);

    // Switching back to Original (null) restores original skin
    currentPalette = null;
    for (const fn of listeners) fn('original');
    h.flushRaf();
    assert.equal(h.appearanceCalls.at(-1).palette, null);
    assert.equal(h.pool.stats().frames, 3);

    // Explicit palette: null overrides an active Studio theme
    currentPalette = studioPalette;
    h.pool.sync({ slot: h.slot, engine: 'spatial', palette: null, localT: 0.5 });
    h.flushRaf();
    assert.equal(h.appearanceCalls.at(-1).palette, null);
  } finally {
    h.pool.destroy();
  }
  assert.equal(listeners.size, 0, 'destroy unsubscribes from OneTokenThemeBootstrap');
});

function extractInlineScripts(html) {
  const scripts = [];
  const lower = html.toLowerCase();
  const openTag = '<script>';
  const closeTag = '</script>';
  let pos = 0;
  while (pos < lower.length) {
    const start = lower.indexOf(openTag, pos);
    if (start === -1) break;
    const bodyStart = start + openTag.length;
    const end = lower.indexOf(closeTag, bodyStart);
    if (end === -1) break;
    scripts.push(html.slice(bodyStart, end));
    pos = end + closeTag.length;
  }
  return scripts;
}

test('scenes/index.html coalesces scroll and resize bursts into one pool.sync per animation frame and cancels on draw/hidden', () => {
  const inlineScripts = extractInlineScripts(SCENES_HTML);
  assert.equal(inlineScripts.length, 1, 'scenes/index.html has one inline script');
  const inlineScript = inlineScripts[0];

  const winListeners = new Map();
  const docListeners = new Map();
  const rafQueue = new Map();
  let nextRafId = 1;
  let syncCalls = 0;

  const elementsById = new Map();
  const getEl = (id) => {
    if (!elementsById.has(id)) {
      const el = makeElement('div');
      el.id = id;
      el.value = '0';
      el.max = '1000';
      el.textContent = '';
      el.href = '';
      elementsById.set(id, el);
    }
    return elementsById.get(id);
  };

  const doc = {
    hidden: false,
    title: '',
    getElementById: getEl,
    createElement(tag) {
      const el = makeElement(tag);
      el.textContent = '';
      el.href = '';
      return el;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    dispatch(type) {
      for (const fn of [...(docListeners.get(type) || [])]) fn();
    }
  };

  const sampleScene = {
    id: 'diagram-7.2',
    title: 'Sample Scene',
    caption: 'Test caption',
    step: '7.2',
    state: { engine: 'diagram', stepId: '7.2' },
    group: { title: 'Group' },
    part: { title: 'Part' }
  };

  let dock = null;
  const sandbox = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    URLSearchParams,
    performance: { now: () => 1000 },
    location: { search: '', hash: '#diagram-7.2' },
    document: doc,
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue.delete(id);
    },
    addEventListener(type, fn, opts) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push({ fn, opts });
    },
    OneTokenNav: { mountNav() {} },
    OneTokenTransport: {
      readRate: () => 1,
      mount(_host, opts) {
        dock = opts;
        return { els: { play: makeElement('button') }, update() {}, setVisible() {} };
      }
    },
    OneTokenSpec: { PRESETS: { paris: { word: 'Paris', id: 11111 } } },
    SceneCatalog: {
      GROUPS: [{ title: 'Group', note: 'Note', parts: [{ title: 'Part', scenes: [sampleScene] }] }],
      scenes: [sampleScene],
      find: () => sampleScene
    },
    SpineStagePool: {
      create() {
        return {
          mountSlots() {},
          sync() { syncCalls += 1; },
          stats() { return { failed: false, frames: syncCalls }; }
        };
      }
    }
  };
  sandbox.window = sandbox;

  vm.runInNewContext(inlineScript, sandbox, { filename: 'scenes/index.html' });

  const scrollReg = winListeners.get('scroll');
  const resizeReg = winListeners.get('resize');
  assert.equal(scrollReg.length, 1);
  assert.equal(resizeReg.length, 1);
  assert.equal(scrollReg[0].opts?.passive, true, 'scroll listener is passive');
  assert.equal(resizeReg[0].opts?.passive, true, 'resize listener is passive');

  // Initial show() ran one draw()
  assert.equal(syncCalls, 1, 'initial show calls pool.sync once');

  // Burst of 10 scroll + 5 resize events in the same frame -> 0 synchronous calls, 1 RAF scheduled
  for (let i = 0; i < 10; i++) scrollReg[0].fn();
  for (let i = 0; i < 5; i++) resizeReg[0].fn();
  assert.equal(syncCalls, 1, 'scroll/resize bursts do not call pool.sync synchronously');
  assert.equal(rafQueue.size, 1, 'burst coalesces into a single requestAnimationFrame');

  // Flushing the single RAF runs pool.sync once
  const firstFrame = [...rafQueue.values()];
  rafQueue.clear();
  for (const cb of firstFrame) cb(1016);
  assert.equal(syncCalls, 2, 'single animation frame runs pool.sync once for the entire burst');

  // Scrubbing (which calls draw()) cancels any pending syncRaf so no duplicate sync runs
  scrollReg[0].fn();
  assert.equal(rafQueue.size, 1, 'scroll schedules syncRaf');
  dock.onSeek(250);
  assert.equal(syncCalls, 3, 'scrub input calls draw immediately');
  assert.equal(rafQueue.size, 0, 'draw() cancels pending syncRaf');

  // Hiding the document cancels any pending syncRaf
  scrollReg[0].fn();
  assert.equal(rafQueue.size, 1, 'scroll schedules syncRaf');
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  assert.equal(rafQueue.size, 0, 'visibilitychange to hidden cancels pending syncRaf');
  scrollReg[0].fn();
  assert.equal(rafQueue.size, 0, 'scroll while hidden does not schedule syncRaf');
});
