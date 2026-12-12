import MissionProfileHeader from '../../../components/mission/MissionProfileHeader'
import TestnetProviders from '../../mock/TestnetProviders'

/**
 * Component-level tests for the MissionProfileHeader's "Overview Flight"
 * (mission id 4) variant — the wrapped-up raise has its progress bar /
 * milestones / Goal tile replaced with success metrics (Contributions,
 * Unique Backers, Median Contribution) and a 30-day Seat Procurement
 * Period panel anchored to the mission deadline.
 */

const baseTeamNFT = {
  metadata: {
    name: 'Overview Crew',
    image: '/Original.png',
    attributes: [],
  },
}

const baseRuleset = [
  {
    start: Math.floor(Date.now() / 1000) - 86400 * 60,
    weight: BigInt('1000000000000000000000000'),
  },
  { reservedPercent: BigInt('0') },
]

const baseToken = {
  tokenAddress: '0x1234567890123456789012345678901234567890',
  tokenSymbol: 'OVERVIEW',
  tokenName: 'Overview Token',
  tokenSupply: BigInt('1000000000000000000000'),
}

const overviewStats = {
  totalContributions: 250,
  uniqueBackers: 173,
  // 0.05 ETH median; at $3000/ETH → $150
  medianAmountWei: '50000000000000000',
  meanAmountWei: '100000000000000000',
  largestAmountWei: '5000000000000000000',
  totalAmountWei: '25000000000000000000',
}

function buildOverviewProps(overrides: Partial<any> = {}) {
  // Deadline 5 days ago by default — well within the 30-day seat
  // procurement window so the countdown should render.
  const deadline = Date.now() - 5 * 86400000
  return {
    mission: {
      id: 4,
      projectId: 224,
      teamId: 1,
      metadata: {
        name: 'Go to Space with Frank White',
        tagline: 'Wrapped-up Overview Flight raise',
        logoUri: '/Original.png',
      },
    },
    teamNFT: baseTeamNFT,
    ruleset: baseRuleset as any,
    fundingGoal: 1e18,
    paymentsCount: overviewStats.totalContributions,
    deadline,
    duration: 'closed',
    deadlinePassed: true,
    refundPeriodPassed: false,
    refundPeriod: 28 * 86400000,
    stage: 2,
    token: baseToken,
    poolDeployerAddress: undefined,
    isManager: false,
    availableTokens: 0,
    availablePayouts: 0,
    sendReservedTokens: () => {},
    sendPayouts: () => {},
    deployLiquidityPool: () => {},
    totalFunding: BigInt('5000000000000000000'),
    balanceWei: BigInt('2000000000000000000'),
    subgraphVolume: '9000000000000000000',
    isLoadingTotalFunding: false,
    setMissionMetadataModalEnabled: undefined,
    setDeployTokenModalEnabled: undefined,
    contributeButton: <button id="mock-contribute-btn">Contribute</button>,
    overviewStats,
    // These tests specifically cover the wrapped-up ("closed") Overview layout,
    // which is now gated on the `overviewRaiseClosed` prop (config flag
    // OVERVIEW_FLIGHT_RAISE_CLOSED). Opt into it so the closed-state coverage
    // stays valid for when the raise is re-closed after the re-open campaign.
    overviewRaiseClosed: true,
    ...overrides,
  }
}

const setupMocks = () => {
  // Cypress matches intercepts in last-registered-first order, so the
  // specific ETH-price intercept must be registered AFTER the catch-all
  // `**/api/**` one to actually win over it.
  cy.intercept('GET', '**/api/**', { fixture: 'empty.json' }).as('apiCalls')
  cy.intercept('POST', '**/api/**', { fixture: 'empty.json' }).as('apiPosts')
  // Privy v3 reads its remote app config (embedded_wallet_config.ethereum)
  // without guarding. The catch-all above returns {} for auth.privy.io, which
  // makes Privy overwrite its safe built-in default with an empty object and
  // crash. Force that request to error instead so Privy keeps its default.
  cy.intercept({ hostname: 'auth.privy.io' }, { forceNetworkError: true }).as(
    'privyConfig'
  )
  cy.intercept('GET', '**/api/etherscan/eth-price**', {
    statusCode: 200,
    body: { result: { ethusd: '3000' } },
  }).as('ethPrice')
}

