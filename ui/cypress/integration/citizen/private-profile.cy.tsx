import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { citizenRow } from '@/cypress/mock/citizenRow'
import { mockModule } from '@/cypress/mock/mockModule'
import { ReactNode, useCallback, useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { labelPlaceholderRows } from '@/lib/citizen/privateProfile/shared'
import { citizenRowToNFT } from '@/lib/tableland/convertRow'
import type CitizenAccessComponent from '@/components/citizen/CitizenAccess'
import type CitizenSettingsComponent from '@/components/citizen/CitizenSettings'
import type EditProfileComponent from '@/components/citizen/EditProfile'
import '../../../styles/globals.css'

/** A citizen whose profile is stored privately, on the same edit and settings pages as everyone. */

mockModule(require.resolve('@/lib/onboarding/citizenProfile'), {
  ...require('@/lib/onboarding/citizenProfile'),
  waitForPrivyAccessToken: async () => 'token',
})
// The providers above already loaded the client with the real token. Load it again.
delete require.cache[require.resolve('@/lib/citizen/privateProfile/client')]
// The real hook needs a connected wallet. Everything it reads still goes over the network.
const client = require('@/lib/citizen/privateProfile/client')
mockModule(require.resolve('@/lib/citizen/privateProfile/client'), {
  ...client,
  useOwnProfileState: () => {
    const [own, setOwn] = useState<any>(null)
    const refresh = useCallback(() => client.readOwnProfile().then(setOwn), [])
    useEffect(() => void refresh(), [refresh])
    return { own, error: undefined, refresh }
  },
})
// Sign-in can't start in a component test, and these pages ask for it first.
mockModule(require.resolve('@/lib/privy/usePrivyAccount'), {
  usePrivyAccount: () => ({ ready: true, authenticated: true }),
})
const CitizenAccess: typeof CitizenAccessComponent =
  require('@/components/citizen/CitizenAccess').default
const EditProfile: typeof EditProfileComponent = require('@/components/citizen/EditProfile').default
const CitizenSettings: typeof CitizenSettingsComponent =
  require('@/components/citizen/CitizenSettings').default

/** Moves the mock citizen to where the provider puts someone whose citizenship ended. */
function Lapsed({ children }: { children: ReactNode }) {
  const value = useContext(CitizenContext)
  return (
    <CitizenContext.Provider
      value={{ ...value, citizen: undefined, expiredCitizen: value.citizen, isExpired: true }}
    >
      {children}
    </CitizenContext.Provider>
  )
}

const API = '/api/citizen/private-profile'
const stored = {
  tokenId: 271,
  name: 'Amélie Dupont',
  bio: 'Rocket engineer',
  city: 'Toulouse',
  discord: 'amelie',
  twitter: '',
  instagram: '',
  linkedin: '',
  website: '',
  email: 'amelie@example.com',
  isPublic: false,
  newsletter: true,
  image: '',
  createdAt: 1,
  updatedAt: 1,
}

describe('Private profile pages', () => {
  let own: any

  beforeEach(() => {
    cy.viewport(390, 844)
    cy.clearLocalStorage()
    own = { state: 'active', tokenId: 271, profile: stored }
    cy.intercept('GET', `${API}*`, (req) => req.reply(own))
    cy.intercept('PATCH', API, (req) => {
      own = { state: 'active', tokenId: 271, profile: { ...stored, ...req.body } }
      req.reply({ ...own, unsubscribeByLink: req.body.newsletter === false })
    }).as('save')
    cy.intercept('DELETE', API, (req) => {
      own = { state: 'erased', tokenId: 271 }
      req.reply(own)
    }).as('erase')
    // Where a public profile goes. None of it may be touched from here.
    for (const path of ['google/geocoder', 'ipfs/**', 'citizen/contact']) {
      cy.intercept(`/api/${path}`, cy.spy().as(path))
    }
  })
  afterEach(() => {
    for (const path of ['google/geocoder', 'ipfs/**', 'citizen/contact']) {
      cy.get(`@${path}`).should('not.have.been.called')
    }
  })

  const mount = (
    page: JSX.Element,
    { lapsed = false, row = { id: 271, name: 'MoonDAO Citizen', formId: '' } } = {}
  ) => {
    const [citizen] = labelPlaceholderRows([citizenRow(row)])
    const access = (
      <CitizenAccess signInTitle="Sign in" onClose={() => {}}>
        {page}
      </CitizenAccess>
    )
    cy.mountNextRouter('/citizen/settings')
    cy.mount(
      <TestnetProviders citizen={citizenRowToNFT(citizen as any)}>
        {lapsed ? <Lapsed>{access}</Lapsed> : access}
      </TestnetProviders>
    )
  }

  it('edits the stored profile without a transaction', () => {
    mount(<EditProfile />)
    cy.get('#citizen-name-input', { timeout: 15000 }).should('have.value', 'Amélie Dupont')
    cy.get('#citizen-location-input').should('have.value', 'Toulouse')
    cy.contains('Only you can see your profile.').should('be.visible')
    cy.contains('member map').should('not.exist')
    cy.get('#citizen-location-input').clear()
    cy.get('#citizen-location-input').type('Lyon')
    cy.get('#save-profile-button').click()
    cy.wait('@save').its('request.body').should('deep.include', {
      city: 'Lyon',
      name: 'Amélie Dupont',
      bio: 'Rocket engineer',
      email: 'amelie@example.com',
      newsletter: true,
      isPublic: false,
    })
    cy.contains('h1', 'Saved').should('be.visible')
  })

  it('lets someone who erased their profile start again', () => {
    own = { state: 'erased', tokenId: 271 }
    mount(<EditProfile />)
    cy.get('#citizen-name-input', { timeout: 15000 }).should('have.value', '')
    cy.get('#citizen-name-input').type('Amy')
    cy.get('#save-profile-button').click()
    cy.contains('Enter a valid email address.').should('be.visible')
    cy.get('#private-email-input').type('amy@example.com')
    cy.get('#save-profile-button').click()
    cy.wait('@save')
      .its('request.body')
      .should('deep.include', { name: 'Amy', email: 'amy@example.com', isPublic: false })
    cy.contains('h1', 'Saved').should('be.visible')
  })

  it('shows the profile, and says when leaving the newsletter is up to them', () => {
    mount(<CitizenSettings />)
    cy.contains('amelie@example.com', { timeout: 15000 }).should('be.visible')
    cy.get('button[aria-label="Show my profile publicly"]').click()
    cy.wait('@save').its('request.body.isPublic').should('equal', true)
    cy.get('button[aria-label="Show my profile publicly"]').should(
      'have.attr',
      'aria-checked',
      'true'
    )

    cy.get('button[aria-label="Newsletter"]').click()
    cy.wait('@save').its('request.body.newsletter').should('equal', false)
    cy.get('[data-testid="unsubscribe-by-link"]').should('contain', 'use the unsubscribe link')
  })

  it('asks before erasing, then says nothing is stored', () => {
    mount(<CitizenSettings />)
    cy.contains('button', 'Delete', { timeout: 15000 }).click()
    cy.contains('button', 'Keep my profile').should('be.focused')
    cy.contains('button', 'Delete permanently').click()
    cy.wait('@erase')
    cy.get('[data-testid="private-profile-empty"]').should('be.visible')
  })

  for (const [name, page] of [
    ['settings', <CitizenSettings key="settings" />],
    ['edit', <EditProfile key="edit" />],
  ] as const) {
    it(`lets someone whose citizenship ended take or delete their data from the ${name} page`, () => {
      mount(page, { lapsed: true })
      cy.contains('h1', 'Your citizenship has ended', { timeout: 15000 }).should('be.visible')
      cy.contains('button', 'Renew your citizenship').should('be.visible')
      cy.get('#citizen-name-input').should('not.exist')

      cy.intercept('GET', `${API}?download=1`, { tokenId: 271, name: stored.name }).as('download')
      cy.window().then((win) => cy.stub(win.HTMLAnchorElement.prototype, 'click').as('saveFile'))
      cy.contains('button', 'Download').click()
      cy.wait('@download')
      cy.get('@saveFile').should('have.been.calledOnce')

      cy.contains('button', 'Delete').click()
      cy.contains('button', 'Delete permanently').click()
      cy.wait('@erase')
      cy.get('[data-testid="private-profile-empty"]').should('be.visible')
    })
  }

  it('shows everyone else whose citizenship ended only how to renew', () => {
    mount(<CitizenSettings />, { lapsed: true, row: { id: 7, name: 'Ada', formId: 'nat_1' } })
    cy.contains('Nothing was deleted.', { timeout: 15000 }).should('be.visible')
    cy.contains('button', 'Delete').should('not.exist')
  })
})
