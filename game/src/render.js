// 2.5D painterly renderer: faceted tiered islands, teal sea with turquoise
// shallows, an S-shaped sea channel guiding the eye, one target ring in the
// midground, and a large wooden pedal ornithopter low-center in chase view.
// Read order every frame: aircraft -> target ring -> archipelago.
import { ISLANDS } from './data.js';

export function makeCamera(w, h, f) {
  const hr = f.heading * Math.PI / 180;
  return {
    w, h, cx: w / 2, horizon: h * (0.36 - f.pitch * 0.10),
    focal: h * 1.05, alt: f.alt + 16,
    fx: Math.sin(hr), fz: -Math.cos(hr),   // forward
    rx: Math.cos(hr), rz: Math.sin(hr),    // right
    px: f.x, pz: f.z,
  };
}
export function project(cam, x, y, z) {
  const dx = x - cam.px, dz = z - cam.pz;
  const depth = dx * cam.fx + dz * cam.fz;
  const right = dx * cam.rx + dz * cam.rz;
  if (depth < 18) return null;
  const s = cam.focal / depth;
  return { x: cam.cx + right * s, y: cam.horizon + (cam.alt - y) * s, s, depth };
}
function poly(ctx, pts, fill) {
  if (pts.length < 3) return;
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function hash(s) { let n = 0; for (const c of s) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; }
function seeded(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

const SKY = { 1:['#ffe3ae','#f7b267','#7fb5b0'], 2:['#dff3f2','#a8d8d2','#5ea8a4'], 3:['#c9c4d6','#8d94ad','#4a6b74'] };

export function drawWorld(ctx, cam, leg, state, t) {
  const { w, h } = cam;
  const sky = SKY[leg.id];
  const g = ctx.createLinearGradient(0, 0, 0, cam.horizon * 1.5);
  g.addColorStop(0, sky[0]); g.addColorStop(0.65, sky[1]); g.addColorStop(1, sky[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // low sun, upper left — one readable key light
  const sunX = w * 0.20, sunY = cam.horizon * 0.42;
  const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.34);
  sg.addColorStop(0, 'rgba(255,246,214,0.95)'); sg.addColorStop(0.18, 'rgba(255,205,120,0.55)');
  sg.addColorStop(1, 'rgba(255,205,120,0)');
  ctx.fillStyle = sg; ctx.fillRect(0, 0, w, cam.horizon * 1.4);
  ctx.fillStyle = '#fff6d6'; ctx.beginPath(); ctx.arc(sunX, sunY, h * 0.032, 0, 7); ctx.fill();
  drawClouds(ctx, cam, t);
  drawFarRanges(ctx, cam, leg);
  // sea
  const sea = ctx.createLinearGradient(0, cam.horizon, 0, h);
  sea.addColorStop(0, leg.id === 3 ? '#2c5f6b' : '#2e8b8b');
  sea.addColorStop(0.35, '#146b6b'); sea.addColorStop(1, '#0b3d4a');
  ctx.fillStyle = sea; ctx.fillRect(0, cam.horizon, w, h - cam.horizon);
  drawChannel(ctx, cam, leg);
  drawSeaStreaks(ctx, cam, leg, t);
  // islands far -> near
  const sorted = [...ISLANDS].map(isl => ({
    isl, d: Math.hypot(isl.x - cam.px, isl.z - cam.pz),
  })).sort((a, b) => b.d - a.d);
  const hazeCol = hexRgb(sky[1]);
  for (const { isl, d } of sorted) if (d < 5200) drawIsland(ctx, cam, isl, d, t, hazeCol);
  drawThermals(ctx, cam, leg, state, t);
  drawLandingStrip(ctx, cam, leg, t);
  drawRings(ctx, cam, state, t);
  if (leg.id === 3) drawRain(ctx, cam, t);
}

// Distant layered ranges on the horizon: far = pale sky-coloured silhouette,
// mid = one shade step darker. Overlap + value steps give diorama depth
// before any island detail (research: silhouettes/planes before texture).
function drawFarRanges(ctx, cam, leg) {
  const layers = [
    { base: cam.horizon + 2, amp: cam.h * 0.115, col: leg.id === 3 ? 'rgba(120,140,160,0.55)' : 'rgba(146,178,172,0.62)', seed: 5, cap: 'rgba(255,240,214,0.5)' },
    { base: cam.horizon + 4, amp: cam.h * 0.075, col: leg.id === 3 ? 'rgba(84,110,124,0.72)' : 'rgba(94,140,134,0.78)', seed: 11, cap: 'rgba(255,236,200,0.35)' },
  ];
  for (const L of layers) {
    ctx.fillStyle = L.col; ctx.beginPath(); ctx.moveTo(-10, L.base);
    const peaks = [];
    for (let i = 0; i <= 28; i += 1) {
      const x = i / 28 * cam.w;
      const n = ridged(i * 0.42 + L.seed, L.seed * 0.7, L.seed);
      const y = L.base - L.amp * (0.25 + 0.95 * n * n);
      peaks.push([x, y]); ctx.lineTo(x, y);
    }
    ctx.lineTo(cam.w + 10, L.base); ctx.closePath(); ctx.fill();
    // ragged warm caps on the highest crests only
    ctx.fillStyle = L.cap;
    for (let i = 1; i < peaks.length - 1; i += 1) {
      const [x, y] = peaks[i];
      if (y < peaks[i - 1][1] && y < peaks[i + 1][1] && y < L.base - L.amp * 0.72) {
        ctx.beginPath(); ctx.moveTo(x - 16, y + 13); ctx.lineTo(x, y);
        ctx.lineTo(x + 15, y + 12); ctx.lineTo(x + 5, y + 8); ctx.lineTo(x - 4, y + 11);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}
function drawClouds(ctx, cam, t) {
  ctx.save();
  for (let i = 0; i < 6; i += 1) {
    const x = ((seeded(i + 3) * 1.3 + t * 0.002 * (i % 3 + 1)) % 1.3 - 0.15) * cam.w;
    const y = cam.horizon * (0.16 + seeded(i + 9) * 0.55);
    const s = cam.h * (0.020 + seeded(i + 20) * 0.026);
    ctx.fillStyle = 'rgba(255,250,238,0.38)';
    for (const [ox, oy, r] of [[0,0,1],[0.8,0.12,0.72],[-0.8,0.14,0.66],[0.25,-0.3,0.6]]) {
      ctx.beginPath(); ctx.ellipse(x + ox * s, y + oy * s, s * r, s * r * 0.42, 0, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

// The S-shaped sea channel: a pale turquoise ribbon along the route spline.
function drawChannel(ctx, cam, leg) {
  const pts = [];
  for (let i = 0; i < leg.points.length - 1; i += 1) {
    const [ax, az] = leg.points[i], [bx, bz] = leg.points[i + 1];
    for (let k = 0; k < 8; k += 1) pts.push([ax + (bx - ax) * k / 8, az + (bz - az) * k / 8]);
  }
  pts.push(leg.points[leg.points.length - 1]);
  for (const [width, color] of [[300, 'rgba(94,209,196,0.30)'], [170, 'rgba(140,228,211,0.34)']]) {
    ctx.beginPath(); let started = false;
    for (const [x, z] of pts) {
      const p = project(cam, x, 0, z);
      if (!p || p.depth < 130) { started = false; continue; }
      ctx.lineWidth = Math.min(90, Math.max(2, width * p.s)); ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
}

function drawSeaStreaks(ctx, cam, leg, t) {
  ctx.strokeStyle = 'rgba(220,245,238,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i < 46; i += 1) {
    const x = cam.px + (seeded(i * 7 + 1) - 0.5) * 2600;
    const z = cam.pz - seeded(i * 13 + 2) * 2600 + 200;
    const p = project(cam, x, 0, z);
    if (!p || p.y > cam.h) continue;
    const len = 26 * p.s + 4;
    ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y - len * 0.06); ctx.stroke();
  }
}

// ---- Islands as shaded heightfield mountains -------------------------------
// Each island is a cached triangle mesh over an irregular coastline. Height
// comes from gaussian summits along a spine + ridged value-noise (gullies and
// spurs), shaped per kind. Faces are lit by their true normal against one
// sun (upper left), coloured by elevation/slope/strata, and hazed by distance
// so far ranges sit paler behind near ones. No single pyramid cones.
function vhash(ix, iy, seed) {
  let n = (ix * 374761393 + iy * 668265263 + seed * 974634211) >>> 0;
  n = (n ^ (n >> 13)) >>> 0; n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = vhash(ix, iy, seed), b = vhash(ix + 1, iy, seed);
  const c = vhash(ix, iy + 1, seed), d = vhash(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function ridged(x, y, seed) { // 0 in gullies, 1 on sharp crests
  let sum = 0, amp = 0.62, fr = 1;
  for (let o = 0; o < 4; o += 1) {
    const n = 1 - Math.abs(2 * vnoise(x * fr, y * fr, seed + o * 17) - 1);
    sum += amp * n * n; amp *= 0.52; fr *= 2.15;
  }
  return Math.min(1, sum);
}
const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixC = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const cssC = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const RAMPS = {};
for (const [k, stops] of Object.entries({
  volcano: ['#f0d9a0', '#86a84e', '#3f7038', '#96684a', '#c09a72', '#e2cdaa'],
  spire:   ['#f0d9a0', '#92b45e', '#477a3e', '#a87f56', '#cdb088', '#ecd9b2'],
  atoll:   ['#f2e2ae', '#7fae62', '#3f7d52', '#c2a468', '#dcc288', '#f2e2ae'],
  basalt:  ['#e8d6a8', '#7d9a54', '#3d6038', '#6b5a4c', '#9a8874', '#c4b294'],
  reef:    ['#f2e2ae', '#7fae62', '#3f7d52', '#c2a468', '#dcc288', '#f2e2ae'],
  green:   ['#ecd49e', '#8ab45e', '#3d7038', '#6d8a44', '#a8b96a', '#cdd89a'],
  twin:    ['#f0d9a0', '#86a84e', '#3f7038', '#a07a52', '#cdaa80', '#e8d4ac'],
})) RAMPS[k] = stops.map(hexRgb);
const SHADOW_TINT = hexRgb('#4a5570'); // cool ambient in unlit faces
const SUN = (() => { const v = [-0.58, 0.78, -0.30]; const l = Math.hypot(...v); return v.map(x => x / l); })();

const volcanoAz = seed => Math.PI / 2 + ((seed % 70) / 100 - 0.35); // breach/lava on camera-facing flank
function coastR(ang, seed) {
  return 0.94 + 0.09 * Math.sin(ang * 3 + seed) + 0.055 * Math.sin(ang * 6 + seed * 1.7)
       + 0.03 * Math.sin(ang * 11 + seed * 0.6);
}
function islandHeight(isl, seed, u, v) {
  const d = Math.hypot(u, v), ang = Math.atan2(v, u);
  const t = d / coastR(ang, seed); // 1 at the waterline
  if (t >= 1.04) return -6;
  const spine = (seed % 628) / 100;
  const along = u * Math.cos(spine) + v * Math.sin(spine);
  let across = -u * Math.sin(spine) + v * Math.cos(spine);
  across *= across > 0 ? 1.45 : 0.78; // asymmetric: steep leeward, rolling windward
  const rg = ridged(u * 2.6 + seed * 0.13, v * 2.6 - seed * 0.07, seed);
  const rg2 = ridged(u * 5.5 - seed * 0.05, v * 5.5 + seed * 0.11, seed + 91);
  let h;
  if (isl.kind === 'atoll' || isl.kind === 'reef') {
    const rim = Math.exp(-((t - 0.82) ** 2) / 0.012);
    h = isl.h * (0.16 + 0.84 * rim) * (0.55 + 0.6 * rg);
    h *= Math.max(0, 1 - Math.max(0, t - 0.97) * 14);
  } else if (isl.kind === 'volcano') {
    // Asymmetric stratovolcano, NOT a smooth cone: summit offset from centre,
    // elliptical base, concave profile (gentle apron, steep upper cone),
    // radial gully/ridge carving, a parasitic shoulder cone, one breached
    // crater-rim sector, and an irregular rim ring around a real bowl.
    const sa = (seed % 360) * Math.PI / 180;
    const su = Math.cos(sa) * 0.06, sv = Math.sin(sa) * 0.05; // offset summit
    const du = (u - su) * 1.12, dv = (v - sv) * 0.88;         // elliptical base
    const dd = Math.hypot(du, dv), aa = Math.atan2(dv, du);
    const tt = dd / coastR(aa, seed);
    if (tt >= 1.04) return -6;
    // concave stratovolcano profile + broad apron
    let h = isl.h * (0.80 * Math.pow(Math.max(0, 1 - tt), 1.85)
                   + 0.42 * Math.pow(Math.max(0, 1 - tt), 0.50));
    h *= 1 + 0.30 * Math.sin(aa * 3 + seed) * tt + 0.16 * Math.sin(aa * 5 - seed * 1.3) * tt; // lobed flanks
    // radial ridges/gullies: angular ridged noise, strongest mid-flank
    const flank = Math.sin(Math.min(1, tt) * Math.PI);
    const gully = ridged(Math.cos(aa) * 2.1 + seed * 0.21, Math.sin(aa) * 2.1 - tt * 2.6, seed + 41);
    h *= 0.72 + 0.55 * Math.pow(gully, 1.6) * (0.35 + 0.65 * flank);
    h += isl.h * 0.07 * flank * (rg2 - 0.45);
    // parasitic shoulder cone on one flank
    const pa = sa + 2.1, pu = Math.cos(pa) * 0.52, pv = Math.sin(pa) * 0.52;
    h = Math.max(h, isl.h * 0.52 * Math.exp(-(((u - pu) ** 2) + ((v - pv) ** 2)) / 0.06)
                   * (0.7 + 0.5 * gully));
    // irregular crater rim ring + bowl; one sector breached lower (lava exit)
    const rimR = 0.15 + 0.012 * Math.sin(aa * 5 + seed) + 0.006 * Math.sin(aa * 9 - seed);
    const breach = Math.max(0, Math.cos(aa - volcanoAz(seed))) ** 6; // 1 at breach azimuth
    h += isl.h * 0.055 * (1 - 0.75 * breach) * Math.exp(-(((dd - rimR) ** 2)) / 0.0016);
    h -= isl.h * 0.13 * Math.exp(-(dd * dd) / 0.006);           // crater bowl
    h -= isl.h * 0.10 * breach * Math.exp(-(((dd - rimR * 1.6) ** 2)) / 0.01); // breach channel
    if (t > 0.93) h *= Math.max(0, 1 - (t - 0.93) / 0.11);
    return Math.max(-6, h);
  } else {
    let prof;
    if (isl.kind === 'spire') prof = Math.pow(Math.max(0, 1 - t * t), 1.7);
    else if (isl.kind === 'basalt') prof = Math.pow(Math.max(0, 1 - t * t), 0.75);
    else prof = Math.pow(Math.max(0, 1 - t * t), 1.05);
    // summits along the spine: varied height/width, saddles between them
    let peaks = 0;
    const nPk = isl.kind === 'twin' ? 2 : 4;
    for (let i = 0; i < nPk; i += 1) {
      const c = nPk === 1 ? 0 : (i / (nPk - 1) - 0.5) * 0.92;
      const amp = isl.kind === 'twin' ? (i ? 0.82 : 1) : 0.55 + seeded(seed + i * 13) * 0.6;
      const wid = 0.20 + seeded(seed + i * 29) * 0.16;
      peaks = Math.max(peaks, amp * Math.exp(-(((along - c) ** 2) + across * across * 1.7) / (2 * wid * wid)));
    }
    const rough = isl.kind === 'green' ? 0.30 : isl.kind === 'spire' ? 0.66 : 0.52;
    h = isl.h * prof * (0.34 + 0.78 * peaks) * (1 - rough + rough * (0.35 + 0.95 * rg));
    h += isl.h * 0.10 * prof * (rg2 - 0.45); // spur/gully detail
    h *= 0.82 + 0.42 * Math.pow(rg, 2.2); // sharp crests, carved gullies between
    if (isl.kind === 'basalt') { // terraced strata benches
      const step = isl.h / 7, q = h / step, fl = Math.floor(q);
      h = (fl + Math.min(1, Math.max(0, (q - fl - 0.62) / 0.38))) * step;
    }
  }
  // beach falloff into the shallows
  if (t > 0.93) h *= Math.max(0, 1 - (t - 0.93) / 0.11);
  return Math.max(-6, h);
}
const meshCache = new Map();
function islandMesh(isl) {
  if (meshCache.has(isl.id)) return meshCache.get(isl.id);
  const seed = hash(isl.id), N = isl.kind === 'volcano' ? 44 : 32, ext = 1.16;
  const verts = [], tris = [];
  for (let j = 0; j <= N; j += 1) for (let i = 0; i <= N; i += 1) {
    let u = (i / N * 2 - 1) * ext, v = (j / N * 2 - 1) * ext;
    if (i > 0 && i < N && j > 0 && j < N) { // jitter: no regular grid mosaic
      u += (vhash(i, j, seed + 51) - 0.5) * 0.045;
      v += (vhash(j, i, seed + 77) - 0.5) * 0.045;
    }
    const hMul = isl.kind==='atoll'||isl.kind==='reef' ? 1.15 : isl.kind==='volcano' ? 1.34 : isl.kind==='spire' ? 1.62 : 1.45;
    const rMul = isl.kind === 'volcano' ? 1.30 : 1;
    verts.push([isl.x + u * isl.r * rMul, islandHeight(isl, seed, u, v) * hMul, isl.z + v * isl.r * rMul, u, v]);
  }
  const at = (i, j) => verts[j * (N + 1) + i];
  for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) {
    for (const tri of [[at(i, j), at(i + 1, j), at(i, j + 1)], [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]]) {
      if (tri.every(p => p[1] <= -5.5)) continue;
      const [a, b, c] = tri;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const cy = (a[1] + b[1] + c[1]) / 3;
      const cu = (a[3] + b[3] + c[3]) / 3, cv = (a[4] + b[4] + c[4]) / 3;
      const hMul = isl.kind==='atoll'||isl.kind==='reef' ? 1.15 : isl.kind==='volcano' ? 1.34 : isl.kind==='spire' ? 1.62 : 1.45;
      tris.push({ tri, n: [nx, ny, nz], elev: cy / (isl.h * hMul), slope: 1 - ny,
        cx: (a[0] + b[0] + c[0]) / 3, cz: (a[2] + b[2] + c[2]) / 3,
        cu, cv, cd: Math.hypot(cu, cv), cang: Math.atan2(cv, cu),
        patch: vnoise(a[3] * 2.2 + seed, a[4] * 2.2, seed + 7) });
    }
  }
  let top = verts[0]; for (const p of verts) if (p[1] > top[1]) top = p;
  // clustered trees on gentle vegetated ground
  const trees = [];
  for (const p of verts) {
    const ef = p[1] / (isl.h * 1.38);
    if (ef > 0.07 && ef < 0.52 && vnoise(p[3] * 3.1 + seed, p[4] * 3.1, seed + 31) > 0.58
        && seeded(seed + p[3] * 91 + p[4] * 57) > 0.30) trees.push(p);
  }
  const mesh = { tris, top, trees, seed };
  meshCache.set(isl.id, mesh);
  return mesh;
}
function faceColor(isl, f, hazeCol, hazeF) {
  if (f.baseCol) return cssC(mixC(f.baseCol, hazeCol, hazeF * (f.hazeMul ?? 1)));
  const ramp = RAMPS[isl.kind];
  if (isl.kind === 'volcano') {
    // Stratovolcano colour: green vegetated apron, brown/red strata mid-flank,
    // dark basalt + grey-lavender ash cap up top, black lava-flow channel with
    // glowing cracks running down the breached sector.
    const e0 = Math.min(0.999, Math.max(0, f.elev));
    const seed = hash(isl.id), sa = (seed % 360) * Math.PI / 180;
    let col;
    if (e0 < 0.30) { // vegetated lower slopes, stepped forest patches
      col = mixC(ramp[1], ramp[2], Math.min(1, e0 / 0.30) * 0.7 + Math.round(f.patch * 3) / 3 * 0.3);
      if (f.slope > 0.45) col = mixC(col, hexRgb('#6b4c36'), 0.6); // bare gully walls
    } else if (e0 < 0.62) { // strata bands: rust / ochre / dark basalt
      const band = Math.sin(e0 * 46 + f.patch * 3.0);
      col = band > 0.35 ? hexRgb('#7c4630') : band > -0.35 ? hexRgb('#5f4034') : hexRgb('#42332f');
      const rib = Math.sin(f.cang * 18 + seed); if (rib > 0.55) col = mixC(col, hexRgb('#332825'), 0.45); // gully shadow ribs
      if (f.slope < 0.25) col = mixC(col, ramp[2], 0.28); // green ledges
    } else { // ash cap: grey-lavender, darker in gullies
      col = mixC(hexRgb('#77665e'), hexRgb('#463b37'), Math.min(1, (e0 - 0.62) * 2.4));
      if (f.slope > 0.4) col = mixC(col, hexRgb('#463c3a'), 0.5);
    }
    // lava flow: channel from breach azimuth, winding by patch noise
    const flowAz = volcanoAz(seed) + Math.sin(f.cd * 7 + seed) * 0.16;
    let da = Math.abs(((f.cang - flowAz + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (da < 0.13 && f.cd > 0.10 && f.cd < 0.78 && e0 > 0.10) {
      const core = 1 - da / 0.13;
      col = mixC(col, hexRgb('#2e2624'), 0.35 + 0.6 * core); // cooled black flow
      if (core > 0.45 && f.patch > 0.52 && e0 > 0.30) // glowing cracks, upper flow
        col = mixC(col, hexRgb(f.patch > 0.72 ? '#ffb03a' : '#e85d1e'), (core - 0.4) * 1.5);
    }
    if (f.cd < 0.13 && e0 > 0.55) col = mixC(col, hexRgb('#3a2c28'), 0.65); // crater interior
    const diff = f.n[0] * SUN[0] + f.n[1] * SUN[1] + f.n[2] * SUN[2];
    const cls = diff > 0.62 ? 0 : diff > 0.30 ? 1 : 2;
    const lit = [1.20, 0.94, 0.56][cls];
    col = [col[0] * lit, col[1] * lit, col[2] * lit];
    if (cls === 0) col = mixC(col, hexRgb('#f4c37d'), 0.14);
    if (cls === 2) col = mixC(col, SHADOW_TINT, 0.40);
    col = [col[0] * 0.80, col[1] * 0.80, col[2] * 0.82];
    f.baseCol = col; f.hazeMul = 0.45;
    return cssC(mixC(col, hazeCol, hazeF * 0.45));
  }
  const eRaw = Math.min(0.999, Math.max(0, f.elev));
  const e = Math.round(eRaw * 7) / 7; // painterly elevation bands, not gradient
  // elevation ramp, but steep faces read as bare rock/scree whatever height
  let col;
  if (f.slope > 0.42 && e > 0.10) {
    col = mixC(ramp[3], ramp[4], Math.min(1, (f.slope - 0.42) * 1.8 + e * 0.35));
    const band = Math.sin(f.elev * isl.h * 0.16 + f.patch * 2.2); // strata bands
    col = mixC(col, band > 0 ? ramp[5] : ramp[2], 0.24);
  } else {
    const seg = e * (ramp.length - 1), i0 = Math.min(ramp.length - 2, Math.floor(seg));
    col = mixC(ramp[i0], ramp[i0 + 1], seg - i0);
    if (e > 0.06 && e < 0.62) col = mixC(col, ramp[2], 0.30 + Math.round(f.patch * 3) / 3 * 0.42); // forest patches, stepped
    if (isl.kind === 'volcano' && e > 0.70) col = mixC(col, hexRgb('#6e5a52'), (e - 0.70) * 1.8); // ash cap
  }
  const diff = f.n[0] * SUN[0] + f.n[1] * SUN[1] + f.n[2] * SUN[2];
  // three light classes only (research: value grouping beats per-face Lambert)
  const cls = diff > 0.62 ? 0 : diff > 0.30 ? 1 : 2; // sun / half / self-shadow
  const lit = [1.22, 0.94, 0.58][cls];
  col = [col[0] * lit, col[1] * lit, col[2] * lit];
  if (cls === 0) col = mixC(col, hexRgb('#f4c37d'), 0.16);       // warm sun wash
  if (cls === 2) col = mixC(col, SHADOW_TINT, 0.42);              // cool sky shadow
  if (cls === 1) col = mixC(col, hexRgb('#e8b878'), 0.07);
  f.baseCol = col;
  return cssC(mixC(col, hazeCol, hazeF));
}
function drawIsland(ctx, cam, isl, dist, t, hazeCol) {
  const mesh = islandMesh(isl), seed = mesh.seed;
  const hazeF = Math.min(0.72, Math.max(0, (dist - 1500) / 4200));
  // shallows: irregular turquoise shelves + animated surf foam at the waterline
  for (const [mul, col] of [[1.46, 'rgba(84,205,196,0.26)'], [1.26, 'rgba(120,226,210,0.34)'],
                            [1.11, 'rgba(168,238,220,0.42)'], [1.015, '#ecd49e']]) {
    const pts = [];
    for (let i = 0; i < 40; i += 1) {
      const a = i / 40 * Math.PI * 2, rr = isl.r * coastR(a, seed) * mul;
      const q = project(cam, isl.x + Math.cos(a) * rr, 0, isl.z + Math.sin(a) * rr);
      if (q) pts.push(q);
    }
    poly(ctx, pts, col);
  }
  ctx.save();
  ctx.strokeStyle = 'rgba(255,252,240,0.75)'; ctx.lineWidth = 2;
  ctx.setLineDash([9, 7]); ctx.lineDashOffset = -t * 14;
  ctx.beginPath(); let started = false;
  for (let i = 0; i <= 48; i += 1) {
    const a = i / 48 * Math.PI * 2, rr = isl.r * coastR(a, seed) * 1.045;
    const q = project(cam, isl.x + Math.cos(a) * rr, 1, isl.z + Math.sin(a) * rr);
    if (!q) { started = false; continue; }
    if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y);
  }
  ctx.stroke(); ctx.restore();
  // mountain mesh, painter-sorted far -> near
  const drawn = [];
  for (const f of mesh.tris) {
    const depth = (f.cx - cam.px) * cam.fx + (f.cz - cam.pz) * cam.fz;
    if (depth < 20) continue;
    drawn.push([depth, f]);
  }
  drawn.sort((a, b) => b[0] - a[0]);
  for (const [, f] of drawn) {
    const pts = f.tri.map(p => project(cam, p[0], Math.max(0, p[1]), p[2]));
    if (pts.some(q => !q)) continue;
    const fc = faceColor(isl, f, hazeCol, hazeF);
    poly(ctx, pts, fc);
    ctx.strokeStyle = fc; ctx.lineWidth = 1; ctx.stroke();
  }
  // clustered trees, near islands only, lit/shadow split cones
  if (dist < 2600) {
    const treeCol = RAMPS[isl.kind][2];
    for (const p of mesh.trees) {
      const q = project(cam, p[0], p[1], p[2]);
      if (!q || q.depth < 120) continue;
      const ts = Math.min(44, Math.max(4, 62 * q.s));
      const litC = cssC(mixC(treeCol, hazeCol, hazeF));
      const shC = cssC(mixC(mixC(treeCol, SHADOW_TINT, 0.45), hazeCol, hazeF));
      poly(ctx, [{ x: q.x, y: q.y - ts }, { x: q.x - ts * 0.42, y: q.y }, { x: q.x, y: q.y }], litC);
      poly(ctx, [{ x: q.x, y: q.y - ts }, { x: q.x, y: q.y }, { x: q.x + ts * 0.42, y: q.y }], shC);
    }
  }
  if (isl.kind === 'volcano') {
    // Crater: irregular rim ring following real terrain, glowing lava pool,
    // a lava streak down the breached flank, and a wind-drifting smoke plume.
    const sa = (seed % 360) * Math.PI / 180;
    const su = Math.cos(sa) * 0.06, sv = Math.sin(sa) * 0.05;
    const surf = (u, v) => project(cam, isl.x + u * isl.r * 1.30,
      Math.max(0, islandHeight(isl, seed, u, v)) * 1.34, isl.z + v * isl.r * 1.30);
    const qc = surf(su, sv);
    if (qc && qc.depth < 5200) {
      const haze = Math.min(0.72, Math.max(0, (dist - 1500) / 4200));
      // lava streak: terrain-hugging polyline from breach down the flank
      const flowAz = volcanoAz(seed);
      ctx.save(); ctx.lineCap = 'round';
      for (const [wdt, col] of [[7, 'rgba(46,32,28,0.85)'], [3.2, 'rgba(232,93,30,0.9)'],
                                [1.4, 'rgba(255,190,70,0.95)']]) {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.7, wdt * qc.s * 2.2);
        ctx.beginPath(); let started = false;
        for (let k = 0; k <= 14; k += 1) {
          const dd = 0.12 + (k / 14) * 0.58;
          const az = flowAz + Math.sin(dd * 7 + seed) * 0.16;
          const p = surf(su + Math.cos(az) * dd / 1.12, sv + Math.sin(az) * dd / 0.88);
          if (!p) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y - 1); started = true; } else ctx.lineTo(p.x, p.y - 1);
        }
        ctx.stroke();
      }
      ctx.restore();
      // irregular crater rim (dark basalt, sunlit on the left arc)
      for (const [off, col, lw] of [[0, 'rgba(58,44,40,0.9)', 3.2], [1, 'rgba(214,178,140,0.75)', 1.6]]) {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.8, lw * qc.s * 2.2);
        ctx.beginPath(); let started = false;
        const a0 = off ? Math.PI * 0.55 : 0, a1 = off ? Math.PI * 1.45 : Math.PI * 2;
        for (let k = 0; k <= 36; k += 1) {
          const aa = a0 + (k / 36) * (a1 - a0);
          const rimR = 0.15 + 0.012 * Math.sin(aa * 5 + seed) + 0.006 * Math.sin(aa * 9 - seed);
          const p = surf(su + Math.cos(aa) * rimR / 1.12, sv + Math.sin(aa) * rimR / 0.88);
          if (!p) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
        }
        if (!off) ctx.closePath();
        ctx.stroke();
      }
      // lava pool with pulsing glow
      const pulse = 0.82 + Math.sin(t * 2.1 + seed) * 0.18;
      const poolR = Math.max(2.5, 54 * qc.s); qc.y -= poolR * 0.42;
      const glow = ctx.createRadialGradient(qc.x, qc.y, 0, qc.x, qc.y, poolR * 2.6);
      glow.addColorStop(0, `rgba(255,150,50,${0.55 * pulse * (1 - haze)})`);
      glow.addColorStop(1, 'rgba(255,110,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.ellipse(qc.x, qc.y, poolR * 2.6, poolR * 1.1, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#3a2c28';
      ctx.beginPath(); ctx.ellipse(qc.x, qc.y, poolR, poolR * 0.34, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e85d1e';
      ctx.beginPath(); ctx.ellipse(qc.x, qc.y, poolR * 0.72, poolR * 0.24, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffc94d';
      ctx.beginPath(); ctx.ellipse(qc.x - poolR * 0.12, qc.y, poolR * 0.38 * pulse, poolR * 0.13, 0, 0, 7); ctx.fill();
      // smoke plume: layered puffs rising and drifting downwind (+x on screen)
      for (let k = 13; k >= 0; k -= 1) {
        const ph = (t * 0.07 + k / 14) % 1;               // rise cycle
        const px = qc.x + ph * ph * 150 * qc.s * 2.2 + Math.sin(t * 0.5 + k * 1.7) * 5 * qc.s;
        const py = qc.y - (14 + ph * 210) * qc.s * 2.2;
        const pr = (13 + ph * 52) * qc.s * 2.2;
        const al = 0.40 * (1 - ph * 0.75) * (1 - haze * 0.55);
        ctx.fillStyle = `rgba(226,220,214,${al})`;
        ctx.beginPath(); ctx.ellipse(px, py, pr, pr * 0.62, 0, 0, 7); ctx.fill();
        ctx.fillStyle = `rgba(110,100,98,${al * 0.8})`; // ash-grey underside
        ctx.beginPath(); ctx.ellipse(px, py + pr * 0.30, pr * 0.82, pr * 0.36, 0, 0, 7); ctx.fill();
      }
    }
  }
  if (isl.id === 'gullspire' || isl.id === 'lanternreef') drawLighthouse(ctx, cam, isl, t);
}

function drawLighthouse(ctx, cam, isl, t) {
  const base = project(cam, isl.x + isl.r * 0.55, isl.h * 0.42, isl.z + isl.r * 0.3);
  const top = project(cam, isl.x + isl.r * 0.55, isl.h * 0.42 + 46, isl.z + isl.r * 0.3);
  if (!base || !top) return;
  const wdt = Math.max(3, 13 * base.s);
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath(); ctx.moveTo(base.x - wdt, base.y); ctx.lineTo(base.x + wdt, base.y);
  ctx.lineTo(top.x + wdt * 0.6, top.y); ctx.lineTo(top.x - wdt * 0.6, top.y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c94f38'; ctx.fillRect(base.x - wdt * 0.85, (base.y + top.y) / 2, wdt * 1.7, wdt * 0.9);
  const glow = 0.6 + Math.sin(t * 2.2) * 0.4;
  ctx.fillStyle = `rgba(255,214,110,${glow})`;
  ctx.beginPath(); ctx.arc(top.x, top.y - wdt * 0.5, wdt * 0.85, 0, 7); ctx.fill();
}

// Thermals: a rising ribbon spiral + circling birds + cumulus cap. Shape is
// deliberately unlike a ring. Leg 3 cues are fainter (birds/cloud only).
function drawThermals(ctx, cam, leg, state, t) {
  for (const th of leg.thermals) {
    const w = state.windVec;
    const drift = th.drift ? Math.sin(state.flight.time * 0.05) * 60 : 0;
    const cx = th.x + w.x * drift * 0.12, cz = th.z + w.z * drift * 0.12;
    const base = project(cam, cx, 0, cz), top = project(cam, cx, 560, cz);
    if (!base || !top || base.depth > 3400) continue;
    const faint = leg.id === 3 ? 0.35 : 1;
    // cumulus cap
    const cs = Math.min(86, th.r * top.s * 0.72);
    ctx.fillStyle = `rgba(214,196,178,${0.55 * faint + 0.1})`; // shaded underside
    for (const [ox, oy, r] of [[0,0.16,0.92],[0.7,0.28,0.6],[-0.7,0.3,0.55]]) {
      ctx.beginPath(); ctx.ellipse(top.x + ox * cs, top.y + oy * cs * 0.5, cs * r, cs * r * 0.34, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = `rgba(255,252,244,${0.8 * faint + 0.12})`;
    for (const [ox, oy, r] of [[0,0,1],[0.75,0.15,0.7],[-0.75,0.18,0.62],[0.2,-0.35,0.58]]) {
      ctx.beginPath(); ctx.ellipse(top.x + ox * cs, top.y + oy * cs * 0.5, cs * r, cs * r * 0.40, 0, 0, 7); ctx.fill();
    }
    // ribbon spiral
    ctx.save(); ctx.globalAlpha = 0.75 * faint;
    for (let k = 0; k < 26; k += 1) {
      const fr = k / 26, ang = fr * 9 + t * 1.6;
      const alt = 30 + fr * 500;
      const p = project(cam, cx + Math.cos(ang) * th.r * 0.52, alt, cz + Math.sin(ang) * th.r * 0.52);
      if (!p || p.depth < 200) continue;
      ctx.fillStyle = k % 3 ? '#ffd98a' : '#fff3d6';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.min(13, Math.max(1.5, 15 * p.s)), Math.min(5, Math.max(1, 5 * p.s)), ang, 0, 7); ctx.fill();
    }
    ctx.restore();
    // circling birds — the lift cue that never changes meaning
    ctx.strokeStyle = 'rgba(38,44,52,0.85)'; ctx.lineWidth = Math.min(3, Math.max(1.4, 3.2 * base.s));
    for (let b = 0; b < 5; b += 1) {
      const ang = t * 0.55 + b * 1.26;
      const p = project(cam, cx + Math.cos(ang) * th.r * 0.7, 300 + b * 26, cz + Math.sin(ang) * th.r * 0.7);
      if (!p || p.depth < 260) continue;
      const s = Math.min(15, Math.max(4, 22 * p.s)), flap = Math.sin(t * 6 + b * 2) * s * 0.35;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap); ctx.quadraticCurveTo(p.x, p.y + s * 0.3, p.x + s, p.y - flap);
      ctx.stroke();
    }
  }
}

function drawLandingStrip(ctx, cam, leg, t) {
  const L = leg.landing;
  const corners = [[-26, 130], [26, 130], [26, -130], [-26, -130]]
    .map(([ox, oz]) => project(cam, L.x + ox, 4, L.z + oz));
  if (corners.some(c => !c)) return;
  poly(ctx, corners, '#8a6f4d');
  const inner = [[-17, 122], [17, 122], [17, -122], [-17, -122]]
    .map(([ox, oz]) => project(cam, L.x + ox, 5, L.z + oz));
  poly(ctx, inner, '#a98a5e');
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
  const a = project(cam, L.x, 6, L.z + 120), b = project(cam, L.x, 6, L.z - 120);
  if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  ctx.setLineDash([]);
  for (let i = 0; i < 6; i += 1) { // beacon lamps down both edges
    for (const side of [-1, 1]) {
      const p = project(cam, L.x + side * 30, 10, L.z + 120 - i * 48);
      if (!p) continue;
      const on = Math.sin(t * 3 + i) > 0;
      ctx.fillStyle = on ? '#ffd76e' : '#b98a3c';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, 6 * p.s), 0, 7); ctx.fill();
    }
  }
}

const RING_COLORS = { speed:'#ffb03a', thermal:'#ffd76e', approach:'#7fe0c3' };
function drawRings(ctx, cam, state, t) {
  const rings = state.rings
    .map(r => ({ r, p: project(cam, r.x, r.alt, r.z) }))
    .filter(o => o.p && o.p.depth > 60 && !o.r.passed && o.p.depth < (o.r.mandatory ? 1250 : 520))
    .sort((a,b)=>((b.r===state.nextRing)-(a.r===state.nextRing))||a.p.depth-b.p.depth).slice(0,4).sort((a,b)=>b.p.depth-a.p.depth);
  for (const { r, p } of rings) {
    const active = state.nextRing === r;
    const rad = Math.min(96, Math.max(3, r.radius * p.s));
    if (r.passed) { ctx.globalAlpha = 0.25; }
    else if (!active && !r.mandatory) { ctx.globalAlpha = 0.32; }
    else ctx.globalAlpha = 1;
    if (active) { // light pillar so the one target reads at a glance
      const grad = ctx.createLinearGradient(0, p.y - rad * 4.4, 0, p.y + rad);
      grad.addColorStop(0, 'rgba(255,215,110,0)');
      grad.addColorStop(1, 'rgba(255,215,110,0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - rad * 0.16, p.y - rad * 4.4, rad * 0.32, rad * 5.4);
    }
    ctx.lineWidth = Math.max(2, rad * (active ? 0.17 : 0.13));
    ctx.strokeStyle = r.passed ? '#9db8a8' : RING_COLORS[r.category];
    if (!r.mandatory && !r.passed) ctx.setLineDash([rad * 0.34, rad * 0.22]); // optional = dashed
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rad, rad * 0.92, 0, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = Math.max(1.2, rad * 0.05); ctx.strokeStyle = 'rgba(255,250,235,0.9)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rad * 0.86, rad * 0.79, 0, 0, 7); ctx.stroke();
    if (rad > 16 && rad < 95 && !r.passed) drawRingGlyph(ctx, r.category, p.x, p.y, rad);
    if (active && rad > 10) {
      const pulse = 1 + Math.sin(t * 4) * 0.05;
      ctx.strokeStyle = 'rgba(255,243,214,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, rad * 1.18 * pulse, rad * 1.09 * pulse, 0, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
// Category glyphs: chevrons = speed, spiral = thermal, stripes = approach.
function drawRingGlyph(ctx, category, x, y, rad) {
  ctx.save(); ctx.strokeStyle = 'rgba(40,36,28,0.55)'; ctx.lineWidth = Math.max(1.6, rad * 0.07);
  if (category === 'speed') {
    for (const o of [-0.22, 0.1]) {
      ctx.beginPath(); ctx.moveTo(x - rad * 0.3, y + rad * o);
      ctx.lineTo(x, y + rad * (o - 0.26)); ctx.lineTo(x + rad * 0.3, y + rad * o); ctx.stroke();
    }
  } else if (category === 'thermal') {
    ctx.beginPath();
    for (let a = 0; a < 12; a += 0.4) {
      const rr = rad * 0.05 + a * rad * 0.028;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else {
    for (const o of [-0.28, 0, 0.28]) {
      ctx.beginPath(); ctx.moveTo(x - rad * 0.34, y + rad * o); ctx.lineTo(x + rad * 0.34, y + rad * o); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRain(ctx, cam, t) {
  ctx.strokeStyle = 'rgba(220,235,245,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 90; i += 1) {
    const x = (seeded(i * 3) * cam.w + t * 260) % cam.w;
    const y = (seeded(i * 7) * cam.h + t * 620) % cam.h;
    ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

// ---- The ornithopter, rear chase view: a built machine, not a bird. ----
export function drawAircraft(ctx, w, h, f, craft, t, opts = {}) {
  const scale = opts.scale || Math.min(w, h) / 540;
  const cx = opts.x ?? w / 2, cy = opts.y ?? h * 0.72;
  const bank = opts.bank ?? f.bank;
  const buffet = f.buffet * Math.sin(t * 47) * 3;
  ctx.save();
  ctx.translate(cx + buffet, cy + Math.sin(t * 1.7) * 3 * scale);
  ctx.rotate(bank * 0.42);
  ctx.scale(scale, scale);
  const flap = f.wing === 'pedal' ? Math.sin(f.flapPhase * Math.PI * 2) : 0;
  const fold = f.wing === 'fold' ? 1 : 0;
  const spread = 300 - fold * 118;                    // half wingspan px
  const dihedral = -26 - flap * 74 + fold * 34;       // wing tip height
  // soft shadow blob on the sea far below is skipped: altitude reads from HUD.
  for (const side of [-1, 1]) drawWing(ctx, side, spread, dihedral, flap, fold, craft, f);
  drawFuselage(ctx, craft, f, t);
  ctx.restore();
  if (f.wing === 'fold' || f.speed > 66) drawSpeedLines(ctx, w, h, f, t);
}

function drawWing(ctx, side, spread, dihedral, flap, fold, craft, f) {
  const rootX = side * 26, rootY = -18;
  const midX = side * spread * 0.52, midY = dihedral * 0.55 - 8;
  const tipX = side * spread, tipY = dihedral + fold * 46;
  const trail = 66 - fold * 20; // chord depth at root
  // membrane: two ribbed panels with a visible hinge at mid-span
  const panels = [
    [rootX, rootY, midX, midY, midX - side * 8, midY + trail * 0.82, rootX, rootY + trail],
    [midX, midY, tipX, tipY, tipX - side * 26, tipY + trail * 0.42, midX - side * 8, midY + trail * 0.82],
  ];
  panels.forEach((p, pi) => {
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo((p[0] + p[2]) / 2, (p[1] + p[3]) / 2 - 10, p[2], p[3]);
    ctx.lineTo(p[4], p[5]); ctx.quadraticCurveTo((p[4] + p[6]) / 2, (p[5] + p[7]) / 2 + 8, p[6], p[7]);
    ctx.closePath();
    const wg = ctx.createLinearGradient(p[0], p[1], p[6], p[7]);
    wg.addColorStop(0, craft.membrane); wg.addColorStop(1, '#d9c49a');
    ctx.fillStyle = wg; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(160,110,60,0.20)';
    ctx.fillRect(Math.min(p[0],p[2],p[4],p[6]), (p[1]+p[5])/2, Math.abs(p[2]-p[0])+40, 60);
    ctx.restore();
    ctx.strokeStyle = 'rgba(74,50,28,0.85)'; ctx.lineWidth = 3; ctx.stroke();
    // ribs fanning from the hinge
    ctx.strokeStyle = 'rgba(122,84,44,0.75)'; ctx.lineWidth = 2.4;
    for (let i = 1; i <= 4; i += 1) {
      const fr = i / 5;
      ctx.beginPath();
      ctx.moveTo(p[0] + (p[6] - p[0]) * 0.1, p[1] + (p[7] - p[1]) * 0.1);
      ctx.lineTo(p[2] + (p[4] - p[2]) * fr, p[3] + (p[5] - p[3]) * fr);
      ctx.stroke();
    }
    // trim stripe along the leading edge
    ctx.strokeStyle = craft.trim; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    ctx.quadraticCurveTo((p[0] + p[2]) / 2, (p[1] + p[3]) / 2 - 10, p[2], p[3]); ctx.stroke();
    if (pi === 0) { // brass hinge joint — proof of machine
      ctx.fillStyle = '#c9973f'; ctx.strokeStyle = '#6e4f1c'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(midX, midY + 6, 11, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5e4020'; ctx.beginPath(); ctx.arc(midX, midY + 6, 4, 0, 7); ctx.fill();
    }
  });
  // struts + control cables from fuselage to hinge
  ctx.strokeStyle = 'rgba(52,40,30,0.9)'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(side * 14, 34); ctx.lineTo(midX, midY + 10); ctx.stroke();
  ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(40,34,28,0.65)';
  ctx.beginPath(); ctx.moveTo(side * 10, -34); ctx.lineTo(tipX - side * 20, tipY + 8); ctx.stroke();
  // wingtip skid light
  ctx.fillStyle = side < 0 ? '#ff5a4d' : '#5aff8a';
  ctx.beginPath(); ctx.arc(tipX, tipY + 4, 5, 0, 7); ctx.fill();
}

function drawFuselage(ctx, craft, f, t) {
  // tail first (closest to camera, low), then body rising to cockpit
  ctx.fillStyle = craft.hull; ctx.strokeStyle = 'rgba(40,26,16,0.9)'; ctx.lineWidth = 3;
  // horizontal stabilizer
  ctx.beginPath();
  ctx.moveTo(-96, 86); ctx.quadraticCurveTo(0, 66, 96, 86);
  ctx.lineTo(82, 108); ctx.quadraticCurveTo(0, 92, -82, 108); ctx.closePath();
  ctx.fillStyle = craft.membrane; ctx.fill(); ctx.stroke();
  ctx.strokeStyle = craft.trim; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-96, 86); ctx.quadraticCurveTo(0, 66, 96, 86); ctx.stroke();
  // vertical fin with trim flash
  ctx.beginPath(); ctx.moveTo(0, 96); ctx.lineTo(0, 30); ctx.quadraticCurveTo(30, 62, 34, 96); ctx.closePath();
  ctx.fillStyle = craft.trim; ctx.fill();
  ctx.strokeStyle = 'rgba(40,26,16,0.8)'; ctx.lineWidth = 2.5; ctx.stroke();
  // wooden fuselage, tapered toward the nose (away from camera, up-frame)
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#4c3220');
  body.addColorStop(0.5, craft.hull); body.addColorStop(0.72, '#9a6b3a'); body.addColorStop(1, '#3c2818');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-30, 92); ctx.quadraticCurveTo(-38, 10, -20, -52);
  ctx.quadraticCurveTo(0, -78, 20, -52); ctx.quadraticCurveTo(38, 10, 30, 92);
  ctx.quadraticCurveTo(0, 106, -30, 92); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,26,16,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  // plank seams
  ctx.strokeStyle = 'rgba(30,18,10,0.45)'; ctx.lineWidth = 2;
  for (const y of [-30, 2, 36, 68]) {
    ctx.beginPath(); ctx.moveTo(-30 + Math.abs(y) * 0.08, y);
    ctx.quadraticCurveTo(0, y + 9, 30 - Math.abs(y) * 0.08, y); ctx.stroke();
  }
  // cockpit rim + pilot (helmet, scarf, shoulders) — human at the pedals
  ctx.fillStyle = '#2c1e12';
  ctx.beginPath(); ctx.ellipse(0, -46, 25, 17, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#8a5a34'; // jacket shoulders
  ctx.beginPath(); ctx.ellipse(0, -38, 21, 13, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8b98a'; // head
  ctx.beginPath(); ctx.arc(0, -58, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#6e4a26'; // leather helmet cap
  ctx.beginPath(); ctx.arc(0, -61, 13.5, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  ctx.fillRect(-13.5, -62, 27, 5);
  ctx.strokeStyle = '#c94f38'; ctx.lineWidth = 5; // scarf streaming
  ctx.beginPath(); ctx.moveTo(8, -50);
  ctx.quadraticCurveTo(30, -42 + Math.sin(t * 7) * 4, 44, -30 + Math.sin(t * 7 + 1) * 6); ctx.stroke();
  // pedal crank + legs working when pedalling
  const crank = f.wing === 'pedal' ? f.flapPhase * Math.PI * 2 : 0.6;
  ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    const px = side * 17, py = 30 + Math.sin(crank + (side > 0 ? 0 : Math.PI)) * 11;
    ctx.beginPath(); ctx.moveTo(side * 12, 2); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = '#2c1e12'; ctx.fillRect(px - 8, py - 3, 16, 6);
  }
  ctx.fillStyle = '#c9973f'; ctx.beginPath(); ctx.arc(0, 30, 8, 0, 7); ctx.fill();
  // lit instrument panel on the spine: three glowing dials + vario lamp
  ctx.fillStyle = '#241a10';
  roundRect(ctx, -27, -16, 54, 30, 7); ctx.fill();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 2; roundRect(ctx, -27, -16, 54, 30, 7); ctx.stroke();
  const dials = [[-16, f.speed / 110], [0, (f.alt % 400) / 400], [16, f.heading / 360]];
  for (const [ox, fr] of dials) {
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(ox, -1, 7.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8a6a30'; ctx.lineWidth = 1.6; ctx.stroke();
    const a = -2.3 + fr * 4.6;
    ctx.strokeStyle = '#c23b2e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ox, -1); ctx.lineTo(ox + Math.cos(a) * 6, -1 + Math.sin(a) * 6); ctx.stroke();
  }
  ctx.fillStyle = f.vario > 0.2 ? '#5aff8a' : (f.vario < -2 ? '#ff5a4d' : '#ffd76e');
  ctx.beginPath(); ctx.arc(0, 9, 3.6, 0, 7); ctx.fill();
  // landing skids
  ctx.strokeStyle = '#4c3822'; ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 20, 62); ctx.lineTo(side * 26, 96);
    ctx.quadraticCurveTo(side * 26, 106, side * 14, 104); ctx.stroke();
  }
  // wing damage: torn membrane patch + droop tell
  if (f.condition < 72) {
    ctx.fillStyle = 'rgba(60,44,30,0.85)';
    ctx.beginPath(); ctx.moveTo(120, -6); ctx.lineTo(168, 4); ctx.lineTo(146, 26); ctx.lineTo(112, 16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8d9a8'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.stroke(); ctx.setLineDash([]);
  }
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawSpeedLines(ctx, w, h, f, t) {
  ctx.strokeStyle = 'rgba(255,250,235,0.5)'; ctx.lineWidth = 2.4;
  const n = Math.min(22, Math.floor((f.speed - 58) / 2));
  for (let i = 0; i < n; i += 1) {
    const side = i % 2 ? 1 : -1;
    const x = w / 2 + side * (w * 0.30 + seeded(i * 5 + Math.floor(t * 9)) * w * 0.18);
    const y = h * (0.18 + seeded(i * 11 + Math.floor(t * 9)) * 0.55);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + side * 46, y + 10); ctx.stroke();
  }
}
