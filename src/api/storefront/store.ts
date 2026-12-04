import { useSyncExternalStore } from 'react'

/**
 * Browser-local stand-in for storefront data that has no backend contract yet
 * (featured flag, draft state, banners, content pages, announcement bar).
 * Replace `createLocalStore` call sites with API services once the endpoints exist.
 */
export function createLocalStore<T>(key: string, seed: T, isValid: (value: unknown) => boolean) {
  const listeners = new Set<() => void>()
  let cache: T | undefined
  const get = (): T => {
    if (cache !== undefined) return cache
    cache = seed
    try {
      const raw = localStorage.getItem(key)
      const parsed: unknown = raw ? JSON.parse(raw) : undefined
      if (parsed !== undefined && isValid(parsed)) cache = parsed as T
    } catch {
      // Unreadable storage falls back to the seed.
    }
    return cache
  }
  const emit = () => listeners.forEach((listener) => listener())
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }
  if (typeof window !== 'undefined')
    window.addEventListener('storage', (event) => {
      if (event.key !== key) return
      cache = undefined
      emit()
    })
  return {
    get,
    use: () => useSyncExternalStore(subscribe, get),
    set(next: T) {
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        throw new Error(
          'Không lưu được dữ liệu trên trình duyệt. Hãy giải phóng dung lượng rồi thử lại.',
        )
      }
      cache = next
      emit()
    },
  }
}

export const isArray = (value: unknown) => Array.isArray(value)
export const isRecord = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
