// Copy and facts for the citizen-first homepage (pages/index.tsx). Every figure
// here has a public source on moondao.com: the 2026 Wrapped update, the Frank
// White seat update, the contribution reviews and the /citizenship FAQ.

export const MOON_IMAGES = {
  gibbous: { sm: '/assets/home-moon/moon-gibbous-sm.webp' },
  full: { src: '/assets/home-moon/moon-full.webp', sm: '/assets/home-moon/moon-full-sm.webp' },
}

const heroScene = (name: string) => ({
  tall: `/assets/home-hero/${name}-tall-1080.webp`,
  landSrcSet: `/assets/home-hero/${name}-land-1440.webp 1440w, /assets/home-hero/${name}-land-2304.webp 2304w`,
})

/** The same shot twice, aligned so the base can fade in on the empty plain. */
export const HERO_SCENES = {
  arrival: heroScene('arrival'),
  base: heroScene('base'),
}

export const MOON_CREDIT = 'Moon: NASA Scientific Visualization Studio, from LRO data'

export const CITIZEN_COUNT_LABEL = '260+ Citizens in 38 countries'

export type BaseBeat = {
  year: string
  /** Name of the base module this beat adds. */
  piece: string
  title: string
  image: string
  imageAlt: string
  link?: { label: string; href: string }
}

// The base renders come from the Moon Base Zero tour, in build order.
export const BASE_BEATS: BaseBeat[] = [
  {
    year: '2021',
    piece: 'Site survey',
    title: 'MoonDAO launches with one goal: a permanent base on the Moon.',
    image: '/moonbase-tour/orbit.webp',
    imageAlt: 'Moon Base Zero: the empty landing site seen from orbit',
    link: { label: 'Our story', href: '/about' },
  },
  {
    year: '2022',
    piece: 'Landing pad',
    title: 'Backers raise $8M. Coby Cotton flies to space on Blue Origin, chosen by the community.',
    image: '/moonbase-tour/landing.webp',
    imageAlt: 'Moon Base Zero: a cleared landing pad on lunar regolith',
    link: { label: 'The flight', href: '/dude-perfect' },
  },
  {
    year: '2023',
    piece: 'First lander',
    title: 'Citizens start funding space projects. Over 100 have been funded since.',
    image: '/moonbase-tour/lander.webp',
    imageAlt: 'Moon Base Zero: a lander standing beside the landing pad',
    link: { label: 'Projects', href: '/projects' },
  },
  {
    year: '2024',
    piece: 'Rovers',
    title:
      'A Zero-G flight with three astronauts. Dr. Eiman Jahangir becomes the second person MoonDAO sends to space.',
    image: '/moonbase-tour/rover.webp',
    imageAlt: 'Moon Base Zero: rovers on the roads between base modules',
    link: { label: 'Read the story', href: 'https://news.moondao.com/posts/we-did-it-moondao' },
  },
  {
    year: '2025',
    piece: 'Power',
    title: 'Our constitution lands on the Moon. The Launchpad opens for community-funded missions.',
    image: '/moonbase-tour/power.webp',
    imageAlt: 'Moon Base Zero: solar arrays and a power station',
    link: { label: 'The constitution', href: '/constitution' },
  },
  {
    year: '2026',
    piece: 'Habitats',
    title: 'Moon Base Zero opens to everyone. MoonDAO secures a capsule to fly Frank White.',
    image: '/moonbase-tour/habitat.webp',
    imageAlt: 'Moon Base Zero: habitat domes with greenhouses',
    link: { label: 'Explore the base', href: '/moonbase' },
  },
  {
    year: 'Next',
    piece: 'The whole base',
    title:
      'The plan: build and test the parts on Earth, then send the first crew to start building.',
    image: '/moonbase-tour/base.webp',
    imageAlt: 'Moon Base Zero: the complete base with landing pad, power, habitats and roads',
    link: { label: 'See the roadmap', href: '/roadmap' },
  },
]

// Q3 2026 contribution review: the most recent published round.
export const LAST_CONTRIBUTION_ROUND = {
  label: 'Q3 2026',
  contributors: 20,
  usdc: 2340,
  mooney: 695_000,
  href: '/contributions',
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
  text: 'MoonDAO is a great way to secure funding for the early stages of a project.',
  name: 'Anastasia',
  role: 'MoonDAO Citizen',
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
