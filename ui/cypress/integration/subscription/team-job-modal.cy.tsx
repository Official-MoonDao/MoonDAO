import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_SLUG, CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import JobTableABI from 'const/abis/JobBoardTable.json'
import { JOBS_TABLE_ADDRESSES } from 'const/config'
import { getContract } from 'thirdweb'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { Job } from '@/components/jobs/Job'
import TeamJobModal from '@/components/subscription/TeamJobModal'

// Component tests don't load the site's global styles, so the pop-up is wider than its frame here.
const NO_STYLES = { force: true }

describe('<TeamJobModal />', () => {
  let job: Job
  let props: any

  before(() => {
    cy.fixture('jobs/job').then((j) => {
      job = j
    })
  })

  beforeEach(() => {
    props = {
      job,
      teamId: '0',
      setEnabled: cy.stub(),
      refreshJobs: cy.stub(),
      jobTableContract: getContract({
        client: serverClient,
        address: JOBS_TABLE_ADDRESSES[CYPRESS_CHAIN_SLUG],
        abi: JobTableABI as any,
        chain: CYPRESS_CHAIN_V5,
      }),
      edit: false,
    }
    cy.mountNextRouter('/')
  })

  it('Renders the component', () => {
    cy.mount(
      <TestnetProviders>
        <TeamJobModal {...props} />
      </TestnetProviders>
    )
    cy.get('[data-testid="modal-title"]').should('have.text', 'Add a job')
    cy.get('#job-expiration-status')
      .invoke('text')
      .should('match', /^This listing (ends|ended) on \w+ \d+, \d{4}\./)
  })

  it('Starts empty, with a button that says what to do next', () => {
    cy.mount(
      <TestnetProviders>
        <TeamJobModal {...props} />
      </TestnetProviders>
    )

    cy.get('#job-title-input').should('have.value', '')
    cy.get('#job-application-link-input').should('have.value', '')
    cy.get('#team-job-save').should('be.visible').and('be.enabled')
  })

  it('Keeps what is typed', () => {
    cy.mount(
      <TestnetProviders>
        <TeamJobModal {...props} />
      </TestnetProviders>
    )

    cy.get('#job-title-input').type('Test Job', NO_STYLES)
    cy.get('#job-description-input').type('A test description', NO_STYLES)
    cy.get('#job-application-link-input').type('https://example.com', NO_STYLES)
    cy.get('#job-title-input').should('have.value', 'Test Job')
    cy.get('#job-description-input').should('have.value', 'A test description')
    cy.get('#job-application-link-input').should('have.value', 'https://example.com')
  })
})
