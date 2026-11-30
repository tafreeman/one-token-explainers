'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { createApp } = require('../server.js');

const ROOT = path.resolve(__dirname, '..');
const PLAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'narration-v2-plan.json'), 'utf8'));
const LOCK = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'narration-lock.json'), 'utf8'));

const JARGON = /\b(?:BPE|MoE|FP4|FP8|KV|RoPE|CSA|HCA|SSE|MCP|PD-disagg|GPU|API|JSON|LLM|logits?|softmax|embeddings?|transformer)\b/i;
const FORMULA = /[=×÷∑√∫^]|\d\s*[+*/]\s*\d/;

test('narration-v2 plan covers all 48 pendingRerecord clips plus zero-Fable, Reader supplements, and Everyday', () => {
  const keys = new Set(PLAN.clips.map((c) => `${c.track}/${c.id}`));
  assert.equal(PLAN.clips.length, 60);

  for (const [track, ids] of Object.entries(LOCK.pendingRerecord || {})) {
    for (const id of ids) {
      assert.ok(keys.has(`${track}/${id}`), `missing pendingRerecord clip ${track}/${id}`);
    }
  }

  for (const id of ['3f-classifiers', '6b-tool', '6c-draft']) {
    assert.ok(keys.has(`reader/${id}`), `missing Reader storyboard supplement reader/${id}`);
  }

  const everyday = PLAN.clips.filter((c) => c.track === 'everyday');
  assert.equal(everyday.length, 6);
  for (const clip of everyday) {
    const joined = clip.cues.join(' ');
    assert.equal(JARGON.test(joined), false, `Everyday clip ${clip.id} contains jargon: ${joined.match(JARGON)?.[0]}`);
    assert.equal(FORMULA.test(joined), false, `Everyday clip ${clip.id} contains equation: ${joined.match(FORMULA)?.[0]}`);
  }
});

