import confetti from 'canvas-confetti'
import ConditionalTokensABI from 'const/abis/ConditionalTokens.json'
import DePrizeRedeemABI from 'const/abis/DePrizeRedeem.json'
import LMSRWithTWAP from 'const/abis/LMSRWithTWAP.json'
import WETHABI from 'const/abis/WETH.json'
import {
  LMSR_WITH_TWAP_ADDRESSES,
  CONDITIONAL_TOKEN_ADDRESSES,
  COLLATERAL_TOKEN_ADDRESSES,
  COLLATERAL_DECIMALS,
  ORACLE_ADDRESS,
  OPERATOR_ADDRESS,
  DEFAULT_CHAIN_V5,
  DEPRIZE_REDEEM_ADDRESSES,
  DEPRIZE_QUESTION_ID,
  DEPRIZE_PLAY_ID,
} from 'const/config'
import dynamic from 'next/dynamic'
import {
  type CSSProperties,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import toast from 'react-hot-toast'
import {
  createThirdwebClient,
  defineChain,
  prepareContractCall,
  readContract,
  sendAndConfirmTransaction,
} from 'thirdweb'
import { eth_getBalance, getRpcClient } from 'thirdweb/rpc'
import { OUTCOME_COLORS } from '@/lib/deprize/constants'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { getChainById, getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useActiveAccount, useLogin, useWallets } from '@/lib/wallet/hooks'
import ActionButton from '@/components/admin/ActionButton'
import tools from '@/components/admin/AdminTools.module.css'
import type { OddsSample } from '@/components/deprize/OddsHistoryChart'
import styles from '@/components/deprize/Play.module.css'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import SiteDialog from '@/components/layout/SiteDialog'

// Charting lib touches window; load it client-side only to avoid SSR mismatch.
const OddsHistoryChart = dynamic(() => import('@/components/deprize/OddsHistoryChart'), {
  ssr: false,
})

/** Play-harness only — production DePrize UI sizes outcomes from teamIds.length. */
const PLAY_MAX_OUTCOMES = 3
const MAX_OUTCOMES = PLAY_MAX_OUTCOMES

const keyColor = (index: number) =>
  ({ '--key': OUTCOME_COLORS[index % OUTCOME_COLORS.length] } as CSSProperties)

// Don't record odds samples more often than this (live poll + post-trade
// refreshes would otherwise spam near-identical points).
const ODDS_SAMPLE_MIN_MS = 8000
const ODDS_HISTORY_MAX = 1000
const ODDS_POLL_MS = 30000

const ZERO_BYTES32 = '0x0000000000000000000000000000000000000000000000000000000000000000'
const UNIT = 10n ** BigInt(COLLATERAL_DECIMALS)
const MAX_UINT256 = (1n << 256n) - 1n

// Keep a little native ETH back for gas when auto-wrapping a bet (wrap + approve
// + trade is ~3 txs). Used both to gate the UI and guard the wrap in buy().
const GAS_RESERVE_WEI = 10n ** 15n // 0.001 ETH
const GAS_RESERVE_ETH = Number(GAS_RESERVE_WEI) / 1e18

// Dedicated read client with RPC batching DISABLED (maxBatchSize: 1). Batching is
// broken in this thirdweb/viem version: when several eth_call results come back
// in one JSON-RPC batch response, the decoder returns `undefined` for some of
// them ("Cannot read properties of undefined (reading 'buffer')"), which silently
// blanks the whole page. So each call goes on its own.
//
// The flip side of no batching is request volume, and the chain RPC is a single
// Infura endpoint shared with the rest of the app — so we additionally cap
// concurrency and retry on 429 (see rpcRead below) to stay under the rate limit.
const readClient = createThirdwebClient({
  clientId: process.env.NEXT_PUBLIC_THIRDWEB_CLIENT_ID as string,
  config: { rpc: { maxBatchSize: 1, fetch: { requestTimeoutMs: 15000 } } },
})

// Read through thirdweb's RPC edge (derived from the client id) rather than the
// app's hardcoded Infura endpoint. The whole app shares that one Infura key, so
// this page's reads kept tripping its 429 rate limit. defineChain(<id>) with no
// explicit rpc makes thirdweb use https://<id>.rpc.thirdweb.com/<clientId>,
// isolating these reads from the app's Infura traffic and its limit.
const READ_CHAIN = defineChain(DEFAULT_CHAIN_V5.id)

// ---- Concurrency-limited, 429-retrying read layer ----
// Never let more than a few reads hit Infura at once (the app makes its own
// requests too), and back off + retry the occasional "429 Too Many Requests".
const MAX_CONCURRENT_READS = 3
let activeReads = 0
const readQueue: Array<() => void> = []
const acquireRead = () =>
  new Promise<void>((resolve) => {
    if (activeReads < MAX_CONCURRENT_READS) {
      activeReads++
      resolve()
    } else {
      readQueue.push(resolve)
    }
  })
const releaseRead = () => {
  activeReads = Math.max(0, activeReads - 1)
  const next = readQueue.shift()
  if (next) {
    activeReads++
    next()
  }
}
async function rpcRead<T = any>(args: Parameters<typeof readContract>[0]): Promise<T> {
  await acquireRead()
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return (await readContract(args)) as T
      } catch (e: any) {
        const msg = `${e?.message ?? ''} ${e?.shortMessage ?? ''}`.toLowerCase()
        const rateLimited =
          msg.includes('429') || msg.includes('too many requests') || msg.includes('-32005')
        if (rateLimited && attempt < 5) {
          await new Promise((r) => setTimeout(r, 350 * 2 ** attempt))
          continue
        }
        throw e
      }
    }
  } finally {
    releaseRead()
  }
}

// LMSRWithTWAP.stage()
enum MarketStage {
  Running = 0,
  Paused = 1,
  Closed = 2,
}

type Outcome = {
  index: number
  probability: number // %
  balance: number // outcome tokens (== ETH payout if this outcome wins, 1:1)
  balanceWei?: bigint // exact wei balance (float `balance` is display-only)
  positionId: bigint
}

const emptyOutcomes = (): Outcome[] =>
  Array.from({ length: MAX_OUTCOMES }, (_, i) => ({
    index: i,
    probability: NaN,
    balance: NaN,
    positionId: 0n,
  }))

const fmt = (n: number, d = 4) =>
  Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d }) : '—'

const toWei = (v: string): bigint => {
  if (!v || Number(v) <= 0) return 0n
  const [whole, frac = ''] = v.split('.')
  const fracPadded = (frac + '0'.repeat(COLLATERAL_DECIMALS)).slice(0, COLLATERAL_DECIMALS)
  try {
    return BigInt(whole || '0') * UNIT + BigInt(fracPadded || '0')
  } catch {
    return 0n
  }
}

/**
 * DePrize play harness.
 *
 * A throwaway, dev-facing page that talks DIRECTLY to the already-deployed
 * Gnosis Conditional Tokens + LMSRWithTWAP market (the same stack `DePrizeMint`
 * wraps). It exists to validate the market layer end-to-end with a real wallet
 * before we build the full DePrize bet/positions/claim UI on top.
 *
 * NOTE: a real DePrize bet additionally routes a 5% prize slice into the bound
 * mission's Juicebox project (minting that mission's token) and refunds leftover
 * ETH — that wrapper is `DePrizeMint.bet`, exercised by the M3 fork test. This
 * page is the underlying market only.
 */
