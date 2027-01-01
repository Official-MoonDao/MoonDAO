import { CitizenRenewalStatusView } from '@/components/subscription/CitizenRenewalStatus'

const DAY = 24 * 60 * 60

describe('CitizenRenewalStatus', () => {
  const now = Date.UTC(2026, 9, 3, 16, 0, 0)
  const expiresAt = now / 1000 + 200 * DAY

  it('shows the expiration date and a Renew button when citizenship is not close to lapsing', () => {
    const onRenew = cy.stub().as('onRenew')

    cy.mount(<CitizenRenewalStatusView expiresAt={expiresAt} nowMs={now} onRenew={onRenew} />)

    cy.get('[data-testid="citizen-renewal-status"]').should('have.attr', 'data-urgent', 'false')
    cy.get('[data-testid="citizen-renewal-date"]').should('contain', 'Expires')
    cy.get('[data-testid="citizen-renew-button"]').should('contain', 'Extend citizenship').click()
    cy.get('@onRenew').should('have.been.calledOnce')
  })

  it('makes the Extend button stand out within 30 days', () => {
    const soon = now / 1000 + 12 * DAY

    cy.mount(<CitizenRenewalStatusView expiresAt={soon} nowMs={now} onRenew={() => {}} />)

    cy.get('[data-testid="citizen-renewal-status"]').should('have.attr', 'data-urgent', 'true')
    cy.get('[data-testid="citizen-renewal-date"]').should('contain', '12 days left')
    cy.get('[data-testid="citizen-renewal-status"]').should('have.css', 'font-weight', '600')
  })

  it('waits for the last week when told the term is a free month', () => {
    const mountAt = (daysLeft: number) =>
      cy.mount(
        <CitizenRenewalStatusView
          expiresAt={now / 1000 + daysLeft * DAY}
          nowMs={now}
          alertDays={7}
          onRenew={() => {}}
        />
      )

    mountAt(30)
    cy.get('[data-testid="citizen-renewal-status"]').should('have.attr', 'data-urgent', 'false')
    cy.get('[data-testid="citizen-renewal-date"]').should('contain', 'Expires')

    mountAt(7)
    cy.get('[data-testid="citizen-renewal-status"]').should('have.attr', 'data-urgent', 'true')
    cy.get('[data-testid="citizen-renewal-date"]').should('contain', '7 days left')
  })
})
