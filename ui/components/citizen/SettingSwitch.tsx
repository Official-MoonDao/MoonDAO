import Spinner from '@/components/onboarding/flow/Spinner'
import styles from './Settings.module.css'

type SettingSwitchProps = {
  id?: string
  label: string
  checked: boolean
  saving?: boolean
  disabled?: boolean
  onToggle: () => void
}

/** The drawing alone, for a switch that has its words inside the button. */
export function SwitchTrack({ on }: { on: boolean }) {
  return <span aria-hidden className={styles.track} data-on={on} />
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
      className={styles.switch}
    >
      {saving && <Spinner />}
      <SwitchTrack on={checked} />
    </button>
  )
}
