// THERMAL KING — pedal ornithopter over 12 mapped islands: 3 legs, 8 flyable
// ornithopters, 96 rings. Dive for speed, center the lift, land intact.
// Game loop, screens, input (keyboard/mouse/touch), onboarding, decisions
// (LAND NOW / ONE MORE CIRCLE, PATCH / PRESS ON), save, and dev test hooks.
import { LEGS, CRAFT, ISLANDS, buildRings, validateContent } from './data.js';
import { createFlight, stepFlight, terrainHeight, gradeLanding, stallSpeed, windVector } from './physics.js';
import { makeCamera, drawWorld, drawAircraft, roundRect } from './render.js';
import { drawHUD, drawCampaign, backdrop, bigButton, panel, text, fmtTime } from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new FlightAudio();
let W = 1280, H = 800, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.5 : 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}
window.addEventListener('resize', resize); resize();

// ---- versioned local save ----
const SAVE_KEY = 'thermal-king-save-v1';
let save = { v:1, tutorialDone:false, legs:{}, unlockedLeg:1, craft:0, ringsBest:0,
  settings:{ mute:false } };
try {
  const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  if (raw && raw.v === 1) save = { ...save, ...raw };
} catch { /* corrupted save starts clean */ }
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} }
audio.muted = !!save.settings.mute;

const st = {
  screen:'title', t:0, selectedLeg:0, craftIndex:save.craft || 0,
  leg:LEGS[0], flight:null, rings:[], nextRing:null, phase:'fly',
  routeDone:0, routeTotal:14, bonusDone:0, bonusTotal:18, ringsDone:0,
  score:0, elapsed:0, prompt:'', toast:'', toastT:0, stall:24, groundH:0,
  windVec:{ x:0, z:0 }, carryDamage:0, decision:null, result:null,
  onboardStep:0, oneMore:false, circleDeg:0, lastHeading:0, paused:false,
  buttons:[], touchMode:false, fps:0,
};
const keys = {};
let drag = null, pedalTouch = false, spoilerTouch = false, lastFlapCycle = 0;

function startLeg(index, carryDamage = null) {
  st.selectedLeg = index; st.leg = LEGS[index];
  st.flight = createFlight(st.leg, CRAFT[st.craftIndex], carryDamage);
  st.rings = buildRings(st.leg);
  st.routeTotal = st.rings.filter(r => r.mandatory).length;
  st.bonusTotal = st.rings.filter(r => !r.mandatory).length;
  st.routeDone = 0; st.bonusDone = 0; st.ringsDone = 0;
  st.score = 0; st.elapsed = 0; st.phase = 'fly'; st.decision = null;
  st.result = null; st.oneMore = false; st.circleDeg = 0; st.paused = false;
  st.windVec = windVector(st.leg);
  st.onboardStep = (index === 0 && !save.tutorialDone) ? 0 : 99;
  updateNextRing();
  st.screen = 'fly';
  toast(`${st.leg.name}`);
}
function updateNextRing() {
  st.nextRing = st.rings.filter(r => r.mandatory && !r.passed)
    .sort((a, b) => a.seq - b.seq)[0] || null;
  if (!st.nextRing && st.phase === 'fly') st.phase = 'approach';
}
function toast(s) { st.toast = s; st.toastT = 2.6; }

function currentInput() {
  let bank = 0, pitch = 0;
  if (keys.ArrowLeft || keys.KeyA) bank -= 1;
  if (keys.ArrowRight || keys.KeyD) bank += 1;
  if (keys.ArrowUp || keys.KeyW) pitch += 1;
  if (keys.ArrowDown || keys.KeyS) pitch -= 1;
  if (drag) {
    bank = Math.max(-1, Math.min(1, drag.dx / 90));
    pitch = Math.max(-1, Math.min(1, -drag.dy / 90));
  }
  return {
    bank, pitch,
    pedal: !!(keys.Space || pedalTouch),
    fold: !!(keys.ShiftLeft || keys.ShiftRight),
    spoiler: !!(keys.KeyF || spoilerTouch),
  };
}

