// Author details revealed after a voter makes a pick, so people can find and
// connect with whoever did work that resonated with them. Kept out of the
// matchup cards themselves: authors stay hidden until the pick is saved.
import { CITIZEN_TABLE_NAMES } from 'const/config'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { arbitrum, sepolia } from '@/lib/rpc/chains'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import queryTable from '@/lib/tableland/queryTable'
import type { IdentifiedContribution } from './matchups'

export type MatchupAuthor = {
  /** Citizen name when the wallet matches a citizen, else the name on the entry. */
  name: string
  /** Link to the citizen profile, when the wallet belongs to a citizen. */
  profileUrl: string | null
  /** Citizen profile picture (https), when there is one. */
  image: string | null
}

const WALLET_RE = /^0x[a-f0-9]{40}$/

async function citizensByWallet(
  wallets: string[]
): Promise<Record<string, { id: number | string; name: string; image?: string }>> {
  if (wallets.length === 0) return {}
  const isMainnet = process.env.NEXT_PUBLIC_CHAIN === 'mainnet'
  const tableName = CITIZEN_TABLE_NAMES[isMainnet ? 'arbitrum' : 'sepolia']
  if (!tableName) return {}

  // Only validated hex addresses reach SQL.
  const inClause = wallets.map((w) => `'${w}'`).join(',')
  const rows: { id: number | string; name: string; owner: string; image?: string }[] =
    await queryTable(
      isMainnet ? arbitrum : sepolia,
      `SELECT id, name, owner, image FROM ${tableName} WHERE owner IN (${inClause})`
    )
  const out: Record<string, { id: number | string; name: string; image?: string }> = {}
  for (const row of rows ?? []) {
    if (row.owner) {
      out[row.owner.toLowerCase()] = { id: row.id, name: row.name, image: row.image }
    }
  }
  return out
}

function avatarUrl(uri: string | undefined): string | null {
  if (!uri) return null
  const url = getIPFSGateway(uri)
  return url.startsWith('https://') ? url : null
}

export async function getMatchupAuthors(
  contributions: IdentifiedContribution[]
): Promise<Record<string, MatchupAuthor>> {
  const walletOf = (c: IdentifiedContribution) => {
    const w = c.wallet
    return w && WALLET_RE.test(w) ? w : null
  }

  let citizens: Awaited<ReturnType<typeof citizensByWallet>> = {}
  try {
    const wallets = Array.from(new Set(contributions.map(walletOf).filter((w): w is string => !!w)))
    citizens = await citizensByWallet(wallets)
  } catch (err) {
    // The reveal still works without profile links.
    console.error('[matchupAuthors] citizen lookup failed:', err)
  }

  const out: Record<string, MatchupAuthor> = {}
  for (const c of contributions) {
    const wallet = walletOf(c)
    const citizen = wallet ? citizens[wallet] : undefined
    const slug = citizen?.name
      ? generatePrettyLinkWithId(citizen.name, citizen.id)
      : citizen
      ? String(citizen.id)
      : null
    out[c.id] = {
      name: citizen?.name || c.name || 'Anonymous',
      profileUrl: slug ? `/citizen/${slug}` : null,
      image: avatarUrl(citizen?.image),
    }
  }
  return out
}

// The standings need every author on each request; look them up once per pool
// read (the pool array is replaced when it refreshes).
const authorsByPool = new WeakMap<object, Promise<Record<string, MatchupAuthor>>>()

export function getPoolAuthors(
  pool: IdentifiedContribution[]
): Promise<Record<string, MatchupAuthor>> {
  let authors = authorsByPool.get(pool)
  if (!authors) {
    authors = getMatchupAuthors(pool)
    authorsByPool.set(pool, authors)
  }
  return authors
}
