import {
  MOONDAO_PROOF,
  NEW_PRIZE_STEPS,
  NIGHT_SHIFT_OPERATIONS,
  OPERATIONS_COVERS,
  PARTNERSHIPS_EMAIL,
  PRIZE_STATUS_LABEL,
  SPONSORED_PRIZES,
  SPONSOR_CALL_URL,
  SPONSOR_PACKAGES,
  SPONSOR_TERMS,
  formatUSD,
  partnershipMailto,
  prizeBriefPath,
  prizePagePath,
} from 'const/prizeSponsorship'
import Link from 'next/link'
import { trackSponsorCtaClick } from '@/lib/analytics/ga4'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton, { Arrow } from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/project/Partnerships.module.css'
import layout from '@/components/project/ProjectSystem.module.css'

const OTHER_WAYS = [
  {
    title: 'Run a lunar mission lab',
    description:
      'Give students or early-career engineers a real question to answer with public lunar data.',
    href: '/project/274',
    example: 'See the Lunar Ledger project',
  },
  {
    title: 'Fund hands-on training',
    description: 'Pay for spaceflight training that students could not otherwise afford.',
    href: '/project/276',
    example: 'See a training scholarship project',
  },
]

function BookCall({ location }: { location: string }) {
  return (
    <a
      href={SPONSOR_CALL_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={home.button}
      onClick={() => trackSponsorCtaClick({ action: 'book_call', cta_location: location })}
    >
      <span>Book a call</span>
      <Arrow className={home.buttonArrow} />
    </a>
  )
}

function EmailUs({ topic, location, label }: { topic: string; location: string; label: string }) {
  return (
    <a
      href={partnershipMailto(topic)}
      className={home.ghost}
      onClick={() => trackSponsorCtaClick({ action: 'email', cta_location: location })}
    >
      {label}
    </a>
  )
}

export default function Partnerships() {
  return (
    <>
      <WebsiteHead
        title="Sponsor a lunar prize"
        description="Sponsor a prize for landing, driving, finding water ice or making power on the Moon, or launch your own. Sponsorships from $10,000."
      />
      <DirectoryShell
        title="Sponsor a lunar prize"
        longTitle
        intro="MoonDAO runs prizes for what the Moon needs next: safe landings, rovers, water and power. Sponsor one of ours, or launch your own with us."
        details={
          <div className={layout.cta}>
            <BookCall location="hero" />
            <CitizenButton href="#new-prize" variant="ghost">
              Launch your own prize
            </CitizenButton>
          </div>
        }
        artwork="/assets/home-print/launch-land.webp"
        focus="70% 60%"
      >
        <div className={layout.sections}>
          <section className={layout.group} aria-labelledby="prizes">
            <div>
              <h2 id="prizes" className={home.title}>
                Choose a prize
              </h2>
              <p>Each brief fits on one page, so you can print it or pass it on.</p>
            </div>
            <ul className={layout.rows}>
              {SPONSORED_PRIZES.map((prize) => (
                <li key={prize.slug}>
                  <div className={styles.prize}>
                    <h3>{prize.name}</h3>
                    <span
                      className={`${styles.status} ${prize.status === 'open' ? styles.open : ''}`}
                    >
                      {PRIZE_STATUS_LABEL[prize.status]}
                    </span>
                  </div>
                  <p>
                    For {prize.goal}. {prize.why}
                  </p>
                  <div className={styles.links}>
                    <Link
                      href={prizeBriefPath(prize)}
                      aria-label={`Read the ${prize.name} sponsor brief`}
                      onClick={() =>
                        trackSponsorCtaClick({
                          action: 'open_brief',
                          cta_location: `prize_${prize.slug}`,
                        })
                      }
                    >
                      Read the brief
                    </Link>
                    <Link href={prizePagePath(prize)} aria-label={`See the ${prize.name} prize`}>
                      See the prize
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="packages">
            <h2 id="packages" className={home.title}>
              Ways to sponsor
            </h2>
            <p className={styles.lead}>
              The prices are the same for each prize. Every sponsorship is split between the purse
              and the cost of running the prize. {OPERATIONS_COVERS} {NIGHT_SHIFT_OPERATIONS}
            </p>
            <ul className={styles.packages}>
              {SPONSOR_PACKAGES.map((item) => (
                <li key={item.id}>
                  <h3>{item.name}</h3>
                  <p>{item.availability}</p>
                  <p className={styles.price}>{formatUSD(item.priceUSD)}</p>
                  <div className={styles.split} aria-hidden>
                    <span style={{ width: `${(item.purseUSD / item.priceUSD) * 100}%` }} />
                  </div>
                  <dl className={styles.money}>
                    <div>
                      <dt>To the purse</dt>
                      <dd>{formatUSD(item.purseUSD)}</dd>
                    </div>
                    <div>
                      <dt>To run the prize</dt>
                      <dd>{formatUSD(item.operationsUSD)}</dd>
                    </div>
                  </dl>
                  <ul>
                    {item.includes.map((benefit) => (
                      <li key={benefit}>{benefit}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            <p className={styles.lead}>
              You can also give a test chamber, equipment or expert time. Tell us what you have.
            </p>
          </section>

          <section id="new-prize" className={styles.newPrize} aria-labelledby="new-prize-title">
            <h2 id="new-prize-title" className={home.title}>
              Launch your own prize
            </h2>
            <p className={styles.lead}>
              Is there a problem on the Moon you need solved? We can design and run a new prize
              around it.
            </p>
            <ol className={styles.steps}>
              {NEW_PRIZE_STEPS.map(({ title, detail }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </li>
              ))}
            </ol>
            <p className={styles.lead}>
              The price depends on the test. You help choose the goal. MoonDAO writes the final
              rules and decides who wins.
            </p>
            <div className={layout.cta}>
              <BookCall location="new_prize" />
              <EmailUs topic="New prize" location="new_prize" label="Email us your idea" />
            </div>
          </section>

          <section className={layout.group} aria-labelledby="terms">
            <h2 id="terms" className={home.title}>
              Before you decide
            </h2>
            <dl className={styles.terms}>
              {SPONSOR_TERMS.map(({ question, answer, nightShiftNote }) => (
                <div key={question}>
                  <dt>{question}</dt>
                  <dd>{[answer, nightShiftNote].filter(Boolean).join(' ')}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={layout.group} aria-labelledby="who">
            <div>
              <h2 id="who" className={home.title}>
                Who we are
              </h2>
              <p>
                MoonDAO is an open community working toward a lasting human presence on the Moon.
              </p>
            </div>
            <dl className={styles.proof}>
              {MOONDAO_PROOF.map(({ value, label }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={layout.group} aria-labelledby="other">
            <h2 id="other" className={home.title}>
              Other ways to work together
            </h2>
            <ul className={layout.rows}>
              {OTHER_WAYS.map(({ title, description, href, example }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <div className={styles.links}>
                    <Link href={href}>{example}</Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="talk">
            <h2 id="talk" className={home.title}>
              Talk to us
            </h2>
            <p className={styles.lead}>
              Book a call with Pablo, MoonDAO’s founder, or write to {PARTNERSHIPS_EMAIL}.
            </p>
            <div className={layout.cta}>
              <BookCall location="footer" />
              <EmailUs topic="Prize sponsorship" location="footer" label="Email us" />
            </div>
          </section>
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
