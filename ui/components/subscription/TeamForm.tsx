import { InputHTMLAttributes, ReactNode } from 'react'
import form from '../layout/Form.module.css'
import styles from './TeamForm.module.css'

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  id: string
  label: string
  /** Lighter words after the label, like "(optional)". */
  note?: string
  hint?: string
  error?: string
  value: string
  onChange: (value: string) => void
  /** Makes it a box of this many lines. */
  rows?: number
  /** Makes it a menu. */
  options?: readonly { value: string; label: string }[]
}

/** A label, its control, and what to know or fix about it. */
export function Field({
  id,
  label,
  note,
  hint,
  error,
  value,
  onChange,
  rows,
  options,
  placeholder,
  ...rest
}: FieldProps) {
  const shared = {
    id,
    value,
    className: form.field,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  }
  return (
    <div>
      <label htmlFor={id} className={form.label}>
        {label}
        {note && <span> {note}</span>}
      </label>
      {options ? (
        <select {...shared} onChange={(e) => onChange(e.target.value)} disabled={rest.disabled}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : rows ? (
        <textarea
          {...shared}
          rows={rows}
          placeholder={placeholder}
          maxLength={rest.maxLength}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          type="text"
          {...rest}
          {...shared}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {error && (
        <p id={`${id}-error`} className={form.error}>
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className={form.hint}>
          {hint}
        </p>
      )}
    </div>
  )
}

/** A part of a form that stays closed until it is wanted. */
export function More({
  title,
  text,
  children,
}: {
  title: string
  text: string
  children: ReactNode
}) {
  return (
    <details className={styles.more}>
      <summary>
        <span>
          <strong>{title}</strong>
          <span>{text}</span>
        </span>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          aria-hidden
        >
          <path d="m5 9 7 7 7-7" />
        </svg>
      </summary>
      <div className={styles.moreFields}>{children}</div>
    </details>
  )
}

/** Moves to a field that needs fixing, opening the part of the form it is in. */
export function goToField(id: string) {
  const field = document.getElementById(id)
  const closed = field?.closest('details')
  if (closed) closed.open = true
  field?.focus()
}

/** Enter in a field does what the main button does, which also connects a wallet when needed. */
export function pressOnSubmit(buttonId: string) {
  return (event: { preventDefault: () => void }) => {
    event.preventDefault()
    document.getElementById(buttonId)?.click()
  }
}
