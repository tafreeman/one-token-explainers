#!/usr/bin/env node
// Import narration recorded outside the generator (for example in Google AI Studio's speech tool).
// Each file is named <track>-<clipId>.wav (or .mp3/.m4a) and holds exactly that clip's text. Every file is
// normalised like the generator's own takes (-16 LUFS, the profile's bitrate), then synced: captions are
// re-timed from its pauses, and the manifests and narration lock are updated with the voice that spoke.
//
//   node tools/import-narration.mjs --dir=C:/path/to/takes --track=everyday --voice=Charon
//   node tools/import-narration.mjs --dir=... --track=deep --voice=Sadaltager --profile=documentary
//   node tools/import-narration.mjs --dir=... --track=quick --provider=elevenlabs --model=eleven_v4 --voice=<voice id>
//   node tools/import-narration.mjs --dir=... --track=all --voice=Zephyr --dry-run
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VOICE_PROFILES, voiceSignature, wavToNormalizedMp3 } from '../lib/gemini-tts.mjs';
import { getPlanWithStatus, syncClipToManifests } from '../lib/narration-sync.mjs';

const EXTENSIONS = ['.wav', '.mp3', '.m4a'];
const DEFAULT_MODEL = { gemini: 'gemini-3.8-flash-tts', elevenlabs: 'eleven_v4' };

function parseArgs(argv) {
  const args = { dir: null, track: null, voice: null, profile: null, provider: 'gemini', model: null, root: null, dryRun: false };
  for (const a of argv) {
    const [k, ...rest] = a.replace(/^--/, '').split('=');
    const v = rest.join('=');
    if (k === 'dry-run') args.dryRun = true;
    else if (k in args) args[k] = v;
  }
  return args;
}

function findTake(dir, track, id) {
  for (const ext of EXTENSIONS) {
    const file = join(dir, `${track}-${id}${ext}`);
    if (existsSync(file)) return file;
  }
  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = args.root || join(dirname(fileURLToPath(import.meta.url)), '..');
  if (!args.dir || !args.track || !args.voice) {
    console.error('Usage: node tools/import-narration.mjs --dir=<folder> --track=<quick|story|deep|everyday|all> --voice=<Gemini voice> [--provider=gemini|elevenlabs] [--model=<id>] [--profile=<id>] [--dry-run]');
    process.exit(1);
  }
  if (!DEFAULT_MODEL[args.provider]) {
    console.error(`Unknown provider "${args.provider}" (expected gemini or elevenlabs)`);
    process.exit(1);
  }
  if (args.profile && !VOICE_PROFILES[args.profile]) {
    console.error(`Unknown profile "${args.profile}" (expected one of ${Object.keys(VOICE_PROFILES).join(', ')})`);
    process.exit(1);
  }
  const clips = (await getPlanWithStatus(root)).clips.filter((c) => args.track === 'all' || c.track === args.track);
  if (!clips.length) {
    console.error(`No clips for track "${args.track}".`);
    process.exit(1);
  }

  const found = clips.map((clip) => ({ clip, file: findTake(args.dir, clip.track, clip.id) }));
  const missing = found.filter((f) => !f.file).map((f) => `${f.clip.track}-${f.clip.id}`);
  for (const { clip, file } of found.filter((f) => f.file)) {
    const profile = args.profile || clip.profile;
    const model = args.model || DEFAULT_MODEL[args.provider];
    const voice = voiceSignature({ provider: args.provider, model, voice: args.voice, profile });
    if (args.dryRun) {
      console.log(`[dry-run] ${file} -> ${clip.outFile} (${voice})`);
      continue;
    }
    const inputExt = extname(file).slice(1).toLowerCase();
    const { mp3Buffer, duration } = await wavToNormalizedMp3(readFileSync(file), { bitrate: VOICE_PROFILES[profile].bitrate, targetLufs: -16, inputExt });
    const outPath = join(root, clip.outFile);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, mp3Buffer);
    await syncClipToManifests({ rootDir: root, clipSpec: clip, duration, mp3Path: outPath, mp3Buffer, voice });
    console.log(`OK ${clip.track}/${clip.id} -> ${duration}s ${voice}`);
  }
  if (missing.length) {
    // A part-imported track mixes voices; check-facts fails it until the rest arrive.
    console.log(`Missing ${missing.length} take(s): ${missing.join(', ')}`);
    process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
