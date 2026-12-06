'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { createApp } = require('../server.js');

const ROOT = path.resolve(__dirname, '..');
const JARGON = /\b(?:BPE|MoE|FP4|FP8|KV|RoPE|CSA|HCA|SSE|MCP|PD-disagg|GPU|API|JSON|LLM|logits?|softmax|embeddings?|transformer)\b/i;
const FORMULA = /[=×÷∑√∫^]|\d\s*[+*/]\s*\d/;

test('unified narration scripts cover all 107 clips across quick, story, deep, and everyday with zero Fable namedrops', async () => {
  const { getPlanWithStatus } = await import('../lib/narration-sync.mjs');
  const plan = getPlanWithStatus(ROOT);
  assert.equal(plan.summary.totalClips, 107);
  assert.deepEqual(
    Object.fromEntries(Object.entries(plan.summary.byTrack).map(([k, v]) => [k, v.total])),
    { quick: 20, story: 33, deep: 48, everyday: 6 }
  );
  assert.equal(plan.summary.syncedCount, 107);

  for (const clip of plan.clips) {
    assert.equal(/\bfable\b/i.test(clip.cues.join(' ')), false, `Found Fable mention in ${clip.track}/${clip.id}`);
    assert.ok(Array.isArray(clip.cues) && clip.cues.length >= 1, `${clip.track}/${clip.id} has cues`);
    assert.equal(clip.existsOnDisk, true, `${clip.track}/${clip.id} audio exists on disk`);
  }

  for (const clip of plan.clips.filter((c) => c.track === 'everyday')) {
    const joined = clip.cues.join(' ');
    assert.equal(JARGON.test(joined), false, `Everyday clip ${clip.id} contains jargon: ${joined.match(JARGON)?.[0]}`);
    assert.equal(FORMULA.test(joined), false, `Everyday clip ${clip.id} contains equation: ${joined.match(FORMULA)?.[0]}`);
  }
});

test('applyNaturalDelivery shapes pauses, emphasis, breaths, and optional light cough cleanly', async () => {
  const { applyNaturalDelivery } = await import('../lib/narration-sync.mjs');
  const sample = {
    cues: ['This is one beamline.', 'FP8 pretraining runs fast.'],
    naturalSpoken: 'This is ONE beamline... <breath> FP8 pretraining — runs fast.',
  };

  const full = applyNaturalDelivery(sample, { pauses: true, emphasis: true, breaths: true, lightCough: false });
  assert.ok(full.includes('<breath>'));
  assert.ok(full.includes('ONE'));
  assert.ok(!full.includes('<cough>'));

  const withCough = applyNaturalDelivery(sample, { pauses: true, emphasis: true, breaths: true, lightCough: true });
  assert.ok(withCough.includes('<cough>'));

  const noEmph = applyNaturalDelivery(sample, { pauses: false, emphasis: false, breaths: false, lightCough: false });
  assert.equal(noEmph, 'This is one beamline. FP8 pretraining runs fast.');

  const preserveAcronym = applyNaturalDelivery(sample, { pauses: true, emphasis: false, breaths: false, lightCough: false });
  assert.ok(preserveAcronym.includes('one'));
  assert.ok(preserveAcronym.includes('FP8'));
  assert.ok(!preserveAcronym.includes('<breath>'));

  const crisp = { pauses: false, emphasis: false, breaths: false, lightCough: false };
  assert.equal(applyNaturalDelivery('<breath> This is ONE beamline... <cough> The API — runs FP8.', crisp), 'This is one beamline, The API, runs FP8.');
});

test('buildTimedCues generates strictly ascending timestamps starting at 0 below duration', async () => {
  const { buildTimedCues } = await import('../lib/narration-sync.mjs');
  const cues = buildTimedCues([
    'One token, end to end.',
    'A single token enters on the left and leaves on the right.',
    'Every weight stays frozen once training ends.',
  ], 12.5);

  assert.equal(cues.length, 3);
  assert.equal(cues[0].t, 0);
  assert.ok(cues[1].t > cues[0].t && cues[2].t > cues[1].t);
  assert.ok(cues[2].t < 12.5);
});

