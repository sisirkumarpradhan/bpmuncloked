// Blueprint BPM example shot list — zero cartoon avatars, 100% structural SaaS/BPMN graphics.
import { ctx, W, H, TAU, seg, eo, eio, clamp } from './core/lib.js';
import { L, T } from './core/timing.js';
import * as K from './core/kit.js';
const { P } = K;

export function buildShots() {
  const S = [], CUES = [];
  const add = (o) => (S.push(o), o);
  const cue = (t, type, o = {}) => CUES.push({ t: +t.toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const n = Math.max(1, T.lines.length);

  // Shot 0 — Before / After comparison
  add({
    id: 'S01',
    at: cut(0),
    note: 'Before/After workflow comparison',
    draw(lt) {
      K.studioBg(lt, false);
      K.header('AI + BPMN 2.0', 'Manual Diagrams vs AI Blueprints', seg(lt, 0, 0.35), P.blue);
      K.compareSplit(
        380,
        740,
        'MANUAL',
        ['Hours in Visio', 'Broken handoffs', 'Static screenshots', 'Zero XML export'],
        'AI + BPMN 2.0',
        ['Drafted in seconds', 'Valid pools & lanes', 'Logic gateways', 'Portable XML'],
        seg(lt, 0, 0.9),
        false
      );
      K.callout(120, 1210, 840, 'Structured diagrams beat static slides', P.blue, seg(lt, 0.5, 0.9));
      K.channelChrome('BPMN 2.0', true, false);
    },
  });
  cue(cut(0) + 0.08, 'snap');

  // Shot 1 — Full BPMN 2.0 Pool + Swimlanes + animated data token
  if (n > 1) {
    const st = cut(1);
    add({
      id: 'S02',
      at: st,
      note: 'BPMN 2.0 Pool, 3 Swimlanes, gateway X, animated token',
      draw(lt, d, t) {
        K.studioBg(t, false);
        K.header('PROCESS FLOW', 'Pools, Lanes & Gateways', seg(lt, 0, 0.35), P.cyan);
        K.toolbar('order-to-cash.bpmn', 'VALID', P.emerald, false, 315);
        const cy = K.pool(48, 410, 984, 780, 'ORDER PROCESS', ['Customer', 'Ops Team', 'ERP / AI'], seg(lt, 0, 0.3));
        K.startEvent(216, cy[0], 28, seg(lt, 0.1, 0.35), P.emerald);
        K.task(290, cy[0] - 58, 220, 116, ['Submit', 'Order'], 'plain', seg(lt, 0.18, 0.4), 0, P.blue, t);
        K.task(260, cy[1] - 58, 220, 116, ['Review', 'Request'], 'user', seg(lt, 0.25, 0.5), 0.6, P.blue, t);
        K.gateway(620, cy[1], 50, 'X', 'Valid?', seg(lt, 0.35, 0.6), 0.8, P.amber);
        K.task(510, cy[2] - 58, 220, 116, ['AI Sync &', 'Fulfill'], 'service', seg(lt, 0.42, 0.7), 0.9, P.emerald, t);
        K.endEvent(880, cy[2], 28, seg(lt, 0.55, 0.85), P.ink);

        const tok = (lt * 0.45) % 1;
        K.flow([[244, cy[0]], [290, cy[0]]], seg(lt, 0.15, 0.35), P.ink, '', 0, 0, false, tok);
        K.flow([[400, cy[0] + 58], [400, cy[1] - 90], [370, cy[1] - 90], [370, cy[1] - 58]], seg(lt, 0.25, 0.5), P.blue, '', 0, 0, false, tok);
        K.flow([[480, cy[1]], [570, cy[1]]], seg(lt, 0.35, 0.6), P.ink, '', 0, 0, false, tok);
        K.flow([[620, cy[1] + 50], [620, cy[2] - 58]], seg(lt, 0.45, 0.7), P.emerald, 'Yes', 672, (cy[1] + cy[2]) / 2, false, tok);
        K.flow([[730, cy[2]], [852, cy[2]]], seg(lt, 0.55, 0.8), P.ink, '', 0, 0, false, tok);
        K.channelChrome('BPMN 2.0', false, false);
      },
    });
    cue(st, 'whoosh');
    cue(st + 0.35, 'click');
  }

  // Remaining lines rotate across architecture stack, KPI dashboard, bar chart, XML box, and checklist
  for (let i = 2; i < n; i++) {
    const st = cut(i);
    const kind = (i - 2) % 4;
    if (kind === 0) {
      add({
        id: `S${String(i + 1).padStart(2, '0')}`,
        at: st,
        note: 'Architecture stack diagram',
        draw(lt, d, t) {
          K.studioBg(t, true);
          K.header('ARCHITECTURE', 'How Enterprise BPM Connects', seg(lt, 0, 0.35), P.cyan, true);
          K.stackLayers(
            84,
            390,
            912,
            [
              { title: 'Process Manager & BPMN', sub: 'Business rules, SOPs & swimlanes', color: P.blue },
              { title: 'AI Copilot / Agents', sub: 'Edge-case checks & draft generation', color: P.violet },
              { title: 'Process Intelligence', sub: 'Real event logs & bottleneck alerts', color: P.amber },
              { title: 'ERP / Core Systems', sub: 'Automated execution & XML portability', color: P.emerald },
            ],
            seg(lt, 0, 0.9),
            true
          );
          K.channelChrome('', false, true);
        },
      });
      cue(st, 'ping');
    } else if (kind === 1) {
      add({
        id: `S${String(i + 1).padStart(2, '0')}`,
        at: st,
        note: 'KPI tiles and bottleneck bar chart',
        draw(lt, d, t) {
          K.studioBg(t, false);
          K.header('IMPACT METRICS', 'Measure Every Bottleneck', seg(lt, 0, 0.35), P.emerald);
          K.kpiCard(48, 360, 470, 260, '3.2x', 'Modeling Speed', '▲ Faster drafts', P.blue, seg(lt, 0.05, 0.4));
          K.kpiCard(562, 360, 470, 260, '100%', 'BPMN 2.0 Valid', '▲ Audit ready', P.emerald, seg(lt, 0.15, 0.5));
          K.barChart(
            48,
            680,
            984,
            560,
            [
              { label: 'Manual Handoff Wait', value: 88, text: '4.2 days', color: P.rose },
              { label: 'Gateway Ambiguity', value: 64, text: '2.1 days', color: P.amber },
              { label: 'AI-Assisted Review', value: 24, text: '4 hours', color: P.emerald },
            ],
            seg(lt, 0.15, 0.95)
          );
          K.channelChrome('', false, false);
        },
      });
      cue(st, 'ping_hi');
    } else if (kind === 2) {
      add({
        id: `S${String(i + 1).padStart(2, '0')}`,
        at: st,
        note: 'XML/code export inspector',
        draw(lt, d, t) {
          K.studioBg(t, false);
          K.header('PORTABLE OUTPUT', 'Standard BPMN 2.0 XML', seg(lt, 0, 0.35), P.blue);
          K.codeBox(
            48,
            390,
            984,
            780,
            'order-process.bpmn',
            [
              '<bpmn:definitions id="Defs_1">',
              '  <bpmn:collaboration id="Collab">',
              '    <bpmn:participant name="Order"/>',
              '  </bpmn:collaboration>',
              '  <bpmn:process isExecutable="true">',
              '    <bpmn:startEvent id="Start_1"/>',
              '    <bpmn:userTask id="Review_1"/>',
              '    <bpmn:exclusiveGateway id="GW_1"/>',
              '    <bpmn:serviceTask id="AI_Sync"/>',
              '    <bpmn:endEvent id="End_1"/>',
              '  </bpmn:process>',
              '</bpmn:definitions>',
            ],
            seg(lt, 0, 0.85)
          );
          K.callout(120, 1230, 840, 'Import into Signavio, Camunda, or ARIS', P.emerald, seg(lt, 0.45, 0.8));
          K.channelChrome('', false, false);
        },
      });
      cue(st, 'key');
    } else {
      add({
        id: `S${String(i + 1).padStart(2, '0')}`,
        at: st,
        note: 'Executive checklist takeaway',
        draw(lt, d, t) {
          K.studioBg(t, false);
          K.header('ACTION PLAN', 'Architects Stay In Control', seg(lt, 0, 0.35), P.emerald);
          K.checklist(
            68,
            400,
            944,
            [
              'Map pools, lanes & real owners',
              'Validate every gateway condition',
              'Spot bottlenecks using process data',
              'Export clean standard BPMN XML',
            ],
            seg(lt, 0, 0.9)
          );
          K.callout(120, 1020, 840, 'Follow @BPMUnlocked for daily insights', P.blue, seg(lt, 0.45, 0.8));
          K.channelChrome('', false, false);
        },
      });
      cue(st, 'resolve');
    }
  }

  return { shots: S, cues: CUES };
}
