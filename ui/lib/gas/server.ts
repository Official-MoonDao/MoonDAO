import { Redis } from '@upstash/redis'
import { sendEthFromHSM } from '@/lib/google/hsm-signer'
import {
  GAS_COUNTER_TTL_SECONDS,
  gasDailyCapWei,
  gasDay,
  gasSpendKey,
  weiToGweiCeil,
} from './sponsorship'

export const gasRedis = new Redis({
  url: process.env.UPSTASH_REDIS_URL!,
  token: process.env.UPSTASH_REDIS_TOKEN!,
})

export type Reservation = { key: string; amount: number }

/** Counts one use against a daily limit. Throws when the counter is unreachable. */
export async function reserveCount(key: string, limit: number): Promise<Reservation | 'capped'> {
  const used = await gasRedis.incr(key)
  if (used === 1) await gasRedis.expire(key, GAS_COUNTER_TTL_SECONDS)
  if (used > limit) {
    await release({ key, amount: 1 })
    return 'capped'
  }
  return { key, amount: 1 }
}

/** Counts one use against every limit, or none if any is used up. Throws like `reserveCount`. */
export async function reserveCounts(
  limits: { key: string; limit: number }[]
): Promise<Reservation[] | 'capped'> {
  const held: Reservation[] = []
  for (const { key, limit } of limits) {
    const reservation = await reserveCount(key, limit)
    if (reservation === 'capped') {
      await releaseAll(held)
      return 'capped'
    }
    held.push(reservation)
  }
  return held
}

export async function releaseAll(reservations: Reservation[]) {
  for (const reservation of reservations) await release(reservation)
}

/** Counts `wei` against the chain's daily HSM spend. Throws when the counter is unreachable. */
export async function reserveSpend(chainId: number, wei: bigint): Promise<Reservation | 'capped'> {
  const key = gasSpendKey(chainId, gasDay(new Date()))
  const amount = weiToGweiCeil(wei)
  const spent = await gasRedis.incrby(key, amount)
  if (spent === amount) await gasRedis.expire(key, 2 * GAS_COUNTER_TTL_SECONDS)
  const cap = weiToGweiCeil(gasDailyCapWei(chainId, process.env.GAS_SPONSOR_DAILY_CAP_WEI))
  if (spent > cap) {
    await release({ key, amount })
    return 'capped'
  }
  return { key, amount }
}

export async function release(reservation: Reservation | null | undefined) {
  if (!reservation) return
  try {
    await gasRedis.decrby(reservation.key, reservation.amount)
  } catch {
    // The counter was already unreachable, or this release lost the race.
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * The HSM signer reads its confirmed nonce, so two sends at the same moment
 * pick the same one and the second is rejected. Its nonce is free again once
 * the first confirms, so wait a moment and try again.
 */
export async function sendGasFromHSM(to: string, wei: bigint, chainId: number): Promise<string> {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(1_000 + Math.floor(Math.random() * 1_500))
    try {
      return await sendEthFromHSM(to, wei, chainId)
    } catch (err: any) {
      lastError = err
      const text = `${err?.code ?? ''} ${err?.message ?? ''}`
      if (!/nonce|replacement|already known/i.test(text)) break
    }
  }
  throw lastError
}
