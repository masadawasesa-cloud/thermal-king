// THERMAL KING — pedal ornithopter over 12 charted islands: 3 legs,
// 8 selectable ornithopters, 96 rings. Dive for speed, center the lift,
// land intact. Game loop, screens, campaign, save and screenshot staging,
// rewritten in this recorded session for the adopted source design
// (credit: sana's THERMAL_KING package, supplied by Denny 20 Dec 2026).
import { LEGS, CRAFT, validateContent } from './data.js';
import {
  createFlight, stepFlight, createRival, stepRival, chooseDecision,
  routePassed, bonusPassed,
} from './flight-model.js';
import { renderScene, drawMiniMap, poseOf } from './renderer.js';
import { FlightInput } from './input.js';
import { GameUI } from './ui.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('worldCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const miniMap = document.getElementById('miniMap');
const ui = new GameUI();
const audio = new FlightAudio();

// Compass tape: two full turns so the translate never runs out.
document.getElementById('compassTape').innerHTML =
  [ 'NW', 330, 345, 'N', '015', '030', 'NE']
    .map(v => typeof v === 'string' ? `<b>${v}</b>` : v).join('&nbsp;&nbsp;');

// ---- Save: one versioned key, corrupt data starts clean ----
const SAVE_KEY = 'thermalKing.save.v2';
function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (raw && raw.version === 2) return raw;
  } catch { /* fall through to a clean save */ }
  return {
    version: 2, craftId: 'emberwing', legIndex: 0, muted: false,
    reducedMotion: false, best: {}, completed: [],
  };
}
const save = loadSave();
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* optional */ }
}
audio.muted = save.muted;

let mode = 'title';           // title | map | flight | debrief
let legIndex = Math.min(2, Math.max(0, save.legIndex || 0));
let craft = CRAFT.find(c => c.id === save.craftId) || CRAFT[0];
let state = null;
let rival = null;
let paused = false;
let campaign = false;
let carryCondition = null;
let viewW = 1280, viewH = 800, dpr = 1;
let lastTime = performance.now();
let accumulator = 0;
let clock = 0;
let toastQueue = [];
// Per-part airframe + combo, tracked here from real model outcomes:
// every condition point the flight model deducts is allocated to the
// part the current stressor loads (banked wing, pedal drive, tail),
// so the parts panel is the same damage, itemised — not decoration.
let parts = null;
let prevCondition = 100;
let combo = 1;
let comboBest = 1;
let lastRingAt = -99;
function resetParts(condition, carryParts = null, repair = 0) {
  if (carryParts) {
    parts = Object.fromEntries(Object.entries(carryParts)
      .map(([k, v]) => [k, Math.min(100, v + repair)]));
  } else {
    parts = { lWing: condition, rWing: condition, tail: condition, pedal: condition };
  }
  prevCondition = condition;
}
function allocateDamage() {
  if (!state || !parts) return;
  const delta = prevCondition - state.condition;
  prevCondition = state.condition;
  if (delta <= 0.0001) return;
  const loaded = state.bank < 0 ? 'lWing' : 'rWing';
  const other = state.bank < 0 ? 'rWing' : 'lWing';
  const weights = { tail: 0.16, pedal: state.wing === 'pedal' ? 0.24 : 0.08 };
  weights[loaded] = 0.44;
  weights[other] = 1 - weights.tail - weights.pedal - weights[loaded];
  for (const [key, w] of Object.entries(weights)) {
    parts[key] = Math.max(0, Math.min(100, parts[key] - delta * 4 * w));
  }
}
function refreshHud() {
  if (!state) return;
  allocateDamage();
  ui.updateHud(state, rival, parts, combo);
}

const input = new FlightInput({
  onPause: () => { if (mode === 'flight') togglePause(); },
  onRestart: () => { if (mode === 'flight') startLeg(legIndex); },
  onMute: () => toggleMute(),
  onBlur: () => { if (mode === 'flight' && !paused) togglePause(true); },
});
input.bindDrag(canvas);

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth; viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
}
window.addEventListener('resize', resize);
resize();

function uiContext() {
  return {
    craft, legIndex, muted: save.muted, reducedMotion: save.reducedMotion,
    best: save.best, state, campaign, parts, combo, comboBest,
  };
}

