#!/usr/bin/env node
// Narration parity lock. Every recorded clip across quick, story, deep, and everyday
// has its spoken cue text pinned to its MP3 bytes, so any script edit without a matching
// re-record fails `check-facts` instead of silently drifting from the audio.
//
//   node tools/narration-lock.mjs           list clips whose text or audio differ from the lock
//   node tools/narration-lock.mjs --write   re-pin after re-recording (refuses text-only changes)
//   node tools/narration-lock.mjs --write --captions-only
//                                            re-pin caption fixes that already match the audio
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LOCK_PATH = join(ROOT, 'tools', 'narration-lock.json');
export const TRACKS = ['quick', 'story', 'deep', 'everyday'];
const sha = (data) => createHash('sha256').update(data).digest('hex');
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const cueText = (cues) => (cues || []).map((c) => String(c.s || '').trim()).join('\n');

export function snapshot() {
  const clips = [];
  for (const track of TRACKS) {
    const script = json(`shared/narration/scripts/${track}.json`);
    for (const c of script.clips || []) {
      const file = join(ROOT, c.src);
      clips.push({
        track,
        id: c.id,
        spokenSha256: sha(cueText(c.cues)),
        audioSha256: existsSync(file) ? sha(readFileSync(file)) : 'missing',
      });
    }
  }
  return clips;
}

export const readLock = () => JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
const key = (c) => `${c.track}/${c.id}`;

export function drift(lock = readLock(), current = snapshot()) {
  const pinned = new Map((lock.clips || []).map((c) => [key(c), c]));
  const now = new Map(current.map((c) => [key(c), c]));
  const out = [];
  for (const [k, c] of now) {
    const p = pinned.get(k);
    if (!p) out.push(`${k}: new clip, not in the lock`);
    else if (c.audioSha256 === 'missing') out.push(`${k}: MP3 missing`);
    else if (p.spokenSha256 !== c.spokenSha256 && p.audioSha256 === c.audioSha256) out.push(`${k}: spoken text changed but the audio was not re-recorded`);
    else if (p.spokenSha256 === c.spokenSha256 && p.audioSha256 !== c.audioSha256) out.push(`${k}: audio changed; re-pin it with --write`);
    else if (p.spokenSha256 !== c.spokenSha256) out.push(`${k}: re-recorded; re-pin it with --write`);
  }
  for (const k of pinned.keys()) if (!now.has(k)) out.push(`${k}: in the lock but no longer narrated`);
  return out;
}

// Each track speaks with one voice. A clip recorded before voice records began has none; a track
// may be all unrecorded (legacy) or all one signature, never a mix (`voice` comes from voiceSignature).
export function mixedVoices(lock = readLock()) {
  const byTrack = new Map();
  for (const c of lock.clips || []) {
    const voices = byTrack.get(c.track) || new Map();
    const v = c.voice || 'no voice record';
    voices.set(v, (voices.get(v) || 0) + 1);
    byTrack.set(c.track, voices);
  }
  return [...byTrack].filter(([, voices]) => voices.size > 1)
    .map(([track, voices]) => `${track}: ${[...voices].map(([v, n]) => `${n}× ${v}`).join(', ')}; re-record the whole track with one profile`);
}

export function pendingStale(lock = readLock(), current = snapshot()) {
  const now = new Map(current.map((c) => [key(c), c.audioSha256]));
  const listed = lock.pendingAudioSha256 || {};
  return Object.entries(lock.pendingRerecord || {}).flatMap(([track, ids]) => (ids || []).map((id) => `${track}/${id}`))
    .filter((k) => !(k in listed) || (now.has(k) && now.get(k) !== listed[k]))
    .map((k) => (k in listed ? `${k}: audio re-recorded but still listed in pendingRerecord` : `${k}: pending without a recorded audio hash (run --write)`));
}

function write(captionsOnly) {
  const lock = existsSync(LOCK_PATH) ? readLock() : { clips: [], pendingRerecord: {} };
  const textOnly = drift(lock).filter((line) => line.includes('not re-recorded'));
  if (textOnly.length && !captionsOnly) {
    console.error('Refusing to re-pin text that the audio does not say. Re-record these clips, or pass --captions-only:');
    for (const line of textOnly) console.error('  ' + line);
    process.exit(1);
  }
  const pinned = new Map((lock.clips || []).map((c) => [key(c), c]));
  // A voice record stays only while the audio it describes is unchanged.
  const current = snapshot().map((c) => {
    const p = pinned.get(key(c));
    return p && p.voice && p.audioSha256 === c.audioSha256 ? { ...c, voice: p.voice } : c;
  });
  const next = {
    version: 3,
    clips: current,
    pendingRerecord: Object.fromEntries(TRACKS.map((t) => [t, (lock.pendingRerecord && lock.pendingRerecord[t]) || []])),
    pendingAudioSha256: {},
  };
  const old = new Map((lock.clips || []).map((c) => [key(c), c.audioSha256]));
  for (const [track, ids] of Object.entries(next.pendingRerecord)) {
    for (const id of ids) {
      const k = `${track}/${id}`;
      next.pendingAudioSha256[k] = (lock.pendingAudioSha256 || {})[k] || old.get(k) || current.find((c) => key(c) === k)?.audioSha256;
    }
  }
  writeFileSync(LOCK_PATH, JSON.stringify(next, null, 1) + '\n');
  console.log(`narration-lock: pinned ${next.clips.length} clips`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--write')) write(process.argv.includes('--captions-only'));
  else {
    const lines = drift();
    for (const line of lines) console.log(line);
    console.log(lines.length ? `narration-lock: ${lines.length} clip(s) differ from the lock` : 'narration-lock: every clip matches its recording');
    process.exit(lines.length ? 1 : 0);
  }
}
