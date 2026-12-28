import Link from 'next/link'
import type { PrivateChoices } from '@/lib/onboarding/useCitizenCheckout'
import SettingSwitch from '@/components/citizen/SettingSwitch'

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
    <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.03] text-left">
      <div className="flex items-center justify-between gap-4 p-4">
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-white">Show my profile publicly</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-slate-400">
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
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 p-4 text-[13px] leading-relaxed text-slate-300">
        <input
          type="checkbox"
          id="newsletter-opt-in"
          checked={newsletter}
          disabled={disabled}
          onChange={(event) => onChange({ newsletter: event.target.checked })}
          className="h-5 w-5 shrink-0 accent-indigo-500"
        />
        Email me the MoonDAO newsletter. I can unsubscribe anytime.
      </label>
    </div>
  )
}

export function PrivateSignupNotice() {
  return (
    <p id="private-signup-notice" className="text-[13px] leading-relaxed text-slate-400">
      Under GDPR, we store your profile privately, and you can delete it anytime. Your wallet
      address, citizenship NFT, and payment are recorded on a public blockchain and can’t be
      deleted.{' '}
      <Link
        href={PRIVACY_POLICY_PATH}
        target="_blank"
        className="text-slate-300 underline decoration-white/25 underline-offset-2 hover:text-white"
      >
        Privacy policy
      </Link>
    </p>
  )
}
