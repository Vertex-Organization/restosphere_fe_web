import { useRef, useState, type InputHTMLAttributes } from 'react'
import { dayMonthYear } from './dates'
import './DateInput.css'

type DateInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> & {
  /** yyyy-mm-dd, like a native date input. */
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
}

/**
 * A date field that always reads dd/mm/yyyy. A native date input shows the browser's own format
 * (often mm/dd/yyyy), so it stays hidden underneath and only opens its calendar; it still carries
 * `name`, so forms read the value as yyyy-mm-dd.
 */
export function DateInput({
  value,
  defaultValue = '',
  onChange,
  name,
  min,
  max,
  className,
  placeholder = 'dd/mm/yyyy',
  ...rest
}: DateInputProps) {
  const picker = useRef<HTMLInputElement>(null)
  const [own, setOwn] = useState(defaultValue)
  const current = value ?? own
  const open = () => {
    const input = picker.current
    if (!input) return
    try {
      input.showPicker()
    } catch {
      input.focus()
    }
  }
  return (
    <span className="sc-date-input">
      <input
        {...rest}
        type="text"
        readOnly
        inputMode="none"
        className={className}
        value={current ? dayMonthYear(current) : ''}
        placeholder={placeholder}
        onClick={open}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
            event.preventDefault()
            open()
          }
        }}
      />
      <svg
        className="sc-date-icon"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
      <input
        ref={picker}
        className="sc-date-native"
        type="date"
        name={name}
        min={min}
        max={max}
        value={current}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          setOwn(event.target.value)
          onChange?.(event.target.value)
        }}
      />
    </span>
  )
}
