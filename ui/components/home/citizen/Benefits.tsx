import { FUNDING_QUOTE, LAST_CONTRIBUTION_ROUND } from 'const/citizenHomeContent'
import { MAX_BUDGET_USD, PROJECT_CYCLE } from 'const/config'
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
          what gets funded.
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

const REWARD_STEPS = [
  {
    name: 'Do something for space',
    detail: 'Host a meetup, write a post, build a tool, publish research. Your own work counts.',
  },
  { name: 'Submit it', detail: 'Any time in the quarter, with a link that shows the result.' },
  {
    name: 'Citizens compare the work',
    detail: 'Two entries at a time, names hidden. The best rise to the top.',
  },
  {
    name: 'Get your share',
    detail: 'Stronger work earns more. The Senate does a final check, then the pool pays out.',
  },
]

function RewardsBlock() {
  const { label, usdc, mooney, contributors } = LAST_CONTRIBUTION_ROUND

  return (
    <div className={`${b.block} ${b.blockRule} mt-16 md:mt-24`}>
      <Reveal>
        <h3 className={styles.title}>Get paid for the work you already do.</h3>
        <p className={`${styles.lead} mt-4`}>
          Every quarter, Citizens share a pool of cash and voting power for work that moves space
          forward.
        </p>
        <p className={`${styles.body} mt-4`}>
          No pitch and no permission needed. If you already do things for space, this pays you back
          for them.
        </p>
        <div className="mt-6">
          <CitizenButton href="/contributions" variant="link">
            How contributions work
          </CitizenButton>
        </div>
      </Reveal>

      <Reveal picture delay={80}>
        <div className={b.cycle} data-testid="average-reward">
          <p className={`${styles.figure} ${b.pot}`}>{usd(usdc / contributors)}</p>
          <p className={b.potLabel}>
            average cash reward in {label}. {contributors} people split {usd(usdc)}, plus{' '}
            {mooney.toLocaleString('en-US')} MOONEY for voting.
          </p>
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

export default function Benefits() {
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
        <RewardsBlock />
      </div>
    </section>
  )
}