test('narration-v2 plan removes all specific Fable namedrops across every clip', () => {
  for (const clip of PLAN.clips) {
    const combined = `${clip.cues.join(' ')} ${clip.naturalSpoken || ''}`;
    assert.equal(/\bfable\b/i.test(combined), false, `Found Fable mention in ${clip.track}/${clip.id}`);
    assert.ok(Array.isArray(clip.cues) && clip.cues.length >= 1, `${clip.track}/${clip.id} has cues`);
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
});

test('Crisp Verbatim strips delivery effects from the studio script string too', async () => {
  const { applyNaturalDelivery } = await import('../lib/narration-sync.mjs');
  const crisp = { pauses: false, emphasis: false, breaths: false, lightCough: false };
  // The studio sends its editable script, seeded from naturalSpoken, as a plain string.
  const edited = '<breath> This is ONE beamline... <cough> The API — runs FP8.';
  assert.equal(applyNaturalDelivery(edited, crisp), 'This is one beamline, The API, runs FP8.');
  const hero = PLAN.clips.find((c) => c.track === 'beamline' && c.id === 'hero');
  assert.ok(/<breath>/.test(hero.naturalSpoken), 'the hero script carries breath tags to strip');
  assert.equal(/<breath>/.test(applyNaturalDelivery(hero.naturalSpoken, crisp)), false);
});

test('buildTimedCues generates strictly ascending timestamps starting at 0 below duration', async () => {
  const { buildTimedCues } = await import('../lib/narration-sync.mjs');
  const cues = buildTimedCues([
    'One token, end to end.',
    'This is one beamline.',
    'A single token enters on the left as raw text and leaves on the right as a streamed reply.',
  ], 12.5);

  assert.equal(cues.length, 3);
  assert.equal(cues[0].t, 0);
  assert.ok(cues[1].t > cues[0].t && cues[2].t > cues[1].t);
  assert.ok(cues[2].t < 12.5);
});

test('remapRouteSplit moves a sentence-start split with its sentence, not by scaling', async () => {
  const { remapRouteSplit } = await import('../lib/narration-sync.mjs');
  // Beamline 6d before and after its re-record: the second sentence got longer.
  const sampler = 'The sampler turns probabilities into one choice.';
  const oldCues = [
    { t: 0, s: sampler },
    { t: 3.68, s: 'Here the model writes a tool call, and to fill in the city, it attends straight back to Paris in your prompt.' },
  ];
  const newCues = [
    { t: 0, s: sampler },
    { t: 3.12, s: 'Here the model writes a tool call, drawing the city name from Paris in your prompt.' },
  ];
  const clip = { oldCues, newCues, oldDur: 10.219, newDur: 17.398 };

  // Scaling would give 6.265, mid-way through the tool-call sentence.
  assert.equal(remapRouteSplit(3.68, clip), 3.12);
  // The real pause before "Here" wins over the estimated cue time.
  const pauses = [{ a: 3.733, b: 4.084 }, { a: 10.095, b: 10.344 }];
  assert.equal(remapRouteSplit(3.68, { ...clip, pauses }), 3.909);
});

test('remapRouteSplit scales mid-sentence splits, follows moved sentences, and snaps only nearby', async () => {
  const { remapRouteSplit } = await import('../lib/narration-sync.mjs');
  const mid = { oldCues: [{ t: 0, s: 'one long sentence' }], newCues: [{ t: 0, s: 'one long sentence' }], oldDur: 10, newDur: 15 };
  assert.equal(remapRouteSplit(2, mid), 3);
  assert.equal(remapRouteSplit(2, { ...mid, pauses: [{ a: 3.4, b: 3.6 }] }), 3.5);
  assert.equal(remapRouteSplit(2, { ...mid, pauses: [{ a: 5, b: 5.2 }] }), 3, 'a pause over 1.2 s away is ignored');

  // A sentence was added before the anchored one, so it is found by its wording.
  const added = {
    oldCues: [{ t: 0, s: 'Stage twelve.' }, { t: 4, s: 'The whole conversation goes back in.' }],
    newCues: [
      { t: 0, s: 'Stage twelve.' },
      { t: 2, s: 'Your code runs the tool.' },
      { t: 6, s: 'The whole conversation goes back in, with caching.' },
    ],
    oldDur: 10,
    newDur: 12,
  };
  assert.equal(remapRouteSplit(4, added), 6);
});

test('syncClipToManifests updates manifests, inline mirrors, catalog.js, and narration-lock atomically in an isolated workspace', async () => {
  const { syncClipToManifests } = await import('../lib/narration-sync.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-sync-test-'));

  try {
    // Copy the minimal files needed to test all 5 track sync paths safely
    const copyFile = (rel) => {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), dst);
    };
    for (const rel of [
      'tools/narration-lock.json',
      'end-to-end-beamline/narration-script.json',
      'end-to-end-beamline/index.html',
      'end-to-end-swiss/assets/narration/manifest.json',
      'end-to-end-swiss/index.html',
      'shared/journey-narration/manifest.json',
      'index.html',
      'journey-tour/index.html',
      'one-token/narration-data.js',
    ]) {
      copyFile(rel);
    }

    const fakeMp3 = path.join(tmp, 'fake.mp3');
    fs.writeFileSync(fakeMp3, Buffer.from('ID3-test-audio-bytes'));

    // 1. Beamline pending clip (1b)
    const beamSpec = PLAN.clips.find((c) => c.track === 'beamline' && c.id === '1b');
    const bRes = syncClipToManifests({ rootDir: tmp, clipSpec: beamSpec, duration: 11.4, mp3Path: fakeMp3 });
    assert.equal(bRes.dur, 11.4);
    assert.ok(bRes.updatedFiles.includes('end-to-end-beamline/narration-script.json'));
    assert.ok(bRes.updatedFiles.includes('end-to-end-beamline/index.html'));
    assert.ok(bRes.updatedFiles.includes('one-token/narration-data.js'));
    const lockAfterBeam = JSON.parse(fs.readFileSync(path.join(tmp, 'tools/narration-lock.json'), 'utf8'));
    assert.equal(lockAfterBeam.pendingRerecord.beamline.includes('1b'), false);
    assert.equal('beamline/1b' in lockAfterBeam.pendingAudioSha256, false);
    // Load the synced copy as CommonJS even under a parent package.json with "type": "module".
    const readerCopy = path.join(tmp, 'reader-after-sync.cjs');
    fs.copyFileSync(path.join(tmp, 'one-token/narration-data.js'), readerCopy);
    const readerAfterBeam = require(readerCopy);
    const oneB = readerAfterBeam.routes.full.filter((s) => s.clip === '1b');
    assert.ok(oneB.length > 1);
    oneB.slice(1).forEach((s, i) => assert.equal(s.start, oneB[i].end, 'Reader 1b segments stay contiguous'));
    assert.equal(oneB.at(-1).end, 11.4);

    // 2. Swiss pending clip (09-think)
    const swissSpec = PLAN.clips.find((c) => c.track === 'swiss' && c.id === '09-think');
    syncClipToManifests({ rootDir: tmp, clipSpec: swissSpec, duration: 19.25, mp3Path: fakeMp3 });
    const swissManifest = JSON.parse(fs.readFileSync(path.join(tmp, 'end-to-end-swiss/assets/narration/manifest.json'), 'utf8'));
    const swissHtml = fs.readFileSync(path.join(tmp, 'end-to-end-swiss/index.html'), 'utf8');
    const swissInline = JSON.parse(swissHtml.match(/<script type="application\/json" id="narration-manifest">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(swissInline, swissManifest);
    assert.equal(swissManifest.clips.find((c) => c.id === '09-think').dur, 19.25);

    // 3. Journey pending clip (02-dedupe)
    const jSpec = PLAN.clips.find((c) => c.track === 'journey' && c.id === '02-dedupe');
    syncClipToManifests({ rootDir: tmp, clipSpec: jSpec, duration: 13.75, mp3Path: fakeMp3 });
    const jManifest = JSON.parse(fs.readFileSync(path.join(tmp, 'shared/journey-narration/manifest.json'), 'utf8'));
    const storyHtml = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');
    const tourHtml = fs.readFileSync(path.join(tmp, 'journey-tour/index.html'), 'utf8');
    assert.deepEqual(
      JSON.parse(storyHtml.match(/<script type="application\/json" id="narration-manifest">([\s\S]*?)<\/script>/)[1]),
      jManifest
    );
    assert.deepEqual(
      JSON.parse(tourHtml.match(/<script type="application\/json" id="narration-manifest">([\s\S]*?)<\/script>/)[1]),
      jManifest
    );

    // 4. Reader supplement clip (3f-classifiers)
    const rSpec = PLAN.clips.find((c) => c.track === 'reader' && c.id === '3f-classifiers');
    syncClipToManifests({ rootDir: tmp, clipSpec: rSpec, duration: 12.1, mp3Path: fakeMp3 });
    const rManifest = JSON.parse(fs.readFileSync(path.join(tmp, 'one-token/assets/narration/manifest.json'), 'utf8'));
    assert.equal(rManifest.clips[0].id, '3f-classifiers');
    fs.copyFileSync(path.join(tmp, 'one-token/narration-data.js'), readerCopy);
    delete require.cache[require.resolve(readerCopy)];
    const readerAfterSupplement = require(readerCopy);
    assert.equal(readerAfterSupplement.supplements.find((c) => c.id === '3f-classifiers').dur, 12.1);
    const classifierRoute = readerAfterSupplement.routes.full.filter((s) => s.clip === '3f-classifiers');
    assert.deepEqual(classifierRoute.map((s) => [s.stepId, s.start, s.end]), [['5.3', 0, 12.1]]);

    // 5. Everyday clip (00-intro)
    const eSpec = PLAN.clips.find((c) => c.track === 'everyday' && c.id === '00-intro');
    const eRes = syncClipToManifests({ rootDir: tmp, clipSpec: eSpec, duration: 10.5, mp3Path: fakeMp3 });
    assert.ok(eRes.updatedFiles.includes('everyday/assets/narration/catalog.js'));
    const catSrc = fs.readFileSync(path.join(tmp, 'everyday/assets/narration/catalog.js'), 'utf8');
    assert.ok(catSrc.includes('window.EverydayNarration'));
    assert.ok(catSrc.includes('00-intro.mp3'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('.env.example declares server-side TTS keys with no hardcoded secrets', () => {
  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.match(envExample, /^GEMINI_API_KEY=\s*$/m);
  assert.match(envExample, /^ELEVENLABS_API_KEY=\s*$/m);
});

test('server exposes /audio-studio/, /api/tts/status, /api/tts/plan, and validates POST payloads', async () => {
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
    assert.equal(typeof statusJson.providers.gemini, 'boolean');
    assert.equal(typeof statusJson.providers.elevenlabs, 'boolean');
    assert.equal(statusJson.profiles.length, 4);

    const planRes = await fetch(`${base}/api/tts/plan`);
    assert.equal(planRes.status, 200);
    const planJson = await planRes.json();
    assert.equal(planJson.summary.totalClips, 60);

    const badSynth = await fetch(`${base}/api/tts/synthesize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '' }),
    });
    assert.equal(badSynth.status, 400);

    const badProvider = await fetch(`${base}/api/tts/synthesize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello', provider: 'unknown' }),
    });
    assert.equal(badProvider.status, 400);

    const badCommit = await fetch(`${base}/api/tts/commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track: 'beamline' }),
    });
    assert.equal(badCommit.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
