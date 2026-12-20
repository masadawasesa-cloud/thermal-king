// THERMAL KING content data, rebuilt in this recorded session from the
// adopted source design (credit: sana's THERMAL_KING package, supplied by
// Denny 20 Dec 2026). Every shouted number lives here and is validated
// below: 12 charted islands, 3 playable legs, 8 selectable ornithopters
// on 3 handling profiles (same-profile craft are liveries, labelled so),
// and 96 working rings — 32 per leg, 8 mandatory route gates plus 24
// optional bonus rings, each named with a category and a pass rule.

export const ISLANDS = [
  { id: 'emberfall', name: 'Emberfall', role: 'Basalt narrows', mx: 148, my: 500, x: -520, z: -300, r: 430, h: 210, kind: 'volcano' },
  { id: 'gullspire', name: 'Gullspire', role: 'Beacon isle', mx: 296, my: 415, x: 560, z: -1500, r: 300, h: 260, kind: 'spire' },
  { id: 'saltmother', name: 'Saltmother', role: 'Lagoon shelf', mx: 433, my: 537, x: -700, z: -2600, r: 520, h: 90, kind: 'atoll' },
  { id: 'vexhollow', name: 'Vex Hollow', role: 'Basalt headland', mx: 239, my: 293, x: 900, z: -3300, r: 380, h: 300, kind: 'basalt' },
  { id: 'lanternreef', name: 'Lantern Reef', role: 'Reef atoll', mx: 536, my: 378, x: -350, z: -4200, r: 340, h: 70, kind: 'reef' },
  { id: 'ashencrown', name: 'Ashen Crown', role: 'High basalt crown', mx: 695, my: 500, x: 750, z: -5000, r: 460, h: 320, kind: 'volcano' },
  { id: 'windmarket', name: 'Windmarket', role: 'Warm green shelf', mx: 775, my: 384, x: -900, z: -5800, r: 360, h: 120, kind: 'green' },
  { id: 'thetwins', name: 'The Twins', role: 'Twin basalt peaks', mx: 616, my: 268, x: 500, z: -6600, r: 400, h: 280, kind: 'twin' },
  { id: 'glasswater', name: 'Glasswater', role: 'Outer atoll', mx: 467, my: 189, x: -600, z: -7400, r: 420, h: 60, kind: 'atoll' },
  { id: 'stormgate', name: 'Stormgate', role: 'Beacon runway', mx: 787, my: 207, x: 350, z: -8200, r: 480, h: 240, kind: 'basalt' },
  { id: 'kingsroost', name: 'Kingsroost', role: 'Outer spire', mx: 855, my: 329, x: 1500, z: -7000, r: 380, h: 340, kind: 'spire' },
  { id: 'throne', name: 'Thermal Throne', role: 'Northern volcano', mx: 844, my: 134, x: 1400, z: -9000, r: 520, h: 380, kind: 'volcano' },
];

// Three handling profiles, honest human-powered numbers: cruise in the
// thirties-to-forties km/h, stall in the twenties, VNE under 100.
export const PROFILES = {
  lift: {
    id: 'lift', label: 'LIFT', summary: 'Thermal-minded · calm turning',
    stall: 29, cruise: 38, vne: 86, sink: 0.55, turn: 1.12, pedal: 1.3, tough: 0.9,
    blurb: 'Slow, floaty, centers thermals easily. Low top speed.',
  },
  swift: {
    id: 'swift', label: 'SWIFT', summary: 'Fast dive · tighter energy budget',
    stall: 31, cruise: 44, vne: 94, sink: 0.75, turn: 0.98, pedal: 0.95, tough: 0.8,
    blurb: 'Fast dives and cruise. Sinks more, strains sooner.',
  },
  stout: {
    id: 'stout', label: 'STOUT', summary: 'Steady approach · tougher frame',
    stall: 28, cruise: 40, vne: 82, sink: 0.68, turn: 0.85, pedal: 1.08, tough: 1.45,
    blurb: 'Tough wings, steady landing. Turns wide.',
  },
};

