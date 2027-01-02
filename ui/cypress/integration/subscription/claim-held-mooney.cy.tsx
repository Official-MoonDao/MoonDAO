import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { mockModule } from '@/cypress/mock/mockModule'
import { interceptRpc } from '@/cypress/mock/rpc'
import CitizenCheckoutV3ABI from 'const/abis/CitizenCheckoutV3.json'
import VotingEscrowABI from 'const/abis/VotingEscrow.json'
import {
  CITIZEN_CHECKOUT_V3_ADDRESSES,
  DEFAULT_CHAIN_V5,
  MOONEY_ADDRESSES,
  VMOONEY_ADDRESSES,
} from 'const/config'
import { ethers } from 'ethers'
import { Toaster } from 'react-hot-toast'
import { readContract, sendAndConfirmTransaction } from 'thirdweb'
import { getChainSlug } from '@/lib/thirdweb/chain'
import * as WalletHooks from '@/lib/wallet/hooks'

const MOONEY = BigInt(10) ** BigInt(18)
const ACCOUNT = '0x' + '1'.repeat(40)
const V3 = '0x' + 'a'.repeat(39) + '3'
const slug = getChainSlug(DEFAULT_CHAIN_V5)
const DAY = 86_400

/** What the wallet has on chain. `missing` is how many reads do not see the purchase yet. */
const chain = { held: BigInt(0), releaseAt: 0, missing: 0 }
let balanceReads = 0
let send: any

const read = ({ method }: any) => {
  switch (method) {
    case 'held':
      if (chain.missing > 0) {
        chain.missing--
        return [BigInt(0), BigInt(0)]
      }
      return [chain.held, BigInt(chain.releaseAt)]
    case 'locked':
      return [BigInt(0), BigInt(0)]
    case 'balanceOf':
      balanceReads++
      return MOONEY
    case 'allowance':
      return BigInt(0)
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
})
mockModule(require.resolve('@/components/privy/PrivyWeb3Button'), {
  PrivyWeb3Button: ({ id, label, action, className }: any) => (
    <button id={id} className={className} onClick={() => action().catch(() => {})}>
      {label}
    </button>
  ),
})
Object.keys(require.cache)
  .filter((id) => /(citizenCheckout|[cC]itizenshipMooney)\.ts$|barrel_optimize.*thirdweb/.test(id))
  .forEach((id) => delete require.cache[id])
const ClaimCitizenshipMooney = require('@/components/subscription/ClaimCitizenshipMooney').default

const abis = [
  new ethers.utils.Interface(VotingEscrowABI as any),
  new ethers.utils.Interface(CitizenCheckoutV3ABI as any),
  new ethers.utils.Interface(['function approve(address spender, uint256 amount)']),
]
const nameOf = (data: string) => {
  for (const abi of abis) {
    try {
      return abi.parseTransaction({ data }).name
    } catch {}
  }
  return data
}

describe('MOONEY that the checkout holds for a Citizen', () => {
  const configured = CITIZEN_CHECKOUT_V3_ADDRESSES[slug]
  before(() => {
    for (const fn of [readContract, sendAndConfirmTransaction]) expect(fn).to.be.a('function')
    expect(MOONEY_ADDRESSES[slug]).to.be.a('string')
    expect(VMOONEY_ADDRESSES[slug]).to.be.a('string')
    CITIZEN_CHECKOUT_V3_ADDRESSES[slug] = V3
  })
  after(() => {
    if (configured) CITIZEN_CHECKOUT_V3_ADDRESSES[slug] = configured
    else delete CITIZEN_CHECKOUT_V3_ADDRESSES[slug]
  })

  const open = (state: Partial<typeof chain>, plain = false) => {
    Object.assign(chain, { held: BigInt(0), releaseAt: 0, missing: 0 }, state)
    send = (cy.stub().as('send') as any).callsFake(async () => {
      if (send.callCount >= 3) chain.held = BigInt(0)
      return { status: 'success' }
    })
    interceptRpc((method) => (method === 'eth_getLogs' ? [] : undefined))
    cy.viewport(390, 844)
    cy.mountNextRouter('/')
    cy.mount(
      <TestnetProviders>
        <ClaimCitizenshipMooney address={ACCOUNT} plain={plain} />
        <Toaster />
      </TestnetProviders>
    )
  }
  const in300Days = () => Math.floor(Date.now() / 1000) + 300 * DAY
  const sent = () =>
    cy.then(() =>
      Promise.all(
        send.getCalls().map(async (call: any) => nameOf(await call.args[0].transaction.data()))
      )
    )

  it('is locked in three steps, and the card goes away', () => {
    open({ held: BigInt(233_000) * MOONEY, releaseAt: in300Days() })
    cy.contains('233,000 MOONEY from your citizenship is held for you')
    cy.contains('you can move it to your wallet from')
    cy.contains('Move it to my wallet').should('not.exist')
    cy.screenshot('held-mooney')
    cy.contains('button', 'Lock MOONEY').click()
    cy.contains('You have vMOONEY voting power')
    cy.get('#claim-citizenship-mooney').should('not.exist')
    sent().should('deep.equal', ['approve', 'create_lock', 'lockHeldMooney'])
  })

  it('can go to the wallet instead once the year is over', () => {
    open({ held: BigInt(5000) * MOONEY, releaseAt: Math.floor(Date.now() / 1000) - 1 })
    cy.contains('button', 'Lock MOONEY')
    cy.screenshot('held-mooney-after-a-year')
    cy.contains('button', 'Move it to my wallet instead').click()
    cy.contains('The MOONEY is in your wallet')
    sent().should('deep.equal', ['releaseHeldMooney'])
  })

  it('shows up after signing up even when the first read is too early', () => {
    open({ held: BigInt(5000) * MOONEY, releaseAt: in300Days(), missing: 1 }, true)
    cy.contains('5,000 MOONEY from your citizenship', { timeout: 8000 })
  })

  it('says the MOONEY is safe when a step fails', () => {
    open({ held: BigInt(5000) * MOONEY, releaseAt: in300Days() })
    cy.then(() => send.callsFake(() => Promise.reject(new Error('boom'))))
    cy.contains('button', 'Lock MOONEY').click()
    cy.contains('Your MOONEY is safe. Try again to continue.')
    cy.contains('button', 'Lock MOONEY')
  })

  it('shows nothing to a wallet with nothing waiting', () => {
    balanceReads = 0
    open({})
    // By then it has looked for held MOONEY, and for MOONEY in the wallet.
    cy.wrap(null).should(() => expect(balanceReads).to.equal(1))
    cy.get('#claim-citizenship-mooney').should('not.exist')
  })
})