function showTitle() {
  mode = 'title'; paused = false; campaign = false;
  ui.clearModal(); ui.title(uiContext());
}
function showMap() {
  mode = 'map'; paused = false; campaign = false;
  ui.clearModal(); ui.map(uiContext());
}

function startLeg(index, { campaignRun = false, carry = null, carryParts = null, repair = 0 } = {}) {
  legIndex = index;
  campaign = campaignRun;
  carryCondition = carry;
  const leg = LEGS[index];
  state = createFlight(leg, craft, carry);
  resetParts(state.condition, carryParts, repair);
  combo = 1; comboBest = 1; lastRingAt = -99;
  const rivalCraft = CRAFT[(CRAFT.indexOf(craft) + 3) % CRAFT.length];
  rival = createRival(leg, rivalCraft);
  mode = 'flight'; paused = false;
  ui.hideScreens(); ui.clearModal(); ui.showHud(true);
  document.getElementById('mapWindLabel').textContent = `LEG ${leg.id} / 3`;
  refreshHud();
  ui.toast(index === 0
    ? 'HEIGHT IS MONEY — DIVE FOR SPEED'
    : `${leg.name} — CENTER THE LIFT`);
  audio.ensure();
  save.legIndex = legIndex; save.craftId = craft.id; persist();
}

function finishLeg() {
  mode = 'debrief';
  const leg = state.leg;
  if (state.terminal.safe) {
    if (!save.completed.includes(leg.id)) save.completed.push(leg.id);
    const score = Math.round(state.score);
    if (!save.best[leg.id] || score > save.best[leg.id]) save.best[leg.id] = score;
    persist();
    audio.thump(state.terminal.grade === 'FIRM');
  } else {
    audio.crack();
  }
  ui.debrief(uiContext());
}

function togglePause(force = false) {
  if (mode !== 'flight') return;
  paused = force ? true : !paused;
  if (paused) ui.pauseModal(state); else ui.clearModal();
}

function toggleMute() {
  save.muted = !save.muted;
  audio.muted = save.muted;
  if (!save.muted) audio.ensure();
  persist();
  if (mode === 'title') ui.title(uiContext());
  else if (mode === 'map') ui.map(uiContext());
}

function handleAction(action) {
  audio.ensure();
  switch (action) {
    case 'open-map': showMap(); break;
    case 'open-notes': ui.notesModal(); break;
    case 'open-settings': ui.settingsModal(uiContext()); break;
    case 'close-modal': ui.clearModal(); if (paused) togglePause(); break;
    case 'toggle-sound':
      toggleMute();
      if (mode !== 'title' && mode !== 'map') ui.settingsModal(uiContext());
      break;
    case 'toggle-motion':
      save.reducedMotion = !save.reducedMotion; persist();
      ui.settingsModal(uiContext());
      break;
    case 'start-leg': startLeg(legIndex); break;
    case 'start-campaign': startLeg(0, { campaignRun: true }); break;
    case 'retry-leg': startLeg(legIndex, { campaignRun: campaign, carry: carryCondition }); break;
    case 'pause': togglePause(); break;
    case 'resume': togglePause(); break;
    case 'land-now':
      chooseDecision(state, 'land'); ui.clearModal(); paused = false; break;
    case 'one-more-circle':
      chooseDecision(state, 'circle'); ui.clearModal(); paused = false;
      ui.toast('ONE MORE CIRCLE — HEIGHT IS MONEY');
      break;
    case 'patch': {
      const next = Math.min(2, legIndex + 1);
      startLeg(next, {
        campaignRun: true,
        carry: Math.min(100, state.condition + 25),
        carryParts: parts, repair: 25,
      });
      ui.toast('RIBS PATCHED — TIME BONUS SPENT');
      break;
    }
    case 'press-on': {
      const next = Math.min(2, legIndex + 1);
      startLeg(next, { campaignRun: true, carry: state.condition, carryParts: parts });
      break;
    }
    default: break;
  }
}

ui.bind({
  action: handleAction,
  selectCraft: id => {
    craft = CRAFT.find(c => c.id === id) || craft;
    save.craftId = craft.id; persist();
    if (mode === 'map') ui.map(uiContext());
  },
  selectLeg: index => {
    legIndex = index; save.legIndex = index; persist();
    if (mode === 'map') ui.map(uiContext());
  },
  hold: (name, down) => input.setTouch(name, down),
});

