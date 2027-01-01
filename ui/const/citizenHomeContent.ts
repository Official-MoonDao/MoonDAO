// Copy and facts for the citizen-first homepage (pages/index.tsx). Every figure
// here has a public source on moondao.com: the 2026 Wrapped update, the Frank
// White seat update, the contribution reviews and the /citizenship FAQ.
import type { DePrizeLadderKey } from '@/lib/deprize/capabilityLadder'
import type { HomeTotals } from '@/lib/home/homeTotals'
import type { StepName } from '@/components/home/citizen/StepIcon'

export const MOON_IMAGES = {
  gibbous: { sm: '/assets/home-moon/moon-gibbous-sm.webp' },
  full: { src: '/assets/home-moon/moon-full.webp', sm: '/assets/home-moon/moon-full-sm.webp' },
}

const heroScene = (name: string) => ({
  tall: `/assets/home-hero/${name}-tall-1080.webp`,
  landSrcSet: `/assets/home-hero/${name}-land-1440.webp 1440w, /assets/home-hero/${name}-land-2304.webp 2304w`,
})

export const HERO_SCENE = heroScene('firstlight')

export type MoonBaseStep = {
  /** The race that settles this step. The last step has none: it is the base itself. */
  race?: DePrizeLadderKey
  /** One word for the tab, so five of them fit a phone. StepIcon has a drawing for each. */
  tab: StepName
  /** Under the tab on wide screens. */
  name: string
  /** The big number beside the question. Left out, it is how many teams are racing. */
  figure?: { before?: string; value: string; unit?: string }
  title: string
  detail: string
  /** Machines named in the picture. Positions are baked with it (homeMoonBaseMarks.json). */
  labels: { projectId: string; label: string }[]
}

// The capability ladder (docs/DEPRIZE_CAPABILITY_LADDER.md), one step at a time, ending
// on the base. Night Shift's 120 hours is NASA's own planning figure for darkness at the
// south pole (docs/DEPRIZE_LUNAR_NIGHT.md, a draft). The last step is phase 3 of NASA's March 2026
// Moon Base plan (nasa.gov, "building-the-moon-base").
export const MOON_BASE_STEPS: MoonBaseStep[] = [
  {
    race: 'touchdown',
    tab: 'Land',
    name: 'Touchdown',
    title: 'Who lands next?',
    detail: 'Come down upright, then send back a full day of data.',
    labels: [
      { projectId: 'blue-origin-blue-moon-mk1', label: 'Blue Moon MK1' },
      { projectId: 'astrobotic-griffin', label: 'Griffin' },
      { projectId: 'im-nova-c', label: 'Nova-C' },
    ],
  },
  {
    race: 'first-tracks',
    tab: 'Drive',
    name: 'First Tracks',
    title: 'Whose rover drives first?',
    detail: 'A commercial rover must leave its lander and drive 10 meters on its own.',
    labels: [
      { projectId: 'lunar-outpost-mapp', label: 'MAPP' },
      { projectId: 'astrolab-flip', label: 'FLIP' },
      { projectId: 'voyager-cuberover', label: 'CubeRover' },
    ],
  },
  {
    race: 'ice',
    tab: 'Water',
    name: 'Water Ice',
    title: 'Who finds water ice first?',
    detail: 'Ice can become drinking water, air and rocket fuel. Someone has to prove it is there.',
    labels: [
      { projectId: 'im-4-volatiles', label: 'IM-4 drill' },
      { projectId: 'blue-origin-viper', label: 'VIPER' },
    ],
  },
  {
    race: 'night-shift',
    tab: 'Night',
    name: 'Night Shift',
    figure: { before: 'At least', value: '120', unit: 'hours of darkness' },
    title: 'Who works through the night first?',
    detail:
      'A lunar night can last two weeks, and no company’s machine has worked through one yet. This prize is still being planned.',
    labels: [
      { projectId: 'astrobotic-nite', label: 'NITE' },
      { projectId: 'zeno-survive-the-night', label: 'Zeno’s heater' },
    ],
  },
  {
    tab: 'Stay',
    name: 'The base',
    figure: { before: 'From', value: '2032' },
    title: 'Then people stay.',
    detail: "Crews take turns living in habitats, in the last phase of NASA's Moon base plan.",
    labels: [],
  },
]

