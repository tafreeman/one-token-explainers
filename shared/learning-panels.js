/* Expanded lessons, interactive math graphics, and release-to-inference handover
   shared only by the Journey (index.html) and 12-Stage Reader (one-token/index.html). */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text != null && text !== '') node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function svg(tag, attrs, parent, text) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    if (text != null) node.textContent = text;
    if (parent) parent.append(node);
    return node;
  }

  /* Change feedback lives in shared/micro-labs.js (MicroLabs.live / setValue / flashAll / intro).
     These wrappers keep the panels working if that script is absent. */
  const ML = () => window.MicroLabs || {};
  const setText = (node, text) => (ML().setValue ? ML().setValue(node, text) : void (node.textContent = text));
  const flashAll = nodes => ML().flashAll?.(nodes);
  const intro = (body, tryText, whyText) => ML().intro?.(body, tryText, whyText);

  function bindValueFeedback(root) {
    if (!root) return;
    const hosts = root.matches?.('.micro-lab, .component-math, .effort, .learning-handover') ? [root] : [];
    root.querySelectorAll('.micro-lab, .component-math, .effort, .learning-handover').forEach(n => hosts.push(n));
    hosts.forEach(n => ML().live?.(n));
  }

  /* ---------- Interactive Math Labs ---------- */

  function labShell(cls, labId, summaryText, options) {
    const inline = Boolean(options?.inline);
    const lab = el(inline ? 'section' : 'details', null, inline ? `micro-lab micro-lab-inline ${cls}` : `micro-lab ${cls}`);
    lab.dataset.lab = labId;
    if (!inline) {
      lab.open = true;
      lab.append(el('summary', summaryText));
    }
    return lab;
  }

  function lossLab(token, options = {}) {
    const lab = labShell('learning-loss', 'training-loss', 'Try it · make the correct token less surprising', options);
    const body = el('div', null, 'ml-body');
    const presets = el('div', null, 'learning-presets');
    for (const [lbl, val] of [['Early · 5%', '5'], ['Mid · 25%', '25'], ['Half · 50%', '50'], ['Trained · 90%', '90']]) {
      const b = el('button', lbl, 'learning-chip');
      b.type = 'button';
      b.dataset.preset = val;
      presets.append(b);
    }

    const label = el('label', 'Probability of training target ', 'learning-slider');
    const input = el('input');
    Object.assign(input, {type: 'range', min: '1', max: '99', value: '25', step: '1'});
    input.setAttribute('aria-label', 'Probability of ' + token + ' in percent');
    const output = el('output');
    label.append(input, output);

    const plot = document.createElementNS(NS, 'svg');
    Object.entries({
      viewBox: '0 0 380 204',
      role: 'img',
      'aria-label': 'Cross-entropy loss decreases as the correct token becomes more probable.'
    }).forEach(([k, v]) => plot.setAttribute(k, v));

    svg('path', {d: 'M42 18V162H272', class: 'learning-axis'}, plot);
    [1, 2, 3, 4].forEach(n => {
      svg('path', {d: `M42 ${162 - n * 30}H272`, class: 'learning-grid'}, plot);
      svg('text', {x: 28, y: 166 - n * 30, 'text-anchor': 'end'}, plot, String(n));
    });
    const pts = Array.from({length: 99}, (_, i) => {
      const p = (i + 1) / 100;
      return [(42 + p * 226).toFixed(2), (162 + Math.log(p) * 30).toFixed(2)];
    });
    const curve = pts.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
    const area = svg('path', {class: 'learning-area'}, plot);
    svg('path', {d: curve, class: 'learning-curve'}, plot);
    svg('text', {x: 42, y: 184}, plot, '0');
    svg('text', {x: 155, y: 184, 'text-anchor': 'middle'}, plot, 'p(target)');
    svg('text', {x: 268, y: 184, 'text-anchor': 'end'}, plot, '1');
    svg('text', {x: 46, y: 15}, plot, 'loss (nats)');

    // Side gauge: target share p vs gradient push (1 - p)
    svg('line', {x1: 288, y1: 18, x2: 288, y2: 162, class: 'learning-grid'}, plot);
    svg('text', {x: 300, y: 30}, plot, 'p(target)');
    svg('rect', {x: 300, y: 36, width: 68, height: 11, rx: 3, class: 'learning-meter-bg'}, plot);
    const pFill = svg('rect', {x: 300, y: 36, width: 17, height: 11, rx: 3, class: 'learning-meter-val', 'data-live': ''}, plot);
    const pTxt = svg('text', {x: 300, y: 61, class: 'learning-svg-val'}, plot);

    svg('text', {x: 300, y: 92}, plot, '|∂L/∂z| push');
    svg('rect', {x: 300, y: 98, width: 68, height: 11, rx: 3, class: 'learning-meter-bg'}, plot);
    const gFill = svg('rect', {x: 300, y: 98, width: 51, height: 11, rx: 3, class: 'learning-meter-tok', 'data-live': ''}, plot);
    const gTxt = svg('text', {x: 300, y: 123, class: 'learning-svg-tok'}, plot);
    svg('text', {x: 300, y: 152, class: 'learning-svg-muted'}, plot, 'grad ↓ Δθ');

    const guide = svg('path', {class: 'learning-guide'}, plot);
    const dot = svg('circle', {r: 6.5, class: 'learning-dot', 'data-live': ''}, plot);

    const equation = el('p', null, 'learning-equation');
    const probability = el('strong'), loss = el('strong');
    equation.append('L = −ln(', probability, ') = ', loss, ' nats');

    const note = el('p', 'Illustrative probabilities; one target position, without the auxiliary MTP loss.', 'learning-note');
    const source = el('a', 'Cross-entropy definition');
    source.href = 'https://docs.pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html';
    note.append(' ', source);

    function update() {
      const raw = Math.max(1, Math.min(99, Number(input.value) || 25));
      const p = raw / 100, value = -Math.log(p), grad = 1 - p;
      output.value = raw + '%';
      setText(probability, p.toFixed(2));
      setText(loss, value.toFixed(3));
      const x = 42 + p * 226, y = Math.max(20, 162 - value * 30);
      dot.setAttribute('cx', x.toFixed(2));
      dot.setAttribute('cy', y.toFixed(2));
      guide.setAttribute('d', `M42 ${y.toFixed(2)}H${x.toFixed(2)}V162`);
      const sub = pts.slice(0, raw).map(([px, py], i) => (i ? 'L' : 'M') + px + ' ' + py).join(' ');
      area.setAttribute('d', `${sub} L${x.toFixed(2)} 162 L42 162 Z`);
      pFill.setAttribute('width', (68 * p).toFixed(1));
      gFill.setAttribute('width', (68 * grad).toFixed(1));
      setText(pTxt, (100 * p).toFixed(0) + '% mass');
      setText(gTxt, '−' + grad.toFixed(2) + ' step');
      presets.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.preset === String(raw))));
      plot.setAttribute('aria-label', `Probability ${raw} percent; loss ${value.toFixed(3)} nats; logit gradient magnitude ${grad.toFixed(2)}.`);
    }
    presets.addEventListener('click', e => {
      const b = e.target.closest('button[data-preset]');
      if (!b) return;
      input.value = b.dataset.preset;
      input.dispatchEvent(new Event('input', {bubbles: true}));
    });
    input.addEventListener('input', update);
    update();
    body.append(presets, label, plot, equation, note);
    intro(body, 'Drag the probability of “' + token + '” up from 25% and watch surprise L = −ln(p) fall as the gradient push 1 − p shrinks.',
      'Training pushes this number up. A lower loss means the model expected the right next token.');
    lab.append(body);
    return lab;
  }

  function dedupeLab(token, options = {}) {
    const lab = labShell('learning-dedupe', 'dedupe-math', 'Try it · tune the MinHash near-duplicate sieve', options);
    const body = el('div', null, 'ml-body');
    const ctl = el('label', 'Jaccard shingle threshold τ ', 'learning-slider');
    const input = Object.assign(el('input'), {type: 'range', min: '50', max: '95', value: '80', step: '5'});
    input.setAttribute('aria-label', 'MinHash Jaccard similarity threshold in percent');
    const out = el('output');
    ctl.append(input, out);

    const docs = [
      {name: 'book passage', sim: 12, hasTok: true},
      {name: 'scraped mirror', sim: 92, hasTok: true},
      {name: 'code repo', sim: 18, hasTok: false},
      {name: 'repost copy', sim: 84, hasTok: true},
      {name: 'math paper', sim: 25, hasTok: false},
      {name: 'template clone', sim: 68, hasTok: false}
    ];
    const fig = document.createElementNS(NS, 'svg');
    Object.entries({viewBox: '0 0 380 128', role: 'img', 'aria-label': 'MinHash deduplication sieve filtering near-duplicate documents'}).forEach(([k, v]) => fig.setAttribute(k, v));
    svg('rect', {x: 174, y: 12, width: 10, height: 84, rx: 3, class: 'learning-sieve'}, fig);
    svg('path', {d: 'M184 82 L236 112 H306', class: 'learning-chute'}, fig);
    svg('text', {x: 179, y: 10, 'text-anchor': 'middle'}, fig, 'LSH sieve');
    svg('text', {x: 312, y: 115, class: 'learning-svg-tok'}, fig, 'dropped');
    svg('text', {x: 372, y: 22, 'text-anchor': 'end', class: 'learning-svg-res'}, fig, 'training mix');

    const rows = docs.map((d, i) => {
      const y = 18 + i * 15;
      const g = svg('g', {}, fig);
      const pill = svg('rect', {x: 8, y, width: 112, height: 12, rx: 3, class: 'learning-doc'}, g);
      svg('text', {x: 14, y: y + 9.5}, g, d.name);
      const simTxt = svg('text', {x: 166, y: y + 9.5, 'text-anchor': 'end'}, g, (d.sim / 100).toFixed(2));
      const path = svg('path', {fill: 'none', 'stroke-width': 1.8}, g);
      return {d, y, pill, simTxt, path, was: null};
    });
    const readout = el('p', null, 'learning-equation learning-eq-compact');
    const keptVal = el('strong'), dropVal = el('strong');
    readout.append('kept ', keptVal, ' unique · dropped ', dropVal, ' near-duplicates');
    const note = el('p', 'Illustrative 6-document batch carrying “' + token + '”. Lowering τ drops looser paraphrases; raising τ keeps closer copies.', 'learning-note');

    function update() {
      const tau = Number(input.value);
      out.value = (tau / 100).toFixed(2);
      let kept = 0, dropped = 0;
      const flipped = [];
      rows.forEach(row => {
        const {d, y, pill, path} = row;
        const isDup = d.sim >= tau;
        if (row.was !== null && row.was !== isDup) flipped.push(pill, path); // documents that changed side pulse
        row.was = isDup;
        if (isDup) dropped++; else kept++;
        pill.setAttribute('class', isDup ? 'learning-doc is-dup' : 'learning-doc is-kept');
        path.setAttribute('class', isDup ? 'learning-ray-drop' : 'learning-ray-keep');
        path.setAttribute('d', isDup
          ? `M122 ${y + 6} H178 L232 108`
          : `M122 ${y + 6} H286`);
      });
      setText(keptVal, kept + '/6');
      setText(dropVal, dropped + '/6');
      flashAll(flipped);
    }
    input.addEventListener('input', update);
    update();
    body.append(ctl, fig, readout, note);
    intro(body, 'Drag τ down: more lookalike documents turn red and get dropped.',
      'Near-duplicates waste training budget and make a model memorize instead of learn.');
    lab.append(body);
    return lab;
  }

  function yarnLab(options = {}) {
    const lab = labShell('learning-yarn', 'yarn-context', 'Try it · stretch rotary context with YaRN', options);
    const body = el('div', null, 'ml-body');
    const scales = [1, 2, 4, 8, 16];
    const ctl = el('label', 'Extension factor s ', 'learning-slider');
    const input = Object.assign(el('input'), {type: 'range', min: '0', max: '4', value: '4', step: '1'});
    input.setAttribute('aria-label', 'YaRN context extension scale factor');
    const out = el('output');
    ctl.append(input, out);

    const fig = document.createElementNS(NS, 'svg');
    Object.entries({viewBox: '0 0 380 108', role: 'img', 'aria-label': 'YaRN rotary wavelength scaling from 65,536 to 1,048,576 tokens'}).forEach(([k, v]) => fig.setAttribute(k, v));
    svg('rect', {x: 16, y: 22, width: 348, height: 14, rx: 4, class: 'learning-meter-bg'}, fig);
    const bar = svg('rect', {x: 16, y: 22, width: 348, height: 14, rx: 4, class: 'learning-meter-sel', 'data-live': ''}, fig);
    svg('line', {x1: 38, y1: 18, x2: 38, y2: 40, class: 'learning-guide'}, fig);
    svg('text', {x: 16, y: 15}, fig, '65,536 base');
    const endTxt = svg('text', {x: 364, y: 15, 'text-anchor': 'end', class: 'learning-svg-val'}, fig);
    const wave = svg('path', {class: 'learning-curve'}, fig);
    svg('text', {x: 16, y: 98, class: 'learning-svg-muted'}, fig, 'rescaled low-frequency RoPE phase');

    const eq = el('p', null, 'learning-equation learning-eq-compact');
    const scaleEl = el('strong'), totalEl = el('strong');
    eq.append('65,536 × ', scaleEl, ' = ', totalEl, ' positions');
    const note = el('p', 'Illustrative rotary curve; bar length is log-scaled (log₂ s) and the wave is decorative. DeepSeek-V4-Pro extends 65,536 × 16 to 1,048,576 tokens.', 'learning-note');

    function update() {
      const s = scales[Number(input.value)] || 16;
      const total = 65536 * s;
      out.value = '×' + s;
      setText(scaleEl, String(s));
      setText(totalEl, total.toLocaleString('en-US'));
      const w = 22 + (326 * Math.log2(s)) / 4;
      bar.setAttribute('width', w.toFixed(1));
      setText(endTxt, total.toLocaleString('en-US') + ' max');
      let d = '';
      for (let i = 0; i <= 64; i++) {
        const u = i / 64, x = 16 + u * 348;
        const freq = (6.5 / Math.sqrt(s)) * Math.PI * 2;
        const y = 68 - Math.sin(u * freq) * 16;
        d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
      }
      wave.setAttribute('d', d);
    }
    input.addEventListener('input', update);
    update();
    body.append(ctl, fig, eq, note);
    intro(body, 'Step the extension factor from ×1 up to ×16 and watch the usable context grow.',
      'Stretching the rotary positions is how a model reads prompts longer than it first trained on.');
    lab.append(body);
    return lab;
  }

  function grpoLab(options = {}) {
    const lab = labShell('learning-grpo', 'grpo-math', 'Try it · grade a group of 8 attempts (GRPO)', options);
    const body = el('div', null, 'ml-body');
    const scores = [0, 1, 0, 1, 0, 0, 1, 0];
    const toggles = el('div', null, 'learning-presets');
    const btns = scores.map((s, i) => {
      const b = el('button', `#${i + 1}: ${s ? '✓ 1' : '× 0'}`, 'learning-chip');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(Boolean(s)));
      b.addEventListener('click', () => {
        scores[i] = scores[i] ? 0 : 1;
        update();
      });
      toggles.append(b);
      return b;
    });

    const fig = document.createElementNS(NS, 'svg');
    Object.entries({viewBox: '0 0 380 142', role: 'img', 'aria-label': 'Signed group-relative advantage bars across eight attempts'}).forEach(([k, v]) => fig.setAttribute(k, v));
    svg('line', {x1: 210, y1: 10, x2: 210, y2: 134, class: 'learning-guide'}, fig);
    svg('text', {x: 210, y: 9, 'text-anchor': 'middle'}, fig, 'mean μ (A = 0)');
    const bars = scores.map((_, i) => {
      const y = 16 + i * 14.5;
      svg('text', {x: 12, y: y + 9}, fig, 'attempt ' + (i + 1));
      const rTxt = svg('text', {x: 96, y: y + 9, 'text-anchor': 'middle'}, fig);
      const rect = svg('rect', {x: 210, y: y + 1, width: 1, height: 9, rx: 2, 'data-live': ''}, fig);
      const aTxt = svg('text', {x: 368, y: y + 9, 'text-anchor': 'end'}, fig);
      return {rTxt, rect, aTxt};
    });

    const eq = el('p', null, 'learning-equation learning-eq-compact');
    const muEl = el('strong'), posEl = el('strong');
    eq.append('μ = ', muEl, ' · winning Aᵢ = ', posEl);
    const note = el('p', 'Illustrative binary rewards with ε_std = 1e−4; when every attempt gets the same score, all advantages become 0.00.', 'learning-note');

    function update() {
      const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      const variance = scores.reduce((acc, s) => acc + (s - mean) ** 2, 0) / scores.length;
      const std = Math.sqrt(variance);
      let winAdv = '0.00';
      scores.forEach((s, i) => {
        btns[i].textContent = `#${i + 1}: ${s ? '✓ 1' : '× 0'}`;
        btns[i].setAttribute('aria-pressed', String(Boolean(s)));
        const adv = std < 1e-6 ? 0 : (s - mean) / (std + 1e-4);
        if (s === 1 && std >= 1e-6) winAdv = '+' + adv.toFixed(2);
        const w = Math.max(1.5, Math.min(92, Math.abs(adv) * 44));
        setText(bars[i].rTxt, 'r=' + s);
        bars[i].rect.setAttribute('x', (adv >= 0 ? 210 : 210 - w).toFixed(1));
        bars[i].rect.setAttribute('width', w.toFixed(1));
        bars[i].rect.setAttribute('class', adv > 0.01 ? 'learning-meter-res' : adv < -0.01 ? 'learning-meter-tok' : 'learning-meter-bg');
        setText(bars[i].aTxt, (adv > 0.005 ? '+' : '') + adv.toFixed(2));
      });
      setText(muEl, mean.toFixed(2));
      setText(posEl, winAdv);
    }
    update();
    body.append(toggles, fig, eq, note);
    intro(body, 'Click any attempt to flip its verifier reward (1 = pass, 0 = fail) and watch every advantage bar move against the group mean.',
      'GRPO grades each attempt against its own group, so no separate critic model is needed.');
    lab.append(body);
    return lab;
  }

  function samplerLab(token, options = {}) {
    const lab = labShell('learning-sampler', 'sampler-math', 'Try it · reshape next-token probabilities before sampling', options);
    const body = el('div', null, 'ml-body');
    const ctl = el('label', 'Distribution spread scale ', 'learning-slider');
    const input = Object.assign(el('input'), {type: 'range', min: '4', max: '16', value: '10', step: '1'});
    input.setAttribute('aria-label', 'Illustrative softmax spread scale');
    const out = el('output');
    ctl.append(input, out);

    const items = token === 'sat'
      ? [[' on', 2.4], [' down', 1.5], [' still', 1.0], [' quietly', 0.6], [' other', 0.2]]
      : [['Paris', 2.5], ['Lyon', 1.2], ['Nice', 0.8], ['Rome', 0.4], ['other', 0.1]];
    const fig = document.createElementNS(NS, 'svg');
    Object.entries({viewBox: '0 0 380 116', role: 'img', 'aria-label': 'Normalized next-token probability distribution'}).forEach(([k, v]) => fig.setAttribute(k, v));
    const rows = items.map(([name], i) => {
      const y = 12 + i * 20;
      svg('text', {x: 8, y: y + 11}, fig, name);
      svg('rect', {x: 78, y: y + 1, width: 224, height: 12, rx: 3, class: 'learning-meter-bg'}, fig);
      const fill = svg('rect', {x: 78, y: y + 1, width: 10, height: 12, rx: 3, class: i === 0 ? 'learning-meter-sel' : 'learning-meter-val', 'data-live': ''}, fig);
      const pct = svg('text', {x: 368, y: y + 11, 'text-anchor': 'end'}, fig);
      return {fill, pct};
    });
    const eq = el('p', null, 'learning-equation learning-eq-compact');
    const leadEl = el('strong'), entropyEl = el('strong');
    eq.append('p(top) = ', leadEl, ' · H = ', entropyEl, ' nats');
    const note = el('p', 'Illustrative logits normalized with softmax; probabilities always sum to 100%.', 'learning-note');

    function update() {
      const scale = Number(input.value) / 10;
      out.value = scale.toFixed(1) + '×';
      const scaled = items.map(([, z]) => z / scale);
      const maxZ = Math.max(...scaled);
      const exps = scaled.map(z => Math.exp(z - maxZ));
      const sum = exps.reduce((a, b) => a + b, 0);
      const probs = exps.map(e => e / sum);
      const entropy = -probs.reduce((acc, p) => acc + (p > 1e-9 ? p * Math.log(p) : 0), 0);
      probs.forEach((p, i) => {
        rows[i].fill.setAttribute('width', Math.max(2, 224 * p).toFixed(1));
        setText(rows[i].pct, (100 * p).toFixed(1) + '%');
      });
      setText(leadEl, (100 * probs[0]).toFixed(1) + '%');
      setText(entropyEl, entropy.toFixed(2));
    }
    input.addEventListener('input', update);
    update();
    body.append(ctl, fig, eq, note);
    intro(body, 'Slide the spread: a low value lets “' + items[0][0] + '” dominate, a high one flattens the choices.',
      'An illustration of how sampling reshapes a distribution: a flatter spread trades predictable text for varied text.');
    lab.append(body);
    return lab;
  }

  /* ---------- Interactive Release-to-Inference Swap-Over Scene ---------- */
  function handover(section, {token, promptText, replyText, svgReply, nextHref}) {
    if (!section || section.querySelector('.learning-handover')) return;
    const checkpoint = section.querySelector('.learning-checkpoint');
    const host = el('div', null, 'learning-handover');

    const tabs = el('div', null, 'learning-handover-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Inspect lifecycle swap-over phase');
    const phases = [
      {
        id: 'train',
        btn: '1 · Train & update Δθ',
        weights: 'updating (∇θ L)',
        occurrence: `corpus “ ${token}”`,
        state: 'optimizer moments',
        caption: `During pretraining, “ ${token}” is a scored target; in RL, sampled tokens are reinforced by advantage. Gradients flow down the tower and nudge weights Δθ.`
      },
      {
        id: 'freeze',
        btn: '2 · Release freezes θ*',
        weights: 'locked θ* (FP4/FP8)',
        occurrence: 'training copy retired',
        state: 'evals + safeguards set',
        caption: 'At the release gate, training ends. The corpus text is gone; only the learned parameter values θ* ship.'
      },
      {
        id: 'infer',
        btn: '3 · Fresh prompt uses θ*',
        weights: 'frozen · no updates',
        occurrence: `new prompt “ ${token}”`,
        state: 'temporary KV + reply',
        caption: `A brand-new occurrence arrives in ${promptText}, rides upward through frozen θ*, fills KV state, and completes ${replyText}.`
      }
    ];

    const fig = document.createElementNS(NS, 'svg');
    Object.entries({
      viewBox: '0 0 640 164',
      class: 'learning-handover-svg',
      role: 'img',
      'aria-label': 'Transition from weight-updating training pass through the frozen checkpoint gate into frozen-weight request inference'
    }).forEach(([k, v]) => fig.setAttribute(k, v));

    // Left: Training zone
    const zTrain = svg('g', {'data-zone': 'train'}, fig);
    svg('rect', {x: 12, y: 14, width: 188, height: 136, rx: 8, class: 'lh-zone'}, zTrain);
    svg('text', {x: 26, y: 34, class: 'lh-zone-title'}, zTrain, '1 · TRAINING PASS');
    for (let i = 0; i < 4; i++) svg('rect', {x: 54, y: 50 + i * 13, width: 72, height: 7, rx: 2, class: 'lh-plate-train'}, zTrain);
    svg('path', {d: 'M42 98 V50', class: 'learning-curve'}, zTrain);
    svg('path', {d: 'M140 50 V98', class: 'learning-flow'}, zTrain);
    svg('text', {x: 150, y: 78, class: 'learning-svg-tok'}, zTrain, 'Δθ');
    svg('text', {x: 26, y: 122}, zTrain, `corpus “ ${token}”`);
    svg('text', {x: 26, y: 138, class: 'learning-svg-muted'}, zTrain, 'changes weights');

    // Arrow 1 -> 2
    svg('path', {d: 'M204 82 H230', class: 'lh-bridge'}, fig);

    // Center: Release Gate
    const zFreeze = svg('g', {'data-zone': 'freeze'}, fig);
    svg('rect', {x: 234, y: 14, width: 164, height: 136, rx: 8, class: 'lh-zone'}, zFreeze);
    svg('text', {x: 248, y: 34, class: 'lh-zone-title'}, zFreeze, '2 · RELEASE GATE');
    svg('rect', {x: 274, y: 48, width: 84, height: 48, rx: 6, class: 'lh-seal'}, zFreeze);
    svg('text', {x: 316, y: 71, 'text-anchor': 'middle', class: 'lh-seal-main'}, zFreeze, 'θ* FROZEN');
    svg('text', {x: 316, y: 87, 'text-anchor': 'middle', class: 'learning-svg-muted'}, zFreeze, 'no updates');
    svg('text', {x: 248, y: 122}, zFreeze, 'evals + classifiers');
    svg('text', {x: 248, y: 138, class: 'learning-svg-muted'}, zFreeze, 'training text gone');

    // Arrow 2 -> 3
    svg('path', {d: 'M402 82 H428', class: 'lh-bridge'}, fig);

    // Right: Inference zone
    const zInfer = svg('g', {'data-zone': 'infer'}, fig);
    svg('rect', {x: 432, y: 14, width: 196, height: 136, rx: 8, class: 'lh-zone'}, zInfer);
    svg('text', {x: 446, y: 34, class: 'lh-zone-title'}, zInfer, '3 · INFERENCE PASS');
    for (let i = 0; i < 4; i++) svg('rect', {x: 468, y: 50 + i * 13, width: 68, height: 7, rx: 2, class: 'lh-plate-infer'}, zInfer);
    svg('path', {d: 'M454 98 V50', class: 'learning-curve'}, zInfer);
    svg('rect', {x: 548, y: 50, width: 64, height: 46, rx: 4, class: 'lh-kv'}, zInfer);
    svg('text', {x: 580, y: 71, 'text-anchor': 'middle', class: 'learning-svg-res'}, zInfer, 'KV');
    svg('text', {x: 580, y: 86, 'text-anchor': 'middle', class: 'learning-svg-muted'}, zInfer, 'state');
    svg('text', {x: 446, y: 122, class: 'learning-svg-val'}, zInfer, `fresh “ ${token}” →`);
    svg('text', {x: 446, y: 138, class: 'learning-svg-res'}, zInfer, svgReply || replyText);

    const traveler = svg('circle', {cx: 604, cy: 30, r: 6.5, class: 'learning-bead lh-traveler', 'data-live': ''}, fig);

    const meters = el('div', null, 'learning-handover-readout');
    const wCell = el('div'), tCell = el('div'), sCell = el('div');
    const wVal = el('strong'), tVal = el('strong'), sVal = el('strong');
    wVal.dataset.mathVal = tVal.dataset.mathVal = sVal.dataset.mathVal = '1';
    wCell.append(el('span', 'Weights'), wVal);
    tCell.append(el('span', 'Token instance'), tVal);
    sCell.append(el('span', 'Active memory'), sVal);
    meters.append(wCell, tCell, sCell);

    const liveNote = el('p', '', 'learning-handover-note');
    liveNote.setAttribute('aria-live', 'polite');

    const zoneEls = {train: zTrain, freeze: zFreeze, infer: zInfer};
    const dotX = {train: 178, freeze: 378, infer: 604};

    let first = true;
    function select(id) {
      const p = phases.find(item => item.id === id) || phases[2];
      if (!first && host.dataset.phase !== p.id) flashAll([zoneEls[p.id].querySelector('.lh-zone')]); // the newly active zone pulses
      first = false;
      host.dataset.phase = p.id;
      tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.phase === p.id)));
      Object.entries(zoneEls).forEach(([k, node]) => node.setAttribute('data-active', String(k === p.id)));
      traveler.setAttribute('cx', String(dotX[p.id]));
      wVal.textContent = p.weights;
      tVal.textContent = p.occurrence;
      sVal.textContent = p.state;
      liveNote.textContent = p.caption;
    }

    phases.forEach(p => {
      const b = el('button', p.btn, 'learning-chip');
      b.type = 'button';
      b.dataset.phase = p.id;
      b.addEventListener('click', () => select(p.id));
      tabs.append(b);
    });

    select('infer');
    host.append(tabs, fig, meters, liveNote);
    intro(host, 'Click 1, 2, then 3 and follow the token across the release gate.',
      'Training changes the weights; once released they are frozen, and every new prompt only reads them.');
    const heading = section.querySelector('h2');
    // Anchor order: replace the checkpoint, else sit after the heading, else mount inside the container.
    if (checkpoint) checkpoint.replaceWith(host);
    else if (heading) heading.after(host);
    else section.append(host);
    if (nextHref) {
      const link = section.querySelector('a[href]');
      if (link) link.classList.add('learning-cta');
    }
    bindValueFeedback(section);
  }

  window.LearningPanels = Object.freeze({lossLab, dedupeLab, yarnLab, grpoLab, samplerLab, handover});
})();
