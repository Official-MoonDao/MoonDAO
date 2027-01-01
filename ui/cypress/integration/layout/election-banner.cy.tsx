import { ANNOUNCE_PROJECT_BUDGET } from 'const/config'
import CitizenContext from '@/lib/citizen/citizen-context'
import { ELECTIONS } from '@/lib/elections/elections'
import { getSubmissionWindowClose } from '@/lib/utils/dates'
import ElectionBanner from '@/components/layout/ElectionBanner'
import ProjectBanner from '@/components/layout/ProjectBanner'

// While project proposals are open too, so the two banners want the same place.
const now = getSubmissionWindowClose().getTime() - 86_400_000
const inMinutes = (minutes: number) => new Date(now + minutes * 60_000).toISOString()

const madeUp = {
  ...ELECTIONS[0],
  slug: 'made-up-election',
  title: 'Made-up Election',
  companionSlug: undefined,
  hideCloseTime: false,
  closed: false,
  published: true,
  opensAt: inMinutes(-60),
}

const citizen: any = { citizen: { id: '1' }, isExpired: false, isLoading: false }

const projectBannerIsOn =
  ANNOUNCE_PROJECT_BUDGET && process.env.NEXT_PUBLIC_HIDE_PROJECT_BANNER !== 'true'

describe('<ElectionBanner />', () => {
  let real: typeof ELECTIONS

  beforeEach(() => {
    real = ELECTIONS.splice(0)
    cy.clock(now)
  })

  afterEach(() => {
    ELECTIONS.splice(0, ELECTIONS.length, ...real)
  })

  it('links to the open election and says when it closes', () => {
    ELECTIONS.push({ ...madeUp, closesAt: inMinutes(3 * 24 * 60) })
    cy.mountNextRouter('/network')
    cy.mount(<ElectionBanner />)
    cy.get('[data-testid="election-banner"]')
      .should('contain.text', 'Made-up Election')
      .and('contain.text', 'Voting closes')
      .find('a')
      .should('have.attr', 'href', '/elections/made-up-election')
    cy.get('[data-testid="election-banner-space"]').should('exist')
  })

  it('goes away when the vote ends, on a page that stays open', () => {
    ELECTIONS.push({ ...madeUp, closesAt: inMinutes(2) })
    cy.mountNextRouter('/network')
    cy.mount(<ElectionBanner />)
    cy.get('[data-testid="election-banner"]').should('exist')
    cy.tick(3 * 60_000)
    cy.get('[data-testid="election-banner"]').should('not.exist')
  })

  it('stays off pages that dock something of their own at the bottom', () => {
    ELECTIONS.push({ ...madeUp, closesAt: inMinutes(600) })
    const paths = ['/', '/join', '/projects', '/mission/[tokenId]', '/moonbase/mine', '/elections']
    paths.forEach((path) => {
      cy.mountNextRouter(path)
      cy.mount(<ElectionBanner />)
      cy.get('[data-testid="election-banner"]').should('not.exist')
    })
  })

  it('shows before the project banner, which takes its place once it is closed', () => {
    ELECTIONS.push({ ...madeUp, closesAt: inMinutes(600) })
    cy.mountNextRouter('/network')
    cy.mount(
      <CitizenContext.Provider value={citizen}>
        <ProjectBanner />
        <ElectionBanner />
      </CitizenContext.Provider>
    )
    cy.get('[data-testid="election-banner"]').should('exist')
    cy.get('[data-testid="project-banner"]').should('not.exist')
    cy.get('button[aria-label="Close banner"]').click()
    cy.get('[data-testid="election-banner"]').should('not.exist')
    cy.get('[data-testid="project-banner"]').should(projectBannerIsOn ? 'exist' : 'not.exist')
  })
})
