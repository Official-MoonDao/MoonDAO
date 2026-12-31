// Which FeeHooks can pay out right now?
//
// Prints a line of chain ids, e.g. "1 42161", for the weekly-fee-distribution
// workflow. Read-only and quick, so the workflow can ask several times a day.
//
//   THIRDWEB_CLIENT_ID=... node fee-hook/functions/dueChains.mjs
//
// Exits 1 when a chain cannot be read, after printing the chains that could, so
// one bad RPC neither hides behind a green run nor blocks the other chains.
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const WEEK = 7 * 24 * 60 * 60

// Selectors: weekStart(), getCheckedInCount()
const WEEK_START = '0x3b698348'
const CHECKED_IN_COUNT = '0xa76308ad'

// distributeFees()
const DISTRIBUTE = '0xbb57ad20'

const CHAINS = { 1: 'ethereum', 42161: 'arbitrum', 8453: 'base' }

/** Why a hook is not paid now, or null when distributeFees() should be called. */
export function skipReason({ weekStart, checkedIn, balance, now }) {
  if (now < weekStart + WEEK) return 'week not finished'
  if (checkedIn === 0) return 'no check-ins'
  // distributeFees() would succeed here, pay everyone zero and clear the list.
  // Keep the check-ins until there is something to pay.
  if (balance === 0n) return 'nothing to pay'
  return null
}

/**
 * True when nobody who checked in still holds vMOONEY, because their locks have
 * all run out. The contract refuses to pay then, and that is not a fault. Any
 * other refusal is left for the payout itself to hit and report.
 */
export async function nobodyHoldsVMooney(url, hook) {
  try {
    await rpc(url, 'eth_call', [{ to: hook, data: DISTRIBUTE }, 'latest'], 1)
    return false
  } catch (err) {
    return /No balance/.test(err.message)
  }
}

async function rpc(url, method, params, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(20_000),
      })
      if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`)
      const { result, error } = await res.json()
      if (error) throw new Error(`${method}: ${error.message ?? 'RPC error'}`)
      // '0x' means there is no contract at that address. Reading it as zero
      // would look like "not due" forever.
      if (!result || result === '0x') throw new Error(`${method}: empty result`)
      return result
    } catch (err) {
      if (attempt >= attempts) throw err
      await new Promise((r) => setTimeout(r, 2000 * attempt))
    }
  }
}

export async function readHook(url, hook, attempts) {
  const [weekStart, checkedIn, balance, block] = await Promise.all([
    rpc(url, 'eth_call', [{ to: hook, data: WEEK_START }, 'latest'], attempts),
    rpc(url, 'eth_call', [{ to: hook, data: CHECKED_IN_COUNT }, 'latest'], attempts),
    rpc(url, 'eth_getBalance', [hook, 'latest'], attempts),
    // The contract compares against the chain's clock, so do the same.
    rpc(url, 'eth_getBlockByNumber', ['latest', false], attempts),
  ])
  return {
    weekStart: Number(weekStart),
    checkedIn: Number(checkedIn),
    balance: BigInt(balance),
    now: Number(block.timestamp),
  }
}

function hookAddress(name) {
  const file = new URL(`../../contracts/deployments/${name}.json`, import.meta.url)
  return JSON.parse(readFileSync(file, 'utf8')).FeeHook
}

async function main() {
  const clientId = process.env.THIRDWEB_CLIENT_ID
  const due = []
  let failed = false
  for (const [id, name] of Object.entries(CHAINS)) {
    // RPC_URL_<chainId> overrides the default endpoint, for running this locally.
    const url = process.env[`RPC_URL_${id}`] ?? `https://${id}.rpc.thirdweb.com/${clientId}`
    try {
      const hook = hookAddress(name)
      let reason = skipReason(await readHook(url, hook))
      if (!reason && (await nobodyHoldsVMooney(url, hook))) reason = 'nobody checked in holds vMOONEY'
      console.error(`${name}: ${reason ?? 'due'}`)
      if (!reason) due.push(id)
    } catch (err) {
      failed = true
      console.error(`${name}: could not read the FeeHook (${err.message})`)
    }
  }
  console.log(due.join(' '))
  if (failed) process.exitCode = 1
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
