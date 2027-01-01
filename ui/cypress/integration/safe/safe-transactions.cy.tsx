import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { USDC_ADDRESSES } from 'const/config'
import { ethers } from 'ethers'
import SafeTransactions from '@/components/safe/SafeTransactions'

describe('SafeTransactions', () => {
  let mockSafeData: any
  const mockAddress = '0xdef'

  beforeEach(() => {
    // Create stubs inside beforeEach
    const queueSafeTxStub = cy.stub().resolves('0x123')
    const addSignerStub = cy.stub().resolves('0x123')
    const removeSignerStub = cy.stub().resolves('0x123')
    const changeThresholdStub = cy.stub().resolves('0x123')
    const signPendingTransactionStub = cy.stub().resolves()
    const executeTransactionStub = cy.stub().resolves()
    const rejectTransactionStub = cy.stub().resolves()
    const fetchPendingTransactionsStub = cy.stub().resolves()

    // Create mockSafeData with stubs
    mockSafeData = {
      safe: undefined,
      queueSafeTx: queueSafeTxStub,
      lastSafeTxExecuted: null,
      addSigner: addSignerStub,
      removeSigner: removeSignerStub,
      changeThreshold: changeThresholdStub,
      signPendingTransaction: signPendingTransactionStub,
      executeTransaction: executeTransactionStub,
      rejectTransaction: rejectTransactionStub,
      threshold: 2,
      owners: [mockAddress, '0xabc'],
      pendingTransactions: [
        {
          safeTxHash: '0x123',
          nonce: 1,
          to: '0x0724d0eb7b6d32AEDE6F9e492a5B1436b537262b',
          value: ethers.utils.parseEther('1').toString(),
          data: '0x',
          dataDecoded: null,
          confirmations: [], // Empty confirmations to ensure !hasSigned
          confirmationsRequired: 2,
          isExecuted: false,
          operation: 0,
          submissionDate: new Date().toISOString(),
          modified: new Date().toISOString(),
          blockNumber: null,
          transactionHash: null,
          safeTxGas: 0,
          baseGas: 0,
          gasPrice: '0',
          gasToken: '0x0000000000000000000000000000000000000000',
          refundReceiver: '0x0000000000000000000000000000000000000000',
          isSuccessful: null,
          signatures: null,
        },
      ],
      isLoadingTransactions: false,
      transactionsToSign: [],
      transactionsToExecute: [],
      fetchPendingTransactions: fetchPendingTransactionsStub,
      currentNonce: 1,
    }

    cy.mountNextRouter('/')

    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={mockSafeData} />
      </TestnetProviders>
    )
  })

  it('renders transactions section', () => {
    cy.get('[data-testid="transactions-section"]').should('exist')
    cy.get('[data-testid="transactions-title"]').should('contain', 'Pending transactions')
  })

  it('displays list of pending transactions', () => {
    cy.get('[data-testid="transactions-list"]').should('exist')
    cy.get('[data-testid="transaction-0x123"]').should('exist')
  })

  it('shows transaction details correctly', () => {
    cy.get('[data-testid="transaction-0x123"]').within(() => {
      cy.get('[data-testid="transaction-nonce-1"]').should('contain', 'Transaction 1')
      cy.get('[data-testid="transaction-to-0x123"]').should(
        'contain',
        '0x0724d0eb7b6d32AEDE6F9e492a5B1436b537262b'
      )
      cy.get('[data-testid="transaction-value-0x123"]').should('contain', '1 ETH')
      cy.get('[data-testid="transaction-confirmations-0x123"]').should('contain', '0 of 2')
    })
  })

  it('toggles transaction data visibility', () => {
    cy.get('[data-testid="toggle-data-0x123"]').click()
    cy.get('[data-testid="transaction-data-0x123"]').should('be.visible')
    cy.get('[data-testid="toggle-data-0x123"]').click()
    cy.get('[data-testid="transaction-data-0x123"]').should('not.exist')
  })

  it('shows signed status for signed transactions', () => {
    const signedSafeData = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          confirmations: [
            {
              owner: mockAddress,
              signature: '0x123',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
          ],
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={signedSafeData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="transaction-0x123"]').within(() => {
      cy.get('[data-testid="signed-status-0x123"]').should('contain', 'You signed this')
    })
  })

  it('shows execute button when transaction has enough confirmations', () => {
    const executableSafeData = {
      ...mockSafeData,
      currentNonce: 1,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          nonce: 1,
          confirmations: [
            {
              owner: mockAddress,
              signature: '0x123',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
            {
              owner: '0xabc',
              signature: '0x456',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
          ],
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={executableSafeData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="execute-transaction-0x123"]').should('exist')
  })

  it('shows no transactions message when there are no pending transactions', () => {
    const emptySafeData = {
      ...mockSafeData,
      pendingTransactions: [],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={emptySafeData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="no-transactions-message"]').should('contain', 'No pending transactions')
  })

  it('shows reject button after signing when transaction is not executed', () => {
    const signedButNotExecutedSafeData = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          nonce: 1,
          data: '0x123',
          dataDecoded: {
            method: 'transfer',
            args: [],
          },
          confirmations: [
            {
              owner: mockAddress,
              signature: '0x123',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
          ],
          isExecuted: false,
        },
      ],
    }

    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={signedButNotExecutedSafeData} />
      </TestnetProviders>
    )

    cy.get('[data-testid="transaction-0x123"]').within(() => {
      cy.get('[data-testid="signed-status-0x123"]').should('contain', 'You signed this')
      cy.get('[data-testid="reject-after-sign-0x123"]').should('exist')
    })
  })

  it('does not show execute button when transaction has enough confirmations but wrong nonce', () => {
    const executableSafeData = {
      ...mockSafeData,
      currentNonce: 2, // Different from transaction's nonce
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          nonce: 1,
          confirmations: [
            {
              owner: mockAddress,
              signature: '0x123',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
            {
              owner: '0xabc',
              signature: '0x456',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
          ],
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={executableSafeData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="execute-transaction-0x123"]').should('not.exist')
  })

  it('handles transactions with undefined confirmations', () => {
    const safeDataWithUndefinedConfirmations = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          confirmations: undefined,
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={safeDataWithUndefinedConfirmations} />
      </TestnetProviders>
    )
    cy.get('[data-testid="transaction-0x123"]').should('exist')
    cy.get('[data-testid="transaction-confirmations-0x123"]').should('contain', '0 of 2')
  })

  it('groups transactions by nonce', () => {
    const groupedSafeData = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          safeTxHash: '0x123',
          nonce: 1,
        },
        {
          ...mockSafeData.pendingTransactions[0],
          safeTxHash: '0x456',
          nonce: 1,
        },
        {
          ...mockSafeData.pendingTransactions[0],
          safeTxHash: '0x789',
          nonce: 2,
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={groupedSafeData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="transaction-group-1"]').should('exist')
    cy.get('[data-testid="transaction-group-2"]').should('exist')
    cy.get('[data-testid="duplicate-nonce-warning-1"]').should('exist')
    cy.get('[data-testid="duplicate-nonce-warning-2"]').should('not.exist')
  })

  it('says what an ETH transfer sends', () => {
    const ethTransferData = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          data: '0x',
          value: ethers.utils.parseEther('1').toString(),
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={ethTransferData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="transaction-method-0x123"]').should('contain', 'Send 1 ETH')
  })

  it('shows a USDC send amount without expanding transaction details', () => {
    const recipient = '0x0724d0eb7b6d32AEDE6F9e492a5B1436b537262b'
    const usdcData = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          to: USDC_ADDRESSES.arbitrum,
          value: '0',
          data: new ethers.utils.Interface([
            'function transfer(address to, uint256 value)',
          ]).encodeFunctionData('transfer', [recipient, '250500000']),
          dataDecoded: {
            method: 'transfer',
            parameters: [
              { name: 'to', type: 'address', value: recipient },
              { name: 'value', type: 'uint256', value: '250500000' },
            ],
          },
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={usdcData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="transaction-method-0x123"]').should('contain', 'Send 250.5 USDC')
    cy.get('[data-testid="transaction-to-0x123"]').should('contain', recipient)
    cy.get('[data-testid="transaction-value-0x123"]').should('contain', '250.5 USDC')
    cy.get('[data-testid="transaction-data-0x123"]').should('not.exist')
  })

  it('shows a treasury token amount from the safe balance list', () => {
    const wbtc = '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f'
    const tokenData = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          to: wbtc,
          value: '0',
          data: new ethers.utils.Interface([
            'function transfer(address to, uint256 value)',
          ]).encodeFunctionData('transfer', [
            '0x0724d0eb7b6d32AEDE6F9e492a5B1436b537262b',
            '150000000',
          ]),
          dataDecoded: {
            method: 'transfer',
            parameters: [
              { value: '0x0724d0eb7b6d32AEDE6F9e492a5B1436b537262b' },
              { value: '150000000' },
            ],
          },
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions
          address={mockAddress}
          safeData={tokenData}
          tokenBalances={[
            {
              tokenAddress: wbtc,
              token: { symbol: 'WBTC', decimals: 8 },
            },
          ]}
        />
      </TestnetProviders>
    )
    cy.get('[data-testid="transaction-value-0x123"]').should('contain', '1.5 WBTC')
    cy.get('[data-testid="transaction-method-0x123"]').should('contain', 'Send 1.5 WBTC')
    cy.get('[data-testid="transaction-data-0x123"]').should('not.exist')
  })

  it('does not show a delegate call as a payment', () => {
    const [payment] = mockSafeData.pendingTransactions
    cy.mount(
      <TestnetProviders>
        <SafeTransactions
          address={mockAddress}
          safeData={{ ...mockSafeData, pendingTransactions: [{ ...payment, operation: 1 }] }}
        />
      </TestnetProviders>
    )
    cy.get('[data-testid="transaction-method-0x123"]').should('not.contain', 'Send')
    cy.get('[data-testid="transaction-0x123"]').should('contain', 'runs as the treasury')
  })

  it('does not say there is nothing pending when the list did not load', () => {
    cy.mount(
      <TestnetProviders>
        <SafeTransactions
          address={mockAddress}
          safeData={{ ...mockSafeData, pendingTransactions: [], transactionsFailed: true }}
        />
      </TestnetProviders>
    )
    cy.get('[data-testid="no-transactions-message"]').should('not.exist')
    cy.contains('button', 'Try again').click()
    cy.then(() => {
      expect(mockSafeData.fetchPendingTransactions).to.have.been.calledOnce
    })
  })

  it('says which transaction a rejection cancels', () => {
    const rejectionData = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          data: '0x',
          value: '0',
          dataDecoded: {
            method: 'rejectTransaction',
            parameters: [],
          },
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={rejectionData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="transaction-method-0x123"]').should('contain', 'Cancel transaction 1')
  })

  it('shows sign button when there is a rejection in the group', () => {
    const rejectionGroupData = {
      ...mockSafeData,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          safeTxHash: '0x123',
          nonce: 1,
        },
        {
          ...mockSafeData.pendingTransactions[0],
          safeTxHash: '0x456',
          nonce: 1,
          data: '0x',
          value: '0',
          dataDecoded: {
            method: 'rejectTransaction',
            parameters: [],
          },
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={rejectionGroupData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="sign-transaction-with-rejection-0x123"]').should('exist')
    cy.get('[data-testid="reject-transaction-0x123"]').should('not.exist')
  })

  // Regression: an owner can sign ANY pending transaction regardless of nonce
  // ordering. Signing must NOT be gated on the current nonce (only execution
  // is). This reproduces the reported bug where a future-nonce tx only showed
  // a Reject button.
  it('shows sign button for a pending transaction that is not the current nonce', () => {
    const futureNonceData = {
      ...mockSafeData,
      currentNonce: 14,
      threshold: 5,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          safeTxHash: '0xfuture',
          nonce: 15,
          data: '0xabc',
          dataDecoded: { method: 'mintHat', parameters: [] },
          confirmationsRequired: 5,
          // Signed by someone else, but NOT the connected owner.
          confirmations: [
            {
              owner: '0xabc',
              signature: '0x456',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
          ],
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={futureNonceData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="sign-transaction-0xfuture"]').should('exist')
    // It must not be executable yet (not the current nonce).
    cy.get('[data-testid="execute-transaction-0xfuture"]').should('not.exist')
  })

  it('shows blocked-by-nonce indicator when fully signed but not the current nonce', () => {
    const blockedData = {
      ...mockSafeData,
      currentNonce: 20,
      threshold: 2,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          safeTxHash: '0xblocked',
          nonce: 21,
          data: '0xabc',
          dataDecoded: { method: 'mintHat', parameters: [] },
          confirmationsRequired: 2,
          confirmations: [
            {
              owner: mockAddress,
              signature: '0x123',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
            {
              owner: '0xabc',
              signature: '0x456',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
          ],
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={blockedData} />
      </TestnetProviders>
    )
    cy.get('[data-testid="blocked-by-nonce-0xblocked"]').should('contain', '20')
    cy.get('[data-testid="execute-transaction-0xblocked"]').should('not.exist')
  })

  it('calls signPendingTransaction when Sign is clicked', () => {
    cy.get('[data-testid="sign-transaction-0x123"]').click()
    cy.then(() => {
      expect(mockSafeData.signPendingTransaction).to.have.been.calledWith('0x123')
    })
  })

  it('calls rejectTransaction when Reject is clicked, then loads the new transaction', () => {
    cy.get('[data-testid="reject-transaction-0x123"]').click()
    cy.then(() => {
      expect(mockSafeData.rejectTransaction).to.have.been.calledWith('0x123')
      expect(mockSafeData.fetchPendingTransactions).to.have.been.calledAfter(
        mockSafeData.rejectTransaction
      )
    })
  })

  it('opens the execution disclaimer and executes after agreeing', () => {
    const executableSafeData = {
      ...mockSafeData,
      currentNonce: 1,
      pendingTransactions: [
        {
          ...mockSafeData.pendingTransactions[0],
          nonce: 1,
          confirmations: [
            {
              owner: mockAddress,
              signature: '0x123',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
            {
              owner: '0xabc',
              signature: '0x456',
              submissionDate: new Date().toISOString(),
              transactionHash: null,
            },
          ],
        },
      ],
    }
    cy.mount(
      <TestnetProviders>
        <SafeTransactions address={mockAddress} safeData={executableSafeData} />
      </TestnetProviders>
    )

    cy.get('[data-testid="execute-transaction-0x123"]').click()
    // The disclaimer modal should open.
    cy.contains('Execute this transaction').should('exist')
    // Agree, then execute.
    cy.contains('button', 'Execute transaction').should('be.disabled')
    cy.get('input[type="checkbox"]').check({ force: true })
    cy.contains('button', 'Execute transaction').click()
    cy.then(() => {
      expect(executableSafeData.executeTransaction).to.have.been.calledWith('0x123')
    })
  })
})
