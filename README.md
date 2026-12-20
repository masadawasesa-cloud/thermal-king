# THERMAL KING: dive for speed, center the lift, land intact — 12 islands, 3 legs, 8 ornithopters, 96 rings

[![Competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/masadawasesa-cloud/thermal-king/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/masadawasesa-cloud/thermal-king/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**THERMAL KING — pedal ornithopter over 12 mapped islands: 3 legs,
8 flyable ornithopters, 96 rings. Dive for speed, center the lift,
land intact.**

A human-powered ornithopter-glider over a volcanic archipelago. No engine:
altitude is money — dive to buy speed, find and center a thermal to win
height back, then decide if your wings can take one more pass before
landing.

## How it plays

- **12 islands charted, 3 flight legs playable** — Emberfall Narrows
  (wide, stable, ribbon-marked thermals), Saltmother Liftline (lift drifts
  downwind; chase the core, not the cloud), Stormgate Return (crosswind,
  a tired wing, faint bird-and-cloud lift cues). The campaign map marks
  only the 3 flyable routes; the other islands are charted landmarks.
- **96 working rings, 32 per leg** — 8 mandatory route gates in sequence
  and 24 optional bonus rings off the line, each named, with
  clean-centre bonuses. A rival ornithopter flies the same leg in frame.
- **8 selectable ornithopters, 3 handling profiles** (Lift / Swift /
  Stout): Emberwing, Tideglass, Cloudloom, Windneedle, Dawnrunner,
  Reedskipper, Basalt Ward, Stormwright. Craft sharing a profile are
  labelled liveries in the hangar — no invented per-variant stats.
- **Energy-coherent arcade physics** — honest human-powered speeds
  (cruise 36–46 km/h, stall in the twenties, VNE under 100), sink polar,
  stall that rises with bank, netto variometer with sound, pedal effort
  that fatigues, wing spread / pedal / fold states with animated hinges.
- **Decisions, not just flying** — airframe damage from overspeed, hard
  bank and pedalling too fast; LAND NOW / ONE MORE CIRCLE on approach;
  PATCH / PRESS ON between legs; landing graded CLEAN / SAFE / FIRM with
  the reason spelled out.
- Chase camera over faceted painterly islands, teal sea and turquoise
  shallows, an S-shaped sea channel to the one target ring, and a dense
  decision HUD: analog gauge strip (airspeed / altitude / vario /
  heading / wing / pedal), leg-goals checklist, per-part airframe damage
  (L wing / R wing / tail / pedal drive), a live event banner
  (CENTERED! / DIVE FOR SPEED / WING TORN — PATCH OR PRESS ON), big
  score + clean-ring combo, an energy-bank goal (height + speed budget),
  minimap, and the 12/3/8/96 count footer. The sea is alive: sailboats
  with wakes, reef shallows, a visible faceted lift column with circling
  birds over every thermal, and layered clouds — one painterly language. WebAudio-synthesized vario
  beeps, wind, pedal creak, stall buffet and ring chimes; touch drag
  bank+pitch with PEDAL and SPOILER buttons on phones.

## Controls

- **A/D** or **←/→** bank · **W/S** or **↑/↓** pitch · **Space** pedal
  (limited, fatigues) · **Shift** fold/dive · **F** spoiler ·
  **P** pause · **R** restart leg · **M** mute. Mouse drag or touch
  drag also steers.

## Run it

Static files, no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
# or: cd game && python3 -m http.server 8080
```

## Structure

- `game/src/data.js` — 12 islands, 3 legs, 8 craft / 3 profiles, the
  96-ring manifest and its validator.
- `game/src/flight-model.js` — energy flight model, thermals, stall,
  damage, landing grades, rival.
- `game/src/render.js` + `renderer.js` — 2.5D painterly archipelago,
  rings, thermal ribbons and birds, the ornithopter, minimap.
- `game/src/ui.js` — dense decision HUD (gauges, goals, per-part
  damage, event banner), title, campaign atlas + hangar, debrief.
- `game/src/audio.js` — WebAudio vario, wind, creak, buffet, chimes.
- `game/src/input.js` — keyboard / drag / touch flight controls.
- `game/src/main.js` — loop, screens, per-part damage tracking, combo,
  decisions, save, screenshot staging (`?shot=cover|dive|patch|landing`).
- `screenshots/` — real renders of the game (banked thermal cover,
  dive-for-speed, PATCH / PRESS ON damage decision, landing debrief).
- `main.ts` + `vendor/makefun-game.ts` — make.fun hand-in and dossier.

Original names, art and sounds made for this game. MIT licensed; see
`LICENSE`.

## Credit

Design adopted from sana's THERMAL_KING package, supplied by Denny on
20 Dec 2026 and rebuilt in the recorded build session with four fixes:
no pasted-on lighthouse, unclipped altitude readout, a debrief over the
living scene, and a 176 KB download with jury screenshots under the cap.
