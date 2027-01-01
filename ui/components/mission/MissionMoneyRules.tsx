import styles from './Launch.module.css'

const ETH_SPLIT = [
  { share: '90%', who: 'Your team' },
  { share: '5%', who: 'A trading pool for the token' },
  { share: '2.5%', who: 'MoonDAO' },
  { share: '2.5%', who: 'Juicebox, the protocol missions run on' },
]

const TOKEN_SPLIT = [
  { share: '50%', who: 'Contributors' },
  { share: '30%', who: 'Your team' },
  { share: '17.5%', who: 'MoonDAO' },
  { share: '2.5%', who: 'The trading pool' },
]

function Split({ title, rows }: { title: string; rows: typeof ETH_SPLIT }) {
  return (
    <div>
      <h4>{title}</h4>
      <dl>
        {rows.map(({ share, who }) => (
          <div key={who}>
            <dt>{who}</dt>
            <dd>{share}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** The terms every mission runs on. Shown while setting the goal and again before launching. */
export default function MissionMoneyRules() {
  return (
    <section className={styles.rules} aria-labelledby="money-rules">
      <h3 id="money-rules">How the money works</h3>
      <p>These terms are the same for every mission on the Launchpad.</p>
      <div className={styles.splits}>
        <Split title="Where the ETH goes" rows={ETH_SPLIT} />
        <Split title="Who gets the mission’s tokens" rows={TOKEN_SPLIT} />
      </div>
      <ul>
        <li>
          <strong>Refunds.</strong> You can open a 28-day refund window for a missed goal, or turn
          refunds off. Explain the conditions, timing and applicable fees to contributors before
          they contribute.
        </li>
        <li>
          <strong>The price of ETH.</strong> It may rise or fall during the campaign, so the funds
          you raise could be worth more or less than you expected. Allow for that.
        </li>
        <li>
          <strong>Your team’s wallet.</strong> It fully controls the mission and all its funds. If
          your teammates lose access to the wallets connected to it, the funds may become
          permanently inaccessible, with no way to recover them.
        </li>
      </ul>
    </section>
  )
}
