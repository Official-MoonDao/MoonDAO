import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import { mockModule } from '@/cypress/mock/mockModule'
import { Toaster } from 'react-hot-toast'
import * as ListingPayment from '@/lib/marketplace/listingPayment'
import { TransactionRevertedError } from '@/lib/thirdweb/assertTxSucceeded'
import * as WalletHooks from '@/lib/wallet/hooks'

let account: { address: string; sendTransaction: any }
let confirmPayment: any

mockModule(require.resolve('@/lib/wallet/hooks'), {
  ...WalletHooks,
  useActiveAccount: () => account,
  getAccessToken: async () => 'token',
})
mockModule(require.resolve('@/lib/marketplace/listingPayment'), {
  ...ListingPayment,
  confirmPayment: () => confirmPayment(),
})
mockModule(require.resolve('@/components/privy/PrivyWeb3Button'), {
  PrivyWeb3Button: ({ label, action, isDisabled }: any) => (
    <button disabled={isDisabled} onClick={() => action()}>
      {label}
    </button>
  ),
})
const BuyTeamListingModal = require('@/components/subscription/BuyTeamListingModal').default

const SELLER = '0x' + '1'.repeat(40)
const HASH = '0x' + 'a'.repeat(64)
const ROUTE = '/api/marketplace/marketplace-purchase'

describe('Paying for a listing', () => {
  let wallet = 0
  let setEnabled: any
  let listing: any

  const open = () =>
    cy.mount(
      <TestnetProviders>
        <BuyTeamListingModal
          selectedChain={CYPRESS_CHAIN_V5}
          listing={listing}
          recipient={SELLER}
          setEnabled={setEnabled}
        />
        <Toaster />
      </TestnetProviders>
    )

  const buy = () => {
    cy.get('input[placeholder="you@example.com"]').type('buyer@example.com')
    cy.contains('button', /^Buy/).click()
  }

  beforeEach(() => {
    // A new wallet for each test, as unfinished payments outlive the pop-up.
    account = {
      address: '0x' + String(++wallet).padStart(40, '0'),
      sendTransaction: cy.stub().resolves({ transactionHash: HASH }),
    }
    setEnabled = cy.stub()
    cy.fixture('marketplace/listing').then((l) => {
      listing = l
    })
    cy.mountNextRouter('/')
  })

  it('waits for the payment before it confirms the order', () => {
    let arrive: () => void = () => {}
    confirmPayment = () =>
      new Promise<void>((resolve) => {
        arrive = resolve
      })
    cy.intercept('POST', ROUTE, (req) => {
      req.reply({ success: true })
    }).as('confirmed')
    cy.then(open)
    buy()
    cy.contains('button', 'Buying…').should('be.disabled')
    cy.get('@confirmed.all').should('have.length', 0)
    cy.then(() => arrive())
    cy.wait('@confirmed').its('request.body.txHash').should('eq', HASH)
    cy.wrap(null).should(() => {
      expect(setEnabled).to.have.been.calledWith(false)
      expect(account.sendTransaction).to.have.callCount(1)
    })
  })

  it('finishes an order that was paid for without a second payment', () => {
    confirmPayment = async () => {}
    let works = false
    cy.intercept('POST', ROUTE, (req) =>
      req.reply(works ? { success: true } : { statusCode: 400, body: { message: 'Not now' } })
    ).as('order')
    cy.then(open)
    buy()
    cy.wait('@order')
    cy.contains('You won’t be charged twice').should('exist')
    cy.then(() => expect(setEnabled).to.have.callCount(0))

    // Closing the pop-up and opening it again doesn't ask for a payment either.
    cy.then(open)
    cy.contains('button', 'Finish my order').should('be.enabled')
    cy.get('input[placeholder="you@example.com"]').clear()
    cy.get('input[placeholder="you@example.com"]').type('buyer@example.com')
    cy.then(() => {
      works = true
    })
    cy.contains('button', 'Finish my order').click()
    cy.wait('@order').its('request.body.txHash').should('eq', HASH)
    cy.wrap(null).should(() => {
      expect(setEnabled).to.have.been.calledWith(false)
      expect(account.sendTransaction).to.have.callCount(1)
    })
  })

  it('lets them pay again when the network turned the payment down', () => {
    const order = cy.spy()
    cy.intercept('POST', ROUTE, order)
    confirmPayment = async () => {
      throw new TransactionRevertedError()
    }
    cy.then(open)
    buy()
    cy.contains('The network turned this down').should('exist')
    cy.contains('button', /^Buy/).should('be.enabled').click()
    cy.wrap(null).should(() => {
      expect(account.sendTransaction).to.have.callCount(2)
      expect(order).to.have.callCount(0)
    })
  })

  it('sends a free order without a payment, and says what went wrong', () => {
    const answers = [
      { statusCode: 409, body: { message: 'You already ordered this today.' } },
      { success: true },
    ]
    cy.intercept('POST', ROUTE, (req) => req.reply(answers.shift()!)).as('order')
    cy.then(() => {
      listing = { ...listing, price: '0', currency: 'USDC' }
    })
    cy.then(open)
    cy.get('#listing-price').should('have.text', 'Free')
    cy.contains('10% fee').should('not.exist')
    cy.contains('You need USDC').should('not.exist')
    cy.get('input[placeholder="you@example.com"]').type('buyer@example.com')
    cy.contains('button', 'Get it free').click()
    cy.wait('@order').its('request.body').should('include', { txHash: 'none', listingId: 1 })
    cy.contains('You already ordered this today.').should('exist')
    cy.contains('button', 'Get it free').should('be.enabled').click()
    cy.contains('Order sent. A confirmation email is on its way.').should('exist')
    cy.wrap(null).should(() => {
      expect(setEnabled).to.have.been.calledWith(false)
      expect(account.sendTransaction).to.have.callCount(0)
    })
  })

  it('tells a payment that was turned down from one it could not check', async () => {
    const payment = { transactionHash: HASH } as any
    await ListingPayment.confirmPayment(payment, async () => ({ status: 'success' }))
    await ListingPayment.confirmPayment(payment, async () => {
      throw new Error('timed out')
    })
    let error: unknown
    await ListingPayment.confirmPayment(payment, async () => ({ status: 'reverted' })).catch(
      (err) => {
        error = err
      }
    )
    expect(error).to.be.instanceOf(TransactionRevertedError)
  })
})
