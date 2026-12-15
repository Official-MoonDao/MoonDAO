import { encodeUint } from '@/cypress/mock/rpc'
import JBV5TerminalStore from 'const/abis/JBV5TerminalStore.json'
import { useState } from 'react'
import { decodeFunctionData } from 'viem'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'

type RpcCall = { jsonrpc: string; id: number; method: string; params: any[] }

describe('useTotalFunding', () => {
  it('rejects stale balances before effects, on errors and after out-of-order reads', () => {
    cy.mountNextRouter('/')

    let markSlowReadStarted!: () => void
    const slowReadStarted = new Promise<void>((resolve) => {
      markSlowReadStarted = resolve
    })
    let finishSlowRead!: () => void
    const slowRead = new Promise<void>((resolve) => {
      finishSlowRead = resolve
    })
    let rpcCalls = 0

    // Answer /api/rpc at the network layer (module stubs don't intercept the
    // hook's webpack ESM binding of readContract).
    cy.intercept('POST', '**/api/rpc/**', (req) => {
      const calls: RpcCall[] = Array.isArray(req.body) ? req.body : [req.body]
      let isSlowRequest = false

      const answers = calls.map((call) => {
        rpcCalls += 1
        if (call.method === 'eth_chainId') {
          return { jsonrpc: '2.0', id: call.id, result: '0xaa36a7' }
        }
        if (call.method === 'eth_call') {
          const { functionName, args } = decodeFunctionData({
            abi: JBV5TerminalStore.abi as any,
            data: call.params[0].data,
          })
          if (functionName === 'usedPayoutLimitOf') {
            return { jsonrpc: '2.0', id: call.id, result: encodeUint(1n) }
          }
          if (functionName === 'balanceOf') {
            const projectId = Number(args?.[1])
            if (projectId === 1) {
              return { jsonrpc: '2.0', id: call.id, result: encodeUint(10n) }
            }
            if (projectId === 2) {
              isSlowRequest = true
              return { jsonrpc: '2.0', id: call.id, result: encodeUint(999n) }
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
        }
        return { jsonrpc: '2.0', id: call.id, result: '0x' }
      })

      const response = Array.isArray(req.body) ? answers : answers[0]
      if (isSlowRequest) {
        req.alias = 'slowRpc'
        markSlowReadStarted()
        return slowRead.then(() => {
          req.reply(response)
        })
      }
      req.reply(response)
    })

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
    cy.contains('button', /^2:null:(0|1):true$/).should('be.visible')
    cy.wrap(null).then(() => slowReadStarted)
    cy.contains('button', /^2:null:(0|1):true$/).click()
    cy.contains('button', '3:null:1:false').click()
    cy.contains('button', '4:0:1:false').then(() => {
      expect(rpcCalls).to.be.greaterThan(0)
      finishSlowRead()
    })
    cy.wait('@slowRpc')
    cy.contains('button', '4:0:1:false').should('be.visible')
    cy.then(() => {
      expect(frames.filter(({ id, held }) => id > 1 && held != null && held !== 0n)).to.be.empty
    })
  })
})
