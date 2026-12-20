// Flight model, rewritten in this recorded session for the adopted
// design: energy-coherent arcade physics for a human-powered ornithopter.
// Altitude is money — diving buys speed, speed bleeds to drag, thermals
// pay height back only when centred, pedalling is limited assistance
// that fatigues, and the wing has three readable states (spread, pedal,
// fold). Honest speeds: cruise in the thirties-to-forties km/h.
import { PROFILES, buildRings } from './data.js';

const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function windVector(leg) {
  // Wind blows FROM leg.wind.dir; vector points where the air travels.
  const toward = (leg.wind.dir + 180) * DEG;
  const ms = leg.wind.kt * 0.514;
  return { x: Math.sin(toward) * ms, z: -Math.cos(toward) * ms };
}

export function createFlight(leg, craft, carryCondition = null) {
  const profile = PROFILES[craft.profile];
  const startCondition = carryCondition ?? (100 - leg.startDamage);
  return {
    leg, craft, profile,
    x: leg.spawn.x, z: leg.spawn.z, alt: leg.spawn.alt,
    heading: leg.spawn.heading, speed: leg.spawn.speed,
    bank: 0, pitch: 0, vario: -profile.sink, buffet: 0,
    wing: 'spread', flapPhase: 0, pedalHeat: 0, pedalReady: true,
    condition: startCondition, conditionStart: startCondition,
    time: 0, score: 0, maxSpeed: leg.spawn.speed, peakVario: 0,
    thermalSeconds: 0, thermalCoreSeconds: 0,
    rings: buildRings(leg), events: [], terminal: null,
    decision: null, decisionOffered: false,
  };
}

export function nextRing(state) {
  return state.rings.find(r => r.mandatory && !r.passed) || null;
}
export function routePassed(state) {
  return state.rings.filter(r => r.mandatory && r.passed).length;
}
export function bonusPassed(state) {
  return state.rings.filter(r => !r.mandatory && r.passed).length;
}

// Thermal lift at a point: a centred core pays, the edge barely breaks
// even, and just outside the column the air sinks — centring is the game.
export function thermalLiftAt(leg, x, z, time) {
  const wind = windVector(leg);
  let lift = 0, inCore = false;
  for (const th of leg.thermals) {
    const drift = th.drift ? Math.sin(time * 0.05) * 60 : 0;
    const cx = th.x + wind.x * drift * 0.12;
    const cz = th.z + wind.z * drift * 0.12;
    const d = Math.hypot(x - cx, z - cz) / th.r;
    if (d < 0.55) { lift += th.lift; inCore = true; }
    else if (d < 1) lift += th.lift * (1 - (d - 0.55) / 0.45) * 0.7;
    else if (d < 1.35) lift -= 0.9 * (1.35 - d);
  }
  return { lift, inCore };
}

export function stallSpeed(state) {
  // Stall rises with bank: a steep turn needs more speed to stay flying.
  const load = 1 / Math.max(0.55, Math.cos(Math.abs(state.bank) * 0.9));
  return state.profile.stall * Math.sqrt(load);
}

function damage(state, amount, why) {
  if (amount <= 0) return;
  state.condition = clamp(state.condition - amount / state.profile.tough, 0, 100);
  if (why && state.condition < 55 && !state.warnedDamage) {
    state.warnedDamage = true;
    state.events.push({ type: 'toast', text: why });
  }
}

