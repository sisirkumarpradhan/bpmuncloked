// Blueprint BPM kit — crisp SaaS / architectural / BPMN 2.0 motion graphics (1080x1920).
// Every component is guarded against NaN/negative radii and designed to stay above the caption pill (y = 1665).
import { ctx, W, H, TAU, clamp, lerp, eo, eob } from './lib.js';
export { ctx, W, H, TAU } from './lib.js';

export const P = {
  bg: '#F4F7FB',
  bgDark: '#0F172A',
  card: '#FFFFFF',
  cardDark: '#1E293B',
  grid: '#CBD5E1',
  ink: '#0F172A',
  inkDark: '#F8FAFC',
  muted: '#475569',
  subtle: '#94A3B8',
  border: '#CBD5E1',
  borderDark: '#334155',
  blue: '#2563EB',
  blueSoft: '#EFF6FF',
  cyan: '#0EA5E9',
  cyanSoft: '#E0F2FE',
  emerald: '#10B981',
  emeraldSoft: '#ECFDF5',
  amber: '#F59E0B',
  amberSoft: '#FFFBEB',
  rose: '#E11D48',
  roseSoft: '#FFF1F2',
  violet: '#7C3AED',
  violetSoft: '#F5F3FF',
  white: '#FFFFFF',
};

function fitFont(text, maxW, startSize, weight = 800, minSize = 18) {
  let fs = startSize;
  ctx.font = `${weight} ${fs}px Inter`;
  while (ctx.measureText(text).width > maxW && fs > minSize) {
    fs -= 2;
    ctx.font = `${weight} ${fs}px Inter`;
  }
  return fs;
}

/** Precision dot-grid SaaS backdrop (light or dark) with subtle ambient glow. */
export function studioBg(t = 0, dark = false) {
  ctx.fillStyle = dark ? P.bgDark : P.bg;
  ctx.fillRect(-300, -300, W + 600, H + 600);
  const gx = 540 + Math.sin(t * 0.4) * 50;
  const gr = ctx.createRadialGradient(gx, 280, 40, 540, 620, 1020);
  if (dark) {
    gr.addColorStop(0, 'rgba(37,99,235,0.24)');
    gr.addColorStop(0.55, 'rgba(14,165,233,0.08)');
    gr.addColorStop(1, 'rgba(15,23,42,0)');
  } else {
    gr.addColorStop(0, 'rgba(56,189,248,0.16)');
    gr.addColorStop(0.5, 'rgba(37,99,235,0.06)');
    gr.addColorStop(1, 'rgba(244,247,251,0)');
  }
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = dark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.22)';
  const step = 48;
  for (let y = 36; y < H; y += step) {
    for (let x = 36; x < W; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, TAU);
      ctx.fill();
    }
  }
}

/** Top section header: crisp pill tag + bold headline (safe zone y 130..310). */
export function header(tag, title, enter = 1, accent = P.blue, dark = false) {
  const e = clamp(enter);
  const yOff = lerp(-24, 0, eo(e));
  ctx.save();
  ctx.translate(540, 225 + yOff);
  ctx.globalAlpha = clamp(e * 1.4);

  if (tag) {
    fitFont(tag, 520, 26, 800, 18);
    const tw = ctx.measureText(tag).width + 44;
    ctx.fillStyle = dark ? '#1E293B' : '#FFFFFF';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(15,23,42,0.08)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -98, tw, 46, 23);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = dark ? '#38BDF8' : accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 0, -74);
  }

  fitFont(title, 940, 56, 900, 32);
  ctx.fillStyle = dark ? P.inkDark : P.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 0, -6);
  ctx.restore();
}

