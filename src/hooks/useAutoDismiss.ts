import { useEffect, useRef, useState } from 'react'
import { remainingAfterPause } from './toastTiming'

type ToastKey = string | number | null | undefined

/**
 * Hides a toast after `ms`. The countdown pauses while the pointer is over it or
 * focus is inside it (keyboard users reaching the close button), and restarts for
 * each new `key`. Spread the returned handlers on the toast element.
 */
export function useAutoDismiss(key: ToastKey, ms: number, onDismiss: () => void) {
  const dismiss = useRef(onDismiss)
  const remaining = useRef(ms)
  // Pause state is tied to the key, so a toast closed while hovered cannot keep
  // the next one paused (its mouseleave never fires).
  const [hoveredKey, setHoveredKey] = useState<ToastKey>(null)
  const [focusedKey, setFocusedKey] = useState<ToastKey>(null)
  const active = key !== null && key !== undefined && key !== ''
  const paused = active && (hoveredKey === key || focusedKey === key)

  useEffect(() => {
    dismiss.current = onDismiss
  })

  useEffect(() => {
    remaining.current = ms
  }, [key, ms])

  useEffect(() => {
    if (!active || paused) return
    const started = Date.now()
    const timer = window.setTimeout(() => dismiss.current(), remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current = remainingAfterPause(remaining.current, Date.now() - started)
    }
  }, [key, active, paused])

  return {
    onMouseEnter: () => setHoveredKey(key),
    onMouseLeave: () => setHoveredKey(null),
    onFocus: () => setFocusedKey(key),
    onBlur: (event: { currentTarget: Element; relatedTarget: EventTarget | null }) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusedKey(null)
    },
  }
}
