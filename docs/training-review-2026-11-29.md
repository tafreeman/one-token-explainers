# Training material review — 29 November 2026

Reviewed against `main` @ `70c15ff`, a frozen snapshot. Seven learning paths got one review agent
each, covering accuracy, math, imagery and an 11-dimension rubric. Each path also got an
`impeccable polish` agent. One more agent then tested the disputed claims against primary
sources: the DeepSeek-V4 paper (arXiv 2606.19348), the V4-Pro `config.json`, the IBM Granite
model card, the Claude platform docs, and the Mixtral and OLMoE papers. Findings were accepted on
evidence, not on agreement between agents.

This was a review of source code and screenshots. It does not cover listening to the MP3s,
screen-reader testing, physical phones, or learning outcomes.

> **Path map correction:** the README is stale. The root `index.html` is the **Journey hub**
> ("One Token's Journey", 6 chapters, 30 stops, following " sat"). The unified **Reader** is
> `one-token/index.html`, and `journey-story/index.html` is only a redirect stub.

## Scorecard (1–5; 5 = ship-quality, 3 = noticeable issues)

| Dimension | Reader | Swiss | Beamline | Journey hub | Tour | Everyday | Observatory + labs | Mean |
|---|---|---|---|---|---|---|---|---|
| Factual accuracy | 4 | 4* | 4 | 4 | 4 | 3 | 4 | 3.9 |
| Math & numbers | 5 | 5 | 5 | 5 | 4 | 4 | 4 | 4.6 |
| Imagery & diagram fidelity | 4 | 4 | 4 | 4 | 4 | 3 | 4 | 3.9 |
| Visual appeal & craft | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4.0 |
| Narration–screen agreement | 3 | 3 | 3 | 3 | 3 | 3 | 4 | **3.1** |
| Pedagogy & clarity | 4 | 4 | 4 | 4 | 4 | 3 | 4 | 3.9 |
| Cross-path consistency | 4 | 4 | 4 | 4 | 3 | 3 | 3 | 3.6 |
| Sourcing & labeling | 3 | 5 | 4 | 4 | 4 | 3 | 4 | 3.9 |
| Interactive / lab correctness | 4 | 4 | 4 | 4 | 3 | 3 | 4 | 3.7 |
| Accessibility | 4 | 3 | 3 | 3 | 3 | 4 | 3 | **3.3** |
| Copy quality | 4 | 5 | 5 | 4 | 4 | 4 | 4 | 4.3 |
| **Path mean** | 3.9 | 4.1 | 4.0 | 3.9 | 3.6 | **3.4** | 3.8 | |
| Findings (H / M / L) | 2/2/16 | 0/4/8 | 1/7/6 | 0/8/8 | 0/10/8 | 2/7/2 | 0/7/11 | **5/45/59** |

There were no Critical findings. \*Swiss's factual score was given before verification found the
tokenizer conflation (XP-1) on its stage 6.3, so treat it as a 3.

**Strongest areas.** Math is consistently right. Every lab formula was recomputed. BPE matches
52 golden cases. Roofline, KV, Muon, GRPO advantage and steering numbers all check out. Core
DeepSeek-V4-Pro figures match `config.json` and the paper on every path: 1.6T/49B, 61 layers,
7,168 hidden, 129,280 vocab, 384+1 experts with top-6, 4 mHC streams, window 128, index top-k
1,024, YaRN ×16 to 1,048,576, 33T tokens. Claude Fable 5.2 prices and limits match the
platform docs.

**Weakest areas.** Recorded narration claims more than the page does (3.1 mean). Accessibility
(3.3) and the Everyday path (3.4) come next.

## Verified top issues

| # | Severity | Issue | Where | Verdict |
|---|---|---|---|---|
| XP-1 | High | **Tokenizer conflation.** Stage 6 sends the prompt to Claude Fable 5.2 but says " Paris" "gets the same ID it had in stage 2". That ID, 11111, is DeepSeek-V4-Pro's. Claude's tokenizer is different and unpublished; Fable 5.2 uses the tokenizer introduced with Opus 4.7. | Reader `one-token/index.html:398` (also :133, :738); Swiss `end-to-end-swiss/index.html:701-702`, 739, 1030, 1095, 2007, 2010, 2088; Beamline `index.html:282`, 402, 626; recorded clip 4b (`narration-script.json:27`, also the Reader full track) | CONFIRMED (no source links the two tokenizers) |
| BEAMLINE-1 | High | Narration 6b says "Fable five point two always thinks first". The docs say Claude "determines for each request whether to think". "Adaptive (always on)" means thinking can't be disabled, not that every turn thinks. | Beamline clip 6b vs `index.html:502-508` | CONFIRMED |
| EVERYDAY-1 | High | The attention demo shows "What's the weather in Paris **today**?", but the real trace has no "today". The row is layer 0, averaged over heads, which the page doesn't say. "weather" gets 10.8%, below "in" at 28.8%, which contradicts the story the demo tells. | `everyday/index.html:70`, `everyday.js:109,127` | CONFIRMED against `shared/real-traces.js` |
| EVERYDAY-2 | High | The "Travel / Cooking / Music" helper teams teach topic-specialized experts. Mixtral §5 found "no obvious patterns … based on the topic". OLMoE finds only coarse domain or vocabulary skew. Routing is per token, per layer. | `everyday.js:130-143`, `index.html:84` | CONFIRMED (misconception) |
| READER-1/3 | High | The same issue as XP-1, on the Reader page and in its full-track clip 4b. | see XP-1 | CONFIRMED |
| EVERYDAY-3 | Medium | Beat 3's data comes from Granite (`granite-3.1-3b-a800m-base`: a base model, 40 experts, top-8, 32 layers). Beat 4 says "the real assistant calls six of its 384 helpers", which are DeepSeek's numbers. | `everyday/` beats 3–4 | CONFIRMED |
| BEAMLINE-8 | Medium | "128 heads … each with its own projections." V4-Pro has `num_key_value_heads = 1` and `head_dim = 512`, so only the queries are per-head. | `end-to-end-beamline/index.html:450-455` | CONFIRMED |
| READER-9 / OBS MD-2g | Medium/Low | Every layer is described as router-scored. The first 3 MoE layers use hash routing (`num_hash_layers = 3`). | `one-token/index.html:472`, `obs-core.html` MD-2g | CONFIRMED |
| STORY-1 / BEAMLINE-4 / OBS "129K BPE + VIT" | Medium/Low | Image patches or a ViT are presented as V4 inputs. V4-Pro is text-only: the paper says it is "working on incorporating multimodal capabilities". | narration 04, Beamline clip p1, Observatory label | CONFIRMED |
| OBSERVATORY-4 | Medium | FP4 expert QAT is placed in pretraining. The paper puts FP4 QAT in post-training, and the Tour's stop 6 agrees. | `obs-core.html` TR-3 record and label sub | CONFIRMED |
| STORY-12 | Medium | The Ch3 SVG labels a "KL anchor" on GRPO. The paper gives no GRPO objective; its only KL is the reverse KL in the OPD stage. | root `index.html` Ch3 SVG, narration 12 | UNSUPPORTED as a V4 fact; hedge it |
| SWISS-2 / READER-4 / TOUR-6 | Medium | "Each pass reading the whole cache" and "can score every earlier token" contradict sparse attention (selected compressed blocks plus a 128-token window). | Swiss and Reader quick clip 10-decode, Journey clip 14 | CONFIRMED vs page text |

The context schedule (4K→16K→64K→1M, with sparse attention from 64K) is **confirmed**, so the
pages that state it are correct. FP8 pretraining is likely (the HF card lists "FP8 Mixed") but the
paper never states it, so SWISS-8 is downgraded.

## Cross-cutting themes

1. **The narration lags the page.** Six of seven paths score 3 here. The recorded clips state as fact
   what the written page hedges or calls unpublished: Claude's data recipe and scheduler,
   "always thinks", "reads the whole cache", "keeps tool calls in valid JSON",
   "compute-bound / memory-bound", "modern engines split the work", "nothing is learned twice".
   Every fix needs a re-record, because `tools/narration-lock.json` pins the text to the MP3.
   The re-record list is below.
2. **Facts from one model attributed to another.** DeepSeek's tokenizer ID is used for Claude
   (XP-1). Granite and DeepSeek are mixed on Everyday. Observatory puts FP4 QAT in the wrong stage.
3. **Labels for real vs illustrative values point both ways.** The Reader labels *real* stage-2
   IDs [278, 295, 11111, 16] as "illustrative" (READER-2). Everyday shows *invented* shares
   (34/33/33, 72/26/2) unlabeled (EVERYDAY-5). On the Journey hub, the logit-lens rows show raw
   byte-fallback tokens (`_(){`, `_�`) with no explanation.
4. **Stale docs.** The README says the root page is the Reader, the Story README names the stub
   as its entry, and `shared/README.md` says `real-traces.js` is DeepSeek-V2-Lite (it is Granite
   3.1 3B-A800M). `narration-script.md` says clip 20b replaces 20 "on the Journey tour"; it is the
   Story that uses it.
5. **Tour and Story stop tables drift.** Two copies of the stops exist (`journey-tour/index.html:589`
   and root `index.html:2924`). Stop 15 on the Tour still says "Switch to Inference", a mode the
   Tour doesn't have, and stop 19 says the next step "depends on the mode".
