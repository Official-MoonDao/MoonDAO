import { TEAM_BENEFITS, TEAM_LOGOS } from 'const/citizenHomeContent'
import Image from 'next/image'
import Link from 'next/link'
import CitizenButton, { Arrow } from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

/** The way in for companies and nonprofits, after the offer to individuals. */
export default function TeamSection() {
  return (
    <section
      className={`${s.section} ${s.teamGround} ${styles.print}`}
      data-cta-location="team"
      data-testid="organizations"
      aria-labelledby="team-title"
    >
      <div className={s.launch} aria-hidden>
        <picture>
          <source media="(min-width: 768px)" srcSet="/assets/home-print/launch-land.webp" />
          {/* next/image cannot swap crops; these files are pre-sized WebP. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/home-print/launch-tall.webp" alt="" loading="lazy" decoding="async" />
        </picture>
      </div>
      <div className={styles.wrap}>
        <div className={s.team}>
          <Reveal className={s.teamIntro}>
            <h2 id="team-title" className={styles.heading} style={{ maxWidth: '11ch' }}>
              Bring your organization.
            </h2>
            <p className={`${styles.body} mt-5 md:text-lg`}>
              Companies and nonprofits join as a Team, with their own page in the network.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <CitizenButton href="/team">Create your Team</CitizenButton>
              <CitizenButton href="/partnerships" variant="link">
                Sponsor a lunar prize
              </CitizenButton>
            </div>
          </Reveal>
          <Reveal as="ul" className={s.teamList} delay={60}>
            {TEAM_BENEFITS.map((benefit) => (
              <li key={benefit.title}>
                <Link href={benefit.href} className={s.raceLink}>
                  <span className={s.raceName}>{benefit.title}</span>
                  <Arrow className={s.raceArrow} />
                  <span className={s.raceQ}>{benefit.detail}</span>
                </Link>
              </li>
            ))}
          </Reveal>
        </div>
        <Reveal picture className={s.network}>
          <h3 className={s.networkTitle}>Already in the network</h3>
          <ul className={s.logos}>
            {TEAM_LOGOS.map((team) => (
              <li key={team.name} className={s.logo}>
                <Image src={team.logo} alt={team.name} width={320} height={120} />
              </li>
            ))}
          </ul>
          <p className={`${styles.body} mt-5`}>
            With Space Camp&apos;s education foundation, Zephalto, Aethero and more.
          </p>
        </Reveal>
      </div>
    </section>
  )
}
