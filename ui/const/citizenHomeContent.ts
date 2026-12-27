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

// From NASA's March 2026 Moon Base plan (nasa.gov, "building-the-moon-base"). The drones
// are MoonFall: three craft that hop on small rocket engines, as there is no air to fly in.
export const MOON_BASE_PHASES: MoonBasePhase[] = [
  {
    name: 'Land and learn',
    dates: 'To 2029',
    figure: '25',
    unit: 'missions',
    detail:
      'Up to 21 landings. Rovers, rocket-powered drones and relay satellites test what works at the South Pole.',
    callouts: [
      { label: 'Relay satellites', x: 42.5, y: 26, flip: true, phoneOnly: true },
      { label: 'Rocket drone', x: 35, y: 37.5, flip: true },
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
  /** A second figure for the stop, with its own source to open. */
  reach?: { value: number; suffix: string; label: string; href: string; linkLabel: string }
  /** Still to come. Drawn in outline so it never reads as done. */
  upNext?: boolean
}

// Highest first. 384,400 km is the Moon's average distance. New Shepard apogees:
// NS-22 107 km, NS-26 105 km above sea level. The Zero-G plane tops out at 32,000 feet
// (gozerog.com). Real photos of each event, never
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
    detail:
      'The community voted for Coby Cotton, who flew in 2022. Dr. Eiman Jahangir won a public sweepstakes and flew in 2024.',
    href: '/updates/we-did-it-moondao',
    linkLabel: 'Read the flight story',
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
    // The flight video on Dude Perfect's channel, listed at 44.0M views in December 2026.
    reach: {
      value: 40,
      suffix: 'M+',
      label: "views of Coby's flight on Dude Perfect's YouTube channel",
      href: 'https://www.youtube.com/watch?v=YXXlSG-du7c',
      linkLabel: 'Watch the flight',
    },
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
  {
    altitudeKm: 10,
    title: 'We chartered a whole Zero-G flight.',
    detail:
      'In February 2024 the community floated over Florida with astronauts Charlie Duke, Doug Hurley and Nicole Stott.',
    href: 'https://www.youtube.com/watch?v=l8fFZtgBrIY',
    linkLabel: 'Watch the Zero-G flight',
    photos: [
      {
        src: '/zero-g-image.jpg',
        alt: 'Flyers in blue flight suits give a thumbs up with a MoonDAO banner in front of the Zero-G plane',
        focus: '50% 58%',
      },
    ],
  },
]

/** `tall` marks files whose artwork sits small inside its frame. */
export const PRESS: { name: string; logo: string; href: string; tall?: boolean }[] = [
  {
    name: 'Space.com',
    logo: '/assets/logo-spacedotcom.svg',
    href: 'https://www.space.com/blue-origin-eiman-jahangir-suborbital-flight-moondao',
  },
  {
    name: 'Forbes',
    logo: '/assets/logo-forbes.svg',
    href: 'https://www.forbes.com/sites/zengernews/2022/11/09/the-crypto-community-thats-going-to-the-moonliterally/?sh=119bc18670f0',
  },
  {
    name: 'CNET',
    logo: '/assets/logo-cnet.svg',
    href: 'https://www.cnet.com/science/space/moondao-will-pick-2-of-the-next-blue-origin-astronauts-with-the-help-of-nfts/',
  },
  {
    name: 'VICE',
    logo: '/assets/logo-vice.svg',
    tall: true,
    href: 'https://www.vice.com/en/article/4aw4wj/investors-in-moondao-think-theyll-go-to-space-on-a-billionaires-rocket',
  },
  {
    name: 'Houston Chronicle',
    logo: '/assets/logo-houston-chronicle.svg',
    tall: true,
    href: 'https://www.houstonchronicle.com/news/houston-texas/space/article/cryptocurrency-blockchain-space-overlap-17753964.php',
  },
]

/** Where anyone can check the claims in the "Why a DAO?" block. */
export const OPEN_RECORDS = [
  {
    title: 'Follow the money',
    detail: 'The treasury and its transactions are public.',
    href: '/treasury',
  },
  {
    title: 'Read the proposals',
    detail: 'See what was pitched and how members voted.',
    href: '/projects',
  },
  {
    title: 'Look under the hood',
    detail: 'Our code is open source.',
    href: 'https://github.com/Official-MoonDao/MoonDAO',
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
export const HOME_RACE = {
  id: 1,
  name: 'Touchdown',
  question: 'Who makes the next landing on the Moon?',
}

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
  bio?: string
  quote: string
}

// Excerpts of the testimonials in joinPageContent.ts, word for word. Portraits and bios
// come from openlunar.org, ieee-aess.org, lifeboat.com and undavos.com.
export const CITIZEN_VOICES: Record<'rachel' | 'giovanna' | 'titan' | 'lakshmi', CitizenVoice> = {
  rachel: {
    name: 'Rachel Williams',
    image: '/assets/home-voices/rachel-williams.webp',
    role: 'Executive Director, Open Lunar',
    bio: 'Helped launch and run a space startup in Alaska. Now leads a nonprofit working for a peaceful Moon.',
    quote:
      "We've used MoonDAO's job board for every Open Lunar role we've posted, and the quality of applicants has been consistently outstanding.",
  },
  giovanna: {
    name: 'Giovanna Ramirez',
    image: '/assets/home-voices/giovanna-ramirez.webp',
    role: 'Engineer and pilot, Colombia',
    bio: 'Trained on simulated Mars missions in Poland and Mexico. Brings space to students across Latin America.',
    quote:
      'Here, I realized my dreams are not strange... they are shared. I love being part of MoonDAO!',
  },
  titan: {
    name: "Andrew 'Titan' Parris",
    image: '/assets/home-voices/andrew-parris.webp',
    role: 'President, The Inspired 24',
    bio: 'Worked for NASA for 13 years and holds three Technical Emmys. Now trains people for spaceflight in Houston.',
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

export const ALSO_FUNDED =
  'Also funded: space balloon training in the Maldives, all-women student rocket teams in Colombia and analog mission scholarships in Brazil.'

export const TEAM_BENEFITS = [
  {
    title: 'Raise on the Launchpad',
    detail: 'Crowdfund a mission from backers around the world.',
    href: '/launch',
  },
  {
    title: 'Hire on the jobs board',
    detail: 'Reach people who already work on space.',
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
  { name: 'Intuitive Machines', logo: '/assets/logo-intuitive-machines.svg' },
  { name: 'The Mars Society', logo: '/assets/logo-marssociety.png' },
  { name: 'Space for Humanity', logo: '/assets/logo-spaceforhumanity.png' },
  { name: 'Open Lunar Foundation', logo: '/assets/logo-openlunar.svg' },
  { name: 'LifeShip', logo: '/assets/logo-lifeship.svg' },
  { name: 'EarthLight Foundation', logo: '/assets/home-proof/logo-earthlight.webp' },
]

export const TOWN_HALL_GUESTS = [
  {
    name: 'Charlie Duke',
    role: 'Apollo 16 moonwalker',
    image: '/assets/Speaker-Charlie-Duke.png',
    href: 'https://www.youtube.com/watch?v=79dThcv3PdU',
  },
  {
    name: 'Nicole Stott',
    role: 'NASA astronaut',
    image: '/assets/Speaker-Nicole-Stott.png',
    href: 'https://www.youtube.com/watch?v=WwtP38hDSOc',
  },
  {
    name: 'Doug Hurley',
    role: 'NASA and SpaceX astronaut',
    image: '/assets/Speaker-Doug-Hurley.png',
    href: 'https://www.youtube.com/watch?v=JLXwyZIOy5k',
  },
  {
    name: 'Robert Zubrin',
    role: 'Mars Society founder',
    image: '/assets/Speaker-Robert-Zubrin.png',
    href: 'https://www.youtube.com/watch?v=_706XEfrWIo',
  },
  {
    name: 'Steve Altemus',
    role: 'CEO, Intuitive Machines',
    image: '/assets/Speaker-Steve-Altemus.png',
    href: 'https://www.youtube.com/watch?v=xVQE0HPbbHw',
  },
  {
    name: 'Dr. Phil Metzger',
    role: 'Planetary physicist',
    image: '/assets/Speaker-Phil-Metzger.png',
    href: 'https://www.youtube.com/watch?v=jTt6wOJPTeQ',
  },
]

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
