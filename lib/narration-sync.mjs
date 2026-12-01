import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PRESERVED_ACRONYMS = new Set([
  'A', 'I', 'AI', 'API', 'BPE', 'CSA', 'CPU', 'CUDA', 'EP', 'FP4', 'FP8',
  'GB', 'GB200', 'GPU', 'GPUS', 'GRPO', 'HBM', 'HCA', 'ID', 'IDS', 'JSON',
  'KL', 'KV', 'LLM', 'LM', 'MCP', 'MLA', 'MOE', 'MP3', 'MTP', 'NVLINK',
  'PD', 'QAT', 'RL', 'RMSNORM', 'ROPE', 'RP', 'RSP', 'SFT', 'SSE', 'TB',
  'TTS', 'V3', 'V4',
]);

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const round3 = (n) => Math.round(n * 1000) / 1000;

// A Reader route split may move this far (seconds) to land in a real pause in the recording.
const SPLIT_SNAP_SECONDS = 1.2;
// A split this close to a cue start (seconds) is treated as sitting on that sentence.
const CUE_MATCH_SECONDS = 0.02;
// silencedetect settings that find sentence and clause pauses in the narration MP3s.
const PAUSE_NOISE = '-38dB';
const PAUSE_MIN_SECONDS = 0.12;

/**
 * Shape spoken text for Gemini 3.8 Flash TTS with user-selected naturalness features
 * (pauses, vocal emphasis, soft breaths, optional subtle throat-clear/cough).
 * Written captions always remain clean verbatim `clipSpec.cues`.
 */
