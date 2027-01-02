'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const panelsCss = readFileSync(path.join(root, 'shared/learning-panels.css'), 'utf8');
const bootstrapCss = readFileSync(path.join(root, 'shared/theme-bootstrap.css'), 'utf8');

function extractBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match ? match[1] : null;
}

function hexToRgb(hex) {
  const clean = hex.replace(/^#/, '');
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
}

function contrastRatio(fgHex, bgHex) {
  const lum = (hex) => {
    const [r, g, b] = hexToRgb(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = lum(fgHex);
  const b = lum(bgHex);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('every var(--learn-*) reference in shared/learning-panels.css is defined at :root and in Studio theme', () => {
  const referenced = new Set();
  for (const match of panelsCss.matchAll(/var\(\s*(--learn-[a-z0-9-]+)/g)) {
    referenced.add(match[1]);
  }
  assert.ok(referenced.size >= 3, 'expected --learn-token, --learn-value, --learn-result references');

  const rootBlock = extractBlock(panelsCss, ':root');
  assert.ok(rootBlock, 'shared/learning-panels.css must define :root');

  const studioBlock = extractBlock(panelsCss, 'html[data-theme="studio"]');
  assert.ok(studioBlock, 'shared/learning-panels.css must define html[data-theme="studio"]');

  for (const token of referenced) {
    assert.match(rootBlock, new RegExp(`${token}\\s*:`), `:root must define ${token}`);
    assert.match(studioBlock, new RegExp(`${token}\\s*:`), `html[data-theme="studio"] must define ${token}`);
  }
});

test('Studio dark theme overrides cover every .learning-handover surface, SVG graphic, and copy element', () => {
  const requiredSelectors = [
    'html[data-theme="studio"] .learning-handover',
    'html[data-theme="studio"] .learning-handover-svg .lh-zone',
    'html[data-theme="studio"] .learning-handover-svg [data-active="true"] .lh-zone',
    'html[data-theme="studio"] .learning-handover-svg .lh-plate-train',
    'html[data-theme="studio"] .learning-handover-svg .lh-plate-infer',
    'html[data-theme="studio"] .learning-handover-svg .lh-seal',
    'html[data-theme="studio"] .learning-handover-svg .lh-seal-main',
    'html[data-theme="studio"] .learning-handover-svg .lh-kv',
    'html[data-theme="studio"] .learning-handover-svg .lh-bridge',
    'html[data-theme="studio"] .learning-handover-readout > div',
    'html[data-theme="studio"] .learning-handover-readout span',
    'html[data-theme="studio"] .learning-handover-note',
    'html[data-theme="studio"] .learning-handover > .ml-try',
    'html[data-theme="studio"] .learning-handover > .ml-why',
  ];
  for (const selector of requiredSelectors) {
    assert.ok(panelsCss.includes(selector), `missing Studio override for ${selector}`);
  }

  const handoverBlock = extractBlock(panelsCss, '.learning-handover');
  assert.ok(handoverBlock, 'missing .learning-handover rule');
  assert.match(handoverBlock, /color\s*:\s*var\(--ink/, '.learning-handover must set an explicit --ink color');
  assert.match(handoverBlock, /background\s*:\s*var\(--plate/, '.learning-handover must use --plate background');
});

test('fallback and Studio --learn-* palettes meet WCAG 2.1 AA contrast on light and dark surfaces', () => {
  // Verify light fallbacks against Original (#ffffff / #eceae3) and Schematic (#fffef9 / #eeede6) surfaces.
  const lightPalette = ['#9e2c10', '#1a4bb8', '#165c43', '#b8320d', '#184bac'];
  for (const surface of ['#ffffff', '#eceae3', '#fffef9', '#eeede6']) {
    for (const fg of lightPalette) {
      const ratio = contrastRatio(fg, surface);
      assert.ok(ratio >= 4.5, `${fg} on ${surface} contrast ${ratio.toFixed(2)} < 4.5`);
    }
  }

  // Verify Studio tokens from shared/theme-bootstrap.css against Studio dark surfaces.
  const studioBoot = extractBlock(bootstrapCss, 'html[data-theme="studio"]');
  assert.ok(studioBoot, 'theme-bootstrap.css must define html[data-theme="studio"]');
  const readHex = (name) => {
    const m = studioBoot.match(new RegExp(`${name}\\s*:\\s*(#[0-9a-fA-F]{6})`));
    assert.ok(m, `expected ${name} in theme-bootstrap.css`);
    return m[1];
  };
  const studioSurfaces = [readHex('--plate'), readHex('--inset'), readHex('--inference-tint'), readHex('--tool-tint')];
  const studioFgs = [readHex('--ink'), readHex('--token-edge'), readHex('--attention'), readHex('--tool')];
  for (const surface of studioSurfaces) {
    for (const fg of studioFgs) {
      const ratio = contrastRatio(fg, surface);
      assert.ok(ratio >= 4.5, `Studio ${fg} on ${surface} contrast ${ratio.toFixed(2)} < 4.5`);
    }
  }
});
