// 2.5D painterly renderer: faceted tiered islands, teal sea with turquoise
// shallows, an S-shaped sea channel guiding the eye, one target ring in the
// midground, and a large wooden pedal ornithopter low-center in chase view.
// Read order every frame: aircraft -> target ring -> archipelago.
import { ISLANDS } from './data.js';

export function makeCamera(w, h, f) {
  const hr = f.heading * Math.PI / 180;
  return {
    w, h, cx: w / 2, horizon: h * (0.425 - f.pitch * 0.10),
    focal: h * 1.18, alt: f.alt + 4,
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
  ctx.fillStyle = '#fff6d6'; ctx.beginPath();
  for (let i = 0; i < 14; i += 1) { const a = i / 14 * Math.PI * 2, rr = h * 0.032 * (0.94 + seeded(i * 3) * 0.10);
    const px = sunX + Math.cos(a) * rr, py = sunY + Math.sin(a) * rr; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.closePath(); ctx.fill();
  drawClouds(ctx, cam, t);
  drawFarRanges(ctx, cam, leg);
  // sea
  const sea = ctx.createLinearGradient(0, cam.horizon, 0, h);
  sea.addColorStop(0, leg.id === 3 ? '#2c5f6b' : '#2e8b8b');
  sea.addColorStop(0.35, '#146b6b'); sea.addColorStop(1, '#0b3d4a');
  ctx.fillStyle = sea; ctx.fillRect(0, cam.horizon, w, h - cam.horizon);
  drawChannel(ctx, cam, leg);
  drawReefPatches(ctx, cam, leg);
  drawSeaStreaks(ctx, cam, leg, t);
  drawBoats(ctx, cam, leg, t);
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

// Painterly cloud — SAME illustration language as the islands, no
// deviation (Denny 19 Dec 21:14 "Jangan melenceng"): flat value fills
// only (no radial gradients, no highlight blobs), three light classes,
// island palette, sun upper-left. Form is overlapping rounded lobes at
// island facet scale; where lobes overlap, the flat colour change makes
// the facet break — exactly how island planes meet. Asymmetric,
// wind-sheared, scalloped underside; never neat symmetric cauliflower
// tiers (cartoon sticker) and never pointed angular slabs (iceberg).
function facetedCloud(ctx, cx, cy, cs, seed, alpha, flat=1) {
  const J = (i, a=0.10) => (seeded(seed + i * 7) - 0.5) * a;
  // one lobe: 11-point near-ellipse, straight segments, flat fill
  const lobe = (x, y, rx, ry, so, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    for (let k = 0; k < 8; k += 1) {
      const a = k / 8 * Math.PI * 2;
      const rr = 0.86 + seeded(seed + so + k * 3) * 0.28;
      const px = cx + (x + Math.cos(a) * rx * rr) * cs;
      const py = cy + (y + Math.sin(a) * ry * rr) * flat * cs;
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  };
  // shadow underside lobes — light mauve like the ash cap, scalloped
  [[-0.66,0.30,0.46,0.24],[0.02,0.36,0.52,0.26],[0.66,0.28,0.42,0.22]]
    .forEach(([x,y,rx,ry],i)=>
      lobe(x+J(i), y+J(20+i,0.05), rx, ry, 100+i*23, `rgba(216,196,192,${alpha*0.75})`));
  // mid lobes, warm sand-cream, uneven heights (no neat tier line)
  [[-0.80,0.08,0.48,0.34],[-0.30,-0.04,0.58,0.42],[0.34,0.02,0.54,0.38],
   [0.84,0.10,0.40,0.30]].forEach(([x,y,rx,ry],i)=>
      lobe(x+J(40+i), y+J(60+i,0.06), rx, ry, 160+i*23,
           `rgba(${i%2?'242,218,190':'246,226,198'},${alpha})`));
  // upper lobes, sheared +x, one dominant off-centre mass
  [[-0.44,-0.34,0.46,0.36],[0.14,-0.44,0.54,0.42],[0.64,-0.26,0.38,0.30]]
    .forEach(([x,y,rx,ry],i)=>
      lobe(x+J(80+i), y+J(100+i,0.06), rx, ry, 240+i*23, `rgba(250,232,200,${alpha})`));
  // crown lobe, sunlit warm, rounded — never a peak
  lobe(-0.06+J(120,0.06), -0.72+J(140,0.04), 0.44, 0.34, 320,
       `rgba(248,228,192,${alpha})`);
  lobe(0.42+J(160,0.06), -0.58+J(180,0.04), 0.34, 0.27, 360,
       `rgba(242,218,184,${alpha})`);
  // cool shadow plane on right flank, flat, like island shadow faces
  lobe(0.78+J(200,0.05), 0.02, 0.34, 0.30, 400, `rgba(228,206,198,${alpha*0.60})`);
  // sheared wispy tails, thin flat lobes fading into sky
  lobe(-1.22, 0.20, 0.30, 0.10, 440, `rgba(246,226,200,${alpha*0.38})`);
  lobe(1.24, -0.06, 0.28, 0.09, 480, `rgba(246,226,200,${alpha*0.32})`);
}

function drawClouds(ctx, cam, t) {
  for (let i = 0; i < 11; i += 1) {
    const x = ((seeded(i + 3) * 1.3 + t * 0.002 * (i % 3 + 1)) % 1.3 - 0.15) * cam.w;
    const y = cam.horizon * (0.20 + seeded(i + 9) * 0.52);
    const s = cam.h * (0.030 + seeded(i + 20) * 0.034);
    facetedCloud(ctx, x, y, s, 40 + i * 13, i<6?0.50:0.34, 0.42);
  }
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
  // wind streaks: short dashes aligned with the leg wind, drifting slowly;
  // quiet alpha so the channel reads alive, never crowded.
  const wr = (leg.wind.dir + 180) * Math.PI / 180; // wind blows toward
  const wx = Math.sin(wr), wz = -Math.cos(wr);
  ctx.lineCap = 'round';
  for (let i = 0; i < 64; i += 1) {
    const drift = (t * 14 + seeded(i * 3) * 900) % 900;
    const x = cam.px + (seeded(i * 7 + 1) - 0.5) * 3000 + wx * drift;
    const z = cam.pz - seeded(i * 13 + 2) * 3000 + 250 + wz * drift;
    const p = project(cam, x, 0, z);
    const q = project(cam, x + wx * 46, 0, z + wz * 46);
    if (!p || !q || p.y > cam.h || p.y < cam.horizon + 4) continue;
    ctx.strokeStyle = `rgba(215,244,236,${0.16 + seeded(i * 5) * 0.20})`;
    ctx.lineWidth = Math.max(1, 2.2 * p.s);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  }
  // sun glitter: broken bright dashes in a widening path under the sun
  // (upper left), denser/brighter near horizon, sparse near camera.
  for (let i = 0; i < 90; i += 1) {
    const fr = seeded(i * 17 + 4);                       // 0 horizon -> 1 near
    const y = cam.horizon + 6 + Math.pow(fr, 1.6) * (cam.h - cam.horizon) * 0.82;
    const spread = cam.w * (0.035 + fr * 0.16);
    const x = cam.w * 0.20 + (seeded(i * 23 + 8) - 0.5) * 2 * spread
            + Math.sin(t * 1.3 + i * 2.7) * 6;
    const len = 7 + fr * 34 * (0.5 + seeded(i * 29));
    const tw = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.93);
    ctx.strokeStyle = `rgba(255,226,160,${(0.16 + 0.38 * tw) * (1 - fr * 0.40)})`;
    ctx.lineWidth = 1 + fr * 2.2;
    ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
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
      const amp = isl.kind === 'twin' ? (i ? 0.82 : 1) : 0.72 + seeded(seed + i * 13) * 0.55;
      const wid = 0.20 + seeded(seed + i * 29) * 0.16;
      peaks = Math.max(peaks, amp * Math.exp(-(((along - c) ** 2) + across * across * 1.7) / (2 * wid * wid)));
    }
    const rough = isl.kind === 'green' ? 0.30 : isl.kind === 'spire' ? 0.66 : 0.52;
    h = isl.h * prof * (0.34 + 0.78 * peaks) * (1 - rough + rough * (0.35 + 0.95 * rg));
    h += isl.h * 0.10 * prof * (rg2 - 0.45); // spur/gully detail
    h *= 0.76 + 0.58 * Math.pow(rg, 2.2); // sharp crests, carved gullies between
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
  const lit = [1.24, 0.93, 0.52][cls];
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
      // Crater + lava in the same faceted painterly language as the island
      // mesh: angular plates in three light classes, no smooth ellipses,
      // no radial-glow sticker (Denny: unmatched elements read as pasted).
      const flowAz = volcanoAz(seed);
      const flowPts = [];
      for (let k = 0; k <= 14; k += 1) {
        const dd = 0.12 + (k / 14) * 0.58;
        const az = flowAz + Math.sin(dd * 7 + seed) * 0.16;
        const pp = surf(su + Math.cos(az) * dd / 1.12, sv + Math.sin(az) * dd / 0.88);
        if (pp) flowPts.push(pp);
      }
      // lava flow: smooth molten ribbon (Denny 21:06 "halus lagi. Larva
      // woy") — round-capped strokes layered crust -> molten -> hot core,
      // widening downhill, soft glow; no angular plates.
      const ribbon = (mul, col) => {
        ctx.save();
        ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (let k = 0; k < flowPts.length - 1; k += 1) {
          const a = flowPts[k], b = flowPts[k + 1];
          ctx.lineWidth = Math.max(0.8, (2.0 + k * 0.62) * qc.s * 2.2) * mul;
          ctx.beginPath(); ctx.moveTo(a.x, a.y - 1);
          const c = flowPts[Math.min(k + 2, flowPts.length - 1)];
          ctx.quadraticCurveTo(b.x, b.y - 1, (b.x + c.x) / 2, (b.y + c.y) / 2 - 1);
          ctx.stroke();
        }
        ctx.restore();
      };
      // flat strata colours sampled from the volcano mesh itself —
      // basalt crust, red-brown strata body, ochre channel; no neon
      // glow, no yellow centre line (Denny 21:14: do not deviate)
      ribbon(1.60, 'rgba(58,44,38,0.92)');    // dark basalt crust banks
      ribbon(1.0, 'rgba(172,74,36,0.96)');    // red-brown strata body
      ribbon(0.52, 'rgba(204,102,42,0.96)');  // ochre channel
      ribbon(0.20, 'rgba(226,140,62,0.95)');  // warm centre, still strata
      // crater rim + lava pool: smooth (Denny 21:06) — rounded rim ring
      // following terrain, radial-gradient molten pool, soft heat glow.
      const rimPts = [];
      for (let k = 0; k < 28; k += 1) {
        const aa = k / 28 * Math.PI * 2;
        const rimR = 0.15 + 0.010 * Math.sin(aa * 5 + seed) + 0.005 * Math.sin(aa * 9 - seed);
        const pp = surf(su + Math.cos(aa) * rimR / 1.12, sv + Math.sin(aa) * rimR / 0.88);
        if (pp) rimPts.push([pp, aa]);
      }
      const pulse = 0.86 + Math.sin(t * 2.1 + seed) * 0.14;
      const poolR = Math.max(2.5, 54 * qc.s); qc.y -= poolR * 0.42;
      const smoothRing = (pts, dy) => {
        ctx.beginPath();
        for (let k = 0; k < pts.length; k += 1) {
          const a = pts[k][0], b = pts[(k + 1) % pts.length][0];
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + dy;
          if (k === 0) ctx.moveTo(mx, my);
          else ctx.quadraticCurveTo(a.x, a.y + dy, mx, my);
        }
        const a0 = pts[0][0], an = pts[pts.length - 1][0];
        ctx.quadraticCurveTo(a0.x, a0.y + dy, (a0.x + an.x) / 2, (a0.y + an.y) / 2 + dy);
        ctx.closePath();
      };
      // no radial heat glow — flat illustration, glow reads pasted
      // rim: smooth basalt ring, sunlit upper-left arc over shadow ring
      const lift = Math.max(1.0, 3.6 * qc.s * 2.2);
      ctx.lineJoin = 'round';
      smoothRing(rimPts, 0); ctx.strokeStyle = 'rgba(82,62,52,0.88)';
      ctx.lineWidth = lift; ctx.stroke();
      const sunPts = rimPts.filter(([, aa]) => Math.cos(aa) < 0.25 && Math.sin(aa) < 0.55);
      if (sunPts.length > 2) {
        ctx.beginPath();
        sunPts.forEach(([pp], k) => k ? ctx.lineTo(pp.x, pp.y - lift * 0.28)
                                      : ctx.moveTo(pp.x, pp.y - lift * 0.28));
        ctx.strokeStyle = 'rgba(186,146,108,0.80)'; ctx.lineWidth = lift * 0.34;
        ctx.lineCap = 'round'; ctx.stroke();
      }
      // lava pool: flat irregular plates in strata colours, angular
      // crust rafts — same hand as the island mesh, no radial gradient
      const poolPlate = (scale, col, dy=0) => {
        ctx.fillStyle = col; ctx.beginPath();
        for (let k = 0; k < 11; k += 1) {
          const aa = k / 11 * Math.PI * 2;
          const rr = poolR * scale * (0.88 + seeded(seed + k * 11) * 0.20);
          const px = qc.x + Math.cos(aa) * rr;
          const py = qc.y + dy + Math.sin(aa) * rr * 0.36;
          k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.closePath(); ctx.fill();
      };
      poolPlate(1.04, 'rgba(96,48,28,0.96)');            // dark cooled edge
      poolPlate(0.88, 'rgba(186,80,34,0.97)');           // strata orange body
      poolPlate(0.58, 'rgba(214,118,46,0.97)', -poolR*0.03); // ochre heart
      for (let k = 0; k < 5; k += 1) { // angular dark crust rafts
        const px = qc.x + (seeded(seed + k * 13) - 0.5) * poolR * 1.05;
        const py = qc.y + (seeded(seed + k * 17) - 0.5) * poolR * 0.30;
        const r = poolR * (0.13 + seeded(seed + k * 19) * 0.13);
        ctx.fillStyle = k % 2 ? 'rgba(70,51,44,0.94)' : 'rgba(51,38,31,0.94)';
        ctx.beginPath();
        for (let m = 0; m < 5; m += 1) {
          const aa = m / 5 * Math.PI * 2 + seeded(seed + k * 3 + m) * 0.7;
          const vx = px + Math.cos(aa) * r, vy = py + Math.sin(aa) * r * 0.36;
          m ? ctx.lineTo(vx, vy) : ctx.moveTo(vx, vy);
        }
        ctx.closePath(); ctx.fill();
      }
      // smoke plume: ONE continuous sheared ribbon, unsegmented
      // (Denny 21:14) — nested flat ash-grey planes along a drifting
      // spine, alpha fading with height; no stacked puffs/ruas.
      const spine = [];
      for (let k = 0; k <= 20; k += 1) {
        const ph = k / 20;
        spine.push([
          qc.x + ph * ph * 165 * qc.s * 2.2 + Math.sin(t * 0.4 + ph * 5) * 4 * qc.s,
          qc.y - (10 + ph * 215) * qc.s * 2.2,
          (10 + ph * 62) * qc.s * 2.2, ph]);
      }
      const plumeLayer = (mul, col) => {
        ctx.fillStyle = col; ctx.beginPath();
        spine.forEach(([x, y, w], k) => {
          const px = x - w * mul, py = y + w * mul * 0.18;
          k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        });
        for (let k = spine.length - 1; k >= 0; k -= 1) {
          const [x, y, w] = spine[k];
          ctx.lineTo(x + w * mul, y - w * mul * 0.10);
        }
        ctx.closePath(); ctx.fill();
      };
      const smokeA = 0.26 * (1 - haze * 0.55);
      plumeLayer(1.00, `rgba(206,186,182,${smokeA * 0.55})`);
      plumeLayer(0.72, `rgba(218,200,192,${smokeA * 0.75})`);
      plumeLayer(0.45, `rgba(226,208,198,${smokeA})`);
    }
  }
  // No lighthouse: Denny ruled it reads pasted-on wherever it stands
  // (19-20 Dec), so Lantern Reef stays a plain reef atoll in every frame.
}

function drawLighthouse(ctx, cam, isl, t, hazeCol, hazeF) {
  // Anchored on the island's camera-facing shoulder, using real terrain
  // height — never a floating buoy. Screen-space billboard proportions keep
  // tower/gallery/lamp readable at cover distance without ballooning nearby.
  const seed = hash(isl.id);
  const u = -0.52, v = 0.48; // sea-facing headland shoulder of the distant reef
  const hMul = 1.15;
  const groundY = Math.max(8, islandHeight(isl, seed, u, v) * hMul);
  const base = project(cam, isl.x + u * isl.r, groundY, isl.z + v * isl.r);
  if (!base || base.depth > 4200) return;
  const H = Math.min(36, 130 * base.s);                    // distant scale, never foreground billboard
  if (H < 11) return; // beyond readable distance it simply is not there
  const hz = hex => cssC(mixC(hexRgb(hex), hazeCol, Math.min(0.85, hazeF + 0.34)));
  const W = H * 0.20;                                      // base half-width
  const x = base.x, y = base.y;
  const topY = y - H;
  const taper = yy => W * (1 - 0.38 * ((y - yy) / H));
  ctx.save();
  // rotating light beam behind the lamp (two soft wedges, opposite sides)
  const lampY = topY - H * 0.10;
  const beamA = Math.sin(t * 0.55 + seed) * 0.55;
  for (const dir of [-1, 1]) {
    const bx = x + dir * H * 1.55, by = lampY + Math.sin(beamA) * dir * H * 0.34;
    const bg = ctx.createLinearGradient(x, lampY, bx, by);
    bg.addColorStop(0, 'rgba(255,226,150,0.13)'); bg.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = bg; ctx.beginPath();
    ctx.moveTo(x, lampY - H * 0.035); ctx.lineTo(bx, by - H * 0.20);
    ctx.lineTo(bx, by + H * 0.20); ctx.lineTo(x, lampY + H * 0.035);
    ctx.closePath(); ctx.fill();
  }
  // contact shadow cast right-downhill (sun upper left), grounding the tower
  ctx.fillStyle = 'rgba(30,44,52,0.45)';
  ctx.beginPath(); ctx.ellipse(x + W*1.5, y + H*0.06, W*2.4, H*0.05, 0.12, 0, 7); ctx.fill();
  // rock plinth the tower actually stands on, with surf at its foot
  poly(ctx, [{x:x-W*2.5,y:y+H*0.10},{x:x-W*1.5,y:y-H*0.05},{x:x-W*0.7,y:y-H*0.02},
             {x:x+W*0.8,y:y-H*0.03},{x:x+W*1.7,y:y+H*0.03},{x:x+W*2.6,y:y+H*0.12}], hz('#5d5148'));
  poly(ctx, [{x:x-W*2.5,y:y+H*0.10},{x:x-W*1.5,y:y-H*0.05},{x:x-W*0.4,y:y+H*0.02},
             {x:x-W*0.9,y:y+H*0.11}], hz('#8a7663'));
  ctx.strokeStyle = 'rgba(255,252,240,0.8)'; ctx.lineWidth = Math.max(1, H*0.022);
  ctx.beginPath(); ctx.ellipse(x, y + H*0.13, W*2.7, H*0.055, 0, 0.15*Math.PI, 0.85*Math.PI); ctx.stroke();
  // tapered tower, clipped horizontal daymark stripes, lit left / shade right
  ctx.beginPath();
  ctx.moveTo(x - W, y); ctx.lineTo(x - taper(topY), topY);
  ctx.lineTo(x + taper(topY), topY); ctx.lineTo(x + W, y); ctx.closePath();
  ctx.save(); ctx.clip();
  const bands = ['#c94f38','#f6ecd4','#c94f38','#f6ecd4','#c94f38'].map(hz);
  bands.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(x - W - 2, topY + H * i / bands.length, W * 2 + 4, H / bands.length + 1);
  });
  const shade = ctx.createLinearGradient(x - W, 0, x + W, 0);
  shade.addColorStop(0, 'rgba(255,214,150,0.30)'); shade.addColorStop(0.45, 'rgba(255,214,150,0)');
  shade.addColorStop(1, 'rgba(38,42,66,0.42)');
  ctx.fillStyle = shade; ctx.fillRect(x - W - 2, topY, W * 2 + 4, H);
  ctx.restore();
  ctx.strokeStyle = 'rgba(52,38,30,0.85)'; ctx.lineWidth = Math.max(1, H*0.02);
  ctx.beginPath(); ctx.moveTo(x - W, y); ctx.lineTo(x - taper(topY), topY);
  ctx.lineTo(x + taper(topY), topY); ctx.lineTo(x + W, y); ctx.stroke();
  // door + two lit windows up the stair
  ctx.fillStyle = '#33241c';
  ctx.beginPath(); ctx.moveTo(x-W*0.34,y); ctx.lineTo(x-W*0.34,y-H*0.16);
  ctx.quadraticCurveTo(x,y-H*0.23,x+W*0.34,y-H*0.16); ctx.lineTo(x+W*0.34,y); ctx.closePath(); ctx.fill();
  for (const fy of [0.38, 0.68]) {
    ctx.fillStyle = '#ffd76e';
    ctx.fillRect(x - W*0.20, y - H*fy, W*0.40, H*0.09);
    ctx.strokeStyle = 'rgba(52,38,30,0.9)'; ctx.lineWidth = Math.max(0.8,H*0.014);
    ctx.strokeRect(x - W*0.20, y - H*fy, W*0.40, H*0.09);
  }
  // gallery deck + railing posts
  const galY = topY - H * 0.035, galW = W * 1.28;
  ctx.fillStyle = '#3a3436'; ctx.fillRect(x - galW, galY, galW * 2, H * 0.045);
  ctx.strokeStyle = '#2c282c'; ctx.lineWidth = Math.max(1, H*0.018);
  ctx.beginPath(); ctx.moveTo(x - galW, galY - H*0.075); ctx.lineTo(x + galW, galY - H*0.075); ctx.stroke();
  for (let i = -4; i <= 4; i += 1) {
    ctx.beginPath(); ctx.moveTo(x + i * galW / 4, galY);
    ctx.lineTo(x + i * galW / 4, galY - H*0.075); ctx.stroke();
  }
  // lamp room: glowing glass, mullions, conical roof, finial
  const lampW = W * 0.82, lampTop = galY - H * 0.20;
  const glow = ctx.createRadialGradient(x, lampY, 0, x, lampY, H*0.34);
  glow.addColorStop(0, 'rgba(255,224,140,0.75)'); glow.addColorStop(1, 'rgba(255,224,140,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, lampY, H*0.34, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x - lampW, lampTop, lampW * 2, galY - lampTop);
  ctx.strokeStyle = '#2c282c'; ctx.lineWidth = Math.max(1, H*0.02);
  ctx.strokeRect(x - lampW, lampTop, lampW * 2, galY - lampTop);
  for (const fx of [-0.5, 0, 0.5]) {
    ctx.beginPath(); ctx.moveTo(x + fx*lampW*2*0.5, lampTop);
    ctx.lineTo(x + fx*lampW*2*0.5, galY); ctx.stroke();
  }
  ctx.fillStyle = hz('#8e3b2e');
  ctx.beginPath(); ctx.moveTo(x - lampW*1.35, lampTop);
  ctx.quadraticCurveTo(x, lampTop - H*0.20, x + lampW*1.35, lampTop);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2c282c'; ctx.lineWidth = Math.max(1,H*0.018);
  ctx.beginPath(); ctx.moveTo(x, lampTop - H*0.15); ctx.lineTo(x, lampTop - H*0.24); ctx.stroke();
  ctx.fillStyle = '#ffd76e'; ctx.beginPath(); ctx.arc(x, lampTop - H*0.26, Math.max(1.6,H*0.028), 0, 7); ctx.fill();
  ctx.restore();
}

// Living sea: faceted sailboats with wakes along the channel and reef
// shallows — busy world, same flat-value language, deterministic places.
function drawReefPatches(ctx, cam, leg) {
  for (let i = 0; i < 40; i += 1) {
    const seg = leg.points[i % (leg.points.length - 1)];
    const x = seg[0] + (seeded(i * 31 + leg.id) - 0.5) * 1500;
    const z = seg[1] - seeded(i * 17 + 3) * 700;
    const p = project(cam, x, 0, z);
    if (!p || p.depth < 260 || p.depth > 4200) continue;
    const rx = Math.min(150, (120 + seeded(i * 7) * 220) * p.s), ry = rx * 0.20;
    ctx.fillStyle = i % 3 ? 'rgba(94,209,196,0.20)' : 'rgba(217,197,143,0.22)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, seeded(i)*0.6-0.3, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,214,0.28)'; ctx.lineWidth = Math.max(1, 2*p.s);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rx*0.82, ry*0.8, seeded(i)*0.6-0.3, 0.2, 2.6); ctx.stroke();
  }
}
function drawBoats(ctx, cam, leg, t) {
  for (let i = 0; i < 15; i += 1) {
    const seg = leg.points[i % (leg.points.length - 1)];
    const drift = Math.sin(t * 0.05 + i * 2.1) * 60;
    const x = seg[0] + (seeded(i * 41 + leg.id * 3) - 0.5) * 620 + drift;
    const z = seg[1] - 180 - seeded(i * 23) * 650;
    const p = project(cam, x, 0, z);
    if (!p || p.depth < 430 || p.depth > 3600) continue;
    const s = Math.min(34, Math.max(8, 44 * p.s));
    const dir = i % 2 ? 1 : -1;
    // wake
    ctx.strokeStyle = 'rgba(255,246,214,0.45)'; ctx.lineWidth = Math.max(1, s*0.07);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - dir*s*2.6, p.y + s*0.34);
    ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - dir*s*2.2, p.y - s*0.10); ctx.stroke();
    // hull + sails, faceted flat values
    poly(ctx, [{x:p.x-dir*s*0.85,y:p.y},{x:p.x+dir*s*0.95,y:p.y},{x:p.x+dir*s*0.55,y:p.y+s*0.30},{x:p.x-dir*s*0.5,y:p.y+s*0.30}], '#5a3d26');
    poly(ctx, [{x:p.x,y:p.y-s*1.55},{x:p.x,y:p.y-s*0.08},{x:p.x+dir*s*0.78,y:p.y-s*0.12}], '#fff3d6');
    poly(ctx, [{x:p.x-dir*s*0.06,y:p.y-s*1.3},{x:p.x-dir*s*0.06,y:p.y-s*0.1},{x:p.x-dir*s*0.62,y:p.y-s*0.14}], '#f2ddb1');
    ctx.strokeStyle = '#3d2a1a'; ctx.lineWidth = Math.max(1, s*0.06);
    ctx.beginPath(); ctx.moveTo(p.x, p.y - s*1.6); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.fillStyle = '#c65b3a'; ctx.beginPath();
    ctx.moveTo(p.x, p.y - s*1.6); ctx.lineTo(p.x + dir*s*0.42, p.y - s*1.46); ctx.lineTo(p.x, p.y - s*1.34);
    ctx.closePath(); ctx.fill();
  }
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
    // Towering cumulus over the thermal: stacked cauliflower tiers with
    // broken edges, warm sunlit crowns (upper left), cool shaded flanks and
    // a flat-ish but irregular grey base — never a smooth white plate.
    const cs = Math.min(92, Math.max(20, th.r * top.s * 0.72));
    const bob = Math.sin(t * 0.35 + th.x * 0.01) * cs * 0.03;
    facetedCloud(ctx, top.x, top.y + bob, cs, 700 + Math.round(th.x), 0.38 + 0.34 * faint, 1);
    // core pillar: broad golden faceted bands sea->cloud so the lift
    // reads even when the aircraft is inside it (cover frame).
    if (base.depth > 120) {
      const pw = Math.min(120, Math.max(14, th.r * base.s * 0.9));
      for (let k = 0; k < 7; k += 1) {
        const fr = k / 7, y0 = base.y + (top.y - base.y) * fr, y1 = base.y + (top.y - base.y) * (fr + 1 / 7);
        const sway = Math.sin(fr * 5 + t * 1.2) * pw * 0.16;
        poly(ctx, [{x:base.x-pw/2+sway,y:y0},{x:base.x+pw/2+sway,y:y0},
                   {x:base.x+pw*0.34+sway*1.4,y:y1},{x:base.x-pw*0.34+sway*1.4,y:y1}],
             k % 2 ? `rgba(255,196,92,${0.16*faint})` : `rgba(255,232,180,${0.22*faint})`);
      }
    }
    // visible lift column: faceted translucent ribbons rising sea->cloud,
    // same flat-value language; the mechanic must be seen working.
    ctx.save();
    for (let k = 0; k < 24; k += 1) {
      const fr = k / 24, ang = fr * 7.5 + t * 1.2;
      const a0 = 20 + fr * 500;
      const p1 = project(cam, cx + Math.cos(ang) * th.r * 0.62, a0, cz + Math.sin(ang) * th.r * 0.62);
      const p2 = project(cam, cx + Math.cos(ang + 0.55) * th.r * 0.55, a0 + 46, cz + Math.sin(ang + 0.55) * th.r * 0.55);
      const p3 = project(cam, cx + Math.cos(ang + 1.15) * th.r * 0.62, a0 + 20, cz + Math.sin(ang + 1.15) * th.r * 0.62);
      if (!p1 || !p2 || !p3 || p1.depth < 55) continue;
      poly(ctx, [p1, p2, p3], k % 2 ? `rgba(255,196,92,${0.52*faint})` : `rgba(255,232,180,${0.58*faint})`);
    }
    ctx.restore();
    // ribbon spiral
    ctx.save(); ctx.globalAlpha = 0.95 * faint;
    for (let k = 0; k < 36; k += 1) {
      const fr = k / 36, ang = fr * 9 + t * 1.6;
      const alt = 30 + fr * 500;
      const p = project(cam, cx + Math.cos(ang) * th.r * 0.52, alt, cz + Math.sin(ang) * th.r * 0.52);
      if (!p || p.depth < 55) continue;
      ctx.fillStyle = k % 3 ? '#ffd98a' : '#fff3d6';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.min(30, Math.max(3.5, 34 * p.s)), Math.min(11, Math.max(2, 11 * p.s)), ang, 0, 7); ctx.fill();
    }
    ctx.restore();
    // Circling birds — filled flock silhouettes (body, head, tail fan, two
    // flapping wings), never black dashes. The lift cue never changes meaning.
    for (let b = 0; b < 7; b += 1) {
      const ang = t * 0.42 + b * 0.92 + (b % 3) * 0.35;
      const rad = th.r * (0.34 + (b % 3) * 0.11);
      const alt = 318 + (b % 4) * 26 + Math.sin(t * 0.9 + b * 1.7) * 6;
      const p = project(cam, cx + Math.cos(ang) * rad, alt, cz + Math.sin(ang) * rad);
      if (!p || p.depth < 90) continue;
      const s = Math.min(19, Math.max(7, 22 * p.s));       // half wingspan px
      const dir = Math.cos(ang) >= 0 ? -1 : 1;            // tangent: travel direction
      const flap = Math.sin(t * 5.2 + b * 1.93);          // -1 wings up, 1 down
      const tipY = -s * 0.52 * flap - s * 0.06;
      const body = `rgba(43,47,58,${0.92*faint+0.08})`;
      const far  = `rgba(74,76,88,${0.85*faint+0.08})`;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(dir * 0.16);
      // far wing (behind body, smaller, lighter)
      ctx.fillStyle = far; ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dir*s*0.55, tipY*0.8 - s*0.12); ctx.lineTo(-dir*s*0.95, tipY*0.85);
      ctx.lineTo(-dir*s*0.45, s*0.18); ctx.lineTo(0, s*0.14);
      ctx.closePath(); ctx.fill();
      // tail fan
      ctx.fillStyle = body; ctx.beginPath();
      ctx.moveTo(-dir*s*0.28, s*0.02); ctx.lineTo(-dir*s*0.72, -s*0.20);
      ctx.lineTo(-dir*s*0.80, s*0.10); ctx.lineTo(-dir*s*0.66, s*0.30);
      ctx.closePath(); ctx.fill();
      // near wing: broad tapered shape, tip sweeps with the flap
      ctx.beginPath();
      ctx.moveTo(dir*s*0.10, -s*0.04);
      ctx.lineTo(dir*s*0.52, tipY - s*0.18); ctx.lineTo(dir*s*1.08, tipY);
      ctx.lineTo(dir*s*0.60, tipY + s*0.40); ctx.lineTo(dir*s*0.05, s*0.26);
      ctx.closePath(); ctx.fill();
      // body teardrop + head + beak
      ctx.beginPath(); // angular faceted body, same language as islands
      ctx.moveTo(-dir*s*0.46, s*0.02); ctx.lineTo(-dir*s*0.10, -s*0.20);
      ctx.lineTo(dir*s*0.34, -s*0.14); ctx.lineTo(dir*s*0.48, s*0.06);
      ctx.lineTo(dir*s*0.10, s*0.24); ctx.lineTo(-dir*s*0.30, s*0.20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = far; ctx.beginPath();
      ctx.moveTo(-dir*s*0.10, -s*0.20); ctx.lineTo(dir*s*0.34, -s*0.14);
      ctx.lineTo(dir*s*0.10, s*0.02); ctx.closePath(); ctx.fill();
      ctx.fillStyle = body; ctx.beginPath();
      ctx.moveTo(dir*s*0.34, -s*0.18); ctx.lineTo(dir*s*0.58, -s*0.08);
      ctx.lineTo(dir*s*0.52, s*0.10); ctx.lineTo(dir*s*0.36, s*0.08);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(dir*s*0.54, -s*0.10); ctx.lineTo(dir*s*0.78, -s*0.02);
      ctx.lineTo(dir*s*0.54, s*0.05); ctx.closePath(); ctx.fill();
      // warm rim on the sun side so birds separate from golden sky
      ctx.strokeStyle = `rgba(255,205,140,${0.5*faint})`;
      ctx.lineWidth = Math.max(0.8, s*0.07); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(dir*s*0.10, -s*0.08);
      ctx.lineTo(dir*s*0.52, tipY - s*0.20); ctx.lineTo(dir*s*1.05, tipY - s*0.02); ctx.stroke();
      ctx.restore();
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
  for (let i = 0; i < 11; i += 1) { // beacon lamps down both edges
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
    .filter(o => o.p && o.p.depth > 60 && !o.r.passed && o.p.depth < (o.r.mandatory ? 1100 : 430))
    .sort((a,b)=>((b.r===state.nextRing)-(a.r===state.nextRing))||a.p.depth-b.p.depth).slice(0,3).sort((a,b)=>b.p.depth-a.p.depth);
  for (const { r, p } of rings) {
    const active = state.nextRing === r;
    const rad = Math.min(96, Math.max(3, r.radius * p.s));
    if (r.passed) { ctx.globalAlpha = 0.18; }
    else if (!active && !r.mandatory) { ctx.globalAlpha = 0.16; }
    else if (!active) { ctx.globalAlpha = 0.34; }
    else ctx.globalAlpha = 1;
    if (active) { // light pillar so the one target reads at a glance
      const grad = ctx.createLinearGradient(0, p.y - rad * 4.4, 0, p.y + rad);
      grad.addColorStop(0, 'rgba(255,215,110,0)');
      grad.addColorStop(1, 'rgba(255,215,110,0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - rad * 0.16, p.y - rad * 4.4, rad * 0.32, rad * 5.4);
    }
    ctx.lineWidth = Math.max(1.4, rad * (active ? 0.17 : 0.07));
    ctx.strokeStyle = r.passed ? '#9db8a8' : RING_COLORS[r.category];
    if (!r.mandatory && !r.passed) ctx.setLineDash([rad * 0.34, rad * 0.22]); // optional = dashed
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rad, rad * 0.92, 0, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    if (active) { // inner highlight only on the one dominant target
      ctx.lineWidth = Math.max(1.2, rad * 0.05); ctx.strokeStyle = 'rgba(255,250,235,0.9)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, rad * 0.86, rad * 0.79, 0, 0, 7); ctx.stroke();
    }
    if (active && rad > 16 && rad < 95 && !r.passed) drawRingGlyph(ctx, r.category, p.x, p.y, rad);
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

// ---- The ornithopter, low rear chase view: a built machine, not a bird.
// Camera sits slightly above and behind, near aircraft altitude: the planform
// is foreshortened (VIEW_SQUASH) so fuselage/chord compress along the view
// axis, the fin stands upright over the tail post, and the wing reads as a
// dihedral band — rear three-quarter, never top-down.
const VIEW_SQUASH = 0.62;
// Proportions from human-powered aircraft (Snowbird): very long high-aspect
// wing, narrow tapered fuselage, pilot at pedals under a parasol wing,
// kingpost + bracing wires, tail surfaces on a slim tail post.
export function drawAircraft(ctx, w, h, f, craft, t, opts = {}) {
  const scale = opts.scale || Math.min(w, h) / 505;
  const cx = opts.x ?? w / 2, cy = opts.y ?? h * 0.615;
  const bank = opts.bank ?? f.bank;
  const pitch = f.pitch || 0;
  const buffet = f.buffet * Math.sin(t * 47) * 3;
  ctx.save();
  ctx.translate(cx + buffet, cy + Math.sin(t * 1.7) * 3 * scale - pitch * 12 * scale);
  ctx.rotate(bank * 0.55);
  ctx.scale(scale, scale * VIEW_SQUASH * (1 - Math.abs(pitch) * 0.07));
  const flap = f.wing === 'pedal' ? Math.sin(f.flapPhase * Math.PI * 2) : 0;
  const fold = f.wing === 'fold' ? 1 : 0;
  const span = 288 - fold * 138;                       // half wingspan
  const flex = Math.sin(t * 2.3) * 3 + (f.speed - 46) * 0.05; // gentle wing flex under load
  const tipY = -56 - flex + fold * 98 + flap * 58;    // dihedral / downstroke / feather sweep
  const hingeY = -46 - flex * 0.5 + fold * 42 + flap * 20;
  // tail first (nearest camera, low in frame), then wings, then fuselage
  drawTail(ctx, craft, f);
  for (const side of [-1, 1]) drawWing(ctx, side, span, hingeY, tipY, flap, fold, craft, f, t);
  ctx.save(); ctx.scale(1.02, 1); drawFuselage(ctx, craft, f, t); ctx.restore();
  drawRigging(ctx, span, hingeY, tipY, craft);
  ctx.restore();
  if (f.wing === 'fold' || f.speed > 66) drawSpeedLines(ctx, w, h, f, t);
}

// Wing geometry shared by membrane + rigging: root / hinge / tip stations.
function wingStations(side, span, hingeY, tipY, fold) {
  return {
    rootLE: [side * 20, -48], rootTE: [side * 24, 42],
    hingeLE: [side * span * 0.47, hingeY], hingeTE: [side * span * 0.47, hingeY + 74 - fold * 18],
    tipLE: [side * span, tipY], tipTE: [side * (span - 30 - fold * 34), tipY + 46 - fold * 10],
  };
}

function drawWing(ctx, side, span, hingeY, tipY, flap, fold, craft, f, t) {
  const s = wingStations(side, span, hingeY, tipY, fold);
  const panels = [
    { le0: s.rootLE, le1: s.hingeLE, te1: s.hingeTE, te0: s.rootTE, ribs: 6 },
    { le0: s.hingeLE, le1: s.tipLE, te1: s.tipTE, te0: s.hingeTE, ribs: 7 },
  ];
  for (const p of panels) {
    // cambered membrane: leading edge bowed, trailing edge scalloped rib to rib
    ctx.beginPath();
    ctx.moveTo(p.le0[0], p.le0[1]);
    ctx.quadraticCurveTo((p.le0[0] + p.le1[0]) / 2, (p.le0[1] + p.le1[1]) / 2 - 7, p.le1[0], p.le1[1]);
    ctx.quadraticCurveTo(p.te1[0] + side * 6, (p.le1[1] + p.te1[1]) / 2, p.te1[0], p.te1[1]);
    for (let i = p.ribs; i >= 1; i -= 1) {
      const a = i / p.ribs, b = (i - 1) / p.ribs;
      const ax = p.te0[0] + (p.te1[0] - p.te0[0]) * a, ay = p.te0[1] + (p.te1[1] - p.te0[1]) * a;
      const bx = p.te0[0] + (p.te1[0] - p.te0[0]) * b, by = p.te0[1] + (p.te1[1] - p.te0[1]) * b;
      ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - 5, bx, by);
    }
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, p.le0[1], 0, p.te0[1] + 26);
    wg.addColorStop(0, '#fff6dd'); wg.addColorStop(0.35, craft.membrane);
    wg.addColorStop(0.8, '#d9bd8a'); wg.addColorStop(1, '#b9925c');
    ctx.fillStyle = wg; ctx.fill();
    ctx.save(); ctx.clip();
    // rib shadows: soft bands of shade behind each rib station
    ctx.fillStyle = 'rgba(146,102,54,0.16)';
    for (let i = 1; i < p.ribs; i += 1) {
      const fr = i / p.ribs;
      const x = p.le0[0] + (p.le1[0] - p.le0[0]) * fr;
      ctx.fillRect(x - 5, Math.min(p.le0[1], p.le1[1]) - 8, 10, 130);
    }
    // warm translucency where sun strikes the outer panel
    const sun = ctx.createLinearGradient(p.le0[0], 0, p.le1[0], 0);
    sun.addColorStop(0, 'rgba(255,190,90,0)'); sun.addColorStop(1, 'rgba(255,190,90,0.20)');
    ctx.fillStyle = sun; ctx.fillRect(Math.min(p.le0[0], p.le1[0]), -110, Math.abs(p.le1[0] - p.le0[0]) + 8, 190);
    ctx.restore();
    ctx.strokeStyle = 'rgba(74,50,28,0.9)'; ctx.lineWidth = 2.6; ctx.stroke();
    // ribs: wooden battens from leading spar to trailing edge, slight camber bow
    ctx.strokeStyle = 'rgba(122,84,44,0.8)'; ctx.lineWidth = 2.2;
    for (let i = 1; i < p.ribs; i += 1) {
      const fr = i / p.ribs;
      const lx = p.le0[0] + (p.le1[0] - p.le0[0]) * fr, ly = p.le0[1] + (p.le1[1] - p.le0[1]) * fr;
      const tx = p.te0[0] + (p.te1[0] - p.te0[0]) * fr, ty = p.te0[1] + (p.te1[1] - p.te0[1]) * fr;
      ctx.beginPath(); ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo((lx + tx) / 2 + side * 3, (ly + ty) / 2 - 4, tx, ty); ctx.stroke();
    }
    // main spar line at ~30% chord + rear spar
    for (const fr of [0.3, 0.72]) {
      ctx.strokeStyle = fr < 0.5 ? 'rgba(90,58,30,0.85)' : 'rgba(122,84,44,0.5)';
      ctx.lineWidth = fr < 0.5 ? 3.4 : 2;
      ctx.beginPath();
      ctx.moveTo(p.le0[0] + (p.te0[0] - p.le0[0]) * fr, p.le0[1] + (p.te0[1] - p.le0[1]) * fr);
      ctx.lineTo(p.le1[0] + (p.te1[0] - p.le1[0]) * fr, p.le1[1] + (p.te1[1] - p.te1[1]) * fr);
      ctx.stroke();
    }
    // trim stripe along the leading edge spar
    ctx.strokeStyle = craft.trim; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.le0[0], p.le0[1]);
    ctx.quadraticCurveTo((p.le0[0] + p.le1[0]) / 2, (p.le0[1] + p.le1[1]) / 2 - 7, p.le1[0], p.le1[1]); ctx.stroke();
  }
  // brass hinge at mid-span: disc, bolt ring, drive link down to the crank cable
  const hx = s.hingeLE[0], hy = s.hingeLE[1] + 16;
  ctx.fillStyle = '#d9a84a'; ctx.strokeStyle = '#6e4f1c'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(hx, hy, 10, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8a6424';
  for (let i = 0; i < 5; i += 1) {
    const a = i / 5 * Math.PI * 2;
    ctx.beginPath(); ctx.arc(hx + Math.cos(a) * 6.4, hy + Math.sin(a) * 6.4, 1.7, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#fff0c0'; ctx.beginPath(); ctx.arc(hx - 3, hy - 3, 2.6, 0, 7); ctx.fill();
  // wingtip bow + navigation light
  ctx.strokeStyle = 'rgba(74,50,28,0.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.tipLE[0], s.tipLE[1]);
  ctx.quadraticCurveTo(s.tipLE[0] + side * 8, (s.tipLE[1] + s.tipTE[1]) / 2, s.tipTE[0], s.tipTE[1]); ctx.stroke();
  ctx.fillStyle = side < 0 ? '#ff5a4d' : '#5aff8a';
  ctx.beginPath(); ctx.arc(s.tipLE[0], s.tipLE[1] + 3, 4.6, 0, 7); ctx.fill();
  // torn membrane patch when damaged
  if (f.condition < 72 && side > 0) {
    ctx.fillStyle = 'rgba(60,44,30,0.88)';
    ctx.beginPath(); ctx.moveTo(150, -44); ctx.lineTo(202, -30); ctx.lineTo(184, 2); ctx.lineTo(140, -8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8d9a8'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawTail(ctx, craft, f) {
  // horizontal stabilizer + elevator on the slim tail post (nearest camera)
  const ty = 122, half = 98;
  ctx.beginPath();
  ctx.moveTo(-half, ty - 6);
  ctx.quadraticCurveTo(0, ty - 22, half, ty - 6);
  ctx.quadraticCurveTo(half + 4, ty + 12, half - 22, ty + 20);
  ctx.quadraticCurveTo(0, ty + 30, -half + 22, ty + 20);
  ctx.quadraticCurveTo(-half - 4, ty + 12, -half, ty - 6);
  ctx.closePath();
  const tg = ctx.createLinearGradient(0, ty - 22, 0, ty + 30);
  tg.addColorStop(0, '#fff3d6'); tg.addColorStop(0.6, craft.membrane); tg.addColorStop(1, '#c2a06e');
  ctx.fillStyle = tg; ctx.fill();
  ctx.strokeStyle = 'rgba(74,50,28,0.9)'; ctx.lineWidth = 2.6; ctx.stroke();
  // elevator hinge line + rib ticks
  ctx.strokeStyle = 'rgba(122,84,44,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-half + 16, ty + 10);
  ctx.quadraticCurveTo(0, ty + 20, half - 16, ty + 10); ctx.stroke();
  for (const x of [-72, -40, 40, 72]) {
    ctx.beginPath(); ctx.moveTo(x, ty - 12 + Math.abs(x) * 0.06); ctx.lineTo(x * 0.92, ty + 16); ctx.stroke();
  }
  ctx.strokeStyle = craft.trim; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-half, ty - 6);
  ctx.quadraticCurveTo(0, ty - 22, half, ty - 6); ctx.stroke();
}

function drawFuselage(ctx, craft, f, t) {
  // tapered wooden fuselage seen from above-behind: narrow nose far up-frame,
  // widest at cockpit/wing root, slim tail post toward camera.
  const body = ctx.createLinearGradient(-32, 0, 32, 0);
  body.addColorStop(0, '#5a3d22'); body.addColorStop(0.28, '#8a5f30');
  body.addColorStop(0.52, '#c89458'); body.addColorStop(0.78, '#8a5f30'); body.addColorStop(1, '#4a3018');
  ctx.beginPath();
  ctx.moveTo(0, -126);                                   // nose tip
  ctx.bezierCurveTo(20, -108, 32, -82, 34, -44);         // right flank to cockpit
  ctx.bezierCurveTo(35, -4, 24, 58, 10, 108);             // tapering tail post
  ctx.quadraticCurveTo(0, 120, -10, 108);
  ctx.bezierCurveTo(-24, 58, -35, -4, -34, -44);
  ctx.bezierCurveTo(-32, -82, -20, -108, 0, -126);
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(36,22,12,0.95)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save(); ctx.clip();
  // longerons converging nose->tail + fabric panel seams
  ctx.strokeStyle = 'rgba(30,18,10,0.5)'; ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 4, -146);
    ctx.bezierCurveTo(side * 20, -90, side * 24, -20, side * 7, 122); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 9, -138);
    ctx.bezierCurveTo(side * 27, -80, side * 28, 0, side * 11, 110); ctx.stroke();
  }
  for (const y of [-104, -76, 8, 44, 80, 108]) {
    const hw = 30 - Math.max(0, (y + 48)) * 0.13 - Math.max(0, (-76 - y)) * 0.22;
    ctx.beginPath(); ctx.moveTo(-hw, y); ctx.quadraticCurveTo(0, y + 8, hw, y); ctx.stroke();
  }
  // sunlit spine highlight
  const spine = ctx.createLinearGradient(-14, 0, 14, 0);
  spine.addColorStop(0, 'rgba(255,214,150,0)'); spine.addColorStop(0.5, 'rgba(255,214,150,0.35)');
  spine.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = spine; ctx.fillRect(-14, -152, 28, 284);
  ctx.restore();
  // brass fuselage bands
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 3.4;
  for (const [y, hw] of [[-96, 24], [52, 20]]) {
    ctx.beginPath(); ctx.moveTo(-hw, y); ctx.quadraticCurveTo(0, y + 7, hw, y); ctx.stroke();
  }
  // nose cap + pitot
  ctx.fillStyle = '#c9973f'; ctx.beginPath(); ctx.arc(0, -122, 5, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(52,40,30,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -126); ctx.lineTo(0, -152); ctx.stroke();

  // instrument panel ahead of cockpit: small, lit, three dials + vario lamp
  ctx.fillStyle = '#20160d';
  roundRect(ctx, -13, -92, 26, 11, 5); ctx.fill();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 1.6; roundRect(ctx, -13, -92, 26, 11, 5); ctx.stroke();
  const dials = [[-7.5, f.speed / 110], [0, (f.alt % 400) / 400], [7.5, f.heading / 360]];
  for (const [ox, fr] of dials) {
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(ox, -86.5, 2.1, 0, 7); ctx.fill();
    ctx.stroke();
    const a = -2.3 + fr * 4.6;
    ctx.strokeStyle = '#8a6424'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ox, -86.5); ctx.lineTo(ox + Math.cos(a) * 2.4, -86.5 + Math.sin(a) * 2.4); ctx.stroke();
  }
  ctx.fillStyle = f.vario > 0.2 ? '#5aff8a' : (f.vario < -2 ? '#ff5a4d' : '#ffd76e');
  ctx.beginPath(); ctx.arc(0, -82.5, 1.7, 0, 7); ctx.fill();

  // open cockpit: rim, pilot from behind-above, arms to stick, scarf streaming
  ctx.fillStyle = '#241708';
  ctx.beginPath(); ctx.ellipse(0, -38, 30, 24, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#8a6424'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -38, 30, 24, 0, 0, 7); ctx.stroke();
  // jacket back/shoulders: wide, saturated teal, warm rim on the sun side —
  // the human must read at thumbnail against the dark fuselage
  ctx.fillStyle = '#177e8f';
  ctx.beginPath(); ctx.ellipse(0, -33, 31, 24, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.85)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(0, -33, 31, 24, 0, Math.PI * 0.95, Math.PI * 1.62); ctx.stroke();
  ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 9; // arms forward to the stick
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 20, -36);
    ctx.quadraticCurveTo(side * 27, -52, side * 10, -64); ctx.stroke();
  }
  ctx.fillStyle = '#e3b878'; // warm leather helmet, big, reads at thumbnail
  ctx.beginPath(); ctx.arc(0, -63, 18.5, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(60,36,18,0.9)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(0, -63, 18.5, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(76,48,24,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-18, -66); ctx.quadraticCurveTo(0, -58, 18, -66); ctx.stroke();
  ctx.fillStyle = '#c9973f'; // goggle strap buckle at back of helmet
  ctx.fillRect(-5, -70, 10, 6);
  ctx.strokeStyle = '#e2543a'; ctx.lineWidth = 6; // scarf streaming in slipstream
  ctx.beginPath(); ctx.moveTo(10, -42);
  ctx.bezierCurveTo(26, -40 + Math.sin(t * 7) * 4, 38, -26 + Math.sin(t * 7 + 1) * 6, 52, -14 + Math.sin(t * 7 + 2) * 7);
  ctx.stroke();

  // pedal crank + legs working, visible below wing trailing edge
  const crank = f.wing === 'pedal' ? f.flapPhase * Math.PI * 2 : 0.6;
  ctx.strokeStyle = '#24303a'; ctx.lineWidth = 8; ctx.lineCap = 'round'; // trouser legs pedalling
  for (const side of [-1, 1]) {
    const px = side * 22, py = 28 + Math.sin(crank + (side > 0 ? 0 : Math.PI)) * 14;
    ctx.beginPath(); ctx.moveTo(side * 15, -14); ctx.quadraticCurveTo(side * 28, 6, px, py); ctx.stroke();
    ctx.fillStyle = '#14100a'; ctx.fillRect(px - 11, py - 4.5, 22, 9); // boot on pedal
  }
  ctx.fillStyle = '#d9a84a'; ctx.strokeStyle = '#6e4f1c'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 28, 8.5, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff0c0'; ctx.beginPath(); ctx.arc(-3, 23, 2.6, 0, 7); ctx.fill();

  // vertical fin + rudder standing upright over the tail post (rear view:
  // the blade rises up-screen from the tail, it does not lie along the body)
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.bezierCurveTo(9, 42, 11, 80, 9, 124);
  ctx.quadraticCurveTo(0, 132, -9, 124);
  ctx.bezierCurveTo(-11, 80, -9, 42, 0, 16);
  ctx.closePath();
  const fg = ctx.createLinearGradient(-16, 0, 16, 0);
  fg.addColorStop(0, '#8a6424'); fg.addColorStop(0.5, craft.trim); fg.addColorStop(1, '#7a4a26');
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(40,26,16,0.9)'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(40,26,16,0.65)'; ctx.lineWidth = 2; // rudder hinge
  ctx.beginPath(); ctx.moveTo(0, 26); ctx.quadraticCurveTo(3, 80, 2, 126); ctx.stroke();

  // landing skids splayed on struts
  ctx.strokeStyle = '#4c3822'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 16, 44); ctx.lineTo(side * 34, 82); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 34, 66);
    ctx.quadraticCurveTo(side * 36, 96, side * 22, 102); ctx.stroke();
  }
}