6. **Accessibility debt in shared files.** Suite-menu targets are 24–34 px
   (`shared/suite-theme.css`). The dark-skin `--c-ink2` value (#B5BDCE) leaks onto `:root`, which
   gave 1.35:1 text on the light Tour cards; the Tour is patched locally, but the token still leaks.

## Narration lines to re-record

These are the original voices; after each re-record, run `node tools/narration-lock.mjs --write`.

- **Beamline / Reader full track (Sylvie):** 6b ("always thinks first"), 4b (tokenizer), 3d and
  3c (Fable's training recipe stated as fact), 2d (YaRN alone reaches 1M), p1 (images cut from
  the vocabulary), 4d (scheduler stated as fact), 6a and 6c (cache grows one slice per token;
  already pending), 7e (compaction "nears its limit").
- **Swiss / Reader quick track:** 10-decode ("reading the whole cache"), 01-corpus (Claude's
  dedup and mix stated as fact).
- **Journey, shared by Story and Tour (Jade):** 02, 04 (image patches), 05 ("every layer at once"),
  12 (KL), 14 ("every earlier token"), 23, 24, 25 (compute- and memory-bound, "hidden reasoning"),
  26 (valid JSON), tl-5 (red-team sign-off).
- **Everyday** speaks the page text through the device voice, so fixing the copy fixes the
  speech. The tour runs about 2:38, but the page says "Four minutes" (EVERYDAY-8).

## Impeccable polish pass (this branch)

Each path got a refinement-only `impeccable polish` pass: no redesign, no copy, fact or
narration edits. Every changed file keeps its original line endings.

| Path | Visual scores before → after | What changed |
|---|---|---|
| Reader (`one-token/`) | appeal 3→3.5, responsive 2→3, contrast 3→3.5 | Fade above the fixed rail. The Diagram/Spatial switch fits its 46 px bar at 390/820 (it measured 50 px). Learning-strip SVG labels read about 10 px at ≤480 px instead of 7–8 px. |
| Swiss | responsive 3.5→4.5 | `--rail: 68px` at ≤900 px. The two-row mobile rail was pushing its stage label below the viewport. |
| Beamline | imagery 3→4, appeal 3→4, layout 3→4, responsive 3→4, focus 3→4 | Larger mobile stage (`--stage-h` 48svh) and closer mobile camera. Hero CTA clears the strip. Strip labels no longer collide ("2 TOKENIZE3"). The " Paris" tag is clamped inside the viewport and its leader line stays on its point. Pressed and focus states, plus 40 px coarse-pointer targets. |
| Journey hub (root `index.html`) | responsive 2.5→4, focus 3.5→4 | **Bug fix:** the 390 px router drawer was a 93 px sliver (specificity tie). It is now a full-width 45dvh sheet. The drawer clears the sticky header on ≥768 px, so Close is no longer hidden, and it has a usable width at 768–1023 px. `component-math.css`: coarse-pointer targets, and the logit-lens "%" is no longer clipped. |
| Tour | contrast 3→4.5, layout 3.5→4.5, focus 3→4 | **Contrast fix:** the stop chapter/"NN / 30" label was 1.35–1.76:1 on 18 of 30 stops and is now ≥4.5:1. Code lines no longer overflow the card (stops 22 and 29). Scroll-edge shadows on cut-off cards. Key-fact backticks render as `<code>` (via `textContent`). Component-index items are left-aligned, citations sit on their own line, and the mobile dialog is tidied. |
| Everyday | layout 3.5→4.5, responsive 3.5→4.5, focus 3→4 | Top bar and beat bar align to the content column. The phone beat bar fits at 320–390 px. Less dead space above demos. Tracking within the type floor, `text-wrap` balance/pretty, hover and active states, themed selection, and a 44 px bridge link. |
| Observatory + labs | responsive 3.5→4 | The mobile status tag ellipsizes instead of clipping ("Click any"). 44 px coarse-pointer targets for lab controls. |

**Left for a design call:**
- Reader: the desktop 3D framing and the small tablet figure need a camera-fit change in `scene-*.js`.
- Beamline: the phone hero shows the whole line as a sliver.
- Tour, mobile: the chapter rail covers the top Observatory zone labels.
- Shared suite menu: targets are 24–34 px.
- The `--c-ink2` skin leak (`journey-tour/index.html:59`, root `index.html:195`).
- `shared/obs-core.html:1567` holds raw backticks in its key fact.
- On `file://`, the Reader's Roboto Flex is blocked by CORS (origin "null"), so it falls back to Arial.
- Tooling: `impeccable shot end-to-end-swiss/index.html` captured the Everyday page instead, so use Playwright there.

## Appendix

The per-path reports follow verbatim, with each finding's ID, `file:line` (snapshot @ 70c15ff),
quote, problem, evidence, suggested wording and confidence. The adversarial verification log
comes after them.

---

### Reader review (slug: reader)

Snapshot: C:/tmp/otx-snapshot (main @ 70c15ff). Reader page = one-token/index.html (45 article.step nodes; panel title says 43 steps).
NOTE: root index.html in the snapshot is the Story ("One Token's Journey", 30 stops, token " sat"), NOT the Reader. README.md (root) is stale on this.

#### Scorecard (1-5)
1. Factual accuracy: 4 - every DeepSeek-V4-Pro and Claude Fable 5.2 figure I checked matches config.json, the paper and Anthropic docs; main fault is the Claude-vs-DeepSeek tokenizer ID conflation (READER-1).
2. Math & numbers: 5 - 65,536x16, $8/$0.20=40x, $10=1.25x, 384/6, GRPO advantages and softmax/loss labs recompute correctly.
3. Imagery & diagram fidelity: 4 - 61 plates, 4 residual rods, 24x16 expert bank with 6 lit, 128 window, 4:1 blocks all correct; effort tile counts differ from readout (READER-14); some spatial framing cropped.
4. Visual appeal & craft: 4 - strong desktop; mobile figure pane small, possible stage lag, cropped spatial framings.
5. Narration-screen agreement: 3 - frozen MP3 says same ID in Claude's tokenizer (READER-3) and "reading the whole cache" (READER-4).
6. Pedagogy & clarity: 4 - plain-words boxes and labs good; HCA wording ambiguous (READER-8).
7. Cross-path consistency: 4 - numbers agree with Swiss/Beamline; as-of date drift (READER-10).
8. Sourcing & labeling: 3 - strong asterisk scheme, but "illustrative" label contradicts real IDs (READER-2).
9. Interactive / lab correctness: 4 - labs compute correctly; YaRN bar log scale unlabeled, decorative wave (READER-5/6).
10. Accessibility: 4 - skip link, aria on SVG plots, popover/status regions, captions; low-contrast 11px grey tabs; not tested with keyboard/reduced motion by me.
11. Copy quality: 4 - clean; minor date and wording items.

#### Verified OK (primary sources: DeepSeek-V4-Pro config.json, HF model card/paper 2606.19348, platform.claude.com pricing/models/prompt-caching/compaction/thinking docs)
1.6T/49B; 33T pretrain tokens; 61 layers; hidden 7168; vocab 129,280; 384 routed + 1 shared, top-6; scale 2.5; sqrtsoftplus; noaux_tc bias; 128 heads; sliding window 128; CSA top-k 1024 (Pro); YaRN x16 from 65,536 = 1,048,576; MTP depth 1; first 3 layers hash routing; Muon/AdamW split; FP4 QAT experts; KV BF16 RoPE dims + FP8 rest; mHC n_hc=4; ~10% of V3.2 KV at 1M. Fable 5.2: $8/$40, 5m write $10, read $0.20 (=1/40 of $8), min cache 512, 1M ctx, 128K out, adaptive thinking always on, default effort high, compaction default trigger 150K (opt-in beta), ~30% more tokens vs pre-4.7 tokenizer.

#### Findings
| ID | Severity | file:line | Quoted text | What is wrong | Evidence | Suggested wording | Conf |
|---|---|---|---|---|---|---|---|
| READER-1 | High | one-token/index.html:398 (also :133, :738) | "The prompt is cut by the tokenizer used in training, so “ Paris” gets the same ID it had in stage 2." | Stage 2's ID 11111 is DeepSeek-V4-Pro's. The request in stage 6 goes to Claude Fable 5.2, whose tokenizer is unpublished and different; the ID would not be 11111. Page mixes two models' tokenizers in one thread. | Stage 2 line 183 "DeepSeek-V4-Pro's tokenizer makes ' Paris' one token, ID 11111"; stage 6 URL/body is POST /v1/messages model claude-fable-5-2 (line 372). Claude tokenizer not published. | "The prompt is cut by the same tokenizer the model was trained with, so ' Paris' gets the same ID it had in stage 2 (here shown with DeepSeek-V4-Pro's ID; Claude's own IDs are not published)." | high |
| READER-2 | Medium | one-token/index.html:133 vs :751 | "Token IDs come from DeepSeek‑V4‑Pro’s tokenizer" vs "Token IDs, probabilities, ... are illustrative." | Header says IDs are real, Sources says IDs are illustrative. Contradiction on whether IDs are real. | lines 133 and 751 | Make both: "' Paris' = 11111 is a real DeepSeek-V4-Pro ID; other IDs and segmentations are illustrative." (verify the other IDs against tools/bpe-golden.json) | high |
| READER-2 (revised) | Medium | one-token/index.html:733, :751 vs :133, :187 | "02 Tokens Illustrative byte-level BPE maps “ Paris” to one ID." / "Token IDs, probabilities, ... are illustrative." | Stage 2 IDs ARE real: tools/bpe-golden.json encodes "is in Paris." = [278, 295, 11111, 16] and " Paris" = 11111 (DeepSeek-V4-Pro). Line 133 says IDs come from the tokenizer, lines 733/751 say they are illustrative. Self-contradicting label. | bpe-golden.json lines 2-3 | "Stage 2 IDs are real DeepSeek-V4-Pro IDs; only the later-stage segmentation of the tool call is illustrative." | high |
| READER-3 | High | end-to-end-beamline narration 4b (one-token/narration-data.js ~clip "4b") | "tokenized with the same vocabulary as training. Paris gets the same ID it had in the corpus." | Same as READER-1 in the spoken script (MP3 frozen). Also the screen at 398 says the same. | See READER-1. | Re-record or caption-only footnote: "(ID shown is DeepSeek-V4-Pro's)". | high |
| READER-4 | Medium | one-token/narration-data.js quick clip "10-decode" (cue t=2.84) vs index.html:605 | "one pass up the tower for each new token, each pass reading the whole cache." | Page 605/610 says sparse attention does not read every stored entry; DeepSeek-V4 reads compressed+selected entries and a 128 window. Narration contradicts screen. | index.html:605; V4 CSA top-k 1024, HCA ratio 128 (config.json compress_ratios) | "each pass reading the cached history it needs." | high |
| READER-5 | Low | one-token/learning-panels.js:291 | `const w = 22 + (326 * Math.log2(s)) / 4;` (YaRN bar) | Bar length is log2(s), not linear in positions, with no axis note; x1 bar is 6.3% (=1/16, linear) but x2 is 30% (linear would be 12.5%). Visual proportion misleads the 16x story. | 22/348=6.3%; (22+81.5)/348=29.7% vs 2/16=12.5% | Label "log scale" or make linear. | med |
| READER-6 | Low | one-token/learning-panels.js:297 | `freq = (6.5 / Math.sqrt(s)) ...` rotary curve | Curve frequency falls as 1/sqrt(s); YaRN actually interpolates per-frequency band (beta_fast=32, beta_slow=1 in config.json) and scales low-frequency dims by up to 1/s. Labeled "Illustrative rotary curve" so only decorative; the "rescaled low-frequency RoPE phase" caption is shape-only. | config.json rope_scaling | none needed beyond keeping "illustrative". | low |
| READER-7 | Low | one-token/learning-panels.js:589, 586 | "During pretraining and RL, “ Paris” is a scored target" ; "frozen (∇θ = 0)" | In RL (GRPO) tokens are sampled and weighted by advantage, not a supervised target; "∇θ = 0" is shorthand for "no gradient is computed", not that a gradient equals zero. | GRPO objective at index.html:287-288 | "During pretraining “ Paris” is a scored target; in RL, sampled tokens are reinforced by advantage." / "no weight updates". | med |
| READER-8 | Low | one-token/index.html:446 | "heavily compressed attention (HCA) reads more compressed summaries" | Ambiguous: HCA compresses 128:1 (config.json compress_ratios 128 vs CSA 4) so it reads FEWER, more strongly compressed entries (dense over them). "more compressed" can be read as "more summaries". | config.json compress_ratios [128,128,4,128,4,...]; paper: m=4 (CSA), m'=128 (HCA) | "reads a much smaller set of heavily compressed summaries (128 tokens per entry vs 4 for CSA)". | med |
| READER-9 | Low | one-token/index.html:472 vs :482 | "A router scores 384 expert networks and keeps the top 6" / "First layers Hash routing" | The first 3 MoE layers (num_hash_layers=3) pick experts by a fixed function of token ID, not a learned score; the sentence is stated for every layer. Table row notes hash routing but 3 is not stated. | config.json num_hash_layers=3; paper "first 3 MoE layers ... hash routing" | "In all but the first 3 layers, a router scores..." | high |
| READER-10 | Low | one-token/index.html:751 vs :265,:384,:419 | "Claude facts reflect Anthropic’s API documentation as of 23 November 2026" vs "Prices and limits as of 21 November 2026" | Two different as-of dates for the same Claude facts. | lines cited | Use one date. | high |
| READER-11 | Low | one-token/glossary.js (eqSpecs '"ephemeral"') | "Marks a prompt prefix boundary eligible for 5-minute KV reuse across requests." | Page's request uses top-level cache_control (automatic caching), where the breakpoint is auto-placed on the last cacheable block; also Anthropic does not document that KV tensors are what is cached. | prompt-caching docs: "Add a single cache_control field at the top level... system automatically applies the cache breakpoint to the last cacheable block" | "Turns on automatic prompt caching (5-minute lifetime by default); the breakpoint follows the last cacheable block." | med |
| READER-12 | Low | one-token/index.html:589 | "by default, an empty readable field ( display: "omitted" )" | Docs say omitted is "the default on many models"; not verified for Fable 5.2 specifically. | thinking docs | Say "on many models, including ..."; check Fable 5.2 page. | low (unverified) |
| READER-13 | Low | one-token/index.html:341 | "stop_details category, such as cyber" | Docs confirm stop_details names a policy category but the excerpt I could read did not list "cyber". Unverified. | handling-stop-reasons page; categories on the "What a refusal looks like" page (not read) | verify category list. | low (unverified) |
| READER-14 | Low | one-token/index.html:579 + reader.js:547 vs scene-spatial.js:1143 | "16 thinking tokens in the drawing (illustrative...)" | Text/readout says effort high = 16 tokens (6/11/16/21/28) while the Spatial view draws 7 (3/5/7/9/11) thought tiles at high. Both are labeled illustrative, but the same readout is shown beside both views and does not match Spatial. | reader.js:547 vs scene-spatial.js:1143 | Make Spatial count scale with the same table, or say "tiles in the Diagram view". | med |
| READER-15 | Low | one-token/scene-diagram.js:736 | '150K compaction → summary' | Drawn as an automatic step; compaction is opt-in (default trigger 150K, min 50K, beta per docs), as the written step 12.4 says. Label drops "opt-in". | compaction-threshold docs | '150K opt-in compaction → summary'. | med |
| READER-16 | Low | one-token/scene-diagram.js:520 | 'router · top-6 of 384* (layer 18)' | "layer 18" is an arbitrary layer, not marked illustrative; fine as example but the real routing is the same in all non-hash layers. | config: num_hash_layers 3 | "(e.g. layer 18)". | low |
| READER-17 | Low | one-token/scene-diagram.js:563 | 'time to first token grows with prompt length' | Oversimplified vs. page 8.1 ("Prompt length, reused cache state, scheduling and any generated reasoning all affect"). Narration 6a "The longer the prompt, the longer you wait" same. | index.html:524 | "...tends to grow with uncached prompt length". | med |
#### Notes (Scope)
Journey-hub (root index.html) findings: none logged by this reviewer (Story reviewer owns it).
Verified Spatial model counts: 61 plates (NPL=61), 4 residual rods (NSTR=4), 24x16=384 expert cells with 6 lit, CSA comment "4:1 compressed" matches config (CSA m=4), window label 128 matches.
| READER-10 (addendum) | Low | one-token/index.html:265,384,419 vs end-to-end-swiss/index.html, end-to-end-beamline/index.html | "as of 21 November 2026" | Cross-path drift: Reader says 21 Nov in six places and 23 Nov in Sources; Swiss and Beamline say 23 Nov 2026. | grep | Unify to the last-checked date. | high |
| READER-18 | Low | one-token/index.html (mobile, 390x844) | sticky figure vs cards | Screenshot review: on mobile the figure/stage caption lagged one stage behind the card in 4 of 5 captures (s-3 showed "02 Tokens", s-7 "06 Request", s-9 "08 Prefill", s-12 "11 Stream"); figure pane ~200px so scenes are tiny; stage subtitle truncated beside the Camera select. Could be capture timing after scrollIntoView (1.8 s wait). | m-*.png in C:/tmp/otx-review/reader/ | Re-test with real scroll events. | low (needs manual check) |
| READER-19 | Low | one-token/index.html:11 | `<link rel="preload" as="font" ... crossorigin>` | Console error on file:// ("Access to font ... blocked by CORS"); page still renders. Only affects offline file:// opening. | Playwright console | Skip preload on file:// or accept. | high |
| READER-20 | Low | one-token/README / root README.md | "The root page (index.html) opens directly into the unified One Token, End to End Continuous Reader" | Stale: the snapshot root index.html is the Journey hub (" sat", 30 stops); the Reader lives at one-token/index.html. | titles | Update README. (Journey hub) | high |

---

### SWISS review: end-to-end-swiss (snapshot main @ 70c15ff)

#### Scorecard (1-5)
1 Factual accuracy: 4 - every figure checked against config.json, V4 paper, Claude docs matched; only narration over-assertions and mHC simplification
2 Math & numbers: 5 - 65,536x16=1,048,576; pricing ratios; 4x7168->7168; 278.017 s = 4:38 all check
3 Imagery & diagram fidelity: 4 - labels agree with text; single-stream tower and "keys + values per layer" simplify V4 (disclosed in 7.4)
4 Visual appeal & craft: 4 - clean orthographic Swiss look, no overflow at 1440 or 390, no console errors
5 Narration-screen agreement: 3 - three clips assert more than the page (whole cache read, corpus weighting, unconditional cache hit)
6 Pedagogy & clarity: 4 - one thread, good Claude-vs-representative labelling; dense jargon in 7.x
7 Cross-path consistency: 4 - numbers agree with Beamline/Story; mHC wording less precise than Beamline
8 Sourcing & labeling: 5 - asterisk convention, illustrative tags on IDs/probs/JSON; date drift only
9 Interactive / lab correctness: 4 - KV/cache/effort toggles copy correct; "Dense Full KV" is not a V4 mode (labelled illustrative)
10 Accessibility: 3 - reduced-motion CSS present, skip link, aria-valuetext on axis; stage canvas aria-hidden, no aria-live for captions (not exercised)
11 Copy quality: 5 - no typos found

Counts: Critical 0, High 0, Medium 4 (SWISS-1,2,3,9), Low 7.

#### Verified OK (primary sources fetched 2026-11-29)
- config.json: vocab 129280, hidden 7168, 61 layers, 128 heads, 384 routed + 1 shared, top-6, routed_scaling 2.5, sqrtsoftplus, index_topk 1024, window 128, YaRN x16 over 65536 = 1,048,576 (65536x16 ok), MTP 1, hash layers 3, hc_mult 4. All match page.
- Paper: 1.6T/49B, Pro 33T tokens, Muon + AdamW split, KV ~10% of V3.2 at 1M, BF16 RoPE dims + FP8 rest, FP4 QAT on experts, SFT->GRPO experts->on-policy distillation. Match.
- Claude docs: Fable 5.2 $8/$40, cache read $0.20 (0.025x), 5m write $10, min 512, 1M ctx, 128K out, adaptive always on, default effort high, tokenizer ~30% more tokens since Opus 4.7, top-level cache_control exists. Match. Narration total 278.017 s = 4:38, 14 clips, sums match.
- BPE: "is in Paris." -> [278,295,11111,16] matches tools/bpe-golden.json.

#### Findings
| ID | Sev | file:line | Quoted text | Wrong | Evidence | Suggested | Conf |
|---|---|---|---|---|---|---|---|
| SWISS-1 | Medium | end-to-end-swiss/index.html:787 | "mixed by learned doubly-stochastic matrices (manifold-constrained hyper-connections)" | Only the residual mapping B is constrained doubly stochastic; input mapping is sigmoid, output is 2*sigmoid | arXiv 2606.19348 (mHC section) | "a learned doubly-stochastic matrix mixes the four streams; separate sigmoid-bounded maps read in and write out" | med |
| SWISS-2 | Medium | index.html:1095 (narration 10-decode, cue t=2.84) vs :899 | "each pass reading the whole cache" | Page says sparse attention does not read every stored entry | page :899, :904 | "each pass reading the cache it needs" | high |
| SWISS-3 | Medium | index.html:1095 (01-corpus cues 2.76-18.88) vs :456-477 | "Near-duplicates are dropped, classifiers filter out spam and personal data, and the mix is weighted toward code, math and careful prose" | Stated as fact for Claude; page says exact filters/weights unpublished and dedup is "one common approach" | page :466,:477,:480 | "Pipelines like this typically drop near-duplicates and filter spam and personal data, then reweight the mix" | high |
| SWISS-4 | Low | index.html:1095 (08-prefill cue 6.16) vs :826 | "Prefill pushes every prompt token up at once, in one parallel pass, and each layer caches its keys and values" | Page: prefill often chunked; V4 caches compressed entries, not K/V per token | page :816,:826 | "in parallel, often in chunks, and each layer caches attention state" | high |
| SWISS-5 | Low | index.html:1095 (12-tool-loop cue 8.747) vs :980 | "the unchanged prefix hits the cache" | Page makes hit conditional | :980 | "can hit the cache" | med |
| SWISS-6 | Low | index.html:1045 vs README.md | "as of 23 November 2026" | README says checked 21 November 2026 | | align dates | high |
| SWISS-7 | Low | index.html:593 | "It uses the pretraining loss on much better data." | SFT loss is usually on assistant tokens only; oversimplified | common practice | "same next-token loss, usually on the assistant's tokens" | med |
| SWISS-8 | Low | index.html:560,564 | "Pretraining uses FP8 mixed precision" | Not confirmed in the paper text I could read (config shows fp8 weights format; paper says FP4 QAT in post-training). Unverified | read first 100K of 252K chars only | confirm in paper section on training framework | low |
| SWISS-9 | Medium | index.html:753-754,830-831 | "Sparse k=1,024" / "Dense Full KV" | Toggle implies V4 can run dense full KV; HCA is dense over compressed entries, k=1,024 applies to CSA only; dense mode copy (KV_COPY, :1300-1303) says illustrative, but button label does not | paper CSA/HCA description | "CSA top-k 1,024" / "Dense (illustrative)" | med |
| SWISS-10 | Low | index.html:2091 | "router · top-6 of 384* (layer 18)" | "layer 18" is an arbitrary pick not marked illustrative; first 3 layers use hash routing | config num_hash_layers=3 | "(example layer)" | med |
| SWISS-11 | Low | index.html:2130 | "KV cache · keys + values per layer" | V4 stores compressed shared-KV entries, not per-token K and V | paper CSA shared-KV MQA; page :826 | "attention state per layer" | med |
| SWISS-12 | Low | index.html:2194 | "sampler · temperature, top_p, top_k fixed" | Docs say non-default values of these are rejected on Fable 5.2 (read partially), so OK; wording "fixed" could read as server-chosen | thinking docs line 1245 | keep or "not settable" | low |

#### Cross-path spot checks
- 33T, 1.6T/49B, 61 layers, top-6 of 384, 11111, 128K, 1M, stop_reason names agree in root index.html and Beamline.
- Beamline says only H_res is doubly stochastic (more precise than Swiss :787).
- No 12842 anywhere in Swiss.

#### Not verified
- Paper sections on FP8 pretraining (SWISS-8), exact V4 training length schedule, MTP depth wording (only config 1). Read only first 100K of 252K chars of arXiv HTML.
- Compaction default 150K (:1000) and Fable 5.2 "start at high" (models page confirms default effort high).
- Audio content of the 14 mp3s not listened to; narration text taken from the inline manifest only.
- Screenshots: 6 desktop + 6 mobile captured in C:/tmp/otx-review/swiss/; I viewed 3 (stage 7 desktop and mobile, stage 12). Not viewed: hero, stage 1/3/9, finale.

---

### Beamline review (snapshot main @ 70c15ff)

Files: end-to-end-beamline/index.html (HTML = `index.html`), narration-script.json (`NS`), README.md.

#### Scorecard (provisional, finalised at end)
1 Factual accuracy 4 (page text matches config/docs; one MQA misstatement)
2 Math & numbers 5 (65,536x16, 384/6, 24x16 grid, 61 plates, 2.5 scaling all check)
3 Imagery 4 (scene counts correct; token-train reads right-to-left as a queue; 4-key window vs 128 is schematic)
4 Visual 4 (clean; phone clipping noted)
5 Narration-screen 3 (six clips contradict page, BEAMLINE-1..6, 9)
6 Pedagogy 4
7 Cross-path 4 (Swiss/Reader agree on figures, display omitted default, 150K)
8 Sourcing 4 (rep/illustrative tags consistent; Fable claims verified only for caching prices)
9 Labs 4 (micro-labs not deeply reviewed; no console errors on load)
10 Accessibility 3 (canvas aria-hidden, text fallback, focus-visible, reduced-motion present; phone label clipping)
11 Copy 5 (no typos found)

#### Verified OK (no finding)
V4-Pro config.json (HF raw): 61 layers, hidden 7168, 128 heads, 384 routed + 1 shared, top-6, 3 hash layers, index_topk 1024, sliding_window 128, vocab 129280, hc_mult 4, yarn factor 16 over 65,536, routed_scaling 2.5, sqrtsoftplus, MTP 1. Fable 5.2 cache prices ($8 in, $10 5m write, $0.20 read, 512-token min) match platform.claude.com prompt-caching doc.

#### Findings
| ID | Sev | file:line | Quoted text | Wrong | Evidence | Suggested | Conf |
|---|---|---|---|---|---|---|---|
| BEAMLINE-1 | High | NS clip 6b (narration-data, index.html:626) | "Fable five point two always thinks first." | Page (6b, index.html:503) says adaptive thinking: "the model decides whether and how much to reason on a turn". "Always thinks" contradicts. | Page text vs script; adaptive mode = enabled always, thinking not always emitted | "Fable five point two can think first; adaptive thinking decides how much." | high |
| BEAMLINE-2 | Medium | NS clip 3d | "...which is why Fable five point two thinks before it answers." | Presents verified-reward RL as Fable's cause; page 3d (index.html:366-) says "This is not a published account of Fable 5.2's training recipe". | Page vs script | "In the representative design, long chains of thought that end in verified answers earn the reward." | high |
| BEAMLINE-3 | Medium | NS clip 2d | "Rescaling the position encoding lets a model trained on sixty-four thousand tokens address a million." | Page 2d (index.html:321-) says YaRN config "is not the complete training schedule" and the model trains 4K,16K,64K,1M. Narration implies YaRN alone, no 1M training. | config.json rope_scaling factor 16, orig 65,536; V4 trains to 1M | "...the position encoding is rescaled by sixteen, and training then runs at the longer lengths." | high |
| BEAMLINE-4 | Medium | NS clip p1 | "trillions of tokens of text, code and images are gathered, cleaned, and cut into pieces from a fixed vocabulary" | Images are not cut from the vocabulary; page p1 (index.html:259-) and 1d say images take their own patch-embedding path. | Page 1d vs script | "text and code are cut into pieces from a fixed vocabulary; images take a separate path" | high |
| BEAMLINE-5 | Medium | NS clip 4d | "A scheduler batches your prompt with other users' requests and re-forms the batch at every step" | Stated as Claude fact; page 4d (index.html:413-) says "common serving design illustrated here... Claude's scheduler... not published". | Page vs script | "In a common serving design, a scheduler..." | high |
| BEAMLINE-6 | Medium | NS clips 6a, 6c | "writing each token's keys and values into the KV cache" / "The cache grows by one slice each step, so earlier tokens are never recomputed." | Page 6a/6c (index.html:495-515) says V4 stores compressed history and "need not add one permanent entry per token". Known pending re-record per prior review; spoken still contradicts. | Prior review "Narration status" | match page wording | high |
| BEAMLINE-7 | Medium | index.html:589 (ledger) | "readable reasoning summarized" | 6b (index.html:508) says default display is "omitted", summarized only on request. | Page vs ledger | "readable reasoning omitted by default, summarized on request" | high |
| BEAMLINE-8 | Medium | index.html:450-455 (5c) | "128 heads do this in parallel, each with its own projections" | V4-Pro config: num_key_value_heads=1, head_dim 512 (shared-KV multi-query style); only queries are per-head. | config.json | "128 query heads share one key-value head" | med |
| BEAMLINE-9 | Low | NS clip 7e | "When a conversation nears its limit, compaction summarizes earlier turns" | Page 7e (index.html:566-) says configurable threshold, 150K default, window is 1M; not "nears its limit". | Page vs script | "when the conversation passes a set threshold" | med |
| BEAMLINE-10 | Low | index.html:626 (clip 3c) vs 3c page | "Anthropic trains against a written constitution, and the model's own judgments become the reward" | Narration asserts Fable's recipe; ledger says "recipe not published". Page hedges via "published Constitutional AI approach". | Page vs script | "Anthropic's published Constitutional AI method trains against..." | med |
| BEAMLINE-11 | Low | Phone 390px (screenshots m-2b, m-5g, m-7a, m-5c/5d/5e, m-6b) | tags "Paris LOSS...", "LM HEAD � 129,280 SCORES", "PROMPT TOKEN, GOING UP", "NOT READABLE" | Labels hidden behind the Angle bar or clipped at right edge on phone. | Screenshots in C:/tmp/otx-review/beamline/ | Keep tags inside viewport safe area | high |
| BEAMLINE-12 | Low | index.html (tag `ctx`, 2d) | "ctx" | Opaque abbreviation as a 3D label. | tag table in script | "context length" | med |
| BEAMLINE-13 | Low | NS clip 3e / lamps | "Each lamp on the gate is one family of evaluations." | Six lamps, page lists three capability areas plus alignment; lamps unlabeled, count illustrative. | index.html lamps = 6 | "Each lamp stands for one evaluation family (six drawn, illustrative)." | low |
| BEAMLINE-14 | Low | Phone 390px, m-7d/m-ledger | app-screen canvas text | Illegible at phone width; ledger table cramped. | Screenshots | larger screen text / stack table | med |

Not verified: Fable 5.2 claims beyond prompt-caching prices (1M/128K, effort levels, compaction beta 150K default, tokenizer from Opus 4.7); V4 report claims 33T, 10% KV vs V3.2, 4K/16K/64K/1M schedule, AdamW parameter groups (source: arXiv 2606.19348 text); micro-lab internals.

---

### Journey hub (root index.html) review (slug: story)

Scope note: `journey-story/index.html` in the snapshot is a 15-line redirect to the root `index.html` (3,765 lines). The real Story page reviewed here is `C:/tmp/otx-snapshot/index.html`, plus `journey-story/component-math.js/.css`, README, and `shared/journey-narration/` (script text lives in `narration-script.md` and in the inline `<script id="narration-manifest">` at index.html:867 and `manifest.json`).

#### Scorecard
1. Factual accuracy: 4 - all architecture/config numbers match config.json and the HF card; issues are unqualified assertions (KL, red-team, hidden reasoning).
2. Math & numbers: 5 - steering 78/24/74 %, Muon ~1.000, GB200 720/576, loss and advantage arithmetic all recompute.
3. Imagery & diagram fidelity: 4 - 4-stream mHC, 6-of-384, HCA-first layer pattern drawn correctly; context bars not to scale; KL tether drawn as fact. Screenshots NOT taken (not done for budget).
4. Visual appeal & craft: 4 - not screenshot-verified; judged from code only.
5. Narration-screen agreement: 3 - five clips say more than the page (images, "every layer at once", valid JSON, hidden reasoning, red teams); known pending re-records.
6. Pedagogy & clarity: 4 - plain-words line per chapter, illustrative labels present.
7. Cross-path consistency: 4 - 27/10 %, GB200, 129,280, 49B match Tour and Observatory; token differs by pathway (sat vs Paris).
8. Sourcing & labeling: 4 - illustrative IDs and groups labeled; KL and red-team need labels.
9. Interactive / lab correctness: 4 - Story frames labs correctly except KL lab sits one card early.
10. Accessibility: 3 - not audited in a browser; code shows skip link, reduced-motion (rm), aria-valuetext on sliders, quizzes. Unverified.
11. Copy quality: 4 - no typos found in sampled copy.

Severity counts: Critical 0, High 0, Medium 8, Low 8 (STORY-1..16; STORY-5 appears twice, count once).

#### Findings

| ID | Severity | file:line | Quoted text | What is wrong | Evidence | Suggested wording | Conf |
|---|---|---|---|---|---|---|---|
| STORY-1 | Medium | shared/journey-narration/narration-script.md (clip 04-ids); index.html:954 | "Images take another road: their patches become vectors, not IDs." (spoken) vs page "The DeepSeek-V4-Pro reference here is text-only." | Narration implies the followed model ingests images; the page says it is text-only. | Page text at index.html:954 | "Multimodal models take another road..." (needs re-record) | med (V4 modality unverified) |
| STORY-2 | Medium | narration clip 05-streams | "Batches of sequences flow up through every layer at once" | Layers run in order; only positions are parallel. Page (index.html:976) says "pass through the layers in order". | index.html:976 | "flow up through the layers, every position in parallel" | high |
| STORY-3 | Medium | narration clip 26-sample vs index.html:1118 | "keeps tool calls in valid JSON" | Page says constrained decoding is supported only in some modes and "ordinary tool calls still need validation". | index.html:1118 | "can keep tool calls in valid JSON when constrained decoding is on" | high |
| STORY-4 | Low | narration clip 22-gate vs index.html:1113 | "screens for abuse, and routes you to a warm replica" | Spoken as fact; page says providers "can add" abuse screening and cache-aware routing. | index.html:1113 | "may screen..." | med |
| STORY-5 | Low | index.html:2258-2262 (ch2 context bars) | bars widths 10/28/64/128 for 4K/16K/64K/1M | Bar lengths not proportional (4K->16K is 4x tokens, 2.8x length) and not labeled as non-linear. | arithmetic 28/10=2.8 | add "not to scale" | high |
| STORY-5 (fix line) | Low | index.html:1400 | `[[10,'4K'],[28,'16K'],[64,'64K'],[128,'1M']]` | Context bars not proportional (4K->16K is 4x tokens but 2.8x width; 64K->1M is 16x but 2x) and not labeled "not to scale". | 28/10=2.8; 128/64=2 | add "not to scale" | high |
| STORY-6 | Medium | index.html:1031, 1037-1038, 1927; narration tl-5-freeze | "Benchmarks and red teams sign off" / "Adversarial red-teaming probes ... gate_pass = eval_benchmarks && red_team_signoff" | Red-team sign-off stated as fact; the page's own SVG says "Red-team safety: No cited result" and the gate is labeled "Illustrative deployment gate". The tl-5 clip speaks it without a qualifier. The 80.6/83.5 numbers are real (HF card, Think Max) but are post-release reports, not a pre-freeze gate DeepSeek documents. | HF model card: SWE-bench Verified 80.6, MRCR 1M MMR 83.5 for V4-Pro Max | "A release gate would check benchmarks and red-team results (illustrative); DeepSeek publishes the benchmark numbers" | med |
| STORY-7 | Medium | narration clip 25-decode; index.html:1117 | "first hidden reasoning, then the reply" | "hidden" is unsupported: page only says "Thinking mode can generate reasoning before the reply". DeepSeek's API returns reasoning content (unverified for V4; Claude-style hidden reasoning was the earlier review's point). | unverified: https://api-docs.deepseek.com/guides/thinking_mode | "first reasoning tokens, then the reply" | low |
| STORY-8 | Low | index.html:977 | "Muon, with AdamW for embeddings, the head and norms, updates the weights" | Omits mHC static biases and gating factors, which the V4 paper (Sec 2.4) also keeps on AdamW. | arXiv 2606.19348 Sec 2.4 (fetched) | "... AdamW for embeddings, the head, norms and mHC biases/gates" | med |
| STORY-9 | Medium | journey-story/README.md:5 & narration-script.md header | "Entry: `index.html`" / "scrolling story (`journey-story/`...)" | journey-story/index.html is now a 15-line redirect to the root index.html; README says it is the entry and omits that the real page is root. | journey-story/index.html:1-15 | "Entry: the root `index.html` (journey-story/index.html only redirects)" | high |
| STORY-10 | Low | index.html:1038 and SVG 1938 | "freeze θ* (FP4+8)" | Terse label; real release is FP4 experts + mostly FP8 others (HF card). OK but "FP4+8" is cryptic. | HF card | "FP4 experts + FP8" | low |

