'use strict';
// The Appendix promises a link to every scene no page plays. These tests compare the catalogue with the engines,
// the narrated paths and the Appendix markup, so a scene cannot be dropped from a path and lost.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const catalog = require('../shared/scene-catalog.js');
const manifest = require('../shared/engine/stops-manifest.js');

const root = read('index.html');
const spatialSource = read('shared/engine/scene-spatial.js');
const sandbox = { window: {} };
vm.runInNewContext(read('shared/narration/manifests/deep.js'), sandbox);
const deepClips = sandbox.window.OneTokenNarration.deep.clips;

const sorted = (values) => [...new Set(values)].sort();
const between = (source, from, to) => {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `source no longer has ${from} ... ${to}`);
  return source.slice(start, end);
};
const listed = (engine, key) => catalog.scenes.filter((s) => s.state.engine === engine && !s.state.settings).map((s) => s.state[key]);

test('every 3D hall scene is played by a page or listed in the catalogue, never both', () => {
  const authored = sorted([...between(spatialSource, 'const B = {', 'const STEP_BEATS').matchAll(/^ {2}'?([a-z0-9-]+)'?: \{/gm)].map((m) => m[1]));
  assert.ok(authored.length > 40, `found only ${authored.length} authored scenes`);
  const everyday = [...between(read('everyday/everyday.js'), 'const TIMELINE = {', '};').matchAll(/\['[\d.]+', '([a-z0-9-]+)'/g)].map((m) => m[1]);
  const played = [...deepClips.filter((c) => c.engine === 'spatial').map((c) => c.beat), ...everyday];
  const hidden = listed('spatial', 'spatialBeat');
  assert.deepEqual(hidden.filter((beat) => played.includes(beat)), [], 'a page already plays these');
  assert.deepEqual(sorted([...played, ...hidden]), authored);
});

test('every diagram step is played by Deep or listed in the catalogue, never both', () => {
  const studio = new Set([...between(root, 'const STUDIO_DEEP', '});').matchAll(/'([0-9a-z]+)': '/g)].map((m) => m[1]));
  assert.ok(studio.size > 0);
  const played = deepClips.filter((c) => c.engine === 'diagram' && !c.overview && !studio.has(c.id)).flatMap((c) => c.stepIds);
  const hidden = listed('diagram', 'stepId');
  assert.deepEqual(hidden.filter((step) => played.includes(step)), [], 'Deep already plays these');
  assert.deepEqual(sorted([...played, ...hidden]), sorted(manifest.stops.map((s) => s.id)));
});

test('catalogue ids are unique and every Deep link opens a stop that covers its step', () => {
  assert.equal(new Set(catalog.scenes.map((s) => s.id)).size, catalog.scenes.length);
  const covered = new Set(deepClips.flatMap((c) => c.stepIds));
  for (const scene of catalog.scenes) {
    assert.equal(catalog.find(scene.id), scene);
    assert.equal(typeof scene.caption, 'string', `${scene.id}: missing caption`);
    assert.ok(scene.caption.trim().length > 10, `${scene.id}: caption is too short`);
    if (scene.step) assert.ok(covered.has(scene.step), `${scene.id}: no Deep stop covers step ${scene.step}`);
  }
  assert.equal(catalog.find('nope'), null);
});

test('the Appendix links to every catalogue scene, in order and by the same title', () => {
  const links = [...root.matchAll(/<a href="\.\/scenes\/index\.html#([a-z0-9.-]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(links, catalog.scenes.map((s) => [s.id, s.title]));
});

test('the Appendix says how to start the backend, with commands and files that exist', () => {
  const notes = between(root, 'id="apBackend"', '</section>');
  for (const text of ['npm ci', 'npm start', 'start.cmd', '.env.example', '/audio-studio/']) assert.ok(notes.includes(text), `missing ${text}`);
  for (const file of ['start.cmd', '.env.example', 'audio-studio/index.html']) assert.ok(fs.existsSync(path.join(ROOT, file)), file);
  assert.ok(JSON.parse(read('package.json')).scripts.start);
  for (const key of ['GEMINI_API_KEY', 'ELEVENLABS_API_KEY']) assert.ok(notes.includes(key) && read('.env.example').includes(key), key);
});
