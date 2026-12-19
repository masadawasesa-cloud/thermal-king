// THERMAL KING content data — the single source of truth for every shouted number:
// 12 charted islands, 3 playable flight legs, 8 selectable ornithopters
// (3 handling profiles, liveries labelled honestly), 96 working rings (32 per leg,
// grouped speed / thermal / approach, mandatory and optional marked in the data).

export const ISLANDS = [
  // id, name, map x/y (campaign atlas), world x/z, radius m, height m, kind
  { id:'emberfall',   name:'Emberfall',    mx:150, my:470, x:-520, z:-300, r:430, h:210, kind:'volcano' },
  { id:'gullspire',   name:'Gullspire',    mx:300, my:360, x: 560, z:-1500, r:300, h:260, kind:'spire' },
  { id:'saltmother',  name:'Saltmother',   mx:430, my:500, x:-700, z:-2600, r:520, h:90,  kind:'atoll' },
  { id:'vexhollow',   name:'Vex Hollow',   mx:250, my:230, x: 900, z:-3300, r:380, h:300, kind:'basalt' },
  { id:'lanternreef', name:'Lantern Reef', mx:560, my:330, x:-350, z:-4200, r:340, h:70,  kind:'reef' },
  { id:'ashencrown',  name:'Ashen Crown',  mx:700, my:480, x: 750, z:-5000, r:460, h:320, kind:'volcano' },
  { id:'windmarket',  name:'Windmarket',   mx:820, my:350, x:-900, z:-5800, r:360, h:120, kind:'green' },
  { id:'thetwins',    name:'The Twins',    mx:640, my:210, x: 500, z:-6600, r:400, h:280, kind:'twin' },
  { id:'glasswater',  name:'Glasswater',   mx:470, my:120, x:-600, z:-7400, r:420, h:60,  kind:'atoll' },
  { id:'stormgate',   name:'Stormgate',    mx:830, my:160, x: 350, z:-8200, r:480, h:240, kind:'basalt' },
  { id:'kingsroost',  name:'Kingsroost',   mx:980, my:300, x:1500, z:-7000, r:380, h:340, kind:'spire' },
  { id:'throne',      name:'Thermal Throne', mx:1010, my:90, x:1400, z:-9000, r:520, h:380, kind:'volcano' },
];

// Three handling profiles. Eight craft map onto them; same-profile craft are
// liveries (cosmetic variants) and the hangar says so in plain words.
export const PROFILES = {
  lift:  { label:'LIFT profile',  stall:22, cruise:36, vne:78, sink:0.75, turn:1.15, pedal:1.35, tough:0.85,
           blurb:'Slow, floaty, centers thermals easily. Low top speed.' },
  swift: { label:'SWIFT profile', stall:27, cruise:46, vne:96, sink:1.05, turn:0.95, pedal:0.95, tough:0.8,
           blurb:'Fast dives and cruise. Sinks more, strains sooner.' },
  stout: { label:'STOUT profile', stall:25, cruise:40, vne:86, sink:0.95, turn:0.82, pedal:1.1, tough:1.5,
           blurb:'Tough wings, steady landing. Turns wide.' },
};

export const CRAFT = [
  { id:'ember-fox',    name:'Ember Fox',    profile:'lift',  hull:'#7a4a26', membrane:'#f3e2bb', trim:'#e2703a', note:'LIFT profile' },
  { id:'paper-heron',  name:'Paper Heron',  profile:'lift',  hull:'#5d6b73', membrane:'#f7f3e4', trim:'#3e7d8c', note:'LIFT livery' },
  { id:'moth-lantern', name:'Moth Lantern', profile:'lift',  hull:'#4c3a5e', membrane:'#e8d9a8', trim:'#ffc94d', note:'LIFT livery' },
  { id:'storm-swift',  name:'Storm Swift',  profile:'swift', hull:'#274156', membrane:'#dfe9e4', trim:'#e23b3b', note:'SWIFT profile' },
  { id:'ash-dart',     name:'Ash Dart',     profile:'swift', hull:'#3a3a40', membrane:'#e6ddcb', trim:'#f0a13c', note:'SWIFT livery' },
  { id:'gull-runner',  name:'Gull Runner',  profile:'swift', hull:'#e8e2d2', membrane:'#fbf7ea', trim:'#146b6b', note:'SWIFT livery' },
  { id:'oak-barge',    name:'Oak Barge',    profile:'stout', hull:'#5e4020', membrane:'#ecd9ae', trim:'#7d9b4a', note:'STOUT profile' },
  { id:'king-crown',   name:'King Crown',   profile:'stout', hull:'#6b4a1f', membrane:'#f6e7bd', trim:'#d4a017', note:'STOUT livery' },
];