test('syncClipToManifests updates unified script JSON, UMD manifest JS, and narration-lock atomically', async () => {
  const { syncClipToManifests } = await import('../lib/narration-sync.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-unified-sync-'));
  try {
    for (const rel of [
      'tools/narration-lock.json',
      'shared/narration/scripts/quick.json',
      'shared/narration/scripts/deep.json',
    ]) {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), dst);
    }
    const fakeMp3 = path.join(tmp, 'sample.mp3');
    fs.writeFileSync(fakeMp3, Buffer.from('ID3-unified-test-audio'));

    const res = syncClipToManifests({
      rootDir: tmp,
      clipSpec: { track: 'quick', id: '00-intro', cues: ['Follow one token.', 'The token is sat.'] },
      duration: 8.5,
      mp3Path: fakeMp3,
    });
    assert.equal(res.dur, 8.5);
    assert.ok(res.updatedFiles.includes('shared/narration/scripts/quick.json'));
    assert.ok(res.updatedFiles.includes('shared/narration/manifests/quick.js'));
    assert.ok(res.updatedFiles.includes('tools/narration-lock.json'));
    assert.ok(res.updatedFiles.includes('shared/narration/manifests/index.js'));
    const win = {}; // evaluate the UMD file directly: require() of a temp-dir .js can load as ESM
    require('node:vm').runInNewContext(fs.readFileSync(path.join(tmp, 'shared/narration/manifests/index.js'), 'utf8'), { window: win });
    const index = win.OneTokenNarrationIndex;
    const quick = JSON.parse(fs.readFileSync(path.join(tmp, 'shared/narration/scripts/quick.json'), 'utf8'));
    assert.equal(index.quick.totalDuration, Math.round(quick.clips.reduce((s, c) => s + c.dur, 0) * 1000) / 1000, 'index total follows the new clip duration');

    const manifestSrc = fs.readFileSync(path.join(tmp, 'shared/narration/manifests/quick.js'), 'utf8');
    assert.ok(manifestSrc.includes('root.OneTokenNarration'));
    assert.ok(manifestSrc.includes('Follow one token.'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('syncClipToManifests keeps display captions (d) for unchanged spoken lines and drops them for changed ones', async () => {
  const { syncClipToManifests } = await import('../lib/narration-sync.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-sync-d-'));
  try {
    for (const rel of ['tools/narration-lock.json', 'shared/narration/scripts/deep.json']) {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), dst);
    }
    const fakeMp3 = path.join(tmp, 'sample.mp3');
    fs.writeFileSync(fakeMp3, Buffer.from('ID3-display-test'));
    const script = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/narration/scripts/deep.json'), 'utf8'));
    const clip = script.clips.find((c) => (c.cues || []).filter((q) => q.d).length >= 1 && c.cues.length >= 2);
    assert.ok(clip, 'a Deep clip with a display caption exists');
    const withD = clip.cues.findIndex((q) => q.d);
    const spoken = clip.cues.map((q) => q.s);
    let res = syncClipToManifests({ rootDir: tmp, clipSpec: { track: 'deep', id: clip.id, cues: spoken }, duration: clip.dur + 1, mp3Path: fakeMp3 });
    assert.equal(res.cues[withD].d, clip.cues[withD].d, 'unchanged spoken line keeps its display caption');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'shared/narration/scripts/deep.json'), 'utf8')).clips.find((c) => c.id === clip.id);
    assert.equal(saved.cues[withD].d, clip.cues[withD].d, 'the script keeps it too');
    assert.ok(fs.readFileSync(path.join(tmp, 'shared/narration/manifests/deep.js'), 'utf8').includes(JSON.stringify(clip.cues[withD].d).slice(1, -1)), 'and the manifest');
    const edited = spoken.map((s, k) => (k === withD ? s + ' Edited.' : s));
    res = syncClipToManifests({ rootDir: tmp, clipSpec: { track: 'deep', id: clip.id, cues: edited }, duration: clip.dur, mp3Path: fakeMp3 });
    assert.equal(res.cues[withD].d, undefined, 'a changed spoken line drops the stale caption');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('.env.example declares server-side TTS keys with no hardcoded secrets', () => {
  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.match(envExample, /^GEMINI_API_KEY=\s*$/m);
  assert.match(envExample, /^ELEVENLABS_API_KEY=\s*$/m);
});

