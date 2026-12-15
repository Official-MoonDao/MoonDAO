import { encodeUint } from '@/cypress/mock/rpc'
import JBV5TerminalStore from 'const/abis/JBV5TerminalStore.json'
import { useState } from 'react'
import { decodeFunctionData } from 'viem'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'

type RpcCall = { jsonrpc: string; id: number; method: string; params: any[] }

describe('useTotalFunding', () => {
  it('rejects stale balances before effects, on errors and after out-of-order reads', () => {
    cy.mountNextRouter('/')
    let finishSlowRead: (value: bigint) => void
    const slowRead = new Promise<bigint>((resolve) => {
      finishSlowRead = resolve
    })
    let markSlowReadStarted: () => void
    const slowReadStarted = new Promise<void>((resolve) => {
      markSlowReadStarted = resolve
    })
    let rpcCalls = 0

    const answer = async (call: RpcCall) => {
      if (call.method !== 'eth_call') {
        return { jsonrpc: '2.0', id: call.id, result: '0xaa36a7' }
      }
      rpcCalls += 1
      const { functionName, args } = decodeFunctionData({
        abi: JBV5TerminalStore.abi,
        data: call.params[0].data,
      })
      const projectId = Number(args?.[1])
      if (functionName === 'usedPayoutLimitOf') {
        return { jsonrpc: '2.0', id: call.id, result: encodeUint(1n) }
      }
      if (projectId === 1) {
        return { jsonrpc: '2.0', id: call.id, result: encodeUint(10n) }
      }
      if (projectId === 2) {
        markSlowReadStarted()
        const value = await slowRead
        return { jsonrpc: '2.0', id: call.id, result: encodeUint(value) }
      }
      if (projectId === 3) {
        return {
          jsonrpc: '2.0',
          id: call.id,
          error: { code: -32000, message: 'Balance unavailable' },
        }
      }
      return { jsonrpc: '2.0', id: call.id, result: encodeUint(0n) }
    }

    // Component tests run on Cypress's webpack dev server (no Next /api/rpc
    // route) and webpack ESM bindings bypass cy.stub(thirdweb, 'readContract'),
    // so mock at the JSON-RPC network boundary.
    cy.intercept('POST', '**/api/rpc/**', (req) => {
      const body = req.body
      const calls = Array.isArray(body) ? body : [body]
      const isSlowBatch = calls.some((call) => {
        if (call.method !== 'eth_call') return false
        const { functionName, args } = decodeFunctionData({
          abi: JBV5TerminalStore.abi,
          data: call.params[0].data,
        })
        return functionName === 'balanceOf' && Number(args?.[1]) === 2
      })
      if (isSlowBatch) req.alias = 'slowRpc'

      if (Array.isArray(body)) {
        return Promise.all(body.map(answer)).then((responses) => {
          req.reply(responses)
        })
      }
      return answer(body).then((response) => {
        req.reply(response)
      })
    }).as('rpc')

    const frames: Array<{ id: number; held: bigint | null }> = []

    function Probe() {
      const [id, setId] = useState(1)
      const { balanceWei, totalFunding, isLoading } = useTotalFunding(id)
      frames.push({ id, held: balanceWei })
      return (
        <button onClick={() => setId(id + 1)}>
          {`${id}:${balanceWei}:${totalFunding}:${isLoading}`}
        </button>
      )
    }

    cy.mount(<Probe />)
    cy.contains('button', '1:10:11:false').click()
    // thirdweb may batch project 2's balanceOf + usedPayoutLimitOf in one RPC
    // request, so totalFunding can be 0 (batched) or 1 (unbatched) while held.
    cy.wrap(null).then(() => slowReadStarted)
    cy.contains('button', /^2:null:[01]:true$/).click()
    cy.contains('button', '3:null:1:false').click()
    cy.contains('button', '4:0:1:false').then(() => {
      expect(rpcCalls).to.be.greaterThan(0)
      finishSlowRead(999n)
      return slowRead
    })
    cy.wait('@slowRpc')
    cy.window().then(
      (win) => new Promise((resolve) => win.requestAnimationFrame(() => resolve(undefined)))
    )
    cy.contains('button', '4:0:1:false').should('be.visible')
    cy.then(() => {
      expect(frames.filter(({ id, held }) => id > 1 && held != null && held !== 0n)).to.be.empty
    })
  })
})
