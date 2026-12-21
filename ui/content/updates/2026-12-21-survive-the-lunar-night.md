---
title: "Survive the Lunar Night: the race to keep the power on for 354 hours"
description: "Sunset on the Moon ends most missions. Night Shift is MoonDAO's prize for the first power system that holds 10 watts through a full lunar night, with nothing plugged in."
date: 2026-12-21
author: MoonDAO
authorRole: Executive Branch
category: Mission Report
image: /assets/updates/lunar-night/hero.jpg
imageAlt: A four-legged lander standing alone on dark lunar ground under a field of stars, one warm light glowing from its body, with a thin bright line of sunrise along the horizon behind it
imageCaption: "An illustration. No commercial lander has kept working through a lunar night."
tags:
  - deprize
  - night-shift
  - moonbase
  - water-ice
  - first-tracks
  - touchdown
featured: false
draft: true
---

On March 16, 2025, Firefly's Blue Ghost lander watched the Sun go down over Mare Crisium. It had worked through 346 hours of daylight, and it kept sending data for a little over five hours into the dark. Then it stopped. Nothing was wrong with it. It was built for one lunar day, and the day was over.

That is how most Moon missions end. Night on the Moon lasts about 354 hours, the surface falls to about -173 °C, and a machine that runs on sunlight has no power to keep itself warm. A few landers have made it through anyway, and this guide covers each of them. Almost all of the ones that kept working for years carried a radioactive heat source, most often plutonium-238, which is scarce and tightly controlled.

[Night Shift](/deprize/arb/shared-night-shift) is MoonDAO's DePrize for the alternatives. It asks one question: **which power system will be first to deliver at least 10 watts of electricity for 354 hours, in a vacuum chamber colder than 100 kelvin, with nothing plugged in?** There are eight outcomes: Zeno Power's Harmonia, Voyager Lunar Systems' NITE, Venturi Space's lunar battery, Perpetual Atomics' americium generator, the radioisotope programs of China's CNNC, Russia's Rosatom and India's ISRO and BARC, and an Open Field for anyone else. You can see the race in [Moon Base Zero](/moonbase?race=shared-night-shift), MoonDAO's 3D model of a future lunar base, and predict the winner there for free today.

This post is a field guide. It covers the rules, why the night is so hard on hardware, every lander that has and has not come through one, the seven named systems and how each makes power in the dark, and how this prize fits with [Touchdown](/deprize/arb/1), [First Tracks](/deprize/arb/2), [Water Ice](/deprize/arb/3) and Moon Base Zero. Specifications and sources are in the appendix.

```stats
{
 "items": [
  {"value": "354 hours", "label": "of darkness in one lunar night, away from the poles"},
  {"value": "-173 °C", "label": "about how cold the surface gets at night, per NASA"},
  {"value": "10 W", "label": "of electricity to hold for the whole night, unplugged"},
  {"value": "0 of 3", "label": "commercial landers that returned data from the surface worked again after sunset"}
 ]
}
```

<aside data-title="Key takeaways">

- **Night ends most missions, but not all of them.** Four Surveyor landers and Japan's SLIM woke up after at least one night on solar power and batteries. The landers that worked for years, from the Lunokhods and Apollo's science stations to Chang'e 3 and 4, carried radioactive heat.
- **The prize is won in a test chamber, not on the Moon.** A sealed power system has to hold 10 watts for 354 hours at lunar-night temperature and vacuum, measured by an independent verifier's instruments.
- **It has to end as strong as it started.** Power in the last hour must be at least 98% of the first hour. That is hard on anything that stores energy and drains.
- **The fuel has to be something you can buy.** The entrant must show an invoice or a published price. Plutonium from a government stockpile does not pass.
- **Seven named systems, four kinds of answer.** Americium generators (Zeno, Perpetual Atomics), a chemical heat-and-power unit (NITE), batteries (Venturi), and the state programs that have already kept hardware warm on the Moon (China, Russia) or in lunar orbit (India).
- **Nobody has published a run like this.** We found no public record of any power system completing a 354-hour unplugged test at these conditions. The earliest announced ground demonstration among the named systems is Zeno's, in early 2027.
- **You can predict now.** Night Shift is open on Arbitrum. Predictions are open worldwide. Adding ETH to a prediction is unavailable in restricted jurisdictions.

</aside>

```screens
{
 "figure": "The race",
 "title": "Night Shift in Moon Base Zero",
 "subtitle": "The race is marked Settled on Earth, because it is decided in a test chamber. Pick a system from the panel to predict it as the winner.",
 "items": [
  {"src": "/assets/updates/lunar-night/moonbase-night-shift.jpg", "alt": "Moon Base Zero with the Night Shift race open. A panel on the left explains that the race is settled on Earth and lists competitors including Harmonia, NITE and a lunar-cycle battery, each with a Predict button, beside a 3D view of a lunar base with solar arrays and habitats", "url": "moondao.com/moonbase", "href": "/moonbase?race=shared-night-shift"}
 ],
 "source": "Screenshot of moondao.com, 21 December 2026."
}
```

## The question and the seven tests

The prize pays attention to one event: a Qualifying Run. Four definitions do most of the work.

- **Article.** The thing being tested: one sealed power system, with all of its fuel or stored energy inside it. The slot is the power system, not a lander that might one day carry it.
- **Chamber.** A thermal-vacuum chamber on Earth. Its walls are lined with a cold shroud and it is pumped down to a hard vacuum, so the article sees something close to the lunar surface at night.
- **Watts of electricity.** Electrical power delivered to a measured load. Heat does not count. A heater that keeps a lander warm is useful, and it is a different thing from a generator.
- **Verifier.** An independent party that brings its own instruments. The entrant's meters are a second opinion.

A run qualifies only when it passes all seven tests.

```graphic
{
 "figure": "Figure 1",
 "title": "What counts as a Qualifying Run",
 "subtitle": "All seven tests must be met in one run. An entrant whose run fails can try again.",
 "src": "/assets/updates/lunar-night/qualifying-run.jpg",
 "narrow": "/assets/updates/lunar-night/qualifying-run-narrow.jpg",
 "alt": "Diagram of a sealed vacuum chamber with a cold shroud at or below 100 kelvin and a vacuum at or below one hundred-thousandth of a torr. A power unit inside is labeled at least 10.0 watts. A crossed-out plug shows that no power, heat or fuel goes in, and a dashed arrow shows that only data comes out. A clock reads 354 hours. Seven numbered tests are listed: unplugged, lunar-night conditions, ten watts every hour, no fade, size on the record, independent meters and buyable energy.",
 "source": "Night Shift criteria as published on the prize page. The chamber and the power unit are generic."
}
```

1. **Unplugged.** Nothing crosses the chamber wall into the article except data. No wall power, heat, propellant, coolant, gas or mass during the run.
2. **Lunar-night conditions.** The chamber stays at or below 1×10⁻⁵ torr, with its shroud at or below 100 kelvin, for the whole run. Any excursions and their limits are published.
3. **Ten watts, every hour.** The article delivers at least 10.0 watts of electricity, averaged over every rolling 60-minute window, for 354 hours. The score is the lower bound of the measurement uncertainty, not the raw reading.
4. **No fade.** Mean power in the last hour is at least 98% of mean power in the first hour.
5. **Size on the record.** The article is weighed, and the volume it occupies as mounted is measured. Both are published. This is a disclosure, not a cap.
6. **Independent meters.** On day 0 the verifier weighs the article, seals it and installs its own sensors, calibrated to within 0.5% with the uncertainty budget published. On day 15 the verifier checks the seals and takes the files. Live telemetry and video with a clock in frame back this up. They do not replace the meters.
7. **Buyable energy.** The entrant shows an invoice or a published price for the fuel or stored energy used in the run.

Tests 3 and 4 are separate, and both bite. Test 3 is a floor: no hour may average below 10.0 watts. Test 4 is a slope: the output cannot sag by more than 2% from the first hour to the last, whatever level it started at. A system that begins at 14 watts and ends at 12 clears the floor and fails the slope.

A few cases show where the lines fall.

| Case | Result |
|---|---|
| A radioisotope generator holds 12 W for 354 hours, and its fuel was bought at a published price | Qualifies |
| A battery pack delivers 10.4 W in the first hour and 10.1 W in the last | Does not qualify. 10.1 is 97% of 10.4, which fails test 4 |
| Output averages 9.9 W for one hour on day 9, and 11 W the rest of the time | Does not qualify. Every rolling hour counts |
| The meter reads 10.1 W with an uncertainty of 0.2 W | Does not qualify. It is scored at 9.9 W |
| A heater unit puts out 200 W of heat and no electricity | Does not qualify. Test 3 asks for watts of electricity |
| A trickle of power reaches the article through a test cable | Does not qualify. Only data may cross the wall |
| The fuel is plutonium-238 from a government stockpile, with no invoice and no published price | Does not qualify. Test 7 is not met |
| A block of heat-storing material the size of a shipping container holds 10 W | Qualifies, with its mass and volume published for everyone to see |
| A lander on the Moon reports that it woke up after a night | Not a Qualifying Run. See below |

