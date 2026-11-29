(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  SuiteLinks.mountSuiteMenu(document.querySelector('.suite-home'), {currentPage: 'everyday'});

  // Motion explains each change of state. Reduced motion keeps the same feedback as short
  // fades with no travel. Content is always in its final state without script or animation.
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const ARRIVE = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const canAnimate = typeof Element.prototype.animate === 'function';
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
      ? 'In this example, rain now leads. Street still fits. Toast has nearly dropped away.'
      : 'Before practice, rain, street and toast are almost tied in this example.';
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
    byId('team-note').textContent = name + ' wakes six of the thirty-six helpers. The others sit out this turn.';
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

  // Beat bar: a stepper that follows the scroll, narration read by the device's own voice,
  // and a Go deeper menu. Without script the page is still one readable scroll.
  function beatBar() {
    const bar = document.querySelector('.beat-bar');
    const stops = [document.querySelector('.opening'), ...document.querySelectorAll('main > section')];
    const pos = byId('beat-pos'), prev = byId('beat-prev'), next = byId('beat-next');
    const narrate = byId('beat-narrate'), deeper = document.querySelector('.beat-deeper'), deeperBeat = byId('deeper-beat');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const synth = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;
    const PLAY_ICON = 'M4.5 2.5v11l9-5.5z', STOP_ICON = 'M4 4h8v8H4z';
    let current = -1, utterance = null, queued = false;
    for (const stop of stops) stop.querySelector('h1, h2').tabIndex = -1;

    function setNarrating(on) {
      narrate.querySelector('span').textContent = on ? 'Stop narration' : 'Play narration';
      narrate.querySelector('path').setAttribute('d', on ? STOP_ICON : PLAY_ICON);
    }
    function stopNarration() {
      if (!utterance) return;
      utterance = null;
      synth.cancel();
      setNarrating(false);
    }
    function setCurrent(i) {
      if (i === current) return;
      current = i;
      pos.textContent = i === 0 ? 'Start · 4 min' : 'Beat ' + i + ' of ' + (stops.length - 1);
      prev.disabled = i === 0;
      next.disabled = i === stops.length - 1;
      const bridge = stops[Math.max(i, 1)].querySelector('.bridge');
      if (bridge) deeperBeat.href = bridge.getAttribute('href');
      stopNarration();
    }
    function track() {
      queued = false;
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      let i = 0;
      stops.forEach((stop, j) => { if (stop.getBoundingClientRect().top <= innerHeight * 0.4) i = j; });
      setCurrent(atEnd ? stops.length - 1 : i);
    }
    function go(i) {
      const target = stops[Math.max(0, Math.min(stops.length - 1, i))];
      target.scrollIntoView({behavior: reduce.matches ? 'auto' : 'smooth', block: 'start'});
      target.querySelector('h1, h2').focus({preventScroll: true});
      setCurrent(stops.indexOf(target));
    }
    function beatText(i) {
      const scope = i === 0 ? stops[0] : stops[i].querySelector('.story');
      return [...scope.querySelectorAll('h1, h2, p:not(.time)')]
        .map(el => el.innerText.replace(/\s+/g, ' ').trim()).join(' ');
    }

    prev.addEventListener('click', () => go(current - 1));
    next.addEventListener('click', () => go(current + 1));
    if (synth) {
      narrate.addEventListener('click', () => {
        if (utterance) { stopNarration(); return; }
        const spoken = new SpeechSynthesisUtterance(beatText(current));
        spoken.lang = document.documentElement.lang || 'en';
        spoken.onend = () => {
          if (utterance !== spoken) return;
          utterance = null;
          setNarrating(false);
        };
        // A device with no working voice errors at once; say so instead of a silent button.
        spoken.onerror = event => {
          if (utterance !== spoken) return;
          utterance = null;
          setNarrating(false);
          if (event.error === 'interrupted' || event.error === 'canceled') return;
          narrate.disabled = true;
          narrate.querySelector('span').textContent = 'Narration unavailable';
        };
        synth.cancel();
        utterance = spoken;
        setNarrating(true);
        synth.speak(spoken);
      });
      addEventListener('pagehide', () => synth.cancel());
    } else {
      narrate.hidden = true;
    }
    document.addEventListener('click', event => { if (deeper.open && !deeper.contains(event.target)) deeper.open = false; });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && deeper.open) {
        deeper.open = false;
        deeper.querySelector('summary').focus();
      }
    });
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(track); } }, {passive: true});
    addEventListener('resize', track);
    bar.hidden = false;
    document.body.classList.add('has-beat-bar');
    track();
  }
})();
