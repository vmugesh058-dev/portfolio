/* Monitor UI: the panel's own views drawn onto a canvas that becomes the
   texture on the 3D screen. Logical layout is 1200 x 750; the backing store
   is larger so the screen stays sharp when the monitor is big on a desktop. */

const WIDE = { w: 1200, h: 750 };
let Z = 1.2;    /* type scale over the 1200x750 layout below. It was 1.85, which drew
                   every string bigger than the space the layout gave it, so headings,
                   rail labels and list columns printed on top of each other. */
const NARROW = { w: 660, h: 412 };
const DPR = Math.min(3, Math.max(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));

const C = {
  page: '#eef1f6',
  surface: '#ffffff',
  rail: '#f5f7fb',
  ink: '#0d1524',
  ink2: '#344054',
  muted: '#697586',
  faint: '#98a2b3',
  line: '#e3e8f0',
  accent: '#2f6bff',
  accentSoft: '#e9f0ff',
  green: '#0e9f6e',
  greenSoft: '#e6f7ef',
  amber: '#b54708',
  amberSoft: '#fdf1e3',
  red: '#d92d20',
  redSoft: '#fdeceb',
  mono: '"DeskMono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  sans: '"DeskInter", -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
};

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function setFont(ctx, size, weight, mono) {
  ctx.font = (weight || 400) + ' ' + (size * Z).toFixed(1) + 'px ' + (mono ? C.mono : C.sans);
}

function txt(ctx, s, x, y, o) {
  o = o || {};
  setFont(ctx, o.size || 26, o.weight || 400, o.mono);
  ctx.fillStyle = o.color || C.ink;
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'alphabetic';
  if (o.spacing) {
    // letterSpacing is supported in current Chrome; harmless where it is not
    try { ctx.letterSpacing = o.spacing + 'px'; } catch (e) { }
  }
  const str = o.max ? clip(ctx, s, o.max) : s;
  ctx.fillText(str, x, y);
  try { ctx.letterSpacing = '0px'; } catch (e) { }
  return ctx.measureText(str).width;
}

function clip(ctx, s, max) {
  if (ctx.measureText(s).width <= max) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid) + '\u2026').width <= max) lo = mid; else hi = mid - 1;
  }
  return s.slice(0, lo).trimEnd() + '\u2026';
}

/* the view data carries small spans for status chips: keep the text and the tone */
const TONES = { g: 'green', a: 'amber', r: 'red', b: 'accent', q: 'amber' };
function cell(v) {
  if (v == null) return { text: '', tone: null };
  const m = /class="pill\s*([garbq])"/.exec(v);
  const text = String(v).replace(/<[^>]*>/g, '').trim();
  return { text: text, tone: m ? TONES[m[1]] : null };
}


/* the real local time, same format the scene already used. The colon blinks off
   the second hand: the page timer sets window.__colonOn once per second, so every
   clock on the page blinks together and none of them can drift. */
export const hhmm = () => {
  if (typeof window !== 'undefined' && window.__blankClock) return '--:--';
  const d = new Date();
  const sep = (typeof window !== 'undefined' && window.__colonOn === false) ? ' ' : ':';
  return String(d.getHours()).padStart(2, '0') + sep + String(d.getMinutes()).padStart(2, '0');
};

export class Screen {
  constructor(compact) {
    this.compact = !!compact;
    Z = this.compact ? 1.0 : 1.2;
    this.W = this.compact ? NARROW.w : WIDE.w;
    this.H = this.compact ? NARROW.h : WIDE.h;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(this.W * DPR);
    this.canvas.height = Math.round(this.H * DPR);
    this.ctx = this.canvas.getContext('2d');
    this.buf = document.createElement('canvas');
    this.buf.width = this.canvas.width;
    this.buf.height = this.canvas.height;
    this.bctx = this.buf.getContext('2d');
    this.panel = null;
    this.index = 0;
    this.fade = 1;
    this.dirty = true;
  }

  setCompact(c) {
    this.compact = !!c;
    Z = this.compact ? 1.0 : 1.2;
    this.W = this.compact ? NARROW.w : WIDE.w;
    this.H = this.compact ? NARROW.h : WIDE.h;
    this.canvas.width = Math.round(this.W * DPR);
    this.canvas.height = Math.round(this.H * DPR);
    this.buf.width = this.canvas.width;
    this.buf.height = this.canvas.height;
    this.paint(true);
  }

