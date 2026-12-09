#!/usr/bin/env node
// Builds shared/narration/tech-deep.js: the optional "Technical" reading of Deep's equation steps.
//
//   node tools/build-deep-tech.mjs           rewrite the file
//   node tools/build-deep-tech.mjs --check   fail if the file is stale (check-facts runs this)
//
// The display text of every cue is cut from the step's prose in shared/engine/deep-details.js, so it cannot drift from
// the drawer; this file only holds the spoken form (letters spelled, numbers in words, no symbols). Timing is the
// 150 words-per-minute estimate used until a take is recorded. Nothing here touches the narration scripts, the MP3s or
// tools/narration-lock.json: with no audio, the silent reader runs `dur`.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT_PATH = join(ROOT, 'shared', 'narration', 'tech-deep.js');
export const WORDS_PER_MINUTE = 150;
const require = createRequire(import.meta.url);

// step id -> cues, in order. `from` is the start of the cue in the prose; the cue runs to the next `from` (or the end).
export const SPOKEN = {
  '1.2': [
    { from: 'One common approach', s: 'One common approach uses MinHash signatures to find and remove near duplicate documents.' },
    { from: 'Deduplication reduces', s: 'Deduplication reduces repeated exposure, memorized output and wasted compute. It does not eliminate memorization.' },
    { from: 'Claude’s exact', s: "Claude's exact deduplication pipeline is not published." }
  ],
  '2.1': [
    { from: 'When training', s: 'When training a byte level B P E tokenizer, frequent adjacent byte sequences are merged to build a vocabulary.' },
    { from: 'Encoding new text', s: 'Encoding new text applies those learned merge rules.' },
    { from: 'Common words', s: "Common words can form one piece with a leading space. DeepSeek V four Pro's tokenizer makes the word Paris, with its leading space, one token, I D eleven thousand one hundred eleven." }
  ],
  '3.2': [
    { from: 'After “…', s: 'After the Eiffel Tower is in, the loss is the negative log of the probability given to Paris.' },
    { from: 'A multi-token-prediction', s: 'A multi token prediction head also predicts the token after that, which adds training signal at every position.' }
  ],
  '3.4': [
    { from: 'Training extends', s: 'Training extends context in stages, four K, then sixteen K, then sixty four K, then one M, with sparse attention from sixty four K.' },
    { from: 'In the representative config', s: 'In the representative config, rotary position frequencies are rescaled from the sixty five thousand five hundred thirty six window, Yarn, sixteen times, so attention can reach one million forty eight thousand five hundred seventy six positions.' }
  ],
  '4.2': [
    { from: 'For a prompt', s: 'For a prompt with a checkable answer, the policy samples a group of attempts. Verifiers grade them. The tests pass. The final answer matches.' },
    { from: 'Each score', s: "Each score is compared with the group's mean, so no separate value model is needed." },
    { from: 'Rewarding correct', s: 'Rewarding correct answers is also how a model learns to think before it answers.' }
  ],
  '5.3': [
    { from: 'Deployed models', s: 'Deployed models run with safety classifiers beside them.' },
    { from: 'On Fable', s: 'On Fable five point two, a classifier can end a reply with stop reason set to refusal, and a stop details category, such as cyber.' }
  ],
  '6.1': [
    { from: 'Your app', s: 'Your app sends one stateless H T T P S request carrying the model name, tool definitions, system prompt and messages.' }
  ],
  '7.1': [
    { from: 'The ID selects', s: 'The I D selects one row of the embedding table, a lookup, not a multiplication.' },
    { from: 'Out comes', s: 'Out comes a vector of seven thousand one hundred sixty eight numbers.' },
    { from: 'DeepSeek‑V4 copies', s: 'DeepSeek V four copies it into four parallel residual streams, four times seven thousand one hundred sixty eight, that run up the tower and merge before the output head.' }
  ],
  '7.2': [
    { from: 'RMSNorm rescales', s: 'R M S Norm rescales a copy of the vector, then causal attention uses only permitted current and earlier positions.' },
    { from: 'In DeepSeek‑V4', s: 'In DeepSeek V four, compressed sparse attention, C S A, selects compressed entries with a lightweight indexer, while heavily compressed attention, H C A, reads more heavily compressed summaries without that selection step.' },
    { from: 'Both also read', s: 'Both also read a recent token window. Rope rotates part of each query and key to encode position.' }
  ],
  '7.3': [
    { from: 'A router', s: 'A router scores three hundred eighty four expert networks and keeps the top six, and one shared expert always runs.' },
    { from: 'Their outputs', s: "Their outputs are weighted and summed. That's why only forty nine billion of the one point six trillion parameters touch this token." },
    { from: 'The first 3', s: 'The first three M O E layers pick their experts by a fixed hash of the token instead.' }
  ],
  '7.4': [
    { from: 'Each sub-block', s: "Each sub block's output is added back to the stream, and the layer repeats sixty one times with different weights each time, a stack, not a loop." },
    { from: 'The drawing keeps', s: 'The drawing keeps one stream for clarity. DeepSeek V four widens it into four parallel streams mixed by learned doubly stochastic matrices, manifold constrained hyper connections, asterisk.' }
  ],
  '7.5': [
    { from: 'Before the output head', s: 'Before the output head, the four hyper connection streams merge through a learned reduction back to one seven thousand one hundred sixty eight dimensional vector, asterisk.' },
    { from: 'A final RMSNorm', s: 'A final R M S Norm, preserving shape, and the L M head turn that vector into one hundred twenty nine thousand two hundred eighty logits, one per token, and softmax makes them probabilities.' },
    { from: 'In the representative design', s: 'In the representative design, a small multi token prediction head sharing the output head also drafts the token after next, which serving can use to speculate, asterisk.' }
  ],
  '9.2': [
    { from: 'Raw reasoning', s: 'Raw reasoning is never returned as readable text. Thinking blocks include an encrypted signature and, by default, an empty readable field, display omitted. Display summarized returns a summary.' },
    { from: 'Pass complete', s: 'Pass complete thinking blocks back unchanged during tool loops. Thinking is billed the same in either display mode.' }
  ],
  '10.4': [
    { from: 'The model writes', s: 'The model writes a tool call, get weather, with the city set to Paris.' },
    { from: 'In this illustrative', s: 'In this illustrative segmentation, the word after the J S O N quote has no leading space, so its I D differs from Paris with a leading space.' },
    { from: 'The prompt provides', s: 'The prompt provides the city name, while the model predicts the tool call text. Cached state is updated as generation continues. The compressed cache need not grow by one entry per token.' }
  ],
  '11.2': [
    { from: 'Text and tool input', s: 'Text and tool input arrive as content block delta events over S S E.' },
    { from: 'A single response', s: 'A single response can run to one hundred twenty eight K output tokens, as of the twenty third of November, twenty twenty six.' }
  ],
  '12.1': [
    { from: 'Claude doesn’t', s: "Claude doesn't execute get weather. Your app does." },
    { from: 'Keep the complete', s: 'Keep the complete assistant response unchanged, including thinking signatures, then append a tool result.' },
    { from: 'Treat that result', s: "Treat that result as untrusted input. Server tools such as web search and code execution run on Anthropic's side instead." }
  ]
};

