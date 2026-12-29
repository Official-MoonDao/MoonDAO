import type { ReactNode } from 'react'
import { VERIFIED_TOTALS } from '@/lib/home/homeTotals'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { CampaignScene, ContributeScene, PayoutScene, RefundScene, VestingScene } from './scenes'
import styles from '../Launchpad.module.css'

const TRACK_RECORD = [
  { value: '$8M', label: 'raised through community funding' },
  { value: '12,000+', label: 'MOONEY holders' },
  { value: `${VERIFIED_TOTALS.projects}+`, label: 'projects funded' },
  { value: '2', label: 'people sent to space' },
]

function Step({
  id,
  number,
  title,
  scene,
  children,
}: {
  id?: string
  /** Left out for the introduction. */
  number?: number
  title: string
  scene: ReactNode
  children: ReactNode
}) {
  const Title = number ? 'h3' : 'h2'
  return (
    <section id={id} className={styles.explain}>
      <div>
        {number && <p className={styles.step}>Step {number}</p>}
        <Title className={`${home.title} ${styles.explainTitle}`}>{title}</Title>
        {children}
      </div>
      {scene}
    </section>
  )
}

export default function LaunchpadHowItWorks() {
  return (
    <>
      <div className={styles.steps}>
        <Step id="how-it-works" title="How it works" scene={<CampaignScene />}>
          <p>
            A team sets a funding goal and a deadline. Anyone in the world can back it with ETH or a
            debit card and gets mission tokens in return.
          </p>
          <p>
            Reach the goal and the funds go to work. If the goal is missed, refunds depend on the
            mission’s terms.
          </p>
        </Step>

        <Step number={1} title="Back a mission, get tokens" scene={<ContributeScene />}>
          <p>
            Contribute by card, or from a digital wallet if you already have one. Each contribution
            mints mission tokens at a fixed rate.
          </p>
          <p>
            Half the tokens go to contributors. The rest is reserved: 30% for the team, 17.5% for
            MoonDAO and 2.5% for a trading pool. Tokens give you a stake in the mission and a voice
            in how it is run.
          </p>
        </Step>

        <Step number={2} title="Goal reached: the funds go to work" scene={<PayoutScene />}>
          <p>
            In this example, the mission reaches its goal by the deadline and 90% of the ETH goes to
            the team&apos;s multisig to build the mission.
          </p>
          <p>
            Another 5% of the ETH and 2.5% of the tokens seed a Uniswap pool. MoonDAO and Juicebox
            each receive 2.5% of the ETH in this example. Check the mission’s terms for the fees
            that apply to your contribution.
          </p>
        </Step>

        <Step number={3} title="Goal missed: check the refund terms" scene={<RefundScene />}>
          <p>
            Teams choose whether to enable refunds. A missed goal does not automatically return your
            contribution.
          </p>
          <p>
            If a refund window opens, eligible contributors must redeem their mission tokens before
            it closes. The amount may be less than you contributed. Check the window, conditions and
            fees on the mission page or ask the team before contributing.
          </p>
        </Step>

        <Step number={4} title="Locked in for the long run" scene={<VestingScene />}>
          <p>
            The team&apos;s and MoonDAO&apos;s tokens are locked for a year, then unlock steadily
            until year four, so neither can sell their tokens early.
          </p>
          <p>Teams succeed when their mission does, the same as the people who backed them.</p>
        </Step>
      </div>

      <section aria-labelledby="who">
        <h2 id="who" className={`${home.title} ${styles.sectionTitle}`}>
          What you get
        </h2>
        <div className={styles.choices}>
          <div>
            <h3>For teams</h3>
            <ul>
              <li>Launch in minutes with a goal, a deadline and an optional token</li>
              <li>No upfront cost beyond network gas</li>
              <li>Reach backers around the world, who can pay by card</li>
              <li>Funds and the mission are controlled by your team&apos;s multisig</li>
            </ul>
          </div>
          <div>
            <h3>For contributors</h3>
            <ul>
              <li>Back missions with ETH or a debit card</li>
              <li>Get mission tokens for every contribution</li>
              <li>Check each mission’s refund settings before you contribute</li>
              <li>See exactly where the money goes</li>
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="record">
        <h2 id="record" className={`${home.title} ${styles.sectionTitle}`}>
          What MoonDAO has done so far
        </h2>
        <dl className={styles.record}>
          {TRACK_RECORD.map(({ value, label }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className={home.figure}>{value}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.note}>
          Missions run on Juicebox, an audited funding protocol behind 1,000+ projects and over
          $200M raised.
        </p>
      </section>
    </>
  )
}