  setPanel(panel) {
    this.panel = panel;
    this.index = 0;
    this.paint(true);
  }

  setView(i, animate) {
    if (!this.panel) return;
    const n = this.panel.views.length;
    if (!n) return;
    i = ((i % n) + n) % n;
    if (i === this.index && !this.dirty) return;
    this.index = i;
    this.paint(true);   /* draw the whole frame now: a partial fade can leave the old view up */
  }

  /* Draw the current view into the buffer, then cross-fade it onto the texture
     canvas. The fade drives itself with rAF and always finishes on a clean frame:
     it used to composite the canvas onto itself and wait for the scene loop, which
     could stop halfway and leave the old text and the new text stacked. */
  paint(instant) {
    const b = this.bctx;
    b.setTransform(DPR, 0, 0, DPR, 0, 0);
    b.clearRect(0, 0, this.W, this.H);
    if (this.panel) this.drawView(b, this.panel.views[this.index], this.panel);
    const c = this.ctx;
    if (instant) {
      this.fade = 1;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.clearRect(0, 0, this.canvas.width, this.canvas.height);
      c.drawImage(this.buf, 0, 0);
      this.dirty = true;
      return;
    }
    if (!this.prev) this.prev = document.createElement('canvas');
    this.prev.width = this.canvas.width;
    this.prev.height = this.canvas.height;
    this.prev.getContext('2d').drawImage(this.canvas, 0, 0);
    this.fade = 0;
    this.dirty = true;
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const dur = 220;
    const step = () => {
      const k = Math.min(1, ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) / dur);
      const e = k * k * (3 - 2 * k);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.clearRect(0, 0, this.canvas.width, this.canvas.height);
      c.drawImage(this.prev, 0, 0);
      c.globalAlpha = e;
      c.drawImage(this.buf, 0, 0);
      c.globalAlpha = 1;
      this.dirty = true;
      if (k < 1) requestAnimationFrame(step);
      else {
        /* the last frame is the new view alone, never two frames blended */
        c.clearRect(0, 0, this.canvas.width, this.canvas.height);
        c.drawImage(this.buf, 0, 0);
        this.fade = 1;
        this.dirty = true;
      }
    };
    requestAnimationFrame(step);
  }

  /* kept for callers: the fade no longer depends on the scene loop */
  update(dt) { return false; }

  /* ---------------- the app UI ---------------- */
  drawView(ctx, view, panel) {
    /* for the row stills: a plain dark panel with no app content at all */
    if (typeof window !== 'undefined' && window.__blankScreen) {
      ctx.fillStyle = '#0b0f15'; ctx.fillRect(0, 0, this.W, this.H);
      return;
    }
    ctx.fillStyle = C.page;
    ctx.fillRect(0, 0, this.W, this.H);
    if (this.compact) this.drawCompact(ctx, view, panel);
    else { this.chrome(ctx, panel); this.rail(ctx, panel); this.body(ctx, view, panel); }
  }

  /* the same app, laid out for a small frame: the view list becomes a strip
     above the content, the type keeps its size and so reads bigger */
  drawCompact(ctx, view, panel) {
    const W = this.W, H = this.H;
    const ch = 56, sh = 48;
    ctx.fillStyle = C.surface;
    ctx.fillRect(0, 0, W, ch);
    ctx.fillStyle = C.line;
    ctx.fillRect(0, ch - 1, W, 1);
    ctx.fillStyle = C.accent;
    rr(ctx, 18, 14, 28, 28, 8); ctx.fill();
    txt(ctx, 'M', 32, 34, { size: 17, weight: 700, color: '#fff', align: 'center' });
    txt(ctx, 'mugi', 56, 35, { size: 19, weight: 700, color: C.ink });
    ctx.fillStyle = C.line; ctx.fillRect(112, 18, 1, 20);
    txt(ctx, panel.title, 126, 35, { size: 18, weight: 500, color: C.muted, max: W - 260 });
    setFont(ctx, 14, 600, true);
    const label = 'LIVE';
    const pw = ctx.measureText(label).width + 34;
    ctx.fillStyle = C.greenSoft;
    rr(ctx, W - 18 - pw, 16, pw, 25, 12); ctx.fill();
    ctx.fillStyle = C.green;
    ctx.beginPath(); ctx.arc(W - 18 - pw + 13, 28.5, 4, 0, Math.PI * 2); ctx.fill();
    txt(ctx, label, W - 18 - pw + 24, 33, { size: 13, weight: 600, mono: true, color: C.green });

    /* the view strip */
    ctx.fillStyle = C.rail;
    ctx.fillRect(0, ch, W, sh);
    ctx.fillStyle = C.line;
    ctx.fillRect(0, ch + sh - 1, W, 1);
    const n = panel.feats.length;
    txt(ctx, ('0' + (this.index + 1)).slice(-2), 20, ch + 31, { size: 15, weight: 600, mono: true, color: C.accent });
    txt(ctx, panel.feats[this.index] || '', 56, ch + 31, { size: 21, weight: 600, color: C.ink, max: W - 140 });
    txt(ctx, (this.index + 1) + ' / ' + n, W - 20, ch + 31, { size: 15, weight: 600, mono: true, color: C.faint, align: 'right' });

    const pad = 24, x = pad, w = W - pad * 2;
    const top = ch + sh;
    txt(ctx, view ? (view.head || '') : '', x, top + 50, { size: 33, weight: 700, color: C.ink, max: w - 10 });
    if (view && view.sub) txt(ctx, view.sub, x, top + 78, { size: 18, weight: 450, color: C.muted, max: w - 10 });
    if (view && view.tag) {
      setFont(ctx, 15, 600, true);
      const tw = ctx.measureText(view.tag).width + 26;
      ctx.fillStyle = C.accentSoft;
      rr(ctx, W - pad - tw, top + 22, tw, 28, 14); ctx.fill();
      txt(ctx, view.tag, W - pad - tw / 2, top + 41, { size: 14, weight: 600, mono: true, color: C.accent, align: 'center' });
    }
    ctx.fillStyle = C.line;
    ctx.fillRect(x, top + 96, w, 1);
    if (!view) return;
    this.kinds(ctx, this.trim(view), x, top + 118, w, H - top - 140);
  }

  /* fewer columns fit a small frame */
  trim(v) {
    if (v.kind !== 'table' || !v.cols || v.cols.length <= 3) return v;
    const keep = v.cols.length <= 4 ? 3 : 3;
    return Object.assign({}, v, {
      cols: v.cols.slice(0, keep),
      num: (v.num || []).filter(i => i < keep),
      rows: v.rows.map(r => r.slice(0, keep))
    });
  }

  chrome(ctx, panel) {
    const h = 74;
    const W = this.W;
    ctx.fillStyle = C.surface;
    ctx.fillRect(0, 0, W, h);
    ctx.fillStyle = C.line;
    ctx.fillRect(0, h - 1, W, 1);
    // app mark
    ctx.fillStyle = C.accent;
    rr(ctx, 26, 19, 36, 36, 10); ctx.fill();
    txt(ctx, 'M', 44, 45, { size: 21, weight: 700, color: '#fff', align: 'center' });
    txt(ctx, 'mugi', 76, 44, { size: 24, weight: 700, color: C.ink });
    ctx.fillStyle = C.line; ctx.fillRect(140, 26, 1, 24);
    txt(ctx, panel.title, 158, 44, { size: 23, weight: 500, color: C.muted, max: 460 });
    // right side: live pill and clock
    const label = 'LIVE';
    setFont(ctx, 18, 600, true);
    const pw = ctx.measureText(label).width + 46;
    const px = W - 34 - pw;
    ctx.fillStyle = C.greenSoft;
    rr(ctx, px, 22, pw, 32, 16); ctx.fill();
    ctx.fillStyle = C.green;
    ctx.beginPath(); ctx.arc(px + 17, 38, 5, 0, Math.PI * 2); ctx.fill();
    txt(ctx, label, px + 32, 45, { size: 17, weight: 600, mono: true, color: C.green });
    txt(ctx, hhmm(), px - 36, 44, { size: 21, weight: 500, mono: true, color: C.faint, align: 'right' });
  }

  rail(ctx, panel) {
    const w = 352;
    const W = this.W, H = this.H;
    ctx.fillStyle = C.rail;
    ctx.fillRect(0, 74, w, H - 74);
    ctx.fillStyle = C.line;
    ctx.fillRect(w - 1, 74, 1, H - 74);
    txt(ctx, 'VIEWS', 30, 122, { size: 16, weight: 600, mono: true, color: C.faint, spacing: 2.4 });
    const items = panel.feats;
    let y = 148;
    for (let i = 0; i < items.length; i++) {
      const on = i === this.index;
      const rowH = 66;
      if (on) {
        ctx.fillStyle = C.surface;
        rr(ctx, 14, y, w - 28, rowH - 8, 10); ctx.fill();
        ctx.fillStyle = C.accent;
        rr(ctx, 14, y + 12, 3, rowH - 32, 2); ctx.fill();
      }
      txt(ctx, ('0' + (i + 1)).slice(-2), 34, y + 34, {
        size: 18, weight: 600, mono: true, color: on ? C.accent : C.faint
      });
      txt(ctx, items[i], 74, y + 34, {
        size: 19, weight: on ? 600 : 450, color: on ? C.ink : C.muted, max: w - 96
      });
      y += rowH;
    }
  }

  body(ctx, v, panel) {
    if (!v) return;   /* a panel can be mounted before its views arrive */
    const W = this.W, H = this.H;
    const x = 352, pad = 34;
    const top = 74;
    // view header
    txt(ctx, v.head || '', x + pad, top + 76, { size: 42, weight: 700, color: C.ink, max: 520 });
    if (v.sub) txt(ctx, v.sub, x + pad, top + 112, { size: 22, weight: 450, color: C.muted, max: 460 });
    if (v.tag) {
      setFont(ctx, 19, 600, true);
      const tw = ctx.measureText(v.tag).width + 34;
      ctx.fillStyle = C.accentSoft;
      rr(ctx, W - pad - tw, top + 44, tw, 34, 17); ctx.fill();
      txt(ctx, v.tag, W - pad - tw / 2, top + 67, { size: 18, weight: 600, mono: true, color: C.accent, align: 'center' });
    }
    ctx.fillStyle = C.line;
    ctx.fillRect(x + pad, top + 138, W - x - pad * 2, 1);

    const cx = x + pad, cy = top + 168, cw = W - x - pad * 2, ch = H - cy - 40;
    if (v) this.kinds(ctx, v, cx, cy, cw, ch);
  }

  kinds(ctx, v, cx, cy, cw, ch) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 6, cy - 6, cw + 12, ch + 12);
    ctx.clip();
    this.kind(ctx, v, cx, cy, cw, ch);
    ctx.restore();
  }

  kind(ctx, v, cx, cy, cw, ch) {
    const kind = v.kind || 'table';
    if (kind === 'table') this.table(ctx, v, cx, cy, cw, ch);
    else if (kind === 'form') this.form(ctx, v, cx, cy, cw, ch);
    else if (kind === 'report') this.report(ctx, v, cx, cy, cw, ch);
    else if (kind === 'chat') this.chat(ctx, v, cx, cy, cw, ch);
    else if (kind === 'list') this.list(ctx, v, cx, cy, cw, ch);
    else if (kind === 'cards') this.cards(ctx, v, cx, cy, cw, ch);
    else if (kind === 'flow') this.flow(ctx, v, cx, cy, cw, ch);
    else if (kind === 'log') this.log(ctx, v, cx, cy, cw, ch);
    else if (kind === 'import') this.imp(ctx, v, cx, cy, cw, ch);
  }

  table(ctx, v, x, y, w, h) {
    const cols = v.cols || [], rows = v.rows || [];
    const n = cols.length;
    const num = v.num || [];
    // column x positions
    const firstW = Math.round(w * 0.24);
    const restW = (w - firstW) / Math.max(1, n - 1);
    const colX = [];
    for (let i = 0; i < n; i++) colX.push(i === 0 ? x : x + firstW + restW * (i - 1));
    // header
    ctx.fillStyle = C.page;
    rr(ctx, x, y, w, 40, 8); ctx.fill();
    for (let i = 0; i < n; i++) {
      const right = num.indexOf(i) >= 0;
      txt(ctx, String(cols[i]).toUpperCase(), right ? colX[i] + restW - 18 : colX[i] + 14, y + 26, {
        size: 16, weight: 600, mono: true, color: C.faint, align: right ? 'right' : 'left'
      });
    }
    const rowH = Math.min(52, (h - 56) / Math.max(1, rows.length));
    for (let r = 0; r < rows.length; r++) {
      const ry = y + 40 + rowH * r;
      if (r % 2 === 1) { ctx.fillStyle = 'rgba(240,243,249,.55)'; ctx.fillRect(x, ry, w, rowH); }
      for (let i = 0; i < n; i++) {
        const c = cell(rows[r][i]);
        const right = num.indexOf(i) >= 0;
        const bx = right ? colX[i] + restW - 18 : colX[i] + 14;
        if (c.tone) { this.pill(ctx, c.text, bx, ry + rowH / 2, right ? 'right' : 'left', c.tone); continue; }
        txt(ctx, c.text, bx, ry + rowH / 2 + 9, {
          size: 24, weight: i === 0 ? 600 : 450,
          color: i === 0 ? C.ink : C.ink2, mono: right,
          align: right ? 'right' : 'left', max: (i === 0 ? firstW : restW) - 30
        });
      }
      ctx.fillStyle = C.line;
      ctx.fillRect(x, ry + rowH, w, 1);
    }
  }

  pill(ctx, text, x, cy, align, tone) {
    const map = {
      green: [C.greenSoft, C.green], amber: [C.amberSoft, C.amber],
      red: [C.redSoft, C.red], accent: [C.accentSoft, C.accent]
    };
    const pair = map[tone] || map.accent;
    setFont(ctx, 18, 600, false);
    const tw = ctx.measureText(text).width + 26;
    const bx = align === 'right' ? x - tw : x;
    ctx.fillStyle = pair[0];
    rr(ctx, bx, cy - 17, tw, 34, 17); ctx.fill();
    txt(ctx, text, bx + tw / 2, cy + 6, { size: 18, weight: 600, color: pair[1], align: 'center' });
  }

  form(ctx, v, x, y, w, h) {
    const rows = v.fields || [];
    const rowH = Math.min(64, (h - 10) / Math.max(1, rows.length));
    for (let i = 0; i < rows.length; i++) {
      const ry = y + rowH * i;
      txt(ctx, String(rows[i][0]), x + 4, ry + rowH / 2 + 8, { size: 22, weight: 450, color: C.muted });
      const bx = x + w * 0.40, bw = w * 0.58;
      ctx.fillStyle = C.surface;
      rr(ctx, bx, ry + 6, bw, rowH - 16, 9); ctx.fill();
      ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      rr(ctx, bx + .5, ry + 6.5, bw - 1, rowH - 17, 9); ctx.stroke();
      const last = i === rows.length - 1;
      txt(ctx, String(rows[i][1]), bx + 16, ry + rowH / 2 + 9, {
        size: 24, weight: last ? 650 : 500, color: last ? C.accent : C.ink, max: bw - 32
      });
    }
  }

  report(ctx, v, x, y, w, h) {
    const kpis = v.kpis || [];
    const kw = (w - 24 * (kpis.length - 1)) / Math.max(1, kpis.length);
    for (let i = 0; i < kpis.length; i++) {
      const bx = x + i * (kw + 24);
      ctx.fillStyle = C.surface;
      rr(ctx, bx, y, kw, 108, 12); ctx.fill();
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; rr(ctx, bx + .5, y + .5, kw - 1, 107, 12); ctx.stroke();
      txt(ctx, String(kpis[i][0]).toUpperCase(), bx + 18, y + 34, { size: 16, weight: 600, mono: true, color: C.faint });
      txt(ctx, String(kpis[i][1]), bx + 18, y + 84, { size: 40, weight: 700, color: C.ink, mono: false });
    }
    const bars = v.bars || [];
    const by = y + 150, bh = h - 150;
    ctx.fillStyle = C.surface;
    rr(ctx, x, by, w, bh, 12); ctx.fill();
    const gap = 14, bw = (w - 48 - gap * (bars.length - 1)) / Math.max(1, bars.length);
    for (let i = 0; i < bars.length; i++) {
      const bh2 = (bh - 56) * (bars[i] / 100);
      const bx = x + 24 + i * (bw + gap);
      const last = i === bars.length - 1;
      ctx.fillStyle = last ? C.accent : '#dbe4f5';
      rr(ctx, bx, by + bh - 28 - bh2, bw, bh2, 5); ctx.fill();
    }
    ctx.fillStyle = C.line; ctx.fillRect(x + 24, by + bh - 28, w - 48, 1);
  }

  chat(ctx, v, x, y, w, h) {
    let cy = y + 6;
    const bubbles = v.bubbles || [];
    for (let i = 0; i < bubbles.length; i++) {
      const me = bubbles[i][0] === 'me';
      setFont(ctx, 25, 450, false);
      const maxW = w * 0.72;
      const words = String(bubbles[i][1]).split(' ');
      const lines = [];
      let line = '';
      for (const word of words) {
        const t = line ? line + ' ' + word : word;
        if (ctx.measureText(t).width > maxW - 40) { lines.push(line); line = word; } else line = t;
      }
      if (line) lines.push(line);
      const gapY = this.compact ? 10 : 18;
      const lineH = this.compact ? 32 : 36;
      const padY = this.compact ? 11 : 15;
      const bh = lines.length * lineH + padY * 2;
      const bw = Math.max.apply(null, lines.map(l => ctx.measureText(l).width)) + 40;
      if (cy + bh > y + h) break;   /* never cut a bubble at the screen's foot */
      const bx = me ? x + w - bw : x;
      ctx.fillStyle = me ? C.accent : C.surface;
      rr(ctx, bx, cy, bw, bh, 16); ctx.fill();
      if (!me) { ctx.strokeStyle = C.line; ctx.lineWidth = 1; rr(ctx, bx + .5, cy + .5, bw - 1, bh - 1, 16); ctx.stroke(); }
      for (let l = 0; l < lines.length; l++) {
        txt(ctx, lines[l], bx + 20, cy + padY + 15 + l * lineH, {
          size: 25, weight: 450, color: me ? '#ffffff' : C.ink
        });
      }
      cy += bh + gapY;
    }
  }

  list(ctx, v, x, y, w, h) {
    const rows = v.rows || [];
    let cy = y;
    const rowH = Math.min(74, (h - (v.answer ? 70 : 0)) / Math.max(1, rows.length));
    for (let i = 0; i < rows.length; i++) {
      if (i % 2 === 0) { ctx.fillStyle = C.surface; rr(ctx, x, cy, w, rowH - 6, 9); ctx.fill(); }
      const c0 = cell(rows[i][0]);
      const c1 = cell(rows[i][1]);
      const c2 = cell(rows[i][2]);
      txt(ctx, c0.text, x + 16, cy + rowH / 2 + 6, { size: 24, weight: 650, color: C.ink, max: w * 0.26 });
      txt(ctx, c1.text, x + w * 0.30, cy + rowH / 2 + 6, { size: 23, weight: 450, color: C.ink2, max: w * 0.42 });
      if (c2.tone) this.pill(ctx, c2.text, x + w - 16, cy + rowH / 2 - 3, 'right', c2.tone);
      else txt(ctx, c2.text, x + w - 16, cy + rowH / 2 + 6, { size: 22, weight: 500, color: C.muted, align: 'right', mono: true });
      cy += rowH;
    }
    if (v.answer) {
      ctx.fillStyle = C.accentSoft;
      rr(ctx, x, cy + 8, w, 62, 10); ctx.fill();
      txt(ctx, cell(v.answer).text, x + 18, cy + 48, { size: 24, weight: 550, color: C.accent, max: w - 36 });
    }
  }

  cards(ctx, v, x, y, w, h) {
    const cards = v.cards || [];
    const cols = 3, gap = 20;
    const cw = (w - gap * (cols - 1)) / cols;
    const chH = Math.min(150, (h - gap * Math.ceil(cards.length / cols)) / Math.max(1, Math.ceil(cards.length / cols)));
    for (let i = 0; i < cards.length; i++) {
      const bx = x + (i % cols) * (cw + gap);
      const by = y + Math.floor(i / cols) * (chH + gap);
      ctx.fillStyle = C.surface;
      rr(ctx, bx, by, cw, chH, 12); ctx.fill();
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; rr(ctx, bx + .5, by + .5, cw - 1, chH - 1, 12); ctx.stroke();
      ctx.fillStyle = C.accentSoft;
      rr(ctx, bx + 18, by + 20, 40, 40, 10); ctx.fill();
      txt(ctx, String(i + 1), bx + 38, by + 47, { size: 20, weight: 700, mono: true, color: C.accent, align: 'center' });
      txt(ctx, String(cards[i][0]), bx + 18, by + 96, { size: 27, weight: 650, color: C.ink, max: cw - 36 });
      txt(ctx, String(cards[i][1]), bx + 18, by + 124, { size: 21, weight: 450, color: C.muted, max: cw - 36 });
    }
  }

  flow(ctx, v, x, y, w, h) {
    const nodes = v.nodes || [];
    const n = nodes.length;
    const arrow = 34;
    const nw = (w - arrow * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const bx = x + i * (nw + arrow);
      ctx.fillStyle = i === 1 ? C.accent : C.surface;
      rr(ctx, bx, y + 10, nw, 150, 12); ctx.fill();
      if (i !== 1) { ctx.strokeStyle = C.line; ctx.lineWidth = 1; rr(ctx, bx + .5, y + 10.5, nw - 1, 149, 12); ctx.stroke(); }
      txt(ctx, String(nodes[i][0]), bx + 16, y + 62, {
        size: 25, weight: 650, color: i === 1 ? '#fff' : C.ink, max: nw - 32
      });
      txt(ctx, String(nodes[i][1]), bx + 16, y + 96, {
        size: 20, weight: 450, color: i === 1 ? 'rgba(255,255,255,.8)' : C.muted, max: nw - 32
      });
      if (i < n - 1) {
        ctx.strokeStyle = C.faint; ctx.lineWidth = 2;
        const ax = bx + nw + 8, ay = y + 85;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + arrow - 16, ay); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax + arrow - 18, ay - 5); ctx.lineTo(ax + arrow - 10, ay); ctx.lineTo(ax + arrow - 18, ay + 5); ctx.stroke();
      }
    }
    ctx.fillStyle = C.surface;
    rr(ctx, x, y + 190, w, h - 200, 12); ctx.fill();
    ctx.strokeStyle = C.line; rr(ctx, x + .5, y + 190.5, w - 1, h - 201, 12); ctx.stroke();
    const lines = ['Each step names the tool it may use.', 'A handoff carries the fields and the link.', 'A step that fails stops the run and says so.'];
    for (let i = 0; i < lines.length; i++) {
      ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(x + 26, y + 226 + i * 40, 4, 0, Math.PI * 2); ctx.fill();
      txt(ctx, lines[i], x + 44, y + 234 + i * 40, { size: 23, weight: 450, color: C.ink2 });
    }
  }

  log(ctx, v, x, y, w, h) {
    const rows = v.log || [];
    ctx.fillStyle = '#0f1729';
    rr(ctx, x, y, w, Math.min(h, 96 + rows.length * 46), 12); ctx.fill();
    const rowH = 46;
    for (let i = 0; i < rows.length; i++) {
      const ry = y + 26 + i * rowH;
      txt(ctx, String(rows[i][0]), x + 22, ry + 18, { size: 21, weight: 500, mono: true, color: '#7f8ea8' });
      txt(ctx, String(rows[i][1]), x + 92, ry + 18, { size: 22, weight: 450, mono: true, color: '#dfe7f5', max: w - 120 });
    }
  }

  imp(ctx, v, x, y, w, h) {
    const steps = v.steps || [];
    const sw = (w - 24 * (steps.length - 1)) / Math.max(1, steps.length);
    for (let i = 0; i < steps.length; i++) {
      const bx = x + i * (sw + 24);
      const done = steps[i][1] === 2, now = steps[i][1] === 1;
      ctx.fillStyle = done ? C.greenSoft : now ? C.accentSoft : C.surface;
      rr(ctx, bx, y, sw, 74, 10); ctx.fill();
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; rr(ctx, bx + .5, y + .5, sw - 1, 73, 10); ctx.stroke();
      ctx.fillStyle = done ? C.green : now ? C.accent : C.faint;
      ctx.beginPath(); ctx.arc(bx + 24, y + 37, 7, 0, Math.PI * 2); ctx.fill();
      txt(ctx, String(steps[i][0]), bx + 44, y + 44, {
        size: 23, weight: 600, color: done ? C.green : now ? C.accent : C.muted, max: sw - 60
      });
    }
    const rows = v.log || [];
    ctx.fillStyle = C.surface;
    rr(ctx, x, y + 96, w, Math.min(h - 96, 40 + rows.length * 44), 12); ctx.fill();
    for (let i = 0; i < rows.length; i++) {
      const ry = y + 126 + i * 44;
      txt(ctx, String(rows[i][0]), x + 20, ry + 16, { size: 20, weight: 600, mono: true, color: C.accent });
      txt(ctx, String(rows[i][1]), x + 58, ry + 16, { size: 22, weight: 450, color: C.ink2, max: w - 90 });
    }
  }
}
