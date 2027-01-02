export const annualPaymentTerms =
  'Pay once in ETH for 12 months. Renew manually. Card funding is available where supported. Network and payment fees may apply.'

/** How much of a year's price buys MOONEY, in words that stay true when the split is set in ETH. */
export function mooneySharePhrase(share: number): string {
  if (Math.abs(share - 0.25) < 0.0005) return 'One quarter'
  if (Math.abs(share - 0.25) < 0.015) return 'About a quarter'
  return `About ${Math.round(share * 100)}%`
}

/** `mooneyShare` is the part of the price that buys MOONEY, from 0 to 1, or null when none does. */
export function citizenVotingTerms(mooneyShare: number | null) {
  return [
    mooneyShare ? `${mooneySharePhrase(mooneyShare)} of paid Citizen dues buys MOONEY.` : '',
    'Voting power requires locked MOONEY, not just membership.',
    mooneyShare ? 'If your MOONEY is unlocked, you can lock it from your dashboard.' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export type Testimonial = {
  name: string
  quote: string
  affiliation: string
}

// Testimonial with its matched citizen photo attached (see getStaticProps in
// pages/join.tsx) — image is null (not undefined) when no citizen match was
// found, since getStaticProps props must be JSON-serializable.
export type TestimonialWithPhoto = Testimonial & { image?: string | null }

// Explicit testimonial-name -> citizen-id overrides, for cases where the
// on-chain display name doesn't resemble the name used in the testimonial
// (e.g. Giovanna's citizen profile is named "Astro.gio"). Checked before the
// fuzzy name match in getStaticProps.
export const TESTIMONIAL_CITIZEN_IDS: Record<string, number> = {
  Giovanna: 24,
}

// Matched at build time (see getStaticProps in pages/join.tsx) against
// on-chain citizen records by name, to pull each person's real citizen
// profile photo. If a name doesn't match, the card falls back to an
// initials avatar — check the build log for a warning when that happens.
export const testimonials: Testimonial[] = [
  {
    name: 'Rachel Williams',
    affiliation: 'Open Lunar',
    quote:
      "We've used MoonDAO's job board for every Open Lunar role we've posted, and the quality of applicants has been consistently outstanding. The submissions are high-signal and thoughtful, coming from people who are genuinely mission-aligned and already engaged in the space ecosystem — not just mass applicants clicking through generic postings. In a hiring landscape increasingly flooded with low-quality, AI-generated applications, MoonDAO has been a refreshing exception.",
  },
  {
    name: "Andrew 'Titan' Parris",
    affiliation: 'MoonDAO Citizen',
    quote:
      "We needed to reach a dedicated, space-positive audience to support our growth. MoonDAO's Space Acceleration Network provided exactly that. By setting up our Team page, we were able to directly engage with a community aligned with our mission to make space more accessible to all. Within weeks of listing our Spaceflight Training classes, we secured our first direct sale.",
  },
  {
    name: 'Eiman',
    affiliation: 'Citizen Astronaut, Blue Origin',
    quote:
      "None of the things I've achieved over the past few years would have come true without being selected as MoonDAO's second Citizen astronaut and embarking on my flight with Blue Origin. I dreamed of becoming an astronaut for many decades and finally found my path to space through MoonDAO. I'm so grateful to be part of this community and to be able to continue playing an active role in shaping our future in space.",
  },
  {
    name: 'Anastasia',
    affiliation: 'MoonDAO Executive Lead',
    quote:
      'MoonDAO is a great way to secure funding for the early stages of a project. This support becomes a powerful catalyst, helping your project gain momentum while bypassing much of the traditional bureaucracy associated with conventional funding. The process is fast, efficient, and accessible. Beyond the financial support, the genuine encouragement from the community and the opportunity to build new connections were incredibly meaningful.',
  },
  {
    name: 'Giovanna',
    affiliation: 'MoonDAO Citizen',
    quote:
      "Thanks to MoonDAO, I've had opportunities that once felt out of reach. I took part in a Zero-G flight alongside astronauts, witnessed my first SpaceX launch at Starbase, and experienced a Blue Origin launch. Beyond these incredible moments, MoonDAO creates something even more valuable: community. Here, I realized my dreams are not strange... they are shared. I love being part of MoonDAO!",
  },
  {
    name: 'Lakshmi',
    affiliation: 'LunARC',
    quote:
      "MoonDAO funded our riskiest idea and gave LunARC the momentum to keep going. Funding for radical space imagination is hard to find, especially in the philanthropic sector when your work sits outside traditional categories. MoonDAO's support for our Bolivia workshop gave LunARC the second wind we needed — not just to prove the idea could work, but to build real momentum. That momentum carried us straight into our next lab in Cairo, with more on the horizon.",
  },
]

export type WhyJoinPillar = {
  icon: string
  iconAlt: string
  header: string
  paragraph: string
}

export const whyJoinPillars: WhyJoinPillar[] = [
  {
    icon: '/assets/icon-ethereum.svg',
    iconAlt: 'Funding',
    header: 'Pitch Your Project',
    paragraph:
      'Share your idea and request funding through a proposal. Projects need approval. Membership does not guarantee a grant.',
  },
  {
    icon: '/assets/icon-org.svg',
    iconAlt: 'Jobs',
    header: 'Explore the Jobs Board',
    paragraph:
      'Anyone can browse open roles. Citizens can see application details when a team is hiring. Each team decides whom to hire.',
  },
  {
    icon: '/assets/icon-contributions.svg',
    iconAlt: 'Rewards',
    header: 'Submit Your Work for Review',
    paragraph:
      'Share your contributions for community review in the quarterly rewards process. Rewards depend on that review.',
  },
  {
    icon: '/assets/icon-astronaut.svg',
    iconAlt: 'Astronaut',
    header: 'Flights & Experiences',
    paragraph:
      'From Zero-G flights to Blue Origin launches, MoonDAO has sent everyday citizens to space and keeps opening doors to experiences that once felt impossible.',
  },
  {
    icon: '/assets/icon-governance.svg',
    iconAlt: 'Governance',
    header: 'Community Governance',
    paragraph:
      'Follow proposals and join the discussion. Locking MOONEY gives you vMOONEY voting power. Buying MOONEY alone does not.',
  },
  {
    icon: '/assets/icon-dao.svg',
    iconAlt: 'Community',
    header: 'A Global Community',
    paragraph:
      'Meet friends and collaborators across the space industry, from founders to astronauts — a place where working on space is celebrated, not strange.',
  },
]

// "Why become a citizen" film (95 s, voiceover) embedded under the /join hero.
// The section stays hidden while JOIN_FILM_VIMEO_ID is empty. Set it to the
// Vimeo video ID once the film is uploaded, and set JOIN_FILM_UPLOAD_DATE
// (YYYY-MM-DD) for the VideoObject structured data.
export const JOIN_FILM_VIMEO_ID: string = '1234510451'
export const JOIN_FILM_UPLOAD_DATE: string = '2026-10-09'

export const joinFilm = {
  name: 'Why become a MoonDAO Citizen',
  description:
    'Meet the Space Acceleration Network. Learn how Citizens connect with space builders, pitch projects for funding and apply for open roles. Become a Citizen: https://moondao.com/join',
  duration: 'PT1M35S',
  durationLabel: '1:35',
  poster: '/assets/join-film-poster.jpg',
  loopPoster: '/assets/join-loop-poster.jpg',
  loopWebm: '/assets/join-loop.webm',
  loopMp4: '/assets/join-loop.mp4',
}
