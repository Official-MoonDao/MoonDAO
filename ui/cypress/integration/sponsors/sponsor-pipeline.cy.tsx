import { useState } from 'react'
import type { DealWithViews } from '@/lib/sponsors/dealStore'
import { SponsorPipelineView } from '@/components/executive/SponsorPipeline'

const deal = (change: Partial<DealWithViews>): DealWithViews => ({
  id: 'd1',
  company: 'Acme Drills',
  website: '',
  prize: 'water-ice',
  packageId: 'partner',
  stage: 'prospect',
  pitch: '',
  notes: '',
  contact: '',
  nextStep: '',
  nextStepDate: '',
  createdAt: 1,
  updatedAt: 1,
  views: 0,
  ...change,
})

const mount = (deals: DealWithViews[], reply: string | null = null) => {
  const send = cy.stub().as('send').resolves(reply)
  cy.mount(<SponsorPipelineView deals={deals} today="2026-12-28" send={send} />)
}

describe('<SponsorPipelineView />', () => {
  it('totals signed deals and puts due follow-ups first', () => {
    mount([
      deal({ id: 'd1', company: 'Alpha' }),
      deal({
        id: 'd2',
        company: 'Zeta',
        stage: 'contacted',
        nextStep: 'Call back',
        nextStepDate: '2026-12-20',
      }),
      deal({ id: 'd3', company: 'Signed Co', stage: 'won' }),
    ])
    cy.get('[data-testid="signed"]').should('have.text', '$25,000')
    cy.contains('1 follow-up is due')
    cy.get('li').first().should('contain', 'Zeta').and('contain', '(due)')
    cy.contains('Signed Co').should('not.exist')
    cy.contains('button', 'Signed 1').click()
    cy.contains('Signed Co')
  })

  it('needs a saved pitch before a page can go live', () => {
    mount([deal({ pitch: '' })])
    cy.contains('button', 'Open').click()
    cy.contains('button', 'Turn on pitch page').should('be.disabled')
    cy.get('[data-testid="deal-pitch"]').type('You drill in hard ground.')
    cy.contains('button', 'Turn on pitch page').should('be.disabled')
    cy.contains('button', 'Save').click()
    cy.get('@send').should('have.been.calledWithMatch', {
      action: 'save',
      id: 'd1',
      updatedAt: 1,
    })
  })

  it('asks before turning off a link or deleting', () => {
    mount([deal({ pitch: 'Yes', pitchToken: 'a'.repeat(32), views: 3 })])
    cy.contains('button', 'Open').click()
    cy.contains('Read 3 times.')
    cy.get('[data-testid="deal-email"]').should('contain', `/partnerships/for/${'a'.repeat(32)}`)
    cy.contains('button', 'Turn off').click()
    cy.get('@send').should('not.have.been.called')
    cy.contains('button', 'Yes, turn it off').click()
    cy.get('@send').should('have.been.calledWith', { action: 'unshare', id: 'd1' })
    cy.contains('button', 'Delete this company').click()
    cy.contains('button', 'Yes, delete Acme Drills').click()
    cy.get('@send').should('have.been.calledWith', { action: 'delete', id: 'd1' })
  })

  it('stays open after a save, so the new link is there to copy', () => {
    const Live = () => {
      const [deals, setDeals] = useState([deal({ pitch: 'Yes' })])
      return (
        <SponsorPipelineView
          deals={deals}
          today="2026-12-28"
          send={async () => {
            setDeals([deal({ pitch: 'Yes', pitchToken: 'b'.repeat(32), updatedAt: 2 })])
            return null
          }}
        />
      )
    }
    cy.mount(<Live />)
    cy.contains('button', 'Open').click()
    cy.contains('button', 'Turn on pitch page').click()
    cy.contains('button', 'Copy link')
    cy.contains('Read 0 times.')
  })

  it('asks before throwing away typed work', () => {
    mount([
      deal({ pitch: 'Yes', pitchToken: 'c'.repeat(32) }),
      deal({ id: 'd2', company: 'Other Co' }),
    ])
    const confirm = cy.stub().as('confirm').returns(false)
    cy.on('window:confirm', confirm)
    cy.contains('li', 'Acme Drills').contains('button', 'Open').click()
    cy.get('[data-testid="deal-contact"]').type('Partnerships desk')
    cy.contains('button', 'Turn off').should('be.disabled')
    cy.contains('button', 'Save, then copy email').should('be.disabled')
    cy.contains('li', 'Other Co').contains('button', 'Open').click()
    cy.get('@confirm').should('have.been.calledOnce')
    cy.get('[data-testid="deal-contact"]').should('have.value', 'Partnerships desk')
  })

  it('keeps what was typed when a save fails', () => {
    mount([deal({})], 'Someone else changed this deal.')
    cy.contains('button', 'Open').click()
    cy.get('[data-testid="deal-contact"]').type('Partnerships desk')
    cy.contains('button', 'Save').click()
    cy.get('[role="alert"]').should('contain', 'Someone else changed this deal.')
    cy.get('[data-testid="deal-contact"]').should('have.value', 'Partnerships desk')
  })
})
