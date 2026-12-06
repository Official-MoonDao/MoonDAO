/**
 * Propose closeCycle(next) to the Admin Safe on Arbitrum.
 *
 * From ui/:
 *   yarn tsx --tsconfig tsconfig.json scripts/propose-contributions-close-cycle.ts
 *   yarn tsx --tsconfig tsconfig.json scripts/propose-contributions-close-cycle.ts --next 20271
 *
 * With CONTRIBUTIONS_CLOSE_DELEGATE_PK unset, print calldata and Transaction
 * Builder JSON and do not propose. The key must be a registered delegate and
 * not an owner. This script does not send the Safe transaction.
 */
import SafeApiKit from '@safe-global/api-kit'
import Safe from '@safe-global/protocol-kit'
import { ethers } from 'ethers'
import fs from 'fs'
import { createRequire } from 'module'
import path from 'path'

const require = createRequire(import.meta.url)
const cycle = require('./contributions-close-cycle.cjs')

const CHAIN_ID = 42161n
const RPC = process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc'

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!(key in process.env)) process.env[key] = value
  }
}

function parseArgs(argv: string[]) {
  let override: number | undefined
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== '--next') throw new Error('only --next is accepted')
    if (override !== undefined) throw new Error('--next was passed twice')
    const raw = argv[i + 1]
    if (raw === undefined || !/^[0-9]+$/.test(raw)) throw new Error('--next must be an integer')
    override = Number(raw)
    i++
  }
  return override
}

function readKey() {
  const raw = process.env.CONTRIBUTIONS_CLOSE_DELEGATE_PK
  if (!raw || !raw.trim()) return ''
  let pk = raw.trim().replace(/^["']|["']$/g, '')
  if (!pk.startsWith('0x')) pk = `0x${pk}`
  return pk
}

function queueUrl() {
  return `https://app.safe.global/transactions/queue?safe=arb1:${cycle.ADMIN_SAFE}`
}

function proposedUrl(safeTxHash: string) {
  return `https://app.safe.global/transactions/tx?safe=arb1:${cycle.ADMIN_SAFE}&id=multisig_${cycle.ADMIN_SAFE}_${safeTxHash}`
}

function printReport(mode: string, current: number, next: number, safeUrl: string, data: string) {
  const built = cycle.transactionBuilder({
    safe: cycle.ADMIN_SAFE,
    to: cycle.CONTRIBUTIONS,
    next,
    data,
  })
  console.log(`MODE ${mode}`)
  console.log(`CURRENT ${current}`)
  console.log(`NEXT ${next}`)
  console.log(`QUARTER_END ${cycle.quarterEnd(current)}`)
  console.log(`SAFE_URL ${safeUrl}`)
  console.log(`CALLDATA ${data}`)
  console.log(JSON.stringify(built, null, 2))
}

async function pageResults<T>(
  read: (offset: number) => Promise<{ results?: T[]; next?: string | null }>
) {
  const rows: T[] = []
  let offset = 0
  const limit = 100
  for (;;) {
    const page = await read(offset)
    const results = page.results ?? []
    rows.push(...results)
    if (results.length < limit || !page.next) break
    offset += results.length
  }
  return rows
}

async function main() {
  loadEnvLocal()
  const override = parseArgs(process.argv.slice(2))
  const provider = new ethers.providers.JsonRpcProvider(RPC)
  const table = new ethers.Contract(
    cycle.CONTRIBUTIONS,
    ['function owner() view returns (address)', 'function currentCycleId() view returns (uint256)'],
    provider
  )
  const owner: string = await table.owner()
  cycle.assertOwner(owner, cycle.ADMIN_SAFE)
  const current = Number((await table.currentCycleId()).toString())
  const next = cycle.resolveNext(current, override)
  cycle.assertNextGreater(current, next)
  const data = cycle.encodeCloseCycle(next)

  const apiKit = new SafeApiKit({ chainId: CHAIN_ID })
  const pending = await pageResults((offset) =>
    apiKit.getPendingTransactions(cycle.ADMIN_SAFE, { limit: 100, offset })
  )
  if (cycle.identicalPending(pending, cycle.CONTRIBUTIONS, data)) {
    throw new Error('an identical pending proposal already exists')
  }

  const pk = readKey()
  if (!pk) {
    printReport('dry-run', current, next, queueUrl(), data)
    return
  }

  let wallet: ethers.Wallet
  try {
    wallet = new ethers.Wallet(pk)
  } catch {
    throw new Error('delegate key is not a valid private key')
  }
  const safe = new ethers.Contract(
    cycle.ADMIN_SAFE,
    ['function getOwners() view returns (address[])'],
    provider
  )
  const owners: string[] = await safe.getOwners()
  const delegates = await pageResults((offset) =>
    apiKit.getSafeDelegates({ safeAddress: cycle.ADMIN_SAFE, limit: 100, offset })
  )
  cycle.assertProposer(
    wallet.address,
    owners,
    delegates.map((row: { delegate?: string }) => row.delegate).filter(Boolean)
  )

  const protocolKit = await Safe.init({
    provider: RPC,
    signer: pk,
    safeAddress: cycle.ADMIN_SAFE,
  })
  const safeTransaction = await protocolKit.createTransaction({
    transactions: [{ to: cycle.CONTRIBUTIONS, value: '0', data }],
  })
  const safeTxHash = await protocolKit.getTransactionHash(safeTransaction)
  const signature = await protocolKit.signHash(safeTxHash)
  await apiKit.proposeTransaction({
    safeAddress: cycle.ADMIN_SAFE,
    safeTransactionData: safeTransaction.data,
    safeTxHash,
    senderAddress: wallet.address,
    senderSignature: signature.data,
    origin: 'contributions-quarter-close',
  })
  printReport('proposed', current, next, proposedUrl(safeTxHash), data)
}

function isDirectRun() {
  const entry = process.argv[1] || ''
  return entry.includes('propose-contributions-close-cycle')
}

if (isDirectRun()) {
  main().catch((err) => {
    const secret = process.env.CONTRIBUTIONS_CLOSE_DELEGATE_PK
    let message = err?.message || String(err)
    if (secret && message.includes(secret)) message = 'propose failed'
    console.error(message)
    process.exit(1)
  })
}
