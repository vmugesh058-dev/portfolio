/* Entry for the lazy-loaded 3D chunk: one renderer, one scene, mounted into a
   host element, driven by the panel that is open. */

import { Screen, hhmm } from './ui.js';
import { DeskScene } from './scene.js';

let fontsPromise = null;

function loadFonts() {
  if (fontsPromise) return fontsPromise;
  const faces = [
    ['DeskInter', 'assets/inter.woff2'],
    ['DeskMono', 'assets/jetbrains-mono.woff2']
  ];
  if (!window.FontFace || !document.fonts) return (fontsPromise = Promise.resolve());
  fontsPromise = Promise.all(faces.map(([name, url]) =>
    new FontFace(name, 'url(' + url + ')', { weight: '100 900' })
      .load()
      .then(f => { document.fonts.add(f); })
      .catch(() => null)
  ));
  return fontsPromise;
}

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext &&
      (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

export async function init(opts) {
  let host = opts.host;
  if (!host || !webglOK()) return null;

  await loadFonts();

  let compact = !!opts.compact;
  /* a coarse pointer or a narrow window means a phone GPU: same look, cheaper path */
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
  const mobile = coarse || window.innerWidth <= 860;
  const screen = new Screen(compact);
  screen.setPanel(opts.panel || { title: '', feats: [], views: [] });

  let scene;
  try {
    scene = new DeskScene(screen.canvas, { mobile });
  } catch (e) {
    return null;
  }

  const canvas = scene.canvas;
  canvas.className = 'pp3d-webgl';
  host.appendChild(canvas);

  let visible = false;
  let raf = 0;
  let last = 0;
  let pr = 1;
  let frames = 0, slow = 0, fast = 0;
  let advanceTimer = 0;
  let index = 0;
  let autoOn = true;

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.reduceMotion = reduce;

  function sizeTo() {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    pr = Math.min(dpr, mobile ? 1.5 : 2);
    const maxPixels = mobile ? 1.15e6 : 3.4e6;
    if (w * h * pr * pr > maxPixels) pr = Math.max(1, Math.sqrt(maxPixels / (w * h)));
    scene.setSize(w, h, pr);
  }

  sizeTo();
  const ro = window.ResizeObserver ? new ResizeObserver(() => sizeTo()) : null;
  if (ro) ro.observe(host);
  window.addEventListener('resize', sizeTo, { passive: true });

  /* ?fps=1 shows a small readout of the measured frame rate, for a real device */
  const fpsOn = /[?&]fps=1/.test(location.search);
  let fpsEl = null, fpsN = 0, fpsLast = 0;
  if (fpsOn) {
    fpsEl = document.createElement('div');
    fpsEl.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:99999;background:rgba(0,0,0,.72);color:#5cf07a;' +
      'font:600 13px ui-monospace,monospace;padding:7px 10px;border-radius:7px;pointer-events:none;letter-spacing:.04em';
    fpsEl.textContent = 'fps ...';
    document.body.appendChild(fpsEl);
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!visible || document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    scene.update(dt);
    if (screen.update(dt)) scene.setScreenTextureDirty();

    if (autoOn && !reduce && opts.auto !== false) {
      advanceTimer += dt;
      const hold = 6.4;
      if (advanceTimer > hold) { advanceTimer = 0; setView(index + 1, true); }
    }
    scene.render();

    if (fpsOn && fpsEl) {
      /* real elapsed time, not the clamped simulation dt, so slow frames read honestly */
      if (!fpsLast) fpsLast = now;
      fpsN++;
      const span = now - fpsLast;
      if (span >= 1000) {
        const fps = (fpsN - 1) * 1000 / span;
        fpsEl.textContent = 'fps ' + fps.toFixed(0) + ' · ' + (span / Math.max(1, fpsN - 1)).toFixed(1) + 'ms';
        fpsN = 0; fpsLast = now;
      }
    }

    /* drop resolution rather than frames if the device is struggling */
    frames++;
    if (frames > 30) {
      if (dt > 0.028) { slow++; fast = 0; } else { fast++; slow = 0; }
      if (slow > 45 && pr > 1) { pr = Math.max(1, pr - 0.35); scene.setSize(host.clientWidth, host.clientHeight, pr); slow = 0; }
      frames = 0;
    }
  }

  function setView(i, fromAuto) {
    const views = (opts.panel && opts.panel.views) || [];
    if (!views.length) return;
    index = ((i % views.length) + views.length) % views.length;
    if (!fromAuto) advanceTimer = 0;
    screen.setView(index, true);
    scene.setScreenTextureDirty();
    if (scene.setVantage) scene.setVantage(index, false);
    if (opts.onView) opts.onView(index);
  }

  function setPanel(panel) {
    opts.panel = panel;
    ((panel && panel.views) || []).forEach(v => { if (v && v.clock) v.tag = hhmm(); });
    index = 0;
    advanceTimer = 0;
    screen.setPanel(panel);
    scene.setScreenTextureDirty();
  }

  function show() {
    if (visible) return;
    visible = true;
    last = performance.now();
    canvas.classList.add('on');
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function hide() {
    visible = false;
  }

  function destroy() {
    visible = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (ro) ro.disconnect();
    window.removeEventListener('resize', sizeTo);
    scene.dispose();
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  }

  raf = requestAnimationFrame(tick);
  /* first frame before the panel opens, so the still can cross-fade to it */
  visible = true;
  scene.render();
  visible = false;

  const api = {
    ok: true, show, hide, setView, setPanel, setCompact, destroy,
    setHost(el) {
      if (!el) return;
      host = el;
      host.appendChild(canvas);
      if (ro) { ro.disconnect(); ro.observe(host); }
      sizeTo();
    },
    probe(nx, ny) { return scene.probe(nx, ny); },
    stats() { return scene.stats(); },
    screenQuad() { return scene.screenQuad(); },
    tickClock() {
      const t = hhmm();
      const views = (opts.panel && opts.panel.views) || [];
      let changed = false;
      views.forEach(v => { if (v && v.clock) { v.tag = t; changed = true; } });
      if (changed) { screen.dirty = true; screen.setView(index, true); scene.setScreenTextureDirty(); }
      scene.tickClock();
    },
    dimScreen(on) { scene.dimScreen(on); },
    setCam(o) { scene.override = o; scene.setSize(host.clientWidth, host.clientHeight, pr); },
    get index() { return index; },
    canvas
  };
  if (window.__DESK_DEBUG) window.__desk = api;
  return api;

  function setCompact(c) {
    if (c === compact) return;
    compact = c;
    screen.setCompact(c);
    scene.setScreenTextureDirty();
  }
}
