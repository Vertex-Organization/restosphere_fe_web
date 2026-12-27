import type { ReactNode } from 'react'
import { ROLE_LABEL } from '../api/kitchen/labels'
import { unreadCount } from '../api/kitchen/selectors'
import { Icon, type IconName } from '../components/kitchen/Icon'
import { KITCHEN_PREVIEWS } from '../components/kitchen/notifyPreviews'
import { NotifyModeMenu } from '../components/kitchen/NotifyModeMenu'
import { useKitchenData } from '../hooks/kitchen/kitchenDataContext'
import { leaveKitchen as signOut } from '../hooks/kitchen/leaveKitchen'
import { useNow } from '../hooks/kitchen/useNow'
import { kitchenPaths, type KitchenRoute } from '../routes/kitchenRouter'
import { StaffWorkspace } from './StaffWorkspace'
import { useAutoDismiss } from '../hooks/useAutoDismiss'
import { toastDuration } from '../hooks/toastTiming'
import './KitchenLayout.css'

interface NavItem {
  to: string
  label: string
  icon: IconName
  routes: KitchenRoute['name'][]
  group?: string
}

const NAV: NavItem[] = [
  {
    to: kitchenPaths.board,
    group: 'Vận hành',
    label: 'Bảng bếp',
    icon: 'board',
    routes: ['board', 'ticket'],
  },
  {
    to: kitchenPaths.history,
    label: 'Lịch sử chế biến',
    icon: 'history',
    routes: ['history'],
  },
  {
    to: kitchenPaths.menuStatus,
    label: 'Tình trạng món',
    icon: 'utensils',
    routes: ['menu-status'],
  },
  {
    to: `${kitchenPaths.notifications}?view=unread`,
    group: 'Tài khoản',
    label: 'Thông báo',
    icon: 'bell',
    routes: ['notifications'],
  },
  {
    to: kitchenPaths.profile,
    label: 'Cá nhân',
    icon: 'user',
    routes: ['profile'],
  },
]

function FeedbackSlot() {
  const { feedback, dismissFeedback } = useKitchenData()
  const autoDismiss = useAutoDismiss(
    feedback?.id,
    toastDuration(feedback?.tone ?? 'success'),
    dismissFeedback,
  )
  return (
    <div className="k-feedback" role="status" aria-live="polite">
      {feedback && (
        <span
          key={feedback.id}
          className={`k-feedback-msg k-feedback-msg--${feedback.tone}`}
          {...autoDismiss}
        >
          <Icon name={feedback.tone === 'success' ? 'checkCircle' : 'alert'} size={15} />
          <span className="k-feedback-text" title={feedback.text}>
            {feedback.text}
          </span>
          <button
            type="button"
            className="k-feedback-close"
            onClick={dismissFeedback}
            aria-label="Đóng thông báo"
          >
            <Icon name="close" size={14} />
          </button>
        </span>
      )}
    </div>
  )
}

interface Props {
  route: KitchenRoute
  title: string
  /** Board-style pages manage their own scroll areas. */
  fill?: boolean
  children: ReactNode
}

export function KitchenLayout({ route, title, fill, children }: Props) {
  const {
    user,
    data,
    loadError,
    refresh,
    notifyMode,
    setNotifyMode,
    notifyVolume,
    setNotifyVolume,
    previewSound,
  } = useKitchenData()
  const now = useNow()
  const notify = { notifyMode, setNotifyMode, notifyVolume, setNotifyVolume, previewSound }
  const unread = data ? unreadCount(data, user.id, now) : 0

  const routeKey = route.name === 'ticket' ? `ticket:${route.id}` : route.name

  let body: ReactNode = children
  if (!data && loadError) {
    body = (
      <div className="k-state" role="alert">
        <Icon name="offline" size={22} />
        <p className="k-state-title">Không tải được dữ liệu bếp</p>
        <p>{loadError}</p>
        <button
          type="button"
          className="k-btn k-btn--primary"
          onClick={() => {
            void refresh()
          }}
        >
          <Icon name="refresh" />
          Thử lại
        </button>
      </div>
    )
  } else if (!data) {
    body = (
      <div className="k-state" aria-busy="true">
        <span className="k-spinner" aria-hidden="true" />
        Đang tải dữ liệu bếp…
      </div>
    )
  }

  return (
    <StaffWorkspace
      className="kds k-app"
      mainClassName="k-main"
      contentClassName={fill && data ? 'k-content k-content--fill' : 'k-content'}
      mainId="kitchen-main"
      routeKey={routeKey}
      title={title}
      headingInContent={route.name === 'profile'}
      workspace="Không gian bếp"
      role={ROLE_LABEL[user.role]}
      name={user.name}
      home={kitchenPaths.board}
      profile={kitchenPaths.profile}
      signOut={signOut}
      notifications={{ to: `${kitchenPaths.notifications}?view=unread`, unread }}
      nav={NAV.map((item) => ({
        ...item,
        current: item.routes.includes(route.name),
        count: item.icon === 'bell' ? unread : 0,
      }))}
      status={<FeedbackSlot />}
      tools={
        <>
          {loadError && data && (
            <button
              type="button"
              className="k-sync-warn"
              onClick={() => void refresh()}
              title={loadError}
              aria-label="Mất kết nối · Thử lại"
            >
              <Icon name="offline" size={14} />
              Mất kết nối · Thử lại
            </button>
          )}
          <NotifyModeMenu {...notify} previews={KITCHEN_PREVIEWS} />
        </>
      }
    >
      {body}
    </StaffWorkspace>
  )
}
