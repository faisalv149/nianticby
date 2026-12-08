/*!
 * Roger widgets: the "Built by Roger" pill and the floating contact button.
 *
 * Drop in before </body>, with this site's contact details:
 *
 *   <script src="roger-widgets.js" defer
 *     data-phone="+15551234567"            Call button (tel:)
 *     data-sms="+15551234567"              Message button (sms:)
 *     data-email="hello@example.com"       Email button (mailto:)
 *     data-map="https://maps.google.com/?q=..."   Directions button
 *     data-instagram="https://instagram.com/..."  Instagram button
 *   ></script>
 *
 * Every data- attribute is optional. Call, Message and Directions always appear, so the
 * widget is the same on every site; one left empty shows as a dimmed, inactive slot.
 * Email and Instagram appear only when given. Never invent a number: leave it empty.
 * data-delay="1200"    waits that many ms before fading in.
 * data-hide-on="a b"   hides both widgets while <html> has class a or b (a loader, an open panel).
 * data-demo="false"    turns off the one-time peek (the contact button opens for a moment
 *                      shortly after the page appears, then tucks away).
 * data-ink="#2a2119"   icon colour; a page can also set --roger-ink on <html> to change it live.
 * data-mobile-bar="true"  on phones (640px and narrower) the round contact button becomes a bar
 *                      stuck along the bottom (Call · Text · Directions …) with the pill just above it.
 *                      A page that scrolls gets the bar the first time the visitor scrolls down;
 *                      a page that doesn't scroll (a full-screen slider) has it from the start.
 *                      --roger-strip grows to make room (and animates), so the page's own bottom
 *                      content moves up above the bar.
 *
 * Both widgets sit in one strip along the bottom of the screen: the pill centred,
 * the contact button bottom-right. The strip's height is published as the CSS variable
 * --roger-strip on <html>, so a page can keep its own bottom content clear of it:
 *   .my-footer-bar { bottom: calc(var(--roger-strip, 0px) + 8px); }
 *
 * To hide both (for example while a full-screen panel is open) add the class
 * "roger-hide" to <html>. Everything lives in a shadow root, so page CSS can't
 * restyle it and it can't restyle the page.
 */
