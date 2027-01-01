import { CYPRESS_CHAIN_SLUG, CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import JobTableABI from 'const/abis/JobBoardTable.json'
import { JOBS_TABLE_ADDRESSES } from 'const/config'
import { getContract } from 'thirdweb'
import CitizenContext from '@/lib/citizen/citizen-context'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { daysFromNowTimestamp } from '@/lib/utils/timestamp'
import Job, { Job as JobType } from '@/components/jobs/Job'

function JobProviders({
  citizen = false,
  children,
}: {
  citizen?: boolean
  children: React.ReactNode
}) {
  return (
    <CitizenContext.Provider
      value={{
        citizen: citizen ? { metadata: { id: '1' } } : undefined,
        expiredCitizen: undefined,
        isExpired: false,
        setCitizen: () => {},
        seedCitizen: () => {},
        updateCitizen: () => {},
        isLoading: false,
        isRenewalModalOpen: false,
        openRenewalModal: () => {},
        closeRenewalModal: () => {},
      }}
    >
      {children}
    </CitizenContext.Provider>
  )
}

describe('<Job />', () => {
  let job: JobType
  let props: any

  before(() => {
    cy.fixture('jobs/job.json').then((j) => {
      job = j
    })
  })

  beforeEach(() => {
    props = {
      job,
      jobTableContract: getContract({
        client: serverClient,
        address: JOBS_TABLE_ADDRESSES[CYPRESS_CHAIN_SLUG],
        abi: JobTableABI as any,
        chain: CYPRESS_CHAIN_V5,
      }),
      refreshJobs: cy.stub(),
      editable: false,
      teamContract: null,
      showTeam: false,
    }

    cy.mountNextRouter('/')
  })

  it('Renders the component', () => {
    const timestamp = daysFromNowTimestamp(0)

    cy.mount(
      <JobProviders citizen>
        <Job {...props} job={{ ...job, timestamp }} />
      </JobProviders>
    )

    cy.contains(job.title).should('be.visible')
    cy.contains(job.description).should('be.visible')

    cy.contains('a', 'Apply')
      .should('have.attr', 'href', job.contactInfo)
      .and('have.attr', 'target', '_blank')

    cy.contains('Posted today').should('be.visible')
  })

  it('hides the apply button for guests and still shows the role', () => {
    const timestamp = daysFromNowTimestamp(0)

    cy.mount(
      <JobProviders>
        <Job {...props} job={{ ...job, timestamp }} />
      </JobProviders>
    )

    cy.contains(job.title).should('be.visible')
    cy.contains(job.description).should('be.visible')
    cy.contains('a', job.title).should('have.attr', 'href', `/jobs/${job.id}`)
    cy.contains('Apply').should('not.exist')
  })

  it('Shows edit and delete buttons when editable', () => {
    cy.mount(
      <JobProviders>
        <Job {...props} editable />
      </JobProviders>
    )

    cy.get('#edit-job-button').should('exist')
    cy.get('#delete-job-button').should('exist')
  })

  it('Asks before deleting the job', () => {
    cy.mount(
      <JobProviders>
        <Job {...props} editable />
      </JobProviders>
    )

    cy.get('#confirm-delete-job-button').should('not.exist')
    cy.get('#delete-job-button').click()
    cy.get('#confirm-delete-job-button').should('exist')
    cy.contains("You can't undo this.").should('be.visible')
  })

  it("Hides the job if it's expired", () => {
    const endTime = daysFromNowTimestamp(-1)
    cy.mount(
      <JobProviders>
        <Job {...props} job={{ ...job, endTime }} />
      </JobProviders>
    )

    cy.contains(job.title).should('not.exist')
  })

  it('Says it ended if the job is expired and editable', () => {
    const endTime = daysFromNowTimestamp(-1)
    cy.mount(
      <JobProviders>
        <Job {...props} job={{ ...job, endTime }} editable />
      </JobProviders>
    )

    cy.contains('This listing ended on').should('be.visible')
  })
})
