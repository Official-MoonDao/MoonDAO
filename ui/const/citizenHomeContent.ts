// Copy and facts for the citizen-first homepage (pages/index.tsx). Every figure
// here has a public source on moondao.com: the 2026 Wrapped update, the Frank
// White seat update, the contribution reviews and the /citizenship FAQ.

export const MOON_IMAGES = {
  gibbous: { sm: '/assets/home-moon/moon-gibbous-sm.webp' },
  full: { src: '/assets/home-moon/moon-full.webp', sm: '/assets/home-moon/moon-full-sm.webp' },
}

/**
 * The opening film: one flight down to the base, rendered on NASA elevation data
 * of the Shackleton ridge from the hardware in Moon Base Zero. `start` matches
 * the film's first frame and `end` its last, at higher resolution.
 */
export const HERO_FILM = {
  wide: {
    webm: '/assets/home-hero/descent-wide.webm',
    mp4: '/assets/home-hero/descent-wide.mp4',
    start: '/assets/home-hero/descent-wide-start.webp',
    end: '/assets/home-hero/descent-wide-end.webp',
  },
  tall: {
    webm: '/assets/home-hero/descent-tall.webm',
    mp4: '/assets/home-hero/descent-tall.mp4',
    start: '/assets/home-hero/descent-tall-start.webp',
    end: '/assets/home-hero/descent-tall-end.webp',
  },
}

export const CITIZEN_COUNT_LABEL = '260+ Citizens in 38 countries'

export type HomePhoto = {
  src: string
  alt: string
  title: string
  detail: string
  /** object-position that keeps the subject in every crop. */
  focus: string
  href?: string
}

// Real photos of each event, never renders.
export const PROOF_PHOTOS: HomePhoto[] = [
  {
    src: '/home/MoonDAO-New-Shepard.jpg',
    alt: "MoonDAO members with a MoonDAO banner in front of Blue Origin's New Shepard booster",
    title: '$8 million, raised in a month',
    detail:
      'It bought our first seats to space. This is the crew at the launch site in West Texas.',
    focus: '50% 60%',
  },
  {
    src: '/assets/home-proof/eiman-landing.webp',
    alt: 'Dr. Eiman Jahangir leaps in the air in front of his Blue Origin capsule',
    title: 'Dr. Eiman Jahangir',
    detail: 'Minutes after landing in 2024.',
    focus: '50% 62%',
  },
  {
    src: '/assets/astronaut-coby.png',
    alt: 'Coby Cotton in his Blue Origin flight suit',
    title: 'Coby Cotton',
    detail: 'Voted up by the community in 2022.',
    focus: '50% 30%',
  },
  {
    src: '/assets/home-proof/moon-pyramid.webp',
    alt: 'The golden LifeShip pyramid beside its engraved plates and the seeds sealed inside',
    title: 'Our constitution, on the Moon',
    detail: 'It landed in this LifeShip pyramid.',
    focus: '46% 50%',
  },
  {
    src: '/zero-g-image.jpg',
    alt: 'MoonDAO flyers in flight suits with a MoonDAO banner in front of a Zero-G aircraft',
    title: 'Citizens in Zero\u2011G',
    detail: 'Floating with three astronauts.',
    focus: '50% 62%',
  },
]

// Photos from each team's own final report, or the launch it paid for.
export const FUNDED_PROJECTS: HomePhoto[] = [
  {
    src: '/assets/home-proof/space-apps-brazil.webp',
    alt: "Around fifty builders in Florianópolis cheer at the end of NASA's Space Apps Challenge",
    title: "Moon Founder's Club, Brazil",
    detail: '15 teams, one weekend, 12 projects built for NASA Space Apps.',
    focus: '50% 40%',
    href: '/project/237',
  },
  {
    src: '/assets/home-proof/maldives-crew.webp',
    alt: 'Six members of the Maldives balloon workshop, one of them in a pressure suit',
    title: 'Space balloons, Maldives',
    detail: "Taught the country's space group to build its own.",
    focus: '50% 40%',
    href: '/project/209',
  },
  {
    src: '/assets/home-proof/art-rocket.webp',
    alt: "A Soyuz rocket wrapped in children's artwork, including pieces from the Art Rocket Project in Brazil",
    title: 'Art Rocket, Brazil',
    detail: "Children's paintings, flown on a Soyuz.",
    focus: '42% 50%',
    href: '/project/181',
  },
]

// Q3 2026 contribution review: the most recent published round.
export const LAST_CONTRIBUTION_ROUND = {
  label: 'Q3 2026',
  contributors: 20,
  usdc: 2340,
  mooney: 695_000,
  href: '/contributions',
  /** Work people submitted in this round, from the public review. */
  examples: [
    'Taught a spaceflight training course',
    'Reported space news on Mexican TV every week',
    "Interviewed NASA's Administrator",
    'Ran workouts for two analog Moon missions',
    'Presented analog mission research at a space congress',
  ],
}

