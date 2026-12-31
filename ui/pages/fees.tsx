import confetti from 'canvas-confetti'
import ERC20ABI from 'const/abis/ERC20.json'
import FeeHook from 'const/abis/FeeHook.json'
import { FEE_HOOK_ADDRESSES } from 'const/config'
import { useState, useEffect, useContext, useMemo, useCallback, useRef } from 'react'
import toast from 'react-hot-toast'
import { useSWRConfig } from 'swr'
import { prepareContractCall, sendAndConfirmTransaction, readContract, getContract } from 'thirdweb'
import { ethers5Adapter } from 'thirdweb/adapters/ethers5'
import toastStyle from '../lib/marketplace/marketplace-utils/toastConfig'
import { walletErrorMessage } from '@/lib/deprize/walletError'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { getWalletEthersProvider } from '@/lib/privy/getWalletEthersProvider'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { arbitrum, base, ethereum, sepolia, arbitrumSepolia, Chain } from '@/lib/rpc/chains'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import client from '@/lib/thirdweb/client'
import { useTotalVP } from '@/lib/tokens/hooks/useTotalVP'
import { nextFeeDistribution } from '@/lib/tokens/nextFeeDistribution'
import { addUp, formatVMooney, keepKnown, listNames, NetworkRead } from '@/lib/tokens/weeklyRewards'
import { useActiveAccount, useWallets } from '@/lib/wallet/hooks'
import DirectoryShell from '../components/directory/DirectoryShell'
import WeeklyRewards, { WalletState } from '../components/fees/WeeklyRewards'
import WebsiteHead from '../components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

type FeeChainData = {
  chain: Chain
  slug: string
  contract: any
  start: bigint
  last: bigint
  count: bigint
  vMooneyBalance: bigint
  hasVMooney: boolean
  checkedInOnChain: boolean
  /** The balance, or the last check-in, that could not be read. Shown, never counted as 0. */
  balanceUnread: boolean
  checkInUnread: boolean
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A read that takes longer than this has failed, so nothing on the page waits forever. */
const READ_TIMEOUT_MS = 15_000

/** How long a signed-in visitor's wallet gets to connect before the page says it hasn't. */
const WALLET_TIMEOUT_MS = 12_000

function inTime<T>(read: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out')), READ_TIMEOUT_MS)
  })
  return Promise.race([read, timeout]).finally(() => clearTimeout(timer))
}

/** "Arbitrum One" is what a wallet calls it. The site says Arbitrum. */
const networkName = (chain: Chain) => (chain.name ?? getChainSlug(chain)).replace(/ One$/, '')

/**
 * `readContract` calls occasionally fail with
 * `TypeError: Cannot read properties of undefined (reading 'buffer')`.
 *
 * This happens deep inside `decodeAbiParameters` when the RPC returns a
 * malformed/empty response — usually a transient symptom of Infura
 * rate-limiting batched JSON-RPC reads. Retrying once or twice with a
 * short backoff almost always succeeds, and prevents the per-chain
 * `Promise.all` from rejecting (which previously dropped Arbitrum's row
 * from `feeData` entirely).
 */
async function safeRead<T>(
  fn: () => Promise<T>,
  label: string,
  retries = 2,
  baseDelay = 250
): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await inTime(fn())
    } catch (err: any) {
      const isLast = attempt === retries
      const isBufferDecodeError =
        err?.message?.includes("reading 'buffer'") || err?.message?.includes('decodeAbiParameters')
      if (!isLast && isBufferDecodeError) {
        await sleep(baseDelay * Math.pow(2, attempt))
        continue
      }
      console.error(`safeRead [${label}] failed:`, err)
      return null
    }
  }
  return null
}

const feeHook = (chain: Chain) =>
  getContract({
    client,
    address: FEE_HOOK_ADDRESSES[getChainSlug(chain)],
    abi: FeeHook.abi as any,
    chain,
  })

/**
 * What `distributeFees` will pay out at the end of the week: the native ETH the
 * hook holds.
 */
