import confetti from 'canvas-confetti'
import DistributionTableABI from 'const/abis/DistributionTable.json'
import ProposalsABI from 'const/abis/Proposals.json'
import {
  DEFAULT_CHAIN_V5,
  DISTRIBUTION_TABLE_ADDRESSES,
  DISTRIBUTION_TABLE_NAMES,
  PROPOSALS_ADDRESSES,
  PROPOSALS_TABLE_NAMES,
  ARBITRUM_ASSETS_URL,
  POLYGON_ASSETS_URL,
  BASE_ASSETS_URL,
  USD_BUDGET,
  ANNOUNCE_PROJECT_BUDGET,
  RETRO_PAYOUT_TOKEN,
  RETRO_ETH_BUDGET,
  RETRO_USD_BUDGET,
  PROJECT_CYCLE,
} from 'const/config'
import type { ProjectCyclePhase } from 'const/config'
import useStakedEth from 'lib/utils/hooks/useStakedEth'
import lodashIsEqual from 'lodash/isEqual'
import lodashSum from 'lodash/sum'
import { useRouter } from 'next/router'
import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, readContract, sendTransaction, waitForReceipt } from 'thirdweb'
import { useCitizens } from '@/lib/citizen/useCitizen'
import { useAssets } from '@/lib/dashboard/hooks'
import { fetchProposalJsonCached } from '@/lib/ipfs/fetchProposalJsonCached'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { sendOnchainNotification } from '@/lib/notifications/sendOnchainNotification'
import { wasCompleted } from '@/lib/project/projectListing'
import { Project } from '@/lib/project/useProjectData'
import { formatMooney, formatReward, formatUsd } from '@/lib/project/voteAmounts'
import { getProposalCycle, getRetroCohort, shiftQuarter } from '@/lib/projectCycle/cycleQuarters'
import { visibleCycleProposals } from '@/lib/proposals/visibleCycleProposals'
import { ethereum } from '@/lib/rpc/chains'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import useWindowSize from '@/lib/team/use-window-size'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useTotalVP, useTotalVPs } from '@/lib/tokens/hooks/useTotalVP'
import { isRewardsCycle } from '@/lib/utils/dates'
import { getBudget, getPayouts, computeRewardPercentages } from '@/lib/utils/rewards'
import { useActiveAccount } from '@/lib/wallet/hooks'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectoryShell from '@/components/directory/DirectoryShell'
import Segmented from '@/components/directory/Segmented'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import SiteDialog from '@/components/layout/SiteDialog'
import MemberVoteResults from '@/components/nance/MemberVoteResults'
import ProjectSystemFlow from '@/components/nance/ProjectSystemFlow'
import RetroactiveResults from '@/components/nance/RetroactiveResults'
import OperatorPanel from '@/components/operator/OperatorPanel'
import PastProjects from '@/components/project/PastProjects'
import ProjectCard from '@/components/project/ProjectCard'
import ProjectList from '@/components/project/ProjectList'
import styles from '@/components/project/ProjectList.module.css'
import vote from '@/components/project/ProjectVote.module.css'
import VotePanel from '@/components/project/VotePanel'

/** "MDP-1, MDP-2 and MDP-3" */
const listOf = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/** The shares given to projects that are still in the round. */
const totalOf = (shares: Record<string, number>, valid: Set<string>) =>
  lodashSum(
    Object.entries(shares)
      .filter(([id]) => valid.has(id))
      .map(([, share]) => share)
  )

const PROJECT_TABS = ['proposals', 'active', 'retroactive', 'past'] as const
type ProjectTab = (typeof PROJECT_TABS)[number]

export type Distribution = {
  year: number
  quarter: number
  address: string
  distribution: { [key: string]: number }
}

export type ProjectRewardsProps = {
  proposals: Project[]
  currentProjects: Project[]
  pastProjects: Project[]
  distributions: Distribution[]
  proposalAllocations?: Distribution[]
  refreshRewards: () => void
  // Live cycle phase resolved server-side (getStaticProps) so the initial
  // render matches the operator's live phase override. Falls back to the
  // PROJECT_CYCLE.phase default when not provided.
  initialLivePhase?: ProjectCyclePhase
  // Whether Member Vote distribute/submit UI is open (live KV override when
  // set by Advance Phase, else PROJECT_CYCLE.memberVoteSubmissionsOpen).
  initialMemberVoteSubmissionsOpen?: boolean
  // The project table couldn't be read, so the empty lists mean nothing.
  loadFailed?: boolean
}

