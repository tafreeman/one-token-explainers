/* The rolling journey: Quick and Story as one top-to-bottom page the token travels down.

   Each chapter is an act: a full-page room, a headline, and a sticky stage beside its stops. Between acts a
   full-height span carries the token, and the room, from one to the next. The narration, its text and the
   captions come from the manifests and JourneyDrawings unchanged; this file only decides where they stand.

   The host (index.html) owns routing, audio and the frame loop. It calls frame() from its one rAF, and frame()
   reports whether anything is still settling, so nothing runs while the page is at rest.
   Classic script: window.JourneyRoll over HTTP and file://; the pure helpers export for node --test. */
(function (root) {
  'use strict';

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);

  const FOCUS = 0.5;            // the line, as a share of the viewport, that decides which scene is on
  const HANDOFF = 0.32;         // the token starts leaving a scene this share of the viewport before its edge
  const NEXT_AT = 0.6;          // this far towards the next stop's resting place, the next stop is the one being read
  const NEAR = 1.2;             // scenes this many viewports away are built and drawn
  const ACT_EASE = 10;          // per second: how fast a drawing catches its target
  const SPAN_EASE = 14;
  const STEP_MS = 720;
  const CHAPTER_MS = 3000;
  const MAX_STEP_MS = 34;       // the most one frame may move a ride on
  const CUT_VH = 2.6;           // a manual jump longer than this cuts most of the way instead of flashing through rooms
  const CUT_LEAD_VH = 0.45;
  const TRAIL_MS = 420;
  const STROKE_PX = 1.5;
  const NAME_GAP = 7, NAME_EDGE = 4;
  const DARK_LUM = 0.18;
  const DUSK = Object.freeze([0.04, 0.6]); // rooms between these are mid-turn: only full-strength ink holds 4.5:1 there
  const TOWER_MIN_ASPECT = 1.2;

  // Room (JourneyDrawings.styleAt coordinate) each span opens in and leaves the reader in.
  const SPAN_ROOMS = Object.freeze({
    b0t: [0, 0], bt1: [0, 1], b12: [1, 2], b23: [2, 3], b34: [3, 3], br4: [3, 4], b45: [4, 5], b56: [5, 6], b67: [6, 6]
  });
  const SKIN_CLASS = Object.freeze({ light: 'skin-light', keynote: 'skin-key', blueprint: 'skin-bp' });

  /* ---------- Pure helpers (tested in tools/journey-roll.test.cjs) ---------- */

  // Which stop a scroll position is reading, and how far it has moved on from that stop's resting place.
  // `rests` are ascending scroll positions; `tail` is the distance after the last one that still belongs to it.
  function readingAt(rests, y, tail) {
    if (!rests.length) return { at: -1, frac: 0, nearest: -1 };
    if (y <= rests[0]) return { at: 0, frac: 0, nearest: 0 };
    let at = 0;
    while (at < rests.length - 1 && y >= rests[at + 1]) at++;
    const span = at < rests.length - 1 ? rests[at + 1] - rests[at] : tail;
    const frac = clamp((y - rests[at]) / Math.max(1, span));
    return { at, frac, nearest: at < rests.length - 1 && frac > NEXT_AT ? at + 1 : at };
  }

  // A chapter drawing's progress. Scroll sets it; the narrated stop can only push it further, never rewind it.
  function actProgress(wins, reading, spoken) {
    const [lo, hi] = wins[reading.at];
    const scrolled = lerp(lo, hi, reading.frac);
    if (!spoken) return scrolled;
    const told = lerp(wins[spoken.at][0], wins[spoken.at][1], smooth(clamp(spoken.prog)));
    if (spoken.travelling) return told;
    return reading.at >= spoken.at || reading.nearest === spoken.at ? Math.max(scrolled, told) : scrolled;
  }

  // Chapter travel: leave quickly, drift while the span is centred, arrive softly. One monotone curve through
  // (0, from) (.34, a) (.66, b) (1, to), flat at both ends.
  function travel(from, a, b, to, u) {
    const T = [0, 0.34, 0.66, 1], Y = [from, a, b, to], drift = (b - a) / (T[2] - T[1]);
    const M = [0, drift, drift, 0];
    const k = u < T[1] ? 0 : u < T[2] ? 1 : 2, h = T[k + 1] - T[k], t = clamp((u - T[k]) / h), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * Y[k] + (t3 - 2 * t2 + t) * h * M[k] + (-2 * t3 + 3 * t2) * Y[k + 1] + (t3 - t2) * h * M[k + 1];
  }

  // The token is a pill where a drawing shows the word, a ring in the blueprint, a dot in the streams.
  function formFor(units) {
    const pill = clamp((units - 30) / 20), dot = 1 - clamp((units - 14) / 16);
    return { pill, dot, ring: clamp(1 - pill - dot) };
  }

  // Where a callout's name stands round its box: the first place, in reading order, that covers the least.
  // `box`, `taken` and the answer share one space; `size` is the name's, `room` the stage's, `keep` its last place.
  function nameSpot(box, size, room, taken, keep) {
    const right = box.x + box.w, foot = box.y + box.h, midX = box.x + (box.w - size.w) / 2, midY = box.y + (box.h - size.h) / 2;
    const over = box.y - size.h - NAME_GAP, under = foot + NAME_GAP, ends = [box.x, right - size.w, midX];
    const spots = [
      ...ends.map((x) => [x, over]), ...ends.map((x) => [x, under]),
      [right + NAME_GAP, midY], [box.x - size.w - NAME_GAP, midY],
      ...ends.map((x) => [x, foot - size.h - NAME_GAP]), ...ends.map((x) => [x, box.y + NAME_GAP]),
      // Crowded all round: stand one name further off before covering anything.
      ...ends.map((x) => [x, over - size.h]), ...ends.map((x) => [x, under + size.h]),
      ...[over, box.y, foot - size.h, under].flatMap((y) => [[right + NAME_GAP, y], [box.x - size.w - NAME_GAP, y]])
    ].map(([x, y]) => ({ x: clamp(x, NAME_EDGE, Math.max(NAME_EDGE, room.w - NAME_EDGE - size.w)), y }))
      .filter((s) => s.y >= 0 && s.y + size.h <= room.h);
    const covers = (s) => taken.reduce((sum, t) => sum
      + Math.max(0, Math.min(s.x + size.w, t.x + t.w) - Math.max(s.x, t.x)) * Math.max(0, Math.min(s.y + size.h, t.y + t.h) - Math.max(s.y, t.y)), 0);
    if (keep && covers(keep) < 1) return keep; // a clear name never moves
    return spots.reduce((best, s) => { const c = covers(s); return !best || c < best.c - 1 ? { x: s.x, y: s.y, c } : best; }, null)
      || { x: clamp(box.x, NAME_EDGE, Math.max(NAME_EDGE, room.w - NAME_EDGE - size.w)), y: Math.max(0, over) };
  }

  // Parse an SVG viewBox string ("x y w h") or rect object into { x, y, w, h }.
  function parseViewBox(vb) {
    if (!vb) return null;
    let vals;
    if (typeof vb === 'string') {
      vals = vb.trim().split(/[\s,]+/).map(Number);
    } else if (Array.isArray(vb)) {
      vals = vb.map(Number);
    } else if (typeof vb === 'object') {
      vals = [Number(vb.x), Number(vb.y), Number(vb.w), Number(vb.h)];
    } else return null;
    if (vals.length !== 4 || vals.some((v) => !Number.isFinite(v))) return null;
    const [x, y, w, h] = vals;
    if (w <= 0 || h <= 0) return null;
    return { x, y, w, h };
  }

  // Compute a cached region container's current viewport rect from scroll offsets (y, x).
  function viewportBoxAt(box, y, x = 0) {
    if (!box || box.width <= 0 || box.height <= 0) return null;
    if (box.sticky) {
      const wrapDocTop = clamp(y + box.stickyTop, box.minTop, box.maxTop);
      return { left: box.left - x, top: wrapDocTop - y + box.offsetY, width: box.width, height: box.height };
    }
    return { left: box.left - x, top: box.top - y, width: box.width, height: box.height };
  }

  // Project an untransformed user-space anchor rect through preserveAspectRatio="xMidYMid meet".
  function projectAnchor(svgBox, viewBox, anchor) {
    if (!svgBox || !anchor || svgBox.width <= 0 || svgBox.height <= 0) return null;
    const vb = parseViewBox(viewBox);
    if (!vb) return null;
    const scale = Math.min(svgBox.width / vb.w, svgBox.height / vb.h);
    if (!Number.isFinite(scale) || scale <= 0) return null;
    const offsetX = svgBox.left + (svgBox.width - vb.w * scale) / 2;
    const offsetY = svgBox.top + (svgBox.height - vb.h * scale) / 2;
    return {
      left: offsetX + (anchor.x - vb.x) * scale,
      top: offsetY + (anchor.y - vb.y) * scale,
      width: anchor.w * scale,
      height: anchor.h * scale
    };
  }

  const api = { readingAt, actProgress, travel, formFor, nameSpot, parseViewBox, viewportBoxAt, projectAnchor, SPAN_ROOMS, NEXT_AT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root) return;

  /* ---------- The page ---------- */

  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const rgb = (c) => `rgb(${c.map((v) => Math.round(v)).join(' ')})`;
  const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const rgba = (c) => `rgba(${c.slice(0, 3).map((v) => Math.round(v)).join(', ')}, ${c[3].toFixed(3)})`;

  function create({ path: pathEl, text, stage, tools, home, chrome, isReduced, kick }) {
    // The stage and its tools travel with the act being told; each remembers where it lives in the bar.
    const movers = [stage, ...tools].map((n) => ({ n, home: n.parentElement, next: n.nextSibling }));
    const slot = stage.querySelector('.spine-stage-slot');
    const D = root.JourneyDrawings, html = document.documentElement;
    let route = null, regions = [], stops = [], act = null, live = null, measured = false, measureGen = 0;
    let roll = null, rollRaf = 0, snap = true, room = -1, vh = innerHeight, mobile = false, stageH = 0, hud = 0;
    const phone = matchMedia('(max-width: 899px)');

    /* Backdrop, trail and token are fixed layers of the path; they never take part in its layout. */
    const back = el('div', 'roll-room');
    const dots = el('i', 'rr-dots'), lines = el('i', 'rr-lines'), major = el('i', 'rr-major');
    back.append(dots, lines, major);
    back.setAttribute('aria-hidden', 'true');
    const trail = document.createElementNS(NS, 'svg'), tail = document.createElementNS(NS, 'path');
    trail.setAttribute('class', 'roll-trail');
    trail.setAttribute('aria-hidden', 'true');
    trail.append(tail);
    const token = el('span', 'roll-tok'), word = el('b');
    token.append(word);
    token.setAttribute('aria-hidden', 'true');
    token.hidden = true;
    let points = [];
    let tokenBox = null;

    /* ----- Build ----- */

    function svgFor(viewBox) {
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'sv');
      svg.setAttribute('viewBox', viewBox);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      return svg;
    }

    function addRegion(region) {
      const r = { p: -1, drawn: NaN, built: null, stops: [], ...region };
      regions.push(r);
      return r;
    }

    function addSpan(id, lead) {
      const info = D.bridgeInfo[id], [c0, c1] = SPAN_ROOMS[id];
      const box = el('div', 'span' + (lead ? ' is-lead' : ''));
      box.dataset.bridge = id;
      const cap = el('p', 'span-cap', info.caption);
      const draw = el('div', 'span-draw stage ' + (c0 === c1 || info.skin ? info.skin || (c0 >= 3 ? 'skin-bp' : 'skin-light') : 'skin-auto'));
      draw.setAttribute('aria-hidden', 'true');
      box.append(cap, draw);
      text.append(box);
      return addRegion({ kind: 'span', el: box, draw, id, viewBox: info.viewBox, c0, c1, lead });
    }

    function addAct(s) {
      const v = s.vis, name = v.gate ? 'gate' : 'ch' + (v.ch + 1), c = v.gate ? 3 : v.ch + 1;
      const box = el('section', 'act ' + (SKIN_CLASS[v.skin] || 'skin-light'));
      box.dataset.act = name;
      if (c % 2 === 0) box.classList.add('is-flipped'); // the token crosses the page between acts
      const grid = el('div', 'act-grid'), wrap = el('div', 'act-stage'), col = el('div', 'act-text');
      const draw = el('div', 'act-draw stage ' + (SKIN_CLASS[v.skin] || 'skin-light')), cell = el('div', 'act-cell');
      draw.setAttribute('aria-hidden', 'true');
      draw.append(cell);
      wrap.append(draw);
      grid.append(wrap, col);
      box.append(grid);
      text.append(box);
      return addRegion({ kind: 'act', el: box, grid, wrap, draw: cell, col, name, key: s.key, c0: c, c1: c, viewBox: v.gate ? '0 0 480 400' : D.chapterSvgs[name].viewBox });
    }

    // A scene with no drawing still gives the token somewhere to stand.
    function addFlat(cls) {
      const box = el('div', 'roll-flat ' + cls), dock = el('i', 'roll-dock');
      dock.dataset.u = '72';
      dock.setAttribute('aria-hidden', 'true');
      box.append(dock);
      text.append(box);
      const before = regions[regions.length - 1];
      addRegion({ kind: 'flat', el: box, dock, c0: before ? before.c1 : 0, c1: before ? before.c1 : 0 });
      return box;
    }

    function begin(path) {
      end();
      route = path;
      regions = []; stops = []; act = null; live = null; points = []; tokenBox = null; snap = true; room = -1; measured = false;
      D.ensureDefs(document);
      D.setReducedMotion(isReduced());
      word.textContent = path.token.word;
      pathEl.classList.add('is-roll');
      html.classList.add('is-rolling');
      pathEl.prepend(back);
      pathEl.append(trail, token);
      grow.observe(text);
      grow.observe(home);
      const dockHost = document.querySelector('.ot-dock-host');
      if (dockHost) grow.observe(dockHost);
      looks.observe(html, { attributes: true, attributeFilter: ['data-theme'] });
    }

    // Opens the scenes a stop needs. A new chapter opens its span first, then its act.
    function open(s) {
      if (act && act.key === s.key) return act;
      if (s.vis.enter) addSpan(s.vis.enter, false);
      if (s.vis.mode === 'bridge') {
        act = addSpan(s.vis.bridge, true);
        act.key = s.key;
        act.col = el('div', 'span-text');
        act.el.append(act.col);
      } else act = addAct(s);
      return act;
    }

    function host(s) {
      const r = open(s);
      r.stops.push(stops.length);
      stops.push({ region: r, win: s.vis.win || [0, 1], gate: Boolean(s.vis.gate) });
      return r.col;
    }

    function head(s) {
      const r = open(s);
      r.head = el('header', 'act-head');
      r.el.prepend(r.head);
      return r.head;
    }

    function ready(stopEls) {
      stops.forEach((s, i) => { s.el = stopEls[i]; });
      measured = false;
    }

    /* The host's one #stage carries the live 3D view and the focal callout, so it moves to the act being told. */
    function setLive(i) {
      const s = stops[i];
      if (!s) return null;
      live = s.region;
      if (live.kind === 'act') {
        if (stage.parentElement !== live.wrap) live.wrap.append(...movers.map((m) => m.n));
        slot.dataset.room = hex(D.styleAt(live.c0).bg);
        build(live);
        return live.built;
      }
      park();
      return null;
    }
    function park() {
      if (stage.parentElement === movers[0].home) return;
      delete slot.dataset.room;
      for (const m of movers) m.home.insertBefore(m.n, m.next);
    }
    // The live act keeps the 2D and 3D cells of the host's stage, so its drawing stands exactly under the callout.
    function mirror() {
      if (!live || live.kind !== 'act') return;
      for (const c of ['has-band', 'band-side', 'mob-3d']) live.wrap.classList.toggle(c, stage.classList.contains(c));
      size(live, true);
      measureGen += 1;
    }

    function measureBox(r, y = scrollY, sx = scrollX) {
      if (r.kind === 'flat') {
        const dr = r.dock.getBoundingClientRect();
        r.box = { sticky: false, left: dr.left + sx, top: dr.top + y, width: dr.width, height: dr.height };
        r.fallbackCtm = null;
        return;
      }
      const target = (r.built && r.built.svg) || r.draw;
      if (!target) return;
      const dr = target.getBoundingClientRect();
      const vb = (r.built && r.built.svg && r.built.svg.getAttribute('viewBox')) || r.viewBox;
      if (r.built && r.built.svg && !parseViewBox(vb)) {
        const ctm = r.built.svg.getScreenCTM();
        r.fallbackCtm = ctm
          ? { a: ctm.a, b: ctm.b, c: ctm.c, d: ctm.d, e: ctm.e - dr.left, f: ctm.f - dr.top }
          : null;
      } else {
        r.fallbackCtm = null;
      }
      if (r.kind === 'act') {
        const cs = getComputedStyle(r.wrap);
        if (cs.position === 'sticky') {
          const wr = r.wrap.getBoundingClientRect(), gr = r.grid.getBoundingClientRect();
          const stickyTop = parseFloat(cs.top) || 0;
          const minTop = gr.top + y;
          const maxTop = Math.max(minTop, gr.bottom + y - wr.height);
          r.box = {
            sticky: true, left: dr.left + sx, width: dr.width, height: dr.height,
            minTop, maxTop, stickyTop, offsetY: dr.top - wr.top
          };
          return;
        }
      }
      r.box = { sticky: false, left: dr.left + sx, top: dr.top + y, width: dr.width, height: dr.height };
    }

    function build(r) {
      if (r.built || r.kind === 'flat') return;
      const svg = svgFor(r.viewBox);
      r.draw.append(svg);
      const make = r.kind === 'span' ? D.bridges[r.id] : r.name === 'gate' ? D.releaseGate : D.chapters[r.name];
      const drawing = make(svg);
      if ('m' in drawing) drawing.m = drawing.mt = 1;
      r.built = { svg, api: drawing };
      size(r, false);
    }

    function size(r, refresh = true) {
      if (refresh || !r.box) measureBox(r, scrollY, scrollX);
      if (!r.built || !r.box) return;
      const { svg, api: a } = r.built, w = r.box.width, h = r.box.height;
      if (w < 2 || h < 2) return;
      if (r.name === 'ch4') {
        a.aspect = Math.max(h / w, TOWER_MIN_ASPECT);
        a.cw = h / a.aspect;
        a.mobile = false;
      } else {
        if ('aspect' in a) { a.aspect = h / w; if ('cw' in a) a.cw = w; a.mobile = false; }
        const [, , bw, bh] = r.viewBox.split(/\s+/).map(Number);
        const k = 1 / Math.min(w / bw, h / bh); // user units per screen pixel
        svg.style.setProperty('--sw', (STROKE_PX * k).toFixed(3) + 'px');
        svg.style.setProperty('--fs', k.toFixed(4));
        svg.__sc = 1 / k;
      }
      r.drawn = NaN;
    }

    /* ----- Measure ----- */

    function measure() {
      vh = innerHeight;
      mobile = phone.matches;
      const figH = home.closest('.figure').getBoundingClientRect().height;
      const dockCssH = parseFloat(getComputedStyle(html).getPropertyValue('--ot-dock-height')) || 0;
      const dockEl = document.querySelector('.ot-dock-host');
      let dockClear = dockCssH > 0 ? figH + dockCssH + 10 : figH;
      if (dockEl && !dockEl.hidden) {
        const dr = dockEl.getBoundingClientRect();
        if (dr.height > 0 && dr.top < vh) dockClear = Math.max(dockClear, vh - dr.top);
      }
      hud = Math.max(figH, dockClear);
      const y = scrollY, sx = scrollX, box = (n) => { const r = n.getBoundingClientRect(); return { top: r.top + y, h: r.height }; };
      regions.forEach((r) => {
        const b = box(r.el);
        r.top = b.top; r.h = b.h; r.bottom = b.top + b.h;
        r.edge = r.head ? b.top + r.head.getBoundingClientRect().height * 0.5 : b.top;
        measureBox(r, y, sx);
      });
      const wrap = regions.find((r) => r.kind === 'act');
      stageH = wrap ? wrap.wrap.getBoundingClientRect().height : 0;
      const last = Math.max(0, html.scrollHeight - vh);
      const barH = chrome[0].getBoundingClientRect().height;
      stops.forEach((s, i) => {
        const b = box(s.el), lead = s.region.kind === 'span';
        // Where the page stands while this stop is read: its block centred in the space between the two bars.
        const roomH = vh - barH - hud;
        const top = lead ? (s.region.top + Math.max(0, (s.region.h - vh) / 2)) - 0 : 0;
        const rest = lead ? top : mobile ? b.top - barH - stageH - 14 : b.top - barH - Math.max(16, (roomH - b.h) / 2);
        s.top = b.top; s.h = b.h;
        s.rest = i === 0 ? 0 : clamp(rest, 0, last);
      });
      regions.forEach((r) => size(r, false));
      measured = true;
      measureGen += 1;
    }

    // Read-phase helper: ensures layout measurement happens before writes and returns pure-math viewport geometry for the live act.
    function readLiveGeometry(y = scrollY, sx = scrollX) {
      if (!route || !stops.length) return null;
      if (!measured) measure();
      if (!live || live.kind !== 'act' || !live.built) {
        return { svgBox: null, viewBox: null, fallbackCtm: null, measureGen };
      }
      if (!live.box) measureBox(live, y, sx);
      return {
        svgBox: viewportBoxAt(live.box, y, sx),
        viewBox: live.built.svg.getAttribute('viewBox') || live.viewBox,
        fallbackCtm: live.fallbackCtm || null,
        measureGen
      };
    }

    const rests = () => stops.map((s) => s.rest);
    function reading(y = scrollY) {
      if (!measured) measure();
      const n = stops.length;
      return readingAt(rests(), y, n ? stops[n - 1].h : 1);
    }

    /* ----- Travel ----- */

    function cancel() {
      if (rollRaf) cancelAnimationFrame(rollRaf);
      rollRaf = 0;
      roll = null;
    }
    // Pausing must stop the motion, not leave the reader between two rooms: land where the page was going.
    function settle() {
      const to = roll && roll.to;
      cancel();
      if (to != null) scrollTo({ top: to, behavior: 'instant' });
      snap = true;
      points = [];
    }
    function step(now) {
      rollRaf = 0;
      if (!roll || document.hidden) return;
      if (isReduced()) { settle(); kick(); return; }
      // Time runs in drawn frames: a slow frame holds the page where it is instead of throwing it forward.
      roll.spent += clamp(now - roll.at, 0, MAX_STEP_MS);
      roll.at = now;
      const u = clamp(roll.spent / roll.ms);
      scrollTo({ top: roll.curve(u), behavior: 'instant' });
      if (u < 1 && !document.hidden) rollRaf = requestAnimationFrame(step);
      else if (u >= 1) { roll = null; kick(); }
    }
    function start(to, ms, curve) {
      cancel();
      if (document.hidden || isReduced()) {
        snap = true;
        points = [];
        scrollTo({ top: to, behavior: 'instant' });
        return;
      }
      roll = { to, ms, curve, at: performance.now(), spent: 0 };
      rollRaf = requestAnimationFrame(step);
    }

    // The span the page rides through when the narration moves on to stop i by itself; null when there is none.
    function rideTo(i) {
      const s = stops[i], before = stops[i - 1];
      if (!s || !before || before.region === s.region || isReduced()) return null;
      return regions.slice(regions.indexOf(before.region) + 1, regions.indexOf(s.region) + 1).find((r) => r.kind === 'span' && !r.lead) || null;
    }

    // `advance` is the narration moving on by itself; anything else is a click or a key.
    function goTo(i, advance) {
      measure();
      const s = stops[i], from = scrollY;
      if (!s) return;
      const to = s.rest, far = Math.abs(to - from);
      if (far < 2) return;
      if (isReduced()) { snap = true; scrollTo({ top: to, behavior: 'instant' }); return; }
      const bridge = advance ? rideTo(i) : null;
      if (bridge && to > from) {
        const at = (t) => clamp(bridge.top + bridge.h * t - vh * FOCUS, from, to);
        start(to, CHAPTER_MS, (u) => travel(from, at(0.36), at(0.66), to, u));
        return;
      }
      let origin = from;
      if (far > CUT_VH * vh) {
        origin = to - Math.sign(to - from) * CUT_LEAD_VH * vh;
        snap = true;
        points = [];
        scrollTo({ top: origin, behavior: 'instant' });
      }
      start(to, STEP_MS, (u) => lerp(origin, to, 1 - Math.pow(1 - u, 4)));
    }

    /* ----- Draw ----- */

    function paintRoom(c) {
      if (Math.abs(c - room) < 0.0005) return;
      room = c;
      const themed = html.dataset.theme; // Studio and Schematic light the whole house their own way
      back.classList.toggle('is-themed', Boolean(themed));
      if (themed) {
        for (const n of [back, ...chrome]) n.style.backgroundColor = '';
        html.classList.remove('on-dark', 'is-dusk');
        return;
      }
      const s = D.styleAt(c), bg = rgb(s.bg), lum = D.lumOf(s.bg);
      for (const n of [back, ...chrome]) n.style.backgroundColor = bg;
      dots.style.setProperty('--gd', rgba(s.gd));
      dots.style.opacity = s.dots.toFixed(3);
      lines.style.setProperty('--gl', rgba(s.gl));
      lines.style.opacity = (1 - s.dots).toFixed(3);
      major.style.opacity = s.maj.toFixed(3);
      html.classList.toggle('on-dark', lum < DARK_LUM);
      html.classList.toggle('is-dusk', lum > DUSK[0] && lum < DUSK[1]);
    }

    function anchorOf(r, y, sx) {
      if (!r || !r.box) return null;
      const n = r.kind === 'flat' ? r.dock : r.built && r.built.api.anchor;
      if (!n) return null;
      let b;
      if (r.kind === 'flat') {
        b = viewportBoxAt(r.box, y, sx);
      } else {
        const svgBox = viewportBoxAt(r.box, y, sx);
        const vb = r.built.svg.getAttribute('viewBox') || r.viewBox;
        b = projectAnchor(svgBox, vb, {
          x: Number(n.getAttribute('x')) || 0,
          y: Number(n.getAttribute('y')) || 0,
          w: Number(n.getAttribute('width')) || 0,
          h: Number(n.getAttribute('height')) || 0
        });
      }
      if (!b || b.width < 0.5) return null;
      const u = Number(n.dataset.u) || 30, f = formFor(u);
      const pw = Math.max(58, b.width * 0.86), ph = Math.max(28, b.width * 0.42);
      const ring = clamp(Math.min(b.width, b.height) * 1.08, 34, 54), dot = clamp(Math.min(b.width, b.height) * 1.05, 22, 28);
      return {
        x: b.left + b.width / 2, y: b.top + b.height / 2, f,
        w: pw * f.pill + ring * f.ring + dot * f.dot, h: ph * f.pill + ring * f.ring + dot * f.dot
      };
    }

    function placeToken(focus, at, now, top, sx) {
      const r = regions[at], prev = regions[at - 1], next = regions[at + 1];
      const until = next ? next.edge : Infinity, W = HANDOFF * vh;
      let a = anchorOf(r, top, sx), b = null, u = 0;
      if (prev && focus < r.edge + W) { b = a; a = anchorOf(prev, top, sx); u = 0.5 + (focus - r.edge) / (2 * W); }
      else if (next && focus > until - W) { b = anchorOf(next, top, sx); u = (focus - until + W) / (2 * W); }
      if (!a) { a = b; b = null; }
      if (!a) { token.hidden = true; tokenBox = null; points = []; return false; }
      u = isReduced() ? Math.round(u) : smooth(clamp(u));
      const mix = (k) => (b ? lerp(a[k], b[k], u) : a[k]);
      const f = b ? { pill: lerp(a.f.pill, b.f.pill, u), ring: lerp(a.f.ring, b.f.ring, u) } : a.f;
      const x = mix('x'), y = mix('y'), w = mix('w'), h = mix('h');
      tokenBox = { x: x - w / 2, y: y - h / 2, w, h };
      token.hidden = false;
      token.style.width = w.toFixed(1) + 'px';
      token.style.height = h.toFixed(1) + 'px';
      token.style.fontSize = (h * 0.5).toFixed(1) + 'px';
      token.style.setProperty('--fill', (1 - f.ring).toFixed(3)); // solid from pill to dot; only the ring is open
      token.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - h / 2).toFixed(1)}px)`;
      word.style.opacity = clamp(f.pill * 2 - 1).toFixed(3);
      return drawTrail(x, y, h, now, top);
    }

    // The wake is kept in page coordinates: as the page rolls, the token visibly falls through it.
    function drawTrail(x, y, h, now, top) {
      if (isReduced()) { tail.setAttribute('d', ''); return false; }
      const py = y + top, last = points[points.length - 1];
      if (last && Math.hypot(x - last.x, py - last.y) > vh * 0.8) points = [];
      if (!last || Math.hypot(x - last.x, py - last.y) > 1.5) points = [...points, { x, y: py, at: now }];
      points = points.filter((p) => now - p.at < TRAIL_MS);
      if (points.length < 3) { tail.setAttribute('d', ''); return false; } // too short to see, so not worth a frame
      const L = [], R = [], n = points.length;
      points.forEach((p, k) => {
        const q = points[Math.min(n - 1, k + 1)], o = points[Math.max(0, k - 1)];
        const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy) || 1, wide = (k / (n - 1)) * Math.min(h * 0.32, 11);
        L.push(`${(p.x - (dy / d) * wide).toFixed(1)} ${(p.y - top + (dx / d) * wide).toFixed(1)}`);
        R.unshift(`${(p.x + (dy / d) * wide).toFixed(1)} ${(p.y - top - (dx / d) * wide).toFixed(1)}`);
      });
      tail.setAttribute('d', 'M' + L.join(' L') + ' L' + R.join(' L') + ' Z');
      return true;
    }

    // Sample visible drawing labels and stage controls in the pre-write read phase so placeName() performs no layout reads.
    function readNameObstacles(view) {
      if (!live || !live.built || !view) return null;
      const { svg } = live.built, seen = (n) => { let o = 1; for (let e = n; e && e !== svg; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o > 0.35; };
      const rect = (n) => { const r = n.getBoundingClientRect(); return { x: r.left - view.left, y: r.top - view.top, w: r.width, h: r.height }; };
      const taken = [...svg.querySelectorAll('text')].filter((n) => n.textContent.trim() && seen(n)).map(rect);
      tools.forEach((n) => { if (n.offsetWidth) taken.push(rect(n)); }); // nor hide behind a switch that sits on the stage
      return taken;
    }

    // The callout's name must not cover what it names: no drawing label, and never the token.
    function placeName(box, nameSize, view, keep, preTaken) {
      if (!live || !live.built) return null;
      const base = preTaken !== undefined ? preTaken : readNameObstacles(view);
      if (!base) return null;
      const taken = base.slice();
      if (!token.hidden && tokenBox) {
        taken.push({ x: tokenBox.x - view.left, y: tokenBox.y - view.top, w: tokenBox.w, h: tokenBox.h });
      }
      return nameSpot(box, nameSize, { w: view.width, h: view.height }, taken, keep);
    }

    // One frame. `told` is the stop being narrated and how far its clip has run. Returns true while still settling.
    function frame(now, dt, told, playing) {
      if (!route || !stops.length) return false;
      if (!measured) measure();
      const y = scrollY, sx = scrollX, focus = y + vh * FOCUS, rm = isReduced(), read = reading(y);
      let busy = Boolean(roll), at = 0;
      regions.forEach((r, k) => { if (r.edge <= focus) at = k; });

      regions.forEach((r) => {
        if (r.kind === 'flat' || r.bottom < y - vh * (NEAR - 1) || r.top > y + vh * NEAR) return;
        build(r);
        const spoken = told.i >= 0 && stops[told.i] && stops[told.i].region === r;
        let want;
        if (r.kind === 'act') {
          if (r.name === 'gate') want = 1;
          else {
            const base = r.stops[0], wins = r.stops.map((k) => stops[k].win), own = read.at - base;
            const local = own < 0 ? { at: 0, frac: 0, nearest: -1 } : own >= wins.length ? { at: wins.length - 1, frac: 1, nearest: -1 }
              : { at: own, frac: read.frac, nearest: read.nearest - base };
            want = actProgress(wins, local, spoken ? { at: told.i - base, prog: told.prog, travelling: Boolean(roll) } : null);
          }
        } else if (r.lead) {
          want = Math.max(spoken ? smooth(clamp(told.prog)) : 0, clamp((y - stops[r.stops[0]].rest) / (r.h * 0.6)));
        } else want = clamp((focus - r.top) / Math.max(1, r.h));
        if (rm && r.kind === 'span' && !r.lead) want = want < 0.5 ? 0 : 1;
        if (roll && r.kind === 'act' && !spoken) want = Math.max(want, r.p); // the act being left keeps its finished drawing

        const jump = rm || snap || r.p < 0;
        r.p = jump ? want : r.p + (want - r.p) * (1 - Math.exp(-dt * (r.kind === 'act' ? ACT_EASE : SPAN_EASE)));
        if (Math.abs(want - r.p) < 2e-4) r.p = want; else busy = true;
        const ambient = playing && !rm && r.built.api.timeAnim;
        if (ambient || !(Math.abs(r.p - r.drawn) < 1e-5)) { r.built.api.render(r.p, now / 1000, dt); r.drawn = r.p; }
      });

      const r = regions[at];
      const blend = smooth(clamp((r.p - 0.3) / 0.4));
      paintRoom(r.kind === 'span' && r.c0 !== r.c1 ? lerp(r.c0, r.c1, rm ? Math.round(r.p) : blend) : r.c1);
      busy = placeToken(focus, at, now, y, sx) || busy;
      snap = false;
      return busy;
    }

    /* ----- Lifecycle ----- */

    const grow = new ResizeObserver(() => { measured = false; kick(); });
    const looks = new MutationObserver(() => { room = -1; measured = false; kick(); });
    const onScroll = () => { if (route) kick(); };
    const onResize = () => { if (route) { measured = false; kick(); } };
    const onVis = () => { if (document.hidden && route && roll) settle(); };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVis);

    function end() {
      if (!route) return;
      cancel();
      park();
      grow.disconnect();
      looks.disconnect();
      route = null;
      regions = []; stops = []; act = live = null; tokenBox = null;
      back.remove(); trail.remove(); token.remove();
      token.hidden = true;
      pathEl.classList.remove('is-roll');
      html.classList.remove('is-rolling', 'on-dark', 'is-dusk');
      for (const n of chrome) n.style.backgroundColor = '';
    }

    return Object.freeze({
      begin, head, host, interlude: () => addFlat('is-shift'), outro: () => addFlat('is-end'), ready, setLive, mirror,
      frame, readLiveGeometry, readNameObstacles, placeName, goTo, cancel, settle, end,
      stopAt: () => reading().nearest,
      restOf: (i) => { if (!measured) measure(); return stops[i] ? stops[i].rest : 0; },
      readLimit: () => { if (!measured && route) measure(); return vh - hud - 24; },
      get on() { return Boolean(route); },
      rides: (i) => Boolean(rideTo(i)),
      get travelling() { return Boolean(roll); },
      get crossed() { return !roll || roll.spent >= roll.ms / 2; }
    });
  }

  root.JourneyRoll = Object.freeze({ ...api, create });
})(typeof window !== 'undefined' ? window : null);
