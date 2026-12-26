// One lint for every .js, .cjs and .mjs file in the repository, new files included.
// Inline <script> blocks in the pages are not covered here: tools/check-inline-scripts.mjs parses those.
import js from '@eslint/js';
import globals from 'globals';
import {defineConfig, globalIgnores} from 'eslint/config';

export default defineConfig([
  globalIgnores([
    'shared/vendor/**',                            // minified Three.js builds, copied as published
    '.claude/**', '.sonar/**', '.venv/**', 'artifacts/**', // local tool output, never committed
  ], 'third-party code and local output'),

  js.configs.recommended,
  {
    linterOptions: {reportUnusedDisableDirectives: 'error'},
    rules: {'no-shadow': 'error'},
  },

  // Every .js file but the server is a classic script that a page loads. The UMD ones also run under Node,
  // which adds module and require.
  {
    files: ['**/*.js'],
    ignores: ['server.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {...globals.browser, module: 'readonly', require: 'readonly'},
    },
  },

  // The server, the tools and the tests.
  {
    files: ['server.js', '**/*.cjs'],
    languageOptions: {sourceType: 'commonjs', globals: globals.node},
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {globals: globals.node},
  },

  // Playwright scripts hold callbacks that run in the page, so both sets of globals apply.
  // Such a callback cannot close over Node variables. A value goes in as an argument, and reads best under its own name.
  {
    files: ['tools/*-browser.cjs', 'tools/render-og-card.cjs', '_audit/**/*.cjs'],
    languageOptions: {globals: {...globals.browser, axe: 'readonly'}},
    rules: {'no-shadow': 'off'},
  },
]);