// Route splines: S-shaped sea channels between the islands. z runs north (negative).
// Each leg: spawn, waypoints the rings hang on, thermals, wind, landing strip.
export const LEGS = [
  {
    id:1, name:'LEG 1 · EMBERFALL NARROWS', from:'Emberfall', to:'Gullspire',
    objective:'Learn the trade: dive for speed, center the wide thermal, land at Gullspire.',
    spawn:{ x:0, z:420, alt:300, heading:0, speed:42 },
    wind:{ dir:250, kt:4 }, weather:'golden afternoon', startDamage:0,
    thermalHelp:'ribbon', // wide, stable, ribbon + birds + vario
    points:[[0,180],[-140,-160],[150,-520],[-180,-900],[120,-1280],[-60,-1620],[180,-1960],[40,-2280]],
    altBand:[300,265,330,285,360,300,250,215],
    thermals:[{ x:150, z:-520, r:150, lift:4.3, drift:0 }, { x:-60, z:-1620, r:140, lift:4.1, drift:0 }],
    landing:{ x:40, z:-2520, heading:0, name:'GULLSPIRE STRIP' },
  },
  {
    id:2, name:'LEG 2 · SALTMOTHER LIFTLINE', from:'Saltmother', to:'Lantern Reef',
    objective:'The lift drifts downwind. Read the ribbon lean, chase the core, not the cloud.',
    spawn:{ x:-80, z:-2050, alt:320, heading:0, speed:42 },
    wind:{ dir:270, kt:11 }, weather:'bright lagoon haze', startDamage:0,
    thermalHelp:'leaning ribbon',
    points:[[-80,-2280],[180,-2620],[-220,-2980],[160,-3340],[-160,-3700],[200,-4040],[-40,-4380],[120,-4700]],
    altBand:[320,290,370,300,380,310,260,220],
    thermals:[{ x:-220, z:-2980, r:125, lift:4.3, drift:1 }, { x:-160, z:-3700, r:110, lift:4.2, drift:1 },
              { x:200, z:-4040, r:100, lift:4.1, drift:1 }],
    landing:{ x:120, z:-4940, heading:0, name:'LANTERN REEF STRIP' },
  },
  {
    id:3, name:'LEG 3 · STORMGATE RETURN', from:'Ashen Crown', to:'Stormgate',
    objective:'Crosswind, a tired wing, faint lift. Land now — or one more circle?',
    spawn:{ x:60, z:-4550, alt:340, heading:0, speed:44 },
    wind:{ dir:300, kt:17 }, weather:'storm light, rain streaks', startDamage:22,
    thermalHelp:'birds and cloud only',
    points:[[60,-4800],[-240,-5160],[220,-5520],[-200,-5880],[240,-6240],[-120,-6600],[180,-6940],[60,-7260]],
    altBand:[340,300,385,310,390,320,270,225],
    thermals:[{ x:220, z:-5520, r:118, lift:4.4, drift:1 }, { x:240, z:-6240, r:104, lift:4.3, drift:1 }],
    landing:{ x:60, z:-7500, heading:0, name:'STORMGATE STRIP' },
  },
];

