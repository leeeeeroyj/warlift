# Warlift: build plan

A top-down action-strategy game, re-imagined from Technosoft's *Herzog Zwei* (1989). You fly a heavy-lift gunship over a contested valley. You buy infantry and armour at your HQ and at the outposts you hold, winch them up, and drop them with an order. Take the outposts, hold your HQ, and destroy the enemy's before the ceasefire. Concept, rules, roster, sound and sprite picks: `design/concept-sheet.html`.

The theme is military, in the spirit of *Herzog Zwei* and *Command & Conquer*, but the names, factions, maps, art and music are our own. Nothing is taken from either series.

## The fun, deconstructed (A3)

**The original's essence**
- **You're the commander and a fighter at once.** You fly into the fight yourself, and every order has to be delivered in person. That one craft creates the whole game's tension: every second you spend shooting is a second you're not ferrying, and the reverse.
- **A tug-of-war over outposts.** Infantry, the weakest unit, is the only one that can take an outpost. Each outpost adds income and a forward base. Protecting fragile infantry on the way to a capture is the core risk.
- **Real time, no pause, two commanders under the same rules.** Critics praised its "think on the move or die" pace and its two-player rivalry.

**What frustrates players today**
- Menus for buying and ordering, under fire (the icons were "fairly easy to grasp", but slow).
- Orders cost money and can only be given during an airlift, so mistakes are expensive.
- Fuel and ammo for every unit, plus fragile supply trucks: the article calls this "a great deal of micromanagement".
- Long matches, the mech crashing when it runs out of fuel, and a hard AI that gets more armour and damage each level instead of getting smarter.
- Eight units with overlapping roles that are hard to tell apart at a glance.

**Where the risk and reward sit, and how we tighten them**
- **Carrying** slows you down (a tank nearly halves your speed), and you can be shot down. The reward is putting a unit exactly where it's needed. The slow-down is visible, and a dropped unit is useful straight away.
- **Deep drops:** an outpost captured past the middle scores ×2, and near the enemy HQ ×3. The player chooses how deep to go.
- **Supply crates:** every destroyed unit drops a crate, and the first gunship over it takes it. Fighting pays, but only if you beat the Viper into the fight to collect them.
- **Intercept:** shooting the Viper down while it carries is worth double, so its convoys are a target you can choose to hunt.
- **Fuel:** venture far and it runs low; hovering over a pad refuels and repairs you. It's a choice about tempo, never a death sentence.

**A beginner's path and an expert's path**
- *Beginner:* tap GRAB at the HQ (a rifle squad), fly to an outpost, tap again (it walks in and takes it). Shoot anything under a black diamond. Taps always do the usual thing, so the wheel is never required.
- *Expert:* hold-and-flick buys and orders, deep drops, a SAM screen against the Viper, lifting a tank from a quiet outpost to a busy one, dropping armour on PUSH from the front outpost, and intercepting convoys.

## Philosophy checklist (1.7), at the review gate

- **Could a complete beginner start and enjoy this within a minute?** Yes. Two buttons and a stick; a tap does the obvious thing; the demo and the hint strip show it. The first operation's enemy commander is slow to spend. *Risk:* an RTS layer can still overwhelm. M2 tests a first-minute script: a new player takes an outpost inside 60 s.
- **Can a skilled player find depth?** Yes. Orders, deep drops, re-lifting, intercepts, crate runs and armour pushes all give room to express skill. Score rewards depth (×3 outposts, intercepts, time bonus).
- **Are risk and reward present, clear, close and exciting?** Carrying (slow vs. placed), deep drops (×1–×3), crates raced for in the fight, intercepts. All four are visible on screen when they happen.
- **Are the controls simple and open to mastery?** One stick, FIRE, GRAB. GRAB's tap vs. hold-and-point gives the depth.
- **Did we rebuild rather than copy?** Yes. A gunship instead of a transforming mech, menus replaced by the slow-motion wheel, no unit fuel or order costs, contested crates, deep drops, a ceasefire clock, four short operations with a score.
- **Does every system serve the player?** Fuel survives only for your gunship, and running dry slows you rather than crashing you. Supply trucks and order costs are gone.
- **Does it feel good moment to moment?** Cannon bursts, the winch clunk, a tick per wheel choice, SAM whooshes, captures that play an arpeggio, and music that brings in the band as the fight comes to you. M2 must have the core sounds.
- **Is failure quick and fair?** Going down costs 3 s and the unit you carried. Every attack that can hit you is warned (SAM ring and !, tank flash, HQ-gun flash, edge chevrons). Losing an operation offers CONTINUE from it.

## Scope

**v1**
- **Four operations**, each a map about 1600×640 game px (4×3 screens) with seven outposts, cover (forest, rocks) and dirt tracks between bases. Each has its own terrain: The Valley (grassland), Dust Bowl (desert), Frostline (snow), Iron Gate (scorched ground). A full run takes about 12–24 minutes. HQs sit at the left and right ends. Layouts are authored, not generated, and mirrored for fairness.
- **Your gunship (Kestrel):** 8-way flight at 112 px/s, slower when carrying (infantry ×0.85, scout car ×0.75, SAM site ×0.7, tank ×0.55). A cannon that hits ground and air (0.16 s, 1 damage), aimed where you point, with a 30° nudge toward a target. 5 armour. 75 s of fuel that refills over your pads, which also repair a hit every 1.5 s. On empty it flies at 45% and can't crash. Back at the HQ 3 s after going down.
- **GRAB:** a tap buys the last unit at a pad, lifts a unit you're over, or drops what you carry with its default order. Holding GRAB (more than 0.18 s, or pushing the stick) opens a four-way wheel and slows time to a third. Buy wheel: up infantry, right scout car, down tank, left SAM site. Order wheel: up PUSH, right PATROL, down HOLD, left TAKE.
- **Units**, the same four per side: Rifle Squad (10 credits, 2 hits, captures), Scout Car (20, 3, fires on the move), SAM Site (25, 4, the only ground anti-air, warns 0.5 s), Tank (40, 8, double damage to HQs, warns 0.35 s). Orders are free and last until a unit is destroyed or lifted.
- **Supply crates:** every destroyed unit, on either side, drops a crate worth its kill value (5/10/12/20 credits) for 12 s. The first gunship to fly over it takes it, so the Kestrel and the Viper race for them.
- **Outposts:** only infantry capture. One squad fills the flag in 3 s, two in 1.5 s, and only with no enemy within 30 px. An enemy outpost drains to neutral first. +1 credit a second each, and a pad.
- **HQs:** 100 hp each, a roof gun that flashes before each shot (range 74). Your HQ alarm sounds when it's hit or an enemy is within 90 px.
- **The enemy commander (Viper):** an AI with the same gunship and rules, using the planner in the mockup. It detours for a crate within 60 px unless it's carrying a tank or heading home to refuel, as the demo pilot does. Each operation gives it a faster gunship, better plans and a small income bonus, not more armour.
- **Win, lose, ceasefire:** enemy HQ destroyed wins, yours destroyed loses. At 6:00 the side with more outposts wins, then the side whose HQ has more hp.
- **Score:** kills (50/100/150/250), the Viper 500 (1,000 carrying), outposts 300 ×1–×3, HQ hits 10 per hp, an operation won 5,000 + 1,000 per outpost + 5 per second left. Score carries across operations. Lose one: CONTINUE from it (score back to its start, HI not eligible) or start again.
- **Arcade essentials:** pause, high score (`warlift-hi`), attract mode.
- **Sound:** live FM synthesis, music that reacts to play, a sound for every action (below).
- **Readable without colour:** your units stand in a hollow white ring; enemy units stand on a square dark plate, carry a black diamond overhead, and are drawn darker. Flags differ by shape (pennant, square flag with a cross, bare pole). The minimap uses white crosses vs. black squares. Order glyphs differ by shape.
- **Controls:** keyboard + mouse, controller and touch. Deployed to GitHub Pages.

