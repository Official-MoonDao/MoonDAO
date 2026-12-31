// What each race on the base is called and asks, in plain words. The four races with a
// prize use the homepage's words, so the two pages cannot drift apart.
import { MOON_BASE_STEPS } from 'const/citizenHomeContent'
import { CAPABILITY_LADDER } from '@/lib/deprize/capabilityLadder'
import type { StepName } from '@/components/home/citizen/StepIcon'

export type RaceCopy = {
  /** The race's own name, as on its prize page. */
  name: string
  question: string
  /** What it takes to win, or why it matters, in a sentence or two. */
  detail: string
  /** One word and a drawing, for the row of races. Only the four with a prize have one. */
  tab?: StepName
}

const PRIZE_RACES: [string, RaceCopy][] = CAPABILITY_LADDER.flatMap((rung) => {
  const step = MOON_BASE_STEPS.find((s) => s.race === rung.key)
  if (!step || !rung.sharedGoalId) return []
  const { name, title: question, detail, tab } = step
  return [[rung.sharedGoalId, { name, question, detail, tab }] as [string, RaceCopy]]
})

// Every bar below is the race's own criteria in the atlas dataset.
const LATER_RACES: [string, RaceCopy][] = [
  [
    'shared-landing-pads',
    {
      name: 'Landing pads',
      question: 'Who can pave a landing pad first?',
      detail:
        'Engine exhaust sandblasts everything nearby. A hard pad would let landers return to the same spot. Teams prove it on Earth first, with simulated Moon soil.',
    },
  ],
  [
    'shared-crewed-lander',
    {
      name: 'Crewed landing',
      question: 'Whose lander carries people first?',
      detail:
        'SpaceX and Blue Origin are each building one for NASA. Both have to land without a crew first.',
    },
  ],
  [
    'shared-lunar-rover',
    {
      name: 'Crew rover',
      question: 'Whose crew rover drives first?',
      detail:
        'It has to carry astronauts, and drive itself when nobody is aboard. In May 2026 NASA chose two of these teams to build one.',
    },
  ],
  [
    'shared-isru-oxygen',
    {
      name: 'Oxygen',
      question: 'Who makes oxygen from Moon soil first?',
      detail:
        'Oxygen is most of the weight of rocket propellant. The bar is a kilogram a day, kept up for 100 hours.',
    },
  ],
  [
    'shared-fission-power',
    {
      name: 'Reactor',
      question: 'Who runs a reactor on the Moon first?',
      detail:
        'Solar panels are no use in the dark. A reactor has to keep at least 20 kilowatts flowing through a 354-hour lunar night.',
    },
  ],
  [
    'shared-habitat',
    {
      name: 'Habitat',
      question: 'Whose habitat do people live in first?',
      detail: 'Two people have to live in it, out of their spacesuits, for 14 days in a row.',
    },
  ],
  [
    'shared-lunar-comms',
    {
      name: 'Signal',
      question: 'Who connects the Moon first?',
      detail:
        'Today every mission brings its own radio link to Earth. The winner runs a shared one that other missions use.',
    },
  ],
  [
    'shared-mass-driver',
    {
      name: 'Mass driver',
      question: 'Can we launch cargo without a rocket?',
      detail:
        'An electric launcher would throw lunar cargo into space. Nobody has committed to building one.',
    },
  ],
]

const COPY = new Map([...PRIZE_RACES, ...LATER_RACES])

export function raceCopy(goalId: string | null | undefined): RaceCopy | undefined {
  return goalId ? COPY.get(goalId) : undefined
}

/** "2026 to 2028", or one year when the window is a single year. */
export function raceYears(window: { from?: string; to?: string } | undefined): string | undefined {
  const { from, to } = window ?? {}
  if (!from || !to || from === to) return from ?? to
  return `${from} to ${to}`
}

export type RaceArrival = {
  projectId: string
  project: string
  /** Its own dated landing. Without one it stands in its race's year, which is softer. */
  milestone?: string
}

/** What the year slider says about a year: the dated landings by name, then a count. */
export function arrivalLine(arrivals: readonly RaceArrival[], named = 2): string {
  const dated = [...new Set(arrivals.filter((a) => a.milestone).map((a) => a.project))]
  const datedIds = new Set(arrivals.filter((a) => a.milestone).map((a) => a.projectId))
  const expected = new Set(
    arrivals.filter((a) => !a.milestone && !datedIds.has(a.projectId)).map((a) => a.projectId)
  ).size
  const more = dated.length - named
  const names =
    more > 0
      ? `${dated.slice(0, named).join(', ')} and ${more} more`
      : dated.join(dated.length === 2 ? ' and ' : ', ')
  if (!expected) return names || 'nothing new'
  return names ? `${names}, plus ${expected} with no date yet` : `${expected} with no date yet`
}
