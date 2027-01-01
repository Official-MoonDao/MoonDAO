import Segmented from '../directory/Segmented'
import form from '../layout/Form.module.css'

type FormYesNoProps = {
  id?: string
  value: boolean | undefined
  onChange: (value: boolean) => void
  label: string
  hint?: string
}

export default function FormYesNo({ id, value, onChange, label, hint }: FormYesNoProps) {
  return (
    <div id={id}>
      <p className={form.label} aria-hidden>
        {label}
      </p>
      <Segmented
        label={label}
        options={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ]}
        value={value === undefined ? null : value ? 'yes' : 'no'}
        onChange={(answer) => onChange(answer === 'yes')}
        className="max-w-[14rem]"
      />
      {hint && <p className={form.hint}>{hint}</p>}
    </div>
  )
}
