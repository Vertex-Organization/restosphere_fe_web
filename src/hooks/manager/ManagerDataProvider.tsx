import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { managerService } from '../../api/manager/service'
import { updateManagerProfile } from '../../api/manager/auth'
import type { ManagerCommand, ManagerData } from '../../api/manager/types'
import { reloadQueue } from '../../api/realtime/reloadQueue'
import { useLiveReload } from '../realtime/useLiveReload'

interface Store {
  data: ManagerData | null
  error: string
  busy: boolean
  notice: string
  refresh: () => Promise<void>
  execute: (command: ManagerCommand) => Promise<string | undefined>
  dismiss: () => void
}
const Context = createContext<Store | null>(null)
export function ManagerDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ManagerData | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (data?.me) updateManagerProfile(data.me)
  }, [data])
  const [queue] = useState(() =>
    reloadQueue(() =>
      managerService.load().then(
        (next) => {
          setData(next)
          setError('')
        },
        (e: unknown) => {
          setError(e instanceof Error ? e.message : 'Không tải được dữ liệu.')
        },
      ),
    ),
  )
  const refresh = queue.request
  useLiveReload('manager', queue, { pauseWhenHidden: true })
  const execute = async (command: ManagerCommand) => {
    if (!data) throw new Error('Dữ liệu chưa sẵn sàng.')
    setBusy(true)
    let savedId: string | undefined
    try {
      if (command.type === 'menu.save' || command.type === 'menu.delete') {
        const { id, item } = await managerService.mutateMenu(command)
        // Apply the acknowledged mutation after any older refresh. A new refresh can fail
        // independently without asking the manager to retry a write that already succeeded.
        await queue.settled()
        setData((current) => {
          if (!current) return current
          const exists = current.menu.some((entry) => entry.id === id)
          if (!item) return { ...current, menu: current.menu.filter((entry) => entry.id !== id) }
          const menu = exists
            ? current.menu.map((entry) => (entry.id === id ? item : entry))
            : [...current.menu, item]
          return { ...current, menu }
        })
        void refresh()
        savedId = command.type === 'menu.save' ? id : undefined
      } else {
        setData(await managerService.execute(command))
      }
      setError('')
      setNotice('Đã lưu thay đổi.')
      return savedId
    } catch (e) {
      await refresh()
      throw e
    } finally {
      setBusy(false)
    }
  }
  return (
    <Context.Provider
      value={{ data, error, busy, notice, refresh, execute, dismiss: () => setNotice('') }}
    >
      {children}
    </Context.Provider>
  )
}
// Shared hook and provider intentionally share their small module, matching this workspace's provider pattern.
// eslint-disable-next-line react-refresh/only-export-components
export function useManagerData() {
  const value = useContext(Context)
  if (!value) throw new Error('Missing ManagerDataProvider')
  return value
}
