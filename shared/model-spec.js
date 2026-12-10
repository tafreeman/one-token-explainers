/* Single source of truth for the model facts the lessons state: layer, expert and width counts.
   Classic script so it works over HTTP, file://, and node --test (window.OneTokenModelSpec or require).
   Engines and manifests read counts and labels from here; a new model changes this table, not a hunt.
   Narration templates that check these facts against recordings live in tools/narration-templates.mjs. */
(function (root) {
  'use strict';

  const HF = 'DeepSeek-V4-Pro Hugging Face model card and config (README citations)';
  const DATA = {
    model: { name: { value: 'DeepSeek-V4-Pro', provenance: 'documented', source: HF } },
    params: {
      total: { value: '1.6T', provenance: 'documented', source: HF + '; sources page "49B / 1.6T parameters"' },
      active: { value: '49B', provenance: 'documented', source: HF + '; sources page "49B / 1.6T parameters"' },
    },
    context: { value: '1M', provenance: 'documented', source: 'DeepSeek-V4 paper (arXiv 2606.19348); deep-details "V4-Pro stored KV at 1M"' },
    layers: { value: 61, provenance: 'documented', source: HF + '; concept-map MD-2i "Stack x61"' },
    experts: {
      routed: { value: 384, provenance: 'documented', source: HF + '; check-facts MOE_N === 384' },
      active: { value: 6, provenance: 'documented', source: HF + '; check-facts MOE_BASE_LIT has 6 slots' },
      shared: { value: 1, provenance: 'documented', source: HF + '; narration "one shared expert always runs"' },
    },
    streams: { value: 4, provenance: 'documented', source: 'DeepSeek-V4 paper (arXiv 2606.19348) mHC; check-facts NSTR = 4' },
    width: { value: 7168, provenance: 'documented', source: HF + '; check-facts "4 x 7,168 -> 7,168"' },
    vocab: { value: 129280, provenance: 'documented', source: HF + '; Reader "129,280 logits"' },
    window: { value: 128, provenance: 'documented', source: 'DeepSeek-V4 paper CSA/HCA "128-token window"' },
  };

  const isFact = (n) => n && typeof n === 'object' && 'value' in n && 'provenance' in n;
  function deepFreeze(o) {
    Object.values(o).forEach((v) => { if (v && typeof v === 'object') deepFreeze(v); });
    return Object.freeze(o);
  }

  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
    'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  // British spoken style, as recorded: "three hundred and eighty-four", "seven thousand, one hundred and sixty-eight".
  function words(n) {
    if (!Number.isInteger(n) || n < 0 || n > 999999) throw new RangeError('model-spec: cannot spell ' + n);
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + words(n % 100) : '');
    const rest = n % 1000;
    return words(Math.floor(n / 1000)) + ' thousand' + (rest ? ', ' + (rest < 100 ? 'and ' : '') + words(rest) : '');
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const FORMATS = {
    words, Words: (n) => cap(words(n)),
    fmt: (n) => n.toLocaleString('en-US'),
  };

  function create(data) {
    const spec = deepFreeze(JSON.parse(JSON.stringify(data)));
    const fact = (path) => {
      const node = String(path).split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), spec);
      if (node === undefined) throw new Error('model-spec: unknown fact "' + path + '"');
      return node;
    };
    const get = (path) => { const n = fact(path); return isFact(n) ? n.value : n; };
    const render = (template, s = api) => String(template).replace(/\{([\w.]+)(?:\|(\w+))?\}/g, (_, path, fmt) => {
      const v = s.get(path);
      if (!fmt) return String(v);
      if (!FORMATS[fmt]) throw new Error('model-spec: unknown format "' + fmt + '"');
      return FORMATS[fmt](v);
    });
    // New spec with leaf values replaced, e.g. with({ layers: 62, 'experts.routed': 256 }); provenance becomes illustrative.
    const withValues = (patch) => {
      const next = JSON.parse(JSON.stringify(data));
      Object.entries(patch).forEach(([path, value]) => {
        const node = path.split('.').reduce((o, k) => (o ? o[k] : undefined), next);
        if (!isFact(node)) throw new Error('model-spec: unknown fact "' + path + '"');
        node.value = value; node.provenance = 'illustrative';
      });
      return create(next);
    };
    const api = Object.freeze({ spec, fact, get, render, with: withValues, words });
    return api;
  }

  const api = create(DATA);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OneTokenModelSpec = api;
})(typeof window === 'undefined' ? null : window);
