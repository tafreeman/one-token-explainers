/* One reversible material finish for the existing lesson assemblies. Geometry,
   narration and camera choreography remain owned by their original scenes. */
(function (root) {
  'use strict';

  function create(T, theme, renderer, softbox) {
    const scenes = new Map(), environments = new Map();
    const source = theme.colors;
    const color = value => new T.Color(value);
    const neutral = p => color(p.case).lerp(color(p.deck), .42);

    function tint(hex, p, line = false) {
      const original = color(hex);
      if (hex === source.token || hex === source.mark || hex === 0xb8320d) return color(p.hot);
      if (hex === source.attention || hex === 0x1e4ec8) return color(p.wire);
      if (hex === source.cache) return color(p.cache || p.wire);
      if (hex === source.tool) return color(p.tool || p.wire);
      if (hex === source.fault) return color(p.fault || p.hot);
      if (line) return color(hex === source.grid || hex === 0x475569 ? p.deck : p.thread);
      if (hex === source.plate || hex === source.hardwarePale || hex === 0xefece6) return color(p.deck);
      if (hex === source.hardwareDeck || hex === source.hardwarePlinth) return neutral(p);
      if ([source.ink, source.silhouette, source.hardwareGraphite, source.hardwareSlate, source.hardwareFrame,
        0x282c34, 0x8c877e].includes(hex)) return color(p.case);
      const hsl = original.getHSL({});
      const channels = [hex >> 16 & 255, hex >> 8 & 255, hex & 255];
      const chroma = (Math.max(...channels) - Math.min(...channels)) / 255;
      // Cream paper and slate hardware are neutrals, even when a near-white
      // HSL value has a large saturation. Reserve brass for actual cache state.
      if (hsl.s < .24 || chroma < .24 || hsl.l > .87) return hsl.l > .62 ? color(p.deck) : neutral(p);
      if (hsl.h < .08 || hsl.h > .96) return color(p.hot);
      if (hsl.h < .19) return color(p.cache || p.wire);
      if (hsl.h < .48) return color(p.tool || p.wire);
      // Compressed history, residual conduits and hardware share one blue ramp.
      return hsl.l > .65 ? color(p.deck) : color(p.wire);
    }

    function snapshot(material) {
      const saved = {};
      for (const key of ['color', 'emissive', 'roughness', 'metalness', 'opacity', 'depthWrite', 'envMapIntensity', 'visible']) {
        if (material[key] !== undefined) saved[key] = material[key]?.isColor ? material[key].clone() : material[key];
      }
      if (material.isLineDashedMaterial) {
        saved.dashSize = material.dashSize; saved.gapSize = material.gapSize;
      }
      saved.uniforms = {};
      for (const key of ['uArc', 'uHot', 'uMix', 'uThread']) {
        if (material.uniforms?.[key]?.value?.isColor) saved.uniforms[key] = material.uniforms[key].value.clone();
      }
      return saved;
    }
    function restore(material, saved) {
      for (const [key, value] of Object.entries(saved)) {
        if (key === 'uniforms') continue;
        if (value?.isColor) material[key].copy(value);
        else material[key] = value;
      }
      for (const [key, value] of Object.entries(saved.uniforms)) material.uniforms[key].value.copy(value);
    }
    function environment(p) {
      if (!renderer || !softbox || p.theme !== 'studio') return null;
      const key = [p.floor, p.key, p.rim, p.hot].join('/');
      if (!environments.has(key)) environments.set(key, softbox(renderer, p));
      return environments.get(key).texture;
    }

    function apply(scene, p, engine) {
      let entry = scenes.get(scene);
      if (!entry) {
        if (!p) return;
        entry = { materials: new Map(), lights: new Map(), palette: null,
          background: scene.background?.clone?.() ?? scene.background,
          environment: scene.environment, fog: scene.fog?.color?.clone() };
        scenes.set(scene, entry);
      }
      // A quality change or context restoration can replace a scene's own
      // environment. Keep that resource as the Original finish's destination.
      const owned = [...environments.values()].some(env => env.texture === scene.environment);
      if (engine === 'spatial' && !owned && scene.environment !== entry.appliedEnvironment) {
        entry.environment = scene.environment;
        entry.palette = undefined;
      }
      if (entry.palette === p) return;
      if (!p) {
        for (const [mat, saved] of entry.materials) restore(mat, saved);
        for (const [light, saved] of entry.lights) {
          light.color.copy(saved.color); light.intensity = saved.intensity;
          if (saved.ground) light.groundColor.copy(saved.ground);
        }
        // Studio resolves its own Original variant during update(), including
        // the software-renderer fallback. Its authored result takes precedence.
        if (engine !== 'studio') {
          scene.background = entry.background?.clone?.() ?? entry.background;
          scene.environment = entry.environment;
        }
        entry.appliedEnvironment = scene.environment;
        if (entry.fog) scene.fog.color.copy(entry.fog);
        entry.palette = null;
        return;
      }
      scene.background = color(p.paper);
      if (scene.fog) scene.fog.color.set(p.paper);
      scene.environment = environment(p);
      entry.appliedEnvironment = scene.environment;
      const visited = new Set();
      scene.traverse(object => {
        if (object.isLight) {
          if (!entry.lights.has(object)) entry.lights.set(object, {
            color: object.color.clone(), ground: object.groundColor?.clone(), intensity: object.intensity
          });
          const base = entry.lights.get(object);
          object.color.set(object.isHemisphereLight ? p.thread : object.position.x < 0 ? p.key : p.rim);
          if (object.isHemisphereLight) {
            object.groundColor.set(p.floor); object.intensity = p.theme === 'studio' ? .9 : 1.4;
          } else object.intensity = base.intensity * (p.theme === 'studio' ? .85 : .7);
          return;
        }
        for (const mat of Array.isArray(object.material) ? object.material : [object.material]) {
          if (!mat || visited.has(mat)) continue;
          visited.add(mat);
          if (!entry.materials.has(mat)) entry.materials.set(mat, snapshot(mat));
          const base = entry.materials.get(mat), floor = object.name === 'lit-terrazzo-floor';
          // Painted screens, tables and label chips carry authored content.
          if (base.color && (!mat.map || floor)) {
            mat.color.copy(floor ? color(p.floor) : tint(base.color.getHex(), p, object.isLine || object.isLineSegments));
            if (base.emissive && base.emissive.getHex() !== 0) mat.emissive.copy(tint(base.emissive.getHex(), p));
          }
          if (base.roughness !== undefined && !mat.map) mat.roughness = p.theme === 'studio' ? .38 : .78;
          if (base.metalness !== undefined && !mat.map) mat.metalness = p.theme === 'studio' ? Math.min(.32, base.metalness + .12) : 0;
          if (object.userData.placeholderFace) {
            mat.visible = true;
            mat.opacity = p.theme === 'studio' ? .18 : .12;
          }
          if (mat.isLineDashedMaterial) { mat.dashSize = .12; mat.gapSize = .045; }
          if (engine !== 'studio' && (object.isLine || object.isLineSegments) && base.opacity !== undefined) {
            mat.opacity = base.opacity * (p.theme === 'studio' ? .68 : .85);
          }
          for (const [key, token] of [['uArc', 'wire'], ['uHot', 'hot'], ['uMix', 'wire'], ['uThread', 'thread']]) {
            if (mat.uniforms?.[key]?.value?.isColor) mat.uniforms[key].value.set(p[token]);
          }
        }
      });
      entry.palette = p;
    }
    function invalidate() {
      for (const [scene, entry] of scenes) {
        if (scene.environment !== entry.appliedEnvironment &&
            ![...environments.values()].some(env => env.texture === scene.environment)) entry.environment = scene.environment;
      }
      for (const env of environments.values()) env.dispose();
      environments.clear();
      for (const entry of scenes.values()) entry.palette = undefined;
    }
    return {
      apply, invalidate,
      reset(scene, engine) {
        if (!scenes.has(scene)) return;
        apply(scene, null, engine);
        scenes.delete(scene);
      },
      dispose() { invalidate(); scenes.clear(); }
    };
  }
  const api = Object.freeze({ create });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ReaderAppearance = api;
})(typeof window === 'undefined' ? null : window);
