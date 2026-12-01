/**
 * Discord copy for a confirmed DePrize prediction or ETH bet.
 *
 * The route verifies the transaction, then this module turns the decoded
 * stake or forecast into the channel message. Nothing here talks to Discord
 * or the chain, so the wording and the once-only claim can be tested alone.
 */
import ForecastsAbi from 'const/abis/Forecasts.json'
import { GENERAL_CHANNEL_ID, TEST_CHANNEL_ID } from 'const/config'
import { decodeEventLog, decodeFunctionData, parseAbiItem, type Hex } from 'viem'
import {
  deprizeIdForForecastVote,
  deprizePrefixedHref,
  getDePrizeCompetition,
} from '@/lib/deprize/competitions'
import { BET_EVENT_SIGNATURE } from '@/lib/deprize/eventSignatures'
import { decodeForecastVote } from '@/lib/deprize/forecastVote'
import { escapeDiscordUserText } from '@/lib/discord/escapeUserText'
import { deprizeOutcomeLabels } from '@/lib/discord/outcomeLabels'
import { ATLAS_FORECAST_OUTCOMES, ATLAS_FORECAST_VOTE_IDS } from '@/lib/forecasts/atlasBook'
import { pickFromAllocation } from '@/lib/forecasts/forecastPick'
import { SEED_ATLAS, orgById, projectById, sharedGoalById } from '@/lib/lunar-atlas'

export type PredictionKind = 'predict' | 'bet'

const WEI = 10n ** 18n
const TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/
const FORECASTS_ABI = (ForecastsAbi as { abi: readonly unknown[] }).abi
const BET_EVENT = parseAbiItem(BET_EVENT_SIGNATURE)

/** A forecast update inside this window does not earn a second post. */
export const PREDICTION_COOLDOWN_SECONDS = 30 * 60
export const PREDICTION_TX_TTL_SECONDS = 24 * 60 * 60

export function predictionChannelId(env: Record<string, string | undefined> = process.env): string {
  return env.NEXT_PUBLIC_CHAIN === 'mainnet' ? GENERAL_CHANNEL_ID : TEST_CHANNEL_ID
}

export function isPredictionTxHash(value: unknown): value is string {
  return typeof value === 'string' && TX_HASH_RE.test(value)
}

export function predictionTxKey(txHash: string): string {
  return `deprize:discord:tx:${txHash.toLowerCase()}`
}

export function predictionCooldownKey(chainSlug: string, scopeId: number, wallet: string): string {
  return `deprize:discord:predict:${chainSlug}:${scopeId}:${wallet.toLowerCase()}`
}

export type ChainLog = {
  address?: string
  data?: string
  topics?: readonly string[]
}

export type DecodedBet = {
  deprizeId: number
  outcomeIndex: number
  bettor: string
  costWei: bigint
  sliceWei: bigint
  payoutWei: bigint
}

export type DecodedForecast = {
  voteId: number
  outcomeIndex: number
  updated: boolean
}

function asHex(value: string | undefined): Hex | null {
  if (!value || !value.startsWith('0x')) return null
  return value as Hex
}

/** Bet log from a mint receipt. Cost and slice are both ETH the bettor paid. */
export function parseBetLog(logs: readonly ChainLog[], mintAddress: string): DecodedBet | null {
  const mint = mintAddress.toLowerCase()
  for (const log of logs) {
    if (log.address && log.address.toLowerCase() !== mint) continue
    const topics = (log.topics ?? []).map(asHex).filter((topic): topic is Hex => topic != null)
    const data = asHex(log.data)
    if (topics.length < 3 || !data) continue
    try {
      const decoded = decodeEventLog({
        abi: [BET_EVENT],
        data,
        topics: topics as [Hex, ...Hex[]],
      })
      const args = decoded.args as {
        deprizeId: bigint
        bettor: string
        outcomeIndex: bigint
        outcomeTokenAmount: bigint
        cost: bigint
        slice: bigint
      }
      const deprizeId = Number(args.deprizeId)
      const outcomeIndex = Number(args.outcomeIndex)
      if (!Number.isSafeInteger(deprizeId) || deprizeId <= 0) continue
      if (!Number.isSafeInteger(outcomeIndex) || outcomeIndex < 0) continue
      if (!ADDRESS_RE.test(args.bettor)) continue
      return {
        deprizeId,
        outcomeIndex,
        bettor: args.bettor.toLowerCase(),
        costWei: args.cost,
        sliceWei: args.slice,
        payoutWei: args.outcomeTokenAmount,
      }
    } catch {
      continue
    }
  }
  return null
}

