import { parseArgs } from 'node:util'
import { Address, createPublicClient, getAddress, http, parseAbiItem } from 'viem'
import { arbitrum } from 'viem/chains'
import {
  renewalWindow,
  SubscriptionUpdate,
  summarizeRenewals,
} from '../lib/subscription/renewalReport'
import { CITIZEN_ADDRESSES, TEAM_ADDRESSES } from '../const/config'

const event = parseAbiItem('event SubscriptionUpdate(uint256 indexed tokenId, uint64 expiration)')
const range = 10_000_000n // Arbitrum public RPC limit for a single address and topic
const client = createPublicClient({
  chain: arbitrum,
  transport: http('https://arb1.arbitrum.io/rpc', { batch: { batchSize: 10 }, timeout: 30_000 }),
})

async function readUpdates(address: Address, snapshot: bigint) {
  const updates: SubscriptionUpdate[] = []
  for (let fromBlock = 0n; fromBlock <= snapshot; fromBlock += range) {
    const end = fromBlock + range - 1n
    const toBlock = end > snapshot ? snapshot : end
    const logs = await client.getLogs({ address, event, fromBlock, toBlock })
    logs.sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex)
    // Arbitrum logs can carry a zero blockTimestamp. Use the actual block,
    // never the new expiry minus an assumed subscription duration.
    for (let i = 0; i < logs.length; i += 10) {
      const batch = await Promise.all(
        logs.slice(i, i + 10).map(async (log) => {
          const { tokenId, expiration } = log.args
          if (log.removed || tokenId === undefined || expiration === undefined) {
            throw new Error('Invalid subscription log')
          }
          const { timestamp } = await client.getBlock({ blockHash: log.blockHash })
          return { tokenId, expiration, timestamp }
        })
      )
      updates.push(...batch)
    }
  }
  if (!updates.length) throw new Error('Missing subscription history')
  return updates
}

async function main() {
  const { values } = parseArgs({
    options: { block: { type: 'string' }, since: { type: 'string' } },
  })
  if (values.block !== undefined && !/^\d+$/.test(values.block)) {
    throw new Error('Invalid block')
  }
  const snapshot = values.block
    ? await client.getBlock({ blockNumber: BigInt(values.block) })
    : await client.getBlock({ blockTag: 'finalized' })
  const window = renewalWindow(snapshot.timestamp, values.since)
  const citizens = await readUpdates(getAddress(CITIZEN_ADDRESSES.arbitrum), snapshot.number)
  const teams = await readUpdates(getAddress(TEAM_ADDRESSES.arbitrum), snapshot.number)
  const iso = (seconds: bigint) => new Date(Number(seconds) * 1000).toISOString()
  const report = {
    chain: arbitrum.name,
    block: snapshot.number.toString(),
    asOf: iso(window.asOf),
    matureExpiryWindow: { fromInclusive: iso(window.from), untilExclusive: iso(window.until) },
    citizens: summarizeRenewals(citizens, window),
    teams: summarizeRenewals(teams, window),
  }
  console.log(JSON.stringify(report, null, 2))
}

main().catch(() => {
  // RPC errors can include the full request and event payload. Never dump them.
  console.error(
    'Renewal report failed. Check --block <number>, --since YYYY-MM-DD (mature UTC days), ' +
      'and public Arbitrum RPC availability. No partial report was emitted.'
  )
  process.exitCode = 1
})
