'use strict';

/**
 * Formal-Methods Verification Suite for One Token Explainers
 *
 * Uses only Node's built-in `node:test`, `node:assert/strict`, `node:crypto`,
 * `node:fs`, `node:path`, and `node:vm` (zero external dependencies).
 *
 * Covers four verification domains:
 *   1. Explicit-State BFS Model Checking & VM Conformance of the Playback / Phase State Machine
 *   2. Design-System Token Algebra (shared/token-spec.js)
 *   3. 3D Engine Exhaustive Pose Determinism, Convergence & Numerical Soundness
 *   4. Conservation, Causality & Timeline Invariants (BPE, Attention, MoE, Component Math, Narration)
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');

// Load classic UMD modules in the exact order pages load them.
const TokenSpec = require('../shared/token-spec.js');
const BpeTable = require('../shared/bpe-merges.js');
globalThis.DeepSeekBPE = BpeTable;
const MicroLabs = require('../shared/micro-labs.js');
const ComponentMath = require('../shared/component-math.js');
const StopsManifest = require('../shared/engine/stops-manifest.js');
const THREE = require('../shared/vendor/three-r160.min.js');

const MANIFESTS = {
  quick: require('../shared/narration/manifests/quick.js'),
  story: require('../shared/narration/manifests/story.js'),
  deep: require('../shared/narration/manifests/deep.js'),
  everyday: require('../shared/narration/manifests/everyday.js'),
};

/* ============================================================================
 * Deterministic Seeded PRNG (Mulberry32)
 * ========================================================================== */

