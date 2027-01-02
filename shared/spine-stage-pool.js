/* Shared render-on-demand WebGL viewport pool for Braided Journey stage slots.
   Mounts ReaderDiagram (Swiss wireframe) and ReaderSpatial (Beamline 3D hall)
   into .spine-stage-slot elements through a single WebGLRenderer overlay with
   0 idle RAF frames, chapter skin adaptation, and static SVG poster twins. */
(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const PIN_STAY = 12;
  const PIN_STAY_FLIGHT = 90;
  const PIN_GLIDE_MS = 260;
  const PIN_FADE_MS = 160;

  // Fallback pose/beat table derived from one-token/stops-manifest.js so data-step
  // works even on pages that do not load stops-manifest.js.
  const STAGE_COUNTS = [3, 3, 4, 4, 3, 4, 5, 3, 3, 4, 3, 4];
  const STEP_BEATS = {
    '1.1': '1a', '1.2': '1b', '1.3': '1b',
    '2.1': '1c', '2.2': '1c', '2.3': '1d',
    '3.1': '2a', '3.2': '2a', '3.3': '2b', '3.4': '2d',
    '4.1': '3a', '4.2': '3b', '4.3': '3c', '4.4': '3c',
    '5.1': '3e', '5.2': '3e', '5.3': '3f',
    '6.1': '4a', '6.2': '4b', '6.3': '4b', '6.4': '4c',
    '7.1': '5a', '7.2': '5c', '7.3': '5e', '7.4': '5b', '7.5': '5g',
    '8.1': '6a', '8.2': '6a', '8.3': '4d',
    '9.1': '6b', '9.2': '6b', '9.3': '6b',
    '10.1': '6c', '10.2': '6d', '10.3': '6c', '10.4': '6d',
    '11.1': '6e', '11.2': '6e', '11.3': '6e',
    '12.1': '7a', '12.2': '7b', '12.3': '7d', '12.4': '7e'
  };

  function resolveStepMeta(stepId) {
    const id = String(stepId || '').trim();
    if (!id) return null;
    const manifestStops = typeof window !== 'undefined' && window.ReaderManifest?.stops;
    if (Array.isArray(manifestStops)) {
      const hit = manifestStops.find(s => s.id === id);
      if (hit) return { pose: hit.diagramPose, beat: hit.spatialBeat };
    }
    const [stageStr, stepStr] = id.split('.');
    const stage = parseInt(stageStr, 10);
    const step = parseInt(stepStr, 10);
    if (!(stage >= 1 && stage <= 12) || !(step >= 1)) return null;
    const count = STAGE_COUNTS[stage - 1];
    const clampedStep = Math.min(count, step);
    const segment = 0.94 / count;
    const start = stage - 1 + 0.06 + (clampedStep - 1) * segment;
    const end = clampedStep === count ? stage : start + segment;
    return { pose: [start, end], beat: STEP_BEATS[id] || 'hero' };
  }

  const SKINS = Object.freeze({
    light: {
      bgHex: 0xf6f5ef,
      pinBg: '#fbfaf7',
      pinInk: '#1e2530',
      pinBorder: '#987237',
      diagramEdge: 0x16181a,
      diagramPaper: 0xffffff,
      diagramPale: 0xefece6,
      diagramGrid: 0xb8b4aa,
      diagramAttention: 0x265ce0,
      diagramMark: 0xb8320d,
      spatialFloorTint: 0xffffff,
      spatialGridTint: 0xffffff,
      hemiSky: 0xfffdf9,
      hemiGround: 0xd4cfc4,
      hemiIntensity: 1.85
    },
    key: {
      bgHex: 0x141d28,
      pinBg: '#1b2432',
      pinInk: '#f3f5fa',
      pinBorder: '#d4ab62',
      diagramEdge: 0xe2e8f0,
      diagramPaper: 0x1b2636,
      diagramPale: 0x243144,
      diagramGrid: 0x475569,
      diagramAttention: 0x7aa2ff,
      diagramMark: 0xff784f,
      spatialFloorTint: 0x243042,
      spatialGridTint: 0x64748b,
      hemiSky: 0xe8eef8,
      hemiGround: 0x222d3d,
      hemiIntensity: 1.65
    },
    bp: {
      bgHex: 0x0f3358,
      pinBg: '#123a63',
      pinInk: '#ffffff',
      pinBorder: '#e6bf80',
      diagramEdge: 0xdbeafe,
      diagramPaper: 0x133e6b,
      diagramPale: 0x184b80,
      diagramGrid: 0x4b79a8,
      diagramAttention: 0x93c5fd,
      diagramMark: 0xff8559,
      spatialFloorTint: 0x1a4b7c,
      spatialGridTint: 0x60a5fa,
      hemiSky: 0xeaf4ff,
      hemiGround: 0x174473,
      hemiIntensity: 1.65
    }
  });

  function normalizeSkin(raw) {
    return Object.hasOwn(SKINS, raw) ? raw : 'light';
  }

  const readerSkins = new WeakMap();
  function readerSkin(p) {
    if (!readerSkins.has(p)) {
      const hex = key => parseInt(p[key].slice(1), 16);
      readerSkins.set(p, {
        bgHex: hex('paper'), pinBg: p.paper, pinInk: p.ink, pinBorder: p.wire,
        diagramEdge: hex('thread'), diagramPaper: hex('case'), diagramPale: hex('deck'),
        diagramGrid: hex('lines'), diagramAttention: hex('wire'), diagramMark: hex('hot'),
        spatialFloorTint: hex('floor'), spatialGridTint: hex('lines'),
        hemiSky: hex('key'), hemiGround: hex('rim'), hemiIntensity: p.light
      });
    }
    return readerSkins.get(p);
  }

  const roomHex = value => /^#[0-9a-f]{6}$/i.test(value || '') ? parseInt(value.slice(1), 16) : null;

  function inferSlotSkin(slot) {
    const raw = slot?.dataset?.skin;
    if (raw && Object.hasOwn(SKINS, raw)) return raw;
    if (slot?.closest?.('.skin-bp')) return 'bp';
    if (slot?.closest?.('.skin-key')) return 'key';
    return 'light';
  }

  function normalizeCalloutLabel(raw, token) {
    if (!raw) return '';
    if (!token) return String(raw);
    if (typeof window !== 'undefined' && window.OneTokenSpec) {
      return window.OneTokenSpec.rewriteLabel(raw, token, 'paris');
    }
    let out = String(raw);
    const word = typeof token === 'string'
      ? token.trim()
      : (token && token.word ? String(token.word).trim() : '');
    const id = token && token.id != null ? String(token.id) : '';
    if (word && word !== 'Paris') {
      const spaced = (token && token.spaced) ? String(token.spaced) : (' ' + word);
      out = out
        .replace(/“\s+Paris”/g, '“' + spaced + '”')
        .replace(/“Paris”/g, '“' + word + '”')
        .replace(/\bParis\b/g, word);
    }
    if (id && id !== '11111') {
      out = out.replace(/\b11111\b/g, id);
    }
    return out;
  }

  function isTokenCallout(label, token) {
    if (!label) return false;
    if (typeof window !== 'undefined' && window.OneTokenSpec) {
      return window.OneTokenSpec.isTokenPillLabel(label, token || 'paris');
    }
    const word = typeof token === 'string'
      ? token.trim()
      : (token && token.word ? String(token.word).trim() : 'Paris');
    return label === '“ ' + word + '”' || label === '“' + word + '”' ||
      label === '“ sat”' || label === '“sat”' || label === '“ Paris”' || label === '“Paris”';
  }

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function buildPosterSvg(engine) {
    const svg = svgEl('svg', {
      class: 'spine-slot-poster',
      viewBox: '0 0 320 180',
      preserveAspectRatio: 'xMidYMid meet',
      'aria-hidden': 'true'
    });
    const grid = svgEl('g', {
      stroke: 'var(--sv-faint, rgba(120,132,150,0.22))',
      'stroke-width': '0.8'
    });
    for (let x = 24; x < 320; x += 28) grid.appendChild(svgEl('line', { x1: x, y1: 12, x2: x, y2: 168 }));
    for (let y = 24; y < 180; y += 28) grid.appendChild(svgEl('line', { x1: 16, y1: y, x2: 304, y2: y }));
    svg.appendChild(grid);

    if (engine === 'spatial') {
      // Perspective beamline rail, 61-layer tower silhouette, and token bead.
      svg.appendChild(svgEl('path', {
        d: 'M28 134 L126 112 L212 112 L294 128',
        fill: 'none',
        stroke: 'var(--sv-line, rgba(140,152,172,0.55))',
        'stroke-width': '1.6',
        'stroke-dasharray': '4 3'
      }));
      svg.appendChild(svgEl('path', {
        d: 'M28 134 L160 112',
        fill: 'none',
        stroke: 'var(--sv-strong, #7c8cff)',
        'stroke-width': '2.2',
        'stroke-linecap': 'round'
      }));
      const tower = svgEl('g', {
        stroke: 'var(--sv-ink, currentColor)',
        fill: 'var(--sv-chip, rgba(128,140,160,0.12))',
        'stroke-width': '1.1'
      });
      tower.appendChild(svgEl('rect', { x: 146, y: 108, width: 42, height: 14, rx: 2 }));
      for (let i = 0; i < 6; i++) {
        tower.appendChild(svgEl('rect', { x: 152, y: 46 + i * 10, width: 30, height: 6, rx: 1 }));
      }
      svg.appendChild(tower);
      svg.appendChild(svgEl('circle', { cx: 102, cy: 118, r: 6.5, fill: '#FF4A1C', stroke: 'var(--sv-ink, #141824)', 'stroke-width': '1.2' }));
      svg.appendChild(svgEl('rect', { x: 236, y: 66, width: 44, height: 34, rx: 3, fill: 'var(--sv-chip, rgba(128,140,160,0.12))', stroke: 'var(--sv-line, rgba(140,152,172,0.6))', 'stroke-width': '1.1' }));
    } else {
      // Isometric wireframe station boxes, flow arc, and tracked token cube.
      const wire = svgEl('g', {
        fill: 'var(--sv-chip, rgba(128,140,160,0.12))',
        stroke: 'var(--sv-ink, currentColor)',
        'stroke-width': '1.15',
        'stroke-linejoin': 'round'
      });
      wire.appendChild(svgEl('polygon', { points: '52,114 92,94 132,114 92,134' }));
      wire.appendChild(svgEl('polygon', { points: '124,96 164,76 204,96 164,116' }));
      wire.appendChild(svgEl('polygon', { points: '124,72 164,52 204,72 164,92' }));
      wire.appendChild(svgEl('polygon', { points: '208,110 248,90 288,110 248,130' }));
      svg.appendChild(wire);
      svg.appendChild(svgEl('path', {
        d: 'M92 108 Q164 42 248 104',
        fill: 'none',
        stroke: 'var(--sv-strong, #7c8cff)',
        'stroke-width': '1.5',
        'stroke-dasharray': '3 3'
      }));
      svg.appendChild(svgEl('polygon', {
        points: '154,68 164,63 174,68 164,73',
        fill: '#FF4A1C',
        stroke: '#B8320D',
        'stroke-width': '1'
      }));
    }
    return svg;
  }

  function create(options = {}) {
    const reduced = typeof matchMedia === 'function'
      ? matchMedia('(prefers-reduced-motion: reduce)')
      : { matches: false, addEventListener() {}, removeEventListener() {} };

    const hostParent = options.parent || document.body;
    const hostEl = document.createElement('div');
    hostEl.className = 'spine-pool-host';
    hostEl.setAttribute('aria-hidden', 'true');

    const canvas = document.createElement('canvas');
    canvas.className = 'spine-pool-canvas';
    canvas.setAttribute('aria-hidden', 'true');

    const leadersSvg = svgEl('svg', { class: 'spine-pool-leaders', 'aria-hidden': 'true' });
    const leaderLine = svgEl('line', { class: 'spine-pool-leader' });
    const leaderDot = svgEl('circle', { class: 'spine-pool-leader-dot', r: '2.75' });
    leadersSvg.append(leaderLine, leaderDot);

    const pinEl = document.createElement('span');
    pinEl.className = 'spine-pool-pin';
    pinEl.setAttribute('aria-hidden', 'true');
    pinEl.hidden = true;
    const pinTextEl = document.createElement('span');
    pinTextEl.dataset.pinText = '';
    pinEl.appendChild(pinTextEl);

    hostEl.append(canvas, leadersSvg, pinEl);
    hostParent.appendChild(hostEl);

    const scenes = {};
    const origColors = new WeakMap();
    let appliedSkins = new WeakMap();
    const spatialFrameCosts = [];

    let THREE = null;
    let renderer = null;
    let appearance = null;
    let software = false;
    let cpuDriver = false;
    let revision = null;
    let appliedSpatialQuality = null;

    const qualityParam = typeof location !== 'undefined'
      ? new URLSearchParams(location.search).get('quality')
      : null;
    // ?finish=off keeps the direct render for A/B checks; ?finish=high|medium forces a finish tier.
    const finishParam = typeof location !== 'undefined'
      ? new URLSearchParams(location.search).get('finish')
      : null;
    let finish = null;
    let finishTier = 'off';
    let lastTriangles = 0;
    const lowPower = Boolean(
      typeof navigator !== 'undefined' &&
      (navigator.connection?.saveData || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2)
    );
    let quality = 1;
    let qualityTier = options.quality || (qualityParam === 'high' ? 'high' : (qualityParam === 'low' || lowPower) ? 'low' : 'high');

    // Optional plain-language pin labels by tag (and 'bead' / 'weights'); pages that omit it keep the engine's own.
    const labels = options.labels && typeof options.labels === 'object' ? Object.freeze({ ...options.labels }) : null;
    // Active tracked token ({ word, spaced, id }); null keeps the engine's canonical "Paris" / 11111.
    let token = options.token || null;
    let settings = {
      cache: options.settings?.cache === 'miss' ? 'miss' : 'hit',
      kv: options.settings?.kv === 'dense' ? 'dense' : 'sparse',
      effort: options.settings?.effort || 'high'
    };

    let slots = [];
    let activeSlot = null;
    let externalState = {};
    let raf = 0;
    let width = 0;
    let height = 0;
    let pixelRatio = 0;
    let moving = false;
    let snapNext = false;
    let blank = true; // the canvas has been cleared and not drawn since
    let cameraRig, lastSet, entrance;
    let suspended = false;
    let lost = false;
    let failed = false;
    let destroyed = false;

    let frames = 0;
    let calls = 0;
    let lastFrame = null;
    let renderedEngine = null;
    let renderedSkin = null;
    let renderedSlot = null;
    let renderedStep = null;
    let lastSignature = '';

    // Pin placement & glide state
    let pinSide = -1;
    let pinShown = null;
    let pinFrom = null;
    let pinStart = 0;
    let pinLabel = '';
    let pinMaxWidth = -1;
    const pinSizeCache = new Map();

    // Cached slot layout geometry and computed border-radius (invalidated on scroll/resize/theme/mount)
    let slotRectCache = new WeakMap();
    let slotRadiusCache = new WeakMap();
    let hostLeft = '';
    let hostTop = '';
    let hostWidth = '';
    let hostHeight = '';
    let hostRadius = '';
    let pinBg = '';
    let pinInk = '';
    let pinBorder = '';

    function invalidateSlotRects() {
      slotRectCache = new WeakMap();
    }

    function invalidateSlotGeometry() {
      slotRectCache = new WeakMap();
      slotRadiusCache = new WeakMap();
    }

    function getSlotRect(slot) {
      const cached = slotRectCache.get(slot);
      if (cached && cached.width >= 16 && cached.height >= 16) return cached;
      const r = slot.getBoundingClientRect();
      const box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      if (box.width >= 16 && box.height >= 16) slotRectCache.set(slot, box);
      return box;
    }

    function getSlotRadius(slot) {
      if (slotRadiusCache.has(slot)) return slotRadiusCache.get(slot);
      const radius = getComputedStyle(slot).borderRadius || '0px';
      slotRadiusCache.set(slot, radius);
      return radius;
    }

    function forgetPin() {
      pinSide = -1;
      pinShown = null;
      pinFrom = null;
    }

    function hidePin() {
      forgetPin();
      pinLabel = '';
      pinEl.hidden = true;
      leaderLine.style.visibility = 'hidden';
      leaderDot.style.visibility = 'hidden';
    }

    function clearLiveSlots() {
      for (const s of slots) { s.classList.remove('is-live'); delete s.dataset.tok; }
    }

    /* Hosts can dock their own token marker onto the drawing: the slot carries the token's projected
       position as --tok-x / --tok-y (px from its top-left) and data-tok="1" while that point is on screen. */
    function publishToken(slot, bead, camera, w, h) {
      if (!bead || !camera) { delete slot.dataset.tok; return; }
      const point = bead.clone().project(camera);
      const x = (point.x + 1) * w / 2, y = (1 - point.y) * h / 2;
      const inside = point.z >= -1 && point.z <= 1 && x >= 0 && x <= w && y >= 0 && y <= h;
      if (!inside) { delete slot.dataset.tok; return; }
      slot.style.setProperty('--tok-x', x.toFixed(1) + 'px');
      slot.style.setProperty('--tok-y', y.toFixed(1) + 'px');
      slot.dataset.tok = '1';
    }

    function hideOverlay() {
      hostEl.classList.remove('is-visible');
      hidePin();
      clearLiveSlots();
    }

    function cancel() {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }

    function schedule() {
      if (!raf && !destroyed && renderer && !suspended && !document.hidden && !lost && !failed) {
        raf = requestAnimationFrame(draw);
      }
    }

    function activePalette() {
      if (Object.hasOwn(externalState, 'palette') && externalState.palette !== undefined) {
        return externalState.palette;
      }
      return typeof window !== 'undefined' && typeof window.OneTokenThemeBootstrap?.getStagePalette === 'function'
        ? window.OneTokenThemeBootstrap.getStagePalette()
        : null;
    }

    function applySkin(engine, currentSceneObj, skinName, bgHex) {
      const skin = normalizeSkin(skinName);
      const palette = activePalette() || null;
      const spec = palette ? readerSkin(palette) : SKINS[skin];
      const scene = currentSceneObj?.scene;

      if (pinBg !== spec.pinBg) { hostEl.style.setProperty('--pin-bg', spec.pinBg); pinBg = spec.pinBg; }
      if (pinInk !== spec.pinInk) { hostEl.style.setProperty('--pin-ink', spec.pinInk); pinInk = spec.pinInk; }
      if (pinBorder !== spec.pinBorder) { hostEl.style.setProperty('--pin-border', spec.pinBorder); pinBorder = spec.pinBorder; }

      if (!scene || !THREE) return skin;
      // Studio scenes own their background and materials; only the pin colours follow the skin.
      if (engine === 'restaged') return skin;

      const ground = bgHex ?? spec.bgHex;
      const prev = appliedSkins.get(scene);
      if (prev && prev.engine === engine && prev.skin === skin && prev.ground === ground && prev.palette === palette) {
        return skin;
      }

      if (window.ReaderAppearance) {
        appearance ??= window.ReaderAppearance.create(THREE, window.ReaderTheme, renderer,
          window.ReaderStudio?.geometryKit(THREE).softbox);
        appearance.apply(scene, palette, engine);
        if (palette || engine === 'studio') {
          appliedSkins.set(scene, { engine, skin, ground, palette });
          return skin;
        }
      } else if (engine === 'studio') {
        appliedSkins.set(scene, { engine, skin, ground, palette });
        return skin;
      }

      if (scene.background?.isColor) scene.background.setHex(ground);
      else scene.background = new THREE.Color(ground);

      if (scene.fog?.color) scene.fog.color.setHex(ground);

      if (engine === 'diagram') {
        scene.traverse(obj => {
          if (obj.isHemisphereLight) {
            obj.color.setHex(spec.hemiSky);
            obj.groundColor.setHex(spec.hemiGround);
            obj.intensity = spec.hemiIntensity;
            return;
          }
          const mat = obj.material;
          if (!mat || !mat.color) return;
          if (!origColors.has(mat)) origColors.set(mat, mat.color.getHex());
          const orig = origColors.get(mat);
          if (obj.isLineSegments || obj.isLine) {
            if (orig === 0x16181a) mat.color.setHex(spec.diagramEdge);
            else if (orig === 0xb8b4aa) mat.color.setHex(spec.diagramGrid);
            else if (orig === 0x265ce0) mat.color.setHex(spec.diagramAttention);
            else if (orig === 0xb8320d) mat.color.setHex(spec.diagramMark);
          } else if (obj.isMesh) {
            if (orig === 0xffffff) mat.color.setHex(spec.diagramPaper);
            else if (orig === 0xefece6) mat.color.setHex(spec.diagramPale);
          }
        });
      } else if (engine === 'spatial') {
        scene.traverse(obj => {
          if (obj.name === 'lit-terrazzo-floor' && obj.material?.color) {
            obj.material.color.setHex(spec.spatialFloorTint);
          } else if (obj.type === 'GridHelper' && obj.material?.color) {
            obj.material.color.setHex(spec.spatialGridTint);
          }
        });
      }
      appliedSkins.set(scene, { engine, skin, ground, palette });
      return skin;
    }

    function placePin(pinState, camera, w, h, reducedMotion) {
      if (reducedMotion) pinFrom = null;
      const activeToken = externalState.token !== undefined ? externalState.token : token;
      const label = normalizeCalloutLabel(pinState?.label, activeToken);
      const anchor = pinState?.anchor;
      if (!anchor || !label || !camera) {
        hidePin();
        return false;
      }

      const point = anchor.clone().project(camera);
      const x = (point.x + 1) * w / 2;
      const y = (1 - point.y) * h / 2;
      if (point.z < -1 || point.z > 1 || x < 1 || x > w - 1 || y < 1 || y > h - 1) {
        forgetPin();
        pinEl.hidden = true;
        leaderLine.style.visibility = 'hidden';
        leaderDot.style.visibility = 'hidden';
        return false;
      }

      let tokenRect = null;
      const tokenAnchor = pinState.tokenAnchor;
      const tokenRadius = pinState.tokenRadius || 0;
      if (tokenAnchor && !isTokenCallout(label, activeToken) && camera.fov) {
        const projected = tokenAnchor.clone().project(camera);
        const distance = Math.max(0.1, camera.position.distanceTo(tokenAnchor));
        const radius = Math.min(140, Math.max(26, tokenRadius * h /
          (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)))) + 10;
        const tx = (projected.x + 1) * w / 2;
        const ty = (1 - projected.y) * h / 2;
        tokenRect = { left: tx - radius, right: tx + radius, top: ty - radius, bottom: ty + radius };
      }

      pinEl.hidden = false;
      if (pinTextEl.textContent !== label) pinTextEl.textContent = label;

      const stay = pinState.moving && pinLabel === label ? PIN_STAY_FLIGHT : PIN_STAY;
      if (pinLabel !== label) {
        if (pinLabel && !reducedMotion && pinEl.animate) {
          pinEl.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: PIN_FADE_MS,
            easing: 'cubic-bezier(.16, 1, .3, 1)'
          });
        }
        forgetPin();
        pinLabel = label;
      }

      const maxW = Math.max(24, Math.min(240, w - 24));
      if (maxW !== pinMaxWidth) {
        pinEl.style.maxWidth = maxW + 'px';
        pinMaxWidth = maxW;
      }
      const sizeKey = `${maxW}:${label}`;
      let pinDims = pinSizeCache.get(sizeKey);
      if (!pinDims) {
        const measuredW = pinEl.offsetWidth;
        const measuredH = pinEl.offsetHeight;
        if (measuredW > 0 && measuredH > 0) {
          if (pinSizeCache.size >= 64) pinSizeCache.clear();
          pinDims = { w: measuredW, h: measuredH };
          pinSizeCache.set(sizeKey, pinDims);
        } else {
          pinDims = { w: measuredW, h: measuredH };
        }
      }
      const pw = pinDims.w;
      const ph = pinDims.h;
      if (!pw || !ph) {
        leaderLine.style.visibility = 'hidden';
        leaderDot.style.visibility = 'hidden';
        return false;
      }

      const gap = 24;
      const pad = 12;
      const candidates = [
        [x - pw / 2, y - ph - gap],
        [x + gap, y - ph - gap],
        [x - gap - pw, y - ph - gap],
        [x + gap, y - ph / 2],
        [x - gap - pw, y - ph / 2],
        [x + gap, y + gap],
        [x - gap - pw, y + gap],
        [x - pw / 2, y + gap]
      ];
      if (tokenRect) {
        candidates.push(
          [x - pw / 2, tokenRect.top - ph - pad],
          [tokenRect.right + pad, y - ph / 2],
          [tokenRect.left - pw - pad, y - ph / 2],
          [x - pw / 2, tokenRect.bottom + pad]
        );
      }

      const overlapsToken = (l, t) => Boolean(
        tokenRect && l < tokenRect.right && l + pw > tokenRect.left && t < tokenRect.bottom && t + ph > tokenRect.top
      );

      let best = candidates[0];
      let bestScore = -1e9;
      let bestIndex = 0;

      for (const [index, [rawL, rawT]] of candidates.entries()) {
        const cl = Math.max(pad, Math.min(w - pw - pad, rawL));
        const ct = Math.max(pad, Math.min(h - ph - pad, rawT));
        const clampPenalty = Math.abs(cl - rawL) + Math.abs(ct - rawT);
        const endX = Math.max(cl, Math.min(cl + pw, x));
        const endY = Math.max(ct, Math.min(ct + ph, y));
        const length = Math.hypot(endX - x, endY - y);
        const overlapsAnchor = (x >= cl - 8 && x <= cl + pw + 8 && y >= ct - 8 && y <= ct + ph + 8) ? 500 : 0;
        const topBias = ct + ph <= y ? 10 : 0;
        let crossesToken = false;
        if (tokenRect && !(x >= tokenRect.left && x <= tokenRect.right && y >= tokenRect.top && y <= tokenRect.bottom)) {
          let enter = 0;
          let exit = 1;
          for (const [start, delta, min, max] of [
            [x, endX - x, tokenRect.left, tokenRect.right],
            [y, endY - y, tokenRect.top, tokenRect.bottom]
          ]) {
            if (Math.abs(delta) < 0.001) {
              if (start < min || start > max) { exit = -1; break; }
            } else {
              const a = (min - start) / delta;
              const b = (max - start) / delta;
              enter = Math.max(enter, Math.min(a, b));
              exit = Math.min(exit, Math.max(a, b));
            }
          }
          crossesToken = enter <= exit;
        }
        const score = topBias - length - clampPenalty * 2 - overlapsAnchor -
          (overlapsToken(cl, ct) ? 10000 : 0) - (crossesToken ? 250 : 0) + (index === pinSide ? stay : 0);
        if (score > bestScore) {
          bestScore = score;
          best = [cl, ct];
          bestIndex = index;
        }
      }

      const now = performance.now();
      if (pinShown && bestIndex !== pinSide && !reducedMotion) {
        pinFrom = pinShown;
        pinStart = now;
      }
      pinSide = bestIndex;

      let [left, top] = best;
      let gliding = false;
      if (pinFrom) {
        const k = Math.min(1, (now - pinStart) / PIN_GLIDE_MS);
        const e = k * k * (3 - 2 * k);
        left = pinFrom[0] + (left - pinFrom[0]) * e;
        top = pinFrom[1] + (top - pinFrom[1]) * e;
        if (k >= 1) pinFrom = null;
        else gliding = true;
      }

      left = Math.max(pad, Math.min(w - pw - pad, left));
      top = Math.max(pad, Math.min(h - ph - pad, top));

      if (overlapsToken(left, top) && !overlapsToken(best[0], best[1])) {
        if (gliding) {
          const pushes = [
            [left, tokenRect.top - ph],
            [left, tokenRect.bottom],
            [tokenRect.left - pw, top],
            [tokenRect.right, top]
          ]
            .map(([nx, ny]) => [Math.max(pad, Math.min(w - pw - pad, nx)), Math.max(pad, Math.min(h - ph - pad, ny))])
            .filter(([nx, ny]) => !overlapsToken(nx, ny));
          if (pushes.length) {
            pushes.sort((a, b) => Math.hypot(a[0] - left, a[1] - top) - Math.hypot(b[0] - left, b[1] - top));
            [left, top] = pushes[0];
          } else {
            [left, top] = best;
            pinFrom = null;
            gliding = false;
          }
        } else {
          [left, top] = best;
          pinFrom = null;
        }
      }

      pinShown = [left, top];
      pinEl.style.left = Math.round(left) + 'px';
      pinEl.style.top = Math.round(top) + 'px';
      leaderLine.style.visibility = 'visible';
      leaderLine.setAttribute('x1', x.toFixed(1));
      leaderLine.setAttribute('y1', y.toFixed(1));
      leaderLine.setAttribute('x2', Math.max(left, Math.min(left + pw, x)).toFixed(1));
      leaderLine.setAttribute('y2', Math.max(top, Math.min(top + ph, y)).toFixed(1));
      leaderDot.style.visibility = 'visible';
      leaderDot.setAttribute('cx', x.toFixed(1));
      leaderDot.setAttribute('cy', y.toFixed(1));
      return gliding;
    }

    function isSlotVisible(rect) {
      if (!rect || rect.width < 16 || rect.height < 16) return false;
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      return rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw;
    }

    function pickBestVisibleSlot() {
      if (!slots.length) return null;
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const targetY = vh * 0.48;
      let best = null;
      let bestScore = -Infinity;
      for (const slot of slots) {
        if (!slot.isConnected) continue;
        const r = getSlotRect(slot);
        if (!isSlotVisible(r)) continue;
        const visH = Math.min(vh, r.bottom) - Math.max(0, r.top);
        const visRatio = visH / Math.max(1, r.height);
        const centerDist = Math.abs((r.top + r.bottom) * 0.5 - targetY) / Math.max(1, vh);
        const score = visRatio * 2 - centerDist;
        if (score > bestScore) {
          bestScore = score;
          best = slot;
        }
      }
      return best;
    }

    function tierFor(engine) {
      if (activePalette()?.theme === 'schematic') return 'off';
      return finish && (engine === 'spatial' || engine === 'studio' || engine === 'restaged')
        ? window.StageFinish.resolveTier({ quality: qualityTier, software, param: finishParam })
        : 'off';
    }

    function resolveSlotState(slot) {
      const ds = slot.dataset || {};
      const requested = externalState.engine || ds.engine;
      // 'studio' falls back to the diagram engine when ReaderStudio did not load.
      const engine = requested === 'restaged' && window.ReaderRestaged ? 'restaged'
        : requested === 'spatial' ? 'spatial'
        : (requested === 'studio' && window.ReaderStudio ? 'studio' : 'diagram');
      const skin = normalizeSkin(externalState.skin || inferSlotSkin(slot));
      const stepId = externalState.stepId ?? ds.step ?? '';
      const meta = resolveStepMeta(stepId);
      const localT = externalState.localT != null
        ? Number(externalState.localT)
        : (ds.localT != null ? Number(ds.localT) : 0);
      const clampedT = Number.isFinite(localT) ? Math.max(0, Math.min(1, localT)) : 0;
      // localT is the clip's clock. A clip that plays several lesson steps also sends stepT, its progress through stepId.
      const stepT = externalState.stepT ?? clampedT;

      let diagramPose = externalState.diagramPose != null
        ? Number(externalState.diagramPose)
        : (ds.diagramPose != null ? Number(ds.diagramPose) : null);
      if (diagramPose == null || !Number.isFinite(diagramPose)) {
        diagramPose = meta ? meta.pose[0] + (meta.pose[1] - meta.pose[0]) * stepT : 0;
      }

      const spatialBeat = externalState.spatialBeat || ds.spatialBeat || meta?.beat || 'hero';
      const overview = Boolean(externalState.overview ?? (ds.overview === '1' || ds.overview === 'true'));
      const opening = Boolean(externalState.opening ?? (ds.opening === '1' || ds.opening === 'true'));
      const recap = Boolean(externalState.recap ?? (ds.recap === '1' || ds.recap === 'true'));
      const present = Boolean(externalState.present);
      const narrated = Boolean(externalState.narrated);
      const camera = externalState.camera || ds.camera || 'director';
      const studioBeat = externalState.studioBeat || ds.studioBeat || 'embed';
      const activeToken = externalState.token !== undefined ? externalState.token : token;
      const palette = activePalette();

      return {
        engine,
        skin,
        sceneState: {
          stepId,
          diagramPose,
          spatialBeat,
          localT: clampedT,
          overallT: externalState.overallT ?? clampedT,
          overview,
          opening,
          recap,
          present,
          narrated,
          camera,
          studioBeat,
          skin,
          // A slot on the rolling page names its room's colour, so the scene has no edge against the page.
          bgHex: palette ? readerSkin(palette).bgHex : roomHex(ds.room) ?? SKINS[skin].bgHex,
          palette,
          reducedMotion: Boolean(externalState.reducedMotion || externalState.model?.reduced),
          model: externalState.model,
          token: activeToken,
          look: palette?.theme || (engine === 'studio' && tierFor(engine) === 'off' ? 'schematic' : 'studio'),
          labels,
          settings: { ...settings }
        }
      };
    }

    function stateSignature(slot, engine, skin, s, rect) {
      const activeToken = externalState.token !== undefined ? externalState.token : token;
      const tokKey = typeof activeToken === 'string'
        ? activeToken
        : (activeToken ? `${activeToken.word || ''}:${activeToken.id ?? ''}` : '');
      return [
        slot?.dataset?.slotId || slots.indexOf(slot),
        engine,
        skin,
        tokKey,
        s.stepId,
        Number(s.diagramPose).toFixed(4),
        s.spatialBeat,
        Number(s.localT).toFixed(4),
        s.overview ? 1 : 0,
        s.opening ? 1 : 0,
        s.recap ? 1 : 0,
        s.present ? 1 : 0,
        s.camera,
        s.studioBeat,
        s.look,
        s.bgHex,
        s.palette?.theme,
        s.reducedMotion,
        s.model?.id,
        s.model?.version,
        s.model?.playing,
        s.settings.cache,
        s.settings.kv,
        s.settings.effort,
        qualityTier,
        Math.round(rect.width),
        Math.round(rect.height)
      ].join('|');
    }

    function draw() {
      raf = 0;
      if (destroyed || suspended || document.hidden || lost || failed || !renderer) return;

      const slot = activeSlot && activeSlot.isConnected ? activeSlot : pickBestVisibleSlot();
      if (!slot) {
        hideOverlay();
        return;
      }
      const rect = getSlotRect(slot);
      if (!isSlotVisible(rect)) {
        hideOverlay();
        return;
      }

      const { engine, skin, sceneState } = resolveSlotState(slot);
      const api = engine === 'restaged' ? window.ReaderRestaged
        : engine === 'spatial' ? window.ReaderSpatial
        : (engine === 'studio' ? window.ReaderStudio : window.ReaderDiagram);
      if (!api || !window.ReaderTheme) {
        hideOverlay();
        return;
      }

      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));

      // Read cached borderRadius before mutating hostEl styles or parenting.
      const radius = getSlotRadius(slot);

      // Dock the interactive model in its clipping container, including the scrollable entry.
      const docked = !!sceneState.model;
      const parent = docked ? slot : hostParent;
      if (hostEl.parentNode !== parent) parent.appendChild(hostEl);
      const leftPx = docked ? '0px' : Math.round(rect.left) + 'px';
      const topPx = docked ? '0px' : Math.round(rect.top) + 'px';
      const widthPx = w + 'px';
      const heightPx = h + 'px';
      const radiusPx = radius || '0px';
      if (hostLeft !== leftPx) { hostEl.style.left = leftPx; hostLeft = leftPx; }
      if (hostTop !== topPx) { hostEl.style.top = topPx; hostTop = topPx; }
      if (hostWidth !== widthPx) { hostEl.style.width = widthPx; hostWidth = widthPx; }
      if (hostHeight !== heightPx) { hostEl.style.height = heightPx; hostHeight = heightPx; }
      if (hostRadius !== radiusPx) { hostEl.style.borderRadius = radiusPx; hostRadius = radiusPx; }
      hostEl.classList.add('is-visible');

      const cap = (lowPower || cpuDriver) ? 1 : (software ? 1.25 : 2);
      const budget = (lowPower || cpuDriver) ? 900000 : (software ? 1200000 : 2600000);
      const scale = Math.max(0.6, Math.min(window.devicePixelRatio || 1, cap, Math.sqrt(budget / (w * h))) * quality);
      const resized = w !== width || h !== height || scale !== pixelRatio;
      if (resized) {
        width = w;
        height = h;
        pixelRatio = scale;
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(width, height, false);
        blank = true;
      }

      const slotChanged = renderedSlot !== slot;
      const engineChanged = Boolean(renderedEngine && renderedEngine !== engine);
      if (slotChanged || engineChanged) {
        forgetPin();
        snapNext = true;
      }

      try {
        const current = scenes[engine] ?? (scenes[engine] = api.create(THREE, window.ReaderTheme, renderer, schedule));
        if (engine === 'spatial' && appliedSpatialQuality !== qualityTier) {
          appearance?.reset(current.scene, engine);
          appliedSkins = new WeakMap();
          current.setQuality?.(qualityTier);
          appliedSpatialQuality = qualityTier;
        }

        const spatialToneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
        renderer.shadowMap.enabled = engine === 'spatial' && !software && !lowPower && qualityTier === 'high';
        // The finish covers Spatial and Studio; Diagram keeps its direct render.
        // Computed before update() because Studio picks its look from the tier.
        finishTier = tierFor(engine);
        if (engine === 'studio' && !sceneState.palette) sceneState.look = finishTier !== 'off' ? 'studio' : 'schematic';

        const started = performance.now();
        const snapCamera = slotChanged || engineChanged || resized || snapNext;
        const reducedMotion = reduced.matches || sceneState.reducedMotion;
        const model = sceneState.model;
        const set = model?.space || (model && (model.shot === 'stream' ? 'monitor' : 'tower'));
        const cut = lastSet && set && lastSet !== set;
        if (model) cameraRig ??= window.ReaderCamera.createRig();
        else cameraRig?.reset();
        // Different physical sets meet through a short fade from the stage paper.
        // Within a set the rig joins from the last rendered pose, even when the
        // toolbar has changed the viewport height at the same instant.
        if (cut || entrance !== model?.id || !model?.continuation) {
          entrance = cut && model?.continuation ? model.id : null;
        }
        let opacity = 1;
        if (model?.playing && !reducedMotion && model.duration) {
          const age = sceneState.localT * model.duration;
          const left = model.duration - age;
          if (entrance === model.id) opacity = window.ReaderCamera.ramp(0, .38, age);
          if (model.nextSpace && model.nextSpace !== set) opacity *= window.ReaderCamera.ramp(0, .28, left);
        }
        canvas.style.opacity = opacity < 1 ? String(.07 + .93 * opacity) : '';
        const join = model?.continuation && lastSet === set && !slotChanged && !engineChanged;
        lastSet = set;
        const pinState = current.update(
          { ...sceneState, reducedMotion, snapCamera: join ? snapNext : snapCamera,
            rig: model ? cameraRig : null, director: model ? window.ReaderCamera : null },
          width / height,
          width
        );
        // Scene updates can restore their own environment and light state.
        // Apply the selected finish to the complete, current assembly.
        applySkin(engine, current, skin, sceneState.bgHex);
        snapNext = false;
        moving = Boolean(pinState?.moving);

        const studio = engine === 'studio' || engine === 'restaged';
        if (finishTier !== 'off') {
          const drawn = finish.render(current.scene, current.camera, {
            tier: finishTier,
            toneMapping: studio ? THREE.ACESFilmicToneMapping : spatialToneMapping,
            exposure: studio ? (current.exposure ?? 1) : (current.exposure ?? 1.04)
          });
          if (drawn.pending) { // keep the last picture, or the slot's still one, until this scene draws without a stall
            if (blank || slotChanged) hideOverlay(); else hidePin();
            snapNext = true;
            drawn.pending.then(schedule);
            return;
          }
          calls = drawn.calls;
          lastTriangles = drawn.triangles;
        } else {
          if (studio || sceneState.palette) {
            renderer.toneMapping = sceneState.look === 'studio' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
            renderer.toneMappingExposure = studio ? (current.exposure ?? 1) : 1.08;
          } else {
            renderer.toneMapping = engine === 'spatial' ? spatialToneMapping : THREE.NoToneMapping;
            renderer.toneMappingExposure = engine === 'spatial' ? (current.exposure ?? 1.04) : 1;
          }
          renderer.render(current.scene, current.camera);
          calls = renderer.info.render.calls;
          lastTriangles = renderer.info.render.triangles;
        }

        if (engine === 'spatial') {
          const ms = performance.now() - started;
          spatialFrameCosts.push(ms);
          if (spatialFrameCosts.length > 240) spatialFrameCosts.shift();
        }

        frames += 1;
        blank = false;
        lastFrame = pinState?.frame || null;
        renderedEngine = engine;
        renderedSkin = skin;
        renderedSlot = slot;
        renderedStep = sceneState.stepId || sceneState.spatialBeat;
        lastSignature = stateSignature(slot, engine, skin, sceneState, rect);

        for (const s of slots) s.classList.toggle('is-live', s === slot);

        publishToken(slot, pinState?.token, current.camera, width, height);
        const gliding = placePin(pinState, current.camera, width, height, reducedMotion);
        if ((moving || gliding) && !reducedMotion) schedule();
      } catch (err) {
        if (engine === 'restaged' && options.onModelError) {
          hideOverlay();
          scenes.restaged?.dispose();
          delete scenes.restaged;
          console.warn('Interactive model unavailable:', err);
          options.onModelError();
          return;
        }
        failed = true;
        cancel();
        hideOverlay();
        console.warn('SpineStagePool fallback to static posters:', err);
      }
    }

    const resizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver((entries) => {
        // The page growing or shrinking above a slot moves it without a scroll or a resize event.
        invalidateSlotRects();
        for (const entry of entries) slotRadiusCache.delete(entry.target);
        if (!suspended && !document.hidden && !lost && !failed && activeSlot) schedule();
      })
      : null;

    function mountSlots(root = document) {
      const container = root || document;
      const found = Array.from(container.querySelectorAll('.spine-stage-slot'));
      for (const slot of found) {
        if (!slot.querySelector('.spine-slot-poster')) {
          // Studio reuses the diagram poster.
          const engine = slot.dataset.engine === 'spatial' ? 'spatial' : 'diagram';
          slot.prepend(buildPosterSvg(engine));
        }
        slotRectCache.delete(slot);
        slotRadiusCache.delete(slot);
        resizeObserver?.observe(slot);
      }
      slots = Array.from(document.querySelectorAll('.spine-stage-slot'));
      return slots;
    }

    function sync(scrollState = {}) {
      if (destroyed) return;
      if (externalState.engine === 'restaged' && scrollState?.engine !== 'restaged') scenes.restaged?.deactivate();
      if (externalState.model && !scrollState?.model) {
        cameraRig?.reset();
        lastSet = null;
        entrance = null;
        canvas.style.opacity = '';
      }
      const prevPaletteTheme = activePalette()?.theme;
      if (scrollState && typeof scrollState === 'object') {
        const nextExt = { ...scrollState };
        delete nextExt.slot;
        externalState = nextExt;
        if (activePalette()?.theme !== prevPaletteTheme) {
          slotRadiusCache = new WeakMap();
          pinSizeCache.clear();
        }
        if (scrollState.settings) {
          settings = {
            cache: scrollState.settings.cache === 'miss' ? 'miss' : 'hit',
            kv: scrollState.settings.kv === 'dense' ? 'dense' : 'sparse',
            effort: scrollState.settings.effort || 'high'
          };
        }
      }

      let candidate;
      if (scrollState?.slot) {
        candidate = typeof scrollState.slot === 'string'
          ? document.querySelector(scrollState.slot)
          : scrollState.slot;
      } else {
        candidate = pickBestVisibleSlot();
      }

      if (!candidate || !candidate.isConnected) {
        cancel();
        activeSlot = null;
        lastSignature = '';
        hideOverlay();
        return;
      }

      const rect = getSlotRect(candidate);
      if (!isSlotVisible(rect)) {
        activeSlot = null;
        lastSignature = '';
        hideOverlay();
        return;
      }

      activeSlot = candidate;
      const { engine, skin, sceneState } = resolveSlotState(candidate);
      const sig = stateSignature(candidate, engine, skin, sceneState, rect);
      if (sig === lastSignature && !moving && renderedSlot === candidate && hostEl.classList.contains('is-visible')) {
        if (sceneState.model) return;
        // Keep exact overlay coordinates synced with scroll without re-rendering WebGL.
        const leftPx = Math.round(rect.left) + 'px';
        const topPx = Math.round(rect.top) + 'px';
        if (hostLeft !== leftPx) { hostEl.style.left = leftPx; hostLeft = leftPx; }
        if (hostTop !== topPx) { hostEl.style.top = topPx; hostTop = topPx; }
        return;
      }
      schedule();
    }

    function initRenderer(threeRef) {
      if (destroyed) return;
      THREE = threeRef;
      revision = THREE.REVISION;
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext?.('webgl2') || probe.getContext?.('webgl');
        if (!gl) {
          failed = true;
          return;
        }
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        const label = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
        software = /swiftshader|basic render|warp|llvmpipe|softpipe|software/i.test(label);
        cpuDriver = /basic render|warp|llvmpipe|softpipe/i.test(label);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch { /* the probe is advisory; the renderer below reports a real failure */ }
      if (cpuDriver && qualityParam !== 'high') qualityTier = 'low';

      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: false,
        antialias: !software && !lowPower,
        stencil: false,
        powerPreference: 'high-performance'
      });
      renderer.userData = { software, cpuDriver };
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.shadowMap.enabled = !software && !lowPower;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      createFinish();
    }

    function createFinish() {
      finish?.dispose();
      finish = null;
      if (window.StageFinish && finishParam !== 'off') {
        try { finish = window.StageFinish.create(THREE, renderer); } catch (err) { console.warn('StageFinish unavailable:', err); }
      }
    }

    function onContextLost(event) {
      event.preventDefault();
      lost = true;
      cancel();
      hideOverlay();
    }

    function onContextRestored() {
      lost = false;
      snapNext = true;
      width = 0;
      height = 0;
      pixelRatio = 0;
      scenes.spatial?.contextRestored?.();
      scenes.restaged?.contextRestored();
      appearance?.invalidate();
      appliedSkins = new WeakMap();
      createFinish();
      appliedSpatialQuality = null;
      lastSignature = '';
      if (activeSlot) schedule();
    }

    function onVisibilityChange() {
      if (document.hidden) {
        cancel();
      } else if (!suspended && !lost && !failed && activeSlot) {
        snapNext = true;
        schedule();
      }
    }

    function onResize() {
      invalidateSlotGeometry();
      if (!suspended && !document.hidden && !lost && !failed && activeSlot) {
        lastSignature = '';
        schedule();
      }
    }

    function onScroll() {
      invalidateSlotRects();
    }

    function onThemeChange() {
      invalidateSlotGeometry();
      pinSizeCache.clear();
      appliedSkins = new WeakMap();
      if (!suspended && !document.hidden && !lost && !failed && activeSlot) {
        lastSignature = '';
        schedule();
      }
    }

    const themeObserver = typeof MutationObserver === 'function'
      ? new MutationObserver(onThemeChange)
      : null;
    themeObserver?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const unsubscribeTheme = typeof window !== 'undefined' && typeof window.OneTokenThemeBootstrap?.subscribe === 'function'
      ? window.OneTokenThemeBootstrap.subscribe(onThemeChange)
      : null;

    function onReducedChange() {
      if (!suspended && !document.hidden && !lost && !failed && activeSlot) schedule();
    }

    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    resizeObserver?.observe(document.documentElement);
    reduced.addEventListener('change', onReducedChange);
    document.fonts?.ready.then(() => {
      pinSizeCache.clear();
      if (!suspended && !document.hidden && activeSlot) schedule();
    });

    try {
      if (window.THREE) {
        initRenderer(window.THREE);
      } else if (typeof window.ensureJourneyThree === 'function') {
        window.ensureJourneyThree('160').then(threeRef => {
          initRenderer(threeRef);
          if (activeSlot) schedule();
        }).catch(err => {
          failed = true;
          hideOverlay();
          console.warn('SpineStagePool Three.js load failed:', err);
        });
      } else {
        throw new Error('Three.js r160 is unavailable.');
      }
    } catch (err) {
      failed = true;
      hideOverlay();
      console.warn('SpineStagePool WebGL unavailable:', err);
    }

    mountSlots(options.root || document);

    return {
      mountSlots,
      sync,
      pick(slot, shot, x, y) {
        if (lost || failed || renderedEngine !== 'restaged' || renderedSlot !== slot || lastFrame?.beat !== shot) return -1;
        // Pass the rendered CSS viewport and preserve both numeric hits and attention pairs.
        return scenes.restaged?.pick(shot, x, y, width, height) ?? -1;
      },
      suspend() {
        suspended = true;
        cancel();
      },
      resume() {
        suspended = false;
        snapNext = true;
        if (activeSlot) schedule();
      },
      setQuality(tier) {
        if (!['high', 'medium', 'low'].includes(tier)) return;
        qualityTier = tier;
        quality = tier === 'low' ? 0.85 : 1;
        appliedSpatialQuality = null;
        appearance?.invalidate();
        appliedSkins = new WeakMap();
        lastSignature = '';
        if (activeSlot) schedule();
      },
      setToken(nextToken) {
        token = nextToken || null;
        lastSignature = '';
        if (activeSlot) schedule();
      },
      setSettings(partial = {}) {
        if (!partial || typeof partial !== 'object') return;
        settings = {
          cache: partial.cache === 'miss' ? 'miss' : (partial.cache === 'hit' ? 'hit' : settings.cache),
          kv: partial.kv === 'dense' ? 'dense' : (partial.kv === 'sparse' ? 'sparse' : settings.kv),
          effort: partial.effort || settings.effort
        };
        lastSignature = '';
        if (activeSlot) schedule();
      },
      stats() {
        const sorted = spatialFrameCosts.slice().sort((a, b) => a - b);
        const p95FrameMs = sorted.length ? sorted[Math.ceil(0.95 * sorted.length) - 1] : 0;
        return {
          frames,
          calls,
          revision,
          lost,
          suspended,
          failed,
          moving,
          engine: renderedEngine,
          skin: renderedSkin,
          step: renderedStep,
          view: renderedEngine,
          frame: lastFrame,
          qualityTier,
          finish: finishTier,
          pixelRatio,
          p95FrameMs,
          triangles: lastTriangles,
          buffer: renderer ? [canvas.width, canvas.height] : [0, 0],
          slotCount: slots.length,
          rafActive: Boolean(raf)
        };
      },
      destroy() {
        destroyed = true;
        cancel();
        hideOverlay();
        resizeObserver?.disconnect();
        themeObserver?.disconnect();
        unsubscribeTheme?.();
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('scroll', onScroll, { capture: true });
        reduced.removeEventListener('change', onReducedChange);
        for (const scene of Object.values(scenes)) scene.dispose?.();
        appliedSkins = new WeakMap();
        appearance?.dispose();
        finish?.dispose();
        renderer?.dispose?.();
        hostEl.remove();
      }
    };
  }

  window.SpineStagePool = Object.freeze({ create, SKINS, normalizeCalloutLabel });
})();
