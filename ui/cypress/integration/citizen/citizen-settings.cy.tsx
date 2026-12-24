import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { citizenNft, citizenRow } from '@/cypress/mock/citizenRow'
import { mockModule } from '@/cypress/mock/mockModule'
import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import type CitizenAccessComponent from '@/components/citizen/CitizenAccess'
import type CitizenSettingsComponent from '@/components/citizen/CitizenSettings'
import '../../../styles/globals.css'

type Fake = (...args: any[]) => Promise<any>
const fakes: Record<string, Fake> = {}
const call =
  (name: string): Fake =>
  (...args) =>
    fakes[name](...args)

let row = citizenRow()
const actual = require('@/lib/citizen/useUpdateCitizen')
mockModule(require.resolve('@/lib/citizen/useUpdateCitizen'), {
  ...actual,
  useUpdateCitizen: () => {
    const { updateCitizen } = useContext(CitizenContext)
    return {
      ready: true,
      updateColumns: async (columns: object, options?: { onConfirmed?: () => void }) => {
        await fakes.write(columns)
        options?.onConfirmed?.()
        row = { ...row, ...columns }
        updateCitizen(row)
        return { indexed: true }
      },
    }
  },
})
mockModule(require.resolve('@/lib/typeform/fetchEmail'), { default: call('fetchEmail') })
mockModule(require.resolve('@/lib/typeform/deleteResponse'), { default: call('deleteResponse') })
mockModule(require.resolve('@/lib/ipfs/unpin'), { unpinCitizenImage: call('unpin') })
const profile = require('@/lib/onboarding/citizenProfile')
mockModule(require.resolve('@/lib/onboarding/citizenProfile'), {
  ...profile,
  submitNativeCitizenProfile: call('newContact'),
  updateNativeCitizenEmail: call('changeEmail'),
})
const CitizenAccess: typeof CitizenAccessComponent =
  require('@/components/citizen/CitizenAccess').default
const CitizenSettings: typeof CitizenSettingsComponent =
  require('@/components/citizen/CitizenSettings').default

function mountSettings(values: Record<string, unknown> = {}) {
  row = citizenRow(values)
  cy.mountNextRouter('/citizen/settings')
  cy.mount(
    <TestnetProviders citizen={citizenNft(values)}>
      <CitizenAccess signInTitle="Sign in to open settings" onClose={() => {}}>
        <CitizenSettings />
      </CitizenAccess>
    </TestnetProviders>
  )
  cy.get('[data-testid="citizen-settings"]', { timeout: 15000 }).should('be.visible')
}

