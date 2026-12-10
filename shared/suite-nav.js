/* Calm minimal navigation helper for Appendix surfaces.
   Replaces the multi-edition Views dropdown with one brand link and one back link. */
(function (root) {
  'use strict';

  function mountNav(target, options) {
    if (!target || typeof document === 'undefined') return null;
    const opts = options || {};
    const rootHref = opts.rootHref || '../index.html';
    const backHref = opts.backHref || (rootHref + '#appendix');
    const backLabel = opts.backLabel || '← Appendix';
    const title = opts.title || '';

    target.classList.add('ot-nav');
    if (opts.dark) target.classList.add('is-dark');
    target.replaceChildren();

    const mark = document.createElement('a');
    mark.className = 'ot-nav-mark';
    mark.href = rootHref;
    mark.setAttribute('aria-label', 'One Token, start');
    mark.innerHTML =
      '<svg viewBox="0 0 22 22" aria-hidden="true"><rect x="1" y="6" width="20" height="10" rx="5" fill="#FF4A1C" stroke="#B8320D" stroke-width="1.5"/></svg>' +
      '<span>One Token</span>';
    target.appendChild(mark);

    if (title) {
      const here = document.createElement('span');
      here.className = 'ot-nav-here';
      here.textContent = title;
      target.appendChild(here);
    }

    const back = document.createElement('a');
    back.className = 'ot-nav-back';
    back.href = backHref;
    back.textContent = backLabel;
    target.appendChild(back);

    return target;
  }

  const api = Object.freeze({ mountNav });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OneTokenNav = api;
})(typeof window === 'undefined' ? null : window);
