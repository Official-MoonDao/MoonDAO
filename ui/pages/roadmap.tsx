import Image from 'next/image'
import { useState, useEffect, useRef } from 'react'
import Container from '../components/layout/Container'
import { ExpandedFooter } from '../components/layout/ExpandedFooter'
import WebsiteHead from '../components/layout/Head'
import PreFooter from '../components/layout/PreFooter'
import StandardButton from '../components/layout/StandardButton'

/*──────────────────────────────────────────────────────────────────────────────
  DATA
──────────────────────────────────────────────────────────────────────────────*/

interface Phase {
  id: string
  era: string
  title: string
  subtitle: string
  year: string
  status: 'completed' | 'active' | 'upcoming'
  icon: string
  iconAlt: string
  iconSize?: number
  color: string // tailwind gradient from-color
  glowColor: string // glow ring colour
  milestones: {
    label: string
    detail: string
    done: boolean
  }[]
  description: string
  image?: string
  imagePosition?: string
}

const phases: Phase[] = [
  {
    id: 'genesis',
    era: 'Phase 0',
    title: 'Genesis',
    subtitle: 'Building the Foundation',
    year: '2021 – 2022',
    status: 'completed',
    icon: '/assets/moondao-logo.svg',
    iconAlt: 'MoonDAO Logo',
    color: 'from-blue-600 to-cyan-500',
    glowColor: 'shadow-blue-500/40',
    milestones: [
      {
        label: 'MoonDAO Launched',
        detail:
          'November 2021 — MoonDAO was founded as the first decentralized autonomous organization dedicated to making humanity a multiplanetary species.',
        done: true,
      },
      {
        label: 'Raised 2,600 ETH (~$8.3M)',
        detail:
          'February 2022 — Community-driven fundraise gave MoonDAO the treasury to pursue its mission, including purchasing two Blue Origin seats.',
        done: true,
      },
      {
        label: 'Constitution Ratified',
        detail:
          'Established the three governing bodies — the Senate, Member House, and Executive Branch — along with checks, balances, and the proposal process.',
        done: true,
      },
    ],
    description:
      'MoonDAO was born from a simple idea: space exploration should not be controlled by a handful of governments and corporations. By pooling resources over the internet, anyone on Earth can help fund and participate in the journey to the Moon.',
    image: '/assets/MoonDAO-OG.png',
  },
  {
    id: 'first-flights',
    era: 'Phase 1',
    title: 'First Flights',
    subtitle: 'Sending People to Space',
    year: '2022 – 2023',
    status: 'completed',
    icon: '/assets/icon-astronaut.svg',
    iconAlt: 'Astronaut',
    color: 'from-violet-600 to-purple-500',
    glowColor: 'shadow-violet-500/40',
    milestones: [
      {
        label: 'Coby Cotton Sent to Space',
        detail:
          "August 2022 — MoonDAO's first astronaut, Coby Cotton, launched aboard Blue Origin's New Shepard rocket, proving a DAO can send someone to space.",
        done: true,
      },
      {
        label: '80+ Projects Funded',
        detail:
          'May 2023 — MoonDAO began funding space-related projects through its governance system, supporting innovation across the space tech sector.',
        done: true,
      },
    ],
    description:
      'The community bought the seats and voted on who would fly. Blue Origin built and flew the rocket. That split, where members fund and choose while specialists build, is still how MoonDAO works.',
    image: '/home/MoonDAO-New-Shepard.jpg',
  },
  {
    id: 'expansion',
    era: 'Phase 2',
    title: 'Expansion',
    subtitle: 'Growing the Network',
    year: '2024',
    status: 'completed',
    icon: '/assets/icon-passport.svg',
    iconAlt: 'Network',
    color: 'from-emerald-600 to-teal-500',
    glowColor: 'shadow-emerald-500/40',
    milestones: [
      {
        label: 'Zero Gravity Flight',
        detail:
          "January 2024 — Three astronauts participated in a zero-gravity flight, advancing MoonDAO's space training and research capabilities.",
        done: true,
      },
      {
        label: 'Space Acceleration Network Launched',
        detail:
          'May 2024 — The coordination platform went live, connecting individuals and companies with profiles, a jobs board, marketplace, and governance tools.',
        done: true,
      },
      {
        label: 'Eiman Jahangir Sent to Space',
        detail:
          "August 2024 — MoonDAO's second astronaut completed a journey to space, cementing the DAO's track record of human spaceflight.",
        done: true,
      },
    ],
    description:
      'With two successful astronauts and a growing treasury of projects, MoonDAO shifted focus to building the infrastructure needed for long-term coordination — the Space Acceleration Network, a platform for teams and citizens to collaborate on the journey to the Moon.',
    image: '/assets/NetworkHero.webp',
  },
  {
    id: 'launchpad',
    era: 'Phase 3',
    title: 'Launchpad',
    subtitle: 'Community Space Funding',
    year: '2025',
    status: 'completed',
    icon: '/assets/MoonDAOLaunchpad.svg',
    iconAlt: 'Launchpad',
    color: 'from-orange-500 to-amber-500',
    glowColor: 'shadow-orange-500/40',
    milestones: [
      {
        label: 'Constitution on the Moon',
        detail:
          "March 2025 — Our constitution reached the lunar surface aboard Firefly's Blue Ghost lander.",
        done: true,
      },
      {
        label: 'MoonDAO Launchpad Live',
        detail:
          'May 2025 — The Launchpad opened, so space teams can apply to crowdfund a mission from a global community.',
        done: true,
      },
    ],
    description:
      'Good space projects often stall for lack of early money. The Launchpad gives teams a public place to raise it, with every contribution on the record.',
    image: '/assets/launchpad/moondao-launchpad-hero.png',
  },
  {
    id: 'prizes',
    era: 'Phase 4',
    title: 'Prizes and Forecasts',
    subtitle: 'Backing the Teams That Build',
    year: '2026',
    status: 'active',
    icon: '/assets/icon-project.svg',
    iconAlt: 'Prizes',
    color: 'from-sky-500 to-blue-500',
    glowColor: 'shadow-sky-500/40',
    milestones: [
      {
        label: 'Moon Base Zero Opened',
        detail:
          'A free simulation, on real lunar terrain, of the technology a permanent base needs and the teams competing to provide it.',
        done: true,
      },
      {
        label: 'First Three Prizes Opened',
        detail:
          'Touchdown is for the next lander to land upright and keep working, First Tracks for the first commercial rover to drive, and Water Ice for the first to confirm ice on the ground.',
        done: true,
      },
      {
        label: 'Night Shift Prize',
        detail: 'In preparation: a prize for power that lasts through a full lunar night.',
        done: false,
      },
    ],
    description:
      'This is where MoonDAO is today. Space agencies and companies are building the landers, rovers and power systems. We publish the milestones that matter, put prizes on them, and let anyone forecast who gets there first.',
    image: '/assets/Rovers.webp',
  },
  {
    id: 'lunar-settlement',
    era: 'The Goal',
    title: 'A Permanent Lunar Settlement',
    subtitle: 'Built by Many, Open to Everyone',
    year: 'Ongoing',
    status: 'upcoming',
    icon: '/assets/icon-globe.svg',
    iconAlt: 'Lunar settlement',
    color: 'from-yellow-400 to-amber-400',
    glowColor: 'shadow-yellow-400/50',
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
    imagePosition: 'object-bottom',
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

/*──────────────────────────────────────────────────────────────────────────────
  SMALL COMPONENTS
──────────────────────────────────────────────────────────────────────────────*/

function StarField() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* Static stars */}
      {Array.from({ length: 60 }).map((_, i) => (
        <div
          key={i}
          className="absolute rounded-full bg-white"
          style={{
            width: `${Math.random() * 2 + 0.5}px`,
            height: `${Math.random() * 2 + 0.5}px`,
            top: `${Math.random() * 100}%`,
            left: `${Math.random() * 100}%`,
            opacity: Math.random() * 0.5 + 0.1,
            animation: `pulse ${Math.random() * 4 + 3}s ease-in-out infinite`,
            animationDelay: `${Math.random() * 5}s`,
          }}
        />
      ))}
    </div>
  )
}

