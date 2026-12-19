// Energy-coherent arcade flight model: altitude is money, dive buys speed,
// only a centered thermal pays height back. Honest human-powered speeds:
// cruise ~36-46 km/h, stall in the twenties, V_NE under 100 km/h.
import { PROFILES } from './data.js';

export function createFlight(leg, craft, carryDamage = null) {
  const p = PROFILES[craft.profile];
  return {
    x: leg.spawn.x, z: leg.spawn.z, alt: leg.spawn.alt,
    heading: leg.spawn.heading, // degrees, 0 = north (-z)
    speed: leg.spawn.speed,     // airspeed km/h
    bank: 0, pitch: 0,          // -1..1 smoothed control state
    vario: 0, varioRaw: 0,      // netto climb m/s, lagged for the instrument
    liftHere: 0, inThermal: 0,  // 0 none, 0..1 core strength fraction
    wing: 'spread',             // spread | pedal | fold
    flapPhase: 0, fatigue: 0,   // pedal effort is limited and tires
    condition: Math.max(30, 100 - (carryDamage === null ? leg.startDamage : carryDamage)), // airframe %
    strain: 0, stalled: false, buffet: 0,
    time: 0, profile: p,
  };
}

export function windVector(leg) {
  // wind dir = where it blows FROM, compass degrees; returns m/s toward-vector
  const ms = leg.wind.kt * 0.514;
  const toward = (leg.wind.dir + 180) * Math.PI / 180;
  return { x: Math.sin(toward) * ms, z: -Math.cos(toward) * ms, ms };
}

// Thermal lift at a point: strong core, weak edge, gentle sink just outside.
// Centers lean/drift downwind on legs 2-3; leg 1 stays put and wide.
export function thermalLiftAt(leg, x, z, time) {
  const w = windVector(leg);
  let lift = 0, core = 0;
  for (const th of leg.thermals) {
    const drift = th.drift ? Math.sin(time * 0.05) * 60 : 0;
    const cx = th.x + w.x * drift * 0.12, cz = th.z + w.z * drift * 0.12;
    const d = Math.hypot(x - cx, z - cz);
    const g = Math.exp(-(d * d) / (2 * (th.r * 0.55) ** 2));
    lift += th.lift * g;
    if (d > th.r && d < th.r * 1.7) lift -= 0.55; // sink ring around the column
    core = Math.max(core, g);
  }
  return { lift, core };
}

export function stallSpeed(f) {
  // Bank raises the stall: load factor 1/cos(bank).
  const load = 1 / Math.max(0.45, Math.cos(f.bank * 0.95));
  return f.profile.stall * Math.sqrt(load) * (1 + (100 - f.condition) * 0.0015);
}