// Autopilot used by scripted playthrough tests (and only there): flies the
// same physics/input path a player uses, steering to rings then the strip.
function autopilotInput() {
  const f = st.flight;
  let target = st.nextRing;
  let tx, tz, talt;
  if (target && f.alt < target.alt - 48 && (target.category === 'thermal' ? Math.hypot(target.x - f.x, target.z - f.z) < 620 : true)) {
    const th = st.leg.thermals.reduce((best, t) =>
      Math.hypot(t.x - f.x, t.z - f.z) < Math.hypot(best.x - f.x, best.z - f.z) ? t : best);
    // orbit the core: aim at a point tangent to the thermal circle
    const wv = windVector(st.leg);
    const drift = th.drift ? Math.sin(f.time * 0.05) * 60 : 0;
    const ccx = th.x + wv.x * drift * 0.12, ccz = th.z + wv.z * drift * 0.12;
    const dc = Math.hypot(f.x - ccx, f.z - ccz);
    if (dc > th.r * 0.62) { tx = ccx; tz = ccz; }
    else {
      const ang = Math.atan2(f.z - ccz, f.x - ccx) + 0.85;
      tx = ccx + Math.cos(ang) * th.r * 0.48; tz = ccz + Math.sin(ang) * th.r * 0.48;
    }
    talt = target.alt;
  } else if (target) { tx = target.x; tz = target.z; talt = target.alt; }
  else { tx = st.leg.landing.x; tz = st.leg.landing.z + 40; talt = 12; }
  // crab into the wind: aim the nose upwind of the desired ground track
  const wv2 = windVector(st.leg);
  const ddx = tx - f.x, ddz = tz - f.z, dd = Math.max(1, Math.hypot(ddx, ddz));
  const gs = Math.max(8, f.speed / 3.6 * 1.7);
  const desired = (Math.atan2(ddx / dd * gs - wv2.x, -(ddz / dd * gs - wv2.z)) * 180 / Math.PI + 360) % 360;
  let diff = desired - f.heading;
  if (diff > 180) diff -= 360; if (diff < -180) diff += 360;
  const bank = Math.max(-0.85, Math.min(0.85, diff / 38));
  const distT = Math.hypot(tx - f.x, tz - f.z);
  let pitch = Math.max(-0.85, Math.min(0.45, (talt - f.alt) / (distT < 320 ? 55 : 150)));
  if (f.speed < 34) pitch = Math.min(pitch, -0.45);
  if (f.speed > 72) pitch = Math.max(pitch, 0.25);
  const distLand = Math.hypot(st.leg.landing.x - f.x, st.leg.landing.z - f.z);
  return {
    bank, pitch,
    pedal: f.alt < talt - 25 && f.speed > 36 && f.speed < 58,
    fold: f.alt > talt + 90 && f.speed < 60,
    spoiler: (!target && distLand < 420 && f.alt > 26) || (distT < 300 && f.speed > 50),
  };
}