describe('MissionProfileHeader — Overview Flight (mission 4) wrapped-up layout', () => {
  beforeEach(() => {
    cy.mountNextRouter('/')
    setupMocks()
  })

  it('does not render the funding progress bar', () => {
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...buildOverviewProps()} />
      </TestnetProviders>
    )
    // The progress bar wrapper carries a distinctive gradient class on its
    // fill element. None should appear inside the funding card.
    cy.get('[data-testid="overview-stats-row"]').should('exist')
    cy.get('.from-blue-500.via-purple-600.to-blue-500').should('not.exist')
  })

  it('does not render the milestones list or "Goal" tile', () => {
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...buildOverviewProps()} />
      </TestnetProviders>
    )
    cy.contains('Goal').should('not.exist')
    cy.contains('Stratospheric balloon seat #1').should('not.exist')
  })

  it('renders the success metrics (Contributions, Unique Backers, Median Contribution)', () => {
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...buildOverviewProps()} />
      </TestnetProviders>
    )
    cy.contains('Contributions').should('be.visible')
    cy.contains('250').should('be.visible')
    cy.get('[data-testid="overview-unique-backers"]').within(() => {
      cy.contains('Unique Backers').should('be.visible')
      cy.contains('173').should('be.visible')
    })
    cy.get('[data-testid="overview-median-contribution"]').within(() => {
      cy.contains('Median Contribution').should('be.visible')
      // 0.05 ETH * $3000 = $150
      cy.contains('$150').should('be.visible')
    })
  })

  it('renders the "contributions are now closed" banner directly above the Seat Procurement panel', () => {
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...buildOverviewProps()} />
      </TestnetProviders>
    )
    cy.get('[data-testid="overview-contributions-closed-banner"]').should(
      'be.visible'
    )
    cy.contains('Contributions are now closed').should('be.visible')
    cy.contains(/Overview Flight raise has wrapped up/).should('be.visible')
    // The banner must precede the Seat Procurement panel in the DOM order
    // so the user reads "closed" before "30-day refund window".
    cy.get(
      '[data-testid="overview-contributions-closed-banner"] ~ [data-testid="overview-seat-procurement-panel"]'
    ).should('exist')
  })

  it('renders the 30-day Seat Procurement Period panel with a live countdown', () => {
    const deadline = Date.now() - 5 * 86400000 // 5 days ago
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...buildOverviewProps({ deadline })} />
      </TestnetProviders>
    )
    cy.get('[data-testid="overview-seat-procurement-panel"]').should('exist')
    cy.contains('Seat Procurement Period').should('be.visible')
    // Expected end date label: deadline + 30 days
    const endLabel = new Date(deadline + 30 * 86400000).toLocaleDateString(
      'en-US',
      { month: 'long', day: 'numeric', year: 'numeric' }
    )
    cy.contains(endLabel).should('be.visible')
    cy.get('[data-testid="overview-seat-procurement-countdown"]').should(
      ($el) => {
        // ~25 days remain (30 - 5). Countdown format starts with "<n>d ".
        expect($el.text()).to.match(/^\d+d\s+\d+h$/)
      }
    )
    cy.contains(/Frank's team has 30 days from the close of the raise/).should(
      'be.visible'
    )
  })

  it('flips to the "period closed" copy after the 30-day window has elapsed', () => {
    // Deadline 45 days ago → past the 30-day procurement window
    const deadline = Date.now() - 45 * 86400000
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...buildOverviewProps({ deadline })} />
      </TestnetProviders>
    )
    cy.get('[data-testid="overview-seat-procurement-panel"]').should('exist')
    cy.contains('Period Closed').should('be.visible')
    cy.contains('Overview Flight Terms and Conditions').should('be.visible')
    cy.get('[data-testid="overview-seat-procurement-countdown"]').should(
      'not.exist'
    )
  })

  it('still separates commitments from the balance and renders the contribute button slot', () => {
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...buildOverviewProps()} />
      </TestnetProviders>
    )
    cy.contains('Held on-chain').should('be.visible')
    cy.contains('Off-chain commitments').should('be.visible')
    cy.get('#mock-contribute-btn').should('exist')
  })
})

