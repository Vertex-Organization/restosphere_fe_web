import { useState } from 'react'
import { NOTIFICATION_PAGE_SIZE, type NotifyRange } from '../../api/kitchen/dayGroups'
import { navigate, useKitchenUrl } from '../../routes/kitchenRouter'

export type NotifyFilter = 'all' | 'unread'

export function useNotificationView(basePath: string) {
  const { url, params } = useKitchenUrl()
  const fromLink = params.get('view') === 'unread'
  const [range, setRange] = useState<NotifyRange>(fromLink ? '3days' : 'today')
  const [filter, setFilter] = useState<NotifyFilter>(fromLink ? 'unread' : 'all')
  const [limit, setLimit] = useState(NOTIFICATION_PAGE_SIZE)
  const [seenUrl, setSeenUrl] = useState(url)

  if (seenUrl !== url) {
    setSeenUrl(url)
    if (fromLink) {
      setRange('3days')
      setFilter('unread')
      setLimit(NOTIFICATION_PAGE_SIZE)
    }
  }

  const settle = () => {
    setLimit(NOTIFICATION_PAGE_SIZE)
    if (fromLink) navigate(basePath, { replace: true })
  }

  return {
    range,
    filter,
    limit,
    setLimit,
    changeRange: (next: NotifyRange) => {
      setRange(next)
      settle()
    },
    changeFilter: (next: NotifyFilter) => {
      setFilter(next)
      settle()
    },
  }
}
