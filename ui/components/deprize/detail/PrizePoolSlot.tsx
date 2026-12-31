import { useRouter } from 'next/router'
import { useEffect, useRef, useState } from 'react'
import type { Chain } from 'thirdweb'
import useOnrampJWT from '@/lib/coinbase/useOnrampJWT'
import { deprizePrefixedHref } from '@/lib/deprize/competitions'
import {
  DEPRIZE_FUND_ENABLED,
  DEPRIZE_PATRONS_ENABLED,
  PATRONS_PENDING_TTL_MS,
} from '@/lib/deprize/constants'
import {
  clearPrizeFundingReturn,
  hasPrizeFundingReturn,
  isPrizeFundingReturn,
} from '@/lib/deprize/onrampReturn'
import { usePrizePatrons } from '@/lib/deprize/usePrizePatrons'
import { getChainSlug } from '@/lib/thirdweb/chain'
import DePrizeCallers from '@/components/deprize/DePrizeCallers'
import DePrizeLaunchpadContribute from '@/components/deprize/DePrizeLaunchpadContribute'
import DePrizePatrons from '@/components/deprize/DePrizePatrons'
import EthUsd from '@/components/deprize/EthUsd'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { TOUCH } from './primitives'
import p from '../Prize.module.css'

function PoolFigure({ eth, loading }: { eth?: number | null; loading?: boolean }) {
  if (loading) return <span className={p.pulse} role="img" aria-label="Loading" />
  return <EthUsd eth={eth} prize usdClassName={p.sub} />
}

export default function PrizePoolSlot(props: {
  poolUsd?: number | null
  asOf?: string | null
  poolEth?: number | null
  poolLoading?: boolean
  /** Sum of bets placed into the market (`totalStaked`). Not the prize pool. */
  volumeEth?: number | null
  volumeLoading?: boolean
  deprizeId?: number
  jbProjectId?: number
  prizeTitle?: string
  chain?: Chain
  account?: any
  refreshNonce?: number
  onFunded?: () => void
  labels?: string[]
  bettorAddresses?: readonly string[]
}) {
  const [fundOpen, setFundOpen] = useState(false)
  const [pendingPayer, setPendingPayer] = useState<string | null>(null)

  const patrons = usePrizePatrons({
    deprizeId: props.deprizeId,
    chainId: props.chain?.id,
    jbProjectId: props.jbProjectId,
    refreshNonce: props.refreshNonce,
    enabled: DEPRIZE_PATRONS_ENABLED && props.jbProjectId != null && props.deprizeId != null,
  })

  useEffect(() => {
    if (!pendingPayer) return
    const found = patrons.patrons.some((row) => row.payer === pendingPayer.toLowerCase())
    if (found) {
      setPendingPayer(null)
      return
    }
    const t = setTimeout(() => setPendingPayer(null), PATRONS_PENDING_TTL_MS)
    return () => clearTimeout(t)
  }, [pendingPayer, patrons.patrons])

  const showFund =
    DEPRIZE_FUND_ENABLED && props.jbProjectId != null && props.deprizeId != null && !!props.chain
  const router = useRouter()
  const { clearJWT: clearOnrampJWT } = useOnrampJWT()
  const hasFundingReturn =
    showFund && router.isReady && hasPrizeFundingReturn(router.query, props.jbProjectId)
  const resumeFunding =
    showFund && router.isReady && isPrizeFundingReturn(router.query, props.jbProjectId)
  const dismissedReturnRef = useRef(false)
  useEffect(() => {
    if (!resumeFunding) {
      dismissedReturnRef.current = false
      return
    }
    if (!dismissedReturnRef.current) setFundOpen(true)
  }, [resumeFunding])

  function onFund() {
    // Always open the contribution window. A signed-in session with no
    // thirdweb account used to make this click a no-op.
    setFundOpen(true)
  }

  return (
    <section
      id="deprize-prize-pool"
      aria-labelledby="deprize-prize-pool-heading"
      className={`${p.panel} ${p.section}`}
    >
      <h2 id="deprize-prize-pool-heading" className={p.panelTitle}>
        Prize money
      </h2>
      <dl className={p.pair}>
        <div>
          <dt>Prize pool</dt>
          <dd title={props.asOf ? `Dollar price as of ${props.asOf}` : undefined}>
            <PoolFigure eth={props.poolEth} loading={props.poolLoading} />
          </dd>
        </div>
        <div>
          <dt>Betting volume</dt>
          <dd title="Sum of bets placed into this market. Separate from the prize pool.">
            <PoolFigure eth={props.volumeEth} loading={props.volumeLoading} />
          </dd>
        </div>
      </dl>
      {showFund && (
        <button type="button" className={`${home.ghost} ${p.full} ${TOUCH}`} onClick={onFund}>
          Fund the prize
        </button>
      )}

      {DEPRIZE_PATRONS_ENABLED && (
        <div className={p.panelPart}>
          <DePrizePatrons
            patrons={patrons}
            pendingOwn={Boolean(pendingPayer)}
            chainSlug={props.chain ? getChainSlug(props.chain) : undefined}
          />
        </div>
      )}

      <div className={p.panelPart}>
        <DePrizeCallers
          chainSlug={props.chain ? getChainSlug(props.chain) : 'arbitrum'}
          deprizeId={props.deprizeId}
          labels={props.labels ?? []}
          bettorAddresses={props.bettorAddresses ?? []}
        />
      </div>

      {props.jbProjectId != null && props.chain && props.deprizeId != null && (
        <DePrizeLaunchpadContribute
          key={`${props.chain.id}:${props.jbProjectId}`}
          prizeTitle={props.prizeTitle}
          prizePath={deprizePrefixedHref(getChainSlug(props.chain), props.deprizeId)}
          jbProjectId={props.jbProjectId}
          chainId={props.chain.id}
          open={fundOpen}
          onClose={() => {
            setFundOpen(false)
            if (resumeFunding || hasFundingReturn) {
              dismissedReturnRef.current = true
              clearOnrampJWT()
              void router.replace(clearPrizeFundingReturn(router.asPath), undefined, {
                shallow: true,
                scroll: false,
              })
            }
          }}
          onFunded={() => {
            const payer = props.account?.address
            if (typeof payer === 'string') setPendingPayer(payer.toLowerCase())
            patrons.refresh({ fresh: true })
            props.onFunded?.()
          }}
        />
      )}
    </section>
  )
}
