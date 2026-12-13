const KEY = 'restosphere.bookingDraft'
/** A draft is kept for one day after the guest last touched it. */
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000

export interface BookingDraft {
  date: string
  time: string
  guests: number
  areaId: string
  name: string
  phone: string
  email: string
  note: string
  cart: Record<string, number>
  acceptedPolicy: boolean
  /** The booking this draft already created whose deposit has not been paid yet. */
  pending?: { code: string; phone: string }
  savedAt: number
}

export type DraftInput = Omit<BookingDraft, 'savedAt'>

const isText = (value: unknown): value is string => typeof value === 'string'

function isCart(value: unknown): value is Record<string, number> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((n) => typeof n === 'number' && n > 0)
  )
}

function parse(raw: string | null): BookingDraft | null {
  if (!raw) return null
  try {
    const d = JSON.parse(raw) as Partial<BookingDraft>
    const fieldsOk =
      [d.date, d.time, d.areaId, d.name, d.phone, d.email, d.note].every(isText) &&
      typeof d.guests === 'number' &&
      typeof d.savedAt === 'number' &&
      typeof d.acceptedPolicy === 'boolean' &&
      isCart(d.cart)
    const pendingOk =
      d.pending === undefined || (isText(d.pending?.code) && isText(d.pending?.phone))
    return fieldsOk && pendingOk ? (d as BookingDraft) : null
  } catch {
    return null
  }
}

/** True when the draft holds anything the guest typed or picked. */
export function hasContent(draft: DraftInput) {
  return (
    !!draft.pending ||
    Object.keys(draft.cart).length > 0 ||
    [draft.name, draft.phone, draft.email, draft.note].some((v) => v.trim() !== '')
  )
}

/** Saves the form as the guest fills it; an empty form leaves no draft behind. */
export function saveDraft(draft: DraftInput, now = Date.now()) {
  try {
    if (hasContent(draft)) localStorage.setItem(KEY, JSON.stringify({ ...draft, savedAt: now }))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage may be blocked or full; the form still works, it just is not restored later.
  }
}

/** The saved draft, or null when there is none, it is broken, or it is older than a day. */
export function loadDraft(now = Date.now()): BookingDraft | null {
  try {
    const draft = parse(localStorage.getItem(KEY))
    if (draft && now - draft.savedAt < DRAFT_TTL_MS) return draft
    localStorage.removeItem(KEY)
  } catch {
    // Storage blocked: nothing to restore.
  }
  return null
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear when storage is blocked.
  }
}

/** When the saved draft stops being kept, so the page can tell the guest. */
export const draftExpiresAt = (draft: BookingDraft) => draft.savedAt + DRAFT_TTL_MS
