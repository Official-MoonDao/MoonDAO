---
title: "From zero to Moon base: predict, build and climb the leaderboard"
description: "My Moonbase now walks you from an empty plot to a working lunar base in eleven steps, scores it, and ranks it against everyone else's. Free to play."
date: 2026-12-09
author: MoonDAO
authorRole: Executive Branch
category: Update
image: /assets/updates/my-moonbase-leaderboard/hero.jpg
imageAlt: A finished lunar base in My Moonbase, with a Starship on its landing pad, a domed habitat, a reactor and smaller hardware joined by roads, beside a Base Score of 776 and a leaderboard showing the base ranked third
imageCaption: "An example base with all eleven races predicted, fully running and ranked on the leaderboard."
tags:
  - moonbase
  - deprize
  - predictions
  - leaderboard
featured: false
draft: false
---

Who lands on the Moon next? Whose rover drives first? Whose reactor switches on? If you follow space at all, you already have answers. Now you can do something with them.

[My Moonbase](/moonbase/mine) turns your predictions into a base you build yourself. Every race you call gives you a piece of real hardware. You place it, connect it, get it running, and watch your score climb a public leaderboard. It takes about ten minutes to get a base on the board, it is free, and you don't need an account to start.

Three things are new:

- **A guide that takes you from zero to Moon base.** Eleven steps, in the order a real base would be built. There is always one clear thing to do next.
- **A base that works, or doesn't.** Where you put things matters now. Power, roads, comms range and landing blast all decide how much of your base is running.
- **A Base Score and a leaderboard.** Your base is scored out of 1,000 and ranked against everyone else's.

```stats
{
 "items": [
  {"value": "11", "label": "races to predict, one step each"},
  {"value": "1,000", "label": "points in a perfect Base Score"},
  {"value": "~10 min", "label": "from empty plot to the leaderboard"},
  {"value": "Free", "label": "to predict, build and join"}
 ]
}
```

```screens
{
 "figure": "Where you start",
 "title": "An empty plot and a first step",
 "subtitle": "The guide on the left names the next thing to do. The leaderboard on the right shows who you are up against.",
 "items": [
  {"src": "/assets/updates/my-moonbase-leaderboard/start.jpg", "alt": "My Moonbase with an empty plot of lunar ground: a guide card reading Step 1 of 11, Land the first cargo, with a Predict button, a list of locked races below it, and a Base Score card on the right showing a leaderboard of bases and their scores", "url": "moondao.com/moonbase/mine", "href": "/moonbase/mine"}
 ],
 "source": "My Moonbase, December 2026. Leaderboard entries are examples."
}
```

## Predict

Open [My Moonbase](/moonbase/mine). The guide reads **Step 1 of 11: Land the first cargo**. Press **Predict**, look over the seven landers in the race, and pick the one you think touches down next.

That is a free prediction. There is nothing to pay and no need to sign in first. The moment you confirm, the lander you picked is yours to build with.

Each step after that is another race, taken in the order a base would really come together:

| Step | What you do | The race you call |
|---|---|---|
| 1 | Land the first cargo | Next successful lunar landing |
| 2 | Unload it with a rover | First commercial rover drive |
| 3 | Find water ice | First published water ice on the surface |
| 4 | Last through the night | First machine to work through a lunar night |
| 5 | Get connected | First lunar communications service |
| 6 | Build a landing pad | First landing-pad construction system |
| 7 | Make oxygen | First oxygen from lunar regolith |
| 8 | Bring a reactor | First fission power on the Moon |
| 9 | Land a crew | First commercial crewed landing |
| 10 | Give the crew wheels | First crewed terrain vehicle |
| 11 | Move in | First occupied habitat |

Nobody else's base will match yours, because nobody else will make the same eleven calls.

## Place

Once you have predicted a race, the guide changes to **Place it**. Press the button and move your pointer over the plot.

A label follows the pointer and tells you what that spot would do before you commit: whether the hardware gets power there, whether it is in range, whether a lander would blast it. Green means the spot works. Click to set it down.

Then choose **Road** in the toolbar and click twice to draw one. Roads carry power and cargo, so nearly everything wants to sit beside one.

The header shows how much of your base is **Running**, from 0% to 100%. A handful of rules decide it, and the plot draws them for you:

- **Roads carry power.** A solar array or a reactor powers everything joined to its road. Solar alone runs hardware at 60%, because the lunar night lasts two weeks. Night power or a reactor brings it to full.
- **Landers blast their surroundings.** Anything within 30 m of a landing site is damaged, shown as a red ring. Build a landing pad on the same road and that shrinks to 6 m.
- **Reactors need distance.** Habitats keep 48 m from a reactor, shown as an orange ring. Stack regolith bricks beside the reactor as shielding and that drops to 18 m.
- **Comms have a range.** Hardware within 72 m of your comms unit is linked. Beyond that it runs at 60%.
- **Cargo travels by road.** A rover carries cargo 25 road tiles from the lander, and a crew rover 50.

If something is in a bad spot, the guide's button becomes **Show me** and the camera flies to the problem.