test('server exposes /audio-studio/, /api/tts/status, /api/tts/plan (107 clips), and validates POST payloads', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const studioRes = await fetch(`${base}/audio-studio/`);
    assert.equal(studioRes.status, 200);
    const studioHtml = await studioRes.text();
    assert.ok(studioHtml.includes('Narration &amp; Voice Studio'));
    assert.ok(studioHtml.includes('id="opt-provider"'));

    const statusRes = await fetch(`${base}/api/tts/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(typeof statusJson.configured, 'boolean');
    assert.equal(statusJson.profiles.length, 4);

    const planRes = await fetch(`${base}/api/tts/plan`);
    assert.equal(planRes.status, 200);
    const planJson = await planRes.json();
    assert.equal(planJson.summary.totalClips, 107);

    const badSynth = await fetch(`${base}/api/tts/synthesize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '' }),
    });
    assert.equal(badSynth.status, 400);

    const badCommit = await fetch(`${base}/api/tts/commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track: 'quick' }),
    });
    assert.equal(badCommit.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('an edited recording syncs the edited speech, not the script it replaced', async () => {
  const { withEditedSpeech, cuesFromSpoken, syncClipToManifests } = await import('../lib/narration-sync.mjs');
  const spec = { track: 'deep', id: '3c', cues: ['First line.', 'Second line.'] };
  assert.equal(withEditedSpeech(spec, undefined), spec, 'no override keeps the plan');
  assert.equal(withEditedSpeech(spec, '  '), spec, 'a blank override keeps the plan');
  assert.equal(withEditedSpeech(spec, 'First line. <breath> Second line.'), spec, 'delivery tags alone are not an edit');
  assert.deepEqual(cuesFromSpoken('One. <breath> Two... really? Three!'), ['One.', 'Two... really?', 'Three!']);
  const edited = withEditedSpeech(spec, 'First line. <breath> A new second line, spoken instead.');
  assert.deepEqual(edited.cues, ['First line.', 'A new second line, spoken instead.']);
  assert.deepEqual(spec.cues, ['First line.', 'Second line.'], 'the plan is not mutated');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-sync-edit-'));
  try {
    for (const rel of ['tools/narration-lock.json', 'shared/narration/scripts/deep.json']) {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), dst);
    }
    const mp3 = path.join(tmp, 'sample.mp3');
    fs.writeFileSync(mp3, Buffer.from('ID3-edited-speech'));
    const res = syncClipToManifests({ rootDir: tmp, clipSpec: edited, duration: 5, mp3Path: mp3 });
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'shared/narration/scripts/deep.json'), 'utf8')).clips.find((c) => c.id === '3c');
    assert.deepEqual(saved.cues.map((c) => c.s), edited.cues, 'the script captions the edit');
    const lock = JSON.parse(fs.readFileSync(path.join(tmp, 'tools/narration-lock.json'), 'utf8')).clips.find((c) => c.track === 'deep' && c.id === '3c');
    const sha = require('node:crypto').createHash('sha256').update(edited.cues.join('\n')).digest('hex');
    assert.equal(lock.spokenSha256, sha, 'the lock pins the edited text');
    assert.equal(res.lockUpdate.spokenSha256, sha);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
