/* Calm minimal navigation helper for Appendix surfaces.
   Provides one unified brand mark, section label, optional leading/trailing slots,
   Appendix return link, and shared Theme popover across every companion surface. */
(function (root) {
  'use strict';

  function appendNodes(parent, items) {
    if (!items) return;
    const list = Array.isArray(items) ? items : [items];
    for (const item of list) {
      if (item) parent.appendChild(item);
    }
  }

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

    if (opts.leading) {
      const lead = document.createElement('div');
      lead.className = 'ot-nav-leading';
      appendNodes(lead, opts.leading);
      target.appendChild(lead);
    }

    const actions = document.createElement('div');
    actions.className = 'ot-nav-actions';

    if (opts.trailing) {
      const slot = document.createElement('div');
      slot.className = 'ot-nav-trailing';
      appendNodes(slot, opts.trailing);
      actions.appendChild(slot);
    }

    const back = document.createElement('a');
    back.className = 'ot-nav-back';
    back.href = backHref;
    back.textContent = backLabel;

    if (opts.backSlotId) {
      const slot = document.createElement('span');
      slot.id = opts.backSlotId;
      slot.className = 'ot-nav-back-slot';
      slot.appendChild(back);
      actions.appendChild(slot);
    } else {
      actions.appendChild(back);
    }

    if (opts.theme !== false && root && root.OneTokenThemeBootstrap) {
      root.OneTokenThemeBootstrap.mountPicker(actions, {
        persistOnChange: Boolean(opts.persistOnThemeChange),
        onChange: opts.onThemeChange
      });
    }

    target.appendChild(actions);
    return target;
  }

  const api = Object.freeze({ mountNav });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OneTokenNav = api;
})(typeof window === 'undefined' ? null : window);
