import type { ChangeGrant } from '../../../../api/reservations/types'

/**
 * Hands a verified booking from the search page to the booking form, and a search from the
 * duplicate notice to the search page. Both stay in this tab only, so the phone and the change
 * token never appear in an address that could be shared or logged. Pages read them while rendering
 * (React may do that twice) and drop them afterwards with the `forget` functions.
 */
const GRANT_KEY = 'restosphere.changeGrant'
const SEARCH_KEY = 'restosphere.lookupQuery'
/** The server accepts a change token for 30 minutes. */
const GRANT_TTL_MS = 30 * 60 * 1000

function read(key: string) {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function forget(key: string) {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Nothing was stored.
  }
}

function put(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // Storage may be blocked; the guest then types the search again.
  }
}

export function handOverGrant(grant: ChangeGrant, now = Date.now()) {
  put(GRANT_KEY, JSON.stringify({ grant, savedAt: now }))
}

export function readGrant(now = Date.now()): ChangeGrant | null {
  const raw = read(GRANT_KEY)
  if (!raw) return null
  try {
    const saved = JSON.parse(raw) as { grant?: ChangeGrant; savedAt?: number }
    if (!saved.grant?.token || !saved.grant.reservation) return null
    if (typeof saved.savedAt !== 'number' || now - saved.savedAt > GRANT_TTL_MS) return null
    return saved.grant
  } catch {
    return null
  }
}

export const forgetGrant = () => forget(GRANT_KEY)

export function handOverSearch(query: string) {
  put(SEARCH_KEY, query)
}

export const readSearch = () => read(SEARCH_KEY)?.trim() ?? ''

export const forgetSearch = () => forget(SEARCH_KEY)
