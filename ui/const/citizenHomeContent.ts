// Copy and facts for the citizen-first homepage (pages/index.tsx). Every figure
// here has a public source on moondao.com: the 2026 Wrapped update, the Frank
// White seat update, the contribution reviews and the /citizenship FAQ.
import { MEMBER_APPROVED_USD, type HomeTotals } from '@/lib/home/homeTotals'

export const MOON_IMAGES = {
  gibbous: { sm: '/assets/home-moon/moon-gibbous-sm.webp' },
  full: { src: '/assets/home-moon/moon-full.webp', sm: '/assets/home-moon/moon-full-sm.webp' },
}

const heroScene = (name: string) => ({
  tall: `/assets/home-hero/${name}-tall-1080.webp`,
  landSrcSet: `/assets/home-hero/${name}-land-1440.webp 1440w, /assets/home-hero/${name}-land-2304.webp 2304w`,
})

export const HERO_SCENE = heroScene('arrival')

export type MoonBasePhase = {
  name: string
  dates: string
  /** The plan gives each of these as a ceiling, so the page says "up to". */
  figure: string
  unit: string
  detail: string
  /**
   * The top of each piece of hardware, as percentages of the rendering. Phones see
   * x 8 to 54 in phase 1, 21 to 67 in phase 2 and 42 to 88 in phase 3. `flip` runs
   * the label to the left of its point. `phoneOnly` is for a point the heading
   * covers on wide screens.
   */
  callouts: { label: string; x: number; y: number; flip?: boolean; phoneOnly?: boolean }[]
}

// From NASA's March 2026 Moon Base plan (nasa.gov, "building-the-moon-base").
export const MOON_BASE_PHASES: MoonBasePhase[] = [
  {
    name: 'Land and learn',
    dates: 'To 2029',
    figure: '25',
    unit: 'missions',
    detail:
      'Up to 21 landings. Rovers, drones and relay satellites test what works at the South Pole.',
    callouts: [
      { label: 'Relay satellites', x: 42.5, y: 26, flip: true, phoneOnly: true },
      { label: 'Drone', x: 35, y: 37.5, flip: true },
      { label: 'Crew rover', x: 30, y: 77 },
      { label: 'Robotic rover', x: 46.5, y: 68.5, flip: true },
      { label: 'Landers', x: 63, y: 38 },
      { label: 'Digger', x: 77, y: 78 },
    ],
  },
  {
    name: 'Build the power',
    dates: '2029 to 2032',
    figure: '60',
    unit: 'tons of cargo',
    detail:
      'Up to 24 landings bring solar and early nuclear power, better rovers and the first habitation.',
    callouts: [
      { label: 'Pressurized rover', x: 46, y: 68, flip: true },
      { label: 'Lander', x: 63, y: 38, flip: true },
      { label: 'Digger', x: 61, y: 69.5, flip: true },
      { label: 'Crew', x: 33, y: 81, flip: true },
      { label: 'Communications', x: 11, y: 75, flip: true },
      { label: 'Solar arrays', x: 97, y: 49, flip: true },
    ],
  },
  {
    name: 'People stay',
    dates: 'From 2032',
    figure: '38',
    unit: 'tons of cargo a year',
    detail:
      'Crews rotate through habitats, powered by a reactor that runs through the lunar night.',
    callouts: [
      { label: 'Habitats', x: 70, y: 62.5 },
      { label: 'Cargo rover', x: 53.5, y: 58.5 },
      { label: 'Power station', x: 86, y: 82, flip: true },
      { label: 'Landers', x: 63, y: 38 },
      { label: 'Drone', x: 75, y: 33 },
      { label: 'Habitats', x: 18, y: 62 },
      { label: 'Communications', x: 9.5, y: 75 },
      { label: 'Solar arrays', x: 11.8, y: 44, flip: true },
    ],
  },
]

// Image sources, not shown on the page: Moon: NASA Scientific Visualization Studio, from LRO data. Moon Base renderings: NASA. Earth: NASA, Apollo 17 (AS17-148-22727). Night launch: NASA/Frank Michaux.

export const COUNTRY_COUNT = 38

export type FlightStop = {
  altitudeKm: number
  title: string
  detail: string
  href: string
  linkLabel: string
  /** Shown side by side in one frame. */
  photos?: {
    src: string
    alt: string
    /** object-position that keeps the subject in both the wide and tall crops. */
    focus: string
  }[]
  /** Still to come. Drawn in outline so it never reads as done. */
  upNext?: boolean
}

// Highest first. 384,400 km is the Moon's average distance. New Shepard apogees:
// NS-22 107 km, NS-26 105 km above sea level. Real photos of each event, never
// renders. Pyramid photo: LifeShip. Lander shadow: Firefly Aerospace, via NASA.
export const FLIGHT_RECORD: FlightStop[] = [
  {
    altitudeKm: 384_400,
    title: 'Our constitution is on the Moon.',
    detail:
      "A digital copy landed on March 2, 2025, in LifeShip's golden pyramid aboard Firefly's Blue Ghost.",
    href: '/constitution',
    linkLabel: 'Read the constitution',
    photos: [
      {
        src: '/assets/home-proof/lifeship-pyramid.webp',
        alt: "LifeShip's small golden pyramid in the palm of a hand, beside a marble painted like Earth",
        focus: '46% 50%',
      },
      {
        src: '/assets/home-proof/blue-ghost-shadow.webp',
        alt: "The shadow of Firefly's Blue Ghost lander on the gray surface of the Moon, with Earth a small bright disc in the black sky",
        focus: '48% 50%',
      },
    ],
  },
  {
    altitudeKm: 107,
    title: 'We sent two people to space.',
    detail: 'Coby Cotton reached 107 km in 2022. Dr. Eiman Jahangir reached 105 km in 2024.',
    href: '/updates/we-did-it-moondao',
    linkLabel: 'Read the flight story',
    photos: [
      {
        src: '/assets/home-proof/eiman-landing.webp',
        alt: 'Dr. Eiman Jahangir leaps in the air in front of his Blue Origin capsule',
        focus: '50% 62%',
      },
    ],
  },
  {
    altitudeKm: 25,
    title: 'A capsule is booked for Frank White.',
    detail:
      'The community raised $170K+ to fly the man who named the Overview Effect. The seat beside him is still open.',
    href: '/frank',
    linkLabel: 'See the open seat',
    upNext: true,
  },
]

