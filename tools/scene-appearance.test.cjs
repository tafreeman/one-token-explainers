'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../shared/vendor/three-r160.min.js');
const { create } = require('../shared/engine/scene-appearance.js');

const colors = { plate: 0xffffff, token: 0xff4a1c, attention: 0x265ce0, cache: 0xcfa03e,
  tool: 0x22946e, fault: 0xca4e2e, hardwarePale: 0xddd8ce, hardwareDeck: 0xc6c0b4,
  hardwareFrame: 0x686c72, hardwareGraphite: 0x3d434c, ink: 0x16181a, grid: 0xb8b4aa };
const studio = { theme: 'studio', paper: '#080e1a', floor: '#09101d', case: '#24334e', deck: '#7196d3',
  thread: '#a4c5ff', wire: '#679dff', hot: '#ff612c', cache: '#eac27c', tool: '#76d9b0', fault: '#ff9879',
  key: '#fff1e0', rim: '#94c4ff', light: 2.35, edge: 1.45 };
const schematic = { ...studio, theme: 'schematic', paper: '#f6f5ee', floor: '#f6f5ee',
  case: '#fffef9', deck: '#b7c9df', thread: '#1c2d42', wire: '#1e4ec8', hot: '#d53712' };
function fixture() {
  const scene = new T.Scene();
  const neutral = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ color: colors.hardwarePale }));
  const token = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ color: colors.token, emissive: colors.token }));
  const cache = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ color: colors.cache }));
  const floor = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial({ color: 0xffffff }));
  floor.name = 'lit-terrazzo-floor';
  const hidden = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ color: colors.hardwarePale, transparent: true, opacity: 0, depthWrite: false, visible: false }));
  hidden.userData.placeholderFace = true;
  const light = new T.HemisphereLight(0xfffdf9, 0xd4cfc4, 1.85);
  scene.add(neutral, token, cache, floor, hidden, light);
  return { scene, neutral, token, cache, floor, hidden, light };
}
test('all legacy scene finishes use the same neutral, signal and semantic palette', () => {
  for (const engine of ['diagram', 'spatial', 'studio']) {
    const f = fixture(), finish = create(T, { colors });
    finish.apply(f.scene, studio, engine);
    assert.equal(f.floor.material.color.getHexString(), '09101d');
    assert.equal(f.neutral.material.color.getHexString(), '7196d3');
    assert.equal(f.token.material.color.getHexString(), 'ff612c');
    assert.equal(f.token.material.emissive.getHexString(), 'ff612c');
    assert.equal(f.cache.material.color.getHexString(), 'eac27c');
    assert.equal(f.scene.background.getHexString(), '080e1a');
    assert.ok(f.hidden.material.opacity >= .1, 'hollow examples have a complete translucent silhouette');
    assert.equal(f.hidden.material.visible, true);
    finish.apply(f.scene, schematic, engine);
    assert.equal(f.scene.background.getHexString(), 'f6f5ee');
    assert.equal(f.floor.material.color.getHexString(), 'f6f5ee');
    assert.equal(f.token.material.color.getHexString(), 'd53712');
    finish.dispose();
  }
});
test('switching back to Original restores material properties, lights and environment exactly', () => {
  const f = fixture(), finish = create(T, { colors });
  f.scene.background = new T.Color(0xf6f5ef);
  const env = new T.Texture(); f.scene.environment = env;
  const before = f.neutral.material.clone(), light = f.light.clone();
  finish.apply(f.scene, studio, 'spatial');
  finish.apply(f.scene, schematic, 'spatial');
  finish.apply(f.scene, null, 'spatial');
  for (const key of ['color', 'roughness', 'metalness', 'opacity', 'depthWrite']) {
    assert.deepEqual(f.neutral.material[key], before[key], key);
  }
  assert.equal(f.hidden.material.opacity, 0);
  assert.equal(f.hidden.material.visible, false);
  assert.deepEqual(f.light.color, light.color);
  assert.deepEqual(f.light.groundColor, light.groundColor);
  assert.equal(f.light.intensity, light.intensity);
  assert.equal(f.scene.environment, env);
  assert.equal(f.scene.background.getHexString(), 'f6f5ef');
});
test('painted screens and shader timing stay intact while ribbon colors follow the theme', () => {
  const f = fixture(), finish = create(T, { colors });
  const screen = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ color: 0xffffff, map: new T.Texture() }));
  const ribbon = new T.Mesh(new T.PlaneGeometry(), new T.ShaderMaterial({ uniforms: {
    uArc: { value: new T.Color(0x6f95ff) }, uHot: { value: new T.Color(0xff5a26) }, uReveal: { value: .42 }
  } }));
  f.scene.add(screen, ribbon);
  finish.apply(f.scene, studio, 'studio');
  assert.equal(screen.material.color.getHexString(), 'ffffff');
  assert.equal(ribbon.material.uniforms.uArc.value.getHexString(), '679dff');
  assert.equal(ribbon.material.uniforms.uHot.value.getHexString(), 'ff612c');
  assert.equal(ribbon.material.uniforms.uReveal.value, .42);
  finish.apply(f.scene, null, 'studio');
  assert.equal(ribbon.material.uniforms.uArc.value.getHexString(), '6f95ff');
});
test('quality and context changes restore the replacement environment instead of a stale texture', () => {
  const f = fixture(), finish = create(T, { colors });
  f.scene.environment = new T.Texture();
  finish.apply(f.scene, schematic, 'spatial');
  // Repeated frames must not mistake Schematic's empty environment for Original.
  finish.apply(f.scene, schematic, 'spatial');
  const replacement = new T.Texture(); f.scene.environment = replacement;
  finish.invalidate();
  finish.apply(f.scene, schematic, 'spatial');
  finish.apply(f.scene, null, 'spatial');
  assert.equal(f.scene.environment, replacement);
});
test('Studio keeps the authored Original look selected by its renderer quality tier', () => {
  const f = fixture(), finish = create(T, { colors });
  finish.apply(f.scene, studio, 'studio');
  finish.apply(f.scene, schematic, 'studio');
  f.scene.background = new T.Color(0xf4f2ec);
  f.scene.environment = null;
  finish.apply(f.scene, null, 'studio');
  assert.equal(f.scene.background.getHexString(), 'f4f2ec');
  assert.equal(f.scene.environment, null);
});
test('cream paper and slate housings stay neutral instead of becoming cache or attention signals', () => {
  const f = fixture(), finish = create(T, { colors });
  const paper = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ color: 0xfbfaf6 }));
  const housing = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ color: 0x5b6b86 }));
  f.scene.add(paper, housing);
  finish.apply(f.scene, schematic, 'studio');
  assert.equal(paper.material.color.getHexString(), 'b7c9df');
  assert.notEqual(housing.material.color.getHexString(), 'eac27c');
  assert.notEqual(housing.material.color.getHexString(), '1e4ec8');
});
test('a quality-tier change establishes a new Original finish before themes are reapplied', () => {
  const f = fixture(), finish = create(T, { colors });
  finish.apply(f.scene, studio, 'spatial');
  finish.reset(f.scene, 'spatial');
  // These are the engine's new authored quality settings.
  f.light.intensity = 3.15;
  f.neutral.material.roughness = .8;
  finish.apply(f.scene, schematic, 'spatial');
  finish.apply(f.scene, null, 'spatial');
  assert.equal(f.light.intensity, 3.15);
  assert.equal(f.neutral.material.roughness, .8);
});
