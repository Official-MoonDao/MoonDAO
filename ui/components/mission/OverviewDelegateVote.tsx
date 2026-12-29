import confetti from 'canvas-confetti'
import VotesTableABI from 'const/abis/Votes.json'
import {
  CITIZEN_TABLE_NAMES,
  OVERVIEW_DELEGATION_VOTE_ID,
  TABLELAND_ENDPOINT,
  VOTES_TABLE_ADDRESSES,
  VOTES_TABLE_NAMES,
} from 'const/config'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { sendOnchainNotification } from '@/lib/notifications/sendOnchainNotification'
import { applyOptimisticUpdate } from '@/lib/overview-delegate/leaderboard'
import type { LeaderboardEntry } from '@/lib/overview-delegate/leaderboard'
import { arbitrum } from '@/lib/rpc/chains'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import useWatchTokenBalance from '@/lib/tokens/hooks/useWatchTokenBalance'
import { useActiveAccount } from '@/lib/wallet/hooks'
import DirectoryImage from '@/components/directory/DirectoryImage'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'
import styles from './Mission.module.css'

type Citizen = {
  id: string
  name: string
  owner: string
  image?: string
  displayName: string
}

type OverviewDelegateProps = {
  leaderboard: LeaderboardEntry[]
  tokenAddress: string
  /** Opens the contribution form. Missing once the mission stops taking money. */
  onContribute?: () => void
}

