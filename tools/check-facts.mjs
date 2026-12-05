#!/usr/bin/env node
// Fact and syntax gate for the explainers. Zero dependencies: `node tools/check-facts.mjs`.
// Exits 1 and lists every failure. Each check names the Phase 1 task it guards.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drift, readLock, pendingStale } from './narration-lock.mjs';
import { modelSpec, staleClips } from './narration-templates.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const failures = [];
let passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else failures.push(detail ? `${name}: ${detail}` : name);
};

const PAGES = {
  reader: 'one-token/index.html',
  core: 'shared/obs-core.html',
  story: 'index.html',
  tour: 'journey-tour/index.html',
  swiss: 'end-to-end-swiss/index.html',
  beamline: 'end-to-end-beamline/index.html',
};
const src = Object.fromEntries(Object.entries(PAGES).map(([k, p]) => [k, read(p)]));

// Task 1: MoE geometry is DeepSeek-V4-Pro top-6 of 384, not V3 top-8.
const moeN = Number((src.core.match(/const MOE_N = (\d+);/) || [])[1]);
const litRaw = (src.core.match(/const MOE_BASE_LIT = \[([^\]]*)\];/) || [])[1];
const lit = litRaw ? litRaw.split(',').map((n) => Number(n.trim())) : [];
check('MOE_N matches the model spec', moeN === modelSpec.get('experts.routed'), `found ${moeN}`);
check('MOE_BASE_LIT length matches the spec active experts', lit.length === modelSpec.get('experts.active'), `found ${lit.length}`);
check('MOE_BASE_LIT slots are distinct and < MOE_N', new Set(lit).size === lit.length && lit.every((n) => n >= 0 && n < moeN));

// Tasks 1-2 / gate 03: no stale V3 or MLA-vs-GQA terminology in reader, obs-core, Story, Tour or shared/README.md.
const STALE = /\btop-?8\b|top-eight|eight routed|\b8 routed|MLA\s*(?:vs\.?|\/)\s*GQA|GQA\s*(?:vs\.?|\/)\s*MLA|GqaMla|mlaModeActive|gqaBtn/i;
for (const p of [PAGES.reader, PAGES.core, PAGES.story, PAGES.tour, 'shared/README.md']) {
  const m = read(p).match(STALE);
  check(`no stale terms in ${p}`, !m, m && `"${m[0]}"`);
}
check('CSA/HCA toggle id present', src.core.includes('id="btnCsaHcaToggle"'));
check('embed API keeps setAttentionMode', /setAttentionMode\(m\)\{[^}]*hcaModeActive=\(m!=='csa'\)/.test(src.core));

// Task 3 / gate 04: GB200 prefill FLOPS and decode bandwidth share per-GPU granularity.
for (const k of ['core', 'story', 'tour']) {
  const facts = src[k].match(/GB200 (?:dense FP4|HBM3e)[^"<]*(?:<span[^>]*>[^<]*<\/span>[^"<]*)*/g) || [];
  check(`GB200 facts found in ${PAGES[k]}`, facts.length >= 2, `found ${facts.length}`);
  for (const f of facts) {
    const plain = f.replace(/<[^>]+>/g, '');
    check(`per-GPU scope in ${PAGES[k]}`, /per GPU/.test(plain), plain.slice(0, 90));
  }
}

// Task 4: Reader & Swiss keep one drawn stream but say V4 uses four and merges 4x7168 -> 7168; Beamline draws four strands.
check('Reader notes the 4-stream mHC and 4-to-1 output merge',
  /drawing keeps one stream for clarity; DeepSeek‑V4 widens it into four parallel streams/.test(src.reader) &&
  /merge_4_to_1\(streams\)/.test(src.reader));