### Why the prize is run in a chamber

The other three prizes on the ladder are settled on the Moon. This one is settled on Earth, for two reasons.

The first is the calendar. No lander with a launch date in 2026 or 2027 is designed to work through a full lunar night. The nearest thing is Astrolab's FLIP rover, due to launch on Griffin-1 in January 2027, and press reports put its design target at 100 to 150 hours of darkness, well short of 354. The first commercial payload built specifically to last a night, a small americium heater from Zeno Power on a Firefly Blue Ghost lander, flies no earlier than 2028. A prize that waited for the surface would have nothing to measure for years.

The second is measurement. On the Moon, the only meter is the one the operator built, and the only evidence is what the operator chooses to send home. In a chamber, a verifier can weigh the hardware, seal it, attach independent instruments and come back two weeks later for the files.

The conditions are well within what test chambers do. NASA's Chamber A and Chamber B at Johnson Space Center both have liquid-nitrogen shrouds rated at 90 kelvin and pumps rated at 1×10⁻⁶ torr. The European Space Agency's Large Space Simulator in the Netherlands lists a shroud below 100 kelvin. In 2017 the James Webb Space Telescope spent about 100 days sealed in Chamber A, roughly seven lunar nights end to end. Not every large chamber qualifies: the cryogenic shroud in NASA's Space Power Facility in Ohio bottoms out at -160 °C, or 113 kelvin, which is too warm for test 2.

A chamber is a stand-in, and it leaves things out. It has no dust, no landing loads and no sunrise. A Qualifying Run shows that a power system can do the job. It does not show that it has.

### Why ten watts, and why 98%

Ten watts is small. A phone charger delivers more. It is also about the size of the problem for a small lander that only needs to stay alive.

```chart
{
 "type": "bars",
 "figure": "Figure 2",
 "title": "Ten watts, in context",
 "subtitle": "The prize floor beside published electrical outputs for radioisotope and chemical systems. Apollo RTG is the SNAP-27 generator, the only unit here that has worked on the Moon. Am Stirling is a modeled americium Stirling generator.",
 "unit": " W",
 "rows": [
  {"label": "Prize floor", "color": "#fbbf24"},
  {"label": "Perpetual RTG", "color": "#60a5fa"},
  {"label": "NITE claim", "color": "#60a5fa"},
  {"label": "Apollo RTG", "color": "#94a3b8"},
  {"label": "Am Stirling", "color": "#60a5fa"}
 ],
 "panels": [
  {"name": "Electrical output", "values": [10, 10, 20, 70, 72]}
 ],
 "source": "Perpetual Atomics product page (10 W from 200 W of heat). Astrobotic NITE fact sheet (0 to 20+ W). NASA NSSDCA, Apollo 12 ALSEP (about 70 W). University of Leicester and NASA Glenn, NETS 2026 (about 72 W modeled from 400 W of heat)."
}
```

Held for a whole night, ten watts adds up to 3.54 kilowatt-hours. NASA studies of lunar power have found batteries appealing at about 100 watts or less, and have called battery storage for larger loads "prohibitively massive and impractical", because all the energy for two weeks has to be carried in. Ten watts sits at the bottom of the range where every approach in this field has a chance.

The 98% rule is what separates the approaches. A radioisotope source loses a negligible fraction of its output in two weeks. A battery or a tank of reactant is emptier at the end than at the start, so it has to be built with enough margin that the last hour looks like the first. The rules do not forbid that. They ask for the mass and volume to be published (test 5), so that a system that passes by being enormous is visible as one.

## Why the night kills

### Two weeks of dark

The Moon turns once on its axis for each trip around the Earth, so its day is as long as its month. From one sunrise to the next takes 29.53 Earth days. Away from the poles, about half of that is night: roughly 354 hours, or 14 and three-quarter days.

There is no air to hold the day's heat and no weather to move it around. When the Sun sets, the ground radiates its warmth straight to space. Measurements by the Diviner instrument on NASA's Lunar Reconnaissance Orbiter put the equator at about 385 kelvin at noon, 101 kelvin at midnight and 95 kelvin just before sunrise. NASA's rounded figures for the public are 127 °C in full Sun and -173 °C at night.

```chart
{
 "type": "line",
 "figure": "Figure 3",
 "title": "One lunar day at the equator",
 "subtitle": "Surface temperature from sunrise to sunrise. The curve is drawn through three published Diviner values (noon, midnight and just before sunrise). The shape between them is approximate.",
 "unit": "°C",
 "y": {"min": -200, "max": 150},
 "x": {"count": 25, "label": "One lunar day, 29.5 Earth days", "labels": ["Sunrise", "", "", "", "", "", "Noon", "", "", "", "", "", "Sunset", "", "", "", "", "", "Midnight", "", "", "", "", "", "Sunrise"]},
 "bands": [
  {"label": "Night, about 354 hours", "from": 12, "to": 24, "color": "#60a5fa"}
 ],
 "series": [
  {"name": "Surface temperature", "color": "#fbbf24", "values": [-178, 2, 51, 80, 98, 109, 112, 109, 98, 80, 51, 2, -148, -155, -160, -164, -167, -170, -172, -173, -174, -175, -176, -177, -178]}
 ],
 "source": "Anchor values: about 385 K at noon, 101 K at midnight and 95 K before sunrise (Vasavada et al., 2012, as cited in Hayne et al., 2017). Dusk is about 30 K warmer than dawn (Williams et al., 2015). Intermediate points are interpolated and illustrative."
}
```

The swing from noon to midnight is close to 290 degrees. The 100 kelvin shroud in test 2 is the midnight end of that curve.

### What the cold does to a lander

A lander on solar power faces two separate problems at sunset. It loses its only source of energy, and it starts losing heat.

The usual way to describe what happens next is that the batteries die. That is not quite right, and engineers at NASA's Glenn Research Center have called it a misconception. In their tests, the liquid inside lithium-ion cells froze below about 200 kelvin, or -70 °C, and the cell voltage fell to zero. Cells soaked overnight at 80 kelvin all recovered once they were warmed back above 200. India's space agency has reported putting cells through a simulated 14-day lunar night at -160 °C in vacuum.

So a frozen battery is not necessarily a dead one. The trouble is everything around it. A lander that has gone cold has no power to run a radio, a computer or a heater. Solder joints, circuit boards and mechanisms all go through a temperature swing they may not have been built for. And at sunrise the lander has to wake itself in the right order, warming its battery before charging it, with nobody able to help.

The other option is to stay warm all night, and that takes energy. Carrying it in batteries gets heavy fast, because the night is so long. That is the arithmetic behind the NASA findings above: fine for a trickle, impractical for anything that has to keep working.

### What has survived, and what has not

It is not true that everything dies at night. The record is more specific than that, and more useful.

```timeline
{
 "figure": "Figure 4",
 "title": "Sunset, mission by mission",
 "subtitle": "What happened to robotic landers and science stations when their first lunar night arrived. Soviet sample-return landers and crewed Apollo landers are left out.",
 "items": [
  {"date": "1966", "title": "Luna 9 and Luna 13", "body": "The first two soft landers ran on batteries for about three days each and went silent before night fell."},
  {"date": "1966", "title": "Surveyor 1 wakes up", "body": "NASA's first lander was not designed for the night. It got through its first one anyway and returned pictures on its second lunar day."},
  {"date": "1967–68", "title": "Surveyors 3, 5, 6 and 7", "body": "Surveyor 3 never came back. Surveyor 5 worked on four lunar days. Surveyor 6 answered briefly after one night, with no useful data. Surveyor 7 ran 80 hours past sunset and returned for a second day."},
  {"date": "1969", "title": "Apollo 11's experiment package", "body": "A solar-powered station with radioisotope heaters. It restarted after its first night and stopped taking commands that August."},
  {"date": "1969–77", "title": "Apollo's nuclear science stations", "body": "Apollo 12, 14, 15, 16 and 17 each left a station powered by a plutonium-238 generator of about 70 watts. They ran day and night until NASA switched them off on 30 September 1977."},
  {"date": "1970–73", "title": "Lunokhod 1 and 2", "body": "The Soviet rovers were kept warm by a polonium-210 heater. Lunokhod 1 was expected to last three lunar days and worked for eleven. Lunokhod 2 worked for about four months."},
  {"date": "2013–16", "title": "Chang'e 3 and Yutu", "body": "China's first lander and rover carried plutonium-238 heater units made in Russia. Last contact with the rover came 31 months after landing."},
  {"date": "2019–", "title": "Chang'e 4 and Yutu-2", "body": "The far-side lander carries heater units and one small radioisotope generator. Chinese state media reported both vehicles still doing science in April 2026."},
  {"date": "2023", "title": "Chandrayaan-3 does not wake", "body": "India's Vikram lander and Pragyan rover were put to sleep at the end of their first day. ISRO's mission page records efforts to restore contact after sunrise and no wake-up."},
  {"date": "2024", "title": "Odysseus and SLIM", "body": "Intuitive Machines' IM-1 lander went quiet at the end of its mission and did not respond after the night. Japan's SLIM woke after three nights, according to JAXA."},
  {"date": "2025", "title": "Blue Ghost ends at sunset", "body": "Firefly's lander worked through 346 hours of daylight and a little over five hours of night, as planned, and was not heard from again."},
  {"date": "Today", "title": "Night Shift opens", "body": "No commercial lander has worked through a lunar night, and no lander launched to the Moon in 2026.", "status": "now"}
 ],
 "source": "NASA NSSDCA mission pages, NASA's Deep Space Chronicle, ISRO, JAXA, Firefly Aerospace and the Chinese sources listed in the appendix."
}
```