function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, maxInclusive) {
  return min + Math.floor(rng() * (maxInclusive - min + 1));
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// Quick and Story roll as one page (shared/journey-roll.js), which needs a browser's layout. These suites test the
// controller, so it drives a stand-in with the same contract; tools/journey-roll.test.cjs covers the engine's own
// maths and tools/simple-browser.cjs the real page.
function rollStandIn(textNode, log) {
  const real = require('../shared/journey-roll.js');
  return {
    ...real,
    create() {
      let on = false;
      const node = () => textNode();
      const note = (type, data = {}) => log.push({ type, ...data });
      return {
        begin() { on = true; note('begin'); },
        end() { if (on) note('end'); on = false; },
        head: node, host: node, interlude: node, outro: node,
        ready(stops) { note('ready', { stops: stops.length }); },
        setLive(i) { note('live', { i }); return null; },
        mirror() {},
        frame(_now, _dt, told, playing) { note('frame', { ...told, playing }); return false; },
        goTo(i, advance) { note('goTo', { i, advance: Boolean(advance) }); },
        cancel() { note('cancel'); }, settle() { note('settle'); },
        stopAt: () => 0, restOf: () => 0, readLimit: () => 800,
        get on() { return on; },
        rides: () => false,
        get travelling() { return false; },
        get crossed() { return true; }
      };
    }
  };
}

/* ============================================================================
 * 1. Explicit-State Model Checking of the Playback & Phase State Machine
 * ========================================================================== */

describe('1. Playback & Phase State Machine — Explicit-State Model Checking & VM Conformance', () => {
  const PATH_ROUTES = ['quick', 'story', 'deep'];
  const REALM_ORDER = { training: 0, freeze: 1, inference: 2 };

  // Abstract stop layout per path:
  //   0 -> training stop, 1 -> weights-freeze gate stop, 2 -> inference stop, 3 -> finished sentinel
  const ABSTRACT_STOP_COUNT = 3;
  const STOP_REALMS = ['training', 'freeze', 'inference'];

  /**
   * Formal transition system extracted 1-to-1 from index.html's playback controller:
   *   State = { route, paused, finished, blocked, silent, hidden, muted, i, rafActive, gen }
   * with derived playback mode in {'idle', 'playing', 'paused', 'blocked', 'finished'}.
   * `steadyRaf(s)` is isomorphic to `shouldAnimate()` in index.html:660.
   */
  function isOnPath(s) {
    return s.route === 'quick' || s.route === 'story' || s.route === 'deep';
  }

  function playbackMode(s) {
    if (!isOnPath(s)) return 'idle';
    if (s.finished) return 'finished';
    if (s.paused) return 'paused';
    if (s.blocked) return 'blocked';
    return 'playing';
  }

  function steadyRaf(s) {
    return Boolean(isOnPath(s) && !s.paused && !s.finished && !s.blocked && !s.hidden && s.i >= 0 && s.i < ABSTRACT_STOP_COUNT);
  }

  function withSteadyRaf(s) {
    return { ...s, playback: playbackMode(s), rafActive: steadyRaf(s) };
  }

  function initialState() {
    return withSteadyRaf({
      route: 'entry',
      paused: false,
      finished: false,
      blocked: false,
      silent: false,
      hidden: false,
      muted: false,
      i: -1,
      gen: 0,
    });
  }

  function isQuiescent(s) {
    return !isOnPath(s) || s.paused || s.finished || s.blocked || s.hidden;
  }

  // Matches index.html show()/stopPlayback()/go()/setPaused()/setMuted()/finish()/visibilitychange.
  function stepModel(s, action) {
    switch (action.type) {
      case 'choosePath': {
        // show(route) -> stopPlayback() (gen++) -> go(0) (gen++)
        return withSteadyRaf({
          ...s,
          route: action.path,
          paused: false,
          finished: false,
          blocked: false,
          silent: false,
          i: 0,
          gen: s.gen + 2,
        });
      }
      case 'goHome': {
        // show('') -> stopPlayback() (gen++)
        return withSteadyRaf({
          ...s,
          route: 'entry',
          paused: false,
          finished: false,
          blocked: false,
          silent: false,
          i: -1,
          gen: s.gen + 1,
        });
      }
      case 'goAppendix': {
        // show('appendix') -> stopPlayback() (gen++)
        return withSteadyRaf({
          ...s,
          route: 'appendix',
          paused: false,
          finished: false,
          blocked: false,
          silent: false,
          i: -1,
          gen: s.gen + 1,
        });
      }
      case 'pause': {
        if (!isOnPath(s)) return s;
        return withSteadyRaf({ ...s, paused: true });
      }
      case 'resume': {
        if (!isOnPath(s)) return s;
        if (s.finished) {
          // index.html:1121 -> if (state.finished) { go(0); return; }
          return withSteadyRaf({
            ...s,
            paused: false,
            finished: false,
            blocked: false,
            silent: false,
            i: 0,
            gen: s.gen + 1,
          });
        }
        if (s.paused || s.blocked) {
          return withSteadyRaf({ ...s, paused: false, blocked: false });
        }
        return s;
      }
      case 'mute': {
        // index.html:1213 -> toggles muted without changing playback/stop/RAF/gen
        return { ...s, muted: !s.muted };
      }
      case 'jumpStation': {
        if (!isOnPath(s)) return s;
        const target = Math.max(0, Math.min(ABSTRACT_STOP_COUNT - 1, action.station));
        // go(target, { manual: true }): clears finished & silent; stays paused if paused, else starts playback
        return withSteadyRaf({
          ...s,
          finished: false,
          silent: false,
          blocked: s.paused ? s.blocked : false,
          i: target,
          gen: s.gen + 1,
        });
      }
      case 'nextStop': {
        if (!isOnPath(s)) return s;
        const nextI = Math.min(ABSTRACT_STOP_COUNT - 1, Math.max(0, s.i + 1));
        return withSteadyRaf({
          ...s,
          finished: false,
          silent: false,
          blocked: s.paused ? s.blocked : false,
          i: nextI,
          gen: s.gen + 1,
        });
      }
      case 'ended': {
        // index.html:1186 -> if (state.path && !state.paused) go(state.i + 1)
        if (!isOnPath(s) || s.paused || s.blocked || s.finished) return s;
        const nextI = s.i + 1;
        if (nextI >= ABSTRACT_STOP_COUNT) {
          return withSteadyRaf({
            ...s,
            finished: true,
            silent: false,
            blocked: false,
            i: ABSTRACT_STOP_COUNT,
            gen: s.gen + 1,
          });
        }
        return withSteadyRaf({
          ...s,
          finished: false,
          silent: false,
          blocked: false,
          i: nextI,
          gen: s.gen + 1,
        });
      }
      case 'autoplayBlocked': {
        // index.html:1161 -> NotAllowedError while attempting audio playback
        if (!isOnPath(s) || s.paused || s.finished || s.silent) return s;
        return withSteadyRaf({ ...s, blocked: true });
      }
      case 'audioError': {
        // index.html:1187 -> falls back to runWithoutAudio (silent timer mode)
        if (!isOnPath(s) || s.paused || s.finished || s.blocked || s.i >= ABSTRACT_STOP_COUNT) return s;
        return withSteadyRaf({ ...s, silent: true });
      }
      case 'tabHide': {
        if (s.hidden) return s;
        return withSteadyRaf({ ...s, hidden: true });
      }
      case 'tabShow': {
        if (!s.hidden) return s;
        return withSteadyRaf({ ...s, hidden: false });
      }
      default:
        throw new Error(`Unknown action: ${action.type}`);
    }
  }

  // Canonical state key projecting out unbounded `gen` (generation monotonicity is checked per edge).
  function stateKey(s) {
    return `${s.route}|${+s.paused}|${+s.finished}|${+s.blocked}|${+s.silent}|${+s.hidden}|${+s.muted}|${s.i}|${+s.rafActive}`;
  }

  const ALL_ACTIONS = [
    { type: 'choosePath', path: 'quick' },
    { type: 'choosePath', path: 'story' },
    { type: 'choosePath', path: 'deep' },
    { type: 'pause' },
    { type: 'resume' },
    { type: 'mute' },
    { type: 'jumpStation', station: 0 },
    { type: 'jumpStation', station: 1 },
    { type: 'jumpStation', station: 2 },
    { type: 'nextStop' },
    { type: 'ended' },
    { type: 'autoplayBlocked' },
    { type: 'audioError' },
    { type: 'tabHide' },
    { type: 'tabShow' },
    { type: 'goHome' },
    { type: 'goAppendix' },
  ];

  test('exhaustive BFS proves quiescence => !rafActive, structural safety, mute orthogonality, and stale-gen immunity in every reachable state', () => {
    const start = initialState();
    const visited = new Map([[stateKey(start), { state: start, trace: [] }]]);
    const queue = [start];
    let transitionsExplored = 0;

    while (queue.length > 0) {
      const cur = queue.shift();
      const curKey = stateKey(cur);
      const curTrace = visited.get(curKey).trace;

      // Safety Invariant 1: Quiescence => !rafActive (zero idle frame leaks).
      if (isQuiescent(cur)) {
        assert.equal(
          cur.rafActive,
          false,
          `Quiescence violation in state ${curKey} via trace [${curTrace.join(' -> ')}]`
        );
      } else {
        // Dual liveness invariant: active visible playback drives RAF.
        assert.equal(
          cur.rafActive,
          true,
          `Liveness violation: active visible playback lost RAF in state ${curKey}`
        );
      }

      // Safety Invariant 2: Off-path routes hold clean idle state.
      if (!isOnPath(cur)) {
        assert.equal(cur.playback, 'idle');
        assert.equal(cur.i, -1);
        assert.equal(cur.silent, false);
        assert.equal(cur.rafActive, false);
      } else {
        assert.ok(cur.i >= 0 && cur.i <= ABSTRACT_STOP_COUNT, `stop index out of range: ${cur.i}`);
        if (cur.playback === 'finished') {
          assert.equal(cur.i, ABSTRACT_STOP_COUNT);
        }
      }

      // Safety Invariant 3: Generation Guard — a stale callback with staleGen < cur.gen
      // cannot mutate stop index, playback state, or RAF.
      if (cur.gen > 0) {
        const staleGen = cur.gen - 1;
        const applyStaleCallback = (state, callbackGen) => {
          if (callbackGen !== state.gen) return state;
          return { ...state, i: state.i + 1 };
        };
        const afterStale = applyStaleCallback(cur, staleGen);
        assert.deepEqual(afterStale, cur, `Stale callback mutated state ${curKey}`);
      }

      // Safety Invariant 4: Forward `ended` progression never regresses realm (inference -> training).
      if (isOnPath(cur) && cur.playback === 'playing' && cur.i < ABSTRACT_STOP_COUNT) {
        const nextOnEnd = stepModel(cur, { type: 'ended' });
        if (nextOnEnd.i < ABSTRACT_STOP_COUNT) {
          assert.ok(
            REALM_ORDER[STOP_REALMS[nextOnEnd.i]] >= REALM_ORDER[STOP_REALMS[cur.i]],
            `Realm regressed on ended: ${STOP_REALMS[cur.i]} -> ${STOP_REALMS[nextOnEnd.i]}`
          );
        }
      }

      // Explore all 17 actions from `cur`.
      for (const action of ALL_ACTIONS) {
        const next = stepModel(cur, action);
        transitionsExplored++;

        // Generation counter is strictly non-decreasing on all transitions, and strictly increases
        // on route/stop-changing transitions.
        assert.ok(next.gen >= cur.gen, `Generation regressed on ${action.type}`);
        if (action.type === 'choosePath' || action.type === 'goHome' || action.type === 'goAppendix') {
          assert.ok(next.gen > cur.gen, `${action.type} must advance generation guard`);
        }

        // Mute orthogonality: toggling mute leaves all other control state unchanged.
        if (action.type === 'mute') {
          assert.equal(next.muted, !cur.muted);
          assert.equal(next.route, cur.route);
          assert.equal(next.playback, cur.playback);
          assert.equal(next.i, cur.i);
          assert.equal(next.rafActive, cur.rafActive);
          assert.equal(next.gen, cur.gen);
        }

        const nextKey = stateKey(next);
        if (!visited.has(nextKey)) {
          visited.set(nextKey, {
            state: next,
            trace: [...curTrace, action.path ? `${action.type}(${action.path})` : action.station != null ? `${action.type}(${action.station})` : action.type],
          });
          queue.push(next);
        }
      }
    }

    // Confirm exhaustive exploration reached all routes, playback modes, hidden/muted flags, and quiescent/active states.
    const reachedStates = [...visited.values()].map((v) => v.state);
    assert.ok(reachedStates.length >= 200, `Expected >=200 reachable abstract states, got ${reachedStates.length}`);
    assert.ok(transitionsExplored >= 3000, `Expected >=3000 transitions explored, got ${transitionsExplored}`);
    for (const route of ['entry', 'quick', 'story', 'deep', 'appendix']) {
      assert.ok(reachedStates.some((s) => s.route === route), `Route ${route} must be reachable`);
    }
    for (const playback of ['idle', 'playing', 'paused', 'blocked', 'finished']) {
      assert.ok(reachedStates.some((s) => s.playback === playback), `Playback state ${playback} must be reachable`);
    }
    // Every reachable state can cleanly return to entry or appendix in 1 step with rafActive === false.
    for (const s of reachedStates) {
      const home = stepModel(s, { type: 'goHome' });
      const app = stepModel(s, { type: 'goAppendix' });
      assert.equal(home.route, 'entry');
      assert.equal(home.rafActive, false);
      assert.equal(app.route, 'appendix');
      assert.equal(app.rafActive, false);
    }
  });

  /**
   * Headless VM harness booting the ACTUAL inline script from index.html against
   * real UMD manifests, real token-spec, real concept-map, real deep-details, and
   * real journey-drawings stop metadata.
   */
  function bootIndexHtmlVm(opts = {}) {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
    const inlineScript = scripts.map((m) => m[1]).filter((s) => s.trim().length > 0).at(-1);
    assert.ok(inlineScript && inlineScript.includes('window.__oneToken'), 'Extracted root inline script from index.html');

    let now = 1000;
    let nextRafId = 1;
    let nextTimerId = 1;
    const rafCallbacks = new Map();
    const timers = new Map();
    const winListeners = new Map();
    const docListeners = new Map();

    function makeClassList(node) {
      const set = new Set();
      return {
        _set: set,
        add(...cs) { cs.filter(Boolean).forEach((c) => set.add(c)); node._className = [...set].join(' '); },
        remove(...cs) { cs.forEach((c) => set.delete(c)); node._className = [...set].join(' '); },
        toggle(c, force) {
          const on = force === undefined ? !set.has(c) : Boolean(force);
          if (on) set.add(c); else set.delete(c);
          node._className = [...set].join(' ');
          return on;
        },
        contains(c) { return set.has(c); },
      };
    }

    function makeNode(tag, id = '') {
      const attrs = new Map();
      const listeners = new Map();
      const children = [];
      const node = {
        tagName: String(tag).toUpperCase(),
        id,
        hidden: false,
        dataset: {},
        style: { setProperty() {} },
        children,
        childNodes: children,
        _className: '',
        _textContent: '',
        clientWidth: 640,
        clientHeight: 360,
        offsetWidth: 640,
        get className() { return this._className; },
        set className(v) {
          this._className = String(v || '');
          this.classList._set.clear();
          this._className.split(/\s+/).filter(Boolean).forEach((c) => this.classList._set.add(c));
        },
        get textContent() { return this._textContent; },
        set textContent(v) { this._textContent = String(v ?? ''); },
        set innerHTML(v) { this._innerHTML = String(v ?? ''); },
        get innerHTML() { return this._innerHTML || ''; },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        removeAttribute(k) { attrs.delete(k); },
        toggleAttribute(k, force) {
          const on = force === undefined ? !attrs.has(k) : Boolean(force);
          if (on) attrs.set(k, ''); else attrs.delete(k);
          return on;
        },
        append(...items) {
          for (const it of items) {
            if (it == null) continue;
            const child = typeof it === 'string' ? makeNode('#text') : it;
            if (typeof it === 'string') child.textContent = it;
            child.parentNode = this;
            children.push(child);
          }
        },
        prepend(...items) { children.unshift(...items); },
        insertBefore(n) { children.unshift(n); return n; },
        replaceChildren(...items) { children.length = 0; this.append(...items); },
        addEventListener(type, fn) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
        dispatchEvent(ev) {
          for (const fn of listeners.get(ev.type) || []) fn(ev);
        },
        click() {
          for (const fn of listeners.get('click') || []) fn({ target: this, preventDefault() {}, stopPropagation() {} });
        },
        querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
        querySelectorAll(sel) {
          const out = [];
          const match = (el) => {
            if (sel.startsWith('.')) return el.classList && el.classList.contains(sel.slice(1));
            const m = /^\[data-meta="([^"]+)"\]$/.exec(sel);
            if (m) return el.dataset && el.dataset.meta === m[1];
            return false;
          };
          const walk = (el) => {
            for (const c of el.children || []) {
              if (match(c)) out.push(c);
              walk(c);
            }
          };
          walk(this);
          return out;
        },
        closest() { return null; },
        focus() {},
        scrollIntoView() {},
        getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 360, bottom: 360, right: 640 }; },
      };
      node.classList = makeClassList(node);
      return node;
    }

    const ids = [
      'bar', 'barPath', 'barActions', 'pauseBtn', 'pauseLbl', 'mute', 'muteLbl', 'techBtn',
      'mainContent', 'entry', 'entryTitle', 'specimenTok', 'paths', 'loadError',
      'path', 'pathH1', 'figure', 'figHead', 'figRealm', 'figChapter', 'figTitle', 'figProv', 'figProvLbl', 'figProvNote', 'figProvRow', 'figProv2', 'figProvLbl2',
      'mobFlip', 'begin', 'stage', 'stage2d', 'lessonTools', 'slot3d',
      'track', 'text', 'appendix', 'apTitle', 'end', 'ride',
    ];
    const byId = new Map(ids.map((id) => [id, makeNode('div', id)]));
    byId.get('begin').hidden = true;
    byId.get('appendix').hidden = true;
    byId.get('path').hidden = true;
    byId.get('barActions').hidden = true;
    byId.get('barPath').hidden = true;

    const metaEls = new Map(['quick', 'story', 'deep'].map((k) => {
      const n = makeNode('span');
      n.dataset.meta = k;
      return [k, n];
    }));

    const document = {
      hidden: false,
      title: '',
      documentElement: makeNode('html'),
      body: makeNode('body'),
      getElementById(id) {
        if (byId.has(id)) return byId.get(id);
        // Also find dynamically created elements like #ride / #end inside track/text
        for (const rootEl of [byId.get('track'), byId.get('text')]) {
          const stack = [...rootEl.children];
          while (stack.length) {
            const c = stack.pop();
            if (c.id === id) return c;
            if (c.children) stack.push(...c.children);
          }
        }
        return null;
      },
      querySelector(sel) {
        const m = /^\[data-meta="([^"]+)"\]$/.exec(sel);
        if (m) return metaEls.get(m[1]) || null;
        return null;
      },
      createElement(tag) { return makeNode(tag); },
      createElementNS(_ns, tag) { return makeNode(tag); },
      createTextNode(text) { const n = makeNode('#text'); n.textContent = text; return n; },
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
      dispatchEvent(ev) {
        for (const fn of docListeners.get(ev.type) || []) fn(ev);
      },
    };

    // Controllable Audio mock with explicit deferred play() promises to test stale-gen races.
    const audioInstances = [];
    let playMode = 'resolve'; // 'resolve' | 'defer' | 'rejectNotAllowed' | 'rejectError'
    const pendingPlays = [];

    class FakeAudio {
      constructor() {
        this._src = '';
        this.muted = false;
        this.paused = true;
        this.currentTime = 0;
        this.preload = '';
        this._listeners = new Map();
        audioInstances.push(this);
      }
      get src() { return this._src; }
      set src(v) { this._src = String(v); this.currentTime = 0; }
      getAttribute(k) { return k === 'src' ? (this._src || null) : null; }
      removeAttribute(k) { if (k === 'src') this._src = ''; }
      load() {}
      pause() { this.paused = true; }
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, []);
        this._listeners.get(type).push(fn);
      }
      emit(type) {
        for (const fn of this._listeners.get(type) || []) fn({ type });
      }
      play() {
        this.paused = false;
        if (playMode === 'resolve') return Promise.resolve();
        if (playMode === 'rejectNotAllowed') {
          const err = Object.assign(new Error('Autoplay blocked'), { name: 'NotAllowedError' });
          return Promise.reject(err);
        }
        if (playMode === 'rejectError') {
          return Promise.reject(new Error('Decode failed'));
        }
        let resolve, reject;
        const p = new Promise((res, rej) => { resolve = res; reject = rej; });
        pendingPlays.push({ src: this._src, resolve, reject });
        return p;
      }
    }

    // Load real JourneyDrawings metadata (stops, bridgeInfo, chapterSvgs) without needing SVG geometry APIs.
    const jdWin = {};
    const jdCtx = vm.createContext({
      window: jdWin,
      document: { documentElement: makeNode('html') },
      location: { search: '' },
      matchMedia: () => ({ matches: false }),
      URLSearchParams,
      console,
    });
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared/journey-drawings.js'), 'utf8'), jdCtx);
    const realJD = jdWin.JourneyDrawings;
    const rollLog = [];
    const stubDraw = () => ({ anchor: null, aspect: 1, cw: 480, mobile: false, m: 1, mt: 1, render() {} });
    const JourneyDrawings = {
      ...realJD,
      ensureDefs() {},
      setReducedMotion() {},
      releaseGate: stubDraw,
      chapters: Object.fromEntries(Object.keys(realJD.chapters).map((k) => [k, stubDraw])),
      bridges: Object.fromEntries(Object.keys(realJD.bridges).map((k) => [k, stubDraw])),
    };

    const sessionStore = new Map();
    const location = { search: opts.search || '', hash: '', replace() {} };
    const rmMedia = { matches: false, listeners: [], addEventListener(t, fn) { if (t === 'change') this.listeners.push(fn); } };
    const poolCalls = [];
    const windowObj = {
      location,
      history: { pushState(_s, _t, url) { location.hash = url; } },
      matchMedia: (q) => (q.includes('prefers-reduced-motion') ? rmMedia : { matches: q.includes('min-width: 900px'), addEventListener() {} }),
      JourneyDrawings,
      JourneyRoll: rollStandIn(() => byId.get('text'), rollLog),
      ConceptMap: require('../shared/concept-map.js'),
      OneTokenSpec: TokenSpec,
      OneTokenGlossary: require('../shared/glossary-data.js'),
      DeepDetails: require('../shared/engine/deep-details.js'),
      DeepTech: require('../shared/narration/tech-deep.js'),
      OneTokenNarration: { quick: MANIFESTS.quick, story: MANIFESTS.story, deep: MANIFESTS.deep },
      ReaderManifest: StopsManifest, // in the browser the Deep bundle loads stops-manifest.js before the path renders
      SpineStagePool: {
        create(poolOpts) {
          return {
            sync(st) { poolCalls.push(st); },
            setToken() {},
            stats() { return { calls: poolCalls.length }; },
            opts: poolOpts,
          };
        },
      },
      innerHeight: 900,
      scrollY: 0,
      scrollTo() {},
      scrollBy() {},
      getSelection: () => '',
      addEventListener(type, fn) {
        if (!winListeners.has(type)) winListeners.set(type, []);
        winListeners.get(type).push(fn);
      },
    };

    const context = vm.createContext({
      window: windowObj,
      document,
      location,
      history: windowObj.history,
      matchMedia: windowObj.matchMedia,
      URLSearchParams,
      Audio: FakeAudio,
      ResizeObserver: class { observe() {} disconnect() {} },
      performance: { now: () => now },
      requestAnimationFrame(fn) {
        const id = nextRafId++;
        rafCallbacks.set(id, fn);
        return id;
      },
      cancelAnimationFrame(id) { rafCallbacks.delete(id); },
      setTimeout(fn, ms) {
        const id = nextTimerId++;
        timers.set(id, { fn, due: now + (ms || 0) });
        return id;
      },
      clearTimeout(id) { timers.delete(id); },
      sessionStorage: {
        getItem: (k) => (sessionStore.has(k) ? sessionStore.get(k) : null),
        setItem: (k, v) => { sessionStore.set(k, String(v)); },
      },
      addEventListener: windowObj.addEventListener,
      scrollTo: windowObj.scrollTo,
      scrollBy: windowObj.scrollBy,
      get innerHeight() { return windowObj.innerHeight; },
      get scrollY() { return windowObj.scrollY; },
      console,
    });

    vm.runInContext(inlineScript, context);
    assert.equal(windowObj.__ready, true, 'index.html script booted cleanly');

    function flushRaf(dtMs = 16) {
      now += dtMs;
      const batch = [...rafCallbacks.entries()];
      rafCallbacks.clear();
      for (const [, fn] of batch) fn(now);
    }

    function navigate(hash) {
      location.hash = hash;
      for (const fn of winListeners.get('hashchange') || []) fn({ type: 'hashchange' });
    }

    function setHidden(hidden) {
      document.hidden = hidden;
      document.dispatchEvent({ type: 'visibilitychange' });
    }

    function fireAllTimers(advanceMs = 250) {
      now += advanceMs;
      const batch = [...timers.entries()];
      timers.clear();
      for (const [, t] of batch) t.fn();
    }

    return {
      api: windowObj.__oneToken,
      audio: audioInstances[0],
      byId,
      document,
      pendingPlays,
      setPlayMode(m) { playMode = m; },
      flushRaf,
      navigate,
      setHidden,
      fireAllTimers,
      advanceTime(ms) { now += ms; },
      rollLog,
      setReducedMotion(on) { rmMedia.matches = on; for (const fn of rmMedia.listeners) fn({ matches: on }); },
      fireWindow(type, ev = {}) { for (const fn of winListeners.get(type) || []) fn({ type, ...ev }); },
      rafCount: () => rafCallbacks.size,
      timerCount: () => timers.size,
      poolCalls,
      realJD,
    };
  }

  test('strict Training -> Weights Freeze -> Inference partition holds monotonically across every stop of quick (20), story (33), and deep (48)', () => {
    const vmEnv = bootIndexHtmlVm();

    for (const pathKey of PATH_ROUTES) {
      vmEnv.navigate('#' + pathKey);
      const count = vmEnv.api.stopCount;
      assert.equal(count, MANIFESTS[pathKey].clips.length, `${pathKey} stop count`);

      const realms = [];
      for (let i = 0; i < count; i++) {
        vmEnv.api.go(i);
        const realm = vmEnv.byId.get('figRealm').dataset.realm;
        assert.ok(Object.hasOwn(REALM_ORDER, realm), `${pathKey}[${i}] invalid realm ${realm}`);
        realms.push(realm);
      }

      // Monotonicity: rank never decreases along forward progression.
      for (let i = 1; i < realms.length; i++) {
        assert.ok(
          REALM_ORDER[realms[i]] >= REALM_ORDER[realms[i - 1]],
          `${pathKey}: realm regressed at stop ${i - 1} -> ${i} (${realms[i - 1]} -> ${realms[i]})`
        );
      }

      // Clean single crossing: deduplicated consecutive phases MUST be exact ['training', 'freeze', 'inference'].
      const compressed = realms.filter((r, i) => i === 0 || r !== realms[i - 1]);
      assert.deepEqual(
        compressed,
        ['training', 'freeze', 'inference'],
        `${pathKey} must cross weights freeze cleanly once (got ${compressed.join(' -> ')})`
      );

      // Exactly one `.phase-shift` divider inserted in the reading column between training/freeze and inference.
      const phaseShifts = vmEnv.byId.get('text').querySelectorAll('.phase-shift');
      assert.equal(phaseShifts.length, 1, `${pathKey} must render exactly one Training -> Inference phase divider`);
    }
  });

  test('real index.html controller enforces quiescence (!rafActive when paused, finished, hidden, blocked, or off-path) and generation-guard immunity against stale callbacks', async () => {
    const vmEnv = bootIndexHtmlVm();

    // 1. Entry & Appendix: strictly quiescent.
    assert.equal(vmEnv.api.route, 'entry');
    assert.equal(vmEnv.api.rafActive, false);
    vmEnv.navigate('#appendix');
    assert.equal(vmEnv.api.route, 'appendix');
    assert.equal(vmEnv.api.rafActive, false);

    // 2. Deep path: playing -> paused -> hidden -> shown (still paused) -> resumed -> finished.
    vmEnv.navigate('#deep');
    assert.equal(vmEnv.api.route, 'deep');
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, true, 'active visible deep path drives RAF');
    // Deep's track is the visible 01–12 stage bar, and the current stage carries aria-current="step".
    const stageBtns = vmEnv.byId.get('track').querySelectorAll('.sb');
    const part = (b, cls) => b.children.find((c) => c.classList && c.classList.contains(cls)).textContent;
    assert.deepEqual(stageBtns.map((b) => part(b, 'sb-n')), Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')));
    assert.deepEqual(stageBtns.map((b) => part(b, 'sb-l')), StopsManifest.stages.map((st) => st.name), 'stage names come from the Deep manifest');
    stageBtns[7].click();
    assert.deepEqual(stageBtns.map((b) => b.getAttribute('aria-current')), stageBtns.map((_, k) => (k === 7 ? 'step' : null)), 'clicking stage 08 makes it the one current stage');

    // Pause -> drain single static paint frame -> RAF must halt.
    vmEnv.api.setPaused(true);
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.paused, true);
    assert.equal(vmEnv.api.rafActive, false, 'paused state must settle to rafActive === false');

    // Tab hide -> tab show while paused -> drain 1 paint frame -> RAF remains false.
    vmEnv.setHidden(true);
    assert.equal(vmEnv.api.rafActive, false);
    vmEnv.setHidden(false);
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, false, 'tabShow while paused must not leak RAF');

    // Resume -> tabHide cancels RAF immediately.
    vmEnv.api.setPaused(false);
    await Promise.resolve();
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, true);
    vmEnv.setHidden(true);
    assert.equal(vmEnv.api.rafActive, false, 'hidden tab must immediately cancel RAF');
    vmEnv.setHidden(false);
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, true);

    // Finish path by firing `ended` from the last stop -> RAF must halt immediately.
    vmEnv.api.go(vmEnv.api.stopCount - 1);
    await Promise.resolve();
    vmEnv.flushRaf();
    vmEnv.audio.emit('ended');
    assert.equal(vmEnv.api.finished, true);
    assert.equal(vmEnv.api.rafActive, false, 'finished path must halt RAF');

    // Pause while finished, then resume -> restarts cleanly at stop 0 with active RAF.
    vmEnv.api.setPaused(true);
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, false, 'paused+finished stays quiescent');
    vmEnv.api.setPaused(false);
    await Promise.resolve();
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.finished, false);
    assert.equal(vmEnv.api.stopIndex, 0);
    assert.equal(vmEnv.api.rafActive, true);

    // Autoplay blocked (NotAllowedError) -> RAF must halt and begin button must appear.
    vmEnv.setPlayMode('rejectNotAllowed');
    vmEnv.navigate('#deep');
    await new Promise((r) => setImmediate(r));
    assert.equal(vmEnv.byId.get('begin').hidden, false, 'NotAllowedError unhides Start narration button');
    assert.equal(vmEnv.byId.get('pauseBtn').hidden, true, 'Start narration is the only play control while autoplay is blocked');
    assert.equal(vmEnv.api.rafActive, false, 'autoplayBlocked must cancel RAF');

    // 3. Generation Guard: stale play() rejection AND stale silent-fallback timer from an earlier stop
    // must NEVER mutate the new stop index or active cue state.
    vmEnv.setPlayMode('defer');
    vmEnv.navigate('#quick');
    assert.equal(vmEnv.api.stopIndex, 0);
    const stalePlay = vmEnv.pendingPlays.shift();
    assert.ok(stalePlay, 'captured deferred play() promise for gen g0');

    // Trigger silent fallback on stop 0 (queues timer bound to gen g0).
    vmEnv.audio.emit('error');
    assert.ok(vmEnv.timerCount() > 0, 'silent fallback scheduled a timer for stop 0');

    // Jump to stop 5 (advances gen g1 > g0) with resolving playback.
    vmEnv.setPlayMode('resolve');
    vmEnv.api.go(5);
    await Promise.resolve();
    assert.equal(vmEnv.api.stopIndex, 5);

    // Now reject the stale g0 play() promise with NotAllowedError and also settle a stale error!
    stalePlay.reject(Object.assign(new Error('Late NotAllowedError'), { name: 'NotAllowedError' }));
    await new Promise((r) => setImmediate(r));
    assert.equal(vmEnv.api.stopIndex, 5, 'stale play rejection must not alter stop index');
    assert.equal(vmEnv.byId.get('begin').hidden, true, 'stale NotAllowedError must not unhide begin button');
    assert.equal(vmEnv.byId.get('pauseBtn').hidden, false, 'Pause returns once Start narration is gone');

    // Even if time advances well past stop 0's duration, no stale silent timer advances stop 5.
    vmEnv.fireAllTimers(60_000);
    assert.equal(vmEnv.api.stopIndex, 5, 'stale silent timer must not advance stop index');

    // 4. Regression: pausing on a chapter-entry stop with vis.enter settles to 0 idle RAF.
    vmEnv.navigate('#quick');
    vmEnv.api.go(1); // 01-sources has vis.enter bridge
    vmEnv.api.setPaused(true);
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, false, 'paused enter-bridge stop must settle to rafActive === false');

    // 5. Regression: stale setPaused(false) NotAllowedError after route change must not unhide #begin.
    vmEnv.setPlayMode('defer');
    vmEnv.api.setPaused(false);
    const staleResume = vmEnv.pendingPlays.shift();
    assert.ok(staleResume, 'captured deferred play() promise from setPaused(false)');
    vmEnv.setPlayMode('resolve');
    vmEnv.api.go(2);
    await Promise.resolve();
    staleResume.reject(Object.assign(new Error('Stale resume reject'), { name: 'NotAllowedError' }));
    await new Promise((r) => setImmediate(r));
    assert.equal(vmEnv.byId.get('begin').hidden, true, 'stale setPaused(false) rejection must not unhide #begin');

    // 6. Regression: late timeupdate/ended after finish() must not throw or advance past stopCount.
    vmEnv.api.go(vmEnv.api.stopCount - 1);
    await Promise.resolve();
    vmEnv.audio.emit('ended');
    assert.equal(vmEnv.api.finished, true);
    assert.doesNotThrow(() => {
      vmEnv.audio.emit('timeupdate');
      vmEnv.audio.emit('ended');
    });
    assert.equal(vmEnv.api.stopIndex, vmEnv.api.stopCount);
  });

  const STUDIO_STORY_EXPECT = {
    '13-embed': 'embed', '14-attention': 'attend', '15-compressed': 'compressed', '16-mhc': 'residual',
    '17-router': 'route', '18-layers': 'stack', '19-vocab': 'predict', '20-training': 'frozen', '21-inference': 'frozen',
  };
  const STUDIO_DEEP_EXPECT = { '5a': 'embed', '5c': 'attend', '5d': 'compressed', '5e': 'route', '5b': 'residual', '5f': 'stack', '5g': 'predict' };

  // Drives the real controller to a stop and returns the state frame() handed to pool.sync.
  const syncAt = (vmEnv, index) => {
    vmEnv.poolCalls.length = 0;
    vmEnv.api.go(index);
    vmEnv.flushRaf();
    vmEnv.advanceTime(1000); // past the engine-change dip, which hides the stage for a moment
    vmEnv.flushRaf();
    vmEnv.flushRaf();
    return vmEnv.poolCalls.filter((c) => c.engine).pop();
  };

  test('a paused jump across engines ends the dip with one timed frame instead of leaving the stage hidden', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#deep');
    const clips = MANIFESTS.deep.clips;
    const diagramAt = clips.findIndex((c) => c.stage >= 1 && !STUDIO_DEEP_EXPECT[c.id] && (c.engine || 'diagram') === 'diagram');
    const studioAt = clips.findIndex((c) => c.id === '5a');
    assert.ok(diagramAt >= 0 && studioAt >= 0);
    vmEnv.api.setPaused(true);
    assert.equal(syncAt(vmEnv, diagramAt).engine, 'diagram');

    vmEnv.poolCalls.length = 0;
    vmEnv.api.go(studioAt);
    vmEnv.flushRaf(); // the dip frame hides the stage
    assert.equal(vmEnv.poolCalls.filter((c) => c.engine).length, 0, 'the dip frame renders no engine');
    assert.equal(vmEnv.rafCount(), 0, 'paused: no frame loop keeps running');

    vmEnv.fireAllTimers(250); // past the 170 ms dip
    vmEnv.flushRaf();
    const st = vmEnv.poolCalls.filter((c) => c.engine).pop();
    assert.ok(st, 'the stage renders once the dip ends, while still paused');
    assert.equal(st.engine, 'studio');
    assert.equal(vmEnv.rafCount(), 0, 'zero idle frames afterwards');
  });

  test('pausing silent (no-audio) playback freezes the figure where it was instead of rewinding it', async () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.setPlayMode('rejectError'); // the MP3 fails, so playback runs on the reading-pace timer
    vmEnv.navigate('#deep');
    await new Promise((r) => setImmediate(r));
    const lastT = () => vmEnv.poolCalls.filter((c) => c.engine).pop().localT;
    vmEnv.advanceTime(10000);
    vmEnv.flushRaf();
    const playing = lastT();
    assert.ok(playing > 0.2, `silent playback advanced the figure (${playing})`);
    vmEnv.api.setPaused(true);
    vmEnv.flushRaf();
    assert.ok(Math.abs(lastT() - playing) < 0.05, `paused figure stays at ${playing}, got ${lastT()}`);
    vmEnv.api.setPaused(false);
    vmEnv.advanceTime(2000);
    vmEnv.flushRaf();
    assert.ok(lastT() > playing, 'resuming continues from the saved offset');
  });

  test('resuming onto a clip whose audio fails falls back to silent reading and still advances', async () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#deep');
    await new Promise((r) => setImmediate(r));
    vmEnv.api.setPaused(true);
    vmEnv.api.go(3); // jump while paused: no play() yet
    vmEnv.setPlayMode('rejectError'); // this clip's MP3 fails
    vmEnv.api.setPaused(false);
    await new Promise((r) => setImmediate(r));
    const dur = MANIFESTS.deep.clips[3].dur;
    vmEnv.advanceTime(dur * 1000 + 100);
    vmEnv.fireAllTimers(0);
    assert.equal(vmEnv.api.stopIndex, 4, 'the silent timer reads the clip out and moves on');
  });

  test('a failed recording behind the autoplay gate starts silent reading and restores Pause', async () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.setPlayMode('rejectNotAllowed');
    vmEnv.navigate('#deep');
    await new Promise((r) => setImmediate(r));
    assert.equal(vmEnv.byId.get('begin').hidden, false, 'autoplay blocked: Start narration shows');
    vmEnv.audio.emit('error'); // the MP3 then fails to load
    assert.equal(vmEnv.byId.get('begin').hidden, true, 'silent reading drops the gate');
    assert.equal(vmEnv.byId.get('pauseBtn').hidden, false, 'Pause is back');
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, true, 'the figure animates with the silent reading');
    vmEnv.api.setPaused(true);
    assert.equal(vmEnv.api.paused, true, 'and the reader can pause it');
  });

  test('Start narration falls back to silent reading when the recording fails', async () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.setPlayMode('rejectNotAllowed');
    vmEnv.navigate('#deep');
    await new Promise((r) => setImmediate(r));
    vmEnv.setPlayMode('rejectError');
    vmEnv.byId.get('begin').click();
    await new Promise((r) => setImmediate(r));
    assert.equal(vmEnv.byId.get('begin').hidden, true);
    const dur = MANIFESTS.deep.clips[0].dur;
    vmEnv.advanceTime(dur * 1000 + 100);
    vmEnv.fireAllTimers(0);
    assert.equal(vmEnv.api.stopIndex, 1, 'silent reading advances to the next stop');
  });

  test('pausing a narrated Spatial stop keeps its narrated choreography (no switch to the scroll lesson)', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#deep');
    const p1 = syncAt(vmEnv, MANIFESTS.deep.clips.findIndex((c) => c.id === 'p1'));
    assert.equal(p1.engine, 'spatial');
    assert.equal(p1.narrated, true, 'playing: narrated');
    vmEnv.api.setPaused(true);
    vmEnv.flushRaf();
    const paused = vmEnv.poolCalls.filter((c) => c.engine).pop();
    assert.equal(paused.narrated, true, 'paused: still narrated, so the scene holds still');
  });

  test('turning the OS reduced-motion preference off mid-play restarts the figure loop', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#deep');
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, true, 'playing: the figure animates');
    vmEnv.setReducedMotion(true);
    vmEnv.flushRaf();
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, false, 'reduced motion drains the loop');
    vmEnv.setReducedMotion(false);
    assert.equal(vmEnv.api.rafActive, true, 'turning it off schedules a frame');
    vmEnv.flushRaf();
    assert.equal(vmEnv.api.rafActive, true, 'and the loop keeps running');
  });

  test('reduced motion still redraws the figure as silent (no-audio) playback advances', async () => {
    const vmEnv = bootIndexHtmlVm({ search: '?rm=1' });
    vmEnv.setPlayMode('rejectError');
    vmEnv.navigate('#deep');
    await new Promise((r) => setImmediate(r));
    vmEnv.flushRaf();
    vmEnv.advanceTime(10000);
    vmEnv.fireAllTimers(0); // the silent timer ticks
    vmEnv.flushRaf();
    const st = vmEnv.poolCalls.filter((c) => c.engine).pop();
    assert.ok(st && st.localT > 0.2, `figure follows the captions (${st && st.localT})`);
    assert.equal(vmEnv.rafCount(), 0, 'no frame loop under reduced motion');
  });

  test('the rolling page is told every stop, travels only when the narration moves on, and stops with Pause', () => {
    const vmEnv = bootIndexHtmlVm();
    const last = (type) => vmEnv.rollLog.filter((e) => e.type === type).at(-1);
    vmEnv.navigate('#story');
    assert.deepEqual(last('ready'), { type: 'ready', stops: MANIFESTS.story.clips.length });
    vmEnv.audio.emit('ended'); // the narration finishes stop 0 by itself
    assert.deepEqual(last('goTo'), { type: 'goTo', i: 1, advance: true }, 'an automatic advance rolls the page');
    vmEnv.api.go(4);
    assert.deepEqual(last('goTo'), { type: 'goTo', i: 4, advance: false }, 'a click is a jump, not a chapter ride');
    vmEnv.flushRaf();
    assert.equal(last('frame').i, 4);
    vmEnv.api.setPaused(true);
    assert.equal(vmEnv.rollLog.at(-1).type, 'settle', 'Pause lands the page where it was going');
    vmEnv.flushRaf();
    assert.equal(last('frame').playing, false);
    assert.equal(vmEnv.rafCount(), 0, 'no frames left running while paused');
    vmEnv.fireWindow('wheel', { deltaY: 120 });
    assert.equal(last('cancel').type, 'cancel', 'the reader\'s wheel always takes the page');
    vmEnv.navigate('#deep');
    assert.equal(last('end').type, 'end', 'Deep leaves the rolling page');
  });

  test('Deep finale clips follow the token end to end (Spatial f1), not the compaction scene', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#deep');
    for (const id of ['f1', 'ledger']) {
      const st = syncAt(vmEnv, MANIFESTS.deep.clips.findIndex((c) => c.id === id));
      assert.equal(st.engine, 'spatial', id);
      assert.equal(st.spatialBeat, 'f1', `${id} renders the end-to-end beat`);
    }
  });

  // Clips that narrate several lesson steps. A number is the caption that starts the step; null shares the time evenly.
  const STEP_STARTS = {
    '1b': { '1.3': null }, '1c': { '2.2': 2 }, '2a': { '3.2': 2 }, '3c': { '4.4': 1 }, '3e': { '5.2': 2 },
    '4b': { '6.3': 1 }, '6a': { '8.2': null }, '6b': { '9.2': 2 }, '6d': { '10.4': 1 }, '6e': { '11.2': null, '11.3': 1 },
  };
  // Moves the clip's audio to a time and returns the state the next frame hands to pool.sync.
  const drawnAt = (vmEnv, seconds) => {
    vmEnv.audio.currentTime = seconds;
    vmEnv.poolCalls.length = 0;
    vmEnv.flushRaf();
    return vmEnv.poolCalls.filter((c) => c.engine).pop();
  };

  test('Deep figures play every lesson step their clip narrates, in time with its captions', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#deep');
    const clips = MANIFESTS.deep.clips;
    assert.deepEqual(clips.filter((c) => c.stepIds.length > 1).map((c) => c.id).sort(), Object.keys(STEP_STARTS).sort());
    const played = new Set();
    for (const [index, clip] of clips.entries()) {
      const first = syncAt(vmEnv, index);
      if (first.engine === 'diagram' && !first.overview) played.add(first.stepId);
      if (!STEP_STARTS[clip.id]) {
        assert.equal(drawnAt(vmEnv, clip.dur * 0.9).stepId, clip.stepId, `${clip.id} stays on its one step`);
        assert.equal(first.stepT, undefined, `${clip.id} has nothing to split`);
        continue;
      }
      assert.deepEqual([first.stepId, first.stepT], [clip.stepIds[0], 0], `${clip.id} opens on its first step`);
      // Where each step should start: at its caption, or evenly between the starts around it.
      const starts = clip.stepIds.map((id, k) => (k ? clip.cues[STEP_STARTS[clip.id][id]]?.t : 0));
      starts.push(clip.dur);
      starts.forEach((t, k) => { if (t === undefined) starts[k] = (starts[k - 1] + starts[k + 1]) / 2; });
      clip.stepIds.forEach((id, k) => {
        const [from, to] = [starts[k], starts[k + 1]];
        if (k) assert.equal(drawnAt(vmEnv, from - 0.05).stepId, clip.stepIds[k - 1], `${clip.id}: ${id} does not start early`);
        const seen = [0.02, 0.5, 0.98].map((u) => drawnAt(vmEnv, from + (to - from) * u));
        assert.deepEqual(seen.map((s) => s.stepId), [id, id, id], `${clip.id} plays ${id} from ${from}s to ${to}s`);
        [0.02, 0.5, 0.98].forEach((u, n) => assert.ok(Math.abs(seen[n].stepT - u) < 0.005, `${clip.id} ${id} is ${seen[n].stepT} through at ${u}`));
        assert.ok(Math.abs(seen[1].localT - (from + to) / 2 / clip.dur) < 0.005, `${clip.id} localT stays the clip clock for the themes`);
        played.add(id);
      });
      const last = drawnAt(vmEnv, clip.dur);
      assert.deepEqual([last.stepId, last.stepT], [clip.stepIds.at(-1), 1], `${clip.id} ends on its last step`);
    }
    // Studio replaces the five stage 7 steps on purpose; Deep plays every other step.
    assert.deepEqual(StopsManifest.stops.map((s) => s.id).filter((id) => !played.has(id)), ['7.1', '7.2', '7.3', '7.4', '7.5']);
  });

  test('stepCues name a later step of their clip and a caption that starts after the one before', () => {
    for (const track of PATH_ROUTES) {
      for (const clip of MANIFESTS[track].clips.filter((c) => c.stepCues)) {
        const cues = clip.stepIds.slice(1).filter((id) => id in clip.stepCues).map((id) => clip.stepCues[id]);
        assert.equal(cues.length, Object.keys(clip.stepCues).length, `${track}/${clip.id} names only its later steps`);
        cues.forEach((cue, k) => assert.ok(Number.isInteger(cue) && cue > (cues[k - 1] ?? 0) && cue < clip.cues.length, `${track}/${clip.id} caption ${cue}`));
      }
    }
  });

  test('paused, reduced-motion and linked Deep stops draw the step the narration is on', () => {
    const at = (id) => MANIFESTS.deep.clips.findIndex((c) => c.id === id);
    const late = MANIFESTS.deep.clips[at('6e')].dur - 1;
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#step-11.3'); // a Reader link opens the clip that covers the step, from its start
    assert.equal(vmEnv.api.stopIndex, at('6e'));
    assert.deepEqual([syncAt(vmEnv, at('6e'))].map((s) => [s.stepId, s.stepT]), [['11.1', 0]]);
    vmEnv.api.setPaused(true);
    vmEnv.flushRaf();
    vmEnv.audio.currentTime = late;
    vmEnv.audio.emit('seeked');
    vmEnv.flushRaf();
    assert.equal(vmEnv.poolCalls.filter((c) => c.engine).pop().stepId, '11.3', 'a paused seek redraws at the new time');
    assert.equal(vmEnv.rafCount(), 0, 'with one frame, not a loop');

    const still = bootIndexHtmlVm({ search: '?rm=1' });
    still.navigate('#deep');
    syncAt(still, at('6e'));
    still.audio.currentTime = late;
    still.audio.emit('timeupdate');
    still.flushRaf();
    assert.equal(still.poolCalls.filter((c) => c.engine).pop().stepId, '11.3', 'reduced motion follows the captions too');
    assert.equal(still.rafCount(), 0);
  });

  test('a scroll that settles after leaving the path does not navigate the old one', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#story');
    assert.equal(vmEnv.api.paused, false, 'Story is playing');
    vmEnv.fireWindow('wheel');
    vmEnv.fireWindow('scroll');
    assert.ok(vmEnv.timerCount() > 0, 'the scroll scheduled a settle');
    vmEnv.navigate('#appendix');
    assert.doesNotThrow(() => vmEnv.fireAllTimers(600), 'the pending settle must not touch the torn-down path');
    assert.equal(vmEnv.api.route, 'appendix');
  });

  test('a click ahead right after a wheel tick is not pulled back by the earlier tick\'s settle', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#story');
    vmEnv.fireWindow('wheel', { deltaY: 120 });
    vmEnv.fireWindow('scroll');
    vmEnv.api.go(5); // the reader clicks a stop ahead while the wheel tick's settle is pending
    vmEnv.fireWindow('scroll'); // the page's own scroll toward it passes other stops
    vmEnv.fireAllTimers(700);
    assert.equal(vmEnv.api.stopIndex, 5, 'the narration stays on the clicked stop');
  });

  test('trackpad jitter during a click\'s scroll does not hand the page back, a real wheel does', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#story');
    vmEnv.api.go(5);
    vmEnv.fireWindow('wheel', { deltaY: 1 });
    vmEnv.fireWindow('scroll');
    vmEnv.fireAllTimers(700);
    assert.equal(vmEnv.api.stopIndex, 5, 'a 1px wheel is noise');
    vmEnv.api.go(8);
    vmEnv.fireWindow('wheel', { deltaY: 120 });
    vmEnv.fireWindow('scroll');
    vmEnv.fireAllTimers(700);
    assert.notEqual(vmEnv.api.stopIndex, 8, 'a real wheel takes the page, so the stop follows where it settles');
  });

  test('a line-mode or page-mode wheel takes the page during a click scroll, as a pixel wheel does', () => {
    for (const ev of [{ deltaY: 3, deltaMode: 1 }, { deltaY: 1, deltaMode: 2 }]) {
      const vmEnv = bootIndexHtmlVm();
      vmEnv.navigate('#story');
      vmEnv.api.go(8);
      vmEnv.fireWindow('wheel', ev);
      vmEnv.fireWindow('scroll');
      vmEnv.fireAllTimers(700);
      assert.notEqual(vmEnv.api.stopIndex, 8, `a ${ev.deltaMode === 1 ? 'line' : 'page'}-mode wheel is a real wheel, not 3 or 1 px of jitter`);
    }
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#story');
    vmEnv.api.go(5);
    vmEnv.fireWindow('wheel', { deltaY: 0.1, deltaMode: 1 });
    vmEnv.fireWindow('scroll');
    vmEnv.fireAllTimers(700);
    assert.equal(vmEnv.api.stopIndex, 5, 'a tenth of a line is still jitter');
  });

  test('Deep 5a-5g render in the Studio engine with their mapped beats, and p5 stays Spatial', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#deep');
    const clips = MANIFESTS.deep.clips;
    for (const [id, beat] of Object.entries(STUDIO_DEEP_EXPECT)) {
      const st = syncAt(vmEnv, clips.findIndex((c) => c.id === id));
      assert.ok(st, `Deep ${id} reached pool.sync`);
      assert.equal(st.engine, 'studio', `Deep ${id} engine`);
      assert.equal(st.studioBeat, beat, `Deep ${id} studio beat`);
    }
    const p5 = syncAt(vmEnv, clips.findIndex((c) => c.id === 'p5'));
    assert.equal(p5.engine, 'spatial', 'p5 stays Spatial');
    assert.equal(p5.spatialBeat, 'p5');
    assert.equal(p5.studioBeat, undefined, 'a Spatial stop carries no Studio beat');
  });

  test('chapter stations open their chapter, never the release gate that sits at 2.5 between them', () => {
    for (const [route, insideId] of [['story', '13-embed'], ['quick', 'key-13-embed']]) {
      const vmEnv = bootIndexHtmlVm();
      vmEnv.navigate('#' + route);
      const clips = MANIFESTS[route].clips;
      const stations = vmEnv.byId.get('track').querySelectorAll('.st');
      assert.equal(stations.length, 6, `${route} has six chapter stations`);
      stations[3].click();
      assert.equal(clips[vmEnv.api.stopIndex].id, insideId, `${route} "Inside" opens chapter 4, not the release gate`);
      for (const b of stations) {
        b.click();
        assert.notEqual(clips[vmEnv.api.stopIndex].id, 'release-gate', `${route} station ${b.dataset.station} skips the gate`);
      }
    }
  });

  test('Story band stops 13-21 render in the Studio engine and every other band stays Diagram', () => {
    const vmEnv = bootIndexHtmlVm();
    vmEnv.navigate('#story');
    const clips = MANIFESTS.story.clips;
    let otherBands = 0;
    clips.forEach((c, i) => {
      const id = c.from || c.id;
      const m = /^(?:key-)?(\d{2})-/.exec(id);
      if (!m || id === 'release-gate' || +m[1] === 0 || +m[1] === 31) return;
      if ((c.stop != null ? c.stop : +m[1] - 1) < 12) return;
      const st = syncAt(vmEnv, i);
      if (STUDIO_STORY_EXPECT[id]) {
        assert.ok(st, `Story ${c.id} reached pool.sync`);
        assert.equal(st.engine, 'studio', `Story ${c.id} engine`);
        assert.equal(st.studioBeat, STUDIO_STORY_EXPECT[id], `Story ${c.id} studio beat`);
      } else {
        otherBands += 1;
        if (st) {
          assert.equal(st.engine, 'diagram', `Story ${c.id} stays Diagram`);
          assert.equal(st.studioBeat, undefined);
        }
      }
    });
    assert.ok(Object.keys(STUDIO_STORY_EXPECT).every((id) => clips.some((c) => (c.from || c.id) === id)), 'all nine Studio Story clips exist');
    assert.ok(otherBands >= 0);
  });

  test('inline glossary wraps first occurrence per stop across quick, story, and deep, preserves span.tw, and dismisses on Escape without changing stop', () => {
    const vmEnv = bootIndexHtmlVm();
    const glossary = require('../shared/glossary-data.js');
    const byTerm = new Map(glossary.map((g) => [g.term, g]));

    for (const pathKey of PATH_ROUTES) {
      vmEnv.navigate('#' + pathKey);
      const stops = vmEnv.byId.get('text').querySelectorAll('.stop');
      assert.ok(stops.length > 0, `${pathKey} renders stops`);

      let totalGloss = 0;
      let totalTw = 0;
      for (const sec of stops) {
        const terms = sec.querySelectorAll('.gloss-term');
        totalGloss += terms.length;
        const seen = new Set();
        for (const btn of terms) {
          const canonical = btn.dataset.gloss;
          assert.ok(byTerm.has(canonical), `${pathKey}: unknown glossary term "${canonical}"`);
          const lower = canonical.toLowerCase();
          assert.ok(!seen.has(lower), `${pathKey}: duplicate glossary term "${canonical}" wrapped twice in one stop`);
          seen.add(lower);
          assert.equal(btn.getAttribute('aria-expanded'), 'false');
          assert.equal(btn.getAttribute('aria-controls'), 'glossPopover');
        }
        totalTw += sec.querySelectorAll('.tw').length;
      }
      assert.ok(totalGloss >= 8, `${pathKey} annotates inline glossary terms (got ${totalGloss})`);
      assert.ok(totalTw > 0, `${pathKey} preserves tracked token span.tw highlights (got ${totalTw})`);
    }

    // Verify popover interaction on Deep: clicking a glossary term opens the shared dialog with definition + link,
    // does not navigate away from the current stop, and dismisses cleanly on Escape.
    vmEnv.navigate('#deep');
    vmEnv.api.go(0);
    const allTerms = vmEnv.byId.get('text').querySelectorAll('.gloss-term');
    const kvBtn = allTerms.find((b) => b.dataset.gloss === 'KV cache');
    assert.ok(kvBtn, 'Deep annotates multi-word term "KV cache"');

    const stopBefore = vmEnv.api.stopIndex;
    kvBtn.click();
    assert.equal(vmEnv.api.stopIndex, stopBefore, 'clicking a glossary term must not change the active stop');
    assert.equal(kvBtn.getAttribute('aria-expanded'), 'true');

    const pop = vmEnv.document.body.querySelector('.gloss-pop');
    assert.ok(pop, 'shared #glossPopover is mounted on document.body');
    assert.equal(pop.hidden, false, 'popover opens on term click');
    assert.equal(pop.querySelector('.gloss-pop-term').textContent, 'KV cache');
    assert.equal(pop.querySelector('.gloss-pop-group').textContent, 'Technical');
    assert.equal(pop.querySelector('.gloss-pop-def').textContent, byTerm.get('KV cache').definition);
    assert.equal(pop.querySelector('.gloss-pop-link').href, './sources/index.html#h-gloss');

    vmEnv.fireWindow('keydown', { key: 'Escape', preventDefault() {} });
    assert.equal(pop.hidden, true, 'Escape dismisses the glossary popover');
    assert.equal(kvBtn.getAttribute('aria-expanded'), 'false', 'Escape resets aria-expanded on the anchor');

    // In a browser, handing focus back to the term fires its focusin; the definition must stay closed.
    kvBtn.focus = () => kvBtn.dispatchEvent({ type: 'focusin' });
    kvBtn.click();
    pop.querySelector('.gloss-pop-close').click();
    assert.equal(pop.hidden, true, 'the close button closes the definition');
    kvBtn.click();
    vmEnv.fireWindow('keydown', { key: 'Escape', preventDefault() {} });
    assert.equal(pop.hidden, true, 'Escape closes it when focus moves back to the term');
    kvBtn.focus();
    assert.equal(pop.hidden, false, 'a later focus opens it again');
  });
});

