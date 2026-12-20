// DOM screens and HUD, rewritten in this recorded session for the
// adopted design: title banner over the living world, campaign atlas
// with the 8-craft hangar, flight instruments, and a debrief that sits
// over the scene with the route summary — never a half-black void.
import { ISLANDS, LEGS, CRAFT, PROFILES } from './data.js';
import { nextRing, routePassed, bonusPassed, debriefOf, clamp } from './flight-model.js';

const $ = id => document.getElementById(id);
export const fmtTime = s => {
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compassName = hdg => COMPASS[Math.round(hdg / 45) % 8];

// Island silhouettes for the atlas, drawn from each island's kind so the
// chart reads as the same archipelago the pilot flies over.
function islandGlyph(isl) {
  const atoll = isl.kind === 'atoll' || isl.kind === 'reef' || isl.kind === 'green';
  if (atoll) return `<svg class="island-glyph" viewBox="-60 -90 120 95" aria-hidden="true">
    <ellipse cx="0" cy="2" rx="46" ry="9" fill="rgba(127,224,195,0.4)"/>
    <path d="M-42 0 Q-30 -18 -8 -20 Q14 -24 30 -14 Q44 -6 42 0 Q20 7 -42 0Z" fill="#8a9a5b"/>
    <path d="M-42 0 Q-20 -8 0 -7 Q24 -8 42 0 Q20 7 -42 0Z" fill="#d9c58f"/>
    <path d="M-28 -12 Q-8 -20 12 -16 Q-4 -10 -28 -12Z" fill="#a8b878"/>
    <circle cx="2" cy="-9" r="3" fill="#ffd76e"/></svg>`;
  const twin = isl.kind === 'twin';
  return `<svg class="island-glyph" viewBox="-60 -90 120 95" aria-hidden="true">
    <ellipse cx="0" cy="3" rx="48" ry="8" fill="rgba(127,224,195,0.35)"/>
    <path d="M-44 0 L-30 -34 L-18 -22 L-6 -58 L4 -38 L14 -52 L26 -26 L44 0Z" fill="#6d5a40"/>
    <path d="M-44 0 L-30 -34 L-18 -22 L-12 0Z" fill="#8a7a52"/>
    <path d="M-6 -58 L4 -38 L14 -52 L20 -30 L8 0 L-12 0Z" fill="#54432e"/>
    <path d="M-30 -34 L-18 -22 L-24 -8 L-38 0Z" fill="#7d8f57"/>
    <path d="M14 -52 L26 -26 L44 0 L20 0Z" fill="#97855e"/>
    <path d="M-13 -46 L-6 -58 L1 -44 L-4 -38Z" fill="#e8d9ae"/>
    ${twin?'<path d="M8 -42 L14 -52 L20 -40 L14 -34Z" fill="#e8d9ae"/>':''}
    <circle cx="0" cy="-6" r="3" fill="#ffd76e"/></svg>`;
}

function craftGlyph(craft) {
  return `<svg class="craft-glyph" viewBox="-70 -22 140 44" aria-hidden="true">
    <path d="M -66 4 L -8 -6 L 0 -3 L 8 -6 L 66 4 L 58 10 L 6 4 L -6 4 L -58 10 Z"
      fill="${craft.membrane}" stroke="${craft.trim}" stroke-width="2.4"/>
    <path d="M -66 4 L 66 4" stroke="${craft.trim}" stroke-width="2"/>
    <ellipse cx="0" cy="4" rx="7" ry="13" fill="${craft.hull}"/>
    <path d="M -16 16 L 16 16 L 10 11 L -10 11 Z" fill="${craft.membrane}" stroke="${craft.trim}"/>
    <circle cx="0" cy="-4" r="4.4" fill="#8a5a34"/></svg>`;
}

export class GameUI {
  constructor() {
    this.root = $('screenRoot');
    this.hud = $('flightHUD');
    this.modal = $('modalRoot');
    this.toastTimer = 0;
  }

  bind(handlers) {
    this.handlers = handlers;
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-action],[data-craft],[data-leg]');
      if (!el) return;
      if (el.dataset.craft) handlers.selectCraft(el.dataset.craft);
      else if (el.dataset.leg) handlers.selectLeg(Number(el.dataset.leg));
      else handlers.action(el.dataset.action);
    });
    document.querySelectorAll('[data-hold]').forEach(btn => {
      const name = btn.dataset.hold;
      const on = e => { e.preventDefault(); handlers.hold(name, true); };
      const off = () => handlers.hold(name, false);
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointerleave', off);
      btn.addEventListener('pointercancel', off);
    });
  }

  show(html) {
    this.root.innerHTML = html;
    this.root.hidden = !html;
  }
  hideScreens() { this.show(''); }
  showHud(on) { this.hud.hidden = !on; }
  showModal(html) { this.modal.innerHTML = html; }
  clearModal() { this.modal.innerHTML = ''; }

  toast(text) {
    const el = $('hudToast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
  }

  title(ctx) {
    this.showHud(false);
    this.show(`
    <section class="title-screen">
      <div class="title-banner">
        <div class="title-tools">
          <button class="title-tool" data-action="toggle-sound">${ctx.muted ? 'SOUND OFF' : 'SOUND ON'}</button>
          <button class="title-tool" data-action="open-settings">SETTINGS</button>
          <button class="title-tool" data-action="open-notes">FIELD NOTES</button>
        </div>
        <h1>THERMAL KING</h1>
        <p class="title-slogan">DIVE FOR SPEED · CENTER THE LIFT · LAND INTACT</p>
        <p class="title-counts">12 islands charted · 3 legs · 8 ornithopters · 96 rings — no engine, only rising air</p>
      </div>
      <button class="reference-cta title-cta" data-action="open-map">▶&nbsp; TO THE MAP</button>
      <p class="title-keys">A/D bank · W/S pitch · SPACE pedal · SHIFT fold · F spoiler · P pause · M mute</p>
    </section>`);
  }

  map(ctx) {
    this.showHud(false);
    const leg = LEGS[ctx.legIndex];
    const islands = ISLANDS.map(isl => {
      const x = isl.mx / 11.4, y = isl.my / 6.1;
      return `<div class="atlas-island" style="left:${x}%;top:${y}%">
        ${islandGlyph(isl)}<span>${isl.name}</span></div>`;
    }).join('');
    const routeDots = LEGS.map((l, i) => {
      const from = ISLANDS.find(s => s.name === l.from);
      const to = ISLANDS.find(s => s.name === l.to);
      const bp=[[17,68],[35,64],[56,54]][i]; const mx=bp[0], my=bp[1];
      return `<button class="route-badge ${i === ctx.legIndex ? 'on' : ''}"
        style="left:${mx}%;top:${my}%" data-leg="${i}" aria-label="Leg ${i + 1}">${i + 1}</button>`;
    }).join('');
    const cards = CRAFT.map((craft, i) => `
      <button class="craft-card ${craft.id === ctx.craft.id ? 'on' : ''}" data-craft="${craft.id}">
        <span class="craft-no">0${i + 1}</span><span class="craft-note">${craft.note}</span>
        ${craftGlyph(craft)}
        <strong>${craft.name}</strong><small>${craft.trimName}</small>
      </button>`).join('');
    const legTabs = LEGS.map((l, i) => `
      <button class="leg-tab ${i === ctx.legIndex ? 'on' : ''}" data-leg="${i}">
        <b>${i + 1}</b> LEG ${i + 1}</button>`).join('');
    this.show(`
    <section class="map-screen">
      <header class="map-head">
        <div>
          <h1>THERMAL KING</h1>
          <p class="map-slogan">DIVE FOR SPEED · CENTER THE LIFT · LAND INTACT</p>
          <p class="map-counts">12 ISLANDS CHARTED · 3 FLIGHT LEGS PLAYABLE · 8 ORNITHOPTERS · 96 RINGS</p>
        </div>
        <div class="map-tools"><span>FIELD ATLAS / 01</span>
          <button class="title-tool" data-action="toggle-sound">${ctx.muted ? 'SOUND OFF' : 'SOUND ON'}</button>
          <button class="title-tool" data-action="open-settings">SETTINGS</button>
        </div>
      </header>
      <div class="map-layout">
        <div class="atlas-panel">
          <span class="atlas-caption">CHARTED WATERS / NORTH IS UP</span>
          <span class="atlas-north">N ↑</span>
          <svg class="atlas-routes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M13 82 Q19 74 26 68" /><path d="M38 88 Q42 74 47 62" />
          <path d="M61 82 Q62 58 69 34" /></svg>${islands}${routeDots}
          <div class="atlas-legend"><i class="dot gold"></i> PLAYABLE FLIGHT LEG
            <i class="dot pale"></i> CHARTED LANDMARK
            <em>THE OTHER ISLANDS ARE LANDMARKS</em></div>
        </div>
        <aside class="hangar-panel">
          <h2>HANGAR — 8 ORNITHOPTERS</h2>
          <p>3 handling profiles · same-profile craft are liveries</p>
          <div class="craft-grid">${cards}</div>
          <p class="craft-line"><b>${ctx.craft.name}:</b>
            <span>${PROFILES[ctx.craft.profile].summary}.</span></p>
        </aside>
      </div>
      <footer class="map-foot">
        <div class="leg-brief">
          <h3>LEG ${leg.id} · ${leg.name} — ${leg.from} → ${leg.to}</h3>
          <p>${leg.objective}</p>
          <small>${leg.windLabel} · ${leg.weather.toUpperCase()} · THERMALS: ${leg.thermalHelp.toUpperCase()} · 32 RINGS (8 ROUTE + 24 BONUS)${ctx.best[leg.id] ? ` · BEST ${ctx.best[leg.id]}` : ''}</small>
        </div>
        <div class="leg-actions">
          <div class="leg-tabs">${legTabs}</div>
          <button class="campaign-btn" data-action="start-campaign">START 3-LEG CAMPAIGN <span>→</span></button>
        </div>
        <button class="reference-cta fly-btn" data-action="start-leg">▶&nbsp; FLY LEG ${leg.id}</button>
      </footer>
    </section>`);
  }

  debrief(ctx) {
    this.showHud(false);
    const state = ctx.state, leg = state.leg, term = state.terminal;
    const d = debriefOf(state);
    const next = LEGS[leg.id]; // next leg object or undefined
    const service = ctx.campaign && term.safe && next ? `
      <div class="service-choice">
        <span class="eyebrow">BEFORE THE NEXT LEG / AIRFRAME ${d.conditionEnd}%</span>
        <p>Patch the ribs or press on?</p>
        <button class="patch-btn" data-action="patch">PATCH · +25 CONDITION <span>−TIME BONUS</span></button>
        <button class="press-btn" data-action="press-on">PRESS ON · KEEP THE DAMAGE <span>→</span></button>
      </div>` : '';
    const campaignDone = ctx.campaign && term.safe && !next ? `
      <div class="service-choice"><span class="eyebrow">CAMPAIGN COMPLETE</span>
      <p>Three legs flown. The archipelago is yours, Thermal King.</p></div>` : '';
    this.show(`
    <section class="debrief-screen">
      <header class="debrief-head">
        <span class="eyebrow">DEBRIEF / LEG ${leg.number} · ${state.craft.name}</span>
        <div><h2>${term.title}</h2><p>${term.reason}</p></div>
        <button class="icon-button" data-action="open-map" aria-label="Return to chart">×</button>
      </header>
      <div class="debrief-route" aria-hidden="true">
        <span>${leg.from}</span><i class="route-line"><b style="width:${d.route / d.routeTotal * 100}%"></b></i>
        <span>${leg.to}</span><em>${d.route}/${d.routeTotal} ROUTE GATES · ${d.bonus} BONUS RINGS</em>
      </div>
      <div class="debrief-layout">
        <section class="debrief-result">
          <div class="debrief-medal ${term.safe ? '' : 'failure'}">
            <span>${term.safe ? '✓' : '!'}</span><b>${term.grade}</b><small>TOUCHDOWN</small>
          </div>
          <div class="debrief-ledger">
            <div><small>FLIGHT TIME</small><b>${fmtTime(d.time)}</b></div>
            <div><small>SCORE</small><b>${d.score.toLocaleString()}</b></div>
            <div><small>AIRFRAME</small><b>${d.conditionEnd}%</b></div>
            <div><small>MAX AIRSPEED</small><b>${d.maxSpeed} <i>KM/H</i></b></div>
            <div><small>ROUTE GATES</small><b>${d.route}/${d.routeTotal}</b></div>
            <div><small>BONUS RINGS</small><b>${d.bonus}/${d.bonusTotal}</b></div>
            <div><small>THERMAL CORE</small><b>${d.thermalCore.toFixed(1)}<i> S CENTRED</i></b></div>
            <div><small>PEAK NET VARIO</small><b>${d.peakVario >= 0 ? '+' : ''}${d.peakVario.toFixed(1)}<i> M/S</i></b></div>
          </div>
        </section>
        <aside class="debrief-actions">
          <div class="debrief-summary">
            <span class="eyebrow">AIRFRAME / ${d.conditionStart} → ${d.conditionEnd}%</span>
            <div class="condition-track large"><i style="width:${d.conditionEnd}%"></i></div>
            <p>${term.safe ? term.reason.charAt(0) + term.reason.slice(1).toLowerCase() + '.' : 'The aircraft is recovered at the beacon runway.'}</p>
          </div>
          ${service}${campaignDone}
          <button class="debrief-btn" data-action="retry-leg">FLY THIS LEG AGAIN <span>↻</span></button>
          <button class="debrief-btn" data-action="open-map">RETURN TO CHART</button>
          <small class="debrief-disclaimer">GAME OUTCOME ONLY · NOT A REAL-FLIGHT EVALUATION</small>
        </aside>
      </div>
    </section>`);
  }

  pauseModal(state) {
    this.showModal(`
    <div class="modal-backdrop"><div class="modal-panel">
      <span class="eyebrow">PAUSED / LEG ${state.leg.number}</span>
      <h2>${state.leg.title}</h2>
      <p>Height is money. Dive for speed, center the lift, land intact.</p>
      <button class="reference-cta modal-cta" data-action="resume">RESUME FLIGHT</button>
      <button class="debrief-btn" data-action="retry-leg">RESTART LEG</button>
      <button class="debrief-btn" data-action="open-map">RETURN TO CHART</button>
    </div></div>`);
  }

  decisionModal(state) {
    this.showModal(`
    <div class="modal-backdrop decision"><div class="modal-panel">
      <span class="eyebrow">FINAL APPROACH / ${state.leg.landing.name}</span>
      <h2>Land now, or one more circle?</h2>
      <p>Airframe ${Math.round(state.condition)}% · altitude ${Math.round(state.alt)} m.
      One more circle banks height and bonus rings — at airframe risk.</p>
      <button class="reference-cta modal-cta" data-action="land-now">LAND NOW</button>
      <button class="debrief-btn" data-action="one-more-circle">ONE MORE CIRCLE · +50</button>
    </div></div>`);
  }

  notesModal() {
    this.showModal(`
    <div class="modal-backdrop"><div class="modal-panel wide">
      <span class="eyebrow">FIELD NOTES</span>
      <h2>Reading rising air</h2>
      <p><b>Circling birds and a cumulus cap</b> mark a thermal. The lift pays
      only near the centre — the edge barely breaks even, and the air just
      outside sinks. Watch the netto vario and listen: beeps quicken as the
      climb strengthens.</p>
      <p><b>Wing states:</b> spread to soar, pedal for limited help (legs
      fatigue), fold to dive. Stall speed rises in a bank. Overspeed,
      hard banks and pedalling fast all strain the airframe.</p>
      <p><b>Rings:</b> 8 route gates in sequence, 24 bonus rings off the line.
      Chevrons are speed gates, spirals thermal, stripes approach.</p>
      <button class="reference-cta modal-cta" data-action="close-modal">BACK</button>
    </div></div>`);
  }

  settingsModal(ctx) {
    this.showModal(`
    <div class="modal-backdrop"><div class="modal-panel">
      <span class="eyebrow">SETTINGS</span>
      <h2>Workshop</h2>
      <button class="debrief-btn" data-action="toggle-sound">SOUND: ${ctx.muted ? 'OFF' : 'ON'}</button>
      <button class="debrief-btn" data-action="toggle-motion">REDUCED MOTION: ${ctx.reducedMotion ? 'ON' : 'OFF'}</button>
      <button class="reference-cta modal-cta" data-action="close-modal">BACK</button>
    </div></div>`);
  }

  updateHud(state) {
    const leg = state.leg;
    $('hudLegLabel').textContent = `LEG ${leg.id} · ${leg.name}`;
    $('hudMissionRoute').textContent = `${leg.from} → ${leg.to} · ${leg.weather}`;
    $('hudRouteCount').textContent = `ROUTE ${routePassed(state)}/8`;
    $('hudBonusCount').textContent = `BONUS ${bonusPassed(state)}/24`;
    const passed = state.rings.filter(r => r.passed).length;
    $('hudRingCount').textContent = `RINGS ${passed}/32`;
    $('hudTime').textContent = fmtTime(state.time);
    $('hudScore').textContent = Math.round(state.score);
    $('hudHeading').textContent =
      `${String(Math.round(state.heading) % 360).padStart(3, '0')}° ${compassName(state.heading)}`;
    $('compassTape').style.transform =
      `translateX(${Math.max(-46, Math.min(46, -((state.heading + 180) % 360 - 180) * 0.55))}px)`;
    const next = nextRing(state);
    if (next) {
      $('hudRingType').textContent = next.category.toUpperCase();
      $('hudObjective').textContent = next.name.toUpperCase();
      const dist = Math.round(Math.hypot(state.x - next.x, state.z - next.z));
      $('hudDistance').textContent = `${dist} M · REQUIRED`;
    } else {
      $('hudRingType').textContent = 'LANDING';
      $('hudObjective').textContent = leg.landing.name;
      const dist = Math.round(Math.hypot(state.x - leg.landing.x, state.z - leg.landing.z));
      $('hudDistance').textContent = `${dist} M · BEACON RUNWAY`;
    }
    $('hudSpeed').textContent = Math.round(state.speed);
    $('hudStall').textContent = state.profile.stall;
    $('hudVne').textContent = state.profile.vne;
    $('speedMeter').style.width =
      `${clamp((state.speed - 14) / (state.profile.vne - 14) * 100, 0, 100)}%`;
    $('hudAltitude').textContent = Math.round(state.alt);
    $('hudVario').textContent =
      `${state.vario < 0 ? '−' : '+'}${Math.abs(state.vario).toFixed(1)}`;
    $('varioMeter').style.left = `${clamp(50 + state.vario * 11, 2, 96)}%`;
    $('varioCue').textContent = state.vario > 0.4
      ? 'climbing — stay centred'
      : state.vario < -1.9 ? 'sinking fast — find rising air' : 'sinking · find rising air';
    $('hudConditionText').textContent =
      `${state.condition > 72 ? 'INTACT' : state.condition > 42 ? 'STRAINED' : 'CRITICAL'} ${Math.round(state.condition)}%`;
    $('conditionMeter').style.width = `${state.condition}%`;
    $('hudWind').textContent = `WIND ${leg.wind.kt} KT FROM ${leg.wind.dir}°`;
    $('hudGroundTrack').textContent =
      `${String(Math.round(state.groundTrack || state.heading) % 360).padStart(3, '0')}°`;
    $('hudPedal').textContent = state.pedalReady
      ? (state.wing === 'pedal' ? 'PEDALLING' : 'PEDAL READY')
      : 'LEGS SPENT — RECOVERING';
    $('hudWingLabel').textContent = `WING: ${state.wing.toUpperCase()}`;
  }
}