export const PROJECTS_FUNDED_LABEL = '$750,000+ to 100+ projects'

export type Perk = {
  title: string
  detail: string
  href: string
  linkLabel: string
}

export const PERKS: Perk[] = [
  {
    title: 'Space jobs',
    detail: 'See how to apply for roles posted by teams across the network.',
    href: '/jobs',
    linkLabel: 'Browse jobs',
  },
  {
    title: 'Marketplace prices',
    detail: 'Pay list price. Everyone else pays 10% more.',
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
    detail: 'Talk with astronauts and space leaders. 49 livestreams in 2026.',
    href: '/townhall',
    linkLabel: 'Watch Town Hall',
  },
  {
    title: 'A network that gets it',
    detail: 'Founders, engineers, researchers and astronauts in 38 countries.',
    href: '/network',
    linkLabel: 'Meet the network',
  },
]

export const PROOF_QUOTE = {
  text: 'I dreamed of becoming an astronaut for many decades and finally found my path to space through MoonDAO.',
  name: 'Dr. Eiman Jahangir',
  role: 'flew to space on a seat MoonDAO paid for',
}

export const FUNDING_QUOTE = {
  text: 'MoonDAO is a great way to secure funding for the early stages of a project. The process is fast, efficient, and accessible.',
  name: 'Anastasia Stepanova',
  role: 'MoonDAO Citizen, space resources researcher',
  image: '/assets/home-anastasia.webp',
  imageAlt: "Anastasia Stepanova's Citizen portrait, in a white spacesuit with the Moon behind her",
  href: '/citizen/anastasia-stepanova-9',
}

export type HomeRace = {
  /** DePrize id on Arbitrum. */
  id: number
  question: string
  image: string
  imageAlt: string
}

export const HOME_RACES: HomeRace[] = [
  {
    id: 1,
    question: 'Who makes the next landing on the Moon?',
    image: '/assets/home-race/touchdown.webp',
    imageAlt: 'Robotic landers standing on the lunar surface in low sunlight',
  },
  {
    id: 2,
    question: 'Which rover drives 10 meters first?',
    image: '/assets/home-race/first-tracks.webp',
    imageAlt: 'Small rovers on the lunar surface in low sunlight',
  },
  {
    id: 3,
    question: 'Who confirms water ice first?',
    image: '/assets/home-race/water-ice.webp',
    imageAlt: 'A lander at the edge of a crater whose floor never sees the Sun',
  },
]

const raceStill = (name: string) => `/assets/home-race/${name}.webp`

/** Contenders with their own still, by Moon Base Zero project id. */
export const RACE_STILLS: Partial<Record<string, string>> = {
  'astrobotic-griffin': raceStill('griffin'),
  'im-nova-c': raceStill('nova-c'),
  'firefly-blue-ghost': raceStill('blue-ghost'),
  'blue-origin-blue-moon-mk1': raceStill('blue-moon'),
  'cnsa-change-7': raceStill('change-7'),
  'spacex-starship-hls': raceStill('starship'),
  'astrolab-flip': raceStill('flip'),
  'voyager-cuberover': raceStill('cuberover'),
  'lunar-outpost-mapp': raceStill('mapp'),
  'ispace-tenacious': raceStill('tenacious'),
  'cmu-iris': raceStill('iris'),
  // These two fly on landers already pictured above.
  'blue-origin-viper': raceStill('blue-moon'),
  'im-4-volatiles': raceStill('nova-c'),
}

export const HOME_FAQ = [
  {
    question: 'What is MoonDAO, in plain words?',
    answer:
      'A global community that pools money and skills to build a permanent base on the Moon. Members fund projects, vote on decisions and work on the mission together, in public.',
  },
  {
    question: 'Will I go to space?',
    answer:
      'Citizenship does not include a flight. It lets you enter selections when seats open, like the open seat beside Frank White. So far MoonDAO has paid for two first-time flyers.',
  },
  {
    question: 'How does the free month work?',
    answer:
      "Join through a Citizen's invite link and your first month is free. When it ends, nothing is charged. Stay by paying for a year, or let it lapse.",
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
    question: 'Why does the price move?',
    answer:
      'It is set in ETH, so the dollar amount follows the market. This page always shows the current one.',
  },
  {
    question: 'Can I join from anywhere?',
    answer:
      'Citizens live in 38 countries. Citizenship is not yet available in the European Union or the United Kingdom.',
  },
]