// Eight selectable ornithopters. Craft sharing a profile are liveries and
// the hangar says so in plain words — no invented per-variant stats.
export const CRAFT = [
  { id: 'emberwing', name: 'Emberwing', profile: 'lift', trimName: 'Copper dawn', hull: '#6e4526', membrane: '#f2ddb1', trim: '#d9a45f', note: 'LIFT PROFILE', short: 'A broad thermal sail with a warm copper frame.' },
  { id: 'tideglass', name: 'Tideglass', profile: 'lift', trimName: 'Sea-glass', hull: '#354c4b', membrane: '#d9ede0', trim: '#75bdb5', note: 'LIFT LIVERY', short: 'Pale membrane and teal ribs; same Lift handling.' },
  { id: 'cloudloom', name: 'Cloudloom', profile: 'lift', trimName: 'Ivory weave', hull: '#5c5341', membrane: '#fbf1d6', trim: '#d9d0b3', note: 'LIFT LIVERY', short: 'A quiet ivory trim for patient circles.' },
  { id: 'windneedle', name: 'Windneedle', profile: 'swift', trimName: 'Saffron stitch', hull: '#5a432d', membrane: '#f8e7b9', trim: '#e1b34f', note: 'SWIFT LIVERY', short: 'Lean struts and a bright leading edge; Swift profile.' },
  { id: 'dawnrunner', name: 'Dawnrunner', profile: 'swift', trimName: 'Carmine spar', hull: '#4d3434', membrane: '#f0d8bc', trim: '#bd6b55', note: 'SWIFT LIVERY', short: 'A quick-cruising livery for committed lines.' },
  { id: 'reedskipper', name: 'Reedskipper', profile: 'swift', trimName: 'Moss thread', hull: '#3e4938', membrane: '#e3e4c8', trim: '#8aa376', note: 'SWIFT LIVERY', short: 'Light, spare, and mapped to Swift handling.' },
  { id: 'basalt-ward', name: 'Basalt Ward', profile: 'stout', trimName: 'Slate bracing', hull: '#323a40', membrane: '#d3d9ce', trim: '#768892', note: 'STOUT LIVERY', short: 'Dark spar sleeves; Stout frame and landing feel.' },
  { id: 'stormwright', name: 'Stormwright', profile: 'stout', trimName: 'Beacon gold', hull: '#5a4530', membrane: '#f4e2bb', trim: '#e5b363', note: 'STOUT LIVERY', short: 'Warm beacon panels over the Stout profile.' },
];

// Route splines: S-shaped sea channels between the islands. z runs north
// (negative). Each leg carries spawn, ring waypoints, thermals, wind and
// a landing strip, plus the mission text the HUD and atlas shout.
export const LEGS = [
  {
    id: 1, key: 'emberfall', number: '01', name: 'EMBERFALL NARROWS',
    title: 'Emberfall Narrows', from: 'Emberfall', to: 'Gullspire',
    weather: 'golden afternoon', windLabel: 'WIND 2 KT',
    objective: 'Learn the trade: dive for speed, center the wide thermal, land at Gullspire.',
    skill: 'LEARN · Find and center a broad thermal',
    spawn: { x: 0, z: 420, alt: 300, heading: 0, speed: 42 },
    wind: { dir: 250, kt: 2 }, startDamage: 0, thermalHelp: 'ribbon',
    points: [[0, 180], [-140, -160], [150, -520], [-180, -900], [120, -1280], [-60, -1620], [180, -1960], [40, -2280]],
    altBand: [300, 265, 330, 285, 360, 300, 250, 215],
    thermals: [{ x: 150, z: -520, r: 150, lift: 4.3, drift: 0 }, { x: -60, z: -1620, r: 140, lift: 4.1, drift: 0 }],
    landing: { x: 40, z: -2520, heading: 0, name: 'GULLSPIRE STRIP' },
  },
  {
    id: 2, key: 'saltmother', number: '02', name: 'SALTMOTHER LIFTLINE',
    title: 'Saltmother Liftline', from: 'Saltmother', to: 'Lantern Reef',
    weather: 'salt haze', windLabel: 'WIND 6 KT',
    objective: 'The lift drifts downwind. Read the ribbon lean, chase the core, not the cloud.',
    skill: 'LEARN · Follow drift, not the old centre',
    spawn: { x: -80, z: -2050, alt: 320, heading: 0, speed: 42 },
    wind: { dir: 270, kt: 6 }, startDamage: 0, thermalHelp: 'drift',
    points: [[-80, -2280], [180, -2620], [-220, -2980], [160, -3340], [-160, -3700], [200, -4040], [-40, -4380], [120, -4700]],
    altBand: [320, 285, 345, 300, 365, 315, 265, 225],
    thermals: [
      { x: -220, z: -2980, r: 125, lift: 4.3, drift: 1 },
      { x: -160, z: -3700, r: 110, lift: 4.2, drift: 1 },
      { x: 200, z: -4040, r: 100, lift: 4.1, drift: 1 },
    ],
    landing: { x: 120, z: -4940, heading: 0, name: 'LANTERN REEF STRIP' },
  },
  {
    id: 3, key: 'stormgate', number: '03', name: 'STORMGATE RETURN',
    title: 'Stormgate Return', from: 'Ashen Crown', to: 'Stormgate',
    weather: 'crosswind gusts', windLabel: 'WIND 9 KT',
    objective: 'A tired airframe and a hard crosswind make the homeward line count. Land intact.',
    skill: 'TEST · Crosswind, condition & touchdown',
    spawn: { x: 60, z: -4550, alt: 340, heading: 0, speed: 44 },
    wind: { dir: 300, kt: 9 }, startDamage: 24, thermalHelp: 'faint',
    points: [[60, -4800], [-240, -5160], [220, -5520], [-200, -5880], [240, -6240], [-120, -6600], [180, -6940], [60, -7260]],
    altBand: [340, 300, 355, 310, 370, 320, 270, 230],
    thermals: [{ x: 220, z: -5520, r: 118, lift: 4.4, drift: 1 }, { x: 240, z: -6240, r: 104, lift: 4.3, drift: 1 }],
    landing: { x: 60, z: -7500, heading: 0, name: 'STORMGATE STRIP' },
  },
];

