/* Everyday's narrated tour, built like the Journey's. When recorded narration clips are present
   in assets/narration/catalog.js, Play uses the studio voiceover with synced captions, speed,
   mute and seek. Otherwise it falls back cleanly to the device's own voice, or reading pace
   with captions. Scrolling, swiping or a scroll key pauses it. Classic script, file:// safe. */
(function () {
  'use strict';
  const WORDS_PER_SECOND = 2.7;   // a typical device voice at 1x
  const SENTENCE_GAP = 0.35;      // seconds of breath after each sentence
  const MOVE_SECONDS = 1.2;       // glide from one beat to the next
  const DWELL_SECONDS = 2;        // let the scene and demo settle before moving on
  const SKIP_SECONDS = 10;
  const HOLD = 0.97;              // the clock waits here until the voice finishes a sentence
  const GLIDE_SECONDS = 0.9;      // longest eased glide per sentence (and into the dwell); the page holds between
  const GLIDE_MIN = 0.3;          // a short step still eases rather than jumps
  const GLIDE_SPEED = 360;        // px per second, so short steps finish fast instead of crawling a pixel at a time
  const SPEECH_SLACK = 1.8;       // a voice that never reports its end is let go after this
  const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);

  const byId = id => document.getElementById(id);
  const smooth = f => f * f * (3 - 2 * f);
  const clock = s => { const r = Math.max(0, Math.round(s)); return Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0'); };
  const splitSentences = text => (text.match(/[^.!?…]+[.!?…]+[”’")]*|[^.!?…]+$/g) || []).map(s => s.trim()).filter(Boolean);

  // Each stop becomes a glide in, one cue per sentence (timed to recorded audio when available),
  // and a short dwell.
  function buildCues(stops, textOf, recordedByStop) {
    const cues = [];
    stops.forEach((_, stop) => {
      cues.push({stop, kind: 'move', dur: stop === 0 ? 0.3 : MOVE_SECONDS});
      const rec = recordedByStop && recordedByStop.get(stop);
      if (rec && rec.src && Array.isArray(rec.cues) && rec.cues.length) {
        for (let i = 0; i < rec.cues.length; i++) {
          const cur = rec.cues[i];
          const nextT = i + 1 < rec.cues.length ? rec.cues[i + 1].t : rec.dur;
          const dur = Math.max(0.2, Number(nextT) - Number(cur.t));
          cues.push({
            stop,
            kind: 'say',
            text: cur.s,
            dur,
            clip: rec,
            offset: Number(cur.t) || 0,
            clipEnd: Number(nextT) || Number(rec.dur) || dur,
            lastInClip: i === rec.cues.length - 1,
          });
        }
      } else {
        for (const text of splitSentences(textOf(stop))) {
          cues.push({stop, kind: 'say', text, dur: text.split(/\s+/).length / WORDS_PER_SECOND + SENTENCE_GAP});
        }
      }
      cues.push({stop, kind: 'dwell', dur: stop === 0 ? 0.6 : DWELL_SECONDS});
    });
    let at = 0;
    for (const cue of cues) { cue.start = at; at += cue.dur; }
    return {cues, total: at};
  }

  function loadCatalog(onReady) {
    const unified = window.OneTokenNarration && window.OneTokenNarration.everyday;
    if (unified && Array.isArray(unified.clips)) {
      onReady(unified.clips.map(c => ({ ...c, src: '../' + c.src })));
      return;
    }
    if (window.EverydayNarration && Array.isArray(window.EverydayNarration.clips)) {
      onReady(window.EverydayNarration.clips);
      return;
    }
    const script = document.createElement('script');
    script.src = 'assets/narration/catalog.js';
    script.async = true;
    script.onload = () => {
      const list = window.EverydayNarration && Array.isArray(window.EverydayNarration.clips)
        ? window.EverydayNarration.clips
        : [];
      onReady(list);
    };
    script.onerror = () => onReady([]);
    document.head.appendChild(script);
  }

  function mount({stops, textOf, currentStop, reduce, onScrub}) {
    const host = byId('tour-transport');
    const Transport = window.OneTokenTransport || null;
    if (!host || !Transport) return null;

    const ccBtn = document.createElement('button');
    ccBtn.type = 'button';
    ccBtn.id = 'tour-cc';
    ccBtn.className = 'ot-dock-btn ot-dock-cc';
    ccBtn.setAttribute('aria-pressed', 'true');
    ccBtn.setAttribute('aria-label', 'CC captions');
    ccBtn.title = 'Captions';
    ccBtn.textContent = 'CC';

    let rate = Transport.readRate();
    let state = 'idle', k = 0, elapsed = 0, muted = false, voice = false, captions = true;
    let done = false, speaking = false, spokenAt = 0, token = 0, raf = 0, last = 0, shownSecond = -1;
    // eslint-disable-next-line no-unused-vars -- held, never read: a browser can drop an utterance nothing refers to
    let utterance = null;
    let glideFrom = 0, glideT = 0, scrubStop = -1, scrubP = 0;
    let activeClipSrc = '', audioPlaying = false, audioFailed = false;

    const bar = host.closest('.beat-bar');
    const transport = Transport.mount(host, {
      inline: true,
      measureEl: bar || host,
      ariaLabel: 'Narrated tour controls',
      seekAriaLabel: 'Tour position',
      pauseAriaLabel: 'Pause tour',
      resumeAriaLabel: 'Play tour',
      pauseText: 'Pause tour',
      resumeText: 'Play tour',
      showPlayLabel: true,
      skipSeconds: SKIP_SECONDS,
      initialRate: rate,
      ids: {
        play: 'tour-play',
        back: 'tour-back',
        ahead: 'tour-ahead',
        seek: 'tour-seek',
        clock: 'tour-clock',
        rate: 'tour-speed',
        mute: 'tour-mute',
        status: 'tour-status',
        retry: 'tour-retry',
      },
      trailing: [ccBtn],
      onTogglePlay: () => (state === 'playing' ? pause() : play()),
      onSkip: (delta) => seek(cues[k].start + elapsed + delta),
      onSeek: (targetSec) => seek(targetSec),
      onRateChange: (nextRate) => {
        rate = nextRate;
        if (audioPlaying && player) {
          player.playbackRate = rate;
        } else if (state === 'playing' && cues[k].kind === 'say') {
          hush();
          enter(k, true, true);
        }
        shownSecond = -1;
        paint();
      },
      onToggleMute: () => {
        muted = !muted;
        transport.update({ muted });
        if (muted) hush();
        else if (state === 'playing' && cues[k].kind === 'say') enter(k, true, true);
      },
      onRetryAudio: () => {
        audioFailed = false;
        activeClipSrc = '';
        if (state === 'playing' && cues[k].kind === 'say') enter(k, true, true);
        paint();
      }
    });
    if (!transport) return null;

    const ui = {
      play: transport.els.play,
      seek: transport.els.seek,
      clock: transport.els.clock,
      back: transport.els.back,
      ahead: transport.els.ahead,
      speed: transport.els.rate,
      cc: ccBtn,
      mute: transport.els.mute,
      caption: byId('tour-caption')
    };
    const synth = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;
    voice = !!synth;
    const player = typeof Audio === 'function' ? new Audio() : null;
    if (player) player.preload = 'auto';

    let recordedByStop = new Map();
    let cues = [];
    let total = 0;
    let sayRange = [];

    function rebuildTimeline() {
      const built = buildCues(stops, textOf, recordedByStop);
      cues = built.cues;
      total = built.total;
      sayRange = stops.map((_, s) => {
        const says = cues.filter(c => c.stop === s && c.kind === 'say');
        return says.length ? [says[0].start, says.reduce((n, c) => n + c.dur, 0)] : [0, 1];
      });
      ui.seek.max = String(total);
      shownSecond = -1;
      invalidateLayout();
    }

    const stopStages = stops.map(s => s.querySelector('.stage'));
    let spanCache = [];
    let spansDirty = true;
    let barFloor = 0;
    let barDirty = true;
    let stageGeom = stops.map(() => null);
    let stageGeomDirty = true;

    function invalidateLayout() {
      spansDirty = true;
      barDirty = true;
      stageGeomDirty = true;
      transport.measureHeight?.();
    }

    function measureStageGeoms() {
      const sy = scrollY;
      stageGeom = stops.map((section, idx) => {
        const stage = stopStages[idx];
        if (!stage) return null;
        const secRect = section.getBoundingClientRect();
        const stRect = stage.getBoundingClientRect();
        const secStyle = getComputedStyle(section);
        const stStyle = getComputedStyle(stage);
        const borderTop = parseFloat(secStyle.borderTopWidth) || 0;
        const padTop = parseFloat(secStyle.paddingTop) || 0;
        const borderBottom = parseFloat(secStyle.borderBottomWidth) || 0;
        const padBottom = parseFloat(secStyle.paddingBottom) || 0;
        const sectionDocTop = secRect.top + sy;
        return {
          left: stRect.left,
          width: stRect.width,
          height: stRect.height,
          naturalDocTop: sectionDocTop + borderTop + padTop,
          contentDocBottom: sectionDocTop + secRect.height - borderBottom - padBottom,
          stickyTop: parseFloat(stStyle.top) || 0
        };
      });
      stageGeomDirty = false;
    }

    function measureSpans() {
      const vh = innerHeight;
      const max = document.documentElement.scrollHeight - vh;
      const sy = scrollY;
      spanCache = stops.map((el, idx) => {
        if (idx === 0) return [0, 0];
        const y0 = el.getBoundingClientRect().top + sy - vh * 0.1;
        return [Math.min(y0, max), Math.min(y0 + Math.max(0, el.offsetHeight - vh * 0.9), max)];
      });
      spansDirty = false;
    }

    rebuildTimeline();

    function span(stop) {
      if (spansDirty) measureSpans();
      return spanCache[stop] || [0, 0];
    }
    // Where the current cue takes the page: the beat's top for a glide in, each sentence's place
    // down the beat, and the beat's end for the dwell.
    function destination() {
      const cue = cues[k], [y0, y1] = span(cue.stop);
      if (cue.kind === 'move') return y0;
      if (cue.kind === 'dwell') return y1;
      const [from, length] = sayRange[cue.stop];
      return y0 + (y1 - y0) * Math.min(1, (cue.start - from) / length);
    }
    // Each cue is one timed, eased glide on the tour's own clock, after which the page holds still.
    // Creeping with the narration moved whole pixels every few frames, and a recorded clip's clock
    // can tick back a hair; both made the page and its scrubbed 3D scene judder up and down.
    function glideLength(cue, distance) {
      if (cue.kind === 'move') return cue.dur;
      return Math.min(cue.dur, Math.max(GLIDE_MIN, Math.min(GLIDE_SECONDS, Math.abs(distance) / GLIDE_SPEED)));
    }
    function target() {
      const cue = cues[k], distance = destination() - glideFrom;
      return glideFrom + distance * smooth(Math.min(1, glideT / glideLength(cue, distance)));
    }
    function follow() {
      const y = reduce.matches ? destination() : target();
      if (Math.abs(scrollY - y) < 0.5) return;
      scrollTo(0, y);
    }
    // How far the narration is through its beat. The stage scrubs its scene from this smooth,
    // forward-only value while the tour plays, instead of from the stepped scroll position.
    function scrubProgress() {
      const cue = cues[k];
      if (cue.kind === 'move') return 0;
      if (cue.kind === 'dwell') return 1;
      const [from, length] = sayRange[cue.stop];
      return Math.min(1, (cue.start - from + elapsed) / length);
    }
    function reportScrub() {
      if (!onScrub || reduce.matches) return;
      const stop = cues[k].stop, p = scrubProgress();
      scrubP = stop === scrubStop ? Math.max(scrubP, p) : p;
      scrubStop = stop;
      onScrub(stop, scrubP);
    }
    function releaseScrub() {
      scrubStop = -1;
      if (onScrub) onScrub(-1, 0);
    }

    function stopRecorded() {
      audioPlaying = false;
      if (player) {
        try { player.pause(); } catch { /* ignore */ }
      }
    }
    function hush() {
      token++;
      speaking = false;
      utterance = null;
      stopRecorded();
      if (synth) synth.cancel();
    }
    function enableVoiceButton() {
      voice = true;
      audioFailed = false;
      transport.update({ muted, muteDisabled: false, muteTitle: muted ? 'Unmute narration' : 'Mute narration' });
    }
    function noVoice() {
      voice = false;
      transport.update({ muted: true, muteDisabled: true, muteTitle: 'No voice on this device. Captions show the words.' });
    }
    // A recording that fails to load stays failed: its cues become device-voice cues in place, so
    // the timeline, seek bar and current position don't move, and the tick waits for the speech.
    function dropRecording(clip) {
      if (!clip) return;
      recordedByStop.forEach((rec, stop) => { if (rec === clip) recordedByStop.delete(stop); });
      cues = cues.map(c => (c.clip === clip ? {...c, clip: null} : c));
    }
    function playRecorded(cue, forceSeek) {
      if (!player || !cue.clip) return false;
      const mine = ++token;
      const src = cue.clip.src;
      const sameClip = activeClipSrc === src;
      if (!sameClip) {
        activeClipSrc = src;
        player.src = src;
      }
      player.playbackRate = rate;
      player.muted = muted;
      const drift = Math.abs((player.currentTime || 0) - cue.offset);
      if (!sameClip || forceSeek || drift > 0.45 || player.paused) {
        try { player.currentTime = cue.offset; } catch { /* wait for metadata */ }
      }
      player.onended = () => {
        if (mine === token) {
          audioPlaying = false;
          speaking = false;
        }
      };
      player.onerror = () => {
        if (mine !== token) return;
        audioPlaying = false;
        speaking = false;
        activeClipSrc = '';
        dropRecording(cue.clip);
        // Fall back to device voice if available; otherwise surface text-only status.
        if (synth && cues[k].kind === 'say') speakDevice(cues[k]);
        else { audioFailed = true; paint(); }
      };
      audioPlaying = true;
      speaking = true;
      spokenAt = performance.now();
      const attempt = player.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(() => {
          if (mine === token) {
            audioPlaying = false;
            speaking = false;
          }
        });
      }
      return true;
    }
    function speakDevice(cue) {
      if (!synth || !voice || muted) return;
      const mine = ++token;
      const u = new SpeechSynthesisUtterance(cue.text);
      u.lang = document.documentElement.lang || 'en';
      u.rate = rate;
      u.onend = () => { if (mine === token) speaking = false; };
      u.onerror = event => {
        if (mine !== token) return;
        speaking = false;
        if (event.error !== 'interrupted' && event.error !== 'canceled') noVoice();
      };
      utterance = u;  // held so the browser does not drop it before it ends
      speaking = true;
      spokenAt = performance.now();
      synth.speak(u);
    }
    function speak(cue, forceSeek) {
      if (cue.clip && player) {
        if (muted) {
          stopRecorded();
          return;
        }
        playRecorded(cue, forceSeek);
        return;
      }
      speakDevice(cue);
    }
    function enter(index, fresh, forceSeek) {
      const prevCue = cues[k];
      k = index;
      elapsed = 0;
      glideFrom = scrollY;
      glideT = 0;
      const cue = cues[k];
      if (cue.kind === 'move') {
        stopRecorded();
        ui.caption.textContent = '';
      } else if (cue.kind === 'dwell') {
        stopRecorded();
      } else if (cue.kind === 'say') {
        ui.caption.textContent = cue.text;
        const continuingSameClip = !forceSeek && prevCue && prevCue.clip && cue.clip &&
          prevCue.clip.src === cue.clip.src && audioPlaying && player && !player.paused;
        if (fresh !== false && !continuingSameClip) speak(cue, forceSeek);
      }
      if (reduce.matches) follow();
    }

    // Subtitles ride on the beat's 3D stage, clear of the story and the demo. They stay in their
    // own top layer, because the stage canvas draws above the page; off the stage they sit over the bar.
    function placeCaption() {
      const stop = cues[k].stop;
      if (barDirty) {
        barFloor = bar.getBoundingClientRect().top;
        barDirty = false;
      }
      if (stageGeomDirty) measureStageGeoms();
      const g = stageGeom[stop];
      let r = null;
      if (g && g.height > 0 && g.width > 0) {
        const sy = scrollY;
        const minTop = g.naturalDocTop - sy;
        const maxTop = g.contentDocBottom - g.height - sy;
        const top = Math.max(minTop, Math.min(g.stickyTop, maxTop));
        r = {left: g.left, width: g.width, top, bottom: top + g.height};
      }
      const floor = barFloor;
      const on = !!r && r.top < floor - 120 && Math.min(r.bottom, floor) > 120;
      ui.caption.classList.toggle('on-stage', on);
      const inset = r && r.width < 500 ? 8 : 12;
      const leftPx = on ? r.left + inset + 'px' : '';
      const widthPx = on ? r.width - inset * 2 + 'px' : '';
      const bottomPx = on ? innerHeight - Math.min(r.bottom, floor) + inset + 'px' : '';
      if (ui.caption.style.left !== leftPx) ui.caption.style.left = leftPx;
      if (ui.caption.style.width !== widthPx) ui.caption.style.width = widthPx;
      if (ui.caption.style.bottom !== bottomPx) ui.caption.style.bottom = bottomPx;
    }
    function paint() {
      if (!ui.caption.hidden || state !== 'idle') placeCaption();
      const t = Math.min(total, cues[k].start + elapsed);
      ui.play.dataset.state = state;
      const playLabel = state === 'playing' ? 'Pause tour'
        : state === 'paused' ? 'Resume tour' : 'Play tour · ' + clock(total);
      ui.caption.hidden = state === 'idle' || !captions || !ui.caption.textContent;
      const status = audioFailed
        ? { kind: 'error', text: 'Text-only · Audio unavailable', retry: true }
        : (!voice && recordedByStop.size === 0 && state !== 'idle')
          ? { kind: 'info', text: 'Text-only · Captions only', retry: false }
          : null;
      const second = Math.round(t);
      const shouldUpdateClock = second !== shownSecond;
      if (shouldUpdateClock) shownSecond = second;
      transport.update({
        paused: state !== 'playing',
        playLabel,
        playAriaLabel: playLabel,
        rate,
        status,
        ...(shouldUpdateClock ? { currentTime: t, duration: total, seekMax: Math.max(total, 0.01), seekValue: t } : {})
      });
    }
    function tick(now) {
      raf = 0;
      if (state !== 'playing' || document.hidden) return;
      const wall = (now - last) / 1000, dt = Math.min(0.1, wall);
      last = now;
      glideT += dt * rate;
      const cue = cues[k];
      let advance;

      if (cue.kind === 'say' && cue.clip && audioPlaying && player && !muted) {
        const curTime = player.currentTime || 0;
        elapsed = Math.max(0, Math.min(cue.dur, curTime - cue.offset));
        if (cue.lastInClip) {
          advance = player.ended || curTime >= cue.clipEnd - 0.04;
        } else {
          advance = player.ended || curTime >= cue.clipEnd;
        }
      } else {
        elapsed += dt * rate;
        if (cue.kind === 'say' && speaking && !cue.clip) {
          if ((now - spokenAt) / 1000 > cue.dur / rate * SPEECH_SLACK + 3) hush();
          else elapsed = Math.min(elapsed, cue.dur * HOLD);
        }
        // Recorded clips turn the voice button on even without a device synthesizer, so a cue only
        // waits on speech when one exists; otherwise it keeps the captions' reading pace.
        const voiced = cue.kind === 'say' && !cue.clip && !!synth && voice && !muted;
        advance = voiced ? !speaking : elapsed >= cue.dur;
      }

      if (advance) {
        if (k + 1 >= cues.length) { finish(); return; }
        enter(k + 1, true, false);
      }
      if (!reduce.matches) follow();
      reportScrub();
      paint();
      if (state === 'playing' && !document.hidden) raf = requestAnimationFrame(tick);
    }
    function run() {
      state = 'playing';
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = document.hidden ? 0 : requestAnimationFrame(tick);
      paint();
    }
    function finish() {
      hush();
      releaseScrub();
      cancelAnimationFrame(raf);
      raf = 0;
      done = true;
      state = 'idle';
      k = 0;
      elapsed = 0;
      ui.caption.textContent = '';
      paint();
    }

    function startAt(stop) {
      hush();
      scrubStop = -1;
      done = false;
      enter(cues.findIndex(c => c.stop === stop), true, true);
      run();
    }
    function play() {
      const here = currentStop();
      if (state === 'paused' && cues[k].stop === here) { enter(k, true, true); run(); return; }
      // After a finished tour, or from the very bottom of the page, Play starts over. The tour
      // ends with the last beat filling the screen, above the page's own bottom padding.
      startAt(state === 'idle' && here === stops.length - 1 && (done || atEnd()) ? 0 : here);
    }
    function pause() {
      if (state !== 'playing') return;
      hush();
      releaseScrub();
      state = 'paused';
      cancelAnimationFrame(raf);
      raf = 0;
      paint();
    }
    function seek(t) {
      const time = Math.max(0, Math.min(total - 0.01, t));
      let index = cues.findIndex(c => c.start + c.dur > time);
      if (index < 0) index = cues.length - 1;
      hush();
      scrubStop = -1;
      enter(index, state === 'playing', true);
      // A sentence restarts from its first word; a glide or dwell keeps its place.
      if (cues[index].kind !== 'say') elapsed = time - cues[index].start;
      // The page lands where the cue has it now: mid-glide for a glide in, settled otherwise.
      if (cues[index].kind === 'move') { glideFrom = span(Math.max(0, cues[index].stop - 1))[1]; glideT = elapsed; }
      else glideT = GLIDE_SECONDS;
      if (state === 'idle') state = 'paused';
      follow();
      if (state === 'playing') reportScrub();
      shownSecond = -1;
      paint();
    }
    const atEnd = () => innerHeight + scrollY >= document.documentElement.scrollHeight - 2;

    ui.cc.addEventListener('click', () => {
      captions = !captions;
      ui.cc.setAttribute('aria-pressed', String(captions));
      paint();
    });
    // The reader taking over the scroll pauses the tour, as in the Journey.
    const takeover = event => { if (state === 'playing' && !bar.contains(event.target)) pause(); };
    addEventListener('wheel', takeover, {passive: true});
    addEventListener('touchmove', takeover, {passive: true});
    addEventListener('keydown', event => {
      if (SCROLL_KEYS.has(event.key) && !event.target.closest?.('input, select, textarea, button, summary')) takeover(event);
    });
    addEventListener('pointerdown', event => { if (event.target === document.documentElement) takeover(event); });
    addEventListener('pagehide', pause);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    addEventListener('resize', () => { invalidateLayout(); if (state !== 'idle') paint(); }, {passive: true});
    addEventListener('scroll', () => { if (state === 'paused') paint(); }, {passive: true});
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => { invalidateLayout(); if (state !== 'idle') paint(); });
      ro.observe(document.documentElement);
      if (bar) ro.observe(bar);
    }
    document.fonts?.ready.then(() => { invalidateLayout(); if (state !== 'idle') paint(); });
    if (!synth) noVoice();
    paint();

    // Load recorded narration catalog when available; keep device voice as fallback.
    loadCatalog(clips => {
      if (!clips || !clips.length || state !== 'idle') return;
      const nextMap = new Map();
      for (const clip of clips) {
        if (typeof clip.stop === 'number' && clip.src && clip.dur > 0) {
          nextMap.set(clip.stop, clip);
        }
      }
      if (!nextMap.size) return;
      recordedByStop = nextMap;
      enableVoiceButton();
      rebuildTimeline();
      paint();
    });

    function onReducedMotion(matches) {
      if (matches) {
        releaseScrub();
        if (state === 'playing') {
          follow();
          paint();
        }
      } else if (state === 'playing') {
        glideFrom = scrollY;
        glideT = 0;
        reportScrub();
        paint();
      }
    }

    return {
      get playing() { return state === 'playing'; },
      get hasRecordedVoice() { return recordedByStop.size > 0; },
      jumpTo(stop) { startAt(Math.max(0, Math.min(stops.length - 1, stop))); },
      pause,
      onReducedMotion,
      invalidateLayout
    };
  }

  window.EverydayTour = Object.freeze({mount});
})();
