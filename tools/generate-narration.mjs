#!/usr/bin/env node
// Unified narration generator using Gemini 3.8 Flash TTS or ElevenLabs (-16 LUFS 44.1kHz mono MP3).
//
// Usage:
//   node tools/generate-narration.mjs --audition
//   node tools/generate-narration.mjs --track=quick
//   node tools/generate-narration.mjs --track=story --clip=00-intro
//   node tools/generate-narration.mjs --track=deep --provider=gemini
//   node tools/generate-narration.mjs --track=deep --provider=elevenlabs --model=eleven_v4 --voice=<voice id> --resume
//   node tools/generate-narration.mjs --track=all --dry-run
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalEnv } from '../lib/env.mjs';
import { generateMp3ToFile, getProviderStatus, profileVoiceSignature, VOICE_PROFILES } from '../lib/gemini-tts.mjs';
import { applyNaturalDelivery, getPlanWithStatus, syncClipToManifests } from '../lib/narration-sync.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
loadLocalEnv(ROOT);

const AUDITION_SAMPLES = {
  journey: {
    text: 'Follow one token through a frontier model. <breath> The token is "sat", with its leading space, in the sentence: the cat sat on the mat.',
    out: 'audio-studio/auditions/journey-warm-female.mp3',
  },
  beamline: {
    text: 'One token... end to end. <breath> A single token — "Paris" — enters on the left as raw text, and leaves on the right as a streamed reply from a modern frontier language model.',
    out: 'audio-studio/auditions/beamline-french-female.mp3',
  },
  swiss: {
    text: 'Follow one token through a modern frontier model. <breath> The token is "Paris", with its leading space... starting in the training data, and ending on your screen.',
    out: 'audio-studio/auditions/swiss-british-female.mp3',
  },
  everyday: {
    text: 'You ask for the weather in Paris... and a second later, an answer streams back. <breath> Follow one word through the whole journey, with no jargon along the way.',
    out: 'audio-studio/auditions/everyday-british-male.mp3',
  },
  documentary: {
    text: 'Follow one token through a frontier model. <short pause> The token is "Paris", with its leading space... starting in the training data, and ending on your screen.',
    out: 'audio-studio/auditions/documentary-british.mp3',
  },
  american: {
    text: 'Follow one token through a frontier model. <short pause> The token is "Paris", with its leading space... starting in the training data, and ending on your screen.',
    out: 'audio-studio/auditions/american-engaging.mp3',
  },
};

const MAX_QUOTA_RETRIES = 8;
const RETRY_PAD_MS = 2000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A per-minute rate limit names its wait; a daily cap or depleted credits do not, and stop the run.
function quotaRetryMs(err) {
  const msg = String(err?.message || '');
  if (!msg.includes('RESOURCE_EXHAUSTED') || /PerDay/i.test(msg)) return null;
  const m = msg.match(/"retryDelay":"(\d+(?:\.\d+)?)s"/) || msg.match(/retry in (\d+(?:\.\d+)?)s/i);
  return m ? Math.ceil(parseFloat(m[1]) * 1000) + RETRY_PAD_MS : null;
}

