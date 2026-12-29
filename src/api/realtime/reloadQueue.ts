/**
 * Runs one load at a time. A request made during a load runs once more afterwards, because the
 * running load may have read the data before the change that caused the request.
 * `load` must handle its own errors.
 */
export function reloadQueue(load: () => Promise<void>) {
  let running: Promise<void> | null = null
  let again = false
  const run = async () => {
    do {
      again = false
      await load()
    } while (again)
  }
  const request = (): Promise<void> => {
    if (running) {
      again = true
      return running
    }
    running = run().finally(() => {
      running = null
    })
    return running
  }
  return {
    request,
    isRunning: () => running !== null,
    /** Resolves when the running load, if any, has finished. */
    settled: () => running ?? Promise.resolve(),
  }
}

export type ReloadQueue = ReturnType<typeof reloadQueue>
