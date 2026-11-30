#!/usr/bin/env node
// Batch & audition narration generator using Gemini 3.8 Flash TTS (-16 LUFS 44.1kHz mono MP3).
//
// Usage:
//   node tools/generate-narration.mjs --audition                  Generate 4 voice audition previews
//   node tools/generate-narration.mjs --track=everyday            Generate & sync all 6 Everyday clips
//   node tools/generate-narration.mjs --track=beamline --clip=hero
//   node tools/generate-narration.mjs --track=all                 Generate & sync all 60 planned clips
//   node tools/generate-narration.mjs --track=all --cough         Include subtle natural throat-clear
//   node tools/generate-narration.mjs --track=all --crisp         Disable natural pauses/breaths
//   node tools/generate-narration.mjs --track=all --dry-run       Preview plan without API calls

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { loadLocalEnv } from '../lib/env.mjs';
import { generateMp3ToFile, getProviderStatus, VOICE_PROFILES } from '../lib/gemini-tts.mjs';
import { applyNaturalDelivery, syncClipToManifests } from '../lib/narration-sync.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
loadLocalEnv(ROOT);
const PLAN_PATH = join(ROOT, 'tools', 'narration-v2-plan.json');

const AUDITION_SAMPLES = {
  beamline: {
    text: 'One token... end to end. <breath> A single token — "Paris" — enters on the left as raw text, and leaves on the right as a streamed reply from a modern frontier language model.',
    out: 'audio-studio/auditions/beamline-french-female.mp3',
  },
  swiss: {
    text: 'Follow one token through a modern frontier model. <breath> The token is "Paris", with its leading space... starting in the training data, and ending on your screen.',
    out: 'audio-studio/auditions/swiss-british-female.mp3',
  },
  journey: {
    text: 'A single token... "Paris". <breath> Months before you ask a question, it begins inside a sentence on the web, and leaves a tiny trace across the weights.',
    out: 'audio-studio/auditions/journey-warm-female.mp3',
  },
  everyday: {
    text: 'You ask for the weather in Paris... and a second later, an answer streams back. <breath> Follow one word through the whole journey, with no jargon along the way.',
    out: 'audio-studio/auditions/everyday-british-male.mp3',
  },
};

function parseArgs(argv) {
  const args = {
    audition: false,
    track: null,
    clip: null,
    provider: 'gemini',
    dryRun: false,
    crisp: false,
    cough: false,
  };
  for (const a of argv) {
    if (a === '--audition') args.audition = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--crisp') args.crisp = true;
    else if (a === '--cough') args.cough = true;
    else if (a.startsWith('--track=')) args.track = a.slice('--track='.length);
    else if (a.startsWith('--clip=')) args.clip = a.slice('--clip='.length);
    else if (a.startsWith('--provider=')) args.provider = a.slice('--provider='.length);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const plan = JSON.parse(readFileSync(PLAN_PATH, 'utf8'));
  const naturalOptions = args.crisp
    ? { pauses: false, emphasis: false, breaths: false, lightCough: false }
    : { pauses: true, emphasis: true, breaths: true, lightCough: args.cough };

  if (!args.audition && !args.track && !args.clip) {
    console.log('Usage: node tools/generate-narration.mjs [--audition] [--track=all|beamline|swiss|journey|reader|everyday] [--clip=<id>] [--provider=gemini|elevenlabs] [--crisp] [--cough] [--dry-run]');
    process.exit(0);
  }

  const status = getProviderStatus();
  if (!args.dryRun && !status[args.provider]) {
    const keyName = args.provider === 'elevenlabs' ? 'ELEVENLABS_API_KEY' : 'GEMINI_API_KEY';
    console.error(`Error: ${keyName} is not set in the environment. Add it in Settings > Secrets or .env, or use --dry-run.`);
    process.exit(1);
  }

  if (args.audition) {
    console.log(`Generating 4 voice audition previews via ${args.provider} (-16 LUFS, 44.1 kHz mono MP3)...`);
    for (const [profile, spec] of Object.entries(AUDITION_SAMPLES)) {
      const spoken = applyNaturalDelivery(spec.text, naturalOptions);
      const outPath = join(ROOT, spec.out);
      if (args.dryRun) {
        console.log(`[dry-run] audition ${profile} (${VOICE_PROFILES[profile].voiceName}) -> ${spec.out}`);
        console.log(`  spoken: ${spoken}`);
        continue;
      }
      const res = await generateMp3ToFile({ text: spoken, outPath, profile, provider: args.provider });
      console.log(`OK audition ${profile} -> ${spec.out} (${res.duration}s, ${res.bytes} bytes)`);
    }
  }

  if (args.track || args.clip) {
    const selected = plan.clips.filter((c) => {
      if (args.track && args.track !== 'all' && c.track !== args.track) return false;
      if (args.clip && c.id !== args.clip) return false;
      return true;
    });
    if (!selected.length) {
      console.error('No clips matched the given --track / --clip filters.');
      process.exit(1);
    }
    console.log(`Processing ${selected.length} clip(s) via ${args.provider}...`);
    for (let i = 0; i < selected.length; i += 1) {
      const clip = selected[i];
      const profile = clip.track === 'reader' ? 'beamline' : clip.track;
      const spoken = applyNaturalDelivery(clip, naturalOptions);
      const outPath = join(ROOT, clip.outFile);
      const tag = `[${i + 1}/${selected.length}] ${clip.track}/${clip.id}`;

      if (args.dryRun) {
        console.log(`[dry-run] ${tag} (${profile}) -> ${clip.outFile}`);
        continue;
      }

      const res = await generateMp3ToFile({ text: spoken, outPath, profile, provider: args.provider });
      const sync = syncClipToManifests({
        rootDir: ROOT,
        clipSpec: clip,
        duration: res.duration,
        mp3Path: outPath,
      });
      console.log(`OK ${tag} -> ${res.duration}s (${res.bytes} bytes) | synced: ${sync.updatedFiles.join(', ')}`);
    }
  }
}

main().catch((err) => {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
