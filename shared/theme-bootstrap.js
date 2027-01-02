/* Shared theme bootstrap for the One Token suite.
   Resolves and applies one-token.reader.theme before first paint with zero WebGL dependencies. */
(function (root) {
  'use strict';

  const themes = ['original', 'studio', 'schematic'];
  const valid = value => themes.includes(value) ? value : null;
  const resolve = (query, saved, site) => valid(query) || valid(saved) || valid(site) || 'original';
  const key = 'one-token.reader.theme';
  const name = value => value[0].toUpperCase() + value.slice(1);

  if (!root || typeof document === 'undefined') {
    const api = Object.freeze({ themes, valid, resolve, name, key, getStagePalette: () => null });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    return;
  }

  const html = document.documentElement;
  const site = resolve(null, null, html.dataset.defaultTheme);
  const query = new URLSearchParams(location.search).get('theme');
  let saved = null;
  let blocked = false;
  try {
    saved = valid(localStorage.getItem(key));
  } catch {
    blocked = true;
  }
  let theme = resolve(query, saved, site);
  let cachedPaletteTheme = null;
  let cachedPalette = null;

  function apply() {
    cachedPaletteTheme = null;
    cachedPalette = null;
    if (theme === 'original') delete html.dataset.theme;
    else html.dataset.theme = theme;
  }
  apply();

  const STAGE_COLORS = ['paper', 'ink', 'minor', 'thread', 'wire', 'hot', 'case', 'deck', 'lines', 'floor', 'key', 'rim', 'cache', 'tool', 'fault'];
  const STAGE_NUMS = ['light', 'edge', 'glass', 'gain', 'width'];

  function getStagePalette() {
    if (theme === 'original') return null;
    if (cachedPalette && cachedPaletteTheme === theme) return cachedPalette;
    if (typeof getComputedStyle !== 'function') return null;
    const css = getComputedStyle(html);
    const read = prop => css.getPropertyValue('--stage-' + prop).trim();
    if (!read('paper')) return null; // stylesheet unavailable
    const colors = { theme };
    for (const prop of STAGE_COLORS) colors[prop] = read(prop);
    for (const prop of STAGE_NUMS) colors[prop] = Number(read(prop));
    cachedPalette = Object.freeze(colors);
    cachedPaletteTheme = theme;
    return cachedPalette;
  }

  const listeners = new Set();
  const refreshers = new Set();

  function notify() {
    for (const refresh of refreshers) refresh();
    for (const fn of listeners) fn(theme);
  }

  function persist(value) {
    const next = value ? valid(value) : null;
    if (value && !next) return false;
    try {
      if (next) localStorage.setItem(key, next);
      else localStorage.removeItem(key);
      saved = next;
      blocked = false;
    } catch {
      blocked = true;
    }
    notify();
    return !blocked;
  }

  function setTheme(next, options) {
    const resolved = valid(next);
    if (!resolved) return false;
    const opts = options || {};
    const changed = resolved !== theme;
    theme = resolved;
    apply();
    if (opts.persist) {
      persist(theme);
    } else if (changed || opts.forceNotify) {
      notify();
    }
    return true;
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function buildMarkup(container) {
    const appearance = document.createElement('div');
    appearance.id = 'appearance';
    appearance.className = 'ot-appearance';
    appearance.innerHTML =
      '<button id="themeButton" type="button" class="ot-theme-btn ctrl" aria-label="Theme" aria-expanded="false" aria-controls="themePanel">' +
        '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 2a8 8 0 0 0 0 16z" fill="currentColor" stroke="none"/></svg>' +
        '<span>Theme</span>' +
      '</button>' +
      '<div id="themePanel" hidden>' +
        '<fieldset>' +
          '<legend>Choose a theme</legend>' +
          '<label><input type="radio" name="theme" value="original"><i></i><span>Original<small>Paper and chapter colors</small></span></label>' +
          '<label><input type="radio" name="theme" value="studio"><i></i><span>Studio<small>Dark background, luminous 3D</small></span></label>' +
          '<label><input type="radio" name="theme" value="schematic"><i></i><span>Schematic<small>Fine ink lines on ivory paper</small></span></label>' +
        '</fieldset>' +
        '<div class="theme-save"><div><span role="status" id="themeStatus"></span>' +
          '<button type="button" id="clearTheme" hidden>Clear saved choice</button></div>' +
          '<button type="button" id="saveTheme">Make default</button>' +
        '</div>' +
      '</div>';
    container.appendChild(appearance);
    return appearance;
  }

  function mountPicker(target, options) {
    const opts = options || {};
    let appearance = document.getElementById('appearance');
    if (!appearance && target) appearance = buildMarkup(target);
    if (!appearance) return null;

    const panel = appearance.querySelector('#themePanel') || document.getElementById('themePanel');
    const trigger = appearance.querySelector('#themeButton') || document.getElementById('themeButton');
    const statusEl = appearance.querySelector('#themeStatus') || document.getElementById('themeStatus');
    const clearBtn = appearance.querySelector('#clearTheme') || document.getElementById('clearTheme');
    const saveBtn = appearance.querySelector('#saveTheme') || document.getElementById('saveTheme');
    if (!panel || !trigger) return null;

    const choices = Array.from(panel.querySelectorAll('input[type="radio"]'));

    function refresh() {
      for (const radio of choices) radio.checked = theme === radio.value;
      const label = theme === 'original' ? 'Theme' : 'Theme · ' + name(theme);
      const span = trigger.querySelector('span');
      if (span) span.textContent = label;
      trigger.setAttribute('aria-label', label);
      trigger.title = 'Theme · ' + name(theme);
      if (statusEl) {
        statusEl.textContent = blocked
          ? 'Storage unavailable'
          : saved
            ? name(saved) + ' saved'
            : 'Site default · ' + name(site);
      }
      if (clearBtn) clearBtn.hidden = !saved;
      if (saveBtn) saveBtn.disabled = blocked || saved === theme;
    }

    function open(on) {
      panel.hidden = !on;
      trigger.setAttribute('aria-expanded', String(on));
      if (on) {
        const active = choices.find(r => r.checked) || choices[0];
        if (active) active.focus({ preventScroll: true });
      }
    }

    trigger.onclick = () => open(panel.hidden);

    panel.onchange = e => {
      if (!valid(e.target.value)) return;
      const y = root.scrollY;
      setTheme(e.target.value, { persist: Boolean(opts.persistOnChange), forceNotify: true });
      if (typeof opts.onChange === 'function') opts.onChange(theme);
      if (root.scrollY !== y) root.scrollTo({ top: y, behavior: 'instant' });
    };

    if (saveBtn) {
      saveBtn.onclick = () => {
        persist(theme);
        const active = choices.find(r => r.checked);
        if (active) active.focus({ preventScroll: true });
      };
    }

    if (clearBtn) {
      clearBtn.onclick = () => {
        persist(null);
        const active = choices.find(r => r.checked);
        if (active) active.focus({ preventScroll: true });
      };
    }

    const onPointerDown = e => {
      if (!appearance.contains(e.target)) open(false);
    };
    document.addEventListener('pointerdown', onPointerDown);

    appearance.onfocusout = e => {
      if (e.relatedTarget && !appearance.contains(e.relatedTarget)) open(false);
    };

    appearance.onkeydown = e => {
      if (e.key !== 'Escape' || panel.hidden) return;
      open(false);
      trigger.focus({ preventScroll: true });
    };

    refreshers.add(refresh);
    refresh();
    appearance.hidden = false;

    return Object.freeze({
      open,
      refresh,
      destroy() {
        document.removeEventListener('pointerdown', onPointerDown);
        refreshers.delete(refresh);
      }
    });
  }

  const api = Object.freeze({
    themes,
    valid,
    resolve,
    name,
    key,
    getTheme: () => theme,
    getStagePalette,
    getSaved: () => saved,
    isBlocked: () => blocked,
    setTheme,
    persist,
    subscribe,
    mountPicker
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OneTokenThemeBootstrap = api;
})(typeof window === 'undefined' ? null : window);
