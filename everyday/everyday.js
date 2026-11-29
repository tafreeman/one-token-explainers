(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  SuiteLinks.mountSuiteMenu(document.querySelector('.suite-home'), {currentPage: 'everyday'});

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
  choices('phrase', key => {
    const tokens = phrases[key];
    byId('puzzle').replaceChildren(...tokens.map((piece, i) => {
      const tile = document.createElement('span');
      tile.textContent = piece;
      tile.style.setProperty('--delay', (i * 35) + 'ms');
      return tile;
    }));
    byId('piece-note').textContent = tokens.length + ' pieces: ' + tokens.map(t => '“' + t.trim() + '”').join(', ') + '.';
  });

  choices('practice', state => {
    const trained = state === 'after';
    const shares = trained ? [72, 26, 2] : [34, 33, 33];
    document.querySelectorAll('.guesses i').forEach((bar, i) => bar.style.setProperty('--share', shares[i] + '%'));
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
  choices('clue', (piece, word) => {
    const i = weather.tokens.indexOf(piece);
    segments.forEach((segment, j) => segment.classList.toggle('selected', i === j));
    const name = i === weather.focus ? 'The first piece of “Paris”' : '“' + word + '”';
    byId('clue-note').textContent = name + ' gets ' + (row[i] * 100).toFixed(1) + '% of the attention in this snapshot. Each band is one piece, in reading order.';
  });

  const teams = {travel: [0, 7, 15, 19, 24, 34], cooking: [2, 8, 15, 20, 28, 33], music: [4, 7, 12, 23, 26, 31]};
  const tiles = Array.from({length: 36}, () => {
    const tile = document.createElement('span');
    byId('team-grid').append(tile);
    return tile;
  });
  choices('team', (team, name) => {
    tiles.forEach((tile, i) => {
      const awake = teams[team].includes(i);
      tile.classList.toggle('awake', awake);
      tile.textContent = awake ? '✓' : '';
    });
    byId('team-note').textContent = name + ' wakes six of the thirty-six helpers. The others sit out this turn.';
  });

  const tool = byId('weather-tool');
  const guess = byId('guess');
  let count = 0;
  function reply() {
    const words = tool.checked ? ['is', 'raining', 'this', 'morning.'] : ['might', 'be', 'sunny', 'today.'];
    const complete = count === words.length;
    byId('answer').textContent = ['In Paris it', ...words.slice(0, count)].join(' ') + (complete ? '' : '…');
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
    reply();
  });
})();
