import { useENS } from '@/lib/utils/hooks/useENS'
import { TOUCH } from '@/components/deprize/detail/primitives'
import p from './Prize.module.css'

function shortAddress(address?: string): string {
  if (!address) return 'this wallet'
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

function WalletLabel(props: { address?: string }) {
  const ens = useENS(props.address, !!props.address)
  const name = ens.data?.name
  if (!props.address) return <>this wallet</>
  if (name && name.toLowerCase() !== props.address.toLowerCase()) {
    return (
      <>
        {name} ({shortAddress(props.address)})
      </>
    )
  }
  return <>{shortAddress(props.address)}</>
}

export default function CitizenPredictNotice(props: {
  loading: boolean
  isCitizen: boolean
  lookupFailed: boolean
  expired: boolean
  linkedCitizenAddress?: string
  chainLabel: string
  canSwitch: boolean
  onSwitch: () => void
  onConnectLinked: () => void
  onRetry: () => void
}) {
  if (props.isCitizen) return null

  if (props.loading) {
    return <p role="status">Checking your Citizen…</p>
  }

  if (props.expired) {
    return (
      <p className={`${p.notice} ${p.warn}`}>
        {props.linkedCitizenAddress ? (
          <>
            The Citizen on <WalletLabel address={props.linkedCitizenAddress} /> has lapsed.
          </>
        ) : (
          <>Your Citizen on {props.chainLabel} has lapsed.</>
        )}
      </p>
    )
  }

  if (props.linkedCitizenAddress) {
    return (
      <div className={`${p.notice} ${p.noticeRow}`}>
        <p>
          Your Citizen is on <WalletLabel address={props.linkedCitizenAddress} />
        </p>
        <button
          type="button"
          onClick={props.canSwitch ? props.onSwitch : props.onConnectLinked}
          className={`${p.small} ${TOUCH}`}
        >
          {props.canSwitch ? 'Switch to that wallet' : 'Connect that wallet'}
        </button>
      </div>
    )
  }

  if (props.lookupFailed) {
    return (
      <div className={`${p.notice} ${p.noticeRow}`}>
        <p>We couldn&apos;t check your Citizen on {props.chainLabel}.</p>
        <button type="button" onClick={props.onRetry} className={`${p.small} ${TOUCH}`}>
          Try again
        </button>
      </div>
    )
  }

  return null
}
