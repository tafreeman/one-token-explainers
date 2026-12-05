#!/usr/bin/env node
// Fact, parity, and syntax gate for One Token Explainers.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drift, readLock, pendingStale } from './narration-lock.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const failures = [];
let passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else failures.push(detail ? `${name}: ${detail}` : name);
};

const PAGES = {
  root: 'index.html',
  labs: 'labs/index.html',
  sources: 'sources/index.html',
  everyday: 'everyday/index.html',
  core: 'shared/obs-core.html',
};
const src = Object.fromEntries(Object.entries(PAGES).map(([k, p]) => [k, read(p)]));

// 1. Observatory MoE geometry is DeepSeek-V4-Pro top-6 of 384, never V3 top-8.
const moeN = Number((src.core.match(/const MOE_N = (\d+);/) || [])[1]);
const litRaw = (src.core.match(/const MOE_BASE_LIT = \[([^\]]*)\];/) || [])[1];
const lit = litRaw ? litRaw.split(',').map((n) => Number(n.trim())) : [];
check('MOE_N === 384', moeN === 384, `found ${moeN}`);
check('MOE_BASE_LIT has 6 slots', lit.length === 6, `found ${lit.length}`);
check('MOE_BASE_LIT slots are distinct and < MOE_N', new Set(lit).size === lit.length && lit.every((n) => n >= 0 && n < moeN));

// 2. No stale V3 top-8 or MLA-vs-GQA terminology across live surfaces.
const STALE = /\btop-?8\b|top-eight|eight routed|\b8 routed|MLA\s*(?:vs\.?|\/)\s*GQA|GQA\s*(?:vs\.?|\/)\s*MLA|GqaMla|mlaModeActive|gqaBtn/i;
for (const p of [PAGES.root, PAGES.labs, PAGES.sources, PAGES.core, 'shared/README.md', 'shared/engine/deep-details.js']) {
  const m = read(p).match(STALE);
  check(`no stale terms in ${p}`, !m, m && `"${m[0]}"`);
}
check('CSA/HCA toggle id present in obs-core', src.core.includes('id="btnCsaHcaToggle"'));
check('embed API keeps setAttentionMode', /setAttentionMode\(m\)\{[^}]*hcaModeActive=\(m!=='csa'\)/.test(src.core));

