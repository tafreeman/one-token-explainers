/* Physical materials, generated textures and one cached studio environment per renderer. */
(() => {
  'use strict';

  const environments = new WeakMap();

  function create(THREE, theme, renderer) {
    const hw = Boolean(renderer && !renderer.userData?.software);
    function canvasTexture(size, draw, color = false) {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const context = canvas.getContext('2d'); draw(context, size);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      if (renderer) texture.anisotropy = hw ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 1;
      return texture;
    }

    const brushed = canvasTexture(hw ? 256 : 128, (g, size) => {
      g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y++) {
        const value = 128 + ((y * 73) % 47);
        g.fillStyle = `rgb(${value},${value},${value})`; g.globalAlpha = .24;
        g.fillRect(0, y, size, 1);
      }
      g.globalAlpha = 1;
    });
    brushed.repeat.set(1, 8);

    const mineral = canvasTexture(hw ? 256 : 128, (g, size) => {
      g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, size, size);
      const count = hw ? 2400 : 900;
      for (let i = 0; i < count; i++) {
        const x = (i * 47) % size, y = (i * 83) % size, v = 112 + (i * 29) % 80;
        g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1);
      }
    });
    mineral.repeat.set(3, 3);

    const floorMap = canvasTexture(hw ? 1024 : 512, (g, size) => {
      g.fillStyle = theme.css.ground; g.fillRect(0, 0, size, size);
      g.strokeStyle = theme.css.line; g.globalAlpha = .44; g.lineWidth = hw ? 2.4 : 1.5;
      const inset = hw ? 1.2 : .75;
      g.strokeRect(inset, inset, size - inset * 2, size - inset * 2);
      g.globalAlpha = .16;
      const flecks = hw ? 960 : 420, scale = size / 512;
      for (let i = 0; i < flecks; i++) {
        const x = (i * 197 * scale) % size, y = (i * 313 * scale) % size, r = (1 + (i % 2.5)) * scale;
        g.fillStyle = i % 3 ? theme.css['hardware-deck'] : theme.css['hardware-plinth'];
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    }, true);
    floorMap.repeat.set(96, 48);

    const floorRoughness = canvasTexture(hw ? 512 : 256, (g, size) => {
      // Polished terrazzo tiles (~0.72) with matte grout seams (~0.94) so studio reflections break naturally across joints.
      g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, size, size);
      g.strokeStyle = '#f0f0f0'; g.lineWidth = hw ? 4 : 2.5;
      const inset = hw ? 2 : 1.25;
      g.strokeRect(inset, inset, size - inset * 2, size - inset * 2);
      const flecks = hw ? 640 : 280, scale = size / 512;
      for (let i = 0; i < flecks; i++) {
        const x = (i * 197 * scale) % size, y = (i * 313 * scale) % size, r = (1 + (i % 2.5)) * scale;
        g.fillStyle = i % 2 ? '#a2a2a2' : '#c8c8c8';
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    });
    floorRoughness.repeat.set(96, 48);

    const standard = (color, options = {}) => {
      const material = new THREE.MeshStandardMaterial({color, roughness: .54, metalness: 0, ...options});
      material.userData.baseEnv = options.envMapIntensity ?? .7;
      material.userData.baseBump = options.bumpScale ?? 0;
      return material;
    };
    const physical = (color, options = {}) => {
      const material = new THREE.MeshPhysicalMaterial({color, roughness: .34, metalness: 0, specularIntensity: 1, ior: 1.5, ...options});
      material.userData.baseEnv = options.envMapIntensity ?? .85;
      material.userData.baseClearcoat = options.clearcoat ?? 0;
      material.userData.baseBump = options.bumpScale ?? 0;
      return material;
    };

    const materials = {
      limestone: standard(theme.colors.hardwarePale, {roughness: .74, roughnessMap: mineral, bumpMap: mineral, bumpScale: .012, envMapIntensity: .55}),
      pewter: standard(theme.colors.hardwareDeck, {roughness: .34, metalness: .38, roughnessMap: brushed, bumpMap: brushed, bumpScale: .008, envMapIntensity: .94}),
      darkPewter: standard(theme.colors.hardwareFrame, {roughness: .32, metalness: .46, roughnessMap: brushed, bumpMap: brushed, bumpScale: .01, envMapIntensity: 1.02}),
      graphite: standard(theme.colors.hardwareGraphite, {roughness: .38, metalness: .34, bumpMap: mineral, bumpScale: .006, envMapIntensity: .76}),
      terracotta: physical(theme.colors.fault, {roughness: .32, metalness: .16, clearcoat: .32, clearcoatRoughness: .34, envMapIntensity: .88}),
      attention: physical(theme.colors.attention, {roughness: .26, metalness: .18, clearcoat: .42, clearcoatRoughness: .24, envMapIntensity: .98}),
      brass: physical(theme.colors.cache, {roughness: .24, metalness: .64, roughnessMap: brushed, bumpMap: brushed, bumpScale: .007, clearcoat: .32, clearcoatRoughness: .28, envMapIntensity: 1.15}),
      pine: physical(theme.colors.tool, {roughness: .32, metalness: .18, clearcoat: .34, clearcoatRoughness: .34, envMapIntensity: .82}),
      token: physical(theme.colors.token, {roughness: .16, metalness: .12, emissive: theme.colors.token,
        emissiveIntensity: .28, clearcoat: 1, clearcoatRoughness: .08, ior: 1.6, sheen: .35, sheenRoughness: .4, envMapIntensity: 1.25}),
      tokenInk: theme.colors.mark,
      floor: standard(0xFFFFFF, {map: floorMap, roughness: .84, roughnessMap: floorRoughness, bumpMap: floorRoughness, bumpScale: .005, metalness: .04, envMapIntensity: .34}),
    };

    function studioEnvironment() {
      if (!renderer) return null;
      if (environments.has(renderer)) return environments.get(renderer);
      const room = new THREE.Scene(); room.background = new THREE.Color(theme.colors.ground);
      // RoomEnvironment-inspired architectural light-box: grounded floor bounce + crisp studio softboxes.
      const shell = new THREE.Mesh(new THREE.BoxGeometry(50, 30, 50),
        new THREE.MeshBasicMaterial({color: theme.colors.ground, side: THREE.BackSide}));
      room.add(shell);
      const lowerBounce = new THREE.Mesh(new THREE.PlaneGeometry(50, 50),
        new THREE.MeshBasicMaterial({color: theme.colors.hardwarePlinth}));
      lowerBounce.rotation.x = -Math.PI / 2; lowerBounce.position.y = -14.5; room.add(lowerBounce);
      const strip = (width, height, x, y, z, rx, ry, colorHex, intensity) => {
        const material = new THREE.MeshBasicMaterial({color: colorHex});
        material.color.multiplyScalar(intensity);
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
        panel.position.set(x, y, z); panel.rotation.set(rx, ry, 0); room.add(panel);
      };
      // Overhead gallery softbox
      strip(24, 10, 0, 14.4, 0, Math.PI / 2, 0, 0xFFFEFA, 3.6);
      // Warm architectural key diffuser (left-front)
      strip(20, 6, -15, 9, 7, 0, Math.PI / 3, 0xFFF7EC, 5.4);
      // Cool studio fill (right-front)
      strip(14, 4, 15, 6, 4, 0, -Math.PI / 3, 0xE6F0FF, 4.0);
      // Crisp grazing back rim strip (gives bevels & tokens specular separation)
      strip(24, 2.6, 0, 11, -14, Math.PI / 5, 0, 0xFFFFFF, 6.2);
      // Subtle low horizon accent strip for metallic chamfers
      strip(18, 1.8, -14, -2, -10, 0, Math.PI / 4, 0xF3F6FC, 2.2);
      const generator = new THREE.PMREMGenerator(renderer);
      // Blur sigma in radians. At the 256px cube three.js needs 1 + 3·sigma/px samples, capped at 20:
      // .045 asked for 22 and clipped (with a console warning); .035 needs 18 and matches obs-core.
      const target = generator.fromScene(room, .035, .1, 100);
      generator.dispose();
      room.traverse(object => { if (object.geometry) object.geometry.dispose(); if (object.material) object.material.dispose(); });
      const entry = {target, texture: target.texture}; environments.set(renderer, entry);
      return entry;
    }

    function setQuality(scene, tier) {
      const environment = tier === 'low' ? null : studioEnvironment();
      scene.environment = environment?.texture || null;
      for (const material of Object.values(materials)) {
        if (!material?.isMaterial) continue;
        material.envMapIntensity = environment ? material.userData.baseEnv * (tier === 'high' ? 1 : .68) : 0;
        if ('bumpScale' in material && material.userData.baseBump) {
          material.bumpScale = tier === 'low' ? 0 : material.userData.baseBump * (tier === 'high' ? 1 : .65);
        }
        if ('clearcoat' in material && material.userData.baseClearcoat) {
          const nextCoat = tier === 'low' ? 0 : material.userData.baseClearcoat;
          if ((material.clearcoat > 0) !== (nextCoat > 0)) material.needsUpdate = true;
          material.clearcoat = nextCoat;
        }
      }
      return environment;
    }

    function invalidate() {
      const entry = environments.get(renderer);
      if (entry) entry.target.dispose();
      environments.delete(renderer);
    }

    function addLightRig(scene) {
      const rig = new THREE.Group(); rig.name = 'studio-light-rig'; scene.add(rig);
      const key = new THREE.DirectionalLight(0xFFFDF8, 2.75); key.position.set(-28, 46, 32);
      if (hw) {
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.camera.near = 10;
        key.shadow.camera.far = 160;
        key.shadow.camera.left = -28;
        key.shadow.camera.right = 28;
        key.shadow.camera.top = 24;
        key.shadow.camera.bottom = -24;
        key.shadow.bias = -0.0004;
        key.shadow.normalBias = 0.025;
        key.shadow.radius = 3;
      }
      rig.add(key);
      const fill = new THREE.DirectionalLight(0xEEF3FC, 1.55); fill.position.set(32, 22, 22); rig.add(fill);
      const rim = new THREE.DirectionalLight(0xFFFFFF, 2.25); rim.position.set(12, 28, -38); rig.add(rim);
      const active = new THREE.SpotLight(theme.colors.plate, 118, 34, .48, 1, 2);
      const target = new THREE.Object3D(); rig.add(active, target); active.target = target;
      const edge = new THREE.PointLight(theme.colors.plate, 36, 18, 2); rig.add(edge);
      return {rig, key, fill, rim, active, activeTarget: target, edge};
    }

    return {materials, setQuality, addLightRig, invalidate};
  }

  window.ReaderSpatialMaterials = Object.freeze({create});
})();
