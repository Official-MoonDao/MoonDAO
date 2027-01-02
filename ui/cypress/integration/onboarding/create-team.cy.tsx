// The screen is driven through its `checkout` prop. Local modules cannot be
// stubbed under this webpack build, so the money rules are covered in
// scripts/feature-logic.test.ts.
import * as NextRouter from 'next/router'
import { useState } from 'react'
import { DEFAULT_TEAM_IMAGE_PATH } from '@/lib/onboarding/shared-utils'
import { buildTeamCheckoutProgressView } from '@/lib/onboarding/teamCheckoutState'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import CreateTeam from '@/components/onboarding/CreateTeam'
import TeamCreationScreen, { TeamCheckout } from '@/components/onboarding/TeamCreationScreen'
import '../../../styles/globals.css'

const ADDRESS = '0x1234567890123456789012345678901234567890'
const TX_HASH = `0x${'ab'.repeat(32)}`
const PAY = '#team-checkout-button'
const NAME = '#team-name-input'

type Spies = Record<
  | 'pay'
  | 'setField'
  | 'chooseLogo'
  | 'checkStatus'
  | 'signOut'
  | 'close'
  | 'connectWallet'
  | 'goToTeamPage'
  | 'goToNetwork',
  any
>

let spies: Spies
let update: (next: Partial<TeamCheckout>) => void

type Overrides = Omit<Partial<TeamCheckout>, 'form' | 'welcome'> & {
  form?: Partial<TeamCheckout['form']>
  welcome?: Partial<TeamCheckout['welcome']>
}

function Screen({ overrides }: { overrides: Overrides }) {
  const [changes, setChanges] = useState<Partial<TeamCheckout>>({})
  const [form, setForm] = useState<TeamCheckout['form']>({
    name: '',
    email: '',
    description: '',
    website: '',
    twitter: '',
    communications: '',
    view: 'public',
    ...overrides.form,
  })
  update = (next) => setChanges((prev) => ({ ...prev, ...next }))

  const checkout: TeamCheckout = {
    ready: true,
    authenticated: true,
    address: ADDRESS,
    accountEmail: 'ada@lunar.space',
    chainName: 'Arbitrum',
    step: 'pay',
    fieldError: null,
    logoError: null,
    isPreparingLogo: false,
    hasLogo: false,
    priceEth: 0.36,
    priceUsd: 1260,
    nonprofitUsd: null,
    canPayFromWallet: false,
    payError: null,
    isPaying: false,
    awaitingFunds: false,
    progressView: null,
    isCheckingStatus: false,
    cardImageUrl: DEFAULT_TEAM_IMAGE_PATH,
    connectWallet: undefined,
    signOut: spies.signOut,
    chooseLogo: spies.chooseLogo,
    checkStatus: spies.checkStatus,
    close: spies.close,
    pay: spies.pay,
    ...overrides,
    ...changes,
    form,
    cardName: changes.cardName ?? overrides.cardName ?? form.name,
    setField: (field, value) => {
      spies.setField(field, value)
      setForm((prev) => ({ ...prev, [field]: value }))
    },
    welcome: {
      metadataReady: false,
      metadataTimedOut: false,
      goToTeamPage: spies.goToTeamPage,
      goToNetwork: spies.goToNetwork,
      ...overrides.welcome,
      ...changes.welcome,
    },
  }
  return <TeamCreationScreen checkout={checkout} />
}

const mountScreen = (overrides: Overrides = {}) => cy.mount(<Screen overrides={overrides} />)

const progress = (
  substate: Parameters<typeof buildTeamCheckoutProgressView>[0]['substate']
): Overrides => ({
  step: 'progress',
  cardName: 'Lunar Lab',
  progressView: buildTeamCheckoutProgressView({ substate, txHash: TX_HASH, chainId: 42161 }),
})

