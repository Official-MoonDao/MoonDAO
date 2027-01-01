import Link from 'next/link'
import type { PrivateChoices } from '@/lib/onboarding/useCitizenCheckout'
import SettingSwitch from '@/components/citizen/SettingSwitch'
import settings from '@/components/citizen/Settings.module.css'
import ConditionCheckbox from '@/components/layout/ConditionCheckbox'
import flow from './flow/Flow.module.css'

const PRIVACY_POLICY_PATH = '/privacy-policy'

type PrivateSignupChoicesProps = {
  choices: PrivateChoices
  onChange: (choices: Partial<PrivateChoices>) => void
  disabled?: boolean
}

/** Both choices start off: nothing is shown or sent until someone asks for it. */
export function PrivateSignupChoices({ choices, onChange, disabled }: PrivateSignupChoicesProps) {
  const { isPublic, newsletter } = choices
  return (
    <div className={settings.rows}>
      <div className={settings.line}>
        <div className="min-w-0">
          <p className={settings.title}>Show my profile publicly</p>
          <p className={flow.text}>
            {isPublic
              ? 'Anyone can see your name, photo, and the details you add.'
              : 'Others see only your citizen number. You can change this anytime.'}
          </p>
        </div>
        <SettingSwitch
          id="show-profile-switch"
          label="Show my profile publicly"
          checked={isPublic}
          disabled={disabled}
          onToggle={() => onChange({ isPublic: !isPublic })}
        />
      </div>
      <div className={settings.check}>
        <ConditionCheckbox
          id="newsletter-opt-in"
          label="Email me the MoonDAO newsletter. I can unsubscribe anytime."
          agreedToCondition={newsletter}
          setAgreedToCondition={(next) => onChange({ newsletter: next })}
          disabled={disabled}
        />
      </div>
    </div>
  )
}

export function PrivateSignupNotice() {
  return (
    <p id="private-signup-notice" className={flow.text}>
      Under GDPR, we store your profile privately, and you can delete it anytime. Your wallet
      address, citizenship NFT, and payment are recorded on a public blockchain and can’t be
      deleted.{' '}
      <Link href={PRIVACY_POLICY_PATH} target="_blank">
        Privacy policy
      </Link>
    </p>
  )
}
