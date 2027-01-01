import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { arbitrumSepolia, sepolia } from '@/lib/rpc/chains'
import SendModal from '@/components/privy/SendModal'

const GWEI = 10 ** 9

describe('<SendModal /> Max', () => {
  const open = (selectedChain: any, nativeBalance: number) => {
    cy.mountNextRouter('/')
    cy.intercept('GET', '/api/rpc/gas-price*', {
      gasPrice: `0x${(50 * GWEI).toString(16)}`,
      baseFeePerGas: `0x${(50 * GWEI).toString(16)}`,
      maxPriorityFeePerGas: '0x0',
      maxFeePerGas: `0x${(120 * GWEI).toString(16)}`,
    })
    cy.mount(
      <TestnetProviders>
        <SendModal
          account={{ address: '0x' + '1'.repeat(40) }}
          selectedChain={selectedChain}
          setEnabled={() => {}}
          nativeBalance={nativeBalance}
          walletChain={selectedChain}
        />
      </TestnetProviders>
    )
  }

  it('leaves the network fee in the wallet', () => {
    // 120 gwei for 30,000 gas is 0.0036 ETH. A whole number of ETH once read as wei.
    open(sepolia, 2)
    cy.contains('Max leaves about 0.0036 ETH for the network fee.').should('exist')
    cy.contains('button', 'Max').click()
    cy.get('input[type="number"]').should('have.value', '1.9964')
  })

  it('offers no Max when the balance only covers the fee', () => {
    open(arbitrumSepolia, 0.0001)
    cy.contains('button', 'Max').should('be.disabled')
    cy.contains('That may only cover the network fee').should('exist')
  })
})
