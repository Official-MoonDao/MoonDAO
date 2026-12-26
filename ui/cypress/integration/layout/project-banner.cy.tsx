import { ANNOUNCE_PROJECT_BUDGET, PROJECT_SYSTEM_CONFIG } from 'const/config'
import { formatSubmissionWindowClose, getSubmissionWindowClose } from '@/lib/utils/dates'
import ProjectBanner from '@/components/layout/ProjectBanner'

const submissionClose = getSubmissionWindowClose()
const submissionCloseLabel = formatSubmissionWindowClose(submissionClose).label

describe('<ProjectBanner />', () => {
  beforeEach(() => {
    cy.mountNextRouter('/network')
  })

  const hideBanner =
    !ANNOUNCE_PROJECT_BUDGET || process.env.NEXT_PUBLIC_HIDE_PROJECT_BANNER === 'true'

  it('Renders when deadline has not passed', () => {
    // Set clock to a date before the deadline
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1) // One day before deadline
    cy.clock(beforeDeadline)

    cy.mount(<ProjectBanner />)

    // Banner should be visible when deadline has not passed (unless budget
    // announcements or the env var hide it)
    if (hideBanner) {
      cy.get('div').contains('Project Proposals Open').should('not.exist')
    } else {
      cy.get('div').contains('Project Proposals Open').should('be.visible')
      cy.contains('Submit Proposal').should('be.visible')
    }
  })

  it('Does not render when deadline has passed', () => {
    // One minute after the submission window closes (3:00 AM Pacific).
    const afterDeadline = new Date(submissionClose.getTime() + 60 * 1000)
    cy.clock(afterDeadline)

    cy.mount(<ProjectBanner />)

    // Banner should not be visible when deadline has passed
    cy.get('div').contains('Project Proposals Open').should('not.exist')
    cy.contains('Submit Proposal').should('not.exist')
  })

  it('Does not render when on project pages', () => {
    // Set clock to a date before the deadline to ensure we're testing page routing, not deadline logic
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1)
    cy.clock(beforeDeadline)

    const projectPages = ['/projects-overview', '/projects', '/proposals', '/submit']

    projectPages.forEach((page) => {
      cy.mountNextRouter(page)
      cy.mount(<ProjectBanner />)
      cy.get('div').contains('Project Proposals Open').should('not.exist')
    })
  })

  // The moonbase docks its own controls along the bottom edge, which is where
  // this banner is fixed — it landed on the year scrubber.
  it('Does not render anywhere under /moonbase', () => {
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1)
    cy.clock(beforeDeadline)

    // Both the index and the dynamic project route.
    const moonbasePages = ['/moonbase', '/moonbase/[projectId]']

    moonbasePages.forEach((page) => {
      cy.mountNextRouter(page)
      cy.mount(<ProjectBanner />)
      cy.get('div').contains('Project Proposals Open').should('not.exist')
      cy.contains('Submit Proposal').should('not.exist')
    })
  })

  // The hero's buttons sit along the bottom edge, where this banner is fixed.
  it('Waits on the homepage until the hero has scrolled away', () => {
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1)
    cy.clock(beforeDeadline)

    cy.mountNextRouter('/')
    cy.mount(
      <div style={{ height: '400vh' }}>
        <ProjectBanner />
      </div>
    )
    cy.contains('Submit Proposal').should('not.exist')

    if (!hideBanner) {
      cy.scrollTo('bottom')
      cy.contains('Submit Proposal').should('exist')
    }
  })

  it('Does not render on the /citizen signup funnel', () => {
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1)
    cy.clock(beforeDeadline)

    cy.mountNextRouter('/citizen')
    cy.mount(<ProjectBanner />)
    cy.get('div').contains('Project Proposals Open').should('not.exist')
    cy.contains('Submit Proposal').should('not.exist')
  })

  it('Can be closed by clicking the close button', () => {
    // Set clock to a date before the deadline
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1)
    cy.clock(beforeDeadline)

    // Only test close button if banner would be visible
    if (!hideBanner) {
      cy.mount(<ProjectBanner />)

      cy.get('div').contains('Project Proposals Open').should('be.visible')

      cy.get('button[aria-label="Close banner"]').click()

      cy.get('div').contains('Project Proposals Open').should('not.exist')
    } else {
      cy.log('Skipping test: Banner is hidden by budget-announce flag or environment variable')
    }
  })

  it('Respects NEXT_PUBLIC_HIDE_PROJECT_BANNER flag behavior', () => {
    // Set clock to a date before the deadline
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1)
    cy.clock(beforeDeadline)

    cy.mount(<ProjectBanner />)

    if (hideBanner) {
      // Banner should be hidden when budget announcements are off or the env var is set
      cy.get('div').contains('Project Proposals Open').should('not.exist')
    } else {
      // Banner should be visible when environment variable is not set to 'true'
      cy.get('div').contains('Project Proposals Open').should('be.visible')
    }
  })

  it('Displays correct deadline information', () => {
    // Set clock to a date before the deadline
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1)
    cy.clock(beforeDeadline)

    // Only test deadline display if banner would be visible
    if (!hideBanner) {
      cy.mount(<ProjectBanner />)

      cy.contains(`Deadline: ${submissionCloseLabel}`).should('be.visible')
    } else {
      cy.log('Skipping test: Banner is hidden by budget-announce flag or environment variable')
    }
  })

  it('Does not announce quarterly budget figures while announcements are off', () => {
    const beforeDeadline = new Date(PROJECT_SYSTEM_CONFIG.submissionDeadline)
    beforeDeadline.setDate(beforeDeadline.getDate() - 1)
    cy.clock(beforeDeadline)

    cy.mount(<ProjectBanner />)

    if (hideBanner) {
      cy.contains('Total Budget').should('not.exist')
      cy.contains('Max per project').should('not.exist')
    } else {
      cy.contains('Total Budget').should('be.visible')
      cy.contains('Max per project').should('be.visible')
    }
  })
})
