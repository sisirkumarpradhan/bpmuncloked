// AI BPMN 2.0 Explainer — Modern SaaS / Blueprint Motion Graphics (9:16, ~36s)
// 100% valid BPMN 2.0 notation: single horizontal Pool, 3 horizontal Swimlanes,
// Exclusive Gateway diamond with 'X', User Task marker, dual-gear Service Task,
// thin-border Start Event, thick-border End Event, orthogonal sequence flows.
import { W, H, ctx, clamp, lerp, seg, eo, eio, eob, rnd, TAU } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';

const P = {
  bg: '#F4F7FB',
  grid: '#CBD5E1',
  ink: '#0F172A',
  muted: '#475569',
  subtle: '#94A3B8',
  white: '#FFFFFF',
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
  slateDark: '#0F172A',
  slateCard: '#1E293B',
  border: '#CBD5E1',
};

// Single Pool geometry (px on 1080x1920)
const POOL = { x: 48, y: 470, w: 984, h: 840, hdrW: 58, laneHdrW: 54 };
const LANE_H = POOL.h / 3; // 280 each
const LANE_X = POOL.x + POOL.hdrW; // 106
const LANE_CONTENT_X = LANE_X + POOL.laneHdrW; // 160
const LANE_CY = [
  POOL.y + LANE_H * 0.5,       // 610  Customer
  POOL.y + LANE_H * 1.5,       // 890  Operations
  POOL.y + LANE_H * 2.5,       // 1170 ERP System
];

// Nodes inside the single horizontal pool
const NODES = {
  start:   { kind: 'start',   cx: 228, cy: LANE_CY[0], r: 30 },
  submit:  { kind: 'task',    x: 310, y: LANE_CY[0] - 62, w: 206, h: 124, label: ['Submit', 'Order'] },
  notify:  { kind: 'task',    x: 660, y: LANE_CY[0] - 62, w: 212, h: 124, label: ['Notify', 'Customer'] },
  endNo:   { kind: 'end',     cx: 954, cy: LANE_CY[0], r: 28, col: P.rose },
  review:  { kind: 'user',    x: 220, y: LANE_CY[1] - 62, w: 208, h: 124, label: ['Review', 'Order'] },
  gw:      { kind: 'gw',      cx: 530, cy: LANE_CY[1], r: 52, label: 'Approved?' },
  reqChg:  { kind: 'task',    x: 660, y: LANE_CY[1] - 62, w: 212, h: 124, label: ['Request', 'Changes'] },
  service: { kind: 'service', x: 422, y: LANE_CY[2] - 62, w: 216, h: 124, label: ['Charge &', 'Fulfill'] },
  endOk:   { kind: 'end',     cx: 868, cy: LANE_CY[2], r: 30, col: P.ink },
};

// Orthogonal sequence flows (right-angle bends only)
const EDGES = {
  e1: { pts: [[258, 610], [310, 610]] },                                           // Start -> Submit Order
  e2: { pts: [[413, 672], [413, 735], [324, 735], [324, 828]] },                   // Submit -> Review (cross-lane)
  e3: { pts: [[428, 890], [478, 890]] },                                           // Review -> Gateway X
  e4: { pts: [[530, 942], [530, 1108]], label: 'Yes', lx: 562, ly: 1005 },         // Gateway X -> Service Task
  e5: { pts: [[638, 1170], [838, 1170]] },                                         // Service Task -> End OK
  e6: { pts: [[582, 890], [660, 890]], label: 'No', lx: 620, ly: 860 },            // Gateway X -> Request Changes
  e7: { pts: [[766, 828], [766, 672]] },                                           // Request Changes -> Notify Customer (fix)
  e8: { pts: [[872, 610], [926, 610]] },                                           // Notify Customer -> End No (fix)
};

// ---------- Canvas backdrop & shared chrome ----------
function drawStudioBg(t, dark = false) {
  ctx.fillStyle = dark ? '#0F172A' : P.bg;
  ctx.fillRect(-300, -300, W + 600, H + 600);
  // Soft radial light bloom top-center
  const gr = ctx.createRadialGradient(540, 260, 40, 540, 600, 980);
  if (dark) {
    gr.addColorStop(0, 'rgba(37,99,235,0.22)');
    gr.addColorStop(1, 'rgba(15,23,42,0)');
  } else {
    gr.addColorStop(0, 'rgba(56,189,248,0.14)');
    gr.addColorStop(0.5, 'rgba(37,99,235,0.06)');
    gr.addColorStop(1, 'rgba(244,247,251,0)');
  }
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);
  // Precision dot grid
  const step = 48;
  ctx.fillStyle = dark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.24)';
  for (let y = 36; y < H; y += step) {
    for (let x = 36; x < W; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, TAU);
      ctx.fill();
    }
  }
}

function drawTopHeader(tag, title, enter = 1, accent = P.blue) {
  const yOff = lerp(-26, 0, eo(enter));
  ctx.save();
  ctx.translate(540, 185 + yOff);
  ctx.globalAlpha = clamp(enter * 1.4);

  // Small pill badge
  ctx.font = '800 28px Inter';
  const tw = ctx.measureText(tag).width + 44;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(15,23,42,0.08)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.beginPath(); ctx.roundRect(-tw / 2, -96, tw, 46, 23); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.fillStyle = accent;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(tag, 0, -72);

  // Bold section headline
  let fs = 58;
  ctx.font = `900 ${fs}px Inter`;
  while (ctx.measureText(title).width > 940 && fs > 34) {
    fs -= 2;
    ctx.font = `900 ${fs}px Inter`;
  }
  ctx.fillStyle = P.ink;
  ctx.fillText(title, 0, 0);
  ctx.restore();
}

