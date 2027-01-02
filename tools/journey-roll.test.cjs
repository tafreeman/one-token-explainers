/* The rolling journey's maths: where a scroll position is reading, how far a drawing runs, how a chapter travels. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Roll = require('../shared/journey-roll.js');

const RESTS = [0, 700, 1400, 3600];
const TAIL = 700;
const WINS = [[0, 0.3], [0.3, 0.55], [0.55, 1]];

test('a scroll position reads the stop it rests on, and hands over well before the next one arrives', () => {
  assert.deepEqual(Roll.readingAt(RESTS, 0, TAIL), { at: 0, frac: 0, nearest: 0 });
  assert.equal(Roll.readingAt(RESTS, 700, TAIL).nearest, 1);
  assert.equal(Roll.readingAt(RESTS, 700 + 700 * (Roll.NEXT_AT - 0.05), TAIL).nearest, 1);
  assert.equal(Roll.readingAt(RESTS, 700 + 700 * (Roll.NEXT_AT + 0.05), TAIL).nearest, 2);
  assert.deepEqual(Roll.readingAt(RESTS, 99999, TAIL), { at: 3, frac: 1, nearest: 3 });
  assert.deepEqual(Roll.readingAt([], 10, TAIL), { at: -1, frac: 0, nearest: -1 });
});

test('scrolling through a chapter draws it continuously from start to end', () => {
  let last = -1;
  const rests = RESTS.slice(0, 3);
  for (let y = 0; y <= 2100; y += 7) {
    const p = Roll.actProgress(WINS, Roll.readingAt(rests, y, TAIL), null);
    assert.ok(p >= last - 1e-12, `p falls at y=${y}`);
    assert.ok(p - last < 0.02 || last < 0, `p jumps at y=${y}`);
    last = p;
  }
  assert.ok(Math.abs(last - 1) < 1e-9);
});

test('the narration can push a drawing on but never rewinds what the reader has scrolled to', () => {
  const rests = RESTS.slice(0, 3);
  for (const y of [700, 900, 1100, 1300]) {
    const read = Roll.readingAt(rests, y, TAIL), scrolled = Roll.actProgress(WINS, read, null);
    for (const prog of [0, 0.4, 1]) {
      assert.ok(Roll.actProgress(WINS, read, { at: 1, prog, travelling: false }) >= scrolled, `y=${y} prog=${prog}`);
    }
  }
});

test('when the narration moves on, the drawing carries straight over the hand-off instead of replaying the last stop', () => {
  const rests = RESTS.slice(0, 3);
  const before = Roll.actProgress(WINS, Roll.readingAt(rests, 700, TAIL), { at: 1, prog: 1, travelling: false });
  // Stop 2 is live, but the page still stands on stop 1 and is only starting to roll.
  const after = Roll.actProgress(WINS, Roll.readingAt(rests, 700, TAIL), { at: 2, prog: 0, travelling: true });
  assert.ok(Math.abs(before - after) < 1e-9, `${before} -> ${after}`);
});

test('chapter travel is one smooth ride: ends exactly on both stops, never turns back, slows while the span is centred', () => {
  const [from, a, b, to] = [1000, 1900, 2250, 3300];
  assert.equal(Roll.travel(from, a, b, to, 0), from);
  assert.ok(Math.abs(Roll.travel(from, a, b, to, 1) - to) < 1e-6);
  let last = from, slowest = Infinity, fastest = 0;
  for (let u = 0.01; u <= 1.0001; u += 0.01) {
    const y = Roll.travel(from, a, b, to, Math.min(1, u)), v = y - last;
    assert.ok(v >= -1e-6, `turned back at u=${u.toFixed(2)}`);
    if (u > 0.4 && u < 0.6) slowest = Math.min(slowest, v);
    fastest = Math.max(fastest, v);
    last = y;
  }
  assert.ok(slowest < fastest * 0.45, `centre ${slowest} vs peak ${fastest}`);
});

test('the token is one shape at a time: pill for the word, ring in the blueprint, dot in the streams', () => {
  assert.deepEqual(Roll.formFor(72), { pill: 1, dot: 0, ring: 0 });
  assert.deepEqual(Roll.formFor(30), { pill: 0, dot: 0, ring: 1 });
  assert.deepEqual(Roll.formFor(14), { pill: 0, dot: 1, ring: 0 });
  for (let u = 10; u < 90; u += 1) {
    const f = Roll.formFor(u);
    assert.ok(Math.abs(f.pill + f.dot + f.ring - 1) < 1e-9, `u=${u}`);
  }
});

test('every chapter bridge the reader uses has a room to open in and one to leave in', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  const used = [...new Set([...html.matchAll(/'(b0t|bt1|br4|b\d\d)'/g)].map((m) => m[1]))];
  assert.ok(used.length >= 9, used.join());
  for (const id of used) assert.ok(Roll.SPAN_ROOMS[id], `${id} has no rooms`);
});

test('a callout name takes the first clear place round its box, keeps it while clear, and stays inside the stage', () => {
  const box = { x: 100, y: 100, w: 80, h: 40 }, size = { w: 60, h: 20 }, room = { w: 400, h: 300 };
  const clear = Roll.nameSpot(box, size, room, [], null);
  assert.deepEqual([clear.x, clear.y], [100, 73], 'above, on the left edge');
  const label = { x: 90, y: 70, w: 100, h: 24 };
  const moved = Roll.nameSpot(box, size, room, [label], null);
  assert.deepEqual([moved.x, moved.y], [100, 147], 'a label above sends it below');
  assert.deepEqual(Roll.nameSpot(box, size, room, [label], { x: 100, y: 147 }), { x: 100, y: 147 }, 'a clear name stays put');
  const top = Roll.nameSpot({ x: 380, y: 4, w: 30, h: 30 }, size, room, [], null);
  assert.ok(top.y >= 0 && top.x + size.w <= room.w, JSON.stringify(top));
  const crowded = Roll.nameSpot(box, size, room, [{ x: 0, y: 0, w: 400, h: 300 }], null);
  assert.ok(Number.isFinite(crowded.x) && Number.isFinite(crowded.y), 'with no clear place it still stands somewhere');
});

test('parseViewBox parses valid viewBox strings, arrays, and objects and rejects invalid inputs', () => {
  assert.deepEqual(Roll.parseViewBox('0 0 480 400'), { x: 0, y: 0, w: 480, h: 400 });
  assert.deepEqual(Roll.parseViewBox('-28.0 540.5 514.0 616.8'), { x: -28, y: 540.5, w: 514, h: 616.8 });
  assert.deepEqual(Roll.parseViewBox('10, -20, 300, 200'), { x: 10, y: -20, w: 300, h: 200 });
  assert.deepEqual(Roll.parseViewBox([0, 0, 480, 220]), { x: 0, y: 0, w: 480, h: 220 });
  assert.deepEqual(Roll.parseViewBox({ x: 1, y: 2, w: 3, h: 4 }), { x: 1, y: 2, w: 3, h: 4 });
  assert.equal(Roll.parseViewBox(''), null);
  assert.equal(Roll.parseViewBox('0 0 0 400'), null);
  assert.equal(Roll.parseViewBox('0 0 480 -10'), null);
  assert.equal(Roll.parseViewBox('0 0 480'), null);
  assert.equal(Roll.parseViewBox('0 0 nan 400'), null);
  assert.equal(Roll.parseViewBox(null), null);
});

test('viewportBoxAt translates flat/span boxes and clamps sticky act stages across scroll positions', () => {
  const span = { sticky: false, left: 120, top: 1500, width: 860, height: 394 };
  assert.deepEqual(Roll.viewportBoxAt(span, 1000), { left: 120, top: 500, width: 860, height: 394 });
  assert.deepEqual(Roll.viewportBoxAt(span, 1500, 20), { left: 100, top: 0, width: 860, height: 394 });

  // Sticky act stage: grid spans [2000, 4200], wrapH=600 => maxTop=3600, stickyTop=68, cell offsetY=6.
  const act = { sticky: true, left: 48, width: 700, height: 580, minTop: 2000, maxTop: 3600, stickyTop: 68, offsetY: 6 };
  // Before sticky engagement (y + 68 < 2000): scrolls normally at minTop.
  assert.deepEqual(Roll.viewportBoxAt(act, 1500), { left: 48, top: 506, width: 700, height: 580 });
  // While stuck (2000 <= y + 68 <= 3600): pinned at stickyTop + offsetY = 74.
  assert.deepEqual(Roll.viewportBoxAt(act, 2500), { left: 48, top: 74, width: 700, height: 580 });
  // Past bottom of act-grid (y + 68 > 3600): leaves viewport clamped at maxTop.
  assert.deepEqual(Roll.viewportBoxAt(act, 3700), { left: 48, top: -94, width: 700, height: 580 });
  // Invalid/zero-sized box returns null.
  assert.equal(Roll.viewportBoxAt({ sticky: false, left: 0, top: 0, width: 0, height: 100 }, 0), null);
});

test('projectAnchor matches preserveAspectRatio="xMidYMid meet" for wider, taller, and zoomed ch4 viewBoxes', () => {
  // Wider container (horizontal letterboxing): 960x400 holding 480x400 => scale=1, offsetX=240.
  const wide = Roll.projectAnchor(
    { left: 100, top: 50, width: 960, height: 400 },
    '0 0 480 400',
    { x: 204, y: 262, w: 72, h: 36 }
  );
  assert.deepEqual(wide, { left: 544, top: 312, width: 72, height: 36 });

  // Taller container (vertical letterboxing): 480x600 holding 480x220 => scale=1, offsetY=190.
  const tall = Roll.projectAnchor(
    { left: 40, top: 80, width: 480, height: 600 },
    '0 0 480 220',
    { x: 225, y: 95, w: 30, h: 30 }
  );
  assert.deepEqual(tall, { left: 265, top: 365, width: 30, height: 30 });

  // ch4 zoomed camera keyframe with negative viewBox origin and non-unit scale.
  const ch4 = Roll.projectAnchor(
    { left: 600, top: 74, width: 500, height: 700 },
    '-28.0 600.0 514.0 719.6',
    { x: 285, y: 896, w: 30, h: 30 }
  );
  const scale = Math.min(500 / 514, 700 / 719.6);
  const expectedLeft = 600 + (500 - 514 * scale) / 2 + (285 - (-28)) * scale;
  const expectedTop = 74 + (700 - 719.6 * scale) / 2 + (896 - 600) * scale;
  assert.ok(Math.abs(ch4.left - expectedLeft) < 1e-9);
  assert.ok(Math.abs(ch4.top - expectedTop) < 1e-9);
  assert.ok(Math.abs(ch4.width - 30 * scale) < 1e-9);
  assert.ok(Math.abs(ch4.height - 30 * scale) < 1e-9);

  // Invalid inputs return null.
  assert.equal(Roll.projectAnchor({ left: 0, top: 0, width: 0, height: 100 }, '0 0 480 400', { x: 0, y: 0, w: 10, h: 10 }), null);
  assert.equal(Roll.projectAnchor({ left: 0, top: 0, width: 480, height: 400 }, '0 0 0 400', { x: 0, y: 0, w: 10, h: 10 }), null);
});

test('index.html enforces read-before-write RAF phases, pure-math SVG focus projection, and event-driven obstacle reads', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  const frameStart = html.indexOf('function frame(now) {');
  const placeFocusStart = html.indexOf('function placeFocus(');
  assert.ok(placeFocusStart > 0 && frameStart > placeFocusStart, 'placeFocus() and frame(now) exist');
  const placeFocusSrc = html.slice(placeFocusStart, frameStart);
  const frameEnd = html.indexOf('const syncFigHeight =', frameStart);
  assert.ok(frameEnd > frameStart, 'frame(now) end marker found');
  const frameSrc = html.slice(frameStart, frameEnd);

  // Neither placeFocus() nor frame(now) may call getScreenCTM() on active frames.
  assert.ok(!placeFocusSrc.includes('getScreenCTM'), 'placeFocus() uses pure-math projection instead of getScreenCTM()');
  assert.ok(!frameSrc.includes('getScreenCTM'), 'frame(now) does not call getScreenCTM()');

  // 600ms RAF obstacle polling is removed in favor of layout-invalidating events.
  assert.ok(!html.includes('NAME_CHECK_MS'), 'NAME_CHECK_MS polling interval removed');

  // All read-phase calls in frame(now) execute strictly before syncTransport(), rollStage.frame(), pool.sync(), and placeFocus().
  const readLiveIdx = frameSrc.indexOf('readLiveGeometry');
  const readObsIdx = frameSrc.indexOf('readNameObstacles');
  const readLabIdx = frameSrc.indexOf('readFocusLabSize');
  const syncTransportIdx = frameSrc.indexOf('syncTransport()');
  const rollFrameIdx = frameSrc.indexOf('rollStage.frame(');
  const poolSyncIdx = frameSrc.indexOf('pool.sync(');
  const placeFocusIdx = frameSrc.indexOf('placeFocus(');

  assert.ok(readLiveIdx > 0 && readObsIdx > 0 && readLabIdx > 0, 'read phase helpers present in frame(now)');
  assert.ok(syncTransportIdx > 0 && rollFrameIdx > 0 && poolSyncIdx > 0 && placeFocusIdx > 0, 'write phase calls present in frame(now)');
  assert.ok(readLiveIdx < syncTransportIdx, 'readLiveGeometry runs before syncTransport');
  assert.ok(readLabIdx < syncTransportIdx, 'readFocusLabSize runs before syncTransport');
  assert.ok(readObsIdx < syncTransportIdx, 'readNameObstacles runs before syncTransport');
  assert.ok(syncTransportIdx < rollFrameIdx && rollFrameIdx < poolSyncIdx && poolSyncIdx < placeFocusIdx, 'write phase runs in expected order');
});
