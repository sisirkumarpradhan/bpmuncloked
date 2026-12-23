// Modern SaaS / Explainer caption pill: positioned cleanly below the BPMN canvas (y = 1665)
// Crisp slate pill, white bold Inter, highlighted *word in luminous sky-cyan (#38BDF8).
import { ctx, clamp, lerp, seg, eob } from './lib.js';
import { T, lineWords } from './timing.js';

export const CAP = { y: 1665, size: 54, maxW: 880 };
let caps = [];

const nm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']+/g, '');

export function buildCaptions(script) {
  caps = [];
  script.lines.forEach((ln, i) => {
    const ws = lineWords(i);
    if (!ws.length) return;
    if (ln.caps) {
      let from = 0;
      const chunks = ln.caps.split('|').map((c) => c.trim()).filter(Boolean);
      chunks.forEach((c, j) => {
        const parts = c.split(/\s+/).filter(Boolean);
        const rawFirst = nm(parts[0].replace(/\*/g, ''));
        let idx = j === 0 ? 0 : ws.findIndex((w, k) => k > from && nm(w.w).startsWith(rawFirst.slice(0, 3)));
        if (idx < 0) idx = Math.min(ws.length - 1, Math.max(from + 1, Math.round((j / chunks.length) * ws.length)));
        from = idx;
        const words = parts.map((p) => ({ txt: p.replace(/^\*/, ''), hi: p.startsWith('*') }));
        caps.push({ line: i, s: ws[idx].s - 0.04, words });
      });
    } else {
      const words = ws.map((w) => ({ txt: w.w, hi: false }));
      caps.push({ line: i, s: ws[0].s - 0.04, words });
    }
  });
  caps.forEach((c, k) => {
    const next = caps[k + 1], lineEnd = T.lines[c.line].end;
    c.e = next ? (next.s - lineEnd > 0.5 && next.line !== c.line ? lineEnd + 0.28 : next.s) : T.dur;
  });
  return caps;
}

export const captionList = () => caps.map((c) => ({ ...c }));

export function drawCaption(t) {
  const c = caps.find((x) => t >= x.s && t < x.e);
  if (!c) return;
  const lt = t - c.s;
  const sc = lt < 0.12 ? lerp(0.94, 1.0, eob(seg(lt, 0, 0.12))) : 1.0;
  const fullTxt = c.words.map((w) => w.txt).join(' ');

  ctx.save();
  ctx.font = `800 ${CAP.size}px Inter`;
  const totalW = ctx.measureText(fullTxt).width;
  const fit = Math.min(1, CAP.maxW / Math.max(1, totalW));
  ctx.translate(540, CAP.y);
  ctx.scale(sc * fit, sc * fit);
  ctx.globalAlpha = 1;

  const padX = 36, padY = 22;
  const pw = totalW + padX * 2, ph = CAP.size + padY * 2;
  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.beginPath();
  ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 24);
  ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let x = -totalW / 2;
  c.words.forEach((w, idx) => {
    const str = w.txt + (idx < c.words.length - 1 ? ' ' : '');
    ctx.fillStyle = w.hi ? '#38BDF8' : '#F8FAFC';
    ctx.fillText(str, x, 2);
    x += ctx.measureText(str).width;
  });
  ctx.restore();
}
