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
  milestones: { label: string; detail: string; done?: boolean; href?: string }[]
}

// What's happening now, then the goal, then how we got here.
const PHASES: Phase[] = [
  {
    id: 'prizes',
    title: 'Now: prizes and forecasts',
    year: '2026',
    milestones: [
      {
        label: 'Moon Base Zero Opened',
        href: '/moonbase',
        detail:
          'A free simulation, on real lunar terrain, of the technology a permanent base needs and the teams competing to provide it.',
      },
      {
        label: 'First Three Prizes Opened',
        href: '/deprize',
        detail:
          'Touchdown is for the next lander to land upright and keep working, First Tracks for the first commercial rover to drive, and Water Ice for the first to confirm ice on the ground.',
      },
      {
        label: 'Night Shift Prize',
        detail: 'In preparation: a prize for power that lasts through a full lunar night.',
        done: false,
      },
    ],
    description:
      'Space agencies and companies are building the landers, rovers and power systems. We publish the milestones that matter, put prizes on them, and let anyone forecast who gets there first.',
    image: '/assets/Rovers.webp',
  },
  {
    id: 'lunar-settlement',
    title: 'The goal: a permanent lunar settlement',
    year: 'Next',
    milestones: [
      {
        label: 'The Missing Pieces, Proven',
        detail:
          'Reliable landings, mobility, water and power through the night, each shown to work by the team that built it.',
        done: false,
      },
      {
        label: 'People Stay',
        detail: 'Crews live on the Moon for good, with a say for people from every country.',
        done: false,
      },
    ],
    description:
      'No single organization will settle the Moon, and MoonDAO is not building a base of its own. Our job is to help the teams who are building get there sooner, and to keep the door open for everyone else.',
    image: '/assets/Lunar-Colony-Dark.webp',
  },
  {
    id: 'launchpad',
    title: 'Launchpad',
    year: '2025',
    milestones: [
      {
        label: 'Constitution on the Moon',
        detail:
          "March 2025 — Our constitution reached the lunar surface aboard Firefly's Blue Ghost lander.",
      },
      {
        label: 'MoonDAO Launchpad Live',
        href: '/launch',
        detail:
          'May 2025 — The Launchpad opened, so space teams can apply to crowdfund a mission from a global community.',
      },
    ],
    description:
      'Good space projects often stall for lack of early money. The Launchpad gives teams a public place to raise it, with every contribution on the record.',
    image: '/assets/launchpad/moondao-launchpad-hero.png',
  },
  {
    id: 'expansion',
    title: 'Expansion',
    year: '2024',
    milestones: [
      {
        label: 'Zero Gravity Flight',
        detail:
          "January 2024 — Three astronauts participated in a zero-gravity flight, advancing MoonDAO's space training and research capabilities.",
      },
      {
        label: 'Space Acceleration Network Launched',
        href: '/network',
        detail:
          'May 2024 — The coordination platform went live, connecting individuals and companies with profiles, a jobs board, marketplace, and governance tools.',
      },
      {
        label: 'Eiman Jahangir Sent to Space',
        detail:
          "August 2024 — MoonDAO's second astronaut completed a journey to space, cementing the DAO's track record of human spaceflight.",
      },
    ],
    description:
      'With two successful astronauts and a growing treasury of projects, MoonDAO shifted focus to building the infrastructure needed for long-term coordination — the Space Acceleration Network, a platform for teams and citizens to collaborate on the journey to the Moon.',
    image: '/assets/NetworkHero.webp',
  },
  {
    id: 'first-flights',
    title: 'First Flights',
    year: '2022 – 2023',
    milestones: [
      {
        label: 'Coby Cotton Sent to Space',
        detail:
          "August 2022 — MoonDAO's first astronaut, Coby Cotton, launched aboard Blue Origin's New Shepard rocket, proving a DAO can send someone to space.",
      },
      {
        label: 'First Projects Funded',
        detail:
          'May 2023 — MoonDAO began funding space-related projects through its governance system, supporting innovation across the space tech sector.',
      },
    ],
    description:
      'The community bought the seats and voted on who would fly. Blue Origin built and flew the rocket. That split, where members fund and choose while specialists build, is still how MoonDAO works.',
    image: '/home/MoonDAO-New-Shepard.jpg',
  },
  {
    id: 'genesis',
    title: 'Genesis',
    year: '2021 – 2022',
    milestones: [
      {
        label: 'MoonDAO Launched',
        detail:
          'November 2021 — MoonDAO was founded as the first decentralized autonomous organization dedicated to making humanity a multiplanetary species.',
      },
      {
        label: 'Raised 2,600 ETH (~$8.3M)',
        detail:
          'February 2022 — Community-driven fundraise gave MoonDAO the treasury to pursue its mission, including purchasing two Blue Origin seats.',
      },
      {
        label: 'Constitution Ratified',
        detail:
          'Established the three governing bodies — the Senate, Member House, and Executive Branch — along with checks, balances, and the proposal process.',
      },
    ],
    description:
      'MoonDAO was born from a simple idea: space exploration should not be controlled by a handful of governments and corporations. By pooling resources over the internet, anyone on Earth can help fund and participate in the journey to the Moon.',
    image: '/home/MoonDAO-logo-community.png',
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
          {phase.milestones.map(({ label, detail, done, href }) => (
            <li key={label}>
              <h3>
                {href ? <Link href={href}>{label}</Link> : label}
                {done === false && <span className={styles.ahead}>Still to come</span>}
              </h3>
              <p>{detail}</p>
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