// One fixed step. input: {bank:-1..1, pitch:-1..1, pedal, fold, spoiler}
export function stepFlight(state, input, dt) {
  if (state.terminal) return state;
  const p = state.profile;
  state.time += dt;
  state.events.length = 0;

  // Bank and pitch ease toward the pilot's ask; the wing answers slowly,
  // like a 22-metre span should.
  const bankTarget = input.bank * 0.85;
  state.bank = lerp(state.bank, bankTarget, 1 - Math.exp(-dt * 2.4));
  const pitchTarget = input.pitch * 0.55;
  state.pitch = lerp(state.pitch, pitchTarget, 1 - Math.exp(-dt * 2.0));
  state.heading = (state.heading + state.bank * 26 * p.turn * dt + 360) % 360;

  // Wing state: fold beats pedal beats spread.
  state.wing = input.fold ? 'fold' : (input.pedal && state.pedalReady ? 'pedal' : 'spread');
  if (state.wing === 'pedal') {
    state.flapPhase += dt * 1.15;
    state.pedalHeat = clamp(state.pedalHeat + dt * 0.16, 0, 1);
    if (state.pedalHeat >= 1) {
      state.pedalReady = false;
      state.events.push({ type: 'toast', text: 'LEGS SPENT — GLIDE AND RECOVER' });
    }
  } else {
    state.pedalHeat = clamp(state.pedalHeat - dt * 0.07, 0, 1);
    if (state.pedalHeat < 0.45) state.pedalReady = true;
  }

  // Energy bookkeeping. Pitch trades height for speed and back; drag and
  // sink always take their cut; the thermal and the pedals pay in.
  const lift = thermalLiftAt(state.leg, state.x, state.z, state.time);
  const stall = stallSpeed(state);
  const stalled = state.speed < stall;
  state.buffet = stalled ? clamp((stall - state.speed) / 8, 0.2, 1) : 0;

  let accel = -state.pitch * 15;                       // dive / climb trade
  accel -= (state.speed - p.cruise) * 0.09;           // drag toward cruise
  if (state.wing === 'fold') accel += 4.2;             // tucked wing dives
  if (state.wing === 'pedal') accel += 4.2 * p.pedal;  // limited assistance
  if (input.spoiler) accel -= 7;
  if (stalled) accel += 5;                             // nose drops, speed returns
  state.speed = clamp(state.speed + accel * dt, 14, 112);
  state.maxSpeed = Math.max(state.maxSpeed, state.speed);

  let vario = -p.sink;
  vario -= Math.abs(state.bank) * 0.55;                // banked sink
  vario += state.pitch * state.speed * 0.055;          // climb from speed
  vario += lift.lift;
  if (state.wing === 'pedal') vario += 0.8 * p.pedal;
  if (state.wing === 'fold') vario -= 1.7;
  if (input.spoiler) vario -= 1.4;
  if (stalled) vario -= 2.6;
  state.vario = lerp(state.vario, vario, 1 - Math.exp(-dt * 3));
  state.alt += state.vario * dt;
  state.peakVario = Math.max(state.peakVario, state.vario);
  if (lift.lift > 0.4) state.thermalSeconds += dt;
  if (lift.inCore) state.thermalCoreSeconds += dt;

  // Ground track: heading plus wind drift.
  const wind = windVector(state.leg);
  const hr = state.heading * DEG;
  const ms = state.speed / 3.6;
  state.x += (Math.sin(hr) * ms + wind.x) * dt;
  state.z += (-Math.cos(hr) * ms + wind.z) * dt;
  state.groundTrack = (Math.atan2(Math.sin(hr) * ms + wind.x,
    Math.cos(hr) * ms - wind.z) / DEG + 360) % 360;

  // Airframe strain: overspeed, hard bank at speed, pedalling too fast.
  if (state.speed > p.vne) damage(state, (state.speed - p.vne) * dt * 0.05,
    'AIRFRAME STRAINING — EASE OFF');
  if (Math.abs(state.bank) > 0.72 && state.speed > 62)
    damage(state, dt * 0.4, 'WING FLEXING HARD');
  if (state.wing === 'pedal' && state.speed > 58)
    damage(state, dt * 0.8, 'FLAP STRAIN AT SPEED');

  checkRings(state);
  checkDecision(state);
  checkLanding(state);
  return state;
}

function checkRings(state) {
  for (const ring of state.rings) {
    if (ring.passed) continue;
    const d = Math.hypot(state.x - ring.x, state.z - ring.z);
    const dy = Math.abs(state.alt - ring.alt);
    if (d < ring.radius && dy < ring.radius * 1.1) {
      ring.passed = true;
      ring.clean = d < ring.radius * 0.45 && dy < ring.radius * 0.45;
      const base = ring.mandatory ? 120 : 60;
      const gained = base + (ring.clean ? 40 : 0);
      state.score += gained;
      state.events.push({
        type: 'ring', ring, gained,
        text: `${ring.name.toUpperCase()} +${gained}${ring.clean ? ' · CLEAN CENTRE' : ''}`,
      });
    }
  }
}