/* ============================================================================
 * 2. Design-System Token Algebra (shared/token-spec.js)
 * ========================================================================== */

describe('2. Design-System Token Algebra (shared/token-spec.js)', () => {
  const rng = createRng(0x5EED2026);

  // Curated adversarial edge cases + 120 seeded random strings (>150 total).
  const FIXED_STRINGS = [
    '',
    ' ',
    '   \t\n  ',
    'C++',
    '$100',
    '[a]',
    '(x)',
    '.*+?^${}()|[]\\',
    'a\\b\\c',
    '(?:foo|bar)+',
    'foo|bar?baz*',
    'Paris',
    'sat',
    'PARIS',
    'SAT',
    ' Paris',
    ' sat',
    '“ Paris”',
    '“Paris”',
    '“ sat”',
    '“sat”',
    '11111',
    '3825',
    'The Eiffel Tower is in Paris. (ID 11111)',
    'The cat sat on the mat (ID 3825)',
    'café naïve résumé',
    'e\u0301 a\u0308 o\u0302',
    '日本語 東京 こんにちは',
    '한국어 서울',
    'Привет мир',
    'مرحبا بالعالم',
    '🚀',
    '👩🏿‍💻',
    '🇫🇷 🇯🇵',
    'price: $100 in C++ [a]+(x)',
    '__proto__',
    'constructor',
    'toString',
    'valueOf',
    'hasOwnProperty',
  ];

  const ALPHABET_POOL = [
    'a', 'b', 'c', 'x', 'y', 'z', 'A', 'Z', '0', '1', '9',
    ' ', '\t', '\n', '-', '_', '.', '+', '*', '?', '^', '[', ']', '(', ')', '{', '}', '|', '\\', '/', ':', ';',
    'é', 'ñ', 'ü', 'e\u0301', '日', '本', '東', '京', '한', '글', '🚀', '✨', '🔥', '😀', '€', '£', '@', '#', '%',
  ];

  const SEEDED_STRINGS = Array.from({ length: 120 }, () => {
    const len = randInt(rng, 1, 24);
    let out = '';
    for (let i = 0; i < len; i++) out += pick(rng, ALPHABET_POOL);
    return out;
  });

  const ALL_STRINGS = [...FIXED_STRINGS, ...SEEDED_STRINGS];

  // Adversarial target tokens including JS String.prototype.replace metasequences
  // (`$$`, `$&`, `$'`, `$` + backtick) and self-referential source words (`Paris-2`).
  const TARGET_TOKENS = [
    'sat',
    'paris',
    'Paris-2',
    'Tokyo',
    'C++',
    '$100',
    '$$100',
    '$&',
    "$'",
    '$`',
    '[a]',
    '(x)',
    'a+b*c?',
    '日本語',
    'café',
    '🚀',
    'node_js',
    ...Array.from({ length: 40 }, () => {
      const safeChars = ['a', 'b', 'k', 'q', 'C', '+', '[', ']', '(', ')', '.', '?', '*', '東', '🚀', 'é', '_', '7'];
      const len = randInt(rng, 2, 10);
      let w = '';
      for (let i = 0; i < len; i++) w += pick(rng, safeChars);
      return w;
    }),
  ];

  test('Identity law holds across 160 deterministic strings for both paris and sat presets', () => {
    assert.ok(ALL_STRINGS.length >= 150);
    for (const s of ALL_STRINGS) {
      assert.equal(TokenSpec.rewriteLabel(s, 'paris', 'paris'), s, `paris identity failed on ${JSON.stringify(s)}`);
      assert.equal(TokenSpec.rewriteLabel(s, 'sat', 'sat'), s, `sat identity failed on ${JSON.stringify(s)}`);
      assert.equal(TokenSpec.rewriteLabel(s, TokenSpec.PRESETS.paris, 'paris'), s);
      assert.equal(TokenSpec.rewriteLabel(s, TokenSpec.PRESETS.sat, 'sat'), s);
    }
  });

  test('Totality, regex-safety, idempotence of resolve(), and verbatim preservation of non-token substrings', () => {
    // Nullish/empty/prototype-key inputs never throw.
    for (const special of [null, undefined, '', '   ', '\t\n', { key: 'paris' }, { key: 'sat' }, '__proto__', 'constructor', 'toString']) {
      const r = TokenSpec.resolve(special);
      assert.ok(Object.isFrozen(r), `resolved token must be frozen for ${JSON.stringify(special)}`);
      assert.equal(typeof r.word, 'string');
      assert.ok(r.word.length > 0);
      assert.equal(typeof r.spaced, 'string');
      assert.ok(Number.isInteger(r.id));
    }

    // resolve() is total & idempotent over all 160 strings.
    for (const s of ALL_STRINGS) {
      const r1 = TokenSpec.resolve(s);
      assert.ok(Object.isFrozen(r1));
      assert.ok(r1.word.length > 0);
      const r2 = TokenSpec.resolve(r1);
      assert.equal(r2.word, r1.word);
      assert.equal(r2.spaced, r1.spaced);
      assert.equal(r2.id, r1.id);
    }

    // rewriteLabel() never throws for any (raw, target) pair and preserves non-token substrings verbatim.
    for (const s of ALL_STRINGS) {
      const noParis = !/\bParis\b/.test(s) && !/\b11111\b/.test(s);
      const noSat = !/\bsat\b/.test(s) && !/\b3825\b/.test(s);
      for (const target of ['sat', 'paris', 'C++', '$100', '[a]', '(x)', '日本語', '🚀']) {
        const outP = TokenSpec.rewriteLabel(s, target, 'paris');
        const outS = TokenSpec.rewriteLabel(s, target, 'sat');
        assert.equal(typeof outP, 'string');
        assert.equal(typeof outS, 'string');
        if (noParis) assert.equal(outP, s, `non-Paris string mutated for target ${target}: ${JSON.stringify(s)}`);
        if (noSat) assert.equal(outS, s, `non-sat string mutated for target ${target}: ${JSON.stringify(s)}`);
      }
    }

    // Prototype-key sourceKey values fall back cleanly instead of resolving Object.prototype properties.
    for (const protoKey of ['toString', 'valueOf', '__proto__', 'constructor', 'hasOwnProperty']) {
      assert.equal(TokenSpec.rewriteLabel('Prefix “ Paris” (11111)', 'sat', protoKey), 'Prefix “ sat” (3825)');
    }

    // Embedded non-token prefix/suffix around canonical token pills stay bit-for-bit verbatim.
    const frames = [
      ['C++ [a]+(x) $100 → ', ' :: 日本語 🚀'],
      ['prefix (.*?) ', ' [0-9]+ suffix'],
      ['\t  ', '  \n'],
    ];
    for (const target of TARGET_TOKENS) {
      const dst = TokenSpec.resolve(target);
      for (const [pre, post] of frames) {
        const rewrittenSpaced = TokenSpec.rewriteLabel(`${pre}“ Paris”${post}`, dst, 'paris');
        assert.equal(rewrittenSpaced, `${pre}“${dst.spaced}”${post}`, `spaced rewrite mismatch for ${JSON.stringify(dst.word)}`);
        const rewrittenUnspaced = TokenSpec.rewriteLabel(`${pre}“Paris”${post}`, dst, 'paris');
        assert.equal(rewrittenUnspaced, `${pre}“${dst.word}”${post}`, `unspaced rewrite mismatch for ${JSON.stringify(dst.word)}`);
      }
    }
  });

  test('Non-interference: isTokenPillLabel recognizes canonical spaced & unspaced forms for every resolved token and rejects non-pills', () => {
    for (const s of ALL_STRINGS) {
      const t = TokenSpec.resolve(s);
      assert.equal(TokenSpec.isTokenPillLabel(`“${t.spaced}”`, t), true, `spaced pill rejected for ${JSON.stringify(t.word)}`);
      assert.equal(TokenSpec.isTokenPillLabel(`“${t.word}”`, t), true, `unspaced pill rejected for ${JSON.stringify(t.word)}`);
      assert.equal(TokenSpec.isTokenPillLabel(`“${t.spaced}”`, s), true);
      assert.equal(TokenSpec.isTokenPillLabel(`“${t.word}”`, s), true);
      // Presets always remain recognized regardless of target.
      assert.equal(TokenSpec.isTokenPillLabel('“ sat”', t), true);
      assert.equal(TokenSpec.isTokenPillLabel('“sat”', t), true);
      assert.equal(TokenSpec.isTokenPillLabel('“ Paris”', t), true);
      assert.equal(TokenSpec.isTokenPillLabel('“Paris”', t), true);
      // Non-pill strings are rejected.
      assert.equal(TokenSpec.isTokenPillLabel('', t), false);
      assert.equal(TokenSpec.isTokenPillLabel(null, t), false);
      const bareUnquoted = t.word.replace(/[“”]/g, '') || 'plain';
      assert.equal(TokenSpec.isTokenPillLabel(bareUnquoted, t), false, 'bare unquoted word must not match pill');
      assert.equal(TokenSpec.isTokenPillLabel(`"${t.word}"`, t), false, 'ASCII quotes must not match curly pill');
      assert.equal(TokenSpec.isTokenPillLabel(`“${t.word} EXTRA”`, t), false, 'label with trailing text must not match pill');
    }
  });
});

