// The real sign-in state, hooks and bridge, run against a stand-in for Privy whose
// loading, sign-in and failures each test controls.
import { mockModule } from '@/cypress/mock/mockModule'
import * as PrivyPackage from '@privy-io/react-auth'
import { SessionProvider } from 'next-auth/react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Toaster } from 'react-hot-toast'
import { ThirdwebProvider } from 'thirdweb/react'

type FakePrivy = {
  ready: boolean
  authenticated: boolean
  user: { id: string } | null
  wallets: { address: string }[]
}

const SIGNED_OUT: FakePrivy = { ready: true, authenticated: false, user: null, wallets: [] }
const SIGNED_IN: FakePrivy = {
  ready: true,
  authenticated: true,
  user: { id: 'did:privy:ada' },
  wallets: [{ address: '0xada' }],
}

let privyState: FakePrivy
let calls: string[]
let runtimeMounts: number
let loginCallbacks: any[]
let failDownloads: number
const listeners = new Set<() => void>()

function setPrivy(next: Partial<FakePrivy>) {
  privyState = { ...privyState, ...next }
  listeners.forEach((listener) => listener())
}

const usePrivyState = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => privyState
  )

// The app imports Privy's ESM build. `require.resolve` would find the CommonJS one.
const privyId = Object.keys(require.cache).find(
  (id) => require.cache[id]?.exports === PrivyPackage
) as string
const record = (name: string) => (options?: { email?: string }) => {
  calls.push(options?.email ? `${name} ${options.email}` : name)
}
const recordAsync = (name: string) => async (options?: any) => record(name)(options)
mockModule(privyId, {
  ...PrivyPackage,
  usePrivy: () => ({ ...usePrivyState(), login: record('login'), logout: recordAsync('logout') }),
  useWallets: () => {
    const { wallets, ready } = usePrivyState()
    return { wallets, ready }
  },
  getAccessToken: async () => (privyState.authenticated ? 'token' : null),
  useLogin: (callbacks: any) => {
    useEffect(() => {
      if (!callbacks) return
      loginCallbacks.push(callbacks)
      return () => {
        loginCallbacks = loginCallbacks.filter((other) => other !== callbacks)
      }
    }, [callbacks])
    return { login: record('login') }
  },
  useLinkPhone: () => ({
    sendCode: async () => {
      if (!privyState.authenticated) throw new Error('User must be authenticated')
    },
  }),
  useLoginWithEmail: () => ({ sendCode: recordAsync('sendCode'), loginWithCode: async () => {} }),
})

const runtimeId = require.resolve('@/components/wallet/WalletRuntime')

