/* Local assets for the matching stops in Journey Story and Guided Tour. */
(() => {
  'use strict';

  // DeepSeek-V4 technical report §2.4, Eq. 28. On singular values the matrix
  // iteration reduces to a scalar polynomial. Show the direction before RMS rescaling.
  function muonSpectrum(input) {
    const norm = Math.hypot(...input);
    if (!norm) return input.map(() => 0);
    return input.map(value => {
      let s = value / norm;
      for (let i = 0; i < 10; i++) {
        const [a, b, c] = i < 8 ? [3.4445, -4.7750, 2.0315] : [2, -1.5, 0.5];
        s *= a + s * s * (b + c * s * s);
      }
      return s;
    });
  }

  function bars(chart, values) {
    values.forEach((value, i) => {
      const bar = chart.children[i];
      const height = value * 30;
      bar.setAttribute('y', 54 - height);
      bar.setAttribute('height', height);
    });
  }

  function barMarks(count, start, gap) {
    return Array.from({length: count}, (_, i) =>
      `<rect x="${start + gap * i}" width="9" rx="1.5" data-live/>`).join('');
  }

  // Change feedback comes from shared/micro-labs.js when it is loaded (flash, tween, live observer).
  const ML = () => (typeof window !== 'undefined' && window.MicroLabs) || {};
  const setText = (node, text) => (ML().setValue ? ML().setValue(node, text) : void (node.textContent = text));

  function optimizer() {
    const panel = document.createElement('section');
    panel.className = 'component-math optimizer';
    panel.setAttribute('aria-label', 'Muon and AdamW optimizer comparison');
    panel.innerHTML = `
      <p class="ml-try"><b>Try this</b> Switch between Raw gradient and After update and watch the bars change shape.</p>
      <div class="math-controls" role="group" aria-label="Compare optimizer updates">
        <button type="button" data-mode="raw">Raw gradient</button>
        <button type="button" data-mode="step">After update</button>
      </div>
      <div class="optimizer-pair">
        <figure>
          <figcaption><b>Muon</b>Hidden 2D weight matrices</figcaption>
          <svg viewBox="0 0 144 64" aria-hidden="true">
            <circle class="math-guide" cx="25" cy="34" r="15"/>
            <ellipse cx="25" cy="34" rx="15" ry="15"/>
            <path class="math-guide" d="M50 24H142"/>
            <text x="52" y="19">σ = 1</text>
            <g data-spectrum>${barMarks(5, 60, 16)}</g>
            <path class="math-axis" d="M50 54H142"/>
          </svg>
          <small>Five singular values</small>
        </figure>
        <figure>
          <figcaption><b>AdamW</b>Embeddings, LM head, RMSNorm gains</figcaption>
          <svg viewBox="0 0 144 64" aria-hidden="true">
            <g data-coordinates>${barMarks(6, 12, 22)}</g>
            <path class="math-axis" d="M4 54H140"/>
          </svg>
          <small>Six coordinate magnitudes</small>
        </figure>
      </div>
      <p class="math-caption" aria-live="polite"></p>
      <p class="ml-why"><b>Why it matters</b> Muon evens out hidden-matrix updates, while AdamW scales each parameter by its own history.</p>
      <small>Illustrative inputs · <a href="https://arxiv.org/html/2606.19348v1#S2.SS4">DeepSeek-V4 report §2.4</a></small>`;

    // A first-step matrix direction proportional to G. The ellipse shows the
    // cross-section along its strongest and weakest singular directions.
    const raw = [1.45, 0.82, 0.48, 0.27, 0.14];
    const orthogonal = muonSpectrum(raw);
    const gradient = [1.42, 0.32, 1.24, 0.21, 1.09, 0.48];
    const moment = [0.7, 0.28, 0.62, 0.26, 0.81, 0.36];
    const rms = [1.18, 0.40, 0.96, 0.55, 0.88, 0.48];
    const scaled = moment.map((m, i) => m / (rms[i] + 1e-8));
    const buttons = panel.querySelectorAll('button');
    const ellipse = panel.querySelector('ellipse');
    function render(mode) {
      const after = mode === 'step';
      const spectrum = after ? orthogonal : raw;
      bars(panel.querySelector('[data-spectrum]'), spectrum);
      bars(panel.querySelector('[data-coordinates]'), after ? scaled : gradient);
      ellipse.setAttribute('rx', 15 * spectrum[0]);
      ellipse.setAttribute('ry', 15 * spectrum[spectrum.length - 1]);
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      panel.querySelector('.math-caption').textContent = after
        ? 'Muon’s Newton–Schulz step brings the momentum update’s singular values near 1. AdamW scales each coordinate by its own gradient history, m̂ₖ / (√v̂ₖ + ε), before applying the step and weight decay.'
        : 'One matrix direction dominates the raw gradient, stretching the circle into an ellipse. Each AdamW bar shows the gradient magnitude of a single parameter.';
    }
    buttons.forEach(b => b.addEventListener('click', () => render(b.dataset.mode)));
    render('step');
    ML().live?.(panel);
    return panel;
  }

  // Illustrative 24-channel sampled activation slice of h in R^7168 across layers 1..61.
  function activationSlice(layer) {
    const t = Math.max(0, Math.min(1, (layer - 1) / 60));
    return Array.from({length: 24}, (_, i) => {
      const early = Math.sin(i * 1.17 + 0.4) * 0.48 + Math.cos(i * 0.53) * 0.22;
      const late = Math.cos(i * 0.85 - 1.1) * 0.65 + (i % 5 === 0 ? 0.32 : -0.18);
      return Number(Math.max(-1, Math.min(1, early * (1 - t) + late * t)).toFixed(3));
    });
  }

  // Illustrative toy attribution graph inspired by Circuit Tracer (not measured DeepSeek-V4-Pro weights).
  // Two hops: the "Eiffel Tower" feature lights a city feature, which drives a country feature.
  // Clamping the city node to c× sets the country activation; a weak direct path keeps France
  // above zero when the city is ablated. Logits were fit so Paris 1× gives France 78%,
  // 0× gives 24% and swapping in Rome gives Italy 74%.
  const STEER_TOKENS = ['France', 'Italy', 'Belgium', 'Other'];
  const STEER_PRESETS = {natural: ['Paris', 1], ablate: ['Paris', 0], amplify: ['Paris', 2], swap: ['Rome', 1]};

  function percents(weights) { // largest-remainder rounding, so the rows always sum to 100
    const total = weights.reduce((a, b) => a + b, 0), raw = weights.map(w => 100 * w / total);
    const out = raw.map(Math.floor);
    raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0])
      .slice(0, 100 - out.reduce((a, b) => a + b, 0)).forEach(([, i]) => { out[i]++; });
    return out;
  }

  function steerCircuit(mode = 'natural', clamp) {
    const key = Object.hasOwn(STEER_PRESETS, mode) ? mode : 'natural';
    const [city, preset] = STEER_PRESETS[key];
    const c = Math.max(0, Math.min(2, Number.isFinite(clamp) ? clamp : preset));
    const france = city === 'Paris' ? c : 0, italy = city === 'Rome' ? c : 0;
    const logits = [-0.773 + 2.418 * france, -1.466 + 3.038 * italy, -1.466, 0];
    const pct = percents(logits.map(Math.exp));
    // Fixed row order, so the bars grow and shrink in place while the slider moves.
    const probs = STEER_TOKENS.map((token, i) => ({token, pct: pct[i]}));
    const top = probs.reduce((m, p) => (p.pct > m.pct ? p : m)), fr = pct[0];
    const caption = city === 'Rome'
      ? (top.token === 'Italy'
        ? `Swap in “Rome” at ${c.toFixed(2)}×: the country feature now reads Italy, so the answer is “Italy” (${top.pct}%).`
        : `Swap in “Rome” at ${c.toFixed(2)}×: the Italy signal is still too weak, so “${top.token}” leads (${top.pct}%).`)
      : c === 0 ? `Ablate “Paris” (0×): only a weak direct path is left, so “France” falls to ${fr}%.`
      : c === 1 ? `Natural pass: “Eiffel Tower” lights “Paris”, which drives “France” (${fr}%).`
      : `Clamp “Paris” at ${c.toFixed(2)}×: ${c > 1 ? 'more' : 'less'} city signal reaches the country feature, so “France” is ${fr}%.`;
    const level = v => (v === 0 ? 'off' : v > 1.05 ? 'boost' : v < 0.5 ? 'dim' : 'on');
    return {
      mode: key, city, clamp: c, caption, probs, top,
      edges: {ep: city === 'Paris' && c > 0 ? 0.9 : 0.15, pf: Math.min(1, 0.9 * france), pi: Math.min(1, 0.9 * italy), ef: 0.25},
      nodes: {eiffel: 'on', paris: city === 'Rome' ? 'swap' : c === 0 ? 'off' : c > 1.05 ? 'boost' : 'on', france: france ? level(france) : 'dim', italy: italy ? level(italy) : 'dim'}
    };
  }

  function vectorDrawer(options = {}) {
    const inline = Boolean(options?.inline);
    const drawer = document.createElement(inline ? 'section' : 'details');
    drawer.className = 'component-math vector-drawer';
    drawer.innerHTML = `
      ${inline ? '' : '<summary>Inside the 7,168-Dim Streams</summary>'}
      <p>Generic interpretability schematics. No DeepSeek-V4-Pro activations or circuits are measured here.</p>
      <div class="vector-sections">
        <section>
          <h4>Linear representation &amp; superposition</h4>
          <svg viewBox="0 0 282 96" role="img" aria-label="Two active feature directions add to h, one of the token’s four 7,168-dimensional mHC residual streams. Dashed directions are inactive in this example.">
            <g transform="translate(63 76)" fill="none" stroke="currentColor">
              <path class="math-guide" d="M-46 -22L0 0L-30 15 M0 0L13 -66"/>
              <path class="math-guide" d="M58 -10L38 -55L-20 -45"/>
              <path class="vector-first" d="M0 0L58 -10l-6 -2m6 2l-5 4"/>
              <path class="vector-second" d="M0 0L-20 -45l-1 7m1 -7l6 4"/>
              <path stroke-width="2.5" d="M0 0L38 -55l-7 3m7 -3l-1 7"/>
            </g>
            <text x="106" y="22">h</text>
            <text x="15" y="27">a₂d₂</text><text x="122" y="70">a₁d₁</text>
            <text x="167" y="43">h ≈ Σᵢ aᵢdᵢ</text>
            <text x="167" y="64">h ∈ ℝ⁷¹⁶⁸</text>
          </svg>
          <p>The token travels as four 7,168-wide mHC streams. In this 2D projection of one stream, h, two active features add their directions. Sparse activity lets more than 7,168 possible features share its 7,168 coordinates, with some interference.</p>
        </section>
        <section>
          <h4>A two-layer induction head circuit</h4>
          <svg viewBox="0 0 282 88" role="img" aria-label="A previous-token head writes A at B’s position. At the repeated A, an induction head retrieves B from that position and promotes B as the next token.">
            <g fill="none" stroke-width="2">
              <path class="vector-first" d="M21 46Q42 11 64 44l-6 -2m6 2l1 -7"/>
              <path class="vector-second" d="M76 44Q122 -17 169 44l-7 -3m7 3l-1 -7"/>
              <path stroke="currentColor" d="M194 56h29l-6 -4m6 4l-6 4"/>
            </g>
            <g text-anchor="middle">
              <text x="20" y="62">[A]</text><text x="70" y="62">[B]</text>
              <text x="121" y="62">…</text><text x="175" y="62">[A]</text>
              <text x="248" y="62">[B]</text><text x="248" y="82">next</text>
              <text x="43" y="27">A</text><text x="123" y="13">B</text>
            </g>
          </svg>
          <p>An earlier head writes a trace of A at B’s position. When A appears again, a later head matches that trace and copies information about B, raising B’s next-token score.</p>
        </section>
        <section class="lens-section">
          <h4>Logit lens &amp; residual stream</h4>
          <div class="lens-source" data-lens-source hidden></div>
          <div data-lens-real hidden></div>
          <div data-lens-sim>
            <p>After “The cat”, combine the four mHC streams at the current layer, read the result through the final normalization and vocabulary head, then apply softmax. Both the 24-channel slice and probabilities are constructed examples.</p>
            <p class="ml-try"><b>Try this</b> Drag the layer slider from 1 to 61 and watch “sat” gain probability.</p>
            <label class="lens-slider">Layer <span data-layer>1</span> of 61
              <input type="range" min="1" max="61" step="1" value="1" aria-label="Illustrative logit lens layer">
            </label>
            <div class="math-controls" role="group" aria-label="Jump to layer">
              ${[1, 16, 38, 61].map(n => `<button type="button" data-layer-jump="${n}">L${n}</button>`).join('')}
            </div>
            <svg class="act-strip" viewBox="0 0 282 44" role="img" aria-label="Illustrative 24-channel sampled activation fingerprint of the residual vector">
              <line class="math-axis" x1="10" y1="22" x2="272" y2="22"/>
              <g data-act-bars>${Array.from({length: 24}, (_, i) => `<rect x="${12 + i * 10.8}" y="22" width="7.4" height="0" rx="1"/>`).join('')}</g>
              <text x="12" y="42" class="act-lbl">d₀</text>
              <text x="141" y="42" text-anchor="middle" class="act-lbl">sampled h ∈ ℝ⁷¹⁶⁸</text>
              <text x="270" y="42" text-anchor="end" class="act-lbl">d₇₁₆₇</text>
            </svg>
            <div class="lens-probabilities" data-lens-probs>
              ${['sat', 'is', 'was', 'ran', 'Other tokens'].map(token => `
                <div class="lens-probability"><span>${token}</span><span class="lens-track" aria-hidden="true"><i></i></span><span data-percent></span></div>`).join('')}
            </div>
            <p class="ml-why"><b>Why it matters</b> Each layer refines the guess, so the answer sharpens as the token climbs the model.</p>
          </div>
        </section>
        <section class="steer-section">
          <h4>Causal feature steering (illustrative)</h4>
          <p class="ml-try"><b>Try this</b> Drag the “Paris” clamp to 0×, then press Swap → “Rome”, and watch the answer change.</p>
          <p>Prompt: “The Eiffel Tower is in the country of …”. Clamp the city feature in this illustrative attribution graph and the next-token probabilities shift live (inspired by Circuit Tracer; not measured DeepSeek-V4-Pro weights).</p>
          <svg class="steer-svg" viewBox="0 0 296 108" role="img" aria-label="Illustrative causal feature steering graph: Eiffel Tower drives a city feature, which drives France or Italy">
            <g class="steer-cols">
              <line class="math-guide" x1="48" y1="14" x2="48" y2="96"/>
              <line class="math-guide" x1="154" y1="14" x2="154" y2="96"/>
              <line class="math-guide" x1="250" y1="14" x2="250" y2="96"/>
              <text x="48" y="10" text-anchor="middle">L8</text>
              <text x="154" y="10" text-anchor="middle">L26</text>
              <text x="250" y="10" text-anchor="middle">L48 → Out</text>
            </g>
            <g fill="none" stroke-linecap="round">
              <path data-edge="ef" stroke-dasharray="3 3" d="M92 60 C150 104 196 66 216 46"/>
              <path data-edge="ep" d="M92 52 C108 52 108 38 122 38"/>
              <path data-edge="pf" d="M186 38 C200 38 204 38 216 38"/>
              <path data-edge="pi" d="M186 42 C202 46 202 76 216 76"/>
            </g>
            <g class="steer-node" data-node="eiffel" transform="translate(2,38)">
              <rect width="90" height="28" rx="4"/><text x="45" y="17" text-anchor="middle">Eiffel Tower</text>
            </g>
            <g class="steer-node" data-node="paris" transform="translate(122,24)">
              <rect width="64" height="28" rx="4"/><text x="32" y="17" text-anchor="middle" data-paris-lbl>Paris</text>
            </g>
            <g class="steer-node" data-node="france" transform="translate(216,24)">
              <rect width="68" height="28" rx="4"/><text x="34" y="17" text-anchor="middle">France</text>
            </g>
            <g class="steer-node" data-node="italy" transform="translate(216,62)">
              <rect width="68" height="28" rx="4"/><text x="34" y="17" text-anchor="middle">Italy</text>
            </g>
          </svg>
          <label class="lens-slider">Clamp <span data-steer-city>“Paris”</span> at <span data-steer-value>1.00×</span>
            <input type="range" min="0" max="200" step="5" value="100" data-steer-clamp aria-label="Clamp the city feature, 0 to 2 times its natural activation">
          </label>
          <div class="math-controls" role="group" aria-label="Causal feature clamping presets">
            <button type="button" data-steer="natural">Natural 1×</button>
            <button type="button" data-steer="ablate">Ablate “Paris” 0×</button>
            <button type="button" data-steer="amplify">Boost “Paris” 2×</button>
            <button type="button" data-steer="swap">Swap → “Rome”</button>
          </div>
          <div class="lens-probabilities" data-steer-probs>
            ${STEER_TOKENS.map(() => `
              <div class="lens-probability"><span data-tok></span><span class="lens-track" aria-hidden="true"><i></i></span><span data-percent></span></div>`).join('')}
          </div>
          <p class="math-caption" data-steer-caption aria-live="polite"></p>
          <p class="ml-why"><b>Why it matters</b> Changing one internal feature changes the output, which is how interpretability tests cause and effect.</p>
        </section>
      </div>`;

    // Interpolate illustrative probabilities for four tokens. All omitted
    // vocabulary entries share the remainder, including after display rounding.
    const anchors = [
      {layer: 1, values: [6, 14, 11, 5]},
      {layer: 16, values: [17, 21, 16, 8]},
      {layer: 38, values: [41, 19, 14, 6]},
      {layer: 61, values: [64, 12, 9, 4]},
    ];
    const range = drawer.querySelector('input');
    const rows = drawer.querySelectorAll('[data-lens-probs] .lens-probability');
    const actBars = drawer.querySelectorAll('[data-act-bars] rect');
    const jumps = drawer.querySelectorAll('[data-layer-jump]');
    function render(layer) {
      const end = anchors.findIndex((a, i) => i > 0 && layer <= a.layer);
      const left = anchors[end - 1], right = anchors[end];
      const t = (layer - left.layer) / (right.layer - left.layer);
      const percentages = left.values.map((p, i) => Math.round(p + t * (right.values[i] - p)));
      percentages.push(100 - percentages.reduce((sum, p) => sum + p, 0));
      rows.forEach((row, i) => {
        row.querySelector('i').style.width = percentages[i] + '%';
        setText(row.querySelector('[data-percent]'), percentages[i] + '%');
      });
      activationSlice(layer).forEach((v, i) => {
        const bar = actBars[i];
        const h = Math.max(1.5, Math.abs(v) * 16);
        bar.setAttribute('y', (v >= 0 ? 22 - h : 22).toFixed(1));
        bar.setAttribute('height', h.toFixed(1));
        bar.setAttribute('class', v >= 0 ? 'act-pos' : 'act-neg');
      });
      range.value = layer;
      range.setAttribute('aria-valuetext', `Layer ${layer} of 61, illustrative probability of sat ${percentages[0]} percent`);
      drawer.querySelector('[data-layer]').textContent = String(layer);
      jumps.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.layerJump) === layer)));
    }
    range.addEventListener('input', () => render(range.valueAsNumber));
    jumps.forEach(b => b.addEventListener('click', () => render(Number(b.dataset.layerJump))));
    render(1);

    // Phase 8: When shared/real-traces.js carries empirical Logit Lens + residual norms (schema v2),
    // mount the measured checkpoint view beside the 61-layer illustrative schematic.
    const T = typeof window !== 'undefined' && (window.RealTokenTraces || window.RealMoETraces);
    const hasRealLens = Boolean(T?.lensLayers?.length && T?.prompts?.some(p => Array.isArray(p.lens) && p.lens.length && Array.isArray(p.norms)));
    if (hasRealLens) {
      const srcBar = drawer.querySelector('[data-lens-source]');
      const realHost = drawer.querySelector('[data-lens-real]');
      const simHost = drawer.querySelector('[data-lens-sim]');
      const shortModel = T.modelId.split('/').pop();
      srcBar.hidden = false;
      srcBar.className = 'math-controls lens-source';
      srcBar.setAttribute('role', 'group');
      srcBar.setAttribute('aria-label', 'Logit lens data source');
      const bReal = document.createElement('button');
      bReal.type = 'button';
      bReal.textContent = `Measured · ${shortModel} (${T.numLayers}L)`;
      const bSim = document.createElement('button');
      bSim.type = 'button';
      bSim.textContent = 'Illustrative · 61L schematic';
      srcBar.append(bReal, bSim);

      const defaultPromptIdx = document.body?.dataset?.step
        ? Math.max(0, T.prompts.findIndex(p => p.text.includes('Paris')))
        : 0;
      const st = {p: defaultPromptIdx, li: T.lensLayers.length - 1};
      realHost.innerHTML = `
        <p class="ml-try"><b>Try this</b> Step through the measured checkpoints to see the residual norm ‖h‖₂ grow, early layers echo the current token, and the top-3 guesses change with depth.</p>
        <label class="lens-pick">Prompt <select data-real-prompt></select></label>
        <label class="lens-slider">Layer <span data-real-layer></span> of ${T.numLayers} · token <strong data-real-tok></strong>
          <input type="range" min="0" max="${T.lensLayers.length - 1}" step="1" value="${st.li}" data-real-range aria-label="Measured logit lens checkpoint layer">
        </label>
        <div class="math-controls" role="group" aria-label="Measured checkpoint layers" data-real-jumps></div>
        <svg class="norm-strip" viewBox="0 0 282 56" role="img" aria-label="Measured residual-stream L2 norm across layers">
          <path class="math-axis" d="M26 42H272"/>
          <path class="norm-line" data-norm-line fill="none"/>
          <circle class="norm-dot" data-norm-dot r="4" cx="26" cy="42"/>
          <text x="26" y="54" class="act-lbl">L1</text>
          <text x="149" y="54" text-anchor="middle" class="act-lbl" data-norm-lbl>‖h‖₂</text>
          <text x="272" y="54" text-anchor="end" class="act-lbl">L${T.numLayers}</text>
        </svg>
        <div class="lens-probabilities" data-real-probs>
          ${[0, 1, 2, 3].map(() => `<div class="lens-probability"><span data-tok></span><span class="lens-track" aria-hidden="true"><i></i></span><span data-percent></span></div>`).join('')}
        </div>
        <p class="math-caption" data-real-cap></p>
        <p class="ml-note ml-prov">Measured, not simulated: ${T.modelId} @ ${T.revision.slice(0, 7)}, extracted ${T.extractedAt}. Projected via the model’s own final RMSNorm and LM head. A ${T.numLayers}-layer open model, not DeepSeek-V4-Pro’s 61 layers.</p>`;

      const pSel = realHost.querySelector('[data-real-prompt]');
      T.prompts.forEach((p, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = p.text;
        pSel.append(opt);
      });
      pSel.value = String(st.p);
      const rRange = realHost.querySelector('[data-real-range]');
      const rLayer = realHost.querySelector('[data-real-layer]');
      const rTok = realHost.querySelector('[data-real-tok]');
      const rJumps = realHost.querySelector('[data-real-jumps]');
      const normLine = realHost.querySelector('[data-norm-line]');
      const normDot = realHost.querySelector('[data-norm-dot]');
      const normLbl = realHost.querySelector('[data-norm-lbl]');
      const rRows = realHost.querySelectorAll('[data-real-probs] .lens-probability');
      const rCap = realHost.querySelector('[data-real-cap]');

      const jumpBtns = T.lensLayers.map((layerIdx, li) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = 'L' + (layerIdx + 1);
        b.addEventListener('click', () => { st.li = li; renderReal(); });
        rJumps.append(b);
        return b;
      });

      function renderReal() {
        const p = T.prompts[st.p];
        const layerIdx = T.lensLayers[st.li];
        const rec = p.lens[st.li];
        const norms = p.norms;
        const maxNorm = Math.max(1e-6, ...norms);
        const xOf = l => 26 + (l / Math.max(1, norms.length - 1)) * 246;
        const yOf = v => 40 - (v / maxNorm) * 30;
        normLine.setAttribute('d', norms.map((v, l) => (l ? 'L' : 'M') + xOf(l).toFixed(1) + ' ' + yOf(v).toFixed(1)).join(' '));
        normDot.setAttribute('cx', xOf(layerIdx).toFixed(1));
        normDot.setAttribute('cy', yOf(norms[layerIdx]).toFixed(1));
        normLbl.textContent = `‖h‖₂ = ${norms[layerIdx].toFixed(1)} at L${layerIdx + 1}`;
        rRange.value = String(st.li);
        rRange.setAttribute('aria-valuetext', `Layer ${layerIdx + 1} of ${T.numLayers}, top prediction ${rec.top[0]?.[0] || ''}`);
        rLayer.textContent = String(layerIdx + 1);
        rTok.textContent = '“' + p.tokens[p.focus].replace(/^ /, '␣') + '”';
        jumpBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === st.li)));
        const topSum = rec.top.reduce((s, [, prob]) => s + prob, 0);
        const entries = [...rec.top, ['Other tokens', Math.max(0, 1 - topSum)]];
        entries.forEach(([tok, prob], i) => {
          const row = rRows[i];
          const pct = Math.round(prob * 1000) / 10;
          row.querySelector('[data-tok]').textContent = i < rec.top.length ? tok.replace(/^ /, '␣') : tok;
          row.toggleAttribute('data-top', i === 0);
          row.querySelector('i').style.width = Math.min(100, pct).toFixed(1) + '%';
          setText(row.querySelector('[data-percent]'), pct.toFixed(1) + '%');
        });
        rCap.textContent = `Lens entropy at L${layerIdx + 1}: ${rec.h.toFixed(2)} bits · residual norm ‖h‖₂ = ${norms[layerIdx].toFixed(2)}. Early layers still echo the current token; entropy peaks mid-network.`;
      }

      const showReal = on => {
        realHost.hidden = !on;
        simHost.hidden = on;
        bReal.setAttribute('aria-pressed', String(on));
        bSim.setAttribute('aria-pressed', String(!on));
        if (on) renderReal();
      };
      pSel.addEventListener('change', () => { st.p = Number(pSel.value); renderReal(); });
      rRange.addEventListener('input', () => { st.li = rRange.valueAsNumber; renderReal(); });
      bReal.addEventListener('click', () => showReal(true));
      bSim.addEventListener('click', () => showReal(false));
      showReal(true);
    }

    const circuit = drawer.querySelector('.steer-section');
    const steerBtns = circuit.querySelectorAll('[data-steer]');
    const steerRows = circuit.querySelectorAll('[data-steer-probs] .lens-probability');
    const steerCap = circuit.querySelector('[data-steer-caption]');
    const parisLbl = circuit.querySelector('[data-paris-lbl]');
    const clampInput = circuit.querySelector('[data-steer-clamp]');
    const clampValue = circuit.querySelector('[data-steer-value]');
    const clampCity = circuit.querySelector('[data-steer-city]');
    const lastState = {};
    let steerCity = 'Paris';
    function renderSteer(mode, clamp) {
      const s = steerCircuit(mode, clamp);
      steerCity = s.city;
      const changed = [];
      steerBtns.forEach(b => {
        const [city, preset] = STEER_PRESETS[b.dataset.steer];
        b.setAttribute('aria-pressed', String(city === s.city && preset === s.clamp));
      });
      for (const [key, w] of Object.entries(s.edges)) {
        const edge = circuit.querySelector(`[data-edge="${key}"]`);
        if (!edge) continue;
        edge.setAttribute('stroke-width', (1.1 + w * 2.4).toFixed(2));
        edge.setAttribute('opacity', (0.2 + w * 0.8).toFixed(2));
        edge.dataset.active = String(w > 0.5);
      }
      for (const [key, st] of Object.entries(s.nodes)) {
        const node = circuit.querySelector(`[data-node="${key}"]`);
        if (node && lastState[key] && lastState[key] !== st) changed.push(node.querySelector('rect'));
        lastState[key] = st;
        if (node) node.dataset.state = st;
      }
      ML().flashAll?.(changed); // nodes that changed state pulse
      if (parisLbl) parisLbl.textContent = s.city === 'Rome' ? 'Rome*' : (s.clamp === 0 ? 'Paris ×' : 'Paris');
      clampCity.textContent = '“' + s.city + '”';
      clampValue.textContent = s.clamp.toFixed(2) + '×';
      clampInput.value = String(Math.round(s.clamp * 100));
      clampInput.setAttribute('aria-valuetext', `${s.city} clamped at ${s.clamp.toFixed(2)} times, ${s.top.token} ${s.top.pct} percent`);
      s.probs.forEach(({token, pct}, i) => {
        const row = steerRows[i];
        row.querySelector('[data-tok]').textContent = token;
        row.toggleAttribute('data-top', token === s.top.token);
        row.querySelector('i').style.width = pct + '%';
        setText(row.querySelector('[data-percent]'), pct + '%');
      });
      steerCap.textContent = s.caption;
    }
    // The slider keeps the current city (Paris, or Rome after a swap) and only changes its clamp.
    clampInput.addEventListener('input', () => renderSteer(steerCity === 'Rome' ? 'swap' : 'natural', clampInput.valueAsNumber / 100));
    steerBtns.forEach(b => b.addEventListener('click', () => renderSteer(b.dataset.steer)));
    circuit.querySelector('[data-node="paris"]')?.addEventListener('click', () => renderSteer(lastState.paris === 'off' ? 'swap' : 'ablate'));
    circuit.querySelector('[data-node="france"]')?.addEventListener('click', () => renderSteer('amplify'));
    circuit.querySelector('[data-node="eiffel"]')?.addEventListener('click', () => renderSteer('natural'));
    circuit.querySelector('[data-node="italy"]')?.addEventListener('click', () => renderSteer('swap'));
    renderSteer('natural');
    ML().live?.(drawer);
    return drawer;
  }

  const api = {optimizer, vectorDrawer, activationSlice, steerCircuit, muonSpectrum};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  // The labs page reads window.JourneyMath.
  if (typeof window !== 'undefined') window.JourneyMath = api;
})();
