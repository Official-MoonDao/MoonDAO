import React from 'react'
import { buildRenewalPipeline, expiryClusters } from '@/lib/subscription/renewalPipeline'
import { RenewalsReportView, type RenewalSection } from '@/components/executive/RenewalsDashboard'
import TeamRenewalNotice from '@/components/subscription/TeamRenewalNotice'

const DAY = 24 * 60 * 60
const NOW = Date.UTC(2026, 11, 28) / 1000

function section(
  kind: 'team' | 'citizen',
  days: (number | null)[],
  yearEth: number
): RenewalSection {
  const pipeline = buildRenewalPipeline(
    days.map((day, i) => ({
      kind,
      tokenId: String(i + 1),
      name: `${kind === 'team' ? 'Team' : 'Citizen'} ${i + 1}`,
      expiresAt: day == null ? null : NOW + day * DAY,
      yearEth,
    })),
    NOW
  )
  return {
    ...pipeline,
    rows: pipeline.rows.map((row) => ({
      ...row,
      website: row.tokenId === '1' ? 'javascript:alert(1)' : 'example.org',
    })),
    clusters: expiryClusters(pipeline.rows),
    warnings: [],
  }
}

describe('<RenewalsReportView />', () => {
  it('totals what is reachable, lists who to contact, and drafts a message', () => {
    cy.mount(
      <RenewalsReportView
        report={{
          asOf: NOW,
          ethUsd: 1500,
          teams: section('team', [10, 47, 47, 47, 200, null], 0.36),
          citizens: section('citizen', [-10, -200], 0.027),
        }}
      />
    )
    // Four Teams and one just-expired Citizen: 1.467 ETH.
    cy.get('[data-testid="renewals-value"]').should('have.text', '$2,201')
    cy.contains('3 fall due on February 13, 2027')
    cy.contains('1 left out because the expiry could not be read')
    cy.get('[data-testid^="renewal-team-"]').should('have.length', 4)
    cy.get('[data-testid="renewal-team-1"]').contains('Website').should('not.exist')
    cy.get('[data-testid="renewal-team-2"]')
      .contains('a', 'Website')
      .should('have.attr', 'href', 'https://example.org/')
    cy.get('[data-testid="renewal-team-1"]').contains('Write message').click()
    cy.get('#draft-team-1').should('contain.value', '/renew/team/1')
    cy.contains('button', 'Citizens').click()
    cy.get('[data-testid^="renewal-citizen-"]').should('have.length', 1)
    cy.contains('button', 'Expired over 30 days ago').click()
    cy.get('[data-testid="renewal-citizen-2"]').should('exist')
  })

  it('says so when one list could not be read', () => {
    cy.mount(
      <RenewalsReportView
        report={{
          asOf: NOW,
          ethUsd: null,
          teams: null,
          citizens: section('citizen', [5], 0.027),
        }}
      />
    )
    cy.contains('This list could not be read')
    cy.contains('so this is too low')
    cy.get('[data-testid="renewals-value"]').should('have.text', '0.027 ETH')
  })
})

describe('<TeamRenewalNotice />', () => {
  const notice = (days: number) => (
    <TeamRenewalNotice tokenId="0" expiresAt={NOW + days * DAY} nowSec={NOW} />
  )

  it('stays hidden until 60 days out', () => {
    cy.mount(notice(61))
    cy.get('[data-testid="team-renewal-notice"]').should('not.exist')
  })

  it('links to the renewal page, including for Team 0', () => {
    cy.mount(notice(47))
    cy.contains('expires in 47 days')
    cy.contains('a', 'Review and extend').should('have.attr', 'href', '/renew/team/0')
  })

  it('changes once the membership has expired', () => {
    cy.mount(notice(-3))
    cy.contains('expired 3 days ago')
    cy.contains('bring your profile, jobs and listings back')
  })
})
