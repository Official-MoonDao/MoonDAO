<!-- deprize:freeze-table -->
| Block | Lifecycle |
|---|---|
| This whole file | Draft. `open` to change until MoonDAO approves it |
| Roster, slot rule, and oracle | Will freeze at `prepareCondition` |
| Question, definitions, tests, and tie-break | Will freeze at `open` |
| Sunset | Set at registration, then extended with `setSunset` |
| Purse / waterfall | `never` in force from this file. See [DEPRIZE_PAYLOAD_PURSE.md](DEPRIZE_PAYLOAD_PURSE.md) |
| Worked examples and field notes | `always` editable as interpretation only |

# NIGHT SHIFT (DRAFT RULES)

### A DePrize for the first company to keep a machine working through a full night on the Moon

**Owner:** MoonDAO

**Draft** 1 · 1 January 2027 · not approved, not registered, not open

Competitor listings are editorial and based solely on public sources. Some listed
organizations have been sent information about this prize. None has consented to be
listed, is affiliated with it, or had a say in the rules.

Predictions are open worldwide. Adding ETH to a prediction is unavailable in restricted jurisdictions.

## Status

This is a draft for review. Nothing here binds MoonDAO or anyone else. Night Shift
stays a planned prize until these rules are approved and the prize is registered and
opened on Arbitrum.

An earlier plan would have settled this prize in a vacuum chamber on Earth: 10 watts
for 354 hours. This draft replaces it. The prize is now won on the Moon.

NASA's LuSEE-Night telescope may work through a lunar night before any company does.
It is a government instrument, so it cannot win.

## Resolution criteria

### The question

> **Which company will be first to keep a machine working through a full lunar night,
> with at least 120 hours of unbroken darkness, and still have it working after
> sunrise?**

### Definitions

**Machine.** A lander, a rover, or a payload on the lunar surface with nobody aboard.
A payload that has its own power is its own machine. A small logger with its own
battery does not make the lander or rover carrying it count as working.

**Company-run.** The machine is run by an organization that is not a national
government or a government agency. Companies and universities qualify. A machine owned
by a government agency does not, and neither does one that a laboratory or university
runs for an agency. Being paid by an agency is fine: a company that sells a service or
carries agency payloads still qualifies.

Some cases are settled here by name, so nobody has to argue about them later:

- Astrolab's FLIP and CLV-1 and Lunar Outpost's Pegasus and MAPP count as company-run,
  even if NASA owns the rover or NASA staff drive it.
- LuSEE-Night, VIPER, PROMISE, the Farside Seismic Suite, LUPEX, Chang'e-7, and
  Chang'e-8 do not count.

**Darkness.** No direct sunlight reaches any part of the machine, including its solar
panels. If any part of the Sun's disc is visible from the machine, it is not dark.

**Night.** The unbroken darkness that contains local midnight, when the Sun is at its
lowest for that place. It runs from the last direct sunlight on the machine to the
next. It counts only if it lasts at least 120 hours. Shadow from a hill or crater wall
that runs into the night is part of it. Shadow at any other time of the lunar day does
not count, however long it lasts.

- If published sources give different lengths, the shorter one is used.
- The moment a machine's solar panels stop and start producing power can stand for
  sunset and sunrise.
- Darkness that lasts more than 30 days is treated as complete at the end of day 30.

**Clock-in.** A dated sign that the machine was working. Any one of these counts:

- a picture it took
- a measurement of something outside itself
- a move it made
- a job it did for someone else's equipment
- a signal it sent that was received on Earth

Readings of its own temperature, voltage, or battery do not count. What the machine did
decides this, not the words used for it: a rover said to be "hibernating" that still
clocks in counts as working.

### Qualifying Night

All six of the following must be met:

1. **After open.** The sunset that starts the night comes after the prize is `OPEN`,
   and the machine was already on the surface at that sunset.
2. **A full night.** The machine stays on the surface through one whole night, as
   defined above.