function stepGame(dt, inputOverride = null) {
  if (st.screen !== 'fly' || st.paused || st.decision) return;
  const f = st.flight;
  const input = inputOverride || currentInput();
  const prevCondition = f.condition;
  stepFlight(f, st.leg, input, dt);
  st.elapsed += dt;
  st.stall = stallSpeed(f);
  st.groundH = terrainHeight(ISLANDS, f.x, f.z);
  if (prevCondition - f.condition > 0.6) audio.crack();
  const flapCycle = Math.floor(f.flapPhase);
  if (f.wing === 'pedal' && flapCycle !== lastFlapCycle) { lastFlapCycle = flapCycle; audio.pedalStroke(); }
  audio.update(f, st.t);
  // rings: proximity through the hoop counts; center = clean
  for (const r of st.rings) {
    if (r.passed) continue;
    const d = Math.hypot(r.x - f.x, r.z - f.z, (r.alt - f.alt) * 0.85);
    if (d < r.radius + 7) {
      r.passed = true; r.clean = d < r.radius * 0.48;
      st.ringsDone += 1;
      if (r.mandatory) st.routeDone += 1; else st.bonusDone += 1;
      const pts = (r.mandatory ? 100 : 60) + (r.clean ? 50 : 0);
      st.score += pts;
      toast(`${r.clean ? 'CLEAN ◎ ' : '◎ '}${r.name}  +${pts}`);
      audio.ring(r.clean, r.mandatory);
      updateNextRing();
    }
  }
  updateOnboarding(input);
  // LAND NOW / ONE MORE CIRCLE decision near the strip
  const dLand = Math.hypot(st.leg.landing.x - f.x, st.leg.landing.z - f.z);
  if (st.phase === 'approach' && !st.oneMore && dLand < 780 && f.alt > 70 && !st.decisionShown) {
    st.decision = 'land-or-circle'; st.decisionShown = true;
  }
  if (st.oneMore) {
    let dh = f.heading - st.lastHeading;
    if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
    st.circleDeg += Math.abs(dh);
    if (st.circleDeg > 320) {
      st.oneMore = false; st.score += 150;
      toast('ONE MORE CIRCLE COMPLETE  +150 — NOW LAND');
    }
  }
  st.lastHeading = f.heading;
  // touchdown / ditch
  if (f.alt <= Math.max(3, st.groundH + 2)) {
    f.alt = Math.max(3, st.groundH + 2);
    if (dLand < 260 && st.phase === 'approach') finishLeg(gradeLanding(f, st.leg));
    else if (dLand < 260) finishLeg({ ok:false, grade:'EARLY LANDING',
      why:'Down at the strip with route rings still open.' });
    else finishLeg({ ok:false, grade: st.groundH > 12 ? 'CLIFF STRIKE' : 'DITCHED',
      why: st.groundH > 12 ? 'Flew into rising ground. Height is money — keep some.'
        : 'Settled on the sea. Center a thermal before you run out of sky.' });
  }
  if (st.toastT > 0) st.toastT -= dt;
}

const ONBOARD = [
  'Fly through the ring',
  '← → bank to turn',
  'Nose down = faster',
  'Beeping faster = rising air. Circle it.',
  'Height is money. Spend it on speed.',
];
function updateOnboarding(input) {
  if (st.onboardStep >= ONBOARD.length) { st.prompt = ''; return; }
  st.prompt = ONBOARD[st.onboardStep];
  const f = st.flight;
  const done = [
    st.ringsDone >= 1 || st.elapsed > 9,
    Math.abs(input.bank) > 0.4 && st.elapsed > 4,
    input.pitch < -0.4 || f.speed > 52,
    f.inThermal > 0.35,
    st.ringsDone >= 2,
  ][st.onboardStep];
  if (done) {
    st.onboardStep += 1;
    if (st.onboardStep >= ONBOARD.length) {
      st.prompt = ''; save.tutorialDone = true; persist();
    }
  }
}

function finishLeg(landing) {
  const f = st.flight;
  if (landing.ok) {
    st.score += landing.grade === 'CLEAN' ? 300 : landing.grade === 'SAFE' ? 200 : 120;
    st.score += Math.round(f.condition) * 2;
    audio.thump(landing.grade === 'FIRM');
  } else audio.thump(true);
  st.result = {
    landing, time: st.elapsed, score: st.score,
    rings: st.ringsDone, route: st.routeDone, bonus: st.bonusDone,
    condition: Math.round(f.condition),
    medal: !landing.ok ? '—' : st.score > 2400 ? '★ GOLD' : st.score > 1700 ? '★ SILVER' : '★ BRONZE',
  };
  if (landing.ok) {
    const prev = save.legs[st.leg.id] || {};
    save.legs[st.leg.id] = { best: Math.max(prev.best || 0, st.score), medal: st.result.medal };
    save.unlockedLeg = Math.max(save.unlockedLeg, Math.min(3, st.leg.id + 1));
    save.ringsBest = Math.max(save.ringsBest, st.ringsDone);
    persist();
  }
  st.screen = 'debrief';
}

