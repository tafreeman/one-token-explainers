const test = require('node:test');
const assert = require('node:assert/strict');
const Transport = require('../shared/playback-transport.js');

function makeNode(tag, doc) {
  const attrs = new Map();
  const listeners = new Map();
  const styleMap = new Map();
  const classSet = new Set();
  const node = {
    tagName: tag.toUpperCase(),
    ownerDocument: doc,
    children: [],
    parentNode: null,
    id: '',
    textContent: '',
    value: '',
    min: '',
    max: '',
    step: '',
    hidden: false,
    disabled: false,
    selected: false,
    dataset: {},
    style: {
      setProperty(k, v) { styleMap.set(k, String(v)); },
      getPropertyValue(k) { return styleMap.get(k) || ''; },
    },
    classList: {
      add(...cs) { cs.forEach((c) => classSet.add(c)); },
      remove(...cs) { cs.forEach((c) => classSet.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (classSet.has(c)) { classSet.delete(c); return false; }
          classSet.add(c); return true;
        }
        if (force) classSet.add(c); else classSet.delete(c);
        return Boolean(force);
      },
      contains(c) { return classSet.has(c); },
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'id') this.id = String(v);
      if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach((c) => classSet.add(c));
    },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    replaceChildren(...items) {
      this.children = [];
      items.forEach((item) => this.appendChild(item));
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(ev) {
      for (const fn of (listeners.get(ev.type) || []).slice()) fn(ev);
    },
    contains(target) {
      if (target === this) return true;
      for (const child of this.children) {
        if (child === target || (typeof child.contains === 'function' && child.contains(target))) return true;
      }
      return false;
    },
    focus() {
      doc.activeElement = this;
      this.focused = true;
    },
    getBoundingClientRect() {
      return { width: this._rectW || 320, height: this._rectH || 58, top: 0, left: 0 };
    },
    click() { this.dispatchEvent({ type: 'click', target: this }); },
  };
  return node;
}

function makeFakeDoc(defaultView) {
  const docListeners = new Map();
  const doc = {
    activeElement: null,
    defaultView: defaultView || null,
    createElement(tag) { return makeNode(tag, doc); },
    createElementNS(_ns, tag) { return makeNode(tag, doc); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(ev) {
      for (const fn of (docListeners.get(ev.type) || []).slice()) fn(ev);
    },
  };
  doc.documentElement = makeNode('html', doc);
  doc.body = makeNode('body', doc);
  return doc;
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
  };
}

test('normalizeRate snaps to supported rates and readRate/writeRate persist under ot-rate', () => {
  assert.deepEqual(Transport.RATES, [0.5, 0.75, 1, 1.25, 1.5, 2]);
  assert.equal(Transport.RATE_KEY, 'ot-rate');
  assert.equal(Transport.normalizeRate(1.25), 1.25);
  assert.equal(Transport.normalizeRate('1.5'), 1.5);
  assert.equal(Transport.normalizeRate('bogus'), 1);
  assert.equal(Transport.normalizeRate(-2), 1);
  assert.equal(Transport.normalizeRate(1.3), 1.25);

  const store = makeMemoryStorage();
  assert.equal(Transport.readRate(store), 1);
  assert.equal(Transport.writeRate(1.5, store), 1.5);
  assert.equal(store.getItem('ot-rate'), '1.5');
  assert.equal(Transport.readRate(store), 1.5);
});

test('formatClock formats elapsed and total times cleanly', () => {
  assert.equal(Transport.formatClock(0), '0:00');
  assert.equal(Transport.formatClock(102), '1:42');
  assert.equal(Transport.formatClock(484), '8:04');
  assert.equal(Transport.formatClock(-5), '0:00');
  assert.equal(Transport.formatClock(NaN), '0:00');
});