export type GroundFigure = { value: number; prefix?: string; suffix?: string; label: string }

// The Town Hall figure counts recordings, as of December 2026: 168 episodes in the
// "MoonDAO Live" YouTube playlist plus 7 full streams that are only in the site's
// Town Hall archive. That includes a few special shows, so it is rounded down.
// Weekly Twitter Spaces from before the recordings are not counted.
export const groundRecord = (totals: HomeTotals): GroundFigure[] => [
  { value: 8, prefix: '$', suffix: 'M', label: 'raised in a month to buy our first seats' },
  {
    value: MEMBER_APPROVED_USD / 1_000_000,
    prefix: '$',
    suffix: 'M+',
    label: 'approved for projects and contributors',
  },
  // The project table misses some funded in 2022 and 2023, so this is a floor.
  { value: Math.floor(totals.projects / 10) * 10, suffix: '+', label: 'projects funded' },
  { value: totals.citizens, label: `Citizens in ${COUNTRY_COUNT} countries` },
  { value: totals.proposals, label: 'proposals since 2022' },
  { value: 170, suffix: '+', label: 'Town Halls and live shows recorded' },
]

/** `id` is the prize id on Arbitrum. */
export const HOME_RACES = [
  { id: 1, name: 'Touchdown', question: 'Who makes the next landing on the Moon?' },
  { id: 2, name: 'First Tracks', question: 'Which rover drives 10 meters first?' },
  { id: 3, name: 'Water Ice', question: 'Who confirms water ice first?' },
]

// Views from Moon Base Zero itself.
export const MOON_BASE_ZERO_VIEWS = [
  '/assets/updates/my-moonbase/hero.jpg',
  '/moonbase-tour/habitat.webp',
  '/moonbase-tour/power.webp',
  '/moonbase-tour/comms.webp',
]

// Q3 2026 contribution review: the most recent published round.
export const LAST_CONTRIBUTION_ROUND = {
  label: 'Q3 2026',
  contributors: 20,
  usdc: 2340,
}

export type Perk = {
  title: string
  detail: string
  href: string
  linkLabel: string
}

export const PERKS: Perk[] = [
  {
    title: 'Space jobs',
    detail: 'See how to apply for roles across the network.',
    href: '/jobs',
    linkLabel: 'Browse jobs',
  },
  {
    title: '10% Marketplace discount',
    detail: 'Citizens pay the list price. Everyone else pays 10% more.',
    href: '/marketplace',
    linkLabel: 'Visit the Marketplace',
  },
  {
    title: 'A say in what gets funded',
    detail: 'Join the debate on every proposal. Lock MOONEY to vote.',
    href: '/governance',
    linkLabel: 'How voting works',
  },
  {
    title: 'Town Hall, every Thursday',
    detail: 'Talk with astronauts and space leaders, live.',
    href: '/townhall',
    linkLabel: 'Watch Town Hall',
  },
  {
    title: 'A network that gets it',
    detail: 'Founders, engineers, researchers and astronauts.',
    href: '/network',
    linkLabel: 'Meet the network',
  },
]

export const PROOF_QUOTE = {
  text: 'I dreamed of becoming an astronaut for many decades and finally found my path to space through MoonDAO.',
  name: 'Dr. Eiman Jahangir',
  role: 'cardiologist',
}

export const FUNDING_QUOTE = {
  text: 'MoonDAO is a great way to secure funding for the early stages of a project.',
  name: 'Anastasia',
  role: 'MoonDAO Executive Lead',
}

export const HOME_FAQ = [
  {
    question: 'What is MoonDAO, in plain words?',
    answer:
      'A global community that pools money and skills to build a permanent base on the Moon. Members fund projects, vote on decisions and work together, in public.',
  },
  {
    question: 'Will I go to space?',
    answer:
      'Citizenship does not include a flight. It lets you enter selections when seats open, like the open seat beside Frank White.',
  },
  {
    question: 'Do I need crypto?',
    answer:
      'No. Sign in with email and a wallet is created for you. Pay by card where supported, or with ETH.',
  },
  {
    question: 'Will my project get funded?',
    answer:
      'Citizens can pitch every quarter. The Senate reviews each pitch, then members vote. Membership does not guarantee a grant.',
  },
  {
    question: 'Does it renew automatically?',
    answer: 'No. Citizenship lasts 12 months. You choose whether to renew.',
  },
  {
    question: 'Can I join from anywhere?',
    answer:
      'Citizens live in 38 countries. Citizenship is not yet available in the European Union or the United Kingdom.',
  },
]