// ---------- screens ----------
function drawTitle() {
  backdrop(ctx, W, H);
  const u = Math.min(W / 1280, H / 800);
  // staged hero: ornithopter over the channel, target ring ahead
  st.leg = LEGS[0];
  if (!st.flight) { st.flight = createFlight(LEGS[0], CRAFT[st.craftIndex]); st.rings = buildRings(LEGS[0]); updateNextRing(); }
  const cam = makeCamera(W, H, { ...st.flight, x:0, z:120, alt:290, heading:6, pitch:0 });
  drawWorld(ctx, cam, LEGS[0], { ...st, flight:{ ...st.flight, time:st.t }, windVec:windVector(LEGS[0]) }, st.t);
  drawAircraft(ctx, W, H, { ...st.flight, bank:-0.32, wing:'spread', buffet:0 }, CRAFT[st.craftIndex], st.t);
  panel(ctx, W / 2 - 430 * u, 36 * u, 860 * u, 168 * u, 18 * u);
  text(ctx, 'THERMAL KING', W / 2, 92 * u, 76 * u, '#ffd76e', 'center', 900);
  text(ctx, 'DIVE FOR SPEED · CENTER THE LIFT · LAND INTACT', W / 2, 140 * u, 22 * u, '#fff8e8', 'center', 900);
  text(ctx, '12 islands charted · 3 legs · 8 ornithopters · 96 rings — no engine, only rising air',
    W / 2, 172 * u, 17 * u, '#a8d8d2', 'center', 800);
  bigButton(ctx, st.buttons, W / 2 - 190 * u, H - 128 * u, 380 * u, 72 * u, '▶  TO THE MAP', 'map', u);
  text(ctx, 'A/D bank · W/S pitch · SPACE pedal · SHIFT fold · F spoiler · P pause · M mute',
    W / 2, H - 32 * u, 16 * u, '#fff8e8', 'center', 700);
}
function drawFly() {
  const f = st.flight;
  const cam = makeCamera(W, H, f);
  drawWorld(ctx, cam, st.leg, st, st.t);
  drawAircraft(ctx, W, H, f, CRAFT[st.craftIndex], st.t);
  drawHUD(ctx, W, H, st);
  const u = Math.min(W / 1280, H / 800);
  if (st.touchMode || W < 760) drawTouchControls(u);
  if (st.decision === 'land-or-circle') drawDecision(u);
  if (st.paused) drawPause(u);
}
function drawTouchControls(u) {
  const bw = Math.max(96, 128 * u), bh = Math.max(64, 84 * u);
  ctx.fillStyle = pedalTouch ? 'rgba(90,255,138,0.45)' : 'rgba(16,34,40,0.66)';
  roundRect(ctx, W - bw - 18, H - bh - 150 * u, bw, bh, 16); ctx.fill();
  ctx.strokeStyle = '#ffd76e'; ctx.lineWidth = 2; roundRect(ctx, W - bw - 18, H - bh - 150 * u, bw, bh, 16); ctx.stroke();
  text(ctx, 'PEDAL', W - bw / 2 - 18, H - bh / 2 - 150 * u, 22, '#fff8e8', 'center', 900);
  st.pedalRect = { x:W - bw - 18, y:H - bh - 150 * u, w:bw, h:bh };
  ctx.fillStyle = spoilerTouch ? 'rgba(127,224,195,0.45)' : 'rgba(16,34,40,0.66)';
  roundRect(ctx, W - bw - 18, H - bh * 2 - 164 * u, bw, bh * 0.72, 14); ctx.fill();
  text(ctx, 'SPOILER', W - bw / 2 - 18, H - bh * 1.64 - 164 * u, 17, '#fff8e8', 'center', 900);
  st.spoilerRect = { x:W - bw - 18, y:H - bh * 2 - 164 * u, w:bw, h:bh * 0.72 };
  text(ctx, 'drag: bank + pitch', 24, H - 236 * u, 14, 'rgba(255,248,232,0.85)');
}
function drawDecision(u) {
  ctx.fillStyle = 'rgba(8,22,28,0.45)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 380 * u, H * 0.30, 760 * u, 250 * u, 18 * u);
  text(ctx, 'THE STRIP IS BELOW YOU', W / 2, H * 0.30 + 48 * u, 30 * u, '#ffd76e', 'center', 900);
  text(ctx, `Airframe ${Math.round(st.flight.condition)}% · altitude ${Math.round(st.flight.alt)} m · bonus rings still open: ${st.bonusTotal - st.bonusDone}`,
    W / 2, H * 0.30 + 88 * u, 18 * u, '#fff8e8', 'center', 700);
  bigButton(ctx, st.buttons, W / 2 - 340 * u, H * 0.30 + 122 * u, 320 * u, 84 * u, '▦ LAND NOW', 'land-now', u);
  bigButton(ctx, st.buttons, W / 2 + 20 * u, H * 0.30 + 122 * u, 320 * u, 84 * u, '◎ ONE MORE CIRCLE +150', 'one-more', u, false);
}
function drawPause(u) {
  ctx.fillStyle = 'rgba(8,22,28,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 280 * u, H * 0.26, 560 * u, 330 * u, 18 * u);
  text(ctx, 'PAUSED', W / 2, H * 0.26 + 52 * u, 40 * u, '#ffd76e', 'center', 900);
  text(ctx, 'A/D bank · W/S pitch · SPACE pedal (limited)', W / 2, H * 0.26 + 104 * u, 17 * u, '#fff8e8', 'center');
  text(ctx, 'SHIFT fold/dive · F spoiler · M mute', W / 2, H * 0.26 + 132 * u, 17 * u, '#fff8e8', 'center');
  text(ctx, 'Center the thermal core — edges barely lift.', W / 2, H * 0.26 + 166 * u, 17 * u, '#a8d8d2', 'center', 800);
  bigButton(ctx, st.buttons, W / 2 - 150 * u, H * 0.26 + 196 * u, 300 * u, 58 * u, '▶ RESUME', 'resume', u);
  bigButton(ctx, st.buttons, W / 2 - 150 * u, H * 0.26 + 262 * u, 300 * u, 52 * u, 'MAP / HANGAR', 'map', u, false);
}
function drawDebrief() {
  backdrop(ctx, W, H);
  const u = Math.min(W / 1280, H / 800), r = st.result;
  // hero strip: the craft at rest, wing state honest about condition
  panel(ctx, 60 * u, 46 * u, 1160 * u, 300 * u, 18 * u);
  const sea = ctx.createLinearGradient(0, 46 * u, 0, 346 * u);
  sea.addColorStop(0, '#f7c873'); sea.addColorStop(0.55, '#5ea8a4'); sea.addColorStop(1, '#146b6b');
  ctx.fillStyle = sea; roundRect(ctx, 68 * u, 54 * u, 1144 * u, 284 * u, 14 * u); ctx.fill();
  drawAircraft(ctx, W, H, { ...st.flight, bank:-0.18, wing:'spread', buffet:0 },
    CRAFT[st.craftIndex], st.t, { x:W / 2, y:238 * u, scale:0.92 * u });
  text(ctx, r.landing.ok ? `${st.leg.name} — COMPLETE` : r.landing.grade,
    W / 2, 404 * u, 44 * u, r.landing.ok ? '#ffd76e' : '#ff8a7a', 'center', 900);
  text(ctx, `${r.landing.grade}: ${r.landing.why}`, W / 2, 446 * u, 19 * u, '#fff8e8', 'center', 800);
  panel(ctx, 190 * u, 478 * u, 900 * u, 118 * u, 14 * u);
  const cols = [
    ['TIME', fmtTime(r.time)], ['SCORE', String(r.score)], ['MEDAL', r.medal],
    ['RINGS', `${r.rings}/32`], ['ROUTE', `${r.route}/${st.routeTotal}`],
    ['BONUS', `${r.bonus}/${st.bonusTotal}`], ['AIRFRAME', `${r.condition}%`],
  ];
  cols.forEach(([k, v], i) => {
    const x = 255 * u + i * 128 * u;
    text(ctx, k, x, 512 * u, 15 * u, '#ffd76e', 'center', 900);
    text(ctx, v, x, 552 * u, 27 * u, '#fff8e8', 'center', 900);
  });
  if (r.landing.ok && st.leg.id < 3) {
    text(ctx, 'Between legs, the wing asks a question:', W / 2, 632 * u, 19 * u, '#fff8e8', 'center', 800);
    bigButton(ctx, st.buttons, 190 * u, 656 * u, 430 * u, 96 * u,
      `🩹 PATCH WING −100`, 'patch', u);
    bigButton(ctx, st.buttons, 660 * u, 656 * u, 430 * u, 96 * u,
      `▶ PRESS ON ${r.condition}% +200`, 'press-on', u, false);
  } else if (r.landing.ok && st.leg.id === 3) {
    text(ctx, '👑 THERMAL KING — all three legs home. The rising air knows your name.',
      W / 2, 640 * u, 22 * u, '#ffd76e', 'center', 900);
    bigButton(ctx, st.buttons, W / 2 - 220 * u, 670 * u, 440 * u, 80 * u, 'MAP / HANGAR', 'map', u);
  } else {
    bigButton(ctx, st.buttons, 300 * u, 656 * u, 320 * u, 88 * u, '↻ RETRY LEG', 'retry', u);
    bigButton(ctx, st.buttons, 660 * u, 656 * u, 320 * u, 88 * u, 'MAP / HANGAR', 'map', u, false);
  }
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  st.buttons = [];
  if (st.screen === 'title') drawTitle();
  else if (st.screen === 'campaign') drawCampaign(ctx, W, H, st, st.buttons);
  else if (st.screen === 'fly') drawFly();
  else if (st.screen === 'debrief') drawDebrief();
}

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  audio.ensure();
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'KeyM') { audio.muted = !audio.muted; save.settings.mute = audio.muted; persist(); toast(audio.muted ? 'SOUND OFF' : 'SOUND ON'); }
  if (e.code === 'KeyP' || e.code === 'Escape') { if (st.screen === 'fly') st.paused = !st.paused; }
  if (e.code === 'Enter' && st.screen === 'title') st.screen = 'campaign';
  if (e.code === 'KeyR' && st.screen === 'fly') startLeg(st.selectedLeg, st.carryDamage);
  if (st.decision && e.code === 'Digit1') doAction('land-now');
  if (st.decision && e.code === 'Digit2') doAction('one-more');
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; drag = null; });

