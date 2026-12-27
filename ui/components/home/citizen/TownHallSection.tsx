import { TOWN_HALL_GUESTS } from 'const/citizenHomeContent'
import Image from 'next/image'
import MailingList from '@/components/layout/MailingList'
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
            </li>
          ))}
        </Reveal>
        <Reveal className={s.townStep} data-testid="town-hall-step">
          <div>
            <h3 className={styles.title}>Come to the next one, free.</h3>
            <p className={`${styles.body} mt-2`}>
              Thursdays at 2 PM Central on YouTube, X and LinkedIn. Our free newsletter keeps you
              posted.
            </p>
            <div className="mt-3">
              <CitizenButton href="/townhall" variant="link">
                How to watch
              </CitizenButton>
            </div>
          </div>
          <MailingList submitLabel="Subscribe" compact ctaLocation="home_town_hall" />
        </Reveal>
      </div>
    </section>
  )
}
