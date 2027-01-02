(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  if (window.OneTokenNav) {
    window.OneTokenNav.mountNav(document.querySelector('header.topbar'), {
      title: 'Plain language',
      rootHref: '../index.html',
      backHref: '../index.html#appendix',
      backLabel: '← Appendix',
      onHeightChange: () => {
        invalidateLayout();
        tourScrub.kick?.();
      }
    });
  }

  // Motion explains each change of state. Reduced motion keeps the same feedback as short
  // fades with no travel. Content is always in its final state without script or animation.
  const ARRIVE = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const canAnimate = typeof Element.prototype.animate === 'function';
  // While the narrated tour plays it drives the beat's 3D scene from its own smooth clock;
  // otherwise reading down the page does.
  const tourScrub = {section: null, progress: 0, kick: null};
  const layoutInvalidators = [];
  let activeTour = null;
  function invalidateLayout() {
    for (const fn of layoutInvalidators) fn();
    activeTour?.invalidateLayout?.();
  }
  function onReducedMotionChange(matches) {
    document.documentElement.classList.toggle('rm', matches);
    activeTour?.onReducedMotion?.(matches);
    tourScrub.kick?.();
  }
  const calm = window.CompanionControls?.watchReducedMotion
    ? window.CompanionControls.watchReducedMotion(onReducedMotionChange, {immediate: true})
    : (() => {
      const mql = matchMedia('(prefers-reduced-motion: reduce)');
      const forced = new URLSearchParams(location.search).get('rm') === '1';
      const current = () => forced || mql.matches;
      document.documentElement.classList.toggle('rm', current());
      mql.addEventListener?.('change', () => onReducedMotionChange(current()));
      return {get matches() { return current(); }};
    })();
  const mobileStage = matchMedia('(max-width: 720px)');
  let stageCollapsed = false;
  const stageToggles = [...document.querySelectorAll('.stage-toggle')];
  function setStageCollapsed(collapsed) {
    stageCollapsed = Boolean(collapsed);
    document.body.classList.toggle('stage-collapsed', stageCollapsed);
    for (const btn of stageToggles) {
      btn.setAttribute('aria-expanded', String(!stageCollapsed));
      btn.textContent = stageCollapsed ? 'Show 3D' : 'Hide 3D';
    }
    invalidateLayout();
    tourScrub.kick?.();
  }
  for (const btn of stageToggles) {
    btn.addEventListener('click', () => setStageCollapsed(!stageCollapsed));
  }
  const fadeIn = (el, delay = 0) => canAnimate && el.animate([{opacity: 0}, {opacity: 1}],
    {duration: 160, delay, easing: 'ease-out', fill: 'backwards'});

  // Beat 1, the focal moment: the phrase lands as one joined strip, then each piece slides to
  // its own place. Offsets are measured per row, so wrapped phrases snap apart correctly.
  function snapApart(tiles) {
    if (!canAnimate || !tiles.length) return;
    if (calm.matches) { tiles.forEach((tile, i) => fadeIn(tile, i * 30)); return; }
    let rowTop = null, rowStart = 0;
    tiles.forEach((tile, i) => {
      if (tile.offsetTop !== rowTop) { rowTop = tile.offsetTop; rowStart = tile.offsetLeft; }
      const packed = rowStart + [...tiles].slice(0, i).filter(t => t.offsetTop === rowTop)
        .reduce((x, t) => x + t.offsetWidth, 0);
      const shift = packed - tile.offsetLeft;
      // Hold the joined strip linearly, then ease each piece into place.
      const joined = {transform: `translateX(${shift}px)`, borderColor: 'transparent', backgroundColor: '#f3e3b5'};
      tile.animate([
        {...joined, offset: 0, easing: 'linear'},
        {...joined, offset: 0.3, easing: ARRIVE},
        {transform: 'none'}
      ], {duration: 620, delay: i * 28, easing: 'linear', fill: 'backwards'});
    });
  }

  // Beat 3: one marker travels under the ribbon to the chosen band.
  function moveLens(lens, segment) {
    const x = segment.offsetLeft, w = Math.max(segment.offsetWidth, 4);
    lens.style.transform = `translateX(${x}px) scaleX(${w})`;
  }

  // Beat 4: newly called helpers light up in reading order, starting from their resting look;
  // helpers on both teams stay still, and the rest dim at once (CSS transition).
  const DORMANT = '#e1e6db', ACTIVE = '#195543';
  function wakeWave(woken) {
    if (!canAnimate) return;
    woken.forEach((tile, k) => {
      const delay = k * (calm.matches ? 25 : 45);
      const timing = {duration: calm.matches ? 160 : 340, delay, easing: calm.matches ? 'ease-out' : ARRIVE, fill: 'backwards'};
      const colour = calm.matches
        ? [{backgroundColor: DORMANT}, {backgroundColor: ACTIVE}]
        : [{backgroundColor: DORMANT, transform: 'scale(1)'}, {transform: 'scale(1.06)', offset: 0.45}, {backgroundColor: ACTIVE, transform: 'scale(1)'}];
      tile.animate(colour, timing);
      tile.animate(calm.matches ? [{opacity: 0}, {opacity: 1}] : [{transform: 'scale(0)'}, {transform: 'scale(1)'}],
        {...timing, pseudoElement: '::after'});
    });
  }

  // Beat 5: the newest word types itself in, one whole letter at a time.
  function revealWord(word) {
    if (!canAnimate) return;
    if (calm.matches) { fadeIn(word); return; }
    const letters = [...word.textContent].map(char => Object.assign(document.createElement('span'), {textContent: char}));
    word.replaceChildren(...letters);
    letters.forEach((letter, i) => letter.animate([{opacity: 0}, {opacity: 1}], {duration: 1, delay: i * 45, fill: 'backwards'}));
  }

  function choices(attribute, render) {
    const buttons = [...document.querySelectorAll('[data-' + attribute + ']')];
    function select(active) {
      for (const button of buttons) button.setAttribute('aria-pressed', String(button === active));
      render(active.dataset[attribute], active.textContent);
    }
    for (const button of buttons) button.addEventListener('click', () => select(button));
    select(buttons.find(button => button.getAttribute('aria-pressed') === 'true'));
  }

  const prompts = window.RealTokenTraces.prompts;
  const weather = prompts.find(p => p.text === "What's the weather in Paris?");
  const phrases = {
    tower: prompts.find(p => p.text === 'The Eiffel Tower is in Paris.').tokens.slice(0, 6),
    cat: prompts.find(p => p.text === 'The cat sat on the mat').tokens.slice(0, 3),
    weather: weather.tokens.slice(0, 4)
  };
  let firstPhrase = true;
  choices('phrase', key => {
    const tokens = phrases[key];
    const tiles = tokens.map(piece => {
      const tile = document.createElement('span');
      tile.textContent = piece;
      return tile;
    });
    byId('puzzle').replaceChildren(...tiles);
    if (!firstPhrase) snapApart(tiles);
    firstPhrase = false;
    byId('piece-note').textContent = tokens.length + ' pieces: ' + tokens.map(t => '“' + t.trim() + '”').join(', ') + '.';
  });

  choices('practice', state => {
    const trained = state === 'after';
    const shares = trained ? [72, 26, 2] : [34, 33, 33];
    document.querySelectorAll('.guesses i').forEach((bar, i) => bar.style.setProperty('--share', String(shares[i] / 100)));
    byId('practice-note').textContent = trained
      ? 'In this made-up example, rain now leads. Street still fits. Toast has nearly dropped away.'
      : 'Before practice, rain, street and toast are almost tied in this made-up example.';
  });

  // Layer zero, averaged across heads, at the first piece of Paris. Later
  // pieces cannot change this causal row, even when the question continues.
  const row = weather.attn[window.RealTokenTraces.layers.indexOf(0)].mean;
  const segments = row.map(share => {
    const segment = document.createElement('span');
    segment.style.flex = String(share);
    byId('ribbon').append(segment);
    return segment;
  });
  const lens = document.createElement('i');
  lens.className = 'ribbon-lens';
  byId('ribbon').append(lens);
  let lensIndex = -1;
  addEventListener('resize', () => { if (lensIndex >= 0) moveLens(lens, segments[lensIndex]); });
  choices('clue', (piece, word) => {
    const i = weather.tokens.indexOf(piece);
    segments.forEach((segment, j) => segment.classList.toggle('selected', i === j));
    lensIndex = i;
    moveLens(lens, segments[i]);
    const name = i === weather.focus ? 'The first piece of “Paris”' : '“' + word + '”';
    byId('clue-note').textContent = name + ' gets ' + (row[i] * 100).toFixed(1) + '% of the attention in this snapshot. Each band is one piece, in reading order.';
  });

  const teams = {travel: [0, 7, 15, 19, 24, 34], cooking: [2, 8, 15, 20, 28, 33], music: [4, 7, 12, 23, 26, 31]};
  const tiles = Array.from({length: 36}, () => {
    const tile = document.createElement('span');
    byId('team-grid').append(tile);
    return tile;
  });
  let previousTeam = null;
  choices('team', (team, name) => {
    tiles.forEach((tile, i) => tile.classList.toggle('awake', teams[team].includes(i)));
    if (previousTeam && previousTeam !== team) {
      wakeWave(teams[team].filter(i => !teams[previousTeam].includes(i)).map(i => tiles[i]));
    }
    previousTeam = team;
    byId('team-note').textContent = name + ' wakes six of these thirty-six. A large model like DeepSeek‑V4‑Pro calls six of its 384 helpers for each piece.';
  });

  const tool = byId('weather-tool');
  const guess = byId('guess');
  let count = 0;
  function reply(grew = false) {
    const words = tool.checked ? ['is', 'raining', 'this', 'morning.'] : ['might', 'be', 'sunny', 'today.'];
    const complete = count === words.length;
    const parts = ['In Paris it'];
    let newest = null;
    words.slice(0, count).forEach((text, i) => {
      const word = document.createElement('span');
      word.className = 'word';
      word.textContent = text;
      parts.push(' ', word);
      if (i === count - 1) newest = word;
    });
    if (!complete) parts.push('…');
    byId('answer').replaceChildren(...parts);
    if (grew && newest) revealWord(newest);
    guess.textContent = complete ? 'Start the reply again' : 'Guess the next word';
    return complete;
  }
  tool.addEventListener('change', () => {
    byId('weather-note').textContent = tool.checked
      ? 'Practice weather report from Paris: rain this morning. The assistant can use that detail now.'
      : 'No report checked. The assistant can only guess.';
    count = 0;
    reply();
  });
  guess.addEventListener('click', () => {
    count = count === 4 ? 0 : count + 1;
    reply(count > 0);
  });

  beatBar();
  arrivalDemos();
  let stagesMounted = false;
  function mountStagesWhenReady() {
    if (stagesMounted || !window.SpineStagePool) return;
    stagesMounted = true;
    stageScenes();
  }
  mountStagesWhenReady();
  if (!stagesMounted) {
    document.addEventListener('DOMContentLoaded', mountStagesWhenReady, {once: true});
    addEventListener('load', mountStagesWhenReady, {once: true});
  }

  // 3D stages, as in the Journey: one shared canvas follows the beat on screen, and reading
  // down a beat scrubs its scene (the camera flies between stations as the beat moves on).
  // Each entry is [lesson step, scene, start, end, camera?] and the beat's progress walks through them.
  function stageScenes() {
    if (!window.SpineStagePool) return;
    const TIMELINE = {
      'ev-pieces': [['2.1', '1c', 0.02, 0.98]],
      'ev-practice': [['3.1', '2a', 0.1, 0.9], ['3.2', '2b', 0.1, 0.9], ['3.3', '2c', 0.1, 0.9]],
      'ev-clues': [['7.2', '5c', 0.1, 0.9, 'close'], ['7.2', '5d', 0.1, 0.9, 'director']],
      'ev-helpers': [['7.3', '5e', 0.05, 0.95]],
      'ev-reply': [['10.2', '6d', 0.1, 0.9, 'close'], ['12.1', '7a', 0.1, 0.98]]
    };
    // The engine's own pins name engineering parts; this page names what they do.
    const PLAIN_LABELS = {
      ribbon: 'your words', blade: 'cutting into pieces', vocab: 'a fixed box of pieces',
      head: 'a guess for every piece', loss: 'how wrong the guess was', grad: 'small corrections',
      cluster: 'thousands of computers', mask: 'only looking back', blocks: 'earlier words, summed up',
      window: 'the most recent pieces', indexer: 'picking the best clues', router: 'choosing the helpers',
      shared: 'one helper that always works', experts: 'only 6 of 384 helpers work', sampler: 'picking the next piece',
      bench: 'the weather app', backtrack: 'the answer goes back in', 'paris-attention': 'looking back at “Paris”',
      bead: '“Paris”', weights: 'what it has learned',
      // The in-world screen speaks plainly too, and reports the same rain as Beat 5's demo.
      screen: {header: 'reply arriving', tool: 'asks the weather app', call: 'Paris, right now',
        result: 'weather app: rain this morning', stop: '', status: 'reading your question…',
        answer: 'In Paris it is raining this morning.'}
    };
    const clamp01 = v => Math.max(0, Math.min(1, v));
    const phone = matchMedia('(max-width: 767px)');
    const quality = new URLSearchParams(location.search).get('quality') || undefined;
    const pool = window.SpineStagePool.create({quality, labels: PLAIN_LABELS, token: window.OneTokenSpec?.PRESETS.paris || { word: 'Paris', spaced: ' Paris', id: 11111 }});
    const slots = pool.mountSlots(document);
    // Read-only hook for the browser gate, like the Journey's window.__journey.
    window.__everyday = Object.freeze({get stage() { return pool.stats(); }});
    let queued = false;
    let layoutDirty = true;
    let slotCache = [];
    function measureSlots() {
      const sy = scrollY;
      slotCache = slots.map(slot => {
        const section = slot.closest('section');
        const stage = slot.closest('.stage');
        const secRect = section.getBoundingClientRect();
        const stRect = stage.getBoundingClientRect();
        const slotRect = slot.getBoundingClientRect();
        const secStyle = getComputedStyle(section);
        const stStyle = getComputedStyle(stage);
        const sectionDocTop = secRect.top + sy;
        const borderTop = parseFloat(secStyle.borderTopWidth) || 0;
        const padTop = parseFloat(secStyle.paddingTop) || 0;
        const borderBottom = parseFloat(secStyle.borderBottomWidth) || 0;
        const padBottom = parseFloat(secStyle.paddingBottom) || 0;
        return {
          slot,
          section,
          sectionDocTop,
          sectionHeight: secRect.height,
          stageNaturalDocTop: sectionDocTop + borderTop + padTop,
          stageContentDocBottom: sectionDocTop + secRect.height - borderBottom - padBottom,
          stageStickyTop: parseFloat(stStyle.top) || 0,
          stageHeight: stRect.height,
          slotOffsetInStage: slotRect.top - stRect.top,
          slotHeight: slotRect.height
        };
      });
      layoutDirty = false;
    }
    function frame() {
      queued = false;
      const reducedMotion = calm.matches;
      if (mobileStage.matches && stageCollapsed) { pool.sync({slot: '__none__', reducedMotion}); return; }
      if (layoutDirty) measureSlots();
      const sy = scrollY, vh = innerHeight, target = vh * 0.5;
      let bestEntry = null, bestScore = -Infinity;
      for (const entry of slotCache) {
        if (entry.slotHeight < 16) continue;
        const minTop = entry.stageNaturalDocTop - sy;
        const maxTop = entry.stageContentDocBottom - entry.stageHeight - sy;
        const stageTop = Math.max(minTop, Math.min(entry.stageStickyTop, maxTop));
        const top = stageTop + entry.slotOffsetInStage;
        const bottom = top + entry.slotHeight;
        if (bottom <= 0 || top >= vh) continue;
        const visible = (Math.min(vh, bottom) - Math.max(0, top)) / entry.slotHeight;
        const score = visible * 2 - Math.abs((top + bottom) / 2 - target) / vh;
        if (score > bestScore) { bestScore = score; bestEntry = entry; }
      }
      if (!bestEntry) { pool.sync({slot: '__none__', reducedMotion}); return; }
      const {slot: best, section, sectionDocTop, sectionHeight} = bestEntry;
      // 0 when the stage pins near the top, 1 as the beat's last line leaves.
      const beatTop = sectionDocTop - sy;
      const scrolled = clamp01((vh * 0.1 - beatTop) / Math.max(1, sectionHeight - vh * 0.9));
      const progress = tourScrub.section === section ? clamp01(tourScrub.progress) : scrolled;
      const steps = TIMELINE[best.dataset.slotId];
      const i = Math.min(steps.length - 1, Math.floor(progress * steps.length));
      const within = clamp01(progress * steps.length - i);
      const [step, scene, from, to, shot] = steps[i];
      best.dataset.step = step;
      best.dataset.spatialBeat = scene;
      best.dataset.localT = (from + (to - from) * within).toFixed(3);
      // Phones get the engine's close shot so the mechanism fills the smaller stage.
      best.dataset.camera = phone.matches ? 'close' : (shot || 'director');
      pool.sync({slot: best, reducedMotion});
    }
    const kick = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
    const markDirty = () => { layoutDirty = true; kick(); };
    layoutInvalidators.push(() => { layoutDirty = true; });
    tourScrub.kick = kick;
    addEventListener('scroll', kick, {passive: true});
    addEventListener('resize', markDirty);
    if (typeof mobileStage.addEventListener === 'function') mobileStage.addEventListener('change', markDirty);
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(markDirty).observe(document.documentElement);
    }
    document.fonts?.ready.then(markDirty);
    kick();
  }

  // Each beat plays its own demo once as it comes into view, on the choice already selected,
  // so the motion is seen without hunting for a different button first.
  function arrivalDemos() {
    if (!canAnimate || typeof IntersectionObserver !== 'function') return;
    const demos = {
      pieces: () => snapApart([...byId('puzzle').children]),
      practice: () => document.querySelectorAll('.guesses i').forEach((bar, i) => {
        if (calm.matches) { fadeIn(bar, i * 30); return; }
        bar.animate([{transform: 'scaleX(0)'}, {transform: getComputedStyle(bar).transform}],
          {duration: 520, delay: i * 70, easing: ARRIVE, fill: 'backwards'});
      }),
      clues: () => {
        if (calm.matches) { fadeIn(lens); return; }
        lens.animate([{transform: 'translateX(0) scaleX(0)'}, {transform: lens.style.transform}],
          {duration: 620, easing: ARRIVE, fill: 'backwards'});
      },
      helpers: () => wakeWave(tiles.filter(tile => tile.classList.contains('awake'))),
      reply: () => {
        const opening = byId('answer');
        if (opening.children.length) return;
        const line = Object.assign(document.createElement('span'), {className: 'word', textContent: opening.textContent});
        opening.replaceChildren(line);
        revealWord(line);
      }
    };
    // Watch the demo panel itself, so the motion plays while it is actually on screen.
    const seen = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        seen.unobserve(entry.target);
        setTimeout(demos[entry.target.closest('section').id], 200);
      }
    }, {threshold: 0.85});
    for (const id of Object.keys(demos)) seen.observe(byId(id).querySelector('.workbench'));
  }

  // Beat bar: a stepper that follows the scroll, the narrated tour (tour.js) and a Go deeper
  // menu. Without script the page is still one readable scroll.
  function beatBar() {
    const bar = document.querySelector('.beat-bar');
    const stops = [document.querySelector('.opening'), ...document.querySelectorAll('main > section')];
    const pos = byId('beat-pos'), prev = byId('beat-prev'), next = byId('beat-next');
    const deeper = document.querySelector('.beat-deeper'), deeperBeat = byId('deeper-beat');
    let current = -1, queued = false, stopsDirty = true, stopTops = [], docScrollHeight = 0;
    for (const stop of stops) stop.querySelector('h1, h2').tabIndex = -1;

    function measureStops() {
      const sy = scrollY;
      stopTops = stops.map(stop => stop.getBoundingClientRect().top + sy);
      docScrollHeight = document.documentElement.scrollHeight;
      stopsDirty = false;
    }
    function setCurrent(i) {
      if (i === current) return;
      current = i;
      pos.textContent = i === 0 ? 'Start · ~3 min' : 'Beat ' + i + ' of ' + (stops.length - 1);
      prev.disabled = i === 0;
      next.disabled = i === stops.length - 1;
      const bridge = stops[Math.max(i, 1)].querySelector('.bridge');
      if (bridge) deeperBeat.href = bridge.getAttribute('href');
    }
    function track() {
      queued = false;
      if (stopsDirty) measureStops();
      const sy = scrollY;
      const atEnd = innerHeight + sy >= docScrollHeight - 2;
      const cutoff = sy + innerHeight * 0.4;
      let i = 0;
      for (let j = 0; j < stopTops.length; j++) {
        if (stopTops[j] <= cutoff) i = j;
      }
      setCurrent(atEnd ? stops.length - 1 : i);
    }
    function beatText(i) {
      const scope = i === 0 ? stops[0] : stops[i].querySelector('.story');
      return [...scope.querySelectorAll('h1, h2, p:not(.time)')]
        .map(el => el.innerText.replace(/\s+/g, ' ').trim()).join(' ');
    }
    const onScrub = (stop, progress) => {
      tourScrub.section = stop >= 0 ? stops[stop] : null;
      tourScrub.progress = progress;
      tourScrub.kick?.();
    };
    const tour = window.EverydayTour?.mount({stops, textOf: beatText, currentStop: () => current, reduce: calm, onScrub});
    activeTour = tour || null;
    // While the tour plays, the stepper moves the tour; otherwise it scrolls to the beat.
    function go(i) {
      const index = Math.max(0, Math.min(stops.length - 1, i));
      if (tour?.playing) { tour.jumpTo(index); setCurrent(index); return; }
      const target = stops[index];
      target.scrollIntoView({behavior: calm.matches ? 'auto' : 'smooth', block: 'start'});
      target.querySelector('h1, h2').focus({preventScroll: true});
      setCurrent(index);
    }

    prev.addEventListener('click', () => go(current - 1));
    next.addEventListener('click', () => go(current + 1));
    document.addEventListener('click', event => { if (deeper.open && !deeper.contains(event.target)) deeper.open = false; });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && deeper.open) {
        deeper.open = false;
        deeper.querySelector('summary').focus();
      }
    });
    window.CompanionControls?.bindGuidedKeys({
      onTogglePlay: () => byId('tour-play')?.click(),
      onPrev: () => go(current - 1),
      onNext: () => go(current + 1),
      onToggleMute: () => {
        const muteBtn = byId('tour-mute');
        if (muteBtn && !muteBtn.disabled) muteBtn.click();
      }
    });
    const markStopsDirty = () => { stopsDirty = true; track(); };
    layoutInvalidators.push(() => { stopsDirty = true; });
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(track); } }, {passive: true});
    addEventListener('resize', markStopsDirty);
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(markStopsDirty).observe(document.documentElement);
    }
    document.fonts?.ready.then(markStopsDirty);
    bar.hidden = false;
    document.body.classList.add('has-beat-bar');
    track();
  }
})();