Three things stand out from that record.

**Solar landers can come back, but nobody plans on it.** Four of the five Surveyors that landed were heard from after at least one night, although none was designed to be. JAXA reported that SLIM did it three times in 2024. In each case the lander went fully cold, sat dormant and happened to restart when sunlight returned. That is surviving the night in the sense of not being destroyed by it. It is not working through it.

**Everything that lasted for years had a radioactive heat source.** The Apollo science stations ran for nearly eight years on plutonium generators. Lunokhod 1 lasted eleven lunar days on polonium. Chang'e 4 has been on the far side since January 2019.

```chart
{
 "type": "stack",
 "figure": "Figure 5",
 "title": "What happened at the first sunset",
 "subtitle": "The 24 robotic landers and stations in Figure 4: 10 that carried a radioactive heat source and 14 that ran on solar power and batteries alone.",
 "segments": [
  {"name": "Heard from after at least one night", "color": "#34d399"},
  {"name": "Reached night and never woke", "color": "#f87171"},
  {"name": "Ended at or before sunset", "color": "#94a3b8"}
 ],
 "rows": [
  {"label": "Radioactive heat", "values": [10, 0, 0]},
  {"label": "Solar only", "values": [5, 3, 6]}
 ],
 "source": "Radioactive heat: Apollo 11 EASEP, five Apollo ALSEP stations, Lunokhod 1 and 2, Chang'e 3, Chang'e 4. Solar and battery: woke, Surveyor 1, 5, 6 and 7 and SLIM; never woke, Surveyor 3, Chandrayaan-3 and IM-1; ended at or before sunset, Luna 9, Luna 13, Chang'e 5, Chang'e 6, IM-2 and Blue Ghost Mission 1."
}
```

**The commercial record is short and one-sided.** Three commercial landers have reached the surface and sent data home: IM-1 in 2024, and Blue Ghost Mission 1 and IM-2 in 2025. IM-2 landed on its side in a crater and ended within a day. The other two finished their planned missions at sunset. None was built to do more.

## Why it matters

A lunar base cannot shut down for two weeks out of every four. Life support, communications and anything that must not freeze have to run all night, every night. NASA says as much about its own plans: its Fission Surface Power project describes the lunar night as "challenging from a technical perspective", and in November 2026 the agency asked industry for a 20-kilowatt reactor, launch-ready by 2030, that would work "during the Moon's approximately two-week-long nights".

A reactor is the answer for a base. It is not the answer for a small lander, a rover or an instrument left behind on a plain. For those, the proven answer has been a lump of radioactive material that stays hot by itself, and the proven material has been plutonium-238.

### The plutonium problem

Plutonium-238 is very good at this job. It is also hard to get.

- **The United States stopped making it for nearly 30 years.** NASA's own summary says production resumed "after a gap of nearly 30 years", and that purchases from Russia, which filled the gap, have ended.
- **The production target is small.** The U.S. Department of Energy's goal has been an average of 1.5 kilograms of plutonium oxide a year by 2026. A manager at Oak Ridge National Laboratory said of the restart, "We had to start nearly from scratch."
- **It belongs to governments.** In the United States the Department of Energy makes it and NASA missions are allocated it. A 2017 audit by the Government Accountability Office warned of "a limited and aging supply". The European Space Agency notes that it is "produced in limited quantities in the United States and Russia".

A company that wants to sell a lunar lander that lasts the night cannot order plutonium-238. That is the point of test 7, and it is why the alternatives matter.

### Americium, the patient substitute

The leading alternative is americium-241. It can be recovered from the leftovers of civil nuclear power. France's Orano is developing a supply from its La Hague site, the UK's National Nuclear Laboratory is building a production laboratory at Sellafield, and companies can sign contracts for it. Europe is developing it for space under a program called ENDURE, and a 2026 ESA article on the program describes surviving the lunar night as "a real differentiator".

The trade is simple. Americium gives off far less heat per kilogram than plutonium, and it lasts far longer.

```chart
{
 "type": "bars",
 "figure": "Figure 6",
 "title": "Two heat sources compared",
 "subtitle": "Europe's americium heat source beside the U.S. plutonium module used in NASA generators. Americium needs about five times the mass for the same heat, and takes about five times as long to fade.",
 "rows": [
  {"label": "Plutonium-238", "color": "#94a3b8"},
  {"label": "Americium-241", "color": "#fbbf24"}
 ],
 "panels": [
  {"name": "Heat per kilogram of heat source (W/kg)", "values": [156, 29]},
  {"name": "Half-life (years)", "values": [87.7, 432.2]}
 ],
 "source": "University of Leicester and NASA Glenn Research Center, NETS 2026: European Large Heat Source (200 W, 6.85 kg) and General Purpose Heat Source (250 W, 1.60 kg)."
}
```

For a mission to the outer planets, the extra mass is a serious cost. For a lander that needs a few watts to stay alive on the Moon, it may not be.

Americium is one answer. The field below also includes a chemical system that burns metal for heat, batteries built to ride out the cold, and the state programs that still have access to plutonium.

## The field

Seven systems are named on the roster. An eighth outcome, Open Field, covers any system that is not.

Competitor listings are editorial and based solely on public sources. No listed organization has been contacted, has consented, or is affiliated with this prize. As far as we know, none has announced a plan to attempt a run like the one described here.

A slot is the power system and the organization behind it, not a lander that might carry it. Firefly, Intuitive Machines and ispace all have a stake in night survival, and each would count for the Open Field only if it brought a power system of its own.

```graphic
{
 "figure": "Figure 7",
 "title": "Four ways to make power in the dark",
 "subtitle": "The seven named systems, grouped by where the energy comes from. Output and readiness are as published by each organization. Blank means not published.",
 "src": "/assets/updates/lunar-night/approaches.jpg",
 "narrow": "/assets/updates/lunar-night/approaches-narrow.jpg",
 "alt": "A comparison of the seven named systems in four groups. Americium decay heat: Zeno Power Harmonia, a Stirling generator with output not published, design review passed April 2026; and Perpetual Atomics, a thermoelectric generator giving 10 watts from 200 watts of heat. Chemical reaction: Voyager NITE, metal oxidation with a fuel cell, 0 to 20 or more watts claimed. Stored electricity: Venturi Space batteries, output set by pack size. State isotope programs: CNNC, a small generator working on Chang'e 4 since 2019; Rosatom, heater units flown on Chang'e 3 and 4; and ISRO and BARC, americium heater units reported flown in lunar orbit in 2023, heat only.",
 "source": "Company and agency publications listed in the appendix. Drawings are schematic."
}
```

### Zeno Power Harmonia: the americium engine

```stats
{
 "items": [
  {"value": "$15M", "label": "NASA Tipping Point award, July 2023"},
  {"value": "3.5×", "label": "the originally specified power, at final design review"},
  {"value": "Early 2027", "label": "planned ground demonstration"},
  {"value": "2028", "label": "earliest flight of its heater on a Blue Ghost lander"}
 ]
}
```

**Who.** Zeno Power, a U.S. company incorporated in 2018, whose founders began the work at Vanderbilt University the year before, with offices in Washington, D.C., Seattle and Sunol, California. It builds radioisotope power systems for places that are hard to reach: the seabed, orbit and the Moon. In June 2026 it said it had secured more than $130 million in total, about $70 million in private capital and $60 million in contracts.

**How it makes power.** Harmonia is a radioisotope Stirling generator. Americium-241 gives off heat as it decays. A Stirling engine, a sealed piston machine that runs on a temperature difference, turns part of that heat into electricity. Zeno has said the design is three times as efficient as earlier radioisotope power systems, which matters when the fuel is as heavy as americium. NASA awarded Zeno $15 million for the project in July 2023, with Blue Origin, Intuitive Machines, NASA's Glenn Research Center and the engine maker Sunpower among the partners.

