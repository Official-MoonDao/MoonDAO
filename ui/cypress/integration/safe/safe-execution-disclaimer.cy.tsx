import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { mockModule } from '@/cypress/mock/mockModule'
import { Toaster } from 'react-hot-toast'
import { SafeActionFailedError } from '@/lib/safe/executionResult'

mockModule(require.resolve('@/components/privy/PrivyWeb3Button'), {
  PrivyWeb3Button: ({ label, action, isDisabled }: any) => (
    <button disabled={isDisabled} onClick={() => action()}>
      {label}
    </button>
  ),
})
const SafeExecutionDisclaimer = require('@/components/safe/SafeExecutionDisclaimer').default

const transaction = {
  safeTxHash: '0xabc',
  nonce: 1,
  data: '0x',
  to: '0x' + '1'.repeat(40),
  value: '1000000000000000000',
  confirmations: [],
  confirmationsRequired: 1,
}

describe('<SafeExecutionDisclaimer />', () => {
  const execute = (onExecute: () => Promise<void>) => {
    cy.mountNextRouter('/')
    cy.mount(
      <TestnetProviders>
        <SafeExecutionDisclaimer
          safeData={{ pendingTransactions: [transaction] }}
          setEnabled={() => {}}
          safeTxHash="0xabc"
          onExecute={onExecute}
        />
        <Toaster />
      </TestnetProviders>
    )
    cy.get('input[type="checkbox"]').click({ force: true })
    cy.contains('button', 'Execute Transaction').should('be.enabled').click()
  }

  it('says so when the action inside failed', () => {
    execute(async () => {
      throw new SafeActionFailedError()
    })
    cy.contains('the action inside it failed').should('exist')
    cy.contains('executed successfully').should('not.exist')
  })

  it('says so when it worked', () => {
    execute(async () => {})
    cy.contains('Transaction executed successfully!').should('exist')
  })
})
