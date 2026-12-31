import LMSRWithTWAP from 'const/abis/LMSRWithTWAP.json'
import { ethers } from 'ethers'
import { encode } from 'thirdweb'
import { arbitrum } from '@/lib/rpc/chains'
import TestnetProviders from '../../mock/TestnetProviders'
import { mockModule } from '../../mock/mockModule'
import { encodeUint, interceptRpc } from '../../mock/rpc'

// A sale priced at 0.2 ETH on a market with the live 2% fee.
const BEFORE_FEE = 2n * 10n ** 17n
const FEE = 4n * 10n ** 15n
const AFTER_FEE = BEFORE_FEE - FEE
const SHARES = 10n ** 18n

const sent: string[] = []
mockModule(require.resolve('@/lib/deprize/tx'), {
  sendDePrizeTx: async (_account: unknown, transaction: any) => {
    sent.push(await encode(transaction))
  },
})
const ExitPositionModal = require('@/components/deprize/ExitPositionModal').default

const market = new ethers.utils.Interface(LMSRWithTWAP.abi as any)
const answers: Record<string, () => string> = {
  [market.getSighash('calcNetCost')]: () =>
    ethers.utils.defaultAbiCoder.encode(['int256'], [-BEFORE_FEE]),
  [market.getSighash('calcMarketFee')]: () => encodeUint(FEE),
  [ethers.utils.id('balanceOf(address,uint256)').slice(0, 10)]: () => encodeUint(SHARES),
}

const mount = () => {
  const onDone = cy.stub().as('done')
  cy.mount(
    <TestnetProviders>
      <ExitPositionModal
        deprizeId={1}
        outcomeIndex={2}
        teamName="Blue Ghost"
        balanceWei={SHARES}
        positionId={7n}
        numOutcomes={7}
        marketAddress="0x8dD77065A0934F3Cea5c7b8d58e9F5A966B1Da2d"
        chain={arbitrum}
        account={{ address: '0x1234567890123456789012345678901234567890' }}
        onClose={() => {}}
        onDone={onDone}
      />
    </TestnetProviders>
  )
}

describe('Cashing out of a prize market', () => {
  beforeEach(() => {
    sent.length = 0
    cy.mountNextRouter('/')
    cy.intercept({ hostname: 'auth.privy.io' }, { forceNetworkError: true })
    interceptRpc((method, params) =>
      method === 'eth_call' ? answers[String(params[0]?.data).slice(0, 10)]?.() : undefined
    )
  })

  it('shows what is left after the market fee', () => {
    mount()
    cy.contains('You receive about').parent().should('contain', '0.196 ETH')
  })

  it('asks for a minimum the market will accept', () => {
    mount()
    cy.contains('You receive about').parent().should('contain', ' ETH')
    cy.contains('button', 'Cash out').click()
    cy.get('@done').should('have.been.calledOnce')
    cy.then(() => {
      const trade = market.decodeFunctionData('trade', sent[0])
      const amounts = trade.outcomeTokenAmounts ?? trade[0]
      expect(amounts.map(String)).to.deep.equal(['0', '0', `-${SHARES}`, '0', '0', '0', '0'])
      const limit = BigInt(String(trade.collateralLimit ?? trade[1]))
      // The market's own rule: what it pays, as a negative cost, must not be above the limit.
      expect(-AFTER_FEE <= limit, 'the sale goes through').to.equal(true)
      // It still protects the seller: at a price 2% lower the sale is refused.
      expect(-(AFTER_FEE * 98n) / 100n <= limit, 'a worse price is refused').to.equal(false)
    })
  })
})
