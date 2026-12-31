import CitizenCheckoutABI from 'const/abis/CitizenCheckout.json'
import CitizenCheckoutV2ABI from 'const/abis/CitizenCheckoutV2.json'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_CHECKOUT_ADDRESSES,
  CITIZEN_CHECKOUT_V2_ADDRESSES,
  CITIZEN_CROSS_CHAIN_RECEIVER_ADDRESSES,
  DEFAULT_CHAIN_V5,
  TEAM_CREATOR_ADDRESSES,
  MOONEY_ADDRESSES,
  MOONEY_WETH_POOL_FEE,
  TEAM_ADDRESSES,
  UNISWAP_V3_QUOTER_V2_ADDRESSES,
  WETH_ADDRESSES,
} from 'const/config'
import { useEffect, useState } from 'react'
import { getContract, readContract } from 'thirdweb'
import { decodeAbiParameters, keccakId } from 'thirdweb/utils'
import { rememberCheckoutLiveness } from '@/lib/subscription/checkoutLivenessCache'
import { publicYearWei, withMooneyQuarter } from '@/lib/subscription/publicYearPrice'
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

const liveCache = new Map<string, Promise<boolean>>()
const v2LiveCache = new Map<string, Promise<boolean>>()

export function citizenCheckoutAddress(chainSlug: string): string | undefined {
  return CITIZEN_CHECKOUT_ADDRESSES[chainSlug]
}

export function citizenCheckoutV2Address(chainSlug: string): string | undefined {
  return CITIZEN_CHECKOUT_V2_ADDRESSES[chainSlug]
}

/** Every address whose Stake logs count as citizenship MOONEY. */
export function citizenCheckoutLogAddresses(chainSlug: string): string[] {
  const addresses = [citizenCheckoutAddress(chainSlug), citizenCheckoutV2Address(chainSlug)]
  return addresses.filter((a): a is string => Boolean(a))
}

/** Wallet total is 4/3 of the treasury share, so one quarter of the payment buys MOONEY. */
export function citizenCheckoutTotalWei(treasuryWei: bigint): bigint {
  return withMooneyQuarter(treasuryWei)
}

export async function walletPaymentForTreasury(
  chain: { id: number },
  treasuryWei: bigint,
  rpcClient = client
): Promise<bigint> {
  if (!(await citizenCheckoutIsLive(chain, rpcClient))) return treasuryWei
  return citizenCheckoutTotalWei(treasuryWei)
}

