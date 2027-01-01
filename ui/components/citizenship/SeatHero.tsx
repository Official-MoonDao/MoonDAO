import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import CtaButton from '@/components/home/landing/CtaButton'
import seat from './Seat.module.css'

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

export function SeatFinePrint() {
  return (
    <p className={seat.fine}>
      18+. Selection open to MoonDAO Citizens.{' '}
      <Link href={SEAT_TERMS_HREF} target="_blank" rel="noopener noreferrer">
        Terms apply
      </Link>
    </p>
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
    <section data-cta-location="hero" className={`${styles.print} ${seat.hero}`}>
      <Backdrop src="/assets/citizenship-seat/hero-dusk.webp" focus="40% 70%" priority>
        <div className={seat.heroShade} />
      </Backdrop>
      <div className={`${styles.wrap} relative`}>
        <Image
          src="/assets/citizenship-seat/balloon.webp"
          alt=""
          width={900}
          height={1560}
          priority
          sizes="(min-width: 1024px) 380px, (min-width: 768px) 280px, 100px"
          className={`${seat.balloon} ${styles.enterPicture}`}
        />
        <div className={styles.enterText}>
          <Image
            src="/Original_White.png"
            alt="MoonDAO"
            width={1232}
            height={345}
            priority
            sizes="144px"
            className={seat.logo}
          />
          <p className={seat.eyebrow}>{eyebrow}</p>
          <h1 className={`${styles.display} ${seat.h1}`}>{title}</h1>
          <p className={seat.lead}>{subtitle}</p>
          <div className={seat.cta}>
            <CtaButton href={href}>Become a Citizen</CtaButton>
          </div>
          <p className={seat.price}>{price}</p>
          <SeatFinePrint />
        </div>

        <p className={seat.flownTitle}>Already flown</p>
        <ul className={seat.flown}>
          {FLOWN_CITIZENS.map((person) => (
            <li key={person.name}>
              <Image src={person.image} alt="" width={160} height={160} priority />
              <span>
                <b>{person.name}</b>
                {person.year}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
