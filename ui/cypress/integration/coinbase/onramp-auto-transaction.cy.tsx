import * as NextRouter from 'next/router'
import { useState } from 'react'
import { useOnrampAutoTransaction } from '@/lib/coinbase/useOnrampAutoTransaction'

const ADDRESS = '0x1234567890123456789012345678901234567890'
const restoreCache = () => ({ formData: { usdAmount: '50' } })

type CheckoutProps = {
  onPay: () => any
  onRefetch?: () => Promise<void>
  onFundsMissing?: () => void
  onClose?: () => void
}

/** Reads its balance from state, the way the mission checkout does. */
function Checkout({
  onPay,
  onRefetch = async () => {},
  onFundsMissing,
  onClose,
  funded,
}: CheckoutProps & { funded: boolean }) {
  useOnrampAutoTransaction({
    address: ADDRESS,
    context: 'mission',
    expectedChainSlug: 'arbitrum',
    refetchNativeBalance: onRefetch,
    onTransaction: onPay,
    checkBalanceSufficient: async () => funded,
    restoreCache,
    delayMs: 100,
    maxAttempts: onFundsMissing ? 3 : undefined,
    onFundsMissing,
  })
  return <button onClick={onClose}>Close</button>
}

function Page(props: CheckoutProps) {
  const [funded, setFunded] = useState(false)
  const [open, setOpen] = useState(true)
  return (
    <>
      <button onClick={() => setFunded(true)}>Money arrives</button>
      <button onClick={() => setOpen(false)}>Leave</button>
      {open && <Checkout {...props} funded={funded} />}
    </>
  )
}

describe('useOnrampAutoTransaction', () => {
  let router: any

  beforeEach(() => {
    cy.intercept('POST', '/api/coinbase/verify-onramp-jwt', {
      valid: true,
      payload: { address: ADDRESS, chainSlug: 'arbitrum', context: 'mission' },
    }).as('verify')
    router = {
      isReady: true,
      pathname: '/mission/4',
      query: { onrampSuccess: 'true' },
      replace: cy.stub().as('replace'),
    }
    cy.stub(NextRouter, 'useRouter').callsFake(() => router)
    cy.window().then((win) => win.localStorage.setItem('onrampJWT', 'paid'))
  })

  /** The wait has started and found nothing. */
  const waitUntilChecking = () => cy.get('@refetch').its('callCount').should('be.greaterThan', 1)

  it('pays once the money arrives, even when it was missing at first', () => {
    cy.mount(<Page onPay={cy.stub().as('pay')} onRefetch={cy.stub().as('refetch').resolves()} />)

    waitUntilChecking()
    cy.get('@pay').should('not.have.been.called')
    cy.contains('button', 'Money arrives').click()
    cy.get('@pay').should('have.been.calledOnce')
    cy.get('@replace').should('have.been.called')
  })

  it('does not send a payment again after it failed', () => {
    const onPay = cy.stub().as('pay').rejects(new Error('Timed out waiting for the transaction'))
    cy.mount(<Page onPay={onPay} />)

    cy.wait('@verify')
    cy.contains('button', 'Money arrives').click()
    cy.get('@replace').should('have.been.called')
    cy.get('@pay').should('have.been.calledOnce')
  })

  it('says so when the money never arrives', () => {
    cy.mount(<Page onPay={cy.stub().as('pay')} onFundsMissing={cy.stub().as('missing')} />)

    cy.wait('@verify')
    cy.get('@missing').should('have.been.calledOnce')
    cy.get('@pay').should('not.have.been.called')
    cy.window().then((win) => expect(win.localStorage.getItem('onrampJWT')).to.equal(null))
  })

  it('does not pay after the checkout is closed', () => {
    const onClose = () => {
      router = { ...router, query: {} }
    }
    cy.mount(
      <Page
        onPay={cy.stub().as('pay')}
        onRefetch={cy.stub().as('refetch').resolves()}
        onClose={onClose}
      />
    )

    waitUntilChecking()
    cy.contains('button', 'Close').click()
    cy.contains('button', 'Money arrives').click()
    // Time for several more balance checks, had the wait gone on.
    // eslint-disable-next-line cypress/no-unnecessary-waiting
    cy.wait(1000)
    cy.get('@pay').should('not.have.been.called')
  })

  it('stops checking after the buyer leaves the page', () => {
    cy.mount(<Page onPay={cy.stub().as('pay')} onRefetch={cy.stub().as('refetch').resolves()} />)

    waitUntilChecking()
    cy.contains('button', 'Leave').click()
    cy.get('@refetch').then((refetch: any) => {
      const checks = refetch.callCount
      // eslint-disable-next-line cypress/no-unnecessary-waiting
      cy.wait(1000).then(() => expect(refetch.callCount).to.be.at.most(checks + 1))
    })
  })
})
