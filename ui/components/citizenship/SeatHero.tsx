import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import CtaButton from '@/components/home/landing/CtaButton'
import PrintGrain from './PrintGrain'

/** The two Citizens MoonDAO has already flown. Proof of track record only:
 *  both flew on rockets, and the open seat is a stratosphere flight. */
export const FLOWN_CITIZENS = [
  {
    name: 'Coby Cotton',
    year: '2022',
    image: '/assets/astronaut-coby.png',
    note: 'Chosen by a vote of MoonDAO members.',
  },
  {
    name: 'Dr. Eiman Jahangir',
    year: '2024',
    image: '/assets/astronaut-eiman.png',
    note: "MoonDAO's second astronaut.",
  },
]

export const SEAT_TERMS_HREF =
  '/docs/Legal/Overview-Effect-Flight/Overview-Effect-Flight-Terms-and-Conditions'

export function SeatFinePrint({ className = '' }: { className?: string }) {
  return (
    <span className={className}>
      18+ · Selection open to MoonDAO Citizens ·{' '}
      <Link
        href={SEAT_TERMS_HREF}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 hover:text-white"
      >
        Terms apply
      </Link>
    </span>
  )
}

type SeatHeroProps = {
  eyebrow: string
  title: ReactNode
  subtitle: ReactNode
  price: string
  href: string
}

/**
 * Hero for /citizenship/seat, set like a scanned magazine page. Short on
 * purpose: on a phone the headline, the first button and the two flown Citizens
 * all sit on the first screen.
 */
export default function SeatHero({ eyebrow, title, subtitle, price, href }: SeatHeroProps) {
  return (
    <section
      data-cta-location="hero"
      className="relative flex w-full flex-col overflow-hidden bg-[#070b34]"
    >
      <Image
        src="/assets/citizenship-seat/hero-dusk.webp"
        alt=""
        fill
        priority
        sizes="(min-width: 768px) 100vw, 220vw"
        className="object-cover object-[38%_100%] md:object-[50%_40%]"
      />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-[#02030c] md:h-64" />
      <PrintGrain />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-8 pt-5 md:px-10 md:pb-16 md:pt-12">
        {/* A balloon, not a rocket: the open seat is a stratosphere flight. */}
        <Image
          src="/assets/citizenship-seat/balloon.webp"
          alt=""
          width={900}
          height={1560}
          priority
          sizes="(min-width: 1024px) 380px, (min-width: 768px) 280px, 100px"
          className="absolute right-3 top-3 h-auto w-[92px] md:right-10 md:top-14 md:w-[260px] lg:right-20 lg:w-[350px]"
        />

        <div className="relative max-w-xl lg:max-w-2xl">
          <Image
            src="/Original_White.png"
            alt="MoonDAO"
            width={1232}
            height={345}
            priority
            className="h-auto w-24 md:w-36"
          />
          <p className="mt-4 pr-24 font-RobotoMono text-[11px] uppercase tracking-[0.18em] text-[#ffd873] md:mt-14 md:pr-0 md:text-sm md:tracking-[0.24em]">
            {eyebrow}
          </p>
          <h1 className="mt-2 max-w-[250px] font-heading text-[2rem] font-semibold leading-[1.05] text-white [text-wrap:balance] md:mt-4 md:max-w-md md:text-6xl lg:max-w-none lg:text-7xl">
            {title}
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-snug text-white md:mt-6 md:text-xl md:leading-relaxed">
            {subtitle}
          </p>

          <div className="mt-5 flex flex-col items-start gap-2 md:mt-8">
            <CtaButton href={href} variant="primary">
              Become a Citizen
            </CtaButton>
            {/* A printed caption label keeps the price and terms readable over the sunset. */}
            <div className="flex flex-col gap-1 bg-[#070b34] px-3 py-2">
              <span className="text-sm font-semibold text-white">
                {price} · 12-month Citizenship
              </span>
              <SeatFinePrint className="text-[11px] text-white/85 md:text-xs" />
            </div>
          </div>
        </div>

        <div className="relative mt-16 md:mt-28">
          <p className="font-RobotoMono text-[10px] uppercase tracking-[0.24em] text-white/80 md:text-xs">
            Already flown
          </p>
          <ul className="mt-3 flex items-start gap-6 md:gap-12">
            {FLOWN_CITIZENS.map((person) => (
              <li key={person.name} className="flex items-center gap-3">
                <Image
                  src={person.image}
                  alt={person.name}
                  width={160}
                  height={160}
                  priority
                  className="h-14 w-14 border-2 border-[#f6f3ff] object-cover md:h-20 md:w-20 md:border-[3px]"
                />
                <div className="flex flex-col">
                  <span className="text-[13px] font-semibold leading-tight text-white md:text-base">
                    {person.name}
                  </span>
                  <span className="text-xs text-white/90 md:text-sm">{person.year}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
