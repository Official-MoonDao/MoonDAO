/**
 * Proposes every ready transaction in scripts/safe-proposal-queue.json.
 *
 *   yarn safe:queue                      check and simulate everything, send nothing
 *   yarn safe:queue --propose            propose the ready ones
 *   yarn safe:queue --only <id>          one entry (repeatable)
 *   yarn safe:queue --export <folder>    write Transaction Builder files instead
 *
 * --propose signs with AGENT_WALLET_KEY, which must already be a proposer on each
 * Safe. A proposer can't confirm or execute: the Safe's owners still do both.
 * Running it again is safe: it skips whatever is queued or already done.
 */
import { ethers } from 'ethers'
import fs from 'fs'
import path from 'path'
import {
  QueueClient,
  QueueEntry,
  buildSafeTx,
  isQueued,
  nextNonce,
  transactionBuilderFile,
  validateQueue,
} from '../lib/safe/proposalQueue'

const QUEUE_FILE = path.resolve(__dirname, 'safe-proposal-queue.json')

export type Options = { propose: boolean; only: string[]; exportTo?: string }

export function parseArgs(argv: string[]): Options {
  const options: Options = { propose: false, only: [] }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--propose') options.propose = true
    else if (arg === '--only' || arg === '--export') {
      const value = argv[++i]
      if (!value || value.startsWith('--')) throw new Error(`${arg} needs a value`)
      if (arg === '--only') options.only.push(value)
      else options.exportTo = value
    } else throw new Error(`unknown argument ${arg}`)
  }
  if (options.propose && options.exportTo) throw new Error('use --propose or --export, not both')
  return options
}

export function pick(entries: QueueEntry[], only: string[]): QueueEntry[] {
  for (const id of only) {
    if (!entries.some((entry) => entry.id === id)) throw new Error(`no entry called ${id}`)
  }
  return only.length ? entries.filter((entry) => only.includes(entry.id)) : entries
}

export type Outcome =
  | 'held'
  | 'done'
  | 'queued'
  | 'ready'
  | 'not-a-proposer'
  | 'proposed'
  | 'failed'

export async function runEntry(
  entry: QueueEntry,
  client: QueueClient,
  proposer: { address: string; wallet?: ethers.Wallet } | null,
  log: (line: string) => void = console.log,
  /** First free nonce per Safe after this run's own proposals, in case the service lags. */
  free: Map<string, number> = new Map()
): Promise<Outcome> {
  log(`\n${entry.title}\n  id ${entry.id}\n  Safe ${entry.safe} on ${entry.chain}`)
  if (entry.status === 'hold') {
    log(`  HELD: ${entry.reason}`)
    return 'held'
  }
  try {
    await client.assertChain()
    const stale = await client.staleReason(entry)
    if (stale) {
      log(`  SKIPPED: ${stale}`)
      return 'done'
    }
    const onChain = await client.safeNonce(entry.safe)
    const pending = await client.pending(entry.safe, onChain)
    const safeKey = `${entry.chain}:${entry.safe}`
    const nonce = Math.max(nextNonce(onChain, pending), free.get(safeKey) ?? 0)
    const tx = buildSafeTx(entry.calls, nonce)
    if (isQueued(pending, tx)) {
      log(`  SKIPPED: already in the queue\n  ${client.queueUrl(entry.safe)}`)
      return 'queued'
    }
    await client.simulate(entry)
    log(
      `  simulation passes, nonce ${tx.nonce}, Safe hash ${await client.onChainHash(
        entry.safe,
        tx
      )}`
    )
    if (!proposer) return 'ready'
    if (!(await client.canPropose(entry.safe, proposer.address))) {
      log(`  ${proposer.address} is NOT a proposer on this Safe yet`)
      return 'not-a-proposer'
    }
    if (!proposer.wallet) return 'ready'
    await client.propose(entry.safe, tx, proposer.wallet, `safe-queue:${entry.id}`)
    free.set(safeKey, nonce + 1)
    log(`  PROPOSED\n  ${client.queueUrl(entry.safe)}`)
    return 'proposed'
  } catch (err) {
    log(`  FAILED: ${err instanceof Error ? err.message : String(err)}`)
    return 'failed'
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const all = validateQueue(JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8')))
  const entries = pick(all, options.only)

  if (options.exportTo) {
    fs.mkdirSync(options.exportTo, { recursive: true })
    for (const entry of entries.filter((row) => row.status === 'ready')) {
      const file = path.join(options.exportTo, `${entry.id}.json`)
      fs.writeFileSync(file, `${JSON.stringify(transactionBuilderFile(entry), null, 2)}\n`)
      console.log(`wrote ${file}`)
    }
    return
  }

  const key = process.env.AGENT_WALLET_KEY?.trim()
  if (options.propose && !key) throw new Error('AGENT_WALLET_KEY is not set')
  const wallet = key ? readWallet(key) : null
  console.log(options.propose ? 'MODE propose' : 'MODE dry run, nothing is sent')
  console.log(`PROPOSER ${wallet?.address ?? 'none (AGENT_WALLET_KEY is not set)'}`)

  const outcomes: Record<string, Outcome> = {}
  const free = new Map<string, number>()
  for (const entry of entries) {
    outcomes[entry.id] = await runEntry(
      entry,
      new QueueClient(entry.chain),
      wallet && { address: wallet.address, wallet: options.propose ? wallet : undefined },
      console.log,
      free
    )
  }
  console.log('\nSUMMARY')
  for (const [id, outcome] of Object.entries(outcomes)) console.log(`  ${outcome.padEnd(15)}${id}`)

  const results = Object.values(outcomes)
  if (results.includes('failed') || (options.propose && results.includes('not-a-proposer'))) {
    process.exitCode = 1
  }
}

/** Never lets ethers put the key into an error message. */
function readWallet(key: string): ethers.Wallet {
  try {
    return new ethers.Wallet(key.startsWith('0x') ? key : `0x${key}`)
  } catch {
    throw new Error('AGENT_WALLET_KEY is not a valid private key')
  }
}

if ((process.argv[1] ?? '').includes('propose-safe-queue')) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(1)
  })
}
