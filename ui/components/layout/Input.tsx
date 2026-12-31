import { ReactNode, useCallback, useId } from 'react'
import { InputVariant, InputSize } from '@/lib/layout/variants'
import Tooltip from './Tooltip'
import form from './Form.module.css'

export interface InputProps {
  id?: string
  type?: string
  value?: string | number | undefined
  onChange?: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void
  placeholder?: string
  label?: string
  className?: string
  disabled?: boolean
  maxLength?: number
  /** @deprecated Every field looks the same now. */
  variant?: InputVariant
  /** @deprecated Every field looks the same now. */
  size?: InputSize
  error?: string
  icon?: ReactNode
  extra?: ReactNode
  tooltip?: string
  onBlur?: () => void
  onFocus?: () => void
  rows?: number
  maxWidth?: string
  min?: Date | string | number
  max?: Date | string | number
  formatNumbers?: boolean
  wrapperClassName?: string
  /** When true, renders only the input element without wrapper - for alignment with sibling elements */
  bare?: boolean
}

export default function Input({
  id,
  type = 'text',
  value,
  onChange,
  placeholder,
  label,
  className = '',
  disabled = false,
  maxLength,
  error,
  icon,
  extra,
  tooltip,
  onBlur,
  onFocus,
  rows,
  maxWidth = 'max-w-full',
  min,
  max,
  formatNumbers = true,
  wrapperClassName = '',
  bare = false,
}: InputProps) {
  const isTextarea = type === 'textarea'
  const isDate = type === 'date'
  const shouldFormatNumbers = formatNumbers && !isTextarea && !isDate

  const ownId = useId()
  const inputId = id ?? ownId
  const errorId = `${inputId}-error`

  const formatInputWithCommas = useCallback((value: string) => {
    if (!value) return ''
    const numericValue = value.replace(/,/g, '')

    if (numericValue.endsWith('.')) {
      const integerPart = numericValue.slice(0, -1)
      const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return `${formattedInteger}.`
    }

    const parts = numericValue.split('.')
    const integerPart = parts[0]
    const decimalPart = parts[1] || ''

    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

    return decimalPart ? `${formattedInteger}.${decimalPart}` : formattedInteger
  }, [])

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!onChange) return

      if (shouldFormatNumbers) {
        const input = e.target as HTMLInputElement
        const cursorPosition = input.selectionStart || 0
        const originalValue = input.value
        let inputValue = originalValue

        inputValue = inputValue.replace(/[^0-9.,]/g, '')

        const numericValue = inputValue.replace(/,/g, '')

        const decimalParts = numericValue.split('.')
        if (decimalParts.length > 2) {
          inputValue = decimalParts[0] + '.' + decimalParts.slice(1).join('')
        }

        // Enforce max value if provided
        if (max !== undefined && typeof max === 'number') {
          const numValue = parseFloat(numericValue)
          if (!isNaN(numValue) && numValue > max) {
            inputValue = max.toString()
          }
        }

        const formattedValue = formatInputWithCommas(inputValue)

        const syntheticEvent = {
          ...e,
          target: {
            ...e.target,
            value: formattedValue,
          },
        } as React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>

        onChange(syntheticEvent)

        requestAnimationFrame(() => {
          const oldValueBeforeCursor = originalValue.substring(0, cursorPosition)
          const oldNumericBeforeCursor = oldValueBeforeCursor.replace(/,/g, '')
          const newNumericBeforeCursor = formatInputWithCommas(oldNumericBeforeCursor)
          const newCursorPosition = newNumericBeforeCursor.length
          input.setSelectionRange(newCursorPosition, newCursorPosition)
        })
      } else {
        onChange(e)
      }
    },
    [onChange, shouldFormatNumbers, formatInputWithCommas, max]
  )

  const getDisplayValue = () => {
    if (shouldFormatNumbers && value !== undefined && value !== null && value !== '') {
      const stringValue = String(value)
      if (stringValue.match(/^[0-9.,]+$/)) {
        return formatInputWithCommas(stringValue)
      }
    }
    return value
  }

  const getMinMaxProps = () => {
    const props: { min?: string | number; max?: string | number } = {}
    if (isDate) {
      props.min = min instanceof Date ? min.toISOString().split('T')[0] : (min as string)
      props.max = max instanceof Date ? max.toISOString().split('T')[0] : (max as string)
    } else if (type === 'number' && !shouldFormatNumbers) {
      if (min !== undefined) props.min = min as number
      if (max !== undefined) props.max = max as number
    }
    return props
  }

  const shared = {
    id: inputId,
    placeholder,
    className: `${form.field} ${className}`,
    onChange: handleChange,
    disabled,
    maxLength,
    onBlur,
    onFocus,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
  }
  const inputElement = isTextarea ? (
    <textarea {...shared} value={value} rows={rows || 4} />
  ) : (
    <input
      {...shared}
      type={shouldFormatNumbers && type === 'number' ? 'text' : type}
      inputMode={shouldFormatNumbers && type === 'number' ? 'decimal' : undefined}
      value={getDisplayValue()}
      {...getMinMaxProps()}
    />
  )
  const errorElement = error && (
    <p id={errorId} role="alert" className={form.error}>
      {error}
    </p>
  )

  if (bare) {
    return (
      <>
        {inputElement}
        {errorElement}
      </>
    )
  }

  return (
    <div data-cy="input-wrapper" className={`w-full ${maxWidth} ${wrapperClassName}`}>
      {(label || tooltip) && (
        <div className="flex items-center gap-2">
          {label && (
            <label htmlFor={inputId} className={form.label}>
              {label}
            </label>
          )}
          {tooltip && (
            <Tooltip text={tooltip} disabled={disabled}>
              ?
            </Tooltip>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        {icon && <div className="flex-shrink-0">{icon}</div>}
        {inputElement}
        {extra && <div className="flex-shrink-0">{extra}</div>}
      </div>
      {errorElement}
    </div>
  )
}
