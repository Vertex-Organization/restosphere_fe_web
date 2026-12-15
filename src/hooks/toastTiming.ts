/** How long a toast stays before it hides by itself. Errors stay a little longer to be read. */
export const TOAST_SUCCESS_MS = 5000
export const TOAST_ERROR_MS = 8000
/** After the pointer leaves, a toast stays at least this long so it does not vanish under the eye. */
export const TOAST_RESUME_MIN_MS = 2000

export function toastDuration(tone: 'success' | 'error'): number {
  return tone === 'error' ? TOAST_ERROR_MS : TOAST_SUCCESS_MS
}

/** Time left once a running countdown is paused after `elapsed` ms. */
export function remainingAfterPause(remaining: number, elapsed: number): number {
  return Math.max(TOAST_RESUME_MIN_MS, remaining - Math.max(0, elapsed))
}
