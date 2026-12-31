import { CommandType, RoutePlanner } from '@uniswap/universal-router-sdk'
import { Actions, V4Planner } from '@uniswap/v4-sdk'
import V4_QUOTER_ABI from 'const/abis/V4Quoter.json'
import {
  FEE_HOOK_ADDRESSES,
  MOONEY_ADDRESSES,
  MOONEY_WETH_POOL_FEE,
  TICK_SPACING,
  UNISWAP_V3_QUOTER_V2_ADDRESSES,
  UNISWAP_V4_QUOTER_ADDRESSES,
  UNISWAP_V4_ROUTER_ADDRESSES,
  WETH_ADDRESSES,
} from 'const/config'
import { BigNumber, ethers } from 'ethers'

const NATIVE = ethers.constants.AddressZero

// The Universal Router's stand-ins for "whoever called" and "this router".
const MSG_SENDER = '0x0000000000000000000000000000000000000001'
const ADDRESS_THIS = '0x0000000000000000000000000000000000000002'

const v3Quoter = new ethers.utils.Interface([
  'function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)',
])
const v4Quoter = new ethers.utils.Interface(V4_QUOTER_ABI)
const router = new ethers.utils.Interface([
  'function execute(bytes commands,bytes[] inputs,uint256 deadline) payable',
])

// Where a v3 swap stops when it has used up all the liquidity there is.
const V3_PRICE_LIMITS = ['4295128740', '1461446703485210103287273052203988822378723970341']

// Small enough not to move even the thinnest pool by a noticeable amount.
const PROBE_WEI = ethers.utils.parseEther('0.0001')

/** A MOONEY/ETH pool. `hooks` is the zero address for a plain v4 pool. */
export type MooneyPool = { version: 'v3' } | { version: 'v4'; hooks: string }

export type MooneyQuote = {
  pool: MooneyPool
  amountOut: BigNumber
  /** Percent less MOONEY than the same ETH would buy at the current price. */
  priceImpact: number
}

/** Runs an eth_call on the chain being quoted. Rejects when it reverts. */
export type EthCall = (to: string, data: string) => Promise<string>

export function mooneyPools(chainSlug: string): MooneyPool[] {
  const pools: MooneyPool[] = []
  if (UNISWAP_V3_QUOTER_V2_ADDRESSES[chainSlug] && WETH_ADDRESSES[chainSlug]) {
    pools.push({ version: 'v3' })
  }
  if (UNISWAP_V4_QUOTER_ADDRESSES[chainSlug]) {
    pools.push({ version: 'v4', hooks: NATIVE })
    const feeHook = FEE_HOOK_ADDRESSES[chainSlug]
    if (feeHook) pools.push({ version: 'v4', hooks: feeHook })
  }
  return pools
}

function v4PoolKey(chainSlug: string, hooks: string) {
  return {
    currency0: NATIVE,
    currency1: MOONEY_ADDRESSES[chainSlug],
    fee: MOONEY_WETH_POOL_FEE,
    tickSpacing: TICK_SPACING,
    hooks,
  }
}

async function quotePool(chainSlug: string, pool: MooneyPool, amountIn: BigNumber, call: EthCall) {
  if (pool.version === 'v3') {
    const data = v3Quoter.encodeFunctionData('quoteExactInputSingle', [
      {
        tokenIn: WETH_ADDRESSES[chainSlug],
        tokenOut: MOONEY_ADDRESSES[chainSlug],
        amountIn,
        fee: MOONEY_WETH_POOL_FEE,
        sqrtPriceLimitX96: 0,
      },
    ])
    const result = v3Quoter.decodeFunctionResult(
      'quoteExactInputSingle',
      await call(UNISWAP_V3_QUOTER_V2_ADDRESSES[chainSlug], data)
    )
    // The v3 quoter answers for the part it could fill. Swapping the full
    // amount would leave the rest of the ETH behind in the router. The v4
    // quoter reverts instead.
    if (V3_PRICE_LIMITS.includes(result.sqrtPriceX96After.toString())) {
      throw new Error('Not enough liquidity')
    }
    return result.amountOut as BigNumber
  }

  const data = v4Quoter.encodeFunctionData('quoteExactInputSingle', [
    {
      poolKey: v4PoolKey(chainSlug, pool.hooks),
      zeroForOne: true,
      exactAmount: amountIn,
      hookData: '0x',
    },
  ])
  return v4Quoter.decodeFunctionResult(
    'quoteExactInputSingle',
    await call(UNISWAP_V4_QUOTER_ADDRESSES[chainSlug], data)
  ).amountOut as BigNumber
}

