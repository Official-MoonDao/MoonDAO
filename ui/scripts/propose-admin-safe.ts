/**
 * Queue a Safe Transaction Builder batch on the Admin Safe (Arbitrum, 2 of 4).
 *
 * The GCP HSM proposes. It cannot sign or execute; two owners still approve in
 * the Safe app. The batch must name the Admin Safe and chain 42161.
 *
 *   cd ui
 *   yarn tsx --tsconfig tsconfig.json scripts/propose-admin-safe.ts <batch.json> [--dry-run]
 *
 * The HSM must be a proposer on the Admin Safe first. One owner adds it once,
 * which costs no gas:
 *   SAFE_OWNER_PK=0x<admin-safe-owner> yarn tsx --tsconfig tsconfig.json scripts/propose-admin-safe.ts --add-proposer
 *
 * Never prints keys.
 */
import fs from 'fs'
import path from 'path'
import { ethers } from 'ethers'
import Safe from '@safe-global/protocol-kit'
import SafeApiKit from '@safe-global/api-kit'
import { createWalletClient, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { arbitrum } from 'viem/chains'

const CHAIN_ID = 42161n
const RPC = process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc'
const SAFE_ADDRESS = '0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB'
const EXPECTED_HSM = '0xb206325e6562517532686dfeeead4c104d9f5d32'

type BatchTx = { to: string; value: string; data: string }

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

function normalizePk(raw: string) {
  let pk = raw.trim().replace(/^["']|["']$/g, '')
  if (!pk.startsWith('0x')) pk = `0x${pk}`
  return pk as `0x${string}`
}

function readBatch(file: string): { name: string; transactions: BatchTx[] } {
  const json = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))
  if (String(json.chainId) !== CHAIN_ID.toString()) {
    throw new Error(`batch chainId ${json.chainId} is not ${CHAIN_ID}`)
  }
  const from = json.meta?.createdFromSafeAddress
  if (!from || from.toLowerCase() !== SAFE_ADDRESS.toLowerCase()) {
    throw new Error(`batch is for ${from}, not the Admin Safe ${SAFE_ADDRESS}`)
  }
  const transactions: BatchTx[] = (json.transactions ?? []).map((tx: any) => {
    if (!ethers.utils.isAddress(tx.to) || !ethers.utils.isHexString(tx.data)) {
      throw new Error(`malformed transaction ${JSON.stringify(tx)}`)
    }
    return { to: ethers.utils.getAddress(tx.to), value: String(tx.value ?? '0'), data: tx.data }
  })
  if (!transactions.length) throw new Error('batch has no transactions')
  return { name: json.meta?.name || path.basename(file), transactions }
}

function safeEthSign(personalSig: string, safeTxHash: string, signer: string) {
  const recovered = ethers.utils.recoverAddress(safeTxHash, personalSig)
  if (recovered.toLowerCase() === signer.toLowerCase()) return personalSig
  const v = parseInt(personalSig.slice(-2), 16) + 4
  if (v > 255) throw new Error('signature v is out of range')
  return personalSig.slice(0, -2) + v.toString(16).padStart(2, '0')
}

async function hsmIsProposer(apiKit: SafeApiKit) {
  const page = await apiKit.getSafeDelegates({ safeAddress: SAFE_ADDRESS })
  const results = (page as { results?: Array<{ delegate?: string }> }).results ?? []
  return results.some((row) => row.delegate?.toLowerCase() === EXPECTED_HSM)
}

async function addProposer(apiKit: SafeApiKit) {
  const raw = process.env.SAFE_OWNER_PK
  if (!raw) throw new Error('Set SAFE_OWNER_PK to an Admin Safe owner key to add the proposer.')
  const account = privateKeyToAccount(normalizePk(raw))
  const provider = new ethers.providers.JsonRpcProvider(RPC)
  const safe = new ethers.Contract(
    SAFE_ADDRESS,
    ['function getOwners() view returns (address[])'],
    provider
  )
  const owners: string[] = await safe.getOwners()
  if (!owners.some((owner) => owner.toLowerCase() === account.address.toLowerCase())) {
    throw new Error(`${account.address} is not an owner of the Admin Safe`)
  }
  if (await hsmIsProposer(apiKit)) {
    console.log('HSM is already a proposer')
    return
  }
  await apiKit.addSafeDelegate({
    safeAddress: SAFE_ADDRESS,
    delegateAddress: ethers.utils.getAddress(EXPECTED_HSM),
    delegatorAddress: account.address,
    label: 'GCP HSM',
    signer: createWalletClient({ account, chain: arbitrum, transport: http(RPC) }),
  })
  console.log('added proposer', EXPECTED_HSM, 'delegated by', account.address)
}

async function proposeFromHsm(apiKit: SafeApiKit, name: string, transactions: BatchTx[]) {
  const { getHSMSigner, isHSMAvailable } = await import('../lib/google/hsm-signer')
  if (!isHSMAvailable()) throw new Error('This machine has no HSM credentials to propose with.')
  const hsm = getHSMSigner()
  const hsmAddress = ethers.utils.getAddress(await hsm.getAddress())
  if (hsmAddress.toLowerCase() !== EXPECTED_HSM) {
    throw new Error(`HSM address ${hsmAddress} is not ${EXPECTED_HSM}`)
  }
  if (!(await hsmIsProposer(apiKit))) {
    throw new Error(
      'HSM is not a proposer on the Admin Safe. An owner runs this once with --add-proposer and SAFE_OWNER_PK.'
    )
  }
  const protocolKit = await Safe.init({ provider: RPC, signer: hsmAddress, safeAddress: SAFE_ADDRESS })
  const nonce = Number(await apiKit.getNextNonce(SAFE_ADDRESS))
  const safeTransaction = await protocolKit.createTransaction({ transactions, options: { nonce } })
  const safeTxHash = await protocolKit.getTransactionHash(safeTransaction)
  const personal = await hsm.signMessage(ethers.utils.arrayify(safeTxHash))
  await apiKit.proposeTransaction({
    safeAddress: SAFE_ADDRESS,
    safeTransactionData: safeTransaction.data,
    safeTxHash,
    senderAddress: hsmAddress,
    senderSignature: safeEthSign(personal, safeTxHash, hsmAddress),
    origin: name,
  })
  console.log('proposed', safeTxHash, 'nonce', nonce)
  console.log(
    `https://app.safe.global/transactions/tx?safe=arb1:${SAFE_ADDRESS}&id=multisig_${SAFE_ADDRESS}_${safeTxHash}`
  )
}

async function main() {
  loadEnvLocal()
  const args = process.argv.slice(2)
  const apiKit = new SafeApiKit({ chainId: CHAIN_ID })

  if (args.includes('--add-proposer')) {
    await addProposer(apiKit)
    return
  }

  const file = args.find((arg) => !arg.startsWith('--'))
  if (!file) throw new Error('Pass a Safe Transaction Builder batch JSON path.')
  const { name, transactions } = readBatch(file)
  console.log('Admin Safe', SAFE_ADDRESS)
  console.log('batch', name)
  transactions.forEach((tx, i) => console.log(`${i + 1}`, tx.to, tx.value, tx.data))

  if (args.includes('--dry-run')) {
    const provider = new ethers.providers.JsonRpcProvider(RPC)
    for (const tx of transactions) {
      await provider.call({ from: SAFE_ADDRESS, to: tx.to, data: tx.data, value: tx.value })
    }
    console.log('dry run: every call succeeds from the Admin Safe')
    return
  }

  await proposeFromHsm(apiKit, name, transactions)
}

main().catch((err) => {
  console.error(err?.reason || err?.message || err)
  process.exit(1)
})
