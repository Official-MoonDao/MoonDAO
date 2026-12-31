import { useEffect, useState } from 'react'
import type { EBRewardResult } from '@/lib/treasury/eb-rewards'
import { Field, More } from './TeamForm'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import profile from '../profile/Profile.module.css'
import records from '../profile/Records.module.css'
import styles from './EBRewards.module.css'

interface EBRewardsProps {
  isManager: boolean
  teamId: string | number
}

const FIRST_YEAR = 2020

const quarterOf = (date: Date) => Math.floor(date.getUTCMonth() / 3) + 1
const previousQuarter = (quarter: number, year: number) =>
  quarter === 1 ? `Q4 ${year - 1}` : `Q${quarter - 1} ${year}`

/** This quarter first, then every one before it. */
function quartersUntil(now: Date) {
  const options: { value: string; label: string }[] = []
  let [quarter, year] = [quarterOf(now), now.getUTCFullYear()]
  while (year >= FIRST_YEAR) {
    const value = `Q${quarter} ${year}`
    options.push({ value, label: options.length ? value : `${value}, so far` })
    if (quarter === 1) year -= 1
    quarter = quarter === 1 ? 4 : quarter - 1
  }
  return options
}

const formatETH = (value: number) => `${value.toFixed(4)} ETH`
const formatUSD = (value: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
// 0.07 * 100 is 7.000000000000001.
const formatRate = (rate: number) => `${Number((rate * 100).toFixed(2))}%`

/** What the Executive Branch would earn for a quarter, and the figures behind it. */
export default function EBRewards({ isManager }: EBRewardsProps) {
  const [quarters] = useState(() => quartersUntil(new Date()))
  const [selected, setSelected] = useState(quarters[0].value)
  const [rewards, setRewards] = useState<EBRewardResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  const [selectedQuarter, selectedYear] = selected.slice(1).split(' ').map(Number)
  const audit = `/api/eb/audit?quarter=${selectedQuarter}&year=${selectedYear}`
  const loading = !rewards && !error

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    // Clear old rewards immediately when selection changes
    setRewards(null)
    setError(null)

    const fetchRewards = async () => {
      try {
        // Managers use the gated /api/eb/rewards endpoint (cached, full result). Everyone else
        // uses the public /api/eb/audit endpoint, in the same shape.
        const nocache = refreshTrigger > 0 ? '&nocache=1' : ''
        const response = await fetch(
          isManager
            ? `/api/eb/rewards?quarter=${selectedQuarter}&year=${selectedYear}${nocache}`
            : audit,
          { signal }
        )
        if (response.status === 404) {
          if (!signal.aborted) setError(`There are no treasury figures for ${selected}.`)
          return
        }
        if (!response.ok) throw new Error(`Rewards request failed with ${response.status}`)
        const data = await response.json()
        const result = isManager ? (data as EBRewardResult) : fromAudit(data)
        if (result.quarter !== selectedQuarter || result.year !== selectedYear) {
          throw new Error(`Asked for ${selected} but got Q${result.quarter} ${result.year}`)
        }
        if (!signal.aborted) setRewards(result)
      } catch (err) {
        if (signal.aborted) return
        console.error('Failed to load EB rewards:', err)
        setError(`The rewards for ${selected} didn't load.`)
      }
    }

    fetchRewards()
    return () => controller.abort()
  }, [selected, selectedQuarter, selectedYear, audit, isManager, refreshTrigger])

  const refresh = () => setRefreshTrigger((prev) => prev + 1)

  return (
    <>
      <div className={profile.sectionHead}>
        <h2 className={home.title}>Rewards</h2>
      </div>

      <div className={styles.quarter}>
        <Field
          id="eb-rewards-quarter"
          label="Quarter"
          options={quarters}
          value={selected}
          onChange={setSelected}
        />
        {isManager && rewards && (
          <button type="button" className={form.quiet} onClick={refresh}>
            Work it out again
          </button>
        )}
      </div>

      {loading && (
        <div role="status">
          <span className="sr-only">Loading the rewards</span>
          <div className={records.waiting} />
          <div className={records.waiting} />
        </div>
      )}

      {error && (
        <div className={form.notice} data-tone="bad" role="alert">
          <p>{error}</p>
          <button type="button" className={form.quiet} onClick={refresh}>
            Try again
          </button>
        </div>
      )}

      {rewards && (
        <>
          <p className={styles.total}>
            <span>Estimated reward for {selected}</span>
            <strong>{formatETH(rewards.totalRewardETH)}</strong>
            <span>
              {formatUSD(rewards.treasuryGrowth.rewardUSD + rewards.revenue.rewardUSD)}, with ETH at{' '}
              {formatUSD(rewards.ethPrice)}.
              {selected === quarters[0].value &&
                ' This quarter isn’t over, so these figures will change.'}
            </span>
          </p>

          <div className={styles.parts}>
            <div>
              <h3>From treasury growth</h3>
              <dl className={form.facts}>
                <div>
                  <dt>Average in {previousQuarter(selectedQuarter, selectedYear)}</dt>
                  <dd>{formatUSD(rewards.treasuryGrowth.previousQuarterAvgUSD)}</dd>
                </div>
                <div>
                  <dt>Average in {selected}</dt>
                  <dd>{formatUSD(rewards.treasuryGrowth.currentQuarterAvgUSD)}</dd>
                </div>
                <div>
                  <dt>Growth, without revenue</dt>
                  <dd>{formatUSD(rewards.treasuryGrowth.growthUSD)}</dd>
                </div>
                {rewards.treasuryGrowth.rate > 0 && (
                  <div>
                    <dt>Reward, {formatRate(rewards.treasuryGrowth.rate)} of growth above zero</dt>
                    <dd>
                      {formatETH(rewards.treasuryGrowth.rewardETH)} (
                      {formatUSD(rewards.treasuryGrowth.rewardUSD)})
                    </dd>
                  </div>
                )}
              </dl>
              {rewards.treasuryGrowth.rate === 0 && (
                <p className={form.hint}>{rewards.treasuryGrowth.basis}</p>
              )}
            </div>
            <div>
              <h3>From revenue</h3>
              <dl className={form.facts}>
                <div>
                  <dt>Revenue over 365 days</dt>
                  <dd>{formatUSD(rewards.revenue.annualRevenueUSD)}</dd>
                </div>
                <div>
                  <dt>Reward, 10% of revenue</dt>
                  <dd>
                    {formatETH(rewards.revenue.rewardETH)} ({formatUSD(rewards.revenue.rewardUSD)})
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className={styles.how}>
            <More title="How this is worked out" text="Where each figure comes from.">
              <ul className={styles.steps}>
                <li>
                  Treasury value is rebuilt for each day from its transfers on the blockchain
                  (Etherscan), with prices from DefiLlama. MOONEY isn&rsquo;t counted.
                </li>
                <li>
                  Each quarter&rsquo;s average is the average of its daily values. If a quarter has
                  none, the closest day we have is used.
                </li>
                <li>
                  Growth is this quarter&rsquo;s average minus last quarter&rsquo;s, minus the
                  quarter&rsquo;s revenue. That keeps price changes apart from money earned.
                </li>
                <li>
                  Citizen and Team subscriptions count for the 365 days up to the end of the
                  quarter, or up to today if that comes first. Fees from liquidity pools and staking
                  count for the latest 365 days, even for past quarters.
                </li>
                <li>
                  The reward in dollars is turned into ETH at today&rsquo;s price, from Etherscan or
                  Coinbase.
                </li>
              </ul>
            </More>
          </div>

          <p className={styles.sources}>
            Worked out {new Date(rewards.calculatedAt).toLocaleString()}.{' '}
            <a href={audit} target="_blank" rel="noopener noreferrer">
              See every number behind it
            </a>
          </p>
        </>
      )}
    </>
  )
}

function fromAudit(audit: any): EBRewardResult {
  return {
    quarter: audit.meta.quarter,
    year: audit.meta.year,
    treasuryGrowth: {
      rate: audit.meta.treasuryGrowthRate,
      basis: audit.formula.step3,
      currentQuarterAvgUSD: audit.currentQuarter.averageUSD,
      previousQuarterAvgUSD: audit.previousQuarter.averageUSD,
      growthUSD: audit.result.capitalGainsUSD,
      rewardUSD: audit.result.treasuryRewardUSD,
      rewardETH: audit.result.treasuryRewardETH,
    },
    revenue: {
      annualRevenueUSD: audit.result.annualRevenueUSD,
      rewardUSD: audit.result.revenueRewardUSD,
      rewardETH: audit.result.revenueRewardETH,
    },
    totalRewardETH: audit.result.totalRewardETH,
    ethPrice: audit.meta.ethPriceUSD,
    calculatedAt: audit.meta.calculatedAt,
  }
}
