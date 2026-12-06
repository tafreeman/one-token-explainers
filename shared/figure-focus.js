/* One focal callout per beat. For each Quick/Story stop drawn on a chapter drawing, the region the narration
   is about and a short label; the stage dims the rest of the drawing around it.
   Boxes are [x, y, width, height] in the drawing's own user units (its chapterSvgs viewBox; ch4's world is
   600 × 1400), so they stay put while ch4's camera moves. Labels name a concept, never a number: numbers stay
   in the drawing, where the provenance chip covers them.
   Classic UMD script: window.OneTokenFocus over HTTP and file://, or require() in node --test. */
(function (root) {
  'use strict';

  const LABEL_MAX = 28;

  // Keyed by Journey stop index (0–29, shared by Quick and Story) and 'gate' for the release gate.
  const STOPS = {
    0: { box: [28, 28, 424, 130], label: 'sources pooled together' },
    1: { box: [118, 140, 244, 54], label: 'dedupe, filter, mix' },
    2: { box: [75, 254, 330, 52], label: 'cut into tokens' },
    3: { box: [28, 318, 320, 80], label: 'pieces become IDs' },
    4: { box: [16, 29, 258, 285], label: 'streams rise through layers' },
    5: { box: [284, 36, 180, 168], label: 'score the guess' },
    6: { box: [284, 36, 180, 190], label: 'racks of accelerators' },
    7: { box: [284, 36, 180, 170], label: 'context grows in stages' },
    8: { box: [16, 12, 232, 44], label: 'specialists: SFT, then RL' },
    9: { box: [40, 84, 268, 240], label: 'policy samples attempts' },
    10: { box: [288, 68, 192, 256], label: 'score versus group mean' },
    11: { box: [4, 106, 190, 254], label: 'student learns from teachers' },
    12: { box: [148, 1240, 304, 76], label: 'one row of the table' },
    13: { box: [100, 790, 350, 286], label: 'look back at earlier tokens' },
    14: { box: [150, 790, 430, 180], label: 'compressed attention memory' },
    15: { box: [98, 746, 240, 64], label: 'added back to the stream' },
    16: { box: [150, 490, 300, 224], label: 'router picks experts' },
    17: { box: [98, 1120, 360, 134], label: 'first layers route by hash' },
    18: { box: [150, 100, 300, 130], label: 'score for every token' },
    19: { box: [150, 10, 300, 80], label: 'scores rank continuations' },
    20: { box: [440, 800, 160, 150], label: 'cached attention state' },
    21: { box: [18, 14, 200, 96], label: 'API checks the request' },
    22: { box: [232, 50, 108, 60], label: 'continuous batching' },
    23: { box: [346, 52, 132, 58], label: 'prefill' },
    24: { box: [350, 260, 130, 60], label: 'decode' },
    25: { box: [18, 260, 330, 60], label: 'sampler, check, stream' },
    26: { box: [2, 20, 198, 80], label: 'stops with a tool call' },
    27: { box: [280, 20, 200, 80], label: 'your app runs the tool' },
    28: { box: [2, 170, 198, 160], label: 'app resends the conversation' },
    29: { box: [0, 270, 470, 90], label: 'prefill only the new part' },
    gate: { box: [344, 110, 134, 136], label: 'gate, then freeze' }
  };

  function build(stops) {
    const table = Object.freeze(Object.fromEntries(Object.entries(stops).map(([k, e]) =>
      [k, Object.freeze({ box: Object.freeze(e.box.slice()), label: String(e.label) })])));
    // vis is a stop's figure descriptor as index.html builds it: { mode, ch, si, gate, ... }.
    function entryFor(vis) {
      if (!vis || vis.mode !== '2d') return null;
      return table[vis.gate ? 'gate' : String(vis.si)] || null;
    }
    // with() returns a new table with some entries replaced, for previews and tests; it never mutates this one.
    return Object.freeze({ STOPS: table, LABEL_MAX, entryFor, with: (more) => build({ ...stops, ...more }) });
  }

  const api = build(STOPS);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OneTokenFocus = api;
})(typeof window === 'undefined' ? null : window);