Verified OK (no finding): 1.6T/49B; 61 layers; 7,168 hidden; 129,280 vocab; 384 routed + 1 shared, top-6; 3 hash layers; routed scale 2.5; first 2 attention layers HCA(128) then CSA(4)/HCA alternating (config compress_ratios); index_topk 1024; sliding window 128; rope dim 64; 4 mHC streams (hc_mult 4); 1 MTP layer; 27% FLOPs / 10% KV vs V3.2 at 1M; 33T tokens; SWE-bench 80.6 / MRCR 83.5 (Think Max); Muon NS coefficients (3.4445,-4.7750,2.0315)x8 then (2,-1.5,0.5)x2 (paper Sec 2.4); steering logits recompute to 78/24/74%; GB200 10 PFLOPS dense FP4/GPU, 5 FP8, 720 PF rack, 8 TB/s HBM3e/GPU, 576 TB/s rack. Muon demo: singular values after step = 1.0005..1.0001 ("near 1" true). Unverified (fetch failed): 4K/16K/64K/1M schedule and "sparse attention from 64K"; whether V4 GRPO includes a KL term (the paper's visible text only ties reverse-KL to OPD; the page's "KL tether/anchor" in the Ch3 SVG and narration 12 asserts it as fact while the page body says "can").

| STORY-11 | Medium | shared/micro-labs.js:154 (`11: ['kl']`) via index.html:2985 | KL lab docked on stop 11 "Grade against the group" | The KL penalty is explained on the next card (stop 12 "Distill", index.html:1004); the Grade card (index.html:1003) is about group-relative advantage, so the lab appears before its concept. | stopLabs map; manifest clip 11-grade stop 10 vs 12-distill stop 11 | dock `kl` on stop 12 | med |
| STORY-12 | Medium | index.html:1920-1945 region Ch3 SVG ("KL anchor / near the reference model", "REFERENCE frozen copy") and narration 12-distill | "with a penalty that keeps each specialist close to where it started" | Drawn/spoken as fact; V4 paper text read only ties reverse-KL to on-policy distillation, not GRPO; page body says "can". Unverified for V4. | arXiv 2606.19348 (first 100k chars) | "A KL penalty, as in standard GRPO, can keep ... (V4's exact objective is not shown here)" | low |
| STORY-13 | Low | narration 19-vocab | "A second head guesses one token further ahead." | V4 has one MTP layer (num_nextn_predict_layers 1), a module that predicts a further token and is used for training/speculative decoding; "second head" understates and the page says "+1 MTP layer". | config.json | "A multi-token-prediction module guesses a further token." | med |
| STORY-14 | Low | index.html:954, SVG ~1345 | `bpe_encode("Architecting") // -> [4182, 287]` | Labeled illustrative, but the docked BPE lab uses the real V4 merges (real " Paris" = 11111); two ID styles on one card. Story never shows a real ID for " sat". | tools/check-facts.mjs:97-104 | Use the lab's real IDs, or keep label | med |
| STORY-15 | Low | index.html:871-873 | "Everyday overview ... Paris" / "Engineering deep dive ... Paris" vs Story token " sat" | Hub shows the token changes by pathway; no explanation. | index.html:871-879 | note "Story follows ' sat'" | high |
| STORY-16 | Low | index.html:1003 | "rubric-guided self-judging grades open-ended tasks" vs narration 11 "rubrics grade open-ended answers" | Minor wording drift; paper text for this not verified. | unverified | align wording | low |

