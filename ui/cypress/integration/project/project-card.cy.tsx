import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { useState } from 'react'
import { PROJECT_ACTIVE, PROJECT_PENDING } from '@/lib/nance/types'
import type { Project } from '@/lib/project/useProjectData'
import NumberStepper from '@/components/layout/NumberStepper'
import ProjectCard from '@/components/project/ProjectCard'

const project = (over: Partial<Project> = {}) =>
  ({
    id: 7,
    MDP: 99,
    name: 'MoonDAO Project Proposal - Rover Wheels',
    description: '## Summary\n\nWe will build **better wheels** for a rover.',
    active: PROJECT_PENDING,
    proposalIPFS: 'https://proposals.test/99.json',
    ...over,
  } as Project)

const proposal = {
  body: '# Rover Wheels\n\nAuthor: Ada\n\n## Plan\n\nMake them out of mesh.\n\n| Item | Cost |\n| --- | --- |\n| Mesh | $500 |',
  usdBudget: 0,
}

describe('<ProjectCard />', () => {
  beforeEach(() => {
    cy.mountNextRouter('/')
  })

  const mount = (
    props: Partial<React.ComponentProps<typeof ProjectCard>> = {},
    json = proposal
  ) => {
    cy.intercept('GET', props.project?.proposalIPFS ?? project().proposalIPFS, { body: json }).as(
      'proposal'
    )
    cy.mount(
      <TestnetProviders>
        <ul>
          <ProjectCard project={project()} isSenateVote={false} {...props} />
        </ul>
      </TestnetProviders>
    )
  }

  it('links the title to the project and sums it up without Markdown', () => {
    mount()
    cy.contains('h3 a', /^Rover Wheels$/).should('have.attr', 'href', '/project/99')
    cy.contains('MDP-99')
    cy.contains('p', 'Summary We will build better wheels for a rover.')
    cy.get('input').should('not.exist')
  })

  it('never shows an unknown budget as $0', () => {
    mount(
      { project: project({ proposalIPFS: 'https://proposals.test/none.json' }) },
      {
        ...proposal,
        body: 'Nothing about money.',
      }
    )
    cy.wait('@proposal')
    cy.contains('Budget not listed')
    cy.contains('$0').should('not.exist')
  })

  it('links a stored final report to the project, and others to their own page', () => {
    const report = { active: PROJECT_ACTIVE, finalReportLink: 'https://reports.test/a' }
    mount({ project: project(report), hideStatus: true })
    cy.contains('a', 'Final report')
      .should('have.attr', 'href', 'https://reports.test/a')
      .and('have.attr', 'target', '_blank')
    cy.contains('Active').should('not.exist')
  })

  it('leaves the shares out for someone who has no voting power', () => {
    mount({ distribute: true })
    cy.wait('@proposal')
    cy.get('input').should('not.exist')
    cy.contains('Read the proposal').should('not.exist')
  })

  it('tells a team member why they cannot vote for it', () => {
    mount({ distribute: true, distribution: {}, isProjectTeamMember: true })
    cy.contains("You're on this team")
    cy.get('input').should('not.exist')
  })

  it('opens the proposal in place while voting, and closes it again', () => {
    mount({ distribute: true, distribution: { 7: 40 }, handleDistributionChange: cy.stub() })
    cy.get('input').should('have.value', '40')
    cy.contains('button', 'Read the proposal').should('have.attr', 'aria-expanded', 'false').click()
    cy.contains('h4', 'Plan')
    cy.contains('td', '$500')
    // The first heading is the title again.
    cy.get('h4').should('have.length', 1)
    cy.contains('Mesh').parents('[role="group"]').should('have.attr', 'tabindex', '0')
    cy.get('button').contains('Close the proposal').click()
    cy.contains('h4', 'Plan').should('not.exist')
    cy.focused().should('have.text', 'Read the proposal')
  })

  it('reports the share for its own project', () => {
    const change = cy.stub().as('change')
    mount({ distribute: true, distribution: { 7: 40 }, handleDistributionChange: change })
    cy.get('button[aria-label="More"]').click()
    cy.get('@change').should('have.been.calledWith', '7', 41)
  })
})

describe('<NumberStepper />', () => {
  function Stepper({ start = 0 }: { start?: number }) {
    const [value, setValue] = useState(start)
    return (
      <>
        <NumberStepper
          label="Your share"
          number={value}
          setNumber={(next) => setValue(Math.min(100, Math.max(0, next)))}
          min={0}
          max={100}
        />
        <output>{value}</output>
      </>
    )
  }
  const value = (expected: string) => cy.get('output').should('have.text', expected)

  it('steps without opening the keyboard, and stops at both ends', () => {
    cy.mount(<Stepper start={99} />)
    cy.get('button[aria-label="More"]').click().should('be.disabled')
    value('100')
    cy.get('input').should('not.have.focus').and('have.value', '100')

    cy.mount(<Stepper />)
    cy.get('button[aria-label="Less"]').should('be.disabled')
  })

  it('empties a zero to type over, and drops leading zeros', () => {
    cy.mount(<Stepper />)
    cy.get('input').focus().should('have.value', '').type('025').should('have.value', '25')
    value('25')
  })

  it('goes back to the real number after typing too much', () => {
    cy.mount(<Stepper />)
    cy.get('input').focus().type('250')
    value('100')
    cy.get('input').blur().should('have.value', '100')
  })

  it('steps on from what was typed while the field still has focus', () => {
    cy.mount(<Stepper />)
    cy.get('input').focus().type('30')
    // Safari doesn't move focus to a button that is pressed.
    cy.get('button[aria-label="More"]').then(($button) => $button[0].click())
    value('31')
    cy.get('input').should('have.value', '31')
  })
})