(() => {
  if (window.__rogerWidgets) return;
  window.__rogerWidgets = true;

  const script = document.currentScript;
  const cfg = Object.assign({}, script ? script.dataset : {}, window.ROGER_WIDGETS || {});

  const CREDIT_URL = 'https://www.copyroger.com/meet';
  const STRIP = 72;      // px reserved along the bottom (pill + contact button + breathing room)
  const BAR_STRIP = 120; // the same with the phone contact bar showing (bar 58 + pill above it)
  const MOBILE = '(max-width: 640px)';

  const digits = s => String(s || '').replace(/[^\d+]/g, '');
  const prettyPhone = s => {
    const d = digits(s).replace(/^\+?1(?=\d{10}$)/, '');
    return /^\d{10}$/.test(d) ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : s;
  };

  const ICONS = {
    phone: '<path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/>',
    sms: '<path d="M12 3.2c-5.5 0-10 3.6-10 8 0 2.4 1.3 4.6 3.4 6.1-.2 1.4-.9 2.6-1.9 3.5 2 .1 3.9-.6 5.4-1.8 1 .3 2 .4 3.1.4 5.5 0 10-3.6 10-8.2s-4.5-8-10-8z"/>',
    email: '<path d="M3.5 5h17A1.5 1.5 0 0 1 22 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 17.5v-11A1.5 1.5 0 0 1 3.5 5zm.9 2.2v.3l7.6 5.2 7.6-5.2v-.3zm0 2.7V16.8h15.2V9.9L12 15.1z"/>',
    map: '<path fill-rule="evenodd" d="M12 2a7 7 0 0 0-7 7c0 5.1 7 13 7 13s7-7.9 7-13a7 7 0 0 0-7-7zm0 9.6a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2z"/>',
    instagram: '<path fill-rule="evenodd" d="M7.8 2.5h8.4a5.3 5.3 0 0 1 5.3 5.3v8.4a5.3 5.3 0 0 1-5.3 5.3H7.8a5.3 5.3 0 0 1-5.3-5.3V7.8a5.3 5.3 0 0 1 5.3-5.3zm0 2a3.3 3.3 0 0 0-3.3 3.3v8.4a3.3 3.3 0 0 0 3.3 3.3h8.4a3.3 3.3 0 0 0 3.3-3.3V7.8a3.3 3.3 0 0 0-3.3-3.3zM12 7.3a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 0 1 0-9.4zm0 2a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4zm5-3.4a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z"/>',
  };

  // Listed top to bottom; the last one sits nearest the toggle.
  // Call, Message and Directions are always shown, so every site has the same widget;
  // one without a value stays as a dimmed, inactive slot until the detail is filled in.
  // Email and Instagram appear only when given.
  const ACTIONS = [
    cfg.instagram && { key: 'instagram', tip: 'Instagram', href: cfg.instagram, ext: true },
    cfg.email && { key: 'email', tip: 'Email', href: 'mailto:' + cfg.email },
    { key: 'map', tip: 'Directions', href: cfg.map, ext: true },
    { key: 'sms', tip: 'Message', href: cfg.sms && 'sms:' + digits(cfg.sms) },
    { key: 'phone', tip: cfg.phone ? 'Call ' + prettyPhone(cfg.phone) : 'Call', href: cfg.phone && 'tel:' + digits(cfg.phone) },
  ].filter(Boolean);
  const SHORT = { phone: 'Call', sms: 'Text', map: 'Directions', email: 'Email', instagram: 'Instagram' };

  const CSS = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }
    .wrap {
      --ink: var(--roger-ink, ${cfg.ink || '#2a2119'});
      --font: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      --spring: cubic-bezier(0.32, 0.72, 0, 1);
      --bounce: cubic-bezier(0.34, 1.56, 0.64, 1);
      --base: calc(14px + env(safe-area-inset-bottom, 0px));
      position: fixed; inset: auto 0 0 0; height: 0; z-index: 2147483000;
      font-family: var(--font); -webkit-font-smoothing: antialiased;
      opacity: 0; transition: opacity 0.6s ease;
    }
    .wrap.on { opacity: 1; }
    .wrap.hide { opacity: 0 !important; }
    .wrap.hide * { pointer-events: none !important; }

    /* ---- Built by Roger ---- */
    .credit {
      position: fixed; left: 50%; bottom: calc(var(--base) + 10px); translate: -50% 0;
      display: inline-flex; align-items: center; gap: 8px;
      height: 30px; padding: 0 13px 0 12px; border-radius: 999px;
      background: #0a0a0a; border: 1px solid rgba(255, 255, 255, 0.2);
      color: #a3a3a3; text-decoration: none; white-space: nowrap;
      font: 500 12.5px/1 var(--font); letter-spacing: 0;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
      transition: color 0.2s, border-color 0.2s, background 0.2s, bottom 0.6s var(--spring);
    }
    .credit svg { width: 10px; height: 11.5px; flex: none; display: block; }
    .credit:hover { color: #e5e5e5; border-color: rgba(255, 255, 255, 0.34); background: #111; }
    .credit:focus-visible { outline: 2px solid #71c467; outline-offset: 3px; }

    /* ---- Contact button (frosted glass, opens upward) ---- */
    .dock {
      --tile: 40px; --pad: 4px; --gap: 7px;
      position: fixed; right: 16px; bottom: var(--base);
      display: grid; grid-template-rows: 0fr auto;
      padding: var(--pad); border-radius: 999px;
      background: linear-gradient(170deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.22));
      -webkit-backdrop-filter: blur(24px) saturate(1.7);
      backdrop-filter: blur(24px) saturate(1.7);
      border: 1px solid rgba(255, 255, 255, 0.7);
      box-shadow: 0 10px 28px rgba(20, 14, 8, 0.16), inset 0 1px 1px rgba(255, 255, 255, 0.95), inset 0 -1px 1px rgba(255, 255, 255, 0.35);
      transition: grid-template-rows 0.55s var(--spring), opacity 0.3s, scale 0.4s var(--spring), visibility 0s;
    }
    .dock.open { grid-template-rows: 1fr auto; }
    .items { min-height: 0; overflow-x: visible; overflow-y: clip; }
    .list { display: flex; flex-direction: column; gap: var(--gap); padding-bottom: var(--gap); }

    .btn, .toggle {
      position: relative; display: grid; place-items: center;
      width: var(--tile); height: var(--tile); border-radius: 50%; padding: 0; margin: 0;
      color: var(--ink); cursor: pointer; text-decoration: none; font: inherit;
      background: linear-gradient(170deg, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0.48));
      border: 1px solid rgba(255, 255, 255, 0.85);
      box-shadow: inset 0 1px 1px #fff;
      -webkit-tap-highlight-color: transparent;
      transition: transform 0.4s var(--bounce), background 0.25s;
    }
    .btn svg, .toggle svg { width: 46%; height: 46%; fill: currentColor; }
    .btn:hover, .toggle:hover { transform: scale(1.08); background: rgba(255, 255, 255, 0.92); }
    .btn:active, .toggle:active { transform: scale(0.94); transition-duration: 0.12s; }
    .btn:focus-visible, .toggle:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
    .btn[aria-disabled="true"] { cursor: default; color: color-mix(in srgb, var(--ink) 38%, transparent); }
    .btn[aria-disabled="true"]:hover { transform: none; background: linear-gradient(170deg, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0.48)); }

    .btn { opacity: 0; scale: 0.5; translate: 0 12px; visibility: hidden;
      transition: transform 0.4s var(--bounce), background 0.25s, opacity 0.25s,
        scale 0.3s var(--spring), translate 0.3s var(--spring), visibility 0s 0.35s; }
    .dock.open .btn { opacity: 1; scale: 1; translate: 0 0; visibility: visible;
      transition: transform 0.4s var(--bounce), background 0.25s, opacity 0.3s var(--d),
        scale 0.5s cubic-bezier(0.34, 1.4, 0.64, 1) var(--d), translate 0.5s var(--spring) var(--d), visibility 0s; }

    .toggle svg { position: absolute; transition: opacity 0.25s, rotate 0.4s var(--spring), scale 0.4s var(--spring); }
    .toggle .x { opacity: 0; rotate: -90deg; scale: 0.6; }
    .dock.open .toggle .o { opacity: 0; rotate: 90deg; scale: 0.6; }
    .dock.open .toggle .x { opacity: 1; rotate: 0deg; scale: 1; }

    /* label to the left on hover (mouse only) */
    .btn::after, .toggle::after {
      content: attr(data-tip); position: absolute; right: calc(100% + 12px); top: 50%;
      translate: 6px -50%; opacity: 0; pointer-events: none; white-space: nowrap;
      font: 600 12.5px/1 var(--font); letter-spacing: 0.01em; color: var(--ink);
      padding: 8px 11px; border-radius: 999px;
      background: rgba(255, 255, 255, 0.86);
      -webkit-backdrop-filter: blur(14px) saturate(1.6);
      backdrop-filter: blur(14px) saturate(1.6);
      border: 1px solid rgba(255, 255, 255, 0.9);
      box-shadow: 0 6px 18px rgba(20, 14, 8, 0.12);
      transition: opacity 0.2s, translate 0.25s;
    }
    @media (hover: hover) {
      .btn:is(:hover, :focus-visible)::after,
      .dock:not(.open) .toggle:is(:hover, :focus-visible)::after { opacity: 1; translate: 0 -50%; }
    }

    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

    /* ---- Phone contact bar (data-mobile-bar) ---- */
    .bar { display: none; }
    @media ${MOBILE} {
      /* Liquid glass, from the Figma Glass effect: Light -45deg 80%, Refraction 80, Depth 20,
         Dispersion 50, Frost 4, Splay 0. Chromium gets the real refraction (.lens, SVG filter
         built in mount()); Safari and Firefox get the same glass without the bending. */
      .bar {
        position: fixed; left: 12px; right: 12px; bottom: var(--base); isolation: isolate;
        display: flex; gap: 6px; height: 58px; padding: 5px; border-radius: 999px;
        background: rgba(255, 255, 255, 0.1);
        -webkit-backdrop-filter: blur(8px) saturate(1.8) brightness(1.06);
        backdrop-filter: blur(8px) saturate(1.8) brightness(1.06);
        box-shadow:
          0 16px 36px rgba(20, 14, 8, 0.16),
          0 2px 8px rgba(20, 14, 8, 0.07),
          inset 0 0 20px rgba(255, 255, 255, 0.14);            /* depth 20 */
        translate: 0 calc(100% + 30px); opacity: 0; visibility: hidden;
        transition: translate 0.6s var(--spring), opacity 0.3s, visibility 0s 0.6s;
      }
      .bar.lens {
        -webkit-backdrop-filter: url(#rw-glass) blur(2px) saturate(1.5) brightness(1.05);   /* frost 4 */
        backdrop-filter: url(#rw-glass) blur(2px) saturate(1.5) brightness(1.05);
      }
      /* light at -45deg, 80%: a bright rim where it hits (top left), a weaker one opposite */
      .bar::before {
        content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.5px; pointer-events: none;
        background: linear-gradient(135deg,
          rgba(255, 255, 255, 0.8) 0%, rgba(255, 255, 255, 0.3) 20%, rgba(255, 255, 255, 0.06) 42%,
          rgba(255, 255, 255, 0.06) 60%, rgba(255, 255, 255, 0.28) 84%, rgba(255, 255, 255, 0.6) 100%);
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor; mask-composite: exclude;
      }
      /* soft sheen falling from the light */
      .bar::after {
        content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
        background: radial-gradient(120% 160% at 12% -20%, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 55%);
      }
      .wrap.bar-on .bar { translate: 0 0; opacity: 1; visibility: visible; transition: translate 0.6s var(--spring), opacity 0.3s, visibility 0s; }
      .wrap.bar-on .dock { opacity: 0; scale: 0.6; visibility: hidden; pointer-events: none;
        transition: opacity 0.25s, scale 0.3s var(--spring), visibility 0s 0.3s; }
      .wrap.bar-on .credit { bottom: calc(var(--base) + 58px + 10px); }
      .bar a {
        flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
        border-radius: 999px; color: var(--ink); text-decoration: none;
        font: 600 11px/1 var(--font); letter-spacing: 0.01em; white-space: nowrap;
        background: linear-gradient(135deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.3));
        box-shadow:
          inset 1px 1px 0 rgba(255, 255, 255, 0.8),           /* same light, -45deg */
          inset -1px -1px 0 rgba(255, 255, 255, 0.3),
          0 1px 4px rgba(20, 14, 8, 0.07);
        -webkit-tap-highlight-color: transparent;
        transition: transform 0.3s var(--bounce), background 0.2s;
      }
      .bar a svg { width: 19px; height: 19px; fill: currentColor; flex: none; }
      .bar a:active { transform: scale(0.95); background: rgba(255, 255, 255, 0.85); }
      .bar a:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
      .bar a[aria-disabled="true"] { color: color-mix(in srgb, var(--ink) 38%, transparent); }
      .bar a[aria-disabled="true"]:active { transform: none; }
    }

    @media (max-width: 560px) {
      .dock { right: 12px; }
      .credit { height: 28px; font-size: 11.5px; padding: 0 11px 0 10px; gap: 7px; bottom: calc(var(--base) + 10px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .wrap, .dock, .btn, .dock.open .btn, .toggle svg, .bar, .credit { transition: none !important; }
    }
  `;

  // The "R" mark, drawn to match the Roger logo
  const R = '<svg viewBox="0 0 20 23" aria-hidden="true"><path d="M3.4 23V3h7.1a5.6 5.6 0 0 1 0 11.2H3.4M10.3 14.2 17.6 23" fill="none" stroke="#71c467" stroke-width="3.4"/></svg>';

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const dockHTML = `
    <nav class="dock" aria-label="Contact">
      <div class="items" id="rw-items">
        <div class="list">
          ${ACTIONS.map((a, i) => `
            <a class="btn" ${a.href ? `href="${esc(a.href)}"` : 'aria-disabled="true"'} data-tip="${esc(a.tip)}" style="--d:${(ACTIONS.length - 1 - i) * 0.06 + 0.05}s"
               ${a.href && a.ext ? 'target="_blank" rel="noopener"' : ''} tabindex="-1">
              <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[a.key]}</svg><span class="sr">${esc(a.tip)}${a.href ? '' : ' (not available yet)'}</span>
            </a>`).join('')}
        </div>
      </div>
      <button class="toggle" type="button" aria-expanded="false" aria-controls="rw-items" aria-label="Contact us" data-tip="Contact us">
        <svg class="o" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 3.2c-5.5 0-10 3.6-10 8 0 2.4 1.3 4.6 3.4 6.1-.2 1.4-.9 2.6-1.9 3.5 2 .1 3.9-.6 5.4-1.8 1 .3 2 .4 3.1.4 5.5 0 10-3.6 10-8.2s-4.5-8-10-8zM7.6 12.6a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zm4.4 0a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zm4.4 0a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8z"/></svg>
        <svg class="x" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
      </button>
    </nav>`;

  const barHTML = cfg.mobileBar !== 'true' ? '' : `
    <nav class="bar" aria-label="Contact">
      ${ACTIONS.slice().reverse().map(a => `
        <a ${a.href ? `href="${esc(a.href)}"` : 'aria-disabled="true"'} ${a.href && a.ext ? 'target="_blank" rel="noopener"' : ''}
           aria-label="${esc(a.tip)}${a.href ? '' : ' (not available yet)'}" tabindex="-1">
          <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[a.key]}</svg><span>${SHORT[a.key]}</span>
        </a>`).join('')}
    </nav>`;

  function mount() {
    const root = document.documentElement;
    if (window.CSS && CSS.registerProperty) {
      try { CSS.registerProperty({ name: '--roger-strip', syntax: '<length>', inherits: true, initialValue: '0px' }); } catch (e) {}
    }
    root.style.setProperty('--roger-strip', STRIP + 'px');

    const host = document.createElement('roger-widgets');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<style>${CSS}</style>
      <div class="wrap">
        <a class="credit" href="${CREDIT_URL}" target="_blank" rel="noopener" aria-label="Built by Roger (opens copyroger.com)">${R}<span>Built by Roger</span></a>
        ${dockHTML}
        ${barHTML}
      </div>`;
    document.body.appendChild(host);

    const wrap = shadow.querySelector('.wrap');
    const dock = shadow.querySelector('.dock');

    const toggle = dock.querySelector('.toggle');
    const btns = [...dock.querySelectorAll('.btn')];
    let touched = false;
    const setOpen = open => {
      dock.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close contact options' : 'Contact us');
      btns.forEach(b => (b.tabIndex = open ? 0 : -1));
    };
    toggle.addEventListener('click', () => { touched = true; setOpen(!dock.classList.contains('open')); });
    dock.addEventListener('pointerdown', () => { touched = true; });
    document.addEventListener('pointerdown', e => { if (!e.composedPath().includes(dock)) setOpen(false); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && dock.classList.contains('open')) { setOpen(false); toggle.focus(); }
    });
    btns.forEach(b => b.addEventListener('click', e => {
      if (b.getAttribute('aria-disabled') === 'true') { e.preventDefault(); return; }
      setOpen(false);
    }));

    // Hidden while <html> has "roger-hide", or any class named in data-hide-on
    // (e.g. data-hide-on="loading details-open" for a loader or an open panel).
    const hideOn = ['roger-hide', ...String(cfg.hideOn || '').split(/\s+/).filter(Boolean)];
    const isHidden = () => hideOn.some(c => root.classList.contains(c));
    let shown = false, demoDone = false;
    const sync = () => {
      const hidden = isHidden();
      wrap.classList.toggle('hide', hidden);
      if (hidden) setOpen(false);
      // once, shortly after it first appears: open the contact button for a moment, then tuck it away
      if (shown && !hidden && !demoDone && cfg.demo !== 'false') {
        demoDone = true;
        setTimeout(() => {
          if (touched || document.hidden || isHidden()) return;
          setOpen(true);
          setTimeout(() => { if (!touched) setOpen(false); }, 2600);
        }, 1800);
      }
    };
    new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });

    const delay = Number(cfg.delay || 0);
    setTimeout(() => requestAnimationFrame(() => { wrap.classList.add('on'); shown = true; sync(); }), delay);
    sync();

    // Phone contact bar. A page that scrolls shows it the first time the visitor scrolls down;
    // a page that can't scroll shows it straight away. Once shown it stays.
    if (barHTML) {
      const mq = matchMedia(MOBILE);
      const bar = shadow.querySelector('.bar');
      const barLinks = [...bar.querySelectorAll('a')];
      barLinks.forEach(a => a.addEventListener('click', e => { if (a.getAttribute('aria-disabled') === 'true') e.preventDefault(); }));
      // Real refraction (Chromium only: Safari ignores SVG filters in backdrop-filter)
      if (/Chrome\/\d/.test(navigator.userAgent)) {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
        svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
        svg.setAttribute('aria-hidden', 'true');
        const REFRACT = 46, DEPTH = 20, SPREAD = 0.05;   // refraction 80, depth 20, dispersion 50
        const chan = (k, i) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${(REFRACT * (1 - SPREAD * i)).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="d${k}"/>
          <feColorMatrix in="d${k}" type="matrix" values="${k === 'r' ? '1 0 0 0 0' : '0 0 0 0 0'} ${k === 'g' ? '0 1 0 0 0' : '0 0 0 0 0'} ${k === 'b' ? '0 0 1 0 0' : '0 0 0 0 0'} 0 0 0 1 0" result="${k}"/>`;
        svg.innerHTML = `<defs><filter id="rw-glass" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
          <feImage id="rw-map" x="0" y="0" preserveAspectRatio="none" result="map"/>
          ${chan('r', 0)}${chan('g', 1)}${chan('b', 2)}
          <feBlend in="r" in2="g" mode="screen" result="rg"/>
          <feBlend in="rg" in2="b" mode="screen"/>
        </filter></defs>`;
        shadow.appendChild(svg);
        const filter = svg.querySelector('filter'), feImg = svg.querySelector('feImage');
        // displacement map: inside a band DEPTH px wide along the rounded edge, sample from further in,
        // strongest right at the rim, so the backdrop bends like it would through a thick lens
        const build = () => {
          const w = Math.round(bar.offsetWidth), h = Math.round(bar.offsetHeight);
          if (!w || !h) return;
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
          const r = h / 2, hx = w / 2 - r, hy = h / 2 - r;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2;
            const qx = Math.abs(px) - hx, qy = Math.abs(py) - hy;
            const ox = Math.max(qx, 0), oy = Math.max(qy, 0), ol = Math.hypot(ox, oy);
            const dist = r - (ol + Math.min(Math.max(qx, qy), 0));   // distance in from the edge
            let dx = 0, dy = 0;
            if (dist >= 0 && dist < DEPTH) {
              const t = 1 - dist / DEPTH, k = t * t;
              let nx = 0, ny = 0;
              if (ol > 0) { nx = (ox / ol) * Math.sign(px); ny = (oy / ol) * Math.sign(py); }
              else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
              dx = -nx * k; dy = -ny * k;
            }
            const i = (y * w + x) * 4;
            d[i] = 128 + dx * 127; d[i + 1] = 128 + dy * 127; d[i + 2] = 128; d[i + 3] = 255;
          }
          ctx.putImageData(img, 0, 0);
          for (const [el, a] of [[filter, { x: 0, y: 0, width: w, height: h }], [feImg, { width: w, height: h }]])
            for (const k in a) el.setAttribute(k, a[k]);
          feImg.setAttribute('href', c.toDataURL());
          bar.classList.add('lens');
        };
        new ResizeObserver(build).observe(bar);
      }

      let barOn = false;
      const apply = () => {
        const on = barOn && mq.matches;
        if (on) { setOpen(false); touched = true; }
        wrap.classList.toggle('bar-on', on);
        barLinks.forEach(a => (a.tabIndex = on ? 0 : -1));
        root.style.setProperty('--roger-strip', (on ? BAR_STRIP : STRIP) + 'px');
        root.classList.toggle('roger-bar', on);
      };
      const canScroll = () => {
        const el = document.scrollingElement || root;
        return el.scrollHeight > innerHeight + 40 && getComputedStyle(document.body).overflowY !== 'hidden' && getComputedStyle(root).overflowY !== 'hidden';
      };
      const show = () => { if (!barOn && mq.matches) { barOn = true; apply(); } };
      // no scrolling on this page: the bar is there from the start (no animation on first paint)
      const checkStatic = () => { if (!barOn && mq.matches && !canScroll()) show(); };
      checkStatic();
      addEventListener('load', checkStatic);
      // from here on, changes to the strip glide
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const t = root.style.transition;
        root.style.transition = (t ? t + ', ' : '') + '--roger-strip 0.6s cubic-bezier(0.32, 0.72, 0, 1)';
      }));
      addEventListener('scroll', () => { if (scrollY > 24 && !isHidden()) show(); }, { passive: true });
      mq.addEventListener('change', () => { checkStatic(); apply(); });
    }

    window.RogerWidgets = { open: () => setOpen(true), close: () => setOpen(false) };
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
