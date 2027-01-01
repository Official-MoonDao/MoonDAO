import { arbitrum } from '@/lib/rpc/chains'
import SiteToaster from '@/components/layout/SiteToaster'
import TestnetProviders from '../../mock/TestnetProviders'
import { mockModule } from '../../mock/mockModule'
import { interceptRpc } from '../../mock/rpc'

mockModule(require.resolve('@/lib/deprize/quote'), {
  ...require('@/lib/deprize/quote'),
  quoteQtyForBudget: async () => 10n ** 17n,
})
mockModule(require.resolve('@/lib/deprize/useDePrizeChainGuard'), {
  useDePrizeChainGuard: () => ({
    wrongNetwork: false,
    chainLabel: 'Arbitrum',
    switching: false,
    switchToChain: () => {},
    blockedByNetwork: () => false,
  }),
})
const BetModal = require('@/components/deprize/BetModal').default

const SIGNED_OUT = { statusCode: 401, body: '"Unauthorized"' }
const ALLOWED = { body: { allowed: true, reason: 'ok' } }

const mount = () =>
  cy.mount(
    <TestnetProviders>
      <BetModal
        deprizeId={1}
        outcomeIndex={0}
        teamName="Blue Ghost"
        numOutcomes={7}
        mintAddress="0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765"
        marketAddress="0x8dD77065A0934F3Cea5c7b8d58e9F5A966B1Da2d"
        chain={arbitrum}
        account={{ address: '0x1234567890123456789012345678901234567890' }}
        spendableEth={1}
        initialAmountEth="0.001"
        onClose={() => {}}
        onDone={() => {}}
      />
      {/* The page's layout shows these messages. */}
      <SiteToaster />
    </TestnetProviders>
  )

const acceptTerms = () =>
  cy.get('input[type="checkbox"]').each((box) => {
    cy.wrap(box).check({ force: true })
  })

describe('Betting after the sign-in has ended', () => {
  beforeEach(() => {
    cy.mountNextRouter('/')
    cy.intercept('**/api/**', { body: {} })
    cy.intercept({ hostname: 'auth.privy.io' }, { forceNetworkError: true })
    interceptRpc()
    cy.intercept('GET', '/api/deprize/eligibility*', ALLOWED)
    cy.intercept('POST', '/api/deprize/accept-terms', { body: { ok: true } })
  })

  it('asks for a new sign-in, and checks again once that is done', () => {
    let signedIn = false
    cy.intercept('GET', '/api/deprize/eligibility*', (req) =>
      req.reply(signedIn ? ALLOWED : SIGNED_OUT)
    )
    mount()
    cy.contains('You’ve been signed out').should('be.visible')
    cy.contains('temporarily unavailable').should('not.exist')
    cy.then(() => {
      signedIn = true
    })
    cy.contains('button', 'Check again').click()
    cy.get('input[type="number"]').should('exist')
    cy.contains('You’ve been signed out').should('not.exist')
  })

  it('says so when the terms cannot be saved', () => {
    cy.intercept('POST', '/api/deprize/accept-terms', SIGNED_OUT)
    mount()
    acceptTerms()
    cy.contains('[role="alert"]', 'You’ve been signed out').should('exist')
  })

  it('says so when the bet itself is refused', () => {
    cy.intercept('POST', '/api/deprize/permit', SIGNED_OUT).as('permit')
    mount()
    acceptTerms()
    cy.contains('button', /^Bet /).should('be.enabled').click()
    cy.wait('@permit')
    cy.contains('You’ve been signed out').should('exist')
  })
})
