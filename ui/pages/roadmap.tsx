import Image from 'next/image'
import Link from 'next/link'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/roadmap/Roadmap.module.css'

type Phase = {
  id: string
  title: string
  year: string
  description: string
  image: string
  milestones: {
    label: string
    /** Month and year, once it has happened. */
    when?: string
    detail?: string
    ahead?: boolean
    href?: string
  }[]
}

// What's happening now, then the goal, then how we got here.
const PHASES: Phase[] = [
  {
    id: 'prizes',
    title: 'Now: prizes and forecasts',
    year: '2026',
    description:
      'Space agencies and companies are building the landers, rovers and power systems. We publish the milestones that matter, put prizes on them, and let anyone forecast who gets there first.',
    image: '/assets/Rovers.webp',
    milestones: [
      {
        label: 'Moon Base Zero opened',
        href: '/moonbase',
        detail:
          'A free simulation, on real lunar terrain, of the technology a permanent base needs and the teams competing to provide it.',
      },
      {
        label: 'First three prizes opened',
        href: '/deprize',
        detail:
          'Touchdown is for the next lander to land upright and keep working, First Tracks for the first commercial rover to drive, and Water Ice for the first to confirm ice on the ground.',
      },
      {
        label: 'Night Shift prize',
        detail: 'In preparation: a prize for power that lasts through a full lunar night.',
        ahead: true,
      },
    ],
  },
  {
    id: 'lunar-settlement',
    title: 'The goal: a permanent lunar settlement',
    year: 'Next',
    description:
      'No single organization will settle the Moon, and MoonDAO is not building a base of its own. Our job is to help the teams who are building get there sooner, and to keep the door open for everyone else.',
    image: '/assets/Lunar-Colony-Dark.webp',
    milestones: [
      {
        label: 'The missing pieces, proven',
        detail:
          'Reliable landings, mobility, water and power through the night, each shown to work by the team that built it.',
        ahead: true,
      },
      {
        label: 'People stay',
        detail: 'Crews live on the Moon for good, with a say for people from every country.',
        ahead: true,
      },
    ],
  },
  {
    id: 'launchpad',
    title: 'Launchpad',
    year: '2025',
    description:
      'Good space projects often stall for lack of early money. The Launchpad gives teams a public place to raise it, with every contribution on the record.',
    image: '/assets/launchpad/moondao-launchpad-hero.png',
    milestones: [
      {
        label: 'Our constitution on the Moon',
        when: 'March 2025',
        detail: "It reached the surface aboard Firefly's Blue Ghost lander.",
      },
      {
        label: 'Launchpad opened',
        when: 'May 2025',
        href: '/launch',
        detail: 'Space teams can apply to crowdfund a mission from people all over the world.',
      },
    ],
  },
  {
    id: 'expansion',
    title: 'Expansion',
    year: '2024',
    description:
      'With two people sent to space and a growing list of projects, we built a place for members and teams to find each other and work together: the Space Acceleration Network.',
    image: '/assets/NetworkHero.webp',
    milestones: [
      {
        label: 'Zero-gravity flight',
        when: 'January 2024',
        detail: 'Three astronauts flew with MoonDAO on a zero-gravity flight.',
      },
      {
        label: 'Space Acceleration Network opened',
        when: 'May 2024',
        href: '/network',
        detail: 'Profiles for people and teams, a jobs board, a marketplace and voting.',
      },
      {
        label: 'Eiman Jahangir went to space',
        when: 'August 2024',
        detail: "MoonDAO's second astronaut.",
      },
    ],
  },
  {
    id: 'first-flights',
    title: 'First flights',
    year: '2022 to 2023',
    description:
      'The community bought the seats and voted on who would fly. Blue Origin built and flew the rocket. That split, where members fund and choose while specialists build, is still how MoonDAO works.',
    image: '/home/MoonDAO-New-Shepard.jpg',
    milestones: [
      {
        label: 'Coby Cotton went to space',
        when: 'August 2022',
        detail: "MoonDAO's first astronaut flew on Blue Origin's New Shepard rocket.",
      },
      {
        label: 'First projects funded',
        when: 'May 2023',
        href: '/projects',
        detail: 'Members began voting on which space projects get money.',
      },
    ],
  },
  {
    id: 'genesis',
    title: 'Genesis',
    year: '2021 to 2022',
    description:
      'MoonDAO started from a simple idea: space should not be controlled by a handful of governments and corporations. By pooling money over the internet, anyone on Earth can help fund the journey to the Moon and take part in it.',
    image: '/home/MoonDAO-logo-community.png',
    milestones: [
      { label: 'MoonDAO founded', when: 'November 2021' },
      {
        label: 'Raised 2,600 ETH, about $8.3M',
        when: 'February 2022',
        detail:
          'It came from the community and, among other things, bought two seats on Blue Origin’s rocket.',
      },
      {
        label: 'Constitution ratified',
        href: '/constitution',
        detail:
          'It set up the Senate, the Member House and the Executive Branch, and how proposals become decisions.',
      },
    ],
  },
]

const ROLES = [
  {
    title: 'What MoonDAO does',
    items: [
      'Funds space projects chosen by member vote',
      'Runs prizes for milestones on the Moon',
      'Helps teams crowdfund missions on the Launchpad',
      'Tracks the race to a permanent base in Moon Base Zero',
    ],
  },
  {
    title: 'What others do',
    items: [
      'Space agencies and companies build the landers, rovers and habitats',
      'Launch providers fly them',
      'Independent teams compete for our prizes and grants',
      'Many nations and companies will build and run the base',
    ],
  },
]

function PhaseSection({ phase }: { phase: Phase }) {
  return (
    <section id={phase.id} className={styles.phase}>
      <div className={styles.picture}>
        <Image src={phase.image} alt="" fill sizes="(min-width: 900px) 40vw, 100vw" />
      </div>
      <div>
        <p className={styles.year}>{phase.year}</p>
        <h2 className={home.title}>{phase.title}</h2>
        <p className={styles.description}>{phase.description}</p>
        <ul className={styles.milestones}>
          {phase.milestones.map(({ label, when, detail, ahead, href }) => (
            <li key={label}>
              <h3>
                {href ? <Link href={href}>{label}</Link> : label}
                {ahead && <span className={styles.ahead}>Still to come</span>}
              </h3>
              {when && <p>{when}</p>}
              {detail && <p>{detail}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default function Roadmap() {
  return (
    <>
      <WebsiteHead
        title="Roadmap"
        description="How MoonDAO helps humanity settle the Moon: funding projects, running prizes and backing the teams that build the hardware."
      />
      <DirectoryShell
        title="Roadmap"
        kicker="How we help"
        intro="We're not building our own Moon base. We fund and reward the teams whose work will make a permanent one possible."
        artwork="/assets/home-print/earthrise.webp"
        focus="50% 38%"
      >
        <div className={styles.phases}>
          {PHASES.map((phase) => (
            <PhaseSection key={phase.id} phase={phase} />
          ))}
        </div>
        <div className={styles.roles}>
          {ROLES.map((role) => (
            <section key={role.title}>
              <h2 className={home.title}>{role.title}</h2>
              <ul>
                {role.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className={styles.join}>
          <h2 className={home.title}>Have a part in it</h2>
          <p>
            A permanent settlement will take many nations, companies and communities. Anyone,
            anywhere, can join us.
          </p>
          <div>
            <Link href="/join" className={home.button} data-cta-location="roadmap">
              Join MoonDAO
            </Link>
            <Link href="/launch" className={home.ghost}>
              Crowdfund a mission
            </Link>
          </div>
        </div>
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}