export default function DePrizePlay() {
  const account = useActiveAccount()
  const userAddress = account?.address
  const { login } = useLogin()
  const { wallets } = useWallets()

  // Derive the active chain from the connected wallet. Fall back to
  // DEFAULT_CHAIN_V5 when no wallet is connected so reads still work.
  const chain = useMemo(() => {
    const walletChainId = wallets?.[0]?.chainId
    if (walletChainId) {
      const id = Number(walletChainId.split(':')[1])
      const found = getChainById(id)
      if (found) return found
    }
    return DEFAULT_CHAIN_V5
  }, [wallets])

  const chainSlug = getChainSlug(chain)

  const lmsrAddress = LMSR_WITH_TWAP_ADDRESSES[chainSlug]
  const ctfAddress = CONDITIONAL_TOKEN_ADDRESSES[chainSlug]
  const wethAddress = COLLATERAL_TOKEN_ADDRESSES[chainSlug]

  // Dynamic read chain derived from the wallet chain (uses thirdweb RPC edge).
  const readChain = useMemo(() => defineChain(chain.id), [chain])

  const [betAmount, setBetAmount] = useState('')
  const [depositAmount, setDepositAmount] = useState('0.01')
  const [outcomes, setOutcomes] = useState<Outcome[]>(emptyOutcomes)
  const [oddsHistory, setOddsHistory] = useState<OddsSample[]>([])
  const [sellQuotes, setSellQuotes] = useState<Map<number, number>>(new Map())
  const [costBasis, setCostBasis] = useState<Record<number, number>>({})
  const [conditionId, setConditionId] = useState<string | undefined>()
  const [stage, setStage] = useState<number | undefined>()
  const [feePct, setFeePct] = useState<number | undefined>()
  // Collateral (WETH) the market currently holds — this is exactly what
  // withdrawFees() pays out to the owner (MarketMaker.withdrawFees transfers
  // collateralToken.balanceOf(market)).
  const [marketFeesWei, setMarketFeesWei] = useState<bigint | undefined>()
  // CTF resolution state (M4): 0 denominator = unresolved; afterwards the
  // payout vector determines what each held outcome token redeems for.
  const [payoutDen, setPayoutDen] = useState<bigint | undefined>()
  const [payoutNums, setPayoutNums] = useState<bigint[]>([])
  // Oracle resolution inputs (mirrors DePrizeResolve.s.sol pre-flight).
  const [questionId, setQuestionId] = useState(DEPRIZE_QUESTION_ID)
  // DePrizeRedeem helper testing (M4): the helper needs a deployed registry
  // with a DePrize bound to this market's condition; both are inputs so the
  // harness works the moment they're deployed (persisted per market).
  const [helperAddress, setHelperAddress] = useState(DEPRIZE_REDEEM_ADDRESSES[chainSlug] ?? '')
  const [helperDeprizeId, setHelperDeprizeId] = useState(String(DEPRIZE_PLAY_ID))
  const [helperPreview, setHelperPreview] = useState<number | undefined>()
  const [helperPreviewWei, setHelperPreviewWei] = useState<bigint | undefined>()
  const [helperApproved, setHelperApproved] = useState<boolean | undefined>()
  // Bumped after a tx so reads that don't otherwise depend on changing state
  // (e.g. the helper previewRedeem) refetch. `claimed` flips once the wallet
  // has redeemed so the claim card can show a settled state instead of a stale
  // amount.
  const [refreshNonce, setRefreshNonce] = useState(0)
  const [claimed, setClaimed] = useState(false)
  const [wethBalance, setWethBalance] = useState<number | undefined>()
  const [nativeBalance, setNativeBalance] = useState<number | undefined>()
  const [ctfApproved, setCtfApproved] = useState<boolean | undefined>()
  const [loadError, setLoadError] = useState<string | undefined>()
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)

  // Modals
  const [addFundsOpen, setAddFundsOpen] = useState(false)
  const [betIndex, setBetIndex] = useState<number | null>(null)
  const [betQuote, setBetQuote] = useState<{ qty: number; exact: boolean } | null>(null)

  // Static-per-market values (conditionId, position ids, fee) never change, so
  // resolve them once and reuse — keeps every refresh to the dynamic reads.
  // Reset when the chain changes (different market, different condition).
  const staticRef = useRef<{
    conditionId: string
    positionIds: bigint[]
    feePct?: number
  } | null>(null)
  const prevChainIdRef = useRef<number>(chain.id)
  if (prevChainIdRef.current !== chain.id) {
    prevChainIdRef.current = chain.id
    staticRef.current = null
  }

  // Read contracts: no-batching client (avoids the viem batch-decode bug) on
  // thirdweb's RPC edge (avoids the shared Infura key's 429 rate limit).
  const lmsr = useContract({
    address: lmsrAddress,
    chain: readChain,
    abi: LMSRWithTWAP.abi as any,
    forwardClient: readClient,
  })
  const ctf = useContract({
    address: ctfAddress,
    chain: readChain,
    abi: ConditionalTokensABI as any,
    forwardClient: readClient,
  })
  const weth = useContract({
    address: wethAddress,
    chain: readChain,
    abi: WETHABI as any,
    forwardClient: readClient,
  })
  // Write contracts: app's shared client, consistent with the connected account.
  const lmsrW = useContract({
    address: lmsrAddress,
    chain,
    abi: LMSRWithTWAP.abi as any,
  })
  const ctfW = useContract({
    address: ctfAddress,
    chain,
    abi: ConditionalTokensABI as any,
  })
  const wethW = useContract({
    address: wethAddress,
    chain,
    abi: WETHABI as any,
  })
  // M4 redemption helper (address comes from config or the harness input).
  const validHelper = /^0x[0-9a-fA-F]{40}$/.test(helperAddress)
  const helper = useContract({
    address: validHelper ? helperAddress : '',
    chain: readChain,
    abi: DePrizeRedeemABI as any,
    forwardClient: readClient,
  })
  const helperW = useContract({
    address: validHelper ? helperAddress : '',
    chain,
    abi: DePrizeRedeemABI as any,
  })

  const isOracle = !!userAddress && userAddress.toLowerCase() === ORACLE_ADDRESS.toLowerCase()
  const isOperator = !!userAddress && userAddress.toLowerCase() === OPERATOR_ADDRESS.toLowerCase()

  const configured = !!lmsrAddress && !!ctfAddress && !!wethAddress

  const betAmountWei = useMemo(() => toWei(betAmount), [betAmount])
  const depositAmountWei = useMemo(() => toWei(depositAmount), [depositAmount])
  const betAmountNum = Number(betAmountWei) / Number(UNIT)

  // ---- Live odds history (Polymarket-style) ----
  // Persisted per-market in localStorage so the chart survives reloads and
  // accumulates over time even though there's no on-chain price series.
  const oddsStorageKey = useMemo(
    () => (lmsrAddress ? `deprize:oddsHistory:v1:${lmsrAddress}` : null),
    [lmsrAddress]
  )

  useEffect(() => {
    if (!oddsStorageKey || typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(oddsStorageKey)
      setOddsHistory(raw ? (JSON.parse(raw) as OddsSample[]) : [])
    } catch {
      setOddsHistory([])
    }
  }, [oddsStorageKey])

  const recordOddsSample = useCallback(
    (probs: number[]) => {
      if (!probs.length || probs.some((p) => !Number.isFinite(p))) return
      setOddsHistory((prev) => {
        const last = prev[prev.length - 1]
        const now = Date.now()
        if (last && now - last.t < ODDS_SAMPLE_MIN_MS) {
          // Too soon since the last point: skip unless the odds actually moved
          // (e.g. a fresh trade), so we capture real changes immediately
          // without piling up near-identical points from the live poll.
          const moved = probs.some((p, i) => Math.abs(p - last.p[i]) > 0.05)
          if (!moved) return prev
        }
        const next = [...prev, { t: now, p: probs }].slice(-ODDS_HISTORY_MAX)
        if (oddsStorageKey && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(oddsStorageKey, JSON.stringify(next))
          } catch {
            /* quota / private mode — chart just won't persist */
          }
        }
        return next
      })
    },
    [oddsStorageKey]
  )

  const loadMarket = useCallback(async () => {
    if (!lmsr || !ctf || !weth) return
    setLoading(true)
    setLoadError(undefined)
    try {
      // 1) Static data (only the first time): condition id, position ids, fee.
      if (!staticRef.current) {
        const cond = await rpcRead<string>({
          contract: lmsr,
          method: 'conditionIds' as string,
          params: [0n],
        })
        const positionIds: bigint[] = []
        for (let i = 0; i < MAX_OUTCOMES; i++) {
          const indexSet = BigInt(1 << i)
          const collectionId = await rpcRead<string>({
            contract: ctf,
            method: 'getCollectionId' as string,
            params: [ZERO_BYTES32, cond, indexSet],
          })
          const pid = await rpcRead<bigint>({
            contract: ctf,
            method: 'getPositionId' as string,
            params: [wethAddress, collectionId],
          })
          positionIds.push(pid)
        }
        const fee = await rpcRead<bigint>({
          contract: lmsr,
          method: 'fee' as string,
          params: [],
        })
          .then((v) => (Number(v) / 1e18) * 100)
          .catch(() => undefined)
        staticRef.current = { conditionId: cond, positionIds, feePct: fee }
        setConditionId(cond)
        setFeePct(fee)
      }
      const { conditionId: cond, positionIds } = staticRef.current

      // 2) Dynamic data, concurrency-limited under the hood (rpcRead).
      const [stg, prices, balances, wb, nb, approved, den, nums, mktFees] = await Promise.all([
        rpcRead({ contract: lmsr, method: 'stage' as string, params: [] })
          .then((v) => Number(v))
          .catch(() => undefined),
        Promise.all(
          Array.from({ length: MAX_OUTCOMES }, (_, i) =>
            rpcRead({
              contract: lmsr,
              method: 'calcMarginalPrice' as string,
              params: [i],
            })
              .then((p) => (Number(p as bigint) / 2 ** 64) * 100)
              .catch(() => NaN)
          )
        ),
        userAddress
          ? Promise.all(
              positionIds.map((pid) =>
                rpcRead({
                  contract: ctf,
                  method: 'balanceOf' as string,
                  params: [userAddress, pid],
                })
                  .then((b) => b as bigint)
                  .catch(() => undefined)
              )
            )
          : Promise.resolve(positionIds.map(() => undefined)),
        userAddress
          ? rpcRead({
              contract: weth,
              method: 'balanceOf' as string,
              params: [userAddress],
            })
              .then((b) => Number(b as bigint) / Number(UNIT))
              .catch(() => undefined)
          : Promise.resolve(undefined),
        userAddress
          ? eth_getBalance(getRpcClient({ client: readClient, chain: readChain }), {
              address: userAddress,
            })
              .then((b) => Number(b) / Number(UNIT))
              .catch(() => undefined)
          : Promise.resolve(undefined),
        userAddress
          ? rpcRead({
              contract: ctf,
              method: 'isApprovedForAll' as string,
              params: [userAddress, lmsrAddress],
            })
              .then((a) => a as boolean)
              .catch(() => undefined)
          : Promise.resolve(undefined),
        rpcRead({
          contract: ctf,
          method: 'payoutDenominator' as string,
          params: [cond],
        })
          .then((v) => v as bigint)
          .catch(() => undefined),
        Promise.all(
          Array.from({ length: MAX_OUTCOMES }, (_, i) =>
            rpcRead({
              contract: ctf,
              method: 'payoutNumerators' as string,
              params: [cond, BigInt(i)],
            })
              .then((v) => v as bigint)
              .catch(() => 0n)
          )
        ),
        rpcRead({
          contract: weth,
          method: 'balanceOf' as string,
          params: [lmsrAddress],
        })
          .then((v) => v as bigint)
          .catch(() => undefined),
      ])

      setStage(stg)
      setWethBalance(wb)
      setNativeBalance(nb)
      setCtfApproved(approved)
      setPayoutDen(den)
      setPayoutNums(nums)
      setMarketFeesWei(mktFees)
      // close() sweeps the AMM's outcome inventory to the owner, after which
      // calcMarginalPrice returns a meaningless uniform 1/N. Prices stay valid
      // while Paused (inventory is untouched), so only blank them once Closed;
      // on a Closed market the real "odds" are the reported payout vector shown
      // in the resolution UI. Only append chart samples while actively trading.
      const pricesValid = stg !== MarketStage.Closed
      if (stg === MarketStage.Running) recordOddsSample(prices as number[])
      setOutcomes(
        positionIds.map((pid, i) => {
          const balWei = balances[i] as bigint | undefined
          return {
            index: i,
            probability: pricesValid ? (prices[i] as number) : NaN,
            balance: balWei !== undefined ? Number(balWei) / Number(UNIT) : NaN,
            balanceWei: balWei,
            positionId: pid,
          }
        })
      )
    } catch (err: any) {
      console.error('[deprize-play] loadMarket failed', err)
      setLoadError(err?.shortMessage || err?.message || 'Failed to read the market.')
    } finally {
      setLoading(false)
    }
  }, [lmsr, ctf, weth, userAddress, wethAddress, lmsrAddress, recordOddsSample])

  useEffect(() => {
    loadMarket()
  }, [loadMarket])

  // Live poll for the odds chart: a cheap read of just the marginal prices on a
  // timer (no spinner, no balance reads) so the chart keeps ticking while the
  // page is open. Pauses when the tab is hidden to avoid wasting RPC.
  useEffect(() => {
    // Marginal prices are only meaningful odds while the market is Running;
    // once Paused/Closed they don't move (or reset to a uniform 1/N on close),
    // so stop polling rather than flat-lining or corrupting the chart.
    if (!lmsr || stage !== MarketStage.Running) return
    let stopped = false
    const tick = async () => {
      if (stopped || (typeof document !== 'undefined' && document.hidden)) return
      try {
        const prices = await Promise.all(
          Array.from({ length: MAX_OUTCOMES }, (_, i) =>
            rpcRead({
              contract: lmsr,
              method: 'calcMarginalPrice' as string,
              params: [i],
            })
              .then((p) => (Number(p as bigint) / 2 ** 64) * 100)
              .catch(() => NaN)
          )
        )
        recordOddsSample(prices)
      } catch {
        /* transient RPC error — next tick will retry */
      }
    }
    const id = setInterval(tick, ODDS_POLL_MS)
    return () => {
      stopped = true
      clearInterval(id)
    }
  }, [lmsr, stage, recordOddsSample])

  // When the oracle resolves (reportPayouts), the "real" odds collapse to the
  // payout vector: the winner -> 100%, losers -> 0% (or an equal split on a
  // no-winner refund). Append that as a final chart point so the graph snaps to
  // the outcome. Closing alone does NOT do this — only resolution declares a
  // winner. Fires once per resolution.
  // A new market/condition means a fresh claim state.
  useEffect(() => {
    setClaimed(false)
  }, [conditionId, userAddress])

  const resolvedSnapRef = useRef(false)
  useEffect(() => {
    const den = payoutDen
    if (den === undefined || den <= 0n) {
      resolvedSnapRef.current = false
      return
    }
    if (resolvedSnapRef.current) return
    const finalOdds = Array.from({ length: MAX_OUTCOMES }, (_, i) =>
      i < payoutNums.length ? (Number(payoutNums[i]) / Number(den)) * 100 : NaN
    )
    recordOddsSample(finalOdds)
    resolvedSnapRef.current = true
  }, [payoutNums, payoutDen, recordOddsSample])

  // Celebratory burst on a successful bet/claim so the action clearly "worked".
  const fireConfetti = useCallback(() => {
    confetti({
      particleCount: 150,
      spread: 100,
      origin: { y: 0.6 },
      shapes: ['circle', 'star'],
      colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
    })
  }, [])

  // The just-mined block can lag the RPC briefly; refresh now and once more
  // shortly after so balances/odds reflect the tx without a manual refresh.
  // Bumping refreshNonce also re-runs the helper preview/approval read, which
  // otherwise has no reason to refetch after a redeem.
  const refreshSoon = useCallback(() => {
    loadMarket()
    setRefreshNonce((n) => n + 1)
    setTimeout(() => {
      loadMarket()
      setRefreshNonce((n) => n + 1)
    }, 2500)
  }, [loadMarket])

  // Cost basis (what the user has bet per outcome) — there's no on-chain record
  // of it, so we track it client-side to show profit. Per market + wallet.
  const costStorageKey = useMemo(
    () =>
      lmsrAddress && userAddress ? `deprize:costBasis:v1:${lmsrAddress}:${userAddress}` : null,
    [lmsrAddress, userAddress]
  )

  useEffect(() => {
    if (!costStorageKey || typeof window === 'undefined') {
      setCostBasis({})
      return
    }
    try {
      const raw = window.localStorage.getItem(costStorageKey)
      setCostBasis(raw ? (JSON.parse(raw) as Record<number, number>) : {})
    } catch {
      setCostBasis({})
    }
  }, [costStorageKey])

  const persistCostBasis = useCallback(
    (next: Record<number, number>) => {
      if (costStorageKey && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(costStorageKey, JSON.stringify(next))
        } catch {
          /* private mode / quota — profit just won't persist */
        }
      }
    },
    [costStorageKey]
  )

  const addCostBasis = useCallback(
    (index: number, deltaEth: number) => {
      setCostBasis((prev) => {
        const next = {
          ...prev,
          [index]: Math.max(0, (prev[index] ?? 0) + deltaEth),
        }
        persistCostBasis(next)
        return next
      })
    },
    [persistCostBasis]
  )

  const resetCostBasis = useCallback(
    (index: number) => {
      setCostBasis((prev) => {
        const next = { ...prev, [index]: 0 }
        persistCostBasis(next)
        return next
      })
    },
    [persistCostBasis]
  )

  const clearCostBasis = useCallback(() => {
    setCostBasis({})
    if (costStorageKey && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(costStorageKey)
      } catch {
        /* ignore */
      }
    }
  }, [costStorageKey])

  // ---- DePrizeRedeem helper (M4) ----
  // Persist the harness inputs per market so they survive reloads.
  const helperStorageKey = useMemo(
    () => (lmsrAddress ? `deprize:redeemHelper:v1:${lmsrAddress}` : null),
    [lmsrAddress]
  )

  useEffect(() => {
    if (!helperStorageKey || typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(helperStorageKey)
      if (raw) {
        const saved = JSON.parse(raw) as { address?: string }
        if (saved.address) setHelperAddress(saved.address)
      } else {
        const slug = getChainSlug(chain)
        setHelperAddress(DEPRIZE_REDEEM_ADDRESSES[slug] ?? '')
      }
      // The play market is bound to a fixed registry DePrize, so always drive the
      // helper from config rather than a (possibly stale) saved id — otherwise
      // previewRedeem reads the wrong DePrize and shows 0.
      setHelperDeprizeId(String(DEPRIZE_PLAY_ID))
    } catch {
      /* ignore */
    }
  }, [helperStorageKey, chain])

  useEffect(() => {
    if (!helperStorageKey || typeof window === 'undefined') return
    try {
      window.localStorage.setItem(helperStorageKey, JSON.stringify({ address: helperAddress }))
    } catch {
      /* ignore */
    }
  }, [helperStorageKey, helperAddress, helperDeprizeId])

  // Live preview of what the helper would pay the connected wallet, plus
  // whether the wallet has already granted it the CTF operator approval.
  useEffect(() => {
    setHelperPreview(undefined)
    setHelperPreviewWei(undefined)
    setHelperApproved(undefined)
    if (!validHelper || !helper || !ctf || !userAddress) return
    const deprizeId = helperDeprizeId.trim()
    if (!/^\d+$/.test(deprizeId)) return
    let cancelled = false
    ;(async () => {
      const [preview, approved] = await Promise.all([
        rpcRead<bigint>({
          contract: helper,
          method: 'previewRedeem' as string,
          params: [BigInt(deprizeId), userAddress],
        }).catch(() => undefined),
        rpcRead<boolean>({
          contract: ctf,
          method: 'isApprovedForAll' as string,
          params: [userAddress, helperAddress],
        }).catch(() => undefined),
      ])
      if (cancelled) return
      setHelperPreviewWei(preview)
      setHelperPreview(
        preview === undefined
          ? undefined
          : Number(preview / UNIT) + Number(preview % UNIT) / Number(UNIT)
      )
      setHelperApproved(approved)
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    validHelper,
    helper,
    ctf,
    userAddress,
    helperAddress,
    helperDeprizeId,
    payoutDen,
    refreshNonce,
  ])

  // Sell-out quote: for each outcome the user holds, compute the ETH they'd
  // receive by selling their full position right now (calcNetCost with negative
  // amounts returns negative collateral, i.e. what the LMSR pays back).
  useEffect(() => {
    // Selling back to the AMM only works while Running (trade() is
    // atStage(Running)); on a Paused/Closed market calcNetCost is undefined
    // behaviour (and can go negative once inventory is swept), so don't quote.
    if (!lmsr || stage !== MarketStage.Running) {
      setSellQuotes(new Map())
      return
    }
    const held = outcomes.filter((o) => Number.isFinite(o.balance) && o.balance > 0)
    if (!held.length) {
      setSellQuotes(new Map())
      return
    }
    let cancelled = false
    ;(async () => {
      const entries = await Promise.all(
        held.map(async (o) => {
          try {
            const balWei = o.balanceWei ?? BigInt(Math.floor(o.balance * 1e18))
            const amounts = Array.from({ length: MAX_OUTCOMES }, (_, j) =>
              j === o.index ? -balWei : 0n
            )
            const net = await rpcRead<bigint>({
              contract: lmsr,
              method: 'calcNetCost' as string,
              params: [amounts],
            }) // negative — collateral returned
            return [o.index, Number(-net) / Number(UNIT)] as [number, number]
          } catch {
            return null
          }
        })
      )
      if (cancelled) return
      setSellQuotes(new Map(entries.filter((e): e is [number, number] => e !== null)))
    })()
    return () => {
      cancelled = true
    }
  }, [lmsr, outcomes, stage])

  // Inverse of the LMSR cost curve: how many outcome tokens does `targetWei`
  // of collateral buy? calcNetCost is monotonic in quantity, so binary search.
  const lmsrNetCost = useCallback(
    async (index: number, qty: bigint) => {
      const amounts = Array.from({ length: MAX_OUTCOMES }, (_, j) => (j === index ? qty : 0n))
      return await rpcRead<bigint>({
        contract: lmsr!,
        method: 'calcNetCost' as string,
        params: [amounts],
      })
    },
    [lmsr]
  )

  // How many outcome tokens does `targetWei` of collateral actually buy, given
  // LMSR price impact? Net cost is monotonic in qty and always <= qty (marginal
  // price <= 1), so qty for a given cost is >= cost. We grow an upper bound from
  // targetWei (never from the 1/price estimate, which is wildly off in thin
  // markets and ruins the search precision), then binary search.
  const quoteQtyForCost = useCallback(
    async (index: number, targetWei: bigint) => {
      if (!lmsr || targetWei <= 0n) return 0n
      let lo = 0n
      let hi = targetWei
      for (let k = 0; k < 48; k++) {
        const c = await lmsrNetCost(index, hi)
        if (c >= targetWei) break
        lo = hi
        hi *= 2n
      }
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2n
        if (mid <= lo) break
        const c = await lmsrNetCost(index, mid)
        if (c <= targetWei) lo = mid
        else hi = mid
      }
      return lo
    },
    [lmsr, lmsrNetCost]
  )

  // Live payout for the open Bet modal: the REAL, price-impact-aware amount from
  // calcNetCost (each winning token redeems for 1 ETH, so payout == tokens). We
  // never show the naive 1/price estimate — in a thin market it's off by orders
  // of magnitude (it ignores that your own buy pushes the price up). Only ever
  // runs for the ONE selected outcome, so request volume stays small.
  const [betQuoting, setBetQuoting] = useState(false)
  useEffect(() => {
    if (betIndex === null || betAmountWei <= 0n) {
      setBetQuote(null)
      setBetQuoting(false)
      return
    }
    let cancelled = false
    setBetQuote(null)
    setBetQuoting(true)
    const t = setTimeout(async () => {
      try {
        const q = await quoteQtyForCost(betIndex, betAmountWei)
        if (!cancelled) {
          setBetQuote({ qty: Number(q) / Number(UNIT), exact: true })
        }
      } catch (err) {
        console.warn('[deprize-play] payout quote failed', err)
        if (!cancelled) setBetQuote(null)
      } finally {
        if (!cancelled) setBetQuoting(false)
      }
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [betIndex, betAmountWei, quoteQtyForCost])

  // MetaMask occasionally hands back a stale nonce when a second tx is built
  // immediately after the first mined (NONCE_EXPIRED). Retry those a couple of
  // times after a short pause.
  const sendTx = useCallback(
    async (transaction: any) => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await sendAndConfirmTransaction({
            account: account!,
            transaction,
          })
        } catch (e: any) {
          const msg = `${e?.message || ''} ${e?.shortMessage || ''}`.toLowerCase()
          const retryable =
            msg.includes('nonce') ||
            msg.includes('replacement transaction underpriced') ||
            msg.includes('retryable')
          if (retryable && attempt < 3) {
            await new Promise((r) => setTimeout(r, 2500))
            continue
          }
          throw e
        }
      }
    },
    [account]
  )

  const addWethToWallet = async () => {
    const eth = (window as any).ethereum
    if (!eth?.request) {
      toast.error('No injected wallet (MetaMask) detected.', { style: toastStyle })
      return
    }
    try {
      await eth.request({
        method: 'wallet_watchAsset',
        params: {
          type: 'ERC20',
          options: { address: wethAddress, symbol: 'WETH', decimals: 18 },
        },
      })
      toast.success('WETH added to your wallet.', { style: toastStyle })
    } catch (err: any) {
      console.error('[deprize-play] watchAsset failed', err)
      toast.error(err?.message || 'Could not add WETH.', { style: toastStyle })
    }
  }

  // Deposit (wrap ETH -> WETH) — the "add funds" action.
  const addFunds = async () => {
    if (!account || !weth) return
    if (depositAmountWei <= 0n) {
      toast.error('Enter an amount to add.', { style: toastStyle })
      return
    }
    setBusy(true)
    toast.loading('Adding funds…', { id: 'wrap', style: toastStyle })
    try {
      await sendTx(
        prepareContractCall({
          contract: wethW,
          method: 'deposit' as string,
          params: [],
          value: depositAmountWei,
        })
      )
      toast.dismiss('wrap')
      toast.success(`Added ${fmt(Number(depositAmountWei) / Number(UNIT))} ETH to your balance.`, {
        style: toastStyle,
      })
      setAddFundsOpen(false)
      refreshSoon()
    } catch (err: any) {
      toast.dismiss('wrap')
      console.error('[deprize-play] add funds failed', err)
      toast.error(err?.shortMessage || err?.message || 'Adding funds failed.', {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  // ---- Trade ----
  const buy = async () => {
    if (betIndex === null) return
    const index = betIndex
    if (!account) {
      toast.error('Connect your wallet first.', { style: toastStyle })
      return
    }
    if (betAmountWei <= 0n) {
      toast.error('Enter an amount to bet.', { style: toastStyle })
      return
    }
    if (!lmsr || !weth) return
    setBusy(true)
    toast.loading('Quoting…', { id: 'quote', style: toastStyle })
    try {
      const qty = await quoteQtyForCost(index, betAmountWei)
      if (qty <= 0n) throw new Error('Bet too small for this market.')
      const amounts = Array.from({ length: MAX_OUTCOMES }, (_, i) => (i === index ? qty : 0n))
      const net = await rpcRead<bigint>({
        contract: lmsr,
        method: 'calcNetCost' as string,
        params: [amounts],
      })
      let fee = 0n
      try {
        fee = await rpcRead<bigint>({
          contract: lmsr,
          method: 'calcMarketFee' as string,
          params: [net],
        })
      } catch {}
      const cost = net + fee
      toast.dismiss('quote')

      // Bettors hold native ETH, not WETH. Cover the bet from any already-wrapped
      // WETH and auto-wrap just the shortfall (plus a little headroom for fee/
      // price drift) from native ETH as part of placing the bet.
      const buffered = (cost * 101n) / 100n
      let balWei = await rpcRead<bigint>({
        contract: weth,
        method: 'balanceOf' as string,
        params: [account.address],
      })
      if (balWei < buffered) {
        const toWrap = buffered - balWei
        const nativeWei = await eth_getBalance(
          getRpcClient({ client: readClient, chain: readChain }),
          { address: account.address }
        )
        if (nativeWei < toWrap + GAS_RESERVE_WEI) {
          toast.error('Not enough ETH for this bet (including gas). Try a smaller amount.', {
            style: toastStyle,
          })
          return
        }
        toast.loading('Wrapping ETH…', { id: 'wrap', style: toastStyle })
        await sendTx(
          prepareContractCall({
            contract: wethW,
            method: 'deposit' as string,
            params: [],
            value: toWrap,
          })
        )
        toast.dismiss('wrap')
        balWei += toWrap
      }
      // Cap the slippage limit at the available balance so it can't revert on
      // transfer if the bet is near the full balance.
      const limit = buffered > balWei ? balWei : buffered

      let allowance = 0n
      try {
        allowance = await rpcRead<bigint>({
          contract: weth,
          method: 'allowance' as string,
          params: [account.address, lmsrAddress],
        })
      } catch {}
      if (allowance < limit) {
        toast.loading('Approving…', { id: 'approve', style: toastStyle })
        await sendTx(
          prepareContractCall({
            contract: wethW,
            method: 'approve' as string,
            params: [lmsrAddress, MAX_UINT256],
          })
        )
        toast.dismiss('approve')
      }

      toast.loading('Placing bet…', { id: 'trade', style: toastStyle })
      await sendTx(
        prepareContractCall({
          contract: lmsrW,
          method: 'trade' as string,
          params: [amounts, limit],
        })
      )
      toast.dismiss('trade')
      const qtyNum = Number(qty) / Number(UNIT)
      addCostBasis(index, Number(cost) / Number(UNIT))
      fireConfetti()
      toast.success(
        `Bet ${fmt(Number(cost) / Number(UNIT))} ETH on outcome #${index + 1}. To win ≈ ${fmt(
          qtyNum
        )} ETH if it happens.`,
        { style: toastStyle, duration: 8000 }
      )
      setBetIndex(null)
      refreshSoon()
    } catch (err: any) {
      toast.dismiss('quote')
      toast.dismiss('approve')
      toast.dismiss('trade')
      console.error('[deprize-play] buy failed', err)
      toast.error(err?.shortMessage || err?.message || 'Buy failed.', {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  // Cash out the full position in an outcome.
  const sellAll = async (index: number) => {
    if (!account || !lmsr || !ctf) return
    const pid = outcomes[index]?.positionId
    if (!pid) return
    setBusy(true)
    try {
      const bal = await rpcRead<bigint>({
        contract: ctf,
        method: 'balanceOf' as string,
        params: [account.address, pid],
      })
      if (bal <= 0n) {
        toast.error('You have no position in this outcome.', { style: toastStyle })
        return
      }

      if (!ctfApproved) {
        toast.loading('Approving…', { id: 'approve', style: toastStyle })
        await sendTx(
          prepareContractCall({
            contract: ctfW,
            method: 'setApprovalForAll' as string,
            params: [lmsrAddress, true],
          })
        )
        toast.dismiss('approve')
      }

      const amounts = Array.from({ length: MAX_OUTCOMES }, (_, i) => (i === index ? -bal : 0n))
      const net = await rpcRead<bigint>({
        contract: lmsr,
        method: 'calcNetCost' as string,
        params: [amounts],
      }) // negative: collateral returned
      const limit = (net * 99n) / 100n // 1% slippage

      toast.loading('Cashing out…', { id: 'sell', style: toastStyle })
      await sendTx(
        prepareContractCall({
          contract: lmsrW,
          method: 'trade' as string,
          params: [amounts, limit],
        })
      )
      toast.dismiss('sell')
      resetCostBasis(index)
      toast.success(
        `Cashed out outcome #${index + 1} for ≈ ${fmt(Number(-net) / Number(UNIT))} ETH.`,
        { style: toastStyle }
      )
      refreshSoon()
    } catch (err: any) {
      toast.dismiss('approve')
      toast.dismiss('sell')
      console.error('[deprize-play] sell failed', err)
      toast.error(err?.shortMessage || err?.message || 'Cash out failed.', {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  const redeem = async () => {
    if (!account || !ctf || !conditionId) return
    setBusy(true)
    try {
      const indexSets = Array.from({ length: MAX_OUTCOMES }, (_, i) => BigInt(1 << i))
      await sendTx(
        prepareContractCall({
          contract: ctfW,
          method: 'redeemPositions' as string,
          params: [wethAddress, ZERO_BYTES32, conditionId, indexSets],
        })
      )
      clearCostBasis()
      setClaimed(true)
      fireConfetti()
      toast.success('Winnings claimed.', { style: toastStyle })
      refreshSoon()
    } catch (err: any) {
      console.error('[deprize-play] redeem failed', err)
      toast.error(err?.shortMessage || err?.message || 'Claim failed.', {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  // Generic owner call on the LMSR (pause / resume / close / withdrawFees) —
  // the M4 unwind surface.
  const marketAdmin = async (method: string, doneMsg: string) => {
    if (!account || !lmsr) return
    setBusy(true)
    try {
      await sendTx(
        prepareContractCall({
          contract: lmsrW,
          method: method as string,
          params: [],
        })
      )
      toast.success(doneMsg, { style: toastStyle })
      refreshSoon()
    } catch (err: any) {
      toast.error(err?.shortMessage || err?.message || `${method} failed.`, {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  // Oracle resolution with the same pre-flight as DePrizeResolve.s.sol:
  //   1. conditionId recomputed from (oracle=sender, questionId, slots) must
  //      match the market's condition — a mismatch means the calldata would
  //      resolve a DIFFERENT (or no) condition;
  //   2. not already reported (the CTF payout vector is write-once);
  //   3. the market must be paused/closed first — reporting against a live
  //      market lets anyone trade the known outcome against the inventory.
  const resolve = async (payouts: bigint[], label: string) => {
    if (!account || !ctf || !lmsr) return
    setBusy(true)
    try {
      const computed = await rpcRead<string>({
        contract: ctf,
        method: 'getConditionId' as string,
        params: [account.address, questionId, BigInt(MAX_OUTCOMES)],
      })
      const marketConditionId = await rpcRead<string>({
        contract: lmsr,
        method: 'conditionIds' as string,
        params: [0n],
      })
      if (computed.toLowerCase() !== marketConditionId.toLowerCase()) {
        throw new Error(
          `Pre-flight: conditionId mismatch — keccak(yourAddress, questionId, ${MAX_OUTCOMES}) != the market's condition. Check the question id and that you are the oracle.`
        )
      }
      // Re-read the gating state fresh on-chain rather than trusting the
      // periodically-refreshed component state: a stale snapshot could let a
      // race report against a still-live market (the "free trades against the
      // known outcome" hazard) or against an already-resolved condition.
      const freshDen = await rpcRead<bigint>({
        contract: ctf,
        method: 'payoutDenominator' as string,
        params: [computed],
      })
      if (freshDen && freshDen > 0n) {
        throw new Error('Pre-flight: already resolved (payout vector is write-once).')
      }
      const freshStage = Number(
        await rpcRead<bigint | number>({
          contract: lmsr,
          method: 'stage' as string,
          params: [],
        })
      )
      if (freshStage !== MarketStage.Paused && freshStage !== MarketStage.Closed) {
        throw new Error(
          'Pre-flight: pause or close the market first — resolving a live market gives away free trades against the known outcome.'
        )
      }
      await sendTx(
        prepareContractCall({
          contract: ctfW,
          method: 'reportPayouts' as string,
          params: [questionId, payouts],
        })
      )
      toast.success(`Resolved: ${label}.`, { style: toastStyle })
      refreshSoon()
    } catch (err: any) {
      toast.error(err?.shortMessage || err?.message || 'Resolve failed.', {
        style: toastStyle,
        duration: 10000,
      })
    } finally {
      setBusy(false)
    }
  }

  const resolveWinner = (winningIndex: number) =>
    resolve(
      Array.from({ length: MAX_OUTCOMES }, (_, i) => (i === winningIndex ? 1n : 0n)),
      `outcome #${winningIndex + 1} wins`
    )

  // M4b: terminal no-winner/cancelled — every outcome token refunds 1/N.
  const resolveNoWinner = () =>
    resolve(
      Array.from({ length: MAX_OUTCOMES }, () => 1n),
      `no winner — every position refunds 1/${MAX_OUTCOMES}`
    )

  // ---- DePrizeRedeem helper actions (M4a) ----
  const approveHelper = async () => {
    if (!account || !validHelper) return
    setBusy(true)
    try {
      await sendTx(
        prepareContractCall({
          contract: ctfW,
          method: 'setApprovalForAll' as string,
          params: [helperAddress, true],
        })
      )
      setHelperApproved(true)
      toast.success('Helper approved to pull your outcome tokens.', {
        style: toastStyle,
      })
    } catch (err: any) {
      toast.error(err?.shortMessage || err?.message || 'Approve failed.', {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  const redeemViaHelper = async () => {
    if (!account || !validHelper || !helperW) return
    const deprizeId = helperDeprizeId.trim()
    if (!/^\d+$/.test(deprizeId)) {
      toast.error('Enter a numeric DePrize id.', { style: toastStyle })
      return
    }
    setBusy(true)
    toast.loading('Redeeming via helper…', { id: 'helper', style: toastStyle })
    try {
      await sendTx(
        prepareContractCall({
          contract: helperW,
          method: 'redeem' as string,
          params: [BigInt(deprizeId)],
        })
      )
      toast.dismiss('helper')
      clearCostBasis()
      setClaimed(true)
      fireConfetti()
      toast.success(
        helperPreview !== undefined
          ? `Redeemed ≈ ${fmt(helperPreview)} ETH via DePrizeRedeem.`
          : 'Redeemed via DePrizeRedeem.',
        { style: toastStyle, duration: 8000 }
      )
      refreshSoon()
    } catch (err: any) {
      toast.dismiss('helper')
      console.error('[deprize-play] helper redeem failed', err)
      toast.error(err?.shortMessage || err?.message || 'Helper redeem failed.', {
        style: toastStyle,
        duration: 10000,
      })
    } finally {
      setBusy(false)
    }
  }

  const isClosed = stage === MarketStage.Closed
  // The LMSR only accepts trades in the Running stage, so buying and selling
  // (cash out) must be blocked whenever the market is Paused or Closed —
  // otherwise the on-chain trade just reverts.
  const isTradingHalted = stage !== undefined && stage !== MarketStage.Running
  const tradingHaltLabel =
    stage === MarketStage.Paused
      ? 'Market paused'
      : stage === MarketStage.Closed
      ? 'Market closed'
      : ''
  // CTF-level resolution is what actually gates redemption (market stage is
  // only the trading state). claimable = what the connected wallet's positions
  // redeem for under the reported payout vector (mirrors previewRedeem).
  const resolved = payoutDen !== undefined && payoutDen > 0n
  const winningIndex = resolved
    ? payoutNums.findIndex((n, _, arr) => n > 0n && arr.filter((x) => x > 0n).length === 1)
    : -1
  const isRefundVector = resolved && payoutNums.length > 0 && payoutNums.every((n) => n > 0n)
  const claimable = resolved
    ? outcomes.reduce((acc, o, i) => {
        // Use the exact wei balance and mirror previewRedeem's per-position
        // floor division so the headline can't disagree with what redeem pays.
        const balWei = o.balanceWei
        if (balWei === undefined || balWei <= 0n) return acc
        const payout = (balWei * (payoutNums[i] ?? 0n)) / payoutDen
        return acc + Number(payout) / Number(UNIT)
      }, 0)
    : 0
  // Spendable = already-wrapped WETH + native ETH (we auto-wrap at bet time),
  // holding a little native back for gas.
  const spendable = (wethBalance ?? 0) + Math.max(0, (nativeBalance ?? 0) - GAS_RESERVE_ETH)
  const balanceKnown = wethBalance !== undefined || nativeBalance !== undefined
  const insufficient = balanceKnown && betAmountNum > 0 && betAmountNum > spendable + 1e-12
  const betOpen = betIndex !== null
  useEffect(() => {
    if (betOpen) document.getElementById('play-bet')?.focus()
  }, [betOpen])

  const betOutcome = betIndex !== null ? outcomes[betIndex] : undefined
  const betMult = betQuote && betAmountNum > 0 ? betQuote.qty / betAmountNum : undefined

  // While the first read runs, and when it came back without this value.
  const unread = loading ? 'Reading…' : 'Not read'
  const resolution =
    payoutDen === undefined
      ? unread
      : !resolved
      ? 'Unresolved'
      : isRefundVector
      ? `Refund 1/${MAX_OUTCOMES}`
      : winningIndex >= 0
      ? `#${winningIndex + 1} won`
      : `[${payoutNums.map((n) => n.toString()).join(', ')}]`

  return (
    <>
      <Head
        title="DePrize play (testnet)"
        description="Test page for the DePrize prediction market (CTF and LMSRWithTWAP)."
      />
      <DirectoryShell
        title="DePrize play"
        intro="Bet ETH on an outcome, watch live odds and payouts, and claim after the market resolves."
        artwork="/assets/home-print/foil-lines.webp"
      >
        <div className={styles.page}>
          {!configured ? (
            <div className={form.notice} data-tone="bad" role="status">
              <p>
                There is no market on this network (<code>{chainSlug}</code>). This page is for the
                testnets, sepolia and arbitrum-sepolia. Set <code>NEXT_PUBLIC_TEST_CHAIN</code> and
                reload.
              </p>
            </div>
          ) : (
            <>
              <section>
                <div className={styles.head}>
                  <h2 className={tools.title}>The market</h2>
                  <ActionButton onClick={loadMarket} disabled={loading || busy}>
                    {loading ? 'Refreshing…' : 'Refresh'}
                  </ActionButton>
                </div>
                <dl className={styles.facts}>
                  <div>
                    <dt>Network</dt>
                    <dd>{chainSlug}</dd>
                  </div>
                  <div>
                    <dt>Stage</dt>
                    <dd>{stage !== undefined ? MarketStage[stage] : unread}</dd>
                  </div>
                  <div>
                    <dt>Market fee</dt>
                    <dd>{feePct !== undefined ? `${fmt(feePct, 2)}%` : unread}</dd>
                  </div>
                  <div>
                    <dt>Resolution</dt>
                    <dd className={resolved ? styles.good : undefined}>{resolution}</dd>
                  </div>
                </dl>
                <p className={styles.note}>LMSR {lmsrAddress}</p>
                {loadError && (
                  <div className={`${form.notice} ${styles.chart}`} data-tone="bad" role="alert">
                    <p>
                      Some of the market could not be read: {loadError}. You can still try to trade,
                      or refresh.
                    </p>
                  </div>
                )}
              </section>

              {!userAddress ? (
                <section className={tools.box}>
                  <div className={styles.head}>
                    <h2 className={tools.title}>Connect a wallet on Sepolia to bet</h2>
                    <button type="button" className={home.button} onClick={() => login()}>
                      Connect wallet
                    </button>
                  </div>
                </section>
              ) : (
                <section className={tools.box}>
                  <div className={styles.head}>
                    <div>
                      <h2 className={tools.title}>Your balance</h2>
                      <p className={styles.amount}>
                        {balanceKnown ? `${fmt(spendable)} ETH` : unread}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={home.button}
                      onClick={() => setAddFundsOpen(true)}
                      disabled={busy}
                    >
                      Add funds
                    </button>
                  </div>
                  <p className={styles.note}>
                    Bet with ETH directly. We wrap it for you.
                    {wethBalance !== undefined && wethBalance > 0
                      ? ` ${fmt(wethBalance)} is already wrapped.`
                      : ''}
                  </p>
                  <button type="button" className={form.quiet} onClick={addWethToWallet}>
                    Track WETH in MetaMask
                  </button>
                </section>
              )}

              <section>
                <div className={styles.head}>
                  <h2 className={tools.title}>Live odds</h2>
                  <div className={styles.keys}>
                    {outcomes.map((o) => (
                      <span key={o.index} style={keyColor(o.index)}>
                        #{o.index + 1}
                        {Number.isNaN(o.probability) ? '' : ` ${fmt(o.probability, 0)}%`}
                      </span>
                    ))}
                  </div>
                </div>
                <div className={styles.chart}>
                  <OddsHistoryChart
                    history={oddsHistory}
                    labels={outcomes.map((o) => `Outcome #${o.index + 1}`)}
                    colors={OUTCOME_COLORS}
                  />
                </div>
              </section>

              <section>
                <h2 className={tools.title}>Outcomes</h2>
                <ul className={styles.outcomes}>
                  {outcomes.map((o) => {
                    const holding = Number.isFinite(o.balance) && o.balance > 0
                    const valueNow = sellQuotes.get(o.index)
                    const invested = costBasis[o.index] ?? 0
                    // Once resolved, this slot's tokens redeem for
                    // balance * payoutNumerator / payoutDenominator (mirrors the
                    // CTF + previewRedeem). This is the real "value" post-close.
                    const redeemValue =
                      resolved &&
                      o.balanceWei !== undefined &&
                      payoutDen !== undefined &&
                      payoutDen > 0n
                        ? Number((o.balanceWei * (payoutNums[o.index] ?? 0n)) / payoutDen) /
                          Number(UNIT)
                        : undefined
                    const isWinningSlot = resolved && o.index === winningIndex
                    // Final value if resolved, otherwise the live sell quote.
                    const realizedValue = resolved ? redeemValue : valueNow
                    const pnl =
                      realizedValue !== undefined && invested > 0
                        ? realizedValue - invested
                        : undefined
                    return (
                      <li key={o.index}>
                        <div className={styles.head}>
                          <div>
                            <h3 className={styles.name} style={keyColor(o.index)}>
                              Outcome #{o.index + 1}
                            </h3>
                            <p className={isWinningSlot ? styles.good : styles.chance}>
                              {resolved
                                ? isWinningSlot
                                  ? 'Won'
                                  : isRefundVector
                                  ? 'Refund'
                                  : 'Lost'
                                : Number.isNaN(o.probability)
                                ? loading
                                  ? 'Reading the odds…'
                                  : 'No odds now'
                                : `${fmt(o.probability, 0)}% chance`}
                            </p>
                          </div>
                          <div className={styles.buttons}>
                            {!isTradingHalted && (
                              <ActionButton
                                tone="main"
                                onClick={() => {
                                  setBetAmount('')
                                  setBetQuote(null)
                                  setBetIndex(o.index)
                                }}
                                disabled={busy || !userAddress}
                                aria-label={`Bet on outcome #${o.index + 1}`}
                              >
                                Bet
                              </ActionButton>
                            )}
                            {holding && !isTradingHalted && (
                              <ActionButton
                                onClick={() => sellAll(o.index)}
                                disabled={busy || !userAddress}
                              >
                                {valueNow !== undefined
                                  ? `Cash out ≈ ${fmt(valueNow)} ETH`
                                  : 'Cash out'}
                              </ActionButton>
                            )}
                          </div>
                        </div>

                        {holding && (
                          <dl className={styles.facts}>
                            <div>
                              <dt>{resolved ? 'Claimable' : 'Cash out'}</dt>
                              <dd>
                                {resolved
                                  ? redeemValue !== undefined
                                    ? `${fmt(redeemValue)} ETH`
                                    : 'Unknown'
                                  : isTradingHalted
                                  ? 'Not while halted'
                                  : valueNow !== undefined
                                  ? `${fmt(valueNow)} ETH`
                                  : 'Working it out…'}
                              </dd>
                            </div>
                            {!resolved && (
                              <div>
                                <dt>If this wins</dt>
                                <dd>{fmt(o.balance)} ETH</dd>
                              </div>
                            )}
                            <div>
                              <dt>Profit</dt>
                              <dd
                                className={
                                  pnl === undefined
                                    ? undefined
                                    : pnl >= 0
                                    ? styles.good
                                    : styles.bad
                                }
                              >
                                {pnl === undefined
                                  ? 'Unknown'
                                  : `${pnl >= 0 ? '+' : ''}${fmt(pnl)} ETH`}
                              </dd>
                            </div>
                          </dl>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>

              {/* The one user-facing action once the market is resolved. Pays native ETH
                  through the DePrizeRedeem helper (one tap after a one-time approval). The
                  raw CTF/WETH path is under "Testnet tools" below. */}
              {resolved &&
                userAddress &&
                (() => {
                  const claimEth =
                    validHelper && helperPreview !== undefined && helperPreview > 0
                      ? helperPreview
                      : undefined
                  const claimAmount = claimEth !== undefined ? claimEth : claimable
                  const claimUnit = claimEth !== undefined ? 'ETH' : 'WETH'
                  const nothingToClaim = claimAmount <= 0
                  return (
                    <section className={tools.box}>
                      <h2 className={tools.title}>
                        {isRefundVector
                          ? 'No winner, so everyone is refunded'
                          : winningIndex >= 0
                          ? `Outcome #${winningIndex + 1} won`
                          : 'Resolved'}
                      </h2>
                      {nothingToClaim || claimed ? (
                        <p className={styles.amount}>{claimed ? 'Claimed' : 'Nothing to claim'}</p>
                      ) : (
                        <>
                          <p className={styles.amount}>{`${fmt(claimAmount)} ${claimUnit}`}</p>
                          <div className={tools.buttons}>
                            {claimEth !== undefined ? (
                              <button
                                type="button"
                                className={home.button}
                                onClick={helperApproved ? redeemViaHelper : approveHelper}
                                disabled={busy}
                              >
                                {helperApproved ? 'Claim' : 'Approve'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={home.button}
                                onClick={redeem}
                                disabled={busy}
                              >
                                Claim
                              </button>
                            )}
                            {claimEth !== undefined && (
                              <button
                                type="button"
                                className={form.quiet}
                                onClick={redeem}
                                disabled={busy}
                              >
                                WETH instead
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </section>
                  )
                })()}

              {/* Raw inputs for trying another helper or DePrize. The claim above drives the
                  same calls. */}
              {userAddress && (
                <details className={`${tools.box} ${tools.more}`}>
                  <summary>Testnet tools: the DePrizeRedeem helper</summary>
                  <p className={tools.text}>
                    Needs the deployed helper and a DePrizeRegistry entry whose condition matches
                    this market. Approve once, then redeem: the helper pulls your tokens, redeems on
                    the CTF, unwraps and pays you ETH in one transaction.
                  </p>
                  <div className={tools.fields} data-count="3">
                    <div>
                      <label htmlFor="play-helper" className={form.label}>
                        Helper address
                      </label>
                      <input
                        id="play-helper"
                        type="text"
                        value={helperAddress}
                        onChange={(e) => setHelperAddress(e.target.value.trim())}
                        placeholder="0x…"
                        autoComplete="off"
                        spellCheck={false}
                        aria-invalid={Boolean(helperAddress) && !validHelper}
                        className={form.field}
                      />
                      {helperAddress && !validHelper && (
                        <p className={form.error}>This isn’t a valid address.</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="play-deprize" className={form.label}>
                        DePrize id
                      </label>
                      <input
                        id="play-deprize"
                        type="text"
                        inputMode="numeric"
                        value={helperDeprizeId}
                        onChange={(e) => setHelperDeprizeId(e.target.value)}
                        placeholder="1"
                        className={form.field}
                      />
                    </div>
                  </div>
                  {validHelper && (
                    <>
                      <p className={tools.text}>
                        Would pay{' '}
                        <strong>
                          {helperPreview === undefined ? 'unknown' : `${fmt(helperPreview)} ETH`}
                        </strong>
                        {helperPreview === 0 && !resolved && ' (0 until the condition is resolved)'}
                        . Approval{' '}
                        {helperApproved === undefined
                          ? 'unknown'
                          : helperApproved
                          ? 'granted'
                          : 'not granted'}
                        .
                      </p>
                      <div className={tools.buttons}>
                        {!helperApproved && (
                          <ActionButton onClick={approveHelper} disabled={busy}>
                            Approve helper
                          </ActionButton>
                        )}
                        <ActionButton
                          tone="main"
                          onClick={redeemViaHelper}
                          disabled={busy || !helperApproved}
                        >
                          Redeem for ETH
                        </ActionButton>
                      </div>
                    </>
                  )}
                </details>
              )}

              {(isOperator || isOracle) && (
                <section className={tools.box}>
                  <h2 className={tools.title}>Admin actions</h2>
                  <p className={tools.text}>
                    You see this because your wallet is the{' '}
                    {[isOracle && 'oracle', isOperator && 'operator'].filter(Boolean).join(' and ')}
                    .
                  </p>

                  {/* M4b unwind: pause -> (resolve) -> close -> withdrawFees */}
                  {isOracle && (
                    <div className={tools.tool}>
                      <h3 className={tools.heading}>Market</h3>
                      <p className={tools.text}>
                        Pause the market before you resolve it. Close it, then withdraw the fees.{' '}
                        {marketFeesWei !== undefined
                          ? `${fmt(Number(marketFeesWei) / Number(UNIT), 6)} WETH`
                          : 'An unknown amount'}{' '}
                        can be withdrawn now, which is all the collateral the market holds. Closing
                        it first also gets the seed liquidity back.
                      </p>
                      <div className={tools.buttons}>
                        <ActionButton
                          onClick={() => marketAdmin('pause', 'Market paused.')}
                          disabled={busy || stage !== MarketStage.Running}
                        >
                          Pause market
                        </ActionButton>
                        <ActionButton
                          onClick={() => marketAdmin('resume', 'Market resumed.')}
                          disabled={busy || stage !== MarketStage.Paused}
                        >
                          Resume market
                        </ActionButton>
                        <ActionButton
                          tone="danger"
                          onClick={() =>
                            marketAdmin(
                              'close',
                              'Market closed. Its inventory went back to the owner.'
                            )
                          }
                          disabled={busy || isClosed}
                        >
                          Close market for good
                        </ActionButton>
                        <ActionButton
                          onClick={() =>
                            marketAdmin('withdrawFees', 'Fees sent to the market’s owner.')
                          }
                          disabled={busy || !isClosed}
                        >
                          {marketFeesWei !== undefined
                            ? `Withdraw ${fmt(
                                Number(marketFeesWei) / Number(UNIT),
                                4
                              )} WETH in fees`
                            : 'Withdraw fees'}
                        </ActionButton>
                      </div>
                    </div>
                  )}

                  {/* M4a resolution: same pre-flight as DePrizeResolve.s.sol */}
                  {isOracle && (
                    <div className={tools.tool}>
                      <h3 className={tools.heading}>Resolve the bets</h3>
                      <p className={tools.text}>
                        Once only, after the market is paused or closed. The question id and your
                        wallet are checked against the market before anything is sent.
                      </p>
                      <div className={tools.fields}>
                        <div>
                          <label htmlFor="play-question" className={form.label}>
                            Question id
                          </label>
                          <input
                            id="play-question"
                            type="text"
                            value={questionId}
                            onChange={(e) => setQuestionId(e.target.value.trim())}
                            autoComplete="off"
                            spellCheck={false}
                            className={form.field}
                          />
                        </div>
                      </div>
                      {resolved ? (
                        <p className={tools.text}>
                          This market is already resolved. It can’t be changed.
                        </p>
                      ) : (
                        <div className={tools.buttons}>
                          {outcomes.map((o) => (
                            <ActionButton
                              key={o.index}
                              onClick={() => resolveWinner(o.index)}
                              disabled={busy}
                            >
                              Outcome #{o.index + 1} wins
                            </ActionButton>
                          ))}
                          <ActionButton tone="danger" onClick={resolveNoWinner} disabled={busy}>
                            No winner, refund 1/{MAX_OUTCOMES} each
                          </ActionButton>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />

      {addFundsOpen && (
        <SiteDialog
          id="deprize-add-funds"
          title="Add funds"
          intro="Add ETH to your betting balance. It is held as WETH, and you can cash out anytime."
          onClose={() => setAddFundsOpen(false)}
        >
          <div className={form.form}>
            <dl className={form.facts}>
              <div>
                <dt>Balance now</dt>
                <dd>{wethBalance !== undefined ? `${fmt(wethBalance)} ETH` : unread}</dd>
              </div>
            </dl>
            <div>
              <label htmlFor="play-deposit" className={form.label}>
                Amount <span>(ETH)</span>
              </label>
              <input
                id="play-deposit"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="0.01"
                className={form.field}
              />
              <div className={styles.quick}>
                {['0.01', '0.05', '0.1'].map((a) => (
                  <ActionButton key={a} onClick={() => setDepositAmount(a)}>
                    {a} ETH
                  </ActionButton>
                ))}
              </div>
              <p className={form.hint}>
                On Sepolia, get free test ETH from a faucet first, such as sepoliafaucet.com.
              </p>
            </div>
            <button
              type="button"
              className={home.button}
              onClick={addFunds}
              disabled={busy || !depositAmount}
            >
              {busy ? 'Adding…' : 'Add funds'}
            </button>
          </div>
        </SiteDialog>
      )}

      {betIndex !== null && (
        <SiteDialog
          id="deprize-bet"
          title={`Bet on outcome #${betIndex + 1}`}
          intro={
            betOutcome && Number.isFinite(betOutcome.probability)
              ? `It has a ${fmt(betOutcome.probability, 0)}% chance now.`
              : undefined
          }
          onClose={() => setBetIndex(null)}
        >
          <div className={form.form}>
            <div>
              <label htmlFor="play-bet" className={form.label}>
                Your bet <span>(ETH)</span>
              </label>
              <input
                id="play-bet"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                placeholder="0.01"
                className={form.field}
                aria-describedby={insufficient ? 'play-short' : undefined}
                aria-invalid={insufficient}
              />
              <div className={styles.quick}>
                {['0.01', '0.05', '0.1'].map((a) => (
                  <ActionButton key={a} onClick={() => setBetAmount(a)}>
                    {a} ETH
                  </ActionButton>
                ))}
                {spendable > 0 && (
                  <ActionButton
                    onClick={() => setBetAmount(String(Math.floor(spendable * 1e6) / 1e6))}
                  >
                    Max ({fmt(spendable)})
                  </ActionButton>
                )}
              </div>
              {insufficient && (
                <p id="play-short" className={form.error}>
                  You have about {fmt(spendable)} ETH to bet, with a little kept back for gas. Add
                  more or bet less.
                </p>
              )}
            </div>

            {betAmountNum > 0 &&
              (betQuote ? (
                <dl className={form.facts}>
                  <div>
                    <dt>To win if it happens</dt>
                    <dd>≈ {fmt(betQuote.qty)} ETH</dd>
                  </div>
                  <div>
                    <dt>Payout multiple</dt>
                    <dd>{betMult ? `${fmt(betMult, 2)}x` : 'Unknown'}</dd>
                  </div>
                </dl>
              ) : (
                <p className={form.notice} role="status">
                  {betQuoting ? 'Working out the payout…' : 'The payout could not be worked out.'}
                </p>
              ))}

            {insufficient ? (
              <button
                type="button"
                className={home.button}
                onClick={() => {
                  setBetIndex(null)
                  setAddFundsOpen(true)
                }}
              >
                Add funds
              </button>
            ) : (
              <button
                type="button"
                className={home.button}
                onClick={buy}
                disabled={busy || betAmountWei <= 0n || isTradingHalted}
              >
                {busy
                  ? 'Placing bet…'
                  : isTradingHalted
                  ? tradingHaltLabel
                  : betAmountNum > 0
                  ? `Bet ${fmt(betAmountNum)} ETH`
                  : 'Enter an amount'}
              </button>
            )}
          </div>
        </SiteDialog>
      )}
    </>
  )
}