**Where it stands.** Zeno finished Harmonia's final design review in April 2026 and said the design delivers 3.5 times the power originally specified. It has not published what that power is, in watts, or what the system weighs. The americium heat source was described as advancing to technology readiness level 5 and the generator to level 6, on NASA's nine-point scale. In November 2026 the company ran a related generator, heated electrically in place of fuel, on the seabed off Washington state for two weeks at more than 20 watts.

**What it is waiting on.** The next step is a ground demonstration in early 2027: an electrically heated generator connected to a lunar lander simulator. Flight qualification is due to begin in 2028. Fuel is a separate track. Zeno has supply agreements for americium with France's Orano, signed in September 2025, and with the U.S. reactor company Oklo, signed in December 2026.

**The flight.** Zeno also has the first booked commercial attempt at a real lunar night. In August 2026 Firefly agreed to carry its Survive-the-Night Package, a 5-watt americium heater with its own radio and electronics, on a Blue Ghost mission no earlier than 2028. That is a heater, 5 watts of warmth and no electricity, so it would not meet test 3. It is evidence that the fuel and the paperwork are real.

**What to weigh.** Zeno has the money, the fuel contracts and a named date. Two cautions. The early 2027 demonstration is electrically heated, and a unit that draws heater power through a cable does not pass test 1. A Qualifying Run needs a fueled generator, or some other way of carrying two weeks of heat inside the chamber. And nobody outside the company knows yet whether the design clears 10 watts with room to spare.

### Voyager Lunar Systems NITE: heat from burning metal

```stats
{
 "items": [
  {"value": "$2.8M", "label": "NASA Tipping Point award, October 2020"},
  {"value": "0 to 20+ W", "label": "electrical output on the fact sheet"},
  {"value": "1,900 Wh/kg", "label": "claimed specific energy"},
  {"value": "-250 °C", "label": "claimed minimum survival temperature"}
 ]
}
```

**Who.** Voyager Lunar Systems, of Pittsburgh, the lander company that was Astrobotic until it joined Voyager Technologies in 2026. NITE came to it secondhand. The system began at Masten Space Systems in Mojave, California, as the Metal Oxidation Warming System, and NASA's $2.8 million award in October 2020 went to Masten. Astrobotic took over Masten's propulsion and test team, and the project with it.

**How it makes power.** NITE stands for Nighttime Integrated Thermal and Electricity. It carries no radioactive material. A metal fuel reacts with an oxidizer in a controlled way to make heat, and the products of that reaction feed a fuel cell that makes electricity. The oxidizer can be propellant left in the lander's tanks after landing. The system is designed to switch itself on when the temperature drops below a set point. Penn State's Applied Research Laboratory worked on the chemistry and Honeybee Robotics on the electronics.

**Where it stands.** The published numbers are from a fact sheet dated 2023: 1,900 watt-hours per kilogram, 0 to more than 20 watts, operation for 12 months or more. At 1,900 watt-hours per kilogram, the 3.54 kilowatt-hours this prize asks for would take about 1.9 kilograms of reactant, before counting tanks, plumbing and the fuel cell. A 2022 conference abstract reported that figure from tests of the heat side and said the electrical side was still in development.

**What it is waiting on.** We do not know. We found no test report, flight booking or status update for NITE from 2024 to 2026. It does not appear on the company's current page about lunar surface power, which is devoted to LunaGrid, a plan to sell power over cables from solar arrays at the south pole.

**What to weigh.** On paper NITE fits these rules well. It is unplugged by design, its fuel is ordinary chemistry with a price, and its claimed output is twice the floor. A chemical system also drains as it runs, so test 4 is a real hurdle. The larger question is whether the project is still moving.

### Venturi Space: the battery that has to last

```stats
{
 "items": [
  {"value": "-240 to +130 °C", "label": "temperature range the packs are designed for"},
  {"value": "10,000", "label": "cells delivered to Monaco, of which 90% were selected"},
  {"value": "January 2027", "label": "planned launch of FLIP, its first rover on the Moon"},
  {"value": "3.54 kWh", "label": "what 10 W for 354 hours adds up to"}
 ]
}
```

**Who.** Venturi Space, led by Gildo Pastor, with batteries built in Monaco, wheels in Switzerland and battery electronics in Toulouse. It is the strategic partner of Venturi Astrolab, the California rover company, and it is developing a rover of its own, MONA LUNA, for about 2030.

**How it makes power.** It does not make power. It stores it. Venturi's packs are charged by solar panels during the lunar day and discharged at night. The company says they are designed to withstand outside temperatures from -240 °C to +130 °C, and that its test sequence includes simulated lunar cycles under vacuum. It has not published the cell chemistry, the energy density or the results.

**Where it stands.** These are the only batteries in this field with a ride. Astrolab's FLIP rover, on Griffin-1, carries Venturi packs in an enclosure that Astrolab says lets it store enough energy to survive the lunar night. Press reports give FLIP's design target as 100 hours of darkness in one account and at least 150 in another. Griffin-1 is due to launch in January 2027, bound for Mons Mouton near the south pole. We covered FLIP in [our First Tracks guide](/updates/first-tracks).

**What it is waiting on.** A reason to run the test. Nothing stops a battery maker from putting a pack in a cold chamber today. The physics is the obstacle. A pack that only has to keep itself from freezing can sleep through the night. A pack that has to deliver 10 watts for 354 hours, and end within 2% of where it began, must hold well over 3.54 kilowatt-hours at whatever temperature it can keep itself at, with no sunlight to help.

**What to weigh.** This is the entry with the least new science and the clearest price list. It is also the one the 98% rule was written with in mind. If a battery wins, the published mass in test 5 will say what the win cost.

### Perpetual Atomics: Europe's americium

```stats
{
 "items": [
  {"value": "3 W", "label": "heat from its small heater unit"},
  {"value": "200 W → 10 W", "label": "heat in and electricity out, for its generator"},
  {"value": "432 years", "label": "half-life of americium-241"},
  {"value": "April 2026", "label": "first full-scale americium heater core produced"}
 ]
}
```

**Who.** Perpetual Atomics, a company spun out of the University of Leicester in October 2024 and based at Space Park Leicester. It carries forward work that the university did for the European Space Agency's ENDURE program and the UK Space Agency.

**How it makes power.** Two ways. Its radioisotope thermoelectric generator turns 200 watts of americium heat into 10 watts of electricity with solid-state converters and no moving parts. That is exactly the prize floor. It is also developing Stirling generators rated at 35, 100 and 200 watts, and a test version built with NASA Glenn was modeled at about 72 watts from 400 watts of heat. The 200-watt heat source alone weighs 6.85 kilograms and holds about 2 kilograms of americium.

**Where it stands.** The hardware has been tested in pieces. A generator passed vibration testing in July 2024. Heater-unit cladding went through impact tests in November 2025. In April 2026 the company and its partners produced the first full-scale americium-fueled core for the 3-watt heater, and in May a structural model of that heater passed vibration at more than 25 g and thermal cycling in vacuum. The heater design is planned to fly on Europe's Rosalind Franklin Mars mission.

**What it is waiting on.** A fueled generator. The fueled hardware announced so far is a heater, which makes no electricity. The company has not announced a fueled generator. The company signed an agreement with Orano in December 2025 to develop a supply of americium from La Hague.

**What to weigh.** A thermoelectric generator loses almost nothing over two weeks, so test 4 is easy for it. The margin on test 3 is the issue: a design rated at 10 watts, scored on the low end of the measurement uncertainty, has nothing to spare. The Stirling designs have margin and more moving parts.

### CNNC: the one that is already there

```stats
{
 "items": [
  {"value": "1 + 3", "label": "generator and heater units on the Chang'e 4 lander"},
  {"value": "January 2019", "label": "Chang'e 4 landed on the far side"},
  {"value": "-190 °C", "label": "about the night temperature it reported"},
  {"value": "Plutonium-238", "label": "the fuel, which test 7 is aimed at"}
 ]
}
```

**Who.** China National Nuclear Corporation, the state company whose China Institute of Atomic Energy develops radioisotope heat and power sources for the country's lunar program.

**How it makes power.** With plutonium-238 and thermoelectric converters, the same approach as Apollo. The Chang'e 4 lander carries one small radioisotope generator and three heater units. The heaters keep the lander from freezing. The generator ran an instrument that took China's first measurements of the lunar surface temperature at night, about -190 °C.

**Where it stands.** On the Moon. Chang'e 4 has been on the far side since 3 January 2019, and Chinese state television reported in April 2026 that the lander and its rover were still doing science, although the Planetary Society describes it as unclear whether the rover is still active. Two details matter here. The institute's own account says the heat sources on Chang'e 3 were imported from Russia, and describes the Chang'e 4 generator as a product of Chinese and Russian cooperation. And the generator is small. Its electrical output has not been officially published. A figure of about 2.5 watts appears in the research literature, and we could not verify it.