const RING_NAMES = {
  speed:['First Ember','Widow’s Arch','Sluice Gate','King’s Throat','Needle Eye','Salt Run',
         'Gull Cut','Basalt Slot','Wind Door','Cinder Gap','Low Lantern','Final Rush'],
  thermal:['Warm Stair','Bird Circle','Rising Room','Sun Pocket','Lift Gate','Cloud Foot',
           'Thermal Crown','Slow Elevator','Gold Column','Center Mark'],
  approach:['Harbor Mouth','Strip Light','Home Beacon','Last Turn','Quiet Air','Touchdown Gate',
            'Crosswind Mark','Final Pair A','Final Pair B','Strip Threshold'],
};

// Deterministic ring manifest: 32 per leg = 12 speed + 10 thermal + 10 approach.
// 12 are mandatory ROUTE rings in sequence; 20 are optional BONUS rings.
export function buildRings(leg) {
  const rings = [];
  const pts = leg.points;
  const seg = (i) => {
    const a = pts[Math.min(i, pts.length - 1)], b = pts[Math.min(i + 1, pts.length - 1)];
    return [a, b];
  };
  let n = 0;
  const push = (category, idx, x, z, alt, mandatory, radius) => {
    rings.push({
      ringId:`L${leg.id}-${category}-${idx + 1}`, legId:leg.id, category,
      name:RING_NAMES[category][idx], x, z, alt, mandatory, radius,
      passed:false, clean:false, seq: mandatory ? rings.filter(r => r.mandatory).length : -1,
    });
    n += 1;
  };
  // speed rings: low, on the S-curve, alternating offset — dive to reach them fast
  for (let i = 0; i < 12; i += 1) {
    const t = (i / 11) * 0.84, fi = t * (pts.length - 1), i0 = Math.floor(fi), fr = fi - i0;
    const [a, b] = seg(i0);
    const x = a[0] + (b[0] - a[0]) * fr + (i % 2 ? 55 : -55);
    const z = a[1] + (b[1] - a[1]) * fr - 40;
    const alt = Math.min(288, leg.altBand[Math.min(i0, leg.altBand.length - 1)] - 45 + (i % 3) * 12);
    push('speed', i, x, z, alt, i % 3 === 0, 34);
  }
  // thermal rings: high, centered over/near the leg thermals — climb to reach them
  for (let i = 0; i < 10; i += 1) {
    const th = leg.thermals[i % leg.thermals.length];
    const ang = i * 2.4, rad = 30 + (i % 3) * 28;
    push('thermal', i, th.x + Math.cos(ang) * rad, th.z + Math.sin(ang) * rad,
         332 + (i % 4) * 22, i % 3 === 0, 40);
  }
  // approach rings: a descending ladder into the landing strip
  for (let i = 0; i < 10; i += 1) {
    const t = i / 9;
    const x = leg.landing.x + Math.sin(t * 4.2) * 90 * (1 - t);
    const z = leg.landing.z + 540 - t * 480;
    const alt = 235 - t * 175;
    push('approach', i, x, z, alt, i % 2 === 0 || i === 9, 36 - t * 8);
  }
  // Route order runs north along the channel: mandatory rings sequence by z,
  // so speed/thermal/approach interleave as the pilot meets them.
  rings.filter(r => r.mandatory).sort((a, b) => b.z - a.z)
    .forEach((r, i) => { r.seq = i; });
  return rings; // exactly 32
}

export function validateContent() {
  const legs = LEGS.map(l => buildRings(l));
  return {
    islands: ISLANDS.length, legs: LEGS.length, craft: CRAFT.length,
    profiles: Object.keys(PROFILES).length,
    ringsPerLeg: legs.map(r => r.length),
    ringsTotal: legs.reduce((s, r) => s + r.length, 0),
    mandatoryPerLeg: legs.map(r => r.filter(x => x.mandatory).length),
    categories: legs.map(r => ({
      speed: r.filter(x => x.category === 'speed').length,
      thermal: r.filter(x => x.category === 'thermal').length,
      approach: r.filter(x => x.category === 'approach').length,
    })),
    uniqueRingIds: new Set(legs.flat().map(r => r.ringId)).size,
  };
}