3. **On the job.** One of these is published:
   - (a) at least one clock-in in every 24-hour block of the darkness, counted from
     sunset. One missed block is forgiven, but not the last one. Only measured points
     count, and gaps in the record must be marked; or
   - (b) a statement by a national space agency that names the machine and says it
     recorded data or transmitted throughout the night. "Survived", "endured", or "woke
     up" is not enough. This route is closed if a published source says the machine was
     switched off during the night.
4. **Its own power.** During the darkness, nothing feeds the machine from a panel that
   is in sunlight, whether by mast, cable, or beam. Batteries, fuel cells, stored heat,
   and radioisotopes are all allowed.
5. **Still working after sunrise.** At least one clock-in is dated after the night
   ends, or after day 30 if the darkness runs longer than that.
6. **Outside word.** Someone other than the operator confirms that the machine was
   working in the dark, during that night. At least one of: (a) a national space agency
   that flew a payload on it, bought the flight, funded it, or tracked it; (b) an
   outside party that received its signal and published the record; or (c) a
   peer-reviewed paper or a public agency data archive.

The **qualifying time** is the UTC at which the last document needed to meet all six
tests was published.

If any test fails, the night does not qualify. The operator may try again the next
night, with the same machine or another.

### Night watts

There is no minimum power. Operators are invited to publish the average electrical power
the machine used from sunset to sunrise, and the result page will show it next to their
name. It does not affect who wins.

### Slots

A named slot is the **company that runs the machine**, not one machine. The roster names
what each company was best known for when it was listed. Any machine that company runs
counts for its slot.

- **Payload and host are separate.** Zeno's Survive-the-Night package riding on a Blue
  Ghost lander counts for Zeno, whoever sends its commands. Firefly wins only if its
  lander meets all six tests without that package.
- **Suppliers hold no slot.** Batteries built by Venturi Space inside an Astrolab rover
  count for Astrolab.
- **Ownership.** Each booked flight is assigned to a slot when the prize opens. A later
  sale or merger does not change that. A flight booked after open belongs to the company
  that runs the machine at touchdown.

### Open Field

Open Field wins when a company or university not named on the roster has the first
Qualifying Night. A government machine cannot win through Open Field.

### Ties

The earlier qualifying time wins. If two are the same, the night that began first wins.
Only documents pointed out before the challenge window closes are compared. If one of
them would change the result, the Senate votes again and a new 72-hour window opens.

### Deadline

None. The prize stays open until a Qualifying Night is confirmed, the prize is
cancelled, or it ends with no winner under the DePrize Terms and Conditions, Section 8.

### Worked examples

| Case | Result |
|---|---|
| A rover at the south pole sits through 130 hours of darkness around local midnight and sends a temperature reading of the ground every day | Qualifies, once someone outside confirms it and it works after sunrise |
| A lander goes silent at sunset and wakes up at sunrise | Does not qualify. Test 3 fails |
| A rover hibernates, but takes one dated picture every day | Test 3 is met. The pictures decide it, not the word |
| A machine logs only its own battery voltage all night | Does not qualify. Those are not clock-ins |
| A rover spends 140 hours in a crater's shadow at local noon | Does not qualify. That darkness does not contain local midnight |
| The longest darkness is 90 hours | Does not qualify. The night has to last 120 hours |
| A tall mast in sunlight feeds the machine by cable all night | Does not qualify. Test 4 fails |
| A company posts a full night of data, and nobody outside confirms it | Not yet. Test 6 is not met |
| LuSEE-Night works through its first night | Does not qualify. It is a government instrument |

## Resolution

The evidence is public. When MoonDAO believes a Qualifying Night may have happened, it
publishes a checklist against the six tests. The Eligibility Review Committee reviews
the evidence and publishes a non-binding memorandum. The Senate votes on the checklist,
and the vote is clerical: were the six tests met, by which company, and at what UTC.
MoonDAO then opens a challenge window of at least 72 hours. After it closes, the oracle
reports the result on-chain in a Safe transaction. This is the same path Touchdown uses.
See [DEPRIZE_TOUCHDOWN.md](DEPRIZE_TOUCHDOWN.md).