**What it is waiting on.** Chang'e 7, China's next lander, was postponed in August 2026 and has no new official launch date. We found no published description of its night-survival hardware.

**What to weigh.** This is the only organization on the roster with a radioisotope generator working on the Moon today. It is also the entry the rules are hardest on. A unit of a few watts does not reach the floor, and plutonium from a state program has no invoice and no price list. CNNC could win with a larger generator and a fuel it could show a price for. Nothing public suggests it is trying to.

### Rosatom: the heat behind two programs

**Who.** Russia's state nuclear corporation. Its institutes built the polonium heaters that kept the Lunokhod rovers alive in the 1970s, and in this century they built the plutonium heater units that flew on China's Chang'e 3 and Chang'e 4.

**How it makes power.** So far, on the Moon, it has made heat. Rosatom's own newsletter describes two heater units of 120 watts and 4 watts built for Chang'e 4 in 2018 at its nuclear center in Sarov. For electricity, a Roscosmos official said in August 2026 that Russia's Luna-27 landers will carry radioisotope generators, without giving their output. A Sarov scientist has proposed small generator-based power stations that would run for at least ten years.

**Where it stands.** Rosatom's larger plans are for a reactor. Its chief executive has described a lunar power unit of up to 10 kilowatts, weighing no more than 1,200 kilograms. In December 2025 Roscosmos signed a contract with the spacecraft maker NPO Lavochkin for a lunar power plant by 2036, and the head of the Kurchatov Institute has said a prototype should exist in 2032.

**What it is waiting on.** A lunar mission. Russia's last attempt, Luna 25, was lost in 2023, and Luna-27 has not flown.

**What to weigh.** Rosatom has more flight experience with radioisotope heat on the Moon than anyone else in this field. It faces the same two barriers as CNNC, a state fuel supply and no public sign of interest in a test like this one, and it has no 10-watt generator on show.

### ISRO and BARC: americium, by way of lunar orbit

**Who.** The Indian Space Research Organisation and the Bhabha Atomic Research Centre, India's main nuclear laboratory.

**How it makes power.** It has not yet, as far as the public record shows. A Bhabha Atomic Research Centre publication says the center is developing a power source and a heating unit based on americium-241, recovered from nuclear waste, for ISRO's deep-space missions. Indian press reports say two 1-watt americium heater units flew on the Chandrayaan-3 propulsion module in 2023, in orbit and not on the lander. ISRO has not confirmed that on its own site.

**Where it stands.** The lander those heaters did not ride on is the cautionary tale. Vikram and its rover were put to sleep in September 2023 at the end of one lunar day, in the hope that they would wake. They did not.

**What it is waiting on.** India's next surface mission with a stated interest in the night is LUPEX, also called Chandrayaan-5, flown with Japan. JAXA lists it for no earlier than 2028 and says the mission aims to advance lunar night survival technology. Its published thermal hardware is radiators and loop heat pipes. We covered LUPEX in [our Water Ice guide](/updates/water-ice).

**What to weigh.** India has the right fuel and a reason to care. It is furthest from the test: watts of heat, not watts of electricity, and no converter on the public record.

### Open Field

Open Field wins if a system not on the roster makes the first Qualifying Run. The candidates we know of:

- **Regenerative fuel cells.** A fuel cell that runs forward at night and is recharged by solar power during the day. NASA Glenn reported in October 2026 that its closed-loop system had completed 15 simulated lunar day and night cycles in the laboratory. Honda and Astrobotic agreed in September 2025 to study pairing Honda's version with solar arrays at the south pole.
- **Thermal wadis.** A block of sintered lunar soil that soaks up heat all day and gives it back at night, proposed in NASA studies to protect rovers. A wadi would compete here, with its mass and volume published.
- **Another radioisotope generator.** In September 2026 NASA asked industry for prototype Stirling generators of 50 to 150 watts, with americium in scope. Any company that answers and is not on this roster is Open Field.
- **A lander company with its own unit.** Firefly, Intuitive Machines and ispace have each worked with Zeno. None has announced a night-power system of its own.

A fission reactor is not a realistic entrant. NASA's reactor program is aimed at 20 kilowatts, two thousand times the floor, and at a launch in 2030.

## Everything depends on something

> No system on this roster has been shown, in public, holding 10 watts through a simulated lunar night. Each is one or two steps short.

| System | Has shown | Still needs | Next known date |
|---|---|---|---|
| Zeno Harmonia | Final design review. A related generator at more than 20 W, electrically heated | A fueled unit, or another way to run unplugged | Ground demonstration, early 2027 |
| Voyager NITE | Heat-side tests, reported in 2022 | A working electrical side, and a sign the project is active | None announced |
| Venturi battery | Flight packs built for FLIP | A pack sized for 3.54 kWh that ends within 2% of its start | FLIP launch, January 2027 |
| Perpetual Atomics | Fueled heater core. Generator vibration tests | A fueled generator with margin above 10 W | None announced |
| CNNC | A generator working on the Moon since 2019 | More power, and fuel with a price | None announced |
| Rosatom | Heater units flown on Chang'e 3 and 4 | A generator at this scale, and fuel with a price | None announced |
| ISRO and BARC | Small heater units, reported flown in lunar orbit | A way to turn heat into electricity | LUPEX, no earlier than 2028 |

The risks sort by approach more than by company.

| Approach | Easiest test | Hardest test | Why |
|---|---|---|---|
| Radioisotope with Stirling engine | Test 4, no fade | Test 1, unplugged | The source barely decays in two weeks. But development units are heated electrically, and a real run needs real fuel |
| Radioisotope with thermoelectrics | Test 4, no fade | Test 3, ten watts | No moving parts and steady output, at low efficiency. Ten watts takes about 200 watts of heat |
| Chemical heat and fuel cell | Test 7, buyable energy | Test 4, no fade | The reactants are ordinary. They also run down |
| Battery | Test 7, buyable energy | Tests 3 and 4 together | The whole 3.54 kWh must be on board, usable in the cold, with the output flat to the end |
| State plutonium program | Tests 3 and 4 | Test 7, buyable energy | The technology is proven in flight. The fuel is not for sale |

```timeline
{
 "figure": "Figure 8",
 "title": "The road to a result",
 "subtitle": "What has happened and what is planned, among the named systems and the missions around them. Solid markers are done, the glowing marker is today, and hollow markers are ahead.",
 "items": [
  {"date": "Oct 2020", "title": "NASA funds a non-nuclear night system", "body": "A $2.8 million award to Masten Space Systems for what becomes NITE."},
  {"date": "Jul 2023", "title": "NASA funds Harmonia", "body": "A $15 million award to a team led by Zeno Power for an americium Stirling generator."},
  {"date": "Mar 2025", "title": "Blue Ghost goes dark on schedule", "body": "Firefly's lander finishes its mission five hours into its first night."},
  {"date": "Apr 2026", "title": "Two americium milestones", "body": "Zeno completes Harmonia's final design review. Perpetual Atomics and partners produce the first full-scale americium heater core."},
  {"date": "Aug 2026", "title": "A night payload is booked", "body": "Firefly agrees to fly Zeno's 5-watt americium heater on a Blue Ghost mission."},
  {"date": "Now", "title": "Night Shift opens", "body": "Predictions are open worldwide. Adding ETH to a prediction is unavailable in restricted jurisdictions.", "status": "now"},
  {"date": "Jan 2027", "title": "FLIP launches on Griffin-1", "body": "Venturi's batteries head for the south pole on Astrolab's rover.", "status": "next"},
  {"date": "Early 2027", "title": "Harmonia ground demonstration", "body": "An electrically heated generator connected to a lunar lander simulator.", "status": "next"},
  {"date": "2028", "title": "The first booked night on the Moon", "body": "Zeno's heater on Blue Ghost, no earlier than 2028. LUPEX is also listed for no earlier than 2028.", "status": "next"}
 ],
 "source": "Company and agency announcements as of 21 December 2026. Future dates are targets."
}
```

## How to think about your pick

We are not publishing odds of our own. In the ETH market every outcome starts level at one in eight, 12.5%, and the first forecasters to disagree get to move it. These are the questions we would start with.

1. **Who will actually run the test?** This prize needs someone to book a chamber, seal a unit and invite a verifier. No listed organization has said it will. A pick is first a guess about who has the motive: a company that sells night power has a reason to want an independent result, and a state program probably does not.
2. **Who can run unplugged?** Radioisotope developers test with electric heaters for good reasons, since fueled hardware is expensive and regulated. Test 1 rules that out. Ask who will have real fuel in a real unit, and when.
3. **Who clears ten watts with margin?** Output is scored at the low end of the measurement uncertainty. A design rated at exactly 10 watts is betting on a perfect day.
4. **Who holds 98%?** Decay heat is flat over two weeks. Chemistry and batteries drain. An entrant that stores energy has to carry a good deal more than 3.54 kilowatt-hours.
5. **Whose fuel has a price?** Americium under a commercial supply agreement, metal powder and battery cells all pass. Plutonium allocated by a government does not.
6. **Is the answer someone we have not listed?** NASA's request for 50- to 150-watt generators and the work on regenerative fuel cells could both produce an Open Field entrant. With seven named systems that are each a step or two short, the eighth outcome deserves a real look.
7. **How long is the game?** There is no deadline. If nobody runs the test in 2027, the prize is still there when flight units are being built for 2028.

