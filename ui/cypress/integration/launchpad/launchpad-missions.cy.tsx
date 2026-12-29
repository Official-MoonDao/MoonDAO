import LaunchpadMissions from '@/components/launchpad/LaunchpadMissions'

const mission = (id: string, name: string, logoUri?: string) => ({
  id,
  teamId: '1',
  projectId: '1',
  metadata: { name, tagline: `About ${name}`, logoUri },
})

describe('<LaunchpadMissions />', () => {
  it('links to each mission, newest first, and skips one that did not load', () => {
    cy.mount(
      <LaunchpadMissions
        missions={[
          mission('91', 'First mission', '/assets/project-default.png'),
          mission('92', 'Second mission', '/assets/project-default.png'),
          mission('93', 'Mission Unavailable'),
        ]}
      />
    )

    cy.get('li').should('have.length', 2)
    cy.get('li').eq(0).contains('a', 'Second mission').should('have.attr', 'href', '/mission/92')
    cy.get('li').eq(1).contains('a', 'First mission').should('have.attr', 'href', '/mission/91')
    cy.contains('About First mission').should('be.visible')
    cy.contains('Mission Unavailable').should('not.exist')
  })

  it('shows nothing when no mission loaded', () => {
    cy.mount(<LaunchpadMissions missions={[]} />)
    cy.get('h2').should('not.exist')
  })
})
