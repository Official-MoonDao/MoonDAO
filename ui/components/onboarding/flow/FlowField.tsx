import { forwardRef, InputHTMLAttributes, ReactNode } from 'react'

type FlowFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  /** Keeps the label for screen readers only, when the placeholder already says it. */
  hideLabel?: boolean
  hint?: ReactNode
  error?: string | null
}

/** Text is 16px so iOS does not zoom the page when the field gets focus. */
const FlowField = forwardRef<HTMLInputElement, FlowFieldProps>(function FlowField(
  { id, label, hideLabel = false, hint, error, className = '', ...rest },
  ref
) {
  const describedBy = error || hint ? `${id}-note` : undefined
  return (
    <div className="w-full text-left">
      <label
        htmlFor={id}
        className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-medium text-slate-200'}
      >
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`h-12 w-full rounded-xl border bg-white/[0.04] px-4 text-base text-white placeholder:text-slate-500 transition-colors duration-150 focus:outline-none focus:ring-2 disabled:opacity-60 ${
          error
            ? 'border-rose-400/70 focus:border-rose-400 focus:ring-rose-400/30'
            : 'border-white/15 hover:border-white/25 focus:border-indigo-400 focus:ring-indigo-400/30'
        } ${className}`}
        {...rest}
      />
      {(error || hint) && (
        <p
          id={describedBy}
          role={error ? 'alert' : undefined}
          className={`mt-1.5 text-[13px] leading-snug ${
            error ? 'text-rose-300' : 'text-slate-400'
          }`}
        >
          {error || hint}
        </p>
      )}
    </div>
  )
})

export default FlowField
