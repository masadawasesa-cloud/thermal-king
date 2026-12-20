// Scene renderer, rewritten in this recorded session: adapts the flight
// model to the faceted painterly world renderer (render.js), draws the
// rival ornithopter in frame, and paints the active-leg minimap.
import { ISLANDS } from './data.js';
import { makeCamera, drawWorld, drawAircraft, project } from './render.js';
import { nextRing, windVector, clamp } from './flight-model.js';

// The world renderer reads a plain pose object; build it from model state.
export function poseOf(state) {
  return {
    x: state.x, z: state.z, alt: state.alt, heading: state.heading,
    bank: state.bank, pitch: state.pitch, speed: state.speed,
    vario: state.vario, condition: state.condition, buffet: state.buffet,
    wing: state.wing, flapPhase: state.flapPhase, time: state.time,
  };
}

function worldState(state) {
  return {
    rings: state.rings,
    nextRing: nextRing(state),
    windVec: windVector(state.leg),
    flight: { time: state.time },
  };
}

function drawRival(ctx, w, h, cam, rival, t) {
  if (!rival || rival.terminal) return;
  const p = project(cam, rival.x, rival.alt, rival.z);
  if (!p || p.depth > 2400) return;
  const scale = clamp(175 / p.depth, 0.13, 0.34);
  drawAircraft(ctx, w, h, poseOf(rival), rival.craft, t,
    { x: p.x, y: p.y, scale });
}

// One frame of the archipelago. Menu screens fly a slow scenic pose so
// the title and debrief sit over the living world, never a black void.
export function renderScene(ctx, w, h, options) {
  const { leg, state, rival, time, scenic } = options;
  const pose = scenic || poseOf(state);
  const cam = makeCamera(w, h, pose);
  const view = state ? worldState(state) : {
    rings: [], nextRing: null, windVec: windVector(leg), flight: { time },
  };
  drawWorld(ctx, cam, leg, view, time);
  if (state && rival) drawRival(ctx, w, h, cam, rival, time);
  if (!options.hideAircraft) drawAircraft(ctx, w, h, pose, options.craft, time);
  return cam;
}

// Active-leg minimap: route spline, gates, thermals, strip, both craft.
export function drawMiniMap(canvas, state, rival) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const leg = state.leg;
  ctx.clearRect(0, 0, w, h);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#155e63'); grad.addColorStop(1, '#0d3f49');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

  const xs = leg.points.map(p => p[0]).concat([leg.landing.x, state.x]);
  const zs = leg.points.map(p => p[1]).concat([leg.landing.z, state.z]);
  const minX = Math.min(...xs) - 260, maxX = Math.max(...xs) + 260;
  const minZ = Math.min(...zs) - 200, maxZ = Math.max(...zs) + 200;
  const px = x => 14 + (x - minX) / (maxX - minX) * (w - 28);
  const pz = z => 12 + (z - minZ) / (maxZ - minZ) * (h - 24);

  // Charted islands as quiet land blobs under the route.
  for (const isl of ISLANDS) {
    const x = px(isl.x), y = pz(isl.z);
    if (x < -30 || x > w + 30 || y < -30 || y > h + 30) continue;
    ctx.fillStyle = 'rgba(214,196,150,0.5)';
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(5, isl.r * (w / (maxX - minX)) * 0.7),
      Math.max(3, isl.r * (h / (maxZ - minZ)) * 0.5), 0.4, 0, 7);
    ctx.fill();
  }

  // Thermals: dotted lift columns.
  for (const th of leg.thermals) {
    ctx.strokeStyle = 'rgba(255,215,110,0.75)';
    ctx.setLineDash([3, 4]); ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px(th.x), pz(th.z), Math.max(7, th.r * (w / (maxX - minX))), 0, 7);
    ctx.stroke(); ctx.setLineDash([]);
  }

  // Route spline and gates.
  ctx.strokeStyle = 'rgba(127,224,195,0.85)';
  ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
  ctx.beginPath();
  leg.points.forEach(([x, z], i) => {
    if (i === 0) ctx.moveTo(px(x), pz(z)); else ctx.lineTo(px(x), pz(z));
  });
  ctx.lineTo(px(leg.landing.x), pz(leg.landing.z));
  ctx.stroke(); ctx.setLineDash([]);

  const next = nextRing(state);
  for (const ring of state.rings) {
    if (!ring.mandatory) continue;
    const x = px(ring.x), y = pz(ring.z);
    ctx.beginPath(); ctx.arc(x, y, ring === next ? 6 : 4, 0, 7);
    ctx.fillStyle = ring.passed ? '#7fe0c3' : (ring === next ? '#ffd76e' : '#e8e2cc');
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,24,28,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
  }

  // Landing strip.
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(px(leg.landing.x) - 9, pz(leg.landing.z) - 2.5, 18, 5);

  const marker = (craftState, color, size) => {
    const x = px(craftState.x), y = pz(craftState.z);
    const a = craftState.heading * Math.PI / 180;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(0, -size); ctx.lineTo(size * 0.72, size);
    ctx.lineTo(0, size * 0.45); ctx.lineTo(-size * 0.72, size);
    ctx.closePath(); ctx.fill(); ctx.restore();
  };
  if (rival && !rival.terminal) marker(rival, '#e87337', 6);
  marker(state, '#ffd76e', 8);
}
