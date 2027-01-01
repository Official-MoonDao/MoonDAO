import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import { mockModule } from '@/cypress/mock/mockModule'
import { encodeUint, interceptRpc } from '@/cypress/mock/rpc'
import { DEFAULT_CHAIN_V5 } from 'const/config'
import { Toaster } from 'react-hot-toast'
import { readContract, sendAndConfirmTransaction } from 'thirdweb'
import { setOnrampReturnIntent } from '@/lib/onramp/onrampReturn'
import { readRenewalResume, saveRenewalResume } from '@/lib/subscription/renewalOnrampResume'
import {
  rememberRenewalPaid,
  rememberRenewalStarted,
  renewalMayBeOnItsWay,
  takeRenewalPaid,
} from '@/lib/subscription/renewalPaid'
import { getChainSlug } from '@/lib/thirdweb/chain'
import * as WalletHooks from '@/lib/wallet/hooks'
import '../../../styles/globals.css'

const ETH = BigInt('1000000000000000000')
const YEAR = 31_536_000
const ENDS = Math.floor(Date.now() / 1000) + 40 * 86_400
const account = { address: '0x' + '1'.repeat(40) }
const chain = { yearPrice: BigInt(0), expiresAt: 0, down: false }
let send: any

// Webpack skips thirdweb's index file, so the fakes replace the files that hold the functions.
const thirdwebFile = (name: string) =>
  Object.keys(require.cache).find((id) => new RegExp(`esm/.*/${name}\\.js$`).test(id)) as string
