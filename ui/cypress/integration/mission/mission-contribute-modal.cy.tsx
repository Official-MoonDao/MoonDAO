import { useState } from 'react'
import * as WalletHooks from '@/lib/wallet/hooks'
import SiteToaster from '@/components/layout/SiteToaster'
import TestnetProviders from '../../mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '../../mock/config'
import { mockModule, settlePrivyButton } from '../../mock/mockModule'
import { interceptRpc, mockReceipt } from '../../mock/rpc'

const ADDRESS = '0x1234567890123456789012345678901234567890'
const TX_HASH = `0x${'ab'.repeat(32)}`
const WEI = 10n ** 18n
let status: '0x0' | '0x1'
// Only ever counts up: thirdweb ignores a block older than the last one it saw.
let block = 1

const ACCOUNT = {
  address: ADDRESS,
  sendTransaction: async () => ({ transactionHash: TX_HASH }),
}
const WALLET = {
  getChain: () => CYPRESS_CHAIN_V5,
  switchChain: async () => {},
}
mockModule(require.resolve('@/lib/wallet/hooks'), {
  ...WalletHooks,
  usePrivy: () => ({ ready: true, authenticated: true, user: {} }),
  useWallets: () => ({ wallets: [{ address: ADDRESS, chainId: `eip155:${CYPRESS_CHAIN_V5.id}` }] }),
  useActiveAccount: () => ACCOUNT,
  useActiveWallet: () => WALLET,
  useActiveWalletChain: () => CYPRESS_CHAIN_V5,
  getAccessToken: async () => 'token',
})
mockModule(require.resolve('@/lib/thirdweb/hooks/useNativeBalance'), {
  useNativeBalance: () => ({
    nativeBalance: 5,
    nativeBalanceWei: 5n * WEI,
    walletChain: CYPRESS_CHAIN_V5,
    refetch: async () => {},
  }),
})
mockModule(require.resolve('@/lib/etherscan/useETHPrice'), {
  default: () => ({ data: 2000, ethPrice: 2000, isLoading: false }),
})
mockModule(require.resolve('@/lib/rpc/useGasPrice'), {
  useGasPrice: () => ({
    effectiveGasPrice: 1_000_000n,
    maxFeePerGas: 1_000_000n,
    maxPriorityFeePerGas: 0n,
  }),
})
const MissionContributeModal = require('@/components/mission/MissionContributeModal').default

const RULESET = [{ weight: 10n ** 21n }, { reservedPercent: 0n }]

function Page({ setModalEnabled }: { setModalEnabled: (enabled: boolean) => void }) {
  const [usdInput, setUsdInput] = useState('100')
  return (
    <TestnetProviders>
      <MissionContributeModal
        mission={{ id: 1, projectId: 7, metadata: { name: 'Test mission' } }}
        token={{ tokenSymbol: 'TEST' }}
        modalEnabled
        setModalEnabled={setModalEnabled}
        primaryTerminalAddress={ADDRESS}
        ruleset={RULESET}
        usdInput={usdInput}
        setUsdInput={setUsdInput}
      />
      {/* The page's layout shows these messages. */}
      <SiteToaster />
    </TestnetProviders>
  )
}

describe('<MissionContributeModal />', () => {
  beforeEach(() => {
    window.localStorage.clear()
    cy.mountNextRouter('/mission/1')
    cy.intercept('**/api/**', { body: {} })
    cy.intercept('POST', '/api/mission/contribution-notification', { body: {} }).as('notify')
    interceptRpc((method) => {
      if (method === 'eth_blockNumber') return `0x${(block++).toString(16)}`
      if (method === 'eth_getTransactionReceipt') return { ...mockReceipt(TX_HASH), status }
      if (method === 'eth_getTransactionCount' || method === 'eth_maxPriorityFeePerGas')
        return '0x1'
      if (method === 'eth_getBlockByNumber') return { baseFeePerGas: '0x1' }
      return undefined
    })
    cy.intercept('POST', '/api/rpc/estimate-gas', { body: { gasEstimate: '180000' } })
    cy.intercept({ hostname: 'auth.privy.io' }, { forceNetworkError: true })
  })

  const contribute = () => {
    cy.mount(<Page setModalEnabled={cy.stub().as('setModalEnabled')} />)
    cy.get('#contribution-contributor-email-direct').type('ada@lunar.space')
    cy.get('#contribution-terms-checkbox').click()
    settlePrivyButton()
    cy.contains('button', 'Contribute $100 USD').should('be.enabled').click()
  }

  it('closes and reports the contribution once it went through', () => {
    status = '0x1'
    contribute()
    cy.get('@setModalEnabled', { timeout: 20000 }).should('have.been.calledWith', false)
    cy.wait('@notify')
  })

  it('does not celebrate a contribution the network turned down', () => {
    status = '0x0'
    contribute()
    cy.contains('The network turned this down', { timeout: 20000 }).should('be.visible')
    cy.get('@setModalEnabled').should('not.have.been.called')
    cy.get('@notify.all').should('have.length', 0)
    cy.contains('button', 'Contribute $100 USD').should('be.enabled')
  })
})
