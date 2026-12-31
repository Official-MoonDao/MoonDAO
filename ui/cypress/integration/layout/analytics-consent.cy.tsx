import AnalyticsConsent from '@/components/analytics/AnalyticsConsent'

const country = (body: object, statusCode = 200) =>
  cy.intercept('GET', '/api/geo/country', { statusCode, body }).as('geo')

const stored = (value: string | null) =>
  cy.wrap(null).should(() => {
    expect(localStorage.getItem('cookie_consent')).to.eq(value)
  })

describe('<AnalyticsConsent />', () => {
  beforeEach(() => {
    cy.clearLocalStorage()
    cy.window().then((win: any) => {
      win.gtag = cy.stub().as('gtag')
    })
  })

  it('never shows anything', () => {
    country({ country: 'GB' })
    cy.mount(<AnalyticsConsent />)
    cy.wait('@geo')
    cy.get('[data-cy-root]').should('be.empty')
  })

  it('stays off and saves nothing outside the US', () => {
    country({ country: 'DE' })
    cy.mount(<AnalyticsConsent />)
    cy.wait('@geo')
    cy.get('@gtag').should('not.have.been.called')
    stored(null)
  })

  for (const code of ['US', 'PR', 'USA']) {
    it(`turns analytics on for ${code}`, () => {
      country({ country: code })
      cy.mount(<AnalyticsConsent />)
      cy.wait('@geo')
      cy.get('@gtag').should('have.been.calledWith', 'consent', 'update', {
        analytics_storage: 'granted',
      })
      stored('true')
    })
  }

  it('tries again once, then stays off, when the country is unknown', () => {
    country({ country: null })
    cy.mount(<AnalyticsConsent />)
    cy.wait('@geo')
    cy.wait('@geo')
    cy.get('@gtag').should('not.have.been.called')
    stored(null)
  })

  it('stays off when the lookup fails', () => {
    country({}, 500)
    cy.mount(<AnalyticsConsent />)
    cy.wait('@geo')
    cy.wait('@geo')
    stored(null)
  })

  it('works before the Google tag has loaded', () => {
    country({ country: 'US' })
    cy.window().then((win: any) => {
      delete win.gtag
    })
    cy.mount(<AnalyticsConsent />)
    cy.wait('@geo')
    stored('true')
  })

  it('ignores a damaged saved value', () => {
    country({ country: 'US' })
    cy.window().then((win) => {
      win.localStorage.setItem('cookie_consent', 'null')
    })
    cy.mount(<AnalyticsConsent />)
    cy.wait('@geo')
    stored('true')
  })

  for (const [value, storage] of [
    ['true', 'granted'],
    ['false', 'denied'],
  ]) {
    it(`keeps a saved choice (${storage}) without looking up the country`, () => {
      country({ country: 'US' })
      cy.window().then((win) => {
        win.localStorage.setItem('cookie_consent', value)
        win.addEventListener('md:consent-change', cy.stub().as('announced'))
      })
      cy.mount(<AnalyticsConsent />)
      cy.get('@gtag').should('have.been.calledWith', 'consent', 'update', {
        analytics_storage: storage,
      })
      stored(value)
      // Announcing it again would count the same page twice in the Meta Pixel.
      cy.get('@announced').should('not.have.been.called')
      cy.get('@geo.all').should('have.length', 0)
    })
  }
})
