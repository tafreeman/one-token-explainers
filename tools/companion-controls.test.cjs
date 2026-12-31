'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const CompanionControls = require('../shared/companion-controls.js');

function makeTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
      for (const fn of [...(listeners.get(type) || [])]) fn(event);
    },
    listenerCount(type) {
      return (listeners.get(type) || new Set()).size;
    }
  };
}

function makeElement(matchesList = []) {
  return {
    closest(selector) {
      const parts = selector.split(',').map((s) => s.trim());
      return matchesList.some((m) => parts.includes(m)) ? this : null;
    }
  };
}

function makeKeyEvent(key, extra = {}) {
  let prevented = false;
  return {
    key,
    code: extra.code || (key === ' ' ? 'Space' : key),
    altKey: Boolean(extra.altKey),
    ctrlKey: Boolean(extra.ctrlKey),
    metaKey: Boolean(extra.metaKey),
    defaultPrevented: Boolean(extra.defaultPrevented),
    target: extra.target || makeElement([]),
    preventDefault() { prevented = true; },
    get prevented() { return prevented; }
  };
}

test('bindGuidedKeys handles Space, ArrowLeft, ArrowRight, and m/M with preventDefault on Space and arrows', () => {
  const target = makeTarget();
  const calls = [];
  const unbind = CompanionControls.bindGuidedKeys({
    target,
    onTogglePlay: () => calls.push('play'),
    onPrev: () => calls.push('prev'),
    onNext: () => calls.push('next'),
    onToggleMute: () => calls.push('mute')
  });

  const sp = makeKeyEvent(' ');
  const left = makeKeyEvent('ArrowLeft');
  const right = makeKeyEvent('ArrowRight');
  const mLow = makeKeyEvent('m');
  const mHigh = makeKeyEvent('M');

  target.dispatch('keydown', sp);
  target.dispatch('keydown', left);
  target.dispatch('keydown', right);
  target.dispatch('keydown', mLow);
  target.dispatch('keydown', mHigh);

  assert.deepEqual(calls, ['play', 'prev', 'next', 'mute', 'mute']);
  assert.equal(sp.prevented, true);
  assert.equal(left.prevented, true);
  assert.equal(right.prevented, true);
  assert.equal(mLow.prevented, false);

  unbind();
  assert.equal(target.listenerCount('keydown'), 0);
  target.dispatch('keydown', makeKeyEvent(' '));
  assert.equal(calls.length, 5);
});

test('bindGuidedKeys ignores modifier keys, defaultPrevented, shouldHandle=false, and ignoreSelector', () => {
  const target = makeTarget();
  const calls = [];
  let allow = true;
  CompanionControls.bindGuidedKeys({
    target,
    ignoreSelector: '#appearance',
    shouldHandle: () => allow,
    onTogglePlay: () => calls.push('play'),
    onPrev: () => calls.push('prev'),
    onNext: () => calls.push('next'),
    onToggleMute: () => calls.push('mute')
  });

  target.dispatch('keydown', makeKeyEvent(' ', { altKey: true }));
  target.dispatch('keydown', makeKeyEvent('ArrowRight', { ctrlKey: true }));
  target.dispatch('keydown', makeKeyEvent('ArrowLeft', { metaKey: true }));
  target.dispatch('keydown', makeKeyEvent('m', { defaultPrevented: true }));
  target.dispatch('keydown', makeKeyEvent(' ', { target: makeElement(['#appearance']) }));

  allow = false;
  target.dispatch('keydown', makeKeyEvent(' '));
  target.dispatch('keydown', makeKeyEvent('ArrowRight'));
  assert.deepEqual(calls, []);

  allow = true;
  target.dispatch('keydown', makeKeyEvent('ArrowRight'));
  assert.deepEqual(calls, ['next']);
});

test('bindGuidedKeys respects interactive elements and arrow-owning ARIA widgets', () => {
  const target = makeTarget();
  const calls = [];
  CompanionControls.bindGuidedKeys({
    target,
    onTogglePlay: () => calls.push('play'),
    onPrev: () => calls.push('prev'),
    onNext: () => calls.push('next'),
    onToggleMute: () => calls.push('mute')
  });

  // Buttons and links block Space and m, but allow ArrowLeft/ArrowRight (matching index.html).
  for (const tag of ['button', 'a', 'summary']) {
    const el = makeElement([tag]);
    target.dispatch('keydown', makeKeyEvent(' ', { target: el }));
    target.dispatch('keydown', makeKeyEvent('m', { target: el }));
    target.dispatch('keydown', makeKeyEvent('ArrowRight', { target: el }));
  }
  assert.deepEqual(calls, ['next', 'next', 'next']);

  // Form controls and contenteditable block all shortcuts.
  calls.length = 0;
  for (const tag of ['input', 'textarea', 'select', '[contenteditable]:not([contenteditable="false"])']) {
    const el = makeElement([tag]);
    target.dispatch('keydown', makeKeyEvent(' ', { target: el }));
    target.dispatch('keydown', makeKeyEvent('ArrowLeft', { target: el }));
    target.dispatch('keydown', makeKeyEvent('ArrowRight', { target: el }));
    target.dispatch('keydown', makeKeyEvent('m', { target: el }));
  }
  assert.deepEqual(calls, []);

  // Arrow-owning ARIA widgets block ArrowLeft/ArrowRight.
  for (const role of ['[role="slider"]', '[role="tablist"]', '[role="radiogroup"]', '[role="listbox"]']) {
    const el = makeElement([role]);
    target.dispatch('keydown', makeKeyEvent('ArrowLeft', { target: el }));
    target.dispatch('keydown', makeKeyEvent('ArrowRight', { target: el }));
  }
  assert.deepEqual(calls, []);
});

test('watchReducedMotion tracks live matchMedia changes, supports ?rm=1 override, and disposes cleanly', () => {
  function makeMql(initial) {
    const listeners = new Set();
    return {
      matches: initial,
      addEventListener(type, fn) { if (type === 'change') listeners.add(fn); },
      removeEventListener(type, fn) { if (type === 'change') listeners.delete(fn); },
      setMatches(next) {
        this.matches = next;
        for (const fn of [...listeners]) fn({ matches: next });
      },
      get listenerCount() { return listeners.size; }
    };
  }

  const mql = makeMql(false);
  const seen = [];
  const watcher = CompanionControls.watchReducedMotion((val) => seen.push(val), {
    matchMedia: () => mql,
    search: ''
  });

  assert.equal(watcher.matches, false);
  mql.setMatches(true);
  assert.equal(watcher.matches, true);
  mql.setMatches(false);
  assert.equal(watcher.matches, false);
  assert.deepEqual(seen, [true, false]);

  watcher.dispose();
  assert.equal(mql.listenerCount, 0);
  mql.setMatches(true);
  assert.deepEqual(seen, [true, false]);

  // ?rm=1 forces reduced motion even when OS preference is false.
  const mql2 = makeMql(false);
  const seenForced = [];
  const forcedWatcher = CompanionControls.watchReducedMotion((val) => seenForced.push(val), {
    matchMedia: () => mql2,
    search: '?rm=1',
    immediate: true
  });
  assert.equal(forcedWatcher.matches, true);
  assert.deepEqual(seenForced, [true]);
  mql2.setMatches(true);
  mql2.setMatches(false);
  assert.equal(forcedWatcher.matches, true);
  assert.deepEqual(seenForced, [true]);
  forcedWatcher.dispose();
});
