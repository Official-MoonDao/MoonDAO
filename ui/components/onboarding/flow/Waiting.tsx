import Spinner from './Spinner'
import flow from './Flow.module.css'

/** A whole step that is still loading. */
export default function Waiting({ label, hidden = false }: { label: string; hidden?: boolean }) {
  return (
    <div role="status" aria-label={hidden ? label : undefined} className={flow.wait}>
      <Spinner className="h-7 w-7" />
      {!hidden && <p>{label}</p>}
    </div>
  )
}
