import {
  FUNDING_QUOTE,
  LAST_CONTRIBUTION_ROUND,
  PROJECTS_FUNDED_LABEL,
} from 'const/citizenHomeContent'
import { MAX_BUDGET_USD, PROJECT_CYCLE } from 'const/config'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import { yearsCovered } from '@/lib/subscription/publicYearPrice'
import Backdrop from './Backdrop'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import b from './Benefits.module.css'
import styles from './CitizenHome.module.css'

const usd = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`

function shortDate(label: string) {
  const date = new Date(label)
  if (Number.isNaN(date.getTime())) return label
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function FundingBlock() {
  const intake = PROJECT_CYCLE.phase === 'intake'
  const steps = [
    {
      name: 'Pitch',
      when: intake ? `Due ${shortDate(PROJECT_CYCLE.submissionDeadline)}` : 'Early each quarter',
      now: intake,
    },
    { name: 'Senate review', when: 'The next day', now: false },
    {
      name: 'Members vote',
      when: intake ? shortDate(PROJECT_CYCLE.votingDate) : 'Mid-quarter',
      now: false,
    },
    { name: 'Funded', when: `Up to ${usd(MAX_BUDGET_USD)} each`, now: false },
  ]

  return (
    <div className={b.block}>
      <Reveal>
        <h3 className={styles.title}>Get your space project funded.</h3>
        <p className={`${styles.body} mt-4`}>
          Every quarter, Citizens pitch projects. The Senate reviews each one, then members vote on
          what gets funded. So far: {PROJECTS_FUNDED_LABEL}.
        </p>
        <div className="mt-6">
          <CitizenButton href="/projects" variant="link">
            See funded projects
          </CitizenButton>
        </div>
        <figure className={b.quote}>
          <blockquote className={b.quoteText}>&ldquo;{FUNDING_QUOTE.text}&rdquo;</blockquote>
          <figcaption className={b.quoteWho}>
            {FUNDING_QUOTE.name}, {FUNDING_QUOTE.role}
          </figcaption>
        </figure>
      </Reveal>

      <Reveal picture delay={80}>
        <div className={b.cycle} data-testid="funding-cycle">
          <p className={`${styles.figure} ${b.pot}`}>{usd(PROJECT_CYCLE.budgetUSD)}</p>
          <p className={b.potLabel}>
            to fund projects in Q{PROJECT_CYCLE.quarter} {PROJECT_CYCLE.year}
          </p>
          <ol className={b.steps}>
            {steps.map((step) => (
              <li key={step.name} className={b.step} data-now={step.now}>
                <p className={b.stepName}>{step.name}</p>
                <p className={b.stepWhen}>{step.when}</p>
                {step.now && (
                  <span className={b.now}>
                    <span className={b.nowDot} />
                    Open now
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </Reveal>
    </div>
  )
}

function EarnBackBlock({ offer }: { offer: CitizenOffer }) {
  const round = LAST_CONTRIBUTION_ROUND
  const average = round.usdc / round.contributors
  const yearUsd = offer.quotedUsd
  const top = Math.max(average, yearUsd ?? 0)
  const covers = yearUsd ? yearsCovered(average, yearUsd) : null
  const averageMooney = Math.round(round.mooney / round.contributors / 1000) * 1000

  return (
    <div className={`${b.block} ${b.blockRule} mt-16 md:mt-24`}>
      <Reveal>
        <h3 className={styles.title}>Get paid for the work you already do.</h3>
        <p className={`${styles.body} mt-4`}>
          Hosted a meetup, wrote a post, built a tool? Submit it each quarter and Citizens review
          it. In {round.label}, {round.contributors} contributors split {usd(round.usdc)} plus{' '}
          {round.mooney.toLocaleString('en-US')} MOONEY. That&apos;s about {usd(average)} each
          {covers ? `, ${covers} at today's price` : ''}.
        </p>
        <div className="mt-6">
          <CitizenButton href={round.href} variant="link">
            How contributions work
          </CitizenButton>
        </div>
      </Reveal>

      <Reveal delay={80} data-testid="earn-back">
        <div className={b.compare}>
          <div className={b.bar}>
            <div className={b.barHead}>
              <span className={b.barLabel}>Average reward, {round.label}</span>
              <span className={`${styles.figure} ${b.barValue}`}>{usd(average)}</span>
            </div>
            <div className={b.barTrack}>
              <div
                className={b.barFill}
                style={{ ['--w' as string]: String(average / top), ['--d' as string]: '120ms' }}
              />
            </div>
            <p className={b.mooneyNote}>
              Plus about {averageMooney.toLocaleString('en-US')} MOONEY
            </p>
          </div>
          {(yearUsd || offer.yearEthLabel) && (
            <div className={b.bar}>
              <div className={b.barHead}>
                <span className={b.barLabel}>A year of citizenship{yearUsd ? ', today' : ''}</span>
                <span className={`${styles.figure} ${b.barValue}`}>
                  {yearUsd ? usd(yearUsd) : offer.yearEthLabel}
                </span>
              </div>
              {yearUsd && (
                <div className={b.barTrack}>
                  <div
                    className={`${b.barFill} ${b.barFillMuted}`}
                    style={{ ['--w' as string]: String(yearUsd / top), ['--d' as string]: '240ms' }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        <p className={b.fine}>
          Rewards are set by community review each quarter, so they vary. Citizenship is priced in
          ETH{offer.yearEthLabel ? ` (${offer.yearEthLabel})` : ''}, so its dollar price moves with
          the market.
        </p>
      </Reveal>
    </div>
  )
}

export default function Benefits({ offer }: { offer: CitizenOffer }) {
  return (
    <section
      className={`${styles.print} ${b.chapter}`}
      data-cta-location="benefits"
      aria-labelledby="benefits-title"
    >
      <div className={b.runway}>
        <Backdrop src="/assets/home-print/runway.webp" focus="50% 0%" />
      </div>
      <div className={styles.wrap}>
        <Reveal>
          <h2 id="benefits-title" className={styles.heading} style={{ maxWidth: '12ch' }}>
            What you get as a Citizen.
          </h2>
        </Reveal>
        <FundingBlock />
        <EarnBackBlock offer={offer} />
      </div>
    </section>
  )
}
