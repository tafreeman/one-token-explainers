/* Everyday's narrated tour, built like the Journey's. Play reads each beat in the device's own
   voice while the page glides through it, so the beat's 3D scene and demo play, then moves on
   to the next beat. A Playback controls panel holds the seek bar and clock, ten-second skips,
   speed, captions and mute. Without a voice the same tour runs at reading pace with captions.
   Scrolling, swiping or a scroll key pauses it. Classic script, no dependencies, file:// safe. */
(function () {
  'use strict';
  const WORDS_PER_SECOND = 2.7;   // a typical device voice at 1x
  const SENTENCE_GAP = 0.35;      // seconds of breath after each sentence
  const MOVE_SECONDS = 1.2;       // glide from one beat to the next
  const DWELL_SECONDS = 2;        // let the scene and demo settle before moving on
  const SKIP_SECONDS = 10;
  const HOLD = 0.97;              // the clock waits here until the voice finishes a sentence
  const FOLLOW = 0.18;            // eased follow per 60 Hz frame, so sentence-sized steps never jolt the page
  const SPEECH_SLACK = 1.8;       // a voice that never reports its end is let go after this
  const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

  const byId = id => document.getElementById(id);
  const smooth = f => f * f * (3 - 2 * f);
  const clock = s => { const r = Math.max(0, Math.round(s)); return Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0'); };
  const splitSentences = text => (text.match(/[^.!?…]+[.!?…]+[”’")]*|[^.!?…]+$/g) || []).map(s => s.trim()).filter(Boolean);

  // Each stop becomes a glide in, one cue per sentence, and a short dwell.
  function buildCues(stops, textOf) {
    const cues = [];
    stops.forEach((_, stop) => {
      cues.push({stop, kind: 'move', dur: stop === 0 ? 0.3 : MOVE_SECONDS});
      for (const text of splitSentences(textOf(stop))) {
        cues.push({stop, kind: 'say', text, dur: text.split(/\s+/).length / WORDS_PER_SECOND + SENTENCE_GAP});
      }
      cues.push({stop, kind: 'dwell', dur: stop === 0 ? 0.6 : DWELL_SECONDS});
    });
    let at = 0;
    for (const cue of cues) { cue.start = at; at += cue.dur; }
    return {cues, total: at};
  }

  function mount({stops, textOf, currentStop, reduce}) {
    const ui = {
      play: byId('tour-play'), toggle: byId('tour-controls'), panel: byId('tour-panel'),
      seek: byId('tour-seek'), clock: byId('tour-clock'), back: byId('tour-back'), ahead: byId('tour-ahead'),
      speed: byId('tour-speed'), cc: byId('tour-cc'), mute: byId('tour-mute'), caption: byId('tour-caption')
    };
    if (!ui.play) return null;
    const synth = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;
    const {cues, total} = buildCues(stops, textOf);
    const sayRange = stops.map((_, s) => {
      const says = cues.filter(c => c.stop === s && c.kind === 'say');
      return says.length ? [says[0].start, says.reduce((n, c) => n + c.dur, 0)] : [0, 1];
    });
    let state = 'idle', k = 0, elapsed = 0, rate = 1, muted = false, voice = !!synth, captions = true;
    let done = false, speaking = false, spokenAt = 0, token = 0, utterance = null, moveFrom = 0, raf = 0, last = 0, shownSecond = -1;
    const bar = ui.play.closest('.beat-bar');
    ui.seek.max = String(total);

    function span(stop) {
      const max = document.documentElement.scrollHeight - innerHeight;
      if (stop === 0) return [0, 0];
      const el = stops[stop], vh = innerHeight;
      const y0 = el.getBoundingClientRect().top + scrollY - vh * 0.1;
      return [Math.min(y0, max), Math.min(y0 + Math.max(0, el.offsetHeight - vh * 0.9), max)];
    }
    // Where the page should be for the current cue: glide in, read down the beat, hold at its end.
    function target() {
      const cue = cues[k], [y0, y1] = span(cue.stop), f = Math.min(1, elapsed / cue.dur);
      if (cue.kind === 'move') return reduce.matches ? y0 : moveFrom + (y0 - moveFrom) * smooth(f);
      if (cue.kind === 'dwell') return y1;
      const [from, length] = sayRange[cue.stop];
      return y0 + (y1 - y0) * Math.min(1, (cue.start - from + elapsed) / length);
    }
    // The ease follows real time, so a slow device keeps up with the tour instead of lagging.
    function follow(snap, dt = 1 / 60) {
      const y = target(), share = 1 - Math.pow(1 - FOLLOW, dt * 60);
      scrollTo(0, snap || reduce.matches ? y : scrollY + (y - scrollY) * share);
    }

    function hush() {
      token++;
      speaking = false;
      utterance = null;
      if (synth) synth.cancel();
    }
    function noVoice() {
      voice = false;
      ui.mute.setAttribute('aria-pressed', 'true');
      ui.mute.disabled = true;
      ui.mute.title = 'No voice on this device. Captions show the words.';
    }
    function speak(cue) {
      if (!voice || muted) return;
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
    function enter(index, fresh) {
      k = index;
      elapsed = 0;
      const cue = cues[k];
      if (cue.kind === 'move') { moveFrom = scrollY; ui.caption.textContent = ''; }
      if (cue.kind === 'say') {
        ui.caption.textContent = cue.text;
        if (fresh !== false) speak(cue);
      }
      if (reduce.matches) follow(true);
    }

    // Subtitles ride on the beat's 3D stage, clear of the story and the demo. They stay in their
    // own top layer, because the stage canvas draws above the page; off the stage they sit over the bar.
    function placeCaption() {
      const stage = stops[cues[k].stop].querySelector('.stage');
      const r = stage && stage.getBoundingClientRect(), floor = bar.getBoundingClientRect().top;
      const on = !!r && r.top < floor - 120 && Math.min(r.bottom, floor) > 120;
      ui.caption.classList.toggle('on-stage', on);
      const inset = r && r.width < 500 ? 8 : 12;
      ui.caption.style.left = on ? r.left + inset + 'px' : '';
      ui.caption.style.width = on ? r.width - inset * 2 + 'px' : '';
      ui.caption.style.bottom = on ? innerHeight - Math.min(r.bottom, floor) + inset + 'px' : '';
    }
    function paint() {
      if (!ui.caption.hidden || state !== 'idle') placeCaption();
      const t = Math.min(total, cues[k].start + elapsed);
      ui.play.dataset.state = state;
      ui.play.querySelector('span').textContent = state === 'playing' ? 'Pause tour'
        : state === 'paused' ? 'Resume tour' : 'Play tour · ' + clock(total);
      ui.caption.hidden = state === 'idle' || !captions || !ui.caption.textContent || !ui.panel.hidden;
      const second = Math.round(t);
      if (second !== shownSecond) {
        shownSecond = second;
        ui.seek.value = String(t);
        // Tour time, like a media player: speed changes how fast it passes, not the total.
        ui.clock.textContent = clock(t) + ' / ' + clock(total);
        ui.seek.setAttribute('aria-valuetext', clock(t) + ' of ' + clock(total));
      }
    }
    function tick(now) {
      if (state !== 'playing') return;
      const wall = (now - last) / 1000, dt = Math.min(0.1, wall);
      last = now;
      const cue = cues[k];
      elapsed += dt * rate;
      if (cue.kind === 'say' && speaking) {
        if ((now - spokenAt) / 1000 > cue.dur / rate * SPEECH_SLACK + 3) hush();
        else elapsed = Math.min(elapsed, cue.dur * HOLD);
      }
      const voiced = cue.kind === 'say' && voice && !muted;
      if (voiced ? !speaking : elapsed >= cue.dur) {
        if (k + 1 >= cues.length) { finish(); return; }
        enter(k + 1);
      }
      if (!reduce.matches) follow(false, Math.min(0.25, wall));
      paint();
      raf = requestAnimationFrame(tick);
    }
    function run() {
      state = 'playing';
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
      paint();
    }
    function finish() {
      hush();
      done = true;
      state = 'idle';
      k = 0;
      elapsed = 0;
      ui.caption.textContent = '';
      paint();
    }

    function startAt(stop) {
      hush();
      done = false;
      enter(cues.findIndex(c => c.stop === stop));
      run();
    }
    function play() {
      const here = currentStop();
      if (state === 'paused' && cues[k].stop === here) { enter(k); run(); return; }
      // After a finished tour, or from the very bottom of the page, Play starts over. The tour
      // ends with the last beat filling the screen, above the page's own bottom padding.
      startAt(state === 'idle' && here === stops.length - 1 && (done || atEnd()) ? 0 : here);
    }
    function pause() {
      if (state !== 'playing') return;
      hush();
      state = 'paused';
      cancelAnimationFrame(raf);
      paint();
    }
    function seek(t) {
      const time = Math.max(0, Math.min(total - 0.01, t));
      let index = cues.findIndex(c => c.start + c.dur > time);
      if (index < 0) index = cues.length - 1;
      hush();
      enter(index, state === 'playing');
      // A sentence restarts from its first word; a glide or dwell keeps its place.
      if (cues[index].kind !== 'say') elapsed = time - cues[index].start;
      if (cues[index].kind === 'move') moveFrom = span(Math.max(0, cues[index].stop - 1))[1];
      if (state === 'idle') state = 'paused';
      follow(true);
      shownSecond = -1;
      paint();
    }
    const atEnd = () => innerHeight + scrollY >= document.documentElement.scrollHeight - 2;

    ui.play.addEventListener('click', () => (state === 'playing' ? pause() : play()));
    ui.toggle.addEventListener('click', () => setPanel(ui.panel.hidden));
    ui.seek.addEventListener('input', () => seek(Number(ui.seek.value)));
    ui.back.addEventListener('click', () => seek(cues[k].start + elapsed - SKIP_SECONDS));
    ui.ahead.addEventListener('click', () => seek(cues[k].start + elapsed + SKIP_SECONDS));
    ui.speed.addEventListener('change', () => {
      rate = Number(ui.speed.value) || 1;
      // Restart the sentence so the new speed is heard at once.
      if (state === 'playing' && cues[k].kind === 'say') { hush(); enter(k); }
      shownSecond = -1;
      paint();
    });
    ui.cc.addEventListener('click', () => {
      captions = !captions;
      ui.cc.setAttribute('aria-pressed', String(captions));
      paint();
    });
    ui.mute.addEventListener('click', () => {
      muted = !muted;
      ui.mute.setAttribute('aria-pressed', String(muted));
      ui.mute.setAttribute('aria-label', muted ? 'Unmute narration' : 'Mute narration');
      if (muted) hush();
      else if (state === 'playing' && cues[k].kind === 'say') enter(k);
    });
    function setPanel(open) {
      ui.panel.hidden = !open;
      ui.toggle.setAttribute('aria-expanded', String(open));
      paint();
    }
    document.addEventListener('click', event => {
      if (!ui.panel.hidden && !ui.panel.contains(event.target) && !ui.toggle.contains(event.target)) setPanel(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !ui.panel.hidden) { setPanel(false); ui.toggle.focus(); }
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
    if (!synth) noVoice();
    paint();

    return {
      get playing() { return state === 'playing'; },
      jumpTo(stop) { startAt(Math.max(0, Math.min(stops.length - 1, stop))); },
      pause
    };
  }

  window.EverydayTour = Object.freeze({mount});
})();
