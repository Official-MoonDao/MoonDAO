import {
  FUNDED_PROJECTS,
  FUNDING_QUOTE,
  LAST_CONTRIBUTION_ROUND,
  PROJECTS_FUNDED_LABEL,
} from 'const/citizenHomeContent'
import { MAX_BUDGET_USD, PROJECT_CYCLE } from 'const/config'
import Image from 'next/image'
import Link from 'next/link'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import b from './Benefits.module.css'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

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
    <>
      <div className={b.block}>
        <Reveal>
          <h3 className={styles.title}>Get your space project funded.</h3>
          <p className={`${styles.body} mt-4`}>
            Every quarter, Citizens pitch projects. The Senate reviews each one, then members vote
            on what gets funded. So far: {PROJECTS_FUNDED_LABEL}.
          </p>
          <div className="mt-6">
            <CitizenButton href="/projects" variant="link">
              See funded projects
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

      <div className={b.funded}>
        <Reveal as="figure" picture className={b.citizen} data-testid="citizen-quote">
          <div className={b.portrait}>
            <Image
              src={FUNDING_QUOTE.image}
              alt={FUNDING_QUOTE.imageAlt}
              fill
              sizes="(min-width: 1024px) 40vw, 100vw"
              className={b.portraitImg}
            />
          </div>
          <blockquote className={b.quoteText}>&ldquo;{FUNDING_QUOTE.text}&rdquo;</blockquote>
          <figcaption className={b.quoteWho}>
            <Link href={FUNDING_QUOTE.href} className={b.quoteName}>
              {FUNDING_QUOTE.name}
            </Link>
            {FUNDING_QUOTE.role}
          </figcaption>
        </Reveal>

        <ul className={b.projects}>
          {FUNDED_PROJECTS.map((project, i) => (
            <Reveal as="li" picture delay={i * 60} key={project.title}>
              <Link href={project.href ?? '/projects'} className={`${s.photo} ${b.project}`}>
                <Image
                  src={project.src}
                  alt={project.alt}
                  fill
                  sizes={
                    i === 0
                      ? '(min-width: 1024px) 56vw, 100vw'
                      : '(min-width: 1024px) 28vw, (min-width: 560px) 50vw, 100vw'
                  }
                  className={`${s.photoImg} ${b.projectImg}`}
                  style={{ objectPosition: project.focus }}
                />
                <span className={s.caption}>
                  <span className={s.captionName}>{project.title}</span>
                  {project.detail}
                </span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </div>
    </>
  )
}

function earnBackLine(averageUsd: number, yearUsd: number) {
  const ratio = averageUsd / yearUsd
  if (ratio >= 2) return 'more than two years of citizenship'
  if (ratio >= 1) return 'more than a year of citizenship'
  return 'most of a year of citizenship'
}

function EarnBackBlock({ yearUsd }: { yearUsd: number }) {
  const round = LAST_CONTRIBUTION_ROUND
  const average = round.usdc / round.contributors
  const averageMooney = Math.round(round.mooney / round.contributors / 1000) * 1000

  return (
    <div className={`${b.block} ${b.blockRule} mt-16 md:mt-24`}>
      <Reveal>
        <h3 className={styles.title}>Get paid for the work you already do.</h3>
        <p className={`${styles.body} mt-4`}>
          Do something for space, then submit it. Citizens review the work every quarter and split
          the reward, so amounts vary. In {round.label}, {round.contributors} people shared{' '}
          {usd(round.usdc)} and {round.mooney.toLocaleString('en-US')} MOONEY.
        </p>
        <div className="mt-6">
          <CitizenButton href={round.href} variant="link">
            How contributions work
          </CitizenButton>
        </div>
      </Reveal>

      <Reveal picture delay={80}>
        <div className={b.cycle} data-testid="earn-back">
          <p className={`${styles.figure} ${b.pot}`}>{usd(average)}</p>
          <p className={b.potLabel}>
            average reward in {round.label}, plus about {averageMooney.toLocaleString('en-US')}{' '}
            MOONEY. That&apos;s {earnBackLine(average, yearUsd)}.
          </p>
          <p className={b.workLabel}>Some of the work people sent in</p>
          <ul className={b.work}>
            {round.examples.map((example) => (
              <li key={example}>{example}</li>
            ))}
          </ul>
        </div>
      </Reveal>
    </div>
  )
}

export default function Benefits({ yearUsd }: { yearUsd: number }) {
  return (
    <section
      className={`${styles.dayGround} ${b.chapter}`}
      data-cta-location="benefits"
      aria-labelledby="benefits-title"
    >
      <div className={styles.wrap}>
        <Reveal>
          <h2 id="benefits-title" className={styles.heading} style={{ maxWidth: '12ch' }}>
            What you get as a Citizen.
          </h2>
        </Reveal>
        <FundingBlock />
        <EarnBackBlock yearUsd={yearUsd} />
      </div>
    </section>
  )
}
