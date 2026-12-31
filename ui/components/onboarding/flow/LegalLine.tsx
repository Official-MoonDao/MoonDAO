import flow from './Flow.module.css'

type LegalLineProps = {
  /** The words on the button this line sits under. */
  action?: string
  className?: string
}

export default function LegalLine({ action = 'continuing', className = '' }: LegalLineProps) {
  return (
    <p className={`${flow.text} ${className}`}>
      By {action}, you agree to the{' '}
      <a href="/terms-of-service" target="_blank" rel="noopener noreferrer">
        Terms
      </a>{' '}
      and{' '}
      <a href="/privacy-policy" target="_blank" rel="noopener noreferrer">
        Privacy Policy
      </a>
      .
    </p>
  )
}