function drawToolbar(exportGlow = 0, showApproved = 0) {
  ctx.save();
  const y = 365;
  // Clean floating canvas toolbar bar
  ctx.shadowColor = 'rgba(15,23,42,0.08)';
  ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.roundRect(48, y, 984, 76, 20); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 2; ctx.stroke();

  // Left: file title + status dot
  ctx.fillStyle = showApproved > 0.2 ? P.emerald : P.blue;
  ctx.beginPath(); ctx.arc(88, y + 38, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = P.ink; ctx.font = '800 26px Inter';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('order-process.bpmn', 112, y + 39);

  // Right: Export XML button
  const bx = 804, by = y + 14, bw = 212, bh = 48;
  if (exportGlow > 0) {
    ctx.save();
    ctx.shadowColor = P.cyan;
    ctx.shadowBlur = 24 * exportGlow;
    ctx.fillStyle = P.blue;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 12); ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = P.ink;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 12); ctx.fill();
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px Inter';
  ctx.textAlign = 'center';
  ctx.fillText('Export XML ↗', bx + bw / 2, by + bh / 2 + 1);
  ctx.restore();
}

function drawGear(cx, cy, r, teeth, rot, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * TAU;
    const a1 = a0 + (0.28 / teeth) * TAU;
    const a2 = a0 + (0.5 / teeth) * TAU;
    const a3 = a0 + (0.78 / teeth) * TAU;
    const ri = r * 0.72, ro = r;
    if (i === 0) ctx.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
    ctx.lineTo(Math.cos(a1) * ro, Math.sin(a1) * ro);
    ctx.lineTo(Math.cos(a2) * ro, Math.sin(a2) * ro);
    ctx.lineTo(Math.cos(a3) * ri, Math.sin(a3) * ri);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawUserIcon(cx, cy, col) {
  ctx.save();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(cx, cy - 8, 6.5, 0, TAU); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 10);
  ctx.quadraticCurveTo(cx - 11, cy - 1, cx, cy - 1);
  ctx.quadraticCurveTo(cx + 11, cy - 1, cx + 11, cy + 10);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawArrowHead(x, y, ang, size = 14, col = P.ink) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(-size, -size * 0.58); ctx.lineTo(-size, size * 0.58);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawEdge(edge, k = 1, glow = 0, pulseT = -1, col = P.ink) {
  if (k <= 0.01) return;
  const pts = edge.pts;
  let total = 0;
  const lens = [];
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(l); total += l;
  }
  let remain = total * clamp(k);
  const drawPts = [pts[0]];
  let endAng = 0;
  for (let i = 0; i < lens.length && remain > 0; i++) {
    const a = pts[i], b = pts[i + 1];
    endAng = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (remain >= lens[i]) { drawPts.push(b); remain -= lens[i]; }
    else {
      const f = remain / lens[i];
      drawPts.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]);
      remain = 0;
    }
  }
  ctx.save();
  if (glow > 0) {
    ctx.strokeStyle = P.cyan;
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.35 * glow;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(drawPts[0][0], drawPts[0][1]);
    drawPts.slice(1).forEach((p) => ctx.lineTo(p[0], p[1]));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = glow > 0.25 ? P.blue : col;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(drawPts[0][0], drawPts[0][1]);
  drawPts.slice(1).forEach((p) => ctx.lineTo(p[0], p[1]));
  ctx.stroke();
  const last = drawPts[drawPts.length - 1];
  if (k > 0.92) drawArrowHead(last[0], last[1], endAng, 14, glow > 0.25 ? P.blue : col);

  // Branch label (Yes / No)
  if (edge.label && k > 0.75) {
    ctx.globalAlpha = clamp((k - 0.75) / 0.25);
    ctx.font = '800 24px Inter';
    const lw = ctx.measureText(edge.label).width + 20;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.roundRect(edge.lx - lw / 2, edge.ly - 17, lw, 34, 10); ctx.fill();
    ctx.fillStyle = edge.label === 'Yes' ? P.emerald : P.rose;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(edge.label, edge.lx, edge.ly + 1);
  }

  // Traveling glowing data dot along handoff
  if (pulseT >= 0 && pulseT <= 1) {
    let dist = pulseT * total;
    for (let i = 0; i < lens.length; i++) {
      if (dist <= lens[i] || i === lens.length - 1) {
        const f = clamp(dist / Math.max(1, lens[i]));
        const px = lerp(pts[i][0], pts[i + 1][0], f);
        const py = lerp(pts[i][1], pts[i + 1][1], f);
        ctx.shadowColor = P.cyan; ctx.shadowBlur = 18;
        ctx.fillStyle = P.cyan;
        ctx.beginPath(); ctx.arc(px, py, 10, 0, TAU); ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(px, py, 4.5, 0, TAU); ctx.fill();
        break;
      }
      dist -= lens[i];
    }
  }
  ctx.restore();
}

