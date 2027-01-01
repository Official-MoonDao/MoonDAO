import { annualPaymentTerms } from 'const/joinPageContent'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ReactNode, useEffect, useMemo, useState } from 'react'
import { suggestEmailFix } from '@/lib/onboarding/accountPrefill'
import type { TeamProfileField } from '@/lib/onboarding/teamProfile'
import type { useTeamCheckout } from '@/lib/onboarding/useTeamCheckout'
import NonprofitTeamPrice from '@/components/subscription/NonprofitTeamPrice'
import InAppBrowserNotice from './InAppBrowserNotice'
import TeamCard from './TeamCard'
import TeamCheckoutProgress from './TeamCheckoutProgress'
import TeamDetails from './TeamDetails'
import TeamWelcome from './TeamWelcome'
import EmailFix from './flow/EmailFix'
import FlowField from './flow/FlowField'
import FlowHeading from './flow/FlowHeading'
import OnboardingShell from './flow/OnboardingShell'
import PaySection from './flow/PaySection'
import SignInStep from './flow/SignInStep'
import SignedInAs from './flow/SignedInAs'
import StepTransition from './flow/StepTransition'
import flow from './flow/Flow.module.css'

const FIELD_IDS: Record<TeamProfileField, string> = {
  name: 'team-name-input',
  email: 'team-email-input',
  description: 'team-description-input',
  website: 'team-website-input',
  twitter: 'team-twitter-input',
  communications: 'team-comms-input',
}

const PAY_BUTTON_ID = 'team-checkout-button'

export type TeamCheckout = Omit<ReturnType<typeof useTeamCheckout>, 'fundModal'>

function formatEth(eth: number): string {
  return String(Number(eth.toFixed(4)))
}

/** Privy keeps its session here, so a returning visitor is recognised before it has loaded. */
function hasStoredSession(): boolean {
  try {
    return Boolean(window.localStorage.getItem('privy:token'))
  } catch {
    return false
  }
}

/**
 * Creating a team: sign in, name it, pay. The team card stays put from the
 * moment someone signs in until the team exists, and only what sits under it
 * changes.
 */
