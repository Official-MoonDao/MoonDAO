import { expect } from 'chai'
import { GCP_HSM_SIGNER_ADDRESS } from 'const/config'
import type { NextApiRequest, NextApiResponse } from 'next'
import handler from '@/pages/api/cron/hsm-balance'
import {
  checkHsmArbitrumBalance,
  evaluateHsmBalance,
  HSM_ARBITRUM_CHAIN_ID,
  HSM_LOW_BALANCE_WARNING_ETH,
  HSM_LOW_BALANCE_WARNING_WEI,
  parseHexBalanceWei,
} from './hsmBalance'

function mockReq(
  method: string,
  headers: Record<string, string> = {},
  query: Record<string, string> = {}
): NextApiRequest {
  return { method, headers, query } as unknown as NextApiRequest
}

function mockRes() {
  const res = {
    statusCode: 0,
    payload: undefined as unknown,
    status(code: number) {
      res.statusCode = code
      return res
    },
    json(body: unknown) {
      res.payload = body
      return res
    },
  }
  return res
}

describe('HSM Arbitrum low-balance warning', () => {
  it('defines the 0.03 ETH warning threshold constant', () => {
    expect(HSM_ARBITRUM_CHAIN_ID).to.equal(42161)
    expect(HSM_LOW_BALANCE_WARNING_WEI).to.equal(30_000_000_000_000_000n)
    expect(HSM_LOW_BALANCE_WARNING_ETH).to.equal('0.03')
  })

  it('flags balances strictly under 0.03 ETH as low with a warning', () => {
    const justUnder = evaluateHsmBalance(HSM_LOW_BALANCE_WARNING_WEI - 1n)
    expect(justUnder.status).to.equal('low')
    expect(justUnder.low).to.equal(true)
    expect(justUnder.address).to.equal(GCP_HSM_SIGNER_ADDRESS)
    expect(justUnder.chainId).to.equal(42161)
    expect(justUnder.thresholdEth).to.equal('0.03')
    expect(justUnder.warning).to.be.a('string')
    expect(justUnder.warning).to.include(GCP_HSM_SIGNER_ADDRESS)
    expect(justUnder.warning).to.include('0.03 ETH')

    const atOracleFloor = evaluateHsmBalance(10_000_000_000_000_000n)
    expect(atOracleFloor.status).to.equal('low')
    expect(atOracleFloor.balanceEth).to.equal('0.01')

    const zero = evaluateHsmBalance(0n)
    expect(zero.status).to.equal('low')
    expect(zero.balanceEth).to.equal('0')
  })

  it('treats balances at or above 0.03 ETH as ok without a warning', () => {
    const atThreshold = evaluateHsmBalance(HSM_LOW_BALANCE_WARNING_WEI)
    expect(atThreshold.status).to.equal('ok')
    expect(atThreshold.low).to.equal(false)
    expect(atThreshold.balanceEth).to.equal('0.03')
    expect(atThreshold.warning).to.equal(null)

    const funded = evaluateHsmBalance(250_000_000_000_000_000n)
    expect(funded.status).to.equal('ok')
    expect(funded.low).to.equal(false)
    expect(funded.balanceEth).to.equal('0.25')
    expect(funded.warning).to.equal(null)
  })

  it('parses valid eth_getBalance hex strings and rejects invalid values', () => {
    expect(parseHexBalanceWei('0x0')).to.equal(0n)
    expect(parseHexBalanceWei('0x3782dace9d90000')).to.equal(250_000_000_000_000_000n)
    expect(() => parseHexBalanceWei('not-hex')).to.throw('Invalid eth_getBalance result')
    expect(() => parseHexBalanceWei(null)).to.throw('Invalid eth_getBalance result')
  })

  it('checks GCP_HSM_SIGNER_ADDRESS via the provided balance fetcher', async () => {
    let queriedAddress = ''
    const result = await checkHsmArbitrumBalance({
      fetchBalanceWei: async (address) => {
        queriedAddress = address
        return 20_000_000_000_000_000n
      },
    })
    expect(queriedAddress).to.equal(GCP_HSM_SIGNER_ADDRESS)
    expect(result.status).to.equal('low')
    expect(result.balanceEth).to.equal('0.02')
  })
})

describe('/api/cron/hsm-balance guards', () => {
  const prevEnv = process.env.NEXT_PUBLIC_ENV
  const prevSecret = process.env.CRON_SECRET
  const envRecord = process.env as Record<string, string | undefined>

  afterEach(() => {
    envRecord.NEXT_PUBLIC_ENV = prevEnv
    if (prevSecret === undefined) {
      delete envRecord.CRON_SECRET
    } else {
      envRecord.CRON_SECRET = prevSecret
    }
  })

  it('rejects unsupported HTTP methods with 405', async () => {
    const res = mockRes()
    await handler(mockReq('PUT'), res as unknown as NextApiResponse)
    expect(res.statusCode).to.equal(405)
  })

  it('fails closed in production when CRON_SECRET is unset', async () => {
    envRecord.NEXT_PUBLIC_ENV = 'prod'
    delete envRecord.CRON_SECRET
    const res = mockRes()
    await handler(mockReq('POST'), res as unknown as NextApiResponse)
    expect(res.statusCode).to.equal(503)
  })

  it('rejects wrong bearer secret with 401', async () => {
    envRecord.NEXT_PUBLIC_ENV = 'prod'
    envRecord.CRON_SECRET = 'expected-secret'
    const res = mockRes()
    await handler(
      mockReq('POST', { authorization: 'Bearer wrong-secret' }),
      res as unknown as NextApiResponse
    )
    expect(res.statusCode).to.equal(401)
  })
})
