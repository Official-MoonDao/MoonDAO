import CitizenCheckoutABI from 'const/abis/CitizenCheckout.json'
import CitizenCheckoutV2ABI from 'const/abis/CitizenCheckoutV2.json'
import CitizenCheckoutV3ABI from 'const/abis/CitizenCheckoutV3.json'
import V4QuoterABI from 'const/abis/V4Quoter.json'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_CHECKOUT_ADDRESSES,
  CITIZEN_CHECKOUT_V2_ADDRESSES,
  CITIZEN_CHECKOUT_V3_ADDRESSES,
  CITIZEN_CROSS_CHAIN_RECEIVER_ADDRESSES,
  DEFAULT_CHAIN_V5,
  FEE_HOOK_ADDRESSES,
  TEAM_CREATOR_ADDRESSES,
  MOONEY_ADDRESSES,
  MOONEY_WETH_POOL_FEE,
  TEAM_ADDRESSES,
  TICK_SPACING,
  UNISWAP_V3_QUOTER_V2_ADDRESSES,
  UNISWAP_V4_QUOTER_ADDRESSES,
  WETH_ADDRESSES,
  ZERO_ADDRESS,
} from 'const/config'
import { useEffect, useState } from 'react'
import { getContract, readContract } from 'thirdweb'
import { decodeAbiParameters, keccakId } from 'thirdweb/utils'
import { rememberCheckoutLiveness } from '@/lib/subscription/checkoutLivenessCache'
import {
  citizenMooneyWei,
  nonprofitTeamYearUsd,
  publicYearWei,
  withMooneyQuarter,
} from '@/lib/subscription/publicYearPrice'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'

export const SECONDS_PER_YEAR = 365 * 24 * 60 * 60

const QUOTER_ABI = [
  {
    inputs: [
      {
        components: [
          { internalType: 'address', name: 'tokenIn', type: 'address' },
          { internalType: 'address', name: 'tokenOut', type: 'address' },
          { internalType: 'uint256', name: 'amountIn', type: 'uint256' },
          { internalType: 'uint24', name: 'fee', type: 'uint24' },
          { internalType: 'uint160', name: 'sqrtPriceLimitX96', type: 'uint160' },
        ],
        internalType: 'struct IQuoterV2.QuoteExactInputSingleParams',
        name: 'params',
        type: 'tuple',
      },
    ],
    name: 'quoteExactInputSingle',
    outputs: [
      { internalType: 'uint256', name: 'amountOut', type: 'uint256' },
      { internalType: 'uint160', name: 'sqrtPriceX96After', type: 'uint160' },
      { internalType: 'uint32', name: 'initializedTicksCrossed', type: 'uint32' },
      { internalType: 'uint256', name: 'gasEstimate', type: 'uint256' },
    ],
    stateMutability: 'nonpayable',
    type: 'function',
  },
] as const

/** Every address whose Stake logs count as citizenship MOONEY. */
export function citizenCheckoutLogAddresses(chainSlug: string): string[] {
  return [
    CITIZEN_CHECKOUT_ADDRESSES[chainSlug],
    CITIZEN_CHECKOUT_V2_ADDRESSES[chainSlug],
    CITIZEN_CHECKOUT_V3_ADDRESSES[chainSlug],
  ].filter(Boolean)
}

