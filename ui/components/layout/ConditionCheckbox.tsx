import { ReactNode, useId } from 'react'

type ConditionCheckboxProps = {
  id?: string
  label: ReactNode
  agreedToCondition: boolean
  setAgreedToCondition: (agreed: boolean) => void
  disabled?: boolean
}

/** A box to tick with the words beside it. Tapping the words ticks it too. */
export default function ConditionCheckbox({
  id,
  label,
  agreedToCondition,
  setAgreedToCondition,
  disabled = false,
}: ConditionCheckboxProps) {
  const ownId = useId()
  const inputId = id ?? ownId

  return (
    <div className={`flex items-start gap-3 py-3 ${disabled ? 'opacity-70' : ''}`}>
      <span className="relative flex-none">
        <input
          id={inputId}
          checked={agreedToCondition}
          onChange={(e) => setAgreedToCondition(e.target.checked)}
          type="checkbox"
          disabled={disabled}
          className={`peer block h-7 w-7 appearance-none rounded-md border border-white/70 bg-transparent transition-colors checked:border-white checked:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffce5c] ${
            disabled ? 'cursor-not-allowed' : 'cursor-pointer'
          }`}
        />
        <svg
          aria-hidden
          width="20"
          height="20"
          viewBox="0 0 24 24"
          className="pointer-events-none absolute inset-1 opacity-0 peer-checked:opacity-100"
          fill="none"
          stroke="#070b34"
          strokeWidth="3"
        >
          <path d="m4 12.5 5.5 5.5L20 6.5" />
        </svg>
      </span>
      <label
        htmlFor={inputId}
        className={`min-w-0 max-w-[60ch] select-none text-base text-white ${
          disabled ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        {label}
      </label>
    </div>
  )
}
