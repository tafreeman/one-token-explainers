/* Pure canonical concept registry backed by shared/concept-map.js.
   Classic UMD script: works over HTTP, offline file://, and node --test with zero DOM side effects. */
(function (root) {
  'use strict';

  const map = (root && root.ConceptMap) || (typeof require === 'function' ? require('./concept-map.js') : null);
  if (!map) throw new Error('shared/concept-registry.js requires shared/concept-map.js to load first');

  const CONCEPTS = {
    'tokenization':   { lab: 'bpe',    extraLabs: [],                    phase: 'Data & Tokens',     deepStep: '2.1',  storyStop: 3  },
    'mhc-residual':   { lab: 'mix',    extraLabs: [],                    phase: 'Inside the Model',  deepStep: '7.4',  storyStop: 16 },
    'csa-hca-kv':     { lab: 'kv',     extraLabs: ['attention', 'rope'], phase: 'Inside the Model',  deepStep: '7.2',  storyStop: 15 },
    'moe-router':     { lab: 'moe',    extraLabs: [],                    phase: 'Inside the Model',  deepStep: '7.3',  storyStop: 17 },
    'prefill-decode': { lab: 'pd',     extraLabs: ['roof'],              phase: 'Serving & Tools',   deepStep: '8.1',  storyStop: 23 },
    'utf8-sse':       { lab: 'stream', extraLabs: [],                    phase: 'Serving & Tools',   deepStep: '11.1', storyStop: 26 },
    'mcp-loop':       { lab: 'cache',  extraLabs: [],                    phase: 'Serving & Tools',   deepStep: '12.2', storyStop: 30 }
  };

  for (const slug of Object.keys(CONCEPTS)) {
    const entry = map.CONCEPTS[slug];
    if (entry) {
      Object.assign(CONCEPTS[slug], {
        label: entry.label,
        obs: entry.obs.slice(),
        step: entry.step,
        button: entry.button,
        primary: entry.primary
      });
    }
  }

  const ALIASES = Object.freeze({
    'kv-cache': 'csa-hca-kv',
    'kv': 'csa-hca-kv',
    'attention': 'csa-hca-kv',
    'rope': 'csa-hca-kv',
    'bpe': 'tokenization',
    'moe': 'moe-router',
    'router': 'moe-router',
    'mhc': 'mhc-residual',
    'pd': 'prefill-decode',
    'roofline': 'prefill-decode',
    'roof': 'prefill-decode',
    'stream': 'utf8-sse',
    'sse': 'utf8-sse',
    'tools': 'mcp-loop',
    'prefix-cache': 'mcp-loop',
    'cache': 'mcp-loop',
    'training': 'mhc-residual'
  });

  function resolve(slug) {
    if (!slug) return null;
    const key = String(slug).trim().toLowerCase();
    const canonical = Object.hasOwn(CONCEPTS, key) ? key : ALIASES[key];
    return canonical ? { slug: canonical, ...CONCEPTS[canonical] } : null;
  }

  function parseConceptHash(hash) {
    const raw = String(hash || '').replace(/^#/, '');
    const m = /(?:^|&)concept=([a-z0-9-]+)/i.exec(raw);
    if (m) return resolve(m[1]);
    return resolve(raw);
  }

  const api = Object.freeze({ map, CONCEPTS, ALIASES, resolve, parseConceptHash });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ConceptRegistry = api;
})(typeof window === 'undefined' ? null : window);
