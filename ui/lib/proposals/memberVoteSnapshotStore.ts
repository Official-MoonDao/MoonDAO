// Server-side only. Saves the snapshot the Member Vote tally used, so the audit
// page can replay it. An entry committed in `vMooneySnapshots.ts` always wins.
import { Redis } from '@upstash/redis'
import { isDeepStrictEqual } from 'util'
import {
  getMemberVoteVMooneySnapshot,
  type VMooneySnapshot,
} from '@/lib/proposals/vMooneySnapshots'

export type MemberVoteSnapshotSave = { saved: boolean; warning?: string }

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  return url && token ? new Redis({ url, token }) : null
}

// Previews and local dev share the production database, so the environment and
// the chain are both part of the key.
const snapshotKey = (chainSlug: string, quarter: number, year: number) =>
  `moondao:member-vote-snapshot:${
    process.env.VERCEL_ENV || 'development'
  }:${chainSlug}:${year}-Q${quarter}`

const countedNumbers = ({
  voteCloseTimestamp,
  vMOONEY,
  distributions,
  teamWallets,
}: VMooneySnapshot) => ({
  voteCloseTimestamp,
  vMOONEY,
  distributions,
  // Hat wearers come back in no fixed order.
  teamWallets: Object.fromEntries(
    Object.entries(teamWallets ?? {}).map(([id, wallets]) => [id, [...wallets].sort()])
  ),
})

/**
 * Never throws and never replaces an earlier snapshot: the winners are already
 * on-chain by the time this runs, so a problem is reported, not raised.
 */
export async function saveMemberVoteSnapshot(
  chainSlug: string,
  snapshot: VMooneySnapshot & { quarter: number; year: number }
): Promise<MemberVoteSnapshotSave> {
  const { quarter, year } = snapshot
  const command = `yarn snapshot:vmooney --kind=member --quarter=${quarter} --year=${year}`
  try {
    const redis = getRedis()
    if (!redis) throw new Error('UPSTASH_REDIS_URL / UPSTASH_REDIS_TOKEN are not set')
    const key = snapshotKey(chainSlug, quarter, year)
    if (await redis.set(key, snapshot, { nx: true })) return { saved: true }

    const existing = await redis.get<VMooneySnapshot>(key)
    if (existing && isDeepStrictEqual(countedNumbers(existing), countedNumbers(snapshot))) {
      return { saved: true }
    }
    console.error(`[vote tally] ${key} already holds different numbers; kept the earlier ones.`)
    return {
      saved: false,
      warning: `An earlier tally of this vote saved different numbers. The audit page still shows those. Compare them with this tally, then run "${command}" and commit the correct snapshot.`,
    }
  } catch (error) {
    console.error('[vote tally] Could not save the snapshot:', error)
    return {
      saved: false,
      warning: `The audit snapshot was not saved, so the audit page can still change. Run "${command}" and commit what it prints.`,
    }
  }
}

/** The committed snapshot, else the one the tally saved, else null (not tallied yet). */
export async function loadMemberVoteSnapshot(
  chainSlug: string,
  quarter: number,
  year: number
): Promise<VMooneySnapshot | null> {
  const committed = getMemberVoteVMooneySnapshot(quarter, year)
  if (committed) return committed
  try {
    return (await getRedis()?.get<VMooneySnapshot>(snapshotKey(chainSlug, quarter, year))) ?? null
  } catch (error) {
    console.error('[memberVoteSnapshotStore] read failed, recounting live:', error)
    return null
  }
}
