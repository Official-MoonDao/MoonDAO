import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { citizenNft } from '@/cypress/mock/citizenRow'
import { mockModule } from '@/cypress/mock/mockModule'
import type CitizenAccessComponent from '@/components/citizen/CitizenAccess'
import type EditProfileComponent from '@/components/citizen/EditProfile'
import '../../../styles/globals.css'

const update = { save: async (..._args: unknown[]): Promise<unknown> => ({ indexed: true }) }
const actual = require('@/lib/citizen/useUpdateCitizen')
mockModule(require.resolve('@/lib/citizen/useUpdateCitizen'), {
  updateErrorMessage: actual.updateErrorMessage,
  useUpdateCitizen: () => ({
    ready: true,
    saveProfile: (...args: unknown[]) => update.save(...args),
  }),
})
// Privy only reports ready with a real app id, which local runs do not have.
const { usePrivyAccount } = require('@/lib/privy/usePrivyAccount')
mockModule(require.resolve('@/lib/privy/usePrivyAccount'), {
  usePrivyAccount: () => ({ ...usePrivyAccount(), ready: true }),
})
const CitizenAccess: typeof CitizenAccessComponent =
  require('@/components/citizen/CitizenAccess').default
const EditProfile: typeof EditProfileComponent = require('@/components/citizen/EditProfile').default

function mountEdit(row: Record<string, unknown> | null = {}) {
  cy.mountNextRouter('/citizen/edit')
  cy.mount(
    <TestnetProviders citizen={row ? citizenNft(row) : false}>
      <CitizenAccess signInTitle="Sign in to edit your profile" onClose={() => {}}>
        <EditProfile />
      </CitizenAccess>
    </TestnetProviders>
  )
  if (row) cy.get('[data-testid="edit-profile"]', { timeout: 15000 }).should('be.visible')
}

const save = () => cy.get('#save-profile-button')

describe('<EditProfile />', () => {
  let saveProfile: any

  beforeEach(() => {
    cy.viewport(390, 844)
    cy.clearLocalStorage()
    saveProfile = cy.stub().as('saveProfile')
    saveProfile.resolves({ indexed: true })
    update.save = saveProfile
  })

  it('asks a new citizen to introduce themselves, and for nothing else', () => {
    mountEdit()
    cy.contains('h1', 'Introduce yourself').should('be.visible')
    cy.get('#citizen-name-input').should('have.value', 'Ada Lovelace')
    cy.get('#citizen-location-input').should('have.value', '')
    save().should('be.disabled')
    for (const gone of ['Delete', 'Public', 'Private', 'incomplete', 'portrait']) {
      cy.contains(gone).should('not.exist')
    }
    cy.get('input[type="email"]').should('not.exist')
    cy.contains('a', 'Open settings').should('have.attr', 'href', '/citizen/settings')
  })

  it('saves only what was filled in, then points to the dashboard', () => {
    mountEdit()
    cy.get('#citizen-bio-input').type('I write programs for engines.')
    cy.get('#citizen-location-input').type('London')
    cy.get('#citizen-twitter-input').type('@ada')
    save().click()
    cy.get('@saveProfile').should('have.been.calledOnceWith', {
      description: 'I write programs for engines.',
      location: 'London',
      twitter: 'https://x.com/ada',
    })
    cy.contains('h1', 'Nice to meet you, Ada').should('be.visible')
    cy.contains('button', 'Go to your dashboard').should('be.visible')
  })

  it('saves when Enter is pressed in a field', () => {
    mountEdit()
    cy.get('#citizen-location-input').type('London{enter}')
    cy.get('@saveProfile').should('have.been.calledOnce')
    cy.contains('h1', 'Saved').should('be.visible')
  })

  it('takes the citizen to the field that needs fixing', () => {
    mountEdit()
    cy.get('#citizen-website-input').type('my website')
    save().click()
    cy.contains('Enter a web address, like example.com.').should('be.visible')
    cy.get('#citizen-website-input').should('be.focused').clear()
    cy.contains('Enter a web address').should('not.exist')

    cy.get('#citizen-name-input').clear()
    save().click()
    cy.contains('Add your name to continue.').should('be.visible')
    cy.get('#citizen-name-input').should('be.focused')
    cy.get('@saveProfile').should('not.have.been.called')
  })

  it('keeps everything typed when a save fails', () => {
    saveProfile.onFirstCall().rejects(new Error('User rejected the request'))
    mountEdit()
    cy.get('#citizen-bio-input').type('Still here')
    save().click()
    cy.contains('You closed the request, so nothing was saved.').should('be.visible')
    cy.get('#citizen-bio-input').should('have.value', 'Still here')
    save().click()
    cy.contains('h1', 'Saved').should('be.visible')
  })

  it('shows a filled-in profile ready to edit', () => {
    mountEdit({
      description: 'Engineer',
      location: '{"lat":51.5,"lng":-0.1,"name":"London, UK"}',
      twitter: 'https://twitter.com/ada',
    })
    cy.contains('h1', 'Edit your profile').should('be.visible')
    cy.get('#citizen-location-input').should('have.value', 'London, UK')
    cy.get('#citizen-twitter-input').should('have.value', 'ada').clear()
    save().click()
    cy.get('@saveProfile').should('have.been.calledOnceWith', { twitter: '' })
  })

  it('makes a deleted profile visible again once it is filled in', () => {
    mountEdit({ name: '', view: '', formId: '' })
    cy.get('#citizen-name-input').type('Ada')
    save().click()
    cy.get('@saveProfile').should('have.been.calledOnceWith', { name: 'Ada', view: 'public' })
  })

  it('offers sign-in to anyone signed out', () => {
    mountEdit(null)
    cy.contains('h1', 'Sign in to edit your profile', { timeout: 15000 }).should('be.visible')
    cy.get('[data-testid="edit-profile"]').should('not.exist')
  })
})