function pointerPos(e) { return { x:e.clientX, y:e.clientY }; }
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  if (e.pointerType === 'touch') st.touchMode = true;
  const p = pointerPos(e);
  if (st.pedalRect && inside(p, st.pedalRect)) { pedalTouch = true; return; }
  if (st.spoilerRect && inside(p, st.spoilerRect)) { spoilerTouch = true; return; }
  for (const b of st.buttons) if (inside(p, b)) { doAction(b.action); return; }
  if (st.screen === 'fly' && !st.decision) drag = { x0:p.x, y0:p.y, dx:0, dy:0 };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const p = pointerPos(e);
  drag.dx = p.x - drag.x0; drag.dy = p.y - drag.y0;
});
const endPointer = () => { drag = null; pedalTouch = false; spoilerTouch = false; };
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function doAction(action) {
  audio.ensure(); audio.click();
  if (action === 'map') { st.screen = 'campaign'; st.paused = false; }
  else if (action === 'fly') { st.carryDamage = null; st.decisionShown = false; startLeg(st.selectedLeg, null); }
  else if (action.startsWith('leg:')) st.selectedLeg = Number(action.slice(4));
  else if (action.startsWith('craft:')) {
    st.craftIndex = Number(action.slice(6)); save.craft = st.craftIndex; persist();
  } else if (action === 'resume') st.paused = false;
  else if (action === 'retry') { st.decisionShown = false; startLeg(st.selectedLeg, st.carryDamage); }
  else if (action === 'land-now') { st.decision = null; toast('LAND NOW — SPOILER (F) TO SLOW'); }
  else if (action === 'one-more') {
    st.decision = null; st.oneMore = true; st.circleDeg = 0;
    toast('ONE MORE CIRCLE — BANK A FULL TURN');
  } else if (action === 'patch' || action === 'press-on') {
    const next = Math.min(2, st.selectedLeg + 1);
    st.carryDamage = action === 'patch' ? 0 : Math.max(0, 100 - st.result.condition);
    if (action === 'press-on') st.score += 200;
    st.decisionShown = false;
    startLeg(next, st.carryDamage);
    toast(action === 'patch' ? 'WING PATCHED — FULL STRENGTH' : 'PRESSING ON — WING AS-IS');
  }
}

