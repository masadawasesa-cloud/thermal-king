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
  for (const { isl, d } of sorted) if (d < 5200) drawIsland(ctx, cam, isl, d, t);
  drawThermals(ctx, cam, leg, state, t);
  drawLandingStrip(ctx, cam, leg, t);
  drawRings(ctx, cam, state, t);
  if (leg.id === 3) drawRain(ctx, cam, t);
}

function drawClouds(ctx, cam, t) {
  ctx.save();
  for (let i = 0; i < 6; i += 1) {
    const x = ((seeded(i + 3) * 1.3 + t * 0.002 * (i % 3 + 1)) % 1.3 - 0.15) * cam.w;
    const y = cam.horizon * (0.16 + seeded(i + 9) * 0.55);
    const s = cam.h * (0.028 + seeded(i + 20) * 0.04);
    ctx.fillStyle = 'rgba(255,250,238,0.5)';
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

const KIND = {
  volcano:{ lit:'#c98a4b', mid:'#8a5a3c', shade:'#4c3a44', veg:'#5d7a3a' },
  spire:  { lit:'#d9b078', mid:'#a97e52', shade:'#5b4a58', veg:'#6b8a44' },
  atoll:  { lit:'#eed9a4', mid:'#d9bd7e', shade:'#a98d5c', veg:'#4e8a5a' },
  basalt: { lit:'#b8a88e', mid:'#77685e', shade:'#3e3a4a', veg:'#55703e' },
  reef:   { lit:'#e8d29a', mid:'#c2a468', shade:'#8a744e', veg:'#3f7d52' },
  green:  { lit:'#a8b96a', mid:'#6d8a44', shade:'#3d5a3a', veg:'#2f6b3a' },
  twin:   { lit:'#cfa76a', mid:'#94744e', shade:'#50425a', veg:'#5d7a3a' },
};


function drawIsland(ctx, cam, isl, dist, t) {
  const seed = hash(isl.id), cols = KIND[isl.kind];
  const haze = Math.min(0.6, Math.max(0, (dist - 1600) / 4800));
  ctx.save(); ctx.globalAlpha = 1 - haze * 0.65;
  // shallows + sand as irregular rings (not circles): radius modulated by angle harmonics
  for (const [mul, col] of [[1.45,'rgba(110,224,205,0.50)'],[1.22,'rgba(150,232,214,0.55)'],[1.06,'#ecd49e']]) {
    const pts=[];
    for(let i=0;i<28;i++){const a=i/28*Math.PI*2;
      const rr=isl.r*mul*(0.86+0.16*Math.sin(a*3+seed)+0.10*Math.sin(a*5+seed*2));
      const q=project(cam,isl.x+Math.cos(a)*rr,0,isl.z+Math.sin(a)*rr*0.92); if(q)pts.push(q);}
    poly(ctx,pts,col);
  }
  // ridge profile: several summits along a spine, never one peak -> no pyramid
  const spineAng = (seed % 628) / 100;
  const sx = Math.cos(spineAng), sz = Math.sin(spineAng);
  const summits = isl.kind==='atoll' ? 3 : 5;
  const ridge=[];
  for(let i=0;i<summits;i++){
    const fr=summits===1?0:(i/(summits-1)-0.5);
    const prof = isl.kind==='atoll' ? 0.22+0.18*Math.sin(i*2.1+seed)
      : Math.max(0.35, 1-Math.abs(fr)*1.15) * (0.78+seeded(seed+i*7)*0.38);
    ridge.push([isl.x+sx*fr*isl.r*1.15, isl.h*prof, isl.z+sz*fr*isl.r*1.15]);
  }
  // base footprint points front/back of spine
  const N=22, base=[];
  for(let i=0;i<N;i++){const a=i/N*Math.PI*2;
    const rr=isl.r*(0.80+0.22*Math.sin(a*3+seed)+0.12*Math.sin(a*7+seed));
    base.push([isl.x+Math.cos(a)*rr, isl.z+Math.sin(a)*rr*0.9, a]);}
  // facets: each base segment to nearest ridge summit, banded strata by height
  const bands=[[0,0.30,cols.shade],[0.30,0.55,cols.mid],[0.55,0.80,cols.lit],[0.80,1.01,cols.veg]];
  for(let i=0;i<N;i++){
    const [x1,z1,a1]=base[i],[x2,z2]=base[(i+1)%N];
    // nearest summit by angle along spine
    let best=ridge[0],bd=1e18;
    for(const r of ridge){const d=(r[0]-x1)**2+(r[2]-z1)**2; if(d<bd){bd=d;best=r;}}
    const sun=Math.cos(a1+2.2);
    for(const [f0,f1] of bands){
      const q1=project(cam,x1+(best[0]-x1)*f0,best[1]*f0,z1+(best[2]-z1)*f0);
      const q2=project(cam,x2+(best[0]-x2)*f0,best[1]*f0,z2+(best[2]-z2)*f0);
      const q3=project(cam,x2+(best[0]-x2)*f1,best[1]*f1,z2+(best[2]-z2)*f1);
      const q4=project(cam,x1+(best[0]-x1)*f1,best[1]*f1,z1+(best[2]-z1)*f1);
      if(!q1||!q2||!q3||!q4) continue;
      let col = f1>0.8? cols.veg : (sun>0.35?cols.lit:(sun>-0.3?cols.mid:cols.shade));
      if(f0===0.30) col = sun>0? cols.mid: cols.shade; // strata shadow band
      poly(ctx,[q1,q2,q3,q4],col);
    }
    // cliff strata lines
    if(dist<2800 && seeded(seed+i)>0.35){
      ctx.strokeStyle='rgba(52,38,34,0.35)'; ctx.lineWidth=1.6;
      for(const fr of [0.32,0.56]){
        const q1=project(cam,x1+(best[0]-x1)*fr,best[1]*fr,z1+(best[2]-z1)*fr);
        const q2=project(cam,x2+(best[0]-x2)*fr,best[1]*fr,z2+(best[2]-z2)*fr);
        if(q1&&q2){ctx.beginPath();ctx.moveTo(q1.x,q1.y);ctx.lineTo(q2.x,q2.y);ctx.stroke();}
      }
    }
    // clustered trees on lower lit slopes
    if(sun>-0.1 && dist<2400 && seeded(seed+i*3)>0.5){
      ctx.fillStyle=cols.veg;
      for(let k=0;k<4;k++){const fr=0.18+seeded(seed+i*11+k)*0.4;
        const q=project(cam,x1+(best[0]-x1)*fr,best[1]*fr,z1+(best[2]-z1)*fr);
        if(!q)continue; const ts=Math.max(2,30*q.s);
        ctx.beginPath();ctx.moveTo(q.x,q.y-ts);ctx.lineTo(q.x-ts*0.5,q.y);ctx.lineTo(q.x+ts*0.5,q.y);ctx.closePath();ctx.fill();}
    }
  }
  // ridge crest highlight
  ctx.strokeStyle='rgba(255,240,200,0.55)'; ctx.lineWidth=2; ctx.beginPath(); let st=false;
  for(const r of ridge){const q=project(cam,r[0],r[1],r[2]); if(!q){st=false;continue;}
    if(!st){ctx.moveTo(q.x,q.y);st=true;}else ctx.lineTo(q.x,q.y);}
  ctx.stroke();
  if(isl.kind==='volcano'){
    const top=ridge[Math.floor(ridge.length/2)], q=project(cam,top[0],top[1],top[2]);
    if(q){ctx.fillStyle='#ff8a3d';ctx.beginPath();ctx.ellipse(q.x,q.y,Math.max(3,30*q.s),Math.max(1.5,9*q.s),0,0,7);ctx.fill();
      ctx.fillStyle='rgba(240,238,235,0.5)';
      for(let k=0;k<4;k++){ctx.beginPath();ctx.ellipse(q.x+k*20*q.s+Math.sin(t*0.4+k)*4,q.y-(24+k*28)*q.s,(18+k*12)*q.s,(11+k*6)*q.s,0,0,7);ctx.fill();}}
  }
  if(isl.id==='gullspire'||isl.id==='lanternreef') drawLighthouse(ctx,cam,isl,t);
  ctx.restore();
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
    ctx.fillStyle = `rgba(255,252,244,${0.85 * faint + 0.15})`;
    const cs = Math.min(150, th.r * top.s * 1.15);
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
    ctx.fillStyle = craft.membrane; ctx.fill();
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