check('Swiss notes the 4-stream mHC', /drawing keeps one stream for clarity; DeepSeek‑V4 widens it into four parallel streams/.test(src.swiss));
check('Beamline builds 4 mHC strands', /NSTR = 4\b/.test(src.beamline) && !/CylinderGeometry\(\.1, \.1, TOWER_TOP/.test(src.beamline));

// Task 5: provenance lines at stages 3, 4 and 7 (Reader + Swiss) and Stations 3, 4-5 and 7 (Beamline).
for (const n of [3, 4, 7]) {
  check(`Reader stage ${n} provenance line`, new RegExp(`id="h-${n}"[^\\n]*\\n\\s*<p class="prov">`).test(src.reader));
  check(`Swiss stage ${n} provenance line`, new RegExp(`id="h-${n}"[^\\n]*\\n\\s*<p class="prov">`).test(src.swiss));
}
check('Beamline has 3 provenance lines', (src.beamline.match(/<p class="prov">/g) || []).length === 3);

// Task 6: clipped GRPO objective in Beamline Study mode only; Swiss main flow stays simplified.
check('Beamline Study toggle', src.beamline.includes('id="studyBtn"') && src.beamline.includes('html.study .study-note{display:block}'));
check('Beamline clipped GRPO in a study note', /class="study-note">[\s\S]{0,200}full GRPO objective[\s\S]{0,300}clip\(ρ_i,t, 1 − ε, 1 \+ ε\)[\s\S]{0,80}β · KL\(π_θ ‖ π_ref\)/.test(src.beamline));
check('Swiss has no study notes', !src.swiss.includes('study-note'));

// Audit corrections: the published 1M KV ratio is storage vs V3.2, not a dense-attention speedup.
// https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro (Introduction, checked 2026-11-22).
check('Swiss has no invented 10x dense memory/bandwidth ratio', !/10[×x][^'\n]*(?:memory|bandwidth)/i.test(src.swiss));
const swissKV = (src.swiss.match(/const KV_COPY=\{([\s\S]*?)\n\};/) || [])[1] || '';
check('Swiss KV endpoint names model, length, storage and baseline',
  /V4.Pro/.test(swissKV) && /1M/.test(swissKV) && /10%/.test(swissKV) && /V3\.2/.test(swissKV) && /stored KV/.test(swissKV));
const precisionStep = (src.swiss.match(/<h3><span class="sn">3\.3<\/span>([\s\S]*?)<\/article>/) || [])[1] || '';
check('Swiss separates FP8 pretraining from FP4 QAT release',
  /pretraining uses FP8 mixed precision/i.test(precisionStep) && /QAT[^<]*FP4[^<]*release/.test(precisionStep));
check('Story benchmark labels the reported Think Max mode', /V4-PRO[^'\n]*THINK MAX/.test(src.story));
check('Story does not invent a red-team pass', !/\['Red-team safety',\s*'PASS'/.test(src.story));

// 2026-12-02 math/AI audit: V4 states no GRPO KL term; its only stated KL is OPD's reverse KL.
for (const [name, page] of [['Reader', src.reader], ['Swiss', src.swiss], ['Story', src.story], ['Tour', src.tour]]) {
  check(`${name} does not credit the KL leash to DeepSeek-V4`,
    !/DeepSeek‑V4 trains separate domain experts this way|Typical KL anchor|KL tether anchors/.test(page));
}
const panelsSrc = read('one-token/learning-panels.js');
check('Journey token strip shows the followed token’s own DeepSeek ID (" sat" = 3825)',
  /DEEPSEEK_IDS = \{Paris: 11111, sat: 3825\}/.test(panelsSrc) && !/SFT \+ GRPO \+ KL anchor/.test(panelsSrc));
check('Clip 20 keeps its inference title', !read('shared/journey-narration/manifest.json').includes('Training: loss up top'));
check('FP4 QAT is placed in post-training, not pretraining', [src.reader, src.swiss].every((page) =>
  /during post-training, quantization-aware training \(QAT\) prepares the FP4 expert weights/.test(page)));

// Phase 6 epistemic hygiene & suite link integrity.
const landing = read('one-token/index.html');
const microLabsSrc = read('shared/micro-labs.js');
const compMathSrc = read('journey-story/component-math.js');
const conceptSrc = read('shared/concept-links.js');
check('Landing Observatory footer link opens interactive standalone view (no embed=1)',
  landing.includes('shared/obs-core.html?realm=MODEL') && !/obs-core\.html\?embed=1/.test(landing));
check('Swiss has 7 quiet concept bridge links and stays free of micro-labs',
  (src.swiss.match(/class="concept-bridge"/g) || []).length === 7 && !src.swiss.includes('micro-labs'));
// " Paris" is DeepSeek-V4-Pro's real token 11111, the ID the BPE lab encodes (tools/bpe-golden.json).
// The lessons once showed an illustrative 12842; it must not come back beside the lab's real ID.
const parisGolden = JSON.parse(read('tools/bpe-golden.json')).cases.find(c => c.text === ' Paris');
const parisSources = [...Object.values(src), ...['reader.js', 'glossary.js', 'scene-diagram.js', 'stops-manifest.js',
  'learning-panels.js', 'lifecycle.svg'].map(f => read('one-token/' + f))];
check('Lesson pages show the real " Paris" ID 11111 that the BPE lab encodes, never the old 12842',
  parisGolden?.ids.join() === '11111' && src.beamline.includes('>11111<') && src.swiss.includes('E[11111]') &&
  parisSources.every(s => !/\b12842\b/.test(s)));
check('3-bound roofline states per-GPU NVLink scope and marks EP model illustrative',
  /NVLink 5 900 GB\/s unidirectional \(1\.8 TB\/s bidirectional\) per GPU/.test(microLabsSrc) &&
  /illustrative top-6 BF16 dispatch\/combine/.test(microLabsSrc));
check('Causal steering graph is explicitly labeled illustrative',
  /not measured DeepSeek-V4-Pro weights/.test(compMathSrc));
check('Concept links use explicit file://-safe index.html targets',
  conceptSrc.includes('../end-to-end-swiss/index.html') && conceptSrc.includes('../journey-tour/index.html'));

// Unified Reader & Audit W1-W4 guards across one-token/* and obs-core.
const readerDiagramSrc = read('one-token/scene-diagram.js');
const readerSpatialSrc = read('one-token/scene-spatial.js');
check('No invalid narrow tool_result JSON in Reader, Swiss, or Beamline',
  !/\{"temp_c":\s*18,\s*"clear"\}/.test(readerDiagramSrc) &&
  !/\{"temp_c":\s*18,\s*"clear"\}/.test(src.swiss) &&
  !/\{"temp_c":\s*18,\s*"sky":/.test(readerSpatialSrc) &&
  !/\{"temp_c":\s*18,\s*"sky":/.test(src.beamline));
check('Observatory MD-3 expresses learned 4x7168 -> 7168 merge before RMSNorm',
  /4 × 7,168 → learned merge → 7,168 → RMSNorm/.test(src.core) &&
  /H_res · streams \+ H_post · sublayer\(H_pre · streams\)/.test(src.core) &&
  /free_kv_blocks >= needed_new_blocks/.test(src.core));
check('Reader labels server-side compaction as opt-in and configurable',
  /opt-in server-side compaction/.test(src.reader) && /150K tokens \(opt-in default\)/.test(src.reader));

// Narration: inline manifests must match the shared manifest (file:// playback, audio timing).
const inline = (html, id) => JSON.parse((html.match(new RegExp(`<script type="application/json" id="${id}">([\\s\\S]*?)</script>`)) || [])[1] || 'null');
const shared = JSON.parse(read('shared/journey-narration/manifest.json'));
for (const k of ['story', 'tour']) {
  check(`${PAGES[k]} inline manifest matches shared manifest`, JSON.stringify(inline(src[k], 'narration-manifest')) === JSON.stringify(shared));
}
// Key tour (?tour=key): its inline copy matches key/manifest.json, and every kept line is spoken in its source clip.
const keyTour = JSON.parse(read('shared/journey-narration/key/manifest.json'));
check(`${PAGES.story} inline key-tour manifest matches key/manifest.json`, JSON.stringify(inline(src.story, 'narration-key-manifest')) === JSON.stringify(keyTour));
const sharedClips = new Map([...shared.clips, ...(shared.extras || [])].map((c) => [c.id, c]));
check('key tour keeps only sentences its source clips say', keyTour.stops.every((s) => {
  const from = sharedClips.get(s.from);
  return from && s.cues.length === s.keep.length && s.cues.every((c, n) => c.s === from.cues[s.keep[n]]?.s);
}));

// Phase 7.4: every indexable entrypoint carries a description and a social card that exists on disk.
const OG_IMAGE = 'https://tafreeman.github.io/one-token-explainers/shared/og-one-token.png';
const metaContent = (html, attr, key) => {
  const m = html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`));
  return m ? m[1].trim() : '';
};
for (const [k, p] of Object.entries(PAGES)) {
  check(`${p} has a meta description`, metaContent(src[k], 'name', 'description').length > 0);
  check(`${p} og:image is the shared card`, metaContent(src[k], 'property', 'og:image') === OG_IMAGE, metaContent(src[k], 'property', 'og:image') || 'missing');
  check(`${p} has twitter:card summary_large_image`, metaContent(src[k], 'name', 'twitter:card') === 'summary_large_image');
}
check('social card shared/og-one-token.png exists', existsSync(join(ROOT, 'shared/og-one-token.png')));

// Everyday pathway: a social card like its siblings, and copy a non-technical reader can follow.
const everydayHtml = read('everyday/index.html');
const everydayJs = read('everyday/everyday.js');
const everydayTourJs = read('everyday/tour.js');
for (const [attr, key] of [['name', 'description'], ['property', 'og:title'], ['property', 'og:description']]) {
  check(`everyday/index.html has ${key}`, metaContent(everydayHtml, attr, key).length > 0);
}
check('everyday/index.html og:image is the shared card', metaContent(everydayHtml, 'property', 'og:image') === OG_IMAGE, metaContent(everydayHtml, 'property', 'og:image') || 'missing');
check('everyday/index.html has twitter:card summary_large_image', metaContent(everydayHtml, 'name', 'twitter:card') === 'summary_large_image');
const everydayText = everydayHtml.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');
const JARGON = /\b(?:BPE|MoE|FP4|FP8|KV|RoPE|CSA|HCA|SSE|MCP|PD-disagg|GPU|API|JSON|LLM|logits?|softmax|embeddings?|transformer)\b/i;
for (const [name, text] of [['everyday/index.html copy', everydayText], ['everyday/everyday.js', everydayJs], ['everyday/tour.js', everydayTourJs]]) {
  const hit = text.match(JARGON);
  check(`${name} is jargon-free`, !hit, hit ? `found "${hit[0]}"` : '');
}
const formula = everydayText.match(/[=×÷∑√∫^]|\d\s*[+*/]\s*\d/);
check('everyday/index.html copy has no equations', !formula, formula ? `found "${formula[0]}"` : '');

// Phase 7.4: planning pastes never ship as site assets again.
const hasGit = existsSync(join(ROOT, '.git'));
let pasteFiles = [];
if (hasGit) {
  const pastes = spawnSync('git', ['ls-files', '--', 'public'], { cwd: ROOT, encoding: 'utf8' });
  pasteFiles = pastes.status === 0 ? pastes.stdout.split('\n').filter((f) => /(^|\/)Paste_/.test(f)) : [];
  check('git ls-files is available for the paste check', pastes.status === 0, (pastes.stderr || '').trim());
} else if (existsSync(join(ROOT, 'public'))) {
  const stack = [join(ROOT, 'public')];
  while (stack.length) {
    const dir = stack.pop();
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) stack.push(full);
      else if (/^Paste_/.test(ent.name)) pasteFiles.push(full);
    }
  }
}
check('no tracked Paste_* dumps under public/', pasteFiles.length === 0, pasteFiles.join(', '));

// Phase 7.6: spoken text stays pinned to its recording, so an un-recorded script or caption edit fails here.
const narrationDrift = drift();
check('narration lock matches every recording (node tools/narration-lock.mjs)', narrationDrift.length === 0, narrationDrift.slice(0, 6).join('; '));
const lockIds = new Set(readLock().clips.map((c) => `${c.track}/${c.id}`));
const pending = Object.entries(readLock().pendingRerecord || {}).flatMap(([track, ids]) => ids.map((id) => `${track}/${id}`));
check('pending re-record ids are not already re-recorded', pendingStale().length === 0, pendingStale().slice(0, 6).join('; '));
check('pending re-record ids name real clips', pending.every((id) => lockIds.has(id)), pending.filter((id) => !lockIds.has(id)).join(', '));

// Model spec: every page that loads an engine or the stops manifest loads shared/model-spec.js first.
const ENGINES = ['stops-manifest.js', 'scene-diagram.js', 'scene-spatial.js'];
const scriptSrcs = (html) => [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
for (const page of ['index.html', 'everyday/index.html', 'one-token/index.html']) {
  const srcs = scriptSrcs(read(page));
  const specAt = srcs.findIndex((s) => s.endsWith('shared/model-spec.js'));
  const firstEngine = srcs.findIndex((s) => ENGINES.some((e) => s.endsWith(e)));
  check(`${page} loads model-spec.js before the engines`, specAt >= 0 && specAt < firstEngine, `spec at ${specAt}, first engine at ${firstEngine}`);
}
// Narration that states spec facts still matches its recording; a non-empty list is the re-record queue.
const staleNarration = staleClips();
check('narration clips stating spec facts match the recordings', staleNarration.length === 0,
  staleNarration.map((s) => `${s.clip} needs "${s.expected.join('" and "')}"`).join('; '));

// Every inline script parses.
const tmp = mkdtempSync(join(tmpdir(), 'check-facts-'));
try {
  for (const [k, html] of Object.entries(src)) {
    let i = 0;
    for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
      const attrs = m[1] || '';
      if (/\bsrc=|application\/json|importmap/.test(attrs)) continue;
      const file = join(tmp, `${k}-${i += 1}.${/type="module"/.test(attrs) ? 'mjs' : 'js'}`);
      writeFileSync(file, m[2]);
      const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      check(`${PAGES[k]} inline script ${i} parses`, r.status === 0, (r.stderr || '').split('\n').slice(0, 4).join(' '));
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`check-facts: ${failures.length} failed, ${passed} passed`);
  for (const f of failures) console.error(`  FAIL ${f}`);
  process.exit(1);
}
console.log(`check-facts: all ${passed} checks passed`);