async function withQuotaRetry(label, fn) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      const wait = quotaRetryMs(err);
      if (wait === null || attempt >= MAX_QUOTA_RETRIES) throw err;
      console.log(`… ${label}: rate limit, waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
    }
  }
}

function parseArgs(argv) {
  const args = { audition: false, track: null, clip: null, provider: 'gemini', dryRun: false, crisp: false, cough: false, resume: false, model: null, voice: null };
  for (const a of argv) {
    if (a === '--audition') args.audition = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--resume') args.resume = true;
    else if (a.startsWith('--profile=')) args.profile = a.slice('--profile='.length);
    else if (a === '--crisp') args.crisp = true;
    else if (a === '--cough') args.cough = true;
    else if (a.startsWith('--track=')) args.track = a.slice('--track='.length);
    else if (a.startsWith('--clip=')) args.clip = a.slice('--clip='.length);
    else if (a.startsWith('--provider=')) args.provider = a.slice('--provider='.length);
    else if (a.startsWith('--model=')) args.model = a.slice('--model='.length);
    else if (a.startsWith('--voice=')) args.voice = a.slice('--voice='.length);
  }
  return args;
}

function deliveryOptions(args) {
  return args.crisp
    ? { pauses: false, emphasis: false, breaths: false, lightCough: false }
    : { pauses: true, emphasis: true, breaths: true, lightCough: args.cough };
}

// Stops the run before any request when the arguments or the provider's key are missing.
function checkArgs(args) {
  if ((args.model || args.voice) && args.provider !== 'elevenlabs') {
    console.error('--model and --voice apply to --provider=elevenlabs only.');
    process.exit(1);
  }
  if (!args.audition && !args.track && !args.clip) {
    console.log('Usage: node tools/generate-narration.mjs [--audition] [--track=all|quick|story|deep|everyday] [--clip=<id>] [--provider=gemini|elevenlabs] [--model=<eleven model>] [--voice=<eleven voice id>] [--resume] [--crisp] [--cough] [--dry-run]');
    process.exit(0);
  }
  const status = getProviderStatus();
  if (!args.dryRun && !status[args.provider]) {
    const keyName = args.provider === 'elevenlabs' ? 'ELEVENLABS_API_KEY' : 'GEMINI_API_KEY';
    console.error(`Error: ${keyName} is not set in the environment. Add it in .env, or use --dry-run.`);
    process.exit(1);
  }
}

async function runAuditions(args, naturalOptions, eleven) {
  for (const [profile, spec] of Object.entries(AUDITION_SAMPLES)) {
    if (args.profile && args.profile !== profile) continue;
    if (args.provider === 'elevenlabs' && !args.voice && !VOICE_PROFILES[profile].elevenVoiceId) {
      console.log(`skip audition ${profile}: no ElevenLabs voice for this profile (pass --voice to audition one)`);
      continue;
    }
    const spoken = applyNaturalDelivery(spec.text, naturalOptions);
    const outPath = join(ROOT, spec.out);
    if (args.dryRun) {
      console.log(`[dry-run] audition ${profile} (${VOICE_PROFILES[profile].voiceName}) -> ${spec.out}`);
      continue;
    }
    // Auditions use the track runs' settings, so what is approved is what gets recorded.
    const res = await withQuotaRetry(`audition ${profile}`, () =>
      generateMp3ToFile({ text: spoken, outPath, profile, provider: args.provider, allowModelFallback: false, ...eleven }));
    console.log(`OK audition ${profile} -> ${spec.out} (${res.duration}s, ${res.bytes} bytes) ${res.voice}`);
  }
}

function selectClips(plan, args) {
  const selected = plan.clips.filter((c) => {
    if (args.track && args.track !== 'all' && c.track !== args.track) return false;
    if (args.clip && c.id !== args.clip) return false;
    return true;
  });
  if (!selected.length) {
    console.error('No clips matched the given --track / --clip filters.');
    process.exit(1);
  }
  return selected;
}

async function runClips(plan, args, naturalOptions, eleven) {
  const selected = selectClips(plan, args);
  for (let i = 0; i < selected.length; i += 1) {
    const clip = selected[i];
    const spoken = applyNaturalDelivery(clip, naturalOptions);
    const outPath = join(ROOT, clip.outFile);
    const tag = `[${i + 1}/${selected.length}] ${clip.track}/${clip.id}`;
    // --resume skips clips already recorded, unchanged, in this run's voice, so a stopped run picks up where it left off.
    if (args.resume && clip.syncedToV2 && clip.voice === profileVoiceSignature(clip.profile, args.provider, { model: args.model, voice: args.voice })) {
      console.log(`skip ${tag}: already recorded in ${clip.voice}`);
      continue;
    }
    if (args.dryRun) {
      console.log(`[dry-run] ${tag} (${clip.profile}) -> ${clip.outFile}`);
      continue;
    }
    // No quota fallback here: the lite model's voice differs, and a track must not change voice mid-run.
    const res = await withQuotaRetry(tag, () =>
      generateMp3ToFile({ text: spoken, outPath, profile: clip.profile, provider: args.provider, allowModelFallback: false, ...eleven }));
    const sync = await syncClipToManifests({ rootDir: ROOT, clipSpec: clip, duration: res.duration, mp3Path: outPath, mp3Buffer: res.mp3Buffer, voice: res.voice });
    console.log(`OK ${tag} -> ${res.duration}s (${res.bytes} bytes) ${res.voice} | synced: ${sync.updatedFiles.join(', ')}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const plan = await getPlanWithStatus(ROOT);
  const naturalOptions = deliveryOptions(args);
  // --model/--voice pick an ElevenLabs model and voice other than the profile's, e.g. to finish a track recorded elsewhere.
  const eleven = { elevenModelId: args.model || undefined, elevenVoiceIdOverride: args.voice || undefined };
  checkArgs(args);
  if (args.audition) await runAuditions(args, naturalOptions, eleven);
  if (args.track || args.clip) await runClips(plan, args, naturalOptions, eleven);
}

main().catch((err) => {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