Not done: screenshots at 1440x900 / 390x844 (no images read); arXiv Sec 4.2.2 (context-length schedule, "sparse attention from 64K") and V4 KL objective could not be fetched (fetch error). Settling source: arXiv 2606.19348 Sec 4.2.2 and post-training section. Neighbors spot-checked by grep only: Tour and obs-core agree on 27 % / 10 % KV / 49B / 1.6T / 129,280 / top-1,024 / GB200 10,000 TFLOPS; no 12842 on Story/Tour/core.

---

### Tour review (slug: tour)

Snapshot: C:/tmp/otx-snapshot (main @ 70c15ff). Paths below are relative to it.

#### Scorecard (1-5)
1 Factual accuracy: 4 - on-screen copy is carefully hedged and matches pinned facts; V4-specific figures (27%/10%, hash layers, HCA first 2) unverified offline
2 Math & numbers: 4 - GB200 10 PF FP4 dense/GPU (720/72), 5 PF FP8, 8 TB/s HBM, 576 TB/s all recompute correctly; 384.88 s manifest sum verified
3 Imagery & diagram fidelity: 4 - SVGs match copy; stop 4 drawing (Architect+ing, 4182/287) disagrees with the lab beside it (see TOUR-11)
4 Visual appeal & craft: 4 - clean card + 3D stage at 1440x900 and 390x844, no console errors
5 Narration-screen agreement: 3 - spoken script drops page hedges in 7 clips (TOUR-2..10, 14)
6 Pedagogy & clarity: 4 - dead UI references in stops 15 and 19 (TOUR-12, 13)
7 Cross-path consistency: 3 - Tour/Story STOPS copies drift (stops 15, 19 relics); script doc misattributes 20b
8 Sourcing & labeling: 4 - illustrative IDs/curves labeled; GB200 scoped per GPU; 256 GB/s host link framing consistent with micro-labs.js
9 Interactive / lab correctness: 3 - stop 3 lab defaults to " Paris" while tour token is " sat"; Observatory reviewer owns math
10 Accessibility: 3 - aria-live card, aria-current rail, reduced-motion handled in code; chapter rail buttons labelled only "1..6" in screenshot (name check unverified); no physical-device test
11 Copy quality: 4

