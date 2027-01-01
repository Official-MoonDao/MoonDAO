import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import { mockModule } from '@/cypress/mock/mockModule'
import { Toaster } from 'react-hot-toast'
import { sendAndConfirmTransaction } from 'thirdweb'
import * as WalletHooks from '@/lib/wallet/hooks'

const fakes: Record<string, any> = {}
const call =
  (name: string) =>
  (...args: unknown[]) =>
    fakes[name](...args)
const account = { address: '0x' + '1'.repeat(40) }

// Webpack skips thirdweb's index file, so the fake replaces the file that holds the function.
const sendModule = Object.keys(require.cache).find((id) =>
  /esm\/.*\/send-and-confirm-transaction\.js$/.test(id)
)
mockModule(sendModule as string, { sendAndConfirmTransaction: call('send') })
mockModule(require.resolve('@/lib/wallet/hooks'), {
  ...WalletHooks,
  useActiveAccount: () => account,
  getAccessToken: async () => 'token',
})
mockModule(require.resolve('@/lib/typeform/deleteResponse'), { default: call('deleteEmail') })
mockModule(require.resolve('@/lib/typeform/waitForResponse'), { default: async () => {} })
mockModule(require.resolve('@/lib/ipfs/unpin'), { unpinTeamImage: call('deletePicture') })
mockModule(require.resolve('@/lib/tableland/waitForRow'), { waitForRow: async () => ({}) })
mockModule(require.resolve('@typeform/embed-react'), {
  Widget: ({ onSubmit }: any) => (
    <button type="button" onClick={() => onSubmit({ formId: 'form', responseId: 'new-email' })}>
      Send the email form
    </button>
  ),
})
mockModule(require.resolve('@/components/privy/PrivyWeb3Button'), {
  PrivyWeb3Button: ({ label, action, isDisabled }: any) => (
    <button disabled={isDisabled} onClick={() => action()}>
      {label}
    </button>
  ),
})
const TeamMetadataModal = require('@/components/subscription/TeamMetadataModal').default

describe('Changing and deleting a team’s details', () => {
  let nft: any
  let email: string

  before(() => {
    // Loads the function, so that there is something to replace.
    expect(sendAndConfirmTransaction).to.be.a('function')
  })

  beforeEach(() => {
    for (const name of ['send', 'deleteEmail', 'deletePicture']) {
      fakes[name] = (cy.stub().as(name) as any).resolves({ status: 'success' })
    }
    cy.intercept('POST', '/api/typeform/response', { body: {} })
    cy.mountNextRouter('/')
    cy.fixture('nft/team-nft').then((team) => {
      nft = { ...team, metadata: { ...team.metadata, id: 4, image: 'ipfs://picture' } }
      email = nft.metadata.attributes.find((a: any) => a.trait_type === 'formId').value
      cy.mount(
        <TestnetProviders>
          <TeamMetadataModal
            account={account}
            nft={nft}
            selectedChain={CYPRESS_CHAIN_V5}
            setEnabled={cy.stub().as('close')}
          />
          <Toaster />
        </TestnetProviders>
      )
    })
  })

  const saveWithNewEmail = () => {
    cy.contains('button', 'Continue').click()
    cy.contains('button', 'Change the email').click()
    cy.contains('button', 'Send the email form').click()
    cy.contains('Your new email is ready.').should('exist')
    cy.get('#team-permanent-input').click()
    cy.contains('button', 'Save changes').should('be.enabled').click()
  }
  const deleteDetails = () => {
    cy.contains('button', 'Delete the team’s details').click()
    cy.contains('button', 'Delete the details').click()
  }

  it('deletes the old email once the new one is saved', () => {
    saveWithNewEmail()
    cy.contains('Profile saved.').should('exist')
    cy.get('@deleteEmail').should('have.been.calledOnce')
    cy.then(() => {
      expect(fakes.deleteEmail.firstCall.args[1]).to.equal(email)
      expect(fakes.deleteEmail).to.have.been.calledAfter(fakes.send)
    })
  })

  it('deletes the picture and the email once the details are cleared', () => {
    deleteDetails()
    cy.contains('Your team’s details are deleted.').should('exist')
    cy.get('@deletePicture').should('have.been.calledOnceWith', 4, 'ipfs://picture')
    cy.get('@deleteEmail').should('have.been.calledOnce')
    cy.then(() => expect(fakes.deletePicture).to.have.been.calledAfter(fakes.send))
  })

  const failures = {
    'is cancelled': () => fakes.send.rejects({ code: 4001, message: 'User rejected the request' }),
    'fails on the network': () => fakes.send.resolves({ status: 'reverted' }),
  }
  for (const [name, fail] of Object.entries(failures)) {
    it(`loses nothing when the transaction ${name}`, () => {
      cy.then(fail)
      deleteDetails()
      cy.contains('We couldn’t delete the details.').should('exist')
      cy.contains('button', 'Keep the details').click()
      saveWithNewEmail()
      cy.contains(/You cancelled it in your wallet|The network turned this down/).should('exist')
      cy.get('@send').should('have.been.calledTwice')
      cy.get('@deleteEmail').should('not.have.been.called')
      cy.get('@deletePicture').should('not.have.been.called')
      cy.get('@close').should('not.have.been.called')
    })
  }
})