export function applyNaturalDelivery(input, options = {}) {
  const {
    pauses = true,
    emphasis = true,
    breaths = true,
    lightCough = false,
  } = options;

  const isClip = input && typeof input === 'object' && Array.isArray(input.cues);
  const cleanJoined = isClip ? input.cues.map((s) => s.trim()).join(' ') : String(input || '').trim();
  let spoken = isClip && input.naturalSpoken ? input.naturalSpoken.trim() : cleanJoined;

  // A clip with every effect off reads its clean captions. A string (the studio's edited script,
  // usually seeded from naturalSpoken) has no clean copy, so the switches below strip it instead.
  if (isClip && !pauses && !emphasis && !breaths && !lightCough) {
    return cleanJoined;
  }

  if (!lightCough) {
    spoken = spoken.replace(/\s*<cough>\s*/gi, ' ');
  }

  if (!breaths) {
    spoken = spoken.replace(/\s*<breath>\s*/gi, ' ');
  }

  if (!pauses) {
    spoken = spoken
      .replace(/\s*\.\.\.\s*/g, ', ')
      .replace(/\s*—\s*/g, ', ')
      .replace(/,\s*,/g, ',');
  }

  if (!emphasis) {
    spoken = spoken.replace(/\b([A-Z]{2,})\b/g, (word) =>
      PRESERVED_ACRONYMS.has(word) ? word : word.toLowerCase()
    );
  }

  if (lightCough && !/<cough>/i.test(spoken)) {
    // Insert one subtle, natural throat-clear after the first sentence boundary (or opening clause).
    if (/<breath>/i.test(spoken)) {
      spoken = spoken.replace(/<breath>/i, '<cough> <breath>');
    } else if (/([.!?])\s+/.test(spoken)) {
      spoken = spoken.replace(/([.!?])\s+/, '$1 <cough> ');
    } else {
      spoken = `<cough> ${spoken}`;
    }
  }

  return spoken.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Build evenly word-weighted caption timestamps that start at 0 and stay strictly
 * ascending and below totalDuration.
 */
export function buildTimedCues(cueTexts, totalDuration) {
  const clean = (cueTexts || []).map((s) => String(s).trim()).filter(Boolean);
  if (!clean.length) return [];
  const dur = Math.max(0.25, Number(totalDuration) || 1);
  if (clean.length === 1) {
    return [{ t: 0, s: clean[0] }];
  }

  const weights = clean.map((line) => {
    const words = line.split(/\s+/).filter(Boolean).length;
    const punctBonus = (line.match(/[,;:—–]/g) || []).length * 0.45 + 0.8;
    return Math.max(1.5, words + punctBonus);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let acc = 0;
  let prevT = -0.05;
  const maxT = Math.max(0.05, round3(dur - 0.15));

  return clean.map((s, idx) => {
    if (idx === 0) {
      acc += weights[0];
      prevT = 0;
      return { t: 0, s };
    }
    let t = round3((acc / totalWeight) * dur);
    if (t <= prevT) t = round3(prevT + 0.05);
    if (t > maxT) t = maxT;
    prevT = t;
    acc += weights[idx];
    return { t, s };
  });
}

function replaceInlineScriptJson(htmlPath, scriptId, data) {
  const html = readFileSync(htmlPath, 'utf8');
  const pattern = new RegExp(
    `(<script type="application/json" id="${scriptId}">)([\\s\\S]*?)(<\\/script>)`
  );
  if (!pattern.test(html)) {
    throw new Error(`Could not find <script type="application/json" id="${scriptId}"> in ${htmlPath}`);
  }
  const serialized = JSON.stringify(data);
  const updated = html.replace(pattern, (_, open, _body, close) => `${open}${serialized}${close}`);
  writeFileSync(htmlPath, updated, 'utf8');
}

/** Pauses in a recording as [{ a, b }] second ranges, or [] when ffmpeg can't read it. */
export function detectPauses(mp3Path) {
  const res = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', mp3Path, '-af', `silencedetect=noise=${PAUSE_NOISE}:d=${PAUSE_MIN_SECONDS}`, '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  if (res.status !== 0 || typeof res.stderr !== 'string') return [];
  const starts = [...res.stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, Number(m[1])));
  const ends = [...res.stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  return starts.map((a, i) => ({ a, b: ends[i] ?? a }));
}

const wordsOf = (s) => new Set(String(s).toLowerCase().match(/[a-z0-9]+/g) || []);
function textOverlap(a, b) {
  const A = wordsOf(a);
  const B = wordsOf(b);
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / Math.max(1, Math.min(A.size, B.size));
}

/**
 * Where a Reader route split lands after its clip is re-recorded. A split that sat on a
 * sentence start follows that sentence to its new cue (scaling would leave it mid-sentence
 * once the wording changes); any other split scales with the clip. Either way it then moves
 * into the nearest real pause, because cue times are word-count estimates.
 */
export function remapRouteSplit(t, { oldCues = [], newCues = [], oldDur, newDur, pauses = [] }) {
  let est = t * (oldDur > 0 ? newDur / oldDur : 1);
  const k = oldCues.findIndex((c) => Math.abs(Number(c.t) - t) < CUE_MATCH_SECONDS);
  if (k > 0) {
    // Same position and wording first; if sentences were added or dropped, the closest wording.
    const sentence = oldCues[k].s;
    let j = newCues[k] && textOverlap(sentence, newCues[k].s) >= 0.5 ? k : -1;
    for (let i = 1; j < 0 && i < newCues.length; i++) {
      if (textOverlap(sentence, newCues[i].s) >= 0.5) j = i;
    }
    if (j > 0) est = Number(newCues[j].t);
  }
  const mids = pauses
    .filter((p) => p.a > 0.05 && p.b < newDur - 0.05)
    .map((p) => (p.a + p.b) / 2);
  const nearest = mids.reduce((best, m) => (best === null || Math.abs(m - est) < Math.abs(best - est) ? m : best), null);
  return round3(nearest !== null && Math.abs(nearest - est) <= SPLIT_SNAP_SECONDS ? nearest : est);
}

function updateReaderNarrationJs(rootDir, trackKey, clipId, newDur, newCues, pauses = []) {
  const filePath = join(rootDir, 'one-token', 'narration-data.js');
  if (!existsSync(filePath)) return false;
  let src = readFileSync(filePath, 'utf8');

  // 1. Replace the matching clip line inside tracks.full or tracks.quick
  const lineRe = new RegExp(`^([ \\t]*)\\{"id":\\s*"${escapeRegExp(clipId)}",.*\\},?$`, 'm');
  const match = src.match(lineRe);
  if (!match) return false;

  const indent = match[1];
  const hadComma = match[0].trimEnd().endsWith(',');
  const rawObj = match[0].trim().replace(/,$/, '');
  const parsed = JSON.parse(rawObj);
  const oldDur = Number(parsed.dur) || newDur;
  const oldCues = Array.isArray(parsed.cues) ? parsed.cues : [];

  parsed.dur = round3(newDur);
  parsed.cues = newCues;
  const replacementLine = `${indent}${JSON.stringify(parsed)}${hadComma ? ',' : ''}`;
  src = src.replace(lineRe, replacementLine);

  // 2. Move route splits for this clip with their sentences; a clip's last segment ends at newDur.
  // One segment's end and the next one's start share a value, so they stay contiguous.
  const remap = (t) => remapRouteSplit(t, { oldCues, newCues, oldDur, newDur, pauses });
  const segRe = new RegExp(
    `(\\['${escapeRegExp(clipId)}',\\s*'[^']+',\\s*)([0-9.]+)(,\\s*)([0-9.]+)`,
    'g'
  );
  src = src.replace(segRe, (_full, prefix, startStr, mid, endStr) => {
    const startNum = Number(startStr);
    const endNum = Number(endStr);
    const nextStart = startNum === 0 ? 0 : remap(startNum);
    const isEnd = Math.abs(endNum - oldDur) < 0.02;
    const nextEnd = isEnd ? round3(newDur) : remap(endNum);
    return `${prefix}${nextStart}${mid}${nextEnd}`;
  });

  writeFileSync(filePath, src, 'utf8');
  return true;
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function updateNarrationLock(rootDir, { track, id, spokenText, mp3Path }) {
  const lockPath = join(rootDir, 'tools', 'narration-lock.json');
  if (!existsSync(lockPath)) return null;
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const spokenSha256 = sha256(spokenText);
  const audioSha256 = sha256(readFileSync(mp3Path));

  const existing = (lock.clips || []).find((c) => c.track === track && c.id === id);
  if (existing) {
    existing.spokenSha256 = spokenSha256;
    existing.audioSha256 = audioSha256;
  } else {
    lock.clips = lock.clips || [];
    lock.clips.push({ track, id, spokenSha256, audioSha256 });
  }

  if (lock.pendingRerecord && Array.isArray(lock.pendingRerecord[track])) {
    lock.pendingRerecord[track] = lock.pendingRerecord[track].filter((x) => x !== id);
  }
  if (lock.pendingAudioSha256) {
    delete lock.pendingAudioSha256[`${track}/${id}`];
  }

  writeFileSync(lockPath, JSON.stringify(lock, null, 1) + '\n', 'utf8');
  const pendingRemaining = Object.values(lock.pendingRerecord || {}).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  );
  return { spokenSha256, audioSha256, pendingRemaining };
}

/**
 * Atomically synchronize a newly recorded MP3 clip's duration, verbatim cues,
 * inline manifest mirrors, and narration-lock SHA-256 entry.
 */
export function syncClipToManifests({ rootDir, clipSpec, duration, mp3Path }) {
  const dur = round3(Number(duration));
  const cues = buildTimedCues(clipSpec.cues, dur);
  const updatedFiles = [];
  let lockUpdate = null;

  if (clipSpec.track === 'beamline') {
    const scriptPath = join(rootDir, 'end-to-end-beamline', 'narration-script.json');
    const scriptData = JSON.parse(readFileSync(scriptPath, 'utf8'));
    const entry = scriptData.clips.find((c) => c.id === clipSpec.id);
    if (!entry) throw new Error(`Beamline clip "${clipSpec.id}" not found in narration-script.json`);
    entry.text = clipSpec.cues.map((s) => s.trim()).join(' ');
    writeFileSync(scriptPath, JSON.stringify(scriptData, null, 2) + '\n', 'utf8');
    updatedFiles.push('end-to-end-beamline/narration-script.json');

    const htmlPath = join(rootDir, 'end-to-end-beamline', 'index.html');
    const html = readFileSync(htmlPath, 'utf8');
    const inlineMatch = html.match(/<script type="application\/json" id="narration-data">([\s\S]*?)<\/script>/);
    if (inlineMatch) {
      const inlineData = JSON.parse(inlineMatch[1]);
      const inlineClip = inlineData.clips.find((c) => c.id === clipSpec.id);
      if (inlineClip) {
        inlineClip.dur = dur;
        inlineClip.cues = cues;
        replaceInlineScriptJson(htmlPath, 'narration-data', inlineData);
        updatedFiles.push('end-to-end-beamline/index.html');
      }
    }

    updateReaderNarrationJs(rootDir, 'full', clipSpec.id, dur, cues, detectPauses(mp3Path));
    updatedFiles.push('one-token/narration-data.js');

    lockUpdate = updateNarrationLock(rootDir, {
      track: 'beamline',
      id: clipSpec.id,
      spokenText: entry.text.trim(),
      mp3Path,
    });
    if (lockUpdate) updatedFiles.push('tools/narration-lock.json');
  } else if (clipSpec.track === 'swiss') {
    const manifestPath = join(rootDir, 'end-to-end-swiss', 'assets', 'narration', 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const entry = manifest.clips.find((c) => c.id === clipSpec.id);
    if (!entry) throw new Error(`Swiss clip "${clipSpec.id}" not found in manifest.json`);
    entry.dur = dur;
    entry.cues = cues;
    manifest.totalDuration = round3(manifest.clips.reduce((sum, c) => sum + Number(c.dur || 0), 0));
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    updatedFiles.push('end-to-end-swiss/assets/narration/manifest.json');

    const swissHtmlPath = join(rootDir, 'end-to-end-swiss', 'index.html');
    if (existsSync(swissHtmlPath)) {
      replaceInlineScriptJson(swissHtmlPath, 'narration-manifest', manifest);
      updatedFiles.push('end-to-end-swiss/index.html');
    }

    updateReaderNarrationJs(rootDir, 'quick', clipSpec.id, dur, cues, detectPauses(mp3Path));
    updatedFiles.push('one-token/narration-data.js');

    lockUpdate = updateNarrationLock(rootDir, {
      track: 'swiss',
      id: clipSpec.id,
      spokenText: cues.map((c) => c.s.trim()).join('\n'),
      mp3Path,
    });
    if (lockUpdate) updatedFiles.push('tools/narration-lock.json');
  } else if (clipSpec.track === 'journey') {
    const manifestPath = join(rootDir, 'shared', 'journey-narration', 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const all = [...(manifest.clips || []), ...(manifest.extras || [])];
    const entry = all.find((c) => c.id === clipSpec.id);
    if (!entry) throw new Error(`Journey clip "${clipSpec.id}" not found in manifest.json`);
    entry.dur = dur;
    entry.cues = cues;
    manifest.totalDuration = round3(manifest.clips.reduce((sum, c) => sum + Number(c.dur || 0), 0));
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    updatedFiles.push('shared/journey-narration/manifest.json');

    for (const rel of ['index.html', 'journey-tour/index.html']) {
      const target = join(rootDir, rel);
      if (existsSync(target)) {
        replaceInlineScriptJson(target, 'narration-manifest', manifest);
        updatedFiles.push(rel);
      }
    }

    lockUpdate = updateNarrationLock(rootDir, {
      track: 'journey',
      id: clipSpec.id,
      spokenText: cues.map((c) => c.s.trim()).join('\n'),
      mp3Path,
    });
    if (lockUpdate) updatedFiles.push('tools/narration-lock.json');
  } else if (clipSpec.track === 'reader') {
    const manifestPath = join(rootDir, 'one-token', 'assets', 'narration', 'manifest.json');
    mkdirSync(dirname(manifestPath), { recursive: true });
    const manifest = existsSync(manifestPath)
      ? JSON.parse(readFileSync(manifestPath, 'utf8'))
      : { version: 1, voice: 'beamline', model: 'gemini-3.8-flash-tts', clips: [] };
    const src = `assets/narration/${clipSpec.id}.mp3`;
    const nextEntry = { id: clipSpec.id, stepId: clipSpec.stepId, src, dur, cues };
    const idx = manifest.clips.findIndex((c) => c.id === clipSpec.id);
    if (idx >= 0) manifest.clips[idx] = nextEntry;
    else manifest.clips.push(nextEntry);
    manifest.totalDuration = round3(manifest.clips.reduce((sum, c) => sum + Number(c.dur || 0), 0));
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    updatedFiles.push('one-token/assets/narration/manifest.json');

    // The Reader plays supplements from narration-data.js, so keep its mirror and route in step.
    if (updateReaderNarrationJs(rootDir, 'supplements', clipSpec.id, dur, cues, detectPauses(mp3Path))) {
      updatedFiles.push('one-token/narration-data.js');
    }
  } else if (clipSpec.track === 'everyday') {
    const manifestPath = join(rootDir, 'everyday', 'assets', 'narration', 'manifest.json');
    mkdirSync(dirname(manifestPath), { recursive: true });
    const manifest = existsSync(manifestPath)
      ? JSON.parse(readFileSync(manifestPath, 'utf8'))
      : { version: 1, voice: 'everyday', model: 'gemini-3.8-flash-tts', clips: [] };
    const stopIndex = Number(clipSpec.stepId ?? clipSpec.id.split('-')[0] ?? 0);
    const src = `assets/narration/${clipSpec.id}.mp3`;
    const nextEntry = { id: clipSpec.id, stop: stopIndex, src, dur, cues };
    const idx = manifest.clips.findIndex((c) => c.id === clipSpec.id);
    if (idx >= 0) manifest.clips[idx] = nextEntry;
    else manifest.clips.push(nextEntry);
    manifest.clips.sort((a, b) => a.stop - b.stop);
    manifest.totalDuration = round3(manifest.clips.reduce((sum, c) => sum + Number(c.dur || 0), 0));
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    updatedFiles.push('everyday/assets/narration/manifest.json');

    const catalogPath = join(rootDir, 'everyday', 'assets', 'narration', 'catalog.js');
    const catalogSrc =
      '/* Recorded narration catalog for the Everyday explainer. */\n' +
      `window.EverydayNarration = ${JSON.stringify(manifest, null, 2)};\n`;
    writeFileSync(catalogPath, catalogSrc, 'utf8');
    updatedFiles.push('everyday/assets/narration/catalog.js');
  } else {
    throw new Error(`Unknown track "${clipSpec.track}"`);
  }

  return { dur, cues, updatedFiles, lockUpdate };
}

/**
 * Load tools/narration-v2-plan.json enriched with live lock & file-on-disk status.
 */
export function getPlanWithStatus(rootDir) {
  const planPath = join(rootDir, 'tools', 'narration-v2-plan.json');
  const plan = JSON.parse(readFileSync(planPath, 'utf8'));
  const lockPath = join(rootDir, 'tools', 'narration-lock.json');
  const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : { pendingRerecord: {}, clips: [] };

  const pendingSet = new Set(
    Object.entries(lock.pendingRerecord || {}).flatMap(([track, ids]) =>
      (ids || []).map((id) => `${track}/${id}`)
    )
  );
  const lockedMap = new Map((lock.clips || []).map((c) => [`${c.track}/${c.id}`, c]));

  const clips = plan.clips.map((clip) => {
    const key = `${clip.track}/${clip.id}`;
    const outAbs = join(rootDir, clip.outFile);
    const existsOnDisk = existsSync(outAbs);
    const expectedSpoken = clip.track === 'beamline'
      ? clip.cues.map((s) => s.trim()).join(' ')
      : clip.cues.map((s) => s.trim()).join('\n');
    const locked = lockedMap.get(key);
    const syncedToV2 = locked
      ? locked.spokenSha256 === sha256(expectedSpoken)
      : existsOnDisk && (clip.track === 'reader' || clip.track === 'everyday');

    return {
      ...clip,
      pendingInLock: pendingSet.has(key),
      existsOnDisk,
      syncedToV2,
      profile: clip.track === 'reader' ? 'beamline' : clip.track,
    };
  });

  return {
    ...plan,
    summary: {
      totalClips: clips.length,
      pendingLockCount: pendingSet.size,
      syncedCount: clips.filter((c) => c.syncedToV2).length,
      byTrack: ['beamline', 'swiss', 'journey', 'reader', 'everyday'].reduce((acc, t) => {
        const list = clips.filter((c) => c.track === t);
        acc[t] = { total: list.length, synced: list.filter((c) => c.syncedToV2).length };
        return acc;
      }, {}),
    },
    clips,
  };
}