function MilestoneCheck({ done }: { done: boolean }) {
  return (
    <div
      className={`flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
        done ? 'bg-green-500/20 border-green-400' : 'bg-white/5 border-white/20'
      }`}
    >
      {done && (
        <svg
          className="w-3 h-3 text-green-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={3}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      )}
    </div>
  )
}

function StatusBadge({ status }: { status: Phase['status'] }) {
  const map = {
    completed: {
      label: 'Completed',
      cls: 'bg-green-500/10 text-green-400 border-green-500/30',
    },
    active: {
      label: 'In Progress',
      cls: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    },
    upcoming: {
      label: 'Upcoming',
      cls: 'bg-white/5 text-gray-400 border-white/10',
    },
  }
  const { label, cls } = map[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border whitespace-nowrap ${cls}`}
    >
      {status === 'active' && (
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
        </span>
      )}
      {label}
    </span>
  )
}

/*──────────────────────────────────────────────────────────────────────────────
  PHASE CARD – the main visual unit
──────────────────────────────────────────────────────────────────────────────*/

function PhaseCard({ phase, index }: { phase: Phase; index: number }) {
  const isEven = index % 2 === 0
  const cardRef = useRef<HTMLDivElement>(null)

  return (
    <div
      className={`relative flex flex-col lg:flex-row items-center gap-6 lg:gap-12 ${
        isEven ? 'lg:flex-row' : 'lg:flex-row-reverse'
      }`}
    >
      {/* Connector dot on the vertical line (desktop) */}
      <div className="hidden lg:flex absolute left-1/2 -translate-x-1/2 z-20">
        <div
          className={`w-6 h-6 rounded-full bg-gradient-to-br ${phase.color} ring-4 ring-dark-cool ${phase.glowColor} shadow-lg`}
        />
      </div>

      {/* Card */}
      <div
        ref={cardRef}
        className={`
          relative w-full lg:w-[45%] group
          ${isEven ? 'lg:mr-auto' : 'lg:ml-auto'}
        `}
      >
        {/* Glow behind */}
        <div
          className={`absolute -inset-1 rounded-2xl bg-gradient-to-r ${phase.color} opacity-0 group-hover:opacity-20 blur-xl transition-opacity duration-500`}
        />

        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-sm hover:border-white/20 hover:bg-white/[0.06] transition-all duration-500">
          {/* Optional phase image banner */}
          {phase.image && (
            <div className="relative h-44 sm:h-52 overflow-hidden">
              <Image
                src={phase.image}
                alt={phase.title}
                fill
                className={`object-cover ${
                  phase.imagePosition || 'object-center'
                } opacity-60 group-hover:opacity-80 transition-opacity duration-500`}
                sizes="(max-width: 768px) 100vw, 45vw"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-dark-cool" />
            </div>
          )}

          <div className="p-6 sm:p-8">
            {/* Header row */}
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-4">
                <div
                  className={`flex-shrink-0 w-14 h-14 rounded-xl bg-gradient-to-br ${phase.color} flex items-center justify-center shadow-lg ${phase.glowColor}`}
                >
                  <Image
                    src={phase.icon}
                    alt={phase.iconAlt}
                    width={phase.iconSize || 28}
                    height={phase.iconSize || 28}
                    className={`opacity-90 ${
                      phase.icon.includes('moondao-logo') ? '' : 'brightness-0 invert'
                    }`}
                  />
                </div>
                <div>
                  <p className="text-xs font-mono uppercase tracking-widest text-gray-400">
                    {phase.era} &middot; {phase.year}
                  </p>
                  <h3 className="text-xl sm:text-2xl font-heading font-semibold text-white leading-tight">
                    {phase.title}
                  </h3>
                  <p className="text-sm text-gray-400 mt-0.5">{phase.subtitle}</p>
                </div>
              </div>
              <StatusBadge status={phase.status} />
            </div>

            {/* Description */}
            <p className="text-gray-300 leading-relaxed mb-6 text-sm sm:text-base">
              {phase.description}
            </p>

            {/* Milestones — always visible */}
            <div className="space-y-3">
              {phase.milestones.map((m, mi) => (
                <div key={mi} className="flex items-start gap-3">
                  <MilestoneCheck done={m.done} />
                  <div>
                    <p
                      className={`font-semibold text-sm ${m.done ? 'text-white' : 'text-gray-300'}`}
                    >
                      {m.label}
                    </p>
                    <p className="text-xs sm:text-sm text-gray-400 leading-relaxed mt-1">
                      {m.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/*──────────────────────────────────────────────────────────────────────────────
  PAGE
──────────────────────────────────────────────────────────────────────────────*/

export default function Roadmap() {
  const [visiblePhases, setVisiblePhases] = useState<Set<string>>(new Set())
  const phaseRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  // Intersection Observer for scroll-reveal
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisiblePhases((prev) => new Set(prev).add(entry.target.id))
          }
        })
      },
      { threshold: 0.15, rootMargin: '0px 0px -50px 0px' }
    )

    phaseRefs.current.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <Container>
      <WebsiteHead
        title="Roadmap"
        description="How MoonDAO helps humanity settle the Moon: funding projects, running prizes and backing the teams that build the hardware."
      />

      {/* ───── HERO ───── */}
      <section className="relative min-h-[60svh] flex items-center justify-center overflow-hidden">
        {/* Background */}
        <div className="absolute inset-0">
          <Image
            src="/assets/ngc6357_4k.webp"
            alt="Deep space"
            fill
            priority
            className="object-cover object-center opacity-40"
            sizes="100vw"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-dark-cool/60 via-dark-cool/30 to-dark-cool" />
        </div>

        <StarField />

        <div className="relative z-10 max-w-4xl mx-auto text-center px-6 py-16 md:py-20">
          <p className="text-sm font-mono uppercase tracking-[0.3em] text-purple-400 mb-6">
            The Internet's Space Program
          </p>
          <h1 className="font-heading font-semibold text-4xl md:text-6xl text-white leading-none mb-6">
            Roadmap to
            <br />
            <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-cyan-400 bg-clip-text text-transparent">
              the Moon
            </span>
          </h1>
          <p className="text-lg sm:text-xl text-gray-300 max-w-2xl mx-auto mb-12 leading-relaxed">
            We&apos;re not building our own Moon base. We fund, reward and rally the teams whose
            work will make a permanent one possible.
          </p>

          {/* Scroll hint */}
          <div className="mt-8 animate-bounce">
            <svg
              className="w-6 h-6 mx-auto text-gray-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 14l-7 7m0 0l-7-7m7 7V3"
              />
            </svg>
          </div>
        </div>
      </section>

      {/* ───── WHO DOES WHAT ───── */}
      <section className="relative px-6 pt-8" aria-labelledby="roles-title">
        <div className="max-w-6xl mx-auto">
          <h2
            id="roles-title"
            className="font-heading font-semibold text-3xl md:text-4xl text-white text-center mb-10"
          >
            Who builds the base?
          </h2>
          <div className="grid gap-6 md:grid-cols-2">
            {ROLES.map((role) => (
              <div
                key={role.title}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
              >
                <h3 className="font-heading font-semibold text-xl text-white mb-4">{role.title}</h3>
                <ul className="list-disc space-y-3 pl-5 text-gray-300 leading-relaxed">
                  {role.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───── TIMELINE ───── */}
      <section className="relative py-20 sm:py-28 lg:py-36 overflow-hidden">
        {/* Vertical line */}
        <div className="hidden lg:block absolute left-1/2 top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-white/10 to-transparent" />

        <div className="max-w-6xl mx-auto px-6">
          {phases.map((phase, index) => (
            <div
              key={phase.id}
              id={phase.id}
              ref={(el) => {
                if (el) phaseRefs.current.set(phase.id, el)
              }}
              className={`relative transition-all duration-700 ${
                index === 0 ? '' : 'mt-12 lg:-mt-32'
              } ${
                visiblePhases.has(phase.id)
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 translate-y-12'
              }`}
              style={{ zIndex: phases.length - index }}
            >
              <PhaseCard phase={phase} index={index} />
            </div>
          ))}
        </div>
      </section>

      {/* ───── DESTINATION ───── */}
      <section className="relative py-20 sm:py-28 overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src="/assets/Lunar-Colony-Dark.webp"
            alt="Lunar Colony"
            fill
            className="object-cover object-center opacity-30"
            sizes="100vw"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-dark-cool via-dark-cool/80 to-dark-cool" />
        </div>

        <div className="relative z-10 max-w-4xl mx-auto text-center px-6">
          <p className="text-sm font-mono uppercase tracking-[0.3em] text-yellow-400 mb-6">
            The Destination
          </p>
          <h2 className="font-heading font-semibold text-3xl md:text-4xl text-white mb-6">
            Everyone's Moon
          </h2>
          <p className="text-lg sm:text-xl text-gray-300 max-w-2xl mx-auto leading-relaxed mb-12">
            A permanent settlement will take many nations, companies and communities. MoonDAO is how
            anyone, anywhere, can have a part in it.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <StandardButton
              backgroundColor="bg-white"
              textColor="text-dark-cool"
              borderRadius="rounded-full"
              link="/join"
              paddingOnHover="pl-5"
            >
              Join the Mission
            </StandardButton>
            <StandardButton
              backgroundColor="bg-white/10 border border-white/20"
              textColor="text-white"
              hoverColor="hover:bg-white/20"
              borderRadius="rounded-full"
              link="/launch"
              paddingOnHover="pl-5"
            >
              Explore the Launchpad
            </StandardButton>
          </div>
        </div>
      </section>

      <PreFooter />
      <ExpandedFooter hasCallToAction={false} darkBackground={true} isFullwidth={true} />
    </Container>
  )
}
