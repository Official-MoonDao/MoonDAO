import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { getAttribute } from '@/lib/utils/nft'
import CitizenMetadataModal from '@/components/subscription/CitizenMetadataModal'

function replaceField(selector: string, current: string, next: string) {
  cy.get(selector).should('have.value', current)
  cy.get(selector).scrollIntoView().type(`{selectall}${next}`)
  cy.get(selector).should('have.value', next)
}

describe('<CitizenMetadataModal /> ', () => {
  let nft: any
  let props: any

  before(() => {
    cy.fixture('nft/citizen-nft').then((cNFT) => {
      nft = cNFT
    })
  })

  beforeEach(() => {
    props = {
      nft,
      selectedChain: { slug: 'sepolia' },
      setEnabled: cy.stub().as('setEnabled'),
    }
    cy.mountNextRouter('/')
    cy.mount(
      <TestnetProviders>
        <CitizenMetadataModal {...props} />
      </TestnetProviders>
    )
  })

  it('Renders the modal with correct title', () => {
    cy.get('[data-testid="modal-title"]').contains('Edit Profile')
  })

  it('Renders all sections on a single panel', () => {
    cy.contains('Profile Picture').should('be.visible')
    cy.contains('Basic Information').should('be.visible')
    cy.contains('Update Email').should('be.visible')
    cy.contains('I acknowledge that this info will be stored permanently and publicly.').should(
      'be.visible'
    )
    cy.contains('Update Profile').should('be.visible')
    cy.contains('Danger Zone').should('be.visible')
  })

  it('Shows the current image until a new photo replaces it', () => {
    cy.get('[data-testid="photo-frame"]').should('have.attr', 'aria-label', 'Change photo')
    cy.get('[data-testid="photo-frame"] img').should('have.attr', 'src', nft.metadata.image)

    cy.get('[data-testid="photo-input"]').selectFile('cypress/fixtures/images/Original.png', {
      force: true,
    })
    cy.get('[data-testid="photo-frame"] img[src^="blob:"]').should('have.css', 'opacity', '1')
    cy.contains('button', 'Adjust').should('be.visible')
  })

  it('Does not render a Continue button', () => {
    cy.contains('button', 'Continue').should('not.exist')
  })

  it('Does not render stage-navigation buttons', () => {
    cy.contains('button', 'Next: Update Profile Picture').should('not.exist')
    cy.contains('button', 'Skip for Now').should('not.exist')
  })

  it('Renders form inputs with correct initial values', () => {
    cy.get('#citizen-name-input').should('have.value', nft.metadata.name)
    cy.get('#citizen-bio-input').should('have.value', nft.metadata.description)
    cy.get('#citizen-location-input').should(
      'have.value',
      getAttribute(nft.metadata.attributes, 'location').value
    )
    cy.get('#citizen-discord-input').should(
      'have.value',
      getAttribute(nft.metadata.attributes, 'discord').value
    )
    cy.get('#citizen-twitter-input').should(
      'have.value',
      getAttribute(nft.metadata.attributes, 'twitter').value
    )
    cy.get('#citizen-instagram-input').should(
      'have.value',
      getAttribute(nft.metadata.attributes, 'instagram').value
    )
    cy.get('#citizen-linkedin-input').should(
      'have.value',
      getAttribute(nft.metadata.attributes, 'linkedin').value
    )
    cy.get('#citizen-website-input').should(
      'have.value',
      getAttribute(nft.metadata.attributes, 'website').value
    )
  })

  it('Allows editing form fields', () => {
    // Ensure useEffect has populated the form before interacting.
    // Select-all in one type() call. clear() then type() races these
    // controlled inputs, and the failure screenshot of the modal times out.
    replaceField('#citizen-name-input', nft.metadata.name, 'New Name')
    replaceField('#citizen-bio-input', nft.metadata.description, 'New Bio')
    replaceField(
      '#citizen-location-input',
      getAttribute(nft.metadata.attributes, 'location').value,
      'New Location'
    )
    replaceField(
      '#citizen-discord-input',
      getAttribute(nft.metadata.attributes, 'discord').value,
      'newdiscord'
    )
  })

  it('Keeps Update Profile button disabled until checkbox is checked', () => {
    // Wait for form initialization before asserting button state
    cy.get('#citizen-name-input').should('have.value', nft.metadata.name)

    cy.contains('Update Profile').closest('button').should('be.disabled')

    cy.get('input[type="checkbox"]').check({ force: true })

    cy.contains('Update Profile').closest('button').should('not.be.disabled')
  })

  it('Toggles the Update Email section', () => {
    // Typeform embed throws when its form ID env var is missing in test
    cy.on('uncaught:exception', (err) => {
      if (err.message.includes('startsWith')) return false
    })

    cy.get('[data-testid="email-update-section"]').should('not.exist')

    cy.contains('button', 'Update Email').click()
    cy.get('[data-testid="email-update-section"]').should('exist')

    cy.contains('button', 'Update Email').click()
    cy.get('[data-testid="email-update-section"]').should('not.exist')
  })

  it('Renders the Danger Zone with delete functionality', () => {
    cy.contains('Danger Zone').should('be.visible')
    cy.contains('Deleting your profile data is permanent').should('be.visible')
    cy.contains('button', 'Delete Data').should('be.visible')
  })

  it('Danger Zone delete button shows confirmation before deleting', () => {
    cy.contains('button', 'Delete Data').click()
    cy.contains('Are you sure you want to delete this data?').should('be.visible')
    cy.contains('This action cannot be undone').should('be.visible')
    cy.contains('button', 'Cancel').should('be.visible')
  })

  it('Danger Zone confirmation can be cancelled', () => {
    cy.contains('button', 'Delete Data').click()
    cy.contains('Are you sure you want to delete this data?').should('be.visible')
    cy.contains('button', 'Cancel').click()
    cy.contains('Are you sure you want to delete this data?').should('not.exist')
    cy.contains('button', 'Delete Data').should('be.visible')
  })

  it('Closes the modal via the close button', () => {
    cy.get('[data-testid="modal-close"]').first().click()
    cy.get('@setEnabled').should('have.been.calledWith', false)
  })
})
