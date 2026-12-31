import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { mockModule, settlePrivyButton } from '@/cypress/mock/mockModule'
import * as AutoSwap from '@/lib/onramp/autoSwapUsdcToEth'
import { arbitrum } from '@/lib/rpc/chains'
import * as WalletHooks from '@/lib/wallet/hooks'
import type { FundOnramp as FundOnrampComponent } from '@/components/onramp/FundOnramp'
import '../../../styles/globals.css'

const card = {
  deposit: (): Promise<{ status: string }> => new Promise(() => {}),
  readBalance: async () => 0,
  autoSwap: false,
  accessToken: async (): Promise<string | null> => null,
}
mockModule(require.resolve('@/lib/privy/hooks/useCardDeposit'), {
  useCardDeposit: () => () => card.deposit(),
})
mockModule(require.resolve('@/lib/onramp/autoSwapUsdcToEth'), {
  ...AutoSwap,
  canAutoSwapUsdcToEth: () => card.autoSwap,
  readArbitrumUsdcBalance: () => card.readBalance(),
})
mockModule(require.resolve('@/lib/wallet/hooks'), {
  ...WalletHooks,
  getAccessToken: () => card.accessToken(),
})
const FundOnramp: typeof FundOnrampComponent = require('@/components/onramp/FundOnramp').FundOnramp

const ADDRESS = '0x1234567890123456789012345678901234567890'
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

function deferred<T = void>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function mockBrowser(userAgent: string, nativeApplePay = false) {
  Object.defineProperty(window.navigator, 'userAgent', { value: userAgent, configurable: true })
  if (nativeApplePay) (window as any).ApplePaySession = { canMakePayments: () => true }
  else delete (window as any).ApplePaySession
}

function mountFundOnramp(props: Partial<React.ComponentProps<typeof FundOnramp>> = {}) {
  cy.mount(
    <TestnetProviders>
      <FundOnramp address={ADDRESS} selectedChain={arbitrum} ethAmount={0.02} {...props} />
    </TestnetProviders>
  )
}