// Image sources, not shown on the page: Moon: NASA Scientific Visualization Studio, from LRO data. Moon base scene: Moon Base Zero (scripts/home-moonbase-stills.mjs). Earth: NASA, Apollo 17 (AS17-148-22727). Night launch: NASA/Frank Michaux.

export const COUNTRY_COUNT = 38

// New Shepard apogees: NS-22 107 km, NS-26 105 km above sea level. Real photos of each
// event, never renders.
export const CREW_FLIGHTS = {
  altitudeKm: 107,
  title: 'We sent two people to space.',
  detail:
    'The community voted for Coby Cotton, who flew in 2022. Dr. Eiman Jahangir won a public sweepstakes and flew in 2024.',
  photos: [
    {
      src: '/assets/astronaut-coby.png',
      alt: 'Coby Cotton in his Blue Origin flight suit',
      focus: '50% 30%',
    },
    {
      src: '/assets/home-proof/eiman-landing.webp',
      alt: 'Dr. Eiman Jahangir leaps in the air in front of his Blue Origin capsule',
      focus: '50% 62%',
    },
  ],
}

export const FLYER_QUOTE = {
  text: 'I dreamed of becoming an astronaut for many decades and finally found my path to space through MoonDAO.',
  name: 'Dr. Eiman Jahangir',
  role: 'Flew to space in 2024',
}

// Lander shadow: Firefly Aerospace, via NASA. The constitution rode in LifeShip's pyramid.
export const EARLIER_STEPS = [
  {
    title: 'Our constitution is on the Moon.',
    detail: "It landed in March 2025 aboard Firefly's Blue Ghost.",
    source: '/constitution',
    image: '/assets/home-proof/blue-ghost-shadow.webp',
    alt: "The shadow of Firefly's Blue Ghost lander on the gray surface of the Moon, with Earth a small bright disc in the black sky",
    focus: '48% 50%',
  },
  {
    title: 'We chartered a whole Zero-G flight.',
    detail: 'The community floated with moonwalker Charlie Duke in 2024.',
    source: 'https://www.youtube.com/watch?v=l8fFZtgBrIY',
    image: '/zero-g-image.jpg',
    alt: 'Flyers in blue flight suits give a thumbs up with a MoonDAO banner in front of the Zero-G plane',
    focus: '50% 58%',
  },
]

// Every logo here and in TEAM_LOGOS is a white copy, trimmed and centered on the same
// 480x200 canvas at a similar visual size, so rows of them line up.
export const PRESS: { name: string; logo: string; href: string }[] = [
  {
    name: 'Space.com',
    logo: '/assets/home-print/logos/press-space.webp',
    href: 'https://www.space.com/blue-origin-eiman-jahangir-suborbital-flight-moondao',
  },
  {
    name: 'Forbes',
    logo: '/assets/home-print/logos/press-forbes.webp',
    href: 'https://www.forbes.com/sites/zengernews/2022/11/09/the-crypto-community-thats-going-to-the-moonliterally/',
  },
  {
    name: 'CNET',
    logo: '/assets/home-print/logos/press-cnet.webp',
    href: 'https://www.cnet.com/science/space/moondao-will-pick-2-of-the-next-blue-origin-astronauts-with-the-help-of-nfts/',
  },
  {
    name: 'VICE',
    logo: '/assets/home-print/logos/press-vice.webp',
    href: 'https://www.vice.com/en/article/investors-in-moondao-think-theyll-go-to-space-on-a-billionaires-rocket/',
  },
  {
    name: 'Houston Chronicle',
    logo: '/assets/home-print/logos/press-houston-chronicle.webp',
    href: 'https://www.houstonchronicle.com/news/houston-texas/space/article/cryptocurrency-blockchain-space-overlap-17753964.php',
  },
]

