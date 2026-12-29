import { mockModule } from '@/cypress/mock/mockModule'
import CountryStep from '@/components/onboarding/CountryStep'
import type CitizenPage from '@/pages/citizen/index'
import '../../../styles/globals.css'

/** Which signup a visitor gets on /citizen. The signup itself has its own spec. */

let mode: string | null = null
let flag = true
const stated: (string | null)[] = []

mockModule(require.resolve('@/lib/geo/useCitizenSignupMode'), {
  default: (country: string | null) => {
    stated.push(country)
    return mode
  },
})
mockModule(require.resolve('@/lib/citizen/privateProfile/shared'), {
  ...require('@/lib/citizen/privateProfile/shared'),
  europeSignupFlag: () => flag,
})
mockModule(require.resolve('@/components/onboarding/CreateCitizen'), {
  default: ({ selectedChain, onClose, ...props }: any) => (
    <pre data-testid="signup">{JSON.stringify(props)}</pre>
  ),
})
const Page: typeof CitizenPage = require('@/pages/citizen/index').default

const mountPage = (query: Record<string, string> = {}) => {
  cy.mountNextRouter('/citizen')
  cy.then(() => {
    const router = require('next/router')
    const value = router.useRouter()
    router.useRouter.returns({ ...value, query, isReady: true })
  })
  cy.then(() => cy.mount(<Page {...({} as any)} />))
}
const signupProps = () => cy.get('[data-testid="signup"]').then((el) => JSON.parse(el.text()))

describe('Citizen signup by region', () => {
  beforeEach(() => {
    cy.viewport(390, 844)
    mode = null
    flag = true
    stated.length = 0
  })

  it('shows no form until the region is known, because the regular one saves to other places', () => {
    mountPage()
    cy.get('[role="status"][aria-label="Loading"]').should('be.visible')
    cy.get('[data-testid="signup"]').should('not.exist')
  })

  it('holds payment on the regular form instead while Europe is closed', () => {
    flag = false
    mountPage()
    signupProps().should('deep.include', { isPrivate: false, holdPayment: true })
  })

  it('keeps invites and free months out of the private signup, and says so', () => {
    mode = 'private'
    mountPage({ freeMint: 'true' })
    signupProps().should('deep.include', {
      isPrivate: true,
      freeMintProp: false,
      inviteUnavailable: true,
      holdPayment: false,
    })
  })

  it('shows the notice where signup is closed', () => {
    mode = 'restricted'
    mountPage()
    cy.contains('GDPR').should('be.visible')
    cy.get('[data-testid="signup"]').should('not.exist')
  })

  it('asks for the country when it is unknown, then uses the answer', () => {
    mode = 'ask'
    mountPage()
    cy.get('#signup-country-continue').should('be.disabled')
    cy.get('#signup-country').select('France')
    cy.get('#signup-country-continue').click()
    cy.wrap(stated).should('include', 'FR')
  })

  it('offers every country by name', () => {
    cy.mountNextRouter('/citizen')
    cy.mount(<CountryStep onSelect={() => {}} onClose={() => {}} />)
    cy.get('#signup-country option').should('have.length.greaterThan', 200)
    cy.get('#signup-country').should('contain', 'Germany')
  })
})
