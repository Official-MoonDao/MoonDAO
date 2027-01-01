import { TOWN_HALL_GUESTS } from 'const/citizenHomeContent'
import Image from 'next/image'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import c from '@/components/join/Campaign.module.css'

/** Well-known Town Hall guests, each linked to the recording of their visit. */
export default function VoicesSection() {
  return (
    <section
      className={`${s.section} ${styles.print} ${c.fromViolet}`}
      aria-labelledby="guests-title"
    >
      <div className={styles.wrap}>
        <Reveal className={c.head}>
          <h2 id="guests-title" className={styles.heading} style={{ maxWidth: '14ch' }}>
            Talk with people who&apos;ve been there.
          </h2>
          <p className={styles.body}>
            They joined our Town Hall, a live call every Thursday. Pick one to watch the recording
            on YouTube.
          </p>
        </Reveal>
        <Reveal as="ul" picture className={s.guests}>
          {TOWN_HALL_GUESTS.map((guest) => (
            <li key={guest.name}>
              <a href={guest.source} target="_blank" rel="noopener noreferrer" className={c.person}>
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
              </a>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
