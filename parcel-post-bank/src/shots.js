// THE GUY WHO MAILED AN ENTIRE BANK: Tall Tale 3D (~35 s, 15 shots)
// True story (1916): W.H. Coltharp mailed ~15,000 pressed bricks via U.S. Parcel Post to build the Bank of Vernal, Utah.
import * as THREE from 'three';
import { ctx, clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as WD from './core/world.js';
import * as PR from './core/props.js';
import { Toon, PROPS, INK } from './core/toon.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, k) => a.clone().lerp(b, k);
const talk = (t, on = 1) => (on ? 0.25 + 0.75 * Math.abs(Math.sin(t * 13)) * (0.6 + 0.4 * Math.sin(t * 5.3)) : 0);
const blink = (t, off = 0) => (((t + off) % 3.2) < 0.12 ? 1 : 0);

// Cast: one hat + one neck thing per character, consistent all video
const LOOK = {
  coltharp: { body: '#3E5FA8', pattern: 'vest', patCol: '#243A6B', hat: 'bowler', hatCol: '#2A2638', band: '#E2B33C', neck: 'bowtie', neckCol: '#D8343F', extra: ['mustache'] },
  clerk: { body: '#4FB3A9', pattern: 'vest', patCol: '#2B5E73', hat: 'visor', hatCol: '#2F8F5B', neck: 'collar', extra: ['pencil'] },
  freight: { body: '#B5553C', pattern: 'overalls', patCol: '#4A3E36', hat: 'cap', hatCol: '#6E4E36', extra: ['mustache'] },
  boss: { body: '#4A4560', pattern: 'vest', patCol: '#2A2638', hat: 'tophat', hatCol: '#2A2638', neck: 'bowtie', neckCol: '#D8343F', dots: 1, extra: ['monocle', 'mustache'] },
  n1: { body: '#6FA35A', pattern: 'overalls', patCol: '#3E5FA8', hat: 'boater', hatCol: '#E8C77A', band: '#B5372E' },
  n2: { body: '#E58A6A', pattern: 'apron', patCol: '#FFF4E0', hat: 'flower', hatCol: '#F29BB5', extra: ['glasses', 'blush'] },
  n3: { body: '#F2C230', pattern: 'stripes', patCol: '#D49E20', hat: 'cap', hatCol: '#3B3346', extra: ['freckles'] },
};
const person = (k, opts) => new Toon({ ...LOOK[k], extra: [...(LOOK[k].extra || [])] }, opts);

// Clean 2D vintage route map overlay (stays well above caption zone y=1340)
function drawRouteMap(enter, crowK, stampK) {
  const sc = lerp(0.84, 1, eob(enter));
  ctx.save();
  ctx.translate(540, 620);
  ctx.rotate(lerp(-0.08, -0.02, eo(enter)));
  ctx.scale(sc, sc);
  ctx.globalAlpha = clamp(enter * 1.4);

  // Drop shadow + parchment card
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.roundRect(-410, -340, 840, 700, 26); ctx.fill();
  ctx.fillStyle = '#F4EBD6';
  ctx.beginPath(); ctx.roundRect(-426, -356, 840, 700, 26); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.roundRect(-406, -336, 800, 660, 18); ctx.stroke();

  // Subtle parchment map grid lines
  ctx.strokeStyle = 'rgba(120,96,60,0.16)'; ctx.lineWidth = 3;
  for (let x = -320; x <= 320; x += 106) { ctx.beginPath(); ctx.moveTo(x, -210); ctx.lineTo(x, 280); ctx.stroke(); }
  for (let y = -180; y <= 240; y += 105) { ctx.beginPath(); ctx.moveTo(-380, y); ctx.lineTo(360, y); ctx.stroke(); }

  // Header
  ctx.fillStyle = INK; ctx.font = '900 50px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SALT LAKE  →  VERNAL', -6, -268);
  ctx.fillStyle = '#B5372E'; ctx.fillRect(-310, -228, 608, 8);

  // Mountain silhouettes between the cities
  ctx.fillStyle = '#B8A88A';
  [[-120, 40, 95, 110], [-20, 60, 120, 140], [100, 45, 90, 100]].forEach(([mx, my, mw, mh]) => {
    ctx.beginPath(); ctx.moveTo(mx - mw, my + 80); ctx.lineTo(mx, my - mh + 60); ctx.lineTo(mx + mw, my + 80); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFFDF4';
    ctx.beginPath(); ctx.moveTo(mx - mw * 0.28, my - mh * 0.35 + 60); ctx.lineTo(mx, my - mh + 60); ctx.lineTo(mx + mw * 0.28, my - mh * 0.35 + 60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#B8A88A';
  });

  const ax = -280, ay = 100, bx = 268, by = 100;
  // Winding 400-mile freight route (bottom red dashed loop)
  ctx.save();
  ctx.strokeStyle = '#C8283A'; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.setLineDash([22, 18]);
  ctx.beginPath();
  ctx.moveTo(ax, ay + 18);
  ctx.bezierCurveTo(ax + 40, 240, -100, 215, 0, 195);
  ctx.bezierCurveTo(100, 175, bx - 40, 245, bx, by + 18);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#FFFDF4';
  ctx.beginPath(); ctx.roundRect(-270, 252, 528, 60, 14); ctx.fill();
  ctx.fillStyle = '#C8283A'; ctx.font = '900 36px Inter';
  ctx.fillText('FREIGHT: ~400 MI  $$$$', -6, 283);

  // Straight-line crow-flies mail route (gold solid arrow)
  if (crowK > 0) {
    const px = lerp(ax, bx, crowK);
    ctx.strokeStyle = INK; ctx.lineWidth = 22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay - 36); ctx.lineTo(px, ay - 36); ctx.stroke();
    ctx.strokeStyle = '#F2C230'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(ax, ay - 36); ctx.lineTo(px, ay - 36); ctx.stroke();
    if (crowK > 0.08) {
      // arrowhead
      ctx.fillStyle = '#F2C230'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(px + 20, ay - 36); ctx.lineTo(px - 18, ay - 60); ctx.lineTo(px - 18, ay - 12); ctx.closePath(); ctx.fill(); ctx.stroke();
      // simple cartoon crow flying above the tip
      const cx = px - 10, cy = ay - 96 + Math.sin(crowK * 14) * 8;
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.ellipse(cx, cy, 24, 15, -0.1, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - 10, cy - 4); ctx.quadraticCurveTo(cx - 34, cy - 38, cx + 6, cy - 22); ctx.fill();
      ctx.fillStyle = '#F2C230';
      ctx.beginPath(); ctx.moveTo(cx + 22, cy - 2); ctx.lineTo(cx + 42, cy + 4); ctx.lineTo(cx + 20, cy + 8); ctx.closePath(); ctx.fill();
    }
    if (crowK > 0.55) {
      ctx.fillStyle = '#2E6B5A'; ctx.font = '900 42px Inter';
      ctx.fillText('MAIL: ~125 MI', -6, -124);
    }
  }

  // City pins
  [[ax, ay, 'SLC'], [bx, by, 'VERNAL']].forEach(([x, y, lab]) => {
    ctx.fillStyle = '#D8343F'; ctx.strokeStyle = INK; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y, 22, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFDF4'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
    ctx.fillStyle = INK; ctx.font = '900 32px Inter'; ctx.fillText(lab, x, y - 82);
  });

  // Big green HALF PRICE! stamp on S08
  if (stampK > 0) {
    ctx.save();
    ctx.translate(10, -15); ctx.rotate(-0.14);
    const s = lerp(2.4, 0.96, eo(stampK));
    ctx.scale(s, s);
    ctx.globalAlpha = Math.min(1, stampK * 1.6);
    ctx.fillStyle = '#FFFDF4';
    ctx.beginPath(); ctx.roundRect(-210, -70, 420, 140, 20); ctx.fill();
    ctx.strokeStyle = '#2F8F5B'; ctx.lineWidth = 14; ctx.stroke();
    ctx.fillStyle = '#2F8F5B'; ctx.font = '900 62px Inter';
    ctx.fillText('HALF PRICE!', 0, 2);
    ctx.restore();
  }
  ctx.restore();
}

