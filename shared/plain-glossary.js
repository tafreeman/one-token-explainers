/* Inline hover glossary for the Journey's chapter cards. The first mention of each term
   becomes a small button; hovering, focusing or tapping it shows a one-line plain-English
   definition. Classic script, no dependencies, works from file://. Definitions shared with
   the Reader's glossary use the same wording. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  const TERMS = [
    ['token|tokens', 'Token', 'A piece of text, such as a word, part of a word or punctuation, that the model reads and writes as one integer ID.'],
    ['byte-pair encoding|BPE', 'Byte-pair encoding', 'A way of building the vocabulary by repeatedly merging the most common neighbouring pieces of text.'],
    ['loss', 'Loss', 'One number that says how wrong a guess was. Training changes the weights to make it smaller.'],
    ['gradients|gradient', 'Gradient', 'The direction and size of the nudge each weight gets so the loss goes down.'],
    ['FP8', 'FP8', 'An 8-bit number format. Each value takes less memory, so training runs faster.'],
    ['SFT', 'SFT', 'Supervised fine-tuning: training on example prompts paired with good answers.'],
    ['GRPO', 'GRPO', 'Several attempts at one prompt are scored, and the ones that beat the group average are reinforced.'],
    ['KL penalty', 'KL penalty', 'A cost for drifting too far from another model: a frozen reference in RLHF, or the teachers in distillation.'],
    ['embedding table', 'Embedding table', 'A table with one row of numbers per token. Looking up a row turns a token ID into a vector.'],
    ['RMSNorm', 'RMSNorm', 'A step that rescales a vector so its average size stays steady before the next layer.'],
    ['CSA', 'CSA', 'Compressed sparse attention: a token reads a small, selected set of compressed history entries.'],
    ['HCA', 'HCA', 'Heavily compressed attention: the history squeezed far harder into summaries, trading detail for memory.'],
    ['mHC', 'mHC', 'Several parallel residual streams mixed by learned matrices that are constrained to stay stable.'],
    ['experts|expert', 'Expert', 'A specialist sub-network. A router sends each token to a few experts instead of running the whole layer.'],
    ['KV cache|attention-cache', 'KV cache', 'The stored keys and values for earlier tokens, kept so attention does not recompute them for every new token.'],
    ['prefill', 'Prefill', 'The first serving phase: the whole prompt is processed in parallel and the KV cache is filled.'],
    ['decode|decoding', 'Decode', 'The second serving phase: the reply is generated one token at a time, each step reading the cache.'],
    ['sampler', 'Sampler', 'The step that picks the next token from the model’s scores, sometimes with a little randomness.'],
    ['MCP', 'MCP', 'Model Context Protocol: a standard way for an app to offer tools and data to a model.'],
    ['prefix cache', 'Prefix cache', 'Saved work for the start of a conversation, so a repeated opening is not processed again.']
  ];
  // Only visible card prose: never SVG labels (a button cannot live there), diagrams, labs,
  // or the .fact lines that plain mode hides.
  const SKIP = 'h1, h2, h3, button, a, summary, label, code, pre, details, svg, figure, .num, .eq, .fact, ' +
    '.component-math, .micro-lab, .learning-strip, .learning-plate, script, style';
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const entries = TERMS.map(([match, term, definition]) => ({
    term, definition,
    pattern: new RegExp('(?<![\\w-])(' + match.split('|').map(escape).join('|') + ')(?![\\w-])', 'i')
  }));

  function markFirstMentions(cards) {
    const pending = new Set(entries);
    for (const card of cards) {
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT, {
        acceptNode: node => node.data.trim() && node.parentElement.closest('p') && !node.parentElement.closest(SKIP)
          ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (let node of nodes) {
        while (pending.size) {
          let best = null;
          for (const entry of pending) {
            const match = entry.pattern.exec(node.data);
            if (match && (!best || match.index < best.match.index)) best = {entry, match};
          }
          if (!best) break;
          const hit = node.splitText(best.match.index);
          const after = hit.splitText(best.match[0].length);
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'plain-term';
          button.dataset.term = best.entry.term;
          button.textContent = best.match[0];
          hit.replaceWith(button);
          pending.delete(best.entry);
          node = after;
        }
      }
    }
  }

  function init() {
    const cards = document.querySelectorAll('section.chapter .card');
    if (!cards.length) return;
    markFirstMentions(cards);
    const byTerm = new Map(entries.map(entry => [entry.term, entry]));
    const pop = document.createElement('div');
    pop.id = 'plain-gloss-pop';
    pop.setAttribute('role', 'tooltip');
    pop.setAttribute('popover', 'manual');
    pop.append(document.createElement('strong'), document.createElement('span'));
    document.body.append(pop);
    const canPop = typeof pop.showPopover === 'function';
    if (!canPop) pop.hidden = true;
    let active = null;

    function show(button) {
      const entry = byTerm.get(button.dataset.term);
      if (!entry) return;
      if (active && active !== button) active.removeAttribute('aria-describedby');
      active = button;
      pop.firstChild.textContent = entry.term;
      pop.lastChild.textContent = entry.definition;
      if (canPop) { if (!pop.matches(':popover-open')) pop.showPopover(); } else pop.hidden = false;
      button.setAttribute('aria-describedby', pop.id);
      place(button);
    }
    function place(button) {
      const box = button.getBoundingClientRect();
      const width = pop.offsetWidth, height = pop.offsetHeight;
      const below = box.bottom + 8 + height < innerHeight - 16;
      pop.style.left = Math.max(8, Math.min(innerWidth - width - 8, box.left)) + 'px';
      pop.style.top = Math.max(8, below ? box.bottom + 8 : box.top - height - 8) + 'px';
    }
    function hide() {
      if (!active) return;
      active.removeAttribute('aria-describedby');
      active = null;
      if (canPop) { if (pop.matches(':popover-open')) pop.hidePopover(); } else pop.hidden = true;
    }
    const termOf = event => event.target.closest?.('button.plain-term');
    // Hover belongs to the mouse. A tap toggles, judged by whether the definition was already
    // open when the finger came down, because the tap's own focus would otherwise reopen it first.
    let openAtPress = false;
    document.addEventListener('pointerover', event => {
      const b = termOf(event);
      if (b && event.pointerType === 'mouse') show(b);
    });
    document.addEventListener('pointerout', event => {
      const b = termOf(event);
      if (b && event.pointerType === 'mouse' && b === active && b !== document.activeElement && !b.contains(event.relatedTarget)) hide();
    });
    document.addEventListener('pointerdown', event => {
      const b = termOf(event);
      openAtPress = !!b && b === active;
    });
    document.addEventListener('focusin', event => { const b = termOf(event); if (b) show(b); else hide(); });
    document.addEventListener('click', event => {
      const b = termOf(event);
      if (!b) { if (active && !pop.contains(event.target)) hide(); return; }
      if (event.pointerType === 'mouse') show(b);
      else if (event.pointerType === 'touch' || event.pointerType === 'pen') { if (openAtPress) hide(); else show(b); }
      else if (b === active) hide(); else show(b);
      openAtPress = false;
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
    // Focus scrolls an off-screen term into view, so a focused term keeps its definition and
    // the definition follows it; a hovered one closes when the page moves under the pointer.
    addEventListener('scroll', () => {
      if (active && active === document.activeElement) place(active);
      else hide();
    }, {passive: true});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