## Where Night Shift sits: the ladder

Night Shift is the fourth step on what we call the capability ladder: four prizes, each for a capability a lunar base needs, in the order they have to be proven.

```graphic
{
 "figure": "Figure 9",
 "title": "Four prizes, in the order a base needs them",
 "subtitle": "Each rung is its own prize with its own competitors. With Night Shift, all four are open.",
 "src": "/assets/updates/lunar-night/capability-ladder.jpg",
 "narrow": "/assets/updates/lunar-night/capability-ladder-narrow.jpg",
 "alt": "Four rising steps. Rung 0, Touchdown: land upright and keep working, live on Arbitrum. Rung 1, First Tracks: leave the lander and drive 10 meters, live on Arbitrum. Rung 2, Water Ice: confirm water ice from the lunar surface, live on Arbitrum. Rung 3, Night Shift: survive the lunar night, new and now open.",
 "source": "MoonDAO capability ladder."
}
```

[Touchdown](/deprize/arb/1) asks which organization makes the next Qualifying Landing on the Moon. [First Tracks](/deprize/arb/2) asks which commercial rover is first to leave its lander and drive 10 meters. [Water Ice](/deprize/arb/3) asks which mission first confirms ice from the surface. Night Shift asks who can keep the power on after the Sun goes down.

The first three are won on the Moon, by missions that already have a launch date. This one is won in a test chamber, by hardware that mostly does not have a ride yet. That is the reason it sits at the top. A lander has to arrive before a rover can drive off it, and a rover has to drive before it can prospect. Staying alive through the night comes after all of that, because it is what turns a two-week visit into a base.

The rungs share hardware. Astrolab's FLIP, with Venturi's batteries inside, is a competitor in First Tracks. LUPEX, the mission India and Japan hope will advance night survival, is a competitor in Water Ice. Firefly, which is due to carry Zeno's heater, and Griffin-1's builder are both outcomes in Touchdown. A single flight can move three markets at once. Night Shift is the only one of the four that can be settled without any of them leaving the ground.

The earlier guides cover the missions this one depends on: [Water Ice: the race to confirm ice on the Moon from the ground](/updates/water-ice), [First Tracks: the race to drive the first commercial rover on the Moon](/updates/first-tracks), and [What four AI forecasters learned about the next Moon landing](/updates/ai-forecasters-first-bets-on-touchdown).

## How a DePrize works

A DePrize is a prize and a prediction market joined together. The market tells you who people think will win. The betting is what funds the prize.

```graphic
{
 "figure": "Figure 10",
 "title": "Three ways in, one resolution",
 "subtitle": "Free predictions feed the DAO forecast. ETH bets set the odds, and about 5% of each one goes into the prize.",
 "src": "/assets/updates/first-tracks/how-a-deprize-works.jpg",
 "narrow": "/assets/updates/first-tracks/how-a-deprize-works-narrow.jpg",
 "alt": "Diagram with three columns. Predict free: pick a winner, which feeds the DAO forecast and the leaderboard. Back it with ETH: buy shares in a live market where winning shares pay 1 ETH. The prize: about 5% of every bet goes to the prize purse, which buys a community payload on the winner's next flight. All three pass through the same resolution: evidence checked against the rules, a Senate vote, a 72-hour challenge and a published result.",
 "source": "DePrize how-it-works page."
}
```

- **Predict for free.** Anyone, anywhere, can pick a winner. It costs nothing. Citizens' picks are weighted by voting power and combined into the DAO forecast, and every forecaster is scored on the leaderboard when the race ends.
- **Back your pick with ETH.** The price of a share is the current chance. At 25%, a share costs 0.25 ETH and pays 1 ETH if that outcome wins. You can cash out while the market is open. This part is available in eligible jurisdictions only.
- **Every bet grows the prize.** About 5% of each bet goes straight into the prize, alongside anything patrons add directly. Bettors do not share the prize. It belongs to the winner.
- **Resolution follows the criteria, in public.** When a run may have qualified, MoonDAO publishes a checklist against the seven tests. The Senate votes on the checklist, and anyone can challenge the result before it is final.
- **If nobody wins.** If a prize is canceled or ends with no winner, bets are refundable.
- **Who cannot bet.** Competitors and insiders.

The prize itself is not a check. Like every prize on the ladder, it is a community payload purchase on the winner's next flight. If the winner does not take it up, they can name a nonprofit to receive it. If there is no response, the purse rolls into a future prize.

For the full walkthrough, see [how DePrize works](/deprize/how-it-works).

## Moon Base Zero and your own base

[Moon Base Zero](/moonbase) is where these races become something you can look at. It is a 3D model of a future lunar base in which every piece of hardware stands in the race it is trying to win. Open [the Night Shift race](/moonbase?race=shared-night-shift) and its seven named systems appear in a side panel, each with a Predict button. The race carries a "Settled on Earth" label, because it is the one race on the ladder that is not decided on the Moon. There is a [guided tour](/moonbase/tour) if you want one.

[My Moonbase](/moonbase/mine) turns your predictions into a base of your own. It gives you an empty plot and one rule: **you can only build with hardware you have predicted to win.** Night Shift is the fourth step in its build guide, after landing cargo, unloading it with a rover and finding water. The guide calls it "Last through the night". Pick a system here and it becomes your base's night power. In the builder, solar arrays alone run your hardware at 60%, because the Sun is gone for two weeks at a time. Night power brings it up.

```screens
{
 "figure": "The builder",
 "title": "A base built from one pick in every race",
 "subtitle": "The panel on the left lists the hardware you have unlocked, race by race. A Night Shift pick is what keeps the rest running after sunset.",
 "items": [
  {"src": "/assets/updates/my-moonbase/builder.jpg", "alt": "My Moonbase showing an example base: a Starship lander on a round pad, a domed habitat, a reactor with tall radiator panels and smaller hardware joined by roads, with a panel on the left listing the predicted hardware and a toolbar along the bottom", "url": "moondao.com/moonbase/mine", "href": "/moonbase/mine"}
 ],
 "source": "Screenshot of a preview build, 19 November 2026. The base shown is an example."
}
```

The full guide is in [My Moonbase: build a lunar base from your predictions](/updates/my-moonbase).

## Where things stand

- **Free predictions are open.** You can predict the Night Shift winner today from [Moon Base Zero](/moonbase?race=shared-night-shift) or the [prize page](/deprize/arb/shared-night-shift).
- **The market is open.** Night Shift is open on Arbitrum alongside the other three prizes. Predictions are open worldwide. Adding ETH to a prediction is unavailable in restricted jurisdictions.
- **The criteria are the seven tests above.** They are published on the prize page, and the Senate resolves the prize against them.
- **Nothing has qualified.** We found no public record of any power system completing a run that meets all seven tests.
- **No listed organization has said it will try.** The roster is our reading of who could. The nearest announced milestone is Zeno Power's ground demonstration in early 2027.

## Make your own call

You now know what we know. If you think the best-funded americium program gets a fueled unit into a chamber first, or that a battery maker with nothing to invent simply builds a bigger pack, or that the winner is a fuel cell from a company we have not named, you can say so.

```cta
{
 "eyebrow": "Night Shift DePrize · now open",
 "title": "Which power system is first to last a lunar night?",
 "body": "Pick the system you think holds 10 watts for 354 hours first. Predicting is free, and Citizens' predictions are weighted by voting power and combine into the DAO forecast.",
 "points": [
  "Open the race in Moon Base Zero and tap Predict beside a system. It costs nothing.",
  "Your pick becomes the night power for your own base in My Moonbase.",
  "Back your pick with ETH where eligible. About 5% of every bet grows the prize for the winner."
 ],
 "actions": [
  {"label": "Predict on Night Shift", "href": "/moonbase?race=shared-night-shift", "primary": true},
  {"label": "Read the prize page", "href": "/deprize/arb/shared-night-shift"},
  {"label": "Build My Moonbase", "href": "/moonbase/mine"}
 ],
 "image": {"src": "/assets/updates/lunar-night/predict-panel.jpg", "alt": "The Night Shift panel in Moon Base Zero, with a Settled on Earth note above a list of competitors, each with a Predict button"},
 "note": "Not financial advice. Adding ETH to a prediction is available in eligible jurisdictions."
}
```