async function readHookBalance({ chain, address }: ReturnType<typeof feeHook>): Promise<bigint> {
  const response = await fetch(chain.rpc, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      method: 'eth_getBalance',
      params: [address, 'latest'],
      id: 1,
      jsonrpc: '2.0',
    }),
  })
  if (!response.ok) throw new Error(`eth_getBalance: HTTP ${response.status}`)
  const { result, error } = await response.json()
  if (error) throw new Error(`eth_getBalance: ${error.message ?? 'RPC error'}`)
  // '0x' or no result at all is a broken answer, not an empty pool.
  if (typeof result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(result)) {
    throw new Error(`eth_getBalance: unexpected result ${result}`)
  }
  return BigInt(result)
}

export default function Fees() {
  const account = useActiveAccount()
  const address = account?.address
  const { authenticated } = usePrivyAccount()

  const { wallets } = useWallets()
  const isTestnet = process.env.NEXT_PUBLIC_CHAIN !== 'mainnet'
  const chains: Chain[] = useMemo(
    () => (isTestnet ? [sepolia, arbitrumSepolia] : [ethereum, arbitrum, base]),
    [isTestnet]
  )

  const { selectedChain, setSelectedChain } = useContext(ChainContextV5)
  const { data: ethPrice } = useETHPrice(1, 'ETH_TO_USD')
  const { mutate } = useSWRConfig()

  // The same for everybody, signed in or not. null while loading.
  const [pool, setPool] = useState<NetworkRead[] | null>(null)
  const [weekStarts, setWeekStarts] = useState<NetworkRead[] | null>(null)
  const [weekCounts, setWeekCounts] = useState<NetworkRead[] | null>(null)

  // This wallet's own.
  const [isCheckedIn, setIsCheckedIn] = useState(false)
  const [estimates, setEstimates] = useState<NetworkRead[] | null>(null)
  const [feeData, setFeeData] = useState<FeeChainData[]>([])
  /** The networks left out of `feeData` because they could not be read. null while loading. */
  const [missingChains, setMissingChains] = useState<string[] | null>(null)
  const [walletIsLate, setWalletIsLate] = useState(false)
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { walletVP: VMOONEYBalance, isLoading: isVMooneyLoading } = useTotalVP(address || '')

  // A slow answer about the last wallet must not land on this one.
  const currentAddress = useRef(address)
  currentAddress.current = address
  useEffect(() => {
    setIsCheckedIn(false)
    setEstimates(null)
    setFeeData([])
    setMissingChains(null)
  }, [address])

  useEffect(() => {
    if (!authenticated || address) return setWalletIsLate(false)
    const timer = setTimeout(() => setWalletIsLate(true), WALLET_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [authenticated, address])

  const readEach = useCallback(
    (read: (contract: ReturnType<typeof feeHook>) => Promise<unknown>, label: string) =>
      Promise.all(
        chains
          .filter((chain) => FEE_HOOK_ADDRESSES[getChainSlug(chain)])
          .map(
            async (chain): Promise<NetworkRead> => ({
              network: networkName(chain),
              value: await safeRead(
                async () => BigInt((await read(feeHook(chain))) as bigint),
                `${getChainSlug(chain)}.${label}`
              ),
            })
          )
      ),
    [chains]
  )

  const refreshWeek = useCallback(async () => {
    const [balances, starts, counts] = await Promise.all([
      readEach(readHookBalance, 'balance'),
      readEach(
        (contract) => readContract({ contract, method: 'weekStart', params: [] }),
        'weekStart'
      ),
      readEach(
        (contract) => readContract({ contract, method: 'getCheckedInCount', params: [] }),
        'getCheckedInCount'
      ),
    ])
    setPool((previous) => keepKnown(balances, previous))
    setWeekStarts((previous) => keepKnown(starts, previous))
    setWeekCounts((previous) => keepKnown(counts, previous))
  }, [readEach])

  const refreshEstimates = useCallback(async () => {
    if (!address) return
    const reads = await readEach(
      (contract) => readContract({ contract, method: 'estimateFees', params: [address] }),
      'estimateFees'
    )
    if (currentAddress.current !== address) return
    setEstimates((previous) => keepKnown(reads, previous))
  }, [address, readEach])

  useEffect(() => {
    refreshWeek()
  }, [refreshWeek])

  useEffect(() => {
    refreshEstimates()
  }, [refreshEstimates])

  // Reusable on-chain status loader. Exposed as a callback so it can be
  // re-run after a check-in to reconcile the UI with the real on-chain state
  // (the txs are already confirmed at that point, so lastCheckIn is updated).
  const refreshFeeData = useCallback(async () => {
    if (!address) return

    // Each chain is fetched independently. A single chain failure (RPC
    // hiccup, rate limit, etc.) used to reject the whole Promise.all and
    // leave `feeData` empty, surfacing as "No fee data available" when the
    // user tried to check in. Isolate failures per-chain so the remaining
    // chains still populate.
    const raw = await Promise.all(
      chains.map(async (chain) => {
        const slug = getChainSlug(chain)
        try {
          const hookAddress = FEE_HOOK_ADDRESSES[slug]
          if (!hookAddress) return null

          const contract = getContract({
            client,
            address: hookAddress,
            abi: FeeHook.abi as any,
            chain,
          })

          // Read each method independently with retry. Previously these
          // were batched in `Promise.all`; if any single read failed (the
          // recurring `decodeAbiParameters → buffer` error from a flaky
          // RPC batch), the whole chain row was dropped from `feeData`,
          // which surfaced as Arbitrum data going missing.
          const [start, last, count, vMooneyAddress] = await Promise.all([
            safeRead(
              () => readContract({ contract, method: 'weekStart', params: [] }),
              `${slug}.weekStart`
            ),
            safeRead(
              () =>
                readContract({
                  contract,
                  method: 'lastCheckIn',
                  params: [address],
                }),
              `${slug}.lastCheckIn`
            ),
            safeRead(
              () =>
                readContract({
                  contract,
                  method: 'getCheckedInCount',
                  params: [],
                }),
              `${slug}.getCheckedInCount`
            ),
            safeRead(
              () =>
                readContract({
                  contract,
                  method: 'vMooneyAddress',
                  params: [],
                }),
              `${slug}.vMooneyAddress`
            ),
          ])

          // We need at least the week boundaries + vMooney address to do
          // anything useful. If those are missing the chain is unusable
          // for this render, but we still don't want to throw — other
          // chains should keep populating.
          if (start == null || vMooneyAddress == null) {
            console.warn(
              `Skipping ${slug}: missing required FeeHook reads (start=${start}, vMooneyAddress=${vMooneyAddress})`
            )
            return null
          }

          const vMooneyContract = getContract({
            client,
            address: vMooneyAddress as `0x${string}`,
            abi: ERC20ABI as any,
            chain,
          })

          const vMooneyBalance = await safeRead(
            () =>
              readContract({
                contract: vMooneyContract,
                method: 'balanceOf',
                params: [address],
              }),
            `${slug}.balanceOf`
          )

          const balance = (vMooneyBalance as bigint | null) ?? BigInt(0)
          const safeLast = (last as bigint | null) ?? BigInt(0)
          const safeCount = (count as bigint | null) ?? BigInt(0)
          const hasVMooney = balance > BigInt(0)

          return {
            chain,
            slug,
            contract,
            start: start as bigint,
            last: safeLast,
            count: safeCount,
            vMooneyBalance: balance,
            hasVMooney,
            checkedInOnChain: safeLast === (start as bigint),
            balanceUnread: vMooneyBalance == null,
            checkInUnread: last == null,
          }
        } catch (err) {
          console.error(`Error fetching check-in status for ${slug}:`, err)
          return null
        }
      })
    )

    if (currentAddress.current !== address) return
    setFeeData(raw.filter((r) => r !== null) as FeeChainData[])
    setMissingChains(
      chains
        .filter((chain, i) => !raw[i] && FEE_HOOK_ADDRESSES[getChainSlug(chain)])
        .map(networkName)
    )
  }, [address, chains])

  useEffect(() => {
    refreshFeeData()
  }, [refreshFeeData])

  // Keep the button's checked-in state in sync with feeData. This covers both
  // the initial on-chain load and the optimistic update applied right after a
  // successful check-in, so the button reliably flips to "Checked In" without
  // depending on the exact tx/skip counts inside handleCheckIn.
  useEffect(() => {
    if (!feeData || feeData.length === 0) return
    const eligible = feeData.filter((d) => d.hasVMooney)
    const allChecked = eligible.length > 0 && eligible.every((d) => d.checkedInOnChain)
    setIsCheckedIn(allChecked)
  }, [feeData])

  const handleCheckIn = async () => {
    try {
      if (!account) throw new Error('No account found')

      if (!feeData || feeData.length === 0) {
        toast.error('Your check-in status is still loading. Try again in a moment.', {
          style: toastStyle,
        })
        return
      }

      const currentChain = selectedChain
      let transactionsSent = 0
      let alreadyCheckedInCount = 0
      let eligibleChainsCount = 0
      // Chains the user is confirmed checked in on after this run. Used to
      // optimistically update feeData so re-clicking the button doesn't
      // re-broadcast no-op transactions.
      const checkedInChainIds = new Set<number>()
      // Capture the most useful failure reason so we can show the user what
      // actually went wrong instead of a generic "please try again".
      let lastError: string | null = null

      const waitForChainSwitch = async (targetChainId: number, maxWait = 5000) => {
        const startTime = Date.now()
        while (Date.now() - startTime < maxWait) {
          const walletChainId = +wallets[selectedWallet]?.chainId?.split(':')[1]
          if (walletChainId === targetChainId) return true
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
        return false
      }

      // Robustly switch the wallet to a target chain. Injected wallets (e.g.
      // MetaMask) pop a confirmation the user has to approve, so we (a) give a
      // generous window for that, (b) retry the request a couple of times, and
      // (c) report WHY it failed (user rejected vs. timed out) so the toast is
      // actionable. Returns true only once the wallet actually reports the
      // target chain.
      const switchToChain = async (chain: any): Promise<boolean> => {
        const alreadyOn = () => +wallets[selectedWallet]?.chainId?.split(':')[1] === chain.id
        if (alreadyOn()) return true

        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            await wallets[selectedWallet].switchChain(chain.id)
            setSelectedChain(chain)
          } catch (err: any) {
            // 4001 / ACTION_REJECTED = user dismissed the wallet prompt.
            if (
              err?.code === 4001 ||
              err?.code === 'ACTION_REJECTED' ||
              err?.message?.toLowerCase().includes('reject') ||
              err?.message?.toLowerCase().includes('denied')
            ) {
              lastError = `You declined the network switch to ${chain.name}. Approve it in your wallet to check in there.`
              return false
            }
            console.warn(`switchChain to ${chain.name} threw:`, err)
          }
          // Wait up to 20s for the wallet to report the new chain (covers the
          // time the user spends approving the MetaMask popup).
          if (await waitForChainSwitch(chain.id, 20000)) {
            // Small settle delay so the provider's network is fully updated
            // before we build a signer / send the tx.
            await new Promise((resolve) => setTimeout(resolve, 500))
            return true
          }
        }
        lastError = `Could not switch your wallet to ${chain.name}. Open your wallet, switch to ${chain.name} there, then check in again.`
        return false
      }

      // Build a thirdweb account from the Privy wallet's CURRENT ethers
      // provider. The `account` from useActiveAccount() is bound (via
      // ethers5Adapter) to the chain selected at render time; reusing it after
      // switching chains makes ethers v5 throw `underlying network changed`
      // because the signer's cached network no longer matches the wallet.
      const getAccountForChain = async () => {
        try {
          const wallet = wallets[selectedWallet]
          const provider = await getWalletEthersProvider(wallet)
          const signer = provider?.getSigner()
          if (!signer) return account
          return await ethers5Adapter.signer.fromEthers({ signer })
        } catch (err) {
          console.warn('Failed to derive fresh account, falling back to active account:', err)
          return account
        }
      }

      for (const data of feeData) {
        if (!data.hasVMooney) continue
        eligibleChainsCount++
        if (data.checkedInOnChain) {
          alreadyCheckedInCount++
          checkedInChainIds.add(data.chain.id)
          continue
        }

        const walletChainId = +wallets[selectedWallet]?.chainId?.split(':')[1]
        if (walletChainId !== data.chain.id) {
          const switched = await switchToChain(data.chain)
          if (!switched) continue
        }

        const tx = prepareContractCall({
          contract: data.contract,
          method: 'checkIn' as string,
          params: [],
        })
        const txAccount = await getAccountForChain()

        // The ONLY source of truth for "did the check-in happen" is the
        // on-chain state: lastCheckIn[address] === weekStart. Never trust the
        // tx promise (or a nonce collision) on its own — a tx that looked
        // confirmed but never landed previously produced a false "checked in"
        // toast while nothing changed on-chain.
        const verifyCheckedIn = async () => {
          const verifyContract = getContract({
            client,
            address: FEE_HOOK_ADDRESSES[data.slug],
            abi: FeeHook.abi as any,
            chain: data.chain,
          })
          for (let i = 0; i < 3; i++) {
            try {
              const [ws, lc] = await Promise.all([
                readContract({
                  contract: verifyContract,
                  method: 'weekStart',
                  params: [],
                }),
                readContract({
                  contract: verifyContract,
                  method: 'lastCheckIn',
                  params: [address],
                }),
              ])
              if (ws != null && lc != null) {
                // weekStart === 0 means the hook is uninitialized / the RPC
                // returned an empty read. Treating 0 === 0 as "checked in"
                // would reintroduce the phantom-success bug, so require a
                // real (non-zero) week boundary before trusting the match.
                const wsBig = BigInt(ws as any)
                return wsBig !== BigInt(0) && BigInt(lc as any) === wsBig
              }
            } catch (err) {
              console.warn(`verify lastCheckIn failed for ${data.slug}:`, err)
            }
            await new Promise((r) => setTimeout(r, 800))
          }
          return false
        }

        try {
          await sendAndConfirmTransaction({ transaction: tx, account: txAccount })
        } catch (error: any) {
          // Nonce collisions / network-changed errors don't necessarily mean
          // failure — fall through to on-chain verification, which decides.
          // Any other error is a genuine failure for this chain, but we don't
          // abort the whole loop so other chains still get a chance.
          const isRecoverable =
            error?.code === 'NONCE_EXPIRED' ||
            error?.code === 'NETWORK_ERROR' ||
            error?.message?.includes('nonce has already been used') ||
            error?.message?.includes('nonce too low') ||
            error?.message?.includes('underlying network changed') ||
            error?.message?.includes('network changed')
          lastError = walletErrorMessage(error, 'The transaction did not go through.')
          if (!isRecoverable) {
            console.error(`Check-in failed for ${data.slug}:`, error)
            continue
          }
        }

        // Only a verified on-chain state counts as a successful check-in.
        if (await verifyCheckedIn()) {
          transactionsSent++
          checkedInChainIds.add(data.chain.id)
          lastError = null
        } else if (!lastError) {
          // The send didn't throw, but the on-chain state never flipped. This
          // usually means the tx silently failed or was sent on the wrong
          // network. Record it so the user sees something actionable.
          lastError = `Your ${data.chain.name} check-in transaction did not register on-chain. Make sure your wallet is on ${data.chain.name} and try again.`
        }
      }

      // Optimistically mark the chains we just checked in on so the button
      // disables and a second click doesn't re-broadcast no-op transactions
      // (on-chain checkIn() is idempotent, so re-sending only produces a
      // "No changes" wallet prompt that confuses users).
      if (checkedInChainIds.size > 0) {
        setFeeData((prev) =>
          prev.map((d) =>
            checkedInChainIds.has(d.chain.id) ? { ...d, checkedInOnChain: true } : d
          )
        )
      }

      const finalWalletChainId = +wallets[selectedWallet]?.chainId?.split(':')[1]
      if (finalWalletChainId !== currentChain.id) {
        try {
          await wallets[selectedWallet].switchChain(currentChain.id)
          setSelectedChain(currentChain)
          await waitForChainSwitch(currentChain.id)
        } catch (err) {
          // Declining to switch back does not undo a check-in, so don't report one as failed.
          console.warn('Could not switch back to the first network:', err)
        }
      }

      if (transactionsSent > 0) {
        const checkedIn = alreadyCheckedInCount + transactionsSent
        toast.success(
          checkedIn < eligibleChainsCount
            ? `Checked in on ${checkedIn} of ${eligibleChainsCount} networks. Check in again for the rest.`
            : 'You’re checked in for this week.',
          { style: toastStyle }
        )
        confetti({
          particleCount: 150,
          spread: 100,
          origin: { y: 0.6 },
          shapes: ['circle', 'star'],
          colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
          disableForReducedMotion: true,
        })
        if (alreadyCheckedInCount + transactionsSent === eligibleChainsCount) {
          setIsCheckedIn(true)
        }
      } else if (eligibleChainsCount === 0) {
        const unread = [
          ...(missingChains ?? []),
          ...feeData.filter((d) => d.balanceUnread).map((d) => networkName(d.chain)),
        ]
        toast.error(
          unread.length
            ? `Your vMOONEY could not be read on ${listNames(unread)}. Try again in a moment.`
            : 'There is no vMOONEY in this wallet on Ethereum, Arbitrum or Base. Lock MOONEY to take part.',
          { style: toastStyle }
        )
      } else if (alreadyCheckedInCount === eligibleChainsCount) {
        toast(
          "You're already checked in for this week. Your share is sent to your wallet after the week ends.",
          { style: toastStyle }
        )
        setIsCheckedIn(true)
      } else {
        toast.error(
          lastError ? `Check-in failed: ${lastError}` : 'Nothing was sent. Try again in a moment.',
          { style: toastStyle }
        )
      }
    } catch (error) {
      console.error('Error checking in:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
      toast.error(`Check-in failed: ${errorMessage}`, { style: toastStyle })
    } finally {
      // Reconcile the UI with the real on-chain state. The check-in txs are
      // confirmed by this point, so lastCheckIn is updated on-chain. A short
      // delay gives the RPC a moment to propagate before we re-read.
      setTimeout(() => {
        refreshFeeData()
        refreshWeek()
        refreshEstimates()
      }, 1500)
    }
  }

  const retry = async () => {
    await Promise.all([
      refreshWeek(),
      refreshEstimates(),
      refreshFeeData(),
      // The key `useTotalVP` reads under.
      address && mutate(`vp-api-${address.toLowerCase()}`),
    ])
  }

  const hasVMooney = !!(VMOONEYBalance && VMOONEYBalance > 0)

  const wallet = ((): WalletState => {
    if (!authenticated) return 'signed-out'
    if (!address) return walletIsLate ? 'no-wallet' : 'connecting'
    if (hasVMooney) return 'ready'
    if (isVMooneyLoading) return 'reading'
    // No answer is not the same as an answer of 0.
    return VMOONEYBalance == null ? 'unreadable' : 'no-vmooney'
  })()

  const payout = useMemo(() => {
    if (!weekStarts || !weekCounts) return null
    const weeks = weekStarts.map(({ network, value }, i) => ({
      network,
      start: value,
      count: weekCounts[i].value,
    }))
    const known = weeks.flatMap(({ start, count }) =>
      start === null || count === null ? [] : [{ start, count }]
    )
    return {
      at: nextFeeDistribution(known, Date.now()),
      missing: weeks
        .filter(({ start, count }) => start === null || count === null)
        .map(({ network }) => network),
      unreadable: known.length === 0,
    }
  }, [weekStarts, weekCounts])

  return (
    <>
      <WebsiteHead
        title="Weekly rewards"
        description="vMOONEY holders who check in each week share the trading fees from MoonDAO's own MOONEY pools. Rewards are sent automatically."
      />
      <div id="fees-container">
        <DirectoryShell
          title="Weekly rewards"
          intro="Hold vMOONEY and check in each week for a share of MoonDAO’s trading fees."
          artwork="/assets/home-print/rainbow-dusk.webp"
        >
          <WeeklyRewards
            pool={pool && addUp(pool)}
            checkIns={weekCounts && addUp(weekCounts)}
            payout={payout}
            estimate={estimates && addUp(estimates)}
            ethPrice={ethPrice}
            wallet={wallet}
            rows={
              missingChains &&
              feeData.map((d) => ({
                network: networkName(d.chain),
                vMooney: d.balanceUnread ? null : formatVMooney(d.vMooneyBalance),
                hasVMooney: d.hasVMooney,
                checkedIn: d.checkInUnread && !d.checkedInOnChain ? null : d.checkedInOnChain,
              }))
            }
            missingRows={missingChains ?? []}
            isCheckedIn={isCheckedIn}
            checkInDisabled={!address || isCheckedIn}
            onCheckIn={handleCheckIn}
            onRetry={retry}
          />
        </DirectoryShell>
      </div>
      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}
