type LegalLineProps = {
  /** The words on the button this line sits under. */
  action?: string
  className?: string
}

const LINK = 'text-slate-300 underline decoration-white/25 underline-offset-2 hover:text-white'

export default function LegalLine({ action = 'continuing', className = '' }: LegalLineProps) {
  return (
    <p className={`text-center text-xs leading-relaxed text-slate-400 ${className}`}>
      By {action}, you agree to the{' '}
      <a href="/terms-of-service" target="_blank" rel="noopener noreferrer" className={LINK}>
        Terms
      </a>{' '}
      and{' '}
      <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className={LINK}>
        Privacy Policy
      </a>
      .
    </p>
  )
}
