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
