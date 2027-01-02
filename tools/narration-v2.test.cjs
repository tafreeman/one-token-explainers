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
  const plan = await getPlanWithStatus(ROOT);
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

    const res = await syncClipToManifests({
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
    let res = await syncClipToManifests({ rootDir: tmp, clipSpec: { track: 'deep', id: clip.id, cues: spoken }, duration: clip.dur + 1, mp3Path: fakeMp3 });
    assert.equal(res.cues[withD].d, clip.cues[withD].d, 'unchanged spoken line keeps its display caption');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'shared/narration/scripts/deep.json'), 'utf8')).clips.find((c) => c.id === clip.id);
    assert.equal(saved.cues[withD].d, clip.cues[withD].d, 'the script keeps it too');
    assert.ok(fs.readFileSync(path.join(tmp, 'shared/narration/manifests/deep.js'), 'utf8').includes(JSON.stringify(clip.cues[withD].d).slice(1, -1)), 'and the manifest');
    const edited = spoken.map((s, k) => (k === withD ? s + ' Edited.' : s));
    res = await syncClipToManifests({ rootDir: tmp, clipSpec: { track: 'deep', id: clip.id, cues: edited }, duration: clip.dur, mp3Path: fakeMp3 });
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
    const { VOICE_PROFILES } = await import('../lib/gemini-tts.mjs');
    assert.equal(statusJson.profiles.length, Object.keys(VOICE_PROFILES).length, 'status lists every voice profile');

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
    const res = await syncClipToManifests({ rootDir: tmp, clipSpec: edited, duration: 5, mp3Path: mp3 });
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

