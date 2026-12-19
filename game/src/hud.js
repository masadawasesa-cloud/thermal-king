// HUD and menu screens. Every number is live state — no decorative telemetry.
// Layout: compass top-center, speed/altitude left, vario/airframe/wind right,
// minimap of the active leg top-right, next ring bottom-right, center kept clear.
import { ISLANDS, LEGS, CRAFT, PROFILES } from './data.js';
import { roundRect, drawAircraft } from './render.js';

const INK = '#fff8e8', PANEL = 'rgba(8,24,29,0.63)', GOLD = '#ffd76e';
export function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL; roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,110,0.26)'; ctx.lineWidth = 1.2;
  roundRect(ctx, x, y, w, h, r); ctx.stroke();
}
export function text(ctx, s, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,20,24,0.55)';
  ctx.fillText(s, x + 1.5, y + 1.5);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
const COMPASS = ['N','NE','E','SE','S','SW','W','NW'];
export function compassName(hdg) { return COMPASS[Math.round(hdg / 45) % 8]; }

export function drawHUD(ctx, w, h, st) {
  const f = st.flight, leg = st.leg;
  if (w < 760) return drawHUDCompact(ctx, w, h, st);
  const u = Math.min(w / 1280, h / 800) || 1;         // layout unit
  const big = Math.max(22, 44 * u), lab = Math.max(11, 17 * u);
  // --- compass tape, top center ---
  const cw = 332 * u, cx = w / 2;
  panel(ctx, cx - cw / 2, 12 * u, cw, 44 * u);
  ctx.save(); ctx.beginPath(); ctx.rect(cx - cw / 2 + 6, 12 * u, cw - 12, 44 * u); ctx.clip();
  for (let d = -60; d <= 60; d += 15) {
    const hdg = ((Math.round(f.heading / 15) * 15 + d) % 360 + 360) % 360;
    const x = cx + (hdg - f.heading + (hdg - f.heading > 180 ? -360 : hdg - f.heading < -180 ? 360 : 0)) * 2.6 * u;
    const major = hdg % 45 === 0;
    text(ctx, major ? compassName(hdg) : String(hdg).padStart(3, '0'),
      x, 30 * u, major ? 22 * u : 14 * u, major ? GOLD : 'rgba(255,248,232,0.75)', 'center');
    ctx.fillStyle = 'rgba(255,248,232,0.6)';
    ctx.fillRect(x - 1, 44 * u, 2, major ? 8 * u : 4 * u);
  }
  ctx.restore();
  ctx.fillStyle = '#ff8a3d';
  ctx.beginPath(); ctx.moveTo(cx - 7 * u, 12 * u); ctx.lineTo(cx + 7 * u, 12 * u);
  ctx.lineTo(cx, 24 * u); ctx.closePath(); ctx.fill();
  text(ctx, `HDG ${String(Math.round(f.heading)).padStart(3, '0')}° ${compassName(f.heading)}`,
    cx, 72 * u, 18 * u, INK, 'center', 800);
  // --- left: airspeed + altitude, the big pair ---
  panel(ctx, 16 * u, h - 164 * u, 198 * u, 148 * u);
  text(ctx, 'AIRSPEED', 32 * u, h - 142 * u, lab - 2, GOLD);
  text(ctx, `${Math.round(f.speed)}`, 32 * u, h - 108 * u, big * 1.18, INK, 'left', 900);
  text(ctx, 'km/h', 128 * u, h - 99 * u, lab + 1, INK);
  bar(ctx, 32 * u, h - 82 * u, 166 * u, 8 * u, f.speed / 110,
    f.speed > f.profile.vne ? '#ff5a4d' : '#7fe0c3');
  text(ctx, `stall ${Math.round(st.stall)} · VNE ${f.profile.vne}`, 32 * u, h - 68 * u, lab - 3, 'rgba(255,248,232,0.85)');
  text(ctx, 'ALTITUDE', 32 * u, h - 50 * u, lab - 2, GOLD);
  text(ctx, `${Math.max(0, Math.round(f.alt))} m`, 32 * u, h - 27 * u, big * 0.72, INK, 'left', 900);
  // --- right: vario, airframe, wind ---
  panel(ctx, w - 214 * u, h - 164 * u, 198 * u, 148 * u);
  text(ctx, 'VARIO (netto)', w - 198 * u, h - 142 * u, lab - 2, GOLD);
  const vCol = f.vario > 0.2 ? '#5aff8a' : (f.vario < -2 ? '#ff8a7a' : INK);
  text(ctx, `${f.vario >= 0 ? '+' : ''}${f.vario.toFixed(1)} m/s`, w - 198 * u, h - 112 * u, big * 0.80, vCol, 'left', 900);
  varioBar(ctx, w - 198 * u, h - 90 * u, 166 * u, 10 * u, f.vario);
  text(ctx, f.inThermal > 0.45 ? '▲ THERMAL CORE'
    : f.inThermal > 0.12 ? '▲ thermal edge — tighten circle'
    : 'sinking — find rising air', w - 198 * u, h - 74 * u, lab - 3,
    f.inThermal > 0.12 ? '#5aff8a' : 'rgba(255,248,232,0.8)');
  text(ctx, `AIRFRAME ${Math.round(f.condition)}%`, w - 198 * u, h - 54 * u, lab - 2,
    f.condition < 55 ? '#ff8a7a' : GOLD);
  bar(ctx, w - 198 * u, h - 40 * u, 166 * u, 8 * u, f.condition / 100,
    f.condition < 55 ? '#ff5a4d' : '#ffd76e');
  text(ctx, `WIND ${leg.wind.kt} kt from ${leg.wind.dir}° · track ${Math.round(f.track || f.heading)}°`,
    w - 198 * u, h - 24 * u, lab - 4, INK);
  // --- top-left: leg + objective + counters ---
  panel(ctx, 16 * u, 12 * u, 318 * u, 92 * u);
  text(ctx, leg.name, 30 * u, 30 * u, 17.5 * u, GOLD, 'left', 900);
  text(ctx, `${leg.from} → ${leg.to} · ${leg.weather}`, 30 * u, 50 * u, lab - 3, INK);
  text(ctx, `ROUTE ${st.routeDone}/${st.routeTotal}  BONUS ${st.bonusDone}/${st.bonusTotal}  RINGS ${st.ringsDone}/32`,
    30 * u, 69 * u, lab - 1.5, INK, 'left', 800);
  text(ctx, `TIME ${fmtTime(st.elapsed)}   SCORE ${st.score}`, 30 * u, 88 * u, lab - 3, 'rgba(255,248,232,0.85)');
  // --- top-right minimap: active leg only ---
  drawMinimap(ctx, w - 240 * u, 12 * u, 224 * u, 140 * u, st);
  // --- bottom-center: slogan + wing state ---
  panel(ctx, cx - 288 * u, h - 46 * u, 576 * u, 34 * u, 17 * u);
  text(ctx, 'DIVE FOR SPEED · CENTER THE LIFT · LAND INTACT', cx - 270 * u, h - 29 * u, 14.5 * u, GOLD, 'left', 900);
  const wingLabel = { spread:'WING: SPREAD', pedal:'WING: PEDAL', fold:'WING: FOLD' }[f.wing];
  text(ctx, wingLabel, cx + 270 * u, h - 29 * u, 14.5 * u,
    f.wing === 'pedal' ? '#5aff8a' : INK, 'right', 900);
  // --- next ring callout, right of center, clear of the aircraft ---
  if (st.nextRing) {
    const r = st.nextRing;
    const d = Math.round(Math.hypot(r.x - f.x, r.z - f.z, r.alt - f.alt));
    panel(ctx, w - 240 * u, 160 * u, 224 * u, 50 * u);
    text(ctx, `NEXT ${r.mandatory ? 'ROUTE' : 'BONUS'} · ${r.category.toUpperCase()}`,
      w - 226 * u, 174 * u, lab - 3, GOLD);
    text(ctx, `◎ ${r.name} ${d}m`, w - 226 * u, 195 * u, lab, INK, 'left', 800);
  } else if (st.phase === 'approach') {
    panel(ctx, w - 240 * u, 160 * u, 224 * u, 50 * u);
    text(ctx, 'LANDING', w - 226 * u, 174 * u, lab - 2, GOLD);
    text(ctx, `▦ ${leg.landing.name}`, w - 226 * u, 195 * u, lab, INK, 'left', 800);
  }
  // --- warnings + onboarding prompt ---
  if (f.stalled) banner(ctx, w, h, 'STALL — NOSE DOWN, GAIN SPEED', '#ff5a4d', u);
  else if (f.speed > f.profile.vne) banner(ctx, w, h, 'OVERSPEED — WING STRAIN!', '#ff8a3d', u);
  else if (f.alt - st.groundH < 55 && st.phase === 'fly') banner(ctx, w, h, 'LOW — CLIMB OR LAND', '#ffd76e', u);
  if (st.prompt) {
    panel(ctx, cx - 270 * u, 104 * u, 540 * u, 46 * u, 23 * u);
    text(ctx, st.prompt, cx, 127 * u, 22 * u, INK, 'center', 800);
  }
  if (st.toast && st.toastT > 0) {
    ctx.globalAlpha = Math.min(1, st.toastT);
    text(ctx, st.toast, cx, h * 0.30, 34 * u, GOLD, 'center', 900);
    ctx.globalAlpha = 1;
  }
}
function bar(ctx, x, y, w, h, fr, color) {
  ctx.fillStyle = 'rgba(255,248,232,0.22)'; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y, Math.max(h, w * Math.max(0, Math.min(1, fr))), h, h / 2); ctx.fill();
}
function varioBar(ctx, x, y, w, h, vario) {
  ctx.fillStyle = 'rgba(255,248,232,0.22)'; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  const mid = x + w / 2, fr = Math.max(-1, Math.min(1, vario / 4));
  ctx.fillStyle = vario >= 0 ? '#5aff8a' : '#ff8a7a';
  const bw = Math.abs(fr) * w / 2;
  roundRect(ctx, fr >= 0 ? mid : mid - bw, y, Math.max(3, bw), h, h / 2); ctx.fill();
  ctx.fillStyle = INK; ctx.fillRect(mid - 1, y - 2, 2, h + 4);
}
function banner(ctx, w, h, s, color, u) {
  panel(ctx, w / 2 - 260 * u, h * 0.185, 520 * u, 48 * u, 10 * u);
  text(ctx, s, w / 2, h * 0.185 + 24 * u, 25 * u, color, 'center', 900);
}
export function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}