test('mount renders controls, fires callbacks, updates scrubber/status, and honors feature flags', () => {
  const doc = makeFakeDoc();
  const host = doc.createElement('div');
  const events = [];

  const ctl = Transport.mount(host, {
    ids: { play: 'pauseBtn', playLabel: 'pauseLbl', mute: 'mute', seek: 'pathSeek', rate: 'pathRate' },
    initialRate: 1.25,
    persistRate: false,
    onTogglePlay: () => events.push('togglePlay'),
    onSkip: (d) => events.push(['skip', d]),
    onSeek: (v) => events.push(['seek', v]),
    onRateChange: (r) => events.push(['rate', r]),
    onToggleMute: () => events.push('toggleMute'),
    onRetryAudio: () => events.push('retryAudio'),
  });

  assert.equal(ctl.els.play.id, 'pauseBtn');
  assert.equal(ctl.els.playLabel.id, 'pauseLbl');
  assert.equal(ctl.els.mute.id, 'mute');
  assert.equal(ctl.els.rate.value, '1.25');
  assert.equal(ctl.els.status.getAttribute('aria-live'), 'polite');
  assert.equal(ctl.els.status.hidden, true);

  ctl.els.play.click();
  ctl.els.back.click();
  ctl.els.ahead.click();
  ctl.els.seek.value = '42';
  ctl.els.seek.dispatchEvent({ type: 'input' });
  ctl.els.rate.value = '1.5';
  ctl.els.rate.dispatchEvent({ type: 'change' });
  ctl.els.mute.click();
  ctl.els.retry.click();

  assert.deepEqual(events, [
    'togglePlay',
    ['skip', -10],
    ['skip', 10],
    ['seek', 42],
    ['rate', 1.5],
    'toggleMute',
    'retryAudio',
  ]);

  ctl.update({
    paused: true,
    muted: true,
    currentTime: 102,
    duration: 484,
    seekMax: 484,
    seekValue: 102,
    status: { kind: 'error', text: 'Text-only · Audio unavailable', retry: true },
  });

  assert.equal(ctl.els.play.getAttribute('aria-pressed'), 'true');
  assert.equal(ctl.els.mute.getAttribute('aria-pressed'), 'true');
  assert.ok(ctl.els.back.getAttribute('aria-label').includes(ctl.els.back.textContent));
  assert.ok(ctl.els.ahead.getAttribute('aria-label').includes(ctl.els.ahead.textContent));
  assert.equal(ctl.els.clock.textContent, '1:42 / 8:04');
  assert.equal(ctl.els.seek.getAttribute('aria-valuetext'), '1:42 of 8:04');
  assert.equal(ctl.els.status.hidden, false);
  assert.equal(ctl.els.status.dataset.kind, 'error');
  assert.equal(ctl.els.statusText.textContent, 'Text-only · Audio unavailable');
  assert.equal(ctl.els.retry.hidden, false);

  // A mouse drag leaves the focus on the scrubber. The thumb still follows playback once the drag ends.
  doc.activeElement = ctl.els.seek;
  ctl.els.seek.dispatchEvent({ type: 'pointerdown' });
  ctl.update({ currentTime: 103, duration: 484, seekValue: 103 });
  assert.equal(ctl.els.seek.value, '102', 'playback does not move the thumb during a drag');
  ctl.els.seek.dispatchEvent({ type: 'pointerup' });
  ctl.update({ currentTime: 104, duration: 484, seekValue: 104 });
  assert.equal(ctl.els.seek.value, '104');

  ctl.setStatus({ kind: 'tech', text: 'Text-only · Technical reading', retry: false });
  assert.equal(ctl.els.status.dataset.kind, 'tech');
  assert.equal(ctl.els.statusText.textContent, 'Text-only · Technical reading');
  assert.equal(ctl.els.retry.hidden, true);

  ctl.setVisible(true);
  assert.equal(host.hidden, false);
  assert.equal(doc.body.classList.contains('has-ot-dock'), true);
  ctl.setVisible(false);
  assert.equal(host.hidden, true);
  assert.equal(doc.body.classList.contains('has-ot-dock'), false);

  // Surface adapter hiding unsupported controls (like silent Scenes)
  const silentHost = doc.createElement('div');
  const silentCtl = Transport.mount(silentHost, {
    showSkip: false,
    showMute: false,
    showStatus: false,
  });
  assert.equal(silentCtl.els.back, null);
  assert.equal(silentCtl.els.ahead, null);
  assert.equal(silentCtl.els.mute, null);
  assert.equal(silentCtl.els.status, null);
  assert.ok(silentCtl.els.play);
  assert.ok(silentCtl.els.seek);
  assert.ok(silentCtl.els.rate);
});