const YEAR_PRICE_ABI = [
  {
    inputs: [],
    name: 'pricePerSecond',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'discount',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const

/** Public yearly price in ETH. Teams include the on-chain discount. Citizens include the MOONEY quarter once checkout is deployed. */
export function usePublicYearEth(kind: 'citizen' | 'team'): number | null {
  return usePublicYearPrice(kind).eth
}

/** The same price, plus whether the read has finished, so "loading" and "failed" can differ. */
export function usePublicYearPrice(kind: 'citizen' | 'team'): {
  eth: number | null
  settled: boolean
} {
  const [price, setPrice] = useState<{ eth: number | null; settled: boolean }>({
    eth: null,
    settled: false,
  })
  useEffect(() => {
    let cancelled = false
    const chain = DEFAULT_CHAIN_V5
    const chainSlug = getChainSlug(chain)
    const address = kind === 'citizen' ? CITIZEN_ADDRESSES[chainSlug] : TEAM_ADDRESSES[chainSlug]
    const contract = getContract({
      client,
      address,
      chain,
      abi: YEAR_PRICE_ABI as any,
    })
    readContract({ contract, method: 'pricePerSecond' as string, params: [] })
      .then(async (pps) => {
        const pricePerSecond = BigInt(pps as any)
        const teamDiscount =
          kind === 'team'
            ? BigInt(
                (await readContract({ contract, method: 'discount' as string, params: [] })) as any
              )
            : BigInt(0)
        const citizenCheckoutLive = kind === 'citizen' ? await citizenCheckoutIsLive(chain) : false
        const year = publicYearWei({
          kind,
          pricePerSecond,
          teamDiscount,
          citizenCheckoutLive,
        })
        if (!cancelled) setPrice({ eth: Number(year) / 1e18, settled: true })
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

export function citizenCheckoutContract(chain: { id: number }, rpcClient = client) {
  const chainSlug = getChainSlug(chain as any)
  const address = citizenCheckoutAddress(chainSlug)
  if (!address) return null
  return getContract({
    client: rpcClient,
    address,
    chain: chain as any,
    abi: CitizenCheckoutABI as any,
  })
}

export type ResolvedCitizenCheckout = {
  contract: ReturnType<typeof getContract>
  /** V2 pays referral rewards through the 3-argument mint. */
  isV2: boolean
}

/**
 * The checkout the app should transact with. V2 wins once it has code; before
 * that the V1 contract keeps serving, and after the Safe batch (which points
 * the citizen mint allowlist at V2) V1 could no longer mint anyway.
 */
export async function resolveCitizenCheckout(
  chain: { id: number },
  rpcClient = client
): Promise<ResolvedCitizenCheckout | null> {
  const chainSlug = getChainSlug(chain as any)
  const v2Address = citizenCheckoutV2Address(chainSlug)
  if (v2Address && (await citizenCheckoutV2IsLive(chain, rpcClient))) {
    return {
      contract: getContract({
        client: rpcClient,
        address: v2Address,
        chain: chain as any,
        abi: CitizenCheckoutV2ABI as any,
      }),
      isV2: true,
    }
  }
  const v1 = citizenCheckoutContract(chain, rpcClient)
  if (v1 && (await citizenCheckoutV1IsLive(chain, rpcClient))) {
    return { contract: v1, isV2: false }
  }
  return null
}

/** True once the pricing Safe batch has deployed CitizenCheckout. */
export function useCitizenCheckoutLive(): boolean {
  const [live, setLive] = useState(false)
  useEffect(() => {
    let cancelled = false
    citizenCheckoutIsLive(DEFAULT_CHAIN_V5).then((value) => {
      if (!cancelled) setLive(value)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return live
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

/** True once the destination CrossChainMinter mints through CitizenCheckout (CrossChainCheckoutAdapter). */
export async function crossChainCheckoutIsLive(): Promise<boolean> {
  const chain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(chain)
  const receiver = CITIZEN_CROSS_CHAIN_RECEIVER_ADDRESSES[chainSlug]
  const checkouts = citizenCheckoutLogAddresses(chainSlug).map((a) => a.toLowerCase())
  if (!receiver || checkouts.length === 0) return false
  try {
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
    return checkouts.includes(String(adapterCheckout).toLowerCase())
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

/** True once either checkout generation can serve mints and renewals. */
export async function citizenCheckoutIsLive(
  chain: { id: number },
  rpcClient = client
): Promise<boolean> {
  if (await citizenCheckoutV2IsLive(chain, rpcClient)) return true
  return citizenCheckoutV1IsLive(chain, rpcClient)
}

function citizenCheckoutV1IsLive(chain: { id: number }, rpcClient = client): Promise<boolean> {
  const chainSlug = getChainSlug(chain as any)
  const address = citizenCheckoutAddress(chainSlug)
  if (!address) return Promise.resolve(false)
  const cached = liveCache.get(chainSlug)
  if (cached) return cached
  const pending = readContract({
    contract: getContract({
      client: rpcClient,
      address,
      chain: chain as any,
      abi: CitizenCheckoutABI as any,
    }),
    method: 'poolFee' as string,
    params: [],
  })
    .then(() => true)
    .catch(() => false)
  // Do not keep a miss. The pricing Safe batch deploys this contract and, in
  // the same transaction, makes direct mintTo revert. A cached false — from
  // the pre-deploy eth_call, or from one RPC blip — would keep paid and
  // sponsored mints on that closed path for the life of the process.
  return rememberCheckoutLiveness(liveCache, chainSlug, pending)
}

/**
 * True once the checkout-v2 Safe batch has deployed CitizenCheckoutV2 at its
 * CREATE2 address. `referralBps` only exists on V2, so the probe cannot
 * mistake V1 for it. Misses are not cached for the same reason as V1: that
 * batch also closes V1 minting in the same transaction.
 */
export function citizenCheckoutV2IsLive(
  chain: { id: number },
  rpcClient = client
): Promise<boolean> {
  const chainSlug = getChainSlug(chain as any)
  const address = citizenCheckoutV2Address(chainSlug)
  if (!address) return Promise.resolve(false)
  const cached = v2LiveCache.get(chainSlug)
  if (cached) return cached
  const pending = readContract({
    contract: getContract({
      client: rpcClient,
      address,
      chain: chain as any,
      abi: CitizenCheckoutV2ABI as any,
    }),
    method: 'referralBps' as string,
    params: [],
  })
    .then(() => true)
    .catch(() => false)
  return rememberCheckoutLiveness(v2LiveCache, chainSlug, pending)
}

export async function quoteMinMooneyOut(
  chain: { id: number },
  stakeWei: bigint,
  rpcClient = client
): Promise<bigint> {
  if (stakeWei <= BigInt(0)) return BigInt(0)
  const chainSlug = getChainSlug(chain as any)
  const quoter = getContract({
    client: rpcClient,
    address: UNISWAP_V3_QUOTER_V2_ADDRESSES[chainSlug],
    chain: chain as any,
    abi: QUOTER_ABI as any,
  })
  const quoted: any = await readContract({
    contract: quoter,
    method: 'quoteExactInputSingle' as string,
    params: [
      {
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
 * The `mint` call for a checkout contract. V2 overloads `mint`, and thirdweb
 * resolves a method name to the first ABI entry that has it, whatever the
 * argument count. The entry has to be picked here by its number of inputs.
 */
export function citizenCheckoutMintCall(
  checkout: { isV2: boolean },
  profile: ReturnType<typeof checkoutProfileTuple>,
  minMooneyOut: bigint,
  referrer?: string
) {
  const params =
    checkout.isV2 && referrer ? [profile, minMooneyOut, referrer] : [profile, minMooneyOut]
  const abi = (checkout.isV2 ? CitizenCheckoutV2ABI : CitizenCheckoutABI) as any[]
  const method = abi.find(
    (item) =>
      item.type === 'function' && item.name === 'mint' && item.inputs.length === params.length
  )
  return { method, params }
}

const STAKE_TOPIC = keccakId('Stake(address,uint256,bool)')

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