test('voice records: the sync pins the voice, unknown new audio drops it, and a track may not mix voices', async () => {
  const { syncClipToManifests } = await import('../lib/narration-sync.mjs');
  const { mixedVoices } = await import('./narration-lock.mjs');
  const { voiceSignature } = await import('../lib/gemini-tts.mjs');
  const zephyr = voiceSignature({ provider: 'gemini', model: 'gemini-3.8-flash-tts', voice: 'Zephyr', profile: 'journey' });
  assert.equal(zephyr, 'gemini/gemini-3.8-flash-tts/Zephyr@journey');
  const styled = voiceSignature({ provider: 'gemini', model: 'gemini-3.8-flash-tts', voice: 'Zephyr', profile: 'journey', styleOverride: 'brisk' });
  assert.match(styled, /^gemini\/gemini-3\.8-flash-tts\/Zephyr@journey\+style:[0-9a-f]{8}$/, 'a style override changes the signature');

  const clips = (voices) => ({ clips: voices.map((voice, i) => (voice ? { track: 'quick', id: `c${i}`, voice } : { track: 'quick', id: `c${i}` })) });
  assert.deepEqual(mixedVoices(clips([null, null])), [], 'an all-legacy track passes');
  assert.deepEqual(mixedVoices(clips([zephyr, zephyr])), [], 'one voice passes');
  assert.equal(mixedVoices(clips([zephyr, null])).length, 1, 'a part re-record leaves the track mixed');
  assert.equal(mixedVoices(clips([zephyr, styled])).length, 1, 'two signatures in one track fail');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-sync-voice-'));
  try {
    for (const rel of ['tools/narration-lock.json', 'shared/narration/scripts/quick.json']) {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), dst);
    }
    const mp3 = path.join(tmp, 'sample.mp3');
    const spec = { track: 'quick', id: '00-intro', cues: ['Follow one token.'] };
    const lockClip = () => JSON.parse(fs.readFileSync(path.join(tmp, 'tools/narration-lock.json'), 'utf8')).clips.find((c) => c.track === 'quick' && c.id === '00-intro');
    fs.writeFileSync(mp3, Buffer.from('ID3-voice-a'));
    await syncClipToManifests({ rootDir: tmp, clipSpec: spec, duration: 3, mp3Path: mp3, voice: zephyr });
    assert.equal(lockClip().voice, zephyr, 'the lock records the voice that spoke');
    fs.writeFileSync(mp3, Buffer.from('ID3-voice-b'));
    await syncClipToManifests({ rootDir: tmp, clipSpec: spec, duration: 3, mp3Path: mp3 });
    assert.equal(lockClip().voice, undefined, 'new audio with no voice record does not inherit the old one');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('applyNaturalDelivery puts a short pause between caption lines unless pauses are off or the speech is hand-shaped', async () => {
  const { applyNaturalDelivery, cuesFromSpoken } = await import('../lib/narration-sync.mjs');
  const clip = { cues: ['Take the words apart.', 'Pick a phrase.'], naturalSpoken: 'Take the words apart. Pick a phrase.' };
  assert.equal(applyNaturalDelivery(clip), 'Take the words apart. <short pause> Pick a phrase.');
  assert.equal(applyNaturalDelivery(clip, { pauses: false }), 'Take the words apart. Pick a phrase.');
  assert.equal(applyNaturalDelivery({ ...clip, naturalSpoken: 'Take the words apart... Pick a phrase.' }), 'Take the words apart... Pick a phrase.');
  assert.equal(applyNaturalDelivery('One. <short pause> Two.', { pauses: false }), 'One. Two.');
  assert.deepEqual(cuesFromSpoken('Take the words apart. <short pause> Pick a phrase.'), ['Take the words apart.', 'Pick a phrase.']);
});

test('eleven_v4 prompts carry the same delivery tags as the connector takes', async () => {
  const { toElevenV4Prompt, profileVoiceSignature } = await import('../lib/gemini-tts.mjs');
  const { applyNaturalDelivery } = await import('../lib/narration-sync.mjs');
  const clip = { cues: ['Part one: make the data.', 'Months before your request, text is gathered.', 'Images follow their own path.'] };
  assert.equal(
    toElevenV4Prompt(applyNaturalDelivery(clip)),
    '[warmly] Part one: make the data. [pause] Months before your request, text is gathered. [short pause] Images follow their own path.',
    'a title line gets the long pause, other caption breaks the short one'
  );
  assert.equal(toElevenV4Prompt('One. <long pause> Two.'), '[warmly] One. [pause] Two.');
  assert.equal(toElevenV4Prompt('<breath> One. <cough> Two.'), '[warmly] One. Two.', 'Gemini-only tags are dropped');
  assert.equal(toElevenV4Prompt('[whispering] Already shaped.'), '[whispering] Already shaped.', 'a leading delivery tag is kept as is');
  assert.equal(
    toElevenV4Prompt('RLHF-style training adds a KL penalty; the LM head scores. LMs and HELMET stay.'),
    '[warmly] R L H F-style training adds a K L penalty; the L M head scores. LMs and HELMET stay.',
    'initialisms the model may read as words are spelled out, whole words only'
  );

  assert.equal(
    profileVoiceSignature('beamline', 'elevenlabs', { model: 'eleven_v4', voice: 'Xb7hH8MSUJpSbSDYk0k2' }),
    'elevenlabs/eleven_v4/Xb7hH8MSUJpSbSDYk0k2@beamline',
    'overrides produce the signature the importer writes, so --resume skips imported takes'
  );
  assert.match(profileVoiceSignature('beamline', 'elevenlabs'), /^elevenlabs\/eleven_multilingual_v2\//, 'no override keeps the old default');
});

test('a profile without an ElevenLabs voice fails before any request, and audition batches skip it', async () => {
  const { synthesizeElevenLabsAudio, VOICE_PROFILES } = await import('../lib/gemini-tts.mjs');
  const missing = Object.keys(VOICE_PROFILES).filter((id) => !VOICE_PROFILES[id].elevenVoiceId);
  assert.ok(missing.length > 0, 'the documentary and american profiles have no ElevenLabs voice yet');
  const savedFetch = global.fetch;
  const savedKey = process.env.ELEVENLABS_API_KEY;
  let requests = 0;
  global.fetch = async () => { requests += 1; return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) }; };
  process.env.ELEVENLABS_API_KEY = 'test-only-not-a-key';
  try {
    for (const profile of missing) {
      await assert.rejects(() => synthesizeElevenLabsAudio({ text: 'One.', profile }), /no ElevenLabs voice/);
    }
    await synthesizeElevenLabsAudio({ text: 'One.', profile: missing[0], voiceIdOverride: 'VOICE123' });
  } finally {
    global.fetch = savedFetch;
    if (savedKey === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = savedKey;
  }
  assert.equal(requests, 1, 'only the call with a voice id reached the API');

  const { spawnSync } = require('node:child_process');
  const run = (...extra) => spawnSync(process.execPath, ['tools/generate-narration.mjs', '--audition', '--dry-run', ...extra], { cwd: ROOT, encoding: 'utf8' });
  const eleven = run('--provider=elevenlabs');
  for (const profile of missing) {
    assert.match(eleven.stdout, new RegExp(`skip audition ${profile}:`), `${profile} is skipped on ElevenLabs`);
    assert.ok(!eleven.stdout.includes(`[dry-run] audition ${profile} `), `${profile} is not attempted on ElevenLabs`);
  }
  const withVoice = run('--provider=elevenlabs', '--voice=VOICE123');
  for (const profile of missing) assert.ok(withVoice.stdout.includes(`[dry-run] audition ${profile} `), `${profile} runs when a voice is given`);
  const gemini = run();
  for (const profile of missing) assert.ok(gemini.stdout.includes(`[dry-run] audition ${profile} `), `${profile} still runs on Gemini`);
});

test('synthesizeElevenLabsAudio sends eleven_v4 the tagged prompt and the chosen voice', async () => {
  const { synthesizeElevenLabsAudio } = await import('../lib/gemini-tts.mjs');
  const savedFetch = global.fetch;
  const savedKey = process.env.ELEVENLABS_API_KEY;
  const calls = [];
  global.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) };
  };
  process.env.ELEVENLABS_API_KEY = 'test-only-not-a-key';
  try {
    await synthesizeElevenLabsAudio({ text: 'Chapter six: tools. <short pause> The model stops.', modelId: 'eleven_v4', voiceIdOverride: 'VOICE123' });
    await synthesizeElevenLabsAudio({ text: 'One. <short pause> Two.' });
  } finally {
    global.fetch = savedFetch;
    if (savedKey === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = savedKey;
  }
  assert.match(calls[0].url, /\/text-to-speech\/VOICE123\?/);
  assert.equal(calls[0].body.model_id, 'eleven_v4');
  assert.equal(calls[0].body.text, '[warmly] Chapter six: tools. [pause] The model stops.');
  assert.equal(calls[0].body.voice_settings, undefined, 'v4 uses the voice defaults, as the connector takes did');
  assert.equal(calls[1].body.model_id, 'eleven_multilingual_v2');
  assert.equal(calls[1].body.text, 'One. … Two.', 'older models keep the ellipsis pacing');
});

