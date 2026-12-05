import type { ReactNode } from 'react'
import { ROLE_LABEL } from '../api/kitchen/labels'
import {
  isShiftOverdue,
  openShiftOf,
  pendingRequestCount,
  posRows,
  unreadCount,
} from '../api/billing/selectors'
import { Icon, type IconName } from '../components/billing/Icon'
import { formatShiftOpened } from '../components/billing/format'
import { formatTime } from '../components/kitchen/format'
import { KitchenLink as Link } from '../components/kitchen/KitchenLink'
import { CASHIER_PREVIEWS } from '../components/kitchen/notifyPreviews'
import { NotifyModeMenu } from '../components/kitchen/NotifyModeMenu'
import { useCashierData } from '../hooks/billing/cashierDataContext'
import { leaveCashier as signOut } from '../hooks/billing/useCashierAuth'
import { useNow } from '../hooks/kitchen/useNow'
import { cashierPaths, type CashierRoute } from '../routes/cashierRouter'
import { StaffWorkspace } from './StaffWorkspace'
import './KitchenLayout.css'

interface NavItem {
  to: string
  label: string
  icon: IconName
  routes: CashierRoute['name'][]
  group?: string
  count?: 'requests' | 'unread' | 'deposits'
}

const NAV: NavItem[] = [
  {
    to: cashierPaths.pos,
    group: 'Vận hành',
    label: 'Quầy thu ngân',
    icon: 'drawer',
    routes: ['pos', 'bill', 'payment', 'receipt'],
  },
  {
    to: cashierPaths.transactions,
    label: 'Giao dịch',
    icon: 'list',
    routes: ['transactions', 'transaction'],
  },
  {
    to: cashierPaths.deposits,
    label: 'Cọc chờ thu',
    icon: 'cash',
    routes: ['deposits', 'deposit-receipt'],
    count: 'deposits',
  },
  {
    to: cashierPaths.requests,
    label: 'Yêu cầu',
    icon: 'clipboard',
    routes: ['requests'],
    count: 'requests',
  },
  { to: cashierPaths.shift, label: 'Ca làm', icon: 'clock', routes: ['shift'] },
  {
    to: `${cashierPaths.notifications}?view=unread`,
    group: 'Tài khoản',
    label: 'Thông báo',
    icon: 'bell',
    routes: ['notifications'],
    count: 'unread',
  },
  {
    to: cashierPaths.profile,
    label: 'Cá nhân',
    icon: 'user',
    routes: ['profile'],
  },
]

function FeedbackSlot() {
  const { feedback, dismissFeedback } = useCashierData()
  return (
    <div className="k-feedback" role="status" aria-live="polite">
      {feedback && (
        <span key={feedback.id} className={`k-feedback-msg k-feedback-msg--${feedback.tone}`}>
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
  route: CashierRoute
  title: string
  /** Pages that manage their own scroll areas (counter, transaction list). */
  fill?: boolean
  children: ReactNode
}

export function CashierLayout({ route, title, fill, children }: Props) {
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
  } = useCashierData()
  const now = useNow()
  const unread = data ? unreadCount(data, user.id) : 0
  const requests = data ? pendingRequestCount(data) : 0
  const deposits = data ? data.pendingDeposits.length : 0
  const shift = data ? openShiftOf(data, user.id) : undefined
  const overdue = data && shift ? isShiftOverdue(data, shift, new Date(now)) : false
  const due = data ? posRows(data, now).filter((r) => r.status === 'PAYMENT_REQUESTED').length : 0

  const routeKey =
    'id' in route
      ? `${route.name}:${route.id}`
      : 'billId' in route
        ? `${route.name}:${route.billId}`
        : route.name
  let body: ReactNode = children
  if (!data && loadError) {
    body = (
      <div className="k-state" role="alert">
        <Icon name="offline" size={22} />
        <p className="k-state-title">Không tải được dữ liệu thu ngân</p>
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
        Đang tải dữ liệu thu ngân…
      </div>
    )
  }

  return (
    <StaffWorkspace
      className="kds k-app c-app"
      mainClassName="k-main"
      contentClassName={fill && data ? 'k-content k-content--fill' : 'k-content'}
      mainId="cashier-main"
      routeKey={routeKey}
      title={title}
      headingInContent={route.name === 'profile'}
      workspace="Không gian thu ngân"
      role={ROLE_LABEL[user.role]}
      name={user.name}
      restaurant={data?.config.restaurantName}
      home={cashierPaths.pos}
      profile={cashierPaths.profile}
      signOut={signOut}
      notifications={{ to: `${cashierPaths.notifications}?view=unread`, unread }}
      nav={NAV.map((item) => ({
        ...item,
        current: item.routes.includes(route.name),
        count: item.count ? { unread, requests, deposits }[item.count] : 0,
      }))}
      accountLinks={[{ to: cashierPaths.shift, label: 'Ca thu ngân', icon: 'clock' }]}
      status={
        <>
          {data && (
            <div className="k-hcounts c-hstatus">
              {shift ? (
                <Link
                  to={cashierPaths.shift}
                  className={`c-shift-chip ${overdue ? 'c-shift-chip--overdue' : 'c-shift-chip--open'}`}
                  title={overdue ? 'Ca đã quá giờ, cần đối soát và đóng ca' : 'Ca thu ngân đang mở'}
                >
                  {overdue
                    ? `Ca mở từ ${formatShiftOpened(shift.openedAt)} · quá giờ`
                    : `Ca mở từ ${formatTime(shift.openedAt)}`}
                </Link>
              ) : (
                <Link to={cashierPaths.shift} className="c-shift-chip c-shift-chip--closed">
                  Chưa mở ca
                </Link>
              )}
              <span className="k-hcount c-hcount--due">
                <b>{due}</b> bàn chờ thanh toán
              </span>
            </div>
          )}
          <FeedbackSlot />
        </>
      }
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
          <NotifyModeMenu
            notifyMode={notifyMode}
            setNotifyMode={setNotifyMode}
            notifyVolume={notifyVolume}
            setNotifyVolume={setNotifyVolume}
            previewSound={previewSound}
            previews={CASHIER_PREVIEWS}
          />
        </>
      }
    >
      {body}
    </StaffWorkspace>
  )
}