#### Structure facts
- Tour STOPS = journey-tour/index.html:589 (30 stops). Story STOPS = index.html:2924 (root; journey-story/index.html is only a redirect). Diffs: stops 6 (ids/realm), 10-12 (pose), 15 and 19 (body tail), 20-21 (Story is inference-only; Tour has the training stop). Story HTML cards (index.html:~950-1130) omit stops 20-21 training copy and number 13-19 as 4.1-4.7.
- Inline manifest in Tour and Story == shared manifest.json (verified). All 32 clips + extras present on disk.
- Narration script lives in shared/journey-narration/narration-script.md and manifest.json cues (identical text).

#### Findings
| ID | Sev | file:line | quoted text | what is wrong | evidence | suggested wording | conf |
|---|---|---|---|---|---|---|---|
| TOUR-1 | Medium | shared/journey-narration/narration-script.md (Extras, 20b) | "(replaces 20 on the Journey tour)" | Tour stop 20 on screen is "Training: loss up top" (journey-tour/index.html:589) and manifest clip 20-training is mapped to stop 19; 20-frozen is never referenced by journey-tour/index.html. Script note says the opposite: 20b belongs to the Story. | grep "20-frozen" finds it only in manifest extras (slot step-20), consumed by root index.html | "(replaces 20 on the Story)" | high |
| TOUR-2 | Medium | manifest 24-prefill cue 3.96 | "It is compute-bound" | Page (stop 24) says only "often has higher compute utilization ... scheduling, cache hits and network delays also affect TTFT". Spoken claim is absolute. | Page vs narration | "It is usually compute-heavy" | high |
| TOUR-3 | Medium | manifest 25-decode cue 5.17 | "so it is memory-bound" | Page: "often limited by memory bandwidth ... batching, context length and communication can change the bottleneck". Narration drops the hedge. | same | "so it is often memory-bound" | high |
| TOUR-4 | Medium | manifest 26-sample cue 0 | "keeps tool calls in valid JSON" | Page: "Supported constrained-decoding modes can enforce JSON schemas; ordinary tool calls still need validation." Narration contradicts. | same | "can keep tool calls in valid JSON when constrained decoding is on" | high |
| TOUR-5 | Medium | manifest 23-batching cue 2.37 | "Modern engines split the work. One pool ... reads prompts and another writes replies" | Page: PD disaggregation is optional "serving choices, not requirements". Narration presents it as universal. | same | "Some engines split the work" | high |
| TOUR-6 | Medium | manifest 14-attention cue 3.56 | "\"Sat\" can score every earlier token" | Page stop 14/15: V4 attention reads selected compressed blocks plus a recent window, not every earlier token. | page text | "\"Sat\" scores a selection of earlier tokens' compressed blocks, plus its recent window" | med |
| TOUR-7 | Low | manifest 22-gate cue 2.45 | "screens for abuse, and routes you to a warm replica" | Page: "Providers or applications can add abuse screening and cache-aware routing" (optional). | same | "may screen ... and route" | med |
| TOUR-8 | Low | manifest 28-runtool cue 5.44 | "it is where prompt injection usually arrives" | Page: "each can carry indirect prompt injection". "usually" overstated. | same | "it is one place prompt injection can arrive" | med |
| TOUR-9 | Low | manifest 30-prefixcache cue 6.39 | "Only the new tokens are read" | Page: may also recompute a short tail for sliding-window state. | same | "Only the new tokens, plus a short tail, are read" | med |
| TOUR-10 | Low | manifest 03-bpe cue 4.54 | "the leading space travels with the word" | Page hedges "usually". | same | "usually travels" | low |
| TOUR-11 | Medium | journey-tour/index.html:200-203 and stop 4 body (index.html:589) | "token_ids = bpe_encode(\"Architecting\")   // -> [4182, 287] (illustrative IDs)"; drawing "Architect" + "ing", ids 4182 / 287 | Labeled illustrative, but the stop 4 card also docks the real-merge BPE lab (shared/micro-labs.js stopLabs {4:['bpe']}). Typing "Architecting" there yields 4 real IDs [3239,348,7279,288] (node run of MicroLabs.tokenize, first 10,900 merges only, so real full-vocab split may differ). 287 is also a real merge ID in the lab (id 287 = left 67,right 84), so a reader may take 287 as real. | Run: MicroLabs.tokenize('Architecting').ids | Use a word the lab splits as drawn, or caption "illustrative: the lab below shows real IDs" | med |
| TOUR-12 | Medium | journey-tour/index.html:589 (stop 15 body) | "Switch to Inference to watch the KV cache fill." | The Tour has no Training/Inference switch (controls: Cinema flythrough, Components, Text, Narrate); KV fill is scripted at stops 21 and 25 only (index.html:642). Story already fixed this sentence ("The inference drawing shows the KV cache filling."), Tour retains the dead instruction. | cmp of STOPS arrays; header controls index.html:103 | "The inference stops later (21 and 25) show the KV cache filling." | high |
| TOUR-13 | Low | journey-tour/index.html:589 (stop 19 body) | "What happens next depends on the mode." | No mode exists in the Tour; Story replaced it with "These scores now go to the sampler." Stop 20 follows with the training branch, so the sentence is also misleading about order. | cmp | "In training these scores meet the real next token; in serving they go to the sampler." | high |
| TOUR-14 | Medium | manifest 02-dedupe cue 0 | "Copies are hashed and removed, so nothing is learned twice." | Page: "Deduplication reduces repeated documents ... The cleaning pipeline shown is illustrative." Dedup is partial; "nothing learned twice" is an absolute. Cue 4.37 "Filters drop ... personal data" vs page "reduce unwanted material". | page vs narration | "Copies are hashed and removed, so far less is learned twice." | med |
| TOUR-15 | Low | shared/journey-narration/narration-script.md:1-6 header, README journey-tour/README.md line 12 | "32-clip, 6:25 set shared with the story" / script "30 stops ... same 30 steps" | Tour plays 32 clips (incl. 20-training) = 384.88 s (sum verified); Story swaps clip 20 for extras 20-frozen and uses tl-*/release-gate extras. So the "shared set" differs at stop 20 and in extras; the script doc does not say which clip each page uses. | manifest sums; root index.html:3297 | State per-page clip lists | high |
| TOUR-16 | Medium | journey-tour/index.html:589 vs index.html:2924 | whole STOPS table | Maintainability/drift: two 30-entry copies of the same table, plus a third copy of the card text in the Story HTML (index.html:~950-1130, stops 20-21 absent) and a fourth in the manifest cues. Measured diffs: stops 6 (ids, realm), 10-12 (pose), 15 and 19 (body tails), 20-21 (title/body/eq, deliberate). Only 15 and 19 are accidental drift (TOUR-12, 13). | python diff, tour/cmp.txt | Generate both from one source and gate in tools/check-facts.mjs | high |
| TOUR-17 | Low | journey-tour/index.html:589 stop 7 body | "A model this size is sharded across racks" | "model this size" has no number on the card; narration gives 1.6T. Fine, but 1.6T / 49B appear only at stop 17. Pedagogy nit. | - | "A 1.6T-parameter model like this is sharded ..." | low |
| TOUR-18 | Low | micro-labs.js:838 (bpe lab, docked on tour stop 3-4) | "Click \" Paris\" or type your own words" | Tour's running token is " sat" (stop 3 body) but the docked lab invites " Paris" (real ID 11111, verified by tokenize). Real " sat" = 3825, " cat" = 7539, " on" = 377 in the same table. Not wrong, but frame mismatch for a learner arriving from "our token is sat". | tokenize run | "Click \" sat\" (or any word)..." | high |