// input: {bank:-1..1, pitch:-1..1 (up positive), pedal, fold, spoiler}
export function stepFlight(f, leg, input, dt) {
  const p = f.profile;
  f.time += dt;
  const ease = Math.min(1, dt * 3.2);
  f.bank += (input.bank - f.bank) * ease;
  f.pitch += (input.pitch - f.pitch) * Math.min(1, dt * 2.6);
  f.wing = input.fold ? 'fold' : (input.pedal ? 'pedal' : 'spread');
  if (f.wing === 'pedal') f.flapPhase += dt * (2.1 - f.fatigue * 0.7);

  const v = f.speed / 3.6; // m/s
  const pitchAngle = f.pitch * 0.30 + (f.wing === 'fold' ? -0.16 : 0); // radians, up +
  // Energy: gravity along the flight path trades altitude for speed, drag taxes both.
  const dragK = f.wing === 'fold' ? 0.010 : 0.016;
  const spoilerDrag = input.spoiler ? 0.030 : 0;
  let accel = -9.81 * Math.sin(pitchAngle) - (dragK + spoilerDrag) * v * v / 3.2
    + (f.wing === 'pedal' ? 0.55 * p.pedal * (1 - f.fatigue * 0.6) : 0);
  // Gentle arcade trim toward cruise when hands-off level, so beginners survive.
  if (Math.abs(f.pitch) < 0.15 && f.wing === 'spread') accel += (p.cruise - f.speed) * 0.012;
  f.speed = Math.max(14, Math.min(108, f.speed + accel * dt * 3.6));

  // Sink polar: best near cruise, worse slow, fast, banked, damaged, spoiled.
  const polar = p.sink + Math.abs(f.speed - p.cruise) * 0.022
    + Math.abs(f.bank) * 0.85 + (100 - f.condition) * 0.006
    + (input.spoiler ? 1.5 : 0) + (f.wing === 'fold' ? 0.7 : 0);
  const th = thermalLiftAt(leg, f.x, f.z, f.time);
  f.liftHere = th.lift; f.inThermal = th.core;
  const pedalLift = f.wing === 'pedal' && f.speed < 62
    ? 1.05 * p.pedal * (1 - f.fatigue * 0.65) : 0;
  f.fatigue = Math.max(0, Math.min(1,
    f.fatigue + (f.wing === 'pedal' ? dt * 0.16 : -dt * 0.10)));

  const vs = stallSpeed(f);
  f.stalled = f.speed < vs;
  f.buffet = f.speed < vs * 1.18 ? Math.min(1, f.buffet + dt * 3) : Math.max(0, f.buffet - dt * 2);
  let climb = v * Math.sin(pitchAngle) - polar + th.lift + pedalLift;
  if (f.stalled) { climb -= 2.6; f.speed += dt * 14; } // nose drops, height pays for recovery
  f.alt += climb * dt;
  f.varioRaw = climb;
  f.vario += (climb - f.vario) * Math.min(1, dt / 1.0); // netto vario, tau ~1 s

  // Turn: banked lift turns the nose; faster/wider, damaged = slower to answer.
  const turnRate = Math.tan(f.bank * 0.95) * 9.81 / Math.max(6, v) // rad/s
    * p.turn * (0.65 + f.condition / 100 * 0.35);
  f.heading = (f.heading + turnRate * 180 / Math.PI * dt + 360) % 360;

  const w = windVector(leg);
  const hr = f.heading * Math.PI / 180;
  f.x += (Math.sin(hr) * v * 1.7 + w.x) * dt;
  f.z += (-Math.cos(hr) * v * 1.7 + w.z) * dt;
  f.groundSpeed = Math.hypot(Math.sin(hr) * v + w.x, -Math.cos(hr) * v + w.z) * 3.6;
  f.track = (Math.atan2(Math.sin(hr) * v + w.x, -(-Math.cos(hr) * v + w.z)) * 180 / Math.PI + 360) % 360;

  // Strain & damage from recognisable risks only: overspeed, hard bank fast,
  // pedalling too fast. Never random.
  f.strain = Math.max(0, (f.speed - p.vne) / 22) + Math.max(0, Math.abs(f.bank) - 0.82) * (f.speed / 70);
  if (f.speed > p.vne) f.condition -= (f.speed - p.vne) * dt * 0.16 / p.tough;
  if (Math.abs(f.bank) > 0.88 && f.speed > 62) f.condition -= dt * 1.1 / p.tough;
  if (f.wing === 'pedal' && f.speed > 62) f.condition -= dt * 0.9 / p.tough;
  f.condition = Math.max(5, Math.min(100, f.condition));
  return f;
}

// Terrain height from island cones (sea = 0). Used for crash/landing truth.
export function terrainHeight(islands, x, z) {
  let h = 0;
  for (const isl of islands) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d < isl.r) h = Math.max(h, isl.h * Math.pow(1 - d / isl.r, 1.35));
  }
  return h;
}

export function gradeLanding(f, leg) {
  const d = Math.hypot(f.x - leg.landing.x, f.z - leg.landing.z);
  const sink = -f.varioRaw;
  if (d > 190) return { ok:false, grade:'OFF STRIP', why:'Touched down away from the marked strip.' };
  if (sink > 3.4) return { ok:false, grade:'HARD ARRIVAL', why:'Sink too high at touchdown — flare or spoil earlier.' };
  if (f.speed > 58) return { ok:false, grade:'TOO FAST', why:'Overran the strip. Spoiler (F) on approach.' };
  if (f.speed < 30 && sink <= 1.6 && d < 90) return { ok:true, grade:'CLEAN', why:'Slow, aligned, gentle. The wing thanks you.' };
  if (sink <= 2.2) return { ok:true, grade:'SAFE', why:'Down in one piece on the strip.' };
  return { ok:true, grade:'FIRM', why:'A thump, some bent ribs, still flying tomorrow.' };
}
