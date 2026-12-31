import { mockModule } from '@/cypress/mock/mockModule'
import type SignInStepComponent from '@/components/onboarding/flow/SignInStep'
import '../../../styles/globals.css'

/** Signing in with an emailed code, and everything that can go wrong on the way. */

const privy = {
  ready: true,
  sendCode: async (_args: unknown): Promise<void> => {},
  loginWithCode: async (_args: unknown): Promise<void> => {},
}
mockModule(require.resolve('@/lib/wallet/hooks'), {
  ...require('@/lib/wallet/hooks'),
  useLoginWithEmail: () => ({
    sendCode: (args: unknown) => privy.sendCode(args),
    loginWithCode: (args: unknown) => privy.loginWithCode(args),
  }),
  useLoginWithOAuth: () => ({ initOAuth: async () => {} }),
})
mockModule(require.resolve('@/lib/privy/usePrivyAccount'), {
  usePrivyAccount: () => ({ ready: privy.ready, isGuest: false, login: () => {} }),
})
const SignInStep: typeof SignInStepComponent =
  require('@/components/onboarding/flow/SignInStep').default

const CODE = '#onboarding-otp-input'

const askForCode = () => {
  cy.get('#onboarding-email-input').type('ada@example.com')
  cy.get('#onboarding-email-button').click()
  cy.get('[data-testid="onboarding-code-step"]').should('be.visible')
}

describe('<SignInStep />', () => {
  beforeEach(() => {
    cy.viewport(390, 844)
    privy.ready = true
    privy.sendCode = cy.stub().as('sendCode').resolves()
    privy.loginWithCode = cy.stub().as('loginWithCode').resolves()
  })

  it('sends a code and checks it as soon as the sixth digit is in', () => {
    cy.mount(<SignInStep title="Sign in" />)
    askForCode()
    cy.get('@sendCode').should('have.been.calledOnceWith', { email: 'ada@example.com' })
    cy.contains('We sent a code to ada@example.com').should('be.visible')
    cy.contains('button', /Send again in \d+s/).should('be.disabled')
    cy.get(CODE).should('be.focused').type('12345')
    cy.get('@loginWithCode').should('not.have.been.called')
    cy.get(CODE).type('6')
    cy.get('@loginWithCode').should('have.been.calledOnceWith', { code: '123456' })
    cy.contains('[role="status"]', 'Signing you in').should('be.visible')
  })

  it('takes a pasted code with spaces in it', () => {
    cy.mount(<SignInStep title="Sign in" />)
    askForCode()
    cy.get(CODE)
      .invoke('val', '')
      .then(($input) => {
        const input = $input[0] as HTMLInputElement
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        set.call(input, ' 123 456 ')
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    cy.get('@loginWithCode').should('have.been.calledOnceWith', { code: '123456' })
  })

  it('clears a wrong code, says so, and is ready for another', () => {
    privy.loginWithCode = cy.stub().rejects(new Error('invalid_credentials'))
    cy.mount(<SignInStep title="Sign in" />)
    askForCode()
    cy.get(CODE).type('000000')
    cy.get('[role="alert"]').should('contain', 'code')
    cy.get(CODE).should('have.value', '').and('have.attr', 'aria-invalid', 'true')
    cy.get(CODE).should('be.focused').type('1')
    cy.get('[role="alert"]').should('not.exist')
  })

  it('goes back to the email field when the code can’t be sent', () => {
    privy.sendCode = cy.stub().rejects(new Error('network down'))
    cy.mount(<SignInStep title="Sign in" />)
    cy.get('#onboarding-email-input').type('ada@example.com')
    cy.get('#onboarding-email-button').click()
    cy.get('[role="alert"]').should('be.visible')
    cy.get('#onboarding-email-input').should('have.value', 'ada@example.com')
  })

  it('stops waiting, and says why, when sign-in never loads', () => {
    privy.ready = false
    cy.clock()
    cy.mount(<SignInStep title="Sign in" />)
    cy.get('#onboarding-google-button').click()
    cy.get('#onboarding-google-button').should('have.attr', 'aria-busy', 'true')
    cy.tick(15_000)
    cy.contains('[role="alert"]', 'Sign-in didn’t load').should('be.visible')
    cy.get('#onboarding-google-button').should('not.be.disabled')
  })
})
