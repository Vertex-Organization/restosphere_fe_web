import { useEffect, useRef, useState } from 'react'
import { submittedDishIds } from '../../api/kitchen/alerts'
import {
  collectNewDishPopups,
  mergeDishPopups,
  NEW_DISH_POPUP_MS,
  type NewDishPopup,
} from '../../api/kitchen/newDishPopups'
import type { StationId } from '../../api/kitchen/stations'
import type { KitchenData } from '../../api/kitchen/types'

interface Notice {
  /** Changes with every new batch so the notice replays its attention animation. */
  batch: number
  dishes: NewDishPopup[]
}

/** One notice for dishes that arrive while the board is open. A new batch joins the
 * notice and restarts its NEW_DISH_POPUP_MS timer; dishes already waiting get none. */
export function useNewDishPopups(data: KitchenData, station: StationId) {
  const [notice, setNotice] = useState<Notice | null>(null)
  const seenIds = useRef<ReadonlySet<string> | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    const arrived = collectNewDishPopups(seenIds.current, data, station)
    seenIds.current = submittedDishIds(data)
    if (!arrived.length) return
    setNotice((current) => ({
      batch: (current?.batch ?? 0) + 1,
      dishes: mergeDishPopups(current?.dishes ?? [], arrived),
    }))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNotice(null), NEW_DISH_POPUP_MS)
  }, [data, station])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const dismiss = () => {
    window.clearTimeout(timer.current)
    setNotice(null)
  }

  return { notice, dismiss }
}
