/**
 * Discord notification for a DePrize prediction or the ETH bet behind it.
 *
 * The client only supplies the transaction hash and which action it was.
 * The stake, the pick, and the prize all come from that transaction, and the
 * sender has to be a wallet on the signed-in (or guest) account. A changed
 * prediction on the same prize stays quiet for half an hour.
 */
import type { Redis } from '@upstash/redis'
import {
  CITIZEN_TABLE_NAMES,
  DEFAULT_CHAIN_V5,
  DEPLOYED_ORIGIN,
  DEPRIZE_MINT_ADDRESSES,
  FORECASTS_TABLE_ADDRESSES,
} from 'const/config'
import { guestAuthMiddleware } from 'middleware/authMiddleware'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { waitForReceipt } from 'thirdweb'
import { ethers5Adapter } from 'thirdweb/adapters/ethers5'
import { getOddsWireRedis } from '@/lib/discord/oddsWireStore'
import { postDiscordChannelMessage } from '@/lib/discord/postChannelMessage'
import {
  buildPredictionDiscordContent,
  isPredictionTxHash,
  memoryNoticeStore,
  parseBetLog,
  parseForecastCalldata,
  predictionChannelId,
  publishPredictionAnnouncement,
  resolvePredictionSubject,
  shortAddress,
  type ChainLog,
  type PredictionKind,
  type PredictionNoticeStore,
} from '@/lib/discord/predictionNotification'
import { getPrivyUserData } from '@/lib/privy'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { getBlocksInTimeframe } from '@/lib/utils/blocks'

const chain = DEFAULT_CHAIN_V5
const chainSlug = getChainSlug(chain)
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/
const processStore = memoryNoticeStore()

function isKind(value: unknown): value is PredictionKind {
  return value === 'predict' || value === 'bet'
}

function bearerToken(req: NextApiRequest): string {
  const header = req.headers.authorization
  return header?.startsWith('Bearer ') ? header.slice(7) : ''
}

function receiptSucceeded(status: unknown): boolean {
  if (status == null) return true
  if (status === 0 || status === '0x0' || status === 'reverted') return false
  if (typeof status === 'bigint' && status === 0n) return false
  return true
}

function blockNumberOf(value: unknown): number {
  if (typeof value === 'bigint') return Number(value)
  if (typeof value === 'number') return value
  return parseInt(String(value))
}

function noticeStore(): PredictionNoticeStore {
  const redis = getOddsWireRedis()
  if (!redis) return processStore
  return {
    async get(key) {
      const value = await redis.get(key)
      return value == null ? null : String(value)
    },
    async set(key, value, ttlSeconds) {
      await redis.set(key, value, { ex: ttlSeconds })
    },
    async setNx(key, value, ttlSeconds) {
      const claimed = await (redis as Redis).set(key, value, { nx: true, ex: ttlSeconds })
      return claimed === 'OK'
    },
    async del(key) {
      await redis.del(key)
    },
  }
}