describe('<FundOnramp />', () => {
  const originalUserAgent = window.navigator.userAgent

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    mockBrowser(DESKTOP_CHROME)
    cy.mountNextRouter('/')
    cy.intercept('GET', '/api/coinbase/region', { isUS: false, country: 'FR', state: null }).as(
      'region'
    )
    cy.intercept('GET', '/api/coinbase/eth-price', { price: 3000 }).as('ethPrice')
    cy.intercept('POST', '/api/coinbase/session-token', {
      fixture: 'coinbase/session-token.json',
    }).as('sessionToken')
    cy.intercept('POST', '/api/coinbase/buy-quote', { fixture: 'coinbase/buy-quote.json' }).as(
      'buyQuote'
    )
  })

  after(() => mockBrowser(originalUserAgent))

  it('shows a placeholder until the default is known, then only that provider', () => {
    const region = deferred()
    cy.intercept('GET', '/api/coinbase/region', async (req) => {
      await region.promise
      req.reply({ isUS: false, country: 'FR', state: null })
    })
    mountFundOnramp()

    cy.get('[data-testid="onramp-skeleton"]').should('be.visible')
    cy.get('[data-testid="card-onramp-content"]').should('not.exist')
    cy.get('[data-testid="onramp-provider-select"]').should('not.exist')
    cy.get('[data-testid="fund-onramp"]')
      .invoke('outerHeight')
      .then((placeholderHeight) => {
        region.resolve()
        cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')
        cy.get('[data-testid="onramp-skeleton"]').should('not.exist')
        cy.get('[data-testid="fund-onramp"]')
          .invoke('outerHeight')
          .should((height) => {
            expect(Math.abs(Number(height) - Number(placeholderHeight))).to.be.lessThan(4)
          })
      })
  })

  it('leads with the price in dollars and keeps jargon off the default screen', () => {
    mountFundOnramp({ summary: 'Citizenship, 1 year' })

    cy.get('[data-testid="onramp-amount"]').should('contain', 'US$')
    cy.get('[data-testid="onramp-summary"]').should('have.text', 'Citizenship, 1 year')
    cy.contains('h2', 'Complete your payment').should('be.visible')
    cy.get('[data-testid="fund-onramp"]').then(($panel) => {
      const text = $panel[0].innerText
      expect(text).not.to.match(/\b(ETH|USDC|gas|mint|wallet|onramp|Arbitrum)\b/i)
    })
  })

  it('lists the other ways to pay on request and switches to the one picked', () => {
    const onProviderChange = cy.stub().as('onProviderChange')
    mountFundOnramp({ onProviderChange })

    cy.get('[data-testid="card-onramp-content"]').should('be.visible')
    cy.get('[data-testid="onramp-select-moonpay"]').should('not.be.visible')
    cy.get('[data-testid="onramp-other-ways"]').should('have.attr', 'aria-expanded', 'false')
    cy.get('[data-testid="onramp-other-ways"]').click()
    cy.get('[data-testid="onramp-other-ways"]').should('have.attr', 'aria-expanded', 'true')
    cy.get('[data-testid="onramp-select-card"]').should('not.exist')
    cy.get('[data-testid="onramp-select-coinbase"]').should('contain', 'Coinbase account')

    cy.get('[data-testid="onramp-select-moonpay"]').should('be.visible').click()
    cy.get('[data-testid="moonpay-onramp-submit-button"]').should('be.visible')
    cy.get('[data-testid="card-onramp-content"]').should('not.exist')
    cy.get('[data-testid="onramp-other-ways"]').should('have.attr', 'aria-expanded', 'false')
    cy.get('@onProviderChange').should('have.been.calledWith', 'moonpay')

    cy.get('[data-testid="onramp-other-ways"]').click()
    cy.get('[data-testid="onramp-select-coinbase"]').click()
    cy.get('[data-testid="cbonramp-submit-button"]').should('contain', 'Continue to Coinbase')
    cy.contains('sign in to your Coinbase account').should('be.visible')
  })

  it('offers Apple Pay and a Coinbase account separately to US desktop buyers', () => {
    cy.intercept('GET', '/api/coinbase/region', { isUS: true, country: 'US', state: 'NY' })
    mountFundOnramp({ defaultProvider: 'card' })

    cy.get('[data-testid="card-onramp-content"]').should('contain', 'Social Security number')
    cy.get('[data-testid="onramp-other-ways"]').click()
    cy.get('[data-testid="onramp-select-coinbase"]').should('contain', 'Apple Pay')
    cy.get('[data-testid="onramp-select-coinbase-account"]').click()
    cy.get('[data-testid="cbonramp-submit-button"]').should('be.enabled')
    cy.get('[data-testid="onramp-amount"]').should('contain', '$')
    cy.get('[data-testid="onramp-other-ways"]').click()
    cy.get('[data-testid="onramp-select-coinbase"]').click()
    cy.contains('Verify your details').should('be.visible')
  })

  it('opens on Apple Pay for US iPhone buyers', () => {
    mockBrowser(IPHONE_SAFARI, true)
    cy.intercept('GET', '/api/coinbase/region', { isUS: true, country: 'US', state: 'CA' })
    mountFundOnramp()

    cy.contains('Verify your details').should('be.visible')
    cy.contains('Payment is handled by Coinbase').should('exist')
    cy.get('[data-testid="onramp-other-ways"]').click()
    cy.get('[data-testid="onramp-select-card"]').should('be.visible')
  })

  it('keeps the provider the buyer picked when the default arrives late', () => {
    cy.clock()
    const region = deferred()
    cy.intercept('GET', '/api/coinbase/region', async (req) => {
      await region.promise
      req.reply({ isUS: true, country: 'US', state: 'CA' })
    }).as('lateRegion')
    mountFundOnramp()

    cy.get('[data-testid="onramp-skeleton"]').should('exist')
    cy.tick(8000)
    cy.get('[data-testid="onramp-other-ways"]').click()
    cy.get('[data-testid="onramp-select-moonpay"]').click()
    cy.get('[data-testid="moonpay-onramp-submit-button"]')
      .should('be.visible')
      .then(() => region.resolve())
    cy.wait('@lateRegion')
    cy.tick(1000)
    cy.get('[data-testid="moonpay-onramp-submit-button"]').should('be.visible')
    cy.contains('Verify your details').should('not.exist')
  })

  it('goes pending on click and keeps the provider while checkout opens', () => {
    const opening = deferred()
    const onMoonPayBeforeOpen = cy.stub().as('beforeOpen')
    onMoonPayBeforeOpen.returns(opening.promise)
    mountFundOnramp({ onMoonPayBeforeOpen })

    cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')
    settlePrivyButton()
    cy.get('[data-testid="card-onramp-submit-button"]')
      .should('be.enabled')
      .then(($button) => {
        $button[0].click()
        // No retrying: the change has to be there as soon as the click returns.
        expect($button[0]).to.have.property('disabled', true)
        expect($button[0].innerText).to.contain('Opening payment')
      })
    cy.get('@beforeOpen').should('have.been.calledOnce')
    cy.get('[data-testid="card-onramp-content"]').should('be.visible')
  })

  it('explains a failure in plain words and lets the buyer retry in one click', () => {
    const onMoonPayBeforeOpen = cy.stub().as('beforeOpen')
    onMoonPayBeforeOpen.rejects(new Error('PRIVY_INTERNAL_500: session bootstrap failed'))
    mountFundOnramp({ onMoonPayBeforeOpen })

    cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')
    settlePrivyButton()
    cy.get('[data-testid="card-onramp-submit-button"]').click()
    cy.get('[data-testid="onramp-error"]')
      .should('be.visible')
      .and('contain', 'You haven’t been charged')
      .and('not.contain', 'PRIVY_INTERNAL_500')
    cy.get('[data-testid="onramp-other-ways"]').should('be.visible')
    cy.get('[data-testid="card-onramp-submit-button"]')
      .should('be.enabled')
      .and('contain', 'Try again')
      .click()
    cy.get('@beforeOpen').should('have.been.calledTwice')
  })

  it('asks for an amount in dollars when topping up', () => {
    mountFundOnramp({ ethAmount: 0, allowAmountInput: true })

    cy.contains('h2', 'Add funds').should('be.visible')
    cy.get('[data-testid="card-onramp-submit-button"]').should('be.disabled')
    cy.get('[data-testid="card-onramp-amount-input"]').type('25')
    cy.get('[data-testid="card-onramp-submit-button"]').should('be.enabled')
  })

  it('has no close button unless the caller handles closing', () => {
    mountFundOnramp()
    cy.get('[data-testid="card-onramp-content"]').should('be.visible')
    cy.get('[data-testid="fund-onramp-close"]').should('not.exist')

    const onExit = cy.stub().as('onExit')
    mountFundOnramp({ onExit })
    cy.get('[data-testid="fund-onramp-close"]').click()
    cy.get('@onExit').should('have.been.calledOnce')
  })

  describe('after paying by card', () => {
    beforeEach(() => {
      card.deposit = async () => ({ status: 'confirmed' })
      card.readBalance = async () => 0
      card.autoSwap = true
    })
    afterEach(() => {
      card.autoSwap = false
    })

    const pay = () => {
      cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')
      settlePrivyButton()
      cy.get('[data-testid="card-onramp-submit-button"]').click()
    }

    it('says to keep the page open, and warns instead of blocking when closing', () => {
      const onExit = cy.stub().as('onExit')
      mountFundOnramp({ onExit, checkBalanceSufficient: () => Promise.resolve(false) })

      pay()
      cy.get('[data-testid="onramp-status"]')
        .should('contain', 'Payment received. Finishing up.')
        .and('contain', 'keep this page open')
      cy.get('[data-testid="onramp-provider-select"]').should('not.exist')

      cy.get('[data-testid="fund-onramp-close"]').click()
      cy.get('[data-testid="onramp-close-warning"]').should('be.visible')
      cy.get('@onExit').should('not.have.been.called')
      cy.contains('button', 'Keep waiting').should('have.focus')
      cy.contains('button', 'Keep waiting').click()
      cy.get('[data-testid="onramp-status"]').should('be.visible')

      cy.get('[data-testid="fund-onramp-close"]').click()
      cy.contains('button', 'Close anyway').click()
      cy.get('@onExit').should('have.been.calledOnce')
    })

    const storedIntent = () => window.localStorage.getItem('moondao.onrampReturnIntent')

    it('forgets the checkout when the buyer chooses to close anyway', () => {
      mountFundOnramp({
        onExit: cy.stub().as('onExit'),
        checkBalanceSufficient: () => Promise.resolve(false),
      })

      pay()
      cy.get('[data-testid="onramp-status"]').should('contain', 'keep this page open')
      cy.then(() => window.localStorage.setItem('moondao.onrampReturnIntent', '{}'))
      cy.get('[data-testid="fund-onramp-close"]').click()
      cy.then(() => expect(storedIntent()).to.equal('{}'))
      cy.contains('button', 'Close anyway').click()
      cy.then(() => expect(storedIntent()).to.equal(null))
    })

    it('keeps what resumes a late payment when its screen is closed', () => {
      const onExit = cy.stub().as('onExit')
      mountFundOnramp({
        onExit,
        checkBalanceSufficient: () => Promise.resolve(false),
        pollMaxMinutes: 0,
      })

      pay()
      cy.contains('Your payment hasn’t arrived yet').should('be.visible')
      cy.get('[data-testid="onramp-other-ways"]').should('not.exist')
      cy.then(() => window.localStorage.setItem('moondao.onrampReturnIntent', '{}'))
      cy.get('[data-testid="fund-onramp-close"]').click()
      cy.get('[data-testid="onramp-close-warning"]').should('not.exist')
      cy.get('@onExit').should('have.been.calledOnce')
      cy.then(() => expect(storedIntent()).to.equal('{}'))
    })

    it('says it is safe to close when nothing is left for the page to do', () => {
      card.autoSwap = false
      const onExit = cy.stub().as('onExit')
      mountFundOnramp({ onExit, checkBalanceSufficient: () => Promise.resolve(false) })

      pay()
      cy.get('[data-testid="onramp-status"]').should('contain', 'You can close this page')
      cy.get('[data-testid="fund-onramp-close"]').click()
      cy.get('@onExit').should('have.been.calledOnce')
    })

    it('does not claim the payment arrived when that is unknown', () => {
      card.deposit = async () => ({ status: 'submitted' })
      mountFundOnramp({ checkBalanceSufficient: () => Promise.resolve(false) })

      pay()
      cy.get('[data-testid="onramp-status"]')
        .should('contain', 'Waiting for your payment to arrive')
        .and('not.contain', 'Payment received')
    })

    it('says the money is safe and offers the last step again when it fails', () => {
      let reads = 0
      card.readBalance = async () => (reads++ === 0 ? 0 : 70)
      mountFundOnramp({ checkBalanceSufficient: () => Promise.resolve(false) })

      pay()
      cy.get('[data-testid="onramp-status"]', { timeout: 8000 })
        .should('contain', 'One step left')
        .and('contain', 'Your money is safe')
      cy.contains('button', 'Try again').click()
      cy.get('[data-testid="onramp-status"]').should('contain', 'One step left')
      cy.then(() => expect(reads).to.be.greaterThan(2))
    })

    it('does not say nothing was charged when the payment could not be checked', () => {
      card.deposit = async () => {
        throw new Error('Could not confirm payment status yet.')
      }
      mountFundOnramp({ checkBalanceSufficient: () => Promise.resolve(false) })

      pay()
      cy.get('[data-testid="onramp-status"]').should(
        'contain',
        'Waiting for your payment to arrive'
      )
      cy.contains('You haven’t been charged').should('not.exist')
    })

    describe('converting what arrived', () => {
      let converted: boolean
      const requests: { idempotencyKey: string; amount: string }[] = []
      const answerInTurn = (...answers: any[]) =>
        cy
          .intercept('POST', '/api/privy/swap/execute', (req) => {
            requests.push(req.body)
            const answer = answers[Math.min(requests.length, answers.length) - 1]
            converted = answer.converts ?? false
            req.reply(answer.response)
          })
          .as('convert')
      const succeeds = {
        converts: true,
        response: { body: { actionId: 'two', status: 'succeeded' } },
      }

      beforeEach(() => {
        converted = false
        requests.length = 0
        let paid = false
        card.accessToken = async () => 'token'
        card.deposit = async () => {
          paid = true
          return { status: 'confirmed' }
        }
        card.readBalance = async () => (paid && !converted ? 70 : 0)
      })
      afterEach(() => {
        card.accessToken = async () => null
      })

      const mountUntilConverted = () =>
        mountFundOnramp({
          checkBalanceSufficient: async () => converted,
          onBalanceSufficient: cy.stub().as('paid'),
        })

      it('asks again with a new key after a refusal, which would only be repeated', () => {
        answerInTurn({ response: { body: { actionId: 'one', status: 'failed' } } }, succeeds)
        mountUntilConverted()

        pay()
        cy.contains('One step left', { timeout: 8000 }).should('be.visible')
        cy.contains('button', 'Try again').click()
        cy.get('@paid', { timeout: 8000 }).should('have.been.calledOnce')
        cy.then(() => {
          expect(requests).to.have.length(2)
          expect(requests[1].idempotencyKey).not.to.equal(requests[0].idempotencyKey)
          expect(storedIntent()).to.equal(null)
        })
      })

      it('repeats the same request when it is unknown whether the first went through', () => {
        answerInTurn(
          // It did go through: the USDC is gone by the time the buyer tries again.
          { converts: true, response: { statusCode: 504, body: { error: 'No answer' } } },
          succeeds
        )
        mountUntilConverted()

        pay()
        cy.contains('One step left', { timeout: 8000 }).should('be.visible')
        cy.contains('button', 'Try again').click()
        cy.get('@paid', { timeout: 8000 }).should('have.been.calledOnce')
        cy.then(() => {
          expect(requests).to.have.length(2)
          expect(requests[1]).to.deep.equal(requests[0])
        })
      })

      it('picks up where it was after a reload', () => {
        answerInTurn({ response: { statusCode: 504, body: { error: 'No answer' } } }, succeeds)
        mountUntilConverted()

        pay()
        cy.contains('One step left', { timeout: 8000 }).should('be.visible')
        cy.then(() => expect(JSON.parse(storedIntent()!).swap).to.have.property('idempotencyKey'))
        mountUntilConverted()
        cy.get('@paid', { timeout: 8000 }).should('have.been.calledOnce')
        cy.then(() => expect(requests[1]).to.deep.equal(requests[0]))
      })
    })
  })
})
