import { CheckIcon } from '@heroicons/react/20/solid'
import { MAX_BUDGET_USD } from 'const/config'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { trackCitizenInAppAction, trackCitizenInAppBrowser } from '@/lib/analytics/ga4'
import { FREE_MONTHS_OPEN } from '@/lib/citizen/inviteOffer'
import { referrerFromToken, REFERRAL_TRIAL_DAYS } from '@/lib/citizen/referralTrial'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'
import { nameFromEmail } from '@/lib/onboarding/accountPrefill'
import { celebrate } from '@/lib/onboarding/celebrate'
import {
  formatEthAmount,
  useCitizenCheckout,
  type CitizenCheckout,
} from '@/lib/onboarding/useCitizenCheckout'
import fields from '@/components/layout/Form.module.css'
import InvitedBy from '@/components/referral/InvitedBy'
import WelcomeReferral from '@/components/referral/WelcomeReferral'
import CitizenCheckoutProgress from './CitizenCheckoutProgress'
import CitizenPassport from './CitizenPassport'
import CitizenPriceDetails from './CitizenPriceDetails'
import InAppBrowserNotice from './InAppBrowserNotice'
import PassPhoto from './PassPhoto'
import PhotoStudio from './PhotoStudio'
import { PrivateSignupChoices, PrivateSignupNotice } from './PrivateSignupChoices'
import FlowButton from './flow/FlowButton'
import FlowField from './flow/FlowField'
import FlowHeading from './flow/FlowHeading'
import OnboardingShell from './flow/OnboardingShell'
import PaySection from './flow/PaySection'
import SignInStep from './flow/SignInStep'
import SignedInAs from './flow/SignedInAs'
import StepTransition from './flow/StepTransition'
import Waiting from './flow/Waiting'
import flow from './flow/Flow.module.css'

const loadFundOnrampModal = () =>
  import('@/components/onramp/FundOnrampModal').then((mod) => mod.FundOnrampModal)
const FundOnrampModal = dynamic(loadFundOnrampModal, { ssr: false })
const ClaimCitizenshipMooney = dynamic(
  () => import('@/components/subscription/ClaimCitizenshipMooney'),
  { ssr: false, loading: () => <div className="h-[176px]" /> }
)

const DEFAULT_PHOTO = '/assets/citizen-default.webp'
const CHECKOUT_BENEFITS = [
  'Share in quarterly rewards for your space work',
  `Pitch a project for up to $${MAX_BUDGET_USD.toLocaleString('en-US')}`,
  'Enter the selection to fly beside Frank White',
]
const DASHBOARD_TOUR = '/dashboard?tour=1'

type CreateCitizenProps = {
  selectedChain: any
  onClose: () => void
  freeMintProp?: boolean
  inviteToken?: string
  priceEth?: number | null
  /** Null when there is no live quote. */
  priceUsd: number | null
  /** The listed price is still being read. */
  pricePending?: boolean
  /** The region check is still running. The screen shows, but nothing is charged. */
  holdPayment?: boolean
  /** Europe: the profile is stored privately instead of on-chain. */
  isPrivate?: boolean
  /** The country they picked when we could not detect one. */
  statedCountry?: string | null
  /** They came with an invite that private signups can't use yet. */
  inviteUnavailable?: boolean
}

/** The live flow. `CitizenSignUp` is everything on screen. */
export default function CreateCitizen({
  selectedChain,
  freeMintProp = false,
  inviteToken: token,
  holdPayment = false,
  isPrivate = false,
  statedCountry = null,
  ...view
}: CreateCitizenProps) {
  // While free months are paused, a citizen's link is a regular signup.
  const inviteToken = !FREE_MONTHS_OPEN && referrerFromToken(token) ? undefined : token
  const checkout = useCitizenCheckout({
    selectedChain,
    freeMintProp,
    inviteToken,
    holdPayment,
    isPrivate,
    statedCountry,
  })
  return (
    <CitizenSignUp
      checkout={checkout}
      hasInvite={Boolean(inviteToken)}
      inviterWallet={referrerFromToken(inviteToken)}
      {...view}
    />
  )
}

type CitizenSignUpProps = Pick<
  CreateCitizenProps,
  'onClose' | 'priceEth' | 'priceUsd' | 'pricePending' | 'inviteUnavailable'
> & {
  checkout: CitizenCheckout
  hasInvite?: boolean
  /** Set when a citizen's own link brought this person, which gives them a free month. */
  inviterWallet?: string | null
}

