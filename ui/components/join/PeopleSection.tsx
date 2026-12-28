import Link from 'next/link'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import AdaptiveImage from '@/components/layout/AdaptiveImage'
import j from './JoinPage.module.css'

export type Person = { id: string; name: string; profileName: string; image: string; role: string }

export default function PeopleSection({
  people,
  citizenCount,
}: {
  people: Person[]
  citizenCount: number
}) {
  return (
    <section
      className={`${s.section} ${styles.print} ${j.peopleGround}`}
      aria-labelledby="people-title"
    >
      <div className={styles.wrap}>
        <Reveal>
          <h2 id="people-title" className={styles.heading} style={{ maxWidth: '13ch' }}>
            Join {citizenCount} Citizens, astronauts included.
          </h2>
        </Reveal>
        {people.length > 0 && (
          <Reveal as="ul" picture className={s.guests} data-testid="people">
            {people.map((person) => (
              <li key={person.id}>
                <Link
                  href={`/citizen/${generatePrettyLinkWithId(person.profileName, person.id)}`}
                  className={j.person}
                >
                  <span className={s.guestPhoto}>
                    <AdaptiveImage
                      src={person.image}
                      alt=""
                      width={320}
                      height={320}
                      className={j.personImg}
                    />
                  </span>
                  <span className={s.guestName}>{person.name}</span>
                  <span className={s.guestRole}>{person.role}</span>
                </Link>
              </li>
            ))}
          </Reveal>
        )}
        <Reveal className="mt-8">
          <CitizenButton href="/network" variant="link">
            Meet everyone
          </CitizenButton>
        </Reveal>
      </div>
    </section>
  )
}
