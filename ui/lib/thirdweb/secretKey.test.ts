import { expect } from 'chai'
import { execFileSync } from 'child_process'
import path from 'path'
import { getThirdwebSecretKey } from './secretKey'

const LEGACY = 'NEXT_PUBLIC_THIRDWEB_CLIENT_SECRET'
const UI_ROOT = path.resolve(__dirname, '../..')

describe('getThirdwebSecretKey', () => {
  const saved = { current: process.env.THIRDWEB_SECRET_KEY, legacy: process.env[LEGACY] }
  const restore = (name: string, value: string | undefined) => {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }

  beforeEach(() => {
    delete (process.env as Record<string, string | undefined>).THIRDWEB_SECRET_KEY
    delete process.env[LEGACY]
  })

  afterEach(() => {
    restore('THIRDWEB_SECRET_KEY', saved.current)
    restore(LEGACY, saved.legacy)
    delete (globalThis as any).window
  })

  it('returns undefined when no key is set', () => {
    expect(getThirdwebSecretKey()).to.equal(undefined)
  })

  it('prefers the server-only name', () => {
    process.env.THIRDWEB_SECRET_KEY = 'new'
    process.env[LEGACY] = 'old'
    expect(getThirdwebSecretKey()).to.equal('new')
  })

  it('accepts the legacy name on the server but not in a browser', () => {
    process.env[LEGACY] = 'old'
    expect(getThirdwebSecretKey()).to.equal('old')
    ;(globalThis as any).window = {}
    expect(getThirdwebSecretKey()).to.equal(undefined)
  })
})

describe('secrets stay out of client bundles', () => {
  it('no source reads a thirdweb secret through an inlined NEXT_PUBLIC_ reference', () => {
    let offenders = ''
    try {
      offenders = execFileSync(
        'git',
        [
          'grep',
          '-lE',
          'process\\.env(\\.|\\[.)NEXT_PUBLIC_THIRDWEB_[A-Z_]*SECRET',
          '--',
          ':!archive',
          ':!public',
        ],
        { cwd: UI_ROOT, encoding: 'utf8' }
      )
    } catch (error: any) {
      // git grep exits 1 when nothing matches.
      if (error.status !== 1) throw error
    }
    expect(offenders.trim()).to.equal('')
  })
})