/** Forecast insert or update calldata. A delete is not an announcement. */
export function parseForecastCalldata(input: string | undefined): DecodedForecast | null {
  const data = asHex(input)
  if (!data || data === '0x') return null
  try {
    const decoded = decodeFunctionData({
      abi: FORECASTS_ABI as readonly unknown[],
      data,
    })
    if (decoded.functionName !== 'insertIntoTable' && decoded.functionName !== 'updateTableCol') {
      return null
    }
    const voteIdRaw = decoded.args?.[0]
    const vote = decoded.args?.[1]
    if (typeof voteIdRaw !== 'bigint' || typeof vote !== 'string') return null
    const voteId = Number(voteIdRaw)
    if (!Number.isSafeInteger(voteId) || voteId <= 0) return null
    const outcomeIndex = forecastPickIndex(vote)
    if (outcomeIndex == null) return null
    return {
      voteId,
      outcomeIndex,
      updated: decoded.functionName === 'updateTableCol',
    }
  } catch {
    return null
  }
}

export function forecastPickIndex(vote: string): number | null {
  let raw: unknown
  try {
    raw = JSON.parse(vote)
  } catch {
    return null
  }
  const allocation = raw && typeof raw === 'object' ? (raw as { a?: unknown }).a : null
  if (!allocation || typeof allocation !== 'object' || Array.isArray(allocation)) return null
  const keys = Object.keys(allocation)
    .map((key) => Number(key))
    .filter((key) => Number.isInteger(key) && key >= 0)
  if (keys.length === 0) return null
  const n = Math.max(...keys) + 1
  if (n > 256) return null
  const decoded = decodeForecastVote(vote, n)
  if (!decoded) return null
  return pickFromAllocation(decoded.allocation)
}

function atlasGoalIdForVote(voteId: number): string | undefined {
  for (const [goalId, id] of Object.entries(ATLAS_FORECAST_VOTE_IDS)) {
    if (id === voteId) return goalId
  }
  return undefined
}

function atlasTeamName(goalId: string, outcomeIndex: number): string | undefined {
  const assigned = ATLAS_FORECAST_OUTCOMES[goalId]
  if (!assigned) return undefined
  const projectId = Object.entries(assigned).find(([, index]) => index === outcomeIndex)?.[0]
  if (!projectId) return undefined
  const project = projectById(SEED_ATLAS, projectId)
  const org = project ? orgById(SEED_ATLAS, project.orgId) : undefined
  return org?.name || project?.name
}

export type PredictionSubject = {
  teamName: string
  prizeTitle: string
  prizeUrl: string
  scopeId: number
}

function absolute(origin: string, path: string): string {
  return `${origin.replace(/\/$/, '')}${path}`
}

/**
 * Who they backed, and where the message should link.
 * `id` is a prize id for a bet and a Forecasts vote id for a prediction.
 */
export function resolvePredictionSubject(args: {
  chainSlug: string
  id: number
  outcomeIndex: number
  origin: string
  kind: PredictionKind
}): PredictionSubject {
  const fallbackTeam = `Team #${args.outcomeIndex + 1}`
  const prizeId = args.kind === 'bet' ? args.id : deprizeIdForForecastVote(args.chainSlug, args.id)
  if (prizeId != null) {
    const competition = getDePrizeCompetition(args.chainSlug, prizeId)
    const labels = deprizeOutcomeLabels(args.chainSlug, prizeId)
    return {
      teamName: labels[args.outcomeIndex] || fallbackTeam,
      prizeTitle: competition.title || 'DePrize',
      prizeUrl: absolute(args.origin, deprizePrefixedHref(args.chainSlug, prizeId)),
      scopeId: prizeId,
    }
  }

  const goalId = atlasGoalIdForVote(args.id)
  if (goalId) {
    const goal = sharedGoalById(SEED_ATLAS, goalId)
    return {
      teamName: atlasTeamName(goalId, args.outcomeIndex) || fallbackTeam,
      prizeTitle: goal?.title || 'DePrize',
      prizeUrl: absolute(args.origin, `/deprize/${goalId}`),
      scopeId: args.id,
    }
  }

  return {
    teamName: fallbackTeam,
    prizeTitle: 'DePrize',
    prizeUrl: absolute(args.origin, '/deprize'),
    scopeId: args.id,
  }
}

