/**
 * Propose an atomic Arbitrum Executive Safe transaction to swap USDC -> ETH
 * via Uniswap v3 SwapRouter02 and fund the GCP HSM relayer wallet
 * (0xb206325E6562517532686dFeeEaD4C104D9F5d32) so citizen invite mints
 * (100%, 50%, 20% off) have sponsor ETH.
 *
 * Single MultiSend transaction (1 nonce):
 *   1. USDC.approve(SwapRouter02, maxUsdc)
 *   2. SwapRouter02.multicall(deadline, [
 *        exactOutputSingle(USDC -> WETH, 0.05% pool, amountOut = AMOUNT_ETH, recipient = ADDRESS_THIS),
 *        unwrapWETH9(AMOUNT_ETH, SAFE_ADDRESS)
 *      ])
 *   3. USDC.approve(SwapRouter02, 0)
 *   4. Native ETH transfer of AMOUNT_ETH to the HSM wallet
 *
 * Proposes with the GCP HSM delegate. Proposing does not move funds; 3/5 Safe
 * owners still have to confirm and execute. Never prints keys.
 *
 * Usage (from ui/):
 *   yarn tsx --tsconfig tsconfig.json scripts/propose-hsm-funding-safe.ts
 *   AMOUNT_ETH=0.25 yarn tsx --tsconfig tsconfig.json scripts/propose-hsm-funding-safe.ts --propose
 */
import fs from 'fs'
import path from 'path'
import { ethers } from 'ethers'
import Safe from '@safe-global/protocol-kit'
import SafeApiKit from '@safe-global/api-kit'

const CHAIN_ID = 42161n
const SAFE_ADDRESS = '0xdFc31084ad3887076913e5d0759a27C65A3C5291'
const EXPECTED_HSM = '0xb206325E6562517532686dFeeEaD4C104D9F5d32'
const USDC = '0xaf88d065e77c8cC2239327C5EDb3A432268e5831'
const WETH = '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1'
const ROUTER = '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45'
const QUOTER = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e'
const ADDRESS_THIS = '0x0000000000000000000000000000000000000002'
const POOL_FEE = 500
const ORIGIN = 'hsm-citizen-invites-funding'

const erc20 = new ethers.utils.Interface([
  'function approve(address spender, uint256 amount)',
  'function balanceOf(address) view returns (uint256)',
])
const router = new ethers.utils.Interface([
  'function multicall(uint256 deadline, bytes[] data)',
  'function exactOutputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountOut, uint256 amountInMaximum, uint160 sqrtPriceLimitX96) params) returns (uint256 amountIn)',
  'function unwrapWETH9(uint256 amountMinimum, address recipient)',
])
const quoter = new ethers.utils.Interface([
  'function quoteExactOutputSingle((address tokenIn, address tokenOut, uint256 amount, uint24 fee, uint160 sqrtPriceLimitX96) params) returns (uint256 amountIn, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)',
])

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

function safeEthSign(personalSig: string, safeTxHash: string, signer: string) {
  const recovered = ethers.utils.recoverAddress(safeTxHash, personalSig)
  if (recovered.toLowerCase() === signer.toLowerCase()) return personalSig
  const v = parseInt(personalSig.slice(-2), 16) + 4
  if (v > 255) throw new Error('signature v is out of range')
  return personalSig.slice(0, -2) + v.toString(16).padStart(2, '0')
}

