import { mockModule } from '@/cypress/mock/mockModule'
import { DEFAULT_CHAIN_V5 } from 'const/config'
import { useContext } from 'react'
import * as ThirdwebReact from 'thirdweb/react'
import CitizenContext from '@/lib/citizen/citizen-context'
import * as CitizenSubscription from '@/lib/citizen/citizenSubscription'

const DAY = 24 * 60 * 60
const ADDRESS = '0x1234567890123456789012345678901234567890'
const TOKEN_ID = '270'

const chain = { read: async (): Promise<number | null> => null }

// `require.resolve` finds thirdweb's CommonJS build, but the app imports the ESM one.
const thirdwebReactId = Object.keys(require.cache).find(
  (id) => require.cache[id]?.exports === ThirdwebReact
)
mockModule(thirdwebReactId as string, {
  ...ThirdwebReact,
  useActiveAccount: () => ({ address: ADDRESS }),
})
const user = { id: 'did:privy:test' }
mockModule(require.resolve('@/lib/privy/usePrivyAccount'), {
  usePrivyAccount: () => ({ ready: true, authenticated: true, user }),
})
const rows = [{ id: Number(TOKEN_ID), name: 'Ada', owner: ADDRESS }]
const mutate = async () => undefined
mockModule(require.resolve('@/lib/swr/useTablelandQuery'), {
  useTablelandQuery: () => ({ data: rows, isLoading: false, error: undefined, mutate }),
})
mockModule(require.resolve('@/lib/citizen/citizenSubscription'), {
  ...CitizenSubscription,
  // The real cache rules with the contract read swapped out.
  fetchCitizenExpiresAt: async (tokenId: string, _chain: unknown, opts?: { fresh?: boolean }) => {
    const cached = opts?.fresh
      ? undefined
      : CitizenSubscription.getCachedCitizenExpiry(tokenId, DEFAULT_CHAIN_V5.id)
    return cached ?? chain.read()
  },
})
const CitizenProvider = require('@/lib/citizen/CitizenProvider').default

function Expiry() {
  const { subscriptionExpiresAt, isLoading } = useContext(CitizenContext)
  return (
    <p data-testid="expiry" data-loading={String(isLoading)}>
      {String(subscriptionExpiresAt)}
    </p>
  )
}

function mountProvider() {
  cy.mount(
    <CitizenProvider selectedChain={DEFAULT_CHAIN_V5}>
      <Expiry />
    </CitizenProvider>
  )
}

describe('CitizenProvider expiration date', () => {
  const now = Math.floor(Date.now() / 1000)
  const mintedYear = now + 365 * DAY
  const freeMonth = now + 30 * DAY

  beforeEach(() => {
    window.localStorage.clear()
  })

  it('corrects a full-year date cached before the free month was applied', () => {
    CitizenSubscription.setCachedCitizenExpiry(TOKEN_ID, mintedYear, DEFAULT_CHAIN_V5.id)
    chain.read = async () => freeMonth

    mountProvider()

    cy.get('[data-testid="expiry"]').should('have.text', String(freeMonth))
  })

  it('keeps the cached date when the chain cannot be read', () => {
    CitizenSubscription.setCachedCitizenExpiry(TOKEN_ID, freeMonth, DEFAULT_CHAIN_V5.id)
    const read = cy.stub().resolves(null).as('read')
    chain.read = read

    mountProvider()

    cy.get('@read').should('have.been.called')
    cy.get('[data-testid="expiry"]')
      .should('have.text', String(freeMonth))
      .and('have.attr', 'data-loading', 'false')
  })

  it('stops loading with no date when nothing is cached and the read fails', () => {
    chain.read = async () => null

    mountProvider()

    cy.get('[data-testid="expiry"]')
      .should('have.attr', 'data-loading', 'false')
      .and('have.text', 'undefined')
  })
})
