/* Design-system token specification for One Token Explainers.
   Defines canonical tracked tokens ("sat", "Paris") and supports creating a spec for any
   arbitrary token so 2D drawings, 3D callout pins, tracks, and manifests stay in sync.
   Classic UMD script: works over HTTP, offline file://, and node --test. */
(function (root) {
  'use strict';

  const PRESETS = Object.freeze({
    sat: Object.freeze({
      key: 'sat',
      word: 'sat',
      spaced: ' sat',
      id: 3825,
      jsonId: null,
      model: 'DeepSeek-V4-Pro',
      sentence: 'The cat sat on the mat',
      words: Object.freeze(['The', 'cat', 'sat', 'on', 'the', 'mat']),
      focusIndex: 2,
      prefix: 'The cat',
      nextWord: ' on',
      alternatives: Object.freeze(['is', 'was', 'ran']),
      bpeSample: Object.freeze(['The', ' cat', ' sat', ' on']),
      bpeIds: Object.freeze([671, 7539, 3825, 377]),
      toolPrompt: 'Check my notes for “The cat sat on the mat”.'
    }),
    paris: Object.freeze({
      key: 'paris',
      word: 'Paris',
      spaced: ' Paris',
      id: 11111,
      jsonId: 51119,
      model: 'DeepSeek-V4-Pro',
      sentence: 'The Eiffel Tower is in Paris.',
      words: Object.freeze(['The', 'Eiffel', 'Tower', 'is', 'in', 'Paris']),
      focusIndex: 5,
      prefix: 'The Eiffel Tower is in',
      nextWord: '.',
      alternatives: Object.freeze(['France', 'London', 'Rome']),
      bpeSample: Object.freeze(['is', ' in', ' Paris', '.']),
      bpeIds: Object.freeze([278, 295, 11111, 16]),
      toolPrompt: "What's the weather in Paris?"
    })
  });

  function resolve(input) {
    if (!input) return PRESETS.sat;
    if (typeof input === 'string') {
      const k = input.trim().toLowerCase();
      if (Object.hasOwn(PRESETS, k)) return PRESETS[k];
      return create({ word: input.trim() });
    }
    if (input.key && Object.hasOwn(PRESETS, input.key) && Object.keys(input).length === 1) {
      return PRESETS[input.key];
    }
    return create(input);
  }

  function create(spec) {
    const rawWord = String(spec?.word || 'sat').trim() || 'sat';
    const key = rawWord.toLowerCase();
    if (Object.hasOwn(PRESETS, key) && !spec?.sentence && spec?.id == null) {
      return PRESETS[key];
    }
    const spaced = spec?.spaced != null ? String(spec.spaced) : (' ' + rawWord);
    let id = spec?.id != null ? spec.id : null;
    if (id == null && root && root.MicroLabs && typeof root.MicroLabs.tokenize === 'function') {
      const tok = root.MicroLabs.tokenize(spaced);
      if (tok && tok.ids && tok.ids.length === 1) id = tok.ids[0];
    }
    const base = Object.hasOwn(PRESETS, key) ? PRESETS[key] : PRESETS.sat;
    const sentence = spec?.sentence || `The token ${rawWord} in context`;
    return Object.freeze({
      ...base,
      ...spec,
      key,
      word: rawWord,
      spaced,
      id: id != null ? id : base.id,
      // A word the tokenizer never saw borrows a stand-in ID so layouts stay stable; labels must not present it as real.
      idKnown: spec?.idKnown != null ? Boolean(spec.idKnown) : id != null || Object.hasOwn(PRESETS, key),
      sentence
    });
  }

  // Rewrite canonical engine labels (authored against "Paris" / 11111 or "sat" / 3825) for any target token.
  function rewriteLabel(raw, target, sourceKey = 'paris') {
    if (!raw) return '';
    const dst = resolve(target);
    const src = Object.hasOwn(PRESETS, sourceKey) ? PRESETS[sourceKey] : PRESETS.paris;
    if (dst.word === src.word && dst.id === src.id) return String(raw);
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const w = esc(src.word);
    const parts = [
      `“\\s+${w}”`,
      `“${w}”`,
      `\\b${w}\\b`
    ];
    const dstId = dst.idKnown === false ? null : dst.id;
    const swapId = src.id != null && (dstId == null || String(src.id) !== String(dstId));
    if (swapId) parts.push(`\\b${esc(String(src.id))}\\b`);
    const re = new RegExp(parts.join('|'), 'g');
    return String(raw).replace(re, (m) => {
      if (m.startsWith('“')) return /^“\s+/.test(m) ? `“${dst.spaced}”` : `“${dst.word}”`;
      if (swapId && m === String(src.id)) return dstId == null ? '—' : String(dstId);
      return dst.word;
    });
  }

  function isTokenPillLabel(label, target) {
    if (!label) return false;
    const t = resolve(target);
    return label === `“${t.spaced}”` || label === `“${t.word}”` ||
      label === '“ sat”' || label === '“sat”' || label === '“ Paris”' || label === '“Paris”';
  }

  const api = Object.freeze({ PRESETS, resolve, create, rewriteLabel, isTokenPillLabel });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OneTokenSpec = api;
})(typeof window === 'undefined' ? null : window);