describe('<CitizenSettings />', () => {
  beforeEach(() => {
    cy.viewport(390, 844)
    cy.clearLocalStorage()
    const results = {
      write: undefined,
      fetchEmail: 'ada@example.com',
      deleteResponse: undefined,
      unpin: undefined,
      newContact: { contactId: 'nat_87654321' },
      changeEmail: undefined,
    }
    for (const [name, result] of Object.entries(results)) {
      const stub: any = cy.stub().as(name)
      stub.resolves(result)
      fakes[name] = stub
    }
  })

  const changeEmail = (to: string) => {
    cy.contains('ada@example.com').should('be.visible')
    cy.get('[aria-label="Change email"]').click()
    cy.get('#settings-email-input').should('be.focused').clear()
    cy.get('#settings-email-input').type(`${to}{enter}`)
  }

  it('changes an email in place, with no transaction and no Typeform', () => {
    mountSettings()
    changeEmail('Ada@Analytical.Engine.com')
    cy.get('[data-testid="email-setting"]').should('contain', 'ada@analytical.engine.com')
    cy.contains('Saved').should('be.visible')
    cy.get('@changeEmail').should('have.been.calledOnceWith', {
      contactId: 'nat_12345678',
      name: 'Ada Lovelace',
      email: 'ada@analytical.engine.com',
    })
    cy.get('@write').should('not.have.been.called')
    cy.get('iframe[src*="typeform"]').should('not.exist')
  })

  it('moves a Typeform-era citizen to a new contact, then drops the old one', () => {
    mountSettings({ formId: 'typeform-response' })
    changeEmail('new@example.com')
    cy.contains('Saved').should('be.visible')
    cy.get('[data-testid="email-setting"]').should('contain', 'new@example.com')
    cy.get('@write').should('have.been.calledOnceWith', { formId: 'nat_87654321' })
    cy.get('@deleteResponse')
      .should('have.been.calledOnce')
      .its('firstCall.args.1')
      .should('equal', 'typeform-response')
  })

  it('keeps the old email when that transaction fails', () => {
    ;(fakes.write as any).rejects(new Error('User rejected the request'))
    mountSettings({ formId: 'typeform-response' })
    changeEmail('new@example.com')
    cy.contains('You closed the request, so nothing was saved.').should('be.visible')
    cy.get('@deleteResponse')
      .should('have.been.calledOnce')
      .its('firstCall.args.1')
      .should('equal', 'nat_87654321')
    cy.contains('button', 'Cancel').click()
    cy.contains('ada@example.com').should('be.visible')
  })

  it('keeps the new contact when the transaction may still go through', () => {
    ;(fakes.write as any).rejects(new actual.UnconfirmedUpdateError())
    mountSettings({ formId: 'typeform-response' })
    changeEmail('new@example.com')
    cy.contains('may still go through').should('be.visible')
    cy.get('@deleteResponse').should('not.have.been.called')
  })

  it('checks the address before saving', () => {
    mountSettings()
    changeEmail('nope')
    cy.contains('Enter a valid email address.').should('be.visible')
    cy.get('@changeEmail').should('not.have.been.called')
  })

  it('takes a citizen out of the member lists and back', () => {
    mountSettings()
    cy.get('[role="switch"]').should('have.attr', 'aria-checked', 'true').click()
    cy.get('[role="switch"]').should('have.attr', 'aria-checked', 'false')
    cy.contains('Anyone with the link can still open your profile.').should('be.visible')
    cy.get('@write').should('have.been.calledWith', { view: 'private' })
    cy.get('[role="switch"]').click()
    cy.get('[role="switch"]').should('have.attr', 'aria-checked', 'true')
    cy.get('@write').should('have.been.calledWith', { view: 'public' })
  })

  it('puts the switch back when the change fails', () => {
    ;(fakes.write as any).rejects(new Error('network'))
    mountSettings()
    cy.get('[role="switch"]').click()
    cy.contains('That didn’t save.').should('be.visible')
    cy.get('[role="switch"]').should('have.attr', 'aria-checked', 'true')
  })

  it('asks before deleting, and starts on the safe choice', () => {
    mountSettings({ image: 'ipfs://photo' })
    cy.contains('button', 'Delete').click()
    cy.contains('button', 'Keep my profile').should('be.focused').click()
    cy.get('@write').should('not.have.been.called')

    cy.contains('button', 'Delete').click()
    cy.contains('button', 'Delete my data').click()
    cy.contains('h1', 'Your profile data is deleted').should('be.visible')
    cy.get('@write').should('have.been.calledOnce')
    cy.get('@unpin').should('have.been.calledOnceWith', 142, 'ipfs://photo')
    cy.get('@deleteResponse').should('have.been.calledOnce')
  })

  it('keeps the photo and email when deleting fails', () => {
    ;(fakes.write as any).rejects(new Error('network'))
    mountSettings({ image: 'ipfs://photo' })
    cy.contains('button', 'Delete').click()
    cy.contains('button', 'Delete my data').click()
    cy.contains('That didn’t save.').should('be.visible')
    cy.get('@unpin').should('not.have.been.called')
    cy.get('@deleteResponse').should('not.have.been.called')
  })
})
