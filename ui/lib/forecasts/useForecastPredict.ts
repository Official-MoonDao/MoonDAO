import { getAccessToken, useLogin } from '@privy-io/react-auth'
import ForecastsTableABI from 'const/abis/Forecasts.json'
import { FORECASTS_TABLE_ADDRESSES, FORECASTS_TABLE_NAMES } from 'const/config'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import type { Chain } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import { resolveLiveDePrizeId } from '@/lib/deprize/competitions'
import { fireDePrizeConfetti } from '@/lib/deprize/confetti'
import { deprizeForecastVoteId, encodeForecastVote } from '@/lib/deprize/forecastVote'
import { useClientDePrizeRestricted } from '@/lib/deprize/useClientDePrizeRestricted'
import { useDePrizeChainGuard } from '@/lib/deprize/useDePrizeChainGuard'
import { walletErrorMessage } from '@/lib/deprize/walletError'
import { clearForecastVote, writeForecastVote } from '@/lib/deprize/writeForecastVote'
import { votingPowerByOutcome } from '@/lib/forecasts/aggregate'
import { consensusQuery } from '@/lib/forecasts/consensusQuery'
import type { ForecastConsensus } from '@/lib/forecasts/consensusTypes'
import {
  allocationForPick,
  canUndo,
  pickFromAllocation,
  tapPlan,
  undoPlan,
} from '@/lib/forecasts/forecastPick'
import { sameForecastSession } from '@/lib/forecasts/forecastSession'
import { resolvedSharePick } from '@/lib/forecasts/forecastShare'
import { forgetGuestForecast, rememberGuestForecast } from '@/lib/forecasts/guestHandoff'
import {
  mergeCallerRoster,
  notifyRoster,
  pruneRosterOverlays,
  subscribeRoster,
  type RosterOverlay,
} from '@/lib/forecasts/rosterRefresh'
import { rowActions } from '@/lib/forecasts/rowActions'
import { forecastGasErrorMessage, requestForecastGas } from '@/lib/forecasts/sponsorForecastGas'
import { useForecastWriter } from '@/lib/forecasts/useForecastWriter'
import { forecastRosterKey, useGuestForecastHandoff } from '@/lib/forecasts/useGuestForecastHandoff'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { sendOnchainNotification } from '@/lib/notifications/sendOnchainNotification'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useTotalVMOONEY } from '@/lib/tokens/hooks/useTotalVMOONEY'

export type ForecastPredictController = {
  connected: boolean
  /** Signed out: Predict creates a guest wallet and saves, with no login. */
  signedOutPredict: boolean
  /** Saved from a guest wallet on this device, not an account. */
  isGuest: boolean
  /** Signed in with a real account, not a guest. */
  signedIn: boolean
  onExistingAccount: () => void
  /** vMOONEY balance is still loading. A non-Citizen can hold voting power. */
  votingPowerLoading: boolean
  regionRestricted: boolean
  savedPick: number | null
  /** A free forecast was saved in this visit, so the share prompt may show. */
  shareOffer: boolean
  /** Name the predict window showed for the saved pick. */
  sharePickName: string | null
  writing: boolean
  error: string | null
  blockedReason: string | null
  predictEnabled: boolean
  undoEnabled: boolean
  chanceLoading: boolean
  /** Voting power per outcome. Undefined until the roster has loaded. */
  votingPower: number[] | undefined
  onConnect: () => void
  /** `displayName` is the window title, kept for the share post. */
  predict: (index: number, displayName?: string) => Promise<boolean>
  undo: () => void
}

/**
 * Session behind the DePrize "Predict {team}" window: voting-power weight,
 * roster share, and the free MOONEY write. Moon Base Zero mounts this so its
 * prize rows open that same window.
 */