async function main() {
  loadEnvLocal()
  const RPC = process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc'
  const AMOUNT_ETH = process.env.AMOUNT_ETH || '0.25'
  const SLIPPAGE_BPS = Number(process.env.SLIPPAGE_BPS || '500')
  const DEADLINE_DAYS = Number(process.env.DEADLINE_DAYS || '14')
  const doPropose = process.argv.includes('--propose')
  const amountWei = ethers.utils.parseEther(AMOUNT_ETH)
  if (amountWei.lte(0)) throw new Error(`Invalid AMOUNT_ETH: ${AMOUNT_ETH}`)
  if (!Number.isFinite(SLIPPAGE_BPS) || SLIPPAGE_BPS < 10 || SLIPPAGE_BPS > 2000) {
    throw new Error(`Invalid SLIPPAGE_BPS: ${SLIPPAGE_BPS}`)
  }

  const provider = new ethers.providers.JsonRpcProvider(RPC)
  const net = await provider.getNetwork()
  if (BigInt(net.chainId) !== CHAIN_ID) {
    throw new Error(`RPC chain is ${net.chainId}, expected ${CHAIN_ID}`)
  }

  const quoteCall = quoter.encodeFunctionData('quoteExactOutputSingle', [
    [USDC, WETH, amountWei, POOL_FEE, 0],
  ])
  const quoteRaw = await provider.call({ to: QUOTER, data: quoteCall })
  const quotedUsdc: ethers.BigNumber = quoter.decodeFunctionResult(
    'quoteExactOutputSingle',
    quoteRaw
  ).amountIn
  const maxUsdc = quotedUsdc.mul(10_000 + SLIPPAGE_BPS).div(10_000)

  const usdcContract = new ethers.Contract(USDC, erc20, provider)
  const [safeUsdc, hsmEth] = await Promise.all([
    usdcContract.balanceOf(SAFE_ADDRESS) as Promise<ethers.BigNumber>,
    provider.getBalance(EXPECTED_HSM),
  ])
  if (safeUsdc.lt(maxUsdc)) {
    throw new Error(
      `Safe holds ${ethers.utils.formatUnits(safeUsdc, 6)} USDC, needs ${ethers.utils.formatUnits(
        maxUsdc,
        6
      )} USDC`
    )
  }

  const deadline = Math.floor(Date.now() / 1000) + Math.floor(DEADLINE_DAYS * 86_400)
  const exactOutputData = router.encodeFunctionData('exactOutputSingle', [
    {
      tokenIn: USDC,
      tokenOut: WETH,
      fee: POOL_FEE,
      recipient: ADDRESS_THIS,
      amountOut: amountWei,
      amountInMaximum: maxUsdc,
      sqrtPriceLimitX96: 0,
    },
  ])
  const unwrapData = router.encodeFunctionData('unwrapWETH9', [amountWei, SAFE_ADDRESS])
  const multicallData = router.encodeFunctionData('multicall', [
    deadline,
    [exactOutputData, unwrapData],
  ])

  const transactions = [
    {
      to: USDC,
      value: '0',
      data: erc20.encodeFunctionData('approve', [ROUTER, maxUsdc]),
    },
    {
      to: ROUTER,
      value: '0',
      data: multicallData,
    },
    {
      to: USDC,
      value: '0',
      data: erc20.encodeFunctionData('approve', [ROUTER, 0]),
    },
    {
      to: EXPECTED_HSM,
      value: amountWei.toString(),
      data: '0x',
    },
  ]

  console.log('Safe:            ', SAFE_ADDRESS)
  console.log('Recipient (HSM): ', EXPECTED_HSM)
  console.log('Current HSM ETH: ', ethers.utils.formatEther(hsmEth), 'ETH')
  console.log('Funding amount:  ', AMOUNT_ETH, 'ETH')
  console.log('Safe USDC bal:   ', ethers.utils.formatUnits(safeUsdc, 6), 'USDC')
  console.log('Uniswap quote:   ', ethers.utils.formatUnits(quotedUsdc, 6), 'USDC')
  console.log(
    `Max USDC (+${(SLIPPAGE_BPS / 100).toFixed(2)}%):`,
    ethers.utils.formatUnits(maxUsdc, 6),
    'USDC'
  )
  console.log('Deadline:        ', new Date(deadline * 1000).toISOString())
  console.log('\nBatch calls:')
  console.log(`  1. USDC.approve(SwapRouter02, ${ethers.utils.formatUnits(maxUsdc, 6)} USDC)`)
  console.log(
    `  2. SwapRouter02.multicall(exactOutputSingle(${AMOUNT_ETH} WETH), unwrapWETH9(${AMOUNT_ETH} ETH -> Safe))`
  )
  console.log('  3. USDC.approve(SwapRouter02, 0)')
  console.log(`  4. Transfer ${AMOUNT_ETH} ETH -> ${EXPECTED_HSM}`)

  const { getHSMSigner, isHSMAvailable } = await import('../lib/google/hsm-signer')
  if (!isHSMAvailable()) throw new Error('GCP_SIGNER_SERVICE_ACCOUNT is not loaded')
  const hsm = getHSMSigner()
  const hsmAddress = ethers.utils.getAddress(await hsm.getAddress())
  if (hsmAddress.toLowerCase() !== EXPECTED_HSM.toLowerCase()) {
    throw new Error(`HSM address ${hsmAddress} is not ${EXPECTED_HSM}`)
  }

  const apiKit = new SafeApiKit({ chainId: CHAIN_ID })
  const delegates = await apiKit.getSafeDelegates({ safeAddress: SAFE_ADDRESS })
  const isDelegate = ((delegates as { results?: Array<{ delegate?: string }> }).results ?? []).some(
    (d) => d.delegate?.toLowerCase() === hsmAddress.toLowerCase()
  )
  if (!isDelegate) throw new Error('HSM is not a registered delegate on the Executive Safe')

  const safeContract = new ethers.Contract(
    SAFE_ADDRESS,
    ['function nonce() view returns (uint256)'],
    provider
  )
  const onChainNonce = (await safeContract.nonce()).toNumber()
  const nextNonce = Number(await apiKit.getNextNonce(SAFE_ADDRESS))
  console.log(`\nSafe nonce: on-chain=${onChainNonce}, next=${nextNonce}`)

  const protocolKit = await Safe.init({
    provider: RPC,
    signer: hsmAddress,
    safeAddress: SAFE_ADDRESS,
  })
  const safeTransaction = await protocolKit.createTransaction({
    transactions,
    options: { nonce: nextNonce },
  })
  const safeTxHash = await protocolKit.getTransactionHash(safeTransaction)
  const txUrl = `https://app.safe.global/transactions/tx?safe=arb1:${SAFE_ADDRESS}&id=multisig_${SAFE_ADDRESS}_${safeTxHash}`
  const queueUrl = `https://app.safe.global/transactions/queue?safe=arb1:${SAFE_ADDRESS}`

  console.log('safeTxHash:      ', safeTxHash)
  console.log('nonce:           ', safeTransaction.data.nonce)
  console.log('operation:       ', safeTransaction.data.operation)
  console.log('multiSend to:    ', safeTransaction.data.to)

  if (!doPropose) {
    console.log('\nDry run complete (pass --propose to submit).')
    return
  }

  const personal = await hsm.signMessage(ethers.utils.arrayify(safeTxHash))
  const senderSignature = safeEthSign(personal, safeTxHash, hsmAddress)
  await apiKit.proposeTransaction({
    safeAddress: SAFE_ADDRESS,
    safeTransactionData: safeTransaction.data,
    safeTxHash,
    senderAddress: hsmAddress,
    senderSignature,
    origin: ORIGIN,
  })

  console.log('\nProposed to Executive Safe!')
  console.log('Transaction URL: ', txUrl)
  console.log('Queue URL:       ', queueUrl)
}

main().catch((err) => {
  console.error(err?.reason || err?.message || err)
  process.exit(1)
})
