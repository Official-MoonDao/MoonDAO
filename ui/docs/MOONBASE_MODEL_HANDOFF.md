# Moon Base Zero — handoff for building per-competitor models

Written to continue one specific job: replacing the **generic per-type models**
with company-specific hardware, one competitor at a time.

The page is `/moonbase` (`ui/pages/moonbase/index.tsx`). It is a true-to-scale
settlement on the Shackleton connecting ridge, laid out as a city of "districts",
one per capability race. Every declared competitor in a race stands on its own
lot, so a race is something you can *see* rather than read — which is why two
competitors sharing one model is a real bug, not a cosmetic one.

> **Read this first (December 2026).** Every competitor now has a model built from what
> its team or agency has published, so the queue in section 2 is history, kept for its
> notes on each machine. Three things changed:
>
> - **Models live in `ui/components/lunar-atlas/models/`**, one file per kind of hardware,
>   built with the kit in `hardwareKit.tsx` (meters, +Y up, +X forward). A model is a
>   function that adds parts to the kit and an entry such as
>   `'im-nova-c': { build: novaC, sizeM: 5.7 }`. The kit merges the parts, so a machine is a
>   handful of draw calls. `MACHINE_FOOTPRINT_M` in `models/index.tsx` is how much ground
>   it needs. `ProjectModel.tsx` keeps the mass driver, the town's furniture and the
>   generic shapes for a project nobody has modeled yet. `PROJECT_MODEL` and
>   `FOOTPRINT_FRACTION`, which section 3 mentions, are gone.
> - **The layout follows NASA's Moon Base plan** (Human Exploration Architecture, Volume 02,
>   December 2026): landers and reactors stand about a kilometer from the crew, joined to
>   the town by a road. The reasons and page numbers are in `baseplan.ts`.
> - **The underground view of the LIFE habitat is gone.** No published design buries it, and
>   NASA lists regolith shielding as an open question. LIFE stands on the surface.

---

## 1. Where things live

| What | File |
|---|---|
| Every competitor's model, and the registry | `ui/components/lunar-atlas/models/` |
| The parts they are built from | `ui/components/lunar-atlas/hardwareKit.tsx` |
| The mass driver, town furniture and generic shapes | `ui/components/lunar-atlas/ProjectModel.tsx` |
| Berms, foundations and tracks around each machine | `ui/lib/lunar-atlas/groundworks.ts` |
| City layout: districts, lots, streets | `ui/lib/lunar-atlas/baseplan.ts` |
| Orbital stations (the sky) | `ui/lib/lunar-atlas/skyplan.ts` |
| Ground models + beacons on the surface | `ui/components/lunar-atlas/MarkerLayer.tsx` |
| Satellites overhead | `ui/components/lunar-atlas/SkyLayer.tsx` |
| Fixed Earth backdrop | `ui/components/lunar-atlas/EarthGlobe.tsx` |
| Scene, sun, shadows, camera rig | `ui/components/lunar-atlas/MoonGlobe.tsx` |
| Load-in framing | `ui/lib/lunar-atlas/homeview.ts` |
| Camera framings (surface / orbit / sky) | `ui/lib/lunar-atlas/geo.ts` |
| Projects, orgs, races, odds | `ui/lib/lunar-atlas/seed/atlas.dataset.json` |
| Layout unit tests | `ui/cypress/integration/unit/lunar-atlas-baseplan.cy.ts` |

Read the model nearest to what you are building before starting.

---

## 2. The queue — what is still generic

Priority is set by **duplication inside a district**, because that is what a user
notices. Construction now has a model per competitor (ICON on the generic one). Comms and ISRU
are each down to a single project (Nokia; Blue Origin) on the generic model,
which is no longer duplication, just one competitor left where the generic
model already happens to be that competitor's own concept:

### Priority 1 — comms / PNT (1 of 5 on the generic model, on purpose)

| Odds | Org | Project | id | Status |
|---|---|---|---|---|
| 28% | Nokia Bell Labs | Lunar Surface Communication System | `nokia-lunar-lte` | generic `CommsPnt` (kept — it is already an LTE cell site) |
| 26% | Intuitive Machines | Lunar Relay Satellites | `im-near-space-network` | **done** — `RelaySat` (orbit, ×3) + `RelayGroundTerminal` (ground) |
| 23% | ESA | Lunar Pathfinder & Moonlight | `esa-lunar-pathfinder` | **done** — `Pathfinder` (orbit) + `PathfinderTerminal` (ground) |
| 17% | Crescent Space Services | Parsec | `crescent-parsec` | **done** — `Parsec` (orbit, ×2) + `ParsecTerminal` (ground) |
| 6% | Solstar Space | Lunar WiFi Access Point | `solstar-lunar-wifi` | **done** — `SolstarWifiPoint` (ground only) |

Solstar used to fall through to `CommsPnt` too, which put two identical
mast-shelter-dish lots side by side. Its bid has no orbital or Earth-link
piece: it is a WiFi access point derived from Solstar's Space Communicator
flight hardware, for the last hundred meters between suits, rovers and
landers. So `SolstarWifiPoint` (5 m, repeater stake to repeater stake) is a
tripod mast carrying a finned AP enclosure with whip antennas and blinking
link LEDs, its own panel and battery box, two mesh repeaters staked out on
their own panels, and a patrolling astronaut inside the coverage. There is
no dish anywhere on the lot, because every other comms lot looks up at a relay
or at Earth and this one looks across the ground. The stakes and tripod feet
are driven well below grade because the lot is seated at the mast and the
repeaters sit 2 m out.

The other four comms bids are orbiter-plus-ground builds except Nokia, which has
no orbital component to begin with, and each one answers "what's in orbit and
what's on the ground" differently on purpose:

- **IM** (`RelaySat`, ×3 stations + `RelayGroundTerminal`): an operational
  TDRS-class bus, four-panel wings, a big Earth dish, overhead. On the ground,
  a single sealed avionics package on a flight pallet with its own dish
  gimballed straight onto the lid — a delivered unit, not a built site,
  because IM's actual infrastructure is the constellation. Bigger than ESA's
  and Crescent's customer terminals (IM operates the network, they subscribe
  to one) but a fraction of the sprawling mast-shelter-array lot Nokia still
  stands on.
- **ESA** (`Pathfinder`, ×1 station + `PathfinderTerminal`): a 300 kg SSTL
  precursor with one fixed array and two staggered deployables, a small dish
  aimed at the MOON rather than Earth, and a ground lot that is little more
  than a customer's own UHF/S-band mast — Moonlight sells a service, it
  doesn't build a south-pole site.
- **Crescent** (`Parsec`, ×2 stations + `ParsecTerminal`): built on Lockheed's
  off-the-shelf Curio smallsat bus (the same one that flew Lunar Trailblazer),
  smaller again than Pathfinder, with two roughly equal dishes (comms AND
  ranging/PNT, sold as equal products) plus a flat phased-array panel for the
  navigation broadcast. Its ground terminal is the smallest MODEL in the
  district (2.0 m vs. ESA's 2.6 m) — a sealed avionics case on point feet,
  doors and a connector face, a solar panel racked up steeply on its own
  bracket, a small camera/sensor head, and a fixed patch under a radome with
  no antenna gimbal at all, because a multi-satellite network means a
  customer never has to track one specific node. Its ground FOOTPRINT is
  actually a little bigger than ESA's mast despite the smaller model — a
  squat case with a panel racked out behind it covers more ground than one
  point-mast does, so ESA keeps the smallest-footprint lot and Crescent the
  smallest model.

All three orbiters are wired through the same generalized lookup —
`SKY_SAT_MODEL` / `SKY_SAT_SCALE` / `SKY_SAT_SPAN_M` in `ProjectModel.tsx`,
keyed by project id and consumed by `SkyLayer.tsx` — and each gets its own
entry in `SKY_STATIONS` (`skyplan.ts`): 3 stations for IM, 1 for Pathfinder, 2
for Parsec, which is not a portrayal but each program's actual state (an
operational fleet, a single precursor, and a network that starts at two and
scales). Only Nokia's LTE network of small cells remains on the fully generic
`CommsPnt` terminal, which is no longer a duplicate now that Solstar has its
own lot.

