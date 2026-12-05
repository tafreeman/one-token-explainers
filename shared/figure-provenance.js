/* Provenance for every figure the three paths show: is what you see published, or drawn to teach?
   Each figure gets one kind (published, mixed, illustrative) and a one-line note. Notes use model-spec
   placeholders such as {layers} or {experts.routed}, so a new model updates them with the spec.
   Classic UMD script: window.OneTokenProvenance over HTTP and file://, or require() in node --test. */
(function (root) {
  'use strict';

  const KINDS = Object.freeze({
    published: Object.freeze({
      label: 'Published',
      title: 'The numbers in this figure come from the DeepSeek-V4 paper, its config, or a cited spec.'
    }),
    mixed: Object.freeze({
      label: 'Published + example',
      title: 'Structure and counts are published; the example values are drawn to teach.'
    }),
    illustrative: Object.freeze({
      label: 'Illustrative',
      title: 'A teaching example or deployment choice, not a measurement of DeepSeek’s service.'
    })
  });

  // drawings: 2D chapter drawings (ch1–ch6), the release gate, and the bridges between chapters.
  // steps: 3D Diagram views by lesson step id. spatial: 3D Spatial beats by beat id. studio: Studio beats by id.
  const FIGURES = {
    drawings: {
      ch1:    { kind: 'mixed', note: 'Published: 33T-token corpus, {vocab|fmt}-token vocabulary · Illustrative: IDs 4182, 287' },
      ch2:    { kind: 'mixed', note: 'Published: {layers} layers, Muon + AdamW, FP8, {context} context · Illustrative: cluster, loss' },
      ch3:    { kind: 'mixed', note: 'Published: SFT, GRPO, on-policy distillation · Illustrative: group of 8, pass/fail marks' },
      ch4:    { kind: 'mixed', note: 'Published: {layers} layers, top-{experts.active} of {experts.routed} experts · Illustrative: which experts fire' },
      ch5:    { kind: 'mixed', note: 'Published: {layers}-layer tower · Illustrative: serving pools, TTFT 0.2 s, 180 tok/s' },
      ch6:    { kind: 'mixed', note: 'Published: tool_use stop and the tool loop (API docs) · Illustrative: the cache hit' },
      gate:   { kind: 'mixed', note: 'Published: V4-Pro Think Max reported scores · Illustrative: gate, sign-off, red-team' },
      b0t:    { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      bt1:    { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      b12:    { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      b23:    { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      b34:    { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      br4:    { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      b45:    { kind: 'mixed', note: 'Published: {layers}-layer tower · Illustrative: the request-to-reply picture' },
      b56:    { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      b67:    { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' }
    },
    steps: {
      '1.1':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '1.2':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '1.3':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '2.1':  { kind: 'mixed', note: 'Published: byte-level BPE · Illustrative: where the word pieces split' },
      '2.2':  { kind: 'published', note: 'Published: {vocab|fmt}-token vocabulary, “ Paris” = ID 11111' },
      '2.3':  { kind: 'illustrative', note: 'Illustrative: an image-patch path, not a published V4 design' },
      '3.1':  { kind: 'mixed', note: 'Published: {layers}-layer tower, causal mask · Illustrative: the accelerator cluster' },
      '3.2':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '3.3':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '3.4':  { kind: 'published', note: 'Published: {context}-token context, reached by stretching in stages' },
      '4.1':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '4.2':  { kind: 'mixed', note: 'Published: GRPO scores a group of attempts · Illustrative: group of 8, which pass' },
      '4.3':  { kind: 'illustrative', note: 'Illustrative: RLHF-style principles and KL leash, not V4’s stated recipe' },
      '4.4':  { kind: 'mixed', note: 'Published: SFT, GRPO, distillation · Illustrative: KL leash, unstated for V4’s GRPO' },
      '5.1':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '5.2':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '5.3':  { kind: 'mixed', note: 'Published: a refusal stop reason (API docs) · Illustrative: where classifiers sit' },
      '6.1':  { kind: 'mixed', note: 'Published: tools, system and messages request parts · Illustrative: their sizes' },
      '6.2':  { kind: 'published', note: 'Published: render order tools → system → messages, which is the cache order' },
      '6.3':  { kind: 'mixed', note: 'Published: each model has its own fixed tokenizer · Illustrative: the pieces' },
      '6.4':  { kind: 'mixed', note: 'Published: cache read and write pricing (API docs) · Illustrative: the hit and miss' },
      '7.1':  { kind: 'published', note: 'Published: {vocab|fmt} × {width|fmt} embedding table, one row per token' },
      '7.2':  { kind: 'published', note: 'Published: compressed attention, {window}-token local window, causal mask' },
      '7.3':  { kind: 'mixed', note: 'Published: top-{experts.active} of {experts.routed} + {experts.shared} shared expert · Illustrative: which experts fire' },
      '7.4':  { kind: 'published', note: 'Published: {streams}-stream mHC residual across {layers} layers' },
      '7.5':  { kind: 'mixed', note: 'Published: {vocab|fmt} logits, MTP head · Illustrative: p(“ right”) = 0.31' },
      '8.1':  { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '8.2':  { kind: 'mixed', note: 'Published: compressed + local KV cache · Illustrative: the dense-cache comparison' },
      '8.3':  { kind: 'illustrative', note: 'Illustrative: continuous batching; real schedulers are not published' },
      '9.1':  { kind: 'illustrative', note: 'Illustrative: thinking length per effort level' },
      '9.2':  { kind: 'mixed', note: 'Published: reasoning returned encrypted or summarized · Illustrative: the steps' },
      '9.3':  { kind: 'illustrative', note: 'Illustrative: the model picks get_weather in an example scenario' },
      '10.1': { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '10.2': { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '10.3': { kind: 'mixed', note: 'Published: speculative decoding with the MTP head · Illustrative: the draft layout' },
      '10.4': { kind: 'mixed', note: 'Published: “Paris” without a space has another ID · Illustrative: tool-call pieces' },
      '11.1': { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '11.2': { kind: 'published', note: 'Published: SSE content_block_delta events (API docs)' },
      '11.3': { kind: 'published', note: 'Published: tool_use and refusal stop reasons (API docs)' },
      '12.1': { kind: 'mixed', note: 'Published: your app runs the tool · Illustrative: the tool_result values' },
      '12.2': { kind: 'mixed', note: 'Published: cache read and write pricing (API docs) · Illustrative: the hit and miss' },
      '12.3': { kind: 'mixed', note: 'Published: end_turn stop reason · Illustrative: the answer text' },
      '12.4': { kind: 'mixed', note: 'Published: opt-in compaction into a summary · Illustrative: the session drawn' }
    },
    spatial: {
      p1:   { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      p2:   { kind: 'mixed', note: 'Published: {layers}-layer tower · Illustrative: the cluster and training flow' },
      p3:   { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      p4:   { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      p5:   { kind: 'mixed', note: 'Published: {layers}-layer tower, KV cache · Illustrative: one token’s path' },
      p6:   { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      p7:   { kind: 'illustrative', note: 'Illustrative: concept picture, no numbers stated' },
      '7e': { kind: 'illustrative', note: 'Illustrative: the whole journey, drawn as a concept picture' }
    },
    // studio: 3D Studio engine beats by beat id (Story chapter 4 bands and Deep 5a-5g).
    studio: {
      embed:      { kind: 'mixed', note: 'Published: {vocab|fmt} × {width|fmt} embedding table, real token ID · Illustrative: vector values' },
      attend:     { kind: 'mixed', note: 'Published: causal mask, {window}-token local window · Illustrative: attention weights' },
      compressed: { kind: 'mixed', note: 'Published: compressed blocks + an exact {window}-token window · Illustrative: the blocks drawn' },
      residual:   { kind: 'mixed', note: 'Published: {streams}-stream mHC residual across {layers} layers · Illustrative: stream values' },
      route:      { kind: 'mixed', note: 'Published: top-{experts.active} of {experts.routed} + {experts.shared} shared expert · Illustrative: which experts fire' },
      stack:      { kind: 'published', note: 'Published: the {layers}-layer tower, one layer after another' },
      predict:    { kind: 'mixed', note: 'Published: {vocab|fmt} logits, then a softmax · Illustrative: the vocabulary scores' },
      frozen:     { kind: 'mixed', note: 'Published: weights are fixed once training ends · Illustrative: the tower drawn at rest' }
    }
  };

  const deepFreeze = (o) => { Object.values(o).forEach((v) => { if (v && typeof v === 'object') deepFreeze(v); }); return Object.freeze(o); };
  deepFreeze(FIGURES);

  const NOTE_MAX = 90;
  // A Story band stop shows a chapter drawing and a 3D step together. If their kinds differ the whole is mixed;
  // the note is the step's when it states published facts, else the drawing's (a concept-only step adds none).
  function combine(drawing, band) {
    if (!drawing || !band) return drawing || band;
    if (drawing.kind === band.kind) return band;
    return { kind: 'mixed', note: band.note.startsWith('Published:') ? band.note : drawing.note };
  }

  // vis is a stop's figure descriptor as index.html builds it: { mode: '2d'|'bridge'|'3d', ch, gate, band, bridge, engine, stepId, beat }.
  function entryFor(vis) {
    if (!vis) return null;
    if (vis.mode === 'bridge') return FIGURES.drawings[vis.bridge] || null;
    if (vis.mode === '2d') {
      const drawing = FIGURES.drawings[vis.gate ? 'gate' : 'ch' + (vis.ch + 1)] || null;
      const band = vis.band
        ? (vis.band.engine === 'studio' ? FIGURES.studio[vis.band.studioBeat] : FIGURES.steps[vis.band.stepId]) || null
        : null;
      return vis.band && !band ? null : combine(drawing, band);
    }
    if (vis.mode === '3d') {
      if (vis.engine === 'studio') return FIGURES.studio[vis.studioBeat] || null;
      return (vis.engine === 'spatial' ? FIGURES.spatial[vis.beat] : FIGURES.steps[vis.stepId]) || null;
    }
    return null;
  }

  function resolve(vis, spec) {
    const e = entryFor(vis);
    if (!e || !KINDS[e.kind]) return null;
    const s = spec || (root && root.OneTokenModelSpec);
    return { kind: e.kind, label: KINDS[e.kind].label, title: KINDS[e.kind].title, note: s ? s.render(e.note) : e.note };
  }

  const api = Object.freeze({ KINDS, FIGURES, NOTE_MAX, entryFor, resolve });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OneTokenProvenance = api;
})(typeof window === 'undefined' ? null : window);