const YEAR_PRICE_ABI = [
  {
    inputs: [],
    name: 'pricePerSecond',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const

// The V1 getter is missing from its published ABI, and all three have it.
const PAUSED_ABI = [
  {
    inputs: [],
    name: 'paused',
    outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const

type PublicYearPrice = {
  eth: number | null
  /** What a nonprofit or school pays after a refund. Null for Citizens, and while there is no such price. */
  nonprofitUsd: number | null
}

/** What a year costs someone new, read from the contracts that would charge it. */
export async function readPublicYearPrice(
  kind: 'citizen' | 'team',
  rpcClient = client
): Promise<PublicYearPrice> {
  const chain = DEFAULT_CHAIN_V5
  if (kind === 'citizen') {
    const checkout = await resolveCitizenCheckout(chain, rpcClient)
    if (checkout) return { eth: Number(checkout.yearWei) / 1e18, nonprofitUsd: null }
  }
  const contract = getContract({
    client: rpcClient,
    address: (kind === 'citizen' ? CITIZEN_ADDRESSES : TEAM_ADDRESSES)[getChainSlug(chain)],
    chain,
    abi: YEAR_PRICE_ABI as any,
  })
  const pricePerSecond = BigInt(
    (await readContract({ contract, method: 'pricePerSecond' as string, params: [] })) as any
  )
  return {
    eth: Number(publicYearWei({ kind, pricePerSecond, citizenCheckoutLive: false })) / 1e18,
    nonprofitUsd: kind === 'team' ? nonprofitTeamYearUsd(pricePerSecond) : null,
  }
}

/** Public yearly price in ETH, null until it has been read. */
export function usePublicYearEth(kind: 'citizen' | 'team'): number | null {
  return usePublicYearPrice(kind).eth
}

/** The same price, plus whether the read has finished, so "loading" and "failed" can differ. */
export function usePublicYearPrice(
  kind: 'citizen' | 'team'
): PublicYearPrice & { settled: boolean } {
  const [price, setPrice] = useState<PublicYearPrice & { settled: boolean }>({
    eth: null,
    nonprofitUsd: null,
    settled: false,
  })
  useEffect(() => {
    let cancelled = false
    readPublicYearPrice(kind)
      .then((year) => {
        if (!cancelled) setPrice({ ...year, settled: true })
      })
      .catch((err) => {
        console.error('Failed to read subscription price', err)
        if (!cancelled) setPrice((prev) => ({ ...prev, settled: true }))
      })
    return () => {
      cancelled = true
    }
  }, [kind])
  return price
}

export function formatEthAmount(wei: bigint): string {
  const eth = Number(wei) / 1e18
  if (!Number.isFinite(eth)) return '0'
  return eth.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
}

export type ResolvedCitizenCheckout = {
  /** V1 pays no referrals. V2 takes them out of the MOONEY. V3 sets its own price. */
  version: 1 | 2 | 3
  contract: ReturnType<typeof getContract>
  /** What a new Citizen pays for a year. */
  yearWei: bigint
  /** The part of `yearWei` that buys MOONEY for them. */
  mooneyWei: bigint
  /** The part of `yearWei` that goes to whoever brought them in. */
  referralWei: bigint
}

// Long enough that the parts of one page share a read, short enough that a new
// price shows without a reload of the server. Every sale can also be closed again.
const CHECKOUT_TTL_MS = 10_000
const checkoutCache = new Map<string, Promise<ResolvedCitizenCheckout | null>>()

/**
 * The checkout that sells citizenship right now, with its price. Null on a chain
 * that has none, where the NFT contract sells directly.
 *
 * The Admin Safe opens V3 and pauses V1 and V2 in one transaction, and an undo
 * does the reverse. So an unpaused contract is the proof of which one is open.
 * Code at the V3 address proves nothing, since anyone can deploy it early.
 *
 * Throws when none is known to be open. A guess would show a price that nobody
 * charges, or renew on the NFT contract without the MOONEY.
 */
export function resolveCitizenCheckout(
  chain: { id: number },
  rpcClient = client
): Promise<ResolvedCitizenCheckout | null> {
  const chainSlug = getChainSlug(chain as any)
  const key = `${chainSlug}:${rpcClient === client ? 'browser' : 'server'}`
  return (
    checkoutCache.get(key) ??
    rememberCheckoutLiveness(
      checkoutCache,
      key,
      readOpenCheckout(chain, chainSlug, rpcClient),
      CHECKOUT_TTL_MS
    )
  )
}

async function readOpenCheckout(
  chain: { id: number },
  chainSlug: string,
  rpcClient: typeof client
): Promise<ResolvedCitizenCheckout | null> {
  const at = (address: string | undefined, abi: any) =>
    address ? getContract({ client: rpcClient, address, chain: chain as any, abi }) : null
  const read = (contract: any, method: string) => readContract({ contract, method, params: [] })
  const wei = async (contract: any, method: string) => BigInt((await read(contract, method)) as any)
  const isOpen = async ({ address }: any) =>
    String(await read(at(address, PAUSED_ABI), 'paused')) === 'false'

  const v1 = at(CITIZEN_CHECKOUT_ADDRESSES[chainSlug], CitizenCheckoutABI)
  const v2 = at(CITIZEN_CHECKOUT_V2_ADDRESSES[chainSlug], CitizenCheckoutV2ABI)
  const v3 = at(CITIZEN_CHECKOUT_V3_ADDRESSES[chainSlug], CitizenCheckoutV3ABI)
  if (!v1 && !v2 && !v3) return null

  const [third, v2Open] = await Promise.all([
    v3
      ? Promise.all([
          isOpen(v3),
          wei(v3, 'yearPriceWei'),
          wei(v3, 'mooneyWei'),
          wei(v3, 'referralWei'),
        ]).catch(() => null)
      : null,
    v2 ? isOpen(v2) : false,
  ])
  if (third) {
    const [open, yearWei, mooneyWei, referralWei] = third
    if (open && yearWei > BigInt(0)) {
      return { version: 3, contract: v3!, yearWei, mooneyWei, referralWei }
    }
  }

  const nft = at(CITIZEN_ADDRESSES[chainSlug], YEAR_PRICE_ABI)
  const quarterOnTop = async () => {
    const pricePerSecond = await wei(nft, 'pricePerSecond')
    return {
      yearWei: publicYearWei({ kind: 'citizen', pricePerSecond, citizenCheckoutLive: true }),
      mooneyWei: citizenMooneyWei(pricePerSecond, true),
    }
  }
  if (v2Open) {
    const [year, referralBps] = await Promise.all([quarterOnTop(), wei(v2, 'referralBps')])
    return {
      version: 2,
      contract: v2!,
      ...year,
      referralWei: (year.yearWei * referralBps) / BigInt(1000),
    }
  }
  if (v1 && (await isOpen(v1))) {
    return { version: 1, contract: v1, ...(await quarterOnTop()), referralWei: BigInt(0) }
  }
  throw new Error('No citizen checkout is open, or it could not be read')
}

/** The most V3 sells at once. */
export const MAX_CITIZEN_YEARS = 10

export type CitizenPayment = {
  /** Leaves the wallet. */
  total: bigint
  /** The part of `total` that buys MOONEY. */
  mooney: bigint
  /** Set when one of these years is at the price from before it went up: what the others cost. */
  laterYear?: bigint
}

/**
 * What one wallet pays for whole years. `treasuryWei` is the NFT contract's own
 * price for that wallet and time, which is zero for a free invite.
 */
export async function citizenPayment(
  chain: { id: number },
  { wallet, treasuryWei, years = 1 }: { wallet: string; treasuryWei: bigint; years?: number },
  rpcClient = client
): Promise<CitizenPayment> {
  const checkout = await resolveCitizenCheckout(chain, rpcClient)
  if (!checkout || treasuryWei <= BigInt(0)) return { total: treasuryWei, mooney: BigInt(0) }
  if (checkout.version < 3) {
    const total = withMooneyQuarter(treasuryWei)
    return { total, mooney: total - treasuryWei }
  }
  // A wallet that holds a citizenship gets the price of renewing that one.
  const [, mooney, total] = (
    (await readContract({
      contract: checkout.contract,
      method: 'quote' as string,
      params: [wallet, years * SECONDS_PER_YEAR],
    })) as any
  ).map((value: any) => BigInt(value)) as bigint[]
  return {
    total,
    mooney,
    ...(total < checkout.yearWei * BigInt(years) ? { laterYear: checkout.yearWei } : {}),
  }
}

/**
 * How much of a year's price buys MOONEY, from 0 to 1. Null until it is known,
 * and where no checkout sells citizenship.
 */
export function useCitizenMooneyShare(): number | null {
  const [share, setShare] = useState<number | null>(null)
  useEffect(() => {
    let cancelled = false
    resolveCitizenCheckout(DEFAULT_CHAIN_V5)
      .then((checkout) => {
        if (!cancelled && checkout) {
          setShare(Number(checkout.mooneyWei) / Number(checkout.yearWei))
        }
      })
      .catch((err) => console.error('Could not read the citizen checkout', err))
    return () => {
      cancelled = true
    }
  }, [])
  return share
}

const CROSS_CHAIN_RECEIVER_ABI = [
  {
    inputs: [],
    name: 'citizenAddress',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const

const CROSS_CHAIN_ADAPTER_ABI = [
  {
    inputs: [],
    name: 'checkout',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const

/** True while the destination CrossChainMinter mints through the checkout that is open now. */
export async function crossChainCheckoutIsLive(): Promise<boolean> {
  const chain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(chain)
  const receiver = CITIZEN_CROSS_CHAIN_RECEIVER_ADDRESSES[chainSlug]
  if (!receiver) return false
  try {
    const checkout = await resolveCitizenCheckout(chain)
    if (!checkout) return false
    const target = await readContract({
      contract: getContract({
        client,
        address: receiver,
        chain,
        abi: CROSS_CHAIN_RECEIVER_ABI as any,
      }),
      method: 'citizenAddress' as string,
      params: [],
    })
    const adapterCheckout = await readContract({
      contract: getContract({
        client,
        address: String(target),
        chain,
        abi: CROSS_CHAIN_ADAPTER_ABI as any,
      }),
      method: 'checkout' as string,
      params: [],
    })
    return String(adapterCheckout).toLowerCase() === checkout.contract.address.toLowerCase()
  } catch {
    return false
  }
}

export function useCrossChainCheckoutLive(): boolean {
  const [live, setLive] = useState(false)
  useEffect(() => {
    let cancelled = false
    crossChainCheckoutIsLive().then((value) => {
      if (!cancelled) setLive(value)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return live
}

/** True once team creation no longer requires a whitelist. */
export function useTeamMintOpen(): boolean {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let cancelled = false
    const chain = DEFAULT_CHAIN_V5
    const address = TEAM_CREATOR_ADDRESSES[getChainSlug(chain)]
    if (!address) return
    readContract({
      contract: getContract({
        client,
        address,
        chain,
        abi: [
          {
            inputs: [],
            name: 'openAccess',
            outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
            stateMutability: 'view',
            type: 'function',
          },
        ] as any,
      }),
      method: 'openAccess' as string,
      params: [],
    })
      .then((value) => {
        if (!cancelled) setOpen(Boolean(value))
      })
      .catch((err) => {
        console.error('Failed to read team open access', err)
      })
    return () => {
      cancelled = true
    }
  }, [])
  return open
}

/**
 * The least MOONEY a checkout may accept for `stakeWei`, quoted in the pool that
 * checkout buys from: V3 uses the FeeHook's v4 pool, the older ones the v3 pool.
 */
export async function quoteMinMooneyOut(
  chain: { id: number },
  checkout: Pick<ResolvedCitizenCheckout, 'version'>,
  stakeWei: bigint,
  rpcClient = client
): Promise<bigint> {
  if (stakeWei <= BigInt(0)) return BigInt(0)
  const chainSlug = getChainSlug(chain as any)
  const feeHookPool = checkout.version === 3
  const quoter = getContract({
    client: rpcClient,
    address: (feeHookPool ? UNISWAP_V4_QUOTER_ADDRESSES : UNISWAP_V3_QUOTER_V2_ADDRESSES)[
      chainSlug
    ],
    chain: chain as any,
    abi: (feeHookPool ? V4QuoterABI : QUOTER_ABI) as any,
  })
  const quoted: any = await readContract({
    contract: quoter,
    method: 'quoteExactInputSingle' as string,
    params: [
      feeHookPool
        ? {
            poolKey: {
              currency0: ZERO_ADDRESS,
              currency1: MOONEY_ADDRESSES[chainSlug],
              fee: MOONEY_WETH_POOL_FEE,
              tickSpacing: TICK_SPACING,
              hooks: FEE_HOOK_ADDRESSES[chainSlug],
            },
            zeroForOne: true,
            exactAmount: stakeWei,
            hookData: '0x',
          }
        : {
            tokenIn: WETH_ADDRESSES[chainSlug],
            tokenOut: MOONEY_ADDRESSES[chainSlug],
            amountIn: stakeWei,
            fee: MOONEY_WETH_POOL_FEE,
            sqrtPriceLimitX96: BigInt(0),
          },
    ],
  })
  const amountOut = BigInt(quoted[0] ?? quoted.amountOut ?? quoted)
  if (amountOut <= BigInt(0)) {
    throw new Error('MOONEY quote failed. Try again in a moment.')
  }
  return (amountOut * BigInt(95)) / BigInt(100)
}

export type CitizenCheckoutProfile = {
  to: string
  name: string
  bio: string
  image: string
  location: string
  discord: string
  twitter: string
  website: string
  viewData: string
  formId: string
}

export function checkoutProfileTuple(profile: CitizenCheckoutProfile) {
  return [
    profile.to,
    profile.name,
    profile.bio,
    profile.image,
    profile.location,
    profile.discord,
    profile.twitter,
    profile.website,
    profile.viewData,
    profile.formId,
  ]
}

/**
 * The `mint` call for a checkout contract. V2 and V3 overload `mint`, and
 * thirdweb resolves a method name to the first ABI entry that has it, whatever
 * the argument count. The entry has to be picked here by its number of inputs.
 */
export function citizenCheckoutMintCall(
  { version }: Pick<ResolvedCitizenCheckout, 'version'>,
  profile: ReturnType<typeof checkoutProfileTuple>,
  minMooneyOut: bigint,
  referrer?: string
) {
  const params =
    version > 1 && referrer ? [profile, minMooneyOut, referrer] : [profile, minMooneyOut]
  const abi = { 1: CitizenCheckoutABI, 2: CitizenCheckoutV2ABI, 3: CitizenCheckoutV3ABI }[
    version
  ] as any[]
  const method = abi.find(
    (item) =>
      item.type === 'function' && item.name === 'mint' && item.inputs.length === params.length
  )
  return { method, params }
}

/** Only V3 takes a referrer on a renewal, for the first payment after a free month. */
export function citizenCheckoutRenewParams(
  { version }: Pick<ResolvedCitizenCheckout, 'version'>,
  tokenId: string | number | bigint,
  seconds: number,
  minMooneyOut: bigint,
  referrer?: string | null
) {
  const params = [tokenId, seconds, minMooneyOut]
  return version === 3 ? [...params, referrer ?? ZERO_ADDRESS] : params
}

/** Whether V3 would pay a referrer when this citizenship is renewed. */
export async function renewalPaysReferrer(
  { version, contract }: Pick<ResolvedCitizenCheckout, 'version' | 'contract'>,
  tokenId: string | number | bigint
): Promise<boolean> {
  if (version < 3) return false
  const [firstNewTokenId, hasPaid] = (await Promise.all([
    readContract({ contract, method: 'firstNewTokenId' as string, params: [] }),
    readContract({ contract, method: 'hasPaid' as string, params: [BigInt(tokenId)] }),
  ])) as any[]
  return BigInt(tokenId) >= BigInt(firstNewTokenId) && !hasPaid
}

const STAKE_TOPIC = keccakId('Stake(address,uint256,bool)')
const HELD_TOPIC = keccakId('MooneyHeld(address,uint256,uint256,uint256)')

/** Whether this purchase left MOONEY waiting in CitizenCheckoutV3 for a lock. */
export function heldStakeInReceipt(receipt: { logs?: any[] } | null | undefined): boolean {
  return (receipt?.logs ?? []).some(
    (log) => String(log?.topics?.[0]).toLowerCase() === HELD_TOPIC.toLowerCase()
  )
}

/** MOONEY amount from a checkout receipt that still needs a wallet lock. */
export function unlockedStakeFromReceipt(
  receipt: { logs?: any[] } | null | undefined
): bigint | null {
  for (const log of receipt?.logs ?? []) {
    const topic = log?.topics?.[0]
    if (typeof topic !== 'string' || topic.toLowerCase() !== STAKE_TOPIC.toLowerCase()) continue
    const [amount, locked] = decodeAbiParameters([{ type: 'uint256' }, { type: 'bool' }], log.data)
    if (!locked) return amount
  }
  return null
}