mockModule(thirdwebFile('send-and-confirm-transaction'), {
  sendAndConfirmTransaction: (...args: unknown[]) => send(...args),
})
mockModule(thirdwebFile('read-contract'), {
  readContract: async ({ method, params }: any) => {
    if (chain.down) throw new Error('rate limited')
    if (method === 'getRenewalPrice') return (chain.yearPrice * BigInt(params[1])) / BigInt(YEAR)
    if (method === 'expiresAt') return BigInt(chain.expiresAt)
    throw new Error(`Unexpected read: ${method}`)
  },
})
mockModule(require.resolve('@/lib/wallet/hooks'), {
  ...WalletHooks,
  useActiveAccount: () => account,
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
const { SubscriptionModal } = require('@/components/subscription/SubscriptionModal')
const RenewPage = require('@/pages/renew/[type]/[id]').default

describe('Checking a renewal again before it is paid', () => {
  const extend = (label: string) =>
    cy.get('[data-testid="extend-subscription-button"]').should('have.text', label).click()
  const paid = () => cy.wrap(null).then(() => send.getCalls().map((c: any) => c.args[0]))

  const mountModal = () => {
    cy.mountNextRouter('/')
    cy.mount(
      <TestnetProviders>
        <SubscriptionModal
          selectedChain={CYPRESS_CHAIN_V5}
          setEnabled={cy.stub().as('close')}
          nft={{ id: '4', metadata: { id: '4' } }}
          subscriptionContract={{ address: '0x' + '2'.repeat(40), chain: CYPRESS_CHAIN_V5 }}
          validPass
          expiresAt={ENDS}
          type="team"
        />
        <Toaster />
      </TestnetProviders>
    )
  }

  before(() => {
    // Loads the functions, so that there is something to replace.
    for (const fn of [readContract, sendAndConfirmTransaction]) expect(fn).to.be.a('function')
  })

  beforeEach(() => {
    Object.assign(chain, {
      yearPrice: (ETH * BigInt(36)) / BigInt(100),
      expiresAt: ENDS,
      down: false,
    })
    send = (cy.stub().as('send') as any).resolves({ status: 'success' })
    interceptRpc((method) =>
      method === 'eth_getBalance' ? encodeUint(ETH * BigInt(10)) : undefined
    )
    cy.intercept('GET', '/api/rpc/gas-price*', { body: { gasPrice: '0x1' } })
    cy.intercept('GET', '/api/etherscan/eth-price*', { body: { result: { ethusd: '1500' } } })
    mountModal()
    cy.get('[data-testid="extend-subscription-button"]').should('have.text', 'Extend for 0.36 ETH')
  })

  it('pays what it showed when nothing changed', () => {
    extend('Extend for 0.36 ETH')
    cy.get('@close').should('have.been.calledOnceWith', false)
    paid().should('have.length', 1)
    cy.then(() => expect(takeRenewalPaid('team', '4')).to.deep.equal({ endedAt: ENDS }))
  })

  for (const [name, yearPrice, label] of [
    ['drops', (ETH * BigInt(31)) / BigInt(100), 'Extend for 0.31 ETH'],
    ['rises', (ETH * BigInt(40)) / BigInt(100), 'Extend for 0.4 ETH'],
  ] as const) {
    it(`shows the new price and charges nothing when it ${name}`, () => {
      cy.then(() => Object.assign(chain, { yearPrice }))
      extend('Extend for 0.36 ETH')
      cy.get('[data-testid="renewal-changed"]').should('contain', 'Nothing was charged')
      cy.get('@send').should('not.have.been.called')
      extend(label)
      cy.get('@send').should('have.been.calledOnce')
      paid().then(([call]: any) => expect(call.transaction.value).to.equal(yearPrice))
    })
  }

  it('does not add a second year when the first is already paid', () => {
    cy.then(() => Object.assign(chain, { expiresAt: ENDS + YEAR }))
    extend('Extend for 0.36 ETH')
    cy.get('[data-testid="renewal-changed"]').should('contain', 'was already extended')
    cy.get('@send').should('not.have.been.called')
    // Someone who does want more time can still press it again.
    extend('Extend for 0.36 ETH')
    cy.get('@send').should('have.been.calledOnce')
  })

  it('forgets a card purchase once it pays, so that the reload does not pay again', () => {
    cy.then(() => saveRenewalResume('team', '4'))
    extend('Extend for 0.36 ETH')
    cy.get('@close').should('have.been.called')
    cy.then(() => expect(readRenewalResume()).to.equal(null))
  })

  /** Comes back from a card page after agreeing to `priceWei`. */
  const returnFromCard = (priceWei: bigint) => {
    cy.then(() => {
      saveRenewalResume('team', '4', priceWei)
      setOnrampReturnIntent({
        address: account.address,
        chainSlug: getChainSlug(DEFAULT_CHAIN_V5),
        context: 'team-renewal',
      })
    })
    mountModal()
  }

  it('finishes a card purchase at the price that was agreed to', () => {
    returnFromCard((ETH * BigInt(36)) / BigInt(100))
    cy.get('@send').should('have.been.calledOnce')
  })

  it('charges nothing after a card purchase when the price moved meanwhile', () => {
    returnFromCard((ETH * BigInt(31)) / BigInt(100))
    cy.get('[data-testid="renewal-changed"]').should('contain', 'The price is now 0.36 ETH')
    cy.get('@send').should('not.have.been.called')
    extend('Extend for 0.36 ETH')
    cy.get('@send').should('have.been.calledOnce')
  })

  it('warns before it pays again while an earlier payment may still land', () => {
    cy.then(() => rememberRenewalStarted('team', '4', ENDS))
    extend('Extend for 0.36 ETH')
    cy.get('[data-testid="renewal-changed"]').should('contain', 'You may have just paid')
    cy.get('@send').should('not.have.been.called')
    extend('Extend for 0.36 ETH')
    cy.get('@close').should('have.been.called')
    cy.get('@send').should('have.been.calledOnce')
    cy.then(() => expect(renewalMayBeOnItsWay('team', '4', ENDS)).to.equal(false))
  })

  it('remembers a payment that is still with the wallet', () => {
    cy.then(() => {
      send = (cy.stub().as('send') as any).returns(new Promise(() => {}))
    })
    extend('Extend for 0.36 ETH')
    cy.get('@send').should('have.been.calledOnce')
    cy.then(() => {
      expect(renewalMayBeOnItsWay('team', '4', ENDS)).to.equal(true)
      expect(renewalMayBeOnItsWay('team', '5', ENDS)).to.equal(false)
      expect(renewalMayBeOnItsWay('team', '4', ENDS + YEAR)).to.equal(false)
    })
  })

  it('does not warn after the person said no in their wallet', () => {
    cy.then(() => {
      send = (cy.stub().as('send') as any).rejects({ code: 4001, message: 'User rejected' })
    })
    extend('Extend for 0.36 ETH')
    cy.contains('Cancelled in your wallet').should('exist')
    cy.then(() => expect(renewalMayBeOnItsWay('team', '4', ENDS)).to.equal(false))
  })

  it('charges nothing when it cannot check', () => {
    cy.then(() => Object.assign(chain, { down: true }))
    extend('Extend for 0.36 ETH')
    cy.contains('nothing was charged').should('exist')
    cy.get('@send').should('not.have.been.called')
  })
})

describe('The renewal page', () => {
  const mountPage = (image: string | null = null) => {
    cy.mountNextRouter('/renew/team/4')
    cy.mount(
      <TestnetProviders>
        <RenewPage
          membership={{
            kind: 'team',
            tokenId: '4',
            name: 'Team 4',
            image,
            owner: account.address,
            expiresAt: ENDS + YEAR,
            free: false,
            facts: [],
          }}
          price={{ eth: 0.36, usd: 540 }}
          nowSec={Math.floor(Date.now() / 1000)}
        />
      </TestnetProviders>
    )
    cy.contains('h1', 'Team 4').should('be.visible')
  }

  it('lines the picture up with the title under it', () => {
    cy.intercept('**/*picture*', {
      headers: { 'content-type': 'image/svg+xml' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224"/>',
    })
    mountPage('ipfs://picture')
    cy.contains('h1', 'Team 4').then(([title]) =>
      cy
        .get('img[alt="Team 4"]')
        .should(([picture]) =>
          expect(picture.getBoundingClientRect().left).to.be.closeTo(
            title.getBoundingClientRect().left,
            1
          )
        )
    )
  })

  it('says the payment was received, once', () => {
    cy.then(() => rememberRenewalPaid('team', '4', ENDS))
    mountPage()
    cy.get('[data-testid="renew-paid"]').should('contain', 'Payment received')
    mountPage()
    cy.get('[data-testid="renew-paid"]').should('not.exist')
  })

  it('does not give the old end date as the new one', () => {
    cy.then(() => rememberRenewalPaid('team', '4', ENDS + YEAR))
    mountPage()
    cy.get('[data-testid="renew-paid"]')
      .should('contain', 'You don’t need to pay again')
      .and('not.contain', 'runs through')
  })

  it('says nothing about another membership’s payment', () => {
    cy.then(() => rememberRenewalPaid('team', '5', ENDS))
    mountPage()
    cy.get('[data-testid="renew-paid"]').should('not.exist')
  })
})