const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const round1 = (n) => Math.round(n * 10) / 10;
const secondsFor = (words) => (words * 60) / WORDS_PER_MINUTE;

function loadSources() {
  const details = require(join(ROOT, 'shared', 'engine', 'deep-details.js'));
  const script = JSON.parse(readFileSync(join(ROOT, 'shared', 'narration', 'scripts', 'deep.json'), 'utf8'));
  return { steps: details.steps, clips: script.clips };
}

// One step: cut the prose at each cue's `from`, and check the pieces put back together are the prose.
export function stepCues(id, prose, spoken = SPOKEN[id]) {
  const at = spoken.map((c) => {
    const i = prose.indexOf(c.from);
    if (i < 0 || prose.indexOf(c.from, i + 1) >= 0) throw new Error(`step ${id}: "${c.from}" must appear once in the prose`);
    return i;
  });
  if (at[0] !== 0 || at.some((v, k) => k > 0 && v <= at[k - 1])) throw new Error(`step ${id}: cues must start at the prose and run in order`);
  const pieces = spoken.map((c, k) => ({ d: prose.slice(at[k], at[k + 1] ?? prose.length).trim(), s: c.s }));
  if (pieces.map((p) => p.d).join(' ') !== prose) throw new Error(`step ${id}: cue text does not rebuild the prose`);
  return pieces;
}

// Where each equation step is read: with the first stop that carries it, as the drawer does.
export function equationStops({ steps, clips }) {
  const seen = new Set();
  const byClip = new Map();
  for (const clip of clips) {
    if (clip.lead || /^p\d$/.test(clip.id) || clip.id === 'f1') continue;
    const fresh = (clip.stepIds || [clip.stepId]).filter((id) => !seen.has(id));
    fresh.forEach((id) => seen.add(id));
    const eq = fresh.filter((id) => steps[id] && steps[id].eq);
    if (eq.length) byClip.set(clip.id, eq);
  }
  return byClip;
}

export function build() {
  const src = loadSources();
  const clips = {};
  for (const [clipId, stepIds] of equationStops(src)) {
    let words = 0;
    const cues = [];
    for (const id of stepIds) {
      for (const piece of stepCues(id, src.steps[id].prose)) {
        cues.push({ t: round1(secondsFor(words)), s: piece.s, d: piece.d });
        words += wordCount(piece.s);
      }
    }
    clips[clipId] = { stepIds, dur: round1(secondsFor(words)), cues };
  }
  const total = round1(Object.values(clips).reduce((a, c) => a + c.dur, 0));
  return { version: 1, wordsPerMinute: WORDS_PER_MINUTE, total, clips };
}

export function render(data) {
  return `/* Generated by tools/build-deep-tech.mjs from shared/engine/deep-details.js; do not edit by hand.
   Spoken form of Deep's equation steps for the optional Technical reading. No audio yet: the silent reader runs \`dur\`. */
(function (root) {
  'use strict';
  const data = ${JSON.stringify(data, null, 2)};
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  if (root) root.DeepTech = data;
})(typeof window === 'undefined' ? null : window);
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const text = render(build());
  if (process.argv.includes('--check')) {
    let have = '';
    try { have = readFileSync(OUT_PATH, 'utf8'); } catch { /* missing counts as stale */ }
    if (have !== text) { console.error('shared/narration/tech-deep.js is stale: run node tools/build-deep-tech.mjs'); process.exit(1); }
    console.log('tech-deep.js is current');
  } else {
    writeFileSync(OUT_PATH, text);
    console.log(`wrote ${OUT_PATH}`);
  }
}