If the checklist cannot be completed from public sources within 14 days of a claim, the
night is scored as not yet qualified and the market stays open. The claim is reviewed
again when more evidence is published.

A result is a published record that someone outside the company has confirmed. MoonDAO
does not inspect the machine.

These rules will freeze when the market opens. After that, only clarifications that
cannot change an outcome are allowed.

### Before open

Do not open the prize while a company-run machine is in the dark on the Moon, or within
48 hours before sunset at one that is working. Recheck on the morning of `open`. If a
company-run machine has already had a Qualifying Night, do not open.

## Purse

The purse is a community payload purchase, as on the other rungs, and not a cash award.
See [DEPRIZE_PAYLOAD_PURSE.md](DEPRIZE_PAYLOAD_PURSE.md). The Winner is the company that
runs the machine. If the Winner sells no flights of its own, the payload may ride on any
lander that carries the Winner's next machine. Whether the Winner claims the purse does
not change how the market resolves.

## Roster

Team ids are assigned at registration. The booked-flight table is filled in on the day
the prize opens.

| Name | Slot (company) | Why it is listed |
|---|---|---|
| FLIP and CLV-1 | Venturi Astrolab | FLIP rides on Griffin-1. NASA awarded Astrolab $219 million to build and deliver CLV-1 |
| Survive-the-Night package | Zeno Power | A 5-watt americium heater with its own electronics and radio, booked on a Blue Ghost lander no earlier than 2028 |
| Pegasus and MAPP | Lunar Outpost | NASA awarded it $220 million to build and deliver Pegasus, which is meant to run for up to a year |
| Blue Ghost landers | Firefly Aerospace | Blue Ghost Mission 1 kept working for about five hours after sunset in March 2025 |
| CubeRover, Griffin, and NITE | Voyager Lunar Systems (formerly Astrobotic, owned by Voyager Technologies) | NASA has funded its work on keeping small rovers and payloads alive at night |
| ULTRA lander | ispace | Its 2028 mission lists a deployable blanket for surviving the night |
| Open Field | Any other company or university | |

## Oracle

The oracle will be `0xAF26a002d716508b7e375f1f620338442F5470c0`, the same oracle as
Touchdown.

## Sunset

To be set at registration, 24 months out, and extended with `setSunset` until the prize
resolves.

## Field notes

- **Why 120 hours.** NASA's Moon Base Architecture User's Guide asks for "survival
  through 120+ hours of darkness" at the south pole, where most of these machines are
  going. Nights there are shorter than the roughly 354 hours seen near the equator.
  [NASA, April 2026](https://www.nasa.gov/wp-content/uploads/2026/04/moon-base-architecture-users-guide.pdf).
- **Why there is no watt test.** Operators rarely publish night power, and outsiders
  cannot measure it. The one commercial package booked to work through a two-week night is
  a 5-watt heater, which a 10-watt test would shut out.
- **Why a machine has to clock in.** NASA offers a bonus for
  [transmitting signals after enduring a full lunar night](https://www.nasa.gov/ignition/).
  This prize also asks for work during it, so a machine that sleeps until sunrise does
  not win.
- **This has been done by governments.** Surveyor 1 came back to life after a lunar
  night in 1966, and the instruments left by Apollo 12 ran through the night from 1969 on
  a plutonium generator. No company has done it.
- **Timing.** NASA lists Griffin-1 for
  [early 2027](https://www.nasa.gov/event/clps-flight-astrobotics-griffin-mission-one/)
  and both crew rovers
  [on the Moon by 2028](https://www.nasa.gov/news-release/nasa-provides-update-on-moon-base-rovers-landers-missions/).
  This prize may stay open for years.
- **Zeno.** World Nuclear News
  [describes the package and its flight](https://world-nuclear-news.org/articles/blue-ghost-to-carry-nuclear-power-source-to-the-moon).
- **ispace.** The blanket is listed as DRMU on the
  [Mission 3 page](https://www.ispace-inc.com/mission-3/).
