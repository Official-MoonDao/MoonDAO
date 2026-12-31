import { getAddress } from 'viem'
import {
  complianceAlertPayload,
  complianceAlertText,
  sendComplianceAlert,
} from '@/lib/deprize/complianceAlerts'

const user = getAddress('0x1234567890123456789012345678901234567890')

describe('deprize compliance alert payload', () => {
  it('never includes a raw IP field', () => {
    const payload = complianceAlertPayload({
      kind: 'wallet-denied',
      wallet: user,
      country: 'US',
      connectionKind: 'clear',
      reason: 'restricted-jurisdiction',
      timestamp: '2026-09-11T18:00:00.000Z',
    })
    expect(payload).to.not.have.property('ip')
    expect(payload).to.not.have.property('ipHash')
    expect(Object.keys(payload).sort()).to.deep.equal(
      ['connectionKind', 'country', 'kind', 'reason', 'timestamp', 'wallet'].sort()
    )
  })
})

describe('deprize compliance alert delivery', () => {
  const alert = { kind: 'wallet-denied', timestamp: 'now', wallet: user, country: null } as const

  it('sends the text Discord requires, plus the separate fields', async () => {
    const realFetch = globalThis.fetch
    const realUrl = process.env.DEPRIZE_COMPLIANCE_WEBHOOK_URL
    let body: any
    process.env.DEPRIZE_COMPLIANCE_WEBHOOK_URL = 'https://discord.test/x'
    globalThis.fetch = (async (_url: any, init: any) => {
      body = JSON.parse(init.body)
      return new Response(null, { status: body.content ? 204 : 400 })
    }) as typeof fetch
    try {
      expect(await sendComplianceAlert(alert)).to.equal(true)
    } finally {
      globalThis.fetch = realFetch
      if (realUrl === undefined) delete process.env.DEPRIZE_COMPLIANCE_WEBHOOK_URL
      else process.env.DEPRIZE_COMPLIANCE_WEBHOOK_URL = realUrl
    }
    expect(body).to.include({ kind: 'wallet-denied', wallet: user })
    expect(body.content).to.equal(`Wallet denied for new bets\ntimestamp: now\nwallet: ${user}`)
  })

  it('fits in one Discord message', () => {
    expect(complianceAlertText({ ...alert, reason: 'x'.repeat(5000) }).length).to.equal(2000)
  })
})