/** Up to 4 decimals, or 6 when the stake would otherwise round to 0. */
export function formatNoticeEth(wei: bigint): string {
  if (wei <= 0n) return '0 ETH'
  const digits = wei < WEI / 100n ? 6 : 4
  const scale = 10n ** BigInt(digits)
  const scaled = (wei * scale) / WEI
  const whole = scaled / scale
  const frac = scaled % scale
  const fracStr = frac.toString().padStart(digits, '0').replace(/0+$/, '')
  return fracStr ? `${whole.toString()}.${fracStr} ETH` : `${whole.toString()} ETH`
}

export function shortAddress(address: string): string {
  const value = address.toLowerCase()
  if (!ADDRESS_RE.test(value)) return 'Someone'
  return `${value.slice(0, 6)}…${value.slice(-4)}`
}

function linked(name: string, url?: string): string {
  const safe = escapeDiscordUserText(name.replace(/\s+/g, ' ').trim().slice(0, 80))
  if (!url) return `**${safe}**`
  return `[**${safe}**](${url})`
}

export function buildPredictionDiscordContent(args: {
  kind: PredictionKind
  updated: boolean
  actorName: string
  actorUrl?: string
  teamName: string
  prizeTitle: string
  prizeUrl: string
  stakeWei?: bigint
  payoutWei?: bigint
}): string {
  const actor = linked(args.actorName, args.actorUrl)
  const team = linked(args.teamName)
  const prize = linked(args.prizeTitle, args.prizeUrl)
  if (args.kind === 'bet') {
    const stake = formatNoticeEth(args.stakeWei ?? 0n)
    const payout =
      args.payoutWei != null && args.payoutWei > 0n
        ? ` To win **${formatNoticeEth(args.payoutWei)}** if they win.`
        : ''
    return `## ${actor} bet **${stake}** on ${team} in ${prize}.${payout}`
  }
  const verb = args.updated ? 'updated their prediction to' : 'predicted'
  return `## ${actor} ${verb} ${team} in ${prize}.`
}

export type PredictionNoticeStore = {
  get(key: string): Promise<string | null>
  set(key: string, value: string, ttlSeconds: number): Promise<void>
  /** True when this caller won the key. False when it already exists. */
  setNx(key: string, value: string, ttlSeconds: number): Promise<boolean>
  del(key: string): Promise<void>
}

export function memoryNoticeStore(): PredictionNoticeStore {
  const values = new Map<string, { value: string; expiresAt: number }>()
  const read = (key: string) => {
    const row = values.get(key)
    if (!row) return null
    if (row.expiresAt <= Date.now()) {
      values.delete(key)
      return null
    }
    return row.value
  }
  return {
    async get(key) {
      return read(key)
    },
    async set(key, value, ttlSeconds) {
      values.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 })
    },
    async setNx(key, value, ttlSeconds) {
      if (read(key)) return false
      values.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 })
      return true
    },
    async del(key) {
      values.delete(key)
    },
  }
}

export type PublishPredictionResult = {
  posted: boolean
  reason?: 'duplicate' | 'cooldown' | 'discord'
}

/**
 * One post per transaction. A changed prediction on the same prize is quiet
 * for half an hour so flipping a pick does not flood the channel. The claim
 * is released when Discord rejects the post, so the client retry can land.
 */
export async function publishPredictionAnnouncement(args: {
  store: PredictionNoticeStore
  post: (content: string) => Promise<{ ok: boolean }>
  txHash: string
  kind: PredictionKind
  updated: boolean
  chainSlug: string
  scopeId: number
  wallet: string
  content: string
}): Promise<PublishPredictionResult> {
  const txKey = predictionTxKey(args.txHash)
  const coolKey = predictionCooldownKey(args.chainSlug, args.scopeId, args.wallet)
  if (args.kind === 'predict' && args.updated && (await args.store.get(coolKey))) {
    return { posted: false, reason: 'cooldown' }
  }
  const claimed = await args.store.setNx(txKey, '1', PREDICTION_TX_TTL_SECONDS)
  if (!claimed) return { posted: false, reason: 'duplicate' }
  const result = await args.post(args.content)
  if (!result.ok) {
    await args.store.del(txKey)
    return { posted: false, reason: 'discord' }
  }
  if (args.kind === 'predict') {
    await args.store.set(coolKey, '1', PREDICTION_COOLDOWN_SECONDS)
  }
  return { posted: true }
}