export default function TeamCreationScreen({
  checkout,
  pricePending = false,
  children,
}: {
  checkout: TeamCheckout
  /** The listed price is still being read. */
  pricePending?: boolean
  children?: ReactNode
}) {
  const reduceMotion = useReducedMotion()
  const { step, form, setField, fieldError, isPaying, progressView, welcome } = checkout

  const [expectsSession, setExpectsSession] = useState(false)
  useEffect(() => setExpectsSession(hasStoredSession()), [])
  const signedIn = checkout.authenticated || (!checkout.ready && expectsSession)

  const [detailsOpen, setDetailsOpen] = useState(false)
  // Decided when it is first needed, so the field does not vanish while it is typed in.
  const [asksForEmail, setAsksForEmail] = useState(false)
  useEffect(() => {
    if (!checkout.authenticated) setAsksForEmail(false)
    else if (!checkout.accountEmail) setAsksForEmail(true)
  }, [checkout.authenticated, checkout.accountEmail])
  const emailSuggestion = suggestEmailFix(form.email)

  useEffect(() => {
    if (!fieldError) return
    if (fieldError.field !== 'name' && fieldError.field !== 'email') setDetailsOpen(true)
    const focusField = () => document.getElementById(FIELD_IDS[fieldError.field])?.focus()
    focusField()
    const frame = requestAnimationFrame(focusField)
    return () => cancelAnimationFrame(frame)
  }, [fieldError])

  useEffect(() => {
    if (step !== 'pay') {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
    }
  }, [step, reduceMotion])

  const validUntil = useMemo(() => {
    const date = new Date()
    date.setFullYear(date.getFullYear() + 1)
    return date
  }, [])

  const isEditing = step === 'pay'
  const mustStay = step === 'progress' && !progressView?.safeToLeave
  const accountLabel =
    checkout.accountEmail ||
    (checkout.address && `${checkout.address.slice(0, 6)}…${checkout.address.slice(-4)}`)

  return (
    <OnboardingShell
      onClose={mustStay ? undefined : checkout.close}
      account={
        signedIn && isEditing && !isPaying && accountLabel ? (
          <SignedInAs label={accountLabel} onSignOut={() => void checkout.signOut()} />
        ) : undefined
      }
    >
      {isEditing && <InAppBrowserNotice />}
      <StepTransition stepKey={signedIn ? 'team' : 'sign-in'}>
        {!signedIn ? (
          <SignInStep
            title="Create your team"
            subtitle="A page, a shared treasury and a place in the MoonDAO network."
          />
        ) : (
          <div data-testid="onboarding-team-step" className={flow.split}>
            <div className={flow.head}>
              <AnimatePresence initial={false} mode="wait">
                {step !== 'progress' && (
                  <motion.div
                    key={step}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: reduceMotion ? 0 : 0.25, ease: [0.32, 0.72, 0, 1] }}
                    className="overflow-hidden"
                  >
                    {step === 'welcome' ? (
                      <FlowHeading title="Your team is live">
                        Everything you need is on your team page.
                      </FlowHeading>
                    ) : (
                      <FlowHeading title="Create your team">
                        Add a name. A logo is optional.
                      </FlowHeading>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className={flow.pass}>
              <TeamCard
                name={checkout.cardName}
                onNameChange={isEditing ? (name) => setField('name', name) : undefined}
                onNameSubmit={() => document.getElementById(PAY_BUTTON_ID)?.focus()}
                nameError={fieldError?.field === 'name' ? fieldError.message : null}
                locked={isPaying}
                logoUrl={checkout.cardImageUrl}
                hasLogo={checkout.hasLogo}
                onLogoChange={checkout.chooseLogo}
                logoError={isEditing ? checkout.logoError : null}
                isPreparingLogo={checkout.isPreparingLogo}
                validUntil={validUntil}
              />
            </div>
            <div className={flow.body}>
              <StepTransition stepKey={step}>
                {step === 'welcome' ? (
                  <TeamWelcome
                    hasLogo={checkout.hasLogo}
                    metadataReady={welcome.metadataReady}
                    metadataTimedOut={welcome.metadataTimedOut}
                    onGoToTeamPage={welcome.goToTeamPage}
                    onGoToNetwork={welcome.goToNetwork}
                  />
                ) : step === 'progress' && progressView ? (
                  <TeamCheckoutProgress
                    view={progressView}
                    onCheckStatus={checkout.checkStatus}
                    isBusy={checkout.isCheckingStatus}
                  />
                ) : (
                  <div className={flow.stack}>
                    {asksForEmail && (
                      <div>
                        <FlowField
                          id={FIELD_IDS.email}
                          label="Email"
                          name="email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          enterKeyHint="done"
                          maxLength={320}
                          placeholder="you@example.com"
                          hint="For your receipt and renewal reminder."
                          value={form.email}
                          readOnly={isPaying}
                          error={fieldError?.field === 'email' ? fieldError.message : null}
                          onChange={(event) => setField('email', event.target.value)}
                        />
                        {emailSuggestion && (
                          <EmailFix
                            suggestion={emailSuggestion}
                            onUse={() => setField('email', emailSuggestion)}
                          />
                        )}
                      </div>
                    )}
                    <TeamDetails
                      open={detailsOpen}
                      onOpenChange={setDetailsOpen}
                      form={form}
                      setField={setField}
                      fieldError={fieldError}
                      locked={isPaying}
                    />
                    <PaySection
                      item="Team, 12 months"
                      price={
                        checkout.priceUsd
                          ? `About $${checkout.priceUsd.toLocaleString('en-US')}`
                          : checkout.priceEth
                          ? `${formatEth(checkout.priceEth)} ETH`
                          : pricePending
                          ? 'Checking'
                          : 'Price unavailable'
                      }
                      priceNote={
                        checkout.priceUsd && checkout.priceEth
                          ? `${formatEth(checkout.priceEth)} ETH`
                          : undefined
                      }
                      note={
                        <>
                          Two MoonDAO stewards start as co-signers of your team’s treasury. Renew
                          yourself each year. No automatic charges.
                          {checkout.nonprofitPrice && (
                            <>
                              {' '}
                              <NonprofitTeamPrice price={checkout.nonprofitPrice} />
                            </>
                          )}
                        </>
                      }
                      details={
                        <ul className="list-disc space-y-2 pl-5">
                          <li>{annualPaymentTerms}</li>
                          <li>
                            You and two MoonDAO stewards start as co-signers of the treasury.
                            Spending from it, or changing the co-signers, takes two approvals.
                          </li>
                          <li>Your wallet is the first manager. You can add more later.</li>
                          <li>Your team is created on {checkout.chainName}.</li>
                        </ul>
                      }
                      buttonId={PAY_BUTTON_ID}
                      actionLabel={
                        checkout.connectWallet
                          ? 'Connect your wallet'
                          : checkout.canPayFromWallet && checkout.priceEth
                          ? `Pay ${formatEth(checkout.priceEth)} ETH`
                          : 'Continue to payment'
                      }
                      pending={isPaying}
                      pendingLabel={
                        checkout.awaitingFunds ? 'Waiting for your funds' : 'One moment'
                      }
                      error={checkout.payError}
                      onPay={checkout.connectWallet ?? (() => void checkout.pay())}
                    />
                  </div>
                )}
              </StepTransition>
            </div>
          </div>
        )}
      </StepTransition>
      {children}
    </OnboardingShell>
  )
}
