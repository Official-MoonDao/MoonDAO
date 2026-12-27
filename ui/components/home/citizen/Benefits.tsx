import { LAST_CONTRIBUTION_ROUND } from 'const/citizenHomeContent'
import { MAX_BUDGET_USD, PROJECT_CYCLE } from 'const/config'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import type { VoicePhotos } from '@/lib/home/readVoicePhotos'
import Backdrop from './Backdrop'
import BuiltBlock from './BuiltBlock'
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

function FundingBlock({
  ctaHref,
  pitchDeadline,
}: {
  ctaHref: string
  pitchDeadline: string | null
}) {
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
          Any Citizen can pitch. Members vote on what gets funded.
        </p>
        <div className="mt-6">
          <CitizenButton href={ctaHref} testId="pitch-cta">
            {pitchDeadline ? `Join and pitch by ${pitchDeadline}` : 'Join and pitch your project'}
          </CitizenButton>
        </div>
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

const REWARD_STEPS = [
  { name: 'Submit your work', detail: 'Any work for space, with a link.' },
  { name: 'Citizens compare it', detail: 'Two entries at a time, names hidden.' },
  { name: 'Get your share', detail: 'Stronger work earns more.' },
]

function RewardsBlock({ offer }: { offer: CitizenOffer }) {
  const { label, usdc, contributors } = LAST_CONTRIBUTION_ROUND
  const reward = usdc / contributors
  const price = offer.quotedUsd ? usd(offer.quotedUsd) : offer.yearEthLabel

  return (
    <div className={`${b.block} ${b.blockRule} mt-16 md:mt-24`}>
      <Reveal>
        <h3 className={styles.title}>Get paid for the work you already do.</h3>
        <p className={`${styles.body} mt-4`}>
          Citizens share a pool of cash and voting power every quarter. No pitch, no permission
          needed.
        </p>
        <div className="mt-6">
          <CitizenButton href="/contributions" variant="link">
            How contributions work
          </CitizenButton>
        </div>
      </Reveal>

      <Reveal picture delay={80}>
        <div className={b.cycle} data-testid="average-reward">
          <div className={b.versus}>
            <div>
              <p className={`${styles.figure} ${b.versusFigure}`}>{usd(reward)}</p>
              <p className={b.potLabel}>average cash reward in one quarter</p>
              <p className={b.versusNote}>
                {label}, {contributors} people
              </p>
            </div>
            {price && (
              <div data-testid="year-price">
                <p
                  className={`${styles.figure} ${b.versusFigure} ${b.versusCost}`}
                  data-eth={!offer.quotedUsd}
                >
                  {price}
                </p>
                <p className={b.potLabel}>for a whole year as a Citizen</p>
                {offer.quotedUsd && <p className={b.versusNote}>At today&apos;s ETH price</p>}
              </div>
            )}
          </div>
          {offer.quotedUsd && reward > offer.quotedUsd && (
            <p className={b.verdict}>One average reward more than covers your year.</p>
          )}
          <ol className={b.how}>
            {REWARD_STEPS.map((step, i) => (
              <li key={step.name} className={b.howStep}>
                <span className={b.howNumber} aria-hidden>
                  {i + 1}
                </span>
                <div>
                  <p className={b.stepName}>{step.name}</p>
                  <p className={b.stepWhen}>{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Reveal>
    </div>
  )
}

export default function Benefits({
  offer,
  pitchDeadline,
  photos,
}: {
  offer: CitizenOffer
  pitchDeadline: string | null
  photos: VoicePhotos
}) {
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
        <FundingBlock ctaHref={offer.ctaHref} pitchDeadline={pitchDeadline} />
        <BuiltBlock photos={photos} />
        <RewardsBlock offer={offer} />
      </div>
    </section>
  )
}