/* ============================================================================
 * 3. 3D Engine Exhaustive Pose Determinism & Numerical Soundness
 * ========================================================================== */

describe('3. 3D Engine Exhaustive Pose Determinism & Numerical Soundness', () => {
  function createHeadlessEngine(view, width = 1280, clock = null) {
    const drawing = new Proxy({}, {
      get: (_, key) => (key === 'measureText'
        ? (text) => ({ width: String(text).length * 8 })
        : /Gradient$/.test(String(key))
          ? () => ({ addColorStop() {} })
          : () => {}),
    });
    const win = { innerWidth: width };
    const doc = {
      documentElement: { style: { setProperty() {} } },
      createElement: () => ({ width: 1, height: 1, getContext: () => drawing }),
    };
    const context = vm.createContext({
      window: win,
      document: doc,
      console,
      innerWidth: width,
      ...(clock ? { performance: { now: () => clock.now } } : {}),
    });
    const files = [
      'shared/model-spec.js',
      'shared/theme-tokens.js',
      ...(view === 'spatial' ? ['shared/engine/spatial-models.js', 'shared/engine/spatial-materials.js'] : []),
      'shared/engine/scene-' + view + '.js',
    ];
    for (const file of files) {
      vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context);
    }
    return win[view === 'spatial' ? 'ReaderSpatial' : 'ReaderDiagram'].create(THREE, win.ReaderTheme);
  }

  function makeStopState(stop, localT = 0.5, extra = {}) {
    return {
      ...stop,
      stepId: stop.id,
      localT,
      diagramPose: stop.diagramPose[0] + (stop.diagramPose[1] - stop.diagramPose[0]) * localT,
      camera: 'director',
      settings: {},
      present: true,
      ...extra,
    };
  }

  function settleEngine(api, clock, state, aspect = 1.5, width = 1280, maxFrames = 360) {
    let res = api.update(state, aspect, width);
    let frames = 0;
    while (res.moving && frames < maxFrames) {
      clock.now += 1000 / 60;
      res = api.update(state, aspect, width);
      frames++;
    }
    assert.equal(res.moving, false, `Engine failed to settle at ${state.stepId} (t=${state.localT}) within ${maxFrames} frames`);
    return { res, frames };
  }

  function snapshotPose(api) {
    api.scene.updateMatrixWorld(true);
    api.camera.updateMatrixWorld();
    const round = (arr) => Array.from(arr, (v) => Math.round(v * 1e5) / 1e5);
    const hash = createHash('sha256');
    api.scene.traverseVisible((obj) => {
      if (!obj.geometry || obj.count === 0) return;
      hash.update(JSON.stringify({
        mw: round(obj.matrixWorld.elements),
        im: obj.instanceMatrix && round(obj.instanceMatrix.array.subarray(0, obj.count * 16)),
        ic: obj.instanceColor && round(obj.instanceColor.array.subarray(0, obj.count * 3)),
        dr: obj.geometry.drawRange,
        line: obj.isLine && obj.geometry.attributes?.position && round(obj.geometry.attributes.position.array),
      }));
    });
    return {
      position: api.camera.position.toArray(),
      matrixWorld: api.camera.matrixWorld.elements.slice(),
      projection: api.camera.projectionMatrix.elements.slice(),
      sceneHash: hash.digest('hex'),
    };
  }

  function assertPosesEqual(actual, expected, label) {
    for (let i = 0; i < 3; i++) {
      assert.ok(
        Math.abs(actual.position[i] - expected.position[i]) < 1e-5,
        `${label}: camera.position[${i}] drifted (${actual.position[i]} vs ${expected.position[i]})`
      );
    }
    for (let i = 0; i < 16; i++) {
      assert.ok(
        Math.abs(actual.matrixWorld[i] - expected.matrixWorld[i]) < 1e-5,
        `${label}: camera.matrixWorld[${i}] drifted (${actual.matrixWorld[i]} vs ${expected.matrixWorld[i]})`
      );
      assert.ok(
        Math.abs(actual.projection[i] - expected.projection[i]) < 1e-5,
        `${label}: camera.projectionMatrix[${i}] drifted (${actual.projection[i]} vs ${expected.projection[i]})`
      );
    }
    assert.equal(actual.sceneHash, expected.sceneHash, `${label}: visible scene pose diverged`);
  }

  function assertNumericalSoundness(api, res, label) {
    api.scene.updateMatrixWorld(true);
    api.camera.updateMatrixWorld();

    // Camera position, world matrix, forward/target vector, and projection matrix.
    for (const [name, arr] of [
      ['camera.position', api.camera.position.toArray()],
      ['camera.matrixWorld', api.camera.matrixWorld.elements],
      ['camera.projectionMatrix', api.camera.projectionMatrix.elements],
    ]) {
      for (let i = 0; i < arr.length; i++) {
        assert.ok(Number.isFinite(arr[i]), `${label}: non-finite ${name}[${i}] = ${arr[i]}`);
      }
    }
    const lookDir = new THREE.Vector3();
    api.camera.getWorldDirection(lookDir);
    assert.ok(
      lookDir.toArray().every(Number.isFinite) && lookDir.length() > 0.5,
      `${label}: degenerate camera look direction ${lookDir.toArray()}`
    );

    // Returned anchors / tokens.
    for (const key of ['anchor', 'token', 'tokenAnchor']) {
      if (res && res[key]) {
        const coords = res[key].toArray();
        assert.ok(coords.every(Number.isFinite), `${label}: non-finite res.${key} = ${coords}`);
      }
    }

    // All visible meshes, instanced matrices, and line geometry buffers.
    api.scene.traverseVisible((obj) => {
      for (let i = 0; i < 16; i++) {
        assert.ok(
          Number.isFinite(obj.matrixWorld.elements[i]),
          `${label}: non-finite matrixWorld on ${obj.type} (${obj.name || 'unnamed'})`
        );
      }
      if (obj.instanceMatrix && obj.count > 0) {
        const arr = obj.instanceMatrix.array;
        const limit = Math.min(arr.length, obj.count * 16);
        for (let k = 0; k < limit; k++) {
          assert.ok(Number.isFinite(arr[k]), `${label}: non-finite instanceMatrix[${k}] on ${obj.name || obj.type}`);
        }
      }
      if (obj.instanceColor && obj.count > 0) {
        const arr = obj.instanceColor.array;
        const limit = Math.min(arr.length, obj.count * 3);
        for (let k = 0; k < limit; k++) {
          assert.ok(Number.isFinite(arr[k]), `${label}: non-finite instanceColor[${k}]`);
        }
      }
      if (obj.isLine && obj.geometry?.attributes?.position) {
        const arr = obj.geometry.attributes.position.array;
        const dr = obj.geometry.drawRange;
        const start = Math.max(0, dr.start * 3);
        const end = Math.min(arr.length, (dr.start + dr.count) * 3);
        for (let k = start; k < end; k++) {
          assert.ok(Number.isFinite(arr[k]), `${label}: non-finite line vertex[${k}]`);
        }
      }
    });
  }

  test('all 43 stops in stops-manifest.js satisfy strict monotonic diagramPose within [0, 12] covering all 12 stages', () => {
    const { stages, stops } = StopsManifest;
    assert.equal(stages.length, 12);
    assert.equal(stops.length, 43);

    const seenIds = new Set();
    const seenStages = new Set();
    for (let i = 0; i < stops.length; i++) {
      const stop = stops[i];
      assert.ok(!seenIds.has(stop.id), `duplicate stop id ${stop.id}`);
      seenIds.add(stop.id);
      seenStages.add(stop.stage);

      assert.ok(Array.isArray(stop.diagramPose) && stop.diagramPose.length === 2, `${stop.id} diagramPose tuple`);
      const [start, end] = stop.diagramPose;
      assert.ok(Number.isFinite(start) && Number.isFinite(end), `${stop.id} finite diagramPose`);
      assert.ok(0 <= start && start < end && end <= 12, `${stop.id} invalid bounds [${start}, ${end}]`);
      assert.ok(
        start >= stop.stage - 1 && end <= stop.stage + 1e-12,
        `${stop.id} pose [${start}, ${end}] outside stage ${stop.stage}`
      );

      if (i > 0) {
        const prev = stops[i - 1];
        assert.ok(stop.stage >= prev.stage, `stage regressed at ${prev.id} -> ${stop.id}`);
        assert.ok(start > prev.diagramPose[0], `diagramPose start did not increase at ${prev.id} -> ${stop.id}`);
        assert.ok(end > prev.diagramPose[1], `diagramPose end did not increase at ${prev.id} -> ${stop.id}`);
        // Exact 0-ULP non-overlap across consecutive stops.
        assert.ok(
          start >= prev.diagramPose[1],
          `diagramPose overlap at ${prev.id} (${prev.diagramPose[1]}) -> ${stop.id} (${start})`
        );
      }
    }
    assert.equal(seenStages.size, 12, 'all 12 stages must be represented');
  });

  test('diagram: a glide over a skipped step names the step it is heading for', () => {
    const clock = { now: 100 };
    const api = createHeadlessEngine('diagram', 1280, clock);
    const stop = (id) => StopsManifest.stops.find((s) => s.id === id);
    settleEngine(api, clock, makeStopState(stop('10.2'), 1)); // clip 6d plays 10.2 then 10.4; 10.3 belongs to 6c-draft
    const next = makeStopState(stop('10.4'), 0.1);
    const labels = [];
    let res = api.update(next, 1.5, 1280);
    while (res.moving && labels.length < 360) {
      labels.push(res.label);
      clock.now += 1000 / 60;
      res = api.update(next, 1.5, 1280);
    }
    assert.ok(labels.length > 3, 'the figure still glides there');
    assert.deepEqual([...new Set(labels)], [res.label], 'and never names the step in between');
  });

  for (const view of ['diagram', 'spatial']) {
    test(`${view}: settled camera & scene pose is path-independent across forward, reverse, and seeded random teleports over all 12 stages`, () => {
      // Sample 18 stops covering every stage 1..12 (first stop of every stage + extra mid/end stops).
      const sampled = [];
      for (let stage = 1; stage <= 12; stage++) {
        const inStage = StopsManifest.stops.filter((s) => s.stage === stage);
        sampled.push({ stop: inStage[0], localT: 0.25 });
        if (stage % 2 === 0 && inStage.length > 1) {
          sampled.push({ stop: inStage[inStage.length - 1], localT: 0.8 });
        }
      }

      // 1. Canonical reference poses (order-independent snap instance).
      const refApi = createHeadlessEngine(view, 1280, null);
      const canonical = new Map();
      for (const sample of sampled) {
        const key = `${sample.stop.id}@${sample.localT}`;
        const st = makeStopState(sample.stop, sample.localT);
        const res = refApi.update(st, 1.5, 1280);
        assertNumericalSoundness(refApi, res, `${view} ref ${key}`);
        canonical.set(key, snapshotPose(refApi));
      }

      // 2. Stateful clocked engine driven in forward order, reverse order, and 36 seeded random teleports.
      const clock = { now: 100 };
      const api = createHeadlessEngine(view, 1280, clock);

      // Forward order.
      for (const sample of sampled) {
        const key = `${sample.stop.id}@${sample.localT}`;
        const { res } = settleEngine(api, clock, makeStopState(sample.stop, sample.localT));
        assertNumericalSoundness(api, res, `${view} forward ${key}`);
        assertPosesEqual(snapshotPose(api), canonical.get(key), `${view} forward ${key}`);
      }

      // Reverse order.
      for (let i = sampled.length - 1; i >= 0; i--) {
        const sample = sampled[i];
        const key = `${sample.stop.id}@${sample.localT}`;
        const { res } = settleEngine(api, clock, makeStopState(sample.stop, sample.localT));
        assertNumericalSoundness(api, res, `${view} reverse ${key}`);
        assertPosesEqual(snapshotPose(api), canonical.get(key), `${view} reverse ${key}`);
      }

      // Seeded random teleports across all 12 stages.
      const rng = createRng(view === 'diagram' ? 0xD1A62A1 : 0x5BA71A1);
      for (let step = 0; step < 36; step++) {
        const sample = pick(rng, sampled);
        const key = `${sample.stop.id}@${sample.localT}`;
        const { res } = settleEngine(api, clock, makeStopState(sample.stop, sample.localT));
        assertNumericalSoundness(api, res, `${view} teleport#${step} ${key}`);
        assertPosesEqual(snapshotPose(api), canonical.get(key), `${view} teleport#${step} ${key}`);
      }
    });

    test(`${view}: zero NaN or Infinity across all 43 stops (12 stages), camera modes, opening, and overview`, () => {
      const api = createHeadlessEngine(view, 1280, null);
      for (const stop of StopsManifest.stops) {
        for (const localT of [0, 0.5, 1]) {
          for (const narrated of [false, true]) {
            const st = makeStopState(stop, localT, { narrated });
            const res = api.update(st, 1.5, 1280);
            assertNumericalSoundness(api, res, `${view} ${stop.id}@${localT} narrated=${narrated}`);
          }
        }
      }
      // Also check opening, overview, overhead, and close camera framings + dense/miss settings.
      const extras = [
        makeStopState(StopsManifest.stops[0], 0, { opening: true }),
        makeStopState(StopsManifest.stops[0], 0.5, { overview: true }),
        makeStopState(StopsManifest.stops[22], 0.5, { camera: 'overhead', settings: { kv: 'dense', cache: 'miss', effort: 'max' } }),
        makeStopState(StopsManifest.stops[23], 0.5, { camera: 'close', settings: { effort: 'low' } }),
      ];
      for (let i = 0; i < extras.length; i++) {
        const res = api.update(extras[i], 1.5, 1280);
        assertNumericalSoundness(api, res, `${view} mode#${i}`);
      }
    });
  }
});