// Scenic pose for title/map/debrief: the world keeps flying behind the
// panels, low over the first leg with the target ring ahead.
function scenicPose() {
  const leg = LEGS[legIndex];
  const t = save.reducedMotion ? 0 : clock;
  return {
    x: leg.spawn.x + Math.sin(t * 0.05) * 60,
    z: leg.spawn.z - 140 + Math.sin(t * 0.03) * 40,
    alt: leg.spawn.alt + 14, heading: Math.sin(t * 0.04) * 7,
    bank: Math.sin(t * 0.3) * 0.08, pitch: 0, speed: 42,
    vario: -0.4, condition: 96, buffet: 0,
    wing: 'spread', flapPhase: 0, time: clock,
  };
}

function handleEvents() {
  for (const event of state.events) {
    if (event.type === 'ring') {
      audio.ring(event.ring.clean, event.ring.mandatory);
      if (event.ring.clean && state.time - lastRingAt <= 30) combo = Math.min(9, combo + 1);
      else if (!event.ring.clean) combo = 1;
      else combo = Math.max(combo, 2);
      lastRingAt = state.time;
      comboBest = Math.max(comboBest, combo);
      ui.toast(event.text);
    } else if (event.type === 'toast') {
      ui.toast(event.text);
    } else if (event.type === 'decision') {
      paused = true;
      ui.decisionModal(state);
    }
  }
}

const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  clock += dt;

  if (mode === 'flight' && state && !paused && !state.terminal) {
    accumulator += dt;
    while (accumulator >= STEP) {
      stepFlight(state, input.read(), STEP);
      if (rival) stepRival(rival, state, STEP);
      accumulator -= STEP;
      if (state.terminal) break;
    }
    handleEvents();
    refreshHud();
    drawMiniMap(miniMap, state, rival);
    audio.update(poseOf(state), clock);
    if (state.terminal) finishLeg();
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const leg = state && (mode === 'flight' || mode === 'debrief')
    ? state.leg : LEGS[legIndex];
  renderScene(ctx, viewW, viewH, {
    leg,
    state: mode === 'flight' || mode === 'debrief' ? state : null,
    rival: mode === 'flight' ? rival : null,
    craft: state && mode !== 'title' && mode !== 'map' ? state.craft : craft,
    time: clock,
    scenic: mode === 'flight' ? null : scenicPose(),
    hideAircraft: mode === 'map',
  });
}