export function drawMinimap(ctx, x, y, w, h, st) {
  panel(ctx, x, y, w, h);
  const leg = st.leg;
  const pts = [...leg.points, [leg.landing.x, leg.landing.z], [st.flight.x, st.flight.z]];
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  const minX = Math.min(...xs) - 160, maxX = Math.max(...xs) + 160;
  const minZ = Math.min(...zs) - 160, maxZ = Math.max(...zs) + 160;
  const mx = (wx) => x + 14 + (wx - minX) / (maxX - minX) * (w - 28);
  const mz = (wz) => y + 30 + (wz - minZ) / (maxZ - minZ) * (h - 44);
  text(ctx, 'MINIMAP · ACTIVE LEG', x + 14, y + 17, 13.5, GOLD);
  // island blobs near the route
  for (const isl of ISLANDS) {
    if (isl.x < minX - 500 || isl.x > maxX + 500 || isl.z < minZ - 500 || isl.z > maxZ + 500) continue;
    ctx.fillStyle = 'rgba(217,176,120,0.85)';
    ctx.beginPath();
    ctx.ellipse(mx(isl.x), mz(isl.z), Math.max(3, isl.r / (maxX - minX) * w * 0.45),
      Math.max(2, isl.r / (maxZ - minZ) * h * 0.45), 0, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(127,224,195,0.9)'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 5]);
  ctx.beginPath();
  leg.points.forEach(([px, pz], i) => { if (i) ctx.lineTo(mx(px), mz(pz)); else ctx.moveTo(mx(px), mz(pz)); });
  ctx.lineTo(mx(leg.landing.x), mz(leg.landing.z)); ctx.stroke(); ctx.setLineDash([]);
  for (const th of leg.thermals) {
    ctx.strokeStyle = '#ffd76e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx(th.x), mz(th.z), 7, 0, 7); ctx.stroke();
    text(ctx, '↑', mx(th.x), mz(th.z), 13, GOLD, 'center', 900);
  }
  if (st.nextRing) {
    ctx.fillStyle = '#ffb03a';
    ctx.beginPath(); ctx.arc(mx(st.nextRing.x), mz(st.nextRing.z), 6, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = '#7fe0c3';
  ctx.fillRect(mx(leg.landing.x) - 7, mz(leg.landing.z) - 3, 14, 6);
  // player arrow
  const px = mx(st.flight.x), py = mz(st.flight.z);
  const a = st.flight.heading * Math.PI / 180;
  ctx.save(); ctx.translate(px, py); ctx.rotate(a);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#12303a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}

// ---------- Campaign map + hangar (the honest 12 / 3 / 8 screen) ----------
export function drawCampaign(ctx, w, h, st, buttons) {
  backdrop(ctx, w, h);
  const u = Math.min(w / 1280, h / 800);
  text(ctx, 'THERMAL KING', 44 * u, 52 * u, 52 * u, GOLD, 'left', 900);
  text(ctx, 'DIVE FOR SPEED · CENTER THE LIFT · LAND INTACT', 46 * u, 92 * u, 19 * u, INK, 'left', 800);
  text(ctx, '12 ISLANDS CHARTED · 3 FLIGHT LEGS PLAYABLE · 8 ORNITHOPTERS · 96 RINGS',
    46 * u, 120 * u, 17 * u, '#7fe0c3', 'left', 800);
  // map panel
  const mx0 = 36 * u, my0 = 142 * u, mw = 730 * u, mh = 520 * u;
  panel(ctx, mx0, my0, mw, mh, 16 * u);
  const sea = ctx.createLinearGradient(0, my0, 0, my0 + mh);
  sea.addColorStop(0, '#1d7a7d'); sea.addColorStop(1, '#0d4453');
  ctx.fillStyle = sea; roundRect(ctx, mx0 + 6, my0 + 6, mw - 12, mh - 12, 12 * u); ctx.fill();
  const mapX = (v) => mx0 + 30 * u + v / 1120 * (mw - 60 * u);
  const mapY = (v) => my0 + 26 * u + v / 600 * (mh - 52 * u);
  // playable routes first (under islands)
  const routes = [[0, 1], [2, 4], [5, 9]];
  routes.forEach(([a, b], i) => {
    const A = ISLANDS[a], B = ISLANDS[b];
    ctx.strokeStyle = st.selectedLeg === i ? '#ffd76e' : 'rgba(255,215,110,0.55)';
    ctx.lineWidth = (st.selectedLeg === i ? 5 : 3) * u; ctx.setLineDash([10 * u, 7 * u]);
    ctx.beginPath(); ctx.moveTo(mapX(A.mx), mapY(A.my));
    ctx.quadraticCurveTo(mapX((A.mx + B.mx) / 2 + (i % 2 ? -70 : 70)),
      mapY((A.my + B.my) / 2), mapX(B.mx), mapY(B.my)); ctx.stroke(); ctx.setLineDash([]);
    const lx = mapX((A.mx + B.mx) / 2), ly = mapY((A.my + B.my) / 2);
    ctx.fillStyle = '#12303a'; ctx.beginPath(); ctx.arc(lx, ly, 17 * u, 0, 7); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4 * u; ctx.stroke();
    text(ctx, String(i + 1), lx, ly, 20 * u, GOLD, 'center', 900);
    buttons.push({ x: lx - 26 * u, y: ly - 26 * u, w: 52 * u, h: 52 * u, action: `leg:${i}` });
  });
  for (const isl of ISLANDS) {
    const x = mapX(isl.mx), y = mapY(isl.my);
    const r = (16 + isl.h / 14) * u;
    ctx.fillStyle = 'rgba(110,224,205,0.5)';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.34, r * 1.45, r * 0.52, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#e9d29b';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.26, r * 1.18, r * 0.42, 0, 0, 7); ctx.fill();
    ctx.fillStyle = isl.kind === 'volcano' ? '#7a5240' : isl.kind === 'atoll' || isl.kind === 'reef' ? '#c2a468' : '#6d8a44';
    ctx.beginPath();
    ctx.moveTo(x - r, y + r * 0.3); ctx.lineTo(x - r * 0.25, y - r * (isl.h / 170));
    ctx.lineTo(x + r * 0.3, y - r * (isl.h / 210)); ctx.lineTo(x + r, y + r * 0.3);
    ctx.closePath(); ctx.fill();
    if (isl.kind === 'volcano') {
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * (isl.h / 170), 4.5 * u, 0, 7); ctx.fill();
    }
    text(ctx, isl.name, x, y + r * 0.72 + 12 * u, 14.5 * u, INK, 'center', 800);
  }
  text(ctx, 'Charted islands are landmarks — only the 3 numbered routes are flyable legs.',
    mx0 + mw / 2, my0 + mh - 20 * u, 15 * u, 'rgba(255,248,232,0.9)', 'center', 700);
  // hangar panel: 8 selectable craft, 3 profiles, liveries labelled
  const hx = 790 * u, hw = 452 * u;
  panel(ctx, hx, my0, hw, mh, 16 * u);
  text(ctx, 'HANGAR — 8 ORNITHOPTERS', hx + 22 * u, my0 + 32 * u, 21 * u, GOLD, 'left', 900);
  text(ctx, '3 handling profiles · same-profile craft are liveries', hx + 22 * u, my0 + 58 * u, 14.5 * u, INK);
  CRAFT.forEach((c, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = hx + 16 * u + col * 214 * u, y = my0 + 76 * u + row * 104 * u;
    const sel = st.craftIndex === i;
    ctx.fillStyle = sel ? 'rgba(255,215,110,0.22)' : 'rgba(255,248,232,0.07)';
    roundRect(ctx, x, y, 204 * u, 96 * u, 10 * u); ctx.fill();
    ctx.strokeStyle = sel ? GOLD : 'rgba(255,248,232,0.25)'; ctx.lineWidth = sel ? 3 * u : 1.4 * u;
    roundRect(ctx, x, y, 204 * u, 96 * u, 10 * u); ctx.stroke();
    drawAircraft(ctx, w, h, previewFlight(c), c, st.t, {
      x: x + 102 * u, y: y + 34 * u, scale: 0.27 * u, bank: -0.25,
    });
    text(ctx, c.name, x + 102 * u, y + 74 * u, 16 * u, INK, 'center', 900);
    text(ctx, c.note, x + 102 * u, y + 90 * u, 13 * u, sel ? GOLD : '#a8d8d2', 'center', 800);
    buttons.push({ x, y, w: 204 * u, h: 96 * u, action: `craft:${i}` });
  });
  const prof = PROFILES[CRAFT[st.craftIndex].profile];
  text(ctx, `${CRAFT[st.craftIndex].name}: ${prof.blurb}`, hx + hw / 2, my0 + mh - 20 * u, 14.5 * u, GOLD, 'center', 800);
  // leg briefing strip + FLY
  const leg = LEGS[st.selectedLeg];
  panel(ctx, 36 * u, 682 * u, 880 * u, 92 * u, 14 * u);
  text(ctx, `${leg.name} — ${leg.from} → ${leg.to}`, 58 * u, 708 * u, 20 * u, GOLD, 'left', 900);
  text(ctx, leg.objective, 58 * u, 736 * u, 16 * u, INK);
  text(ctx, `Wind ${leg.wind.kt} kt from ${leg.wind.dir}° · ${leg.weather} · thermals: ${leg.thermalHelp} · 32 rings (14 route + 18 bonus)`,
    58 * u, 758 * u, 15 * u, '#a8d8d2');
  bigButton(ctx, buttons, 940 * u, 682 * u, 302 * u, 92 * u, '▶  FLY LEG ' + (st.selectedLeg + 1), 'fly', u);
}
function previewFlight(craft) {
  return { bank:-0.25, pitch:0, wing:'spread', flapPhase:0, buffet:0, speed:42,
    alt:300, heading:20, vario:0.6, condition:100, profile:PROFILES[craft.profile] };
}
export function backdrop(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f7c873'); g.addColorStop(0.45, '#5ea8a4'); g.addColorStop(1, '#0b3d4a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
export function bigButton(ctx, buttons, x, y, w, h, label, action, u = 1, primary = true) {
  ctx.fillStyle = primary ? '#e2703a' : 'rgba(16,34,40,0.8)';
  roundRect(ctx, x, y, w, h, 14 * u); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6 * u; roundRect(ctx, x, y, w, h, 14 * u); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2, Math.min(30 * u, h * 0.42), '#fff8e8', 'center', 900);
  buttons.push({ x, y, w, h, action });
}

// Phone layout: only the flight-critical readouts, nothing overlaps the craft.
function drawHUDCompact(ctx, w, h, st) {
  const f = st.flight;
  panel(ctx, 10, 10, w - 20, 44, 12);
  text(ctx, `HDG ${String(Math.round(f.heading)).padStart(3, '0')}° ${compassName(f.heading)}`,
    w / 2, 32, 20, GOLD, 'center', 900);
  panel(ctx, 10, h - 118, 150, 108, 12);
  text(ctx, 'AIRSPEED', 22, h - 96, 12, GOLD);
  text(ctx, `${Math.round(f.speed)} km/h`, 22, h - 70, 27, INK, 'left', 900);
  text(ctx, `ALT ${Math.max(0, Math.round(f.alt))} m`, 22, h - 38, 21, INK, 'left', 900);
  panel(ctx, w - 160, 64, 150, 84, 12);
  text(ctx, 'VARIO', w - 148, 84, 12, GOLD);
  text(ctx, `${f.vario >= 0 ? '+' : ''}${f.vario.toFixed(1)} m/s`, w - 148, 108, 23,
    f.vario > 0.2 ? '#5aff8a' : INK, 'left', 900);
  text(ctx, `AIRFRAME ${Math.round(f.condition)}%`, w - 148, 134, 13, INK);
  panel(ctx, 10, 64, 168, 58, 12);
  text(ctx, st.leg.name.split('·')[0].trim(), 22, 84, 14, GOLD, 'left', 900);
  text(ctx, `RINGS ${st.ringsDone}/32`, 22, 106, 15, INK, 'left', 800);
  if (st.prompt) {
    panel(ctx, 16, 132, w - 32, 42, 21);
    text(ctx, st.prompt, w / 2, 153, 16, INK, 'center', 800);
  }
  if (f.stalled) banner(ctx, w, h, 'STALL — NOSE DOWN', '#ff5a4d', 0.62);
  if (st.toast && st.toastT > 0) text(ctx, st.toast, w / 2, h * 0.30, 20, GOLD, 'center', 900);
}
