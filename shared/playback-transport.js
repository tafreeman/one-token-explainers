/* Shared bottom playback transport dock for One Token Explainers.
   Classic UMD script: works over HTTP, file://, and node --test. */
(function (root) {
  'use strict';

  const RATES = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2]);
  const RATE_KEY = 'ot-rate';
  const DEFAULT_RATE = 1;
  const DEFAULT_SKIP_SECONDS = 10;
  let drawerSeq = 0;

  function normalizeRate(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return DEFAULT_RATE;
    let best = DEFAULT_RATE;
    let bestDiff = Infinity;
    for (let i = 0; i < RATES.length; i++) {
      const diff = Math.abs(RATES[i] - num);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = RATES[i];
      }
    }
    return best;
  }

  function readRate(storage) {
    try {
      const store = storage || (root && root.localStorage);
      if (!store) return DEFAULT_RATE;
      const raw = store.getItem(RATE_KEY);
      if (raw == null || raw === '') return DEFAULT_RATE;
      return normalizeRate(raw);
    } catch {
      return DEFAULT_RATE;
    }
  }

  function writeRate(rate, storage) {
    const normalized = normalizeRate(rate);
    try {
      const store = storage || (root && root.localStorage);
      if (store) store.setItem(RATE_KEY, String(normalized));
    } catch {
      /* private browsing or disabled storage */
    }
    return normalized;
  }

  function formatClock(seconds) {
    const safe = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return mins + ':' + String(secs).padStart(2, '0');
  }

  function formatRateLabel(rate) {
    return String(rate) + 'x';
  }

  function svgEl(doc, attrs, children) {
    const NS = 'http://www.w3.org/2000/svg';
    const el = doc.createElementNS(NS, 'svg');
    el.setAttribute('viewBox', attrs.viewBox || '0 0 20 20');
    el.setAttribute('aria-hidden', 'true');
    if (attrs.className) el.setAttribute('class', attrs.className);
    for (let i = 0; i < children.length; i++) {
      const spec = children[i];
      const child = doc.createElementNS(NS, spec.tag);
      const keys = Object.keys(spec.attrs);
      for (let j = 0; j < keys.length; j++) {
        child.setAttribute(keys[j], spec.attrs[keys[j]]);
      }
      el.appendChild(child);
    }
    return el;
  }

  function mount(container, options) {
    if (!container) return null;
    const doc = container.ownerDocument || (root && root.document);
    if (!doc) return null;

    const opts = options || {};
    const ids = opts.ids || {};
    const showSkip = opts.showSkip !== false;
    const showSeek = opts.showSeek !== false;
    const showClock = opts.showClock !== false;
    const showRate = opts.showRate !== false;
    const showMute = opts.showMute !== false;
    const showStatus = opts.showStatus !== false;
    const showPlayLabel = Boolean(opts.showPlayLabel);
    const skipSeconds = Number(opts.skipSeconds) > 0 ? Number(opts.skipSeconds) : DEFAULT_SKIP_SECONDS;
    const seekMin = opts.seekMin != null ? Number(opts.seekMin) : 0;
    const seekMax = opts.seekMax != null ? Number(opts.seekMax) : 100;
    const seekStep = opts.seekStep != null ? String(opts.seekStep) : 'any';
    const ariaLabel = opts.ariaLabel || 'Playback controls';

    const dock = doc.createElement('div');
    dock.className = 'ot-dock' + (opts.inline ? ' ot-dock-inline' : '');
    dock.setAttribute('role', 'region');
    dock.setAttribute('aria-label', ariaLabel);

    const els = {
      root: dock,
      primary: null,
      drawer: null,
      more: null,
      leading: null,
      play: null,
      playLabel: null,
      back: null,
      ahead: null,
      seek: null,
      clock: null,
      rate: null,
      mute: null,
      muteLabel: null,
      status: null,
      statusText: null,
      retry: null,
      trailing: null,
    };

    const primary = doc.createElement('div');
    primary.className = 'ot-dock-primary';
    els.primary = primary;

    if (opts.leading && opts.leading.length) {
      const leadGroup = doc.createElement('div');
      leadGroup.className = 'ot-dock-group ot-dock-leading';
      for (let i = 0; i < opts.leading.length; i++) {
        if (opts.leading[i]) leadGroup.appendChild(opts.leading[i]);
      }
      primary.appendChild(leadGroup);
      els.leading = leadGroup;
    }

    // 1. Play / Pause button
    const playBtn = doc.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'ot-dock-btn ot-dock-play' + (showPlayLabel ? ' ot-has-label' : '');
    if (ids.play) playBtn.id = ids.play;
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.setAttribute('aria-label', opts.pauseAriaLabel || 'Pause playback');
    playBtn.appendChild(svgEl(doc, { className: 'ot-i-def' }, [
      { tag: 'path', attrs: { d: 'M6.5 4.5v11M13.5 4.5v11', 'stroke-width': '2.2' } }
    ]));
    playBtn.appendChild(svgEl(doc, { className: 'ot-i-alt' }, [
      { tag: 'path', attrs: { d: 'M6 4.5v11l9.5-5.5z', fill: 'currentColor', stroke: 'none' } }
    ]));
    const playLbl = doc.createElement('span');
    if (ids.playLabel) playLbl.id = ids.playLabel;
    if (!showPlayLabel) playLbl.className = 'ot-sr-only';
    playLbl.textContent = opts.pauseText || 'Pause';
    playBtn.appendChild(playLbl);
    primary.appendChild(playBtn);
    els.play = playBtn;
    els.playLabel = playLbl;

    // 2. Timeline scrubber & clock (stays on the primary row)
    if (showSeek || showClock) {
      const timeline = doc.createElement('div');
      timeline.className = 'ot-dock-timeline';

      if (showSeek) {
        const seek = doc.createElement('input');
        seek.type = 'range';
        seek.className = 'ot-dock-seek';
        if (ids.seek) seek.id = ids.seek;
        seek.min = String(seekMin);
        seek.max = String(seekMax);
        seek.step = seekStep;
        seek.value = String(seekMin);
        seek.setAttribute('aria-label', opts.seekAriaLabel || 'Playback position');
        timeline.appendChild(seek);
        els.seek = seek;
      }

      if (showClock) {
        const clockEl = doc.createElement('span');
        clockEl.className = 'ot-dock-clock';
        if (ids.clock) clockEl.id = ids.clock;
        clockEl.setAttribute('aria-hidden', 'true');
        clockEl.textContent = '0:00 / 0:00';
        timeline.appendChild(clockEl);
        els.clock = clockEl;
      }

      primary.appendChild(timeline);
    }

    const hasTrailing = Boolean(opts.trailing && opts.trailing.length);
    const hasSecondary = Boolean(showSkip || showRate || showMute || hasTrailing);
    const drawerId = hasSecondary ? (ids.drawer || ('ot-dock-drawer-' + (++drawerSeq))) : '';

    // 3. Mobile "More" drawer toggle (hidden on desktop > 860px)
    let moreBtn = null;
    if (hasSecondary) {
      moreBtn = doc.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'ot-dock-btn ot-dock-more';
      if (ids.more) moreBtn.id = ids.more;
      moreBtn.setAttribute('aria-expanded', 'false');
      moreBtn.setAttribute('aria-controls', drawerId);
      moreBtn.setAttribute('aria-label', 'More playback controls');
      moreBtn.title = 'More playback controls';
      moreBtn.appendChild(svgEl(doc, { className: 'ot-i-more' }, [
        { tag: 'path', attrs: { d: 'M5 12.5 10 7.5 15 12.5' } }
      ]));
      const moreLbl = doc.createElement('span');
      moreLbl.className = 'ot-sr-only';
      moreLbl.textContent = 'More';
      moreBtn.appendChild(moreLbl);
      primary.appendChild(moreBtn);
      els.more = moreBtn;
    }

    dock.appendChild(primary);

    // 4. Secondary drawer (inline on desktop > 860px, collapsible drawer below 860px)
    let drawer = null;
    if (hasSecondary) {
      drawer = doc.createElement('div');
      drawer.className = 'ot-dock-drawer';
      drawer.id = drawerId;
      const drawerInner = doc.createElement('div');
      drawerInner.className = 'ot-dock-drawer-inner';

      // Skip -10s / +10s buttons
      if (showSkip) {
        const skipGroup = doc.createElement('div');
        skipGroup.className = 'ot-dock-group ot-dock-skips';

        const backBtn = doc.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'ot-dock-btn ot-dock-skip';
        if (ids.back) backBtn.id = ids.back;
        backBtn.textContent = '-' + skipSeconds + 's';
        backBtn.setAttribute('aria-label', '-' + skipSeconds + 's, back ' + skipSeconds + ' seconds');
        backBtn.title = 'Back ' + skipSeconds + ' seconds';

        const aheadBtn = doc.createElement('button');
        aheadBtn.type = 'button';
        aheadBtn.className = 'ot-dock-btn ot-dock-skip';
        if (ids.ahead) aheadBtn.id = ids.ahead;
        aheadBtn.textContent = '+' + skipSeconds + 's';
        aheadBtn.setAttribute('aria-label', '+' + skipSeconds + 's, forward ' + skipSeconds + ' seconds');
        aheadBtn.title = 'Forward ' + skipSeconds + ' seconds';

        skipGroup.appendChild(backBtn);
        skipGroup.appendChild(aheadBtn);
        drawerInner.appendChild(skipGroup);
        els.back = backBtn;
        els.ahead = aheadBtn;
      }

      // Playback speed selector
      if (showRate) {
        const rateSel = doc.createElement('select');
        rateSel.className = 'ot-dock-rate';
        if (ids.rate) rateSel.id = ids.rate;
        rateSel.setAttribute('aria-label', 'Playback speed');
        rateSel.title = 'Playback speed';
        const initialRate = normalizeRate(opts.initialRate != null ? opts.initialRate : readRate());
        for (let i = 0; i < RATES.length; i++) {
          const opt = doc.createElement('option');
          opt.value = String(RATES[i]);
          opt.textContent = formatRateLabel(RATES[i]);
          if (RATES[i] === initialRate) opt.selected = true;
          rateSel.appendChild(opt);
        }
        rateSel.value = String(initialRate);
        drawerInner.appendChild(rateSel);
        els.rate = rateSel;
      }

      // Mute button
      if (showMute) {
        const muteBtn = doc.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'ot-dock-btn ot-dock-mute';
        if (ids.mute) muteBtn.id = ids.mute;
        muteBtn.setAttribute('aria-pressed', 'false');
        muteBtn.setAttribute('aria-label', 'Mute narration');
        muteBtn.title = 'Mute narration';
        muteBtn.appendChild(svgEl(doc, { className: 'ot-i-def' }, [
          { tag: 'path', attrs: { d: 'M3 7.5h3l4-3.5v12l-4-3.5H3z' } },
          { tag: 'path', attrs: { d: 'M13 7.2a4 4 0 0 1 0 5.6M15.2 5a7 7 0 0 1 0 10' } }
        ]));
        muteBtn.appendChild(svgEl(doc, { className: 'ot-i-alt' }, [
          { tag: 'path', attrs: { d: 'M3 7.5h3l4-3.5v12l-4-3.5H3z' } },
          { tag: 'path', attrs: { d: 'M13.5 7.5l4.5 5M18 7.5l-4.5 5' } }
        ]));
        const muteLbl = doc.createElement('span');
        if (ids.muteLabel) muteLbl.id = ids.muteLabel;
        muteLbl.className = 'ot-sr-only';
        muteLbl.textContent = 'Mute';
        muteBtn.appendChild(muteLbl);
        drawerInner.appendChild(muteBtn);
        els.mute = muteBtn;
        els.muteLabel = muteLbl;
      }

      // Trailing controls (e.g. Scenes Next, Everyday CC)
      if (hasTrailing) {
        const trailGroup = doc.createElement('div');
        trailGroup.className = 'ot-dock-group ot-dock-trailing';
        for (let i = 0; i < opts.trailing.length; i++) {
          if (opts.trailing[i]) trailGroup.appendChild(opts.trailing[i]);
        }
        drawerInner.appendChild(trailGroup);
        els.trailing = trailGroup;
      }

      drawer.appendChild(drawerInner);
      dock.appendChild(drawer);
      els.drawer = drawer;
    }

    // 5. Inline status pill (aria-live="polite")
    if (showStatus) {
      const statusPill = doc.createElement('div');
      statusPill.className = 'ot-dock-status';
      if (ids.status) statusPill.id = ids.status;
      statusPill.setAttribute('role', 'status');
      statusPill.setAttribute('aria-live', 'polite');
      statusPill.setAttribute('aria-atomic', 'true');
      statusPill.hidden = true;

      const statusText = doc.createElement('span');
      statusText.className = 'ot-dock-status-text';
      if (ids.statusText) statusText.id = ids.statusText;

      const retryBtn = doc.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'ot-dock-retry';
      if (ids.retry) retryBtn.id = ids.retry;
      retryBtn.textContent = 'Retry audio';
      retryBtn.hidden = true;

      statusPill.appendChild(statusText);
      statusPill.appendChild(retryBtn);
      dock.appendChild(statusPill);
      els.status = statusPill;
      els.statusText = statusText;
      els.retry = retryBtn;
    }

    // Wire events
    if (els.play && typeof opts.onTogglePlay === 'function') {
      els.play.addEventListener('click', () => opts.onTogglePlay());
    }
    if (els.back && typeof opts.onSkip === 'function') {
      els.back.addEventListener('click', () => opts.onSkip(-skipSeconds));
    }
    if (els.ahead && typeof opts.onSkip === 'function') {
      els.ahead.addEventListener('click', () => opts.onSkip(skipSeconds));
    }
    if (els.seek && typeof opts.onSeek === 'function') {
      els.seek.addEventListener('input', () => opts.onSeek(Number(els.seek.value)));
    }
    if (els.rate && typeof opts.onRateChange === 'function') {
      els.rate.addEventListener('change', () => {
        const next = normalizeRate(els.rate.value);
        if (opts.persistRate !== false) writeRate(next);
        opts.onRateChange(next);
      });
    }
    if (els.mute && typeof opts.onToggleMute === 'function') {
      els.mute.addEventListener('click', () => opts.onToggleMute());
    }
    if (els.retry && typeof opts.onRetryAudio === 'function') {
      els.retry.addEventListener('click', () => opts.onRetryAudio());
    }

    container.replaceChildren(dock);

    // Publish live dock height onto document.documentElement as --ot-dock-height
    const rootEl = doc.documentElement || null;
    const win = (doc && doc.defaultView) || root;
    const measureTarget = opts.measureEl
      || (opts.inline && typeof container.closest === 'function' && container.closest('.beat-bar'))
      || (opts.inline ? dock : container);
    let lastPublishedHeight = '';

    function writeDockHeight(px) {
      if (!rootEl || !rootEl.style || typeof rootEl.style.setProperty !== 'function') return;
      const val = Math.max(0, Math.round(px)) + 'px';
      if (val !== lastPublishedHeight) {
        lastPublishedHeight = val;
        rootEl.style.setProperty('--ot-dock-height', val);
      }
    }

    function publishHeight() {
      if (container.hidden || (measureTarget && measureTarget.hidden)) {
        writeDockHeight(0);
        return;
      }
      if (!measureTarget || typeof measureTarget.getBoundingClientRect !== 'function') return;
      const rect = measureTarget.getBoundingClientRect();
      const h = rect && Number.isFinite(rect.height) ? rect.height : 0;
      writeDockHeight(h);
    }

    const RO = (win && typeof win.ResizeObserver === 'function') ? win.ResizeObserver
      : (typeof ResizeObserver === 'function' ? ResizeObserver : null);
    let ro = null;
    if (RO && measureTarget) {
      try {
        ro = new RO(() => publishHeight());
        ro.observe(measureTarget);
      } catch {
        ro = null;
      }
    }
    const onWinResize = () => publishHeight();
    if (!ro && win && typeof win.addEventListener === 'function') {
      win.addEventListener('resize', onWinResize, { passive: true });
    }
    publishHeight();

    // Mobile secondary drawer toggle & Escape dismissal
    let expanded = false;
    function setExpanded(on) {
      if (!moreBtn || !drawer) return;
      expanded = Boolean(on);
      dock.classList.toggle('is-expanded', expanded);
      moreBtn.setAttribute('aria-expanded', String(expanded));
      const lbl = expanded ? 'Hide extra playback controls' : 'More playback controls';
      moreBtn.setAttribute('aria-label', lbl);
      moreBtn.title = lbl;
      publishHeight();
    }
    if (moreBtn) {
      moreBtn.addEventListener('click', () => setExpanded(!expanded));
    }
    function onKeyDown(ev) {
      if (!expanded || !ev || ev.key !== 'Escape') return;
      const hadFocus = Boolean(doc.activeElement && typeof dock.contains === 'function' && dock.contains(doc.activeElement));
      setExpanded(false);
      if (hadFocus && moreBtn && typeof moreBtn.focus === 'function') {
        moreBtn.focus();
      }
    }
    if (moreBtn && typeof doc.addEventListener === 'function') {
      doc.addEventListener('keydown', onKeyDown);
    }

    // The thumb follows playback unless a pointer is holding it. Focus is no guide: a mouse drag leaves it there.
    let dragging = false;
    if (els.seek) {
      els.seek.addEventListener('pointerdown', () => { dragging = true; });
      for (const type of ['pointerup', 'pointercancel', 'change', 'blur']) {
        els.seek.addEventListener(type, () => { dragging = false; });
      }
    }

    let lastClock = '';
    let lastProgress = '';
    let lastStatusKey = '';

    function update(patch) {
      if (!patch) return;

      if (patch.paused !== undefined && els.play) {
        const paused = Boolean(patch.paused);
        els.play.setAttribute('aria-pressed', String(paused));
        const label = patch.playLabel != null
          ? patch.playLabel
          : (paused ? (opts.resumeText || 'Resume') : (opts.pauseText || 'Pause'));
        const aria = patch.playAriaLabel != null
          ? patch.playAriaLabel
          : (paused ? (opts.resumeAriaLabel || 'Resume playback') : (opts.pauseAriaLabel || 'Pause playback'));
        els.play.setAttribute('aria-label', aria);
        if (els.playLabel && els.playLabel.textContent !== label) {
          els.playLabel.textContent = label;
        }
      } else if (patch.playLabel != null && els.playLabel && els.playLabel.textContent !== patch.playLabel) {
        els.playLabel.textContent = patch.playLabel;
      }

      if (patch.playHidden !== undefined && els.play) {
        els.play.hidden = Boolean(patch.playHidden);
      }

      if (patch.muted !== undefined && els.mute) {
        const muted = Boolean(patch.muted);
        els.mute.setAttribute('aria-pressed', String(muted));
        const muteAria = muted ? 'Unmute narration' : 'Mute narration';
        els.mute.setAttribute('aria-label', muteAria);
        els.mute.title = muteAria;
        if (els.muteLabel) els.muteLabel.textContent = muted ? 'Unmute' : 'Mute';
      }

      if (patch.muteDisabled !== undefined && els.mute) {
        els.mute.disabled = Boolean(patch.muteDisabled);
        if (patch.muteTitle != null) els.mute.title = patch.muteTitle;
      }

      if (patch.rate !== undefined && els.rate) {
        const norm = String(normalizeRate(patch.rate));
        if (els.rate.value !== norm) els.rate.value = norm;
      }

      const hasClockValues = patch.currentTime !== undefined || patch.duration !== undefined;
      if (hasClockValues) {
        const dur = Number.isFinite(patch.duration) && patch.duration > 0 ? patch.duration : 0;
        const cur = Number.isFinite(patch.currentTime) ? Math.max(0, Math.min(dur || patch.currentTime, patch.currentTime)) : 0;
        const clockText = formatClock(cur) + ' / ' + formatClock(dur);
        if (els.clock && clockText !== lastClock) {
          lastClock = clockText;
          els.clock.textContent = clockText;
        }
        if (els.seek) {
          if (patch.seekMax !== undefined) {
            const maxStr = String(patch.seekMax);
            if (els.seek.max !== maxStr) els.seek.max = maxStr;
          } else if (dur > 0 && opts.seekMax == null) {
            const maxStr = String(dur);
            if (els.seek.max !== maxStr) els.seek.max = maxStr;
          }
          const seekVal = patch.seekValue !== undefined ? patch.seekValue : cur;
          const maxNum = Number(els.seek.max) || 1;
          const minNum = Number(els.seek.min) || 0;
          const ratio = maxNum > minNum ? Math.max(0, Math.min(1, (seekVal - minNum) / (maxNum - minNum))) : 0;
          const pct = (ratio * 100).toFixed(2) + '%';
          if (pct !== lastProgress) {
            lastProgress = pct;
            els.seek.style.setProperty('--ot-progress', pct);
          }
          if (!dragging || patch.forceSeekValue) {
            els.seek.value = String(seekVal);
          }
          const valueText = formatClock(cur) + ' of ' + formatClock(dur);
          if (els.seek.getAttribute('aria-valuetext') !== valueText) {
            els.seek.setAttribute('aria-valuetext', valueText);
          }
        }
      }

      if (patch.status !== undefined) {
        setStatus(patch.status);
      }
    }

    function setStatus(status) {
      if (!els.status) return;
      if (!status || !status.text) {
        if (lastStatusKey !== '') {
          lastStatusKey = '';
          els.status.hidden = true;
          els.status.removeAttribute('data-kind');
          els.statusText.textContent = '';
          els.retry.hidden = true;
          publishHeight();
        }
        return;
      }
      const kind = status.kind || 'info';
      const showRetry = Boolean(status.retry);
      const key = kind + '|' + status.text + '|' + (showRetry ? '1' : '0');
      if (key === lastStatusKey) return;
      lastStatusKey = key;
      els.status.dataset.kind = kind;
      els.statusText.textContent = status.text;
      els.retry.hidden = !showRetry;
      els.status.hidden = false;
      publishHeight();
    }

    function setVisible(on) {
      const visible = Boolean(on);
      container.hidden = !visible;
      if (doc.body && !opts.inline) {
        doc.body.classList.toggle('has-ot-dock', visible);
      }
      if (!visible) {
        if (expanded) setExpanded(false);
        writeDockHeight(0);
      } else {
        publishHeight();
        if (win && typeof win.requestAnimationFrame === 'function') {
          win.requestAnimationFrame(publishHeight);
        }
      }
    }

    function destroy() {
      if (ro) {
        ro.disconnect();
        ro = null;
      }
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('resize', onWinResize);
      }
      if (moreBtn && typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('keydown', onKeyDown);
      }
      if (doc.body && !opts.inline) {
        doc.body.classList.remove('has-ot-dock');
      }
      writeDockHeight(0);
      container.replaceChildren();
    }

    return Object.freeze({
      root: dock,
      els,
      update,
      setStatus,
      setVisible,
      setExpanded,
      measureHeight: publishHeight,
      destroy,
    });
  }

  const api = Object.freeze({
    RATES,
    RATE_KEY,
    DEFAULT_RATE,
    normalizeRate,
    readRate,
    writeRate,
    formatClock,
    mount,
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OneTokenTransport = api;
})(typeof window === 'undefined' ? null : window);
