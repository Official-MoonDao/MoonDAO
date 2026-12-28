import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { useState } from 'react'
import { arbitrum } from '@/lib/rpc/chains'
import { FundOnrampModal } from '@/components/onramp/FundOnrampModal'
import '../../../styles/globals.css'

const ADDRESS = '0x1234567890123456789012345678901234567890'

function Harness({ onExit, ...props }: Partial<React.ComponentProps<typeof FundOnrampModal>>) {
  const [enabled, setEnabled] = useState(false)
  return (
    <TestnetProviders>
      <button data-testid="opener" onClick={() => setEnabled(true)}>
        Pay
      </button>
      <div style={{ height: 3000 }} />
      <FundOnrampModal
        enabled={enabled}
        setEnabled={setEnabled}
        address={ADDRESS}
        selectedChain={arbitrum}
        ethAmount={0.02}
        context="citizen"
        onExit={onExit}
        {...props}
      />
    </TestnetProviders>
  )
}

const dialog = () => cy.get('#fund-onramp-modal [role="dialog"]')

describe('<FundOnrampModal />', () => {
  beforeEach(() => {
    window.localStorage.clear()
    cy.mountNextRouter('/')
    cy.intercept('GET', '/api/coinbase/region', { isUS: false, country: 'FR', state: null })
    cy.intercept('GET', '/api/coinbase/eth-price', { price: 3000 })
  })

  it('opens with focus inside and the page behind locked', () => {
    cy.mount(<Harness title="Join MoonDAO" summary="Citizenship, 1 year" />)
    cy.get('#fund-onramp-modal').should('not.exist')
    cy.get('[data-testid="opener"]').click()

    dialog().should('be.visible').and('have.attr', 'aria-label', 'Join MoonDAO')
    dialog().should('contain', 'Citizenship, 1 year')
    cy.get('body').should('have.css', 'overflow', 'hidden')
    dialog().then(($dialog) => {
      expect($dialog[0].contains(document.activeElement)).to.equal(true)
    })
  })

  it('closes with Esc, unlocks the page and returns focus', () => {
    const onExit = cy.stub().as('onExit')
    cy.mount(<Harness onExit={onExit} />)
    cy.get('[data-testid="opener"]').click()
    cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')

    dialog().trigger('keydown', { key: 'Escape', force: true })
    cy.get('#fund-onramp-modal').should('not.exist')
    cy.get('@onExit').should('have.been.calledOnce')
    cy.get('body').should('not.have.css', 'overflow', 'hidden')
    cy.get('[data-testid="opener"]').should('have.focus')
  })

  it('closes from the button and from outside, and opens afresh each time', () => {
    const onExit = cy.stub().as('onExit')
    cy.mount(<Harness onExit={onExit} />)
    cy.get('[data-testid="opener"]').click()
    cy.get('[data-testid="onramp-other-ways"]').click()
    cy.get('[data-testid="onramp-select-moonpay"]').click()
    cy.get('[data-testid="moonpay-onramp-submit-button"]').should('be.visible')
    cy.get('[data-testid="fund-onramp-close"]').click()
    cy.get('#fund-onramp-modal').should('not.exist')

    cy.get('[data-testid="opener"]').click()
    cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')
    cy.get('body').click(5, 5)
    cy.get('#fund-onramp-modal').should('not.exist')
    cy.get('@onExit').should('have.been.calledTwice')
  })

  it('keeps what resumes a card payment on a dismissal, and forgets it on the button', () => {
    const key = 'moondao.onrampReturnIntent'
    const stored = () => window.localStorage.getItem(key)
    cy.mount(<Harness onExit={cy.stub()} />)
    cy.get('[data-testid="opener"]').click()
    cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')
    cy.then(() => window.localStorage.setItem(key, '{}'))

    dialog().trigger('keydown', { key: 'Escape', force: true })
    cy.get('#fund-onramp-modal').should('not.exist')
    cy.then(() => expect(stored()).to.equal('{}'))

    cy.get('[data-testid="opener"]').click()
    cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')
    cy.get('[data-testid="fund-onramp-close"]').click()
    cy.get('#fund-onramp-modal').should('not.exist')
    cy.then(() => expect(stored()).to.equal(null))
  })

  it('keeps keyboard focus inside', () => {
    cy.mount(<Harness />)
    cy.get('[data-testid="opener"]').click()
    cy.get('[data-testid="onramp-other-ways"]').should('be.visible')
    cy.get('#fund-onramp-modal > [tabindex="0"]').last().focus()
    cy.get('[data-testid="fund-onramp-close"]').should('have.focus')
    cy.get('#fund-onramp-modal > [tabindex="0"]').first().focus()
    cy.get('[data-testid="onramp-other-ways"]').should('have.focus')
  })

  it('is a full-width sheet at the bottom of a phone', () => {
    cy.viewport(360, 740)
    cy.mount(<Harness summary="Citizenship, 1 year" />)
    cy.get('[data-testid="opener"]').click()
    cy.get('[data-testid="card-onramp-submit-button"]').should('be.visible')
    dialog().should(($dialog) => {
      const box = $dialog[0].getBoundingClientRect()
      expect(box.width).to.equal(360)
      expect(Math.round(box.bottom)).to.equal(740)
      expect($dialog[0].scrollWidth).to.equal($dialog[0].clientWidth)
    })
    dialog()
      .find('button:visible')
      .each(($button) => {
        expect($button[0].getBoundingClientRect().height, $button.text()).to.be.at.least(44)
      })
  })
})