// 3. Root entry stays self-contained: zero ../ asset links and no raw README.md 404 link.
check('root index.html has zero ../ asset links', !/(?:href|src)=["']\.\.\//.test(src.root));
check('root Appendix links to sources/index.html (not README.md)',
  src.root.includes('./sources/index.html') && !src.root.includes('README.md'));
check('root index.html does not load unused micro-labs.js or real-traces.js',
  !src.root.includes('micro-labs.js') && !src.root.includes('real-traces.js'));
check('root index.html includes Training-to-Inference phase boundary',
  src.root.includes('phase-shift') && src.root.includes('Weights freeze'));

// 4. Math/AI accuracy guards (2026-12-02 audit + PD/Roofline fixes).
const panelsSrc = read('shared/learning-panels.js');
const drawingsSrc = read('shared/journey-drawings.js');
const deepDetailsSrc = read('shared/engine/deep-details.js');
const microLabsSrc = read('shared/micro-labs.js');
const compMathSrc = read('shared/component-math.js');
const diagramSrc = read('shared/engine/scene-diagram.js');
const spatialSrc = read('shared/engine/scene-spatial.js');

check('Journey token strip maps real DeepSeek IDs (" Paris" = 11111, " sat" = 3825)',
  /DEEPSEEK_IDS = \{Paris: 11111, sat: 3825\}/.test(panelsSrc) && !/SFT \+ GRPO \+ KL anchor/.test(panelsSrc));
check('No unhedged V4 GRPO KL anchor in drawings or deep details',
  !/Typical KL anchor|KL tether anchors/.test(drawingsSrc) &&
  !/DeepSeek‑V4 trains separate domain experts this way/.test(deepDetailsSrc));
check('Story narration Stop 20 keeps its inference title',
  !read('shared/narration/scripts/story.json').includes('Training: loss up top'));
check('Quick narration is strictly forward-only (zero Training Line tl-* repeat)',
  !/tl-[1-5]-/.test(read('shared/narration/scripts/quick.json')));
check('Context bar drawing labels 1M bars not to scale',
  drawingsSrc.includes('1M · bars not to scale'));
check('FP4 QAT is placed in post-training in Deep details and obs-core',
  /during post-training, quantization-aware training \(QAT\) prepares the FP4 expert weights/.test(deepDetailsSrc) &&
  !src.core.includes('"FP8 Training, FP4 Experts"'));

// 5. Real BPE token IDs (11111 for " Paris", 3825 for " sat"; never old illustrative 12842).
const golden = JSON.parse(read('tools/bpe-golden.json')).cases;
const parisGolden = golden.find((c) => c.text === ' Paris');
const satGolden = golden.find((c) => c.text === ' sat');
check('bpe-golden encodes " Paris" as 11111 and " sat" as 3825',
  parisGolden?.ids.join() === '11111' && satGolden?.ids.join() === '3825');
for (const [label, text] of [['root', src.root], ['labs', src.labs], ['sources', src.sources], ['deep-details', deepDetailsSrc], ['scene-diagram', diagramSrc], ['learning-panels', panelsSrc]]) {
  check(`${label} never uses stale illustrative ID 12842`, !/\b12842\b/.test(text));
}

// 6. Hardware, roofline, steering, and Observatory invariants.
check('3-bound roofline states per-GPU NVLink scope and marks EP model illustrative',
  /NVLink 5 900 GB\/s unidirectional \(1\.8 TB\/s bidirectional\) per GPU/.test(microLabsSrc) &&
  /illustrative top-6 BF16 dispatch\/combine/.test(microLabsSrc));
check('Causal steering graph is explicitly labeled illustrative',
  /not measured DeepSeek-V4-Pro weights/.test(compMathSrc));
check('No invalid narrow tool_result JSON in Diagram or Spatial engines',
  !/\{"temp_c":\s*18,\s*"clear"\}/.test(diagramSrc) &&
  !/\{"temp_c":\s*18,\s*"sky":/.test(spatialSrc));
check('Observatory MD-3 expresses learned 4x7168 -> 7168 merge before RMSNorm',
  /4 × 7,168 → learned merge → 7,168 → RMSNorm/.test(src.core) &&
  /H_res · streams \+ H_post · sublayer\(H_pre · streams\)/.test(src.core) &&
  /free_kv_blocks >= needed_new_blocks/.test(src.core));
check('Observatory MD-2h has no raw literal backticks',
  !src.core.includes('`moe_intermediate_size: 3072`'));
const gb200Facts = src.core.match(/GB200 (?:dense FP4|HBM3e)[^"<]*(?:<span[^>]*>[^<]*<\/span>[^"<]*)*/g) || [];
check('GB200 facts in obs-core keep per-GPU scope',
  gb200Facts.length >= 2 && gb200Facts.every((f) => /per GPU/.test(f.replace(/<[^>]+>/g, ''))));

// 7. Social / OG metadata and shared social card.
const OG_IMAGE = 'https://tafreeman.github.io/one-token-explainers/shared/og-one-token.png';
const metaContent = (html, attr, key) => {
  const m = html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`));
  return m ? m[1].trim() : '';
};
for (const k of ['root', 'everyday', 'core']) {
  check(`${PAGES[k]} has a meta description`, metaContent(src[k], 'name', 'description').length > 0);
  check(`${PAGES[k]} og:image is the shared card`, metaContent(src[k], 'property', 'og:image') === OG_IMAGE, metaContent(src[k], 'property', 'og:image') || 'missing');
  check(`${PAGES[k]} has twitter:card summary_large_image`, metaContent(src[k], 'name', 'twitter:card') === 'summary_large_image');
}
check('social card shared/og-one-token.png exists', existsSync(join(ROOT, 'shared/og-one-token.png')));

// 8. Everyday pathway stays jargon-free and equation-free.
const everydayText = src.everyday.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');
const JARGON = /\b(?:BPE|MoE|FP4|FP8|KV|RoPE|CSA|HCA|SSE|MCP|PD-disagg|GPU|API|JSON|LLM|logits?|softmax|embeddings?|transformer)\b/i;
for (const [name, text] of [['everyday/index.html copy', everydayText], ['everyday/everyday.js', read('everyday/everyday.js')], ['everyday/tour.js', read('everyday/tour.js')]]) {
  const hit = text.match(JARGON);
  check(`${name} is jargon-free`, !hit, hit ? `found "${hit[0]}"` : '');
}
const formula = everydayText.match(/[=×÷∑√∫^]|\d\s*[+*/]\s*\d/);
check('everyday/index.html copy has no equations', !formula, formula ? `found "${formula[0]}"` : '');

// 9. No tracked Paste_* dumps under public/.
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

// 10. Unified narration lock covers 100% of clips across quick, story, deep, everyday.
const narrationDrift = drift();
check('narration lock matches every recording (node tools/narration-lock.mjs)', narrationDrift.length === 0, narrationDrift.slice(0, 6).join('; '));
const lockIds = new Set(readLock().clips.map((c) => `${c.track}/${c.id}`));
const pending = Object.entries(readLock().pendingRerecord || {}).flatMap(([track, ids]) => (ids || []).map((id) => `${track}/${id}`));
check('pending re-record ids are not already re-recorded', pendingStale().length === 0, pendingStale().slice(0, 6).join('; '));
check('pending re-record ids name real clips', pending.every((id) => lockIds.has(id)), pending.filter((id) => !lockIds.has(id)).join(', '));

// 11. Every inline script in live pages parses cleanly.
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
