import { forwardRef, InputHTMLAttributes, ReactNode } from 'react'
import form from '@/components/layout/Form.module.css'

type FlowFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  /** Keeps the label for screen readers only, when the placeholder already says it. */
  hideLabel?: boolean
  hint?: ReactNode
  error?: string | null
}

const FlowField = forwardRef<HTMLInputElement, FlowFieldProps>(function FlowField(
  { id, label, hideLabel = false, hint, error, className = '', ...rest },
  ref
) {
  const describedBy = error || hint ? `${id}-note` : undefined
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : form.label}>
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${form.field} ${className}`}
        {...rest}
      />
      {(error || hint) && (
        <p
          id={describedBy}
          role={error ? 'alert' : undefined}
          className={error ? form.error : form.hint}
        >
          {error || hint}
        </p>
      )}
    </div>
  )
})

export default FlowField
