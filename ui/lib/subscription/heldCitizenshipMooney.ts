import CitizenCheckoutV3ABI from 'const/abis/CitizenCheckoutV3.json'
import VotingEscrowABI from 'const/abis/VotingEscrow.json'
import { CITIZEN_CHECKOUT_V3_ADDRESSES, MOONEY_ADDRESSES, VMOONEY_ADDRESSES } from 'const/config'
import { getContract, prepareContractCall, readContract, sendAndConfirmTransaction } from 'thirdweb'
import { Account } from 'thirdweb/wallets'
import { SECONDS_PER_YEAR } from '@/lib/subscription/citizenCheckout'
import { MOONEY_ABI } from '@/lib/subscription/lockCitizenshipMooney'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'

const SECONDS_PER_WEEK = 604_800
/** What opens a lock. The checkout sends this much to a wallet that has less. */
const LOCK_SEED = BigInt(10) ** BigInt(18)

/** MOONEY that CitizenCheckoutV3 holds for a citizen until they lock it. */
export type HeldMooney = {
  amount: bigint
  /** When it can also be taken out without a lock, in seconds. */
  releaseAt: number
}

export type LockStep = {
  on: 'mooney' | 've' | 'checkout'
  method: string
  params: (string | bigint)[]
}

/**
 * The transactions that turn held MOONEY into vMOONEY, in order. Only the
 * citizen can open their own lock, so the checkout cannot do this for them.
 */
export function heldMooneyLockSteps({
  held,
  lock,
  balance,
  allowance,
  ve,
  now,
}: {
  held: HeldMooney
  lock: { amount: bigint; end: number }
  /** MOONEY in the wallet. */
  balance: bigint
  /** How much of it vMOONEY may take. */
  allowance: bigint
  ve: string
  now: number
}): LockStep[] {
  const hasLock = lock.amount > BigInt(0)
  const live = hasLock && lock.end > now
  const steps: LockStep[] = []

  // An expired lock has to be emptied before another can be opened.
  if (hasLock && !live) steps.push({ on: 've', method: 'withdraw', params: [] })
  const wallet = balance + (hasLock && !live ? lock.amount : BigInt(0))
  const opening = live ? BigInt(0) : wallet < LOCK_SEED ? wallet : LOCK_SEED
  if (!live && opening === BigInt(0)) throw new Error('NO_MOONEY_TO_OPEN_A_LOCK')

  // Exactly what is needed: anyone can make vMOONEY lock what it may take.
  const needed = held.amount + opening
  if (allowance < needed) steps.push({ on: 'mooney', method: 'approve', params: [ve, needed] })

  // vMOONEY rounds down to a whole week, which the checkout allows for.
  const until = BigInt(Math.max(now + SECONDS_PER_YEAR, held.releaseAt))
  if (!live) steps.push({ on: 've', method: 'create_lock', params: [opening, until] })
  else if (lock.end + SECONDS_PER_WEEK < held.releaseAt) {
    steps.push({ on: 've', method: 'increase_unlock_time', params: [BigInt(held.releaseAt)] })
  }
  steps.push({ on: 'checkout', method: 'lockHeldMooney', params: [] })
  return steps
}

function contractsOn(chain: { id: number }) {
  const slug = getChainSlug(chain as any)
  const at = (address: string, abi: any) =>
    getContract({ client, address, chain: chain as any, abi })
  const checkout = CITIZEN_CHECKOUT_V3_ADDRESSES[slug]
  if (!checkout) return null
  return {
    checkout: at(checkout, CitizenCheckoutV3ABI),
    mooney: at(MOONEY_ADDRESSES[slug], MOONEY_ABI),
    ve: at(VMOONEY_ADDRESSES[slug], VotingEscrowABI),
  }
}

/** Null when nothing is held, and when it could not be read or V3 is not deployed. */
export async function readHeldMooney(
  chain: { id: number },
  wallet: string
): Promise<HeldMooney | null> {
  const contracts = contractsOn(chain)
  if (!contracts) return null
  try {
    const [amount, releaseAt] = (await readContract({
      contract: contracts.checkout,
      method: 'held' as string,
      params: [wallet],
    })) as any
    return BigInt(amount) > BigInt(0)
      ? { amount: BigInt(amount), releaseAt: Number(releaseAt) }
      : null
  } catch {
    return null
  }
}

/** Every step is worked out from the chain, so trying again continues where it stopped. */
export async function lockHeldMooney({
  account,
  chain,
}: {
  account: Account
  chain: { id: number }
}) {
  const contracts = contractsOn(chain)
  const held = await readHeldMooney(chain, account.address)
  if (!contracts || !held) throw new Error('NOTHING_HELD')
  const { checkout, mooney, ve } = contracts
  const read = (contract: any, method: string, params: string[]) =>
    readContract({ contract, method, params }) as Promise<any>
  const [lock, balance, allowance] = await Promise.all([
    read(ve, 'locked', [account.address]),
    read(mooney, 'balanceOf', [account.address]),
    read(mooney, 'allowance', [account.address, ve.address]),
  ])
  const steps = heldMooneyLockSteps({
    held,
    lock: { amount: BigInt(lock[0] ?? lock.amount), end: Number(lock[1] ?? lock.end) },
    balance: BigInt(balance),
    allowance: BigInt(allowance),
    ve: ve.address,
    now: Math.floor(Date.now() / 1000),
  })
  const on = { checkout, mooney, ve }
  for (const step of steps) {
    await sendAndConfirmTransaction({
      account,
      transaction: prepareContractCall({
        contract: on[step.on] as any,
        method: step.method as string,
        params: step.params as any,
      }),
    })
  }
}

/** After `releaseAt`: to the wallet, without a lock and without voting power. */
export async function releaseHeldMooney({
  account,
  chain,
}: {
  account: Account
  chain: { id: number }
}) {
  const contracts = contractsOn(chain)
  if (!contracts) throw new Error('NOTHING_HELD')
  await sendAndConfirmTransaction({
    account,
    transaction: prepareContractCall({
      contract: contracts.checkout as any,
      method: 'releaseHeldMooney' as string,
      params: [],
    }),
  })
}