export default function OverviewDelegateVote({
  leaderboard,
  tokenAddress,
  onContribute,
}: OverviewDelegateProps) {
  const router = useRouter()
  const overviewChain = arbitrum
  const overviewChainSlug = getChainSlug(overviewChain)
  const account = useActiveAccount()
  const userAddress = account?.address

  const userBalance = useWatchTokenBalance(overviewChain, tokenAddress)

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Citizen[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const [selectedCitizen, setSelectedCitizen] = useState<Citizen | null>(null)
  const chosenRef = useRef<HTMLParagraphElement>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [hasExistingDelegation, setHasExistingDelegation] = useState(false)
  const [previousDelegation, setPreviousDelegation] = useState<{
    delegatee: string
    amount: number
    citizenName?: string
    citizenImage?: string
    citizenId?: string | number
  } | null>(null)
  const [displayLeaderboard, setDisplayLeaderboard] = useState(leaderboard)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setDisplayLeaderboard(leaderboard)
  }, [leaderboard])

  // Overlay the connected user's *live* $OVERVIEW balance onto the leaderboard
  // entry of the citizen they've delegated to. Without this, when the
  // server-side balance fetch in `fetchOverviewLeaderboard` either fails or
  // is served from a stale `getStaticProps` cache (revalidate: 60), we fall
  // back to the originally-stored delegation amount — which is whatever the
  // user had when they first backed someone. Users who have since earned
  // more $OVERVIEW therefore see their delegated total stuck at the old
  // value until they successfully re-submit.
  //
  // We only adjust the entry if the server total looks *stale* relative to
  // the user's live balance. If the server already knows about the larger
  // balance (entry total >= live balance), we leave it alone to avoid the
  // double-count case where server had fresh data and we'd add the delta on
  // top of an already-correct number.
  const visibleLeaderboard = useMemo(() => {
    if (
      !userAddress ||
      !previousDelegation ||
      userBalance == null ||
      !Number.isFinite(userBalance) ||
      userBalance <= 0
    ) {
      return displayLeaderboard
    }
    const targetAddr = previousDelegation.delegatee.toLowerCase()
    const liveAmount = Math.floor(userBalance)
    const storedAmount = previousDelegation.amount
    let touched = false
    const overlaid = displayLeaderboard.map((entry) => {
      if (entry.delegateeAddress.toLowerCase() !== targetAddr) return entry
      // Server total already reflects (at least) the user's current balance —
      // assume it's fresh and leave it alone. This avoids inflating the
      // number when ISR happened to revalidate after the user's balance bump.
      if (entry.totalDelegated >= liveAmount) return entry
      // Server total < live balance => server is stale (likely fell back to
      // stored amount). Swap the user's stored portion for the live balance.
      const userServerContribution = Math.min(entry.totalDelegated, storedAmount)
      const adjusted = entry.totalDelegated - userServerContribution + liveAmount
      if (adjusted === entry.totalDelegated) return entry
      touched = true
      return { ...entry, totalDelegated: Math.max(0, adjusted) }
    })
    if (!touched) return displayLeaderboard
    return [...overlaid].sort((a, b) => b.totalDelegated - a.totalDelegated)
  }, [displayLeaderboard, previousDelegation, userBalance, userAddress])

  const votesContract = useContract({
    address: VOTES_TABLE_ADDRESSES[overviewChainSlug],
    chain: overviewChain,
    abi: VotesTableABI.abi as any,
  })

  const votesTableName = VOTES_TABLE_NAMES[overviewChainSlug]

  useEffect(() => {
    if (!userAddress || !votesTableName) return
    const checkExisting = async () => {
      try {
        const stmt = `SELECT * FROM ${votesTableName} WHERE voteId = ${OVERVIEW_DELEGATION_VOTE_ID} AND address = '${userAddress.toLowerCase()}'`
        // Use the env-aware Tableland endpoint (testnets vs mainnet). The
        // hardcoded `tableland.network` URL silently 404s the row on testnet,
        // which falsely sets `hasExistingDelegation = false` and routes the
        // submit to `insertIntoTable` — that then reverts due to the
        // `unique(address, voteId)` constraint and the user gets the generic
        // "Failed to submit delegation" toast on every re-back.
        const res = await fetch(`${TABLELAND_ENDPOINT}?statement=${encodeURIComponent(stmt)}`)
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data) && data.length > 0) {
            setHasExistingDelegation(true)
            try {
              const vote =
                typeof data[0].vote === 'string' ? JSON.parse(data[0].vote) : data[0].vote
              const entries = Object.entries(vote)
              if (entries.length > 0) {
                const [delegatee, amount] = entries[0]
                const delegateeLower = delegatee.toLowerCase()

                const match = leaderboard.find(
                  (e) => e.delegateeAddress.toLowerCase() === delegateeLower
                )

                let citizenName: string | undefined
                let citizenImage: string | undefined
                let citizenId: string | number | undefined

                if (match) {
                  citizenName = match.citizenName
                  citizenImage = match.citizenImage
                  citizenId = match.citizenId
                } else {
                  try {
                    const citizenTableName = CITIZEN_TABLE_NAMES[overviewChainSlug]
                    if (citizenTableName) {
                      const citizenStmt = `SELECT id, name, image FROM ${citizenTableName} WHERE LOWER(owner) = '${delegateeLower}'`
                      const citizenRes = await fetch(
                        `${TABLELAND_ENDPOINT}?statement=${encodeURIComponent(citizenStmt)}`
                      )
                      if (citizenRes.ok) {
                        const citizenData = await citizenRes.json()
                        if (Array.isArray(citizenData) && citizenData.length > 0) {
                          citizenName = citizenData[0].name
                          citizenImage = citizenData[0].image
                          citizenId = citizenData[0].id
                        }
                      }
                    }
                  } catch {}
                }

                setPreviousDelegation({
                  delegatee: delegateeLower,
                  amount: Number(amount) || 0,
                  citizenName,
                  citizenImage,
                  citizenId,
                })
              }
            } catch {}
          } else {
            setHasExistingDelegation(false)
          }
        }
      } catch {
        setHasExistingDelegation(false)
      }
    }
    checkExisting()
  }, [userAddress, votesTableName, leaderboard, overviewChainSlug])

  // Citizen search
  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    setSelectedCitizen(null)
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)
    searchTimeoutRef.current = setTimeout(async () => {
      const isNumeric = /^\d+$/.test(value.trim())
      if (!isNumeric && value.length < 2) {
        setSearchResults([])
        setShowDropdown(false)
        return
      }
      if (!value.trim()) {
        setSearchResults([])
        setShowDropdown(false)
        return
      }
      setIsSearching(true)
      try {
        const res = await fetch(
          `/api/citizens/search?q=${encodeURIComponent(value)}&chain=arbitrum`
        )
        const data = await res.json()
        if (res.ok) {
          setSearchResults(data.citizens || [])
          setShowDropdown(true)
        } else {
          setSearchResults([])
          setShowDropdown(false)
        }
      } catch {
        setSearchResults([])
        setShowDropdown(false)
      } finally {
        setIsSearching(false)
      }
    }, 300)
  }

  const handleCitizenSelect = (citizen: Citizen) => {
    setSelectedCitizen(citizen)
    setSearchQuery(citizen.displayName)
    setShowDropdown(false)
  }

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)
    }
  }, [])

  const handleSubmit = async () => {
    if (!account) return
    if (!selectedCitizen) {
      toast.error('Please select a citizen.', { style: toastStyle })
      return
    }
    // Defensive: callers below feed `delegateAmount` straight into the
    // Tableland mutate calldata, and any non-finite balance (NaN/Infinity —
    // possible if `useWatchTokenBalance` hasn't resolved yet, or if a wallet
    // RPC blip leaves the displayValue unparseable) propagates into ethers
    // v5's `BigNumber.from(NaN)` deep inside the Privy signer, surfacing as
    // the cryptic "invalid BigNumber string (value=\"NaN\")" toast. Reject
    // here with copy the user can act on instead of bouncing them to the
    // generic catch-all.
    if (userBalance == null || !Number.isFinite(userBalance) || userBalance <= 0) {
      toast.error(
        userBalance == null || !Number.isFinite(userBalance)
          ? 'Your $OVERVIEW balance is still loading. Please wait a moment and try again.'
          : 'You have no $OVERVIEW tokens to delegate.',
        { style: toastStyle }
      )
      return
    }
    // The contract call uses the connected citizen's owner address as the
    // JSON key. If the search result somehow yielded a malformed/empty owner
    // we'd write garbage into Tableland (and the leaderboard would never
    // attribute the vote). Validate up-front so the user gets a clear error.
    const ownerLower = selectedCitizen.owner?.toLowerCase?.() ?? ''
    if (!/^0x[a-f0-9]{40}$/.test(ownerLower)) {
      toast.error('Selected citizen has an invalid wallet address.', {
        style: toastStyle,
      })
      return
    }
    if (!votesContract) {
      toast.error('Voting contract is not ready yet. Please wait a moment and try again.', {
        style: toastStyle,
      })
      return
    }

    const delegateAmount = Math.floor(userBalance)
    if (!Number.isFinite(delegateAmount) || delegateAmount <= 0) {
      toast.error('You do not have enough $OVERVIEW tokens to delegate.', {
        style: toastStyle,
      })
      return
    }
    setIsSubmitting(true)
    const vote = JSON.stringify({ [selectedCitizen.owner]: delegateAmount })

    try {
      // Re-check existence right before submitting. The initial check from
      // mount can be stale (race after a previous vote landed, or the user
      // hopped wallets). Picking the wrong method causes the Tableland mutate
      // to fail server-side: insertIntoTable on an existing (address,voteId)
      // pair violates the unique constraint, and updateTableCol when no row
      // exists silently no-ops. Either way the user sees the generic
      // "Failed to submit delegation" error.
      let existsNow = hasExistingDelegation
      try {
        const stmt = `SELECT id FROM ${votesTableName} WHERE voteId = ${OVERVIEW_DELEGATION_VOTE_ID} AND address = '${userAddress!.toLowerCase()}'`
        const res = await fetch(`${TABLELAND_ENDPOINT}?statement=${encodeURIComponent(stmt)}`)
        if (res.ok) {
          const data = await res.json()
          existsNow = Array.isArray(data) && data.length > 0
        }
      } catch (lookupErr) {
        console.warn(
          '[overview-vote] pre-submit existence check failed; falling back to cached value',
          lookupErr
        )
      }

      const method = existsNow ? 'updateTableCol' : 'insertIntoTable'
      const tx = prepareContractCall({
        contract: votesContract,
        method: method as string,
        params: [OVERVIEW_DELEGATION_VOTE_ID, vote],
      })
      const receipt: any = await sendAndConfirmTransaction({ transaction: tx, account })
      setHasExistingDelegation(true)

      // Fire-and-forget Discord notification via the shared helper, which
      // handles the Privy Bearer header (the notification API's
      // `authMiddleware` 401s without it for Privy-only sessions) and the
      // bounded retry loop for transient network / 5xx blips.
      void sendOnchainNotification(
        '/api/overview/leaderboard-notification',
        {
          txHash: receipt?.transactionHash,
          delegateeAddress: selectedCitizen.owner,
        },
        { label: 'leaderboard-notification' }
      )

      confetti({
        particleCount: 150,
        spread: 100,
        origin: { y: 0.6 },
        shapes: ['circle', 'star'],
        colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
      })
      toast.success('Delegation successful! Votes assigned to selected citizen.', {
        style: toastStyle,
      })

      const updatedLeaderboard = applyOptimisticUpdate(
        displayLeaderboard,
        {
          delegateeAddress: selectedCitizen.owner.toLowerCase(),
          citizenId: selectedCitizen.id,
          citizenName: selectedCitizen.name || selectedCitizen.displayName,
          citizenImage: selectedCitizen.image,
          amount: delegateAmount,
        },
        previousDelegation,
        hasExistingDelegation
      )
      setDisplayLeaderboard(updatedLeaderboard)

      setPreviousDelegation({
        delegatee: selectedCitizen.owner.toLowerCase(),
        amount: delegateAmount,
        citizenName: selectedCitizen.name || selectedCitizen.displayName,
        citizenImage: selectedCitizen.image,
        citizenId: selectedCitizen.id,
      })

      // Poll for real data in background. Mission pages use getServerSideProps
      // (not ISR), so on-demand `/api/revalidate` cannot invalidate them —
      // soft-refresh the current route so GSSP re-runs after Tableland indexes.
      setIsRefreshing(true)
      const pollForUpdate = async (retries = 5) => {
        for (let i = 0; i < retries; i++) {
          await new Promise((r) => setTimeout(r, 4000 + i * 2000))
          try {
            await router.replace(router.asPath)
            break
          } catch {}
        }
        setIsRefreshing(false)
      }
      pollForUpdate()
    } catch (error: any) {
      console.error('Error submitting delegation:', error)
      // Pull a useful message out of whatever shape the error happens to be
      // in (thirdweb v5 errors, viem-style errors, plain Error, etc.) so the
      // toast actually tells the user *why* the submit failed instead of
      // hiding everything behind a generic retry message.
      const rawMessage: string =
        error?.shortMessage ||
        error?.cause?.shortMessage ||
        error?.cause?.message ||
        error?.message ||
        ''
      const lower = rawMessage.toLowerCase()

      let toastMessage = 'Failed to submit delegation. Please try again.'
      if (
        lower.includes('user rejected') ||
        lower.includes('user denied') ||
        lower.includes('rejected the request') ||
        lower.includes('action_rejected')
      ) {
        toastMessage = 'Transaction cancelled in your wallet.'
      } else if (lower.includes('insufficient funds') || lower.includes('insufficient balance')) {
        toastMessage =
          'Not enough ETH on Arbitrum to cover gas. Add a small amount of ETH to your wallet on Arbitrum and try again.'
      } else if (
        lower.includes('chain') &&
        (lower.includes('mismatch') || lower.includes('switch'))
      ) {
        toastMessage = 'Wallet is on the wrong network. Please switch to Arbitrum and try again.'
      } else if (
        // ethers v5 surface for "BigNumber.from(NaN)" — almost always means
        // a numeric tx field (gas price / nonce / chain id) was missing or
        // unparseable from the wallet's RPC response. The user can't fix
        // the underlying ethers internals, but reconnecting / refreshing
        // forces a fresh signer + provider hand-shake which clears it.
        lower.includes('invalid bignumber') ||
        lower.includes('value="nan"') ||
        lower.includes("value='nan'")
      ) {
        toastMessage =
          'Your wallet returned an unexpected value. Please refresh the page (or disconnect + reconnect your wallet) and try again.'
      } else if (rawMessage) {
        toastMessage = `Failed to submit delegation: ${rawMessage.slice(0, 160)}`
      }

      toast.error(toastMessage, { style: toastStyle, duration: 8000 })
    } finally {
      setIsSubmitting(false)
    }
  }

  const fromParam = router?.query?.from
  const missionIdParam = router?.query?.missionId
  const from = Array.isArray(fromParam) ? fromParam[0] : fromParam
  const missionId = Array.isArray(missionIdParam)
    ? missionIdParam[0]
    : (missionIdParam as string | undefined)
  const fromMission = from === 'mission'
  const isOverviewMission = missionId === '4'

  const citizenHref = (name: string | undefined, id: string | number) =>
    `/citizen/${name ? generatePrettyLinkWithId(name, String(id)) : id}`
  const tokens = (amount: number) => amount.toLocaleString('en-US', { maximumFractionDigits: 2 })
  const balanceKnown = userBalance != null && Number.isFinite(userBalance)

  // The form can be far from the row that was tapped, so bring it back into view
  // and move focus there: a screen reader then reads who was chosen.
  const backFromList = (entry: LeaderboardEntry) => {
    const name = entry.citizenName || `Citizen #${entry.citizenId}`
    handleCitizenSelect({
      id: String(entry.citizenId),
      name,
      owner: entry.delegateeAddress,
      image: entry.citizenImage,
      displayName: name,
    })
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const form = document.getElementById('back-a-candidate')
    form?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
    // The line that names them is only on the page after this render.
    requestAnimationFrame(() => chosenRef.current?.focus({ preventScroll: true }))
  }

  return (
    <div className={styles.vote}>
      <div id="back-a-candidate" className={styles.voteForm}>
        {fromMission && isOverviewMission && (
          <p className={styles.notice} role="status">
            <strong>You contributed.</strong> Now choose who your $OVERVIEW should support.
          </p>
        )}

        <div className={styles.panel}>
          <div>
            <h2 className={home.title}>Back a Candidate</h2>
            <p className={styles.fieldNote}>
              Pledge your $OVERVIEW to one candidate. Your tokens stay in your wallet, only your
              voting power is recorded. You can change your vote until voting ends.
            </p>
          </div>

          <p className={styles.line}>
            <span>Your $OVERVIEW</span>
            <strong>
              {!userAddress
                ? 'Sign in to view'
                : balanceKnown
                ? tokens(userBalance as number)
                : 'Loading…'}
            </strong>
          </p>

          {previousDelegation && (
            <div className={styles.line}>
              <span>You back now</span>
              <strong>
                {previousDelegation.citizenName && previousDelegation.citizenId ? (
                  <Link
                    href={citizenHref(previousDelegation.citizenName, previousDelegation.citizenId)}
                    className={styles.inlineLink}
                  >
                    {previousDelegation.citizenName}
                  </Link>
                ) : (
                  previousDelegation.citizenName ||
                  `${previousDelegation.delegatee.slice(0, 6)}…${previousDelegation.delegatee.slice(
                    -4
                  )}`
                )}
              </strong>
            </div>
          )}

          <div className={styles.finder} ref={dropdownRef}>
            <label htmlFor="candidate-search" className={styles.label}>
              Find a citizen
            </label>
            <input
              id="candidate-search"
              type="search"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Name or citizen number"
              className={styles.field}
            />
            {isSearching && (
              <p className={styles.fieldNote} role="status">
                Searching…
              </p>
            )}
            {showDropdown && searchResults.length > 0 && (
              <ul className={styles.results}>
                {searchResults.map((citizen) => (
                  <li key={citizen.id}>
                    <button type="button" onClick={() => handleCitizenSelect(citizen)}>
                      <strong>{citizen.displayName}</strong>
                      <span>
                        {citizen.owner?.slice(0, 6)}…{citizen.owner?.slice(-4)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {showDropdown &&
              searchResults.length === 0 &&
              searchQuery.trim().length >= 2 &&
              !isSearching && (
                <p className={styles.fieldNote} role="status">
                  No citizen found by that name.
                </p>
              )}
          </div>

          {selectedCitizen && (
            <p ref={chosenRef} tabIndex={-1} className={`${styles.line} ${styles.chosen}`}>
              <span>
                Chosen: <strong>{selectedCitizen.displayName}</strong>
              </span>
              <button
                type="button"
                className={styles.small}
                onClick={() => {
                  setSelectedCitizen(null)
                  setSearchQuery('')
                }}
              >
                Clear
              </button>
            </p>
          )}

          <PrivyWeb3Button
            label={isSubmitting ? 'Submitting...' : 'Back This Candidate'}
            action={handleSubmit}
            requiredChain={overviewChain}
            isDisabled={isSubmitting || !selectedCitizen || !userBalance || userBalance <= 0}
            noGradient
            noPadding
            className={`${home.button} ${styles.action}`}
          />

          {userAddress && balanceKnown && (userBalance as number) <= 0 && (
            <p className={styles.fieldNote}>
              You have no $OVERVIEW yet.
              {onContribute && ' Contributing to the mission gets you some.'}
            </p>
          )}
          {onContribute && userAddress && balanceKnown && (userBalance as number) <= 0 && (
            <button type="button" className={home.ghost} onClick={onContribute}>
              Contribute
            </button>
          )}
        </div>
      </div>

      <section className={styles.voteList} aria-label="Leaderboard">
        <div className={styles.teamHead}>
          <h2 className={home.title}>Leaderboard</h2>
          {isRefreshing && (
            <p className={styles.when} role="status">
              Updating…
            </p>
          )}
        </div>
        <p className={`${styles.fieldNote} ${styles.sectionTitle}`}>
          The 25 citizens with the most $OVERVIEW behind them go to Round 2.
        </p>

        {visibleLeaderboard.length === 0 ? (
          <p className={styles.notice}>No one has backed a candidate yet. Be the first.</p>
        ) : (
          <ol className={styles.rows}>
            {visibleLeaderboard.map((entry, index) => {
              const name = entry.citizenName || `Citizen #${entry.citizenId}`
              return (
                <li key={entry.delegateeAddress}>
                  {index === 25 && <p className={styles.cutoff}>Round 2 cutoff</p>}
                  <div className={styles.candidate}>
                    <span className={styles.rank}>{index + 1}</span>
                    <span className={styles.avatar}>
                      <DirectoryImage src={entry.citizenImage} name={name} sizes="44px" />
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={citizenHref(entry.citizenName, entry.citizenId)}
                        className={styles.who}
                      >
                        {name}
                      </Link>
                      <p className={styles.what}>
                        {tokens(entry.totalDelegated)} $OVERVIEW from {entry.delegatorCount}{' '}
                        {entry.delegatorCount === 1 ? 'backer' : 'backers'}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={styles.small}
                      aria-label={`Back ${name}`}
                      onClick={() => backFromList(entry)}
                    >
                      Back
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        <div className={styles.section}>
          <h2 className={`${home.title} ${styles.compete}`}>Want to compete?</h2>
          <p className={styles.fieldNote}>
            Only MoonDAO Citizens can be on the leaderboard. Join, then ask your network to back
            you.
          </p>
          <CitizenButton href="/join" variant="link">
            Become a citizen
          </CitizenButton>
        </div>
      </section>
    </div>
  )
}
