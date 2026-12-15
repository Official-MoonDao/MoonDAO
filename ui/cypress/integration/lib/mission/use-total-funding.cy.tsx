import { useState } from 'react'
import * as thirdweb from 'thirdweb'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'

describe('useTotalFunding', () => {
  it('rejects stale balances before effects, on errors and after out-of-order reads', () => {
    cy.mountNextRouter('/')
    let finishSlowRead: (value: bigint) => void
    const slowRead = new Promise<bigint>((resolve) => {
      finishSlowRead = resolve
    })
    const read = cy.stub(thirdweb, 'readContract').callsFake(async ({ method, params }: any) => {
      if (method === 'usedPayoutLimitOf') return 1n
      if (params[1] === 1) return 10n
      if (params[1] === 2) return slowRead
      if (params[1] === 3) throw new Error('Balance unavailable')
      return 0n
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
    cy.contains('button', '2:null:1:true').click()
    cy.contains('button', '3:null:1:false').click()
    cy.contains('button', '4:0:1:false').then(() => {
      expect(read).to.have.been.called
      finishSlowRead(999n)
      return slowRead
    })
    cy.contains('button', '4:0:1:false').should('be.visible')
    cy.then(() => {
      expect(frames.filter(({ id, held }) => id > 1 && held != null && held !== 0n)).to.be.empty
    })
  })
})
