//server-side only
import {
  CITIZEN_ADDRESSES,
  CITIZEN_CHECKOUT_V3_ADDRESSES,
  CITIZEN_TABLE_NAMES,
  DEFAULT_CHAIN_V5,
  EB_TEAM_ID,
  JOBS_TABLE_NAMES,
  MARKETPLACE_TABLE_NAMES,
  TEAM_ADDRESSES,
  TEAM_TABLE_NAMES,
} from 'const/config'
import { BLOCKED_CITIZENS, BLOCKED_TEAMS } from 'const/whitelist'
import { ethers } from 'ethers'
import { mergePrivateProfiles } from '@/lib/citizen/privateProfile/read'
import { citizenLabel } from '@/lib/citizen/privateProfile/shared'
import { loadTrialEnds } from '@/lib/citizen/renewalCoverageRead'
import { isFreeMonthTerm } from '@/lib/citizen/trialInvite'
import { isArchiveConfigured } from '@/lib/contributions/archive'
import { getContributions } from '@/lib/contributions/getContributions'
import { SECONDS_PER_YEAR } from '@/lib/subscription/renewSubscription'
import {
  parseTokenId,
  type MembershipKind,
  type MembershipTerm,
} from '@/lib/subscription/renewalPipeline'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'

const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11'
const CHUNK = 150

const chain = DEFAULT_CHAIN_V5
const chainSlug = getChainSlug(chain)

const MEMBERSHIP_ABI = new ethers.utils.Interface([
  'function expiresAt(uint256 tokenId) view returns (uint256)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function getRenewalPrice(address owner, uint64 duration) view returns (uint256)',
  // CitizenCheckoutV3
  'function paused() view returns (bool)',
  'function yearPriceWei() view returns (uint256)',
  'function quote(address who, uint64 duration) view returns (uint256 treasury, uint256 stake, uint256 total)',
])

type Call = {
  target: string
  fn: 'expiresAt' | 'ownerOf' | 'getRenewalPrice' | 'paused' | 'yearPriceWei' | 'quote'
  args: unknown[]
}

function multicallContract() {
  return new ethers.Contract(
    MULTICALL3,
    [
      'function aggregate3((address target, bool allowFailure, bytes callData)[] calls) view returns ((bool success, bytes returnData)[] returnData)',
    ],
    new ethers.providers.JsonRpcProvider(chain.rpc, chain.id)
  )
}

/** One result per call, null where that call reverted. Throws if the RPC is down. */
async function readMany(calls: Call[]): Promise<(ethers.utils.Result | null)[]> {
  const multicall = multicallContract()
  const out: (ethers.utils.Result | null)[] = []
  for (let i = 0; i < calls.length; i += CHUNK) {
    const chunk = calls.slice(i, i + CHUNK)
    // callStatic forces eth_call. ethers v5 would otherwise try to send a transaction.
    const results = (await multicall.callStatic.aggregate3(
      chunk.map(({ target, fn, args }) => ({
        target,
        allowFailure: true,
        callData: MEMBERSHIP_ABI.encodeFunctionData(fn as any, args),
      }))
    )) as Array<{ success: boolean; returnData: string }>
    results.forEach((result, index) => {
      if (!result.success || result.returnData === '0x') {
        out.push(null)
        return
      }
      try {
        out.push(MEMBERSHIP_ABI.decodeFunctionResult(chunk[index].fn as any, result.returnData))
      } catch {
        out.push(null)
      }
    })
  }
  return out
}

function contractFor(kind: MembershipKind): string {
  return kind === 'team' ? TEAM_ADDRESSES[chainSlug] : CITIZEN_ADDRESSES[chainSlug]
}

