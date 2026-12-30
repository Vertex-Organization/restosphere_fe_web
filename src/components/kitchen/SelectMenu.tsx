import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { menuPlacement, revealOption, type MenuPlacement } from '../shared/menuPlacement'
import { formatCount } from './format'

export interface SelectOption<T extends string> {
  value: T
  label: string
  count?: number
}

interface Props<T extends string> {
  value: T
  options: readonly SelectOption<T>[]
  onChange: (value: T) => void
  buttonLabel: string
  listLabel: string
  disabled?: boolean
  block?: boolean
}

export function SelectMenu<T extends string>({
  value,
  options,
  onChange,
  buttonLabel,
  listLabel,
  disabled = false,
  block = false,
}: Props<T>) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState<MenuPlacement>()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const prefix = useId()
  const optionId = (index: number) => `${prefix}-option-${index}`
  const current = options.find((option) => option.value === value) ?? options[0]

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }

  const openMenu = () => {
    const rect = button.current?.getBoundingClientRect()
    if (rect) {
      const view = { width: window.innerWidth, height: window.innerHeight }
      setPlace(menuPlacement(rect, options.length, view))
    }
    setActive(
      Math.max(
        0,
        options.findIndex((option) => option.value === value),
      ),
    )
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    list.current?.focus({ preventScroll: true })
    const selected = list.current?.querySelector('[aria-selected="true"]')
    if (selected) revealOption(list.current, [...list.current!.children].indexOf(selected))
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const dismiss = () => setOpen(false)
    const onScroll = (event: Event) => {
      if (event.target !== list.current) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    window.addEventListener('resize', dismiss)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  const choose = (next: T) => {
    onChange(next)
    close(true)
  }

  const moveTo = (index: number) => {
    setActive(index)
    revealOption(list.current, index)
  }

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = options.length - 1
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        moveTo(Math.min(last, active + 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        moveTo(Math.max(0, active - 1))
        break
      case 'Home':
        event.preventDefault()
        moveTo(0)
        break
      case 'End':
        event.preventDefault()
        moveTo(last)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        choose(options[active].value)
        break
      case 'Escape':
        event.preventDefault()
        close(true)
        break
      case 'Tab':
        setOpen(false)
        break
    }
  }

  const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openMenu()
    }
  }

  return (
    <div className={block ? 'k-choice k-choice--block' : 'k-choice'} ref={root}>
      <button
        ref={button}
        type="button"
        className="k-chip k-choice-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        aria-label={`${buttonLabel}: ${current.label}`}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={onButtonKeyDown}
      >
        {current.label}
        <span className="k-choice-caret" aria-hidden="true" />
      </button>
      {open && (
        <ul
          ref={list}
          className="k-choice-menu"
          role="listbox"
          tabIndex={-1}
          aria-label={listLabel}
          aria-activedescendant={optionId(active)}
          style={{ ...place, boxSizing: 'border-box', overflowY: 'auto' }}
          onKeyDown={onListKeyDown}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={optionId(index)}
              role="option"
              aria-selected={option.value === value}
              className={`k-choice-option${index === active ? ' k-choice-option--active' : ''}`}
              onPointerEnter={() => setActive(index)}
              onClick={() => choose(option.value)}
            >
              <span>{option.label}</span>
              {option.count !== undefined && (
                <small className="k-count">{formatCount(option.count)}</small>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