function drawRigging(ctx, span, hingeY, tipY, craft) {
  // kingpost above wing centre + bracing wires: the built-machine signature
  ctx.strokeStyle = '#4c3822'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, -94); ctx.stroke();
  ctx.fillStyle = '#d9a84a'; ctx.beginPath(); ctx.arc(0, -94, 4.6, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,32,24,0.78)'; ctx.lineWidth = 1.7;
  for (const side of [-1, 1]) {
    const s = wingStations(side, span, hingeY, tipY, 0);
    ctx.beginPath(); ctx.moveTo(0, -92); ctx.lineTo(s.hingeLE[0], s.hingeLE[1] + 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -92); ctx.lineTo(s.tipLE[0] - side * 14, s.tipLE[1] + 6); ctx.stroke();
    // landing wires from lower longerons up to hinge + rear spar
    ctx.beginPath(); ctx.moveTo(side * 12, 52); ctx.lineTo(s.hingeTE[0], s.hingeTE[1] - 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 10, -20); ctx.lineTo(s.tipTE[0], s.tipTE[1] - 4); ctx.stroke();
    // cabane struts fuselage -> wing centre section
    ctx.strokeStyle = 'rgba(76,56,34,0.95)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(side * 24, -34); ctx.lineTo(side * 30, -62); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,32,24,0.78)'; ctx.lineWidth = 1.7;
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
