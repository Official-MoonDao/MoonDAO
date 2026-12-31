import Spinner from '@/components/onboarding/flow/Spinner'

type SettingSwitchProps = {
  id?: string
  label: string
  checked: boolean
  saving?: boolean
  disabled?: boolean
  onToggle: () => void
}

export default function SettingSwitch({
  id,
  label,
  checked,
  saving = false,
  disabled = false,
  onToggle,
}: SettingSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-busy={saving || undefined}
      aria-label={label}
      disabled={saving || disabled}
      onClick={onToggle}
      className={`flex min-h-[44px] items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
        disabled && !saving
          ? 'disabled:cursor-not-allowed disabled:opacity-60'
          : 'disabled:cursor-progress'
      }`}
    >
      {saving && <Spinner className="h-4 w-4 text-slate-300" />}
      <span
        aria-hidden
        className={`relative h-7 w-12 rounded-full transition-colors duration-200 ${
          checked ? 'bg-indigo-500' : 'bg-white/15'
        }`}
      >
        <span
          className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform duration-200 motion-reduce:transition-none ${
            checked ? 'translate-x-5' : ''
          }`}
        />
      </span>
    </button>
  )
}
