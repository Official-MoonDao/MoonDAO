import { useState } from 'react'
import type { DealWithViews } from '@/lib/sponsors/dealStore'
import { DEAL_CHANGED } from '@/lib/sponsors/deals'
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
  const reload = cy.stub().as('reload').resolves(null)
  cy.mount(<SponsorPipelineView deals={deals} today="2026-12-28" send={send} reload={reload} />)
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
    cy.get('@send').should('have.been.calledWith', { action: 'delete', id: 'd1', updatedAt: 1 })
  })

  it('stays open after a save, so the new link is there to copy', () => {
    const Live = () => {
      const [deals, setDeals] = useState([deal({ pitch: 'Yes' })])
      return (
        <SponsorPipelineView
          deals={deals}
          today="2026-12-28"
          send={async (body) => {
            expect(body).to.deep.equal({ action: 'share', id: 'd1', updatedAt: 1 })
            setDeals([deal({ pitch: 'Yes', pitchToken: 'b'.repeat(32), updatedAt: 2 })])
            return null
          }}
          reload={async () => null}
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
    mount([deal({})], 'Check the website address.')
    cy.contains('button', 'Open').click()
    cy.get('[data-testid="deal-contact"]').type('Partnerships desk')
    cy.contains('button', 'Save').click()
    cy.get('[role="alert"]').should('contain', 'Check the website address.')
    cy.get('[data-testid="deal-contact"]').should('have.value', 'Partnerships desk')
    cy.contains('button', 'Load the latest version').should('not.exist')
  })

  it('keeps the typed text after someone else’s change, until the operator loads theirs', () => {
    const Conflict = () => {
      const [deals, setDeals] = useState([deal({ contact: 'Old desk' })])
      return (
        <SponsorPipelineView
          deals={deals}
          today="2026-12-28"
          send={async () => DEAL_CHANGED}
          reload={async () => {
            setDeals([deal({ contact: 'Their desk', updatedAt: 2 })])
            return null
          }}
        />
      )
    }
    cy.mount(<Conflict />)
    cy.contains('button', 'Open').click()
    cy.get('[data-testid="deal-contact"]').clear()
    cy.get('[data-testid="deal-contact"]').type('My desk')
    cy.contains('button', 'Save').click()
    cy.get('[role="alert"]').should('contain', 'What you typed is still here.')
    cy.get('[role="alert"]').should('not.contain', 'Refresh')
    cy.get('[data-testid="deal-contact"]').should('have.value', 'My desk')
    cy.contains('button', 'Load the latest version').click()
    cy.get('[data-testid="deal-contact"]').should('have.value', 'Their desk')
    cy.get('[role="alert"]').should('not.exist')
    cy.contains('Saved').should('not.exist')
  })

  it('warns, without blocking, when a deal is marked Signed beyond the spots', () => {
    mount([
      deal({ packageId: 'title' }),
      deal({ id: 'd2', company: 'Rival Rigs', packageId: 'title', stage: 'won' }),
    ])
    cy.contains('li', 'Acme Drills').should('contain', 'Water Ice has no title sponsor spots left.')
    cy.contains('button', 'Open').click()
    cy.get('[data-testid="deal-spots"]').should('not.exist')
    cy.get('[data-testid="deal-stage"]').select('Signed')
    cy.get('[data-testid="deal-spots"]').should('contain', 'goes over the limit')
    cy.contains('button', 'Save').click()
    cy.get('@send').should('have.been.calledWithMatch', { action: 'save', id: 'd1' })
  })

  it('keeps a deal on screen after its new stage is saved', () => {
    const Signing = () => {
      const [deals, setDeals] = useState([deal({})])
      return (
        <SponsorPipelineView
          deals={deals}
          today="2026-12-28"
          send={async () => {
            setDeals([deal({ stage: 'won', updatedAt: 2 })])
            return null
          }}
          reload={async () => null}
        />
      )
    }
    cy.mount(<Signing />)
    cy.contains('button', 'Open').click()
    cy.get('[data-testid="deal-stage"]').select('Signed')
    cy.contains('button', 'Save').click()
    cy.contains('[role="status"]', 'Saved')
    cy.contains('li', 'Acme Drills').contains('button', 'Close').click()
    cy.contains('li', 'Acme Drills').should('not.exist')
  })

  it('does not delete on a double click', () => {
    mount([deal({})])
    cy.contains('button', 'Open').click()
    cy.contains('button', 'Delete this company').dblclick()
    cy.contains('button', 'Yes, delete Acme Drills').should('be.visible')
    cy.get('@send').should('not.have.been.called')
    cy.contains('button', 'Keep it').click()
    cy.contains('button', 'Yes, delete Acme Drills').should('not.exist')
  })

  it('lets the same import file be chosen again', () => {
    mount([], 'Acme Drills: Choose a prize.')
    cy.contains('button', 'Import a list').click()
    cy.get('input[type="file"]').selectFile({
      contents: Cypress.Buffer.from('[{"name":"Acme Drills"}]'),
      fileName: 'prospects.json',
      mimeType: 'application/json',
    })
    cy.get('[role="alert"]').should('contain', 'Choose a prize.')
    cy.get('@send').should('have.been.calledWithMatch', { action: 'import' })
    cy.get('input[type="file"]').should('have.value', '')
  })
})
