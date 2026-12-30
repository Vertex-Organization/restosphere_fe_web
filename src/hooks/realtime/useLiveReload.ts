import { useEffect } from 'react'
import { openChannel, type RealtimeChannel } from '../../api/realtime/channel'
import { isPollDue } from '../../api/realtime/polling'
import type { ReloadQueue } from '../../api/realtime/reloadQueue'

/** One action often saves in several steps; wait briefly so they cause a single reload. */
const COALESCE_MS = 200
/** Checked often, so a poll is never late by most of an interval after an announced reload. */
const TICK_MS = 1000

/**
 * Keeps a staff screen current: reloads when the server announces a change, after reconnecting,
 * when the tab is shown again, and on a timer as a fallback.
 */
export function useLiveReload(
  channel: RealtimeChannel,
  queue: ReloadQueue,
  { pauseWhenHidden = false }: { pauseWhenHidden?: boolean } = {},
) {
  useEffect(() => {
    let connected = false
    let lastLoad = 0
    let coalesce: number | undefined
    const load = () => {
      lastLoad = Date.now()
      void queue.request()
    }
    const paused = () => pauseWhenHidden && document.hidden
    const onChange = () => {
      if (paused()) return
      coalesce ??= window.setTimeout(() => {
        coalesce = undefined
        load()
      }, COALESCE_MS)
    }
    const onVisible = () => {
      if (!document.hidden) load()
    }

    load()
    const timer = window.setInterval(() => {
      if (paused() || queue.isRunning()) return
      if (isPollDue(document.hidden, connected, Date.now() - lastLoad)) load()
    }, TICK_MS)
    const close = openChannel(channel, {
      onChange,
      onStatus: (next) => {
        connected = next
        // Changes made while disconnected were not announced to this screen.
        if (next) onChange()
      },
    })
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(coalesce)
      close()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [channel, queue, pauseWhenHidden])
}
