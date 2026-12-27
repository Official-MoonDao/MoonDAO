import { TOWN_HALL_GUESTS } from 'const/citizenHomeContent'
import Image from 'next/image'
import Link from 'next/link'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function TownHallSection() {
  return (
    <section
      className={`${s.section} ${s.townGround} ${styles.print}`}
      data-cta-location="town-hall"
      aria-labelledby="town-hall-title"
    >
      <div className={styles.wrap}>
        <Reveal>
          <p className={s.live}>Live every Thursday</p>
          <h2 id="town-hall-title" className={styles.heading} style={{ maxWidth: '14ch' }}>
            Talk with people who&apos;ve been there.
          </h2>
          <p className={`${styles.body} mt-5 md:text-lg`}>
            NASA astronauts Jeanette Epps and Ron Garan joined our Town Hall this year.
          </p>
        </Reveal>
        <Reveal as="ul" picture className={s.guests} data-testid="town-hall-guests">
          {TOWN_HALL_GUESTS.map((guest) => (
            <li key={guest.name}>
              <Link href={guest.href} target="_blank" rel="noopener noreferrer" className={s.guest}>
                <span className={s.guestPhoto}>
                  <Image
                    src={guest.image}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 16vw, 32vw"
                    className={s.guestImg}
                  />
                </span>
                <span className={s.guestName}>{guest.name}</span>
                <span className={s.guestRole}>{guest.role}</span>
              </Link>
            </li>
          ))}
        </Reveal>
        <div className="mt-8">
          <CitizenButton href="/townhall" variant="link">
            See the next Town Hall
          </CitizenButton>
        </div>
      </div>
    </section>
  )
}