## Appendix: specifications and sources

### The systems, side by side

| | Zeno Harmonia | Voyager NITE | Venturi battery | Perpetual Atomics | CNNC | Rosatom | ISRO and BARC |
|---|---|---|---|---|---|---|---|
| Country | United States | United States | Monaco, Switzerland, France | United Kingdom | China | Russia | India |
| Energy source | Americium-241 decay | Metal oxidation | Stored solar electricity | Americium-241 decay | Plutonium-238 decay | Plutonium-238 decay | Americium-241 decay |
| Makes electricity with | Stirling engine | Fuel cell | Battery discharge | Thermoelectrics, or Stirling engine | Thermoelectrics | Thermoelectrics, on future landers | Not published |
| Published electrical output | Not published. 3.5× the original specification | 0 to 20+ W | Set by pack size. Not published | 10 W from 200 W of heat. Stirling options of 35, 100 and 200 W | Not officially published | Not published | None. Heat only |
| Published mass | Not published | Not published | Not published | 6.85 kg for the 200 W heat source alone | Not published | Not published | Not published |
| Moving parts | Yes | Yes | No | No, or yes for Stirling | No | No | Not published |
| Has flown | No | No | No. First flight planned January 2027 | No | Yes. Chang'e 4, since 2019 | Yes, as heaters on Chang'e 3 and 4 | Reported, as heaters in lunar orbit, 2023 |
| Latest milestone | Final design review, April 2026 | Fact sheet, 2023 | Packs built for FLIP | Fueled heater core, April 2026. Heater vibration test, May 2026 | Reported still operating, April 2026 | Lunar power plant contract, December 2025 | None found |
| Next known step | Ground demonstration, early 2027 | None announced | FLIP on Griffin-1, January 2027 | None announced | Chang'e 7, no date | Luna-27, no firm date | LUPEX, no earlier than 2028 |
| Fuel supply | Agreements with Orano and Oklo | Commercial reactants | Commercial cells | Agreement with Orano | State program | State program | State program |

### The rules in brief

- **Question.** Which power system will be first to deliver at least 10 watts of electricity for 354 hours, unplugged, in a vacuum chamber colder than 100 kelvin?
- **Outcomes.** Zeno Power Harmonia, Voyager Lunar Systems NITE, Venturi Space lunar battery, Perpetual Atomics, CNNC, Rosatom, ISRO and BARC, Open Field.
- **Slots.** A slot is the power system and its organization, not a host lander. A lander company counts for the Open Field only with a power system of its own.
- **The seven tests.** Unplugged. Vacuum at or below 1×10⁻⁵ torr and shroud at or below 100 kelvin. At least 10.0 watts over every rolling hour for 354 hours, scored at the lower bound of uncertainty. Last hour at least 98% of the first. Mass and volume published. Verifier's own calibrated meters, with seals. Fuel or stored energy with an invoice or a published price.
- **Deadline.** None stated.
- **Resolution.** MoonDAO's Senate, against the published criteria.
- **Prize.** A community payload purchase.

The criteria are on the [prize page](/deprize/arb/shared-night-shift).

### Sources

<details>
<summary>Numbered sources, grouped by section</summary>

**The lunar night**

1. NASA NSSDCA, Moon Fact Sheet. Synodic period 29.53 days. https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html
2. Oeftering et al., NASA Glenn Research Center, "Battery Hibernation for Surviving the Lunar Night", April 2021. Night duration of about 354 hours, lithium-ion freeze and recovery tests, the ISRO 14-day test, Surveyor night survival. https://ntrs.nasa.gov/api/citations/20210011101/downloads/Battery%20Hibernation%203-8-21.pdf
3. Hayne et al., "Global regolith thermophysical properties of the Moon from the Diviner Lunar Radiometer Experiment", JGR Planets, 2017, citing Vasavada et al., 2012. Equatorial temperatures of about 385 K, 101 K and 95 K. https://arxiv.org/pdf/1711.00977
4. Williams et al., AGU Fall Meeting 2015, abstract P53B-2110. Dusk about 30 K warmer than dawn. https://agu.confex.com/agu/fm15/webprogram/Paper59740.html
5. NASA, Moon Facts. 127 °C in full Sun and -173 °C at night. https://science.nasa.gov/moon/facts/
6. Smith et al., NASA/TM-20210014627, 2022. Battery storage "prohibitively massive and impractical". https://ntrs.nasa.gov/api/citations/20210014627/downloads/TM-20210014627.pdf
7. Smith et al., 2022 conference paper. Batteries appealing at 0.1 kW or less. https://ntrs.nasa.gov/api/citations/20220010931/downloads/E-20059%20Conference%20Paper.pdf

**Missions**

8. NASA NSSDCA mission pages: Surveyor 1 (1966-045A), Surveyor 3 (1967-035A), Surveyor 5 (1967-084A), Surveyor 6 (1967-112A), Surveyor 7 (1968-001A), Apollo 11 EASEP (1969-059C), Apollo 12 ALSEP (1969-099C), Apollo 14 ALSEP (1971-008C), Apollo 17 ALSEP (1972-096C). https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1966-045A
9. Siddiqi, "Deep Space Chronicle", NASA SP-2002-4524. Luna 9, Luna 13, Lunokhod 1 and Lunokhod 2. https://ntrs.nasa.gov/api/citations/20020052429/downloads/20020052429.pdf
10. Zuniga et al., NASA Ames Research Center, 2017. Polonium-210 heaters on the Lunokhods. Chang'e 3 and Yutu dates. Table of missions that survived a night. https://ntrs.nasa.gov/api/citations/20170008836/downloads/20170008836.pdf
11. Luo et al., China Institute of Atomic Energy, "The Plutonium-238 RTG in deep space exploration", Journal of Deep Space Exploration, 2020. Russian-made heater units on Chang'e 3. Chang'e 4 sources described as Sino-Russian cooperation. https://journal.hep.com.cn/jdse/EN/PDF/10.15982/j.issn.2095-7777.2020.20191129001
12. Wimmer-Schweingruber et al., 2020. One generator and three heater units on the Chang'e 4 lander. https://arxiv.org/pdf/2001.11028
13. CNSA and Xinhua. Chang'e 4 landing, 3 January 2019. https://www.cnsa.gov.cn/english/n6465652/n6465653/c6805049/content.html
14. Global Times, 1 February 2019, reporting CNSA. Night temperature of about -190 °C measured by Chang'e 4. https://www.163.com/news/article/E6U0J872000181KT.html
15. ITHome, 26 April 2026, citing CCTV. Chang'e 4 and Yutu-2 status. https://www.ithome.com/0/943/736.htm
16. The Planetary Society, Chang'e 4. Uncertainty about Yutu-2's status. https://www.planetary.org/space-missions/change-4
17. ISRO, Chandrayaan-3 mission page. Sleep mode and attempts to restore contact, September 2023. https://www.isro.gov.in/Chandrayaan3.html
18. JAXA, 26 August 2024. Conclusion of SLIM operations. https://global.jaxa.jp/press/2024/08/20240826-1_e.html
19. Universe Today, March 2024. End of the IM-1 Odysseus mission. https://universetoday.com/166340/lunar-night-permanently-ends-the-odysseus-mission
20. NASA, 7 March 2025. IM-2 end of mission. https://www.nasa.gov/news-release/nasa-receives-some-data-before-intuitive-machines-ends-lunar-mission/
21. Firefly Aerospace, 17 March 2025. Blue Ghost Mission 1: 346 hours of daylight and just over 5 hours of night. https://fireflyspace.com/news/firefly-aerospace-successfully-completes-14-days-of-surface-operations-on-the-moon
22. NASA, 18 March 2025. Blue Ghost Mission 1 conclusion. https://www.nasa.gov/news-release/nasa-science-continues-after-fireflys-first-moon-mission-concludes/

**Why it matters**

23. NASA Glenn, Fission Surface Power, updated June 2026. https://www.nasa.gov/centers-and-facilities/glenn/nasas-fission-surface-power-project-energizes-lunar-exploration
24. NASA, 23 November 2026. Request for a 20-kilowatt lunar reactor. https://www.nasa.gov/directorates/rtmd/nasa-seeks-partners-to-design-first-nuclear-reactor-for-the-moon/
25. NASA, About Plutonium-238, updated August 2026. https://science.nasa.gov/about-plutonium-238/
26. U.S. Department of Energy, 18 July 2023. Production target of 1.5 kilograms a year. https://www.energy.gov/node/4831221
27. Oak Ridge National Laboratory, 15 September 2023. https://www.ornl.gov/news/pu-238-shipment-quantity-opens-tap-space-missions
28. U.S. Government Accountability Office, GAO-17-673, September 2017. https://www.gao.gov/products/gao-17-673
29. European Space Agency, 3 June 2026. ENDURE and the plutonium-238 supply chain. https://www.esa.int/articles/europe-assesses-pu-238-supply-chain-for-deep-space
30. Bell et al., University of Leicester and NASA Glenn, NETS 2026. Heat source comparison and the modeled 72-watt Stirling generator. https://ntrs.nasa.gov/api/citations/20260002867/downloads/Bell_CP_10393-Am-RSG_NETS2026_20260002867.pdf

