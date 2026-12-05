// Narration lines that state model facts, as templates over shared/model-spec.js. Rendering them with the
// current spec and comparing to the recorded text lists the clips that need re-recording after a spec change.
// Keys are `track/clipId`, as in narration-lock.json. Each template is a phrase the clip's spoken text must contain.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const modelSpec = createRequire(import.meta.url)('../shared/model-spec.js');
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

export const NARRATION_TEMPLATES = {
  'beamline/p2': ['A stack of {layers|words} layers starts with random weights'],
  'beamline/5a': ['a vector of {width|words} numbers'],
  'beamline/5e': ['sends Paris to {experts.active|words} of {experts.routed|words} experts'],
  'beamline/5f': ['The block repeats {layers|words} times'],
  'swiss/07-forward-pass': ['to {experts.active|words} of {experts.routed|words} experts', 'repeats {layers|words} times'],
  'journey/17-router': ['pick {experts.active|words} of {experts.routed|words} routed'],
  'journey/18-layers': ['The block repeats {layers|words} times'],
  'journey/13-embed': ['a vector of {width|words} numbers'],
};

// Recorded spoken text per clip: Beamline's ElevenLabs script, Swiss and Journey caption cues.
export function recordedText() {
  const out = new Map();
  const cues = (c) => c.cues.map((q) => q.s.trim()).join('\n');
  for (const c of json('end-to-end-beamline/narration-script.json').clips) out.set(`beamline/${c.id}`, c.text.trim());
  for (const c of json('end-to-end-swiss/assets/narration/manifest.json').clips) out.set(`swiss/${c.id}`, cues(c));
  const journey = json('shared/journey-narration/manifest.json');
  for (const c of [...journey.clips, ...(journey.extras || [])]) out.set(`journey/${c.id}`, cues(c));
  return out;
}

// Clips whose recorded text lacks a rendered template: [{ clip, expected }], expected = the phrase now needed.
export function staleClips(spec = modelSpec, recorded = recordedText(), templates = NARRATION_TEMPLATES) {
  const stale = [];
  for (const [clip, phrases] of Object.entries(templates)) {
    const text = recorded.get(clip);
    const missing = phrases.map((t) => spec.render(t, spec)).filter((p) => text === undefined || !text.includes(p));
    if (missing.length || text === undefined) stale.push({ clip, expected: missing });
  }
  return stale;
}
