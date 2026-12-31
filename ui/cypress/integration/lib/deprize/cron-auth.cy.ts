import { authorizeCronRequest } from '@/lib/cron/auth'

describe('cron authorization', () => {
  it('returns 503 in production when CRON_SECRET is unset', () => {
    expect(
      authorizeCronRequest({
        production: true,
        expectedSecret: undefined,
        providedSecret: 'anything',
      })
    ).to.deep.equal({ ok: false, status: 503, message: 'CRON_SECRET is not configured' })
  })

  it('rejects a mismatched secret and allows a matching one', () => {
    expect(
      authorizeCronRequest({
        production: true,
        expectedSecret: 's3cret',
        providedSecret: 'nope',
      })
    ).to.deep.equal({ ok: false, status: 401, message: 'Unauthorized' })
    expect(
      authorizeCronRequest({
        production: true,
        expectedSecret: 's3cret',
        providedSecret: 's3cret',
      })
    ).to.deep.equal({ ok: true })
  })
})