export function useForecastPredict(args: {
  chain: Chain
  chainSlug: string
  deprizeId: number
  numOutcomes: number
  labels: readonly string[]
  reported: boolean
  marketLoading: boolean
}): ForecastPredictController {
  const { chain, chainSlug, deprizeId, numOutcomes, labels, reported, marketLoading } = args
  const regionRestricted = useClientDePrizeRestricted()
  const { login } = useLogin()
  const activeAccount = useActiveAccount()
  const forecastWriter = useForecastWriter()
  const account = forecastWriter.writer
  const sessionRef = useRef({
    address: account?.address?.toLowerCase(),
    chainSlug,
    deprizeId,
  })
  sessionRef.current = {
    address: account?.address?.toLowerCase(),
    chainSlug,
    deprizeId,
  }
  const { readyToSign, wrongNetwork, switchToChain, chainLabel } = useDePrizeChainGuard(chain)
  const { totalVMOONEY, isLoading: votingPowerLoading } = useTotalVMOONEY(activeAccount?.address)
  const votingWeight = totalVMOONEY || 0

  const n = numOutcomes
  const [savedPick, setSavedPick] = useState<number | null>(null)
  const [shareOffer, setShareOffer] = useState(false)
  /** Name shown in the predict window for this save, not the roster label. */
  const [sharePickName, setSharePickName] = useState<string | null>(null)
  // Window titles by outcome. Wallet switches clear the current post, then
  // handoff writes again; the title has to survive that write.
  const shareNamesRef = useRef(new Map<number, string>())
  const shareScopeRef = useRef(`${chainSlug}:${deprizeId}`)
  if (shareScopeRef.current !== `${chainSlug}:${deprizeId}`) {
    shareScopeRef.current = `${chainSlug}:${deprizeId}`
    shareNamesRef.current.clear()
  }
  const [previousPick, setPreviousPick] = useState<number | null>(null)
  const [writing, setWriting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [consensus, setConsensus] = useState<ForecastConsensus | null>(null)
  const [rosterPrize, setRosterPrize] = useState<string | null>(null)
  const [overlays, setOverlays] = useState<RosterOverlay[]>([])
  const [chanceLoading, setChanceLoading] = useState(true)
  // The writer, not useActiveAccount(). Creating an account attaches the
  // guest wallet; that must not look like a different roster.
  const writerAddress = account?.address?.toLowerCase()
  const prizeKey = forecastRosterKey(chainSlug, deprizeId, writerAddress)
  // The same hook instance can move to another prize. Drop the previous
  // roster's pick before effects run, or a stale saved pick would discard
  // the next handoff.
  if (rosterPrize !== null && rosterPrize !== prizeKey) {
    setRosterPrize(null)
    setSavedPick(null)
    setShareOffer(false)
    setSharePickName(null)
  }

  const shownLeaderboard = useMemo(
    () => mergeCallerRoster(consensus?.leaderboard ?? [], overlays, labels),
    [consensus, overlays, labels]
  )
  const votingPower = useMemo(
    () => (consensus ? votingPowerByOutcome(shownLeaderboard, n) : undefined),
    [consensus, shownLeaderboard, n]
  )

  const forecastsContract = useContract({
    address: FORECASTS_TABLE_ADDRESSES[chainSlug] ?? '',
    chain,
    abi: ForecastsTableABI.abi as any,
  })
  const forecastsTableName = FORECASTS_TABLE_NAMES[chainSlug] ?? ''

  const liveTipId = resolveLiveDePrizeId(chainSlug, deprizeId)
  const isLive = liveTipId == null || liveTipId === deprizeId
  const inputsLocked = !isLive || reported || marketLoading || n < 2
  const predictEnabled = !!rowActions({
    restricted: regionRestricted,
    bettingOpen: false,
    locked: inputsLocked,
    isCitizen: false,
    connected: !!account,
  }).find((action) => action.kind === 'predict')?.enabled

  const blockedReason = !isLive
    ? 'Forecasts are on the live generation.'
    : reported
    ? 'This prize has reported — forecasting is closed.'
    : null

  const applyConsensus = useCallback(
    (body: ForecastConsensus) => {
      setRosterPrize(prizeKey)
      setConsensus(body)
      setOverlays((prev) => pruneRosterOverlays(prev, body.leaderboard ?? [], labels))
      const mine = writerAddress
        ? body.leaderboard.find((row) => row.voterAddress === writerAddress)
        : undefined
      if (mine?.allocation?.length === n) {
        setSavedPick(pickFromAllocation(mine.allocation))
      }
    },
    [writerAddress, labels, n, prizeKey]
  )

  useEffect(() => {
    setSavedPick(null)
    setPreviousPick(null)
    setShareOffer(false)
    setSharePickName(null)
    setError(null)
    setConsensus(null)
    setOverlays([])
  }, [writerAddress, chainSlug, deprizeId])

  useEffect(() => {
    return subscribeRoster((notice) => {
      if (notice.chain !== chainSlug || notice.deprizeId !== deprizeId) return
      const address = notice.address.toLowerCase()
      setOverlays((prev) => [
        ...prev.filter((row) => row.address.toLowerCase() !== address),
        { address, pick: notice.pick, removed: notice.removed },
      ])
    })
  }, [chainSlug, deprizeId])

  const loadConsensus = useCallback(async () => {
    if (n < 2) return
    const res = await fetch(
      consensusQuery({
        chain: chainSlug,
        deprizeId,
        outcomes: n,
      })
    )
    if (!res.ok) return
    return (await res.json()) as ForecastConsensus
  }, [chainSlug, deprizeId, n])

  const refetchFresh = useCallback(async () => {
    if (n < 2) return
    const started = {
      address: account?.address?.toLowerCase(),
      chainSlug,
      deprizeId,
    }
    const res = await fetch(
      consensusQuery({
        chain: chainSlug,
        deprizeId,
        outcomes: n,
        fresh: true,
      })
    )
    if (!res.ok) return
    const body = (await res.json()) as ForecastConsensus
    // The write that triggered this refetch may have outlived a wallet switch.
    if (!sameForecastSession(sessionRef.current, started)) return
    applyConsensus(body)
  }, [account?.address, applyConsensus, chainSlug, deprizeId, n])

  useEffect(() => {
    if (n < 2) {
      setChanceLoading(false)
      return
    }
    let cancelled = false
    setChanceLoading(true)
    void (async () => {
      try {
        const body = await loadConsensus()
        // A wallet switch cancels this read. Applying it would restore the previous pick.
        if (cancelled || !body) return
        applyConsensus(body)
      } catch {
        // A failed roster read leaves the share blank. The window still opens.
      } finally {
        if (!cancelled) setChanceLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applyConsensus, loadConsensus, n])

  function rememberRow(allocation: number[], from: { address: string }) {
    setConsensus((prev) => {
      if (!prev) return prev
      const row = {
        voterAddress: from.address.toLowerCase(),
        citizenId: '',
        citizenName: from.address,
        citizenImage: undefined,
        allocation,
        weight: votingWeight,
        storedVmooney: votingWeight,
        liveVmooney: votingWeight,
        updatedAt: Math.floor(Date.now() / 1000),
        brier: null,
        skill: null,
      }
      const others = prev.leaderboard.filter((entry) => entry.voterAddress !== row.voterAddress)
      return { ...prev, leaderboard: [row, ...others] }
    })
  }

  /** Guest writes name the chain themselves. Only the active wallet can be on another network. */
  async function onPrizeNetwork(writer: { address: string }): Promise<boolean> {
    if (writer.address.toLowerCase() !== activeAccount?.address?.toLowerCase()) return true
    return readyToSign()
  }

  async function commitPick(
    index: number,
    from?: typeof account,
    displayName?: string
  ): Promise<boolean> {
    let writer = from ?? account
    if (!writer) return false
    if (!forecastsContract || !forecastsTableName) {
      setError('Predictions are not available on this network yet.')
      return false
    }
    if (!(await onPrizeNetwork(writer))) return false
    const started = {
      address: writer.address.toLowerCase(),
      chainSlug,
      deprizeId,
    }
    setError(null)
    setWriting(true)
    const allocation = allocationForPick(index, n)
    try {
      toast.loading('Covering gas…', { id: 'forecast-gas', style: toastStyle })
      const gas = await requestForecastGas({
        writer,
        chainId: chain.id,
        deprizeId,
        canRenewGuest: forecastWriter.canRenewGuest,
        getToken: getAccessToken,
        renewGuest: forecastWriter.renewGuestWriter,
      })
      toast.dismiss('forecast-gas')
      if (gas.writer !== writer) {
        writer = gas.writer
        started.address = writer.address.toLowerCase()
      }
      if (!gas.reply.ok) {
        if (sameForecastSession(sessionRef.current, started)) {
          setError(forecastGasErrorMessage(gas.reply))
        }
        return false
      }
      const vote = encodeForecastVote(allocation, votingWeight)
      const txHash = await writeForecastVote({
        forecastsContract,
        account: writer,
        forecastsTableName,
        chainId: chain.id,
        voteId: deprizeForecastVoteId(deprizeId, chainSlug),
        address: writer.address,
        vote,
      })
      if (txHash) {
        void sendOnchainNotification(
          '/api/deprize/prediction-notification',
          { txHash, kind: 'predict' },
          { label: 'prediction-notification' }
        )
      }
      // The gateway cannot see this row yet. Keep it locally so signing into
      // an existing account can still move it. `from` is set on the first
      // predict, before the guest flag has re-rendered.
      if (forecastWriter.isGuest || (from && !activeAccount)) {
        rememberGuestForecast({ chainSlug, deprizeId, vote, from: writer.address })
      }
      notifyRoster({
        chain: chainSlug,
        deprizeId,
        address: writer.address,
        pick: labels[index],
        removed: false,
      })
      // The signature can outlive a wallet switch. The new wallet's Undo
      // would otherwise delete or replace that wallet's forecast.
      if (!sameForecastSession(sessionRef.current, started)) return false
      setPreviousPick(savedPick)
      setSavedPick(index)
      setShareOffer(true)
      const windowName = resolvedSharePick(displayName, null, null)
      if (windowName) shareNamesRef.current.set(index, windowName)
      setSharePickName(
        resolvedSharePick(displayName, shareNamesRef.current.get(index), labels[index])
      )
      rememberRow(allocation, writer)
      toast.success('Prediction saved', { style: toastStyle })
      fireDePrizeConfetti()
      await refetchFresh()
      return true
    } catch (err: any) {
      toast.dismiss('forecast-gas')
      if (sameForecastSession(sessionRef.current, started)) {
        setError(walletErrorMessage(err, 'Could not save your prediction.'))
      }
      return false
    } finally {
      setWriting(false)
    }
  }

  async function clearPick() {
    if (!account || !forecastsContract) return
    if (!(await onPrizeNetwork(account))) return
    const writer = account
    const started = {
      address: writer.address.toLowerCase(),
      chainSlug,
      deprizeId,
    }
    setError(null)
    setWriting(true)
    try {
      await clearForecastVote({
        forecastsContract,
        account: writer,
        voteId: deprizeForecastVoteId(deprizeId, chainSlug),
      })
      if (forecastWriter.isGuest || !activeAccount) forgetGuestForecast(chainSlug, deprizeId)
      const clearedPick = savedPick != null ? labels[savedPick] : undefined
      notifyRoster({
        chain: chainSlug,
        deprizeId,
        address: writer.address,
        pick: clearedPick,
        removed: true,
      })
      if (!sameForecastSession(sessionRef.current, started)) return
      setSavedPick(null)
      setPreviousPick(null)
      setShareOffer(false)
      setSharePickName(null)
      toast.success('Prediction removed', { style: toastStyle })
      await refetchFresh()
    } catch (err: any) {
      if (sameForecastSession(sessionRef.current, started)) {
        setError(walletErrorMessage(err, 'Could not remove your prediction.'))
      }
    } finally {
      setWriting(false)
    }
  }

  async function predict(index: number, displayName?: string): Promise<boolean> {
    const plan = tapPlan({
      index,
      savedPick,
      writing,
      connected: !!account,
      isCitizen: false,
      locked: inputsLocked,
    })
    if (plan.action === 'connect') {
      setWriting(true)
      const guest = await forecastWriter.ensureWriter().finally(() => setWriting(false))
      if (!guest) {
        login()
        return false
      }
      return commitPick(index, guest, displayName)
    }
    if (plan.action !== 'write') return false
    return commitPick(plan.index, undefined, displayName)
  }

  // A guest who signed in to an existing account left their pick in
  // localStorage (useForecastWriter.switchToExistingAccount).
  useGuestForecastHandoff({
    chainSlug,
    deprizeId,
    accountAddress: activeAccount?.address,
    isGuest: forecastWriter.isGuest,
    rosterReady: rosterPrize === prizeKey && consensus != null,
    inputsLocked,
    writing,
    savedPick,
    n,
    commitPick,
    networkReady: !wrongNetwork,
    ensureNetwork: switchToChain,
    networkLabel: chainLabel,
    signer: account,
  })

  function undo() {
    const plan = undoPlan({
      savedPick,
      previousPick,
      writing,
      locked: inputsLocked,
    })
    if (plan.action === 'write') void commitPick(plan.index)
    if (plan.action === 'clear') void clearPick()
  }

  return {
    connected: !!account,
    signedOutPredict: !account,
    isGuest: forecastWriter.isGuest,
    signedIn: !!activeAccount,
    onExistingAccount: () => void forecastWriter.switchToExistingAccount(),
    votingPowerLoading: !!activeAccount && votingPowerLoading,
    regionRestricted,
    savedPick,
    shareOffer,
    sharePickName,
    writing,
    error,
    blockedReason,
    predictEnabled,
    undoEnabled: canUndo({ savedPick, writing, locked: inputsLocked }),
    chanceLoading,
    votingPower,
    onConnect: () => {
      login()
    },
    predict,
    undo,
  }
}
