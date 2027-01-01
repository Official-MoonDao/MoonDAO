import Input from '../layout/Input'
import form from '../layout/Form.module.css'

type FormDateProps = {
  id?: string
  value: string | undefined
  onChange: (value: string) => void
  label?: string
  hint?: string
  error?: string
  disabled?: boolean
  min?: Date
  max?: Date
}

/** The day where the reader is, which is what the picker shows. */
function localDay(date?: Date) {
  if (!date) return undefined
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

export default function FormDate({
  id,
  value,
  onChange,
  label,
  hint,
  error,
  disabled,
  min,
  max,
}: FormDateProps) {
  return (
    <div>
      <Input
        id={id}
        type="date"
        label={label}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        error={error}
        disabled={disabled}
        min={localDay(min)}
        max={localDay(max)}
      />
      {hint && <p className={form.hint}>{hint}</p>}
    </div>
  )
}