### Priority 2 — surface construction (done; ICON keeps the generic model on purpose)

| Org | Project | id | Status |
|---|---|---|---|
| ICON | Project Olympus | `icon-project-olympus` | generic `ConstructionSite` (IS Olympus's own concept) |
| Redwire | Mason | `redwire-mason` | **done** — `RedwireMasonSite` |
| Astroport Space Technologies | Lunatron / Brickbot | `astroport-lunatron` | **done** — `AstroportBrickworks` |
| AI SpaceFactory | REACT / LINA | `ai-spacefactory-react` | **done** — `AiSpaceFactoryLina` |
| Astrobotic | Low-Energy Additive Construction | `astrobotic-additive-construction` | **done** — `AstroboticBinderPad` |

All five stand on the same `SiteApron` (so every lot is one size and seats via
`GRADED_DECK_FRACTION.construction`) and differ in what is on it, because the
five bids are five different processes:

- **ICON** (`ConstructionSite`): the printing gantry over a part-laid paver deck
  — the boom slews (`PrintBoom`, `SLEW_RAD`, `SLEW_PERIOD_S`).
- **Redwire** (`RedwireMasonSite`): one carrier towing the three Mason tools in
  working order — BASE grader blade, PACT padded drum, M3LT microwave sled
  glowing on the crust it has just fused — working a road strip back and forth
  (sintered behind, graded ahead), beside a compacted berm and a rack of spare
  tool heads (the tools are the product; the carrier is interchangeable).
- **Astroport** (`AstroportBrickworks`): a brick plant. An induction furnace
  (copper coil, screw-fed hopper) pours into moulds on a conveyor; bricks cool
  from orange to dull along the belt; `Brickbot` swings them onto a curved
  dry-laid blast wall whose top course ends where the arm places.
- **AI SpaceFactory** (`AiSpaceFactoryLina`): a regolith-polymer dome shell in
  visible bead courses, part-printed, with a polar arm turning on a central
  mast, polymer silos and an extruder feeding it over the shell, and an airlock
  vestibule at its foot. The nozzle runs warm, not molten.
- **Astrobotic** (`AstroboticBinderPad`): cold-cure binder, so the only lot
  with nothing glowing. A pad laid as a 3×3 grid at every stage (cured, curing,
  wet in forms, raked raw), a spray gantry rolling over the wet row, a drum
  mixer rover, and binder in caged totes.

### Priority 3 — ISRU (done except Blue Origin, which keeps the generic model on purpose)

| Odds | Org | Project | id | Status |
|---|---|---|---|---|
| 38% | Blue Origin | Blue Alchemist ISRU | `blue-origin-blue-alchemist` | generic `IsruPlant` (IS Blue Alchemist's own concept — see PvField) |
| 29% | Sierra Space | Carbothermal Oxygen Reactor | `sierra-space-carbothermal` | **done** — `SierraCarbothermal` |
| 25% | Lunar Resources | Molten Regolith Electrolysis | `lunar-resources-mre` | **done** — `LunarResourcesMre` |
| 8% | CisLune | PERDEX / CISORT ISRU Hardware | `cislune-lunar-isru` | **done** — `CisluneExcavationSite` |

`cislune-lunar-isru` joined the district after this table was first written
and fell through to `IsruPlant`, which put a second copy of Blue Alchemist's
plant on the map. CisLune doesn't process regolith into oxygen; it digs and
sorts feedstock for the plants that do. So `CisluneExcavationSite` (7.9 m) has
no reactor and no power field. It has a cut bank of spoil, the PERDEX rover
running its excavation-transit-delivery cycle (bucket drum turning in the
cut, reversing up to the sorter, tipping its lidded bed into the hopper,
driving back out), and CISORT: a sieve deck buzzing on coil springs, a
turning magnetic drum, and three bins tinted for the ice, metal and silicate
fractions. A small panel and control box carry the sorter's own power.

Three different chemistries, plus CisLune's feedstock line, which isn't one — Blue's own solar-thermal/electrolysis process,
Sierra's carbothermal reduction, and Lunar Resources' molten regolith
electrolysis — so there is real hardware difference to draw. `IsruPlant`'s
photovoltaic field and solar-thermal receiver already read as Blue Alchemist's
own premise (making solar cells out of regolith), so it keeps the generic
slot the way ICON and the eVinci reactor do elsewhere on this map.

`SierraCarbothermal` is a packaged skid rather than a field-plus-tower
installation, because that is the real state of Sierra's hardware: a
full-scale carbothermal reactor already ran in a thermal-vacuum chamber at
NASA Johnson (the CaRD demonstration), not a concept spread across open
ground. A four-post lattice tower holds a wide reactor vessel (where regolith
actually melts, with a small glowing viewport into the reaction) under a
narrower condenser stage that recovers the carbon monoxide; a hopper feeds
regolith into the reactor's crown; two horizontal tanks downstream hold
product gas; a single solar tracker (not IsruPlant's field of small panels —
Sierra buys conventional power rather than making its own cells) sits off to
one side. The hot supply line off the condenser and the cooled recycle line
back to the hopper follow the same red/blue convention `IsruPlant` uses for
its own thermal loop.

`LunarResourcesMre` reads as one machine rather than Sierra's chain of stages,
because MRE's own pitch is "no consumable reagents": there is nothing to feed
in besides regolith and nothing to recycle back besides current, so the whole
plant is one riveted crucible (the electrolyte pool itself, seen through a
viewport at a paler, hotter glow than Sierra's carbothermal flame), a single
downstream tank collecting both the oxygen and the metal off the same cell,
and a power-conditioning box wired to the crucible by a heavy copper busbar
rather than a solar array — electrolysis draws more continuous current than
a plant this size could collect on its own roof, so it plugs into the base
grid instead of carrying its own field, the same reasoning `SierraLife`'s
softgoods module uses for its own power feed.

### Night Shift — lunar night power (DONE — 7 of 7)

All seven competitors in `shared-night-shift` used to fall through to the bare
`GenericStructure` cube. **All seven now have their own models** in
`PROJECT_MODEL`, completing per-competitor hardware across all 12 districts:

| Odds | Org | Project | id | Status |
|---|---|---|---|---|
| 32% | Zeno Power | Harmonia | `zeno-harmonia` | **done** — `ZenoHarmonia` |
| 22% | Venturi Space | Lunar-cycle battery | `venturi-lunar-battery` | **done** — `VenturiLunarBattery` |
| 16% | Voyager Lunar Systems (Astrobotic) | NITE | `astrobotic-nite` | **done** — `AstroboticNite` |
| 12% | Perpetual Atomics | ENDURE Am-241 RHU | `perpetual-atomics-endure` | **done** — `PerpetualAtomicsEndure` |
| 8% | CNNC / CIAE | Chang'e lunar RTG | `cnnc-lunar-rtg` | **done** — `CnncLunarRtg` |
| 5% | Rosatom | Rosatom lunar RTG | `rosatom-lunar-rtg` | **done** — `RosatomLunarRtg` |
| 5% | ISRO / BARC | BARC / LUPEX night survival | `isro-barc-rhu` | **done** — `IsroBarcRhu` |

Since January 2027 Night Shift has been planned as a prize won on the Moon by companies
(`docs/DEPRIZE_LUNAR_NIGHT.md`, a draft). NITE is still in the race. The other six stay in
the atlas but stand in no race.

None of the seven carry solar panels, because the race's premise is surviving
354 hours of lunar night at ≤ 100 K with nothing plugged in and no sunlight.
Each silhouette is anchored to a distinct thermal/power architecture so no two
read alike at street or overview distance:

- **Zeno Power (`ZenoHarmonia`, 2.6 m):** asymmetric lander-deployable truss
  skid pairing a tall 8-fin cylindrical Am-241/Sr-90 radioisotope core tower
  with a white thermal-electric power conversion cabinet under a flat
  zenith-facing radiator canopy, linked by a two-pipe hot/cold loop.
- **Astrobotic (`AstroboticNite`, 2.8 m):** the only chemical / fuel-cell rig
  in the field (zero radial fins) — twin horizontal white insulated
  cryo/reactant pressure tanks with creased gold-MLI end domes, an oxidizer
  pump and condensate recovery sphere, a 10-rib fuel-cell stack cabinet, and a
  flat zenith radiator deck.
- **Venturi Space (`VenturiLunarBattery`, 2.4 m):** low, wide armored sled of
  six gold-MLI thermal-insulated modular cell enclosures (2×3) linked by heavy
  exposed copper HV busbars into a front BMS head (fixed charge-green SoC bar)
  under a raised variable-emittance thermal-louver hood.
- **Perpetual Atomics (`PerpetualAtomicsEndure`, 1.5 m):** compact European
  Am-241 RHU capsule and open 6-fin silver shroud suspended on spider struts
  inside a square 4-pillar aluminum TVAC thermal-test frame with a circular
  upper metrology ring, thermocouple probes, and a copper-bridged side
  thermoelectric conversion bench.
- **CNNC / CIAE (`CnncLunarRtg`, 1.8 m):** flight-heritage Chang'e Pu-238 RTG
  reusing `ILRS_GOLD` / `ILRS_GOLD_DARK` — an octagonal creased-gold MLI lunar
  surface thermal shroud on four splayed legs cradling a 12-blade
  radial-finned cylindrical core, circular top baffle cap, and side HX box.
- **Rosatom (`RosatomLunarRtg`, 3.1 m):** heaviest, broadest ILRS industrial
  profile — a horizontal 9-ribbed sage-slate cylindrical generator drum on a
  twin-runner steel sled with four wide swept X-wing radiator panels.
- **ISRO / BARC (`IsroBarcRhu`, 1.6 m):** compact stepped circular lunar-deck
  plinth carrying a bronze Am-241 isotope canister inside a lantern-like
  protective thermal cage of seven stacked concentric baffle rings and six
  vertical cage bars, capped by a domed hood and side LUPEX conduction sensor
  box.

Every model is authored in real meters inside its `..._M` scale wrapper,
bedded below grade (`minY` between −0.16 and −0.20 m), and carries an explicit
`PROJECT_SIZE_M` and `FOOTPRINT_FRACTION` entry. Sub-2.5 m units scale
smoothly via `DISPLAY_FLOOR_M` while preserving relative size order.

### Not actually duplicated (lower priority)

- **`thales-mph`** renders the generic `habitat` model, but that model *is* the
  MPH — it was rebuilt as the MPH deliberately. Habitat district is fully
  differentiated (MPH / Lunar Cruiser / LIFE).
- **`westinghouse-fission-surface-power`** renders the generic `power` model,
  which *is* the eVinci. Power district is fully differentiated (Lockheed / IX /
  eVinci).
- **Placeholder GLBs**, replaced: `blue-origin-blue-moon-mk2` used to render
  `insight-lander.glb` (an InSight Mars lander standing in for Blue Moon). It
  now renders `BlueMoonMk2` — splayed bipod landing gear on gold-MLI lower
  struts, a windowed crew module with a deployable ladder opposite the
  docking hatch, two open lattice bays exposing the propellant tanks, and a
  tapered ascent hull and nose, built off NASA's own Artemis renders of the
  selected lander. `spacex-starship-hls` used to render `starship-hls.glb`,
  which was Ship 24 (an Earth-launch test article, flaps and heat shield) cut
  off its booster. It now renders `StarshipHls`: no flaps or tiles, landing
  legs on the aft skirt, a ring of landing thrusters high on the hull, crew
  windows under the nose, and an airlock elevator down to the deck.
- `blue-origin-blue-moon-mk1` used to render `viking-lander.glb`, then a
  purpose-built `BlueMoonMk1`. It now renders `bluemoon-mk1.glb` (purchased
  model; `modelURI` on the dataset entry). `BlueMoonMk1` remains the loading
  fallback only — `ProjectModel` branches on `modelURI` before
  `ProceduralModel`, so removing the URI would put the procedural lander back.
  VIPER still stands beside it. The GLB's feet are on the cardinal axes and
  its named front is +Z, so the rover sits on the diagonal between the +X and
  -Z feet rather than on the +X gap, which only clears the procedural legs.

### The landing zone — Touchdown (DONE — 6 of 6)

`shared-next-landing` was the newest race and the least differentiated. **All
six vehicles now have their own models**: `blue-origin-blue-moon-mk1`,
`cnsa-change-7`, `astrobotic-griffin`, `im-nova-c`, `firefly-blue-ghost` and
`ispace-apex`. Nothing in this race falls through to the generic `Lander` any
more.

**What tells them apart, in priority order.** This matters because six
four-to-six-legged landers on one pad is exactly the situation where a later
edit "harmonises" two of them back into looking alike:

| | Body | Gear |
|---|---|---|
| Blue Moon MK1 | purchased GLB, tall barrel | 4 legs on the cardinal axes |
| Chang'e-7 | low boxy bus, two flat wings | 4 gold tubes, gold runs to the pad |
| Griffin | hexagonal basket of solar panels | 4 bare aluminium, no gold at all |
| Nova-C | 4 m column tapering to a cone | **6** legs, lattice of thin tubes |
| Blue Ghost | squat octagonal pyramid + chimney | 4 single thick tubes, flat oval skids |
| ULTRA | crown of upright black solar slabs under a dish | 4 black bipods, polished damper cartridge, flat round discs |

**`ispace-apex` draws ULTRA, and the id is a lie you should not "fix".** ispace
cancelled APEX 1.0 on 27 March 2026, folding it and the Japanese Series 3 into
one lander called ULTRA and dropping the VoidRunner engine with it; APEX 1.0 is
gone from ispace's own spacecraft lineup. The project id stays `ispace-apex`
because it is a stable key that three layers and a dataset reference — the same
situation as `astrobotic-griffin` covering Peregrine. Renaming it is a
migration, not a typo fix.

ULTRA is the only entrant whose silhouette is mostly what stands **on** the body
rather than the body itself, which is why it survives next to five other
landers: a crown of tall black solar slabs standing on end at uneven heights,
with a high-gain dish above them. Its skirt narrows going *down*, the inverse of
Blue Ghost's pyramid. At 3.6 m high by 3.3 m wide it is the second-smallest pad
in the district, and **height is its largest dimension** — true of only one
other vehicle here (Nova-C), so `PROJECT_SIZE_M` describes its height and the
dish rim is derived to land on that figure exactly rather than placed by eye.
Its panels are near-vertical on purpose and that is *not* a violation of the
sun-rake rule: the rule governs installations that get to choose their own
orientation (the base's solar farm), and a lander's body-mounted array does not
— ispace sells ULTRA for high-latitude and far-side sites where the sun never
climbs far off the horizon, which is what a panel on end collects.

Earlier revisions of this doc claimed the *gear finish* was what separated
these. **That is no longer true and should not be relied on:** Blue Ghost is
gold-over-bare-metal at the knee, the same scheme as the Blue Moons. Body shape
is the reliable discriminator; on gear, use leg count and topology (bipod vs
single tube vs lattice) and pad type (round dish vs flat oval skid).

`BlueGhost` is the squat one — 3.5 m across on a 2 m stack, so **width is its
largest dimension**, the opposite arrangement to Nova-C directly below it in the
file. Its silhouette is an octagonal truncated pyramid that narrows going up with
a tapered chimney and an overhanging dark cap on top; nothing else in the atlas
has that, and it identifies the vehicle at distance far better than livery does.

Two things worth knowing before touching it:

- **Its solar panels sit flush on the sloped faces, and that is load-bearing.**
  The pyramid already tips its faces up ~33°, so flush is *also* well-aimed under
  this scene's 44.5° sun. `BG_RAKE` is derived from the two body radii, and its
  sign is the **exact opposite of Griffin's** (`+32.5°` up here versus `-17.4°`
  down there) because Griffin's basket opens upward while this pyramid narrows
  upward. Both are derived rather than written down precisely so that pair cannot
  drift into agreeing.
- **Its instrument booms are deliberately short.** The real electrodes deploy
  tens of metres; the booms here stop at 1.6 m, inside the 1.75 m footpads,
  because the footprint radius comes off `PROJECT_SIZE_M` and anything past the
  pads would have this model overlapping its neighbours on the pad.

Its accent is the collar at the chimney's base. Firefly's `brandColor` is
`#FB7185`, which is not a colour the real hardware carries anywhere, so unlike
Nova-C and Chang'e-7 this one is a pure house-rule band rather than a happy
match — the references' Firefly mark, NASA insignia and flag are all withheld.

`NovaC` is the one vehicle here **whose largest dimension is its height**: a 4 m
column on a 1.56 m hexagonal bus, famously about the size of a phone box. The
generic drum it replaced had both the proportion and the axis wrong. Its
silhouette is the taper — a straight hexagonal prism that narrows into a cone at
the bottom with the engine emerging from the point.

Three notes before touching it:

- **It does not reuse `RACER_BLUE`**, even though Moon RACER is the same operator
  and is defined directly below it. That constant is the blue RACER is *painted*;
  Nova-C is a white bus over a dark grey lower body. Sharing a hex between
  vehicles only earns its keep when the colour is the cue (`ILRS_GOLD`).
- **`NOVAC_APOTHEM` is not `NOVAC_BODY_R`.** Fittings mounted on a hexagonal
  *face* seat on the apothem; only the corner seam strips seat on the
  circumradius. On a 0.9 m body those differ by 12 cm, so confusing them buries a
  panel.
- **The panels live on the straight prism only.** A flat panel spanning the taper
  is half-buried at one end of its run and standing off at the other — the same
  failure `mk1SkirtR` and `novacConeR` exist to prevent.

Its accent lands on the solar panels' inboard edge rails, because IM's own
`brandColor` is `#F97316` and the reference panels carry a bright orange stripe
down exactly that edge. The house rule and the real hardware wanted the same
paint in the same place, as with `ILRS_RED` and Chang'e-7's flag red.

`Griffin` draws **Griffin, not Peregrine.** The project's dataset name is the
family label "Peregrine & Griffin Landers" and those are two genuinely different
vehicles — Peregrine is roughly a quarter the payload class and under half as
wide. One project covers both because the shared goal's win test makes the slot
the *operator*, not the vehicle; splitting them would hand one company two
outcomes in the same market and churn the on-chain `teamIds`. A model can only
draw one silhouette, and three things already pointed at Griffin: the
`PROJECT_SIZE_M` figure is Griffin's, the DePrize outcome names "Griffin Mission
One", and Peregrine's one flight never landed.

Its geometry is a hexagonal basket of body-mounted solar panels that **flares
outward as it rises**, so the cells face outward and slightly *down*. That was
read off the plan-view render, not assumed — it is the opposite of the inward
taper a lander skirt is usually drawn with, and `GRF_SKIRT_RAKE` is derived from
the two basket radii rather than written down separately so the two cannot
disagree. Four creased gold MLI spheres stand proud of the panel rim (low segment
counts plus `flatShading` on purpose: a smooth high-poly gold sphere reads as a
chrome ball bearing, and what these are is a blanket with folds in it), with a
hexagonal payload funnel in the middle of them and two open-lattice ramps
deployed up and outboard.

Griffin is also the second model whose `PROJECT_SIZE_M` figure is a **horizontal**
span rather than a height (4.5 m across the legs by 2.0 m tall, both off
Astrobotic's own dimension arrows). On a vehicle this flat the ramps are the one
part that could quietly become the widest *or* the tallest thing on it, so both
are asserted.

`ChangE7` is defined next to `ILRSBase` rather than up with the Blue Moons, and
deliberately: it is the same agency's hardware and reuses `ILRS_GOLD`, so
keeping the two blocks together is what stops the CNSA gold being written out as
two hexes 8000 lines apart that then drift. A low boxy gold-MLI bus on splayed
four-leg gear, two solar wings deployed near-flat off the flanks, a deck
carrying a steerable Earth dish / omni whip / mast camera / propellant pair, a
science boom out over the regolith, and the rover ramp down off the front.
`Griffin` is defined immediately after it, for a second mechanical reason on top
of that one: both reuse `solarFaceMaps()`, so both have to sit below it.

Two things about it are worth knowing before touching the next lander:

- **Its `PROJECT_SIZE_M` figure is a horizontal span, not a height.** The 4.8 m
  is the deployed wing span tip to tip, with the 4.2 m leg span inside it. Every
  other model on this list is sized by its height, so this is the one where
  getting the axis wrong would silently scale the whole vehicle. Only the
  comment changed; the number did not, so footprints and the `ROSTERS` rosters
  were untouched.
- **Its wings are NOT sun-raked**, which looks like a violation of the solar
  array house rule above and is not. That rule exists for `VerticalSolarArray`,
  which is a *tracker* and is therefore drawn wrong if it ignores the sun. A
  fixed deployable on a vehicle that landed where it landed has no such
  obligation, and both references show Chang'e wings flat.

### The habitat district — the two flagship programs (2 of 2 done)

`crewed_base` and `habitat` are one `ProjectType` now (`habitat`) — a base
isn't a different kind of hardware from a habitat module, just more of it
integrated together, so Artemis Base Camp and ILRS compete on the same
district ground as the MPH, LIFE and Lunar Cruiser modules (see
`BASE_PLAN.habitat` in `baseplan.ts`). Both keep explicit `PROJECT_MODEL` overrides rather than
falling back through `project.type` — `nasa-artemis-base-camp` renders
`CrewedBase`; `ilrs` renders `ILRSBase`. This
pair used to be Artemis Base Camp racing `nasa-artemis-iii` — NASA's own
precursor crewed landing — which was a data bug, not a race: the shared goal's
own description said the two were sequential, not competing, and the
"crewed landing" hardware it stood in for is already raced properly in
`shared-crewed-lander` (`spacex-starship-hls` vs `blue-origin-blue-moon-mk2`).
`nasa-artemis-iii` was removed as a project (its landing milestone folded into
`nasa-artemis-base-camp`'s own milestones), and the China–Russia International
Lunar Research Station (`ilrs`, org `cnsa-roscosmos`) took its place as the
core's actual second competitor — a real, independently-developed, publicly
documented program targeting the same capability at the same pole, on a slower
public timeline (crewed utilization from 2036 vs. Artemis's early-2030s
target).

`ILRSBase` was rebuilt a second time to stand as a real second base rather
than a construction footnote. CNSA's own public roadmap has two horizons, not
one: a single-mast "basic model" through 2035, then an "extended model" in the
2040s officials describe as reaching "considerable scale and stable
operation," hubbed to a second station in lunar orbit (see the `ilrs-extended`
milestone in the dataset). The rebuilt model portrays that later state: the
same shared power/comms mast and fan (`IlrsMast`, unchanged) now sits over
**five** modules (`IlrsModule`, up from three) linked by raised causeways on
support posts (`IlrsCauseway`) rather than standing as five separate,
unconnected landings; a second, independent Earth-link mast off on its own
footing (`IlrsCommsTower`) gives the station redundant comms instead of one
dish for everything; a fixed ground-mounted PV field in the mast's own gold
livery (`IlrsPvFarm`) is the visible sign the station now generates more power
than one fan can carry; and a cargo stack still mid-unload (`IlrsCargoLander`,
now ×2) keeps the "still under construction" honesty the basic-model version
had — ILRS grows by accretion, module by module, at every stage of its
roadmap. `PROJECT_SIZE_M['ilrs']` grew from 13 m to 21.9 m and its footprint
radius from 6.5 m to 12.86 m (confirmed with `scripts/tmp-ilrs-check.ts`,
since deleted) — still well under Artemis Base Camp's 38 m / 19 m, keeping
Artemis the larger of the two the way the higher odds argue it should read,
but no longer a small cluster next to a monument.

Growing ILRS this much cost the habitat district real ground, and where that
ground comes from changed with the layout. It used to come out of a fixed
budget: the race stood on a paved hardstand inside a ring road, so a bigger
ILRS meant widening the ring itself, and the ring was near its ceiling because
the power district's own lots were closing in on it from outside.

There is no ring, and no hardstand. The base is a street grid on 55 m cells
now, and the race has a four-cell 110 x 110 m superblock of its own
(`CITY_BLOCKS.habitat`, the far end of the north side), so growth comes out of
the block's frontage. `districtSlots`
walks each of the block's four sides in the order the district's `faces` asks
for — North Avenue first for the habitats — and stands each plot, largest
first, at the first station that is a setback off that street and clear of
every lot already placed. A model that outgrows its block does not overlap
anything; it falls back to the block centre, which the unit tests catch
because every lot has to sit exactly a setback off the street it fronts.

That is a much cheaper place to grow than the ring was. The ring's diameter
was shared by every plot at once, so one big model widened the whole thing; a
block has about 300 m of frontage round four streets, and a big model just
takes more of one side. Blocks are whole grid cells, so no district's keep-out
needs retuning after a size change: its keep-out is its block, inset to the
setback line. But the town is packed with no spare cells, so a race that
outgrows its block needs another cell, and that moves its neighbours — the
unit tests check both that every block fits its roster and that none fits in
a cell less.

The landing zone kept its own separation for the same reason it always had
one. `BASE_PLAN.lander` sits 280 m southwest down Main Avenue, past the end of
town, standing beside the road as a `flank` with no city block at all, because
a descending lander has to clear the nearest structure by more than the 30 m
ejecta-standoff floor the unit tests assert.

---

## 3. Recipe for adding a per-competitor model

1. **Size it.** Add the project's largest real dimension to `PROJECT_SIZE_M` in
   `ProjectModel.tsx`, in meters, with a comment saying which dimension it is and
   where the number comes from. Public figures where they exist, honest estimates
   otherwise.

2. **Author in meters.** Define a scale constant that inverts the size entry:

   ```ts
   const FOO_M = UNIT_MAX_DIM / (PROJECT_SIZE_M['org-project'] ?? 12)
   ```

   then wrap the model in `<group scale={FOO_M}>` and write every dimension
   inside in real meters. This exactly cancels the model-size normalization, so
   a 2.6 m dish really is 2.6 m next to a 1.85 m astronaut. Every recent model
   does this (`IXP_M`, `LIFE_M`, `MPH_*`, `SAT_M`).

3. **Register it** in `PROJECT_MODEL` (bottom of `ProjectModel.tsx`), keyed by
   project id.

4. **Check the footprint.** The district packer spaces lots by
   `footprintRadiusM(project)` = `projectSizeM × FOOTPRINT_FRACTION[id] ?? 0.5`.
   If your model is mostly mast (tall, narrow feet), add a `FOOTPRINT_FRACTION`
   entry or it reserves a lot twice as wide as it needs — see the Lockheed FSP
   entry (`0.21`).

5. **Update the test roster.** `ROSTERS` in
   `cypress/integration/unit/lunar-atlas-baseplan.cy.ts` mirrors those footprint
   radii by hand. Change a size and you must change the roster, or the packing
   assertions are testing a colony that no longer exists.

6. **Verify numerically, then look at it.** See §5.

---

## 4. House rules learned the hard way

These are all mistakes that were made and fixed in this scene. They are cheap to
avoid up front and annoying to find later.

- **Nothing floats, nothing hovers.** Bed every foot, pad and fitting a few
  centimetres *into* what it stands on. Footings should run below grade — a pad
  resolved exactly at `y = 0` lifts clear of any hollow it lands over. Bedding an
  edge a centimetre into regolith is invisible; hovering is not.
- **Nothing is coplanar.** Detail laid flush on a face (cell strings, seams,
  decals) strobes as the camera moves. Stand it proud by 2–4 cm.
- **Fittings on a curved hull need the curve.** A flat frame tangent to a
  cylinder stands off it at the rim. Either sink a *deep* collar into the wall or
  solve the surface height — see `mphFlankZ` in `ProjectModel.tsx`.
- **Check every rotation sign.** This has bitten three separate models. About
  `+X`, a positive rotation carries `+Z` toward `−Y` (i.e. *down*) and lifts the
  far end of a deck laid along `+Z`. Ramps ended up buried at the sill and a
  metre in the air at the foot; the relay's dish aimed 8° into the regolith. If a
  sign is not obvious, compute the resulting world vector in a scratch script.
- **Hemisphere end caps dome the wrong way** if the mirror sign is wrong; the
  give-away is a berthing port that floats off the hull.
- **The sun is at bearing 0°, elevation 20°** (`SUN_LOCAL_BEARING_DEG` and
  `SUN_LOCAL_ELEV_DEG` in `lib/lunar-atlas/sun.ts`, the only place to change it). The sun never gets near the
  zenith here, so solar arrays are **turned onto the sun's bearing and raked
  back to its elevation** rather than lying flat — which at 20° stands them
  nearly upright — and radiators lie **flat** to see the cold zenith. Both facts are
  already argued in the MPH and relay comments. The default sun
  is FIXED (the "Real sun" control is the exception), so nothing here may be
  justified by the sun moving.
- **The Earth sits within a few degrees of the horizon**, so an Earth-pointing
  dish is nearly horizontal — never nadir. Earth itself is now drawn (see
  `EarthGlobe.tsx`): a fixed backdrop sphere at a bearing and elevation
  inside the real libration range, drawn 2.4x its real angular size
  (`EARTH_PORTRAIT_SCALE`), at a portrayed distance because the true 384,400 km is past this
  scene's far clip plane and star shell — the same cheated-distance
  rule `skyplan.ts` already uses for satellite altitude.
- **Shadows anchor hardware**, so let models cast them. The exception is
  anything far off the ground: the sun's shadow camera is a ±400 m box on the
  colony, so use `castShadows={false}` (as `SkyLayer` does).
- **Glazing must not cast shadows** — a shadow map is binary and a transparent
  dome would black out the ground beneath it. `SurfaceAnchor` handles this, but
  it means authored opacity has to be set before shadow flags are read.
- **Clone materials** for anything instanced more than once, or the per-instance
  district dim gets fought over by every copy.
- **Emissive accents** in the operator's colour are the house signature: hatch
  lights, boresight markers, ring bands. Keep them small and `toneMapped={false}`.
- **A GLB with no skeleton cannot be re-posed.** `astronaut.glb` was a single
  rigid mesh (no skin, no animation track — check with the raw JSON chunk, not
  by eyeballing the render) frozen in an arms-out reference pose that read as
  the Vitruvian Man. There is no fix for that short of new geometry, so it was
  replaced with a procedural rig (`AstronautRig` / `PatrollingAstronaut` in
  `ProjectModel.tsx`) built from actual hinge groups and driven by `useFrame`
  — the same approach as the LTV's wheels or the print gantry's boom. It is
  now a shared component: drop `<PatrollingAstronaut center={[x, z]}
  radius={r} seed={n} accent={accent} />` into any model for a walking figure
  that wanders a bounded patch rather than standing frozen, in whatever local
  units that model already authors in (see its `fitHeight` prop, which
  follows `GLBModel`'s convention exactly).
- **Site clutter is a shared prop layer, not per-project geometry.**
  `CargoPallet`, `CableReel`, `TailingsPile`, `UtilityCart`, and `ScorchMark`
  (all in `ProjectModel.tsx`, right after `PatrollingAstronaut`) are hand-
  placed into the generic models (`IsruPlant`, `Power`, `Habitat`,
  `CommsPnt`, `ConstructionSite`, `CrewedBase`) and into `ILRSBase`, the same
  deliberate way the ISRU plant's own staged feedstock or the print site's
  paver stacks already were — never inside a per-competitor model, and never
  a random scatter, because an item clipping into a reactor or a dish is
  worse than no item at all. They're authored directly in real meters like
  `Strut`/`LandingPad`, since every call site already authors its own
  geometry that way before its outer `scale={..._M}` wrapper normalizes the
  whole assembly. `ScorchMark` is the un-paved counterpart to `LandingPad`'s
  built-in `PAD_SCORCH` core — for hardware that touches down straight on
  graded regolith (`IlrsCargoLander`) rather than getting a full engineered
  pad.
- **A standardized logistics prop family, for "operational" rather than
  "decorative" clutter.** `CargoCrate`/`CrateCluster`, `SparePartsPallet`,
  `BatteryStack`, `FramedTank`, `JunctionBox`, `WorkLightTower`,
  `CargoTrailer`, and `BrickPallet` (`ProjectModel.tsx`, right after
  `ScorchMark`, before `RoverDepotYard`) are a second, larger clutter family
  alongside the first — the difference is that every one of these reads as a
  *recognizable logistics unit* rather than a resized box: `CargoCrate` comes
  in four real size/proportion families (small/medium/large/a long
  antenna-or-drill case) rather than one cube rescaled, each with corner
  handle blocks and a stenciled placard; `SparePartsPallet` racks an actual
  wheel beside cut pipe stock and a coiled hose rather than dropping a bare
  wheel on the regolith; `BatteryStack`'s status LEDs are a fixed
  charge-green rather than any org's accent, because a battery's own
  indicator is never a team's brand color. All of them take a small `seed`
  for deterministic yaw/variant/color variation, all are authored in real
  meters like the first clutter family, and a couple of each have already
  been hand-placed into the generic models (`IsruPlant`, `Power`, `Habitat`,
  `CommsPnt`, `ConstructionSite`, `CrewedBase`, `ILRSBase`) as a first taste
  — the fuller per-district logistics/maintenance/utility treatments this
  family exists for (a real cargo yard, a real maintenance bay, a utility
  ring around the habitats) are each their own follow-up pass, not done yet.
- **The rover district's own lot is shared infrastructure, not a
  competitor's model.** `RoverDepotYard` (`ProjectModel.tsx`, right after
  `ScorchMark`) is a compact 13 x 10 m paved apron with three marked bays,
  charging bollards, a wheel-service canopy, and yard lights. It exists
  because the rover race's actual hardware never parks anywhere — the whole
  field shuttles the length of the spine and back (see `PATROL` in
  `baseplan.ts`) — so every competitor's own plot in that district is bare
  regolith by design, and a literally empty district reads as a gap rather
  than as that story. Two of the three bays are filled (not three, not
  zero — see the section's own comment for why), with `RoverBody` — the
  generic unbranded rover shape kept as the fallback for a future competitor
  with no custom model — parked in a flat neutral tone rather than any org's
  accent, so a depot spare never reads as one team's race entry benched
  there. It has no `PROJECT_SIZE_M`/`TYPE_SIZE_M` entry (it isn't a
  project): `MarkerLayer`'s `depotCorner` computes its own position by hand,
  on a lot beside the HEAD of the depot's own branch rather than on
  `BASE_PLAN.rover`'s own centre, which is the middle of the branch's turning
  circle and would put the apron under the pavement. Worth noticing how much
  simpler this got with each version of the plan: it began as an arcsine swing
  and a radius solved against a circle, because the two roads a district
  fronted were a circle and a radial; it became a pair of flat offsets when
  those became a spine and a perpendicular branch; and now that a district
  fronts ONE road it is just a distance along that road and a distance across
  it, both in the road's own frame. `BASE_PLAN.rover.block` is sized for these
  two rather than for the roster, which is the honest way round — at 2.3 m an
  LTV needs almost no ground, and nothing in the roster ever parks — and
  `scripts/pack-size-tmp.ts` counts them in when it reports the district's
  margin.
- **A driving competitor is framed where it IS on the road — the camera comes
  to the rover, the rover never comes to the camera.** Because the fleet
  shuttles the spine rather than parking (see `PATROL`), a rover's real position
  is never its own bare corner lot (`dir`) and isn't even a fixed road point:
  it's wherever the run has carried it. `CompetitorPlot`'s `useFrame` publishes that
  live surface direction every frame into `LIVE_PATROL_DIR`
  (`MarkerLayer.tsx`, keyed by project id), and the page's `flyToProject` reads
  it so picking a rover from the list zooms straight to it on the road. Opening
  the race rolls the fleet to a stand *in place* (throttle eased to zero) so
  the vehicles sit still while the camera flies in — it deliberately does NOT
  roll them back to any start line, which read as a teleport. The fallbacks, in
  order, are the rover's road *start* position (`standDir`, precomputed into the
  shared `ColonyLayout.plots` table by `buildColonyLayout` for the one frame
  before the model has published anything) and then the plot itself for
  anything that doesn't drive.
- **The rover district's gas/recharge station is its own freestanding site,
  not a corner of the depot yard.** `RoverGasStation` (`ProjectModel.tsx`,
  defined just above `RoverDepotYard`) is a second 10 x 8.8 m paved
  forecourt with its own apron, curb, and terraced skirt (same techniques as
  `RoverDepotYard`'s own — see the `TerracedSkirt` house rule below), placed
  by `RoverGasStationSite`
  (`MarkerLayer.tsx`, right after `RoverDepotSite`) on the OPPOSITE side of
  the depot branch from the depot yard: the same `depotCorner` call with the
  same distance back from the dead end and the same setback across the branch,
  just the other sign (`side` of `-1` instead of `+1`) and its own (smaller)
  footprint radius, so the two take the lots either side of the head of the
  branch, facing each other across the one straight road they both front
  rather than crowding one lot. The forecourt itself is a canopy on four posts (bigger
  than `ServiceCanopy`'s single wheel-hoist shed, since this is meant to
  read as its own site's principal structure) over two `GasPumpIsland`s,
  each with a glowing readout panel and a nozzle racked on a coiled hose
  (deliberately ambiguous between a high-current connector and a cryogenic
  nozzle, since a future competitor's hardware could plausibly be either),
  fed by a pair of `PropellantTank`s via visible piping (`Strut`), a
  `StationSign` pylon taller than the canopy, painted approach lanes
  (`LaneDashes`) leading a vehicle in from the forecourt's own entrance, an
  `AttendantBooth` with a window/door/antenna at the back corner (staff is
  what tells a forecourt apart from a bare pair of pumps), a little supply
  clutter beside it from the shared prop library (`CableReel`, `CargoCrate`),
  two `CornerBollard`s marking the entrance, and its own `PatrollingAstronaut`
  (a different seed than the depot's own mechanic, so the two never
  synchronize). Every fixture's bounding box was checked by hand against
  every other one and against the apron edges before this was called done,
  the same discipline `RoverDepotYard`'s own tight footprint already
  demanded.
- **A rigid apron's own skirt has to be terraced and flared, not a straight
  vertical-walled block, or it reads as a floating slab.** Both
  `RoverDepotYard` and `RoverGasStation` seat on the HIGHEST ground under
  their own footprint (`footprintSeatRadius` in `MarkerLayer.tsx` — a rigid
  apron cannot sink into a slope), which on this ridge's terrain is often
  enough above the surrounding regolith that a single hard-edged box of fill
  under the apron left a visible gap or a plainly man-made vertical wall on
  the downhill side — the whole pad read as hovering on a plinth rather than
  resting on the ground. `TerracedSkirt` (`ProjectModel.tsx`, shared by both)
  fixes this the same way `LandingPad`'s own cone-frustum skirt already
  does for a circular footprint (see its comment), adapted for a rectangle:
  four stacked courses, each a little lower and a little wider than the one
  above, reaching 3.6 m down and 2.8 m out from the apron's own edge —
  roughly double the straight box this replaced on both counts. There is no
  longer a single hard vertical edge for a slope mismatch to expose;
  whichever course the true ground actually intersects, everything below it
  is already buried and everything above it reads as a deliberate stepped
  foundation.
- **The base's own solar farm is the one large installation that belongs to
  no race.** `SOLAR_ARRAYS` (`baseplan.ts`, right after the district keep-out)
  sites it and `SolarFarmSite` (`MarkerLayer.tsx`, just before
  `InterDistrictFiller`) stands it up, out of `VerticalSolarArray`
  (`ProjectModel.tsx`, just before `ServiceCanopy`), whose layout is
  `solarArrayFrame` in `baseplan.ts`. 63 sun-tracking ground-mounted arrays in
  two fields, one on each flank of the spine — a 4x7 of 28 on the industrial
  flank and a 5x7 of 35 by the habitats, which is the larger because that is
  where the continuous life-support load is. Both are COMPLETE rectangles, and
  for the habitat field that is what caps its size rather than the ground: the
  pocket is hemmed by the ISRU plant, the rover and the spine's setback, and a
  bigger lattice loses corners to one of the three. Bigger rectangles exist
  further out, but only by walking the field north of where it belongs.

  Four things about it are geometry rather than decoration, and all four are
  asserted in `lunar-atlas-baseplan.cy.ts` because all four would look
  perfectly fine in a screenshot if they broke:

  - **The arrays are raked back to face the sun.** At this sun elevation that
    stands them nearly upright.
    Orientation is taken from `SUN_DIR`/`SUN_LOCAL_ELEV_DEG` rather than
    written down: the site hands `SurfaceAnchor` the sun vector as `noseAlong`
    (which lands the face normal, the model's own `+X`, on the sun's azimuth)
    and the model lifts it by the sun's elevation. So the farm cannot face
    somewhere the light is not. The elevation's sign was confirmed against the
    resulting world vector, per the house rule above — negated, it points
    88.9° off, into the ground.
  - **Nothing structural stands in front of the face.** This sounds like it
    could not go wrong and it already did: an earlier version hung the assembly
    off a 10 m mast on a yoke, and because the yoke offset the panel to `-X`
    while the mast stayed at `0`, the mast stood in *front* of the face and ran
    2.5 m past the top of it. Every panel in the field had a pole through the
    middle of it and the scene still rendered as a tidy solar farm. The layout
    therefore lives in `solarArrayFrame` as plain numbers, and the spec checks
    every structural node's signed distance from the face's own plane. Note
    that the mast was not merely ugly, it was the wrong argument: masts are for
    buying HORIZON on a single lander's array, and buy a 40-array field
    nothing.
  - **Each field is surveyed to something, and the two are surveyed to
    different things.** Field 0's rows run square across the sun's bearing, so
    a row's shadow lands on open ground and never on the next row — that is
    the default, and it makes the shadow check true by construction. Field 1's
    run PARALLEL TO THE HABITAT ROAD instead: it shares a frame with that
    street from most of the spine, and a lattice at its own private angle next
    to the one strong line near it reads as debris rather than as plant. What
    the spec asserts is the discipline — every field's rows are parallel to a
    bearing written down elsewhere on the plan — plus which field got which.
  - **The row pitch is derived from the shadow, not declared.** And derived the
    way the shadow actually lands: from the casting array's TOP edge to the
    receiving array's LOWER edge (`SOLAR_SHADOW_PITCH_M`). Centre-to-centre
    against the array height is the tempting version and it is wrong by two
    panel reaches — about 4 m here, which is half the answer, and wrong in the
    permissive direction. Because field 1's lattice is deliberately off the
    sun's axis, the spec checks every PAIR of arrays in the farm rather than
    just the pitch constant: for a lattice off the sun axis, the pitch alone
    stops being proof.

  The face itself is a texture, not geometry: `makeSolarFaceMaps` bakes a 3×3
  module grid with cell lines, busbars and interconnect dots into one 1024²
  albedo plus a **roughness map**, shared by every array. The roughness map
  is the part that makes it read as glass — matte rails against glossy laminate,
  where the CONTRAST is what the eye reads, not either value alone. The gloss
  is a `clearcoat` over a dark diffuse base rather than a low roughness on the
  base, because that is literally what a module is (cells under glass) and
  because a metallic near-mirror crawls: it reflects the environment at a
  frequency finer than a pixel and the renderer cannot filter it. The scene's
  PMREM lunar environment gives the clearcoat something stable to reflect.

  Siting was measured, not eyeballed (`scripts/open-ground-tmp.ts` maps the
  clear ground). Both fields sit in pockets that reach in toward the spine, so
  each is served off the main street and needs no road of its own — but set
  well back from it (13 m at the closest, 26 m on the industrial flank), because
  traffic throws regolith and dust on a blanket is the standing problem with
  lunar PV. Putting the two on OPPOSITE flanks is
  also the strongest form of the reason any real plant distributes its
  generation: no single impact or dust event reaches both. Both are far from
  the landing zone: the nearest race ground stands 59 m off the pads and the
  nearest array 194 m,
  which is the reason the *other* large empty area — the ground beside the
  landing zone — has to stay empty. Ejecta on an airless body leaves at orbital
  speed and does not come back down, and unlike a habitat a panel cannot be
  bermed.
- **The ground between districts is filled by one base-wide layer, not by
  any one district's model.** `InterDistrictFiller` (`MarkerLayer.tsx`,
  after the rover depot and gas station sites and the underground
  construction marker) renders once for the whole colony rather
  than per-district — it's the fix for the fact that most of the plan by
  *area* is neither a district nor a road, and that open regolith is most
  of what the camera sees on approach. It places four things:
  - a scattered boulder field (`Boulder`/`boulderClusterLayout` in
    `ProjectModel.tsx`, right after `SurveyTripod`, before
    `RoverDepotYard`) — native rock, not manifested cargo, so it belongs on
    unclaimed ground in a way none of the logistics props do — spread
    anywhere on open ground by walking each road run at a fixed stride and
    scattering off to either side with a low keep-rate (reads as scatter,
    not a filled band);
  - street lights (`StreetLight`, a neutral-colored wrapper around the
    depot's own `DepotLightMast`, now parameterized by height/boom length
    so one fixture serves both) along the spine and every branch and spur.
    The fixture is the settlement's light standard — a telescoping mast on a
    sintered ballast block, with a cable-stayed blade head whose top face is
    its radiator — built as three merged geometries shared by every post
    (`getLampGeometry`). `StreetLight` sinks the post by `SEAT_LIFT` so it
    stands on the terrain while its pool stays above the road;
  - staged cargo along the road shoulders — `CrateCluster`,
    `CableReel` (paired with a small `CargoCrate`), `SparePartsPallet`, and
    `BrickPallet`, all exported from the logistics prop library
    specifically for this — because a crate stack or a cable reel reads as
    something a hauler dropped off, so unlike the boulders this one stays
    close to a road on purpose rather than scattering anywhere;
  - a small fleet of parked `Excavator`s (`EXCAVATOR_COUNT`, six) standing on
    the road shoulders, nosed lengthwise along the run they sit on because a
    grader working a shoulder parks with the road, not at a random angle to
    it. These are held to a tighter district margin than the boulders (9 m
    rather than standing well clear): this fleet works right up against a
    district's own edge, which is the whole reason it reads as active.

  All four are kept off every district's own ground — and off the solar farm's
  — by `withinDistrictGround` (`baseplan.ts`, right after `BASE_PLAN`), which
  is read straight off each district's own roads rather than hand-tuned per
  district: `districtGround` returns a CAPSULE along each of a district's
  roads, `block` wide, and the keep-out is the union of those plus one capsule
  per planted solar row. Note the farm reserves its ROWS and not its whole
  rectangle: the clear ground between two rows is a shadow gap rather than a
  yard, so a boulder standing in it costs the field nothing, where a farm that
  claimed its own gaps would sterilize most of the flank it stands on. That replaced a single
  radius in spine coordinates, which had to be as large as a district's
  longest dimension in every direction — fine when every district was a
  compact block on the spine, and hopeless once a district became a 130 m
  branch with a 38 m spur off it, since a circle big enough to cover the
  branch's far end covers a great deal of open ground nobody is ever going to
  build on. It stays deliberately generous within each capsule, though: it
  doesn't know a district's live roster, only the widest spread its `block`
  allows, so a competitor added later can never find a rock, a lamp post, or a
  crate sitting on its future lot. The street lights and the
  roadside cargo are both placed by walking each road run at a fixed stride
  and dropping something once enough *open* road has accumulated since the
  last one — an evenly-spaced-station approach was tried first for the
  lights and aliased badly (7 districts against 7 evenly-spaced stations left
  only one light standing, by coincidence of matching spacing), which the
  walk-and-accumulate approach doesn't have, since a district's block only
  delays the next placement instead of deleting a whole station. The cargo additionally rolls a keep-probability at each
  eligible slot regardless of whether it renders anything, which is what
  keeps its spacing organic (some slots come up bare) rather than every
  eligible slot filling on a metronome. None of the three are dimmed when a
  race is opened (`SurfaceAnchor`'s `dim` is left at its default of 1): all
  belong to the settlement, not to whichever district happens to be
  nearest.
- **Base-wide filler is explicitly non-interactive.** `SurfaceAnchor` always
  used to wire up `onClick`/`onPointerOver`/`onPointerOut` unconditionally,
  which meant even a boulder or a street light — passed no `onClick` at all
  — still swallowed the pointer and switched the cursor to a hand on hover,
  since the handlers were attached whether or not they had anything to call.
  `SurfaceAnchor` now takes an `interactive` flag (default `true`, so every
  competitor's own model is unaffected); `InterDistrictFiller` sets it
  `false` on all three of the layers above, so scenery with nothing to
  select never raycasts a cursor change or eats a click meant for the
  ground behind it.

### Comment style

Comments explain **why**, in prose, and carry the physical or geometric argument
that made the number what it is — including the wrong answer that was tried
first, when that is what stops someone reverting it. They do not narrate what the
code does. Match the density of `SierraLife` or `RelaySat`; that is the standard
throughout this feature.

---

## 5. Verifying

The habit in this feature is: **write a throwaway script, prove the geometry
numerically, delete the script.** Do not eyeball placement. Name them
`scripts/tmp-*.ts` and delete them before finishing.

```bash
cd ui

# Scratch geometry script (tsx is blocked by the sandbox; ts-node works)
npx ts-node -r tsconfig-paths/register --compiler-options '{"module":"commonjs"}' scripts/tmp-foo.ts

# Typecheck
node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json

# Every lunar-atlas unit spec (165 tests, all passing as of this handoff)
node node_modules/mocha/bin/mocha.js \
  --require tsconfig-paths/register --require ts-node/register \
  --require scripts/mocha-cypress-setup.cjs --extension ts \
  cypress/integration/unit/lunar-atlas-*.cy.ts

yarn dev   # then open /moonbase
```

Things worth asserting in a scratch script: no part floats (compute the gap to
what it sits on), the model's max dimension equals its `PROJECT_SIZE_M` entry,
the footprint still fits its lot with `DISTRICT_GAP_M` to spare, and any
direction you care about (dish axis, array normal) has the world elevation and
bearing you intended.

### Environment quirks

- `npx next lint` **fails to load** the `jsx-a11y` plugin (`[[GeneratorState]]`
  is not present on `O`) — a Node/plugin incompatibility, unrelated to any
  change. Use the editor's diagnostics instead.
- The full `yarn test:cypress-unit` suite has **7 pre-existing failures** in
  `citizenOnboardingImage` (`ReferenceError: File is not defined`). Unrelated to
  the atlas; run the four specs above instead.
- `tsx` fails under the sandbox with `EPERM` (its IPC is blocked). Use `ts-node`.

---

## 6. State of the tree at handoff

Work on branch `feat/moonbase-linear-spine`. Typecheck is clean (the four
pre-existing `import.meta` errors in
`scripts/verify-deprize-moonbase-sepolia.ts` are on `main` too and unrelated),
and all 174 lunar-atlas unit tests pass.

Four scratch scripts under `ui/scripts/` are deliberately left untracked, and
are worth keeping until the layout settles, because between them they are what
makes the plan checkable rather than eyeballed:

| Script | What it answers |
|---|---|
| `branch-survey-tmp.ts` | How far a branch can run off each crossing, per bearing, under the grade and relief budgets |
| `branch-check-tmp.ts` | Whether the plan as written holds: grades, district separation, and roads fouling each other |
| `pack-size-tmp.ts` | Whether each district's `block` actually contains its roster, and by how much |
| `open-ground-tmp.ts` | Where the plan's clear ground actually is, as a map and as the largest clear rectangles — what sited the solar farm |

### What landed most recently

- **The solar farm** — 63 ground-mounted sun-tracking arrays in two fields, one
  on each flank of the spine, the base's first installation that belongs to no
  race. See its own bullet above for the geometry; it exists because the tiered
  plan left large wedges between districts reading as dead ground, and a solar
  farm is the one kind of built ground that is *supposed* to be mostly empty.
  The arrays were rebuilt once already: the first pass put them on 10 m masts,
  which stood a pole in front of every panel and was the wrong argument anyway
  (masts buy horizon for a lander, not for a field). The face also went from
  one flat quad to a textured module grid with a roughness map, because a
  single colour at a single roughness cannot be both rail and glass, and it is
  the difference between them the eye reads as glass.
- **The tiered street plan** — see the top of `baseplan.ts` for the full
  rationale. One straight spine, one branch per district, and a spur off three
  of them; each district stands at the FAR END of its branch rather than on the
  spine, so a road reads as going somewhere. Branch bearings and lengths are
  read off the height field rather than chosen, which is why they come out
  varied (55–145 m, at +40, −130, +55, −35, +80, −50 and +60 degrees off the
  spine, four northwest and three southeast). The old radial-concentric plan's
  core, ring road and central hardstand are all gone.
- **Junctions became hierarchical.** `junctions.ts` swapped its `through`
  boolean for a `rank`, so at a junction the spine beats a branch and a branch
  beats its own spur, and the giving-way road's surface stops at the through
  road's lane edge. Two figures also stopped being constants: the sweep is now
  angle-aware (`JUNCTION_SHALLOW_MARGIN_M`, because a branch leaving at 35°
  lies in the spine's windrow for much longer than one leaving square), and the
  merge scales with the through road's width (a fixed 1.1 m fits the spine and
  overruns anything narrower, leaving a halo of unpaved ground).
- **IX FSP**, **Thales MPH** (rebuilt as the generic `habitat` model) and
  **Sierra LIFE** models.
- **Home camera refit** so every district clears the timeline and the race panel
  (`homeview.ts`).
- **Relay satellites in orbit.** `RelaySat` replaced the old `OrbitalRelay` stub;
  `skyplan.ts` stations three of them over the colony; `SkyLayer.tsx` renders
  them; `skyViewFraming` in `geo.ts` plus `view: 'sky'` in `GlobeFocus` gives
  them a dedicated shot, reached by selecting the project. `DishAntenna` was
  deleted as dead code and `SurfaceAnchor` gained a `castShadows` prop.

### One thing to know about the sky work

The satellites are **deliberately not in the load-in shot**, and this was
measured rather than guessed. The home frame contains only 3.6° of sky, all of it
behind the title card and the Legend; raising the aim by even 20 m drops the
nearest district behind the timeline. A satellite and the colony cannot share
that frame. So the constellation lives at a real "sky" altitude and gets its own
framing: the eye rises 170 m above the primary satellite and stands off 150 m,
looking *down* at it with the colony filling the background — 227 m slant range,
where a 20 m spacecraft covers an eighth of the frame height and its two
companions read behind it at half and a third of that size. The altitude itself
(160–420 m, where a real relay orbits at tens of km) is the only portrayal cheat
in the scene and is documented as such at the top of `skyplan.ts`.
