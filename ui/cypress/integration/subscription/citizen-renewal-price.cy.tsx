import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import { mockModule } from '@/cypress/mock/mockModule'
import { encodeUint, interceptRpc } from '@/cypress/mock/rpc'
import {
  CITIZEN_CHECKOUT_V2_ADDRESSES,
  CITIZEN_CHECKOUT_V3_ADDRESSES,
  DEFAULT_CHAIN_V5,
  UNISWAP_V3_QUOTER_V2_ADDRESSES,
  UNISWAP_V4_QUOTER_ADDRESSES,
  ZERO_ADDRESS,
} from 'const/config'
import { ethers } from 'ethers'
import { Toaster } from 'react-hot-toast'
import { readContract, sendAndConfirmTransaction } from 'thirdweb'
import { getChainSlug } from '@/lib/thirdweb/chain'
import * as WalletHooks from '@/lib/wallet/hooks'

const eth = (milli: number) => BigInt(Math.round(milli * 100)) * BigInt(1e13)
const YEAR = 31_536_000
const ENDS = Math.floor(Date.now() / 1000) + 40 * 86_400
const ACCOUNT = '0x' + '1'.repeat(40)
const REFERRER = '0x' + 'b'.repeat(40)
const V2 = '0x' + 'a'.repeat(39) + '2'
const V3 = '0x' + 'a'.repeat(39) + '3'
const FULL = eth(61.34)

/** Whether V3 is open, and whether this Citizen still has a year at the earlier price. */
const chain = { v3Open: false, kept: true }
let send: any

const read = ({ contract, method, params }: any) => {
  const at = String(contract.address)
  switch (method) {
    case 'getRenewalPrice':
      return (eth(27) * BigInt(params[1])) / BigInt(YEAR)
    case 'pricePerSecond':
      return eth(27) / BigInt(YEAR)
    case 'expiresAt':
      return BigInt(ENDS)
    case 'paused':
      return at === V3 ? !chain.v3Open : chain.v3Open
    case 'referralBps':
      return BigInt(100)
    case 'hasPaid':
      return false
    case 'yearPriceWei':
      return FULL
    case 'mooneyWei':
    case 'referralWei':
      return eth(15.49)
    case 'firstNewTokenId':
      return BigInt(272)
    case 'quote': {
      const years = params[1] / YEAR
      const atFull = BigInt(chain.kept ? years - 1 : years)
      const stake = (chain.kept ? eth(9) : BigInt(0)) + eth(15.49) * atFull
      const total = (chain.kept ? eth(36) : BigInt(0)) + FULL * atFull
      return [total - stake, stake, total]
    }
    case 'quoteExactInputSingle':
      return [BigInt(1000)]
    default:
      throw new Error(`Unexpected read: ${method}`)
  }
}

// Webpack skips thirdweb's index file, so the fakes replace the files that hold the functions.
const thirdwebFile = (name: string) =>
  Object.keys(require.cache).find((id) => new RegExp(`esm/.*/${name}\\.js$`).test(id)) as string
mockModule(thirdwebFile('send-and-confirm-transaction'), {
  sendAndConfirmTransaction: (...args: unknown[]) => send(...args),
})
mockModule(thirdwebFile('read-contract'), { readContract: async (call: any) => read(call) })
mockModule(require.resolve('@/lib/wallet/hooks'), {
  ...WalletHooks,
  useActiveAccount: () => ({ address: ACCOUNT }),
  getAccessToken: async () => 'token',
})
// Otherwise a page keeps its answer for some seconds, and one case leaks into the next.
mockModule(require.resolve('@/lib/subscription/checkoutLivenessCache'), {
  rememberCheckoutLiveness: (_cache: unknown, _key: string, pending: unknown) => pending,
})
mockModule(require.resolve('@/components/privy/PrivyWeb3Button'), {
  PrivyWeb3Button: ({ label, action, isDisabled, actionDisabled }: any) => (
    <button
      data-testid="extend-subscription-button"
      disabled={isDisabled || actionDisabled}
      onClick={() => action()}
    >
      {label}
    </button>
  ),
})
// The providers already loaded these, and their view of thirdweb, with the real functions.
Object.keys(require.cache)
  .filter((id) => /(citizenCheckout|referralClient)\.ts$|barrel_optimize.*thirdweb/.test(id))
  .forEach((id) => delete require.cache[id])
const renewAbi = new ethers.utils.Interface([
  'function renew(uint256 tokenId, uint64 duration, uint256 minMooneyOut)',
  'function renew(uint256 tokenId, uint64 duration, uint256 minMooneyOut, address referrer)',
])
const decodeRenew = (data: string) => renewAbi.parseTransaction({ data }).args
const { SubscriptionModal } = require('@/components/subscription/SubscriptionModal')

