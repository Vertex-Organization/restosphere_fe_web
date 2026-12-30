export const POLL_VISIBLE_MS = 5000
export const POLL_HIDDEN_MS = 15000
/** Safety net while the push channel works, in case one message was lost. */
export const POLL_CONNECTED_MS = 30000
const TICK_SLACK_MS = 500

/** Without the push channel the screen polls; a hidden tab polls less often. */
export function pollInterval(hidden: boolean, connected: boolean) {
  if (connected) return POLL_CONNECTED_MS
  return hidden ? POLL_HIDDEN_MS : POLL_VISIBLE_MS
}

/** True when enough time passed since the last load; the slack absorbs timer jitter. */
export function isPollDue(hidden: boolean, connected: boolean, elapsedMs: number) {
  return elapsedMs >= pollInterval(hidden, connected) - TICK_SLACK_MS
}