export function buildShots(E) {
  const S = [], CUES = [];
  const add = (o) => (S.push(o), o);
  const cue = (t, type, o = {}) => CUES.push({ t: +t.toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.06);
  const cam = camera(36);
  const LOOKS = {
    street: { bloom: 0.14, aperture: 0.001, maxblur: 0.007 },
    room: { bloom: 0.28, aperture: 0.0009, maxblur: 0.007 },
    field: { bloom: 0.22, aperture: 0.0009, maxblur: 0.006 },
  };
  const shoot = (scene, people, from, to, at, at2, k, look, focus) => {
    if (cam.fov !== (look.fov || 36)) { cam.fov = look.fov || 36; cam.updateProjectionMatrix(); }
    cam.position.copy(mix(from, to, k));
    const target = at2 ? mix(at, at2, k) : at;
    cam.lookAt(target);
    people.forEach((p) => p.face(cam));
    E.render(scene, cam, { ...look, focus: focus ?? cam.position.distanceTo(target) });
  };

  // ── Sets ─────────────────────────────────────────────────────────────────
  const SHOP_ORDER = [
    ['BAKERY', '#C9603F', 'brick', '#D8343F'],
    ['GENERAL STORE', '#6FA3B8', 'wood', null],
    ['BARBER', '#E3C16F', 'wood', '#3C6FB6'],
    ['HARDWARE', '#C98A4A', 'wood', '#2E4E3F'],
    ['CAFE', '#E58A6A', 'wood', '#D8343F'],
    ['TAILOR', '#B98ACF', 'wood', '#2E4E3F'],
    ['PHARMACY', '#5FA39A', 'wood', '#D8343F'],
    ['BANK', '#B5553C', 'brick', '#E2B33C'],
    ['POST OFFICE', '#7FA36A', 'brick', '#2E4E8A'],
    ['GRAND HOTEL', '#9E4A3A', 'brick', null],
  ];
  const ST = WD.mainStreet(E, { shops: SHOP_ORDER, len: 58 });
  const PO = ST.buildings.find((b) => b.name === 'POST OFFICE' && b.side === -1) || ST.buildings.find((b) => b.name === 'POST OFFICE');
  const BK = ST.buildings.find((b) => b.name === 'BANK' && b.side === -1) || ST.buildings.find((b) => b.name === 'BANK');
  ST.sun.key.target.position.set(-4, 0, (PO.z + BK.z) * 0.5);
  ST.sun.key.position.set(6, 14, (PO.z + BK.z) * 0.5 + 8);

  const stCol = person('coltharp'), stFreight = person('freight');
  const stN1 = person('n1'), stN2 = person('n2'), stN3 = person('n3');
  [stCol, stFreight, stN1, stN2, stN3].forEach((p) => ST.scene.add(p.group));

  // Brick stacks & stamped crates outside the BANK / POST OFFICE
  const bankCrates = [];
  for (let i = 0; i < 6; i++) {
    const c = PR.brickCrate({ stamps: 2 + (i % 3), labelText: '50 LB' });
    c.position.set(-5.3 + (i % 2) * 0.92, 0.18 + (i >= 4 ? 0.42 : 0), BK.z - 1.2 + Math.floor((i % 4) / 2) * 0.72);
    c.rotation.y = Math.PI * 0.5 + (i % 2 ? 0.08 : -0.1);
    ST.scene.add(c);
    bankCrates.push(c);
  }
  const bigBrickPiles = [];
  for (let i = 0; i < 5; i++) {
    const bs = PR.brickStack(4, 3 + (i % 2), 2);
    bs.position.set(-5.35 + (i % 2) * 0.8, 0.18, PO.z - 1.5 + i * 0.65);
    bs.rotation.y = (i % 2 ? 0.12 : -0.06);
    ST.scene.add(bs);
    bigBrickPiles.push(bs);
  }
  const bankHeroSign = PR.bankSign();
  bankHeroSign.position.set(-6.05, 4.95, BK.z);
  bankHeroSign.rotation.y = Math.PI / 2;
  bankHeroSign.visible = false;
  ST.scene.add(bankHeroSign);
  const stPeople = () => [...ST.people, stCol, stFreight, stN1, stN2, stN3];

  const view = (scene, from, look, people = []) => {
    const c = new THREE.PerspectiveCamera(42, 4 / 3, 0.1, 800);
    c.position.copy(from); c.lookAt(look); people.forEach((p) => p.face(c));
    const t = WD.snapshot(E, scene, c); t.wrapS = THREE.RepeatWrapping; return t;
  };

  // Post Office interior
  const IN = WD.interior(E, {
    wall: '#2F6B5A', motif: '#3B7D69', ceiling: '#5A3A2A', signText: 'PARCEL POST',
    view: view(ST.scene, V3(2, 2.0, BK.z - 10), V3(-3, 2.5, BK.z + 8), ST.people),
    picture: false,
  });
  {
    const cb = PR.cubbies(2.6, 2.2); cb.position.set(-2.4, 0.95, -6.75); IN.scene.add(cb);
    const sb = WD.signBoard('U.S. POST OFFICE', { w: 3.1, h: 0.5, bg: '#2E4E8A', fg: '#F2E6CF' }); sb.position.set(0, 3.55, -6.86); IN.scene.add(sb);
    const p1 = PR.brickStack(4, 4, 2); p1.position.set(-2.9, 0, -2.5); IN.scene.add(p1);
    const p2 = PR.brickStack(3, 3, 2); p2.position.set(-2.1, 0, -3.3); p2.rotation.y = 0.2; IN.scene.add(p2);
  }
  const scale = PR.platformScale(); scale.position.set(2.7, 1.18, -2.0); IN.scene.add(scale);
  const scaleCrate = PR.brickCrate({ stamps: 3, labelText: '49.5 LB', openTop: true });
  scaleCrate.position.set(2.7, 1.26, -1.96);
  IN.scene.add(scaleCrate);
  const dropBricks = [];
  for (let i = 0; i < 4; i++) {
    const b = PR.singleBrick(0.28, 0.14, 0.16, ['#C85A3A', '#D46845', '#B84E32', '#CE613F'][i]);
    b.visible = false;
    IN.scene.add(b);
    dropBricks.push(b);
  }
  const counterCrates = [];
  for (let i = 0; i < 3; i++) {
    const c = PR.brickCrate({ stamps: 4, labelText: '54¢' });
    c.position.set(2.7, 1.18 + i * 0.42, -3.45);
    c.rotation.y = (i - 1) * 0.14;
    c.visible = false;
    IN.scene.add(c);
    counterCrates.push(c);
  }
  const inClerk = person('clerk'), inCol = person('coltharp');
  inClerk.at(3.55, 0, -2.5); inCol.at(1.5, 0, -2.45);
  [inClerk, inCol].forEach((p) => IN.scene.add(p.group));
  const inPeople = [inClerk, inCol];

  // Meadow (Vernal valley — no railroad!)
  const MD = WD.meadow(E, { fenceOn: false });
  MD.sun.key.position.set(9, 14, 8); MD.sun.key.target.position.set(2, 0, -3);
  const post = PR.signpost([['VERNAL, UT', 'r'], ['NO RAILROAD', 'l']]); post.position.set(1.6, 0, -1.5); MD.scene.add(post);
  const mdCol = person('coltharp'); mdCol.at(-0.6, 0, -1.2); MD.scene.add(mdCol.group);
  const mdPeople = [mdCol];

  // Railway meadow (mail train loaded with brick stacks)
  const TR = WD.meadow(E, { fenceOn: false, treesOn: false });
  TR.sun.key.position.set(6, 12, 10); TR.sun.key.target.position.set(0, 0, -12);
  const rl = PR.rails(400); rl.position.set(0, 0, -12); TR.scene.add(rl);
  const tr = PR.train(); tr.position.set(0, 0, -12); TR.scene.add(tr);
  {
    const p = WD.pole(6);
    for (let x = -50; x < 70; x += 14) { const q = p.clone(); q.position.set(x, 0, -15); TR.scene.add(q); }
    for (let i = 0; i < 4; i++) {
      const bs = PR.brickStack(4, 3 + (i % 2), 2);
      bs.position.set(-6 + i * 3.8, 0, -7.8 + (i % 2) * 0.6);
      TR.scene.add(bs);
    }
  }

  // Postmaster General's office
  const OF = WD.interior(E, {
    w: 7, depth: 6, wall: '#2E4E8A', motif: '#3A5E9C', ceiling: '#2A2638', floor: '#7A3E24',
    signText: null, counterOn: false, litter: false,
    view: view(ST.scene, V3(0, 6, 6), V3(0, 3, -40)),
  });
  const dk = PR.desk(2.4); dk.position.set(0.4, 0, -3.2); OF.scene.add(dk);
  {
    const fl = WD.signBoard('POSTMASTER GENERAL', { w: 2.5, h: 0.42, bg: '#2A2638', fg: '#E2B33C' }); fl.position.set(0, 3.55, -5.88); OF.scene.add(fl);
    const deskBrick = PR.brickStack(2, 2, 1); deskBrick.position.set(-0.55, 0.88, -3.05); OF.scene.add(deskBrick);
  }
  const ofBoss = person('boss'); ofBoss.at(0.4, 0, -3.95); OF.scene.add(ofBoss.group);

  // Sunset main street finale (Bank of Vernal stands proud!)
  const END = WD.mainStreet(E, { shops: SHOP_ORDER, len: 48, dusk: true, people: false, cars: false });
  const endBK = END.buildings.find((b) => b.name === 'BANK' && b.side === -1) || END.buildings.find((b) => b.name === 'BANK');
  END.sun.key.target.position.set(-5, 1.5, endBK.z);
  const endSign = PR.bankSign(); endSign.position.set(-6.05, 5.2, endBK.z); endSign.rotation.y = Math.PI / 2; END.scene.add(endSign);
  for (let i = 0; i < 3; i++) {
    const c = PR.brickCrate({ stamps: 3, labelText: '50 LB' });
    c.position.set(-5.2 + i * 0.1, 0.18, endBK.z - 2.4 + i * 0.65);
    END.scene.add(c);
  }
  const eCol = person('coltharp'), eN1 = person('n1'), eN2 = person('n2'), eN3 = person('n3');
  [eCol, eN1, eN2, eN3].forEach((p) => END.scene.add(p.group));
  eCol.at(-4.5, 0.18, endBK.z + 0.1);
  eN1.at(-4.7, 0.18, endBK.z + 1.3);
  eN2.at(-4.6, 0.18, endBK.z - 1.1);
  eN3.at(-3.9, 0.18, endBK.z + 2.0);
  const endPeople = [eCol, eN1, eN2, eN3];

  // Hide helper
  const hideStreetCast = () => { [stCol, stFreight, stN1, stN2, stN3].forEach((p) => (p.group.visible = false)); };

  // ── S01 · HOOK: "In 1916, a guy in Utah" ─────────────────────────────────
  const s1b = Wd('mailed', 0) - 0.08;
  {
    const st = cut(0);
    add({
      id: 'S01', at: st, note: 'crane down main street to the BANK; Coltharp grins beside crates of bricks',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        hideStreetCast();
        stCol.group.visible = true;
        stCol.at(-4.5, 0.18, BK.z + 0.3);
        stCol.set({ mood: 'proud', armR: [130, -25], holdR: PROPS.brick, armL: [30, -30], blink: blink(t), v: 'br' });
        bankCrates.forEach((c, i) => { c.visible = true; c.scale.setScalar(1); });
        bigBrickPiles.forEach((p) => (p.visible = false));
        bankHeroSign.visible = true;
        shoot(ST.scene, streetPeopleSafe(), V3(1.6, 5.8, BK.z + 16), V3(-1.3, 1.85, BK.z + 5.6), V3(-4.6, 3.0, BK.z - 2.0), V3(-4.9, 1.35, BK.z + 0.1), k, { ...LOOKS.street, fov: 44 });
        blit();
      },
    });
    cue(st + 0.04, 'whoosh', { gain: 0.6 });
    cue(Wd('1916', 0), 'ding', { gain: 0.75 });
  }
  function streetPeopleSafe() { return stPeople().filter((p) => p.group.visible); }

  // ── S02 · "mailed himself an entire bank." ───────────────────────────────
  {
    const st = s1b;
    add({
      id: 'S02', at: st, note: 'post office counter: brick crate slams on scale, clerk shocked, Coltharp smug',
      draw(lt, d, t, blit) {
        const k = eo(clamp(lt / d));
        scale.visible = true; scaleCrate.visible = true; scaleCrate.position.set(2.7, 1.26, -1.96);
        scale.set(lerp(12, 49.5, eob(seg(lt, 0, 0.45))));
        dropBricks.forEach((b) => (b.visible = false));
        counterCrates.forEach((c) => (c.visible = false));
        inCol.group.visible = true; inCol.at(1.68, 0, -2.35);
        inCol.set({ mood: 'smug', armR: [55, -70], holdR: PROPS.brick, armL: [25, 10], blink: blink(t), v: 'br' });
        inClerk.at(3.55, 0, -2.5);
        inClerk.set({ mood: lt > 0.25 ? 'shock' : 'neutral', armL: [45, -25], armR: [45, -25], sweat: 1 });
        shoot(IN.scene, inPeople, V3(1.85, 1.95, 2.95), V3(1.95, 1.9, 2.25), V3(2.48, 1.78, -2.3), null, k, { ...LOOKS.room, fov: 50 });
        blit();
      },
    });
    cue(st, 'whoosh');
    cue(st + 0.28, 'boing', { gain: 0.65 });
  }

  // ── S03 · "One brick at a time." ─────────────────────────────────────────
  {
    const st = cut(1), wBrick = Wd('brick', 1);
    add({
      id: 'S03', at: st, note: 'close-up: bricks drop one by one onto the shipping crate',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        scale.visible = true; scaleCrate.visible = true; scale.set(49.5);
        inCol.group.visible = false; inClerk.at(3.55, 0, -2.5);
        inClerk.set({ mood: 'shock', sweat: 1, armL: [30, -20], armR: [30, -20] });
        dropBricks.forEach((b, i) => {
          const bt = st + 0.1 + i * 0.28;
          const a = clamp((t - bt) / 0.22);
          b.visible = a > 0;
          b.position.set(2.45 + (i % 2) * 0.38, lerp(2.8, 1.72 + Math.floor(i / 2) * 0.145, eo(a)), -1.96);
          b.rotation.y = (i % 2 ? 0.08 : -0.06);
        });
        shoot(IN.scene, inPeople, V3(0.95, 2.4, 0.25), V3(1.15, 2.25, -0.15), V3(2.65, 1.55, -2.0), null, k, LOOKS.room, 2.0);
        blit();
      },
    });
    cue(st, 'whoosh');
    [0, 0.28, 0.56, 0.84].forEach((o) => cue(st + 0.1 + o, 'plop', { gain: 0.85 }));
    cue(wBrick, 'tock', { gain: 0.7 });
  }

  // ── S04 · "See, his town had no railroad," ───────────────────────────────
  {
    const st = cut(2), wr = Wd('railroad', 2);
    add({
      id: 'S04', at: st, note: 'meadow: VERNAL / NO RAILROAD signpost, Coltharp worried with empty hills',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        post.visible = true;
        mdCol.at(-0.75, 0, -1.0);
        mdCol.set({ mood: t > wr - 0.1 ? 'sad' : 'worried', sweat: 1, armR: [120, -110], armL: [20, 10], look: [0.5, -0.3], blink: blink(t) });
        shoot(MD.scene, mdPeople, V3(0.8, 1.95, 8.2), V3(0.65, 1.85, 7.0), V3(0.95, 1.6, -1.4), null, k, { ...LOOKS.field, fov: 50 });
        blit();
      },
    });
    cue(st, 'whoosh');
    cue(wr, 'zip', { gain: 0.55 });
  }

  // ── S05 · "so hauling bricks by freight cost a fortune." ─────────────────
  {
    const st = cut(3), wf = Wd('freight', 3);
    add({
      id: 'S05', at: st, note: 'freight driver waves giant $$$ ticket while Coltharp sweats over empty purse',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        hideStreetCast();
        stCol.group.visible = true; stFreight.group.visible = true;
        bankHeroSign.visible = false;
        bankCrates.forEach((c) => (c.visible = false));
        stCol.at(-4.55, 0.18, BK.z + 0.65);
        stFreight.at(-4.75, 0.18, BK.z - 0.65);
        stFreight.set({ mood: 'smug', armR: [115, -55], holdR: PROPS.ticket, talk: talk(t, t < wf + 0.7), v: 'tk' });
        stCol.set({ mood: 'worried', sweat: 1, armL: [45, -80], holdL: PROPS.purse, look: [-0.4, 0.5], v: 'pu' });
        shoot(ST.scene, streetPeopleSafe(), V3(-0.15, 1.9, BK.z + 1.9), V3(-0.65, 1.8, BK.z + 1.35), V3(-4.65, 1.45, BK.z + 0.05), null, k, { ...LOOKS.street, fov: 42 });
        blit();
      },
    });
    cue(st, 'whoosh');
    cue(wf, 'boing', { gain: 0.65 });
  }

  // ── S06 · "Then he spotted a loophole." ──────────────────────────────────
  {
    const st = cut(4), wl = Wd('loophole', 4);
    add({
      id: 'S06', at: st, note: 'Coltharp flips open RULES book; eyes light up on loophole',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        dropBricks.forEach((b) => (b.visible = false));
        counterCrates.forEach((c) => (c.visible = false));
        scale.visible = true; scaleCrate.visible = false;
        inClerk.at(3.55, 0, -2.5);
        inClerk.set({ mood: 'neutral', armL: [20, 10], armR: [20, 10], look: [-0.6, 0] });
        inCol.group.visible = true; inCol.at(1.5, 0, -2.35);
        const aha = t > wl - 0.1;
        inCol.set({ mood: aha ? 'happy' : 'sly', armR: [90, -35], armL: [50, -40], holdR: PROPS.book('RULES', 1), v: 'rb' + (aha ? 1 : 0), bob: aha ? -Math.abs(Math.sin((t - wl) * 10)) * 10 : 0 });
        shoot(IN.scene, inPeople, V3(0.15, 1.85, 1.05), V3(0.45, 1.8, 0.35), V3(1.85, 1.5, -2.35), null, k, { ...LOOKS.room, fov: 42 });
        blit();
      },
    });
    cue(st, 'whoosh');
    cue(wl, 'ding', { gain: 0.85 });
    cue(wl + 0.05, 'sparkle', { gain: 0.6 });
  }

  // ── S07 · "The post office charged straight-line miles," ─────────────────
  {
    const st = cut(5), wm = Wd('miles', 5);
    add({
      id: 'S07', at: st, note: 'vintage map card over sunny meadow: 400 MI freight road vs straight 125 MI crow-flies arrow',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        post.visible = false;
        mdCol.at(-0.7, 0, -1.0); mdCol.set({ mood: 'smug' });
        shoot(MD.scene, [], V3(-1.5, 2.5, 6.2), V3(1.5, 3.0, 5.2), V3(0, 2.0, -8), null, k, { ...LOOKS.field, aperture: 0.0025, maxblur: 0.01 });
        blit();
        const enter = clamp(lt / 0.35);
        const crowK = eo(clamp((t - st - 0.35) / Math.max(0.5, wm - st - 0.15)));
        drawRouteMap(enter, crowK, 0);
      },
    });
    cue(st, 'whoosh');
    cue(st + 0.38, 'slide', { dur: 0.85, gain: 0.65 });
  }

  // ── S08 · "cutting the price in half." ───────────────────────────────────
  {
    const st = cut(6), wh = Wd('half', 6);
    add({
      id: 'S08', at: st, note: 'map card slams HALF PRICE stamp on "half"',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        post.visible = false;
        shoot(MD.scene, [], V3(1.5, 3.0, 5.2), V3(2.2, 2.7, 4.4), V3(0, 2.0, -8), null, k, { ...LOOKS.field, aperture: 0.0025, maxblur: 0.01 });
        blit();
        const stampK = clamp((t - wh + 0.05) / 0.22);
        drawRouteMap(1, 1, stampK);
      },
    });
    cue(st, 'whoosh', { gain: 0.5 });
    cue(wh, 'stamp', { gain: 0.95 });
    cue(wh + 0.08, 'sparkle', { gain: 0.55 });
  }

  // ── S09 · "So he wrapped fifteen thousand bricks," ─────────────────────────
  {
    const st = cut(7), wb = Wd('bricks', 7);
    add({
      id: 'S09', at: st, note: 'brick stacks pop up rapidly on main street with 15,000 BRICKS counter',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        hideStreetCast();
        stCol.group.visible = true;
        stCol.at(-4.5, 0.18, PO.z + 0.2);
        stCol.set({ mood: 'laugh', armL: [140, 10], armR: [140, 10], legs: 'jump', bob: -Math.abs(Math.sin(t * 10)) * 8 });
        bankCrates.forEach((c) => (c.visible = true));
        bigBrickPiles.forEach((p, i) => {
          const a = clamp((lt - i * 0.18) / 0.28);
          p.visible = a > 0;
          p.scale.setScalar(eob(a) || 0.001);
        });
        shoot(ST.scene, streetPeopleSafe(), V3(-0.8, 2.35, PO.z + 6.8), V3(-1.3, 1.75, PO.z + 4.8), V3(-5.1, 1.35, PO.z - 0.1), null, k, LOOKS.street);
        blit();
        // clean brick counter pill in upper frame
        const cnt = Math.round(lerp(1200, 15000, eo(clamp(lt / Math.max(0.4, wb - st + 0.2)))));
        ctx.save();
        ctx.translate(540, 290);
        const ps = eob(clamp(lt / 0.25));
        ctx.scale(ps, ps);
        ctx.fillStyle = '#FFFDF4'; ctx.strokeStyle = INK; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.roundRect(-270, -68, 540, 136, 28); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#B5372E'; ctx.font = '900 66px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(cnt.toLocaleString() + ' BRICKS', 0, 2);
        ctx.restore();
      },
    });
    cue(st, 'whoosh');
    [0, 0.18, 0.36, 0.54, 0.72].forEach((o) => cue(st + o, 'pop', { gain: 0.75 }));
  }

  // ── S10 · "packed ten in each crate under fifty pounds," ───────────────────
  {
    const st = cut(8), wp = Wd('pounds', 8);
    add({
      id: 'S10', at: st, note: 'dial close-up: needle swings up and trembles right under 50 LIMIT',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        scale.visible = true; scaleCrate.visible = true;
        dropBricks.forEach((b) => (b.visible = false));
        counterCrates.forEach((c) => (c.visible = false));
        const a = clamp(lt / Math.max(0.5, wp - st - 0.1));
        scale.set(49.5 * eob(a) + Math.sin(t * 28) * (a >= 1 ? 0.35 : 0));
        inCol.group.visible = false;
        inClerk.at(3.55, 0, -2.5);
        inClerk.set({ mood: 'neutral', look: [-0.6, 0.5] });
        const dial = V3(2.7, 2.8, -2.28);
        shoot(IN.scene, inPeople, V3(2.55, 2.88, -0.55), V3(2.68, 2.82, -1.05), dial, null, k, { ...LOOKS.room, aperture: 0.002 }, 1.25);
        blit();
      },
    });
    cue(st, 'whoosh');
    cue(st + 0.15, 'slide', { dur: 0.8, gain: 0.6 });
    cue(wp, 'ding', { gain: 0.8 });
  }

  // ── S11 · "and slapped fifty-four cents on every box." ───────────────────
  {
    const st = cut(9);
    add({
      id: 'S11', at: st, note: 'clerk happily stamps stack of 54-cent brick crates',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        scale.visible = false; scaleCrate.visible = false;
        counterCrates.forEach((c, i) => {
          const a = clamp((lt - i * 0.25) / 0.2);
          c.visible = a > 0;
          c.scale.setScalar(eob(a) || 0.001);
        });
        const hit = (lt % 0.36) / 0.36;
        inClerk.at(3.55, 0, -3.1);
        inClerk.set({ mood: 'happy', armR: [lerp(150, 92, eo(hit)), -20], holdR: PROPS.stamp, armL: [30, -30], v: 'st', bob: (1 - hit) * 6 });
        inCol.group.visible = true; inCol.at(1.72, 0, -2.6);
        inCol.set({ mood: 'proud', armR: [50, -60], holdR: PROPS.cash(2), v: 'cs' });
        shoot(IN.scene, inPeople, V3(1.7, 2.05, 2.5), V3(1.85, 1.95, 1.8), V3(2.55, 1.75, -2.85), null, k, { ...LOOKS.room, fov: 52 });
        blit();
      },
    });
    cue(st, 'whoosh');
    for (let i = 1; i <= 5; i++) cue(st + i * 0.36 - 0.04, 'stamp', { gain: 0.85 });
  }

  // ── S12 · "Tons of bricks flooded the mail train," ───────────────────────
  {
    const st = cut(10);
    add({
      id: 'S12', at: st, note: 'wide railway: steam train with U.S. MAIL car puffs past brick piles',
      draw(lt, d, t, blit) {
        const k = clamp(lt / d);
        const x = -11 + lt * 6.0;
        tr.position.x = x; tr.update(t);
        shoot(TR.scene, [], V3(x + 8.5, 1.7, -2.6), V3(x + 5.8, 2.8, -3.8), V3(x + 0.5, 2.0, -12), V3(x - 1.5, 2.0, -12), k, { ...LOOKS.field, aperture: 0.0005, fov: 48 }, 11);
        blit();
      },
    });
    cue(st, 'whoosh');
    cue(st + 0.05, 'chug', { dur: Math.max(1.2, cut(11) - st), gain: 0.9 });
  }

  // ── S13 · "until Washington capped mail at two hundred pounds a day." ────
  {
    const st = cut(11), wc = Wd('capped', 11);
    add({
      id: 'S13', at: st, note: 'Postmaster General slams rubber stamp; NOTICE: 200 LBS MAX pops on screen',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / d));
        const hit = clamp((t - wc + 0.15) / 0.18);
        ofBoss.set({ mood: t > wc ? 'angry' : 'neutral', armR: [lerp(45, 145, eo(seg(lt, 0, Math.max(0.2, wc - st - 0.15)))) - hit * 115, -20], holdR: PROPS.rubberStamp, armL: [20, 10], v: 'rs' });
        shoot(OF.scene, [ofBoss], V3(0.55, 1.75, 0.45), V3(0.45, 1.68, -0.45), V3(0.4, 1.45, -4), null, k, LOOKS.room);
        blit();
        const pop = clamp((t - wc) / 0.2);
        if (pop > 0) {
          ctx.save();
          ctx.translate(540, 415);
          ctx.rotate(lerp(-0.32, -0.04, eo(pop)));
          const sc = lerp(1.75, 0.82, eo(pop));
          ctx.scale(sc, sc);
          ctx.fillStyle = 'rgba(0,0,0,0.36)'; ctx.fillRect(-265, -275, 550, 570);
          ctx.fillStyle = '#F4EBD6'; ctx.fillRect(-285, -295, 550, 570);
          ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.strokeRect(-265, -275, 510, 530);
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = INK; ctx.font = '900 84px Inter'; ctx.fillText('NOTICE', -10, -195);
          ctx.fillStyle = '#B5372E'; ctx.fillRect(-190, -135, 360, 10);
          ctx.font = '900 82px Inter'; ctx.fillText('200 LBS', -10, -35);
          ctx.fillStyle = INK; ctx.font = '800 50px Inter'; ctx.fillText('MAX PER DAY', -10, 52);
          ctx.font = '800 40px Inter'; ctx.fillText('PER PERSON', -10, 114);
          ctx.font = '800 28px Inter'; ctx.fillText('POSTMASTER GENERAL', -10, 200);
          ctx.restore();
        }
      },
    });
    cue(st, 'whoosh');
    cue(wc, 'stamp', { gain: 1.0 });
    cue(wc + 0.04, 'slam', { gain: 0.7 });
  }

  // ── S14 · "So he mailed the rest to his neighbors," ──────────────────────
  {
    const st = cut(12);
    add({
      id: 'S14', at: st, note: 'neighbors cheerfully parade brick crates down the boardwalk toward the bank',
      draw(lt, d, t, blit) {
        const k = clamp(lt / d);
        hideStreetCast();
        bankCrates.forEach((c) => (c.visible = true));
        bigBrickPiles.forEach((p) => (p.visible = true, p.scale.setScalar(1)));
        bankHeroSign.visible = true;
        [stN1, stN2, stN3].forEach((p, i) => {
          p.group.visible = true;
          p.at(-4.55 - (i % 2) * 0.45, 0.18, PO.z + 0.4 + i * 1.45 + k * 2.2);
          p.set({ legs: 'walk', phase: t * 8 + i * 1.9, mood: i === 1 ? 'laugh' : 'happy', armR: [55, -75], holdR: PROPS.crate, armL: [30, -30], v: 'cr' });
        });
        stCol.group.visible = true;
        stCol.at(-4.2, 0.18, BK.z + 0.9);
        stCol.set({ mood: 'smug', armR: [130, 10], armL: [30, -30] });
        shoot(ST.scene, streetPeopleSafe(), V3(0.8, 1.95, BK.z + 6.4), V3(-0.2, 1.8, BK.z + 4.4), V3(-4.6, 1.35, (BK.z + PO.z) * 0.5), null, eio(k), { ...LOOKS.street, fov: 44 });
        blit();
      },
    });
    cue(st, 'whoosh');
    cue(st + 0.25, 'pop', { gain: 0.65 });
    cue(st + 0.7, 'boing', { gain: 0.55 });
  }

  // ── S15 · "and that bank still stands today." (sunset finale!) ───────────
  {
    const st = cut(13);
    add({
      id: 'S15', at: st, note: 'warm golden-pink sunset crane up on the proud Bank of Vernal & cheering town',
      draw(lt, d, t, blit) {
        const k = eio(clamp(lt / Math.max(1.2, d - 0.2)));
        eCol.set({ mood: 'proud', armR: [150, 15], holdR: PROPS.brick, armL: [30, -20], blink: blink(t), v: 'br' });
        eN1.set({ mood: 'laugh', armL: [145, 10], armR: [145, 10], legs: Math.sin(t * 9) > 0.2 ? 'jump' : 'stand' });
        eN2.set({ mood: 'happy', armR: [150 + Math.sin(t * 8) * 14, 10], armL: [30, 10] });
        eN3.set({ mood: 'laugh', armL: [140, 15], armR: [55, -75], holdR: PROPS.crate, v: 'cr' });
        shoot(END.scene, endPeople, V3(0.8, 2.0, endBK.z + 6.8), V3(2.4, 4.1, endBK.z + 10.2), V3(-4.8, 1.6, endBK.z + 0.1), V3(-5.1, 3.3, endBK.z), k, { ...LOOKS.street, fov: 46, bloom: 0.26 });
        blit();
      },
    });
    cue(st, 'whoosh');
    cue(Wd('bank', 13), 'ding', { gain: 0.85 });
    cue(Wd('stands', 13), 'sparkle', { gain: 0.8 });
  }

  return { shots: S, cues: CUES };
}
