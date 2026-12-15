import { useEffect, useRef, useState } from 'react'
import { submittedDishIds } from '../../api/kitchen/alerts'
import {
  collectNewDishPopups,
  NEW_DISH_POPUP_MS,
  type NewDishPopup,
} from '../../api/kitchen/newDishPopups'
import type { StationId } from '../../api/kitchen/stations'
import type { KitchenData } from '../../api/kitchen/types'

/** Popups for dishes that arrive while the board is open. Each one leaves on its
 * own after NEW_DISH_POPUP_MS; dishes already waiting when the board opens get none. */
export function useNewDishPopups(data: KitchenData, station: StationId) {
  const [popups, setPopups] = useState<NewDishPopup[]>([])
  const seenIds = useRef<ReadonlySet<string> | null>(null)
  const timers = useRef(new Set<number>())

  useEffect(() => {
    const arrived = collectNewDishPopups(seenIds.current, data, station)
    seenIds.current = submittedDishIds(data)
    if (!arrived.length) return
    const keys = new Set(arrived.map((popup) => popup.key))
    setPopups((current) => [...current.filter((popup) => !keys.has(popup.key)), ...arrived])
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      setPopups((current) => current.filter((popup) => !keys.has(popup.key)))
    }, NEW_DISH_POPUP_MS)
    timers.current.add(timer)
  }, [data, station])

  useEffect(() => {
    const active = timers.current
    return () => active.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const dismiss = (key: string) =>
    setPopups((current) => current.filter((popup) => popup.key !== key))

  return { popups, dismiss }
}
