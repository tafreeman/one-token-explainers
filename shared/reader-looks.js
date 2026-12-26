/* The reader owns routing, audio and frame timing. Appearance only changes the
   parameters of its next draw. Resolve early so a saved look is in place at first paint. */
(function (root) {
  'use strict';

  const themes = ['original', 'studio', 'schematic'];
  const valid = value => themes.includes(value) ? value : null;
  const resolve = (query, saved, site) => valid(query) || valid(saved) || valid(site) || 'original';
  const key = 'one-token.reader.theme';
  const name = value => value[0].toUpperCase() + value.slice(1);
  const interactive = ['attend', 'route', 'stack', 'predict', 'stream'];
  const shotFor = (three, id) => {
    if (!three) return null;
    if (id === '26-sample' || id === '6e') return 'stream';
    return interactive.includes(three.studioBeat) ? three.studioBeat : null;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = { resolve, shotFor };
  if (!root) return;

  const html = document.documentElement;
  const site = resolve(null, null, html.dataset.defaultTheme);
  const query = new URLSearchParams(location.search).get('theme');
  let saved, blocked = false;
  try { saved = valid(localStorage.getItem(key)); } catch { blocked = true; }
  let theme = resolve(query, saved, site);
  function apply() {
    if (theme === 'original') delete html.dataset.theme;
    else html.dataset.theme = theme;
  }
  apply();

  function palette() {
    if (theme === 'original') return null;
    const css = getComputedStyle(html);
    const read = prop => css.getPropertyValue('--stage-' + prop).trim();
    if (!read('paper')) return null; // stylesheet unavailable
    const colors = { theme };
    for (const prop of ['paper', 'ink', 'minor', 'thread', 'wire', 'hot', 'case', 'deck', 'lines', 'floor', 'key', 'rim', 'cache', 'tool', 'fault']) {
      colors[prop] = read(prop);
    }
    for (const prop of ['light', 'edge', 'glass', 'gain', 'width']) colors[prop] = Number(read(prop));
    return Object.freeze(colors);
  }

  function picker($, change) {
    const panel = $('themePanel'), trigger = $('themeButton'), appearance = $('appearance');
    const choices = Array.from(panel.querySelectorAll('input'));
    function refresh() {
      for (const radio of choices) radio.checked = theme === radio.value;
      trigger.querySelector('span').textContent = theme === 'original' ? 'Theme' : 'Theme · ' + name(theme);
      trigger.setAttribute('aria-label', trigger.querySelector('span').textContent);
      trigger.title = 'Theme · ' + name(theme);
      $('themeStatus').textContent = blocked ? 'Storage unavailable' : saved ? name(saved) + ' saved' : 'Site default · ' + name(site);
      $('clearTheme').hidden = !saved;
      $('saveTheme').disabled = blocked || saved === theme;
    }
    function open(on) {
      panel.hidden = !on;
      trigger.setAttribute('aria-expanded', String(on));
      if (on) choices.find(r => r.checked).focus({ preventScroll: true });
    }
    trigger.onclick = () => open(panel.hidden);
    panel.onchange = e => {
      if (!valid(e.target.value)) return;
      // Keep the scroll coordinate fixed while the sticky plate gains or loses tools.
      const y = scrollY;
      theme = e.target.value;
      apply();
      refresh();
      change();
      if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' });
    };
    function persist(value) {
      try {
        if (value) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
        saved = value;
      } catch { blocked = true; }
      refresh();
      choices.find(r => r.checked).focus({ preventScroll: true });
    }
    $('saveTheme').onclick = () => persist(theme);
    $('clearTheme').onclick = () => persist(null);
    document.addEventListener('pointerdown', e => { if (!appearance.contains(e.target)) open(false); });
    appearance.onfocusout = e => { if (e.relatedTarget && !appearance.contains(e.relatedTarget)) open(false); };
    appearance.onkeydown = e => {
      if (e.key !== 'Escape' || panel.hidden) return;
      open(false);
      trigger.focus({ preventScroll: true });
    };
    refresh();
    appearance.hidden = false;
  }

  function mount({ ensure3d, ensurePool, hide3d, kickFrame, isReduced, loadModel }) {
    const $ = id => document.getElementById(id);
    const hero = $('modelHero'), slot = $('heroSlot'), lesson = $('lessonTools');
    const desktop = matchMedia('(min-width: 900px)');
    const spec = root.OneTokenModelSpec;
    const layers = spec.get('layers');
    const tools = document.createElement('div');
    tools.className = 'model-tools';
    tools.setAttribute('role', 'group');
    tools.setAttribute('aria-label', 'Explore the model');
    const rail = [...hero.querySelectorAll('button[data-shot]')];
    let route, three, id, mobile, token, shot, heroShot = 'attend';
    let colors = palette(), loading = false, ready = false, failed = false;
    let view, version = 0, drag, lastKey = '', started = null;
    const initial = () => ({ focus: -1, expert: -1, layer: Math.ceil(layers / 2), split: false, yaw: 0, depth: 1, connection: null });
    const queryIndex = () => view.focus < 0 ? token.focusIndex : view.focus;
    function selectConnection(connection) {
      if (connection && (connection.preset !== token.key || connection.query !== queryIndex())) return;
      view.connection = connection;
      view.pulseStarted = performance.now();
    }

    function onReply(text) {
      if (shot !== 'stream') return;
      const caption = tools.querySelector('.caption');
      const next = 'Example reply · ' + text;
      if (caption.textContent !== next) caption.textContent = next;
    }
    function params() {
      return { ...view, shot, version, onReply, dragging: !!drag?.moved, reduced: isReduced(), started: route ? null : started };
    }
    function draw() {
      version++;
      if (route) { kickFrame(); return; }
      if (hero.hidden || !ready || !colors) return;
      const pool = ensurePool();
      if (!pool) return; // the bundled engine may still be resolving
      if (pool.stats().failed) { fallback(); return; }
      pool.sync({ slot, token, engine: 'restaged', palette: colors, model: params(), localT: shot === 'stream' || (shot === 'attend' && view.focus >= 0) ? 1 : .48 });
    }

    function build() {
      tools.replaceChildren();
      tools.classList.toggle('attention', shot === 'attend');
      tools.classList.toggle('camera-only', shot === 'explore');
      tools.classList.toggle('hint', shot === 'explore' && !['embed', 'compressed'].includes(three.studioBeat));
      function row(cls) {
        const r = document.createElement('div');
        r.className = cls;
        tools.append(r);
        return r;
      }
      function button(parent, label, action, title) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        if (title) { b.title = title; b.setAttribute('aria-label', title); }
        b.onclick = () => { action(); update(); };
        parent.append(b);
        return b;
      }
      if (shot === 'attend' || shot === 'route') {
        const words = row('row word-set');
        const attend = shot === 'attend';
        if (attend) {
          words.setAttribute('role', 'group');
          words.setAttribute('aria-label', 'Query word');
          words.append('Query');
        }
        const list = attend ? token.words : root.ReaderRestaged.experts(token);
        list.forEach((item, i) => {
          const field = attend ? 'focus' : 'expert';
          button(words, attend ? item : '#' + (item + 1), () => {
            view[field] = view[field] === i ? -1 : i;
            if (attend && view.connection?.query !== queryIndex()) selectConnection(null);
            if (!route) started = performance.now();
          }, attend ? 'Trace ' + item + ' at position ' + (i + 1) : 'Inspect expert ' + (item + 1));
        });
      }
      if (shot === 'attend') {
        const sources = row('row source-set');
        sources.setAttribute('role', 'group');
        sources.append('Source');
        token.words.slice(0, -1).forEach((word, i) => {
          button(sources, word, () => selectConnection(root.ReaderRestaged.connectionFor(token, queryIndex(), i)),
            'Choose source ' + word + ' at position ' + (i + 1)).className = 'source';
        });
        button(sources, 'Clear', () => selectConnection(null), 'Clear connection').className = 'clear';
      }
      if (shot === 'stack') {
        const r = row('step');
        const label = document.createElement('label');
        label.htmlFor = 'layerNumber';
        const input = document.createElement('input');
        input.type = 'range';
        input.id = 'layerNumber';
        input.min = 1;
        input.max = layers;
        input.oninput = () => { view.layer = +input.value; view.split = true; update(); };
        r.append(label, input);
        button(r, 'Separate', () => { view.split = !view.split; }).className = 'split';
      }
      const views = row('row views');
      button(views, '↶', () => turn(-15), 'Turn left');
      button(views, '↷', () => turn(15), 'Turn right');
      const depth = document.createElement('select');
      depth.setAttribute('aria-label', 'Camera depth');
      for (const text of ['Glance', 'Story', 'Engineer']) depth.add(new Option(text, text));
      depth.onchange = () => { view.depth = depth.selectedIndex; update(); };
      views.append(depth);
      button(views, 'Reset', () => { view = initial(); started = null; });
      const caption = row('caption');
      caption.setAttribute('role', 'status');
    }

    function describe() {
      const { expert, split, layer } = view;
      switch (shot) {
        case 'explore':
          if (three.studioBeat === 'embed') return 'Illustrative values';
          if (three.studioBeat === 'compressed') return 'Illustrative blocks';
          return 'Drag to turn';
        case 'attend':
          if (!queryIndex()) return '"' + token.words[0] + '" can only read itself.';
          if (view.connection) {
            const { query: from, source, weight } = view.connection;
            return '“' + token.words[from] + '” assigns ' + (100 * weight).toFixed(2) +
              '% of its illustrative attention to “' + token.words[source] + '”.';
          }
          return 'Pick an arc for its illustrative weight. Drag to turn.';
        case 'route':
          if (expert >= 0) return 'Expert #' + (root.ReaderRestaged.experts(token)[expert] + 1) + ' receives “' + token.word + '” alongside ' + (spec.get('experts.active') - 1) + ' other routed experts.';
          if (route && !isReduced()) {
            return 'Follow #' + (root.ReaderRestaged.experts(token)[0] + 1) +
              spec.render(' as an example. {experts.active} of {experts.routed} experts run, plus the shared expert.');
          }
          return spec.render('Inspect {experts.active} picks from {experts.routed} experts. The shared expert also runs.');
        case 'stack':
          return (split ? 'Layer ' + layer + ' isolated' : layers + ' layers together') + ' · ' + spec.get('streams') + ' residual streams';
        case 'predict':
          return spec.render('Showing a sample of {vocab|fmt} scores. ') + '“' + token.nextWord.trim() + '” ranks first.';
        case 'stream':
          return 'Example reply · ' + token.sentence;
      }
    }
    function update() {
      tools.querySelectorAll('.word-set button').forEach((b, i) => {
        b.setAttribute('aria-pressed', String((shot === 'attend' ? queryIndex() : view.expert) === i));
        if (shot === 'attend') {
          const traced = queryIndex();
          b.toggleAttribute('data-focus', i === traced);
          b.toggleAttribute('data-source', i < traced);
        } else if (shot === 'route') {
          b.toggleAttribute('data-focus', !!route && !isReduced() && view.expert < 0 && i === 0);
        }
      });
      if (shot === 'attend') {
        const sources = tools.querySelector('.source-set');
        const traced = queryIndex();
        sources.hidden = !traced;
        sources.setAttribute('aria-label', 'Attention source for ' + token.words[traced]);
        sources.querySelectorAll('.source').forEach((b, i) => {
          b.hidden = i >= traced;
          b.setAttribute('aria-pressed', String(view.connection?.source === i));
        });
        sources.querySelector('.clear').disabled = !view.connection;
      }
      if (shot === 'stack') {
        tools.querySelector('label').textContent = 'Layer ' + view.layer;
        $('layerNumber').value = view.layer;
        tools.querySelector('.split').textContent = view.split ? 'Reassemble' : 'Separate';
      }
      tools.querySelector('select').selectedIndex = view.depth;
      tools.querySelectorAll('.views button[aria-label]').forEach((b, i) => {
        b.title = (i ? 'Turn right' : 'Turn left') + ' · ' + Math.round(view.yaw) + '°';
      });
      const caption = tools.querySelector('.caption');
      caption.textContent = describe();
      const prov = root.OneTokenProvenance.resolve({ mode: '3d', engine: 'studio', studioBeat: shot === 'explore' ? three.studioBeat : shot });
      if (prov) caption.title = prov.note;
      if (['route', 'predict'].includes(shot)) {
        const tag = document.createElement('small');
        tag.textContent = 'Illustrative ' + ({ route: 'picks', predict: 'scores' })[shot];
        caption.prepend(tag);
      }
      draw();
    }
    function turn(by) { view.yaw = Math.max(-70, Math.min(70, view.yaw + by)); }
    for (const target of [slot, $('slot3d')]) {
      target.onpointerdown = e => {
        if (!target.hasAttribute('data-explore') || !e.isPrimary || e.button !== 0) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: view.yaw, moved: false };
        target.setPointerCapture(e.pointerId);
      };
      target.onpointermove = e => {
        if (drag?.id !== e.pointerId || !shot) return;
        if (Math.abs(e.clientX - drag.x) < 4 && Math.abs(e.clientY - drag.y) <= 6 && !drag.moved) return;
        drag.moved = true;
        view.yaw = drag.yaw;
        turn((e.clientX - drag.x) * .45);
        draw();
      };
      target.onpointerup = e => {
        if (drag?.id !== e.pointerId || drag.moved || Math.abs(e.clientX - drag.x) >= 4 || Math.abs(e.clientY - drag.y) > 6 || !shot) return;
        const rect = target.getBoundingClientRect();
        const i = ensurePool()?.pick(target, shot, 2 * (e.clientX - rect.left) / rect.width - 1,
          1 - 2 * (e.clientY - rect.top) / rect.height);
        if (i?.kind === 'attention') {
          selectConnection(i);
          update();
          return;
        }
        if (!(i >= 0)) return;
        if (shot === 'stack') {
          view.split = !view.split || view.layer !== i + 1;
          view.layer = i + 1;
          update();
        } else tools.querySelectorAll('.word-set button')[i]?.click();
      };
      target.onlostpointercapture = () => {
        const moved = drag?.moved;
        drag = null;
        if (moved) draw();
      };
    }
    for (const b of rail) b.onclick = () => {
      heroShot = b.dataset.shot;
      started = performance.now();
      sync();
    };

    function fallback() {
      failed = true;
      ready = false;
      sync();
    }
    function sync() {
      const entry = route === '';
      const wanted = entry ? heroShot : three && (shotFor(three, id) || 'explore');
      const active = Boolean(colors && wanted && !failed && (entry || route === 'deep' || desktop.matches || mobile));
      hero.hidden = !(active && entry);
      lesson.hidden = !(active && !entry && ready);
      slot.toggleAttribute('data-explore', active && entry && ready);
      $('slot3d').toggleAttribute('data-explore', active && !entry && ready);
      if (!active || !ready) {
        tools.remove();
        shot = null;
        if (entry) hide3d();
        else kickFrame();
        if (active && !loading) {
          loading = true;
          Promise.all([ensure3d(), loadModel()]).then(([ok]) => {
            if (!ok || !root.ReaderRestaged || !root.ReaderStudio || !root.ReaderCamera) return fallback();
            ready = true;
            sync();
          }, fallback);
        }
        return;
      }
      shot = wanted;
      if (entry) token = root.OneTokenSpec.PRESETS.sat;
      for (const b of rail) b.setAttribute('aria-pressed', String(b.dataset.shot === heroShot));
      const nextKey = [route, id, shot, token.key].join('/');
      if (nextKey !== lastKey || !tools.isConnected) {
        drag = null;
        if (nextKey !== lastKey) {
          const depth = route && lastKey ? view.depth : 1;
          view = { ...initial(), depth };
          if (entry) started = performance.now();
        }
        lastKey = nextKey;
        (entry ? $('heroTools') : lesson).append(tools);
        build();
      }
      update();
    }
    picker($, () => { colors = palette(); sync(); });
    desktop.addEventListener('change', sync);
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => {
      if (shot === 'route') update();
    });
    const visibility = new IntersectionObserver(entries => {
      if (!hero.hidden && entries[0].isIntersecting) draw();
    });
    visibility.observe(slot);
    root.addEventListener('pagehide', e => {
      if (!e.persisted) {
        visibility.disconnect();
        desktop.removeEventListener('change', sync);
      }
    });
    return {
      route(next) { started = null; route = next; three = id = mobile = null; lastKey = ''; sync(); },
      lesson(next, stop, tracked, flipped) { three = next; id = stop; token = tracked; mobile = flipped; sync(); },
      ready() { if (ready && !route) draw(); },
      fallback,
      get directed() { return !!colors && ready; },
      configure(state, playing, progress, clip, continuation, next) {
        if (!colors) return;
        state.palette = colors;
        // Use the continuous clip clock for tracking shots. Keep the existing
        // stepped clock for Original and for the reduced-motion stills.
        state.reducedMotion = isReduced();
        if (!state.reducedMotion) state.localT = progress;
        if (shot && ready && !lesson.hidden) {
          if (shot !== 'explore') state.engine = 'restaged';
          const nextScene = next?.vis.band || (next?.vis.mode === '3d' && next.vis);
          const nextSpace = nextScene && root.ReaderCamera.space(next.id, nextScene, shotFor(nextScene, next.id));
          state.model = { ...params(), id, nextSpace, playing, duration: clip.dur, cues: clip.cues, continuation,
            space: root.ReaderCamera.space(id, three, shot) };
        }
      }
    };
  }
  root.ReaderLooks = Object.freeze({ mount });
})(typeof window === 'undefined' ? null : window);
