import dynamic from 'next/dynamic'
import type { DePrizeState } from '@/lib/deprize/constants'

const DePrizeAdminPanel = dynamic(() => import('@/components/deprize/DePrizeAdminPanel'), {
  ssr: false,
})

export default function AdminSection(props: {
  deprizeId: number
  chain: any
  account: any
  state: DePrizeState
  teamIds: readonly bigint[]
  cancellationPending: boolean
  marketAddress?: string
  numOutcomes: number
  stage?: number
  resolved: boolean
  marketFeesWei?: bigint
  jbProjectId?: bigint
  onDone: () => void
}) {
  return (
    <DePrizeAdminPanel
      deprizeId={props.deprizeId}
      chain={props.chain}
      account={props.account}
      state={props.state}
      teamIds={props.teamIds}
      cancellationPending={props.cancellationPending}
      marketAddress={props.marketAddress}
      numOutcomes={props.numOutcomes}
      stage={props.stage}
      resolved={props.resolved}
      marketFeesWei={props.marketFeesWei}
      jbProjectId={props.jbProjectId}
      onDone={props.onDone}
    />
  )
}
