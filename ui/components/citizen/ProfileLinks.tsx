import type { ProfileErrors, ProfileForm, ProfileLink } from '@/lib/citizen/profile'
import form from '@/components/layout/Form.module.css'
import styles from './Settings.module.css'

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
export default function ProfileLinks({
  form: values,
  errors,
  disabled,
  onChange,
}: ProfileLinksProps) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className={form.label}>
        Links <span>(optional)</span>
      </legend>
      <div className={styles.links}>
        {LINKS.map(({ id, label, placeholder, url }) => {
          const inputId = `citizen-${id}-input`
          const error = errors[id]
          return (
            <div key={id} className={styles.link}>
              <div>
                <label htmlFor={inputId}>{label}</label>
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
                  value={values[id]}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${inputId}-error` : undefined}
                  onChange={(event) => onChange(id, event.target.value)}
                />
              </div>
              {error && (
                <p id={`${inputId}-error`} role="alert" className={form.error}>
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
