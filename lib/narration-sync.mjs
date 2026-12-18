import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildManifest, buildManifestIndex, TRACKS } from '../tools/build-narration-manifests.mjs';
import { VOICE_PROFILES } from './gemini-tts.mjs';

const PRESERVED_ACRONYMS = new Set([
  'A', 'I', 'AI', 'API', 'BPE', 'CSA', 'CPU', 'CUDA', 'EP', 'FP4', 'FP8',
  'GB', 'GB200', 'GPU', 'GPUS', 'GRPO', 'HBM', 'HCA', 'ID', 'IDS', 'JSON',
  'KL', 'KV', 'LLM', 'LM', 'MCP', 'MLA', 'MOE', 'MP3', 'MTP', 'NVLINK',
  'PD', 'QAT', 'RL', 'RMSNORM', 'ROPE', 'RP', 'RSP', 'SFT', 'SSE', 'TB',
  'TTS', 'V3', 'V4',
]);

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const round3 = (n) => Math.round(n * 1000) / 1000;

const SPLIT_SNAP_SECONDS = 1.2;
const CUE_MATCH_SECONDS = 0.02;
const PAUSE_NOISE = '-38dB';
const PAUSE_MIN_SECONDS = 0.12;

// Gemini 3.8 TTS reads <short pause> as a beat of silence. One between caption lines gives the
// delivery room to breathe and gives detectPauses a clean split point for each cue.
const LINE_PAUSE = '<short pause>';
const PAUSE_TAGS = /\s*<(?:short|long) pause>\s*/gi;

function cueTextsOf(clip) {
  return clip.cues.map((s) => String(typeof s === 'string' ? s : s.s).trim()).filter(Boolean);
}

// The text before shaping. A hand-shaped naturalSpoken wins; the plan's default (the cues joined)
// gets a pause between lines.
function deliveryBase(input, pauses) {
  const isClip = input && typeof input === 'object' && Array.isArray(input.cues);
  if (!isClip) {
    const clean = String(input || '').trim();
    return { isClip, clean, spoken: clean };
  }
  const cueTexts = cueTextsOf(input);
  const clean = cueTexts.join(' ');
  const custom = input.naturalSpoken && input.naturalSpoken.trim() !== clean ? input.naturalSpoken.trim() : null;
  return { isClip, clean, spoken: custom || (pauses ? cueTexts.join(` ${LINE_PAUSE} `) : clean) };
}

function withoutPauses(spoken) {
  return spoken.replace(PAUSE_TAGS, ' ').replace(/\s*\.\.\.\s*/g, ', ').replace(/\s*—\s*/g, ', ').replace(/,\s*,/g, ',');
}

// One light cough: before the first breath, else after the first sentence, else at the start.
function withLightCough(spoken) {
  if (/<cough>/i.test(spoken)) return spoken;
  if (/<breath>/i.test(spoken)) return spoken.replace(/<breath>/i, '<cough> <breath>');
  if (/([.!?])\s+/.test(spoken)) return spoken.replace(/([.!?])\s+/, '$1 <cough> ');
  return `<cough> ${spoken}`;
}

export function applyNaturalDelivery(input, options = {}) {
  const { pauses = true, emphasis = true, breaths = true, lightCough = false } = options;
  const base = deliveryBase(input, pauses);
  if (base.isClip && !pauses && !emphasis && !breaths && !lightCough) return base.clean;
  let spoken = base.spoken;
  if (!lightCough) spoken = spoken.replace(/\s*<cough>\s*/gi, ' ');
  if (!breaths) spoken = spoken.replace(/\s*<breath>\s*/gi, ' ');
  if (!pauses) spoken = withoutPauses(spoken);
  if (!emphasis) {
    spoken = spoken.replace(/\b([A-Z]{2,})\b/g, (word) => (PRESERVED_ACRONYMS.has(word) ? word : word.toLowerCase()));
  }
  if (lightCough) spoken = withLightCough(spoken);
  return spoken.replace(/\s{2,}/g, ' ').trim();
}

// Caption cues for text the studio edited: delivery tags are not captions, and a sentence is a cue.
export function cuesFromSpoken(spoken) {
  return String(spoken || '')
    .replace(/\s*<(?:breath|cough|short pause|long pause)>\s*/gi, ' ')
    .split(/(?<=[!?]|[^.]\.)\s+/)
    .map((s) => s.replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean);
}

