import MissionContributeModal from '@/components/mission/MissionContributeModal'
import TestnetProviders from '../../mock/TestnetProviders'
import { interceptRpc } from '../../mock/rpc'

const ADDRESS = '0x1234567890123456789012345678901234567890'

describe('Contributing inside another app', () => {
  beforeEach(() => {
    cy.mountNextRouter('/mission/1')
    cy.intercept('**/api/**', { body: {} })
    interceptRpc()
    cy.intercept({ hostname: 'auth.privy.io' }, { forceNetworkError: true })
  })

  const open = () =>
    cy.mount(
      <TestnetProviders>
        <MissionContributeModal
          mission={{ id: 1, projectId: 7, metadata: { name: 'Test mission' } }}
          token={{ tokenSymbol: 'TEST' }}
          modalEnabled
          setModalEnabled={() => {}}
          primaryTerminalAddress={ADDRESS}
          ruleset={[{ weight: 10n ** 21n }, { reservedPercent: 0n }] as any}
          usdInput="100"
          setUsdInput={() => {}}
        />
      </TestnetProviders>
    )

  it('asks visitors to switch to Safari or Chrome before they pay', () => {
    const original = window.navigator.userAgent
    const setUserAgent = (value: string) =>
      Object.defineProperty(window.navigator, 'userAgent', { value, configurable: true })
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Instagram 360.0.0.30.109')
    open()
    cy.get('[data-testid="in-app-browser-notice"]').should('contain', 'Open this page in Safari')
    cy.then(() => setUserAgent(original))
  })

  it('shows nothing extra in a regular browser', () => {
    open()
    cy.contains('Contribute to Mission').should('be.visible')
    cy.get('[data-testid="in-app-browser-notice"]').should('not.exist')
  })
})
