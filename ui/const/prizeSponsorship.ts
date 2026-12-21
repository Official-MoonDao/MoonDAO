import { deprizeDetailHref } from '@/lib/deprize/competitions'

// Shared by /partnerships and the printable briefs at /partnerships/<slug>, so
// the offer cannot say two different things.
//
// Requirement figures must match the public race criteria in
// lib/lunar-atlas/seed/atlas.dataset.json;
// cypress/integration/unit/prize-sponsorship.cy.ts fails if they drift.
// The purse terms must match sections 6.3 and 9.7 of the DePrize Official Prize
// Rules. No test covers that, so check them by hand when either one changes.

export const PARTNERSHIPS_EMAIL = 'info@moondao.com'
export const SPONSOR_CALL_URL = 'https://calendly.com/pablo-moondao'

export const PRIZE_FIGURES = {
  touchdownDataHours: 24,
  firstTracksMetres: 10,
  nightShiftHours: 354,
  nightShiftWatts: 10,
  nightShiftMaxKelvin: 100,
  nightShiftEndOutputPercent: 98,
} as const

export type SponsoredPrize = {
  slug: 'touchdown' | 'first-tracks' | 'water-ice' | 'night-shift'
  goalId: string
  name: string
  status: 'open' | 'preparing'
  /** Completes "<name> is a prize for …" */
  goal: string
  /** One line for the card on /partnerships. */
  why: string
  problem: string[]
  requirements: { title: string; detail: string }[]
}

export const SPONSORED_PRIZES: readonly SponsoredPrize[] = [
  {
    slug: 'touchdown',
    goalId: 'shared-next-landing',
    name: 'Touchdown',
    status: 'open',
    goal: 'the next lander to touch down upright on the Moon and keep working',
    why: 'Everything else on the Moon depends on landing in one piece.',
    problem: [
      'Everything else on the Moon depends on landing in one piece, and that is still not routine. Since 2024, at least three landers have reached the surface and ended up on their side or upside down.',
      'Each failure also costs the rovers and instruments on board. Reliable landings are what turn single missions into regular deliveries.',
    ],
    requirements: [
      {
        title: 'A controlled landing',
        detail: 'A powered descent to the surface, not a crash.',
      },
      {
        title: 'Right way up',
        detail: 'The lander comes to rest in its planned position. Tipping over does not count.',
      },
      {
        title: `${PRIZE_FIGURES.touchdownDataHours} hours of data`,
        detail: `It keeps sending data from the surface for at least ${PRIZE_FIGURES.touchdownDataHours} continuous hours after touchdown.`,
      },
      {
        title: 'Confirmed by others',
        detail: 'A space agency, images from orbit or an independent signal confirms the landing.',
      },
    ],
  },
  {
    slug: 'first-tracks',
    goalId: 'shared-first-tracks',
    name: 'First Tracks',
    status: 'open',
    goal: `the first commercial rover to leave its lander and drive ${PRIZE_FIGURES.firstTracksMetres} meters on the Moon`,
    why: 'No commercial rover has driven on the Moon yet.',
    problem: [
      'No commercial rover has driven on the Moon yet. Several have flown, but none got the chance to drive.',
      'Building, mining and exploring all need vehicles that can get off the lander and move. The first short drive shows that a company, not only a government, can do it.',
    ],
    requirements: [
      {
        title: 'Off the lander',
        detail: 'The whole rover rests on the lunar surface.',
      },
      {
        title: `${PRIZE_FIGURES.firstTracksMetres} meters driven`,
        detail: 'Under its own power. Being pushed, towed or carried does not count.',
      },
      {
        title: 'A commercial operator',
        detail: 'Companies and universities can win. Government rovers cannot.',
      },
      {
        title: 'Evidence of the drive',
        detail: 'A map, images or a distance statement, plus independent confirmation.',
      },
    ],
  },
  {
    slug: 'water-ice',
    goalId: 'shared-ice',
    name: 'Water Ice',
    status: 'open',
    goal: 'the first mission to confirm water ice from the surface of the Moon',
    why: 'Water means drinking water, oxygen and rocket fuel that nobody has to ship from Earth.',
    problem: [
      'Water on the Moon means drinking water, oxygen and rocket fuel that nobody has to ship from Earth. Delivering one kilogram on a commercial lander costs about $1.2 million at list price.',
      'The evidence for ice so far comes from orbit, an impact plume and returned samples. No mission has confirmed it on the ground.',
    ],
    requirements: [
      {
        title: 'Measured on the Moon',
        detail:
          'By an instrument on the surface. Readings from orbit and samples returned to Earth do not count.',
      },
      {
        title: 'Water ice, stated plainly',
        detail: 'Hydrogen, hydration or “possible ice” is not enough.',
      },
      {
        title: 'Published by a trusted source',
        detail:
          'The space agency running the mission or instrument, or a peer-reviewed paper by the instrument team.',
      },
      {
        title: 'Published after the prize opened',
        detail: 'Earlier results do not count.',
      },
    ],
  },
  {
    slug: 'night-shift',
    goalId: 'shared-night-shift',
    name: 'Night Shift',
    status: 'preparing',
    goal: 'the first power system that can work through a full lunar night',
    why: 'Most landers stop working when the two-week lunar night begins.',
    problem: [
      'Night on the Moon lasts about two weeks and drops below −170 °C. Most commercial landers stop working when it begins, so each mission starts again from nothing.',
      'The few machines that made electricity through the night used plutonium that companies cannot simply buy. Rovers, instruments and ice prospecting all need a power source they can order.',
    ],
    requirements: [
      {
        title: `${PRIZE_FIGURES.nightShiftWatts} watts for ${PRIZE_FIGURES.nightShiftHours} hours`,
        detail: `One full lunar night without a break, with at least ${PRIZE_FIGURES.nightShiftEndOutputPercent}% of the starting power still there at the end.`,
      },
      {
        title: 'Tested on Earth',
        detail: `In a vacuum chamber colder than ${PRIZE_FIGURES.nightShiftMaxKelvin} kelvin (−173 °C). Nobody has to wait for a launch.`,
      },
      {
        title: 'Nothing plugged in',
        detail:
          'Only data crosses the chamber wall. All the energy has to be on board from the start.',
      },
      {
        title: 'Something others can buy',
        detail: 'The energy source needs an invoice or a published price.',
      },
    ],
  },
]

