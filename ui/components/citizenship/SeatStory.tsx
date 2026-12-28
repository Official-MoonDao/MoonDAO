import Image from 'next/image'
import CtaButton from '@/components/home/landing/CtaButton'
import Reveal from '@/components/home/landing/Reveal'
import SectionHeading from '@/components/home/landing/SectionHeading'
import AdaptiveImage from '@/components/layout/AdaptiveImage'
import PrintGrain from './PrintGrain'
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
        className="relative bg-gradient-to-b from-[#02030c] via-[#0c1878] to-[#1b2fb0] py-14 md:py-24"
      >
        <PrintGrain />
        <div className="relative z-10 mx-auto w-full max-w-4xl px-5 md:px-10">
          <SectionHeading
            eyebrow="Track record"
            title="Two Citizens have already flown"
            description="MoonDAO sent them to space. Now the community is choosing who flies with Frank White."
          />
          <ul className="mt-8 grid grid-cols-2 gap-3 md:mt-12 md:gap-6">
            {FLOWN_CITIZENS.map((person, i) => (
              <Reveal key={person.name} delay={0.08 * i} className="h-full">
                <li className="flex h-full flex-col overflow-hidden border-[5px] border-[#f6f3ff] bg-[#f6f3ff] shadow-[0_18px_50px_rgba(2,3,20,0.55)] md:border-8">
                  <Image
                    src={person.image}
                    alt={person.name}
                    width={600}
                    height={600}
                    sizes="(min-width: 768px) 400px, 50vw"
                    className="aspect-square w-full object-cover"
                  />
                  <div className="flex flex-col gap-1 px-2 pb-3 pt-3 md:px-4 md:pb-5 md:pt-5">
                    <span className="font-RobotoMono text-[10px] uppercase tracking-[0.12em] text-[#b3202c] md:text-xs md:tracking-[0.22em]">
                      Flew to space · {person.year}
                    </span>
                    <h3 className="font-heading text-base font-semibold leading-tight text-[#0a1050] md:text-xl">
                      {person.name}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#0a1050]/80 md:text-base">
                      {person.note}
                    </p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ul>
          <p className="mt-4 text-center text-xs text-white/85 md:text-sm">
            Both flew on rockets. The open seat is a different kind of flight, to the stratosphere.
          </p>
        </div>
      </section>

      <section
        data-cta-location="paid_landing_seat_offer"
        className="relative overflow-hidden bg-gradient-to-b from-[#1b2fb0] via-[#10209a] to-[#0a1050] pb-14 md:py-24"
      >
        <PrintGrain />
        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center gap-8 md:flex-row md:gap-14 md:px-10">
          <div className="relative w-full shrink-0 md:w-[44%] md:border-8 md:border-[#f6f3ff] md:shadow-[0_18px_50px_rgba(2,3,20,0.55)]">
            <Image
              src="/assets/citizenship-seat/open-seat.webp"
              alt="Illustration of two seats at a capsule window above the Earth: one taken, one empty and glowing"
              width={1100}
              height={1240}
              sizes="(min-width: 768px) 44vw, 100vw"
              className="h-auto w-full"
            />
            <PrintGrain />
            {frank?.image && (
              <AdaptiveImage
                src={frank.image}
                alt={frank.name}
                width={160}
                height={160}
                className="absolute bottom-4 left-4 z-10 h-20 w-20 border-[3px] border-[#f6f3ff] object-cover md:h-24 md:w-24"
              />
            )}
          </div>
          <div className="flex flex-col items-start gap-5 px-6 md:px-0">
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
              <p className="max-w-xl text-base leading-relaxed text-white/90 md:text-lg">
                Frank White, author of <em>The Overview Effect</em>, is flying with MoonDAO to the
                stratosphere, in a pressurized capsule lifted by a balloon, not on a rocket. The
                seat beside him is open, and the community will choose who fills it.
              </p>
            </Reveal>
            <Reveal delay={0.2}>
              <p className="font-heading text-lg font-semibold text-[#ffd873] md:text-xl">
                It goes to a Citizen.
              </p>
            </Reveal>
            <Reveal delay={0.25}>
              <div className="flex flex-col items-start gap-2">
                <CtaButton href={href} variant="primary">
                  Become a Citizen
                </CtaButton>
                <SeatFinePrint className="text-xs text-white/80" />
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section
        data-cta-location="paid_landing_seat_steps"
        className="relative overflow-hidden bg-[#05061a] pb-14 pt-[172px] md:pb-24 md:pt-[max(17rem,19vw)]"
      >
        <Image
          src="/assets/citizenship-seat/runway.webp"
          alt=""
          width={2000}
          height={1300}
          sizes="(min-width: 768px) 100vw, 200vw"
          className="absolute left-1/2 top-0 h-[560px] w-auto max-w-none -translate-x-1/2 md:h-auto md:w-full"
        />
        <PrintGrain />
        <div className="relative z-10 mx-auto w-full max-w-[1100px] px-5 md:px-10">
          <SectionHeading eyebrow="How it works" title="Three steps to the selection" />
          <ol className="mt-8 grid grid-cols-1 gap-4 md:mt-12 md:grid-cols-3 md:gap-6">
            {SEAT_STEPS.map((step, i) => (
              <Reveal key={step.title} delay={0.08 * i} className="h-full">
                <li className="flex h-full flex-col gap-3 border-t-4 border-[#ff2a3a] bg-[#070a2c] p-6 md:p-8">
                  <span className="font-RobotoMono text-xs uppercase tracking-[0.28em] text-[#ffd873]">
                    Step {i + 1}
                  </span>
                  <h3 className="font-heading text-lg font-semibold text-white md:text-xl">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-white/80 md:text-base">{step.body}</p>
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