test('mobile drawer manages aria-expanded, aria-controls, Escape dismissal, and focus restoration', () => {
  const doc = makeFakeDoc();
  const host = doc.createElement('div');
  const ccBtn = doc.createElement('button');
  const ctl = Transport.mount(host, { trailing: [ccBtn] });

  assert.ok(ctl.els.primary, 'renders primary row container');
  assert.ok(ctl.els.drawer, 'renders secondary drawer container');
  assert.ok(ctl.els.more, 'renders More toggle button');
  assert.equal(ctl.els.more.getAttribute('aria-expanded'), 'false');
  assert.equal(ctl.els.more.getAttribute('aria-controls'), ctl.els.drawer.id);
  assert.ok(ctl.els.primary.contains(ctl.els.play));
  assert.ok(ctl.els.primary.contains(ctl.els.seek));
  assert.ok(ctl.els.primary.contains(ctl.els.clock));
  assert.ok(ctl.els.primary.contains(ctl.els.more));
  assert.ok(ctl.els.drawer.contains(ctl.els.back));
  assert.ok(ctl.els.drawer.contains(ctl.els.ahead));
  assert.ok(ctl.els.drawer.contains(ctl.els.rate));
  assert.ok(ctl.els.drawer.contains(ctl.els.mute));
  assert.ok(ctl.els.drawer.contains(ccBtn));

  ctl.els.more.click();
  assert.equal(ctl.els.more.getAttribute('aria-expanded'), 'true');
  assert.equal(ctl.root.classList.contains('is-expanded'), true);

  // Escape dismisses drawer and restores focus to More button when focus was inside the dock
  ctl.els.rate.focus();
  doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(ctl.els.more.getAttribute('aria-expanded'), 'false');
  assert.equal(ctl.root.classList.contains('is-expanded'), false);
  assert.equal(doc.activeElement, ctl.els.more);

  ctl.destroy();
});

test('publishes live --ot-dock-height via ResizeObserver, falls back without it, and resets to 0px on hide/destroy', () => {
  const observers = [];
  class FakeResizeObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      this.disconnected = false;
      observers.push(this);
    }
    observe(target) { this.targets.push(target); }
    disconnect() { this.disconnected = true; }
    trigger() { if (!this.disconnected) this.cb(); }
  }

  const winWithRO = { ResizeObserver: FakeResizeObserver };
  const doc1 = makeFakeDoc(winWithRO);
  const host1 = doc1.createElement('div');
  host1._rectH = 60;
  const ctl1 = Transport.mount(host1, {});
  assert.equal(doc1.documentElement.style.getPropertyValue('--ot-dock-height'), '60px');
  assert.equal(observers.length, 1);

  host1._rectH = 118;
  observers[0].trigger();
  assert.equal(doc1.documentElement.style.getPropertyValue('--ot-dock-height'), '118px');

  ctl1.setVisible(false);
  assert.equal(doc1.documentElement.style.getPropertyValue('--ot-dock-height'), '0px');

  ctl1.setVisible(true);
  assert.equal(doc1.documentElement.style.getPropertyValue('--ot-dock-height'), '118px');

  ctl1.destroy();
  assert.equal(observers[0].disconnected, true);
  assert.equal(doc1.documentElement.style.getPropertyValue('--ot-dock-height'), '0px');

  // Fallback when ResizeObserver is unavailable
  const resizeListeners = [];
  const winNoRO = {
    addEventListener(type, fn) { if (type === 'resize') resizeListeners.push(fn); },
    removeEventListener(type, fn) {
      const idx = resizeListeners.indexOf(fn);
      if (idx >= 0) resizeListeners.splice(idx, 1);
    },
  };
  const doc2 = makeFakeDoc(winNoRO);
  const host2 = doc2.createElement('div');
  host2._rectH = 58;
  const ctl2 = Transport.mount(host2, {});
  assert.equal(doc2.documentElement.style.getPropertyValue('--ot-dock-height'), '58px');
  assert.equal(resizeListeners.length, 1);

  host2._rectH = 112;
  ctl2.els.more.click();
  assert.equal(doc2.documentElement.style.getPropertyValue('--ot-dock-height'), '112px');

  host2._rectH = 62;
  resizeListeners[0]();
  assert.equal(doc2.documentElement.style.getPropertyValue('--ot-dock-height'), '62px');

  ctl2.destroy();
  assert.equal(resizeListeners.length, 0);
  assert.equal(doc2.documentElement.style.getPropertyValue('--ot-dock-height'), '0px');
});
