import { useState } from 'react'
import { useEnsureWallet } from '@/lib/privy/useEnsureWallet'

function Harness({ create, start = true }: { create: () => Promise<unknown>; start?: boolean }) {
  const [hasWallet, setHasWallet] = useState(false)
  useEnsureWallet({
    needed: start && !hasWallet,
    userId: 'user-1',
    createWallet: () => create().then(() => setHasWallet(true)),
  })
  return <p>{hasWallet ? 'has wallet' : 'no wallet'}</p>
}

describe('useEnsureWallet', () => {
  it('creates one wallet for an account without one', () => {
    const create = cy.stub().resolves()
    cy.mount(<Harness create={create} />)
    cy.contains('has wallet')
    cy.wait(1500)
    cy.then(() => expect(create).to.have.callCount(1))
  })

  it('tries again after a failure', () => {
    const create = cy.stub()
    create.onFirstCall().rejects(new Error('offline'))
    create.onSecondCall().resolves()
    cy.mount(<Harness create={create} />)
    cy.contains('has wallet')
    cy.then(() => expect(create).to.have.callCount(2))
  })

  it('leaves an account that has a wallet alone', () => {
    const create = cy.stub().resolves()
    cy.mount(<Harness create={create} start={false} />)
    cy.wait(500)
    cy.then(() => expect(create).to.have.callCount(0))
  })
})
