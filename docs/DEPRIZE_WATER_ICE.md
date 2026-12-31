<!-- deprize:freeze-table -->
| Block | Lifecycle |
|---|---|
| Roster, slot rule, and oracle | Frozen at `prepareCondition` |
| Question, definitions, qualifying tests, and tie-break | Frozen at `open` |
| Sunset | Set at registration, then extended with `setSunset` |
| Purse / waterfall | `never` in force from this file — [DEPRIZE_PAYLOAD_PURSE.md](DEPRIZE_PAYLOAD_PURSE.md) |
| Worked examples and field notes | `always` editable as interpretation only |

# WATER ICE

### A DePrize for the first confirmation of water ice measured on the lunar surface

**Owner:** MoonDAO

**Version** 1.0 · **Effective** 11 December 2026 (UTC, the day the prize opened)

Competitor listings are editorial and based solely on public sources. No listed
organization has been contacted, has consented, or is affiliated with this prize.

Predictions are open worldwide. Adding ETH to a prediction is unavailable in restricted jurisdictions.

## Status

This prize is registered and **OPEN** as prize id 3 on the public Arbitrum One
registry (chain 42161). These rules took effect when it opened and are frozen as
set out in the table above.

| | |
|---|---|
| Registry | `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` |
| Prize id | 3 |
| State | `OPEN` |
| Opened | 11 December 2026, 19:24:44 UTC, Arbitrum block 532447955 |
| Register and open transaction | [`0xc290e3ed…5faee7b3`](https://arbiscan.io/tx/0xc290e3ed69d99c5e7e297f8aabcaf25639e6651123788b9c1a8ea2cb5faee7b3) |
| Condition id | `0x2075b29eb6d26837e281d57c0109cbcb9b23c0ea452a57fe7c2c5a1316ea6062` |
| Market | `0x8D3eB144e7A68A408e3b18484111F89be5e615A2` |
| Mint | `0x4e9417f09d3b846C7c06016f96206B4548018245` |
| Previous mint | `0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765` (bets made through it still count) |
| Prize page | [moondao.com/deprize/arb/3](https://www.moondao.com/deprize/arb/3) |

The executive Safe registered the prize, set its condition and market, and opened
it in one transaction. Publications appearing before that block do not qualify
(test 1).

A Sepolia rehearsal ran earlier as public-registry id 3. It was a rehearsal only
and does not bind these rules or any outcome here.

## Resolution criteria

### The question

> **Which mission will be first to publish confirmation, from in-situ
> measurements on the lunar surface, that water ice is present?**

### Definitions

**Water ice.** Water (H₂O) in solid form. Hydrogen alone (for example, a
neutron-spectrometer hydrogen signal), hydroxyl (OH), and water bound in minerals
or glass are not water ice.

**In-situ measurement.** A measurement made by an instrument on a vehicle resting
on the lunar surface (a lander, a rover, or a hopper after it lands), of the
surface or subsurface at that site. Material drilled, scooped, or heated and
analysed on board counts. Measurements from orbit, from a flyby, of an impact
plume, by telescope, or of returned samples in a laboratory on Earth do not count.

**Mission.** One flight and all of its landed elements. For example, Chang'e-7's
lander, rover, and hopper are one mission, and LUPEX's ISRO lander and JAXA rover
are one mission.

**Qualifying publication.** One of: (a) a public statement or data release by a
national space agency that operates the mission or the instrument (for example
CNSA, NASA, ESA, ISRO, or JAXA); or (b) a peer-reviewed paper by the instrument
team. A statement by a company alone is not enough.

### Qualifying Confirmation

All four of the following must be met:

1. **After open.** The qualifying publication appears after the prize is `OPEN`.
2. **In-situ.** The result rests on in-situ measurements made by that mission.
3. **Ice, stated plainly.** The publication states that water ice was detected. A
   publication that reports water, hydrogen, or hydration without saying it is
   ice does not qualify. Neither does language that only calls ice possible or a
   candidate.
4. **Authoritative source.** The publication is a qualifying publication as
   defined above.

The **qualifying time** is when the first qualifying publication appears: the
UTC of an agency statement, or the first online publication date of a
peer-reviewed paper.

If any test fails, the mission has not qualified yet. A later publication from the
same mission can still qualify.

### Slots

A named slot is the **mission** listed. A later mission, even by the same operator,
is Open Field. Slot 642 is the VIPER rover's first landing, on whichever lander
carries it. Slot 645 is the PROMISE rover's first landing, on whichever lander
carries it.

### Open Field

Open Field wins when a mission not named on the roster makes the first Qualifying
Confirmation.

### Ties

The earlier qualifying time wins. If two publications cannot be put in order, for
example because both give only the same date, the earlier measurement time stated
in the publications wins.

### Deadline

None. The "2027" in the capability ladder's one-line bar is when the first wave
of named missions is expected to fly. A confirmation published in 2028 or later
still counts. The prize stays open until a Qualifying Confirmation is confirmed,
the prize is cancelled, or it ends with no winner under the DePrize Terms and
Conditions, Section 8.

### Worked examples

| Case | Result |
|---|---|
| Chang'e-5 (2022) or Chang'e-6 (2025–2026) lander measurement of water in surface regolith | Would not qualify. Adsorbed water and hydroxyl (OH), not solid water ice |
| LCROSS, 2009, water in an impact plume | Would not qualify. An impactor, not in-situ |
| Orbital ice maps (for example Chandrayaan-1 M3 or Chandrayaan-2 radar) | Would not qualify. Orbital |
| Returned polar samples (for example Chandrayaan-4) analysed in an Earth laboratory | Would not qualify. Not in-situ |
| VIPER, Griffin-1, or MoonFall neutron spectrometer reports a hydrogen signal, and nothing more | Not yet. Hydrogen is not ice |
| Chang'e-7's hopper measures inside shadowed ground, and CNSA states that water ice was detected | Qualifies for Chang'e-7 |
| ESA's PROSPECT drill and lab on IM-4 detects ice, and ESA or NASA states it | Qualifies for IM-4 |
| LUPEX's REIWA suite detects ice, and JAXA or ISRO states it | Qualifies for LUPEX (Chandrayaan-5) |
| PROMISE's drill and spectrometers detect ice inside a shadowed crater, and NASA states it | Qualifies for NASA PROMISE |
| A company announces ice, with no agency statement or peer-reviewed paper | Not yet. Test 4 is not met |

## Resolution

The evidence is public. When MoonDAO believes a Qualifying Confirmation may have
been published, it publishes a checklist against the four tests. The Eligibility
Review Committee reviews the evidence and publishes a non-binding memorandum. The
Senate votes on the checklist, and the vote is clerical: were the four tests met,
by which mission, and at what UTC. MoonDAO then opens a challenge window of at
least 72 hours. After it closes, the oracle reports the result on-chain in a Safe
transaction. This is the same path Touchdown uses. See
[DEPRIZE_TOUCHDOWN.md](DEPRIZE_TOUCHDOWN.md).

If the checklist cannot be completed from public sources within 14 days of the
publication, the claim is scored as not yet qualified and the market stays open.
The claim is reviewed again when more evidence is published.

These rules freeze when the market opens. After that, only clarifications that
cannot change an outcome are allowed.

### Before open

If a Qualifying Confirmation has already been published, do not open the prize.
Recheck on the morning of `open`.

## Purse

The purse is a community payload purchase. See
[DEPRIZE_PAYLOAD_PURSE.md](DEPRIZE_PAYLOAD_PURSE.md). The Winner is the
organization that operates the vehicle carrying the instrument: CNSA for
Chang'e-7, NASA for VIPER, Intuitive Machines for an instrument on the IM-4
lander, JAXA (with ISRO as lander partner) for the LUPEX rover, and NASA for
PROMISE. A public body that cannot accept a payload agreement may name a
nonprofit instead. Whether the Winner claims the purse does not change how the
market resolves.

## Roster

| Team id | Name | Slot (mission) |
|---|---|---|
| 641 | Chang'e-7 | CNSA's Chang'e-7 lander, rover, and hopper |
| 642 | VIPER on Blue Moon MK1 | NASA's VIPER rover, delivered by Blue Origin |
| 643 | IM-4 (PROSPECT) | Intuitive Machines' IM-4 lander and its payloads, including ESA's PROSPECT drill and lab |
| 644 | LUPEX (Chandrayaan-5) | ISRO and JAXA's Lunar Polar Exploration lander and rover |
| 645 | NASA PROMISE | NASA JPL's PROMISE nuclear-powered rover, delivered by Blue Origin |
| 24 | Open Field | Any other mission |

## Oracle

The oracle is `0xAF26a002d716508b7e375f1f620338442F5470c0`, the same oracle as
Touchdown.

## Sunset

Set at registration to 1860088500 (10 December 2028, 19:15:00 UTC), 24 months out. It is
extended with `setSunset` until the prize resolves. The market fee is 2% (`fee()` returns 20000000000000000), and the
market was seeded with 0.048 ETH (0.008 ETH for each of the six outcomes).

## Field notes

- **Pre-open check (11 December 2026):** No mission has published a Qualifying
  Confirmation of lunar surface water ice in situ. Chang'e-5 (2022) and
  Chang'e-6 (September 2025, January 2026) measured adsorbed H₂O and hydroxyl
  in sunlit regolith (~76–105 ppm), not solid water ice. Intuitive Machines'
  IM-2 / PRIME-1 (March 2025; LPSC March 2026) tipped on landing, and water
  vapor detected by MSolo was attributed to spacecraft outgassing.
  Chandrayaan-3's ChaSTE probe (March 2025) measured polar soil temperatures,
  not water ice.
- **Chang'e-7 (CNSA, 2027):** Rolled out to Wenchang in August 2026 and
  postponed on 23 August 2026 after Typhoon Narra closed the 2026 south-pole
  lighting window. Partner agencies (NARIT, ILOA) point to 2027 (Q1 2027
  estimates); CNSA has not published a new launch date. Its six-legged
  rocket-powered hopper carries the LUWA water-molecule mass spectrometer to
  sample directly inside permanently shadowed craters near Shackleton's rim.
- **VIPER on Blue Moon MK1 (NASA / Blue Origin, late 2027):** Built and in
  final testing at NASA JSC. Carries the 1 m TRIDENT drill, MSolo mass
  spectrometer, NIRVSS near-IR volatile spectrometer, and NSS neutron
  spectrometer for a ~100-day mission at Mons Mouton. Delivery on Blue Origin's
  second Blue Moon MK1 (CLPS CS-7) is conditional on Blue Moon MK1 #1
  (*Endurance*), which slipped to early 2027 after New Glenn's May 2026 pad
  explosion.
- **IM-4 / ESA PROSPECT (Intuitive Machines / ESA / NASA, late 2027):** Nova-C
  lander launching on Falcon 9 to Mons Mouton under CLPS CP-22. Carries ESA's
  PROSPECT suite (ProSEED 1 m drill + ProSPA oven and mass spectrometers,
  integrated at Leonardo in September 2026). Stationary lander operating over
  one sunlit lunar day (~10 days).
- **LUPEX / Chandrayaan-5 (ISRO / JAXA, NET September 2028):** Joint mission
  with ISRO's lander and JAXA's 350–420 kg rover launching on Japan's H3-24L.
  Carries a 1.5 m drill, the REIWA water-analyzer suite (LTGA, TRITON mass
  spectrometer, ADORE optical detector, ISRO ISAP), and ALIS/MIR spectrometers
  with lunar night survival. JAXA unveiled the rover test model on 25 November
  2026.
- **NASA PROMISE (NASA JPL / Blue Origin, late 2028):** Announced 7 November
  2026 under NASA's Moon Base program. Six-wheeled rover built from Curiosity
  and Perseverance spare hardware with a flight-spare MMRTG nuclear generator
  for an 18-month primary mission through lunar nights and inside permanently
  shadowed regions. Carries a 1 m regolith/ice drill and VIPER's spare
  spectrometers; Blue Origin contracted to deliver it on a Blue Moon MK1.
- **Why other 2027–2029 missions are in Open Field (or cannot qualify):**
  Astrobotic Griffin-1 (early 2027) and NASA MoonFall drones (NET 2028) carry
  neutron spectrometers that detect hydrogen only (not solid water ice under
  Test 3). Blue Moon MK1 #1 *Endurance* (early 2027) and IM-3 *Trinity* (early
  2027, Reiner Gamma) carry no water-ice instruments. Firefly Blue Ghost M2
  (NET 2027, far side) carries the SPIDER seismic experiment rather than a
  direct water-ice instrument. ISRO Chandrayaan-4 (NET late 2027 / 2028) is a
  sample-return mission whose Earth-lab analyses do not qualify as in-situ.
  Artemis III (2027) is a low-Earth-orbit docking demonstration. Crewed Artemis
  IV/V (2028) and later 2029+ polar missions (Firefly Blue Ghost M4 / CLPS CS-6,
  Space Applications Services LUVMI-M, ispace Mission 4 / ESA MAGPIE,
  Chang'e-8, Luna-27) remain covered by Open Field.
