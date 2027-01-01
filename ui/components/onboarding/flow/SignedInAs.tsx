import form from '@/components/layout/Form.module.css'
import flow from './Flow.module.css'

type SignedInAsProps = {
  label: string
  onSignOut: () => void
}

/** Lets someone notice, and undo, signing in with the wrong account before they pay. */
export default function SignedInAs({ label, onSignOut }: SignedInAsProps) {
  return (
    <div className={flow.signedIn}>
      <span title={label}>{label}</span>
      <button
        type="button"
        title={`Sign out of ${label}`}
        onClick={onSignOut}
        className={form.quiet}
      >
        Not you?
      </button>
    </div>
  )
}