test('getClipSpec resolves a clip from a single track script without reading other tracks or lock files', async () => {
  const { getClipSpec } = await import('../lib/narration-sync.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-single-clip-'));
  try {
    const dst = path.join(tmp, 'shared/narration/scripts/quick.json');
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'shared/narration/scripts/quick.json'), dst);

    const spec = await getClipSpec(tmp, 'quick', '00-intro');
    assert.ok(spec);
    assert.equal(spec.track, 'quick');
    assert.equal(spec.id, '00-intro');
    assert.equal(spec.profile, 'journey');
    assert.equal(spec.outFile, 'shared/narration/audio/quick/00-intro.mp3');
    assert.ok(Array.isArray(spec.cues) && spec.cues.length >= 1);

    assert.equal(await getClipSpec(tmp, 'quick', 'does-not-exist'), null);
    assert.equal(await getClipSpec(tmp, 'deep', 'hero'), null, 'missing track script returns null');
    assert.equal(await getClipSpec(tmp, '../evil', '00-intro'), null, 'unknown track is rejected');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('syncClipToManifests serializes overlapping writes and hashes in-memory mp3Buffer without disk reads', async () => {
  const { syncClipToManifests } = await import('../lib/narration-sync.mjs');
  const crypto = require('node:crypto');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-write-queue-'));
  try {
    for (const rel of ['tools/narration-lock.json', 'shared/narration/scripts/quick.json']) {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), dst);
    }
    const script = JSON.parse(fs.readFileSync(path.join(tmp, 'shared/narration/scripts/quick.json'), 'utf8'));
    const targets = script.clips.slice(0, 4);

    await Promise.all(
      targets.map((clip, i) => {
        const buf = Buffer.from(`ID3-in-memory-clip-${i}`);
        return syncClipToManifests({
          rootDir: tmp,
          clipSpec: { track: 'quick', id: clip.id, cues: [`Queued line ${i}.`] },
          duration: 4 + i,
          mp3Path: path.join(tmp, `does-not-exist-${i}.mp3`),
          mp3Buffer: buf,
        });
      })
    );

    const savedScript = JSON.parse(fs.readFileSync(path.join(tmp, 'shared/narration/scripts/quick.json'), 'utf8'));
    const savedLock = JSON.parse(fs.readFileSync(path.join(tmp, 'tools/narration-lock.json'), 'utf8'));
    for (let i = 0; i < targets.length; i += 1) {
      const savedClip = savedScript.clips.find((c) => c.id === targets[i].id);
      assert.equal(savedClip.dur, 4 + i);
      assert.deepEqual(savedClip.cues.map((c) => c.s), [`Queued line ${i}.`]);
      const lockEntry = savedLock.clips.find((c) => c.track === 'quick' && c.id === targets[i].id);
      const expectedSha = crypto.createHash('sha256').update(Buffer.from(`ID3-in-memory-clip-${i}`)).digest('hex');
      assert.equal(lockEntry.audioSha256, expectedSha, 'lock hashes in-memory mp3Buffer');
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('wavToNormalizedMp3 cleans up its temp directory when ffmpeg exits with an error', async () => {
  const { wavToNormalizedMp3 } = await import('../lib/gemini-tts.mjs');
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-fail-ffmpeg-'));
  const savedPath = process.env.PATH;
  const before = new Set(fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('ot-tts-')));
  try {
    const ffmpegBin = path.join(binDir, 'ffmpeg');
    fs.writeFileSync(ffmpegBin, '#!/usr/bin/env node\nprocess.stderr.write("stub ffmpeg error\\n");\nprocess.exit(1);\n', { mode: 0o755 });
    fs.writeFileSync(path.join(binDir, 'ffmpeg.cmd'), '@node "%~dp0ffmpeg" %*\r\n');
    process.env.PATH = `${binDir}${path.delimiter}${savedPath}`;

    await assert.rejects(() => wavToNormalizedMp3(Buffer.from('fake-wav')), /ffmpeg loudnorm pass 1 failed/);
    const leaked = fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('ot-tts-') && !before.has(name));
    assert.deepEqual(leaked, [], 'temp directory is removed in finally even on error');
  } finally {
    process.env.PATH = savedPath;
    fs.rmSync(binDir, { recursive: true, force: true });
  }
});

