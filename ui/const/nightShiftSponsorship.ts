// Shared by /partnerships and the printable brief at /partnerships/night-shift
// so the offer cannot say two different things.
//
// The requirement figures must match the public race criteria for
// `shared-night-shift` in lib/lunar-atlas/seed/atlas.dataset.json.
// cypress/integration/unit/night-shift-sponsorship.cy.ts fails if they drift.

export const PARTNERSHIPS_EMAIL = 'info@moondao.com'
export const SPONSOR_CALL_URL = 'https://calendly.com/pablo-moondao'
export const NIGHT_SHIFT_BRIEF_PATH = '/partnerships/night-shift'
export const NIGHT_SHIFT_RACE_PATH = '/moonbase?race=shared-night-shift'

export const NIGHT_SHIFT_GOAL_ID = 'shared-night-shift'
export const NIGHT_SHIFT_HOURS = 354
export const NIGHT_SHIFT_WATTS = 10
export const NIGHT_SHIFT_MAX_KELVIN = 100
export const NIGHT_SHIFT_END_OUTPUT_PERCENT = 98

export const NIGHT_SHIFT_SUMMARY =
  'Night Shift is a prize for the first power system that can work through a full lunar night. Sponsors fund the purse, and a team wins it only by proving its hardware works.'

export const NIGHT_SHIFT_PROBLEM = [
  'Night on the Moon lasts about two weeks and drops below −170 °C. Most commercial landers stop working when it begins, so each mission starts again from nothing.',
  'The few machines that made electricity through the night used plutonium that companies cannot simply buy. Rovers, instruments and ice prospecting all need a power source they can order.',
]

export const NIGHT_SHIFT_REQUIREMENTS = [
  {
    title: `${NIGHT_SHIFT_WATTS} watts for ${NIGHT_SHIFT_HOURS} hours`,
    detail: `One full lunar night without a break, with at least ${NIGHT_SHIFT_END_OUTPUT_PERCENT}% of the starting power still there at the end.`,
  },
  {
    title: 'Tested on Earth',
    detail: `In a vacuum chamber colder than ${NIGHT_SHIFT_MAX_KELVIN} kelvin (−173 °C). Nobody has to wait for a launch.`,
  },
  {
    title: 'Nothing plugged in',
    detail: 'Only data crosses the chamber wall. All the energy has to be on board from the start.',
  },
  {
    title: 'Something others can buy',
    detail: 'The energy source needs an invoice or a published price.',
  },
]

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
    availability: 'One place',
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
    availability: 'Up to four places',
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
  'Running the prize covers chamber access, measurement equipment, independent checks and MoonDAO staff time.'

export const SPONSOR_TERMS = [
  {
    question: 'Do sponsors have a say in who wins?',
    answer:
      'No. Sponsors do not set the rules, judge entries or see results before the public. Independent instruments record each run, and MoonDAO’s Senate confirms the result.',
  },
  {
    question: 'What happens to the purse if nobody wins?',
    answer:
      'We agree that with you in writing before you pay. The usual choices are to roll it into the next round or to return the purse share.',
  },
  {
    question: 'Can a company that is competing also sponsor?',
    answer:
      'Only if we publish the connection. The same limits on rules, judging and results apply.',
  },
  {
    question: 'Does this involve crypto or prediction markets?',
    answer:
      'Not for you. You don’t need a wallet or a membership, and we settle the contract and payment method with you on the call. MoonDAO also runs public predictions on lunar races. Sponsors have no part in them.',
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