/** Subtle channel chrome: top-right @BPMUnlocked watermark + optional top-left pillar badge. */
export function channelChrome(pillarLabel = '', showPillar = false, dark = false) {
  ctx.save();
  ctx.font = '700 24px Inter';
  ctx.textBaseline = 'middle';

  // Top-right @BPMUnlocked pill
  const handle = '@BPMUnlocked';
  const hw = ctx.measureText(handle).width + 32;
  ctx.fillStyle = dark ? 'rgba(30,41,59,0.82)' : 'rgba(255,255,255,0.86)';
  ctx.strokeStyle = dark ? 'rgba(148,163,184,0.35)' : 'rgba(148,163,184,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(W - 48 - hw, 62, hw, 42, 21);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = dark ? '#CBD5E1' : '#334155';
  ctx.textAlign = 'right';
  ctx.fillText(handle, W - 48 - 16, 84);

  // Optional top-left pillar pill
  if (showPillar && pillarLabel) {
    const pw = ctx.measureText(pillarLabel).width + 32;
    ctx.fillStyle = P.blue;
    ctx.beginPath();
    ctx.roundRect(48, 62, pw, 42, 21);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(pillarLabel, 64, 84);
  }
  ctx.restore();
}

/** Floating UI toolbar chrome above a diagram canvas. */
export function toolbar(filename = 'process.bpmn', statusText = 'LIVE', accent = P.blue, dark = false, y = 305) {
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.08)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = dark ? P.cardDark : '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(48, y, 984, 68, 18);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = dark ? P.borderDark : '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(84, y + 34, 8, 0, TAU);
  ctx.fill();

  ctx.fillStyle = dark ? P.inkDark : P.ink;
  ctx.font = '800 24px Inter';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(filename, 106, y + 35);

  const bw = Math.max(120, ctx.measureText(statusText).width + 36);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(1014 - bw, y + 14, bw, 40, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 20px Inter';
  ctx.textAlign = 'center';
  ctx.fillText(statusText, 1014 - bw / 2, y + 35);
  ctx.restore();
}

/** Small rotating gear icon for Service Tasks or engine diagrams. */
export function gear(cx, cy, r, teeth = 8, rot = 0, color = P.blue) {
  const rad = Math.max(2, r);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * TAU;
    const a1 = a0 + (0.28 / teeth) * TAU;
    const a2 = a0 + (0.5 / teeth) * TAU;
    const a3 = a0 + (0.78 / teeth) * TAU;
    const ri = rad * 0.72;
    if (i === 0) ctx.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
    ctx.lineTo(Math.cos(a1) * rad, Math.sin(a1) * rad);
    ctx.lineTo(Math.cos(a2) * rad, Math.sin(a2) * rad);
    ctx.lineTo(Math.cos(a3) * ri, Math.sin(a3) * ri);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, rad * 0.34), 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Single horizontal BPMN 2.0 Pool with N horizontal Swimlanes. Returns lane center Y array. */
export function pool(x, y, w, h, title, lanes = [], enter = 1, dark = false) {
  const e = clamp(enter);
  const hdrW = 54;
  const laneHdrW = 50;
  const n = Math.max(1, lanes.length);
  const laneH = h / n;
  const cys = [];

  ctx.save();
  ctx.globalAlpha = clamp(e * 1.4);
  ctx.shadowColor = 'rgba(15,23,42,0.09)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = dark ? '#162032' : '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = dark ? '#475569' : '#334155';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Pool header strip
  ctx.fillStyle = dark ? '#1E293B' : '#0F172A';
  ctx.beginPath();
  ctx.roundRect(x, y, hdrW, h, [16, 0, 0, 16]);
  ctx.fill();
  ctx.save();
  ctx.translate(x + hdrW / 2, y + h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#FFFFFF';
  fitFont(title, h - 40, 24, 900, 16);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 0, 1);
  ctx.restore();

  for (let i = 0; i < n; i++) {
    const ly = y + i * laneH;
    cys.push(ly + laneH * 0.5);
    if (i > 0) {
      ctx.strokeStyle = dark ? '#334155' : '#CBD5E1';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + hdrW, ly);
      ctx.lineTo(x + w, ly);
      ctx.stroke();
    }
    // Lane label strip
    ctx.fillStyle = dark ? '#1B283C' : '#F8FAFC';
    ctx.fillRect(x + hdrW, ly + 2, laneHdrW, laneH - 4);
    ctx.strokeStyle = dark ? '#334155' : '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + hdrW + laneHdrW, ly);
    ctx.lineTo(x + hdrW + laneHdrW, ly + laneH);
    ctx.stroke();

    ctx.save();
    ctx.translate(x + hdrW + laneHdrW / 2, ly + laneH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = dark ? '#94A3B8' : '#334155';
    fitFont(String(lanes[i] || ''), laneH - 28, 22, 800, 15);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(lanes[i] || ''), 0, 1);
    ctx.restore();
  }
  ctx.restore();
  return cys;
}