**Later**
- Two players on one screen (split vertically), which was the original's best mode. It needs a second gunship and a split camera; the rules already support it.
- More operations (High Pass, Delta and others) once all eight milestones are done, and a skirmish mode (pick a map and the enemy's skill).

**Dropped from the original**
- Order costs and fuel and ammo for ground units: micromanagement that the philosophy says to cut.
- Supply trucks, boats and fixed turrets as buyable units: eight units become four with clear roles.
- The transforming mech, and crashing when out of fuel: a gunship that limps home instead.
- Menus: replaced by a tap or the wheel.
- Every name, faction, map layout and piece of music.

## Architecture

Vite 8 + Phaser 4 + TypeScript, current on 2026-11-26: `phaser ^4.2.1`, `vite ^8.4.0`, `typescript ^7.0.2`, Node `^20.19.0 || >=22.12.0` (Vite's `engines`). `assets/` is Vite's public dir. Internal resolution 416×228 with a 16 px top bar, rendered at 4×.

**World model: top-down free scroll (Pro Racer Z's look-ahead camera, Sentinel's own-the-coordinates maths).** World coordinates in game px. The camera follows the gunship with a lead of 0.45 s of velocity, clamped to the map, and snaps to whole pixels so the ground and sprites move together. No arcade physics: movement and collision are circles and a few lines of maths. The map doesn't wrap, so Phaser's camera bounds work.

**Scenes:** `Title` (with the pilot playing behind it after 20 s idle), `Battle` (one operation), `Hud` (top bar, minimap, wheel, hint strip, pause and end panels, at half zoom), and a short `Debrief` panel between operations.

**Modules**
| Module | What | From |
|---|---|---|
| `config.ts` | Every tunable: unit table, speeds, costs, fuel, ceasefire, score values, per-operation enemy settings | new (the mockup's `UNIT` and constants) |
| `maps.ts` | Four authored maps: outpost spots, cover, terrain, theme, tempo | new |
| `terrain.ts` | Bakes each map once at 1 px per game px into a canvas texture (ground, tracks, craters, rivers) | mockup `FLOORS` |
| `nav.ts` | A 16 px grid flow field per destination, so units path round cover instead of steering into it | new |
| `units.ts` | Ground units: orders, targeting, warnings, capture | mockup |
| `craft.ts` | Kestrel and Viper flight, fuel, carry, fire | mockup |
| `wheel.ts` | GRAB tap/hold/point state machine, shared by every device and the pilot | mockup |
| `planner.ts` | What to buy and where to drop it; drives the Viper, the attract pilot and the balance probe | mockup `plan()` |
| `controls.ts` | Keyboard + mouse (pointer aim), controller (right-stick aim), last device for hints; latched presses | OV |
| `touch.ts` | Floating stick in the left 40%, GRAB button with drag-to-choose, auto-fire | OV floating stick + new |
| `synth.ts`, `music.ts`, `sfx.ts` | FM voices, a lookahead sequencer with layers, sfx in key | OV |
| `world.ts` | Places each map's scenery from its seed, bakes flat details and shadows into the ground, stands tall props up sorted by ground y | new (art pass) |
| `effects.ts` | Own particle system in whole pixels (dust, spray, fire, smoke, sparks, debris with height and bounce), scorch decals, shake in game px | new (art pass) |
| `atmosphere.ts`, `gunship.ts` | Cloud shadows, water glints, wreck smoke; the gunship's rim, shadow and rotor | new (art pass) |
| `hi.ts`, `attract.ts`, `view.ts`, `text.ts` | As in every game | OV |

**Team marks are drawn in code**, not baked into sprites: rings, plates, diamonds, flags, glyphs, warning rings. Enemy sprites get a darkened copy at load (brightness, not hue).

**Scale:** everything at 1×, scenery included (the 2× landmarks looked out of place next to the 1× gunship). Vehicles are side views mirrored to face the way they move; each pick's resting direction comes from the sheet's *Faces* switch.

## Sound and music plan (B6)

Live synthesis on the audio clock, as Overtone does (`synth.ts`), without gameplay locked to the beat: this isn't a rhythm game, so the music follows the game, not the other way round.

- **Voices:** two-operator FM (carrier and modulator with an index envelope), a waveshaper for crunch, filtered noise for the kit and for gunfire.
- **Battle music:** a lookahead sequencer (25 ms timer, 120 ms window) in E minor. The Valley plays at 144 BPM, and each operation has its own riff, rising by 4 BPM each time to 156 at Iron Gate. Layers:
  - drums and bass always;
  - power-chord stabs when enemy units are within 130 px of the gunship;
  - the lead in a real firefight;
  - a two-note alarm on beats 1 and 3 while the HQ is under attack.
  Layers enter and leave on bar lines.
- **Title theme:** the same band, slower and full, with its own riff.
- **Stingers:** outpost taken, outpost lost, operation won, HQ lost, new high score, ceasefire warning at 0:30.
- **Effects (about 25):** cannon, rifle, winch clunk, wheel tick, buy ratchet, drop thud, tap with nothing to grab, can't afford, capture, outpost lost, unit destroyed, tank shell, SAM warning, SAM launch, HQ-gun warning, hit, gunship down, crate, crate taken by the Viper, refuel, low fuel, alarm start, pause, resume, menu step and confirm. Off-screen events stay quiet unless they matter (the alarm, a capture).
- **Mute:** M, the controller's Y, or the HUD speaker. One value under `warlift-muted`, kept in the registry too. Pause holds the music; game over stops it and plays the stinger. Attract creates no `AudioContext`.

## Milestones

Each one ends playable, tested, committed, pushed and live. Definition of done for every milestone:
- its test and all earlier ones pass;
- screenshots looked at;
- BUILD-PLAN Status and README updated (the README describes the game only);
- the C2 checks are clean;
- commit as leeeeeroyj, push, and the deploy succeeds.

1. **Skeleton + publishing.** Vite + Phaser project, self-hosted fonts (Black Ops One, Pixelify Sans), title scene, The Valley's terrain baked and scrolling under a flying gunship with the look-ahead camera, `tools/cdp.mjs` and `m1-test`, deploy workflow (actions at current majors). Repo, Pages, repo lock-down, MIT licence, README (C3–C6). First push.
   *Verify:* `npm run build`. `m1-test`: loads with no errors; the gunship flies 8 ways and stops at the map edges; the camera stays inside the map; screenshots of the title and of play. The deploy is green and the Pages URL loads.
2. **First playable.** Outposts (capture and drain), both HQs, infantry, GRAB tap (buy, carry, drop with default order, lift), the cannon, one enemy infantry wave walking on your outposts, crates and income, score. **Sound:** cannon, winch, drop, capture, kill, hit and gunship down, plus a rough drums-and-bass loop. Philosophy checklist again.
   *Verify:* `m2-test` with dev hooks (`spawn(side, kind, x, y, order)`, `clear()`, `setCredits()`, `setOutpost(i, owner)`): a tap at the HQ buys infantry and takes 10 credits; a dropped squad takes a neutral outpost in 3 s (scene time), and two take it in 1.5 s; an enemy within 30 px stops the flag; income ticks 2 + outposts; a lifted unit keeps no order. First-minute script: a scripted beginner (taps only) takes an outpost inside 60 s.
3. **Full roster and orders.** Scout car, SAM site, tank; the hold-and-point wheel with slow motion; all four orders; the flow field round cover; warnings (SAM ring and !, tank flash, HQ-gun flash); team marks; crates on the ground; gunship fuel (75 s, refills over your pads, 45% speed when empty).
   *Verify:* `m3-test`: each order sends a unit to the right place; fuel drains in flight, refills over a pad, and an empty tank flies at 45% without crashing; a SAM never fires at the gunship without 0.5 s of warning; tanks do double to HQs; the wheel slows time to a third and picks by direction from keys, pad and pointer drag. A contact sheet of every unit on both sides at both facings, looked at, plus a check that the two sides differ in shape, not only hue.
4. **Structure.** The Viper and planner (with crate pickup), four operations, the ceasefire, win and lose, debrief, CONTINUE and RETRY, **pause and the high score**.
   *Verify:* `m4-test` skips to each operation. The Viper buys, carries, drops and collects crates by the same rules, never cheats on credits, and takes an outpost in every operation. The ceasefire decides on outposts, then HQ hp. `pause-hi-test.mjs` (P, Start, visibility, resume, TITLE, HI saved, kept and shown). Balance probe: pilot vs. Viper over all four operations, logging win rate, battle length and crates taken per side (target 3–6 minutes, the pilot winning operations 1–2 most of the time and losing more often in 4).
5. **HUD, music and feedback.** The full top bar, minimap and edge chevrons; the full music (title, a riff per operation, layers, alarm, stingers); every sound wired; sparks, smoke, rings, shake, flashes; reduced motion.
   *Verify:* every sfx name is played somewhere (count them). Music layers change on bar lines; music holds on pause and stops at game over; mute survives a reload. Screenshots mid-burst show the gunship, every warning and every shot. Reduced motion has no shake, flash or bobbing.
6. **Touch and mobile.** Floating stick, GRAB with drag-to-choose, auto-fire, II and sound tap targets, landscape lock, touch hints.
   *Verify:* CDP touch at 844×390 and 932×430: fly, tap-buy, drag-to-choose an order, drop, pause and resume. Then a real phone (needs the user).
7. **Attract mode and Arcadia.** `?attract` with the planner pilot driving the real wheel; seeds pick an operation and a mid-battle start; 2.5 s preroll.
   *Verify:* `tools/attract-test.mjs` passes, plus a few minutes of demos probed (crashes, standing still, time to the first shot). Arcadia entry, still and phone loop (C8).
8. **Polish.** Balance from the user's play, the philosophy checklist one last time, final README and hero screenshot.

## Testing

Headless Chrome over CDP with the shared `tools/cdp.mjs`, real key, mouse and touch events, and `tools/mN-test.mjs` per milestone. Dev builds expose `window.__warlift` with the hooks above plus `skipOperation(n)`, `setCeasefire(s)`, `grantScore(n)`. Pure modules (`planner.ts`, `nav.ts`, `maps.ts`, `config.ts`) are imported straight from the dev server. Timing checks use scene time. Reachability: for every map, the flow field reaches every outpost and HQ from both HQs, so no unit can be walled in by cover. The planner in a headless loop is the balance probe; it's a sanity check, not a substitute for the user playing.

The concept-sheet mockup ran 90 s of pilot vs. Viper headless with no errors, and shorter runs on the desert and snow terrains: outposts changed hands both ways, the wheel opened and committed, and the Viper took damage. With contested crates, a 240 s run had no errors and the Viper held 2–3 outposts throughout; in the run before the change it had lost all seven by 90 s. That's one run each, so it's a hint, not a measurement. In both runs the demo pilot banked credits (over 1,000 by the end) instead of spending them; the planner's spending gets fixed in milestone 4.

## Decisions

- **2026-11-26 Camera: top-down scrolling map** (user's choice over a side-view front line).
- **2026-11-26 Orders: drop plus an order wheel** (user's choice over "drop decides" and "drop decides + transform"). A tap uses the unit's default order, so beginners never need the wheel.
- **2026-11-26 Music: FM synth-rock** (user's choice over a march band and pastoral pizzicato). E minor, 144–160 BPM.
- **2026-11-26 Setting: military, replacing the toy-box war.** The user didn't like the toy theme and asked for military vehicles and bases, like *Herzog Zwei* and *Command & Conquer*. All names, factions and art are original.
- **2026-11-26 Name: Warlift** (replaces *Carpet Command*). Web searches found no game called Warlift and no trademark; the nearest are *Warshift* (an action-strategy game) and *Worklift* (a scaffolding mark). Flag: *Warlift* is one letter from *Warshift*, which is in the same genre.
- **2026-11-26 Factions are unnamed, "you" and "the enemy".** The enemy commander's gunship is the Viper; yours is the Kestrel.
- **2026-11-26 Sprite picks** (user's, from the sheet): gunship 596404, rival 596409, infantry 274632, recon 33353, tank 34562, aa 787514, hq 67708, enemyHq 67711, outpost 1355569, crate 7255, trees 915801, rocks 1015005. All five vehicles face left at rest. The Valley uses grassland. Stored as `chosen` in `tools/sprite_slots.json`.
- **2026-11-26 Four operations, not six** (user's choice): The Valley, Dust Bowl, Frostline, Iron Gate. More get added after milestone 8.
- **2026-11-26 Crates are contested.** The user asked for the Viper to collect crates if it made the game fairer. It does: both sides now play by the same rule (every destroyed unit drops a crate; the first gunship over it takes it), and in the mockup the Viper stopped being overrun.
- **2026-11-26 Project moved to a `warlift` folder**, with `origin` set to `leeeeeroyj/warlift`. The user created both, and the old `carpet-command` folder is gone.
- **2026-11-26 Fonts:** Black Ops One (display; stencilled military capitals) and Pixelify Sans (HUD), both SIL OFL and unused by the other games. Rubik for the concept sheet's body text only.
- **2026-11-26 No transform:** the gunship is one mode. The original's jet/robot split isn't needed, because GRAB and fuel already give the craft its two jobs.
- **2026-11-26 Teams told apart by shape:** hollow white rings vs. square dark plates with a black diamond overhead, darker enemy sprites, flag shapes, white crosses vs. black squares on the minimap. The same sprites serve both sides.

- **2026-11-26 Name kept: Warlift** (user's choice, despite *Warshift*).
- **2026-11-26 Camera lead is 28 px at full speed.** The camera aims 0.45 s ahead but eases at 5 per second, so it trails its aim by 0.2 s: 112 × 0.25 = 28 px. That's the mockup's feel, which the user reviewed, so it stays; `config.ts` explains it.
- **2026-11-26 Commits and pushes only as leeeeeroyj** (user: "always github as leeeeeroyj"). The user asked for milestone 1 to be completed, pushed included; later milestones still wait for the go-ahead before committing.
- **2026-11-26 Test ports:** Vite 5301 and up, Chrome debugging 9501 and up, clear of the other games' tests.
- **2026-11-26 Art pass before milestone 2** (user: the map "looks too boring", the large sprites "look out of place"; keep the retro feel but modernise it, with dust off the helicopter and better bullets, explosions and effects). Everything is now 1×. Scenery comes from strips of variants picked from the same CC0 atlas (`tools/sprite_slots.json`, `"strip": true` slots: pines, oaks, shrubs, tufts, stones, stumps, drums, boxes, sandbags, barriers, gear, debris). Woods and rock fields are dense clusters; HQs are camps (building, tents, dish, spotlight, stores, sandbag wall, wire, tank traps, fence); outposts are a watchtower in a sandbag ring. The yellow dome tent was left out as not military.
- **2026-11-26 The cannon moved forward from milestone 2**, so the effects have something to show: 0.16 s, two barrels in turn, tracers at 340 px/s that come down 130 px out (or at the pointer if nearer), stopped by scenery. Fuel drums take 3 hits and set off neighbours within 18 px. Milestone 2 still adds hitting units.
- **2026-11-26 The gunship has a faint pale rim** (1 px, 40% alpha) so the dark airframe reads by brightness over dark ground and the watchtowers, for colour-blind play.
- **2026-11-26 Flight and camera easing made frame-rate independent** (`1 - e^(-k·dt)` instead of `k·dt`): the same feel at any frame rate, about 5% softer per frame at 60 fps. The 28 px lead test still passes.
- **2026-11-26 Test servers pass `--bypass-lock`:** Vite 8.4 refuses a second dev server for a project that already has one running (say, `npm run dev`).
- **2026-11-26 Milestone 2: until the Viper (milestone 4), the enemy sends infantry on foot.** Two squads walk out on TAKE 25 s in and every 30 s after, at most 12 in the field (`WAVES` in `config.ts`). The enemy earns credits but doesn't spend them yet.
- **2026-11-26 Team marks pulled forward from milestone 3**, since both sides are on the field from milestone 2: pale rings vs. dark plates and black diamonds, darker enemy sprites, pennant / square flag with a cross / bare pole on the watchtower, white vs. black on the minimap. Order glyphs wait for the wheel.
- **2026-11-26 GRAB acts on the press in milestone 2** (there's no wheel yet). When the wheel arrives in milestone 3, a tap will act on release, as the mockup does. Presses are latched between frames, so a tap shorter than a frame still counts.
- **2026-11-26 The gunship starts over the helipad, and the HQ's whole concrete slab is its pad.**
- **2026-11-26 Ground fire isn't stopped by scenery yet**; the cannon's rounds are. Cover that blocks rifles comes with the flow field in milestone 3, so units can find a way round it.
- **2026-11-26 A drum's blast hurts squads within 14 px** (2 damage, enough to kill one).
- **2026-11-26 When an HQ falls, a banner shows the result and the score, then the title.** The debrief, CONTINUE and the rest of win and lose are milestone 4.
- **2026-11-27 Fuel goes in milestone 3** (the user agreed): no milestone listed it.
- **2026-11-27 TAKE's glyph is a pennant, not the mockup's diamond.** The enemy's overhead mark is a diamond, so the two differed only in brightness; the pennant also matches the flag over an outpost you hold.
- **2026-11-27 A tap acts on release now that the wheel exists.** Pointing opens the wheel at once only if no direction was held as GRAB went down: in the mockup, a tap while flying opened the wheel and dropped on the order you were flying toward. Holding GRAB 0.18 s opens it either way.
- **2026-11-27 While the wheel is open, the battle runs at a third, the gunship hovers and holds its fire**, as the mockup does. The music doesn't slow.
- **2026-11-27 Cover:** woods and rocks stop rifle rounds and tank shells (from 0.85 of their radius in, so a unit at the edge can shoot out), and units don't fire without a line of fire. SAM missiles and the HQ guns aren't stopped. Every unit except the scout car stops to fight a unit in range (in milestone 2 only infantry did), and a unit showing a warning stands still until it fires.
- **2026-11-27 The flow field (`nav.ts`):** 8 px cells, steps costing 2 across and 3 diagonally, built with a bucket queue when a unit's straight line is blocked. Goals within 16 px share a field, and the last 96 are kept. A four-minute soak spent 0.2 ms per update at the 99th percentile.
- **2026-11-27 The enemy's waves now spend its credits** (it never gets free units): two rifle squads, then a scout car, a tank or a SAM site in turn when it can afford one. A SAM site sets up at the enemy's front outpost. `m2-test`'s wave check now counts the rifle squads only, and its GRAB taps wait two frames for the release.
- **2026-11-28 The user asked to finish the game** ("Keep building. I'd like you to finish it up"), so per B1 each verified milestone is committed and pushed without stopping, except for taste decisions and the real-phone test.
- **2026-11-28 The speaker and II buttons arrive in milestone 5, on every device**, at the right of the top bar, with tap targets taller than the bar (34 × 52 HUD units, about 44 CSS px on an 844 × 390 phone). To fit them the HQ bars and the fuel bar are shorter. The title has a speaker too.
- **2026-11-28 What the music counts as a fight:** stabs when an enemy unit or the Viper is within 130 px of your gunship; the lead when you've also fired or been hit in the last 2.5 s. The alarm runs 2.5 s after any hit on your HQ, and while an enemy unit or the Viper is within 90 px of it; it sounds a siren as it starts, wherever you are.
- **2026-11-28 Edge chevrons:** a single pale chevron with the enemy diamond for the Viper, a double chevron for the attacker nearest your HQ (or the HQ itself), so they differ by shape. They stay clear of the minimap.
- **2026-11-28 The outposts each side holds are counted under the minimap**, since the ceasefire is decided on them.
- **2026-11-28 Scout cars, tanks and SAM sites explode when destroyed** (rifles still fall in a puff of dirt), with the blast sound; your gunship going down adds a ring and a short white flash (none with reduced motion), and explosions throw fewer sparks with reduced motion.
- **2026-11-28 Touch:** the left 40% of the screen is a floating stick and the right 40% is GRAB, so a thumb can't miss it; holding GRAB and sliding points the wheel as the right mouse button does. The cannon fires by itself at the nearest enemy in range (a unit, the Viper or the HQ) rather than constantly, so it never sets off fuel drums for nothing. Turning the phone upright pauses. Starting a battle asks for full screen and a landscape lock (Android honours both).
- **2026-11-28 Attract mode:** each seed picks an operation (later ones more often) and plays 30–49 s of the battle unseen, then up to 30 s more until your gunship is within firing range of the enemy, so a demo opens on a fight. The demo pilot is the planner with the commander's extra income (1 a second), so it never waits long on a pad; it circles its pad gently while it refuels, and its buys and drops go through the real wheel (hold GRAB, point, let go). A page's demos stay on its first operation, varying the start and the pilots; Arcadia loads a fresh page with a random seed each visit, so visitors still see all four. A demo ends at 40 s of wall clock or 1.5 s after the operation is decided.
- **2026-11-28 The attract test's memory check differs from the shared one:** Warlift's heap (about 8 MB) warms up over its first dozen demo restarts, about 0.4 MB each, then holds at 9.7–9.9 MB through 26 demos. So `tools/attract-test.mjs` compares the heap after 12 and after 24 demos (within 5 %), each the least of three readings after forced collections, and still reports 10 s against 60 s. Its core-verb check watches every frame from before the game loads, rather than sampling four times a second.
- **2026-11-28 Faster loading for everyone:** the cloud shadows are written into one pixel buffer (1.3 s → under 0.1 s), and units' blocked cells are marked per obstacle. A battle and a demo now start in about 1.6 s on the headless dev server.
- **2026-11-28 Fixed: the controls' key and pointer listeners piled up on every restart** (the scene's input plugin outlives a restart, and each kept its old controls alive); they're now removed on shutdown.
- **2026-11-28 Not done: the pilot playing behind the title after 20 s idle** (a Should in B9). The title already pans over The Valley with a gunship sweeping across; a full demo behind it would need its own sound and input handling.
- **2026-11-28 Milestones 5 and 6 share one commit**: the touch work began while milestone 5's suites ran, in the same files, so they were verified and pushed together.
- **2026-11-27 Milestone 4: the Viper replaces the stand-in waves.** It buys, carries and drops through the same code as your gunship (`craft.ts`, and the battle scene's `buy`, `drop`, `fly`, `refuel`, `repair`), so the rules can't drift apart. From the mockup: 8 armour, a cannon every 0.24 s, back over its helipad 5 s after going down, a crate detour within 60 px unless it carries a tank.
- **2026-11-27 Each operation's enemy commander** (`OPERATIONS` in config.ts): the Viper's speed 0.9 / 0.95 / 1.0 / 1.05 × yours, a wait after each buy or drop of 1.3 / 0.9 / 0.6 / 0.3 s, extra income of 0 / 0.25 / 0.75 / 1.5 credits a second, aim scatter of 0.12 / 0.09 / 0.06 / 0.04 rad, and planning skill 0 / 0.35 / 0.7 / 1. At 0.35 it answers threats to its ground; at 0.7 it screens its front with a SAM site and sends rifles where they're least opposed. Operation 1 sends tanks at your HQ only when four outposts ahead; later ones at two.
- **2026-11-27 PUSH goes for the enemy HQ when it's nearer than any enemy outpost** (before, only once the enemy held none). Without it no unit ever pressed an HQ and every simulated battle ran to the ceasefire.
- **2026-11-27 A ceasefire with outposts and HQs both level goes to overtime**: the next outpost or HQ hit decides it. The concept sheet didn't cover that tie.
- **2026-11-27 Esc pauses during play** instead of leaving for the title, so one key can't throw a run away; Esc from the pause panel goes to the title.
- **2026-11-27 CONTINUE and RETRY:** a lost operation offers CONTINUE (replay it from the score you started it with; the run can't set a high score after that), RETRY FROM OPERATION 1 and TITLE. The high score is saved whenever an operation is decided and when you leave a run for the title. The debrief is the HUD's end panel, not a scene of its own.
- **2026-11-27 Once an operation is decided the field stands still** (the war stops; smoke and effects carry on), so nothing changes the result or the score under the panel.
- **2026-11-27 Each terrain grows its own scenery** (`FLORA` in world.ts): mostly rocks and bushes in the desert, pines on snow, stumps on scorched ground. Stumps now pick from their own five frames; before, a stump could ask for a bush frame the stump strip doesn't have. The Valley's layout is unchanged.
- **2026-11-27 Earlier tests bench the Viper** (`viperBenched`), since they check other things on a quiet field; m2's wave check now spawns two enemy squads itself, and m1's Esc check pauses first.
- **2026-11-26 The mute setting is kept in `synth.ts`, not read back from Phaser.** Phaser's `sound.mute` getter reads the mute node's gain, which stays stale until the audio clock runs.

## Open questions

None at the moment.

## Status (2026-11-28: milestones 1–7, the art pass and milestone 8's checklist, README and hero done; balance from the user's play and the real-phone test wait for the user)

- **Milestone 1, skeleton + publishing:** Vite 8 + Phaser 4 + TypeScript project, self-hosted Black Ops One and Pixelify Sans (Latin subsets, with their OFL files), the title over The Valley, and the battle: The Valley's ground baked once (tracks, craters, scrub), HQs, outposts and cover as landmarks, your gunship flying 8 ways at 112 px/s with a shadow, stopped by the map's edges, under the look-ahead camera on whole pixels. The HUD has the top bar, the minimap (white cross, black square, hollow outposts, view box, blinking gunship) and a hint strip that fades.
  - `tools/m1-test.mjs`: 29/29 pass, including a check that both fonts draw their own Latin letters (it caught a wrong font subset: the first download was Pixelify's Cyrillic file). Screenshots of the title, the start, both far corners and mid-map looked at.
  - Repo `leeeeeroyj/warlift`: public, description and homepage set, Pages from the workflow (`https_enforced` true), wiki and projects off, topics set, vulnerability alerts on, GitHub-owned actions only, workflow token read-only, "Protect main" ruleset (no deletion, no force-push). Secret scanning and push protection on; the only collaborator is leeeeeroyj; no deploy keys, webhooks, Actions secrets or variables. MIT licence, README and hero screenshot.
- **Art pass:** the map dressed at 1× from twelve scenery strips (about 900 standing props and 600 flat details on The Valley), baked soft shadows, rotor wash dust and spray, the cannon with tracers, muzzle flashes, casings and impacts by surface, exploding fuel drums with chain reactions, scorch marks and lingering fire, smoking wrecks, drifting cloud shadows, water glints, a HUD vignette, and the title panning over the dressed valley. Reduced motion turns off shake, cloud drift and twinkle.
  - `tools/art-test.mjs`: 16/16 pass (placement, depth order, wash, firing, mouse aim, chain reaction, particle cap, reduced motion). `m1-test` still 29/29. Screenshots of the title, hover, flying, firing, a blast mid-burst and after, and water looked at.
- **Milestone 2, first playable:** outposts that infantry take (3 s, 1.5 s with two, stopped by an enemy within 30 px) and drain to neutral first; both HQs with roof guns that warn 0.3 s before firing; rifle squads on TAKE, then HOLD once their outpost is taken, PUSH when there's none left; GRAB tap to buy on your pads, drop, and lift; carrying slows the gunship; the cannon on squads and the enemy HQ, with a 30° nudge toward a target; crates from everything destroyed; income of 2 + outposts a second; score (kills, outposts ×1–×3, HQ hits); armour, repair over your pads, going down and coming back over the helipad; enemy waves on foot; the top bar (credits and income, score, both HQs, armour) and owners on the minimap. Sound: FM synthesis on Phaser's audio context with a limiter, effects for the cannon, rifles, HQ guns, winch, buy, drop, capture, outpost lost, kill, hit, blasts, gunship down, crates and refusals, and a drums-and-bass loop that brings in guitar stabs when the enemy is close. M mutes and the setting is kept.
  - `tools/m2-test.mjs`: 29/29 pass, including a beginner on taps alone taking an outpost in 7.6 s of play, capture times of 3.05 s and 1.62 s, income of +4 with two outposts, and every milestone 2 sound being played. `m1-test` 29/29 and `art-test` 16/16 still pass. Screenshots of carrying, a capture, a squad going down, the HQ gun's warning, the gunship going down and an enemy wave looked at.
  - Not checked headless: how the sound actually sounds (headless Chrome has no audio output). That needs the user's ears.
- **Philosophy checklist at milestone 2:**
  - *Could a beginner start and enjoy it within a minute?* Yes: the hint strip says what GRAB does, a tap does the obvious thing, and the scripted beginner takes an outpost in under 8 s.
  - *Can a skilled player find depth?* Not much yet, as expected with one unit: deep drops (×2, ×3), lifting squads to where they're needed, and racing for crates. Depth arrives with the roster and orders in milestone 3.
  - *Risk and reward, clear and close?* Carrying slows you over enemy ground, deep outposts score more, the HQ guns warn before they fire, and crates pay for fighting.
  - *Simple controls, open to mastery?* Fly, FIRE, GRAB. The 30° nudge helps keyboard players without taking aim away from mouse and stick players.
  - *Does every system serve the player?* Yes. The waves are a stand-in until the Viper.
  - *Does it feel good?* The cannon, drops, captures and kills all have an effect and a sound. Needs the user's ears and hands.
  - *Is failure quick and fair?* Going down costs 3 s and the load, and the only thing that can hit you, the HQ gun, shows a light first.
- **Milestone 3, full roster and orders:** scout cars (fast, fire on the move), SAM sites (fire at the gunship within 62 px after 0.5 s of a ! and a dotted ring) and tanks (flash white for 0.35 s, double damage to HQs). The GRAB wheel: hold to slow time to a third and point with the keys, a stick or a right-button mouse drag at four units or four orders; a tap still does the usual thing. All four orders, with their glyphs over your units when the gunship is near. The flow field round woods, rocks and ponds, and cover that stops ground fire. Gunship fuel (75 s, refills over your pads, 45% speed when empty, a FUEL gauge with LOW and EMPTY). The enemy's waves spend its credits on the whole roster. New sounds: wheel open and tick, tank shell, SAM lock-on and launch, refuel and low fuel.
  - `tools/m3-test.mjs`: 38/38 pass, including time at ×0.333 while the wheel is open, picks from keys, a controller (a stand-in pad behind `navigator.getGamepads`) and a mouse drag, a tap while flying keeping the usual order, each order reaching its place, rocks stopping fire that crosses open ground, SAM warnings of 0.54 s, a missile dodged by moving off, a tank's shell doing 6 to an HQ after a 0.38 s flash, and fuel to within 0.4% of 75 s. Contact sheet of every unit on both sides at both facings looked at in colour and in greyscale: the sides differ by ring vs. plate, glyph vs. diamond and brightness. `m1-test` 29/29, `art-test` 16/16 and `m2-test` 29/29 still pass.
- **Philosophy checklist at milestone 3:**
  - *Could a beginner start and enjoy it within a minute?* Yes: taps alone still buy rifles and take outposts, and the wheel waits until you hold the button.
  - *Can a skilled player find depth?* Now yes: which unit where, which order, lifting a tank to a busy outpost, SAM sites to deny the air, cover to fight from.
  - *Risk and reward, clear and close?* SAM sites guard the deep outposts that score the most, and fuel puts a clock on deep runs.
  - *Simple controls, open to mastery?* Still fly, FIRE and GRAB; the wheel is GRAB held.
  - *Does every system serve the player?* Fuel slows you rather than crashing you, and every enemy shot that can hit you is warned.
  - *Does it feel good?* Slow motion on the wheel, ticks as you point, and a lock-on beep before a SAM fires. Needs the user's hands.
  - *Is failure quick and fair?* As before; a SAM's missile can be dodged.
- **Milestone 4, structure:** the Viper and its planner (`planner.ts`), flying, buying, dropping, refuelling, collecting crates and duelling by your rules; Dust Bowl, Frostline and Iron Gate join The Valley, each with its own terrain and scenery; the ceasefire at 6:00 with a call at 0:30, outposts then HQ strength then overtime; the end panel with the bonuses, NEXT OPERATION, CONTINUE, RETRY and TITLE; pause (P, Esc, Start, a hidden tab) with RESUME and TITLE; the high score (`warlift-hi`) on the title, in the top bar and on the end panel. The top bar gains the operation number, HI and the ceasefire clock; the minimap shows the Viper as a diamond. New sounds: the Viper taking a crate, pause and resume, menu step and confirm, the ceasefire call, victory, defeat and a new high score.
  - `tools/m4-test.mjs`: 47/47 pass. The Viper buys only on its pads and only what it can afford, pays the exact cost, carries and drops with orders, burns fuel at your rate, detours for a crate and banks it, fires on your gunship, and is shot down for 500 (1,000 carrying, losing its load), out for 5 s and back at full armour. In each of the four operations it takes outposts and crates against the planner, never going below zero credits. The ceasefire: the warning, more outposts winning, the stronger HQ winning a tie, overtime and the gain that ends it. The bonuses add up exactly; NEXT OPERATION carries the score; CONTINUE restores the starting score and blocks the high score; RETRY resets; the campaign completes at Iron Gate.
  - `tools/pause-hi-test.mjs`: 24/24 pass (P, Enter, Esc, a click on RESUME, a controller's Start with its hints, a hidden tab, Esc to the title, a clean restart; the high score saved, a lower one ignored, shown in the HUD, on the end panel and on the title, kept when leaving from pause and across a reload).
  - `tools/balance-probe.mjs`, 20 battles per operation: the planner flying your gunship wins about 85%, 75%, 60% and 37% of operations 1–4 (operation 3 swings between 50% and 75% from run to run). Battles average 5.2–6 minutes; crates split evenly. It's a sanity check, not the user's hands.
  - `m1-test` 29/29, `art-test` 16/16, `m2-test` 28/28, `m3-test` 38/38 still pass. Screenshots of each operation's start, the Viper in a duel, the Viper going down, overtime, the debriefs (won, lost, campaign complete), pause, a new high score and the title looked at.
- **Philosophy checklist at milestone 4:**
  - *Could a beginner start and enjoy it within a minute?* Yes. Operation 1's commander is slow (it waits 1.3 s after each move, flies at 0.9 and aims loosely) and won't go for your HQ until it's four outposts ahead.
  - *Can a skilled player find depth?* Yes: intercepting the Viper while it carries, beating it to crates, choosing when to press its HQ, and four maps that play differently (a straight run in Dust Bowl, a frozen lake splitting Frostline, a gate of rock in Iron Gate).
  - *Risk and reward, clear and close?* The Viper is worth 500, or 1,000 loaded, but it has 8 armour and shoots back; seconds left on the clock pay 5 each, so a fast win scores more.
  - *Does every system serve the player?* Pause, CONTINUE and the high score are all one press. CONTINUE costs the high score, not the run.
  - *Is failure quick and fair?* A lost operation goes straight to CONTINUE. The Viper's fire isn't warned, but it's a visible duel and its cannon is slower than yours.
- **Milestone 5, HUD, music and feedback:** a riff and tempo for each operation (144, 148, 152, 156 BPM) and a title theme, with stabs, lead and the alarm layer entering on bar lines; the HQ alarm (a siren, the music's bell, YOUR HQ ! in the top bar); edge chevrons for the Viper and for attacks on your HQ; the speaker and II buttons; the outpost count under the minimap; vehicles exploding, a ring and a flash when your gunship goes down; reduced motion also stops the top bar blinking, the flash, and thins the sparks.
  - `tools/m5-test.mjs`: 31/31 pass. Audio starts on the first key; the title theme plays and stops when the battle starts; M and both speakers mute and unmute, and mute survives a reload; II pauses and resumes and the music holds while paused; a quiet field plays only drums and bass, nearby enemies bring in the stabs, a firefight the lead, and they leave again, every change on a bar line; an enemy at your HQ sounds the alarm, marks the HUD, points a chevron and joins the music on a bar line; a chevron points at the Viper out of sight; your gunship going down flashes; the music stops when the operation is decided; all 32 sounds are played somewhere; four songs at 144–156 BPM with different leads; reduced motion has no shake, flash or blinking.
- **Milestone 6, touch and mobile:** `touch.ts` (a floating stick on the left, GRAB on the right with slide-to-choose, page elements so they sit in the bars beside the game); auto-fire; the speaker and II tap targets; touch help on the title and in the hint strip; START with a tall tap target; portrait pauses; full screen and landscape lock on START.
  - `tools/m6-test.mjs`: 59/59 pass at 844 × 390 and 932 × 430 with CDP touch: touch help and no controls on the title; START starts in touch mode; the stick flies; GRAB taps buy, drop and lift; holding and sliding up picks PUSH and drops on it; auto-fire fires at an enemy and holds with none; the speaker mutes and unmutes; II pauses (controls hidden, TAP A CHOICE) and RESUME resumes; portrait pauses and shows the overlay; the controls hide once an operation is decided and TITLE takes a tap. Every tap target is at least 36 CSS px (the speaker and II 37.6 × 44.5 at 844 × 390).
  - **Still to do:** a real phone in the user's hands.
- **Milestone 7, attract mode and Arcadia:** `?attract` (and `&seed=<n>`): no title, no input plugins, no audio context, nothing stored; the planner pilot plays through the real wheel; demos loop with a fresh seed; no hints, buttons or panels; HI shows only the stored best. Warlift added to Arcadia with a still and a phone loop.
  - `tools/attract-test.mjs`: 14/14 pass: play on screen in 1.7–1.8 s (2.1 once, under load) with no title; the first shot near the enemy at 2.5–2.7 s (watched every frame from the battle's first, since the opening burst can finish a squad between samples); never still more than 2.25 s; a demo ends and the next starts on its own; no sound and no AudioContext; keys, a click and a gamepad change nothing and the gamepad is never read; localStorage untouched; the heap flat over the long run; the full game at 320 × 176 and 832 × 456.
  - Probed over 170 s of demos: the first shot within 0.1 s of each demo showing, never still more than 0.85 s, 0–2 times shot down per 40 s demo, the wheel opening for buys and drops.
- **Milestone 8, polish (all but balance):** the README trimmed to five About bullets, with the details they dropped moved into How to play (warnings, cover, telling the sides apart, the chevrons, `?attract`), a credit for the music and sound, and no line about the build. Every number in it checked against `config.ts` and the code. A new hero screenshot of The Valley's crossroads (a capture under way, the Viper closing in, a SAM site's warning, the order glyphs, the top bar's buttons and outpost count), full-colour RGB with no text chunks.
- **Philosophy checklist at polish:**
  - *Could a beginner start and enjoy it within a minute?* Yes. Taps alone buy rifles and take outposts (the scripted beginner in `m2-test` takes one in 7.6 s), the hint strip says what GRAB does, operation 1's commander is slow, and on touch the cannon fires by itself.
  - *Can a skilled player find depth?* Yes: the unit mix and orders, lifting units to where they're needed, catching the Viper while it carries, racing it for crates, deep outposts, when to press the HQ, four maps that play differently, and seconds on the clock that pay.
  - *Risk and reward, clear and close?* Deep outposts score ×2 and ×3 but sit near SAM sites and the enemy HQ gun; a load slows you; fuel puts a clock on every run out; the Viper pays 1,000 loaded but shoots back.
  - *Simple controls, open to mastery?* Fly, FIRE and GRAB on keys and pads, two thumbs on touch. The wheel is GRAB held, with time slowed to a third.
  - *Did we rebuild the fun rather than copy it?* *Herzog Zwei*'s fun is running a war from the air: choosing what to carry where, under fire, against a rival doing the same. Warlift keeps that and changes the rest: outposts that take and drain instead of bases, a slow-motion wheel instead of a menu, every enemy shot that can hit you warned, a ceasefire so every battle ends, no fuel or ammo for ground units, sides told apart by shape, music that follows the fight, and its own name, setting, art and music.
  - *Does every system serve the player?* Yes: fuel slows you instead of crashing you, CONTINUE costs the high score rather than the run, pause is one press, mute is remembered, and reduced motion is honoured throughout.
  - *Does it feel good moment to moment?* Every action has an effect and a sound, the music changes with the fight on the bar line, and the camera leads the way you fly. Not checked by ear or by hand: headless Chrome has no audio output, so this needs the user.
  - *Is failure quick and fair?* Going down costs 3 s and the load; SAM sites, tanks and the HQ guns all warn first; a lost operation offers CONTINUE straight away.
- **The non-negotiables (runbook part 2):** the philosophy checklist passes (above). Original, with the name searched for trademarks (the *Warshift* flag above). The concept sheet and plan were approved before any code. Keyboard and mouse, controller and touch all work, though touch has only been tested in emulation. There's a sound for every action and event, a title theme, four in-game songs and stingers (victory, defeat, a new high score, the ceasefire call). It has pause, a high score and attract mode, and it's in Arcadia with a still and a loop. Readable without colour: nothing carries information by hue alone (the HQ alarm adds a ! and a double chevron, low fuel says LOW, and a held GRAB button is filled and outlined bold). Reduced motion is honoured. The public repo is under leeeeeroyj with every commit as leeeeeroyj, under the MIT licence, with a README describing the game.
- **Waiting on the user:** balance from their own play (`tools/balance-probe.mjs` has the planner winning about 85%, 75%, 60% and 37% of operations 1–4), a real phone in their hands, and how the sound and music actually sound.
- **Not done (a Should in B9):** the pilot playing behind the title after 20 s idle; see Decisions.
