import { useSyncExternalStore } from 'react'

/**
 * A server-backed list kept in memory so screens re-render when it changes.
 * `load` fetches it once on first use; `refresh` re-fetches after every write, so every browser
 * shows what the server holds. Nothing is persisted in the browser.
 */
export function createRemoteStore<T>(seed: T, load: () => Promise<T>) {
  const listeners = new Set<() => void>()
  let cache = seed
  let started = false
  const emit = () => listeners.forEach((listener) => listener())
  const refresh = async () => {
    cache = await load()
    emit()
  }
  const start = () => {
    if (started) return
    started = true
    // A failed first load keeps the seed; the next write or reload fetches again.
    refresh().catch(() => {
      started = false
    })
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    start()
    return () => void listeners.delete(listener)
  }
  return {
    get: () => cache,
    use: () => useSyncExternalStore(subscribe, () => cache),
    refresh,
  }
}
