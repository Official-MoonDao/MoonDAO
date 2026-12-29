import { VMOONEY_ADDRESSES } from 'const/config'
import { ethers } from 'ethers'
import * as ThirdwebReact from 'thirdweb/react'
import TestnetProviders from '../../mock/TestnetProviders'
import { CYPRESS_CHAIN_SLUG } from '../../mock/config'
import { mockModule, settlePrivyButton } from '../../mock/mockModule'
import { encodeUint, interceptRpc } from '../../mock/rpc'

const ACCOUNT = { address: '0x1234567890123456789012345678901234567890' }
const calls: { spender: string }[] = []
let allowance = 0n

// `require.resolve` finds thirdweb's CommonJS build, but the app imports the ESM one.
const thirdwebReactId = Object.keys(require.cache).find(
  (id) => require.cache[id]?.exports === ThirdwebReact
)
mockModule(thirdwebReactId as string, { ...ThirdwebReact, useActiveAccount: () => ACCOUNT })
mockModule(require.resolve('@/lib/tokens/approve'), {
  approveToken: async () => ({}),
  revokeAllowance: async ({ spender }: { spender: string }) => {
    calls.push({ spender })
    allowance = 0n
    return {}
  },
})
const Lock = require('@/pages/lock').default

const ALLOWANCE = ethers.utils.id('allowance(address,address)').slice(0, 10)

describe('Taking back the lock contract permission', () => {
  beforeEach(() => {
    calls.length = 0
    allowance = 5n * 10n ** 18n
    cy.mountNextRouter('/lock')
    cy.intercept({ hostname: 'auth.privy.io' }, { forceNetworkError: true })
    interceptRpc((method, params) =>
      method === 'eth_call' && String(params[0]?.data).startsWith(ALLOWANCE)
        ? encodeUint(allowance)
        : undefined
    )
  })

  it('names the lock contract, then clears the notice', () => {
    cy.mount(
      <TestnetProviders>
        <Lock />
      </TestnetProviders>
    )
    cy.contains('button', 'Take back the permission').should('be.visible')
    settlePrivyButton()
    cy.contains('button', 'Take back the permission').click()
    cy.wrap(calls).should('deep.equal', [{ spender: VMOONEY_ADDRESSES[CYPRESS_CHAIN_SLUG] }])
    cy.contains('Take back the permission').should('not.exist')
  })
})