export type GroundFigure = { value: number; prefix?: string; suffix?: string; label: string }

export const groundRecord = (totals: HomeTotals): GroundFigure[] => [
  { value: 8, prefix: '$', suffix: 'M', label: 'raised in a month to buy our first seats' },
  // The project table misses some funded in 2022 and 2023, so this is a floor.
  { value: Math.floor(totals.projects / 10) * 10, suffix: '+', label: 'projects funded' },
  // Dude Perfect's video of the flight, listed at 44.0M views in December 2026:
  // https://www.youtube.com/watch?v=YXXlSG-du7c
  { value: 40, suffix: 'M+', label: "views of Coby's flight on Dude Perfect's channel" },
  { value: totals.citizens, label: `Citizens in ${COUNTRY_COUNT} countries` },
]

// Q3 2026 contribution review: the most recent published round.
export const LAST_CONTRIBUTION_ROUND = {
  label: 'Q3 2026',
  contributors: 20,
  usdc: 2340,
}

export type CitizenVoice = {
  name: string
  image: string
  role: string
  quote: string
}

// Excerpts of the testimonials in joinPageContent.ts, word for word. Portraits come from
// openlunar.org, ieee-aess.org, lifeboat.com and undavos.com.
export const CITIZEN_VOICES: Record<'rachel' | 'giovanna' | 'titan' | 'lakshmi', CitizenVoice> = {
  rachel: {
    name: 'Rachel Williams',
    image: '/assets/home-voices/rachel-williams.webp',
    role: 'Former Executive Director, Open Lunar',
    quote:
      "We've used MoonDAO's job board for every Open Lunar role we've posted, and the quality of applicants has been consistently outstanding.",
  },
  giovanna: {
    name: 'Giovanna Ramirez',
    image: '/assets/home-voices/giovanna-ramirez.webp',
    role: 'Engineer and pilot, Colombia',
    quote:
      'Here, I realized my dreams are not strange... they are shared. I love being part of MoonDAO!',
  },
  titan: {
    name: "Andrew 'Titan' Parris",
    image: '/assets/home-voices/andrew-parris.webp',
    role: 'President, The Inspired 24',
    quote:
      'Within weeks of listing our Spaceflight Training classes, we secured our first direct sale.',
  },
  lakshmi: {
    name: 'Lakshmi Karan',
    image: '/assets/home-voices/lakshmi-karan.webp',
    role: 'LunARC, funded for a Moon governance workshop in Bolivia',
    quote: 'MoonDAO funded our riskiest idea and gave LunARC the momentum to keep going.',
  },
}

// Rocket photo: Soyuz MS-28, November 2025. Lab photo: University of Kansas Medical
// Center, via NASA (jsc2023e064878), the Rodent Research-20 team itself.
export const BUILT_STORIES = [
  {
    title: 'Children with cancer put their art on a rocket.',
    detail:
      "Citizens visited patients in four Brazilian cities. Some of the children's art flew on a crewed Soyuz.",
    image: '/assets/home-proof/art-rocket.webp',
    alt: "A Soyuz rocket wrapped in children's paintings, lying in its assembly hall",
    focus: '40% 50%',
  },
  {
    title: 'Space mice research got a lifeline.',
    detail:
      'NASA funding ended. Members voted to care for a colony descended from mice that flew on the Space Station.',
    image: '/assets/home-proof/space-mice-lab.webp',
    alt: 'Three researchers from the Rodent Research-20 team prepare samples in their lab',
    focus: '60% 45%',
  },
]

