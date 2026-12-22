import Image from 'next/image'
import CtaButton from '@/components/home/landing/CtaButton'
import Reveal from '@/components/home/landing/Reveal'
import SectionHeading from '@/components/home/landing/SectionHeading'
import AdaptiveImage from '@/components/layout/AdaptiveImage'
import { FLOWN_CITIZENS, SeatFinePrint } from './SeatHero'

const SEAT_STEPS = [
  {
    title: 'Become a Citizen',
    body: 'Sign in, add a short bio, and pay once for 12 months of Citizenship.',
  },
  {
    title: 'Enter the selection',
    body: 'Citizens who are 18 or older and have not been to space can enter and rally support on the Fly with Frank leaderboard.',
  },
  {
    title: 'The community chooses',
    body: 'Four rounds narrow the field: support from people who fund the mission, a written essay, a review by astronauts, and a final community vote.',
  },
]

type SeatStoryProps = {
  href: string
  frank?: { name: string; image?: string | null }
}

/**
 * The second screen of /citizenship/seat: who has already flown, what the
 * open seat is, and the three steps from Citizen to candidate. Every claim
 * comes from the Overview Effect Flight update and terms.
 */
export default function SeatStory({ href, frank }: SeatStoryProps) {
  return (
    <>
      <section
        data-cta-location="paid_landing_seat_proof"
        className="relative bg-[#010208] py-14 md:py-24"
      >
        <div className="mx-auto w-full max-w-4xl px-5 md:px-10">
          <SectionHeading
            eyebrow="Track record"
            title="Two Citizens have already flown"
            description="MoonDAO sent them to space. Now the community is choosing who flies with Frank White."
          />
          <ul className="mt-8 grid grid-cols-2 gap-3 md:mt-12 md:gap-6">
            {FLOWN_CITIZENS.map((person, i) => (
              <Reveal key={person.name} delay={0.08 * i} className="h-full">
                <li className="flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04]">
                  <Image
                    src={person.image}
                    alt={person.name}
                    width={600}
                    height={600}
                    sizes="(min-width: 768px) 400px, 50vw"
                    className="aspect-square w-full object-cover"
                  />
                  <div className="flex flex-col gap-1 p-4 md:p-6">
                    <span className="font-RobotoMono text-[10px] uppercase tracking-[0.22em] text-moon-gold md:text-xs">
                      Flew to space · {person.year}
                    </span>
                    <h3 className="font-heading text-base font-semibold leading-tight text-white md:text-xl">
                      {person.name}
                    </h3>
                    <p className="text-xs leading-relaxed text-white/65 md:text-base">
                      {person.note}
                    </p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ul>
          <p className="mt-4 text-center text-xs text-white/55 md:text-sm">
            Both flew on rockets. The open seat is a different kind of flight, to the stratosphere.
          </p>
        </div>
      </section>

      <section
        data-cta-location="paid_landing_seat_offer"
        className="relative overflow-hidden bg-[#010208] py-14 md:py-24"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,rgba(249,185,92,0.12),transparent_60%)]" />
        <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-col items-center gap-8 px-6 text-center md:flex-row md:gap-10 md:text-left">
          {frank?.image && (
            <Reveal className="shrink-0">
              <div className="rounded-full bg-gradient-to-br from-[#F9B95C] to-[#743F72] p-[3px]">
                <AdaptiveImage
                  src={frank.image}
                  alt={frank.name}
                  width={320}
                  height={320}
                  className="h-36 w-36 rounded-full object-cover md:h-52 md:w-52"
                />
              </div>
            </Reveal>
          )}
          <div className="flex flex-col items-center gap-5 md:items-start">
            <Reveal>
              <span className="inline-flex items-center gap-3 font-RobotoMono text-[11px] uppercase tracking-[0.28em] text-moon-gold">
                <span className="h-px w-6 bg-moon-gold/70" />
                The open seat
              </span>
            </Reveal>
            <Reveal delay={0.1}>
              <h2 className="font-heading text-2xl font-semibold leading-[1.15] text-white md:text-4xl">
                One seat beside Frank. Who gets it?
              </h2>
            </Reveal>
            <Reveal delay={0.15}>
              <p className="max-w-xl text-base leading-relaxed text-white/70 md:text-lg">
                Frank White, author of <em>The Overview Effect</em>, is flying with MoonDAO to the
                stratosphere, in a pressurized capsule lifted by a balloon, not on a rocket. The
                seat beside him is open, and the community will choose who fills it.
              </p>
            </Reveal>
            <Reveal delay={0.2}>
              <p className="font-heading text-lg font-semibold text-white md:text-xl">
                It goes to a Citizen.
              </p>
            </Reveal>
            <Reveal delay={0.25}>
              <div className="flex flex-col items-center gap-2 md:items-start">
                <CtaButton href={href} variant="primary">
                  Become a Citizen
                </CtaButton>
                <SeatFinePrint className="text-xs text-white/60" />
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section
        data-cta-location="paid_landing_seat_steps"
        className="relative bg-[#010208] py-14 md:py-24"
      >
        <div className="mx-auto w-full max-w-[1100px] px-5 md:px-10">
          <SectionHeading eyebrow="How it works" title="Three steps to the selection" />
          <ol className="mt-8 grid grid-cols-1 gap-4 md:mt-12 md:grid-cols-3 md:gap-6">
            {SEAT_STEPS.map((step, i) => (
              <Reveal key={step.title} delay={0.08 * i} className="h-full">
                <li className="flex h-full flex-col gap-3 rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-md md:p-8">
                  <span className="font-RobotoMono text-xs uppercase tracking-[0.28em] text-moon-gold">
                    Step {i + 1}
                  </span>
                  <h3 className="font-heading text-lg font-semibold text-white md:text-xl">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-white/65 md:text-base">{step.body}</p>
                </li>
              </Reveal>
            ))}
          </ol>
          <div className="mt-8 flex justify-center">
            <CtaButton href={href} variant="primary">
              Become a Citizen
            </CtaButton>
          </div>
        </div>
      </section>
    </>
  )
}
