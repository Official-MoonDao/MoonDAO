import { expect } from 'chai'
import { hasSavedSession, watchForConnectedExtension } from './savedSession'

type Browser = { search?: string; cookie?: string; storage?: Record<string, string> }

const realWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
const realDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')

function browser({ search = '', cookie = '', storage = {} }: Browser = {}, ethereum?: unknown) {
  const fake: any = new EventTarget()
  fake.location = { search }
  fake.localStorage = { getItem: (key: string) => storage[key] ?? null }
  fake.ethereum = ethereum
  Object.defineProperty(globalThis, 'window', { value: fake, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'document', {
    value: { cookie },
    configurable: true,
    writable: true,
  })
  return fake
}

function restore(name: string, descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(globalThis, name, descriptor)
  else delete (globalThis as any)[name]
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('saved sign-in', () => {
  afterEach(() => {
    restore('window', realWindow)
    restore('document', realDocument)
  })

  it('finds nothing in a new browser', () => {
    browser({ search: '?utm_source=x', cookie: 'theme=dark; not-privy-session=1' })
    expect(hasSavedSession()).to.equal(false)
  })

  for (const [name, state] of Object.entries<Browser>({
    'an access token': { storage: { 'privy:token': '"ey"' } },
    'a refresh token': { storage: { 'privy:refresh_token': '"abc"' } },
    'the session cookie': { cookie: 'theme=dark; privy-session=t' },
    'a return from Google': { search: '?privy_oauth_state=1&privy_oauth_code=2' },
    'a return from a wallet app': { search: '?privy_connector=injected' },
    'a wallet linked earlier': {
      storage: { 'privy:connections': '[{"connectorType":"injected","address":"0x1"}]' },
    },
  })) {
    it(`finds ${name}`, () => {
      browser(state)
      expect(hasSavedSession()).to.equal(true)
    })
  }

  it('ignores the record of a wallet Privy made, which outlives signing out', () => {
    browser({ storage: { 'privy:connections': '[{"connectorType":"embedded"}]' } })
    expect(hasSavedSession()).to.equal(false)
  })

  it('treats unreadable storage as signed out', () => {
    browser({ storage: { 'privy:connections': '{not json' } })
    expect(hasSavedSession()).to.equal(false)
    const fake = browser()
    fake.localStorage.getItem = () => {
      throw new Error('blocked')
    }
    expect(hasSavedSession()).to.equal(false)
  })
})

describe('wallet extension already connected to the site', () => {
  afterEach(() => {
    restore('window', realWindow)
    restore('document', realDocument)
  })

  const extension = (accounts: unknown) => {
    const asked: string[] = []
    return {
      asked,
      request: async ({ method }: { method: string }) => {
        asked.push(method)
        return accounts
      },
    }
  }

  it('is found without opening a prompt', async () => {
    const wallet = extension(['0x1'])
    browser({}, wallet)
    let found = 0
    watchForConnectedExtension(() => found++)
    await settle()
    expect(found).to.equal(1)
    expect(wallet.asked).to.deep.equal(['eth_accounts'])
  })

  it('is found when it announces itself later', async () => {
    const fake = browser()
    let found = 0
    watchForConnectedExtension(() => found++)
    const event: any = new Event('eip6963:announceProvider')
    event.detail = { provider: extension(['0x1']) }
    fake.dispatchEvent(event)
    await settle()
    expect(found).to.equal(1)
  })

  it('is ignored when it shares no account, fails, or the page has moved on', async () => {
    let found = 0
    browser({}, extension([]))
    watchForConnectedExtension(() => found++)
    browser({}, { request: () => Promise.reject(new Error('locked')) })
    watchForConnectedExtension(() => found++)
    browser({}, extension(['0x1']))
    watchForConnectedExtension(() => found++)()
    await settle()
    expect(found).to.equal(0)
  })
})