```screens
{
 "figure": "A base that runs",
 "title": "Power, range and blast zones, drawn on the plot",
 "subtitle": "Green roads have power. The blue ring is comms range, the red ring is a lander's blast zone, and the orange ring is the reactor's keep-out.",
 "items": [
  {"src": "/assets/updates/my-moonbase-leaderboard/running.jpg", "alt": "My Moonbase with the Running panel open at 100%: a base with a Starship on a landing pad, a habitat and a reactor, overlaid with green powered roads, a large blue comms ring, a red blast ring around the Starship and an orange ring around the reactor", "url": "moondao.com/moonbase/mine", "href": "/moonbase/mine"}
 ],
 "source": "My Moonbase, December 2026. Example base."
}
```

## Grow your score

As soon as your base is saved to your account, it gets a **Base Score** out of 1,000. The card on the right of the builder shows it, with what it is made of:

```chart
{
 "type": "bars",
 "figure": "Figure 1",
 "title": "What a Base Score is made of",
 "subtitle": "Maximum points in each part.",
 "panels": [
  {"name": "Points", "values": [400, 200, 400]}
 ],
 "rows": [
  {"label": "Operations", "color": "#67e8f9"},
  {"label": "Predictions", "color": "#60a5fa"},
  {"label": "Conviction", "color": "#fbbf24"}
 ],
 "source": "My Moonbase scoring, December 2026."
}
```

- **Operations, up to 400.** The more of your base that is running, the more you score.
- **Predictions, up to 200.** For how many of the eleven races you have called. Your first few picks count for the most, so a new base catches up fast.
- **Conviction, up to 400.** For standing by your picks. A pick grows to its full worth over 30 days, and changing it starts the clock again. A pick that few others share is worth more than one everybody made.

That last part is why a base is worth coming back to. Your score keeps rising after you stop building, because your picks keep aging. And if you called something the crowd didn't, it counts for more.

```screens
{
 "figure": "A finished base",
 "title": "Scored, ranked and ready to share",
 "subtitle": "The line under the header shows your rank and how far the next place is. The card on the right breaks down the score and lists the board.",
 "items": [
  {"src": "/assets/updates/my-moonbase-leaderboard/built.jpg", "alt": "My Moonbase showing a finished base named Shackleton Yard with a Base Score of 776, ranked third of fourteen and 15 points behind second place, a guide card reading Base complete with a Share your base button, and a leaderboard listing the base among others", "url": "moondao.com/moonbase/mine", "href": "/moonbase/mine"}
 ],
 "source": "My Moonbase, December 2026. Example base and example scores."
}
```

## Get on the leaderboard

Press **Join the leaderboard** in the Base Score card. Your base's name and score go on the board, with a link anyone can open to look around it. Joining is your choice, and you can leave at any time.

- **Your rank is always in view.** The builder shows it under the header, along with how many points separate you from the next place up.
- **You hear about it when you climb.** Pass someone and a note tells you.
- **There are two boards.** *All bases* ranks every base as it stands now. *This week* ranks each base by its best score since Monday and then starts fresh, so there is a new race every week.
- **Every base can be visited.** Open any row on [the leaderboard](/moonbase/leaderboard) to walk around that base and see what its builder predicted.

```screens
{
 "figure": "The leaderboard",
 "title": "Every base, ranked by Base Score",
 "subtitle": "Each row opens the base it names.",
 "items": [
  {"src": "/assets/updates/my-moonbase-leaderboard/leaderboard.jpg", "alt": "The My Moonbase leaderboard page listing bases by score, each with how much of it is operational and how many races its builder predicted, beside a Build your base button and a breakdown of how a base scores", "url": "moondao.com/moonbase/leaderboard", "href": "/moonbase/leaderboard"}
 ],
 "source": "My Moonbase leaderboard, December 2026. Entries are examples."
}
```

## Share it

When your base is done, the guide's last button is **Share your base**. You get a link and a picture of your base, with your score in the message. Anyone who opens the link can look around, see every call you made, and press **Build yours and beat it**.

Send it to the friend who is sure a different lander gets there first.

## Build yours

One prediction gives you hardware. A lander, a road and a solar array give you a running base. Eleven calls and a sensible layout put you in the running for the top.

```cta
{
 "eyebrow": "My Moonbase · free to play",
 "title": "Predict the winners. Build the base. Climb the board.",
 "body": "Eleven steps, one at a time. The guide tells you what to do next, and the plot shows you where things work.",
 "points": [
  "Press Predict on step 1. It is free and needs no account.",
  "Place your hardware, draw a road and get your base running.",
  "Join the leaderboard, then share your base."
 ],
 "actions": [
  {"label": "Build your Moonbase", "href": "/moonbase/mine", "primary": true},
  {"label": "See the leaderboard", "href": "/moonbase/leaderboard"},
  {"label": "Explore Moon Base Zero", "href": "/moonbase"}
 ],
 "image": {"src": "/assets/updates/my-moonbase-leaderboard/leaderboard.jpg", "alt": "The My Moonbase leaderboard, listing bases by score"},
 "note": "Not financial advice. Free predictions are open worldwide."
}
```

## Good to know

- **Scoring is new and will be tuned.** Point values and distances may change, and scores will move when they do.
- **The leaderboard is for standing, not prizes.** A Base Score has no effect on the odds in any race or on any DePrize payout.
- **On a phone, tap to check a spot.** The label that judges a location appears when you tap the plot.

New to My Moonbase? The [first post](/updates/my-moonbase) lists every piece of hardware in every race, and covers scenery, changing a pick and how your base is saved.