export const TEAM_BENEFITS = [
  {
    title: 'Raise on the Launchpad',
    detail: 'Crowdfund a mission from backers worldwide.',
    href: '/launch',
  },
  {
    title: 'Hire on the jobs board',
    detail: 'Space Camp and Open Lunar post here.',
    href: '/jobs',
  },
  {
    title: 'Sell on the Marketplace',
    detail: 'List your products and services.',
    href: '/marketplace',
  },
]

// Each one has a current Team in the network (checked 2026-12-27).
export const TEAM_LOGOS = [
  { name: 'Intuitive Machines', logo: '/assets/home-print/logos/intuitive-machines.webp' },
  { name: 'The Mars Society', logo: '/assets/home-print/logos/mars-society.webp' },
  { name: 'Space for Humanity', logo: '/assets/home-print/logos/space-for-humanity.webp' },
  { name: 'Open Lunar Foundation', logo: '/assets/home-print/logos/open-lunar.webp' },
  { name: 'LifeShip', logo: '/assets/home-print/logos/lifeship.webp' },
  { name: 'EarthLight Foundation', logo: '/assets/home-print/logos/earthlight.webp' },
]

/** `source` is the recording of each visit. */
export const TOWN_HALL_GUESTS = [
  {
    name: 'Charlie Duke',
    role: 'Apollo 16 moonwalker',
    image: '/assets/Speaker-Charlie-Duke.png',
    source: 'https://www.youtube.com/watch?v=79dThcv3PdU',
  },
  {
    name: 'Nicole Stott',
    role: 'NASA astronaut',
    image: '/assets/Speaker-Nicole-Stott.png',
    source: 'https://www.youtube.com/watch?v=WwtP38hDSOc',
  },
  {
    name: 'Doug Hurley',
    role: 'NASA and SpaceX astronaut',
    image: '/assets/Speaker-Doug-Hurley.png',
    source: 'https://www.youtube.com/watch?v=JLXwyZIOy5k',
  },
  {
    name: 'Robert Zubrin',
    role: 'Mars Society founder',
    image: '/assets/Speaker-Robert-Zubrin.png',
    source: 'https://www.youtube.com/watch?v=_706XEfrWIo',
  },
  {
    name: 'Steve Altemus',
    role: 'CEO, Intuitive Machines',
    image: '/assets/Speaker-Steve-Altemus.png',
    source: 'https://www.youtube.com/watch?v=xVQE0HPbbHw',
  },
  {
    name: 'Dr. Phil Metzger',
    role: 'Planetary physicist',
    image: '/assets/Speaker-Phil-Metzger.png',
    source: 'https://www.youtube.com/watch?v=jTt6wOJPTeQ',
  },
]

/** `id` lets a link open the answer. */
export type FaqItem = { id?: string; question: string; answer: string }

export const HOME_FAQ: FaqItem[] = [
  {
    question: 'What is MoonDAO?',
    answer:
      'A global community that helps humanity settle the Moon. Members fund space projects, run prizes and vote on decisions, all in public.',
  },
  {
    question: 'Is MoonDAO building its own Moon base?',
    answer:
      'No. Space agencies and companies are building the landers, rovers and habitats. We help with project grants, prizes for lunar milestones and crowdfunding any space team can apply for.',
  },
  {
    question: 'Will I go to space?',
    answer:
      'Citizenship does not include a flight. It lets you enter selections when seats open, like the one to near space beside Frank White.',
  },
  {
    question: 'Do I need crypto?',
    answer:
      'No. Sign in with email and a wallet is created for you. Pay by card where supported, or with ETH.',
  },
  {
    question: 'Will my project get funded?',
    answer:
      'It is not guaranteed. Citizens can pitch every quarter. The Senate reviews each pitch, then members vote.',
  },
  {
    question: 'Does it renew automatically?',
    answer: 'No. Citizenship lasts 12 months, and renewing is up to you.',
  },
  {
    question: 'Can I join from anywhere?',
    answer: `Citizens live in ${COUNTRY_COUNT} countries, but you cannot join from the European Union or the United Kingdom yet.`,
  },
]
