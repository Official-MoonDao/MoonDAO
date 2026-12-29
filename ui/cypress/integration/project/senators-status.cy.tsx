import { SenatorsStatus } from '@/components/project/SenateVote'

const senators = [
  { address: '0x123', name: 'Frank', hasVoted: true },
  { address: '0x456', name: 'Kara', hasVoted: true },
  { address: '0x789', name: 'Alex', hasVoted: false },
  { address: '0xabc', name: 'EngiBob', hasVoted: false },
]
const count = () => cy.get('[data-testid="senators-count"]')

describe('<SenatorsStatus />', () => {
  it('says that it is loading, without a count', () => {
    cy.mount(<SenatorsStatus senatorVotes={senators} isLoading />)
    cy.get('[data-testid="senators-loading"]').should('contain', 'Loading the senators')
    cy.get('[data-testid="senators-status"]').should('not.exist')
  })

  it('shows nothing without senators', () => {
    cy.mount(<SenatorsStatus senatorVotes={[]} isLoading={false} />)
    cy.get('[data-testid="senators-status"]').should('not.exist')
  })

  it('names who has voted and who has not', () => {
    cy.mount(<SenatorsStatus senatorVotes={senators} isLoading={false} />)
    count().should('have.text', '2 of 4 senators have voted')
    cy.contains('p', 'Voted:').should('have.text', 'Voted: Frank, Kara')
    cy.contains('p', 'Not yet:').should('have.text', 'Not yet: Alex, EngiBob')
  })

  it('leaves out the empty half', () => {
    cy.mount(
      <SenatorsStatus
        senatorVotes={senators.map((s) => ({ ...s, hasVoted: true }))}
        isLoading={false}
      />
    )
    count().should('have.text', '4 of 4 senators have voted')
    cy.get('[data-testid^="senator-voted-"]').should('have.length', 4)
    cy.contains('Not yet:').should('not.exist')

    cy.mount(
      <SenatorsStatus
        senatorVotes={senators.map((s) => ({ ...s, hasVoted: false }))}
        isLoading={false}
      />
    )
    count().should('have.text', '0 of 4 senators have voted')
    cy.get('[data-testid^="senator-pending-"]').should('have.length', 4)
    cy.contains('Voted:').should('not.exist')
  })
})
