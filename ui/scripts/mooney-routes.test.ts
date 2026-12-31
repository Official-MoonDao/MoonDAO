import { expect } from 'chai'
import {
  FEE_HOOK_ADDRESSES,
  UNISWAP_V3_QUOTER_V2_ADDRESSES,
  UNISWAP_V4_QUOTER_ADDRESSES,
  UNISWAP_V4_ROUTER_ADDRESSES,
  WETH_ADDRESSES,
} from 'const/config'
import { BigNumber, ethers } from 'ethers'
import { bestMooneyQuote, buildMooneySwap, EthCall, mooneyPools } from '@/lib/uniswap/mooneyRoutes'

const ONE = ethers.utils.parseEther('1')
const { AddressZero } = ethers.constants

type Rate = (wei: BigNumber) => BigNumber | null

/** Answers quoter calls. A pool whose rate is null, or missing, reverts. */
function chain(
  slug: string,
  rates: { v3?: Rate; plain?: Rate; hook?: Rate },
  v3Price = '1'
): EthCall {
  return async (to, data) => {
    const body = '0x' + data.slice(10)
    if (to === UNISWAP_V3_QUOTER_V2_ADDRESSES[slug]) {
      const [p] = ethers.utils.defaultAbiCoder.decode(
        ['tuple(address,address,uint256,uint24,uint160)'],
        body
      )
      const out = rates.v3?.(p[2])
      if (!out) throw new Error('reverted')
      return ethers.utils.defaultAbiCoder.encode(
        ['uint256', 'uint160', 'uint32', 'uint256'],
        [out, v3Price, 0, 0]
      )
    }
    expect(to).to.equal(UNISWAP_V4_QUOTER_ADDRESSES[slug])
    const [p] = ethers.utils.defaultAbiCoder.decode(
      ['tuple(tuple(address,address,uint24,int24,address),bool,uint128,bytes)'],
      body
    )
    const out = (p[0][4] === AddressZero ? rates.plain : rates.hook)?.(p[2])
    if (!out) throw new Error('reverted')
    return ethers.utils.defaultAbiCoder.encode(['uint256', 'uint256'], [out, 0])
  }
}

/** A constant-product pool holding `eth` ETH at `price` MOONEY per ETH. */
const pool =
  (eth: number, price = 1000): Rate =>
  (wei) => {
    const reserve = ONE.mul(Math.round(eth * 1000)).div(1000)
    return wei.mul(price).mul(reserve).div(reserve.add(wei))
  }

describe('MOONEY swap routes', () => {
  it('knows the pools on each network', () => {
    expect(mooneyPools('ethereum')).to.have.length(3)
    expect(mooneyPools('arbitrum')).to.have.length(3)
    expect(mooneyPools('base')).to.have.length(3)
    expect(mooneyPools('polygon')).to.deep.equal([])
    for (const slug of ['ethereum', 'arbitrum', 'base']) {
      expect(ethers.utils.isAddress(UNISWAP_V4_ROUTER_ADDRESSES[slug])).to.equal(true)
    }
  })

  it('takes the deepest pool for a large swap', async () => {
    const call = chain('ethereum', { v3: pool(20), plain: pool(8), hook: pool(4) })
    const best = await bestMooneyQuote('ethereum', ONE, call)
    expect(best!.pool).to.deep.equal({ version: 'v3' })
    expect(best!.priceImpact).to.be.closeTo(100 / 21, 0.05)
  })

  it('takes a thin pool when its price is better for a small swap', async () => {
    const call = chain('arbitrum', { v3: pool(0.1), plain: pool(4), hook: pool(1, 1100) })
    const best = await bestMooneyQuote('arbitrum', ONE.div(100), call)
    expect(best!.pool).to.deep.equal({ version: 'v4', hooks: FEE_HOOK_ADDRESSES.arbitrum })
  })

  it('measures the price against the best pool, not the one it uses', async () => {
    // Only the expensive pool can fill the order, 50% off the going price.
    const call = chain('ethereum', {
      v3: (wei) => wei.mul(500),
      plain: (wei) => (wei.lt(ONE) ? wei.mul(1000) : null),
    })
    const best = await bestMooneyQuote('ethereum', ONE, call)
    expect(best!.pool).to.deep.equal({ version: 'v3' })
    expect(best!.priceImpact).to.equal(50)
  })

  it('skips a v3 pool that runs out part way', async () => {
    const drained = '4295128740'
    const rates = { v3: pool(100), plain: pool(1) }
    const best = await bestMooneyQuote('ethereum', ONE, chain('ethereum', rates, drained))
    expect(best!.pool).to.deep.equal({ version: 'v4', hooks: AddressZero })
  })

  it('has no route when nothing can fill the swap', async () => {
    expect(await bestMooneyQuote('ethereum', ONE, chain('ethereum', {}))).to.equal(null)
    expect(await bestMooneyQuote('polygon', ONE, chain('polygon', {}))).to.equal(null)
  })

  it('sends the ETH, the minimum and the deadline to the router', () => {
    const iface = new ethers.utils.Interface(['function execute(bytes,bytes[],uint256) payable'])
    const min = ONE.mul(950)

    const v3 = buildMooneySwap('base', { version: 'v3' }, ONE, min, 1234)
    expect(v3.to).to.equal(UNISWAP_V4_ROUTER_ADDRESSES.base)
    expect(v3.value.eq(ONE)).to.equal(true)
    const [commands, inputs, deadline] = iface.decodeFunctionData('execute', v3.data)
    expect(commands).to.equal('0x0b00') // WRAP_ETH, V3_SWAP_EXACT_IN
    expect(deadline.toNumber()).to.equal(1234)
    const swap = ethers.utils.defaultAbiCoder.decode(
      ['address', 'uint256', 'uint256', 'bytes', 'bool'],
      inputs[1]
    )
    expect(swap[1].eq(ONE) && swap[2].eq(min)).to.equal(true)
    expect(swap[3].slice(0, 42)).to.equal(WETH_ADDRESSES.base.toLowerCase())
    expect(swap[4]).to.equal(false)

    const v4 = buildMooneySwap('base', { version: 'v4', hooks: AddressZero }, ONE, min, 1234)
    const v4Call = iface.decodeFunctionData('execute', v4.data)
    expect(v4Call[0]).to.equal('0x10') // V4_SWAP
    // The router takes the bare (actions, params) pair. Any other wrapping reverts.
    const [actions, params] = ethers.utils.defaultAbiCoder.decode(
      ['bytes', 'bytes[]'],
      v4Call[1][0]
    )
    expect(actions).to.equal('0x060c0f') // swap, settle, take
    const [, minimum] = ethers.utils.defaultAbiCoder.decode(['address', 'uint256'], params[2])
    expect(minimum.eq(min)).to.equal(true)
  })
})
