import { useState } from 'react'
import { RenewalQuote, useRenewalQuote } from '@/lib/subscription/useRenewalQuote'

type Read = {
  years: number
  answer: (quote: RenewalQuote) => void
  fail: (err: Error) => void
}

const price = (years: number) => ({
  treasury: BigInt(years * 27),
  total: BigInt(years * 36),
})

describe('useRenewalQuote', () => {
  let reads: Read[]

  function Extend() {
    const [years, setYears] = useState(3)
    const { quote, isLoading, failed, retry } = useRenewalQuote(
      `citizen:${years}`,
      () =>
        new Promise<RenewalQuote>((answer, fail) => {
          reads.push({ years, answer, fail })
        })
    )
    return (
      <div>
        <button onClick={() => setYears(1)}>1 year</button>
        <button onClick={() => setYears(3)}>3 years</button>
        {failed && <button onClick={retry}>Try again</button>}
        <button disabled={!quote}>{quote ? `Pay ${quote.total}` : 'Pay'}</button>
        <p>{isLoading ? 'Loading' : 'Ready'}</p>
      </div>
    )
  }

  // The read starts in an effect, so it can come after the button is drawn.
  const answer = (read: number, quote: RenewalQuote) => {
    cy.wrap(null).should(() => expect(reads).to.have.length.greaterThan(read))
    cy.then(() => reads[read].answer(quote))
  }

  beforeEach(() => {
    reads = []
    cy.mount(<Extend />)
    cy.contains('button', 'Pay').should('be.disabled')
  })

  it('has no price to pay while the one for the new years loads', () => {
    answer(0, price(3))
    cy.contains('button', 'Pay 108').should('be.enabled')

    cy.contains('button', '1 year').click()
    cy.contains('button', 'Pay').should('have.text', 'Pay').and('be.disabled')
    cy.contains('Loading').should('be.visible')

    answer(1, price(1))
    cy.contains('button', 'Pay 36').should('be.enabled')
  })

  it('ignores an answer for years that are no longer chosen', () => {
    cy.contains('button', '1 year').click()
    cy.wrap(null).should(() => expect(reads).to.have.length(2))
    cy.then(() => expect(reads.map(({ years }) => years)).to.deep.equal([3, 1]))
    answer(1, price(1))
    cy.contains('button', 'Pay 36').should('be.enabled')
    answer(0, price(3))
    cy.contains('button', 'Pay 36').should('be.enabled')
  })

  it('has no price after a failed read, and reads it again when asked', () => {
    answer(0, price(3))
    cy.contains('button', '1 year').click()
    cy.wrap(null).should(() => expect(reads).to.have.length(2))
    cy.then(() => reads[1].fail(new Error('rate limited')))
    cy.contains('button', 'Pay').should('have.text', 'Pay').and('be.disabled')

    cy.contains('button', 'Try again').click()
    answer(2, price(1))
    cy.contains('button', 'Pay 36').should('be.enabled')
  })
})