/**
 * The pool that gives the most MOONEY for `amountIn`, or null when none can fill
 * it. A pool that is missing or cannot be read is left out.
 */
export async function bestMooneyQuote(
  chainSlug: string,
  amountIn: BigNumber,
  call: EthCall
): Promise<MooneyQuote | null> {
  const pools = mooneyPools(chainSlug)
  const quoteAll = async (wei: BigNumber) =>
    Promise.all(
      pools.map((pool) => quotePool(chainSlug, pool, wei, call).catch(() => ethers.constants.Zero))
    )
  const [outs, probes] = await Promise.all([quoteAll(amountIn), quoteAll(PROBE_WEI)])

  let best = -1
  outs.forEach((out, i) => {
    if (out.gt(best < 0 ? 0 : outs[best])) best = i
  })
  if (best < 0) return null

  // Judge the price against the best of all pools, not the chosen pool's own.
  const probe = probes.reduce((max, out) => (out.gt(max) ? out : max), ethers.constants.Zero)
  const atCurrentPrice = probe.mul(amountIn).div(PROBE_WEI)
  const shortfall = atCurrentPrice.sub(outs[best])
  const priceImpact = shortfall.gt(0)
    ? shortfall.mul(1_000_000).div(atCurrentPrice).toNumber() / 10_000
    : 0

  return { pool: pools[best], amountOut: outs[best], priceImpact }
}

/** The Universal Router transaction that swaps `amountIn` ETH through `pool`. */
export function buildMooneySwap(
  chainSlug: string,
  pool: MooneyPool,
  amountIn: BigNumber,
  minOut: BigNumber,
  deadline: number
): { to: string; data: string; value: BigNumber } {
  const planner = new RoutePlanner()
  let inputs = planner.inputs
  if (pool.version === 'v3') {
    const path = ethers.utils.solidityPack(
      ['address', 'uint24', 'address'],
      [WETH_ADDRESSES[chainSlug], MOONEY_WETH_POOL_FEE, MOONEY_ADDRESSES[chainSlug]]
    )
    planner.addCommand(CommandType.WRAP_ETH, [ADDRESS_THIS, amountIn])
    planner.addCommand(CommandType.V3_SWAP_EXACT_IN, [MSG_SENDER, amountIn, minOut, path, false])
  } else {
    const poolKey = v4PoolKey(chainSlug, pool.hooks)
    const v4 = new V4Planner()
    v4.addAction(Actions.SWAP_EXACT_IN_SINGLE, [
      {
        poolKey,
        zeroForOne: true,
        amountIn: amountIn.toString(),
        amountOutMinimum: minOut.toString(),
        hookData: '0x',
      },
    ])
    v4.addAction(Actions.SETTLE_ALL, [NATIVE, amountIn.toString()])
    v4.addAction(Actions.TAKE_ALL, [poolKey.currency1, minOut.toString()])
    planner.addCommand(CommandType.V4_SWAP, [v4.actions, v4.params])
    // The route planner encodes this command in a form the router rejects.
    inputs = [v4.finalize()]
  }
  return {
    to: UNISWAP_V4_ROUTER_ADDRESSES[chainSlug],
    data: router.encodeFunctionData('execute', [planner.commands, inputs, deadline]),
    value: amountIn,
  }
}