const ROUTE_NAMES = [
  'First Ember', 'Narrows Gate', 'Warm Stair', 'Cliff Turn', 'High Ribbon',
  'Second Thermal', 'Beacon Line', 'Touchdown Gate',
];
const BONUS_NAMES = [
  'Salt Kiss', 'Gull Loop', 'Copper Drift', 'Low Sun', 'Reef Spark',
  'Wing Tip', 'Quiet Core', 'Sea Glass', 'Amber Turn', 'Cloud Edge',
  'Basalt Song', 'Tailwind', 'Pale Lift', 'Harbour Light', 'Spare Height',
  'Ribbon End', 'Calm Pocket', 'Far Beacon', 'Dawn Thread', 'High Gull',
  'Warm Stone', 'Crosswind', 'Last Circle', 'Home Shelf',
];
const CATEGORIES = ['speed', 'thermal', 'approach'];

// 32 rings per leg: the 8 route gates hang on the spline waypoints in
// order; 24 bonus rings arc off the line in triples between gates, so a
// detour costs height and pays score. Deterministic — same rings every run.
export function buildRings(leg) {
  const rings = [];
  leg.points.forEach(([x, z], i) => {
    rings.push({
      id: `${leg.key}-route-${i + 1}`, name: ROUTE_NAMES[i],
      x, z, alt: leg.altBand[i], radius: 42, mandatory: true,
      category: i % 3 === 2 ? 'thermal' : (i === 7 ? 'approach' : 'speed'),
      passed: false, clean: false,
    });
  });
  for (let i = 0; i < 24; i += 1) {
    const seg = Math.floor(i / 3), frac = (i % 3 + 1) / 4;
    const [ax, az] = leg.points[seg];
    const [bx, bz] = leg.points[Math.min(seg + 1, leg.points.length - 1)];
    const side = i % 2 ? 1 : -1;
    const sway = Math.sin(i * 2.39 + leg.id) * 90;
    rings.push({
      id: `${leg.key}-bonus-${i + 1}`, name: BONUS_NAMES[i],
      x: ax + (bx - ax) * frac + side * (120 + (i % 3) * 45) + sway * 0.3,
      z: az + (bz - az) * frac,
      alt: leg.altBand[seg] + Math.sin(i * 1.71) * 55 + 25,
      radius: 32, mandatory: false, category: CATEGORIES[i % 3],
      passed: false, clean: false,
    });
  }
  return rings;
}

export function validateContent() {
  const problems = [];
  if (ISLANDS.length !== 12) problems.push(`islands ${ISLANDS.length}`);
  if (LEGS.length !== 3) problems.push(`legs ${LEGS.length}`);
  if (CRAFT.length !== 8) problems.push(`craft ${CRAFT.length}`);
  const profiles = new Set(CRAFT.map(c => c.profile));
  if (profiles.size !== 3) problems.push(`profiles ${profiles.size}`);
  let total = 0;
  for (const leg of LEGS) {
    const rings = buildRings(leg);
    total += rings.length;
    const route = rings.filter(r => r.mandatory).length;
    if (rings.length !== 32 || route !== 8) problems.push(`${leg.key} rings ${rings.length}/${route}`);
    const ids = new Set(rings.map(r => r.id));
    if (ids.size !== rings.length) problems.push(`${leg.key} duplicate ring ids`);
  }
  if (total !== 96) problems.push(`rings total ${total}`);
  return problems;
}
