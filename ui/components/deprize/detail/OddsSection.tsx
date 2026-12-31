import dynamic from 'next/dynamic'
import home from '@/components/home/citizen/CitizenHome.module.css'
import p from '../Prize.module.css'

const CHART_HEIGHT = 320

const OddsHistoryChart = dynamic(() => import('@/components/deprize/OddsHistoryChart'), {
  ssr: false,
  loading: () => (
    <div className={p.chartEmpty} style={{ height: CHART_HEIGHT }} role="status">
      Loading the odds…
    </div>
  ),
})

export default function OddsSection(props: {
  numOutcomes: number
  activityLoading: boolean
  activityError?: unknown
  betsLength: number
  history: any
  labels: string[]
  colors: string[]
  domainStartMs?: number
  markers: any
  oddsLoading: boolean
}) {
  if (props.numOutcomes <= 0) return null

  const ethEmpty = !props.activityLoading && !props.activityError && props.betsLength === 0

  return (
    <section aria-labelledby="deprize-odds-heading">
      <div className={p.chartHead}>
        <h2 id="deprize-odds-heading" className={home.title}>
          Chance to win
        </h2>
        <p>{ethEmpty ? 'Starting odds. No bets yet.' : 'Set by ETH bets'}</p>
      </div>
      <OddsHistoryChart
        variant="detail"
        height={CHART_HEIGHT}
        history={props.history}
        labels={props.labels}
        colors={props.colors}
        domainStartMs={props.domainStartMs}
        markers={props.markers}
        loading={props.oddsLoading}
        failed={!!props.activityError}
      />
    </section>
  )
}
