import fs from 'fs'
import path from 'path'
import { prepareClose, proposePrepared } from '../lib/contributions/closeCycle'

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

function parseArgs(argv: string[]): { override?: number; live: boolean } {
  let override: number | undefined
  let live = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--live') {
      live = true
      continue
    }
    if (arg === '--next') {
      const raw = argv[++i]
      if (raw === undefined || !/^-?\d+$/.test(raw)) {
        throw new Error('--next needs an integer')
      }
      override = Number(raw)
      continue
    }
    throw new Error(`unknown argument ${arg}`)
  }
  return { override, live }
}

async function main() {
  loadEnvLocal()
  const { override, live } = parseArgs(process.argv.slice(2))
  const plan = await prepareClose(override === undefined ? {} : { override })
  console.log('MODE dry-run')
  console.log(`CURRENT ${plan.current}`)
  console.log(`NEXT ${plan.next}`)
  console.log(`QUARTER_END ${plan.quarterEnd}`)
  console.log(`SAFE_URL ${plan.safeUrl}`)
  console.log(`CALLDATA ${plan.calldata}`)
  console.log(JSON.stringify(plan.transactionBuilder, null, 2))
  console.log(`ALREADY_PENDING ${plan.pending}`)
  if (!live || plan.pending) return
  const proposed = await proposePrepared(plan)
  console.log('MODE proposed')
  console.log(`SAFE_URL ${proposed.safeUrl}`)
}

const entry = process.argv[1] ?? ''
if (entry.includes('propose-contributions-close-cycle')) {
  main().catch((err) => {
    const message = err instanceof Error ? err.message : String(err)
    console.error(message)
    process.exit(1)
  })
}
