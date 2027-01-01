import CitizenABI from 'const/abis/Citizen.json'
import { CITIZEN_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import { useRouter } from 'next/router'
import { useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import {
  CITIZEN_GATED_ROUTES,
  formatCitizenshipExpiryDate,
} from '@/lib/citizen/citizenSubscription'
import { useReopenRenewalAfterOnramp } from '@/lib/subscription/renewalOnrampResume'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import SiteDialog from '../layout/SiteDialog'
import { SubscriptionModal } from './SubscriptionModal'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './Renewal.module.css'

// Dismissals last for the browser session so the dialog doesn't reappear on
// every navigation — but landing on a citizen-gated route overrides it, since
// there the user is actively reaching for something they've lost.
const DISMISSED_KEY = 'moondao_citizen_renewal_dismissed'

const LOCKED_FEATURES = [
  'Your citizen dashboard',
  'Quests and their rewards',
  'Applying for jobs',
  'Citizen prices in the marketplace',
  'Submitting contributions for rewards',
]

function wasDismissed() {
  try {
    return Boolean(sessionStorage.getItem(DISMISSED_KEY))
  } catch {
    return false
  }
}

/**
 * Global renewal prompt for citizens whose subscription has lapsed. Mounted
 * once in Layout; any page can bring it up with `openRenewalModal()`.
 */
export default function CitizenExpiredModal() {
  const router = useRouter()
  const {
    expiredCitizen,
    isExpired,
    subscriptionExpiresAt,
    isRenewalModalOpen,
    openRenewalModal,
    closeRenewalModal,
  } = useContext(CitizenContext)

  const [isRenewing, setIsRenewing] = useState(false)

  const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const citizenContract = useContract({
    address: CITIZEN_ADDRESSES[chainSlug],
    chain: DEFAULT_CHAIN_V5,
    abi: CitizenABI as any,
  })

  useEffect(() => {
    if (!isExpired) return

    if (CITIZEN_GATED_ROUTES.includes(router.pathname)) {
      openRenewalModal()
      return
    }

    if (wasDismissed()) return
    openRenewalModal()
  }, [isExpired, router.pathname, openRenewalModal])

  useReopenRenewalAfterOnramp(
    {
      type: 'citizen',
      tokenId: expiredCitizen?.metadata?.id ?? expiredCitizen?.id,
      enabled: Boolean(expiredCitizen),
    },
    () => {
      openRenewalModal()
      setIsRenewing(true)
    }
  )

  function dismiss() {
    try {
      sessionStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Private browsing — the dialog just reappears on the next navigation.
    }
    setIsRenewing(false)
    closeRenewalModal()
  }

  if (!isRenewalModalOpen || !expiredCitizen) return null

  if (isRenewing) {
    return (
      <SubscriptionModal
        selectedChain={DEFAULT_CHAIN_V5}
        setEnabled={dismiss}
        nft={expiredCitizen}
        subscriptionContract={citizenContract}
        validPass={false}
        expiresAt={subscriptionExpiresAt}
        type="citizen"
      />
    )
  }

  const ended = subscriptionExpiresAt ? formatCitizenshipExpiryDate(subscriptionExpiresAt) : null

  return (
    <SiteDialog
      id="citizen-expired-modal"
      title="Your citizenship has expired"
      onClose={dismiss}
      footer={
        <div className={form.actions}>
          <button
            type="button"
            data-testid="renew-citizenship-button"
            onClick={() => setIsRenewing(true)}
            className={home.button}
          >
            Extend citizenship
          </button>
          <button
            type="button"
            data-testid="dismiss-renewal-button"
            onClick={dismiss}
            className={home.ghost}
          >
            Not now
          </button>
        </div>
      }
    >
      <div data-testid="citizen-expired-content">
        <p className={styles.text}>
          {ended ? `It ended on ${ended}. ` : ''}Extend it to get these back:
        </p>
        <ul className={styles.locked}>
          {LOCKED_FEATURES.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </div>
    </SiteDialog>
  )
}