/**
 * Becoming a citizen: sign in, check the passport, pay. The passport stays put
 * from the moment someone signs in until they are a citizen, and only what sits
 * under it changes.
 */
export function CitizenSignUp({
  checkout,
  onClose,
  hasInvite = false,
  inviterWallet = null,
  priceEth = null,
  priceUsd,
  pricePending = false,
  inviteUnavailable = false,
}: CitizenSignUpProps) {
  const router = useRouter()
  const reduceMotion = useReducedMotion()
  const {
    address,
    signedIn,
    recognising,
    membership,
    form,
    privacy,
    price,
    pay,
    payPending,
    progress,
    result,
    trackSignupStep,
    fundingModal,
  } = checkout
  const { citizenData, photo } = form
  const asksForEmail = !form.accountEmail

  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [previewName, setPreviewName] = useState('')
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (router.isReady) trackSignupStep('profile_step')
  }, [router.isReady, trackSignupStep])

  // Fetched while the passport is being read, so the payment sheet opens at once.
  useEffect(() => {
    if (signedIn) loadFundOnrampModal().catch(() => {})
  }, [signedIn])

  const isDone = Boolean(result)
  useEffect(() => {
    if (!isDone) return
    celebrate()
    void router.prefetch('/dashboard')
    window.scrollTo({ top: 0, behavior: 'smooth' })
    // `router` changes identity on every navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDone])

  const expectedTrialDays =
    price.trialDays ??
    (inviterWallet && (!signedIn || price.invitePending) ? REFERRAL_TRIAL_DAYS : 0)
  const validUntil = useMemo(() => {
    const date = new Date()
    if (expectedTrialDays) date.setDate(date.getDate() + expectedTrialDays)
    else date.setFullYear(date.getFullYear() + 1)
    return date
  }, [expectedTrialDays])

  const submit = () => {
    if (payPending) return
    if (!citizenData.name.trim()) {
      setNameError('Add your name to continue.')
      requestAnimationFrame(() => document.getElementById('citizen-name-input')?.focus())
      return
    }
    if (!isValidEmail(citizenData.email.trim())) {
      setEmailError('Enter a valid email address.')
      requestAnimationFrame(() => emailRef.current?.focus())
      return
    }
    void pay()
  }

  // The invite is checked against a wallet, so a missing one has to be connected first.
  const checkingInvite = price.invitePending && !price.inviteCheckError && !checkout.connectWallet
  const inviteUnknown = price.invitePending && !checkingInvite
  const usdPerEth = priceEth && priceUsd ? priceUsd / priceEth : price.ethUsd
  const dueEth = price.dueEth || priceEth || 0
  const dueUsd = usdPerEth && dueEth ? Math.round(dueEth * usdPerEth) : priceUsd
  const action = checkout.connectWallet
    ? { label: 'Connect your wallet', run: checkout.connectWallet }
    : price.invitePending && price.inviteCheckError
    ? { label: 'Try again', run: price.retryInviteCheck }
    : price.freeMint
    ? {
        label:
          price.trialDays === REFERRAL_TRIAL_DAYS
            ? 'Claim your free month'
            : price.trialDays
            ? 'Start your free trial'
            : 'Claim your citizenship',
        run: submit,
      }
    : checkout.canPayFromWallet
    ? { label: `Pay ${formatEthAmount(dueEth)} ETH`, run: submit }
    : { label: 'Continue to payment', run: submit }

  const locked = payPending || Boolean(progress) || isDone
  const isMember = membership === 'citizen' || membership === 'expired'
  const screen =
    signedIn && (isDone || progress)
      ? 'passport'
      : recognising
      ? 'recognising'
      : !signedIn
      ? 'sign-in'
      : isMember
      ? 'member'
      : 'passport'
  const section = isDone ? 'done' : progress ? 'progress' : 'pay'

  return (
    <OnboardingShell
      onClose={isDone || payPending || progress ? undefined : onClose}
      account={
        signedIn && !locked && checkout.accountLabel ? (
          <SignedInAs
            label={
              checkout.accountLabel === address
                ? `${address.slice(0, 6)}…${address.slice(-4)}`
                : checkout.accountLabel
            }
            onSignOut={() => void checkout.signOut()}
          />
        ) : undefined
      }
    >
      {!isDone && !progress && (
        <InAppBrowserNotice
          onDetected={(info) => trackCitizenInAppBrowser(info)}
          onAction={(chosen, info) => trackCitizenInAppAction({ action: chosen, ...info })}
        />
      )}
      <StepTransition stepKey={screen}>
        {screen === 'sign-in' ? (
          <SignInStep
            title="Become a citizen of MoonDAO"
            subtitle={
              inviterWallet
                ? 'Free for 30 days. No payment, and it never renews by itself.'
                : hasInvite
                ? 'Sign in to use your invite.'
                : 'Help humanity settle the Moon.'
            }
            hero={
              <>
                {inviterWallet && (
                  <div className="pb-5">
                    <InvitedBy wallet={inviterWallet} />
                  </div>
                )}
                <CitizenPassport
                  name={previewName}
                  validUntil={validUntil}
                  photo={<PassPhoto fallback={DEFAULT_PHOTO} />}
                />
                <ul className={flow.benefits} data-testid="checkout-benefits">
                  {CHECKOUT_BENEFITS.map((benefit) => (
                    <li key={benefit}>
                      <CheckIcon aria-hidden />
                      {benefit}
                    </li>
                  ))}
                </ul>
                {!hasInvite && (
                  <p className={`${flow.text} pt-4`}>
                    {priceUsd
                      ? `About $${priceUsd.toLocaleString('en-US')}`
                      : priceEth
                      ? `${formatEthAmount(priceEth)} ETH`
                      : 'One payment'}{' '}
                    for 12 months. It never renews by itself.
                  </p>
                )}
              </>
            }
            onEmailChange={(email) => setPreviewName(nameFromEmail(email))}
            onMethodChosen={() => trackSignupStep('signin_prompt')}
          />
        ) : screen === 'recognising' ? (
          <Waiting label="Signing you in" />
        ) : screen === 'member' ? (
          <div data-testid="onboarding-member-step" className={flow.step}>
            <FlowHeading
              title={membership === 'expired' ? 'Welcome back' : 'You are already a citizen'}
            >
              {membership === 'expired'
                ? 'Your citizenship has ended. Renew it to get everything back.'
                : 'Everything is waiting on your dashboard.'}
            </FlowHeading>
            <FlowButton onClick={() => void router.push('/dashboard')}>
              {membership === 'expired' ? 'Renew your citizenship' : 'Go to your dashboard'}
            </FlowButton>
          </div>
        ) : (
          <div data-testid="onboarding-passport-step" className={flow.split}>
            <div className={flow.head}>
              <AnimatePresence initial={false} mode="wait">
                {section !== 'progress' && (
                  <motion.div
                    key={section}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: reduceMotion ? 0 : 0.25, ease: [0.32, 0.72, 0, 1] }}
                    className="overflow-hidden"
                  >
                    {result ? (
                      <FlowHeading title={`Welcome, ${result.name.split(' ')[0]}`}>
                        You are now a citizen of MoonDAO.
                      </FlowHeading>
                    ) : (
                      <FlowHeading title="Your passport">
                        {citizenData.name
                          ? 'Check your name. A photo is optional.'
                          : 'Add your name. A photo is optional.'}
                      </FlowHeading>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className={flow.pass}>
              <PhotoStudio
                photo={photo ?? undefined}
                onPhotoChange={(next) => form.setPhoto(next ?? null)}
                fallbackUrl={DEFAULT_PHOTO}
                size="card"
                disabled={locked}
              >
                {({ frame, controls }) => (
                  <>
                    <CitizenPassport
                      name={result ? result.name : citizenData.name}
                      onNameChange={
                        result
                          ? undefined
                          : (name) => {
                              setNameError(null)
                              form.setName(name)
                            }
                      }
                      nameError={nameError}
                      locked={locked}
                      validUntil={validUntil}
                      citizenNumber={result?.tokenId}
                      photo={
                        result ? (
                          <PassPhoto
                            src={result.imageUrl}
                            fallback={DEFAULT_PHOTO}
                            alt={`Passport photo of ${result.name}`}
                          />
                        ) : (
                          frame
                        )
                      }
                    />
                    {!locked && controls}
                  </>
                )}
              </PhotoStudio>
            </div>
            <div className={flow.body}>
              <StepTransition stepKey={section}>
                {section === 'done' ? (
                  <div data-testid="citizen-welcome" className={flow.tight}>
                    <FlowButton
                      id="citizen-dashboard-button"
                      onClick={() => void router.push(DASHBOARD_TOUR)}
                    >
                      Go to your dashboard
                    </FlowButton>
                    {result?.profileDelayed && (
                      <p role="status" className={flow.text}>
                        Your profile may take a few minutes to appear on the site.
                      </p>
                    )}
                    {result?.stakeToClaim && <ClaimCitizenshipMooney address={address} plain />}
                    {result?.tokenId && !privacy.isPrivate && (
                      <WelcomeReferral citizenId={result.tokenId} name={result.name} />
                    )}
                  </div>
                ) : progress ? (
                  <CitizenCheckoutProgress view={progress} {...checkout.progressActions} />
                ) : (
                  <div className={flow.stack}>
                    {asksForEmail && (
                      <FlowField
                        ref={emailRef}
                        id="citizen-email-input"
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
                        hint="So we can remind you before your year ends."
                        value={citizenData.email}
                        readOnly={locked}
                        error={emailError}
                        onChange={(e) => {
                          setEmailError(null)
                          form.setEmail(e.target.value)
                        }}
                      />
                    )}
                    {privacy.isPrivate && (
                      <>
                        <PrivateSignupChoices
                          choices={privacy.choices}
                          onChange={privacy.setChoices}
                          disabled={locked}
                        />
                        {(inviteUnavailable || privacy.freeMintUnavailable) && (
                          <p
                            id="free-signup-unavailable"
                            role="status"
                            data-tone="warn"
                            className={fields.notice}
                          >
                            {inviteUnavailable
                              ? 'Invite links aren’t available in your region yet. If you continue, you pay the regular price.'
                              : 'Your wallet qualifies for free citizenship, but that isn’t available in your region yet. If you continue, you pay the regular price.'}
                          </p>
                        )}
                        <PrivateSignupNotice />
                      </>
                    )}
                    <PaySection
                      item={
                        price.trialDays
                          ? `Citizenship trial, ${price.trialDays} days`
                          : 'Citizenship, 12 months'
                      }
                      price={
                        checkingInvite ? (
                          <span
                            className={`${flow.placeholder} animate-pulse motion-reduce:animate-none`}
                          />
                        ) : inviteUnknown ? (
                          'Not checked yet'
                        ) : price.freeMint ? (
                          'Free'
                        ) : dueUsd ? (
                          `About $${dueUsd.toLocaleString('en-US')}`
                        ) : dueEth ? (
                          `${formatEthAmount(dueEth)} ETH`
                        ) : pricePending ? (
                          'Checking'
                        ) : (
                          'Price unavailable'
                        )
                      }
                      priceNote={
                        price.invitePending || price.freeMint
                          ? undefined
                          : price.discountPercent !== null
                          ? `${price.discountPercent}% off${
                              dueUsd && dueEth ? `, ${formatEthAmount(dueEth)} ETH` : ''
                            }`
                          : dueUsd && dueEth
                          ? `${formatEthAmount(dueEth)} ETH`
                          : undefined
                      }
                      note={
                        price.freeMint || price.invitePending
                          ? undefined
                          : 'You pay once. It never renews by itself.'
                      }
                      details={
                        price.invitePending ? undefined : (
                          <CitizenPriceDetails
                            price={price}
                            chains={checkout.chains}
                            chain={checkout.chain}
                            selectChain={checkout.selectChain}
                            listedEth={priceEth}
                            yearUsd={priceUsd}
                            locked={locked}
                          />
                        )
                      }
                      buttonId="citizen-checkout-button"
                      actionLabel={action.label}
                      pending={payPending || checkingInvite}
                      disabled={checkout.repaymentBlocked}
                      pendingLabel={
                        checkout.awaitingFunds
                          ? 'Waiting for your funds'
                          : checkingInvite
                          ? 'Checking your invite'
                          : 'One moment'
                      }
                      error={
                        checkout.payError ??
                        (checkout.connectWallet ? null : price.inviteCheckError)
                      }
                      onPay={action.run}
                    />
                  </div>
                )}
              </StepTransition>
            </div>
          </div>
        )}
      </StepTransition>
      {address && fundingModal.enabled && (
        <FundOnrampModal
          {...fundingModal}
          context="citizen"
          address={address}
          summary={
            dueUsd
              ? `About $${dueUsd} for your citizenship, plus a little extra in case prices move. What’s left stays in your wallet.`
              : undefined
          }
        />
      )}
    </OnboardingShell>
  )
}