test('audio-studio/index.html loads offline UMD manifests, includes Preview Mode banner, and has no internal jargon in public copy', () => {
  const html = fs.readFileSync(path.join(ROOT, 'audio-studio/index.html'), 'utf8');
  for (const manifest of [
    '../shared/narration/manifests/index.js',
    '../shared/narration/manifests/quick.js',
    '../shared/narration/manifests/story.js',
    '../shared/narration/manifests/deep.js',
    '../shared/narration/manifests/everyday.js',
  ]) {
    assert.ok(html.includes(`<script src="${manifest}"></script>`), `missing offline manifest script ${manifest}`);
  }
  assert.ok(html.includes('id="preview-banner"'), 'missing Preview Mode notice banner');
  assert.ok(html.includes('href="../index.html#apBackend"'), 'Preview Mode banner must link to ../index.html#apBackend');
  assert.ok(html.includes('Preview Mode (Read-Only)'), 'missing Preview Mode (Read-Only) status chip label');

  const mainHtml = html.slice(html.indexOf('<main>'), html.indexOf('</main>'));
  for (const jargon of [/PR\s*#10/i, /narration-lock\.json/i, /SHA-256/i, /\bFable\b/i, /\bLUFS\b/i]) {
    assert.equal(jargon.test(mainHtml), false, `public Audio Studio markup must not contain ${jargon}`);
  }
});

