#!/usr/bin/env node
// Fact, parity, and syntax gate for One Token Explainers.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { drift, readLock, pendingStale, mixedVoices } from './narration-lock.mjs';
import { modelSpec, staleClips, recordedText } from './narration-templates.mjs';
import { build as buildDeepTech, render as renderDeepTech, equationStops, OUT_PATH as DEEP_TECH_PATH } from './build-deep-tech.mjs';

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
check('MOE_N matches the model spec', moeN === modelSpec.get('experts.routed'), `found ${moeN}`);
check('MOE_BASE_LIT length matches the spec active experts', lit.length === modelSpec.get('experts.active'), `found ${lit.length}`);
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

// Model spec and studio finish: every page that loads the engines loads shared/model-spec.js before them,
// and shared/stage-finish.js before the stage pool. index.html loads them through its route bundles.
const ENGINES = ['stops-manifest.js', 'scene-diagram.js', 'scene-spatial.js'];
const loadOrder = (html) => [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"|'(\.\/shared\/[^']+\.js)'/g)].map((m) => m[1] || m[2]);
for (const page of ['index.html', 'everyday/index.html']) {
  const order = loadOrder(read(page));
  const specAt = order.findIndex((s) => s.endsWith('shared/model-spec.js'));
  const firstEngine = order.findIndex((s) => ENGINES.some((e) => s.endsWith(e)));
  check(`${page} loads model-spec.js before the engines`, specAt >= 0 && specAt < firstEngine, `spec at ${specAt}, first engine at ${firstEngine}`);
  const finishAt = order.findIndex((s) => s.endsWith('shared/stage-finish.js'));
  const poolAt = order.findIndex((s) => s.endsWith('shared/spine-stage-pool.js'));
  check(`${page} loads stage-finish.js before the stage pool`, finishAt >= 0 && finishAt < poolAt, `finish at ${finishAt}, pool at ${poolAt}`);
}
// Narration that states spec facts still matches its recording; a non-empty list is the re-record queue.
// Landing reference card and figure chips: the card's counts are the spec's, its chip key uses the
// provenance kinds' own labels, and the provenance table loads after the spec it renders with.
const landing = read('index.html');
const cardFacts = [...landing.matchAll(/<span data-spec="([^"]+)">([^<]*)<\/span>/g)];
const cardDrift = cardFacts.filter(([, tpl, text]) => modelSpec.render(tpl) !== text);
check('landing reference card states the spec facts it renders', cardFacts.length >= 7 && cardDrift.length === 0,
  cardDrift.map(([, tpl, text]) => `${tpl} shows "${text}", spec says "${modelSpec.render(tpl)}"`).join('; '));
const provenance = createRequire(import.meta.url)('../shared/figure-provenance.js');
const chipKey = [...landing.matchAll(/<span class="prov" data-kind="(\w+)"><i[^>]*><\/i>([^<]+)<\/span>/g)];
check('landing chip key names all three provenance kinds with their labels',
  chipKey.length === 3 && chipKey.every(([, kind, word]) => provenance.KINDS[kind]?.label === word.trim()),
  chipKey.map(([, kind, word]) => `${kind}="${word}"`).join(', '));
const landingOrder = loadOrder(landing);
check('index.html loads figure-provenance.js after model-spec.js',
  landingOrder.indexOf('./shared/model-spec.js') >= 0 && landingOrder.indexOf('./shared/model-spec.js') < landingOrder.indexOf('./shared/figure-provenance.js'));
const staleNarration = staleClips();
check('narration clips stating spec facts match the recordings', staleNarration.length === 0,
  staleNarration.map((s) => `${s.clip} needs "${s.expected.join('" and "')}"`).join('; '));

// 8. Accuracy guards carried over from the pages the unified entry retired (Reader, Swiss, Beamline, Story):
//    their facts now live in Deep details and the Journey drawings, so the guards follow them.
check('Deep details note the 4-stream mHC behind the one drawn stream',
  /drawing keeps one stream for clarity; DeepSeek‑V4 widens it into four parallel streams/.test(deepDetailsSrc));
check('Deep details KV claim names model, length, storage and baseline',
  /V4-Pro stored KV at 1M/.test(deepDetailsSrc) && /10% of V3\.2/.test(deepDetailsSrc));
for (const [label, text] of [['root', src.root], ['labs', src.labs], ['sources', src.sources], ['obs-core', src.core], ['drawings', drawingsSrc], ['deep-details', deepDetailsSrc], ['micro-labs', microLabsSrc], ['component-math', compMathSrc]]) {
  check(`${label} has no invented 10x dense memory/bandwidth ratio`, !/10[×x][^'\n]*(?:memory|bandwidth)/i.test(text));
}
check('Deep details label server-side compaction as opt-in and configurable',
  /opt-in server-side compaction/.test(deepDetailsSrc) && /150K tokens \(beta, opt-in default\)/.test(deepDetailsSrc));
check('Deep details GRPO step says the ratio is clipped PPO-style',
  /GRPO also clips π_θ \/ π_old to 1 ± ε/.test(deepDetailsSrc));
check('Eval drawing labels the reported Think Max mode', /V4-PRO[^'\n]*THINK MAX/.test(drawingsSrc));
check('Eval drawing does not invent a red-team pass', !/\['Red-team safety',\s*'PASS'/.test(drawingsSrc));
const deepData = createRequire(import.meta.url)('../shared/engine/deep-details.js');
const specRows = Object.values(deepData.steps || {}).flatMap((step) => step.specs || []);
const unflagged = specRows.filter((r) => typeof r.rep !== 'boolean' || typeof r.unk !== 'boolean' || typeof r.src !== 'string' || !r.src.trim());
check('every Deep spec row carries representative/unknown flags and a source', specRows.length > 0 && unflagged.length === 0,
  `${unflagged.length} of ${specRows.length} rows: ${unflagged.slice(0, 3).map((r) => r.dt).join(', ')}`);

// Suspects settled 2026-12-05: dated 3D cache prices, cited gate scores, opt-in compaction, hedged GRPO KL.
const specRow = (id, dt) => ((deepData.steps[id] || {}).specs || []).find((r) => r.dt === dt) || {};
const priceAsOf = /as of \d+ (\w+) (\d{4})/.exec((deepData.steps['6.4'] || {}).asof || '');
const cachePrice = /const CACHE_PRICE = \{ read: '([^']+)', write: '([^']+)', asOf: '([^']+)'/.exec(diagramSrc) || [];
check('3D cache price labels match the dated Deep 6.4 rows',
  cachePrice[1] === specRow('6.4', 'Cache read').dd && cachePrice[2] === specRow('6.4', '5-minute cache write').dd
  && !!priceAsOf && cachePrice[3] === `${priceAsOf[1].slice(0, 3)} ${priceAsOf[2]}`, `diagram: ${cachePrice.slice(1).join(' / ')}`);
check('3D cache labels quote prices only through the dated constant',
  !/\$0\.20 \/ MTok|\$10 \/ MTok/.test(diagramSrc.replace(/const CACHE_PRICE = [^\n]*/, '')));
check('3D compaction label says opt-in', /'150K opt-in compaction/.test(diagramSrc) && !/'150K compaction/.test(diagramSrc));
const gateScores = [...drawingsSrc.matchAll(/\['([^']+)', '(\d+(?:\.\d+)?)%', \d+\]/g)].map((m) => `${m[1]} ${m[2]}%`);
check('every release-gate score is cited on the sources page', gateScores.length === 2 && gateScores.every((s) => src.sources.includes(s)),
  gateScores.filter((s) => !src.sources.includes(s)).join(', ') || `found ${gateScores.length} scores`);
check('no surface says V4 states no KL for GRPO (the report is silent on it)',
  ![drawingsSrc, diagramSrc, deepDetailsSrc, read('shared/figure-provenance.js')].some((t) => /states (?:none|no such penalty)/.test(t)));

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
const voiceMix = mixedVoices();
check('each narrated track speaks with one voice (record whole tracks with one profile)', voiceMix.length === 0, voiceMix.join('; '));

// 10b. Deep's optional Technical reading: cut from the drawer's prose, spoken forms plain, nothing recorded or pinned yet.
let techData = null;
let techError = '';
try { techData = buildDeepTech(); } catch (err) { techError = err.message; }
check('technical reading builds from the drawer prose (node tools/build-deep-tech.mjs)', techData !== null, techError);
if (techData) {
  const deepScript = JSON.parse(read('shared/narration/scripts/deep.json'));
  const deepDetails = createRequire(import.meta.url)(join(ROOT, 'shared', 'engine', 'deep-details.js'));
  const eqIds = Object.values(deepDetails.steps).filter((st) => st.eq).map((st) => st.id).sort();
  const techIds = Object.values(techData.clips).flatMap((c) => c.stepIds).sort();
  const cues = Object.values(techData.clips).flatMap((c) => c.cues);
  check('technical reading is current (node tools/build-deep-tech.mjs)', existsSync(DEEP_TECH_PATH) && read('shared/narration/tech-deep.js') === renderDeepTech(techData));
  check('technical reading covers every equation step exactly once', JSON.stringify(eqIds) === JSON.stringify(techIds), `${eqIds.join(' ')} vs ${techIds.join(' ')}`);
  check('technical reading sits on real Deep clips that carry the step', Object.entries(techData.clips).every(([id, c]) => deepScript.clips.some((k) => k.id === id && c.stepIds.every((sid) => (k.stepIds || [k.stepId]).includes(sid)))));
  check('technical spoken forms are letters, commas, periods and apostrophes only', cues.every((c) => /^[A-Za-z ,.']+$/.test(c.s)), cues.filter((c) => !/^[A-Za-z ,.']+$/.test(c.s)).map((c) => c.s.slice(0, 40)).join('; '));
  check('technical cue times start at 0, rise, and fit inside the clip duration', Object.values(techData.clips).every((c) => c.cues[0].t === 0 && c.cues.every((q, k) => k === 0 || q.t > c.cues[k - 1].t) && c.dur > c.cues[c.cues.length - 1].t));
  check('narration scripts carry no technical block (nothing is recorded or pinned for it)', deepScript.clips.every((k) => !('tech' in k)));
  check('every technical clip is a stop that opens the drawer (not a lead or phase stop)', equationStops({ steps: deepDetails.steps, clips: deepScript.clips }).size === Object.keys(techData.clips).length);
}
// A KL-penalty sentence with no hedge (can, may, V4) states a recipe V4 never gives. Queuing it for re-record is not
// enough, because the old audio and caption still play: no spoken line or caption may carry one.
const flatKL = [...recordedText()].filter(([, t]) => t.split(/(?<=[.!?])\s+/).some((s) => /K ?L penalty/.test(s) && !/\b(?:can|may|might)\b|V4|DeepSeek/.test(s))).map(([k]) => k);
check('no spoken KL-penalty line is unhedged', flatKL.length === 0, flatKL.join(', '));
const flatKLCaptions = ['quick', 'story', 'deep', 'everyday'].flatMap((track) => JSON.parse(read(`shared/narration/scripts/${track}.json`)).clips
  .filter((c) => (c.cues || []).some((q) => (q.d || '').split(/(?<=[.!?])\s+/).some((s) => /K ?L penalty/.test(s) && !/\b(?:can|may|might)\b|V4|DeepSeek/.test(s))))
  .map((c) => `${track}/${c.id}`));
check('no KL-penalty caption is unhedged', flatKLCaptions.length === 0, flatKLCaptions.join(', '));

// 10a. Path durations, stop counts and clip titles come from the narration scripts, so nothing here is a hand-kept
// number: the generated manifests and every hard-coded copy of a count or duration are compared with the scripts.
const NARRATED = ['quick', 'story', 'deep', 'everyday'];
const APPROX_MINUTES_TOLERANCE = 1; // hand-written "~N min" copies may round, but not by more than a minute
const requireCjs = createRequire(import.meta.url);
const scripts = Object.fromEntries(NARRATED.map((t) => [t, JSON.parse(read(`shared/narration/scripts/${t}.json`))]));
const manifests = Object.fromEntries(NARRATED.map((t) => [t, requireCjs(`../shared/narration/manifests/${t}.js`)]));
const manifestIndex = requireCjs('../shared/narration/manifests/index.js');
const clipCount = (t) => scripts[t].clips.length;
const scriptSeconds = (t) => Math.round(scripts[t].clips.reduce((sum, c) => sum + Number(c.dur || 0), 0) * 1000) / 1000;
const totalClips = NARRATED.reduce((n, t) => n + clipCount(t), 0);
// The entry page prints "m:ss · N stops" per path from the manifest index with its own fmt(); evaluate that fmt.
const pageFmtSrc = /const fmt = (s => \{[^\n]*\});/.exec(src.root);
const pageFmt = pageFmtSrc ? Function(`return (${pageFmtSrc[1]})`)() : (s) => String(s);
check('index.html prints each path meta as fmt(totalDuration) · count stops from the manifest index',
  Boolean(pageFmtSrc) && /meta\.textContent = fmt\(info\.totalDuration\) \+ ' · ' \+ info\.count \+ ' stops'/.test(src.root));
check('index.html carries no hard-coded "m:ss · N stops" copy', !/\d+:\d{2} · \d+ stops/.test(src.root));
for (const t of NARRATED) {
  const man = manifests[t];
  const idx = manifestIndex[t] || {};
  check(`${t} manifest clip count equals the script`, man.clips.length === clipCount(t), `manifest ${man.clips.length}, script ${clipCount(t)}`);
  check(`${t} manifest totalDuration equals the sum of script clip dur`, man.totalDuration === scriptSeconds(t), `manifest ${man.totalDuration}, script ${scriptSeconds(t)}`);
  const shown = `${pageFmt(idx.totalDuration)} · ${idx.count} stops`;
  const expectedShown = `${pageFmt(scriptSeconds(t))} · ${clipCount(t)} stops`;
  check(`${t} entry-page "${expectedShown}" matches the manifest index`, shown === expectedShown, `index gives "${shown}"`);
  const titleDrift = scripts[t].clips.flatMap((c, i) => {
    const m = man.clips[i] || {};
    return m.id === c.id && m.title === c.title ? [] : [`${c.id} "${c.title}" vs manifest ${m.id} "${m.title}"`];
  });
  check(`${t} manifest clip ids and titles equal the script`, titleDrift.length === 0, titleDrift.slice(0, 4).join('; '));
}
// Hard-coded copies in README, PRODUCT, the Audio Studio and the Everyday page.
const nums = (text, re) => { const m = re.exec(text); return m ? m.slice(1).map(Number) : null; };
const copyDetail = (found, expected) => `states ${found ? found.join('/') : 'nothing found'}, manifests have ${expected.join('/')}`;
const sameNums = (found, expected) => Boolean(found) && found.join() === expected.join();
const withinMinutes = (approx, t) => Number.isFinite(approx) && Math.abs(approx - scriptSeconds(t) / 60) <= APPROX_MINUTES_TOLERANCE;
const readme = read('README.md');
for (const t of ['quick', 'story', 'deep']) {
  const row = readme.split('\n').find((l) => l.startsWith(`| **${t[0].toUpperCase()}${t.slice(1)}**`)) || '';
  const found = nums(row, /\b(\d+) (?:[a-z-]+ )?(?:beats|stops)\b/);
  check(`README ${t} row states the manifest stop count`, sameNums(found, [clipCount(t)]), row ? copyDetail(found, [clipCount(t)]) : 'row not found');
  const approx = nums(row, /~(\d+(?:\.\d+)?) min\b/);
  check(`README ${t} row "~N min" is within ${APPROX_MINUTES_TOLERANCE} min of the manifest total`, withinMinutes(approx && approx[0], t),
    `README ~${approx ? approx[0] : '?'} min, manifest ${pageFmt(scriptSeconds(t))}`);
}
const everydayCopy = nums(readme, /\((\d+) clips, ~(\d+(?:\.\d+)?) min\)/);
check('README Everyday row states the manifest clip count and a duration within tolerance',
  Boolean(everydayCopy) && everydayCopy[0] === clipCount('everyday') && withinMinutes(everydayCopy[1], 'everyday'),
  `README ${everydayCopy ? `${everydayCopy[0]} clips, ~${everydayCopy[1]} min` : 'nothing found'}, manifest ${clipCount('everyday')} clips, ${pageFmt(scriptSeconds('everyday'))}`);
for (const [label, text, re] of [
  ['README pinned-clip count', readme, /(\d+) pinned MP3 clips/],
  ['README lint description clip count', readme, /across all (\d+) clips/],
  ['PRODUCT.md audio clip count', read('PRODUCT.md'), /all (\d+) audio\s+clips/],
  ['Audio Studio clip total', read('audio-studio/index.html'), /id="m-total">(\d+)</],
]) {
  check(`${label} equals the manifest clip total`, sameNums(nums(text, re), [totalClips]), copyDetail(nums(text, re), [totalClips]));
}
const studioSplit = nums(read('audio-studio/index.html'), /(\d+) Quick · (\d+) Story · (\d+) Deep · (\d+) Everyday/);
check('Audio Studio per-track clip split equals the manifests', sameNums(studioSplit, NARRATED.map(clipCount)), copyDetail(studioSplit, NARRATED.map(clipCount)));
const everydayMinutes = [...src.everyday.matchAll(/(?:About |~)(\d+(?:\.\d+)?)(?: min\b| minutes)/g)].map((m) => Number(m[1]));
check('Everyday page "About N minutes" copies are within tolerance of the manifest total',
  everydayMinutes.length > 0 && everydayMinutes.every((n) => withinMinutes(n, 'everyday')),
  `page says ${everydayMinutes.join('/') || 'nothing'} min, manifest ${pageFmt(scriptSeconds('everyday'))}`);

// 10b. Studio engine guards: beats named by index.html exist, tags are marked illustrative, pins are short and
// number-free, no model count is hard-coded, and every beat has a provenance entry. A missing engine fails loudly.
const STUDIO_PATH = 'shared/engine/scene-studio.js';
const studioMap = (name) => {
  const m = new RegExp(`const ${name} = Object[.]freeze[(]([{][^}]*[}])[)]`).exec(src.root);
  return m ? Function(`return (${m[1]})`)() : null;
};
const studioStory = studioMap('STUDIO_STORY');
const studioDeep = studioMap('STUDIO_DEEP');
check('index.html declares STUDIO_STORY and STUDIO_DEEP', Boolean(studioStory && studioDeep));
let studio = null;
if (!existsSync(join(ROOT, STUDIO_PATH))) {
  check(`${STUDIO_PATH} exists (Studio checks a-e cannot run without it)`, false, 'file is missing');
} else {
  try {
    studio = createRequire(import.meta.url)(join(ROOT, STUDIO_PATH));
  } catch (err) {
    check(`${STUDIO_PATH} loads in node without THREE or a DOM`, false, String(err.message).split('\n')[0]);
  }
}
if (studio) {
  const beats = Array.isArray(studio.BEATS) ? studio.BEATS : [];
  const ids = new Set(beats.map((b) => b.id));
  check('Studio BEATS is a non-empty array', beats.length > 0);
  const named = [...Object.values(studioStory || {}), ...Object.values(studioDeep || {})];
  check('every Studio beat named in index.html exists in scene-studio BEATS', named.every((b) => ids.has(b)), named.filter((b) => !ids.has(b)).join(', '));
  for (const id of ['embed', 'attend', 'route', 'predict']) {
    const beat = beats.find((b) => b.id === id);
    check(`Studio beat ${id} carries tags`, Boolean(beat && Array.isArray(beat.tags) && beat.tags.length > 0));
  }
  const badTags = beats.flatMap((b) => (b.tags || []).filter((t) => !/illustrative/i.test(t)).map((t) => `${b.id}: "${t}"`));
  check('every Studio tag contains "illustrative"', badTags.length === 0, badTags.join('; '));
  const badPins = beats.filter((b) => typeof b.pin !== 'string' || b.pin.length > 28 || /\d/.test(b.pin)).map((b) => `${b.id}: "${b.pin}"`);
  check('Studio pins are at most 28 characters with no digits', badPins.length === 0, badPins.join('; '));
  const code = read(STUDIO_PATH).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  // Whole numbers only: skip hex literals (0x...), identifiers/decimals that merely contain the digits.
  const literal = code.replace(/\b0[xX][0-9a-fA-F]+\b/g, '').match(/(?<![\w.])(?:7,168|7168|129280|384|61)(?![\w.])/g);
  check('scene-studio.js hard-codes no model counts (61, 384, 7168, 129280, 7,168)', !literal, literal && literal.join(', '));
  const prov = createRequire(import.meta.url)(join(ROOT, 'shared/figure-provenance.js'));
  const noEntry = beats.map((b) => b.id).filter((id) => !prov.FIGURES.studio || !prov.FIGURES.studio[id]);
  check('every Studio beat has a provenance entry', noEntry.length === 0, noEntry.join(', '));
}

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