// On final approach the pilot chooses: land now, or one more circle in
// the last thermal to bank height and bonus rings at airframe risk.
function checkDecision(state) {
  const L = state.leg.landing;
  const dist = Math.hypot(state.x - L.x, state.z - L.z);
  if (!state.decisionOffered && dist < 620 && state.alt < 330) {
    state.decisionOffered = true;
    state.events.push({ type: 'decision', text: 'LAND NOW OR ONE MORE CIRCLE?' });
  }
}

export function chooseDecision(state, choice) {
  state.decision = choice;
  if (choice === 'circle') {
    state.score += 50;
    state.events.push({ type: 'toast', text: 'ONE MORE CIRCLE — HEIGHT IS MONEY' });
  } else {
    state.events.push({ type: 'toast', text: 'COMMITTED TO LAND' });
  }
}

function checkLanding(state) {
  const L = state.leg.landing;
  const dist = Math.hypot(state.x - L.x, state.z - L.z);
  if (state.alt <= 30 && dist < 240) {
    finishLanding(state, dist);
  } else if (state.alt <= 8) {
    state.terminal = {
      safe: false, grade: 'DITCH',
      title: 'DOWN IN THE SEA.',
      reason: 'ALTITUDE LOST BEFORE THE BEACON STRIP',
    };
    state.events.push({ type: 'terminal' });
  } else if (state.condition <= 0) {
    state.terminal = {
      safe: false, grade: 'BROKEN',
      title: 'THE WING GAVE UP.',
      reason: 'AIRFRAME CONDITION REACHED ZERO',
    };
    state.events.push({ type: 'terminal' });
  }
}

function finishLanding(state, dist) {
  const sink = -state.vario;
  const route = routePassed(state);
  let grade = 'SAFE', reason = 'LANDED IN THE RUNWAY WINDOW';
  if (sink < 1.1 && state.speed < 46 && dist < 130) {
    grade = 'CLEAN'; reason = 'GENTLE TOUCHDOWN, WINGS LEVEL';
  } else if (sink > 2.4 || state.speed > 66) {
    grade = 'FIRM'; reason = 'HARD ARRIVAL — CHECK THE RIBS';
    damage(state, 9);
  }
  const routeBonus = route * 25;
  const conditionBonus = Math.round(state.condition);
  state.score += routeBonus + conditionBonus;
  state.terminal = {
    safe: true, grade, reason,
    title: 'LANDED. THE ROUTE IS CLEAR.',
    routeBonus, conditionBonus,
  };
  state.events.push({ type: 'terminal' });
}

export function debriefOf(state) {
  return {
    time: state.time, score: Math.round(state.score),
    conditionStart: Math.round(state.conditionStart),
    conditionEnd: Math.round(state.condition),
    maxSpeed: Math.round(state.maxSpeed),
    route: routePassed(state), routeTotal: 8,
    bonus: bonusPassed(state), bonusTotal: 24,
    thermalCore: state.thermalCoreSeconds,
    peakVario: state.peakVario,
  };
}

// A rival ornithopter flies the same leg a little ahead, so the frame
// always shows the race: another wooden wing working the same air.
export function createRival(leg, craft) {
  const rival = createFlight(leg, craft);
  rival.x += 90; rival.z -= 520; rival.alt += 26;
  rival.speed = leg.spawn.speed + 3;
  rival.phase = Math.random() * 10;
  return rival;
}

export function stepRival(rival, player, dt) {
  // Simple pursuit of the next route gate with a gentle thermal detour:
  // steer toward the gate, pedal when low, fold when high and fast.
  const gate = nextRing(rival) || { x: rival.leg.landing.x, z: rival.leg.landing.z, alt: 120 };
  const want = Math.atan2(gate.x - rival.x, -(gate.z - rival.z)) / DEG;
  let turn = ((want - rival.heading + 540) % 360) - 180;
  const input = {
    bank: clamp(turn / 38, -1, 1),
    pitch: clamp((gate.alt - rival.alt) / 160, -0.7, 0.7),
    pedal: rival.alt < gate.alt - 24,
    fold: rival.alt > gate.alt + 70,
    spoiler: false,
  };
  // Keep the rival in the player's story: if it runs too far ahead it
  // circles wide; if it falls behind it pedals harder.
  const gap = Math.hypot(rival.x - player.x, rival.z - player.z);
  if (gap > 900) input.bank = 0.8;
  stepFlight(rival, input, dt);
  rival.events.length = 0;
  return rival;
}