describe('What a Citizen is shown and charged for a renewal', () => {
  const slug = getChainSlug(DEFAULT_CHAIN_V5)
  // The test chain has none of these contracts.
  const addresses = [
    [CITIZEN_CHECKOUT_V2_ADDRESSES, V2],
    [CITIZEN_CHECKOUT_V3_ADDRESSES, V3],
    [UNISWAP_V3_QUOTER_V2_ADDRESSES, '0x' + 'c'.repeat(40)],
    [UNISWAP_V4_QUOTER_ADDRESSES, '0x' + 'd'.repeat(40)],
  ] as const
  const configured = addresses.map(([list]) => list[slug])

  before(() => {
    // Loads the functions, so that there is something to replace.
    for (const fn of [readContract, sendAndConfirmTransaction]) expect(fn).to.be.a('function')
    for (const [list, address] of addresses) list[slug] = address
  })
  after(() => {
    addresses.forEach(([list], i) => {
      if (configured[i]) list[slug] = configured[i]
      else delete list[slug]
    })
  })

  const openModal = (state: typeof chain, tokenId = '4') => {
    Object.assign(chain, state)
    send = (cy.stub().as('send') as any).resolves({ status: 'success' })
    interceptRpc((method) => (method === 'eth_getBalance' ? encodeUint(eth(10_000)) : undefined))
    cy.intercept('GET', '/api/rpc/gas-price*', { body: { gasPrice: '0x1' } })
    cy.intercept('GET', '/api/etherscan/eth-price*', { body: { result: { ethusd: '1613.96' } } })
    cy.intercept('POST', '/api/citizen/referral/settle', { body: { ok: true } })
    cy.intercept('GET', '/api/citizen/referral/referrer*', { body: { referrer: REFERRER } }).as(
      'referrer'
    )
    cy.viewport(390, 844)
    cy.mountNextRouter('/')
    cy.mount(
      <TestnetProviders>
        <SubscriptionModal
          selectedChain={CYPRESS_CHAIN_V5}
          setEnabled={cy.stub().as('close')}
          nft={{ id: tokenId, metadata: { id: tokenId } }}
          subscriptionContract={{ address: '0x' + '2'.repeat(40), chain: CYPRESS_CHAIN_V5 }}
          validPass
          expiresAt={ENDS}
          type="citizen"
        />
        <Toaster />
      </TestnetProviders>
    )
  }
  const cost = () => cy.get('[data-testid="subscription-cost"]')
  const terms = () => cy.get('[data-testid="citizen-price-terms"]')
  /** Presses the button and hands over the transaction that reached the wallet. */
  const pay = (label: string) => {
    cy.get('[data-testid="extend-subscription-button"]').should('have.text', label).click()
    cy.get('@close').should('have.been.calledOnce')
    return cy
      .then(() => send.getCall(0).args[0].transaction)
      .then(async (transaction: any) => ({
        to: transaction.to,
        value: transaction.value,
        args: decodeRenew(await transaction.data()),
      }))
  }

  it('is today’s price, through today’s checkout, until the new one opens', () => {
    openModal({ v3Open: false, kept: true })
    cost().should('contain', '0.036 ETH (about $58')
    terms().should('contain', 'One quarter of this buys MOONEY').and('not.contain', 'went up')
    pay('Extend for 0.036 ETH').then(({ to, value, args }) => {
      expect(to).to.equal(V2)
      expect(value).to.equal(eth(36))
      expect(args).to.have.length(3)
    })
  })

  it('stays the same for one more year for somebody who was a Citizen before', () => {
    openModal({ v3Open: true, kept: true })
    cost().should('contain', '0.036 ETH (about $58')
    terms()
      .should('contain', 'one more year at the price from before it went up')
      .and('contain', 'After that, a year is 0.0613 ETH (about $99)')
    pay('Extend for 0.036 ETH').then(({ to, value, args }) => {
      expect(to).to.equal(V3)
      expect(value).to.equal(eth(36))
      // Somebody from before has no referrer to name, and nobody looks for one.
      expect(args[3]).to.equal(ZERO_ADDRESS)
    })
    cy.get('@referrer.all').should('have.length', 0)
  })

  it('charges the new price for the second year', () => {
    openModal({ v3Open: true, kept: true })
    cost().should('contain', '0.036 ETH')
    cy.get('[data-testid="years-input"]').type('{selectall}2', { force: true })
    cost().should('contain', '0.0974 ETH (about $157')
    terms().should('contain', 'One of these years').and('contain', 'Each other year is 0.0613 ETH')
  })

  it('is the new price for a free month that becomes a year, and names who brought them', () => {
    openModal({ v3Open: true, kept: false }, '300')
    cost().should('contain', '(about $99')
    terms().should('contain', 'About a quarter of this buys MOONEY').and('not.contain', 'went up')
    pay('Extend for 0.0614 ETH').then(({ to, value, args }) => {
      expect(to).to.equal(V3)
      expect(value).to.equal(FULL)
      expect(args[3].toLowerCase()).to.equal(REFERRER)
    })
    cy.wait('@referrer').its('request.url').should('contain', 'tokenId=300')
  })
})