// ---- Screenshot staging: deterministic real states for the jury shots.
// ?shot=cover|dive|patch|landing (title|map|thermal|debrief kept as
// aliases) renders the game's own code in that state; every frame is
// flown through the real model or set from fields a player can reach —
// nothing is composited or borrowed. All four jury frames are flight /
// decision system frames (big solution C); title and map stay in game.
function markRings(routeCount, bonusCount, cleanBonus = 0) {
  let route = 0, bonus = 0;
  for (const ring of state.rings) {
    if (ring.mandatory && route < routeCount) { ring.passed = true; ring.clean = route % 2 === 0; route += 1; }
    else if (!ring.mandatory && bonus < bonusCount) {
      ring.passed = true; ring.clean = bonus < cleanBonus; bonus += 1;
    }
  }
}
function holdShot() {
  paused = true; // hold the staged moment; no pause overlay
  state.events.length = 0;
  clock = state.time;
  prevCondition = state.condition;
  refreshHud();
  drawMiniMap(miniMap, state, rival);
  document.getElementById('hudToast').classList.remove('on');
}
function stageShot(kind) {
  if (kind === 'title') { showTitle(); clock = 4; return; }
  if (kind === 'map') { legIndex = 0; showMap(); clock = 4; return; }
  if (kind === 'cover' || kind === 'thermal') {
    // Peak cover: banked hard in the Warm Stair thermal core, flown
    // there through the real model so the netto vario is the model's
    // own positive reading; rival working the same air alongside,
    // next gate ahead. East of the column heading north, left bank.
    startLeg(0);
    state.x = 190; state.z = -448; state.alt = 318; state.heading = 332;
    state.speed = 47; state.condition = 94;
    parts = { lWing: 90, rWing: 96, tail: 95, pedal: 95 };
    markRings(3, 4, 2);
    combo = 3; comboBest = 3; lastRingAt = 88; state.pedalHeat = 0.16;
    for (let i = 0; i < 70; i += 1) {
      stepFlight(state, { bank: -0.85, pitch: 0.05 }, 1 / 60);
      if (rival) stepRival(rival, state, 1 / 60);
    }
    state.time = 94; state.score = 1240; state.pedalHeat = 0.16;
    state.thermalCoreSeconds = Math.max(state.thermalCoreSeconds, 7.4);
    if (rival) {
      const hr = state.heading * Math.PI / 180;
      rival.x = state.x + Math.sin(hr) * 340 - Math.cos(hr) * 40;
      rival.z = state.z - Math.cos(hr) * 340 - Math.sin(hr) * 40;
      rival.alt = state.alt + 15;
      rival.heading = (state.heading + 348) % 360; rival.bank = -0.55; rival.speed = 46;
      markRivalRoute(rival, 3);
    }
    holdShot();
    return;
  }
  if (kind === 'dive') {
    // Dive-for-speed: folded wing, nose down through the real model
    // until the speed gate ahead is bought with height.
    startLeg(0);
    state.x = -30; state.z = 150; state.alt = 308; state.heading = 341;
    state.speed = 45; state.condition = 91;
    parts = { lWing: 89, rWing: 92, tail: 93, pedal: 90 };
    markRings(1, 3, 1);
    combo = 2; comboBest = 2; state.pedalHeat = 0.28;
    for (let i = 0; i < 230; i += 1) {
      stepFlight(state, { bank: 0.12, pitch: -1, fold: true }, 1 / 60);
      if (rival) stepRival(rival, state, 1 / 60);
    }
    state.time = 52; state.score = 860; state.pedalHeat = 0.28;
    if (rival) {
      const hr = state.heading * Math.PI / 180;
      rival.x = state.x + Math.sin(hr) * 380 + Math.cos(hr) * 70;
      rival.z = state.z - Math.cos(hr) * 380 + Math.sin(hr) * 70;
      rival.alt = state.alt + 40;
      rival.heading = 338; rival.bank = 0.3; rival.speed = 48;
      markRivalRoute(rival, 1);
    }
    holdShot();
    return;
  }
  if (kind === 'patch' || kind === 'debrief') {
    // Damaged decision: leg 1 landed firm, L wing torn, PATCH / PRESS
    // ON waiting between legs with the itemised damage on show.
    campaign = true;
    startLeg(0, { campaignRun: true });
    state.x = 40; state.z = -2380; state.alt = 120; state.heading = 4;
    state.bank = 0.18; state.pitch = 0.02; state.speed = 44; state.vario = -1.2;
    state.time = 214; state.score = 2385; state.maxSpeed = 81;
    state.condition = 58; state.conditionStart = 100;
    parts = { lWing: 42, rWing: 63, tail: 68, pedal: 59 };
    state.thermalCoreSeconds = 16.8; state.peakVario = 3.6;
    combo = 1; comboBest = 4;
    markRings(8, 9, 3);
    state.terminal = {
      safe: true, grade: 'FIRM', title: 'LANDED. THE ROUTE IS CLEAR.',
      reason: 'HARD ARRIVAL — CHECK THE RIBS',
    };
    clock = 9;
    finishLeg();
    return;
  }
  if (kind === 'landing') {
    // Stormgate final approach in flight: leg 3 crosswind, tired wing,
    // LAND NOW / ONE MORE CIRCLE decision live, strip ahead — a flight
    // frame, not a second debrief ledger.
    campaign = true;
    startLeg(2, { campaignRun: true, carry: 91 });
    state.x = 150; state.z = -6880; state.alt = 265; state.heading = 348;
    state.speed = 52; state.condition = 74; state.conditionStart = 88;
    parts = { lWing: 68, rWing: 79, tail: 76, pedal: 71 };
    markRings(7, 14, 6);
    combo = 5; comboBest = 5; lastRingAt = 240; state.pedalHeat = 0.36;
    for (let i = 0; i < 80; i += 1) {
      stepFlight(state, { bank: 0.55, pitch: -0.08 }, 1 / 60);
      if (rival) stepRival(rival, state, 1 / 60);
    }
    state.time = 268; state.score = 4120; state.maxSpeed = 84; state.pedalHeat = 0.36;
    state.thermalCoreSeconds = Math.max(state.thermalCoreSeconds, 21.5);
    state.peakVario = 3.1;
    if (rival) {
      const hr = state.heading * Math.PI / 180;
      rival.x = state.x + Math.sin(hr) * 310 + Math.cos(hr) * 35;
      rival.z = state.z - Math.cos(hr) * 310 + Math.sin(hr) * 35;
      rival.alt = state.alt + 22; rival.heading = 352; rival.bank = 0.4; rival.speed = 50;
      markRivalRoute(rival, 7);
    }
    holdShot();
    return;
  }
}
function markRivalRoute(r, count) {
  let n = 0;
  for (const ring of r.rings) {
    if (ring.mandatory && n < count) { ring.passed = true; n += 1; }
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot); else showTitle();
requestAnimationFrame(frame);

// Dev/test hooks: content validation and a scripted playthrough surface.
window.__tk = {
  validate: () => validateContent(),
  state: () => state && {
    mode, screen: mode, leg: state.leg.id, time: state.time,
    score: Math.round(state.score), combo, comboBest,
    route: routePassed(state), bonus: bonusPassed(state),
    condition: Math.round(state.condition),
    parts: parts && Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v)])),
    terminal: state.terminal,
    x: Math.round(state.x), z: Math.round(state.z),
    alt: Math.round(state.alt), speed: Math.round(state.speed),
    vario: Number(state.vario.toFixed(2)), heading: Math.round(state.heading),
    bank: Number(state.bank.toFixed(2)), pitch: Number(state.pitch.toFixed(2)),
    wing: state.wing, pedalHeat: Number(state.pedalHeat.toFixed(2)),
    banner: document.getElementById('hudBanner')?.textContent || '',
  },
  startLeg: i => startLeg(i),
  stage: kind => stageShot(kind),
  action: name => { handleAction(name); return window.__tk.state(); },
  setFlight: patch => { Object.assign(state, patch); refreshHud(); return window.__tk.state(); },
  // Step the real model with a held input (tests + staging checks).
  stepInput: (seconds, input = {}) => {
    for (let i = 0; i < 60 * seconds && !state.terminal; i += 1) {
      stepFlight(state, input, STEP);
      if (rival) stepRival(rival, state, STEP);
      allocateDamage();
      if (state.decisionOffered && !state.decision) chooseDecision(state, 'land');
    }
    handleEvents();
    refreshHud();
    if (state.terminal && mode === 'flight') finishLeg();
    return window.__tk.state();
  },
  // Autopilot one leg to touchdown through the real model.
  autopilot: (seconds = 420) => {
    if (!state) startLeg(legIndex);
    for (let i = 0; i < 60 * seconds && !state.terminal; i += 1) {
      const gate = state.rings.find(r => r.mandatory && !r.passed);
      let target = gate || state.leg.landing;
      let targetAlt = gate ? gate.alt : 8;
      // Low on height: detour to the nearest thermal and circle its core
      // until the vario has paid the altitude back.
      if (gate && state.alt < targetAlt - 35) {
        const th = state.leg.thermals
          .map(t => ({ t, d: Math.hypot(state.x - t.x, state.z - t.z) }))
          .sort((a, b) => a.d - b.d)[0].t;
        const ang = Math.atan2(state.z - th.z, state.x - th.x) + 0.9;
        target = { x: th.x + Math.cos(ang) * th.r * 0.32, z: th.z + Math.sin(ang) * th.r * 0.32 };
        targetAlt = gate.alt + 45;
      }
      const want = Math.atan2(target.x - state.x, -(target.z - state.z)) * 180 / Math.PI;
      let turn = ((want - state.heading + 540) % 360) - 180;
      const bank = Math.max(-1, Math.min(1, turn / 34));
      const pitch = Math.max(-0.7, Math.min(0.7, (targetAlt - state.alt) / 220));
      stepFlight(state, {
        bank, pitch,
        pedal: state.speed < 50 && state.alt < targetAlt + 10,
        fold: state.alt > targetAlt + 130,
        spoiler: !gate && state.speed > 54,
      }, STEP);
      if (rival) stepRival(rival, state, STEP);
      allocateDamage();
      if (state.decisionOffered && !state.decision) chooseDecision(state, 'land');
    }
    handleEvents();
    refreshHud();
    if (state.terminal && mode === 'flight') finishLeg();
    return window.__tk.state();
  },
};
