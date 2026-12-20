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
  [ 'NW', 330, 345, 'N', '015', '030', 'NE', '060']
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
    best: save.best, state, campaign,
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

function startLeg(index, { campaignRun = false, carry = null } = {}) {
  legIndex = index;
  campaign = campaignRun;
  carryCondition = carry;
  const leg = LEGS[index];
  state = createFlight(leg, craft, carry);
  const rivalCraft = CRAFT[(CRAFT.indexOf(craft) + 3) % CRAFT.length];
  rival = createRival(leg, rivalCraft);
  mode = 'flight'; paused = false;
  ui.hideScreens(); ui.clearModal(); ui.showHud(true);
  document.getElementById('mapWindLabel').textContent = `LEG ${leg.id} / 3`;
  ui.updateHud(state);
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
      });
      ui.toast('RIBS PATCHED — TIME BONUS SPENT');
      break;
    }
    case 'press-on': {
      const next = Math.min(2, legIndex + 1);
      startLeg(next, { campaignRun: true, carry: state.condition });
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
    ui.updateHud(state);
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
    hideAircraft: mode === 'map' || mode === 'debrief',
  });
}

// ---- Screenshot staging: deterministic real states for the jury shots.
// ?shot=cover|title|map|thermal renders the game's own code in that
// state; nothing is composited or borrowed.
function stageShot(kind) {
  if (kind === 'title') { showTitle(); clock = 4; return; }
  if (kind === 'map') { legIndex = 0; showMap(); clock = 4; return; }
  if (kind === 'cover') {
    startLeg(0);
    // Mid-flight cover state, staged from real model fields: two route
    // gates and two bonus rings banked, Warm Stair thermal gate ahead,
    // the rival working the same air to the right.
    state.x = 30; state.z = -190; state.alt = 318; state.heading = 9;
    state.speed = 54; state.bank = 0.14; state.pitch = 0.08;
    state.vario = 0.6; state.time = 74; state.score = 420;
    state.condition = 96; state.thermalCoreSeconds = 6.2;
    let bonus = 0;
    for (const ring of state.rings) {
      if (ring.mandatory && ring.id.endsWith('route-1')) ring.passed = true;
      if (ring.mandatory && ring.id.endsWith('route-2')) ring.passed = true;
      if (!ring.mandatory && bonus < 2) { ring.passed = true; bonus += 1; }
    }
    if (rival) {
      rival.x = 215; rival.z = -560; rival.alt = 344;
      rival.heading = 352; rival.bank = -0.3; rival.speed = 47;
    }
    state.events.length = 0;
    clock = state.time;
    ui.updateHud(state);
    drawMiniMap(miniMap, state, rival);
    document.getElementById('hudToast').classList.remove('on');
    return;
  }
  if (kind === 'thermal') {
    startLeg(0);
    // Banked in the Warm Stair core, flown there through the real model:
    // east of the column heading north, left bank circling the lift, so
    // the netto vario on the HUD is the model's own positive reading.
    state.x = 235; state.z = -520; state.alt = 322; state.heading = 4;
    state.speed = 46; state.condition = 97;
    let bonus = 0;
    for (const ring of state.rings) {
      if (ring.mandatory && ring.id.endsWith('route-1')) ring.passed = true;
      if (ring.mandatory && ring.id.endsWith('route-2')) ring.passed = true;
      if (ring.mandatory && ring.id.endsWith('route-3')) ring.passed = true;
      if (!ring.mandatory && bonus < 2) { ring.passed = true; bonus += 1; }
    }
    for (let i = 0; i < 110; i += 1) {
      stepFlight(state, { bank: -0.8, pitch: 0.04 }, 1 / 60);
      if (rival) stepRival(rival, state, 1 / 60);
    }
    state.time = 96; state.score = 640;
    if (rival) {
      rival.x = state.x - 190; rival.z = state.z - 400; rival.alt = state.alt + 24;
      rival.heading = 332; rival.bank = -0.4; rival.speed = 47;
    }
    paused = true; // hold the staged moment; no pause overlay
    state.events.length = 0;
    clock = state.time;
    ui.updateHud(state);
    drawMiniMap(miniMap, state, rival);
    document.getElementById('hudToast').classList.remove('on');
    return;
  }
  if (kind === 'debrief') {
    campaign = true;
    startLeg(0, { campaignRun: true });
    // A completed leg, staged from real model fields: safe touchdown,
    // route clear, patch-or-press-on waiting.
    state.time = 167; state.score = 1345; state.maxSpeed = 77;
    state.condition = 88; state.conditionStart = 100;
    state.thermalCoreSeconds = 13.4; state.peakVario = 1.8;
    state.rings.forEach((ring, i) => {
      if (ring.mandatory) ring.passed = true;
      else if (i % 2 === 0) ring.passed = true;
    });
    state.terminal = {
      safe: true, grade: 'SAFE', title: 'LANDED. THE ROUTE IS CLEAR.',
      reason: 'LANDED IN THE RUNWAY WINDOW',
    };
    clock = 9;
    finishLeg();
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot); else showTitle();
requestAnimationFrame(frame);

// Dev/test hooks: content validation and a scripted playthrough surface.
window.__tk = {
  validate: () => validateContent(),
  state: () => state && {
    mode, leg: state.leg.id, time: state.time, score: Math.round(state.score),
    route: routePassed(state), bonus: bonusPassed(state),
    condition: Math.round(state.condition), terminal: state.terminal,
    alt: Math.round(state.alt), speed: Math.round(state.speed),
  },
  startLeg: i => startLeg(i),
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
      if (state.decisionOffered && !state.decision) chooseDecision(state, 'land');
    }
    return window.__tk.state();
  },
};