function drawPool({ alpha = 1, poolGlow = 0, laneGlow = -1, laneAllGlow = 0 } = {}) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;

  // Outer drop shadow & fill
  ctx.shadowColor = 'rgba(15,23,42,0.10)';
  ctx.shadowBlur = 32; ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.roundRect(POOL.x, POOL.y, POOL.w, POOL.h, 14); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

  // Alternating very subtle lane tints + sequential lane highlight glow
  const laneNames = ['Customer', 'Operations', 'ERP System'];
  const laneCols = [P.blue, P.cyan, P.emerald];
  for (let i = 0; i < 3; i++) {
    const ly = POOL.y + i * LANE_H;
    const isHi = laneAllGlow > 0 || (laneGlow >= 0 && Math.abs(laneGlow - i) < 0.7);
    const hiAmt = laneAllGlow > 0 ? laneAllGlow : isHi ? 1 - Math.abs(laneGlow - i) / 0.7 : 0;
    ctx.fillStyle = hiAmt > 0
      ? `rgba(14,165,233,${(0.09 * hiAmt).toFixed(3)})`
      : i % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
    ctx.fillRect(LANE_X, ly, POOL.w - POOL.hdrW, LANE_H);

    // Horizontal swimlane header band (vertical label on left)
    ctx.fillStyle = hiAmt > 0 ? '#E0F2FE' : '#F1F5F9';
    ctx.fillRect(LANE_X, ly, POOL.laneHdrW, LANE_H);
    if (i > 0) {
      ctx.strokeStyle = hiAmt > 0 ? P.cyan : '#CBD5E1';
      ctx.lineWidth = hiAmt > 0 ? 4 : 2.5;
      ctx.beginPath(); ctx.moveTo(LANE_X, ly); ctx.lineTo(POOL.x + POOL.w, ly); ctx.stroke();
    }
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(LANE_CONTENT_X, ly); ctx.lineTo(LANE_CONTENT_X, ly + LANE_H); ctx.stroke();

    // Rotated lane name
    ctx.save();
    ctx.translate(LANE_X + POOL.laneHdrW / 2, ly + LANE_H / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = hiAmt > 0 ? P.blue : P.muted;
    ctx.font = '800 23px Inter';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(laneNames[i], 0, 1);
    ctx.restore();
  }

  // Left vertical Pool header strip
  ctx.fillStyle = poolGlow > 0 ? P.blue : P.ink;
  ctx.beginPath(); ctx.roundRect(POOL.x, POOL.y, POOL.hdrW, POOL.h, [14, 0, 0, 14]); ctx.fill();
  ctx.save();
  ctx.translate(POOL.x + POOL.hdrW / 2, POOL.y + POOL.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 26px Inter';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('ORDER PROCESSING', 0, 1);
  ctx.restore();

  // Outer Pool border + electric glow on "pools"
  if (poolGlow > 0) {
    ctx.save();
    ctx.strokeStyle = P.blue;
    ctx.lineWidth = 10;
    ctx.shadowColor = P.blue;
    ctx.shadowBlur = 32 * poolGlow;
    ctx.beginPath(); ctx.roundRect(POOL.x, POOL.y, POOL.w, POOL.h, 14); ctx.stroke();
    ctx.restore();
  } else {
    ctx.strokeStyle = P.ink; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.roundRect(POOL.x, POOL.y, POOL.w, POOL.h, 14); ctx.stroke();
  }
  ctx.restore();
}

function drawNode(n, pop = 1, glow = 0, { gearRot = 0, accent = null } = {}) {
  if (pop <= 0.01) return;
  const sc = lerp(0.72, 1.0, eob(clamp(pop)));
  const alpha = clamp(pop * 1.4);
  ctx.save();
  ctx.globalAlpha = alpha;

  if (n.kind === 'start' || n.kind === 'end') {
    ctx.translate(n.cx, n.cy); ctx.scale(sc, sc);
    ctx.fillStyle = n.kind === 'start' ? P.emeraldSoft : (n.col === P.rose ? P.roseSoft : '#F1F5F9');
    ctx.beginPath(); ctx.arc(0, 0, n.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = n.kind === 'start' ? P.emerald : (n.col || P.ink);
    ctx.lineWidth = n.kind === 'end' ? 9 : 4.5;
    ctx.stroke();
  } else if (n.kind === 'gw') {
    // Authentic BPMN 2.0 Exclusive Gateway diamond with bold 'X'
    const gScale = sc * (1 + glow * 0.10);
    ctx.translate(n.cx, n.cy); ctx.scale(gScale, gScale);
    if (glow > 0) {
      ctx.save();
      ctx.shadowColor = P.blue;
      ctx.shadowBlur = 34 * glow;
      ctx.fillStyle = P.blueSoft;
      ctx.beginPath(); ctx.moveTo(0, -n.r); ctx.lineTo(n.r, 0); ctx.lineTo(0, n.r); ctx.lineTo(-n.r, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = glow > 0.2 ? P.blueSoft : P.amberSoft;
    ctx.beginPath(); ctx.moveTo(0, -n.r); ctx.lineTo(n.r, 0); ctx.lineTo(0, n.r); ctx.lineTo(-n.r, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = glow > 0.2 ? P.blue : '#B45309';
    ctx.lineWidth = 4.5; ctx.stroke();
    // Bold X marker inside diamond
    const xr = 16;
    ctx.strokeStyle = glow > 0.2 ? P.blue : P.ink;
    ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-xr, -xr); ctx.lineTo(xr, xr);
    ctx.moveTo(xr, -xr); ctx.lineTo(-xr, xr);
    ctx.stroke();
    // Label cleanly above diamond (zero overlap with edges or Review Order)
    ctx.font = '800 22px Inter';
    ctx.fillStyle = P.muted;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(n.label, 0, -n.r - 12);
  } else {
    // Task / User Task / Service Task rounded rectangle
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    const tScale = sc * (1 + glow * 0.05);
    ctx.translate(cx, cy); ctx.scale(tScale, tScale);
    const strokeCol = accent || (glow > 0.2 ? (n.kind === 'service' ? P.cyan : P.blue) : P.ink);
    if (glow > 0) {
      ctx.save();
      ctx.shadowColor = n.kind === 'service' ? P.cyan : P.blue;
      ctx.shadowBlur = 32 * glow;
      ctx.fillStyle = n.kind === 'service' ? P.cyanSoft : P.blueSoft;
      ctx.beginPath(); ctx.roundRect(-n.w / 2, -n.h / 2, n.w, n.h, 18); ctx.fill();
      ctx.restore();
    } else {
      ctx.shadowColor = 'rgba(15,23,42,0.09)';
      ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
    }
    ctx.fillStyle = accent === P.emerald ? P.emeraldSoft : (glow > 0.2 && n.kind === 'service' ? P.cyanSoft : '#FFFFFF');
    ctx.beginPath(); ctx.roundRect(-n.w / 2, -n.h / 2, n.w, n.h, 18); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = strokeCol; ctx.lineWidth = glow > 0.2 || accent ? 4.5 : 3.2; ctx.stroke();

    // BPMN Task markers in top-left corner
    if (n.kind === 'user') {
      drawUserIcon(-n.w / 2 + 26, -n.h / 2 + 24, P.blue);
    } else if (n.kind === 'service') {
      drawGear(-n.w / 2 + 26, -n.h / 2 + 25, 13, 8, gearRot, P.cyan);
      drawGear(-n.w / 2 + 44, -n.h / 2 + 37, 9, 7, -gearRot * 1.2 + 0.3, P.blue);
    }

    // Label text
    ctx.fillStyle = P.ink;
    ctx.font = '800 26px Inter';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const baseY = n.kind === 'service' || n.kind === 'user' ? 12 : 2;
    n.label.forEach((ln, i) => {
      ctx.fillText(ln, 0, baseY + (i - (n.label.length - 1) / 2) * 32);
    });
  }
  ctx.restore();
}

function drawHighlightCallout(txt, cx, cy, enter, col = P.blue) {
  if (enter <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy + lerp(14, 0, eo(enter)));
  ctx.scale(lerp(0.85, 1, eob(enter)), lerp(0.85, 1, eob(enter)));
  ctx.globalAlpha = clamp(enter * 1.5);
  ctx.font = '900 24px Inter';
  const tw = ctx.measureText(txt).width + 38;
  ctx.shadowColor = 'rgba(15,23,42,0.16)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.roundRect(-tw / 2, -24, tw, 48, 24); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(txt, 0, 1);
  ctx.restore();
}

function drawCursor(x, y, clickK = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (clickK > 0) {
    ctx.save();
    ctx.strokeStyle = P.cyan; ctx.lineWidth = 4;
    ctx.globalAlpha = 1 - clickK;
    ctx.beginPath(); ctx.arc(0, 0, lerp(10, 44, eo(clickK)), 0, TAU); ctx.stroke();
    ctx.restore();
  }
  ctx.shadowColor = 'rgba(15,23,42,0.3)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#0F172A'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, 38); ctx.lineTo(10, 29); ctx.lineTo(19, 44);
  ctx.lineTo(26, 40); ctx.lineTo(17, 25); ctx.lineTo(29, 25);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ---------- Beat 1: Messy whiteboard & dense SOP dissolving to blank canvas ----------
function drawMessyBoard(zoomK, dissolveK) {
  ctx.save();
  ctx.translate(540, 910);
  const sc = lerp(1.0, 1.32, eio(zoomK));
  ctx.scale(sc, sc);
  ctx.globalAlpha = 1 - dissolveK;

  // Whiteboard panel
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(15,23,42,0.16)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16;
  ctx.beginPath(); ctx.roundRect(-450, -510, 900, 1020, 26); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#94A3B8'; ctx.lineWidth = 8; ctx.stroke();

  // Tangled red/blue marker arrows
  ctx.strokeStyle = 'rgba(225,29,72,0.68)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-310, -280); ctx.bezierCurveTo(-100, -400, 160, -100, 310, -220);
  ctx.moveTo(-250, 90); ctx.bezierCurveTo(-60, 240, 180, -120, 250, 180);
  ctx.moveTo(220, -210); ctx.bezierCurveTo(380, -30, -300, -20, -180, 240);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(37,99,235,0.5)'; ctx.lineWidth = 5; ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(-330, -80); ctx.bezierCurveTo(-180, -200, 120, 320, 300, 280);
  ctx.stroke();
  ctx.setLineDash([]);

  // Chaotic tilted sticky notes
  const notes = [
    [-280, -310, -0.14, '#FEF08A', 'Email Bob?'],
    [130, -300, 0.11, '#FECDD3', 'WAIT FOR APPR.'],
    [-80, -170, 0.08, '#BFDBFE', 'Step 4b??'],
    [-310, -20, -0.09, '#FDE68A', 'Copy Excel'],
    [155, -25, 0.15, '#DDD6FE', 'Ask Finance!'],
    [-190, 140, 0.12, '#BBF7D0', 'Re-do invoice'],
    [100, 190, -0.1, '#FED7AA', 'WHO OWNS THIS?'],
  ];
  notes.forEach(([nx, ny, rot, col, txt]) => {
    ctx.save(); ctx.translate(nx, ny); ctx.rotate(rot);
    ctx.shadowColor = 'rgba(15,23,42,0.14)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
    ctx.fillStyle = col;
    ctx.fillRect(-95, -52, 190, 104);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = P.ink; ctx.font = '800 22px Inter';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, 0, 0);
    ctx.restore();
  });

  // Dense tiny SOP text wall pinned in corner
  ctx.save(); ctx.translate(220, 340); ctx.rotate(-0.04);
  ctx.fillStyle = '#F8FAFC'; ctx.strokeStyle = '#64748B'; ctx.lineWidth = 3;
  ctx.fillRect(-190, -110, 380, 220); ctx.strokeRect(-190, -110, 380, 220);
  ctx.fillStyle = P.ink; ctx.font = '900 18px Inter'; ctx.textAlign = 'left';
  ctx.fillText('SOP_v4_FINAL_final.docx', -168, -80);
  ctx.fillStyle = '#94A3B8';
  for (let r = 0; r < 9; r++) ctx.fillRect(-168, -54 + r * 17, 290 + (r % 3) * 20, 7);
  ctx.restore();

  // Giant red question mark + time wasted badge
  ctx.save(); ctx.translate(-220, 355); ctx.rotate(-0.08);
  ctx.fillStyle = P.rose;
  ctx.beginPath(); ctx.roundRect(-185, -44, 370, 88, 44); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = '900 36px Inter';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('3h 40m WASTED', 0, 2);
  ctx.restore();

  ctx.restore();
}

// ---------- Beat 2: AI Prompt box ----------
function drawPromptBox(enter, typeK, sopK, clickK, collapseK) {
  if (collapseK >= 0.99) return;
  ctx.save();
  const yTarget = lerp(740, 270, eio(collapseK));
  const sc = lerp(lerp(0.9, 1.0, eob(enter)), 0.72, eio(collapseK));
  ctx.translate(540, yTarget);
  ctx.scale(sc, sc);
  ctx.globalAlpha = clamp(enter * 1.4) * (1 - collapseK);

  ctx.shadowColor = 'rgba(15,23,42,0.16)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.roundRect(-450, -210, 900, 420, 28); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = P.blue; ctx.lineWidth = 4; ctx.stroke();

  // Header strip
  ctx.fillStyle = P.blueSoft;
  ctx.beginPath(); ctx.roundRect(-448, -208, 896, 66, [26, 26, 0, 0]); ctx.fill();
  ctx.fillStyle = P.blue; ctx.beginPath(); ctx.arc(-400, -175, 11, 0, TAU); ctx.fill();
  ctx.fillStyle = P.ink; ctx.font = '800 26px Inter';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('AI Process Architect', -374, -174);

  // Prompt typing text
  const lines = [
    'When a customer submits an order,',
    'operations reviews it. If approved,',
    'the ERP charges & fulfills the order.',
  ];
  const fullLen = lines.join('').length;
  let rem = Math.floor(typeK * fullLen);
  ctx.fillStyle = P.ink; ctx.font = '800 32px Inter';
  lines.forEach((ln, i) => {
    const part = ln.slice(0, Math.max(0, rem));
    ctx.fillText(part, -408, -90 + i * 50);
    rem -= ln.length;
  });
  // Blinking cursor
  if (typeK < 0.99 && Math.floor(typeK * 18) % 2 === 0) {
    ctx.fillStyle = P.blue; ctx.fillRect(360, -110 + 100, 4, 34);
  }

  // SOP drop-in chip
  if (sopK > 0) {
    const sy = lerp(180, 128, eob(sopK));
    ctx.save(); ctx.translate(-225, sy);
    ctx.fillStyle = '#F1F5F9'; ctx.strokeStyle = P.cyan; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-182, -32, 364, 64, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = P.cyan; ctx.beginPath(); ctx.roundRect(-162, -18, 36, 36, 8); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 13px Inter'; ctx.textAlign = 'center';
    ctx.fillText('PDF', -144, 1);
    ctx.fillStyle = P.ink; ctx.font = '800 24px Inter'; ctx.textAlign = 'left';
    ctx.fillText('Order_SOP_v2.pdf', -112, 1);
    ctx.restore();
  }

  // Generate button
  const btnScale = clickK > 0 ? lerp(1, 0.92, Math.sin(clickK * Math.PI)) : 1;
  ctx.save(); ctx.translate(250, 128); ctx.scale(btnScale, btnScale);
  ctx.fillStyle = clickK > 0.1 ? P.emerald : P.blue;
  ctx.beginPath(); ctx.roundRect(-155, -34, 310, 68, 18); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = '900 26px Inter';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Generate BPMN ✦', 0, 2);
  ctx.restore();

  ctx.restore();
}

// ---------- Beat 4: XML preview card ----------
function drawXmlCard(enter) {
  if (enter <= 0.01) return;
  ctx.save();
  ctx.translate(540, lerp(1460, 1295, eob(enter)));
  ctx.globalAlpha = clamp(enter * 1.4);
  ctx.shadowColor = 'rgba(15,23,42,0.34)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#0F172A';
  ctx.beginPath(); ctx.roundRect(-455, -182, 910, 364, 24); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = P.cyan; ctx.lineWidth = 3; ctx.stroke();

  // Header
  ctx.fillStyle = '#1E293B';
  ctx.beginPath(); ctx.roundRect(-453, -180, 906, 54, [22, 22, 0, 0]); ctx.fill();
  ['#EF4444', '#F59E0B', '#10B981'].forEach((c, i) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(-415 + i * 28, -153, 8, 0, TAU); ctx.fill();
  });
  ctx.fillStyle = '#E2E8F0'; ctx.font = '800 23px Inter';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('order-process.bpmn  ·  BPMN 2.0 XML', -325, -152);

  // Valid BPMN 2.0 XML snippet
  const xml = [
    '<bpmn:definitions xmlns:bpmn=".../BPMN/20100524/MODEL">',
    '  <bpmn:process id="OrderProcessing" isExecutable="true">',
    '    <bpmn:laneSet> <!-- Customer | Ops | ERP --> </bpmn:laneSet>',
    '    <bpmn:userTask id="t_review" name="Review Order"/>',
    '    <bpmn:exclusiveGateway id="gw_1" name="Approved?"/>',
    '    <bpmn:serviceTask id="srv_1" name="Charge &amp; Fulfill"/>',
    '  </bpmn:process>',
    '</bpmn:definitions>',
  ];
  ctx.font = '700 21.5px Consolas, monospace';
  xml.forEach((ln, i) => {
    const col = ln.includes('<!--') ? '#94A3B8' : ln.includes('exclusiveGateway') ? '#FBBF24' : ln.includes('serviceTask') ? '#38BDF8' : ln.includes('userTask') ? '#34D399' : '#E2E8F0';
    ctx.fillStyle = col;
    ctx.fillText(ln, -424, -90 + i * 34);
  });
  ctx.restore();
}

export function buildShots() {
  const S = [], CUES = [];
  const add = (o) => (S.push(o), o);
  const cue = (t, type, o = {}) => CUES.push({ t: +t.toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.06);

  // ── S01 · 0:00–L(1) "Turning a messy business process into a clean BPMN diagram used to take hours." ──
  const wClean = Wd('clean', 0);
  {
    const st = cut(0);
    add({
      id: 'S01', at: st, note: 'messy whiteboard zooms in, dissolves to crisp blank dot-grid BPMN canvas',
      draw(lt, d, t) {
        const dissolve = eio(seg(t, wClean + 1.15, wClean + 2.25));
        drawStudioBg(t);
        drawTopHeader('BPMN 2.0 WORKFLOW', 'Hours of manual diagramming?', clamp(lt / 0.35), P.rose);
        if (dissolve > 0.1) {
          ctx.save(); ctx.globalAlpha = dissolve;
          drawToolbar(0, 0);
          ctx.restore();
        }
        drawMessyBoard(clamp(lt / Math.max(1.2, wClean - st + 1.4)), dissolve);
        if (dissolve > 0.55) {
          const hint = clamp((dissolve - 0.55) / 0.45);
          ctx.save(); ctx.globalAlpha = hint * 0.7;
          ctx.strokeStyle = P.subtle; ctx.lineWidth = 3; ctx.setLineDash([12, 10]);
          ctx.beginPath(); ctx.roundRect(POOL.x, POOL.y, POOL.w, POOL.h, 14); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = P.muted; ctx.font = '800 30px Inter';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('Blank Canvas', 540, 890);
          ctx.restore();
        }
      },
    });
    cue(st + 0.05, 'whoosh', { gain: 0.7 });
    cue(wClean, 'whoosh', { dur: 0.45, gain: 0.65 });
  }

  // ── S02 · L(1)–L(3) "With AI, describe your workflow, or drop in an SOP, and watch a BPMN 2.0 diagram generate in seconds." ──
  const wDrop = Wd('drop', 1);
  const wGen = Wd('generate', 2);
  {
    const st = cut(1);
    add({
      id: 'S02', at: st, note: 'AI prompt box types workflow, SOP drops in, diagram shapes snap cleanly into place',
      draw(lt, d, t) {
        drawStudioBg(t);
        drawTopHeader('AI GENERATION', 'Prompt → BPMN 2.0', clamp(lt / 0.3), P.blue);
        const typeK = clamp((t - st - 0.15) / Math.max(0.8, wDrop - st - 0.15));
        const sopK = clamp((t - wDrop + 0.05) / 0.35);
        const clickK = clamp((t - (wGen - 0.45)) / 0.25);
        const collapseK = eio(seg(t, wGen - 0.2, wGen + 0.35));

        if (collapseK > 0.15) {
          drawToolbar(0, 0);
          drawPool({ alpha: eo(seg(t, wGen - 0.05, wGen + 0.45)) });
          const snapBase = wGen + 0.12;
          drawEdge(EDGES.e1, eo(seg(t, snapBase + 0.16, snapBase + 0.36)));
          drawEdge(EDGES.e2, eo(seg(t, snapBase + 0.36, snapBase + 0.62)));
          drawEdge(EDGES.e3, eo(seg(t, snapBase + 0.62, snapBase + 0.80)));
          drawEdge(EDGES.e4, eo(seg(t, snapBase + 0.82, snapBase + 1.05)));
          drawEdge(EDGES.e5, eo(seg(t, snapBase + 1.05, snapBase + 1.25)));
          drawEdge(EDGES.e6, eo(seg(t, snapBase + 0.90, snapBase + 1.12)));

          drawNode(NODES.start, seg(t, snapBase + 0.00, snapBase + 0.24));
          drawNode(NODES.submit, seg(t, snapBase + 0.18, snapBase + 0.42));
          drawNode(NODES.review, seg(t, snapBase + 0.36, snapBase + 0.60));
          drawNode(NODES.gw, seg(t, snapBase + 0.54, snapBase + 0.78));
          drawNode(NODES.reqChg, seg(t, snapBase + 0.72, snapBase + 0.96));
          drawNode(NODES.service, seg(t, snapBase + 0.86, snapBase + 1.10));
          drawNode(NODES.endOk, seg(t, snapBase + 1.04, snapBase + 1.28));
        }

        drawPromptBox(clamp(lt / 0.35), typeK, sopK, clickK, collapseK);
        if (t >= wGen - 0.8 && t < wGen + 0.1) {
          const ck = eio(seg(t, wGen - 0.8, wGen - 0.45));
          drawCursor(lerp(900, 790, ck), lerp(1100, 868, ck), clickK);
        }
      },
    });
    cue(st, 'whoosh', { gain: 0.6 });
    [0.2, 0.45, 0.7, 0.95, 1.2, 1.45].forEach((o) => cue(st + o, 'key', { gain: 0.7 }));
    cue(wDrop + 0.08, 'snap', { gain: 0.8 });
    cue(wGen - 0.42, 'click', { gain: 0.95 });
    const sb = wGen + 0.12;
    [0.02, 0.2, 0.38, 0.56, 0.74, 0.88, 1.06].forEach((o) => cue(sb + o, 'snap', { gain: 0.9 }));
  }

  // ── S03 · L(3)–L(5) "It maps out pools, lanes, gateways, and service tasks, then turns plain English handoffs into clean, standard logic." ──
  const wPool = Wd('pools', 3);
  const wLane = Wd('lanes', 3);
  const wGw = Wd('gateways', 3);
  const wSvc = Wd('service', 3);
  const wHand = Wd('handoffs', 4);
  {
    const st = cut(3);
    add({
      id: 'S03', at: st, note: 'valid BPMN 2.0 single pool + horizontal lanes; sequential glow on Pools, Lanes, Gateway X, Service Task, Handoffs',
      draw(lt, d, t) {
        drawStudioBg(t);
        drawTopHeader('VALID BPMN 2.0', 'Pools • Lanes • Gateways • Tasks', clamp(lt / 0.3), P.cyan);
        drawToolbar(0, 0);

        const poolGlow = Math.max(0, 1 - Math.abs(t - (wPool + 0.25)) / 0.7);
        const laneSweep = t >= wLane - 0.05 && t < wGw - 0.05 ? ((t - wLane) / Math.max(0.4, wGw - wLane)) * 2.8 : -1;
        const gwGlow = t >= wGw - 0.05 && t < wSvc - 0.05 ? 1 - Math.abs(t - (wGw + 0.35)) / 0.85 : 0;
        const svcGlow = t >= wSvc - 0.05 && t < wHand - 0.15 ? clamp(1 - Math.abs(t - (wSvc + 0.45)) / 1.0) : 0;
        const handGlow = t >= wHand - 0.1 ? 1.0 : 0;
        const pulseA = handGlow > 0 ? ((t - wHand + 0.1) * 0.85) % 1 : -1;

        drawPool({ alpha: 1, poolGlow, laneGlow: laneSweep });
        drawEdge(EDGES.e1, 1, handGlow * 0.5, -1);
        drawEdge(EDGES.e2, 1, handGlow, pulseA);
        drawEdge(EDGES.e3, 1, handGlow * 0.7, -1);
        drawEdge(EDGES.e4, 1, handGlow, pulseA >= 0 ? (pulseA + 0.35) % 1 : -1);
        drawEdge(EDGES.e5, 1, handGlow * 0.7, -1);
        drawEdge(EDGES.e6, 1, handGlow * 0.4, -1);

        drawNode(NODES.start, 1, 0);
        drawNode(NODES.submit, 1, 0);
        drawNode(NODES.review, 1, 0);
        drawNode(NODES.gw, 1, clamp(gwGlow));
        drawNode(NODES.reqChg, 1, 0);
        drawNode(NODES.service, 1, clamp(svcGlow), { gearRot: svcGlow > 0 ? t * 2.6 : t * 0.45 });
        drawNode(NODES.endOk, 1, 0);

        // Contextual crisp floating pill callouts (never overlap captions!)
        if (poolGlow > 0.25) drawHighlightCallout('SINGLE POOL', 540, 1375, poolGlow, P.blue);
        else if (laneSweep >= 0) drawHighlightCallout('HORIZONTAL SWIMLANES', 540, 1375, 1, P.cyan);
        else if (gwGlow > 0.25) drawHighlightCallout('EXCLUSIVE GATEWAY (X)', 540, 1375, gwGlow, P.blue);
        else if (svcGlow > 0.25) drawHighlightCallout('SERVICE TASK (AUTOMATED)', 540, 1375, svcGlow, P.cyan);
        else if (handGlow > 0.5) drawHighlightCallout('STANDARD BPMN 2.0 LOGIC', 540, 1375, clamp((t - wHand + 0.1) / 0.3), P.emerald);
      },
    });
    cue(wPool, 'ping', { gain: 0.75 });
    cue(wLane, 'snap', { gain: 0.75 });
    cue(wGw, 'ping_hi', { gain: 0.8 });
    cue(wSvc, 'ping', { gain: 0.8 });
    cue(wHand, 'snap', { gain: 0.7 });
  }

  // ── S04 · L(5)–L(7) "Better yet, AI helps you review edge cases, spot missing steps, and export portable BPMN 2.0 XML." ──
  const wSpot = Wd('spot', 5);
  const wExport = Wd('export', 6);
  const fixAt = wSpot + 1.05;
  {
    const st = cut(5);
    add({
      id: 'S04', at: st, note: 'amber warning flags missing notification branch; tooltip applies fix; cursor clicks Export XML',
      draw(lt, d, t) {
        drawStudioBg(t);
        drawTopHeader('REVIEW & EXPORT', 'Spot gaps. Export XML.', clamp(lt / 0.3), P.amber);
        const xmlIn = eio(seg(t, wExport + 0.25, wExport + 0.75));
        const expGlow = clamp(seg(t, wExport - 0.1, wExport + 0.35));
        drawToolbar(expGlow, 0);

        // Gently push canvas upward slightly when XML card slides in
        ctx.save();
        ctx.translate(0, lerp(0, -45, xmlIn));
        drawPool({ alpha: 1 });
        drawEdge(EDGES.e1, 1);
        drawEdge(EDGES.e2, 1);
        drawEdge(EDGES.e3, 1);
        drawEdge(EDGES.e4, 1);
        drawEdge(EDGES.e5, 1);
        drawEdge(EDGES.e6, 1);

        const fixed = t >= fixAt;
        // Amber missing branch warning before fix
        if (!fixed) {
          const warnPulse = 0.55 + 0.45 * Math.sin(t * 9);
          ctx.save();
          ctx.strokeStyle = P.amber; ctx.lineWidth = 6; ctx.setLineDash([12, 10]);
          ctx.beginPath(); ctx.moveTo(766, 828); ctx.lineTo(766, 680); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = P.amberSoft; ctx.strokeStyle = P.amber; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.arc(766, 635, 36 + warnPulse * 6, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#B45309'; ctx.font = '900 42px Inter';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('?', 766, 637);
          ctx.restore();
        } else {
          drawEdge(EDGES.e7, eo(seg(t, fixAt, fixAt + 0.28)), 0, -1, P.emerald);
          drawEdge(EDGES.e8, eo(seg(t, fixAt + 0.18, fixAt + 0.42)), 0, -1, P.emerald);
        }

        drawNode(NODES.start, 1);
        drawNode(NODES.submit, 1);
        drawNode(NODES.review, 1);
        drawNode(NODES.gw, 1);
        drawNode(NODES.reqChg, 1, 0, { accent: !fixed ? P.amber : null });
        drawNode(NODES.service, 1, 0, { gearRot: t * 0.45 });
        drawNode(NODES.endOk, 1);
        if (fixed) {
          drawNode(NODES.notify, seg(t, fixAt, fixAt + 0.3), 0, { accent: P.emerald });
          drawNode(NODES.endNo, seg(t, fixAt + 0.2, fixAt + 0.42));
        }

        // Floating amber tooltip card prompting "+ Apply Fix"
        if (t >= wSpot - 0.15 && t < wExport - 0.05) {
          const tipIn = eob(seg(t, wSpot - 0.15, wSpot + 0.2));
          ctx.save();
          ctx.translate(645, 515);
          ctx.scale(lerp(0.85, 1, tipIn), lerp(0.85, 1, tipIn));
          ctx.shadowColor = 'rgba(15,23,42,0.18)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
          ctx.fillStyle = fixed ? P.emeraldSoft : P.amberSoft;
          ctx.beginPath(); ctx.roundRect(-250, -58, 500, 116, 18); ctx.fill();
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          ctx.strokeStyle = fixed ? P.emerald : P.amber; ctx.lineWidth = 4; ctx.stroke();
          ctx.fillStyle = P.ink; ctx.font = '800 25px Inter';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(fixed ? '✓ Added: Notify Customer' : '⚠ Missing notification path', 0, -18);
          ctx.fillStyle = fixed ? P.emerald : '#B45309'; ctx.font = '900 22px Inter';
          ctx.fillText(fixed ? 'Branch valid & complete' : '+ Apply Fix', 0, 22);
          ctx.restore();
        }
        ctx.restore();

        // Cursor clicks "+ Apply Fix", then glides up to "Export XML"
        if (t >= wSpot + 0.4 && t < wExport + 0.5) {
          const goExp = eio(seg(t, fixAt + 0.25, wExport + 0.12));
          const cx = lerp(695, 905, goExp);
          const cy = lerp(540, 404, goExp);
          const ck = t >= fixAt - 0.05 && t < fixAt + 0.22
            ? seg(t, fixAt - 0.05, fixAt + 0.22)
            : t >= wExport + 0.1 && t < wExport + 0.36
              ? seg(t, wExport + 0.1, wExport + 0.36) : 0;
          drawCursor(cx, cy, ck);
        }

        // Slide up crisp BPMN 2.0 XML code preview card
        drawXmlCard(xmlIn);
      },
    });
    cue(wSpot, 'warn', { gain: 0.7 });
    cue(fixAt, 'click', { gain: 0.9 });
    cue(fixAt + 0.06, 'snap', { gain: 0.85 });
    cue(wExport + 0.12, 'click', { gain: 0.95 });
    cue(wExport + 0.3, 'whoosh', { gain: 0.55 });
  }

  // ── S05 · L(7)–end "You stay the architect. AI just skips the blank-page grind. Try it on your next process." ──
  const wTry = L(8);
  {
    const st = cut(7);
    add({
      id: 'S05', at: st, note: 'zoom out on aligned BPMN 2.0 diagram with emerald Approved badge and CTA',
      draw(lt, d, t) {
        drawStudioBg(t);
        drawTopHeader('FINAL SIGN-OFF', 'AI drafts. You architect.', clamp(lt / 0.32), P.emerald);
        drawToolbar(0, 1);

        const zoomOut = eo(clamp(lt / 0.75));
        ctx.save();
        ctx.translate(540, 895);
        const sc = lerp(1.06, 0.94, zoomOut);
        ctx.scale(sc, sc);
        ctx.translate(-540, -895);

        drawPool({ alpha: 1 });
        ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'].forEach((k) => drawEdge(EDGES[k], 1));
        drawNode(NODES.start, 1);
        drawNode(NODES.submit, 1);
        drawNode(NODES.notify, 1, 0, { accent: P.emerald });
        drawNode(NODES.endNo, 1);
        drawNode(NODES.review, 1);
        drawNode(NODES.gw, 1);
        drawNode(NODES.reqChg, 1);
        drawNode(NODES.service, 1, 0, { gearRot: t * 0.65 });
        drawNode(NODES.endOk, 1, 0, { accent: P.emerald });
        ctx.restore();

        // Crisp emerald Approved badge slamming smoothly in
        const badgeIn = eob(seg(t, st + 0.28, st + 0.65));
        if (badgeIn > 0.01) {
          ctx.save();
          ctx.translate(540, 1380);
          ctx.scale(lerp(0.65, 1, badgeIn), lerp(0.65, 1, badgeIn));
          ctx.shadowColor = 'rgba(16,185,129,0.28)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8;
          ctx.fillStyle = P.emerald;
          ctx.beginPath(); ctx.roundRect(-248, -44, 496, 88, 44); ctx.fill();
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          ctx.fillStyle = '#FFFFFF'; ctx.font = '900 33px Inter';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('✓  BPMN 2.0 APPROVED', 0, 2);
          ctx.restore();
        }

        // Clean CTA line on final line
        const ctaIn = eo(seg(t, wTry - 0.1, wTry + 0.35));
        if (ctaIn > 0.01) {
          ctx.save();
          ctx.translate(540, 1500 + lerp(14, 0, ctaIn));
          ctx.globalAlpha = ctaIn;
          ctx.fillStyle = P.ink; ctx.font = '900 34px Inter';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('Try it on your next process →', 0, 0);
          ctx.restore();
        }
      },
    });
    cue(st, 'whoosh', { gain: 0.55 });
    cue(st + 0.32, 'resolve', { gain: 0.95 });
  }

  return { shots: S, cues: CUES };
}
