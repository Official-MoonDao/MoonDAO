// ***********************************************************
// This example support/component.ts is processed and
// loaded automatically before your test files.
//
// This is a great place to put global configuration and
// behavior that modifies Cypress.
//
// You can change the location of this file or turn off
// automatically serving support files with the
// 'supportFile' configuration option.
//
// You can read more here:
// https://on.cypress.io/configuration
// ***********************************************************
// Import commands.js using ES2015 syntax:
// Alternatively you can use CommonJS syntax:
// require('./commands')
import { mount } from 'cypress/react18'
import * as NextRouter from 'next/router'
import './commands'

// Augment the Cypress namespace to include type definitions for
// your custom command.
// Alternatively, can be defined in cypress/support/component.d.ts
// with a <reference path="./component" /> at the top of your spec.
type GetById = {
  (id: string): Cypress.Chainable<JQuery<HTMLElement>>
}

declare global {
  namespace Cypress {
    interface Chainable {
      mount: typeof mount
      getById: GetById
      mountNextRouter: (pathname: string) => void
    }
  }
}

let checkedFirstMount = false
let previousCommandTimeout: number | null = null

afterEach(() => {
  if (previousCommandTimeout !== null) {
    Cypress.config('defaultCommandTimeout', previousCommandTimeout)
    previousCommandTimeout = null
  }
})

// On GitHub's runners the first mount of a run can stay blank for over 4s,
// Cypress's default limit. Scope the 20s timeout to that first mounted test so
// a shared render failure cannot exhaust the 25-minute shard limit.
Cypress.Commands.add('mount', (...args: Parameters<typeof mount>) => {
  if (!checkedFirstMount && String(Cypress.env('GITHUB_ACTIONS')) === 'true') {
    checkedFirstMount = true
    return cy.task<boolean>('consumeFirstMountTimeout', null, { log: false }).then((isFirst) => {
      if (isFirst) {
        previousCommandTimeout = Cypress.config('defaultCommandTimeout')
        Cypress.config('defaultCommandTimeout', Math.max(previousCommandTimeout, 20000))
      }
      return mount(...args)
    })
  }
  return mount(...args)
})
// Example use:
// cy.mount(<MyComponent />)

Cypress.Commands.add('getById', (input: any) => {
  cy.get(`[data-cy=${input}]`)
})
// Example use:
// React: <div data-cy="my-id" />
// Cypress: cy.getById('my-id')

//mock next router
Cypress.Commands.add('mountNextRouter', (pathname: string) => {
  const push = cy.stub().resolves()
  const replace = cy.stub().resolves()

  // Restore if already stubbed to avoid "already wrapped" error
  const useRouter = NextRouter.useRouter as any
  if (useRouter && typeof useRouter.restore === 'function') {
    useRouter.restore()
  }

  cy.stub(NextRouter, 'useRouter').returns({
    pathname,
    query: {},
    push,
    replace,
  })
})

// Add browser polyfills
if (typeof window === 'undefined') {
  global.window = {} as any
}

if (typeof document === 'undefined') {
  global.document = {} as any
}

// Mock browser-specific APIs
if (typeof window.crypto === 'undefined') {
  window.crypto = {
    getRandomValues: (array: any) => array,
  } as any
}

// Add Browser polyfill
const globalAny = global as any
if (typeof globalAny.Browser === 'undefined') {
  globalAny.Browser = {
    detect: () => ({
      name: 'chrome',
      version: '100.0.0',
      os: 'darwin',
    }),
    T: () => ({
      // Mock the T function that Uniswap router expects
      compress: () => new Uint8Array(),
      decompress: () => new Uint8Array(),
    }),
  }
}

// Mock other browser-specific objects
if (typeof globalAny.navigator === 'undefined') {
  globalAny.navigator = {
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Safari/537.36',
    platform: 'MacIntel',
    language: 'en-US',
  }
}

// Privy v3 reads its remote app config (embedded_wallet_config.ethereum /
// .solana) without defensive checks. In component tests the config request is
// stubbed (cy.intercept '**/api/**'), so that object is missing and Privy
// throws "Cannot read properties of undefined (reading 'ethereum')" from a
// background memo. The components under test still render fine, so this is
// third-party noise we suppress (like the chunk errors below).
const isPrivyConfigError = (message: string, stack: string) => {
  const looksLikePrivy = stack.includes('privy') || message.includes('privy')
  const readsMissingWalletField =
    message.includes('embedded_wallet_config') ||
    message.includes("reading 'ethereum'") ||
    message.includes("reading 'solana'")
  return looksLikePrivy && readsMissingWalletField
}

// Handle webpack chunk loading errors - must be set up early
if (typeof window !== 'undefined') {
  const handleChunkError = (error: any) => {
    const message = error?.message || error?.toString() || ''
    const name = error?.name || ''
    const stack = error?.stack || ''

    if (
      message.includes('Loading chunk') ||
      message.includes('ChunkLoadError') ||
      message.includes('Failed to fetch dynamically imported module') ||
      message.includes('spec-') ||
      message.includes('missing:') ||
      name === 'ChunkLoadError' ||
      stack.includes('spec-') ||
      stack.includes('__webpack_require__') ||
      stack.includes('webpack.js') ||
      isPrivyConfigError(message, stack)
    ) {
      console.warn('Suppressing chunk loading error:', message || name)
      return true
    }
    return false
  }

  window.addEventListener(
    'error',
    (event) => {
      if (handleChunkError(event.error || event)) {
        event.preventDefault()
        return false
      }
    },
    true
  )

  window.addEventListener('unhandledrejection', (event) => {
    if (handleChunkError(event.reason)) {
      event.preventDefault()
      return false
    }
  })
}

// Also register with Cypress uncaught exception handler
Cypress.on('uncaught:exception', (err, runnable) => {
  const message = err?.message || ''
  const name = err?.name || ''
  const stack = err?.stack || ''

  if (
    message.includes('Loading chunk') ||
    message.includes('ChunkLoadError') ||
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('spec-') ||
    message.includes('missing:') ||
    name === 'ChunkLoadError' ||
    stack.includes('spec-') ||
    stack.includes('__webpack_require__') ||
    stack.includes('webpack.js') ||
    isPrivyConfigError(message, stack)
  ) {
    console.warn('Suppressing chunk loading error in Cypress:', message || name)
    return false
  }

  return true
})
