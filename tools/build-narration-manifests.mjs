#!/usr/bin/env node
// Rebuilds shared/narration/manifests/ from shared/narration/scripts/.
//   node tools/build-narration-manifests.mjs [--track=<quick|story|deep|everyday>]
import { fileURLToPath } from 'node:url';
import { buildManifest, buildManifestIndex, TRACKS } from '../lib/narration-manifests.mjs';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = process.argv.find((a) => a.startsWith('--track='));
  const list = arg ? [arg.slice('--track='.length)] : TRACKS;
  for (const t of list) {
    const res = await buildManifest(t);
    console.log(`narration manifest: ${res.track} -> ${res.count} clips (${res.totalDuration}s)`);
  }
  await buildManifestIndex();
}
