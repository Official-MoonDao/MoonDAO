import form from './Form.module.css'

type Option<T> = {
  label: string
  value: T
}

type SelectorProps<T> = {
  value: T
  onChange: (value: T) => void
  options: Option<T>[]
  /** What is being chosen, for screen readers. */
  label?: string
  placeholder?: string
}

/** A native select, so phones open their own picker. Its values can be anything, not only text. */
export default function Selector<T>({
  value,
  onChange,
  options,
  label = 'Choose an option',
  placeholder = 'Select option',
}: SelectorProps<T>) {
  const index = options.findIndex((option) => option.value === value)
  return (
    <select
      aria-label={label}
      className={form.field}
      value={index}
      onChange={(event) => onChange(options[Number(event.target.value)].value)}
    >
      {index < 0 && (
        <option value={-1} disabled>
          {placeholder}
        </option>
      )}
      {options.map((option, i) => (
        <option key={option.label} value={i}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
