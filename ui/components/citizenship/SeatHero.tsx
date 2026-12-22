import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import CtaButton from '@/components/home/landing/CtaButton'
import Starfield from '@/components/home/landing/Starfield'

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
 * Hero for /citizenship/seat. Short on purpose: on a phone the headline, the
 * first button and the two flown Citizens all sit on the first screen.
 */
export default function SeatHero({ eyebrow, title, subtitle, price, href }: SeatHeroProps) {
  return (
    <section
      data-cta-location="hero"
      className="relative flex w-full flex-col overflow-hidden bg-[#010208]"
    >
      {/* Earth's curve from the Overview Effect Flight artwork, cropped to the
          horizon. No rocket here: the open seat is a balloon flight. */}
      <div className="absolute inset-0 origin-bottom-left scale-[1.65]">
        <Image
          src="/assets/updates/frank-zephalto/hero.jpg"
          alt=""
          fill
          priority
          sizes="165vw"
          className="object-cover object-left-bottom"
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-[#010208]/40 via-[#010208]/30 to-[#010208]" />
      <Starfield className="opacity-70" />

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-5 pb-8 pt-5 text-center md:px-10 md:pb-16 md:pt-12">
        <Image
          src="/Original_White.png"
          alt="MoonDAO"
          width={1232}
          height={345}
          priority
          className="h-auto w-24 md:w-36"
        />
        <p className="mt-4 font-RobotoMono text-[11px] uppercase tracking-[0.24em] text-moon-gold md:mt-8 md:text-xs">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-heading text-[2rem] font-semibold leading-[1.08] text-white [text-wrap:balance] drop-shadow-lg md:mt-4 md:text-6xl">
          {title}
        </h1>
        <p className="mt-3 max-w-xl [text-wrap:balance] text-[15px] leading-snug text-white/85 drop-shadow-lg md:mt-6 md:text-xl md:leading-relaxed">
          {subtitle}
        </p>

        <div className="mt-5 flex flex-col items-center gap-2 md:mt-8">
          <CtaButton href={href} variant="primary">
            Become a Citizen
          </CtaButton>
          <span className="text-sm font-semibold text-white">{price} · 12-month Citizenship</span>
          <SeatFinePrint className="text-[11px] text-white/60 md:text-xs" />
        </div>

        <div className="mt-5 w-full border-t border-white/10 pt-4 md:mt-10 md:pt-6">
          <p className="font-RobotoMono text-[10px] uppercase tracking-[0.24em] text-white/60 md:text-xs">
            Already flown
          </p>
          <ul className="mt-3 flex items-start justify-center gap-6 md:gap-12">
            {FLOWN_CITIZENS.map((person) => (
              <li key={person.name} className="flex w-36 flex-col items-center md:w-44">
                <div className="rounded-full bg-gradient-to-br from-[#7c8cff] to-[#22d3ee] p-[2px]">
                  <Image
                    src={person.image}
                    alt={person.name}
                    width={160}
                    height={160}
                    priority
                    className="h-14 w-14 rounded-full object-cover md:h-20 md:w-20"
                  />
                </div>
                <span className="mt-2 text-[13px] font-semibold leading-tight text-white md:text-base">
                  {person.name}
                </span>
                <span className="text-xs text-white/65 md:text-sm">{person.year}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