// ---------- deterministic shot staging (real renders, staged state) ----------
function stageShot(name) {
  if (name === 'cover') {
    st.craftIndex = 3; startLeg(0, null); st.onboardStep = 99; st.prompt = '';
    const r = st.rings.find(x => x.mandatory && x.seq === 3) || st.nextRing;
    st.rings.forEach(x => { if (x.mandatory && x.seq < 3) { x.passed = true; } });
    st.routeDone = 3; st.ringsDone = 5; st.bonusDone = 2; st.elapsed = 74; st.score = 420;
    Object.assign(st.flight, { x:r.x + 30, z:r.z + 300, alt:r.alt + 14, heading:358,
      speed:54, bank:-0.34, pitch:-0.18, vario:-0.4, condition:96 });
    updateNextRing(); st.toast = ''; st.toastT = 0;
  } else if (name === 'thermal') {
    st.craftIndex = 0; startLeg(0, null); st.onboardStep = 99; st.prompt = '';
    const th = st.leg.thermals[0];
    st.rings.forEach(x => { if (x.mandatory && x.seq < 4) x.passed = true; });
    st.routeDone = 4; st.ringsDone = 8; st.bonusDone = 4; st.elapsed = 168; st.score = 980;
    Object.assign(st.flight, { x:th.x - 60, z:th.z + 330, alt:352, heading:12,
      speed:39, bank:0.58, pitch:0.1, vario:2.6, inThermal:0.82, liftHere:3.1, condition:94 });
    updateNextRing(); st.toast = '◎ Warm Stair  +150'; st.toastT = 2;
  } else if (name === 'map') {
    st.screen = 'campaign'; st.selectedLeg = 1; st.craftIndex = 3;
  } else if (name === 'debrief') {
    st.craftIndex = 7; startLeg(1, null);
    st.routeDone = 14; st.bonusDone = 9; st.ringsDone = 23; st.elapsed = 402; st.score = 2650;
    Object.assign(st.flight, { condition:63, alt:8, speed:31, vario:-0.8 });
    finishLeg({ ok:true, grade:'SAFE', why:'Down in one piece on the strip.' });
  }
}

