import type { ProfileErrors, ProfileForm, ProfileLink } from '@/lib/citizen/profile'

const LINKS: { id: ProfileLink; label: string; placeholder: string; url?: boolean }[] = [
  { id: 'twitter', label: 'X', placeholder: '@you' },
  { id: 'instagram', label: 'Instagram', placeholder: '@you' },
  { id: 'linkedin', label: 'LinkedIn', placeholder: 'linkedin.com/in/you', url: true },
  { id: 'discord', label: 'Discord', placeholder: 'username' },
  { id: 'website', label: 'Website', placeholder: 'example.com', url: true },
]

type ProfileLinksProps = {
  form: ProfileForm
  errors: ProfileErrors
  disabled?: boolean
  onChange: (link: ProfileLink, value: string) => void
}

/** Every link in one list, so five optional fields read as one thing to fill in. */
export default function ProfileLinks({ form, errors, disabled, onChange }: ProfileLinksProps) {
  return (
    <fieldset disabled={disabled} className="w-full min-w-0 text-left">
      <legend className="mb-1.5 text-sm font-medium text-slate-200">Links</legend>
      <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/15 bg-white/[0.04]">
        {LINKS.map(({ id, label, placeholder, url }) => {
          const inputId = `citizen-${id}-input`
          const error = errors[id]
          return (
            <div
              key={id}
              className={`transition-colors focus-within:bg-white/[0.05] focus-within:ring-2 focus-within:ring-inset ${
                error ? 'focus-within:ring-rose-400/50' : 'focus-within:ring-indigo-400/60'
              }`}
            >
              <div className="flex h-12 items-center">
                <label
                  htmlFor={inputId}
                  className="flex h-full w-[104px] shrink-0 cursor-text items-center pl-4 text-sm text-slate-300"
                >
                  {label}
                </label>
                <input
                  id={inputId}
                  type="text"
                  inputMode={url ? 'url' : undefined}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={300}
                  placeholder={placeholder}
                  value={form[id]}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${inputId}-error` : undefined}
                  onChange={(event) => onChange(id, event.target.value)}
                  className="h-full min-w-0 flex-1 border-0 bg-transparent pr-4 text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-0 disabled:opacity-60"
                />
              </div>
              {error && (
                <p
                  id={`${inputId}-error`}
                  role="alert"
                  className="-mt-1 px-4 pb-2.5 text-[13px] leading-snug text-rose-300"
                >
                  {error}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}