describe('<CreateTeam />', () => {
  beforeEach(() => {
    cy.viewport(390, 844)
    window.localStorage.clear()
    cy.intercept('**/api/**', { body: {} })
    spies = {
      pay: cy.stub().as('pay'),
      setField: cy.stub().as('setField'),
      chooseLogo: cy.stub().as('chooseLogo'),
      checkStatus: cy.stub().as('checkStatus'),
      signOut: cy.stub().as('signOut'),
      close: cy.stub().as('close'),
      connectWallet: cy.stub().as('connectWallet'),
      goToTeamPage: cy.stub().as('goToTeamPage'),
      goToNetwork: cy.stub().as('goToNetwork'),
    }
  })

  it('starts with sign-in, and shows no form or price until then', () => {
    cy.intercept('https://auth.privy.io/**', { forceNetworkError: true })
    cy.stub(NextRouter, 'useRouter').returns({ query: {}, push: cy.stub(), replace: cy.stub() })
    cy.mount(
      <PrivyWalletContext.Provider value={{ selectedWallet: 0, setSelectedWallet: () => {} }}>
        <CreateTeam selectedChain={{ id: 11155111 }} priceEth={0.36} priceUsd={1260} />
      </PrivyWalletContext.Provider>
    )
    cy.contains('h1', 'Create your team').should('be.visible')
    cy.contains('button', 'Continue with Google').should('be.visible')
    cy.get(NAME).should('not.exist')
    cy.get(PAY).should('not.exist')
  })

  it('asks only for a name when the account has an email', () => {
    mountScreen()
    cy.get(NAME).should('be.visible').and('have.attr', 'autocomplete', 'organization')
    cy.get('#team-email-input').should('not.exist')
    cy.get('#team-website-input').should('not.exist')
    cy.get('input[type="checkbox"]').should('not.exist')
    cy.contains('ada@lunar.space').should('be.visible')
    cy.contains('Two MoonDAO stewards start as co-signers').should('be.visible')
    cy.contains('$1,260').should('be.visible')
    cy.contains('0.36 ETH').should('be.visible')
    cy.get(PAY).should('not.be.disabled').and('contain', 'Continue to payment')
    cy.screenshot('team-pay-390', { capture: 'viewport' })
  })

  it('asks visitors inside another app to switch browsers before they pay', () => {
    const original = window.navigator.userAgent
    const setUserAgent = (value: string) =>
      Object.defineProperty(window.navigator, 'userAgent', { value, configurable: true })
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Twitter for iPhone/10.63')
    mountScreen()
    cy.get('[data-testid="in-app-browser-notice"]')
      .should('contain', 'Open this page in Safari')
      .and('contain', "You're in X's built-in browser")
    mountScreen({ step: 'welcome', cardName: 'Lunar Lab' })
    cy.contains('Your team is live').should('be.visible')
    cy.get('[data-testid="in-app-browser-notice"]').should('not.exist')
    cy.then(() => setUserAgent(original))
  })

  it('shows the ETH price, and no dollar figure, without a live quote', () => {
    mountScreen({ priceUsd: null })
    cy.contains('0.36 ETH').should('be.visible')
    cy.contains('$').should('not.exist')
  })

  it('offers nonprofits and schools their refund only while there is one', () => {
    mountScreen()
    cy.contains('No automatic charges').should('be.visible')
    cy.get('[data-testid="nonprofit-team-price"]').should('not.exist')
    mountScreen({ nonprofitUsd: 199 })
    cy.get('[data-testid="nonprofit-team-price"]')
      .should('contain', 'pay $199 a year')
      .and('contain', 'refund the difference')
      .find('a')
      .should('have.attr', 'href', 'mailto:info@moondao.com')
  })

  it('says so when no price could be read', () => {
    mountScreen({ priceEth: null, priceUsd: null })
    cy.contains('Price unavailable').should('be.visible')
    cy.contains('Checking').should('not.exist')
  })

  it('names the amount on the button when the wallet can cover it', () => {
    mountScreen({ canPayFromWallet: true })
    cy.get(PAY).should('contain', 'Pay 0.36 ETH').click()
    cy.get('@pay').should('have.been.calledOnce')
  })

  it('keeps the pay button live with an empty form', () => {
    mountScreen()
    cy.get(PAY).should('not.be.disabled').click()
    cy.get('@pay').should('have.been.calledOnce')
  })

  it('points at the missing name', () => {
    mountScreen()
    cy.get(NAME).should('be.visible')
    cy.then(() => update({ fieldError: { field: 'name', message: 'Enter a team name.' } }))
    cy.contains('[role="alert"]', 'Enter a team name.').should('be.visible')
    cy.focused().should('have.id', 'team-name-input')
  })

  it('asks a wallet account for its email, and catches a typo in it', () => {
    mountScreen({ accountEmail: '' })
    cy.get('#team-email-input').type('ada@gmial.com')
    cy.get('#team-email-input').blur()
    cy.contains('button', 'ada@gmail.com').click()
    cy.get('#team-email-input').should('have.value', 'ada@gmail.com')
    cy.contains('0x1234').should('be.visible')
  })

  it('keeps everything optional behind one closed section', () => {
    mountScreen()
    cy.get('#team-description-input').should('not.exist')
    cy.get('#team-details-toggle').should('have.attr', 'aria-expanded', 'false').click()
    cy.get('#team-website-input').type('lunar.space')
    cy.get('#team-website-input').should('have.value', 'lunar.space')
    cy.get('@setField').should('have.been.calledWith', 'website', 'lunar.space')
    cy.get('#team-visibility-toggle').should('have.attr', 'aria-checked', 'true').click()
    cy.get('#team-visibility-toggle').should('have.attr', 'aria-checked', 'false')
    cy.screenshot('team-details-390', { capture: 'fullPage' })
  })

  it('opens the details when the problem is in there', () => {
    mountScreen()
    cy.get(NAME).should('be.visible')
    cy.then(() => update({ fieldError: { field: 'website', message: 'Website URL is too long.' } }))
    cy.focused().should('have.id', 'team-website-input')
    cy.contains('Website URL is too long.').should('be.visible')
  })

  it('takes a logo, and explains one it cannot read', () => {
    mountScreen()
    cy.get('#team-logo-input').selectFile('public/Original_White.png', { force: true })
    cy.get('@chooseLogo').should('have.been.calledOnce')
    cy.then(() => update({ logoError: 'We could not read that image. Try a PNG or JPG.' }))
    cy.contains('[role="alert"]', 'We could not read that image.').should('be.visible')
    cy.get(PAY).should('not.be.disabled')
    cy.then(() => update({ logoError: null, hasLogo: true }))
    cy.get('#team-logo-button').should('contain', 'Change')
  })

  it('answers a tap at once, and holds the form while paying', () => {
    mountScreen({ form: { name: 'Lunar Lab' } })
    cy.get(NAME).should('not.have.attr', 'readonly')
    cy.then(() => update({ isPaying: true }))
    cy.get(PAY)
      .should('have.attr', 'aria-busy', 'true')
      .and('be.disabled')
      .and('contain', 'One moment')
    cy.get(NAME).should('have.attr', 'readonly')
    cy.get('#team-logo-button').should('be.disabled')
    cy.contains('button', 'Not you?').should('not.exist')
    cy.then(() => update({ awaitingFunds: true }))
    cy.get(PAY).should('contain', 'Waiting for your funds')
  })

  it('shows a payment problem next to the button', () => {
    mountScreen()
    cy.get(PAY).should('be.visible')
    cy.then(() => update({ payError: 'You cancelled the payment, so nothing was charged.' }))
    cy.get('[data-testid="onboarding-pay-error"]').scrollIntoView()
    cy.get('[data-testid="onboarding-pay-error"]')
      .should('be.visible')
      .and('contain', 'nothing was charged')
    cy.get(PAY).should('not.be.disabled')
  })

  it('offers to reconnect a wallet that went away', () => {
    mountScreen({ connectWallet: () => spies.connectWallet() })
    cy.get(PAY).should('contain', 'Connect your wallet').click()
    cy.get('@connectWallet').should('have.been.calledOnce')
    cy.get('@pay').should('not.have.been.called')
  })

  it('lets someone sign out or leave', () => {
    mountScreen()
    cy.contains('button', 'Not you?').click()
    cy.get('@signOut').should('have.been.calledOnce')
    cy.get('button[aria-label="Close"]').click()
    cy.get('@close').should('have.been.calledOnce')
  })

  it('has no pay button or way out while a payment is being confirmed', () => {
    mountScreen(progress('confirming_payment'))
    cy.get('[data-testid="team-checkout-progress"]').should('be.visible')
    cy.contains('Keep this page open.').should('be.visible')
    cy.get('[data-testid="team-card"]').should('contain', 'Lunar Lab')
    cy.get(PAY).should('not.exist')
    cy.get(NAME).should('not.exist')
    cy.get('button[aria-label="Close"]').should('not.exist')
  })

  it('offers a status check, not a second payment, when the result is unknown', () => {
    mountScreen(progress('recovery_unverified_tx'))
    cy.contains('Your payment is still processing').should('be.visible')
    cy.get(PAY).should('not.exist')
    cy.get('button[aria-label="Close"]').should('be.visible')
    cy.screenshot('team-recovery-390', { capture: 'viewport' })
    cy.contains('button', 'Check team status').click()
    cy.get('@checkStatus').should('have.been.calledOnce')
  })

  it('holds the team page button until the page exists', () => {
    mountScreen({ step: 'welcome', cardName: 'Lunar Lab' })
    cy.contains('h1', 'Your team is live').should('be.visible')
    cy.contains('You can add your logo on your team page.').should('be.visible')
    cy.get('#team-welcome-continue-button')
      .should('be.disabled')
      .and('contain', 'Preparing your team page')
    cy.contains('button', 'Explore the network').click()
    cy.get('@goToNetwork').should('have.been.calledOnce')
    cy.then(() =>
      update({
        welcome: {
          metadataReady: true,
          metadataTimedOut: false,
          goToTeamPage: spies.goToTeamPage,
          goToNetwork: spies.goToNetwork,
        },
      })
    )
    cy.contains('button', 'Go to your team page').should('not.be.disabled').click()
    cy.get('@goToTeamPage').should('have.been.calledOnce')
  })

  it('sends them to the network when the team page is late', () => {
    mountScreen({
      step: 'welcome',
      cardName: 'Lunar Lab',
      hasLogo: true,
      welcome: { metadataTimedOut: true },
    })
    cy.contains('taking longer than usual').should('be.visible')
    cy.contains('add your logo').should('not.exist')
    cy.get('#team-welcome-continue-button').should('contain', 'Explore the network').click()
    cy.get('@goToNetwork').should('have.been.calledOnce')
    cy.get('@goToTeamPage').should('not.have.been.called')
  })

  it('fits a 360px phone', () => {
    cy.viewport(360, 740)
    mountScreen({ form: { name: 'A very long team name that keeps on going' } })
    cy.get('#team-details-toggle').click()
    cy.get('#team-visibility-toggle').should('exist')
    cy.document().its('documentElement.scrollWidth').should('be.lte', 360)
    cy.get(NAME)
      .should('have.css', 'font-size')
      .and('match', /^(1[6-9]|2\d)px$/)
    cy.get(PAY).invoke('outerHeight').should('be.gte', 44)
  })

  it('looks right on a desktop', () => {
    cy.viewport(1280, 800)
    mountScreen()
    cy.get(NAME).should('be.visible')
    cy.document().should(({ documentElement: page }) => {
      expect(page.scrollWidth).to.be.lte(page.clientWidth)
    })
    cy.screenshot('team-pay-1280', { capture: 'viewport' })
  })

  it('looks right once the team exists', () => {
    mountScreen({ step: 'welcome', cardName: 'Lunar Lab', welcome: { metadataReady: true } })
    cy.contains('Go to your team page').should('be.visible')
    cy.screenshot('team-welcome-390', { capture: 'viewport' })
  })
})