// The clip a recording is synced against: the plan's own cues, or the edited speech when it differs, so the captions
// and the narration lock describe what the audio says rather than the script it replaced.
export function withEditedSpeech(clipSpec, spokenOverride) {
  if (typeof spokenOverride !== 'string' || !spokenOverride.trim()) return clipSpec;
  const cues = cuesFromSpoken(spokenOverride);
  const same = cues.length === clipSpec.cues.length && cues.every((s, i) => s === String(clipSpec.cues[i]).trim());
  return cues.length && !same ? { ...clipSpec, cues } : clipSpec;
}

export function buildTimedCues(cueTexts, totalDuration) {
  const clean = (cueTexts || []).map((s) => String(typeof s === 'string' ? s : s.s).trim()).filter(Boolean);
  if (!clean.length) return [];
  const dur = Math.max(0.25, Number(totalDuration) || 1);
  if (clean.length === 1) return [{ t: 0, s: clean[0] }];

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

export function remapRouteSplit(t, { oldCues = [], newCues = [], oldDur, newDur, pauses = [] }) {
  let est = t * (oldDur > 0 ? newDur / oldDur : 1);
  const k = oldCues.findIndex((c) => Math.abs(Number(c.t) - t) < CUE_MATCH_SECONDS);
  if (k > 0) {
    const sentence = oldCues[k].s;
    let j = newCues[k] && textOverlap(sentence, newCues[k].s) >= 0.5 ? k : -1;
    for (let i = 1; j < 0 && i < newCues.length; i++) {
      if (textOverlap(sentence, newCues[i].s) >= 0.5) j = i;
    }
    if (j > 0) est = Number(newCues[j].t);
  }
  const mids = pauses.filter((p) => p.a > 0.05 && p.b < newDur - 0.05).map((p) => (p.a + p.b) / 2);
  const nearest = mids.reduce((best, m) => (best === null || Math.abs(m - est) < Math.abs(best - est) ? m : best), null);
  return round3(nearest !== null && Math.abs(nearest - est) <= SPLIT_SNAP_SECONDS ? nearest : est);
}

function updateNarrationLock(rootDir, { track, id, spokenText, mp3Path, voice }) {
  const lockPath = join(rootDir, 'tools', 'narration-lock.json');
  if (!existsSync(lockPath)) return null;
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const spokenSha256 = sha256(spokenText);
  const audioSha256 = sha256(readFileSync(mp3Path));

  lock.clips = lock.clips || [];
  const at = lock.clips.findIndex((c) => c.track === track && c.id === id);
  // New audio from an unknown voice must not inherit the old clip's voice record.
  const entry = voice ? { track, id, spokenSha256, audioSha256, voice } : { track, id, spokenSha256, audioSha256 };
  if (at >= 0) lock.clips[at] = entry;
  else lock.clips.push(entry);

  if (lock.pendingRerecord && Array.isArray(lock.pendingRerecord[track])) {
    lock.pendingRerecord[track] = lock.pendingRerecord[track].filter((x) => x !== id);
  }
  if (lock.pendingAudioSha256) delete lock.pendingAudioSha256[`${track}/${id}`];

  writeFileSync(lockPath, JSON.stringify(lock, null, 1) + '\n', 'utf8');
  const pendingRemaining = Object.values(lock.pendingRerecord || {}).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  );
  return { spokenSha256, audioSha256, pendingRemaining };
}

export function syncClipToManifests({ rootDir, clipSpec, duration, mp3Path, voice }) {
  if (!TRACKS.includes(clipSpec.track)) {
    throw new Error(`Unknown track "${clipSpec.track}" (expected one of ${TRACKS.join(', ')})`);
  }
  const dur = round3(Number(duration));
  const timed = buildTimedCues(clipSpec.cues, dur);
  const scriptPath = join(rootDir, 'shared', 'narration', 'scripts', `${clipSpec.track}.json`);
  const script = JSON.parse(readFileSync(scriptPath, 'utf8'));
  const entry = (script.clips || []).find((c) => c.id === clipSpec.id);
  if (!entry) throw new Error(`Clip "${clipSpec.track}/${clipSpec.id}" not found in ${scriptPath}`);
  // A cue's `d` is a hand-written display caption for the same spoken line; keep it while the spoken text is unchanged.
  const display = new Map((entry.cues || []).filter((c) => c && c.d).map((c) => [String(c.s).trim(), c.d]));
  const cues = timed.map((c) => (display.has(c.s) ? { ...c, d: display.get(c.s) } : c));
  entry.dur = dur;
  entry.cues = cues;
  writeFileSync(scriptPath, JSON.stringify(script, null, 2) + '\n', 'utf8');

  buildManifest(clipSpec.track, rootDir);
  // The landing cards and continuation links read path durations from the index, so rebuild it too.
  buildManifestIndex(rootDir);
  const updatedFiles = [
    `shared/narration/scripts/${clipSpec.track}.json`,
    `shared/narration/manifests/${clipSpec.track}.js`,
    'shared/narration/manifests/index.js',
  ];

  const lockUpdate = updateNarrationLock(rootDir, {
    track: clipSpec.track,
    id: clipSpec.id,
    spokenText: cues.map((c) => c.s.trim()).join('\n'),
    mp3Path,
    voice,
  });
  if (lockUpdate) updatedFiles.push('tools/narration-lock.json');

  return { dur, cues, updatedFiles, lockUpdate };
}

