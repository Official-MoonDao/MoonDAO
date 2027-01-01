import flow from './Flow.module.css'

/** Offers the address someone most likely meant, under an email field. */
export default function EmailFix({ suggestion, onUse }: { suggestion: string; onUse: () => void }) {
  return (
    <button type="button" onClick={onUse} className={`${flow.text} ${flow.fix}`}>
      Did you mean <strong>{suggestion}</strong>?
    </button>
  )
}