// The `distribution` column on both Tableland tables is stored via
// `json(...)` in the smart contract. Depending on the read path (SDK vs
// gateway / which validator returns the row first) it can come back as a
// parsed object OR as a raw JSON string. Treat both shapes as valid so a
// previously-submitted distribution always pre-populates correctly.
function parseDistribution(raw: any): Record<string, number> {
  if (!raw) return {}
  if (typeof raw === 'object') {
    return raw as Record<string, number>
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

// Hit the Tableland API to verify whether the connected wallet already has a
// row for the given (quarter, year) — used right before submitting so we can
// pick `insertIntoTable` vs `updateTableCol` based on the actual on-chain
// table state rather than the (potentially stale) `getStaticProps` cache.
//
// Returns:
//   true  → row exists, must use updateTableCol
//   false → no row, must use insertIntoTable
//   null  → query failed; caller should fall back to its cached flag
async function fetchExistingRowExists(
  tableName: string | undefined,
  quarter: number,
  year: number,
  address: string
): Promise<boolean | null> {
  if (!tableName || !address) return null
  try {
    const lower = address.toLowerCase()
    const statement = `SELECT id FROM ${tableName} WHERE quarter = ${quarter} AND year = ${year} AND address = '${lower}' LIMIT 1`
    // Cache-bust the API so we never hit the 30s CDN cache for this check.
    const url = `/api/tableland/query?statement=${encodeURIComponent(statement)}&_t=${Date.now()}`
    const res = await fetch(url, { cache: 'no-store' })
    if (!res.ok) return null
    const rows = await res.json()
    return Array.isArray(rows) && rows.length > 0
  } catch (err) {
    console.warn('Pre-submit existence check failed:', err)
    return null
  }
}

// Pull a human-readable reason out of a thirdweb / wallet / RPC error so the
// user (and we) can tell why a submission failed instead of always seeing the
// same generic toast.
function formatTxError(error: any): string {
  if (!error) return 'Unknown error.'
  const message: string = typeof error?.message === 'string' ? error.message : String(error)

  if (error?.code === 4001 || /user rejected|user denied|rejected the request/i.test(message)) {
    return 'Transaction was cancelled in your wallet.'
  }

  if (/insufficient funds/i.test(message)) {
    return 'Insufficient funds to cover gas. Please top up and try again.'
  }

  if (/nonce too low|replacement transaction underpriced/i.test(message)) {
    return 'Wallet nonce mismatch — refresh the page and try again.'
  }

  const revertReason: string | undefined =
    error?.reason ||
    error?.shortMessage ||
    error?.cause?.shortMessage ||
    error?.cause?.reason ||
    (typeof error?.data?.message === 'string' ? error.data.message : undefined)
  if (revertReason && typeof revertReason === 'string') {
    return `Transaction reverted: ${revertReason}`
  }

  if (/timeout|timed out|took too long/i.test(message)) {
    return 'Transaction timed out waiting for confirmation. Check your wallet for status.'
  }

  if (/fetch failed|network request failed|network error/i.test(message)) {
    return 'Network error while submitting. Please try again.'
  }

  // "block not found" / "transaction not found" come from the receipt-side
  // RPC being behind the chain head. The transaction was almost certainly
  // broadcast successfully — the user just needs to give the indexer a
  // moment and retry.
  if (/block not found|transaction not found|receipt not found/i.test(message)) {
    return "Couldn't confirm your transaction yet — the network is catching up. Check your wallet for the tx hash; if it shows confirmed, refresh in a moment. Otherwise, try submitting again."
  }

  return message.length > 240 ? `${message.slice(0, 240)}…` : message
}

// Send the prepared transaction once, then poll for its receipt with a few
// retries so a flaky RPC during the *confirmation* step doesn't make the user
// re-sign and double-broadcast. We never re-send the transaction itself —
// once `sendTransaction` returns a hash, the tx is in the mempool and we
// only retry the receipt fetch.
//
// The "block not found" / "transaction not found" failure modes happen when
// a load-balanced RPC routes the receipt lookup to a node that hasn't yet
// indexed the block the tx landed in. Those are transient and *expected*
// on Arbitrum-style fast chains — we treat them as retryable and back off
// generously rather than bailing after a couple of seconds.
async function sendTxAndWaitWithRetry({
  transaction,
  account,
  chain,
  client,
  receiptAttempts = 6,
}: {
  transaction: any
  account: any
  chain: any
  client: any
  receiptAttempts?: number
}) {
  const sent = await sendTransaction({ transaction, account })
  const transactionHash = sent.transactionHash

  // Backoff schedule (ms) — retry indexer-lag errors generously. Total
  // patience: ~3 + 5 + 8 + 13 + 21 = ~50s before we surface the error.
  const backoff = [3000, 5000, 8000, 13000, 21000]

  let lastError: unknown
  for (let attempt = 0; attempt < receiptAttempts; attempt++) {
    try {
      const receipt = await waitForReceipt({
        client,
        chain,
        transactionHash,
      })
      return receipt
    } catch (err: any) {
      lastError = err
      const msg: string = typeof err?.message === 'string' ? err.message : String(err ?? '')
      const isIndexerLag =
        /block not found|transaction not found|receipt not found|could not be found/i.test(msg)

      if (attempt >= receiptAttempts - 1) break

      const wait = backoff[Math.min(attempt, backoff.length - 1)]
      // Log so this is debuggable in the console, but don't toast: the
      // user is still in the loading state and we expect to recover.
      if (isIndexerLag) {
        console.warn(
          `Receipt lookup lagging (attempt ${
            attempt + 1
          }/${receiptAttempts}) for tx ${transactionHash} — retrying in ${wait}ms`
        )
      } else {
        console.warn(
          `waitForReceipt failed (attempt ${
            attempt + 1
          }/${receiptAttempts}) for tx ${transactionHash}: ${msg} — retrying in ${wait}ms`
        )
      }
      await new Promise((r) => setTimeout(r, wait))
    }
  }
  throw lastError
}

// Helper function to format large numbers for mobile display
export function ProjectRewards({
  proposals,
  currentProjects,
  pastProjects,
  distributions,
  proposalAllocations,
  refreshRewards,
  initialLivePhase,
  initialMemberVoteSubmissionsOpen,
  loadFailed = false,
}: ProjectRewardsProps) {
  const router = useRouter()

  const chain = DEFAULT_CHAIN_V5
  const { isMobile } = useWindowSize()
  const chainSlug = getChainSlug(chain)
  const account = useActiveAccount()
  const userAddress = account?.address

  // Live cycle phase. Seeded from the value resolved server-side in
  // getStaticProps (so the pre-rendered HTML matches), then polled from
  // /api/operator/phase-status so an operator "Advance Phase" click
  // propagates to every visitor without a redeploy. Retroactive rewards run
  // concurrently with the Member Vote, so `member` drives both.
  const [livePhase, setLivePhase] = useState<ProjectCyclePhase>(
    initialLivePhase ?? PROJECT_CYCLE.phase
  )
  const isSenateVote = livePhase === 'senate'
  const isMemberVote = livePhase === 'member'
  const [rewardVotingActive, setRewardVotingActive] = useState(livePhase === 'member')
  // Member-vote submissions are gated separately so we can keep the rest
  // of the Member Vote UI (badge, results panel, phase callout) live while
  // closing off new distribution submits/edits at the end of the window.
  // Seeded from SSR (which honors the live KV override set by Advance Phase).
  const [memberVoteSubmissionsOpen, setMemberVoteSubmissionsOpen] = useState(
    () =>
      initialMemberVoteSubmissionsOpen ??
      ((initialLivePhase ?? PROJECT_CYCLE.phase) === 'member' &&
        PROJECT_CYCLE.memberVoteSubmissionsOpen)
  )

  // Poll the live phase so operator phase advances propagate without a redeploy.
  // When the phase actually changes, reload the page so getStaticProps data
  // (Senate temp-check flags, retro distributions, cohort quarter) refreshes
  // for every visitor — same path the operator panel already takes via
  // onAfterChange → refreshRewards.
  const livePhaseRef = useRef(livePhase)
  livePhaseRef.current = livePhase
  useEffect(() => {
    let cancelled = false
    const fetchPhase = () => {
      fetch('/api/operator/phase-status')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (cancelled || !data?.livePhase) return
          const next = data.livePhase as ProjectCyclePhase
          if (typeof data.memberVoteSubmissionsOpen === 'boolean') {
            setMemberVoteSubmissionsOpen(data.memberVoteSubmissionsOpen)
          }
          if (next === livePhaseRef.current) return
          livePhaseRef.current = next
          setLivePhase(next)
          router.reload()
        })
        .catch(() => {})
    }
    fetchPhase()
    const id = setInterval(fetchPhase, 60000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [router])
  // Derive the retro cohort from livePhase synchronously so we don't lag a
  // render behind the rewardVotingActive effect when the poll flips to member.
  const { quarter, year } = getRetroCohort()
  const previousCohort = shiftQuarter({ quarter, year }, -1)
  // Proposal cohort matches PROJECT_CYCLE (and advance-phase / getStaticProps),
  // not the calendar quarter — keeps distribute keys aligned with listed MDPs.
  const { quarter: proposalQuarter, year: proposalYear } = getProposalCycle()

  const [edit, setEdit] = useState(false)
  const [distribution, setDistribution] = useState<{ [key: string]: number }>({})
  const [originalDistribution, setOriginalDistribution] = useState<{ [key: string]: number }>({})

  const hasProposals = !!proposals?.length
  const initialTab: ProjectTab = hasProposals
    ? 'proposals'
    : currentProjects?.length
    ? 'active'
    : 'past'
  // The address holds the chosen tab, so Back from a project returns to it.
  const [activeTab, setActiveTab] = useState<ProjectTab>(initialTab)
  const queriedTab = router.query.tab
  useEffect(() => {
    if (PROJECT_TABS.includes(queriedTab as ProjectTab)) setActiveTab(queriedTab as ProjectTab)
  }, [queriedTab])
  const completedCount = (pastProjects ?? []).filter(wasCompleted).length
  const selectTab = (tab: ProjectTab) => {
    setActiveTab(tab)
    router.replace({ query: { ...router.query, tab } }, undefined, { shallow: true, scroll: false })
  }

  // Separate state for proposal allocations
  const [proposalEdit, setProposalEdit] = useState(false)
  const [proposalDistribution, setProposalDistribution] = useState<{ [key: string]: number }>({})
  const [originalProposalDistribution, setOriginalProposalDistribution] = useState<{
    [key: string]: number
  }>({})

  // Equal-weight confirmation modal. We open this when a member tries to
  // submit a vote that gives every scored proposal the exact same weight,
  // since mathematically that produces the same outcome as not voting at
  // all (no signal about which projects matter more). The user can either
  // back out and re-allocate, or acknowledge and continue anyway.
  const [equalWarningOpen, setEqualWarningOpen] = useState(false)
  // When the user confirms the equal-weight warning we re-invoke the
  // submit handler from outside `PrivyWeb3Button`, so its internal
  // `isLoading` state never flips. This external flag drives a matching
  // spinner/disabled state on the Submit Distribution button so the user
  // still gets the "Check your wallet…" affordance after acknowledging.
  const [proposalSubmitting, setProposalSubmitting] = useState(false)

  // ---------------------------------------------------------------------------
  // Valid project-id sets used to scope distributions / proposal allocations
  // to the slate that's *currently* on screen. Stored allocations from past
  // cycles can include keys that are no longer in the current proposals or
  // eligible-projects list; those orphan keys would otherwise inflate the
  // displayed Allocated% and silently hitch a ride on submits.
  //
  // - validProposalIds → ids of proposals visible in the member-vote tab.
  // - validEligibleIds → ids of eligible projects in the retroactive tab.
  // ---------------------------------------------------------------------------
  const visibleProposals = useMemo(
    () => visibleCycleProposals(proposals, { isSenateVote, isMemberVote }),
    [proposals, isSenateVote, isMemberVote]
  )

  const validProposalIds = useMemo(() => {
    return new Set(visibleProposals.map((p: any) => String(p.id)))
  }, [visibleProposals])

  const validEligibleIds = useMemo(() => {
    if (!currentProjects?.length) return new Set<string>()
    // Mirror `eligibleProjects`: any active (`currentProjects`) project the
    // operator has explicitly flagged eligible is part of the current retro
    // cohort, regardless of the quarter it was originally proposed in.
    return new Set(currentProjects.filter((p: any) => p.eligible).map((p: any) => String(p.id)))
  }, [currentProjects])

  // Helper: keep only the entries whose key appears in `validKeys`. Used to
  // strip orphan project ids from a distribution loaded out of the
  // distributions / proposalAllocations table.
  const filterToKeys = (
    dist: Record<string, number> | undefined | null,
    validKeys: Set<string>
  ): Record<string, number> => {
    if (!dist) return {}
    const out: Record<string, number> = {}
    for (const [k, v] of Object.entries(dist)) {
      if (validKeys.has(k)) out[k] = v as number
    }
    return out
  }

  // Proposals contract owner (only they can close voting)
  const [proposalsContractOwner, setProposalsContractOwner] = useState<string | null>(null)

  //Check if its the rewards cycle. The live `member` phase acts as a
  // force-on switch; otherwise we fall through to the date-based default.
  useEffect(() => {
    let cancelled = false

    const update = () => {
      if (cancelled) return
      setRewardVotingActive(isRewardsCycle(new Date(), livePhase === 'member'))
    }

    update()
    const updateInterval = setInterval(update, 30000)
    return () => {
      cancelled = true
      clearInterval(updateInterval)
    }
  }, [livePhase])

  // Check if the user already has a distribution for the current quarter.
  // We prune the loaded distribution to the set of project IDs that are
  // actually eligible right now — otherwise stale entries from a previous
  // cycle become invisible "orphan" keys that inflate the displayed
  // Allocated% and get re-submitted on edit. We still flag `edit=true` if a
  // row exists for this quarter, so the submit path correctly does an
  // UPDATE (not INSERT, which would violate the unique(quarter,year,addr)
  // constraint).
  // Track the (wallet, quarter, year) we've already seeded distribution
  // state from so we don't keep clobbering an in-progress edit every time
  // the props change reference (e.g., when SWR/ISR returns the same data
  // again on revalidation). Once seeded, the user's edits stay put until
  // they switch wallets or quarters.
  const seededDistributionKey = useRef<string | null>(null)
  useEffect(() => {
    if (!distributions || !userAddress) return
    const seedKey = `${userAddress.toLowerCase()}-${year}-${quarter}`
    if (seededDistributionKey.current === seedKey) return

    for (const d of distributions) {
      if (
        Number(d?.year) === year &&
        Number(d?.quarter) === quarter &&
        typeof d?.address === 'string' &&
        d.address.toLowerCase() === userAddress.toLowerCase()
      ) {
        const parsed = parseDistribution(d.distribution)
        const pruned = filterToKeys(parsed, validEligibleIds)
        if (Object.keys(pruned).length > 0) {
          setDistribution(pruned)
          setOriginalDistribution(pruned)
        }
        setEdit(true)
        seededDistributionKey.current = seedKey
        break
      }
    }
  }, [userAddress, distributions, quarter, year, validEligibleIds])

  // Pull the connected wallet's *own* member-vote row directly from
  // Tableland. The `proposalAllocations` prop is filled in by
  // `getStaticProps` with `revalidate: 60`, which means a vote the user
  // submitted moments ago can still be missing from the prop for up to a
  // minute. Hitting the API client-side gets us the freshest version and
  // makes the "Edit Distribution" + pre-populated values appear as soon
  // as the row exists on chain.
  const proposalAllocationStatement = useMemo(() => {
    const tableName = PROPOSALS_TABLE_NAMES[chainSlug]
    if (!tableName || !userAddress) return null
    return `SELECT * FROM ${tableName} WHERE quarter = ${proposalQuarter} AND year = ${proposalYear} AND address = '${userAddress.toLowerCase()}' LIMIT 1`
  }, [chainSlug, userAddress, proposalQuarter, proposalYear])

  // NOTE: leave `revalidateOnFocus: false` (the default). We only need this
  // freshness query to fire on mount + when its key changes — re-fetching
  // every time the window regains focus risks racing with a user mid-typing
  // and overwriting their edit if SWR ever returns a new array reference.
  const { data: freshProposalAllocations } = useTablelandQuery(proposalAllocationStatement)

  // Check if the user already has a proposal allocation for the *submission*
  // quarter (the quarter the proposals being voted on belong to). NOTE: do
  // NOT use `year`/`quarter` here — those are shifted to the prior quarter
  // during the retroactive-rewards window, and reusing them caused old
  // member-vote rows from the previous quarter to be surfaced as if the user
  // had already submitted this quarter's distribution.
  //
  // We prefer the freshly-fetched client-side row (if available) over the
  // potentially-stale `proposalAllocations` prop. The pruning step keeps
  // things honest if the loaded row contains keys for proposals that have
  // since moved out of the active member-vote slate — those orphan keys
  // would otherwise inflate the displayed Allocated% and slip back into
  // the next submit. We still flag `edit=true` whenever a row exists for
  // this (quarter, year, wallet) so the submit path correctly chooses
  // UPDATE (and respects the unique(quarter, year, address) constraint).
  //
  // CRITICAL: only seed proposalDistribution ONCE per (wallet, quarter,
  // year). Otherwise any later prop/SWR re-render can re-run the effect
  // and stomp the user's in-progress edit (typing "10" then blurring →
  // value snaps back to whatever the saved row had).
  const seededProposalKey = useRef<string | null>(null)
  useEffect(() => {
    if (!userAddress) return
    const seedKey = `${userAddress.toLowerCase()}-${proposalYear}-${proposalQuarter}`
    if (seededProposalKey.current === seedKey) return

    const candidates: any[] = []
    if (Array.isArray(freshProposalAllocations) && freshProposalAllocations.length > 0) {
      candidates.push(...freshProposalAllocations)
    } else if (proposalAllocations?.length) {
      candidates.push(...proposalAllocations)
    }

    // Don't mark as seeded until we've actually seen a row to seed from —
    // otherwise the very first render (before SWR resolves) would lock in
    // an empty seed and prevent the real saved row from ever loading.
    if (candidates.length === 0) return

    for (const d of candidates) {
      if (
        Number(d?.year) === proposalYear &&
        Number(d?.quarter) === proposalQuarter &&
        typeof d?.address === 'string' &&
        d.address.toLowerCase() === userAddress.toLowerCase()
      ) {
        const parsed = parseDistribution(d.distribution)
        const pruned = filterToKeys(parsed, validProposalIds)
        if (Object.keys(pruned).length > 0) {
          setProposalDistribution(pruned)
          setOriginalProposalDistribution(pruned)
        }
        setProposalEdit(true)
        seededProposalKey.current = seedKey
        return
      }
    }

    // Wallet has no row for this (quarter, year). Mark seeded so we don't
    // keep re-running needlessly, but DON'T touch proposalDistribution —
    // the user may already be typing into a fresh allocation.
    seededProposalKey.current = seedKey
  }, [
    userAddress,
    freshProposalAllocations,
    proposalAllocations,
    proposalQuarter,
    proposalYear,
    validProposalIds,
  ])

  // Build project id -> author address for member vote (exclude own proposal from allocation)
  const [projectIdToAuthorAddress, setProjectIdToAuthorAddress] = useState<Record<string, string>>(
    {}
  )
  useEffect(() => {
    if (!proposals?.length) {
      setProjectIdToAuthorAddress({})
      return
    }

    const controller = new AbortController()
    const { signal } = controller

    const fetchAll = async () => {
      const results = await Promise.allSettled(
        proposals.map(async (project) => {
          if (!project.proposalIPFS) return null
          try {
            // Shared cache with useProposalJSON so cards + this map don't
            // double-fetch every CID on /projects mount.
            const json = await fetchProposalJsonCached(project.proposalIPFS)
            if (signal.aborted) return null
            if (!json?.authorAddress) return null
            return [String(project.id), json.authorAddress] as const
          } catch {
            // ignore fetch errors (including aborts)
            return null
          }
        })
      )

      const map: Record<string, string> = {}
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) {
          const [id, authorAddress] = result.value
          map[id] = authorAddress
        }
      }

      if (!signal.aborted) {
        setProjectIdToAuthorAddress(map)
      }
    }

    fetchAll()

    return () => {
      controller.abort()
    }
  }, [proposals])

  // Project id -> manager/member hat wearers. Team members can't vote on their
  // own project (see lib/proposals/selfVoteExclusions.ts).
  const [projectIdToTeamWallets, setProjectIdToTeamWallets] = useState<Record<string, string[]>>({})
  useEffect(() => {
    if (!proposals?.length) {
      setProjectIdToTeamWallets({})
      return
    }
    const controller = new AbortController()
    const projectIds = proposals.map((project) => project.id).join(',')
    fetch(`/api/proposals/project-team-wallets?projectIds=${projectIds}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.wallets) setProjectIdToTeamWallets(json.wallets)
      })
      .catch(() => {
        // ignore fetch errors (including aborts); the tally still strips team votes
      })
    return () => controller.abort()
  }, [proposals])

  const isBarredFromProject = useCallback(
    (projectId: string) => {
      const userAddr = userAddress?.toLowerCase()
      if (!userAddr) return false
      if (projectIdToAuthorAddress[projectId]?.toLowerCase() === userAddr) return true
      return (projectIdToTeamWallets[projectId] || []).includes(userAddr)
    },
    [userAddress, projectIdToAuthorAddress, projectIdToTeamWallets]
  )

  // Member-vote proposals the connected wallet authored or is on the team of.
  // These are the voters blocked from allocating to their own project, so they
  // get a note explaining that the tally fills that cell with the other voters'
  // average (see computeMemberVoteOutcome) rather than counting it as 0%.
  const userOwnProposals = useMemo(
    () => visibleProposals.filter((p: any) => isBarredFromProject(String(p.id))),
    [visibleProposals, isBarredFromProject]
  )

  const tallyVotes = async () => {
    const res = await fetch(`/api/proposals/vote`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        quarter: proposalQuarter,
        year: proposalYear,
      }),
    })
    const resJson = await res.json()
    console.log('res', resJson)
  }

  const handleDistributionChange = (projectId: string, value: number) => {
    const newValue = Math.min(100, Math.max(0, +value))
    setDistribution((prev) => ({
      ...prev,
      [projectId]: newValue,
    }))
  }

  const handleProposalDistributionChange = (projectId: string, value: number) => {
    const newValue = Math.min(100, Math.max(0, +value))
    setProposalDistribution((prev) => ({
      ...prev,
      [projectId]: newValue,
    }))
  }

  //Contracts
  const distributionTableContract = useContract({
    address: DISTRIBUTION_TABLE_ADDRESSES[chainSlug],
    chain: chain,
    abi: DistributionTableABI as any,
  })
  const proposalContract = useContract({
    address: PROPOSALS_ADDRESSES[chainSlug],
    chain: chain,
    abi: ProposalsABI.abi as any,
  })

  // Fetch Proposals contract owner so we only show "Close voting" to the owner
  useEffect(() => {
    if (!proposalContract) return

    let isCancelled = false

    readContract({
      contract: proposalContract,
      method: 'function owner() view returns (address)',
      params: [],
    })
      .then((result: unknown) => {
        if (isCancelled) return
        const owner = typeof result === 'string' ? result : Array.isArray(result) ? result[0] : null
        setProposalsContractOwner(owner != null ? String(owner).toLowerCase() : null)
      })
      .catch((err: unknown) => {
        if (isCancelled) return
        console.error('[ProjectRewards] Proposals contract owner() read failed:', err)
        setProposalsContractOwner(null)
      })

    return () => {
      isCancelled = true
    }
  }, [proposalContract])

  const isProposalsContractOwner =
    !!userAddress &&
    !!proposalsContractOwner &&
    userAddress.toLowerCase() === proposalsContractOwner

  const addresses = useMemo(() => {
    return distributions ? distributions.map((d) => d.address) : []
  }, [distributions])

  const { walletVPs: _vps } = useTotalVPs(addresses)
  const addressToQuadraticVotingPower = Object.fromEntries(
    addresses.map((address, index) => [address, _vps[index]])
  )
  const votingPowerSumIsNonZero = lodashSum(Object.values(addressToQuadraticVotingPower)) > 0
  const { walletVP: userVotingPower, isError: votingPowerFailed } = useTotalVP(userAddress || '')
  const userHasVotingPower = useMemo(() => {
    return userAddress && (userVotingPower ?? 0) > 0
  }, [userVotingPower, userAddress])

  const isCitizenAddresses = useCitizens(chain, addresses)
  const citizenVotingAddresses = [
    '0x78176eaabcb3255e898079dc67428e15149cdc99', // payout for ryand2d.eth
    '0x9fdf876a50ea8f95017dcfc7709356887025b5bb', // payout for mitchmcquinn.eth
  ]
  const isCitizenVotingAddresses = addresses.map((address) =>
    citizenVotingAddresses.includes(address.toLowerCase())
  )
  const isCitizens = isCitizenAddresses.map(
    (isCitizen, i) => isCitizen || isCitizenVotingAddresses[i]
  )

  let citizenDistributions = distributions?.filter((_, i) => isCitizens[i])
  const nonCitizenDistributions = distributions?.filter((_, i) => !isCitizens[i])

  // The eligible flag on an *active* project is the operator-curated source
  // of truth for the current retro cohort. An EB operator explicitly marks a
  // completed project eligible (and active = 2) via the operator panel to add
  // it to the current pool — even when it was proposed in an earlier quarter
  // (e.g. a Q1 project settled during a Q2 cycle). So neither tab is
  // cohort-scoped by quarter:
  //   - `eligibleProjects` (Retroactives tab) = active projects flagged
  //     eligible. Previously this also required the project's quarter/year to
  //     equal the rewards-cycle quarter, which hid legitimately-marked
  //     projects from other quarters.
  //   - `ineligibleProjects` (Active Projects tab) = active projects not (yet)
  //     eligible.
  // Stale `eligible = 1` flags from a closed cycle no longer leak in because
  // "Clear Retro Cohort" now also sets those projects to active = 0, dropping
  // them out of `currentProjects` entirely.
  const eligibleProjects = useMemo(
    () => currentProjects.filter((p) => p.eligible),
    [currentProjects]
  )

  const ineligibleProjects = useMemo(
    () => currentProjects.filter((p) => !p.eligible),
    [currentProjects]
  )
  // All projects need at least one citizen distribution to do iterative normalization
  const allProjectsHaveCitizenDistribution = eligibleProjects?.every(({ id }) =>
    citizenDistributions.some(({ distribution }) => id in distribution)
  )
  const allProjectsHaveRewardDistribution = eligibleProjects?.every(
    (project) => project.rewardDistribution !== undefined
  )
  // Map from address to percentage of commnity rewards
  const communityCircle = {}
  const communityCirclePopulated = Object.keys(communityCircle).length > 0
  const readyToRunVoting =
    allProjectsHaveCitizenDistribution &&
    allProjectsHaveRewardDistribution &&
    communityCirclePopulated
  const projectIdToEstimatedPercentage: { [key: string]: number } = readyToRunVoting
    ? computeRewardPercentages(
        citizenDistributions,
        nonCitizenDistributions,
        eligibleProjects,
        addressToQuadraticVotingPower
      )
    : {}

  const { tokens: mainnetTokens } = useAssets()
  const { tokens: arbitrumTokens } = useAssets(ARBITRUM_ASSETS_URL)
  const { tokens: polygonTokens } = useAssets(POLYGON_ASSETS_URL)
  const { tokens: baseTokens } = useAssets(BASE_ASSETS_URL)
  const { stakedEth, error } = useStakedEth()

  // Memoize the tokens array to prevent unnecessary re-renders
  const tokens = useMemo(() => {
    return mainnetTokens
      .concat(arbitrumTokens)
      .concat(polygonTokens)
      .concat(baseTokens)
      .filter((token: any) => token.usd > 1)
      .concat([{ symbol: 'stETH', balance: stakedEth }])
  }, [mainnetTokens, arbitrumTokens, polygonTokens, baseTokens, stakedEth])
  const totalAllocated = lodashSum(Object.values(distribution))

  // The quarterly USD budget is the value of all non-mooney tokens in the treasury
  // calculated in USD on the first day of the quarter. This function calculates in
  // real time. To get the budget we run this on the first day of the quarter, and
  // then hard code it below.
  const {
    usdBudget: usdBudgetCurrent,
    mooneyBudget,
    ethPrice,
  } = useMemo(() => getBudget(tokens, year, quarter), [tokens, year, quarter])
  // 2025q4

  // The retroactive pool is the *remainder* after upfront project budgets
  // are paid (and after the 10% Community Circle carve-out), NOT the full
  // quarterly pool. For each cycle we hardcode the post-upfront remainder
  // in `const/config.ts`:
  //   - ETH-paid cycles → `RETRO_ETH_BUDGET`
  //   - USDC-paid cycles → `RETRO_USD_BUDGET`
  // The on-chain CSV `getPayouts` generates uses `native,,address,amount`
  // rows for ETH (which means ETH on Arbitrum) and standard token rows
  // for USDC. The asset symbol drives both the budget magnitude pulled
  // here and the unit shown on the page.
  const isEthPayoutCycle = RETRO_PAYOUT_TOKEN === 'ETH'
  const retroPrimaryBudget = isEthPayoutCycle ? RETRO_ETH_BUDGET : RETRO_USD_BUDGET
  const retroPrimaryAssetName = isEthPayoutCycle ? 'ETH' : 'USDC'
  const retroPrimaryBudgetUsdValue = isEthPayoutCycle
    ? RETRO_ETH_BUDGET * (ethPrice || 0)
    : RETRO_USD_BUDGET

  const usdBudget = USD_BUDGET

  // MOONEY budget for the *current* proposal quarter (used by the Project
  // Proposals tab header). When the retro-cycle override is on, `quarter`
  // shifts back to the prior quarter — that gives the correct retro pool but
  // the wrong number for the upcoming-proposals view.
  const { mooneyBudget: proposalsMooneyBudget } = useMemo(
    () => getBudget(tokens, proposalYear, proposalQuarter),
    [tokens, proposalYear, proposalQuarter]
  )

  // Cache the live MOONEY/USD price so we can convert both the retro and the
  // proposal-cycle MOONEY budgets without firing two parallel fetches.
  const [mooneyPriceUSD, setMooneyPriceUSD] = useState(0)
  const mooneyBudgetUSD = mooneyBudget * mooneyPriceUSD
  const proposalsMooneyBudgetUSD = proposalsMooneyBudget * mooneyPriceUSD

  const {
    addressToUsdPayout,
    addressToMooneyPayout,
    usdPayoutCSV,
    humanFormat,
    vMooneyAddresses,
    vMooneyAmounts,
  } = getPayouts(
    projectIdToEstimatedPercentage,
    eligibleProjects,
    communityCircle,
    retroPrimaryBudget,
    mooneyBudget
  )

  useEffect(() => {
    let isCancelled = false

    async function fetchMooneyPrice() {
      try {
        const response = await fetch('/api/mooney/price')
        if (!response.ok) throw new Error('Failed to fetch MOONEY price')
        const data = await response.json()
        const price = data.result?.price || 0
        if (!isCancelled && price > 0) setMooneyPriceUSD(price)
      } catch (error) {
        console.error('Error fetching MOONEY price:', error)
        if (!isCancelled) setMooneyPriceUSD(0)
      }
    }

    fetchMooneyPrice()
    return () => {
      isCancelled = true
    }
  }, [])

  const handleSubmit = async (contract: any) => {
    // Strip any orphan keys (project ids no longer in the eligible set)
    // before validating, comparing, or sending — see filterToKeys note above.
    const scopedDistribution = filterToKeys(distribution, validEligibleIds)
    const scopedOriginalDistribution = filterToKeys(originalDistribution, validEligibleIds)
    const totalPercentage = Object.values(scopedDistribution).reduce((sum, value) => sum + value, 0)
    if (totalPercentage !== 100) {
      toast.error('Your shares need to add up to 100%.', {
        style: toastStyle,
      })
      return
    }
    if (edit && lodashIsEqual(scopedDistribution, scopedOriginalDistribution)) {
      toast.error("You haven't changed your vote yet.", {
        style: toastStyle,
      })
      return
    }
    try {
      if (!account) throw new Error('No account found')
      // Re-check whether a row already exists for this wallet/quarter right
      // before we sign. If `getStaticProps` was cached before the user's
      // last submit, `edit` may still be `false` and we'd otherwise call
      // `insertIntoTable`, which Tableland silently rejects on the unique
      // constraint. Falling back to the cached `edit` flag if the lookup
      // itself fails keeps us no worse off than before.
      const distributionTableName = DISTRIBUTION_TABLE_NAMES[chainSlug]
      const freshExists = await fetchExistingRowExists(
        distributionTableName,
        quarter,
        year,
        account.address
      )
      const isEdit = freshExists ?? edit

      const method = isEdit ? 'updateTableCol' : 'insertIntoTable'
      const transaction = prepareContractCall({
        contract: contract,
        method: method as string,
        params: [quarter, year, JSON.stringify(scopedDistribution)],
      })
      const receipt = await sendTxAndWaitWithRetry({
        transaction,
        account,
        chain: contract.chain,
        client: contract.client,
      })
      if (receipt) {
        toast.success('Your vote is in.', {
          style: toastStyle,
        })
        confetti({
          particleCount: 150,
          spread: 100,
          origin: { y: 0.6 },
          shapes: ['circle', 'star'],
          colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
        })

        // Fire-and-forget Discord notification. We pass the count of
        // projects the user actually allocated to (entries with a non-zero
        // weight) so the message has more signal than just "submitted".
        const allocatedProjectCount = Object.values(scopedDistribution).filter((v) => v > 0).length
        void sendOnchainNotification(
          '/api/distribution/distribution-notification',
          {
            txHash: receipt?.transactionHash,
            quarter,
            year,
            projectCount: allocatedProjectCount,
            isEdit,
          },
          { label: 'retro-distribution-notification' }
        )

        setTimeout(
          () => router.push(`/projects/thank-you?quarter=${quarter}&year=${year}&type=retro`),
          3000
        )
      }
    } catch (error) {
      console.error('Error submitting distribution:', error)
      toast.error(formatTxError(error), {
        style: toastStyle,
        duration: 6000,
      })
    }
  }

  const handleProposalSubmit = async (contract: any, opts: { bypassEqualCheck?: boolean } = {}) => {
    // Scope to the proposals currently visible in this voting tab, then
    // compare against the (also-scoped) original to keep the edit-detection
    // honest if the loaded row contained orphan keys from a previous cycle.
    const scopedProposalDistribution = filterToKeys(proposalDistribution, validProposalIds)
    const scopedOriginalProposalDistribution = filterToKeys(
      originalProposalDistribution,
      validProposalIds
    )
    const totalPercentage = Object.values(scopedProposalDistribution).reduce(
      (sum, value) => sum + value,
      0
    )
    if (totalPercentage !== 100) {
      toast.error('Your shares need to add up to 100%.', {
        style: toastStyle,
      })
      return
    }
    if (
      proposalEdit &&
      lodashIsEqual(scopedProposalDistribution, scopedOriginalProposalDistribution)
    ) {
      toast.error("You haven't changed your vote yet.", {
        style: toastStyle,
      })
      return
    }
    // If every scored proposal gets the same weight, the vote is
    // mathematically a no-op — surface a confirmation prompt before
    // burning a transaction on it. The modal calls back into this
    // function with `bypassEqualCheck: true` if the user opts to proceed.
    if (!opts.bypassEqualCheck) {
      const nonZeroValues = Object.values(scopedProposalDistribution).filter((v) => v > 0)
      if (nonZeroValues.length > 1 && new Set(nonZeroValues).size === 1) {
        setEqualWarningOpen(true)
        return
      }
    }
    // Exclude projects the user authored or is on the team of (they cannot vote on their own project)
    const distributionToSubmit: Record<string, number> = {}
    for (const [projectId, value] of Object.entries(scopedProposalDistribution)) {
      if (isBarredFromProject(projectId)) continue
      distributionToSubmit[projectId] = value
    }
    // Normalize to 100% if we removed any of the user's own projects
    const sum = lodashSum(Object.values(distributionToSubmit))
    if (sum <= 0) {
      toast.error('Allocate to at least one project you are not on the team of.', {
        style: toastStyle,
      })
      return
    }
    const normalizedDistribution: Record<string, number> = {}
    for (const [projectId, value] of Object.entries(distributionToSubmit)) {
      normalizedDistribution[projectId] = Math.round((value / sum) * 1000) / 10
    }
    // Ensure rounding doesn't leave us off 100
    const normalizedSum = lodashSum(Object.values(normalizedDistribution))
    if (normalizedSum !== 100 && Object.keys(normalizedDistribution).length > 0) {
      const firstId = Object.keys(normalizedDistribution)[0]
      normalizedDistribution[firstId] =
        Math.round((normalizedDistribution[firstId] + (100 - normalizedSum)) * 10) / 10
    }
    try {
      if (!account) throw new Error('No account found')
      // Member-vote proposal allocations are keyed by the *submission* quarter
      // (the quarter the proposals being voted on belong to), not the
      // rewards-shifted `quarter`/`year` used for retroactive distributions.
      //
      // Refresh the existence check against Tableland directly so a stale
      // `proposalEdit` flag (from a cached `getStaticProps`) doesn't push us
      // into `insertIntoTable` when an `updateTableCol` is actually required.
      const proposalsTableName = PROPOSALS_TABLE_NAMES[chainSlug]
      const freshExists = await fetchExistingRowExists(
        proposalsTableName,
        proposalQuarter,
        proposalYear,
        account.address
      )
      const isEdit = freshExists ?? proposalEdit

      const method = isEdit ? 'updateTableCol' : 'insertIntoTable'
      const transaction = prepareContractCall({
        contract: contract,
        method: method as string,
        params: [proposalQuarter, proposalYear, JSON.stringify(normalizedDistribution)],
      })
      const receipt = await sendTxAndWaitWithRetry({
        transaction,
        account,
        chain: contract.chain,
        client: contract.client,
      })
      if (receipt) {
        toast.success('Your vote is in.', {
          style: toastStyle,
        })
        confetti({
          particleCount: 150,
          spread: 100,
          origin: { y: 0.6 },
          shapes: ['circle', 'star'],
          colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
        })

        // Fire-and-forget Discord notification. The proposal count reflects
        // proposals the user *actually* allocated to (post author-exclusion
        // / normalization) — that's the most accurate signal of how many
        // proposals they weighed in on.
        const proposalCount = Object.values(normalizedDistribution).filter((v) => v > 0).length
        void sendOnchainNotification(
          '/api/proposals/vote-notification',
          {
            txHash: receipt?.transactionHash,
            kind: 'member',
            quarter: proposalQuarter,
            year: proposalYear,
            proposalCount,
            isEdit,
          },
          { label: 'member-vote-notification' }
        )

        setTimeout(
          () =>
            router.push(
              `/projects/thank-you?quarter=${proposalQuarter}&year=${proposalYear}&type=member`
            ),
          3000
        )
      }
    } catch (error) {
      console.error('Error submitting distribution:', error)
      toast.error(formatTxError(error), {
        style: toastStyle,
        duration: 6000,
      })
    }
  }
  return (
    <>
      <Head
        title="Projects"
        description="Space projects MoonDAO members propose, vote on and build, from rovers to research. See what is under way, what is finished and how to propose your own."
      />
      <DirectoryShell
        title="Projects"
        intro="Members propose space projects, vote on which to fund, and reward the results."
        artwork="/assets/home-print/control-land.webp"
        action={
          <div className={styles.headerAction}>
            <CitizenButton href="/proposals">Propose a project</CitizenButton>
          </div>
        }
      >
        {/* Operator Panel — only renders for Executive Branch members */}
        <OperatorPanel
          proposals={proposals}
          currentProjects={currentProjects}
          pastProjects={pastProjects}
          onAfterChange={refreshRewards}
        />

        {loadFailed && (
          <DirectoryEmpty
            message="The projects didn't load."
            action={{ label: 'Try again', onClick: refreshRewards }}
          />
        )}

        <div id="projects-tabs" hidden={loadFailed}>
          <Segmented
            label="Show projects"
            className={styles.tabs}
            value={activeTab}
            onChange={selectTab}
            options={[
              { value: 'proposals', label: 'Proposed', count: visibleProposals.length },
              { value: 'active', label: 'Active', count: ineligibleProjects.length },
              { value: 'retroactive', label: 'Rewards', count: eligibleProjects.length },
              { value: 'past', label: 'Past', count: completedCount },
            ]}
          />
        </div>

        {!loadFailed && activeTab === 'proposals' && (
          <div id="proposals-container">
            <div className={vote.round}>
              <div>
                <h2 className={home.title}>{`Q${proposalQuarter} ${proposalYear} proposals`}</h2>
                {visibleProposals.length > 0 && (
                  <p>
                    {isSenateVote
                      ? 'The Senate is voting now on which of these go on to the member vote.'
                      : !isMemberVote
                      ? 'These are in for the next round. The Senate reviews them first, then members vote.'
                      : memberVoteSubmissionsOpen
                      ? 'These passed the Senate. Split 100% of your voting power between them, and give more to the projects with the bigger impact.'
                      : 'Voting has closed for this round.'}
                  </p>
                )}
              </div>
              <dl className={vote.facts}>
                {ANNOUNCE_PROJECT_BUDGET && (
                  <div>
                    <dt>Budget</dt>
                    <dd>{`$${USD_BUDGET.toLocaleString('en-US')} USDC`}</dd>
                  </div>
                )}
                {proposalsMooneyBudget > 0 && (
                  <div>
                    <dt>Plus</dt>
                    <dd>
                      {formatMooney(proposalsMooneyBudget)}{' '}
                      {proposalsMooneyBudgetUSD > 0 && (
                        <span>{`about ${formatUsd(proposalsMooneyBudgetUSD)}`}</span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
              {/* Counts the member vote and funds the projects that won
                  (`POST /api/proposals/vote`), so it shows during that vote, and only to the
                  owner of the Proposals contract. Senate votes close per proposal instead. */}
              {isMemberVote && isProposalsContractOwner && (
                <button type="button" onClick={tallyVotes} className={home.ghost}>
                  Close voting
                </button>
              )}
            </div>

            {memberVoteSubmissionsOpen && isMemberVote && userOwnProposals.length > 0 && (
              <p data-testid="author-vote-note" className={vote.note}>
                <b>
                  {`You wrote or work on ${listOf(
                    userOwnProposals.map((p: any) => (p.MDP ? `MDP-${p.MDP}` : p.name))
                  )}`}
                </b>
                You can&apos;t vote for your own project, and voting won&apos;t count against it.
                When the votes are counted, your share for it is set to the average that every other
                voter gave it, and your other shares are scaled down to make room. So split 100%
                between the other projects as usual. Once voting closes, the audit page linked from
                the results shows how your vote was counted.
              </p>
            )}

            {/* Hidden while members can still vote, so nobody votes with the running count in view. */}
            {!memberVoteSubmissionsOpen && (
              <MemberVoteResults quarter={proposalQuarter} year={proposalYear} />
            )}

            {visibleProposals.length > 0 ? (
              <ul className={styles.list}>
                {visibleProposals.map((project: any) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    distribute={isSenateVote || memberVoteSubmissionsOpen}
                    distribution={
                      userHasVotingPower && (isSenateVote || memberVoteSubmissionsOpen)
                        ? proposalDistribution
                        : undefined
                    }
                    handleDistributionChange={handleProposalDistributionChange}
                    isSenateVote={isSenateVote}
                    isProjectTeamMember={
                      !isSenateVote &&
                      (projectIdToTeamWallets[String(project.id)] || []).includes(
                        userAddress?.toLowerCase() || ''
                      )
                    }
                  />
                ))}
              </ul>
            ) : (
              <DirectoryEmpty
                message="No proposals yet for this round."
                action={{ label: 'Propose a project', onClick: () => router.push('/proposals') }}
              />
            )}

            {memberVoteSubmissionsOpen && visibleProposals.length > 0 && (
              <VotePanel
                allocated={totalOf(proposalDistribution, validProposalIds)}
                votingPower={userVotingPower}
                powerFailed={votingPowerFailed}
                isEdit={proposalEdit}
                isSending={proposalSubmitting}
                onSubmit={() => handleProposalSubmit(proposalContract)}
              />
            )}
          </div>
        )}

        {!loadFailed && activeTab === 'active' && (
          <div id="projects-container">
            {ineligibleProjects.length > 0 ? (
              <ProjectList projects={ineligibleProjects} />
            ) : (
              <DirectoryEmpty
                message="No projects are being built right now."
                action={{ label: 'See past projects', onClick: () => selectTab('past') }}
              />
            )}
          </div>
        )}
        {!loadFailed && activeTab === 'retroactive' && (
          <div id="retroactive-rewards-container">
            <div className={vote.round}>
              <div>
                <h2 className={home.title}>{`Q${quarter} ${year} rewards`}</h2>
                <p>
                  {eligibleProjects.length === 0
                    ? 'Projects join once their final report is approved. Citizens and voting members then decide how much each one gets.'
                    : rewardVotingActive
                    ? 'These projects share the rewards. Split 100% of your voting power between them, and give more to the projects with the bigger impact.'
                    : 'These projects share the rewards. Citizens and voting members decide how much each one gets.'}
                </p>
              </div>
              <dl className={vote.facts}>
                <div>
                  <dt>To share</dt>
                  <dd>
                    {formatReward(retroPrimaryBudget, retroPrimaryAssetName)}
                    {isEthPayoutCycle
                      ? retroPrimaryBudgetUsdValue > 0 && (
                          <span>{` about ${formatUsd(retroPrimaryBudgetUsdValue)}`}</span>
                        )
                      : ' USDC'}
                  </dd>
                </div>
                {mooneyBudget > 0 && (
                  <div>
                    <dt>Plus</dt>
                    <dd>{formatMooney(mooneyBudget)}</dd>
                  </div>
                )}
              </dl>
            </div>

            {eligibleProjects.length > 0 ? (
              <>
                <ul className={styles.list}>
                  {eligibleProjects.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      distribute={
                        !!(
                          rewardVotingActive &&
                          (project.finalReportLink || project.finalReportIPFS)
                        )
                      }
                      distribution={
                        rewardVotingActive && userHasVotingPower ? distribution : undefined
                      }
                      handleDistributionChange={handleDistributionChange}
                      isSenateVote={isSenateVote}
                      hideStatus
                    />
                  ))}
                </ul>
                {rewardVotingActive && (
                  <VotePanel
                    allocated={totalOf(distribution, validEligibleIds)}
                    votingPower={userVotingPower}
                    powerFailed={votingPowerFailed}
                    isEdit={edit}
                    onSubmit={() => handleSubmit(distributionTableContract)}
                  />
                )}
              </>
            ) : (
              <DirectoryEmpty
                message="No projects are up for these rewards yet."
                action={{ label: 'See active projects', onClick: () => selectTab('active') }}
              />
            )}

            {/* The quarter before, which has been counted. */}
            <div className={vote.previous}>
              <RetroactiveResults quarter={previousCohort.quarter} year={previousCohort.year} />
            </div>
          </div>
        )}
        {!loadFailed && activeTab === 'past' && <PastProjects projects={pastProjects} />}

        <section className={styles.explainer}>
          <h2 className={home.title}>How projects get funded</h2>
          <p>
            A new round starts every quarter. Funded projects are paid up front, and can earn more
            once they finish.
          </p>
          <ProjectSystemFlow
            isSenateVote={isSenateVote}
            isMemberVote={isMemberVote}
            rewardVotingActive={rewardVotingActive}
          />
          <div className={styles.explainerLinks}>
            <CitizenButton href="/proposals">Propose a project</CitizenButton>
            <CitizenButton href="/project-system-docs" variant="link">
              How the project system works
            </CitizenButton>
          </div>
        </section>
      </DirectoryShell>

      <NoticeFooter isFullwidth />

      {equalWarningOpen && (
        <SiteDialog
          id="equal-weight-warning-modal"
          title="The same share for each?"
          onClose={() => setEqualWarningOpen(false)}
        >
          <p>
            You gave the same share to every project you picked. If MoonDAO&apos;s money is better
            spent on some of them than on others, give those a bigger share.
          </p>
          <div className={`${home.actions} ${vote.choices}`}>
            <button
              type="button"
              className={home.button}
              onClick={() => setEqualWarningOpen(false)}
            >
              Change my shares
            </button>
            <button
              type="button"
              className={home.ghost}
              onClick={async () => {
                setEqualWarningOpen(false)
                setProposalSubmitting(true)
                try {
                  await handleProposalSubmit(proposalContract, {
                    bypassEqualCheck: true,
                  })
                } finally {
                  setProposalSubmitting(false)
                }
              }}
            >
              Send it anyway
            </button>
          </div>
        </SiteDialog>
      )}
    </>
  )
}