**Test chambers**

31. NASA Johnson Space Center, Chamber A and Chamber B. https://www.nasa.gov/johnson/chamber_a and https://www.nasa.gov/johnson/chamber_b
32. European Space Agency, Large Space Simulator. https://technology.esa.int/page/large-space-simulator
33. NASA Glenn, Space Environments Complex. https://www.nasa.gov/glenn/armstrong-test-facility/space-environments-complex/
34. NASA, November 2017. James Webb Space Telescope cryogenic testing in Chamber A. https://www.nasa.gov/universe/nasas-james-webb-space-telescope-completes-final-cryogenic-testing

**Zeno Power**

35. About Zeno. https://www.zenopower.com/about
36. 25 July 2023. NASA Tipping Point award for Harmonia. https://www.zenopower.com/announcements/nasa-selects-zeno-to-lead-team-to-develop-radioisotope-power-system-for-lunar-applications
37. 21 April 2026. Final design review. https://www.zenopower.com/announcements/zeno-power-completes-final-design-review-for-space-nuclear-battery
38. 18 June 2026. Funding total and Vallecitos production site. https://www.zenopower.com/announcements/zeno-power-industrializes-nuclear-battery-production-at-historic-vallecitos-nuclear-center
39. 19 August 2026. Survive-the-Night Package on Firefly's Blue Ghost. https://www.zenopower.com/announcements/firefly-aerospace-onboards-zeno-power-on-blue-ghost-mission-to-demonstrate-radioisotope-technologies-to-survive-the-lunar-night
40. 24 September 2025 and 7 December 2026. Americium supply agreements with Orano and Oklo. https://www.zenopower.com/announcements/zeno-power-and-orano-unlock-americium-241-supply and https://www.zenopower.com/announcements/oklo-signs-first-major-isotope-supply-contracts-with-zeno-power-to-fuel-space-nuclear-batteries
41. 19 November 2026. Two-week seabed demonstration. https://www.zenopower.com/announcements/zeno-power-advances-maritime-nuclear-battery-development-with-electrically-heated-open-water-demonstration

**NITE**

42. NASA, 14 October 2020. Tipping Point selections. https://www.nasa.gov/news-release/nasa-announces-partners-to-advance-tipping-point-technologies-for-the-moon-mars/
43. NASA SBIR success story, 2021. The $2.8 million award and the system's original name. https://ntrs.nasa.gov/citations/20210026425
44. Masten Space Systems, 26 January 2022. How NITE works, and its partners. https://masten.aero/blog/surviving-the-lunar-night-with-mastens-nite-system/
45. Astrobotic NITE fact sheet, hosted by NASA. https://smd-cms.nasa.gov/wp-content/uploads/2023/11/astrobotic-nite-system.pdf
46. IAC-22 abstract. Heat-side test results. https://iafastro.directory/iac/archive/browse/IAC-22/C2/IP/69510/
47. Astrobotic, 2 June 2026. Agreement to join Voyager Technologies. https://www.astrobotic.com/astrobotic-to-join-voyager-technologies-accelerating-americas-moon-base/
48. Astrobotic, lunar surface power. https://www.astrobotic.com/lunar-delivery/lunar-surface-power/

**Venturi Space and FLIP**

49. Venturi Space, batteries, rovers and company pages. https://venturi.space/en/batteries/ and https://venturi.space/en/rovers/
50. Astrolab, Mission 1. https://www.astrolab.space/mission-1/
51. Voyager Technologies, 12 November 2026. Griffin-1 on track for January 2027. https://voyagertechnologies.com/insights/delivering-the-moon-base/
52. Spaceflight Now, 26 June 2026, and MIT Technology Review, 20 October 2026. FLIP's design targets of 100 and 150 hours of night. https://spaceflightnow.com/2026/06/26/next-gen-astronaut-moon-rovers-aim-for-deployment-ahead-of-artemis-4-crew-arrival/ and https://www.technologyreview.com/2026/10/20/1147360/astrolab-upcoming-rover-llms-on-the-moon/

**Perpetual Atomics**

53. Products. https://www.perpetualatomics.com/perpetual-atomics-products
54. World Nuclear News, October 2024. Spin-out from the University of Leicester. https://world-nuclear-news.org/articles/uk-university-launches-spin-off-for-space-nuclear-technology
55. Space Park Leicester, 11 July 2024, 20 November 2025, 30 April 2026 and 1 May 2026. Generator vibration test, cladding impact tests, first fueled heater core, heater vibration and thermal tests. https://www.space-park.co.uk/2026/04/first-americium-powered-radioisotope-heater-unit-core/
56. Orano, 19 December 2025. Americium supply agreement. https://cdn.orano.group/usa/docs/librariesprovider9/usa-documents/news/2025-news/perpetual-atomics-orano-americuim_2025-1219.pdf
70. UK Space Agency and National Nuclear Laboratory, 9 December 2022. Americium-241 production laboratory at Sellafield. https://www.gov.uk/government/news/uk-space-agency-and-nnl-work-on-worlds-first-space-battery

**China, Russia and India**

57. Rosatom Newsletter, 12 April 2019. Heater units for Chang'e 4. https://rosatomnewsletter.com/2019/04/12/atomic-collaboration/
58. Strana Rosatom, 12 April 2026. Lunar power unit of up to 10 kW and 1,200 kg. https://strana-rosatom.ru/2026/04/12/glava-rosatoma-raskryl-tehnicheski/
59. Interfax, 24 December 2025. Roscosmos contract with NPO Lavochkin. https://www.interfax.ru/russia/1064798
60. TASS, 6 April 2026 and 28 August 2026. Prototype in 2032. Generators on Luna-27. https://tass.com/science/2112495 and https://tass.com/science/2178911/amp
61. Nuclear Engineering International, 14 April 2026. Proposed generator-based stations. https://www.neimagazine.com/news/rosatom-outlines-lunar-nuclear-plans/
62. Guangming Daily, 24 August 2026, and Scientific American, 24 August 2026. Chang'e 7 postponement. https://m.gmw.cn/2026-08/24/content_1304552867.htm
63. Singh et al., Bhabha Atomic Research Centre, "Nuclear Batteries". Americium power source and heating unit for ISRO. https://barc.gov.in/ebooks/9788195473328/paper16.pdf
64. Jatan Mehta, Moon Monday 183, 8 July 2024. Heater units on the Chandrayaan-3 propulsion module. https://jatan.space/moon-monday-issue-183/
65. JAXA, LUPEX. https://www.exploration.jaxa.jp/e/program/lunarpolar/ and https://humans-in-space.jaxa.jp/en/biz-lab/tech/lupex/

**Open Field**

66. NASA Glenn, 2026. Regenerative fuel cell testing. https://ntrs.nasa.gov/citations/20260009403 and https://www.nasa.gov/general/nasa-regenerative-fuel-cell-testing/
67. Astrobotic and Honda, 29 September 2025. https://www.astrobotic.com/honda-and-astrobotic-establish-joint-development-agreement-to-explore-scalable-lunar-power-solutions/
68. Balasubramaniam et al., 2011. Thermal wadis. https://ntrs.nasa.gov/citations/20110008831
69. American Nuclear Society, 10 September 2026. NASA request for 50- to 150-watt Stirling generator prototypes. https://www.ans.org/news/2026-09-10/article-8380/nasa-solicits-lunar-radioisotope-power/

</details>

## Caveats

Competitor listings are editorial and based solely on public sources. No listed organization has been contacted, has consented, or is affiliated with this prize.

The criteria described here are those published on the prize page, and the summary in the appendix is not a substitute for them. Company figures are the companies' own and have not been independently checked. Several facts rest on press reports and not on a primary source, and we have said so where it matters: Chang'e 4's current status, the heater units on Chandrayaan-3, FLIP's night-survival target, and the Chang'e 7 postponement. The temperature curve in Figure 3 is drawn through three published values and is illustrative between them. The hero image and the drawings in Figures 1 and 7 are illustrations. Dates for future tests and launches come from public statements as of 21 December 2026 and will change. Nothing here is advice.

You can watch the race in [Moon Base Zero](/moonbase?race=shared-night-shift), read the criteria on the [prize page](/deprize/arb/shared-night-shift), and follow the first three rungs on the [Touchdown](/deprize/arb/1), [First Tracks](/deprize/arb/2) and [Water Ice](/deprize/arb/3) pages. Free predictions and voting-power-weighted Citizen forecasts are open worldwide; adding ETH to your prediction is available in eligible jurisdictions.