export function prizeSummary(prize: SponsoredPrize): string {
  return `${prize.name} is a prize for ${prize.goal}.`
}

export function prizeBriefPath(prize: SponsoredPrize): string {
  return `/partnerships/${prize.slug}`
}

export function prizePagePath(prize: SponsoredPrize): string {
  return deprizeDetailHref(prize.goalId)
}

export const PRIZE_STATUS_LABEL: Record<SponsoredPrize['status'], string> = {
  open: 'Open now',
  preparing: 'In preparation',
}

export const PRIZE_STATUS_NOTE: Record<SponsoredPrize['status'], string> = {
  open: 'This prize is open. Its rules are published and do not change for sponsors.',
  preparing: 'This prize is in preparation. Its rules may change until it opens.',
}

export type SponsorPackage = {
  id: 'title' | 'partner' | 'supporter'
  name: string
  availability: string
  priceUSD: number
  purseUSD: number
  operationsUSD: number
  includes: string[]
}

export const SPONSOR_PACKAGES: readonly SponsorPackage[] = [
  {
    id: 'title',
    name: 'Title sponsor',
    availability: 'One per prize',
    priceUSD: 75_000,
    purseUSD: 50_000,
    operationsUSD: 25_000,
    includes: [
      'Your name in the prize title',
      'Joint launch and award announcements',
      'A Town Hall with our community',
      'A quarterly call with the prize team',
    ],
  },
  {
    id: 'partner',
    name: 'Prize partner',
    availability: 'Up to four per prize',
    priceUSD: 25_000,
    purseUSD: 15_000,
    operationsUSD: 10_000,
    includes: [
      'Your logo on the prize page and launch materials',
      'A Town Hall with our community',
      'Introductions to teams that want them',
    ],
  },
  {
    id: 'supporter',
    name: 'Supporter',
    availability: 'Open',
    priceUSD: 10_000,
    purseUSD: 6_000,
    operationsUSD: 4_000,
    includes: ['Your logo on the prize page', 'A one-year MoonDAO team page', 'Quarterly updates'],
  },
]

export const OPERATIONS_COVERS =
  'Running a prize covers checking the evidence, outreach to teams and MoonDAO staff time.'

export const NIGHT_SHIFT_OPERATIONS =
  'Night Shift also needs a test chamber and measurement equipment.'

export type SponsorTerm = {
  question: string
  answer: string
  /** Added on /partnerships and the Night Shift brief, left off the other briefs. */
  nightShiftNote?: string
}

export const SPONSOR_TERMS: readonly SponsorTerm[] = [
  {
    question: 'What does the purse pay for?',
    answer:
      'It buys a small payload on the winner’s next flight. It is not cash for the winner. The purse is held in ETH, so its dollar value can change.',
    nightShiftNote: 'Night Shift has not opened, so its purse rules could still change.',
  },
  {
    question: 'What if nobody claims the purse?',
    answer:
      'The winner can name a nonprofit to receive it instead. If the winner does not respond, the purse moves to a future prize. We put this in your contract before you pay.',
  },
  {
    question: 'Do sponsors have a say in who wins?',
    answer:
      'No. Sponsors do not set the rules, judge entries or see results before the public. MoonDAO’s Senate decides using the published rules, and anyone has at least 72 hours to challenge the result.',
  },
  {
    question: 'Can a company that is competing also sponsor?',
    answer:
      'Only if we publish the connection. The same limits on rules, judging and results apply.',
  },
  {
    question: 'Does this involve crypto or prediction markets?',
    answer:
      'You don’t need a wallet or a membership, and we settle the contract and payment method with you on the call. Open prizes also have a public prediction market, and about 5% of each bet goes to the same purse. Sponsors have no part in it.',
  },
]

export const NEW_PRIZE_STEPS = [
  {
    title: 'Set the goal',
    detail: 'You tell us what you want to see working on the Moon, and why it matters to you.',
  },
  {
    title: 'Agree the plan',
    detail: 'We propose a test that anyone can check, a purse and a price to run it.',
  },
  {
    title: 'Open the prize',
    detail: 'We publish the rules, invite teams and report the result.',
  },
]

export const MOONDAO_PROOF = [
  { value: '2', label: 'people sent to space' },
  { value: '100+', label: 'space projects funded' },
  { value: '49', label: 'live Town Halls in 2026, with guests including NASA astronauts' },
  { value: '260+', label: 'Citizens in 38 countries' },
]

export function formatUSD(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`
}

export function partnershipMailto(topic: string): string {
  const subject = `MoonDAO partnership: ${topic}`
  const body = [
    'Organization:',
    'What we want to achieve:',
    'Timing:',
    'Budget range or in-kind support (optional):',
  ].join('\r\n')
  return `mailto:${PARTNERSHIPS_EMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`
}