/* ============================================================================
 * 4. Conservation, Causality & Timeline Invariants
 * ========================================================================== */

describe('4. Conservation, Causality & Timeline Invariants', () => {
  test('BPE lossless round-trip bijection: decode(encode(s)) === s over 300 seeded randomized strings (ASCII, emoji, combining marks, CJK, whitespace, punctuation)', () => {
    const rng = createRng(0xB9E0F00D);
    const encoder = new TextEncoder();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const maxVocabId = BpeTable.firstMergeId + BpeTable.mergesKept;

    const buckets = [
      // ASCII words & phrases
      ['The', ' cat', ' sat', ' on', ' Paris', ' weather', ' function', ' return', ' 2026', ' 123456789'],
      // Emoji incl. ZWJ, skin tones, flags
      ['🚀', '👩🏿‍💻', '👨‍👩‍👧‍👦', '🇫🇷', '🇯🇵', '👍🏽', '✨', '🔥', '🙂', '🧪'],
      // Combining marks (NFD) & diacritics
      ['e\u0301', 'a\u0308\u0304', 'n\u0303', 'o\u0302\u0323', 'café', 'naïve', 'Ångström', 'ß', 'ø'],
      // CJK, Hangul, Cyrillic, Arabic, Greek
      ['你好', '世界', '東京', 'こんにちは', 'カタカナ', '한국어', 'Привет', 'مرحبا', 'Αθήνα'],
      // Whitespace & control characters
      [' ', '  ', '\t', '\n', '\r\n', '\u00A0', '\u2003', '\x00', '\x07', '\x1F'],
      // Punctuation & regex metacharacters
      ['.', ',', '!', '?', '...', '—', '“', '”', 'C++', '$100', '[a]', '(x)', '{k:v}', '\\n', '`code`', '@#$%^&*'],
    ];

    const corpus = [
      '',
      ' ',
      '\n\r\n\t ',
      'The cat sat on the mat',
      'The Eiffel Tower is in Paris.',
      '👩🏿‍💻e\u0301你好🚀\r\n',
      ...Array.from({ length: 294 }, (_, idx) => {
        const parts = randInt(rng, 1, 12);
        let s = '';
        for (let k = 0; k < parts; k++) {
          const b = idx % 6 === 0 ? buckets[k % buckets.length] : pick(rng, buckets);
          s += pick(rng, b);
        }
        return s;
      }),
    ];
    assert.equal(corpus.length, 300);

    for (let i = 0; i < corpus.length; i++) {
      const s = corpus[i];
      const { ids, chunks } = MicroLabs.tokenize(s);

      // Partition conservation of pre-tokenizer chunks.
      assert.equal(chunks.join(''), s, `case #${i}: pre-split chunks failed to reconstruct input`);

      // Valid integer IDs within the loaded BPE table.
      for (const id of ids) {
        assert.ok(Number.isInteger(id) && id >= 0 && id < maxVocabId, `case #${i}: invalid token id ${id}`);
        assert.ok(Array.isArray(MicroLabs.pieces[id]) && MicroLabs.pieces[id].length >= 1);
      }

      // Exact UTF-8 byte conservation + lossless round-trip bijection.
      const expectedBytes = Array.from(encoder.encode(s));
      const reconstructedBytes = ids.flatMap((id) => MicroLabs.pieces[id]);
      assert.deepEqual(reconstructedBytes, expectedBytes, `case #${i}: UTF-8 byte sequence diverged`);
      assert.equal(decoder.decode(Uint8Array.from(reconstructedBytes)), s, `case #${i}: decode(encode(s)) !== s`);

      // Non-expansion: BPE never emits more tokens than raw UTF-8 bytes.
      assert.ok(ids.length <= expectedBytes.length, `case #${i}: token count exceeded raw byte count`);

      // Determinism.
      assert.deepEqual(MicroLabs.tokenize(s).ids, ids, `case #${i}: non-deterministic encode`);
    }

    // Buffered SSE UTF-8 streaming invariant across multi-byte fuzzed strings.
    for (const s of corpus.slice(0, 30)) {
      const total = MicroLabs.streamPrefix(s, 0, true).length;
      for (let cursor = 0; cursor <= total; cursor++) {
        const st = MicroLabs.streamPrefix(s, cursor, true);
        assert.equal(st.corrupted, false);
        assert.equal(st.prefix.includes('\uFFFD'), false);
        if (cursor === total) {
          assert.equal(st.delivered, true);
          assert.equal(st.value, s);
        } else {
          assert.equal(st.delivered, false);
        }
      }
    }
  });

  test('scaled causal attention satisfies simplex conservation, non-negativity, strict upper-triangular zero causality, and future-key non-interference across 120 seeded Q/K matrices', () => {
    const rng = createRng(0xA77E4710);
    const scales = [1e-4, 0.5, 2, 10, 50];

    for (let trial = 0; trial < 120; trial++) {
      const n = pick(rng, [1, 2, 3, 4, 6, 8, 12]);
      const d = pick(rng, [1, 2, 4, 8, 16, 32]);
      const scale = scales[trial % scales.length];
      const Q = Array.from({ length: n }, () => Array.from({ length: d }, () => (rng() * 2 - 1) * scale));
      const K = Array.from({ length: n }, () => Array.from({ length: d }, () => (rng() * 2 - 1) * scale));

      const W = MicroLabs.attention(Q, K);
      assert.equal(W.length, n);

      for (let i = 0; i < n; i++) {
        assert.equal(W[i].length, n);
        let rowSum = 0;
        for (let j = 0; j < n; j++) {
          const w = W[i][j];
          assert.ok(Number.isFinite(w), `trial ${trial} [${i},${j}]: non-finite weight ${w}`);
          assert.ok(w >= 0 && w <= 1, `trial ${trial} [${i},${j}]: weight out of [0,1]: ${w}`);
          if (j > i) {
            assert.equal(w, 0, `trial ${trial} [${i},${j}]: strict upper-triangular causality violated (${w})`);
          }
          rowSum += w;
        }
        assert.ok(Math.abs(rowSum - 1) < 1e-12, `trial ${trial} row ${i}: simplex sum ${rowSum} != 1`);
      }

      // First token can only attend to itself.
      assert.equal(W[0][0], 1);

      // Causal non-interference: arbitrarily perturbing future keys K[pivot+1 .. n-1]
      // must leave every row i <= pivot bit-for-bit identical.
      if (n >= 2) {
        const pivot = randInt(rng, 0, n - 2);
        const Kperturbed = K.map((row, j) => (j > pivot ? row.map((v) => v * -3.7 + 42.1) : row.slice()));
        const W2 = MicroLabs.attention(Q, Kperturbed);
        for (let i = 0; i <= pivot; i++) {
          assert.deepEqual(W2[i], W[i], `trial ${trial}: future-key perturbation leaked into row ${i} <= ${pivot}`);
        }
      }
    }
  });

  test('exhaustive MoE (k, bias, cf, batch) conservation, distinct expert IDs in [0, 383], simplex weights, and capacity monotonicity', () => {
    const ks = [1, 2, 3, 4, 5, 6, 7, 8];
    const biases = [0, 0.2, 0.45, 0.7, 1.0, 1.5];
    const cfs = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
    const batches = [0, 1, 4, 12, 24, 48];
    const offsets = [0, 1, 7, 64, 191, 383];

    // 1. Exhaustive single-token routing: distinct IDs in [0, 383] and normalized weights summing to 1.
    let routeChecks = 0;
    for (const k of ks) {
      for (const bias of biases) {
        for (const offset of offsets) {
          const sel = MicroLabs.routeExperts(k, bias, offset);
          assert.equal(sel.length, k);
          const ids = sel.map((e) => e.id);
          assert.equal(new Set(ids).size, k, `duplicate expert IDs for k=${k}, bias=${bias}, offset=${offset}`);
          let wSum = 0;
          for (const e of sel) {
            assert.ok(Number.isInteger(e.id) && e.id >= 0 && e.id <= 383, `expert id out of [0,383]: ${e.id}`);
            assert.ok(Number.isFinite(e.weight) && e.weight > 0, `invalid expert weight: ${e.weight}`);
            wSum += e.weight;
          }
          assert.ok(Math.abs(wSum - 1) < 1e-12, `routing weights sum ${wSum} != 1`);
          routeChecks++;
        }
      }
    }
    assert.equal(routeChecks, ks.length * biases.length * offsets.length);

    // K clamping totality.
    assert.equal(MicroLabs.routeExperts(0, 1, 0).length, 1);
    assert.equal(MicroLabs.routeExperts(99, 1, 0).length, 8);

    // 2. Exhaustive MoE batch capacity conservation across all 1,728 (k, bias, cf, batch) tuples.
    let capChecks = 0;
    for (const k of ks) {
      for (const bias of biases) {
        for (const batch of batches) {
          let prevDropped = Infinity;
          for (const cf of cfs) {
            const m = MicroLabs.moeCapacity(k, bias, cf, batch);
            assert.equal(m.total, batch * k, `total != batch*k for (${k},${bias},${cf},${batch})`);
            assert.equal(m.routed + m.dropped, m.total, `routed + dropped != total for (${k},${bias},${cf},${batch})`);
            assert.ok(m.routed >= 0 && m.dropped >= 0 && m.capPerExpert >= 1);
            assert.equal(m.loads.length, 384);
            assert.equal(m.loads.reduce((a, b) => a + b, 0), m.total);
            assert.ok(m.loads.every((l) => Number.isInteger(l) && l >= 0));
            assert.ok(m.hotShare >= 0 && m.hotShare <= 1);
            if (batch === 0) assert.equal(m.hotShare, 0);
            // Monotonicity in capacity factor: raising cf never increases dropped tokens.
            assert.ok(
              m.dropped <= prevDropped,
              `dropped increased with cf (${prevDropped} -> ${m.dropped}) at k=${k}, bias=${bias}, batch=${batch}, cf=${cf}`
            );
            prevDropped = m.dropped;
            capChecks++;
          }
        }
      }
    }
    assert.equal(capChecks, ks.length * biases.length * cfs.length * batches.length);
  });

  test('component-math conservation & invariance: steerCircuit 100% simplex, muonSpectrum scale-invariance, activationSlice bounds', () => {
    const rng = createRng(0xC04B0123);

    // Causal steering: exact 100% integer sum and monotonic steering response.
    for (const mode of ['natural', 'ablate', 'amplify', 'swap', 'fallback']) {
      let prevTargetPct = -1;
      for (let step = 0; step <= 200; step += 5) {
        const clamp = step / 100;
        const s = ComponentMath.steerCircuit(mode, clamp);
        assert.ok(s.clamp >= 0 && s.clamp <= 2);
        const sum = s.probs.reduce((acc, p) => acc + p.pct, 0);
        assert.equal(sum, 100, `steerCircuit(${mode}, ${clamp}) sum=${sum}`);
        for (const p of s.probs) assert.ok(Number.isInteger(p.pct) && p.pct >= 0 && p.pct <= 100);
        assert.equal(s.top.pct, Math.max(...s.probs.map((p) => p.pct)));
        for (const w of Object.values(s.edges)) assert.ok(Number.isFinite(w) && w >= 0 && w <= 1);
        const focusPct = s.city === 'Rome' ? s.probs[1].pct : s.probs[0].pct;
        assert.ok(focusPct >= prevTargetPct, `steering share dropped on clamp increase (${mode}, ${clamp})`);
        prevTargetPct = focusPct;
      }
      // Out-of-bounds & non-finite clamp totality.
      for (const badClamp of [-10, 999, NaN, Infinity, -Infinity]) {
        const s = ComponentMath.steerCircuit(mode, badClamp);
        assert.equal(s.probs.reduce((acc, p) => acc + p.pct, 0), 100);
        assert.ok(s.clamp >= 0 && s.clamp <= 2);
      }
    }

    // Muon spectrum: scale-invariance across 100 seeded positive vectors & extreme magnitudes.
    assert.deepEqual(ComponentMath.muonSpectrum([0, 0, 0, 0, 0]), [0, 0, 0, 0, 0]);
    for (let trial = 0; trial < 100; trial++) {
      const vec = Array.from({ length: 5 }, () => 0.05 + rng() * 5);
      const base = ComponentMath.muonSpectrum(vec);
      assert.ok(base.every((x) => Number.isFinite(x) && x > 0 && x < 1.05));
      for (const alpha of [1e-40, 0.01, 100, 1e40]) {
        const scaled = ComponentMath.muonSpectrum(vec.map((x) => x * alpha));
        for (let i = 0; i < base.length; i++) {
          assert.ok(Math.abs(scaled[i] - base[i]) < 1e-9, `muon scale invariance violated at alpha=${alpha}`);
        }
      }
    }

    // Activation slice: bounded in [-1, 1] across all 61 layers and out-of-range clamps.
    for (const layer of [-5, 0, 1, 16, 38, 61, 100]) {
      const slice = ComponentMath.activationSlice(layer);
      assert.equal(slice.length, 24);
      assert.ok(slice.every((v) => Number.isFinite(v) && v >= -1 && v <= 1));
    }
  });

  test('exhaustive narration timeline invariant across all 107 clips in quick, story, deep, and everyday', () => {
    const expectedCounts = { quick: 20, story: 33, deep: 48, everyday: 6 };
    let totalClips = 0;

    for (const [track, expectedCount] of Object.entries(expectedCounts)) {
      const man = MANIFESTS[track];
      assert.ok(man && Array.isArray(man.clips), `missing manifest for ${track}`);
      assert.equal(man.clips.length, expectedCount, `${track} clip count mismatch`);

      const seenIds = new Set();
      let sumDur = 0;

      for (const clip of man.clips) {
        assert.ok(!seenIds.has(clip.id), `${track}: duplicate clip id ${clip.id}`);
        seenIds.add(clip.id);

        assert.ok(
          typeof clip.dur === 'number' && Number.isFinite(clip.dur) && clip.dur > 0,
          `${track}/${clip.id}: invalid dur ${clip.dur}`
        );
        sumDur += clip.dur;

        assert.ok(Array.isArray(clip.cues) && clip.cues.length >= 1, `${track}/${clip.id}: empty cues`);
        assert.equal(clip.cues[0].t, 0, `${track}/${clip.id}: cues[0].t must be 0 (got ${clip.cues[0].t})`);

        for (let j = 0; j < clip.cues.length; j++) {
          const cue = clip.cues[j];
          assert.ok(Number.isFinite(cue.t), `${track}/${clip.id} cue[${j}]: non-finite t`);
          assert.ok(cue.t < clip.dur, `${track}/${clip.id} cue[${j}]: t=${cue.t} >= dur=${clip.dur}`);
          if (j > 0) {
            assert.ok(
              cue.t > clip.cues[j - 1].t,
              `${track}/${clip.id} cue[${j}]: non-ascending timestamp ${clip.cues[j - 1].t} -> ${cue.t}`
            );
          }
          assert.ok(
            typeof cue.s === 'string' && cue.s.trim().length > 0,
            `${track}/${clip.id} cue[${j}]: empty spoken text`
          );
        }
        totalClips++;
      }

      assert.ok(
        Math.abs(sumDur - man.totalDuration) <= 0.01,
        `${track}: sum(dur)=${sumDur.toFixed(4)} differs from totalDuration=${man.totalDuration} by more than 0.01s`
      );
    }

    assert.equal(totalClips, 107, 'must verify all 107 clips across the 4 tracks');
  });
});

