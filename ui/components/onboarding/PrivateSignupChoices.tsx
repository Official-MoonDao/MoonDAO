import Link from 'next/link'

const PRIVACY_POLICY_PATH = '/privacy-policy'

/** Both choices start off: nothing is shown or sent until someone asks for it. */
export function PrivateSignupChoices({
  isPublic,
  onPublicChange,
  newsletter,
  onNewsletterChange,
}: {
  isPublic: boolean
  onPublicChange: (value: boolean) => void
  newsletter: boolean
  onNewsletterChange: (value: boolean) => void
}) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-white/[0.06] bg-slate-800/30 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id="show-profile-label" className="text-sm font-medium text-white">
            Show my profile publicly
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            {isPublic
              ? 'Anyone can see your name, photo, and the details you added.'
              : 'Others see only your citizen number. You can change this anytime.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          id="show-profile-switch"
          aria-checked={isPublic}
          aria-labelledby="show-profile-label"
          onClick={() => onPublicChange(!isPublic)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
            isPublic ? 'bg-indigo-500' : 'bg-slate-600'
          }`}
        >
          <span
            className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
              isPublic ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>
      <label className="flex cursor-pointer items-start gap-3 border-t border-white/[0.06] pt-4 text-sm text-slate-300">
        <input
          type="checkbox"
          id="newsletter-opt-in"
          checked={newsletter}
          onChange={(e) => onNewsletterChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-indigo-500"
        />
        Email me the MoonDAO newsletter. I can unsubscribe anytime.
      </label>
    </div>
  )
}

export function PrivateSignupNotice() {
  return (
    <p id="private-signup-notice" className="text-xs leading-relaxed text-slate-400">
      Under GDPR, we store your profile privately, and you can delete it anytime. Your wallet
      address, citizenship NFT, and payment are recorded on a public blockchain and can&apos;t be
      deleted.{' '}
      <Link
        href={PRIVACY_POLICY_PATH}
        target="_blank"
        className="text-slate-300 underline underline-offset-2 hover:text-white"
      >
        Privacy policy
      </Link>
    </p>
  )
}
