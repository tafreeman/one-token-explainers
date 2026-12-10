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
  'deep/p2': ['A stack of {layers|words} layers starts with random weights'],
  'deep/5a': ['a vector of {width|words} numbers'],
  'deep/5e': ['sends Paris to {experts.active|words} of {experts.routed|words} experts'],
  'deep/5f': ['The block repeats {layers|words} times'],
  'story/13-embed': ['a vector of {width|words} numbers'],
  'story/17-router': ['pick {experts.active|words} of {experts.routed|words} routed'],
  'story/18-layers': ['The block repeats {layers|words} times'],
  'quick/key-13-embed': ['a vector of {width|words} numbers'],
  'quick/key-17-router': ['pick {experts.active|words} of {experts.routed|words} routed'],
  'quick/key-18-layers': ['The block repeats {layers|words} times'],
};

// Recorded spoken text per clip, from each path's narration script (shared/narration/scripts/<track>.json).
export function recordedText() {
  const out = new Map();
  for (const track of ['quick', 'story', 'deep', 'everyday']) {
    for (const c of json(`shared/narration/scripts/${track}.json`).clips) {
      out.set(`${track}/${c.id}`, (c.cues || []).map((q) => q.s.trim()).join('\n') || String(c.text || '').trim());
    }
  }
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