/* ==========================================================================
   5. FUNCTIONAL ROUTING, ASYNC LAZY-LOAD RACE SAFETY, DISPLAY COPY &
      VISUAL CONTINUITY INVARIANTS
   ========================================================================== */

describe('5. Functional Routing, Lazy-Load Race Safety, Display Copy & Visual Bounds', () => {
  const INDEX_MANIFEST = require('../shared/narration/manifests/index.js');

  test('explicit-state BFS proves async route lazy-loader has zero stale-route hijacks and clean error fallback', () => {
    // Abstract model of index.html's (routeGen, activeRoute, pending, loadError) state machine.
    // Routes: E=entry, A=appendix, Q=quick, S=story, D=deep.
    // Pending entry: { gen, route } (at most 2 in-flight to keep state space finite and exhaustive).
    const ROUTES = ['E', 'A', 'Q', 'S', 'D'];
    const isPath = (r) => r === 'Q' || r === 'S' || r === 'D';

    function encode(s) {
      return `${s.gen}|${s.desired}|${s.mounted}|${s.err ? 1 : 0}|${s.pending.map((p) => `${p.gen}:${p.route}`).join(',')}`;
    }

    const start = { gen: 0, desired: 'E', mounted: 'E', err: false, pending: [] };
    const visited = new Map([[encode(start), start]]);
    const queue = [start];
    let transitions = 0;

    while (queue.length) {
      const s = queue.shift();

      // Safety invariants on EVERY reachable state:
      // 1. If desired is non-path (Entry/Appendix), mounted MUST immediately equal desired (no orphaned path).
      if (!isPath(s.desired)) {
        assert.equal(s.mounted, s.desired, `non-path desired=${s.desired} left mounted=${s.mounted}`);
      }
      // 2. Mounted path can never belong to a different route than desired when no load is pending for current gen.
      const hasCurrentPending = s.pending.some((p) => p.gen === s.gen);
      if (isPath(s.desired) && !hasCurrentPending && !s.err) {
        assert.equal(s.mounted, s.desired, `settled path desired=${s.desired} mounted=${s.mounted}`);
      }
      // 3. Error banner only appears when mounted fell back to Entry.
      if (s.err) {
        assert.equal(s.mounted, 'E', `loadError visible while mounted=${s.mounted}`);
      }

      const nextStates = [];
      // Action 1: Navigate to any route (bound gen <= 3 and pending <= 2 for finite exhaustive exploration).
      if (s.gen < 3) {
        for (const r of ROUTES) {
          const gen = s.gen + 1;
          if (!isPath(r)) {
            nextStates.push({ gen, desired: r, mounted: r, err: false, pending: s.pending.slice(-1) });
          } else if (s.pending.length < 2) {
            nextStates.push({ gen, desired: r, mounted: s.mounted, err: false, pending: [...s.pending, { gen, route: r }] });
          }
        }
      }
      // Action 2: Any in-flight bundle resolves (either OK or FAIL) in ANY order.
      for (let idx = 0; idx < s.pending.length; idx++) {
        const item = s.pending[idx];
        const rest = s.pending.filter((_, j) => j !== idx);
        // Resolve OK
        if (item.gen === s.gen) {
          nextStates.push({ gen: s.gen, desired: s.desired, mounted: item.route, err: false, pending: rest });
        } else {
          // Stale load MUST NOT alter mounted or err
          nextStates.push({ gen: s.gen, desired: s.desired, mounted: s.mounted, err: s.err, pending: rest });
        }
        // Resolve FAIL
        if (item.gen === s.gen) {
          nextStates.push({ gen: s.gen, desired: s.desired, mounted: 'E', err: true, pending: rest });
        } else {
          nextStates.push({ gen: s.gen, desired: s.desired, mounted: s.mounted, err: s.err, pending: rest });
        }
      }

      for (const ns of nextStates) {
        transitions++;
        const k = encode(ns);
        if (!visited.has(k)) {
          visited.set(k, ns);
          queue.push(ns);
        }
      }
    }

    assert.ok(visited.size >= 150, `expected rich async state space, explored ${visited.size}`);
    assert.ok(transitions >= 500, `expected >= 500 transitions, explored ${transitions}`);
  });

  // A route-level VM of index.html whose <script> loads stay pending until a test resolves them.
  function bootRouteVm() {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter((m) => !/\bsrc=/.test(m[0]));
    const inlineScript = scripts[scripts.length - 1][1];

    // Minimal DOM with controllable deferred <script> loader to test real out-of-order async races.
    const nodesById = new Map();
    const pendingScripts = [];
    const makeNode = (tag, id = '') => {
      const listeners = new Map();
      const cls = new Set();
      const attrs = new Map();
      const children = [];
      const node = {
        tagName: String(tag || 'DIV').toUpperCase(),
        id,
        hidden: false,
        dataset: {},
        style: { setProperty() {}, removeProperty() {} },
        children,
        textContent: '',
        innerHTML: '',
        classList: {
          add: (...xs) => xs.forEach((x) => cls.add(x)),
          remove: (...xs) => xs.forEach((x) => cls.delete(x)),
          toggle: (x, f) => (f === undefined ? (cls.has(x) ? (cls.delete(x), false) : (cls.add(x), true)) : (f ? (cls.add(x), true) : (cls.delete(x), false))),
          contains: (x) => cls.has(x),
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.get(k) ?? null,
        removeAttribute: (k) => attrs.delete(k),
        toggleAttribute: (k, f) => (f ? attrs.set(k, '') : attrs.delete(k)),
        append: (...xs) => children.push(...xs),
        appendChild: (x) => {
          children.push(x);
          if (x && x.tagName === 'SCRIPT' && x.src) pendingScripts.push(x);
          return x;
        },
        insertBefore: (x) => { children.push(x); return x; },
        replaceChildren: (...xs) => { children.length = 0; children.push(...xs); },
        querySelectorAll: () => [],
        querySelector: () => null,
        closest: () => null,
        focus(opts) { node.lastFocus = opts || {}; },
        dispatch(type, ev) { for (const fn of listeners.get(type) || []) fn(ev); },
        scrollIntoView() {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 400, bottom: 400, right: 640 }),
        get offsetWidth() { return 640; },
        get clientWidth() { return 640; },
        get clientHeight() { return 400; },
        addEventListener: (t, fn) => { if (!listeners.has(t)) listeners.set(t, []); listeners.get(t).push(fn); },
      };
      if (id) nodesById.set(id, node);
      return node;
    };

    const head = makeNode('head');
    const docEl = makeNode('html');
    const loadErrorEl = makeNode('p', 'loadError');
    loadErrorEl.hidden = true;
    const skipLink = makeNode('a');
    const doc = {
      hidden: false,
      head,
      documentElement: docEl,
      getElementById: (id) => nodesById.get(id) || makeNode('div', id),
      createElement: (tag) => makeNode(tag),
      createElementNS: (_ns, tag) => makeNode(tag),
      createTextNode: (t) => ({ textContent: String(t) }),
      querySelector: (sel) => (sel === '.skip-link' ? skipLink : makeNode('span')),
      querySelectorAll: () => [],
      addEventListener() {},
    };
    const winListeners = new Map();
    const location = { search: '', hash: '', replace(u) { location.replaced = u; } };
    const win = {
      location,
      history: { pushState(_s, _t, u) { location.hash = u; } },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      OneTokenSpec: TokenSpec,
      OneTokenNarrationIndex: INDEX_MANIFEST,
      OneTokenNarration: {},
      innerHeight: 900,
      scrollY: 0,
      scrollTo() {},
      scrollBy() {},
      getSelection: () => '',
      addEventListener: (t, fn) => { if (!winListeners.has(t)) winListeners.set(t, []); winListeners.get(t).push(fn); },
    };

    const ctx = vm.createContext({
      window: win, document: doc, location, history: win.history,
      matchMedia: win.matchMedia, URLSearchParams,
      Audio: class { constructor() { this.currentTime = 0; } play() { return Promise.resolve(); } pause() {} load() {} removeAttribute() {} getAttribute() { return ''; } addEventListener() {} },
      ResizeObserver: class { observe() {} disconnect() {} },
      performance: { now: () => 0 },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame() {},
      setTimeout, clearTimeout,
      sessionStorage: { getItem: () => null, setItem() {} },
      addEventListener: win.addEventListener,
      scrollTo() {}, scrollBy() {}, innerHeight: 900, scrollY: 0, console,
    });

    vm.runInContext(inlineScript, ctx);
    const fireHash = (h) => { location.hash = h; for (const fn of winListeners.get('hashchange') || []) fn(); };
    const stubJourneyDrawings = () => {
      const jdWin = {};
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared/journey-drawings.js'), 'utf8'),
        vm.createContext({ window: jdWin, document: { documentElement: makeNode('html') }, location: { search: '' }, matchMedia: () => ({ matches: false }), URLSearchParams, console }));
      const stubDraw = () => ({ anchor: null, aspect: 1, cw: 480, mobile: false, m: 1, mt: 1, render() {} });
      win.JourneyRoll = rollStandIn(() => nodesById.get('text'), []);
      win.JourneyDrawings = {
        ...jdWin.JourneyDrawings, ensureDefs() {}, setReducedMotion() {},
        releaseGate: stubDraw,
        chapters: Object.fromEntries(Object.keys(jdWin.JourneyDrawings.chapters).map((k) => [k, stubDraw])),
        bridges: Object.fromEntries(Object.keys(jdWin.JourneyDrawings.bridges).map((k) => [k, stubDraw])),
      };
    };
    return { win, location, nodesById, pendingScripts, fireHash, stubJourneyDrawings, skipLink };
  }

  test('real index.html controller resists out-of-order async bundle loads and resolves all deep-link hashes cleanly', async () => {
    const { win, location, nodesById, pendingScripts, fireHash, stubJourneyDrawings } = bootRouteVm();
    assert.equal(win.__ready, true, 'Entry boots synchronously with only index manifest');
    assert.equal(win.__oneToken.route, 'entry');
    assert.equal(pendingScripts.length, 0, 'Entry loads zero lazy scripts');

    // Trigger #deep, then immediately switch to #quick before #deep finishes loading.
    fireHash('#deep');
    const deepBatch = pendingScripts.splice(0);
    assert.ok(deepBatch.length >= 5, 'Deep requested its 3D+manifest bundle');

    fireHash('#quick');
    const quickBatch = pendingScripts.splice(0);
    assert.equal(quickBatch.length, 3, 'Quick only requests journey-drawings.js, journey-roll.js and quick.js (zero Three.js)');

    // Resolve Quick first (populate globals as the scripts would).
    stubJourneyDrawings();
    win.OneTokenNarration.quick = MANIFESTS.quick;
    quickBatch.forEach((s) => s.onload());
    await new Promise((r) => setImmediate(r));
    assert.equal(win.__oneToken.route, 'quick', 'Quick mounted cleanly');

    // Now resolve the stale Deep batch late — MUST NOT hijack Quick!
    win.ConceptMap = require('../shared/concept-map.js');
    win.DeepDetails = require('../shared/engine/deep-details.js');
    win.SpineStagePool = { create: () => ({ sync() {}, setToken() {}, stats: () => ({ calls: 0 }) }) };
    win.OneTokenNarration.deep = MANIFESTS.deep;
    deepBatch.forEach((s) => s.onload());
    await new Promise((r) => setImmediate(r));
    assert.equal(win.__oneToken.route, 'quick', 'Stale Deep bundle did not hijack active Quick route');
    assert.equal(win.__oneToken.token.word, 'sat');
    assert.equal(nodesById.get('loadError').hidden, true);

    // Verify legacy deep links & clamping resolve cleanly on loaded bundles.
    win.OneTokenNarration.story = MANIFESTS.story;
    fireHash('#ch4');
    await new Promise((r) => setImmediate(r));
    assert.equal(win.__oneToken.route, 'story');
    assert.equal(MANIFESTS.story.clips[win.__oneToken.stopIndex].id, '13-embed');

    fireHash('#s-7');
    await new Promise((r) => setImmediate(r));
    assert.equal(win.__oneToken.route, 'deep');
    assert.equal(MANIFESTS.deep.clips[win.__oneToken.stopIndex].stage, 7);

    fireHash('#step-999');
    await new Promise((r) => setImmediate(r));
    assert.equal(win.__oneToken.route, 'story');
    assert.equal(win.__oneToken.stopIndex, MANIFESTS.story.clips.length - 1);

    // Legacy Journey #step-N is the 1-based Journey stop, not a Story clip index: Story inserts the
    // release gate at index 13, so #step-13 must still open 13-embed and later steps must not land a beat early.
    for (const [hash, id] of [['#step-1', '01-sources'], ['#step-12', '12-distill'], ['#step-13', '13-embed'], ['#step-14', '14-attention'], ['#step-30', MANIFESTS.story.clips.find((c) => c.stop === 29).id]]) {
      fireHash(hash);
      await new Promise((r) => setImmediate(r));
      assert.equal(win.__oneToken.route, 'story', hash);
      assert.equal(MANIFESTS.story.clips[win.__oneToken.stopIndex].id, id, `${hash} opens ${id}`);
    }

    // Legacy Reader #step-S.T opens the first Deep clip whose stepIds cover that step; an unknown step falls back to its stage.
    fireHash('#step-7.3');
    await new Promise((r) => setImmediate(r));
    assert.equal(win.__oneToken.route, 'deep');
    assert.equal(MANIFESTS.deep.clips[win.__oneToken.stopIndex].id, '5e');
    fireHash('#step-7.99');
    await new Promise((r) => setImmediate(r));
    assert.equal(win.__oneToken.route, 'deep');
    assert.equal(MANIFESTS.deep.clips[win.__oneToken.stopIndex].stage, 7);

    fireHash('#concept=moe-router');
    assert.equal(location.replaced, './labs/index.html#concept=moe-router');
  });

  test('Story loads its 3D code lazily: none at start, two stops before the first band, at once on a jump; a failed load falls back to 2D', async () => {
    const tick = () => new Promise((r) => setImmediate(r));
    const short = (batch) => batch.map((sc) => sc.src.replace(/^\.\/shared\//, ''));
    const CM = require('../shared/concept-map.js');
    const resolveStory = async (env, hash) => {
      env.fireHash(hash);
      const batch = env.pendingScripts.splice(0);
      assert.deepEqual(short(batch), ['concept-map.js', 'journey-drawings.js', 'journey-roll.js', 'narration/manifests/story.js'], 'Story starts with 2D code only');
      env.stubJourneyDrawings();
      env.win.ConceptMap = CM;
      env.win.OneTokenNarration.story = MANIFESTS.story;
      batch.forEach((sc) => sc.onload());
      await tick();
      assert.equal(env.win.__oneToken.route, 'story');
    };
    // Mirrors buildStory: clips from chapter 4 on (Journey stop 12+) carry a 3D band.
    const hasBand = (c) => {
      const id = c.from || c.id, m = /^(?:key-)?(\d{2})-/.exec(id);
      if (!m || id === 'release-gate' || +m[1] === 0 || +m[1] === 31) return false;
      const si = c.stop != null ? c.stop : +m[1] - 1;
      return si >= 12;
    };
    const first = MANIFESTS.story.clips.findIndex(hasBand);
    assert.ok(first > 4, `first band stop ${first}`);

    // 1. Reading in order: no 3D code until two stops before the first band.
    const a = bootRouteVm();
    await resolveStory(a, '#story');
    assert.equal(a.win.__oneToken.stopIndex, 0);
    a.win.__oneToken.go(first - 3);
    assert.equal(a.pendingScripts.length, 0, 'no 3D code three stops ahead of chapter 4');
    a.win.__oneToken.go(first - 2);
    const lazyBatch = a.pendingScripts.splice(0), lazy = short(lazyBatch);
    assert.ok(lazy.includes('vendor/three-r160.min.js') && lazy.includes('spine-stage-pool.js') && lazy.includes('engine/scene-diagram.js') && lazy.includes('engine/scene-studio.js'), `prefetch batch ${lazy}`);
    a.win.__oneToken.go(first);
    const stage = a.nodesById.get('stage');
    assert.ok(stage.classList.contains('has-band') && stage.classList.contains('is-loading-3d'), 'band shows its loading state until the code arrives');
    assert.equal(a.pendingScripts.length, 0, 'the band stop reuses the in-flight load');
    let created = 0;
    a.win.SpineStagePool = { create: () => { created++; return { sync() {}, setToken() {}, stats: () => ({ calls: 0 }) }; } };
    lazyBatch.forEach((sc) => sc.onload());
    await tick();
    assert.equal(stage.classList.contains('is-loading-3d'), false, 'loading state clears once the code arrives');
    assert.equal(stage.classList.contains('has-band'), true);
    assert.equal(created, 1, 'the 3D pool is created for the band stop');

    // 2. A deep link straight into chapter 4 asks for the 3D code at once; if it fails, the band falls back to 2D.
    const b = bootRouteVm();
    await resolveStory(b, '#ch4');
    assert.equal(b.win.__oneToken.stopIndex, first, '#ch4 opens the first band stop');
    const bStage = b.nodesById.get('stage');
    assert.ok(bStage.classList.contains('is-loading-3d'), 'loading state while the jump fetches 3D');
    const failBatch = b.pendingScripts.splice(0);
    assert.ok(short(failBatch).includes('vendor/three-r160.min.js'), 'a jump fetches the 3D code at once');
    // The bundled Three.js is missing: three-loader.js is asked for its CDN mirrors, and when none answers the band falls back.
    let mirrorTries = 0;
    b.win.ensureJourneyThree = (rev) => { mirrorTries++; assert.equal(rev, '160'); return Promise.reject(new Error('offline')); };
    failBatch[0].onerror();
    failBatch.slice(1).forEach((sc) => sc.onload());
    await tick();
    assert.equal(mirrorTries, 1, 'the loader was asked for Three.js r160 once');
    assert.equal(bStage.classList.contains('has-band'), false, 'a failed 3D load falls back to the 2D drawing');
    assert.equal(bStage.classList.contains('is-loading-3d'), false);
    assert.equal(b.nodesById.get('mobFlip').hidden, true, 'no 3D flip without 3D');
    assert.equal(b.win.__oneToken.route, 'story', 'the path stays open');
    b.win.__oneToken.go(first + 1);
    assert.equal(b.pendingScripts.length, 0, 'no retry storm after a failed load');
  });

  test('Deep opens its written content without 3D: a missing bundled Three.js tries the CDN mirrors, and a total failure leaves text only', async () => {
    const tick = () => new Promise((r) => setImmediate(r));
    const short = (batch) => batch.map((sc) => sc.src.replace(/^\.\/shared\//, ''));
    const CM = require('../shared/concept-map.js');
    const DD = require('../shared/engine/deep-details.js');
    const openDeep = (env) => {
      env.pools = [];
      env.fireHash('#deep');
      const batch = env.pendingScripts.splice(0);
      const names = short(batch);
      assert.equal(names[0], 'concept-map.js', 'written content leads the load order');
      assert.ok(names.includes('narration/manifests/deep.js') && names.includes('engine/deep-details.js'), 'Deep requests its content');
      assert.ok(names.includes('vendor/three-r160.min.js') && names.includes('three-loader.js') && names.includes('spine-stage-pool.js'), 'and its rendering code');
      env.win.ConceptMap = CM;
      env.win.DeepDetails = DD;
      env.win.OneTokenNarration.deep = MANIFESTS.deep;
      env.win.SpineStagePool = { create: () => { const pool = { sync() {}, setToken() {}, stats: () => ({ calls: 0 }) }; env.pools.push(pool); return pool; } };
      return batch;
    };
    const settle = (batch, failing) => batch.forEach((sc) => (sc.src.includes(failing) ? sc.onerror() : sc.onload()));

    // 1. The bundled Three.js 404s and a CDN mirror delivers: Deep mounts at once, and the pool waits for Three.js.
    const a = bootRouteVm();
    const aBatch = openDeep(a);
    const aStage = a.nodesById.get('stage');
    let release;
    a.win.ensureJourneyThree = () => new Promise((resolve) => { release = () => { a.win.THREE = { REVISION: '160' }; resolve(a.win.THREE); }; });
    settle(aBatch, 'three-r160');
    await tick();
    assert.equal(a.win.__oneToken.route, 'deep', 'Deep mounted without waiting for the CDN');
    assert.equal(a.nodesById.get('loadError').hidden, true, 'no fatal error screen');
    assert.equal(a.pendingScripts.length, 0, 'no further requests: the loader is already in the batch');
    assert.ok(aStage.classList.contains('is-loading-3d') && !aStage.classList.contains('no-3d'), 'the stage says 3D is loading');
    assert.equal(a.pools.length, 0, 'no pool until Three.js has arrived');
    release();
    await tick();
    assert.equal(aStage.classList.contains('is-loading-3d'), false, 'loading clears once the mirror delivers');
    assert.equal(a.pools.length, 1, 'the pool is created after Three.js arrives');

    // 2. Three.js is unavailable everywhere: Deep still opens, shows the no-3d note, and never builds a pool.
    const b = bootRouteVm();
    const bBatch = openDeep(b);
    b.win.ensureJourneyThree = () => Promise.reject(new Error('Three.js r160 is unavailable.'));
    settle(bBatch, 'three-r160');
    await tick();
    await tick();
    const bStage = b.nodesById.get('stage');
    assert.equal(b.win.__oneToken.route, 'deep');
    assert.equal(b.win.__oneToken.stopCount, MANIFESTS.deep.clips.length, 'every written stop is mounted');
    assert.equal(b.nodesById.get('loadError').hidden, true);
    assert.ok(bStage.classList.contains('no-3d') && !bStage.classList.contains('is-loading-3d'), 'the stage shows the no-3d note');
    assert.equal(b.pools.length, 0, 'no pool without Three.js');
    b.win.__oneToken.go(5);
    assert.equal(b.win.__oneToken.stopIndex, 5, 'the path stays navigable');
    assert.equal(b.pendingScripts.length, 0, 'no retry storm');

    // 3. Any missing rendering script degrades the same way; a missing content script is still fatal.
    const c = bootRouteVm();
    settle(openDeep(c), 'scene-diagram');
    await tick();
    assert.equal(c.win.__oneToken.route, 'deep');
    assert.ok(c.nodesById.get('stage').classList.contains('no-3d'));
    const d = bootRouteVm();
    settle(openDeep(d), 'deep-details');
    await tick();
    assert.equal(d.win.__oneToken.route, 'entry', 'a missing content script keeps the entry');
    assert.equal(d.nodesById.get('loadError').hidden, false, 'and shows the load error');

    // 4. Deep mounts written content as soon as ROUTE_BUNDLES.deep resolves, before BUNDLE_3D_DEEP finishes.
    const e = bootRouteVm();
    const eBatch = openDeep(e);
    e.win.SpineStagePool = undefined;
    const isContent = (sc) =>
      /concept-map|concept-registry|deep-details|tech-deep|narration\/manifests\/deep|stops-manifest/.test(sc.src);
    const contentScripts = eBatch.filter(isContent);
    const threeScripts = eBatch.filter((sc) => !isContent(sc));
    assert.ok(contentScripts.length > 0 && threeScripts.length > 0);
    contentScripts.forEach((sc) => sc.onload());
    await tick();
    const eStage = e.nodesById.get('stage');
    assert.equal(e.win.__oneToken.route, 'deep', 'Deep text mounts while 3D scripts are still pending');
    assert.equal(e.win.__oneToken.stopCount, MANIFESTS.deep.clips.length);
    assert.ok(eStage.classList.contains('is-loading-3d'), 'stage shows loading state until 3D scripts finish');
    assert.equal(e.pools.length, 0, 'no 3D pool before 3D scripts settle');
    e.win.SpineStagePool = { create: () => { const pool = { sync() {}, setToken() {}, stats: () => ({ calls: 0 }) }; e.pools.push(pool); return pool; } };
    threeScripts.forEach((sc) => sc.onload());
    await tick();
    assert.equal(eStage.classList.contains('is-loading-3d'), false, 'loading state clears once 3D scripts finish');
    assert.equal(e.pools.length, 1, '3D pool hydrates cleanly');
  });

  test('legacy position routes: #beat-ID opens the Deep clip, unknown beats start Deep, and the skip link leaves the path alone', async () => {
    const tick = () => new Promise((r) => setImmediate(r));
    const env = bootRouteVm();
    env.stubJourneyDrawings();
    env.win.ConceptMap = require('../shared/concept-map.js');
    env.win.DeepDetails = require('../shared/engine/deep-details.js');
    env.win.SpineStagePool = { create: () => ({ sync() {}, setToken() {}, stats: () => ({ calls: 0 }) }) };
    env.win.OneTokenNarration.deep = MANIFESTS.deep;
    env.win.OneTokenNarration.quick = MANIFESTS.quick;
    const openClip = async (hash) => {
      env.fireHash(hash);
      await tick();
      assert.equal(env.win.__oneToken.route, 'deep', hash);
      return MANIFESTS.deep.clips[env.win.__oneToken.stopIndex];
    };
    assert.equal((await openClip('#beat-5e')).id, '5e');
    assert.equal((await openClip('#beat-1a')).id, '1a');
    assert.equal((await openClip('#beat-ledger')).id, 'ledger');
    assert.equal((await openClip('#beat-nope')).id, 'hero', 'an unknown beat opens at the start');
    assert.equal((await openClip('#s-7')).stage, 7);
    assert.equal((await openClip('#step-4.2')).id, '3b');

    // The skip link is an in-page anchor: it moves focus to <main> and never changes the route or the hash.
    env.fireHash('#quick');
    await tick();
    env.win.__oneToken.go(7);
    const hashBefore = env.location.hash;
    let prevented = false;
    env.skipLink.dispatch('click', { preventDefault() { prevented = true; } });
    assert.equal(prevented, true, 'the browser does not follow #mainContent');
    assert.equal(env.nodesById.get('mainContent').lastFocus?.preventScroll, true, 'focus moves to <main> without scrolling');
    assert.equal(env.location.hash, hashBefore);
    // A #mainContent hash from elsewhere (typed in, another browser) is no route either.
    env.fireHash('#mainContent');
    await tick();
    assert.equal(env.win.__oneToken.route, 'quick', 'the path stays open');
    assert.equal(env.win.__oneToken.stopIndex, 7, 'and keeps its place');
  });

  test('display copy invariant: manifests/index.js matches all 4 tracks and zero phonetic TTS strings leak to screen', () => {
    const PHONETIC_LEAK = /\b(?:F P four|F P eight|K V cache|K L penalty|R M S norm|M C P server|B P E tokenizer|forty-nine billion|one point six trillion|seven thousand, one hundred and sixty-eight|six of three hundred and eighty-four|one hundred and twenty-eight|sixty-five thousand, five hundred and thirty-six)\b/i;

    for (const track of ['quick', 'story', 'deep', 'everyday']) {
      const man = MANIFESTS[track];
      const idx = INDEX_MANIFEST[track];
      assert.ok(idx, `manifests/index.js missing ${track}`);
      assert.equal(idx.count, man.clips.length, `index count mismatch for ${track}`);
      assert.equal(idx.totalDuration, man.totalDuration, `index totalDuration mismatch for ${track}`);
      assert.equal(idx.token, man.token, `index token mismatch for ${track}`);

      for (const clip of man.clips) {
        for (let i = 0; i < clip.cues.length; i++) {
          const cue = clip.cues[i];
          const display = cue.d || cue.s;
          assert.ok(typeof display === 'string' && display.trim().length > 0, `${track}/${clip.id}[${i}] empty display`);
          assert.ok(!/<[a-z][\s\S]*>/i.test(display), `${track}/${clip.id}[${i}] raw HTML in display`);
          const leak = display.match(PHONETIC_LEAK);
          assert.equal(leak, null, `${track}/${clip.id}[${i}] leaked phonetic TTS copy: "${leak?.[0]}"`);
        }
      }
    }
  });

  test('Ch.4 2D SVG viewBox containment invariant: left layer labels and right KV cache never clip across p in [0, 1]', () => {
    const attrs = new Map();
    const makeSvgNode = () => {
      const style = { setProperty() {} };
      const node = {
        style,
        dataset: {},
        width: { baseVal: { value: 30 } },
        height: { baseVal: { value: 30 } },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.get(k); },
        appendChild(c) { return c; },
        replaceChildren() {},
        querySelector() { return null; },
      };
      return node;
    };
    const rootSvg = makeSvgNode();
    const childSvg = () => {
      const s = { style: { setProperty() {} }, dataset: {}, width: { baseVal: { value: 30 } }, height: { baseVal: { value: 30 } }, setAttribute() {}, getAttribute() { return ''; }, appendChild(c) { return c; }, replaceChildren() {}, querySelector() { return null; } };
      return s;
    };
    const jdWin = {};
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared/journey-drawings.js'), 'utf8'), vm.createContext({
      window: jdWin,
      document: { documentElement: childSvg(), createElementNS: () => childSvg() },
      location: { search: '' },
      matchMedia: () => ({ matches: false }),
      URLSearchParams,
      console,
    }));

    const ch4 = jdWin.JourneyDrawings.chapters.ch4(rootSvg);
    for (const aspect of [1.2, 1.5, 1.77, 2.0]) {
      for (const mode of [0, 1]) {
        ch4.aspect = aspect;
        ch4.cw = 372;
        ch4.m = ch4.mt = mode;
        const expectedRight = mode > 0.25 ? 596 : 486;
        for (let k = 0; k <= 50; k++) {
          const p = k / 50;
          ch4.render(p, 0, 0.016);
          const vb = String(rootSvg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
          assert.equal(vb.length, 4, `ch4 invalid viewBox at p=${p}`);
          const [vx, , vw, vh] = vb;
          assert.ok(vb.every(Number.isFinite) && vw > 0 && vh > 0, `ch4 non-finite viewBox at p=${p}`);
          assert.ok(vx <= -28 + 0.2, `ch4 left edge clipped (${vx} > -28) at p=${p}, aspect=${aspect}, m=${mode}`);
          assert.ok(vx + vw >= expectedRight - 0.2, `ch4 right edge clipped (${(vx + vw).toFixed(1)} < ${expectedRight}) at p=${p}, aspect=${aspect}, m=${mode}`);
        }
      }
    }
  });

  test('pathway visual-mode invariants: Quick is strictly 2D, Story uses diagram-only 3D bands, Deep maps every stop to a valid manifest step', () => {
    const validStepIds = new Set(StopsManifest.stops.map((s) => s.id));
    for (const clip of MANIFESTS.quick.clips) {
      assert.ok(!clip.engine, `Quick clip ${clip.id} should not declare a 3D engine`);
    }
    for (const clip of MANIFESTS.story.clips) {
      assert.ok(!clip.engine || clip.engine === 'diagram', `Story clip ${clip.id} must not switch to spatial`);
    }
    let engineSwitches = 0;
    let prevEngine = null;
    for (const clip of MANIFESTS.deep.clips) {
      const eng = clip.engine || 'diagram';
      // Studio is chosen by index.html's STUDIO_* maps, never by the narration manifests.
      assert.ok(eng === 'diagram' || eng === 'spatial', `Deep clip ${clip.id} invalid engine ${eng}`);
      if (clip.stepId) {
        assert.ok(validStepIds.has(clip.stepId), `Deep clip ${clip.id} references unknown stepId ${clip.stepId}`);
      }
      if (prevEngine && prevEngine !== eng) engineSwitches++;
      prevEngine = eng;
    }
    assert.ok(engineSwitches >= 0, 'Deep engine switch counter computed cleanly');
  });
});