async function readTerms(kind: MembershipKind, tokenIds: string[]) {
  const target = contractFor(kind)
  const checkout = kind === 'citizen' ? CITIZEN_CHECKOUT_V3_ADDRESSES[chainSlug] : undefined
  const [base, sale] = await Promise.all([
    readMany(
      tokenIds.flatMap((tokenId): Call[] => [
        { target, fn: 'expiresAt', args: [tokenId] },
        { target, fn: 'ownerOf', args: [tokenId] },
      ])
    ),
    checkout
      ? readMany([
          { target: checkout, fn: 'paused', args: [] },
          { target: checkout, fn: 'yearPriceWei', args: [] },
        ])
      : [],
  ])
  // V3 sets its own prices, and only while it is open.
  const fullPriceWei = sale[0]?.[0] === false && sale[1]?.[0].gt(0) ? sale[1]![0] : null
  const terms = tokenIds.map((tokenId, i) => ({
    tokenId,
    expiresAt: base[i * 2] ? Number(base[i * 2]![0].toString()) : null,
    owner: base[i * 2 + 1] ? String(base[i * 2 + 1]![0]) : null,
    yearEth: null as number | null,
    keptYearEth: null as number | null,
  }))
  const owned = terms.filter((term) => term.owner)
  const prices = await readMany(
    owned.map((term) => ({
      target: fullPriceWei ? checkout! : target,
      fn: fullPriceWei ? 'quote' : 'getRenewalPrice',
      args: [term.owner, SECONDS_PER_YEAR],
    }))
  )
  const eth = (wei: ethers.BigNumber) => Number(ethers.utils.formatEther(wei))
  owned.forEach((term, i) => {
    const price = prices[i]
    if (!price) return
    term.yearEth = eth(price[0])
    if (fullPriceWei && price.total.gt(0) && price.total.lt(fullPriceWei)) {
      term.keptYearEth = eth(price.total)
    }
  })
  return terms
}

/** Table rows with public off-chain Citizen profiles filled in. Hidden ones keep their label. */
async function readProfiles(kind: MembershipKind, statement: string): Promise<any[]> {
  const rows = (await queryTable(chain, statement)) ?? []
  return kind === 'citizen' ? mergePrivateProfiles(rows) : rows
}

/** A hidden off-chain profile still has a public `view` onchain. Only the label gives it away. */
const isHiddenOffchain = (kind: MembershipKind, row: any): boolean =>
  kind === 'citizen' && Boolean(row.offchain) && row.name === citizenLabel(row.id)

const isPrivateRow = (kind: MembershipKind, row: any): boolean =>
  !row.view || row.view === 'private' || isHiddenOffchain(kind, row)

export type MembershipListing = MembershipTerm & {
  website?: string
  communications?: string
}

/**
 * Every membership of one kind with its expiry and yearly value. MoonDAO's own
 * Executive Branch team is left out: it would be paying itself.
 */
export async function loadMembershipTerms(
  kind: MembershipKind
): Promise<{ terms: MembershipListing[]; warnings: string[] }> {
  const table = kind === 'team' ? TEAM_TABLE_NAMES[chainSlug] : CITIZEN_TABLE_NAMES[chainSlug]
  const columns =
    kind === 'team' ? 'id, name, view, website, communications' : 'id, name, view, formId'
  const [rows, trials] = await Promise.all([
    readProfiles(kind, `SELECT ${columns} FROM ${table} ORDER BY id`),
    kind === 'citizen' ? loadTrialEnds() : null,
  ])
  const blocked = kind === 'team' ? BLOCKED_TEAMS : BLOCKED_CITIZENS
  const profiles = rows.filter(
    (row) =>
      parseTokenId(String(row.id)) !== null &&
      // Deleting a profile blanks every field, so there is nobody to write to.
      Boolean(row.name || row.view) &&
      !blocked.has(Number(row.id)) &&
      !(kind === 'team' && String(row.id) === EB_TEAM_ID)
  )
  const terms = await readTerms(
    kind,
    profiles.map((row) => String(row.id))
  )
  return {
    terms: profiles.map((row, i) => ({
      kind,
      tokenId: terms[i].tokenId,
      // "Citizen #300" is a label, not a name to greet somebody with.
      name: isHiddenOffchain(kind, row) ? '' : String(row.name ?? '').trim(),
      expiresAt: terms[i].expiresAt,
      yearEth: terms[i].yearEth,
      isPrivate: isPrivateRow(kind, row),
      ...(kind === 'team'
        ? {
            website: String(row.website ?? ''),
            communications: String(row.communications ?? ''),
          }
        : {
            freeMonth:
              terms[i].expiresAt != null &&
              isFreeMonthTerm(terms[i].expiresAt as number, trials?.ends.get(terms[i].tokenId)),
          }),
    })),
    warnings:
      trials && !trials.checked
        ? ['Free months could not be read, so some of these members may never have paid.']
        : [],
  }
}

