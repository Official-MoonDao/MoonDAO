import { mockModule } from '@/cypress/mock/mockModule'
import { DEFAULT_CHAIN_V5 } from 'const/config'
import * as NextRouter from 'next/router'
import { useEffect, useState } from 'react'
import * as CitizenSubscription from '@/lib/citizen/citizenSubscription'
import * as WalletHooks from '@/lib/wallet/hooks'

const ADDRESS = '0x1234567890123456789012345678901234567890'
const DAY = 24 * 60 * 60
const user = { id: 'did:privy:test' }
const mutate = async () => undefined
const wallet = { address: undefined as string | undefined, connected: [{ address: ADDRESS }] }
let rows: any[] = []

// Signed in at once. The wallet and then the lookup each take a moment, as on the site.
mockModule(require.resolve('@/lib/wallet/hooks'), {
  ...WalletHooks,
  useActiveAccount: () => (wallet.address ? { address: wallet.address } : undefined),
  useWallets: () => ({ ready: true, wallets: wallet.connected }),
  useLogin: () => ({ login: () => undefined }),
})
mockModule(require.resolve('@/lib/privy/usePrivyAccount'), {
  usePrivyAccount: () => ({ ready: true, authenticated: true, user }),
})
mockModule(require.resolve('@/lib/swr/useTablelandQuery'), {
  useTablelandQuery: (statement: string | null) => {
    const [data, setData] = useState<any[]>()
    useEffect(() => {
      if (!statement) return
      const timer = setTimeout(() => setData(rows), 300)
      return () => clearTimeout(timer)
    }, [statement])
    return { data, isLoading: Boolean(statement) && !data, error: undefined, mutate }
  },
})
mockModule(require.resolve('@/lib/citizen/citizenSubscription'), {
  ...CitizenSubscription,
  fetchCitizenExpiresAt: async () => Math.floor(Date.now() / 1000) - 3 * DAY,
})
mockModule(require.resolve('@/components/home/ReferralCard'), { default: () => null })
const CitizenProvider = require('@/lib/citizen/CitizenProvider').default
const Dashboard = require('@/pages/dashboard').default

function Site() {
  const [, render] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (wallet.connected.length) wallet.address = ADDRESS
      render(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [])
  return (
    <CitizenProvider selectedChain={DEFAULT_CHAIN_V5}>
      <Dashboard />
    </CitizenProvider>
  )
}

describe('Opening the dashboard while the wallet connects', () => {
  let push: any

  beforeEach(() => {
    window.localStorage.clear()
    wallet.address = undefined
    wallet.connected = [{ address: ADDRESS }]
    rows = []
    cy.mountNextRouter('/dashboard')
    cy.then(() => {
      push = (NextRouter.useRouter() as any).push
    })
  })

  it('keeps an expired citizen here, with the button to extend', () => {
    rows = [{ id: 270, name: 'Ada', owner: ADDRESS }]
    cy.mount(<Site />)
    cy.get('[data-testid="open-renewal-modal-button"]').should('be.visible')
    cy.then(() => expect(push).not.to.have.been.called)
  })

  it('sends somebody who is not a citizen home', () => {
    cy.mount(<Site />)
    cy.then(() => cy.wrap(push).should('have.been.calledWith', '/'))
  })

  it('sends somebody without a wallet home', () => {
    wallet.connected = []
    cy.mount(<Site />)
    cy.then(() => cy.wrap(push).should('have.been.calledWith', '/'))
  })
})