#### Verified (no defect)
- " Paris" = 11111 (tokenize on shipped merges). GB200 256 GB/s: micro-labs.js states LPDDR5X 512 GB/s shared by two GPUs = 256 GB/s each, over 900 GB/s C2C link, per-GPU scope stated; consistent with Tour copy (Tour page itself never states 256).
- GB200 per-GPU: 720 PF/72 = 10 PF FP4 dense; 360/72 = 5 PF FP8; 8 TB/s x 72 = 576 TB/s. Matches NVIDIA NVL72 datasheet numbers as I recall them (not re-fetched; high-med).
- Chapter starts [0,4,8,12,21,26] match chapter names and counts.
- Inline manifest == shared manifest in Tour and Story; every mp3 referenced exists.

#### Not verified
- DeepSeek-V4 report claims (27% FLOPs / 10% KV vs V3.2 at 1M, CSA 4x / HCA 128x, top-1,024 indexer, 128-token window, first 3 hash layers, first 2 HCA layers, 49B/1.6T, 4K-16K-64K-1M schedule, sparse attention from 64K, output_config.effort). Source to settle: arXiv 2606.19348 and V4-Pro config.json (could not fetch; snapshot only).
- Audio itself not listened to; checked cue text only.
- Component index (31 items) not reviewed beyond count; owned by Observatory reviewer.

---

### Everyday review (slug: everyday) - snapshot main @ 70c15ff

#### Scorecard (provisional; finalize at end)
1 Factual accuracy: 3 - Granite/DeepSeek conflated; layer-0 attention presented as 'clues'
2 Math & numbers: 4 - percentages and 6/384 correct; tour length vs 4 min claim off
3 Imagery: 3 - 3D pin 'picking the best clues' (sparse indexer) over a plain-attention lesson; Paris one piece in 3D, two in demo
4 Visual craft: 4 - clean, calm; sticky 3D stage clips demo buttons on phone
5 Narration-screen: 3 - narration equals copy, but reads 'Pick...' instructions the tour never performs; ~2:38 vs 4 min
6 Pedagogy: 3 - topic-named experts and attention-as-importance are retained misconceptions; analogies otherwise hedged well
7 Cross-path: 3 - 384 helpers/DeepSeek vs Granite 40 experts; one vs two pieces for Paris
8 Sourcing/labeling: 3 - Granite named once; made-up shares and tokenizer unlabeled
9 Interactive correctness: 3 - clue lab contradicts its own story; weather 'live' label is canned
10 Accessibility: 4 - aria, reduced-motion, captions present; stage role=img; not tested with screen reader
11 Copy: 4 - clean; word/piece wording drift

Note: shared/plain-glossary.js is NOT loaded by everyday/index.html (it targets Journey `section.chapter .card`); nothing to review there for this page. Narration = device TTS reading the page's own h1/h2/p text (beatText), so spoken text equals screen copy by construction.

#### Findings

| ID | Sev | file:line | Quoted text | Problem | Evidence | Suggested wording | Conf |
|---|---|---|---|---|---|---|---|
| EVERYDAY-1 | High | everyday/index.html:70, everyday/everyday.js:109,127 | "Pick an underlined word. The ribbon shows its share of attention in a real reading... The word “today” still lies ahead." | The real trace prompt is "What's the weather in Paris?" (real-traces.js prompts), there is no "today" in it; page shows a different question. Also the row is layer 0 (first of 32), mean over heads; this is undisclosed. | weather.tokens = What,'s, the, weather, in, Par,is,? ; layer-0 mean = [.127,.081,.164,.108,.288,.232]. Picking "weather" shows 10.8%, below "in" 28.8% and "the" 16.4%, contradicting the "weather shapes Paris" story; later layers put 59-86% on the first token. A learner takes attention % as "which words matter". | Drop "today?"; say "first layer, averaged over the model's attention heads; this early layer mostly tracks nearby position, not meaning" | high |
| EVERYDAY-2 | High | everyday/everyday.js:130-143, index.html:84 | "Pick a subject to call six helpers" / Travel, Cooking, Music | Subject-named teams teach that experts specialise by topic. Real MoE experts mostly specialise on token/syntax-level patterns and routing is per token per layer, not per subject. Page hedges "pretend teams" but the control itself is the lesson. | Routing in V4/Granite traces: real-traces.js routes are per layer per token (5 lenses x layers). Medium-high confidence on specialisation (Mixtral/OLMoE analyses); unverified for V4-Pro, source: V4 tech report routing analysis. | Pick a word, see which six of 36 helpers it calls; note "the team changes at every layer, and the groups are not topics" | med |
| EVERYDAY-3 | Medium | everyday/everyday.js:143, index.html:76 vs :71 | "The real assistant calls six of its 384 helpers" vs Beat 3 "an assistant called Granite" | Two different models presented as "the assistant": Granite 3.1 3B-A800M (40 experts, top-8, 32 layers) for beats 1 and 3 data; DeepSeek-V4-Pro (384, top-6) for the 3D scenes and beat 4. Granite is a base model, not an assistant. | real-traces.js header lines 2-3: "NOT DeepSeek-V4-Pro (384 experts, 61 layers)". | Name each: "a small open model called Granite"; "the large model in the 3D scene has 384" | high |
| EVERYDAY-4 | Medium | everyday/everyday.js:77-83,95; index.html:36 | note "6 pieces: ... " | Piece splits (The Eiffel Tower = 6 pieces; "Paris" = Par+is) are Granite's tokenizer. The 3D bead says one “Paris” piece (DeepSeek, single token). Not labeled; learner will carry "Paris is two pieces" or the contradiction. | real-traces.js tokens; scene-spatial.js:1322 bead label “ Paris”. | Add "These splits come from one model's tokenizer; others cut differently." | high |
| EVERYDAY-5 | Medium | everyday/everyday.js:100-104 | shares [34,33,33] / [72,26,2], "In this example" | Invented probabilities with no "made-up" label; an untrained model is not near-uniform over rain/street/toast (these are renormalised from 3 candidates). | Illustrative data. | "Made-up numbers for illustration" | high |
| EVERYDAY-6 | Medium | everyday/index.html:106 | "Check live weather tool" | Checkbox says "live" but the report is canned ("works offline"); copy also says "Give the assistant a weather report" though the app, not user, runs the tool and feeds the result back. | everyday.js:167-171 | "Use a weather tool (practice report)"; "The assistant asks a weather app, which sends a report back" | high |
| EVERYDAY-7 | Medium | everyday/everyday.js:196-203 | pin labels 'sampler: picking the next word', 'head: a guess for every piece' | Sampler picks a token (piece), not a word; page elsewhere insists on "piece". "Guess for every piece" ambiguous (every vocabulary piece vs input piece). | Beat 5 text itself: "picks a piece"; "each tap adds a whole word" | 'picking the next piece'; 'a score for every piece in the box' | med |
| EVERYDAY-8 | Medium | everyday/tour.js:8-11; index.html:27,33 | "Five beats · Four minutes"; "Beat 1 · 45 seconds" | Tour built from word counts plays ~2:38 at 1x (open 12.7s, beats 24/29/32/32/28 s) while page and stepper promise 4 min and 45-55 s per beat. Button reads "Play tour · 2:38" next to "Start · 4 min". | Computed from copy at 2.7 wps + 0.35 s/sentence + move/dwell. | State "about 3 minutes with the tour, 4 with the demos" | med |
| EVERYDAY-9 | Medium | everyday/everyday.js:191, tour narration | "Pick an underlined word." / "Pick a phrase." / "Pick a subject" | Narration reads interactive instructions while the tour auto-scrolls and performs none of them; spoken text plays over beats where the 3D scene shows other things (5d sparse/compressed attention "earlier words, summed up", "the last few words" appear in the second half of Beat 3 but copy never mentions them). | TIMELINE 'ev-clues' 5c,5d; PLAIN_LABELS blocks/window/indexer | In tour mode narrate what the screen shows | med |
| EVERYDAY-10 | Low | everyday/index.html:28 | "How AI Writes One Word" | Title says word; beat 1-2 say piece. Beat 5 admits "each tap adds a whole word" but a learner still equates word=token. | | "One Piece at a Time" or note "pieces are often not whole words" | med |
| EVERYDAY-11 | Low | everyday/index.html:62 | "Every miss nudges its future guesses." | Misses nudge the model's weights, which changes later guesses; fine but "hiding... real text" omits that this is done on enormous amounts of text and later stages teach it to chat; learner may think this practice alone makes an assistant. | | add "Later practice teaches it to answer as an assistant" | low |

(Screenshots in C:/tmp/otx-review/everyday/ d-0..5.png, m-0..5.png; no console errors on load, desktop or phone.)

---

### Observatory review (slug: observatory)

Snapshot: C:/tmp/otx-snapshot @ 70c15ff. Scope: shared/obs-core.html, micro-labs.js (+test), concept-links.js, concept-map.js, real-traces.js/bpe-merges.js headers; spot-check of journey-tour STOPS.
Primary sources checked: DeepSeek-V4-Pro config.json, HF model card, inference/model.py, arXiv 2606.19348 (first ~100K chars only).

#### Scorecard
1. Factual accuracy 4 - every record's V4 numbers match config/card (7,168; 61; 6 of 384 + 1; 3072; hash 3; 129,280; 33T; 27%/10%; benchmark trio); misses are conflations (FP4 in pretraining, GB200 printed as the cluster).
2. Math & numbers 4 - all lab formulas recomputed and correct (roofline 4.213 PF/s, 138/144 drops, 5.02 MB/token, 20.6 s recompute); the 320 ms/64K chunk and 10 vs 5 PF/s switch are inconsistencies.
3. Imagery & diagram fidelity 4 - labels/counts right (24x16 bank, 4 streams, HCA thinner than CSA); CSA/HCA shown as a toggle though layers interleave; "1:1" claim; some board text overprints.
4. Visual appeal & craft 4 - polished desktop; mobile labels overlap the tower and top bar clips.
5. Narration-screen agreement 4 - no narration in scope; Observatory agrees with tour text except TR-3 FP4 wording.
6. Pedagogy & clarity 4 - disclosures are careful; toy labs (RoPE single frequency, cache tiles) under-labeled.
7. Cross-path consistency 3 - TR-3 vs tour stop 6 (FP4), README vs real-traces model, GOALS "31 assemblies", sat vs Paris.
8. Sourcing & labeling 4 - real vs illustrative well marked (granite trace, truncated merges, toy MLA); shared/README stale on trace model.
9. Interactive / lab correctness 4 - BPE matches 52 golden cases (0 mismatches); code consistent; test expectations are right except they encode the questionable 320 ms and dense-compute decode.
10. Accessibility 3 - aria-valuetext, text view, reduced-motion present (rm=1); low-contrast silkscreen text; not audited beyond screenshots.
11. Copy quality 4 - clean; minor label wording.