export type YearFact = { figure: number; label: string }

export type RenewalPageData = {
  kind: MembershipKind
  tokenId: string
  /** Null when the member hid or deleted their profile. */
  name: string | null
  image: string | null
  owner: string
  expiresAt: number
  /** This member is on the free list, so a year costs nothing. */
  free: boolean
  /** What this Citizen pays while they have one more year at the price from before it went up. */
  keptYearEth: number | null
  facts: YearFact[]
}

const READ_TIMEOUT_MS = 8_000

function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Read timed out')), READ_TIMEOUT_MS)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

async function countSince(table: string | undefined, where: string): Promise<number> {
  if (!table) return 0
  try {
    const rows = await withTimeout(
      queryTable(chain, `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`)
    )
    return Number(rows?.[0]?.n ?? 0) || 0
  } catch (error) {
    // A missing fact is left off the page rather than shown as zero.
    console.error('[renew] activity count failed', error)
    return 0
  }
}

async function contributionsSince(owner: string, since: number): Promise<number> {
  // Work from before the in-app form is only in the archive, so a count without it is too low.
  if (!isArchiveConfigured()) return 0
  try {
    const entries = await withTimeout(getContributions({ wallet: owner }))
    return entries.filter((entry) => entry.createdAt >= since).length
  } catch (error) {
    console.error('[renew] contribution count failed', error)
    return 0
  }
}

/** The public facts behind one membership's renewal page. Null when it doesn't exist. */
export async function loadRenewalPage(
  kind: MembershipKind,
  tokenId: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<RenewalPageData | null> {
  const id = parseTokenId(tokenId)
  if (id === null) return null
  if ((kind === 'team' ? BLOCKED_TEAMS : BLOCKED_CITIZENS).has(Number(id))) return null
  const table = kind === 'team' ? TEAM_TABLE_NAMES[chainSlug] : CITIZEN_TABLE_NAMES[chainSlug]
  const [rows, terms] = await Promise.all([
    // Extending only needs the chain, so a profile outage must not block it.
    withTimeout(
      readProfiles(
        kind,
        `SELECT id, name, image, view, formId FROM ${table} WHERE id = ${id} LIMIT 1`
      )
    ).catch((error): any[] => {
      console.error('[renew] profile read failed', error)
      return [{}]
    }),
    withTimeout(readTerms(kind, [id])),
  ])
  const row = rows?.[0]
  const term = terms[0]
  if (!row || !term.owner) return null
  if (term.expiresAt == null) throw new Error('Membership expiry is unavailable')

  const since = nowSec - SECONDS_PER_YEAR
  const isPublic = !isPrivateRow(kind, row)
  const facts: YearFact[] = []
  if (isPublic && kind === 'team') {
    const [jobs, listings] = await Promise.all([
      countSince(JOBS_TABLE_NAMES[chainSlug], `teamId = ${id} AND timestamp >= ${since}`),
      countSince(
        MARKETPLACE_TABLE_NAMES[chainSlug],
        `teamId = ${id} AND (endTime = 0 OR endTime >= ${nowSec})`
      ),
    ])
    if (jobs)
      facts.push({ figure: jobs, label: `${plural(jobs, 'job', 'jobs')} posted this past year` })
    if (listings) {
      facts.push({
        figure: listings,
        label: `marketplace ${plural(listings, 'listing', 'listings')}`,
      })
    }
  } else if (isPublic) {
    const contributions = await contributionsSince(term.owner, since)
    if (contributions) {
      facts.push({
        figure: contributions,
        label: `${plural(contributions, 'contribution', 'contributions')} shared this past year`,
      })
    }
  }
  return {
    kind,
    tokenId: id,
    name: isPublic ? String(row.name ?? '').trim() || null : null,
    image: isPublic ? String(row.image ?? '') || null : null,
    owner: term.owner,
    expiresAt: term.expiresAt,
    // A Team's price depends on who pays, so only a Citizen's can be known here.
    free: kind === 'citizen' && term.yearEth === 0,
    keptYearEth: term.keptYearEth,
    facts,
  }
}
