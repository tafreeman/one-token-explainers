/* Shared keyboard shortcuts and live reduced-motion helper for Appendix companion surfaces.
   Mirrors the modifier, interactive-element, and arrow-ownership guards in index.html.
   Classic UMD script: works over HTTP, file://, and node --test. */
(function (root) {
  'use strict';

  const INTERACTIVE_SELECTOR = 'button,a,summary,input,textarea,select,[contenteditable]:not([contenteditable="false"])';
  const OWNS_ARROWS_SELECTOR = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="slider"],[role="tablist"],[role="radiogroup"],[role="listbox"]';

  function bindGuidedKeys(options) {
    const opts = options || {};
    const target = opts.target || root;
    if (!target || typeof target.addEventListener !== 'function') {
      return function unbind() {};
    }

    const ignoreSelector = opts.ignoreSelector || '';
    const shouldHandle = typeof opts.shouldHandle === 'function' ? opts.shouldHandle : null;
    const onTogglePlay = typeof opts.onTogglePlay === 'function' ? opts.onTogglePlay : null;
    const onPrev = typeof opts.onPrev === 'function' ? opts.onPrev : null;
    const onNext = typeof opts.onNext === 'function' ? opts.onNext : null;
    const onToggleMute = typeof opts.onToggleMute === 'function' ? opts.onToggleMute : null;

    function onKeyDown(e) {
      if (!e || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (shouldHandle && !shouldHandle(e)) return;

      const el = e.target && typeof e.target.closest === 'function' ? e.target : null;
      if (ignoreSelector && el && el.closest(ignoreSelector)) return;

      const key = e.key;
      const isSpace = key === ' ' || e.code === 'Space';
      const isArrow = key === 'ArrowLeft' || key === 'ArrowRight';
      const isMute = key === 'm' || key === 'M';

      if (!isSpace && !isArrow && !isMute) return;

      if (isArrow) {
        if (el && el.closest(OWNS_ARROWS_SELECTOR)) return;
        if (key === 'ArrowRight' && onNext) {
          e.preventDefault();
          onNext(e);
        } else if (key === 'ArrowLeft' && onPrev) {
          e.preventDefault();
          onPrev(e);
        }
        return;
      }

      if (el && el.closest(INTERACTIVE_SELECTOR)) return;

      if (isSpace && onTogglePlay) {
        e.preventDefault();
        onTogglePlay(e);
      } else if (isMute && onToggleMute) {
        onToggleMute(e);
      }
    }

    target.addEventListener('keydown', onKeyDown);
    return function unbind() {
      if (typeof target.removeEventListener === 'function') {
        target.removeEventListener('keydown', onKeyDown);
      }
    };
  }

  function watchReducedMotion(onChange, options) {
    const opts = options || {};
    const search = typeof opts.search === 'string'
      ? opts.search
      : (root && root.location && typeof root.location.search === 'string' ? root.location.search : '');
    const queryParam = opts.queryParam || 'rm';
    const forced = new URLSearchParams(search).get(queryParam) === '1';

    const mm = typeof opts.matchMedia === 'function'
      ? opts.matchMedia
      : (root && typeof root.matchMedia === 'function' ? root.matchMedia.bind(root) : null);
    const mql = mm ? mm('(prefers-reduced-motion: reduce)') : null;

    const current = () => forced || Boolean(mql && mql.matches);
    let last = current();

    function handleChange() {
      const next = current();
      if (next === last) return;
      last = next;
      if (typeof onChange === 'function') onChange(next);
    }

    if (mql) {
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(handleChange);
      }
    }

    if (opts.immediate && typeof onChange === 'function') {
      onChange(last);
    }

    return {
      get matches() { return current(); },
      dispose() {
        if (!mql) return;
        if (typeof mql.removeEventListener === 'function') {
          mql.removeEventListener('change', handleChange);
        } else if (typeof mql.removeListener === 'function') {
          mql.removeListener(handleChange);
        }
      }
    };
  }

  const api = Object.freeze({ bindGuidedKeys, watchReducedMotion });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CompanionControls = api;
})(typeof window === 'undefined' ? null : window);
