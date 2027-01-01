// Compiles shared/narration/scripts/<track>.json -> shared/narration/manifests/<track>.js
// Classic UMD JS modules work identically over HTTP, offline file://, and node --test.
// The server's commit route and the narration tools both rebuild manifests, so the
// builder lives in lib/ and tools/build-narration-manifests.mjs is only its CLI.
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TRACKS = ['quick', 'story', 'deep', 'everyday'];
const round3 = (n) => Math.round(Number(n || 0) * 1000) / 1000;

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function buildManifest(track, rootDir = ROOT) {
  const scriptPath = join(rootDir, 'shared', 'narration', 'scripts', `${track}.json`);
  if (!(await fileExists(scriptPath))) throw new Error(`Missing script file: ${scriptPath}`);
  const script = JSON.parse(await readFile(scriptPath, 'utf8'));
  const totalDuration = round3((script.clips || []).reduce((sum, c) => sum + Number(c.dur || 0), 0));
  const out = {
    version: 3,
    track,
    token: script.token || 'sat',
    voice: script.voice || {},
    totalDuration,
    clips: script.clips || []
  };
  const outDir = join(rootDir, 'shared', 'narration', 'manifests');
  await mkdir(outDir, { recursive: true });
  const outPath = join(outDir, `${track}.js`);
  const src =
    `/* Auto-generated from shared/narration/scripts/${track}.json by tools/build-narration-manifests.mjs. */\n` +
    `(function (root) {\n` +
    `  'use strict';\n` +
    `  const manifest = ${JSON.stringify(out, null, 2)};\n` +
    `  if (typeof module !== 'undefined' && module.exports) module.exports = manifest;\n` +
    `  if (root) (root.OneTokenNarration = root.OneTokenNarration || {})[${JSON.stringify(track)}] = manifest;\n` +
    `})(typeof window === 'undefined' ? null : window);\n`;
  await writeFile(outPath, src, 'utf8');
  return { track, count: out.clips.length, totalDuration, outPath };
}

export async function buildManifestIndex(rootDir = ROOT) {
  const index = {};
  for (const track of TRACKS) {
    const scriptPath = join(rootDir, 'shared', 'narration', 'scripts', `${track}.json`);
    if (!(await fileExists(scriptPath))) continue;
    const script = JSON.parse(await readFile(scriptPath, 'utf8'));
    const clips = script.clips || [];
    index[track] = {
      count: clips.length,
      totalDuration: round3(clips.reduce((sum, c) => sum + Number(c.dur || 0), 0)),
      token: script.token || 'sat'
    };
  }
  const outDir = join(rootDir, 'shared', 'narration', 'manifests');
  await mkdir(outDir, { recursive: true });
  const outPath = join(outDir, 'index.js');
  const src =
    `/* Auto-generated from shared/narration/scripts/*.json by tools/build-narration-manifests.mjs. */\n` +
    `(function (root) {\n` +
    `  'use strict';\n` +
    `  const index = ${JSON.stringify(index, null, 2)};\n` +
    `  if (typeof module !== 'undefined' && module.exports) module.exports = index;\n` +
    `  if (root) root.OneTokenNarrationIndex = index;\n` +
    `})(typeof window === 'undefined' ? null : window);\n`;
  await writeFile(outPath, src, 'utf8');
  return { outPath, index };
}

export async function buildAllManifests(rootDir = ROOT) {
  const results = await Promise.all(TRACKS.map((t) => buildManifest(t, rootDir)));
  await buildManifestIndex(rootDir);
  return results;
}