/** Each test starts like a new visit: nothing loaded, nothing remembered. */
function newVisit() {
  for (const id of Object.keys(require.cache)) {
    if (/\/(lib|components)\/wallet\//.test(id)) delete require.cache[id]
  }
  const { default: WalletBridge } = require('@/lib/wallet/WalletBridge')
  function FakeRuntime() {
    useEffect(() => {
      runtimeMounts++
    }, [])
    return (
      <ThirdwebProvider>
        <WalletBridge />
      </ThirdwebProvider>
    )
  }
  require.cache[runtimeId] = {
    id: runtimeId,
    loaded: true,
    get exports() {
      if (failDownloads > 0) {
        failDownloads--
        throw new Error('Loading chunk failed')
      }
      return { default: FakeRuntime }
    },
  } as unknown as NodeModule

  return {
    WalletProvider: require('@/components/wallet/WalletProvider').default,
    hooks: require('@/lib/wallet/hooks') as typeof import('@/lib/wallet/hooks'),
  }
}

function visit(
  extra: (hooks: typeof import('@/lib/wallet/hooks')) => React.ReactNode = () => null,
  session: any = null
) {
  const { WalletProvider, hooks } = newVisit()

  function Page() {
    const { ready, authenticated } = hooks.usePrivy()
    const { wallets } = hooks.useWallets()
    const { login } = hooks.useLogin()
    const [token, setToken] = useState('not asked')
    return (
      <div className="p-4">
        <p data-testid="state">
          {!ready ? 'checking' : authenticated ? 'signed in' : 'signed out'} {wallets.length}
        </p>
        <input data-testid="draft" />
        <button data-testid="sign-in" onClick={() => login()}>
          Sign in
        </button>
        <button
          data-testid="token"
          onClick={() => void hooks.getAccessToken().then((t) => setToken(String(t)))}
        >
          {token}
        </button>
        {extra(hooks)}
      </div>
    )
  }

  cy.mount(
    <SessionProvider session={session} refetchOnWindowFocus={false}>
      <WalletProvider selectedChain={{ id: 1 }}>
        <Page />
      </WalletProvider>
      <Toaster />
    </SessionProvider>
  )
}

const state = () => cy.get('[data-testid="state"]')
const started = (times: number) => cy.wrap(null).should(() => expect(runtimeMounts).to.equal(times))
const called = (...names: string[]) =>
  cy.wrap(null).should(() => expect(calls).to.deep.equal(names))

describe('Privy on demand', () => {
  beforeEach(() => {
    window.localStorage.clear()
    delete (window as any).ethereum
    privyState = { ...SIGNED_OUT, ready: false }
    calls = []
    runtimeMounts = 0
    loginCallbacks = []
    failDownloads = 0
  })

  it('shows a new visitor as signed out without starting Privy', () => {
    visit()
    state().should('have.text', 'signed out 0')
    cy.get('[data-testid="token"]').click().should('have.text', 'null')
    started(0)
  })

  it('opens sign-in on the first tap, once Privy is ready, and keeps the page as it was', () => {
    visit()
    cy.get('[data-testid="draft"]').type('half a sentence')
    cy.get('[data-testid="sign-in"]').click()
    cy.contains('Opening sign-in').should('be.visible')
    // Privy has loaded but isn't ready. The page must not go back to loading.
    started(1)
    state().should('have.text', 'signed out 0')
    called()
    cy.then(() => setPrivy({ ready: true }))
    called('login')
    cy.contains('Opening sign-in').should('not.exist')

    cy.then(() => setPrivy(SIGNED_IN))
    state().should('have.text', 'signed in 1')
    cy.get('[data-testid="draft"]').should('have.value', 'half a sentence')
    cy.get('[data-testid="token"]').click().should('have.text', 'token')

    cy.then(() => setPrivy(SIGNED_OUT))
    state().should('have.text', 'signed out 0')
    cy.get('[data-testid="sign-in"]').click()
    called('login', 'login')
    started(1)
  })

  it('restores a saved sign-in, and says so only once Privy confirms it', () => {
    window.localStorage.setItem('privy:token', '"saved"')
    visit()
    started(1)
    state().should('have.text', 'checking 0')
    cy.then(() => setPrivy(SIGNED_IN))
    state().should('have.text', 'signed in 1')
    called()
  })

  it('starts for a wallet extension already connected to the site', () => {
    ;(window as any).ethereum = { request: async () => ['0xada'] }
    visit()
    started(1)
    cy.then(() => setPrivy({ ready: true, wallets: [{ address: '0xada' }] }))
    state().should('have.text', 'signed out 1')
  })

  it('starts when only the site’s own session is left, so that it can be ended', () => {
    visit(undefined, { user: { name: 'Ada' }, expires: '2999-01-01' })
    started(1)
    state().should('have.text', 'signed out 0')
  })

  it('still opens sign-in when the tap also closes the window it was in', () => {
    visit((hooks) => {
      function Prompt({ close }: { close: () => void }) {
        const { login } = hooks.useLogin()
        return (
          <button
            data-testid="prompt"
            onClick={() => {
              close()
              login()
            }}
          >
            Sign in to continue
          </button>
        )
      }
      function Closable() {
        const [open, setOpen] = useState(true)
        return open ? <Prompt close={() => setOpen(false)} /> : null
      }
      // eslint-disable-next-line react-hooks/rules-of-hooks
      const [Stable] = useState(() => Closable)
      return <Stable />
    })
    cy.get('[data-testid="prompt"]').click().should('not.exist')
    cy.then(() => setPrivy({ ready: true }))
    called('login')
  })

  it('tells a page about a sign-in through its latest callback, until it is gone', () => {
    const heard: string[] = []
    let rename: (name: string) => void
    let close: () => void
    visit((hooks) => {
      function Listener({ name }: { name: string }) {
        hooks.useLogin({ onComplete: () => void heard.push(name) })
        return <p data-testid="listener">{name}</p>
      }
      function Parent() {
        const [name, setName] = useState<string | null>('first')
        rename = setName
        close = () => setName(null)
        return name ? <Listener name={name} /> : null
      }
      // eslint-disable-next-line react-hooks/rules-of-hooks
      const [Stable] = useState(() => Parent)
      return <Stable />
    })
    cy.get('[data-testid="sign-in"]').click()
    cy.then(() => setPrivy({ ready: true }))
    called('login')
    cy.then(() => rename('second'))
    cy.get('[data-testid="listener"]').should('have.text', 'second')
    cy.then(() => {
      expect(loginCallbacks).to.have.length(1)
      // Privy logs a warning for an event the page never asked for.
      expect(Object.keys(loginCallbacks[0])).to.deep.equal(['onComplete'])
      loginCallbacks[0].onComplete()
      expect(heard).to.deep.equal(['second'])
    })
    cy.then(() => close())
    cy.wrap(null).should(() => expect(loginCallbacks).to.have.length(0))
  })

  it('starts with a page whose purpose is signing in, and holds its request until ready', () => {
    visit((hooks) => {
      function EmailForm() {
        const { sendCode } = hooks.useLoginWithEmail()
        const [sent, setSent] = useState(false)
        return (
          <button
            data-testid="email"
            onClick={() => void sendCode({ email: 'ada@lunar.space' }).then(() => setSent(true))}
          >
            {sent ? 'sent' : 'send'}
          </button>
        )
      }
      // eslint-disable-next-line react-hooks/rules-of-hooks
      const [Stable] = useState(() => EmailForm)
      return <Stable />
    })
    started(1)
    state().should('have.text', 'signed out 0')
    cy.get('[data-testid="email"]').click()
    called()
    cy.then(() => setPrivy({ ready: true }))
    cy.get('[data-testid="email"]').should('have.text', 'sent')
    called('sendCode ada@lunar.space')
  })

  it('passes on Privy’s refusal to link a phone to nobody, without waiting for it to be ready', () => {
    visit((hooks) => {
      function PhoneForm() {
        const { sendCode } = hooks.useLinkPhone()
        const [answer, setAnswer] = useState('send')
        return (
          <button
            data-testid="phone"
            onClick={() =>
              void sendCode({ phoneNumber: '+15551234567' }).catch((err) => setAnswer(err.message))
            }
          >
            {answer}
          </button>
        )
      }
      // eslint-disable-next-line react-hooks/rules-of-hooks
      const [Stable] = useState(() => PhoneForm)
      return <Stable />
    })
    started(0)
    cy.get('[data-testid="phone"]').click().should('have.text', 'User must be authenticated')
  })

  it('retries a dropped download, and says when sign-in can’t load', () => {
    cy.then(() => {
      privyState = SIGNED_OUT
      failDownloads = 2
    })
    cy.then(() => visit())
    cy.get('[data-testid="sign-in"]').click()
    cy.contains('Sign-in didn’t load').should('be.visible')
    state().should('have.text', 'signed out 0')
    called()

    cy.then(() => {
      failDownloads = 1
    })
    cy.get('[data-testid="sign-in"]').click()
    called('login')
    started(1)
  })

  it('shows the page signed out when a saved sign-in can’t be restored', () => {
    window.localStorage.setItem('privy:token', '"saved"')
    failDownloads = 99
    visit()
    state().should('have.text', 'signed out 0')
    started(0)
  })
})
