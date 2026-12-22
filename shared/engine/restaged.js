/* Interactive adaptation of the supplied One Token, Re-staged study.
   A pool scene, with no renderer, audio, network or animation loop of its own. */
(function (root) {
  'use strict';

  const studio = root ? root.ReaderStudio : require('./scene-studio.js');
  const spec = root ? root.OneTokenModelSpec : require('../model-spec.js');
  const L = spec.get('layers'), E = spec.get('experts.routed'), A = spec.get('experts.active');
  const streams = spec.get('streams');
  const experts = token => studio.pickExperts(token.id, E, A);
  const layerY = (i, selected, split) => .95 + i * 7.2 / (L - 1) +
    (split ? Math.sign(i - selected) * .78 : 0);
  const reply = (token, progress) => {
    const words = token.sentence.split(' ');
    return words.slice(0, 1 + Math.floor(progress * (words.length - 1) * 1.25)).join(' ');
  };

  const ramp = (a, b, t) => {
    const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  const mix = (a, b, t) => a + (b - a) * t;
  function expertRoute(T, from, end) {
    const mid = from.clone().lerp(end, .5).add(new T.Vector3(0, .85, 1.2));
    const curve = new T.QuadraticBezierCurve3(from, mid, end);
    // Ribbon U is the sample index fraction. Space samples by distance so
    // the highlight and the courier share the same arc-length lookup.
    return { curve, pts: curve.getSpacedPoints(26) };
  }
  function moveSignal(curve, phase, position) {
    const progress = ramp(.34, .7, phase);
    curve.getPointAt(progress, position);
    return progress;
  }

  function blend(a, b, t) {
    return {
      x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t),
      distance: mix(a.distance, b.distance, t),
      az: mix(a.az, b.az, t), elevation: mix(a.elevation, b.elevation, t)
    };
  }

  // All travel within a lesson is a function of the clip clock, including
  // the aim point. Pausing, seeking and replaying give the same composition.
  function planShot(m, aspect, t, bead, destination, still) {
    const { shot, depth, yaw } = m;
    const pose = (x, y, z, distance, span, az, elevation) => ({
      x, y, z, distance: Math.max(distance, span / (.536 * aspect)), az, elevation
    });
    const sweep = still ? .5 : ramp(0, 1, t);
    let wide, detail, push;
    if (shot === 'stream') {
      // Square up to the screen as the reply becomes readable.
      wide = pose(0, 2.45, 0, 11.4, 10, -.29, .16);
      detail = pose(0, 3, .2, 8.1, 8.75, -.02, .025);
      push = ramp(0, .76, t);
    } else if (shot === 'predict') {
      // Read the distribution first, then track across to the winning bar.
      wide = pose(0, 9.3, 0, 9.5, 6.8, -.18, .34);
      detail = pose(-1.9, destination.y, 0, 6.1, 3.85, -.36 + .64 * sweep, .17);
      push = ramp(.14, .87, t);
    } else if (shot === 'route') {
      wide = pose(2.25, 4.35, 0, 19.4, 14.3, -.47, .16);
      // Hold both ends of the path before handing focus to the expert bank.
      const bridge = pose((bead.x + destination.x) / 2 + .56, bead.y, -.4,
        11.5, Math.abs(destination.x - bead.x) + 4.6, -.14, .09);
      const inspect = m.expert >= 0;
      detail = pose(destination.x, destination.y, destination.z,
        inspect ? 4.3 : 8.4, inspect ? 2.6 : 5.65, -.55, .045);
      if (depth === 1 && !inspect && !still) {
        wide = blend(wide, bridge, ramp(0, .45, t));
        push = ramp(.43, .92, t);
      } else push = inspect ? 1 : 0;
    } else if (shot === 'attend') {
      // The first key stays at -2.8. Give the query label extra room on the
      // right, including when the reader selects the very last position.
      const extent = bead.x + 2.8;
      const close = depth === 2;
      wide = pose(0, 4.25, 0, 19.4, 9.8, -.42, .2);
      detail = pose(bead.x - (close ? Math.min(.85, extent / 2) : extent / 2) + .25,
        bead.y + (close ? 0 : .3), bead.z, close ? 5.5 : 7.6, close ? 3.8 : Math.max(4.3, extent + 2.3),
        -.36 + .42 * sweep, .16);
      push = still || m.focus >= 0 ? 1 : ramp(0, .44, t);
    } else {
      const inspect = depth === 2 || m.split;
      wide = pose(0, 4.25, 0, m.split ? 22 : 19.5, 9.8, .45, .32);
      detail = pose(bead.x * (inspect ? 1 : .72), bead.y, bead.z, inspect ? 5.6 : 8,
        inspect ? 3.8 : 5.25, .68 - 1.02 * sweep, .46 - .29 * sweep);
      push = inspect ? 1 : ramp(0, .42, t) * (1 - .37 * ramp(.75, 1, t));
    }
    if (depth !== 2 && shot !== 'stream' && shot !== 'predict') wide.distance += Math.abs(yaw) * .045;
    if (depth === 0) wide.distance *= 1.36;
    const holdWide = still && shot !== 'attend' && !m.split && !(shot === 'route' && m.expert >= 0);
    const result = blend(wide, detail, depth === 2 ? 1 : depth === 0 || holdWide ? 0 : push);
    result.az += yaw * Math.PI / 180;
    if (shot === 'stream') result.az = Math.max(-1.1, Math.min(1.1, result.az));
    return result;
  }

  // Narrated shots stay inside the same tower coordinates. The landing and
  // explicit inspection modes still use the overview and detail poses below.
  function lessonShot(d, m, aspect, t, bead, destination, courier, edge) {
    const x = bead.x, y = bead.y;
    switch (m.shot) {
      case 'attend': {
        // Fit both the active query and its earliest permitted key, including
        // the peak of the longest curve, in a narrow Story band.
        const center = (x - 2.8) / 2;
        const span = Math.max(4.25, x + 4.5);
        return d.track([
          [0,.35,3.7,0,10.2,10,-27,11], [.23,x*.77,y+.35,.1,5.4,4,-16,13],
          [.55,center,y+.55,.35,span,4.1,8,20], [.74,center,y+.55,.35,span,4.1,17,17],
          [1,center+.4,y-.15,0,9.6,6.2,26,8]
        ], t, aspect);
      }
      case 'route': {
        // Hold the token and the whole 384-cell wall, whose far edge turns
        // toward the lens, then close in as the routed signal nears its cell.
        const left = x - 1.2, right = edge.x + .5;
        // The ride narrows from the signal to the wall's far edge, never past it.
        const near = Math.min(courier.x, destination.x) - 1;
        return d.track([
          [0,2.2,4.4,0,13.9,9,-32,12],
          [.22,(left+right)/2,y+.3,.2,right-left,5,-18,17],
          [.35,(left+right)/2,y+.45,.3,right-left,5,-9,18],
          [.55,(near+right)/2,(courier.y+destination.y)/2,(courier.z+destination.z)/2,
            right-near,5.2,-13,9],
          [.71,destination.x,destination.y,destination.z,3.2,2.5,-34,4],
          [.81,destination.x,destination.y,destination.z,3.2,2.5,-34,4],
          [1,6.3,4.48,-.88,6,4.3,-29,7]
        ], m.expert >= 0 ? Math.min(t, .71) : t, aspect);
      }
      case 'stack':
        return d.track([
          [0,0,3.9,0,10.2,10.7,39,23], [.31,x*.79,y,.15,5.6,3.7,25,8],
          [.58,x*.84,y,0,5,3.3,-7,-8], [.83,x*.74,y,.05,6.2,4.2,-35,16],
          [1,0,7.2,0,9.4,6,-19,29]
        ], t, aspect);
      case 'predict':
        return d.track([
          [0,0,8.2,0,8.6,6,-19,29], [.28,0,9.55,0,6.6,4.1,14,14],
          [.63,destination.x+.56,destination.y,0,3.8,3.6,-12,7],
          [.77,destination.x+.56,destination.y,0,3.8,3.6,-12,7],
          [1,-1.5,destination.y,0,4.6,3.8,-21,17]
        ], t, aspect);
      case 'stream':
        return d.track([
          [0,0,2.5,0,11.2,6.6,-29,14], [.35,0,2.85,.1,9.9,5,-11,6],
          [.67,0,3,.2,8.75,3.85,-1,1],[1,0,3,.2,8.75,3.85,-1,1]
        ], t, aspect);
    }
  }

  function connectionFor(token, query, source) {
    if (!Number.isInteger(query) || query >= token.words.length ||
        !Number.isInteger(source) || source < 0 || source >= query) return null;
    // Keep the query's own weight in the denominator. The ribbon's aW is relative to the peak.
    return { kind: 'attention', preset: token.key, query, source, weight: studio.attnWeights(query, token.id)[source] };
  }

  // The shader extrudes these centerlines in screen space. Measure the nearest
  // segment per source in CSS pixels, so a bend cannot tie with its own neighbour.
  function pickSource(arcs, project, nx, ny, width, height) {
    if (Math.abs(nx) > 1 || Math.abs(ny) > 1) return -1;
    let closest = Infinity, second = Infinity, source = -1;
    for (const { pts, d1 } of arcs) {
      let distance = Infinity, ax, ay, az;
      for (const point of pts) {
        const { x, y, z } = project(point);
        if (Math.abs(az) <= 1 && Math.abs(z) <= 1) {
          const dx = (x - ax) * width / 2, dy = (y - ay) * height / 2;
          const px = (nx - ax) * width / 2, py = (ny - ay) * height / 2;
          const length2 = dx * dx + dy * dy;
          const t = length2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / length2)) : 0;
          if (Math.abs(mix(ax, x, t)) <= 1 && Math.abs(mix(ay, y, t)) <= 1) {
            distance = Math.min(distance, Math.hypot(px - dx * t, py - dy * t));
          }
        }
        ax = x; ay = y; az = z;
      }
      if (distance < closest) {
        second = closest;
        closest = distance;
        source = d1;
      } else second = Math.min(second, distance);
    }
    // Avoid guessing at crossings and near the common query endpoint.
    return closest <= 9 && second - closest >= 3 ? source : -1;
  }

  // aD carries query/source on foreground arcs, query/layer on history, or the route index.
  const vertexShader = `
    attribute vec3 aPrev, aNext;
    attribute float aSide, aU, aW, aKind;
    attribute vec2 aD;
    uniform vec2 resolution;
    uniform float width, split, selected, strandX, beadY;
    varying vec4 path;
    varying vec2 meta;
    void main() {
      float dy = (aKind == 1. || aKind == 5.) ? sign(aD.y - selected) * split * .78 : 0.;
      if (aKind == 4.) dy = beadY;
      mat4 m = projectionMatrix * modelViewMatrix;
      vec4 offset = vec4(aKind == 2. ? strandX : 0., dy, 0., 0.);
      vec4 p = m * (vec4(position, 1.) + offset);
      vec4 a = m * (vec4(aPrev, 1.) + offset);
      vec4 b = m * (vec4(aNext, 1.) + offset);
      vec2 d = (b.xy / max(b.w, .001) - a.xy / max(a.w, .001)) * resolution;
      vec2 n = vec2(-d.y, d.x) / max(length(d), .0001);
      float k = aKind == 1. ? mix(.55, 1.65, aW) : aKind == 3. ? 1.55 : .85;
      if (aKind == 4.) k = 1.5 + 4.5 * aW;
      if (aKind == 5.) k = 1.7;
      p.xy += n * aSide * width * k * p.w / resolution;
      gl_Position = p;
      path = vec4(aSide, aU, aW, aKind);
      meta = aD;
    }`;
  const fragmentShader = `
    uniform vec3 wire, hot, thread;
    uniform float gain, phase, wave, tracked, focus, expert, density, stack, sourceIndex, arrival, routeTravel;
    varying vec4 path;
    varying vec2 meta;
    void main() {
      float edge = 1. - smoothstep(.25, 1., abs(path.x));
      float u = path.y;
      vec3 color = thread;
      float alpha = .55;
      if (path.w < .5 && abs(meta.x - tracked) < .5) discard;
      if (path.w > .5 && path.w < 1.5) {
        bool primary = abs(meta.x - tracked) < .5;
        if (focus >= 0. && !primary) discard;
        float d = (meta.y - wave) / 2.;
        color = wire;
        // Keep the repeated layer traces behind the query's active arcs.
        alpha = (.1 + path.z) * (primary ? .34 : .14) * (.55 + exp(-d*d)) * density;
        alpha *= .8 + .4 * sin(6.283 * (u + phase * 5.));
      } else if (path.w > 1.5 && path.w < 2.5) {
        color = hot;
        alpha = density > .5 ? .28 : .62;
      } else if (path.w > 4.5) {
        if (stack < .5) discard;
        color = hot;
        float d = (meta.y - wave) / 1.35;
        alpha = .93 * exp(-d*d);
      } else if (path.w > 3.5) {
        if (abs(meta.x - tracked) > .5 || density < .5) discard;
        color = mix(hot, wire, smoothstep(.12, .95, u));
        if (sourceIndex < 0.) {
          float pulse = smoothstep(.6, 1., cos(6.283 * (u + phase * 7.)));
          alpha = .92 + .08 * pulse;
          color *= 1. + .65 * pulse;
        } else if (abs(meta.y - sourceIndex) < .5) {
          // Context arrives from the source (u = 1) at the query (u = 0).
          float pulse = 1. - smoothstep(.02, .15, abs(1. - u - arrival));
          alpha = 1.;
          color = mix(color, thread, .65 * pulse);
        } else alpha = .14;
      } else if (path.w > 2.5) {
        if (expert >= 0. && abs(meta.x - expert) > .5) discard;
        color = hot;
        alpha = expert >= 0. ? 1. : .74;
        if (routeTravel >= 0.) {
          if (abs(meta.x - max(expert, 0.)) < .5) {
            float pulse = 1. - smoothstep(.025, .16, abs(u - routeTravel));
            color = mix(hot, thread, .72 * pulse);
            alpha = .82 + .18 * pulse;
          } else {
            color = wire;
            alpha = .38;
          }
        }
      }
      gl_FragColor = vec4(color * gain, clamp(alpha * edge, 0., 1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // r160 consumes a CanvasTexture in both branches. Paint a legible first frame
  // synchronously, then upload the drawable DOM child only when its paint arrives.
  function replyTexture(T, invalidate) {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 360;
    canvas.className = 'reply-source';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('content', 'drawable');
    const ctx = canvas.getContext('2d');
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const card = document.createElement('div');
    card.setAttribute('drawable', '');
    const title = document.createElement('div');
    const line = document.createElement('div');
    title.textContent = 'REPLY';
    card.append(title, line);
    let native = canvas.content === 'drawable' && typeof canvas.requestPaint === 'function' &&
      typeof ctx.drawElementImage === 'function';
    let last = '', mode = 'canvas2d';
    function paint() {
      if (!native || !last || !canvas.isConnected) return;
      try {
        ctx.drawElementImage(card, 0, 0, canvas.width, canvas.height);
        mode = 'html';
        texture.needsUpdate = true;
        invalidate();
      } catch { native = false; deactivate(); }
    }
    function deactivate() {
      canvas.removeEventListener('paint', paint);
      canvas.remove();
      last = '';
    }
    function write(text, p, word) {
      const key = p.theme + text;
      if (last === key) return;
      last = key;
      mode = 'canvas2d';
      ctx.fillStyle = p.paper;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = p.wire;
      ctx.font = 'bold 34px monospace';
      ctx.fillText(title.textContent, 56, 96);
      ctx.fillStyle = p.ink;
      ctx.font = 'bold 52px sans-serif';
      const i = text.indexOf(word);
      if (i < 0) ctx.fillText(text, 56, 218, 844);
      else {
        const left = text.slice(0, i), right = text.slice(i + word.length);
        const x = 56 + ctx.measureText(left).width, w = ctx.measureText(word).width;
        ctx.fillText(left, 56, 218);
        ctx.fillStyle = p.hot;
        ctx.fillRect(x, 164, w + 14, 68);
        ctx.fillStyle = p.paper;
        ctx.fillText(word, x + 7, 218);
        ctx.fillStyle = p.ink;
        ctx.fillText(right, x + w + 14, 218);
      }
      ctx.fillStyle = p.hot;
      ctx.fillRect(56, 284, 120, 8);
      texture.needsUpdate = true;
      if (!native) return;
      if (!canvas.isConnected) {
        canvas.append(card);
        document.body.append(canvas);
        canvas.addEventListener('paint', paint);
      }
      if (i < 0) line.textContent = text;
      else {
        const mark = document.createElement('mark');
        mark.textContent = word;
        line.replaceChildren(text.slice(0, i), mark, text.slice(i + word.length));
      }
      try { canvas.requestPaint(); } catch { native = false; deactivate(); }
    }
    return { texture, write, deactivate, get mode() { return mode; } };
  }

  // Rasterise the word once. The camera-facing plate follows the actual signal
  // in world space. A fading sample of the glyphs breaks into columns behind it.
  function wordMarker(T, scene, source = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    // Store an isolated glyph mask below the plate in the same texture.
    const rowHeight = 156;
    canvas.height = rowHeight * 2;
    const ctx = canvas.getContext('2d');
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const uniforms = {
      label: { value: map }, size: { value: new T.Vector2() },
      offset: { value: new T.Vector2() }, opacity: { value: 1 }, motion: { value: 0 }, phase: { value: 0 },
      hot: { value: new T.Color() }
    };
    const mat = new T.ShaderMaterial({
      uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `
        uniform vec2 size, offset;
        varying vec2 vUv;
        void main() {
          vec4 p = projectionMatrix * modelViewMatrix * vec4(0., 0., 0., 1.);
          p.xy += (offset + size * position.xy) * p.w;
          gl_Position = p;
          vUv = uv;
        }`,
      fragmentShader: `
        uniform sampler2D label;
        uniform float motion, phase, opacity;
        uniform vec3 hot;
        varying vec2 vUv;
        void main() {
          vec2 st = vec2(vUv.x, vUv.y * 3. - 2.);
          vec4 c;
          if (st.y < 0.) {
            float col = floor(st.x * 32.);
            float lag = fract(sin(col * 63.13) * 917.21);
            float t = fract(st.y - phase * 5. + lag * (.07 - st.y * .4));
            vec2 cell = (floor(vec2(col, t * 15.)) + .5) / vec2(32., 15.);
            float pixel = texture2D(label, vec2(cell.x, cell.y * .5)).a;
            c = vec4(hot, pixel * motion * (.64 + .36 * lag) * smoothstep(-2., 0., st.y));
          } else {
            c = texture2D(label, vec2(st.x, .5 + st.y * .5));
            float band = max(0., 1. - 6. * abs(st.x - fract(phase * 3.)));
            c.rgb += vec3(.28 * band * motion);
          }
          gl_FragColor = vec4(c.rgb, c.a * opacity);
          #include <colorspace_fragment>
        }`
    });
    const tag = new T.Mesh(new T.PlaneGeometry(), mat);
    tag.frustumCulled = false;
    tag.renderOrder = 10;
    scene.add(tag);
    let last, labelFraction;
    const projected = new T.Vector3(), adjacent = new T.Vector3();
    function place(anchor, text, p, camera, width, height, phase, moving, shot) {
      tag.visible = !!anchor;
      if (!anchor) return;
      if (last !== p.theme + text) {
        last = p.theme + text;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.font = 'bold 94px monospace';
        const w = Math.min(376, ctx.measureText(text).width + 78);
        labelFraction = (w + 10) / canvas.width;
        ctx.beginPath();
        ctx.roundRect(192 - w / 2, 6, w, 144, 32);
        ctx.fillStyle = p.paper;
        ctx.fill();
        ctx.strokeStyle = source ? p.wire : p.hot;
        ctx.lineWidth = source ? 5 : 9;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.ink;
        ctx.fillText(text, 192, 82, 312);
        ctx.fillText(text, 192, rowHeight + 82, 312);
        map.needsUpdate = true;
        uniforms.hot.value.set(p.hot);
      }
      tag.position.copy(anchor);
      projected.copy(anchor).project(camera);
      // Once the camera has left the token to inspect the wall, its name
      // must not look like a label on an unrelated expert.
      if (Math.max(Math.abs(projected.x), Math.abs(projected.y), Math.abs(projected.z)) > 1) {
        tag.visible = false;
        return;
      }
      const scale = height / (.536 * camera.position.distanceTo(anchor));
      const ratio = canvas.width / rowHeight;
      if (source) {
        // Allow the longer keys (Eiffel, Tower) to shrink slightly before
        // fading them out. Check both neighbours on a perspective turn.
        adjacent.copy(anchor).x += 1.12;
        const right = Math.abs(adjacent.project(camera).x - projected.x);
        adjacent.copy(anchor).x -= 1.12;
        const left = Math.abs(adjacent.project(camera).x - projected.x);
        const pitch = Math.min(left, right) * width / 2;
        const h = Math.min(26, Math.max(0, pitch - 3) / (ratio * labelFraction));
        const w = h * ratio;
        const room = (1 - Math.abs(projected.x)) * width - w * labelFraction;
        const pad = 5 + .11 * scale;
        const below = (1 + projected.y) * height / 2 - h - pad;
        const alpha = ramp(14, 17, h) * ramp(0, 18, room) * ramp(0, 14, below);
        tag.visible = alpha > .005;
        uniforms.opacity.value = alpha;
        uniforms.offset.value.set(0, -(3 * h + 2 * pad) / height);
        uniforms.size.value.set(2 * w / width, 6 * h / height);
        return;
      }
      const h = Math.max(25, Math.min(33, height * .1));
      const w = h * ratio;
      const clearance = 7 + .23 * scale;
      // Keep the name clear of the bead as it grows. Give the incoming
      // attention arcs the left side, and the outgoing routes the right.
      const side = shot === 'route' || shot === 'predict' || (shot === 'stack' && anchor.x > 0) ? -1 : 1;
      const label = w * labelFraction, gap = label + 2 * clearance;
      // Slide below the bead when its preferred side runs out of space.
      // Flipping sides at a hard threshold causes a visible jump mid-orbit.
      const room = (1 - side * projected.x) * width - label - 6;
      const turn = ramp(gap * 1.35, 0, room);
      const dx = side * Math.min(Math.max(room, 0), gap * (1 - turn)) / width;
      const drop = (h + 2 * clearance) * Math.sin(turn * Math.PI / 2) / height;
      const y = Math.max(-1 + (h + 6) / height, Math.min(1 - (h + 6) / height, projected.y - drop));
      uniforms.offset.value.set(dx, y - projected.y - h * 2 / height);
      uniforms.size.value.set(2 * w / width, 6 * h / height);
      uniforms.phase.value = phase;
      uniforms.motion.value = +moving;
    }
    // Only the upper third of the billboard is text. Leave the animated
    // trail out of the hit area so it cannot intercept a neighbouring word.
    function hit(nx, ny) {
      if (!tag.visible || uniforms.opacity.value < .5) return false;
      const size = uniforms.size.value, offset = uniforms.offset.value;
      return Math.abs(nx - projected.x - offset.x) <= size.x * labelFraction / 2 &&
        Math.abs(ny - projected.y - offset.y - size.y / 3) <= size.y / 6;
    }
    return { place, hit, dispose() { mat.dispose(); map.dispose(); } };
  }

  function create(T, theme, renderer, invalidate) {
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 1, .1, 180);
    const { roundedBox, ribbonGeometry, softbox } = studio.geometryKit(T);
    const V = (x, y, z) => new T.Vector3(x, y, z);
    const matrix = new T.Matrix4();
    const marker = wordMarker(T, scene), sources = [], endpoint = V();
    const key = new T.DirectionalLight(), rim = new T.DirectionalLight(), fill = new T.HemisphereLight();
    key.position.set(-6, 12, 9);
    rim.position.set(7, 6, -10);
    scene.add(key, rim, fill);
    const materials = new Map();
    const objects = [];
    let env, palette, display, lastLayout, currentToken;
    const U = {};
    for (const name of ['width', 'gain', 'phase', 'wave', 'tracked', 'focus', 'sourceIndex', 'arrival', 'expert', 'routeTravel', 'density', 'split', 'selected', 'strandX', 'beadY', 'stack']) {
      U[name] = { value: 0 };
    }
    for (const name of ['wire', 'hot', 'thread']) U[name] = { value: new T.Color() };
    U.resolution = { value: new T.Vector2() };
    function finish(p) {
      const lit = p.theme === 'studio';
      const basic = (color, options) => new T.MeshBasicMaterial({ color, ...options });
      const surface = (color, options) => lit
        ? new T.MeshPhysicalMaterial({ color, roughness: .32, metalness: .28, clearcoat: .7, ...options })
        : basic(color);
      const glass = { transparent: true, opacity: p.glass, depthWrite: false };
      return {
        tile: surface(p.deck, { roughness: .14, metalness: .52 }),
        casing: surface(p.case),
        cell: surface(p.deck, { metalness: .4 }),
        edge: new T.LineBasicMaterial({ color: p.thread, transparent: true, opacity: lit ? .38 : .92 }),
        rim: new T.LineBasicMaterial({ color: lit ? p.rim : p.thread, transparent: true, opacity: lit ? .23 : .32, depthWrite: false }),
        glass: lit ? surface(p.deck, { ...glass, metalness: 0, roughness: .22 }) : basic(p.deck, glass),
        layer: basic(p.wire, { transparent: true, opacity: .56, depthWrite: false }),
        hot: surface(p.hot, { emissive: p.hot, emissiveIntensity: .68, roughness: .12 }),
        key: basic(p.wire),
        core: basic(new T.Color(p.hot).multiplyScalar(lit ? 2.6 : 1)),
        // Fade the drafting grid before the line spacing drops below one
        // pixel. A dense set of line segments flickers on shallow turns.
        floor: lit ? new T.MeshStandardMaterial({ color: p.floor, roughness: .85, envMapIntensity: .25 })
          : new T.ShaderMaterial({
            uniforms: { paper: { value: new T.Color(p.floor) }, ink: { value: new T.Color(p.lines) } },
            vertexShader: `
              varying vec2 plane;
              void main() {
                plane = position.xy;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
              }`,
            fragmentShader: `
              varying vec2 plane;
              uniform vec3 paper, ink;
              void main() {
                vec2 pitch = max(fwidth(plane), vec2(.0001));
                vec2 dist = abs(fract(plane + .5) - .5) / pitch;
                vec2 lines = (1. - smoothstep(vec2(0.), vec2(1.), dist))
                           * (1. - smoothstep(vec2(.045), vec2(.22), pitch));
                gl_FragColor = vec4(mix(paper, ink, max(lines.x, lines.y) * .65), 1.);
                #include <colorspace_fragment>
              }`
          }),
        halo: new T.ShaderMaterial({
          uniforms: { hot: U.hot, intensity: { value: 1 } }, transparent: true, depthWrite: false,
          blending: T.AdditiveBlending,
          vertexShader: `
            varying vec2 delta;
            void main() {
              delta = uv * 2. - 1.;
              vec4 center = modelViewMatrix * vec4(0.,0.,0.,1.);
              center.xy += position.xy;
              gl_Position = projectionMatrix * center;
            }`,
          fragmentShader: `
            varying vec2 delta;
            uniform vec3 hot;
            uniform float intensity;
            void main() {
              float r = length(delta);
              float glow = .52 * exp(-r * r * 12.) + .15 * exp(-r * r * 4.);
              gl_FragColor = vec4(hot, glow * intensity);
              #include <colorspace_fragment>
            }`
        }),
        trace: new T.ShaderMaterial({
          vertexShader, fragmentShader, uniforms: U, transparent: true, depthWrite: false,
          side: T.DoubleSide, blending: lit ? T.AdditiveBlending : T.NormalBlending
        })
      };
    }
    function style(p) {
      if (palette === p) return;
      palette = p;
      if (!materials.has(p.theme)) materials.set(p.theme, finish(p));
      for (const o of objects) o.material = materials.get(p.theme)[o.userData.role];
      const lit = p.theme === 'studio';
      key.visible = rim.visible = fill.visible = lit;
      key.color.set(p.key); key.intensity = p.light;
      rim.color.set(p.rim); rim.intensity = p.edge;
      fill.color.set(p.thread); fill.groundColor.set(p.floor); fill.intensity = 1;
      if (lit && !env) env = softbox(renderer, p);
      scene.environment = lit ? env.texture : null;
      scene.background = new T.Color(p.paper);
      scene.fog = new T.Fog(p.paper, 19, 36);
      for (const k of ['wire', 'hot', 'thread']) U[k].value.set(p[k]);
      U.gain.value = p.gain;
    }

    const tower = new T.Group(), wall = new T.Group(), output = new T.Group(), screen = new T.Group();
    scene.add(tower, wall, output, screen);
    // Keep materials and geometry independent. A finish change rebinds the same instances.
    const placeholder = new T.MeshBasicMaterial();
    function add(parent, obj, role) {
      obj.userData.role = role;
      objects.push(obj);
      parent.add(obj);
      return obj;
    }
    function mesh(parent, geometry, role, count) {
      return add(parent, count ? new T.InstancedMesh(geometry, placeholder, count) : new T.Mesh(geometry, placeholder), role);
    }
    function lines(parent, points, role) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      return add(parent, new T.LineSegments(geo, placeholder), role);
    }
    function edge(parent, shape) {
      const outline = add(parent, new T.LineSegments(new T.EdgesGeometry(shape.geometry, 35), placeholder), 'edge');
      outline.position.copy(shape.position);
      return outline;
    }
    const ground = mesh(scene, new T.PlaneGeometry(90, 90), 'floor');
    ground.rotation.x = -Math.PI / 2;
    const plateGeo = new T.BoxGeometry(6.9, .035, 1.7);
    const plates = mesh(tower, plateGeo, 'glass', L);
    const highlight = mesh(tower, plateGeo, 'layer');
    const rims = lines(tower, new Float32Array(L * 24), 'rim');
    const bead = mesh(tower, new T.SphereGeometry(.21, 32, 20), 'hot');
    const halo = mesh(tower, new T.PlaneGeometry(2.3, 2.3), 'halo');
    halo.renderOrder = 5;
    const spark = mesh(tower, new T.SphereGeometry(.11, 16, 12), 'core');
    let keys;
    let branches;
    const courier = mesh(scene, spark.geometry, 'core');
    const glow = new T.PointLight();
    tower.add(glow);
    const tileGeo = roundedBox(.94, .36, .62, .07);
    const tiles = [];
    const x = i => (i - (tiles.length - 1) / 2) * 1.12;
    const ribbons = mesh(tower, new T.BufferGeometry(), 'trace');
    const foreground = [];
    ribbons.renderOrder = 3;
    const routes = mesh(scene, new T.BufferGeometry(), 'trace');
    routes.renderOrder = 4;

    // The expert wall and all its connections share the exact seeded pick shown in the inspector.
    const cols = Math.ceil(Math.sqrt(E * 1.5)), rows = Math.ceil(E / cols), pitch = 4.8 / cols;
    wall.position.set(6.3, 4.48, -.88);
    wall.rotation.y = -.55;
    wall.updateMatrixWorld();
    const wallEdge = wall.localToWorld(V(cols * pitch / 2, 0, 0));
    const cellGeo = new T.BoxGeometry(pitch * .77, pitch * .77, .09);
    const cells = mesh(wall, cellGeo, 'cell', E);
    const lit = mesh(wall, cellGeo, 'core', A);
    const cell = k => V((k % cols - (cols - 1) / 2) * pitch, (Math.floor(k / cols) - (rows - 1) / 2) * pitch, .08);
    for (let k = 0; k < E; k++) {
      const pt = cell(k);
      cells.setMatrixAt(k, matrix.makeTranslation(pt.x, pt.y, 0));
    }
    const bars = [], barGeo = roundedBox(.34, 1, .34, .05);
    for (let k = 0; k < 10; k++) {
      const bar = mesh(output, barGeo, k ? 'tile' : 'core');
      bar.position.x = (k - 4.5) * .52;
      bars.push(bar);
    }
    function trace(obj, paths) {
      obj.geometry.dispose();
      obj.geometry = ribbonGeometry(paths);
    }
    function buildPaths(token) {
      // Same six positions for both presets. The focus controls visibility, never token identity.
      if (!tiles.length) {
        keys = mesh(tower, spark.geometry, 'key', token.words.length);
        for (let i = 0; i < token.words.length; i++) {
          const tile = mesh(tower, tileGeo, 'tile');
          tiles.push({ tile, outline: edge(tower, tile) });
        }
        tiles.forEach((_, i) => keys.setMatrixAt(i, matrix.makeTranslation(x(i), 0, 0)));
        keys.computeBoundingSphere();
      }
      const paths = [];
      tiles.forEach(({ tile, outline }, i) => {
        tile.position.set(x(i), .24, 0);
        outline.position.copy(tile.position);
        paths.push({ pts: [V(x(i), .42, 0), V(x(i), 8.45, 0)], kind: 0, d0: i });
        // The active query rides with the bead. Keep the faint layer history
        // behind it, with the same causal mask, in a single ribbon draw.
        const attention = studio.attnWeights(i, token.id);
        const peak = Math.max(...attention);
        foreground[i] = [];
        for (let j = 0; j < i; j++) {
          const mid = V((x(i) + x(j)) / 2, 1.14 + .48 * (i - j), .6 + .16 * (i - j));
          const arc = new T.QuadraticBezierCurve3(V(x(i), 0, 0), mid, V(x(j), 0, 0));
          const path = { pts: arc.getPoints(32), kind: 4, d0: i, d1: j, w: attention[j] / peak };
          foreground[i].push(path);
          paths.push(path);
        }
        for (let l = 0; l < L; l++) {
          const y = layerY(l, 0, false);
          const weights = studio.attnWeights(i, token.id + l);
          for (const j of studio.causalLinks(i)) {
            if (j === i) continue; // the vertical thread carries the position itself
            const mid = V((x(i) + x(j)) / 2, y + .09 + .035 * (i - j), .22 + .3 * (i - j));
            const curve = new T.QuadraticBezierCurve3(V(x(i), y, 0), mid, V(x(j), y, 0));
            paths.push({ pts: curve.getPoints(14), kind: 1, d0: i, d1: l, w: weights[j] });
          }
        }
      });
      // Illuminate each real plate in turn as the token passes through it.
      for (let l = 0; l < L; l++) {
        const y = layerY(l, 0, false);
        const pts = [V(-3.45, y, -.95), V(3.45, y, -.95), V(3.45, y, .75), V(-3.45, y, .75)];
        for (let i = 0; i < 4; i++) paths.push({ pts: [pts[i], pts[(i + 1) % 4]], kind: 5, d1: l });
      }
      for (let s = 0; s < streams; s++) {
        const pts = Array.from({ length: 128 }, (_, k) => {
          const y = .42 + k / 127 * 8.03, a = y * 2.4 + s / streams * Math.PI * 2;
          return V(.155 * Math.cos(a), y, .155 * Math.sin(a));
        });
        paths.push({ pts, kind: 2 });
      }
      trace(ribbons, paths);
    }
    function route(token, expert, changed) {
      if (changed) {
        const from = V(x(token.focusIndex), wall.position.y, 0);
        const paths = [];
        branches = experts(token).map((id, slot) => {
          const pos = cell(id);
          const { curve, pts } = expertRoute(T, from, wall.localToWorld(pos.clone()));
          paths.push({ pts, d0: slot, kind: 3 });
          return { id, pos, curve };
        });
        trace(routes, paths);
      }
      branches.forEach(({ pos }, i) => {
        const size = expert === i ? 2.25 : expert === -1 ? 1.24 : .65;
        lit.setMatrixAt(i, matrix.makeScale(size, size, 1).setPosition(pos));
      });
      lit.instanceMatrix.needsUpdate = true;
      lit.computeBoundingSphere();
    }
    function layout(selected, split) {
      const a = rims.geometry.attributes.position;
      for (let i = 0; i < L; i++) {
        const y = layerY(i, selected, split);
        plates.setMatrixAt(i, matrix.makeTranslation(0, y, -.1));
        const r = 3.45, b = -.95, f = .75;
        a.array.set([-r,y,b, r,y,b, r,y,b, r,y,f, r,y,f, -r,y,f, -r,y,f, -r,y,b], i * 24);
      }
      a.needsUpdate = true;
      rims.geometry.computeBoundingSphere();
      plates.instanceMatrix.needsUpdate = true;
      plates.computeBoundingSphere();
      highlight.position.set(0, layerY(selected, selected, split), -.1);
      highlight.visible = split;
      U.selected.value = selected;
      U.split.value = +split;
    }

    function monitorPart(geometry, y, z) {
      const part = mesh(screen, geometry, 'casing');
      part.position.set(0, y, z);
      edge(screen, part);
    }
    monitorPart(roundedBox(8.6, 3.7, .36, .2), 2.98, 0);
    monitorPart(new T.BoxGeometry(.54, 1.1, .38), .66, -.13);
    monitorPart(roundedBox(3.8, .14, 1.45, .06), .1, 0);
    const led = mesh(screen, new T.SphereGeometry(.047, 12, 10), 'core');
    led.position.set(3.72, 1.32, .2);
    const deskLight = new T.PointLight();
    deskLight.position.set(-1.5, 1.8, 1.75);
    deskLight.distance = 7;
    screen.add(deskLight);
    let panel;
    function showReply(text) {
      if (!display) {
        display = replyTexture(T, invalidate);
        panel = new T.Mesh(new T.PlaneGeometry(8, 3), new T.MeshBasicMaterial({ map: display.texture, toneMapped: false }));
        panel.position.set(0, 3, .21);
        screen.add(panel);
      }
      deskLight.color.set(palette.hot);
      deskLight.intensity = palette.theme === 'studio' ? 9 : 0;
      display.write(text, palette, currentToken.word);
    }

    function frameCamera(state, aspect, t, still, now) {
      const m = state.model, d = state.director;
      // The first numeric ID is just an example until the reader chooses a cell.
      const path = branches[Math.max(m.expert, 0)].curve;
      const destination = m.shot === 'predict' ? bars[0].position
        : m.shot === 'route' && m.expert >= 0 ? path.v2
        : wall.position;
      // In a narrated ride a pick reroutes the signal. Keep it in view until
      // arrival, then hold the chosen expert. Explicit depth controls still win.
      const free = m.depth === 1 && !still && !m.split && m.focus < 0 && (m.shot === 'route' || m.expert < 0);
      const cinematic = state.narrated && free;
      courier.visible = m.shot === 'route' && !still && state.narrated;
      U.routeTravel.value = courier.visible ? moveSignal(path, t, courier.position) : -1;
      let goal;
      if (cinematic) {
        goal = lessonShot(d, m, aspect, t, bead.position,
          m.shot === 'route' ? path.v2 : destination, courier.position, wallEdge);
        goal.az += m.yaw * Math.PI / 180;
        if (m.shot === 'stream') goal.az = Math.max(-1.1, Math.min(1.1, goal.az));
      } else goal = planShot(m, aspect, t, bead.position, destination, still);
      const framing = d.direct(state, camera, aspect, goal, now);
      scene.fog.near = framing.pose.distance + 3;
      scene.fog.far = framing.pose.distance + 15;
      return framing;
    }

    // Direct hits on the tiles, expert cells and glass plates share the same
    // actions as the keyboard-accessible controls.
    function pick(shot, nx, ny, width, height) {
      const ray = new T.Raycaster();
      ray.setFromCamera({ x: nx, y: ny }, camera);
      if (shot === 'attend') {
        if (marker.hit(nx, ny) || ray.intersectObject(bead, false).length) return U.tracked.value;
        const label = sources.findIndex(source => source.hit(nx, ny));
        if (label >= 0) return label;
        const point = ray.intersectObject(keys, false)[0];
        if (point) return point.instanceId;
        const hit = ray.intersectObjects(tiles.map(t => t.tile), false)[0];
        if (hit) return tiles.findIndex(t => t.tile === hit.object);
        const query = U.tracked.value;
        const project = point => endpoint.set(point.x, point.y + U.beadY.value, point.z).project(camera);
        const source = pickSource(foreground[query], project, nx, ny, width, height);
        return connectionFor(currentToken, query, source) ?? -1;
      }
      if (shot === 'route') return ray.intersectObject(lit, false)[0]?.instanceId ?? -1;
      if (shot === 'stack') return ray.intersectObject(plates, false)[0]?.instanceId ?? -1;
      return -1;
    }

    let lastExpert, scores;
    function update(state, aspect, width) {
      const { token, model: m, localT } = state;
      const { shot, split, focus, expert, layer } = m;
      const tracked = shot === 'attend' && focus >= 0 ? focus : token.focusIndex;
      const changed = currentToken !== token;
      if (changed) {
        buildPaths(token);
        scores = studio.vocabScores(bars.length, token.id);
      }
      if (changed || lastExpert !== expert) { route(token, expert, changed); lastExpert = expert; }
      currentToken = token;
      style(state.palette);
      tower.visible = shot !== 'stream';
      screen.visible = shot === 'stream';
      output.visible = shot === 'predict';
      wall.visible = shot === 'route';
      routes.visible = shot === 'route';
      const placement = layer + '/' + split;
      if (placement !== lastLayout) { layout(layer - 1, split); lastLayout = placement; }
      const still = state.reducedMotion || m.reduced;
      // Entry has a single finite response to a selection. Lessons use only the clip clock.
      const now = performance.now();
      const elapsed = m.started == null || still ? 1 : Math.min(1, (now - m.started) / 1500);
      let p = still ? (shot === 'stream' ? 1 : .48) : localT;
      if (elapsed < 1) p *= elapsed * (2 - elapsed);
      const action = state.narrated && !still ? state.director.phase(m, p) : p;
      const y = shot === 'route' ? wall.position.y : shot === 'predict' ? 8.24
        : split ? highlight.position.y : .95 + action * 7.2;
      bead.position.set(x(tracked), y, .04);
      keys.count = shot === 'attend' ? tracked : 0;
      keys.visible = keys.count > 0;
      keys.position.y = y;
      // Leave the routed signal in focus once the camera reaches the expert.
      const radius = shot === 'route' && state.narrated && !still ? 1 - ramp(.49, .64, action) : 1;
      bead.scale.setScalar(radius);
      halo.visible = state.look === 'studio' && radius > 0;
      halo.position.copy(bead.position);
      halo.material.uniforms.intensity.value = radius;
      spark.scale.setScalar(radius);
      spark.position.copy(bead.position).z += .15;
      glow.position.copy(bead.position).z += .35;
      glow.color.set(palette.hot);
      glow.intensity = state.look === 'studio' ? 3 * radius : 0;
      glow.distance = 2.1;
      const mats = materials.get(state.look);
      tiles.forEach(({ tile }, i) => { tile.material = i === tracked ? mats.hot : mats.tile; });
      U.wave.value = (y - .95) / 7.2 * (L - 1);
      U.tracked.value = tracked;
      U.strandX.value = x(tracked);
      U.beadY.value = y;
      U.stack.value = +(shot === 'stack');
      U.focus.value = shot === 'attend' ? focus : -1;
      const connection = shot === 'attend' && m.connection?.query === tracked && m.connection.preset === token.key
        ? m.connection : null;
      U.sourceIndex.value = connection?.source ?? -1;
      // A landing-page selection gets one pass on the existing scheduler. In a
      // lesson the pulse follows the clip clock, including pauses and seeks.
      const travel = !connection || still ? -1 : state.narrated
        ? (localT * m.duration / 1.5) % 1 : (now - m.pulseStarted) / 1500;
      U.arrival.value = travel * 1.3 - .15;
      U.phase.value = p;
      U.expert.value = expert;
      U.density.value = shot === 'attend' ? 1 : .32;
      U.width.value = palette.width * renderer.getPixelRatio();
      renderer.getDrawingBufferSize(U.resolution.value);
      if (output.visible) {
        bars.forEach((bar, i) => {
          const h = scores[i] * (1.35 + p * .82) + .07;
          bar.position.y = 8.75 + h / 2;
          bar.scale.y = h;
        });
      }
      const text = screen.visible ? reply(token, action) : null;
      if (screen.visible) { showReply(text); m.onReply(text); }
      else if (display) display.deactivate();
      const framing = frameCamera(state, aspect, action, still, now);
      const moving = elapsed < 1 || framing.moving;
      const word = shot === 'predict' ? '“' + token.nextWord.trim() + '”' : token.words[tracked];
      const count = keys.count;
      for (let i = 0; i < Math.max(sources.length, count); i++) {
        sources[i] ??= wordMarker(T, scene, true);
        sources[i].place(i < count ? endpoint.set(x(i), y, 0) : null,
          token.words[i], palette, camera, width, width / aspect);
      }
      const anchor = output.visible ? bars[0].position : screen.visible ? null
        : courier.visible && action > .34 ? courier.position : bead.position;
      marker.place(anchor, word, palette, camera, width, width / aspect, p,
        moving || (state.narrated && !still && state.model.playing), shot);
      return {
        moving: moving || (!state.narrated && travel >= 0 && travel < 1), token: tower.visible ? bead.position : null,
        frame: {
          beat: shot, look: state.look, localT, phase: p, word: token.word, traced: token.words[tracked],
          links: shot === 'attend' ? studio.causalLinks(tracked) : undefined,
          connection, arrival: travel >= 0 && travel < 1 ? U.arrival.value : null,
          expert: expert >= 0 ? branches[expert].id + 1 : null,
          signal: courier.visible ? {
            expert: branches[Math.max(expert, 0)].id + 1,
            progress: U.routeTravel.value, position: courier.position.toArray()
          } : null,
          depth: m.depth, yaw: m.yaw, layer, split, reply: text, camera: framing.pose, clip: m.id,
          texture: screen.visible ? display.mode : null
        }
      };
    }

    function deactivate() {
      display?.deactivate();
    }
    function contextRestored() {
      env?.dispose();
      env = palette = null;
      if (display) display.texture.needsUpdate = true;
    }
    function dispose() {
      deactivate();
      env?.dispose();
      const geometries = new Set();
      scene.traverse(o => { if (o.geometry) geometries.add(o.geometry); if (o.isInstancedMesh) o.dispose(); });
      for (const g of geometries) g.dispose();
      for (const set of materials.values()) for (const mat of Object.values(set)) mat.dispose();
      marker.dispose();
      for (const source of sources) source.dispose();
      placeholder.dispose();
      panel?.material.dispose();
      display?.texture.dispose();
    }
    return { scene, camera, update, pick, deactivate, contextRestored, dispose, exposure: 1.08 };
  }

  const api = Object.freeze({ create, layerY, experts, reply, planShot, lessonShot, pickSource, connectionFor });
  if (root) root.ReaderRestaged = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? null : window);