Severity counts: Critical 0, High 0, Medium 7, Low 11 (OBSERVATORY-5 original row superseded by 5 revised).
Unverified: V4 context schedule 4K->16K->64K->1M and sparse attention from 64K (report body past 100K chars not read); the real id 11111 for " Paris" (only the repo's golden file, not tokenizer.json); NVLink-C2C topology; GRPO KL in V4; effort values low/high/max; the sampler card values.


#### Findings (appended as confirmed)

| ID | Sev | file:line | Quoted text | What is wrong | Evidence | Suggested wording | Conf |
|---|---|---|---|---|---|---|---|
| OBSERVATORY-1 | Medium | shared/README.md (real-traces row) vs shared/real-traces.js:2-3 | README: "Measured router decisions from an open MoE (DeepSeek-V2-Lite: 64 routed + 2 shared experts, top-6)" | The shipped file is ibm-granite/granite-3.1-3b-a800m-base @ d4dd87a, 40 routed + 0 shared, top-8. README is stale (drift). The file header itself is labeled correctly "NOT DeepSeek-V4-Pro". Note the shipped trace is top-8, which the lab's "Top-k" note prints from data, so UI is fine. | real-traces.js lines 2-3 | Update README to Granite 3.1 3B-A800M, 40 routed, top-8 | high |
| OBSERVATORY-2 | Medium | shared/micro-labs.js:674-691 (pdSchedule/pdLab) | "64K chunk (320 ms)" | 320 ms for a 64K-token prefill chunk contradicts the lab's own compute model: 2 x 49e9 x 65,536 / 5e15 = 1.28 s (recompute row uses the same constants). Labeled "idealized" but 4x faster than its own roofline. | arithmetic: 2*49e9*65536=6.42e15 FLOP; /5e15 = 1.28 s | Use a 1.3 s chunk (stall 1,298 ms) or a smaller chunk (16K ~ 320 ms) | med |
| OBSERVATORY-3 | Low | shared/micro-labs.js:~137, kv note | "serves the superchip's two GPUs over one 900 GB/s NVLink-C2C link, so 256 GB/s each" | 256 GB/s is LPDDR5X 512/2, correct as a bound; but each GPU has its own C2C link and 900 GB/s is bidirectional total (450 per direction). "one link" is unverified/likely wrong. | NVIDIA GB200 datasheet (verify) | "LPDDR5X (512 GB/s) is shared by the superchip's two GPUs, so about 256 GB/s each when both fetch" | low |
| OBSERVATORY-4 | Medium | shared/obs-core.html (TR-3 record, ~line 1350-1362) | keyFact "33T tokens · Muon + AdamW · FP8 training, FP4 experts (QAT)"; sub "FP8 Training, FP4 Experts" under Pretraining | Places FP4 expert QAT in the pretraining record. V4 report: base model is FP8 mixed-precision pretrained; "during the post-training stage, we incorporate FP4 quantization-aware training for MoE expert weights and the indexer QK path". Learner would retain "pretrained in FP4". | arXiv 2606.19348 intro; HF model card ("base model uses FP8 mixed precision; released weights FP4 experts") | "33T tokens · Muon + AdamW · FP8 mixed precision (FP4 expert QAT comes in post-training)" | high |
| OBSERVATORY-5 | Medium | shared/obs-core.html (MD-2g record, ~line 1548) | "Scores each routed expert with sqrt(softplus) affinity and activates the top 6 of 384 for this token" | Omits that the first layers use hash routing (config num_hash_layers: 3; report: initial MoE blocks use Hash routing), so "top-6 learned routing" is not true of every layer, while the component drawn is "Stack x61". | HF config.json num_hash_layers=3; report intro | add "(except the first 3 layers, which route by token-id hash)" | med |
| OBSERVATORY-6 | Low | shared/obs-core.html MD-2e shortLabel 'Merge Bus 1' | shortLabel "Merge Bus 1" | Streams are mixed, not merged, at each layer; merge 4x7168 -> 7168 happens once at the head (MD-3). Title is correct; label can mislead. | check-facts pins MD-3 merge | "mHC Update 1" | low |
| OBSERVATORY-4b | Medium | shared/obs-core.html LABEL_META TR-3 (~line 5057) | sub: "MUON · FP4 + FP8" on the Pretraining label; TR-3 sub "FP8 Training, FP4 Experts" | Same conflation as OBSERVATORY-4 on the projected label. | as above | "MUON · FP8 (FP4 QAT later)" | high |
| OBSERVATORY-5 (revised) | Low | obs-core.html MD-2g record | "activates the top 6 of 384 for this token" | MD-2h/MD-2i do disclose "first 3 layers Hash-routed"; MD-2g itself does not. Config num_hash_layers 3 and reference model.py (tid2eid table by token id, no bias) confirm. Downgraded from Medium. | HF config.json, inference/model.py | add "learned top-6 from layer 4 on; layers 1-3 hash by token id" | med |
| OBSERVATORY-7 | Medium | shared/obs-core.html LABEL_META MD-2d (~line 5069) | sub: "10% KV · HBM3E" | Bare "10% KV" drops the baseline. 10% is V4-Pro vs DeepSeek-V3.2 KV cache at 1M context, not 10% of anything on this component. | arXiv 2606.19348 abstract/intro; HF card | "10% OF V3.2 KV @ 1M" | high |
| OBSERVATORY-8 | Medium | shared/obs-core.html board texture ~line 2430+2423+4720 (drawZoneBox INFRA) | 'INFRA // GB200 NVL72' / 'TR-7 · 5D SHARDING + MUON' and MAJOR_ZONES Z-INFRA title 'GPU Cluster (GB200 NVL72)', 'TR-7 · GB200 NVL72 RACKS' | Printed/projected labels state GB200 NVL72 as the training cluster and "5D sharding + Muon" as infra, but the TR-7 record says the rack is "an example ... not named in the V4 paper" and parallelism axes are generic. Muon is an optimizer, not infrastructure. Labels contradict the disclosure. | TR-7 keyFact in same file; glossary entry says "not a statement of what any model used" | "EXAMPLE RACK // GB200 NVL72", "TR-7 · GENERIC PARALLELISM AXES" | high |
| OBSERVATORY-9 | Low | obs-core.html title block ~line 4770 | "SCALE 1:1 ARCHITECTURE" | Schematic of 31 stylised components; nothing is 1:1 to the model. | n/a | "SCHEMATIC, NOT TO SCALE" | high |
| OBSERVATORY-10 | Low | obs-core.html LABEL_META TR-2 / floorTags TR-2 | "129K BPE + VIT", "BPE LEXER + VIT" | Label advertises a ViT while record states V4-Pro is text-only and skips that branch; vocab is 129,280 = 129.3K. | TR-2 narrative; config vocab_size 129280 | "129K BPE (ViT branch: other models)" | med |
| OBSERVATORY-11 | Low | obs-core.html drawTrace ~line 4745 | 'NEW REQ (PREFIX HIT)' | Always asserts a hit; the IN-11 record says reuse only when an eligible matching prefix exists. | IN-11 doing text | 'NEW REQ (PREFIX HIT IF ELIGIBLE)' | med |
| OBSERVATORY-12 | Medium | shared/micro-labs.js roofline() ~line 113-130, roofLab note ~line 770 | "GB200: dense NVFP4 10 PFLOP/s ..." (dense mode) vs "EP assumes a 5 PF/s FP4xFP8 compute ceiling" | The dense reference uses the 10 PF/s FP4xFP4 peak while charging FP4 weights with BF16 activation traffic (4 d rows bytes); FP4 x BF16 cannot reach the FP4 tensor peak. Moving the EP slider from 1 to 2 GPUs halves the roof (10 -> 5 PF/s, ridge 1250 -> 625) purely from a modeling switch, not because of EP. Disclosed only in a small note. | roofline(4096,1,1).peakPflops=10 ridge=1250; roofline(4096,1,2).peakPflops=5 ridge=625 (run in node) | Use the same 5 PF/s FP4xFP8 ceiling in both modes, or label the dense curve "FP4xFP4 peak, activations assumed FP4" | med |
| OBSERVATORY-13 | Low | shared/micro-labs.js cacheLab ~line 660 | "Tiles stand for blocks of a 16K-token prompt." | Tiles are labelled with 20 individual words ('You', 'are', ...) and the lab says "Edit the first token", so the tile/block/token meaning is mixed; hit rate 19/20 = 95% and TTFT 267/1920 ms are illustrative (labelled). | prefixCache() output | "Tiles are 20 equal blocks of a long prompt; the words are only labels." | med |
| OBSERVATORY-14 | Low | shared/micro-labs.js ropeLab ~line 520 | "Position is a rotation, so only the gap between two tokens matters." / q·k = cos((m-n)·15°) | Single-frequency, q=k=(1,0) toy: real RoPE rotates many 2-D pairs at geometric frequencies (V4: 64 rope dims, theta 160,000 + YaRN) and q/k are learned, so the score is not cos(gap). Toy not labeled "one frequency". | config.json qk_rope_head_dim 64, compress_rope_theta 160000 | add "one of 32 frequency pairs; real q, k are learned vectors" | med |
| OBSERVATORY-15 | Low | shared/micro-labs.js roofLab try-this | "Raise the batch size and watch the decode square climb toward the roof." | Single-GEMM model has no attention/KV-cache read traffic, which dominates real long-context decode; so decode becomes "compute-bound" at batch 1024 (test asserts it) where real V4 decode at long context stays memory/comm bound. Note says "1 GPU models a 7,168^2 GEMM" but not that KV reads are omitted. | roofline(4096,1024).decode.bound === 'compute' (tools/micro-labs.test.cjs:150) | append "attention and KV-cache reads are not modeled" | med |
| OBSERVATORY-16 | Low | shared/concept-links.js GOALS (~line 24) | { name: 'Deep Dive', page: 'reader', time: '20+ min · 31 assemblies' } | The Reader is "12 stages" (PAGES.reader.sub); "31 assemblies" is the Observatory. Drift between the two tables in the same file. | PAGES.reader sub '12 stages', PAGES.obs '31-part 3D studio' | "20+ min · 12 stages" | med |
| OBSERVATORY-17 | Low | shared/concept-links.js FORMAT_INFO; journey-tour STOPS[2] | tour/story/obs follow "sat", reader/swiss/beamline follow "Paris"; journey-tour stop 2 "our token is ' sat'" while BPE lab opens on "is in Paris." and README/BPE says " Paris"=11111 | Two tracked tokens across the suite; the shared BPE lab (used at tour stop 3-4) shows Paris, not sat. Real ID of " sat" is 3825 (golden). Confusing but by design. | tools/bpe-golden.json | prefill the lab with "The cat sat" on journey pages | low |

---

### Verification (adversarial)

#### 1. Context schedule 4K->16K->64K->1M; sparse attention from 64K — CONFIRMED
Paper 4.2.2: "The training starts with a sequence length of 4K, and we gradually extend the training sequence length to 16K, 64K, and 1M... we first warmup the model with dense attention for the first 1T tokens, and introduce sparse attention at the sequence length of 64K". Pro: same 4K->16K->64K->1M, "starts with a longer stage of dense attention". Caveat: dense warmup is the first 1T tokens (Flash), so "sparse from 64K" is true but also "after dense warm-up"; a short lightning-indexer warm-up precedes it.
https://arxiv.org/html/2606.19348 (sec 4.2.2)

#### 2. V4 GRPO KL penalty — UNSETTLED (paper gives no objective; "KL anchor" unsupported by V4 paper)
Sec 5.1.1: "we implemented the Group Relative Policy Optimization (GRPO) algorithm, maintaining hyper-parameters closely aligned with our prior research (DeepSeek-AI 2025a,b)". No GRPO objective, no KL term, no reference-model KL for RL. The only KL in the paper is the reverse KL in the OPD stage (Eq. 29, L_OPD = sum w_i D_KL(pi_theta || pi_Ei)), a different stage (student vs. teacher experts). Do not label the per-domain GRPO as having a "KL anchor" as a V4 fact; it can only be cited as "inherited from V3.2/R1 GRPO". "reference models" appear only in the QAT sentence (post-training QAT for "teacher and reference models").
https://arxiv.org/html/2606.19348 (5.1.1, 5.1.2, 5.2.1)

#### 3. FP8 pretraining; AdamW groups
- FP8 pretraining — UNSETTLED (leans supported). Paper never states the pretraining precision in a sentence. Evidence: HF model card lists Pro-Base as "FP8 Mixed" and Pro as "FP4 + FP8 Mixed" ("MoE expert parameters use FP4 precision; most other parameters use FP8"); paper 5.2.1 refers to "the existing FP8 training framework" and FP32 master weights; routed experts are FP4 only via post-training QAT. Safe wording: "FP8-mixed weights/framework"; do not say experts are FP8 in the release or FP4 in pretraining.
  https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro ; https://arxiv.org/html/2606.19348
- AdamW groups — CONFIRMED. Sec 2.4: "We maintain the AdamW optimizer for the embedding module, the prediction head module, the static biases and gating factors of mHC modules, and the weights of all RMSNorm modules. All other modules are updated with Muon." (Sec 4.2.2 Flash lists only embedding, head, RMSNorm; 2.4 is the fuller list.) AdamW b1 0.9, b2 0.95, eps 1e-20, wd 0.1; Muon momentum 0.95, wd 0.1.
  https://arxiv.org/html/2606.19348

#### 4. V4-Pro config — CONFIRMED
config.json: num_key_value_heads = 1, head_dim = 512, num_attention_heads 128, num_hash_layers = 3, hidden 7168, 61 layers, 384 routed + 1 shared, 6 per token, moe intermediate 3072, sliding window 128, index_top_k 1024, q_lora_rank 1536, vocab 129,280, max pos 1,048,576, YaRN factor 16 (orig 65,536). So "128 heads each with own K/V projections" is wrong (1 KV head; MQA-style, K=V shared). Paper 2.1/3: "use the Hash routing strategy for the first 3 MoE layers" ("determines the target experts of each token according to a predefined hash function with regard to the input token ID") => READER-9 right: not all layers are router-scored (3 hash, 58 learned). (Paper text: "MoE layers in all Transformer blocks", i.e. no dense FFN.)
https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro/raw/main/config.json ; https://arxiv.org/html/2606.19348

#### 5. V4-Pro text-only — CONFIRMED (text-only; no image patch input)
Model card: "two strong Mixture-of-Experts (MoE) language models"; config arch DeepseekV4ForCausalLM; paper conclusion: "We are also working on incorporating multimodal capabilities to our models" (i.e. not present). No vision encoder/patch input anywhere. Image patches in STORY-1/BEAMLINE-4 are not V4 facts.
https://arxiv.org/html/2606.19348 ; https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro

#### 9. Granite trace — CONFIRMED (matches EVERYDAY-3)
real-traces.js header: ibm-granite/granite-3.1-3b-a800m-base @ d4dd87a, 40 routed + 0 shared, top-8, numLayers 32. HF config.json: num_local_experts 40, num_experts_per_tok 8, num_hidden_layers 32, hidden 1536, 24 heads/8 KV, vocab 49152. Card title "Granite-3.1-3B-A800M-Base" (pretrained base, not instruct; instruct is a separate repo). The header's own caveat (not V4; V4-Pro 384 experts, 61 layers) is also right. Note: 3B total / 800M active; router is softmax top-8 (no shared expert), unlike V4's sqrtsoftplus + shared.
https://huggingface.co/ibm-granite/granite-3.1-3b-a800m-base (raw/main/config.json)

#### 6. Claude Fable 5.2 thinking / pricing
- "always thinks first" — REFUTED (as narrated). Thinking docs: "At every level, Claude determines for each request whether to think. In a tool-use loop, the first request after new user input typically carries most of the reasoning, and follow-up requests that only process tool results can skip thinking". Models page lists Fable 5.2 thinking as "Adaptive (always on)" (cannot be disabled; default effort high) and the type "between_tools" "turns off up-front thinking". So the model decides per request whether/how much; "always on" means the mode cannot be switched off, not that every turn thinks. Also low/medium "might skip thinking for simple queries".
  https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost ; https://platform.claude.com/docs/en/about-claude/models/overview ; (the adaptive-thinking URL 307-redirects to the first)
- Default thinking.display "omitted" for Fable 5.2 — CONFIRMED: "Their text is empty at the default thinking.display of "omitted"" (Prompting Claude Fable 5.2 page; progress-update blocks between tool calls; "summarized"/"updates" are opt-in; billing unchanged, full thinking tokens billed). Page was not able to show whether other models share the default; the claim is confirmed for Fable 5.2 specifically.
  https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2
- Cache read $0.20 vs $8 input — CONFIRMED: Fable 5.2 input $8/MTok, output $40, 5m write $10, 1h write $16, cache hits $0.20/MTok (0.025x). (Fable 5.1 hit = $0.25; Opus 5.5 hit $0.20 on $4 input.)
  https://platform.claude.com/docs/en/about-claude/pricing

#### 7. Tokenizer conflation — Claude/DeepSeek: NO source links them; page conflates (CONFIRMED defect)
Source: token-counting docs: "Claude Fable 5.2 ... share the tokenizer introduced with Claude Opus 4.7"; "Claude 4.7 and later models ... use a newer tokenizer" (~30% more tokens). Nothing says Claude uses DeepSeek's tokenizer/vocab; DeepSeek-V4 vocab is 129,280 (config.json). Both are proprietary/different, so ID 11111 for " Paris" cannot carry from DeepSeek to a Claude request. https://platform.claude.com/docs/en/build-with-claude/token-counting
Hits (snapshot, file:line):
- end-to-end-swiss/index.html:405 `ID 11111 (DeepSeek-V4)` (stage 2, fine in itself)
- end-to-end-swiss/index.html:496,500 BPE explainer + `# [278, 295, 11111, 16] DeepSeek-V4-Pro IDs` (fine, labeled)
- end-to-end-swiss/index.html:701-702 "6.3 The same tokenizer" / "cut by the tokenizer used in training, so Paris gets the same ID it had in stage 2." (CONFLATION)
- end-to-end-swiss/index.html:739 `h = E[11111]  # float[7168]` (DeepSeek embedding; consistent only if the serving model is V4)
- end-to-end-swiss/index.html:1030 TOC "Same tokenizer. Cache check."; :1095 narration manifest "cut by the same tokenizer"; :1111 `token · ID 11111`; :1833 `ID 11111 (DeepSeek-V4)`; :2007 'same tokenizer as training'; :2010 'same ID as in stage 2'; :2088 `E[11111] -> float[7,168]`
- end-to-end-beamline/index.html:282 spec table lists vocab 129,280 (DeepSeek-V4), "Fable 5.2 tokenizer: introduced with Opus 4.7", and `ID of " Paris" 11111 (DeepSeek-V4)` side by side (self-contradictory: two tokenizers, one ID)
- end-to-end-beamline/index.html:402 "tokenized with the same vocabulary used in training, so Paris gets the same ID it had in the corpus"
- end-to-end-beamline/index.html:561 `" Paris" has the same ID as in the prompt, space included` (this one is within one model's own output vs prompt; OK only if prompt and reply use the same tokenizer, which is true within a model)
- end-to-end-beamline/index.html:626 (embedded narration-data) "tokenized with the same vocabulary as training. / Paris gets the same ID it had..."
- end-to-end-beamline/narration-script.json:27 (clip 4b) same sentence; :11 (clip 1c) "one piece, one integer ID" (neutral)
Note also: " Paris"=11111 itself is documented elsewhere as an illustrative, trimmed-merges ID (project memory), so even for DeepSeek it is illustrative.

#### 8. MoE specialization by topic — mostly REFUTES topic teams (travel/cooking/music); supports token/syntax-level
- Mixtral paper Sec 5 (Routing analysis): "Surprisingly, we do not observe obvious patterns in the assignment of experts based on the topic. For instance, at all layers, the distribution of expert assignment is very similar for ArXiv papers, for biology (PubMed Abstracts), and for Philosophy (PhilPapers)"; router shows "structured syntactic behavior" (e.g. 'self' in Python, 'Question' in English routed to the same expert). https://arxiv.org/abs/2401.04088
- OLMoE Sec 5: experts show "domain and vocabulary specialization" (coarse domains such as code/arXiv/GitHub; and specific token IDs), but Mixtral "exhibits little domain specialization" (hypothesis: upcycling from Mistral). Coarse domains, not topics like travel/cooking/music. https://arxiv.org/abs/2409.02060
- Net: subject-named teams (travel/cooking/music) are not supported by any source; real routing is per token per layer, token/syntax-level with some coarse domain skew in from-scratch models. Verdict for EVERYDAY-2: REFUTED as a literal claim; UNSETTLED only for DeepSeekMoE (not fetched; its claim is about fine-grained expert specialization via ablation, not named topics).

## Suspects settled (2026-12-05)

Checked against primary sources: arXiv 2606.19348 (HTML), the DeepSeek-V4-Pro model card and
config.json, and Anthropic's API docs. This settles the "unverified" notes above.

- **Context schedule: confirmed.** Paper Sec. 4.2.2 gives 4K -> 16K -> 64K -> 1M. Sparse attention
  starts at 64K for V4-Flash, and the paper says V4-Pro uses "the same" strategy after a longer
  dense stage. config.json has YaRN factor 16 over 65,536, which gives 1,048,576.
- **Gate scores: confirmed for Max mode.** The card's "Comparison across Modes" table and the
  paper's Table 7 give SWE-bench Verified (Resolved) 80.6 and MRCR 1M (MMR) 83.5. These are now
  cited on the sources page, and the drawing uses the full benchmark names.
- **GRPO KL: not stated.** Sec. 5.1.1 names GRPO, with settings "closely aligned" to DeepSeek's
  earlier work, and says nothing about a KL term. That earlier GRPO did include one. The only
  explicit KL in the report is the reverse KL of on-policy distillation. Site copy now says
  "unstated for V4's GRPO", not "states none".
- **Anthropic claims: confirmed.**
  - Fable 5.2 costs $8 / $40 per MTok. Cache reads are $0.20, and a 5-minute write is $10
    (1.25x input).
  - The minimum cacheable prefix is 512 tokens, and output is capped at 128K.
  - Compaction is beta and opt-in, with a 150K default trigger.
  - Effort levels are low, medium, high, xhigh and max.
  - The 3D price labels now carry "Fable 5.2, Nov 2026", and the compaction label says opt-in.
- **Re-record queued:** deep/3c is in `pendingRerecord`. Proposed spoken line, replacing
  "A K L penalty to the frozen reference model, the outline on the left, discourages drift.":
  "In RLHF-style training, a K L penalty to the frozen reference model, the outline on the left,
  discourages drift. V4's report doesn't say whether its GRPO runs use one."