export function getPlanWithStatus(rootDir) {
  const lockPath = join(rootDir, 'tools', 'narration-lock.json');
  const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : { pendingRerecord: {}, clips: [] };
  const pendingSet = new Set(
    Object.entries(lock.pendingRerecord || {}).flatMap(([track, ids]) => (ids || []).map((id) => `${track}/${id}`))
  );
  const lockedMap = new Map((lock.clips || []).map((c) => [`${c.track}/${c.id}`, c]));

  const profileFor = (track) => (track === 'deep' ? 'beamline' : track === 'everyday' ? 'everyday' : 'journey');
  const clips = [];
  const byTrack = {};

  for (const track of TRACKS) {
    const scriptPath = join(rootDir, 'shared', 'narration', 'scripts', `${track}.json`);
    if (!existsSync(scriptPath)) continue;
    const script = JSON.parse(readFileSync(scriptPath, 'utf8'));
    let syncedCount = 0;
    for (const c of script.clips || []) {
      const key = `${track}/${c.id}`;
      const cueStrings = (c.cues || []).map((x) => String(typeof x === 'string' ? x : x.s).trim());
      const outAbs = join(rootDir, c.src);
      const existsOnDisk = existsSync(outAbs);
      const locked = lockedMap.get(key);
      const synced = Boolean(locked && locked.spokenSha256 === sha256(cueStrings.join('\n')) && existsOnDisk);
      if (synced) syncedCount++;
      clips.push({
        track,
        id: c.id,
        title: c.title || c.id,
        stepId: c.stepId || (c.stop != null ? `Stop ${c.stop + 1}` : ''),
        token: script.token || 'sat',
        outFile: c.src,
        dur: c.dur,
        cues: cueStrings,
        oldText: cueStrings.join(' '),
        naturalSpoken: cueStrings.join(' '),
        reason: `${track.toUpperCase()} path · token “${script.token === 'paris' ? ' Paris' : ' sat'}”`,
        pendingInLock: pendingSet.has(key),
        existsOnDisk,
        syncedToV2: synced,
        voice: (locked && locked.voice) || null,
        profile: profileFor(track),
      });
    }
    byTrack[track] = { total: (script.clips || []).length, synced: syncedCount };
  }

  const voices = {
    journey: {
      name: VOICE_PROFILES.journey.label,
      model: VOICE_PROFILES.journey.model,
      voiceName: VOICE_PROFILES.journey.voiceName,
      bitrate: '96k',
      targetLufs: -16,
      style: VOICE_PROFILES.journey.style,
      originalLabel: 'Current Story / Quick Voice (Jade)',
      originalReference: 'shared/narration/audio/story/00-intro.mp3',
    },
    beamline: {
      name: VOICE_PROFILES.beamline.label,
      model: VOICE_PROFILES.beamline.model,
      voiceName: VOICE_PROFILES.beamline.voiceName,
      bitrate: '96k',
      targetLufs: -16,
      style: VOICE_PROFILES.beamline.style,
      originalLabel: 'Current Deep Voice (Sylvie)',
      originalReference: 'shared/narration/audio/deep/hero.mp3',
    },
    swiss: {
      name: VOICE_PROFILES.swiss.label,
      model: VOICE_PROFILES.swiss.model,
      voiceName: VOICE_PROFILES.swiss.voiceName,
      bitrate: '96k',
      targetLufs: -16,
      style: VOICE_PROFILES.swiss.style,
      originalLabel: 'British RP Sample',
      originalReference: '',
    },
    everyday: {
      name: VOICE_PROFILES.everyday.label,
      model: VOICE_PROFILES.everyday.model,
      voiceName: VOICE_PROFILES.everyday.voiceName,
      bitrate: '96k',
      targetLufs: -16,
      style: VOICE_PROFILES.everyday.style,
      originalLabel: 'Current Everyday Voice (Charon)',
      originalReference: 'shared/narration/audio/everyday/00-intro.mp3',
    },
  };

  return {
    version: 3,
    voices,
    summary: {
      totalClips: clips.length,
      pendingLockCount: pendingSet.size,
      syncedCount: clips.filter((c) => c.syncedToV2).length,
      byTrack,
    },
    clips,
  };
}