async function citizenActor(wallet: string): Promise<{ name: string; url?: string }> {
  const table = CITIZEN_TABLE_NAMES[chainSlug]
  if (!table || !ADDRESS_RE.test(wallet)) return { name: shortAddress(wallet) }
  try {
    const rows = await queryTable(
      chain,
      `SELECT name, id FROM ${table} WHERE LOWER(owner) = '${wallet}' LIMIT 1`
    )
    const row = rows?.[0]
    const name = typeof row?.name === 'string' ? row.name.trim() : ''
    if (!name || row?.id == null) return { name: shortAddress(wallet) }
    const pretty = generatePrettyLinkWithId(name, row.id)
    const origin = String(DEPLOYED_ORIGIN || 'https://moondao.com').replace(/\/$/, '')
    return pretty ? { name, url: `${origin}/citizen/${pretty}` } : { name }
  } catch (err) {
    console.error('[prediction-notification] citizen lookup failed', err)
    return { name: shortAddress(wallet) }
  }
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' })
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  const txHash = body?.txHash
  const kind = body?.kind
  if (!isPredictionTxHash(txHash) || !isKind(kind)) {
    return res.status(400).json({ message: 'Missing transaction' })
  }

  const token = bearerToken(req)
  const user = token ? await getPrivyUserData(token, { allowGuest: true }) : null
  if (!user) return res.status(401).json({ message: 'Invalid access token' })
  const wallets = user.walletAddresses.map((address) => address.toLowerCase())
  if (wallets.length === 0) {
    return res.status(400).json({ message: 'No wallet addresses found' })
  }

  try {
    const receipt = await waitForReceipt({
      client: serverClient,
      chain,
      transactionHash: txHash as `0x${string}`,
    })
    if (!receipt || !receiptSucceeded(receipt.status)) {
      return res.status(400).json({ message: 'Transaction not found' })
    }

    const from = receipt.from?.toLowerCase()
    if (!from || !wallets.includes(from)) {
      return res
        .status(403)
        .json({ message: 'Transaction sender does not match authenticated user' })
    }

    const expected =
      kind === 'bet' ? DEPRIZE_MINT_ADDRESSES[chainSlug] : FORECASTS_TABLE_ADDRESSES[chainSlug]
    if (!expected || receipt.to?.toLowerCase() !== expected.toLowerCase()) {
      return res.status(400).json({ message: 'Transaction is not a DePrize prediction' })
    }

    const provider = ethers5Adapter.provider.toEthers({ client: serverClient, chain })
    const age = (await provider.getBlockNumber()) - blockNumberOf(receipt.blockNumber)
    if (age > getBlocksInTimeframe(chain, 10)) {
      return res.status(400).json({ message: 'Transaction is too old' })
    }

    const origin = String(DEPLOYED_ORIGIN || 'https://moondao.com').replace(/\/$/, '')
    let subjectId = 0
    let outcomeIndex = 0
    let updated = false
    let stakeWei: bigint | undefined
    let payoutWei: bigint | undefined

    if (kind === 'bet') {
      const bet = parseBetLog((receipt.logs ?? []) as ChainLog[], expected)
      if (!bet || bet.bettor !== from) {
        return res.status(400).json({ message: 'Transaction is not a bet' })
      }
      subjectId = bet.deprizeId
      outcomeIndex = bet.outcomeIndex
      stakeWei = bet.costWei + bet.sliceWei
      payoutWei = bet.payoutWei
    } else {
      const tx = await provider.getTransaction(txHash)
      const forecast = parseForecastCalldata(tx?.data)
      if (!forecast) return res.status(400).json({ message: 'Transaction is not a prediction' })
      subjectId = forecast.voteId
      outcomeIndex = forecast.outcomeIndex
      updated = forecast.updated
    }

    const subject = resolvePredictionSubject({
      chainSlug,
      id: subjectId,
      outcomeIndex,
      origin,
      kind,
    })
    const actor = await citizenActor(from)
    const content = buildPredictionDiscordContent({
      kind,
      updated,
      actorName: actor.name,
      actorUrl: actor.url,
      teamName: subject.teamName,
      prizeTitle: subject.prizeTitle,
      prizeUrl: subject.prizeUrl,
      stakeWei,
      payoutWei,
    })

    const published = await publishPredictionAnnouncement({
      store: noticeStore(),
      post: async (message) => {
        const sent = await postDiscordChannelMessage({
          channelId: predictionChannelId(),
          content: message,
        })
        return { ok: sent.ok }
      },
      txHash,
      kind,
      updated,
      chainSlug,
      scopeId: subject.scopeId,
      wallet: from,
      content,
    })

    if (published.reason === 'discord') {
      return res.status(502).json({ posted: false, reason: published.reason })
    }
    return res.status(200).json({ posted: published.posted, reason: published.reason })
  } catch (err) {
    console.error('[prediction-notification] failed', err)
    return res.status(400).json({ message: 'Could not announce this prediction' })
  }
}

export default withMiddleware(handler, guestAuthMiddleware)