describe('MissionProfileHeader — Overview Flight (mission 4) re-opened raise', () => {
  beforeEach(() => {
    cy.mountNextRouter('/')
    setupMocks()
  })

  // With the raise re-opened (overviewRaiseClosed=false) mission 4 keeps its
  // Overview-specific layout but restores the standard live funding UI:
  // progress bar + milestone list + Goal tile, and no closed-state panels.
  const openProps = (overrides: Partial<any> = {}) => {
    const deadline = Date.now() + 10 * 86400000 // 10 days out
    return buildOverviewProps({
      overviewRaiseClosed: false,
      deadline,
      deadlinePassed: false,
      duration: '10d 0h',
      stage: 1,
      ...overrides,
    })
  }

  it('restores the live funding UI and drops the closed-state panels', () => {
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...openProps()} />
      </TestnetProviders>
    )
    // Only the 2 ETH balance counts as held, not the 5 ETH total or 9 ETH lifetime volume.
    cy.get('.from-blue-500.via-purple-600.to-blue-500').should('exist')
    cy.contains('2 ETH (≈$6,000)').should('be.visible')
    cy.contains('$116,500').should('be.visible')
    cy.contains('≈$122,500').should('be.visible')
    cy.contains('49%').should('be.visible')
    cy.contains('28-day refund window configured').should('be.visible')
    cy.contains('Milestone').should('be.visible')
    // The single re-open milestone renders (the $500k Virgin Galactic
    // stretch milestone was dropped from the campaign).
    cy.contains('Target for a second stratospheric seat').should('exist')
    cy.contains('Virgin Galactic two-seat mission').should('not.exist')
    // The deadline tile reads "Open" instead of a day countdown — the
    // re-open runs without a meaningful closing date.
    cy.contains('Open').should('be.visible')
    cy.contains(
      'now we’re raising to send a member of our community to near space alongside Frank White'
    ).should('be.visible')
    // Closed-state UI is gone.
    cy.get('[data-testid="overview-contributions-closed-banner"]').should(
      'not.exist'
    )
    cy.get('[data-testid="overview-seat-procurement-panel"]').should(
      'not.exist'
    )
    cy.get('[data-testid="overview-stats-row"]').should('not.exist')
  })
})

describe('MissionProfileHeader — non-Overview missions are unaffected', () => {
  const baseMission = {
    id: 5,
    projectId: 999,
    teamId: 1,
    metadata: {
      name: 'Other Mission',
      tagline: 'Still uses progress bar / Goal',
      logoUri: '/Original.png',
    },
  }

  const defaultDeadline = Date.now() + 86400000
  const defaultProps = {
    mission: baseMission,
    teamNFT: baseTeamNFT,
    ruleset: baseRuleset as any,
    fundingGoal: 1e18,
    paymentsCount: 5,
    deadline: defaultDeadline,
    duration: '23h 59m',
    deadlinePassed: false,
    refundPeriodPassed: false,
    refundPeriod: defaultDeadline + 60 * 60 * 1000,
    stage: 1,
    token: baseToken,
    poolDeployerAddress: undefined,
    isManager: false,
    availableTokens: 0,
    availablePayouts: 0,
    sendReservedTokens: () => {},
    sendPayouts: () => {},
    deployLiquidityPool: () => {},
    totalFunding: BigInt('500000000000000000'),
    isLoadingTotalFunding: false,
    setMissionMetadataModalEnabled: undefined,
    setDeployTokenModalEnabled: undefined,
    contributeButton: <button id="mock-contribute-btn-other">Contribute</button>,
  }

  beforeEach(() => {
    cy.mountNextRouter('/')
    setupMocks()
  })

  it('still renders the Goal tile and Deadline tile for non-overview missions', () => {
    cy.mount(
      <TestnetProviders>
        <MissionProfileHeader {...defaultProps} />
      </TestnetProviders>
    )
    cy.contains('Goal').should('be.visible')
    cy.contains('Deadline').should('be.visible')
    cy.contains('Contributions').should('be.visible')
    cy.get('[data-testid="overview-seat-procurement-panel"]').should(
      'not.exist'
    )
    cy.get('[data-testid="overview-stats-row"]').should('not.exist')
  })
})