/** BPMN Start Event (thin border circle). */
export function startEvent(cx, cy, r = 28, p = 1, col = P.emerald) {
  const s = eob(clamp(p));
  if (s <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = col;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, r), 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(-r * 0.25, -r * 0.36);
  ctx.lineTo(r * 0.42, 0);
  ctx.lineTo(-r * 0.25, r * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** BPMN End Event (thick border circle). */
export function endEvent(cx, cy, r = 28, p = 1, col = P.ink) {
  const s = eob(clamp(p));
  if (s <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = col;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, r), 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** BPMN Task node: kind = 'plain' | 'user' | 'service' | 'ai' | 'warn'. */
export function task(x, y, w, h, lines = [], kind = 'plain', p = 1, active = 0, accent = P.blue, t = 0) {
  const s = eob(clamp(p));
  if (s <= 0.01) return;
  const cx = x + w / 2, cy = y + h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  if (active > 0) {
    ctx.shadowColor = accent;
    ctx.shadowBlur = 24 * clamp(active);
  } else {
    ctx.shadowColor = 'rgba(15,23,42,0.08)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
  }
  ctx.fillStyle = active > 0.2 ? (kind === 'warn' ? P.amberSoft : P.blueSoft) : '#FFFFFF';
  ctx.strokeStyle = active > 0.2 ? accent : P.ink;
  ctx.lineWidth = active > 0.2 ? 4 : 3;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 16);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  // Top-left BPMN marker icon
  const ix = -w / 2 + 24, iy = -h / 2 + 22;
  if (kind === 'user') {
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(ix, iy - 4, 6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(ix, iy + 11, 10, Math.PI, TAU); ctx.fill();
  } else if (kind === 'service') {
    gear(ix + 2, iy + 2, 11, 7, t * 2.1, accent);
    gear(ix + 16, iy + 12, 8, 6, -t * 2.6, P.cyan);
  } else if (kind === 'ai') {
    ctx.fillStyle = P.violet;
    ctx.beginPath();
    ctx.moveTo(ix, iy - 10);
    ctx.lineTo(ix + 4, iy - 3);
    ctx.lineTo(ix + 11, iy);
    ctx.lineTo(ix + 4, iy + 3);
    ctx.lineTo(ix, iy + 10);
    ctx.lineTo(ix - 4, iy + 3);
    ctx.lineTo(ix - 11, iy);
    ctx.lineTo(ix - 4, iy - 3);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'warn') {
    ctx.fillStyle = P.amber;
    ctx.beginPath();
    ctx.moveTo(ix, iy - 9);
    ctx.lineTo(ix + 10, iy + 8);
    ctx.lineTo(ix - 10, iy + 8);
    ctx.closePath();
    ctx.fill();
  }

  const arr = Array.isArray(lines) ? lines : [String(lines)];
  const startY = arr.length === 1 ? 6 : -8;
  ctx.fillStyle = P.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  arr.forEach((ln, i) => {
    fitFont(ln, w - 26, 24, 800, 15);
    ctx.fillText(ln, 0, startY + i * 28);
  });
  ctx.restore();
}

/** BPMN Gateway diamond with symbol ('X', '+', 'O', 'AI'). */
export function gateway(cx, cy, r = 50, sym = 'X', label = '', p = 1, active = 0, col = P.amber) {
  const s = eob(clamp(p));
  if (s <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (active > 0) {
    ctx.shadowColor = col;
    ctx.shadowBlur = 24 * clamp(active);
  }
  ctx.fillStyle = active > 0.2 ? P.amberSoft : '#FFFFFF';
  ctx.strokeStyle = active > 0.2 ? col : P.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();

  ctx.fillStyle = active > 0.2 ? col : P.ink;
  fitFont(sym, r * 1.1, sym.length > 1 ? 26 : 38, 900, 18);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sym, 0, 2);

  if (label) {
    ctx.font = '800 20px Inter';
    const lw = ctx.measureText(label).width + 18;
    const ly = -r - 24;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = active > 0.2 ? col : P.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-lw / 2, ly - 14, lw, 28, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = P.ink;
    ctx.fillText(label, 0, ly + 1);
  }
  ctx.restore();
}

/** Orthogonal sequence/message flow with draw-on progress, arrowhead, optional label, and glowing token. */
export function flow(pts, p = 1, col = P.ink, label = '', lx = 0, ly = 0, dashed = false, tokenT = -1) {
  if (!pts || pts.length < 2 || p <= 0.01) return;
  const segLens = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    segLens.push(l);
    total += l;
  }
  if (total < 1) return;

  const target = total * clamp(p);
  let acc = 0;
  let endX = pts[0][0], endY = pts[0][1], dirX = 1, dirY = 0;

  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dashed) ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < segLens.length; i++) {
    const l = segLens[i];
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (acc + l <= target) {
      ctx.lineTo(x1, y1);
      endX = x1; endY = y1;
      dirX = (x1 - x0) / (l || 1); dirY = (y1 - y0) / (l || 1);
      acc += l;
    } else {
      const f = clamp((target - acc) / (l || 1));
      endX = lerp(x0, x1, f); endY = lerp(y0, y1, f);
      dirX = (x1 - x0) / (l || 1); dirY = (y1 - y0) / (l || 1);
      ctx.lineTo(endX, endY);
      break;
    }
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Arrowhead
  const ang = Math.atan2(dirY, dirX);
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(endX, endY);
  ctx.lineTo(endX - Math.cos(ang - 0.45) * 16, endY - Math.sin(ang - 0.45) * 16);
  ctx.lineTo(endX - Math.cos(ang + 0.45) * 16, endY - Math.sin(ang + 0.45) * 16);
  ctx.closePath();
  ctx.fill();

  if (label && p > 0.7) {
    ctx.font = '800 20px Inter';
    const tw = ctx.measureText(label).width + 20;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(lx - tw / 2, ly - 15, tw, 30, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, lx, ly + 1);
  }

  // Animated traveling data token
  if (tokenT >= 0 && tokenT <= 1) {
    let rem = total * tokenT;
    let tx = pts[0][0], ty = pts[0][1];
    for (let i = 0; i < segLens.length; i++) {
      if (rem <= segLens[i]) {
        const f = rem / (segLens[i] || 1);
        tx = lerp(pts[i][0], pts[i + 1][0], f);
        ty = lerp(pts[i][1], pts[i + 1][1], f);
        break;
      }
      rem -= segLens[i];
      tx = pts[i + 1][0]; ty = pts[i + 1][1];
    }
    ctx.shadowColor = P.cyan;
    ctx.shadowBlur = 18;
    ctx.fillStyle = P.cyan;
    ctx.beginPath();
    ctx.arc(tx, ty, 10, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(tx, ty, 4.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Clean floating SaaS card with colored top/left accent bar. */
export function card(x, y, w, h, title, subtitle = '', accent = P.blue, enter = 1, dark = false) {
  const e = clamp(enter);
  if (e <= 0.01) return;
  const dy = lerp(24, 0, eo(e));
  ctx.save();
  ctx.globalAlpha = clamp(e * 1.4);
  ctx.translate(0, dy);
  ctx.shadowColor = 'rgba(15,23,42,0.10)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = dark ? P.cardDark : '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 20);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = dark ? P.borderDark : '#E2E8F0';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Left accent bar
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(x + 16, y + 20, 8, Math.max(16, h - 40), 4);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  fitFont(title, w - 64, 30, 900, 18);
  ctx.fillStyle = dark ? P.inkDark : P.ink;
  ctx.fillText(title, x + 42, subtitle ? y + h * 0.37 : y + h * 0.5);

  if (subtitle) {
    fitFont(subtitle, w - 64, 22, 700, 16);
    ctx.fillStyle = dark ? '#94A3B8' : P.muted;
    ctx.fillText(subtitle, x + 42, y + h * 0.68);
  }
  ctx.restore();
}

/** Executive KPI metric tile. */
export function kpiCard(x, y, w, h, value, label, delta = '', accent = P.blue, enter = 1, dark = false) {
  const s = eob(clamp(enter));
  if (s <= 0.01) return;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(15,23,42,0.10)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = dark ? P.cardDark : '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitFont(value, w - 32, 66, 900, 30);
  ctx.fillStyle = accent;
  ctx.fillText(value, 0, -h * 0.12);

  fitFont(label, w - 32, 24, 800, 16);
  ctx.fillStyle = dark ? P.inkDark : P.ink;
  ctx.fillText(label, 0, h * 0.18);

  if (delta) {
    fitFont(delta, w - 36, 20, 800, 14);
    ctx.fillStyle = P.emerald;
    ctx.fillText(delta, 0, h * 0.36);
  }
  ctx.restore();
}

/** Animated horizontal bar chart (bars: [{label, value: 0..100, text, color}]). */
export function barChart(x, y, w, h, bars = [], p = 1, dark = false) {
  const n = Math.max(1, bars.length);
  const rowH = h / n;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.08)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = dark ? P.cardDark : '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = dark ? P.borderDark : '#E2E8F0';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  bars.forEach((b, i) => {
    const ry = y + i * rowH;
    const bp = eo(clamp((p - i * 0.12) / 0.7));
    const maxBarW = w - 80;
    const val = clamp((b.value || 0) / 100);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    fitFont(String(b.label || ''), w - 180, 24, 800, 16);
    ctx.fillStyle = dark ? P.inkDark : P.ink;
    ctx.fillText(String(b.label || ''), x + 40, ry + rowH * 0.34);

    if (b.text) {
      ctx.textAlign = 'right';
      fitFont(String(b.text), 180, 24, 900, 16);
      ctx.fillStyle = b.color || P.blue;
      ctx.fillText(String(b.text), x + w - 40, ry + rowH * 0.34);
    }

    ctx.fillStyle = dark ? '#334155' : '#E2E8F0';
    ctx.beginPath();
    ctx.roundRect(x + 40, ry + rowH * 0.56, maxBarW, 24, 12);
    ctx.fill();

    const fw = Math.max(12, maxBarW * val * bp);
    ctx.fillStyle = b.color || P.blue;
    ctx.beginPath();
    ctx.roundRect(x + 40, ry + rowH * 0.56, fw, 24, 12);
    ctx.fill();
  });
  ctx.restore();
}

/** Stacked architecture layers (great for SAP Signavio, AI agent stack, ERP integration). */
export function stackLayers(x, y, w, layers = [], p = 1, dark = false) {
  const gap = 22;
  const h = 112;
  layers.forEach((ly, i) => {
    const e = eo(clamp((p - i * 0.14) / 0.55));
    const cy = y + i * (h + gap);
    card(x, cy, w, h, ly.title || '', ly.sub || '', ly.color || P.blue, e, dark);
    if (i < layers.length - 1 && e > 0.65) {
      ctx.save();
      ctx.fillStyle = ly.color || P.blue;
      ctx.beginPath();
      ctx.moveTo(x + w / 2 - 12, cy + h + 4);
      ctx.lineTo(x + w / 2 + 12, cy + h + 4);
      ctx.lineTo(x + w / 2, cy + h + gap - 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  });
}

/** Side-by-side comparison cards (Before / After or Old / New). */
export function compareSplit(y, h, leftTitle, leftItems, rightTitle, rightItems, p = 1, dark = false) {
  const w = 472;
  const panels = [
    { x: 48, title: leftTitle, items: leftItems || [], accent: P.rose, soft: P.roseSoft, prog: clamp(p * 1.4) },
    { x: 560, title: rightTitle, items: rightItems || [], accent: P.emerald, soft: P.emeraldSoft, prog: clamp((p - 0.18) * 1.4) },
  ];
  panels.forEach((pn) => {
    const e = eo(pn.prog);
    ctx.save();
    ctx.globalAlpha = clamp(e * 1.4);
    ctx.shadowColor = 'rgba(15,23,42,0.09)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = dark ? P.cardDark : '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(pn.x, y, w, h, 22);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = pn.accent;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.fillStyle = pn.accent;
    ctx.beginPath();
    ctx.roundRect(pn.x, y, w, 72, [20, 20, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitFont(pn.title, w - 36, 28, 900, 18);
    ctx.fillText(pn.title, pn.x + w / 2, y + 37);

    const step = (h - 104) / Math.max(1, pn.items.length);
    pn.items.forEach((txt, i) => {
      const iy = y + 102 + i * step + step * 0.35;
      ctx.fillStyle = pn.accent;
      ctx.beginPath();
      ctx.arc(pn.x + 32, iy, 8, 0, TAU);
      ctx.fill();
      ctx.textAlign = 'left';
      fitFont(String(txt), w - 68, 23, 800, 15);
      ctx.fillStyle = dark ? P.inkDark : P.ink;
      ctx.fillText(String(txt), pn.x + 54, iy + 1);
    });
    ctx.restore();
  });
}

/** Structured checklist card with animated emerald checkmarks. */
export function checklist(x, y, w, items = [], p = 1, dark = false) {
  const rowH = 92;
  const h = items.length * rowH + 34;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.09)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = dark ? P.cardDark : '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = dark ? P.borderDark : '#E2E8F0';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  items.forEach((txt, i) => {
    const ry = y + 20 + i * rowH + rowH * 0.45;
    const ok = clamp((p - i * 0.16) / 0.25);
    ctx.fillStyle = ok > 0.3 ? P.emerald : (dark ? '#334155' : '#E2E8F0');
    ctx.beginPath();
    ctx.arc(x + 48, ry, 20, 0, TAU);
    ctx.fill();
    if (ok > 0.3) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x + 39, ry);
      ctx.lineTo(x + 46, ry + 8);
      ctx.lineTo(x + 58, ry - 7);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    fitFont(String(txt), w - 110, 26, 800, 16);
    ctx.fillStyle = dark ? P.inkDark : P.ink;
    ctx.fillText(String(txt), x + 84, ry + 1);
  });
  ctx.restore();
}

/** Dark slate XML / JSON / Prompt inspector panel. */
export function codeBox(x, y, w, h, title, lines = [], p = 1) {
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.22)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Window bar
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 58, [20, 20, 0, 0]);
  ctx.fill();
  ['#EF4444', '#F59E0B', '#10B981'].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x + 30 + i * 26, y + 29, 7, 0, TAU);
    ctx.fill();
  });
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '800 20px Inter';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, x + 116, y + 30);

  const visible = Math.ceil(lines.length * clamp(p));
  ctx.font = '700 21px monospace';
  for (let i = 0; i < visible; i++) {
    const ln = String(lines[i] || '');
    ctx.fillStyle = ln.includes('<') || ln.includes('>') ? '#38BDF8' : '#A7F3D0';
    ctx.fillText(ln.slice(0, 56), x + 28, y + 102 + i * 38);
  }
  ctx.restore();
}

/** Crisp bottom-safe insight pill (keep y <= 1480 so it never touches caption pill at y = 1665). */
export function callout(x, y, w, text, accent = P.blue, enter = 1) {
  const e = clamp(enter);
  if (e <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp(e * 1.4);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 78, 22);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitFont(text, w - 44, 28, 900, 18);
  ctx.fillText(text, x + w / 2, y + 40);
  ctx.restore();
}