// ---------- main loop, fixed-step simulation ----------
let last = performance.now(), acc = 0, fpsCount = 0, fpsAt = last;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  st.t += dt;
  fpsCount += 1;
  if (now - fpsAt > 1000) { st.fps = fpsCount; fpsCount = 0; fpsAt = now; }
  if (st.screen === 'fly' && !st.paused && !st.decision && !params.get('shot')) {
    acc += dt;
    while (acc >= 1 / 60) { stepGame(1 / 60); acc -= 1 / 60; }
  }
  render();
}
const params = new URLSearchParams(location.search);
if (params.get('shot')) stageShot(params.get('shot'));
requestAnimationFrame(frame);

// Dev/test hooks: scripted playthrough drives the real input+physics path.
window.__tk = {
  state: () => ({
    screen: st.screen, leg: st.leg.id, phase: st.phase, fps: st.fps,
    speed: Math.round(st.flight?.speed || 0), alt: Math.round(st.flight?.alt || 0),
    heading: Math.round(st.flight?.heading || 0), vario: +(st.flight?.vario || 0).toFixed(2),
    condition: Math.round(st.flight?.condition || 0),
    ringsDone: st.ringsDone, routeDone: st.routeDone, bonusDone: st.bonusDone,
    score: st.score, elapsed: Math.round(st.elapsed),
    nextRing: st.nextRing?.ringId || null, decision: st.decision,
    result: st.result ? { grade: st.result.landing.grade, ok: st.result.landing.ok } : null,
    craft: CRAFT[st.craftIndex].id, content: validateContent(),
  }),
  startLeg: (i, craft = 0) => { st.craftIndex = craft; st.decisionShown = false; startLeg(i, null); },
  autopilot: (seconds) => {
    const steps = Math.floor(seconds * 60);
    for (let i = 0; i < steps; i += 1) {
      if (st.screen !== 'fly') break;
      if (st.decision) doAction('land-now');
      st.t += 1 / 60;
      stepGame(1 / 60, autopilotInput());
    }
    render();
    return window.__tk.state();
  },
  stepInput: (seconds, input) => {
    for (let i = 0; i < seconds * 60; i += 1) { st.t += 1 / 60; stepGame(1 / 60, input); }
    render(); return window.__tk.state();
  },
  setFlight: (patch) => { Object.assign(st.flight, patch); render(); return window.__tk.state(); },
  action: (a) => { doAction(a); render(); return window.__tk.state(); },
  stage: (name) => { stageShot(name); render(); return window.__tk.state(); },
  selectCraft: (i) => { st.craftIndex = i; return CRAFT[i].id; },
};
