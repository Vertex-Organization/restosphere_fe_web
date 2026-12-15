import { formatVnd } from '../../../api/billing/money'
import {
  hasPermission,
  openableScheduledShifts,
  openShiftOf,
  shiftsEnabled,
  shiftSummary,
} from '../../../api/billing/selectors'
import type { CashierPermission } from '../../../api/billing/types'
import { ROLE_LABEL } from '../../../api/kitchen/labels'
import { minutesBetween } from '../../../api/kitchen/selectors'
import { shortDuration } from '../../../components/billing/format'
import { Icon, type IconName } from '../../../components/billing/Icon'
import { formatShiftRange, formatTime } from '../../../components/kitchen/format'
import { KitchenLink as Link } from '../../../components/kitchen/KitchenLink'
import { StaffProfile } from '../../../components/shared/StaffProfile'
import { useCashierSnapshot } from '../../../hooks/billing/cashierDataContext'
import { useNow } from '../../../hooks/kitchen/useNow'
import { cashierPaths } from '../../../routes/cashierRouter'

interface Capability {
  icon: IconName
  title: string
  detail: string
  needs: CashierPermission[]
}

// Permissions grouped into what the person can actually do at the counter.
const CAPABILITIES: Capability[] = [
  {
    icon: 'cash',
    title: 'Thu tiền',
    detail: 'Tiền mặt và payOS, chia nhiều phương thức',
    needs: ['payments.create'],
  },
  {
    icon: 'receipt',
    title: 'Hóa đơn',
    detail: 'Xem, in tạm tính và in hóa đơn',
    needs: ['bills.view', 'receipts.print'],
  },
  {
    icon: 'clock',
    title: 'Ca thu ngân',
    detail: 'Mở ca, đối soát két và đóng ca',
    needs: ['shifts.manage'],
  },
  {
    icon: 'list',
    title: 'Tra cứu giao dịch',
    detail: 'Lịch sử thanh toán',
    needs: ['transactions.view'],
  },
]

export default function CashierProfilePage() {
  const { data, user } = useCashierSnapshot()
  const now = useNow()
  // With shifts turned off on the server the profile shows nothing about them.
  const shiftsOn = shiftsEnabled(data)
  const shift = openShiftOf(data, user.id)
  const s = shift ? shiftSummary(data, shift) : null
  const scheduled = openableScheduledShifts(data, user.id, new Date(now))[0]
  const shiftText = scheduled
    ? `${scheduled.shift.name} · ${formatShiftRange(scheduled.start, scheduled.end)}`
    : 'Không có ca được xếp lúc này'

  return (
    <StaffProfile
      name={user.name}
      role={ROLE_LABEL[user.role]}
      facts={[
        ['Tài khoản đăng nhập', user.username],
        ['Ca làm', shiftText],
      ]}
      scope={CAPABILITIES.filter((c) => shiftsOn || !c.needs.includes('shifts.manage')).map(
        ({ icon, title, detail, needs }) => {
          const granted = needs.every((permission) => hasPermission(user, permission))
          return {
            icon,
            title,
            detail: granted ? detail : 'Chưa được cấp cho tài khoản này',
            granted,
          }
        },
      )}
    >
      {shiftsOn && (
        <div className="c-stats c-stats--3">
          {shift && s ? (
            <>
              <div className="c-stat c-stat--success">
                <span className="c-stat-label">
                  <Icon name="clock" size={14} />
                  Ca hiện tại
                </span>
                <b className="c-stat-value">Đang mở</b>
                <span className="c-stat-sub">
                  Từ {formatTime(shift.openedAt)} ·{' '}
                  {shortDuration(minutesBetween(shift.openedAt, now))}
                </span>
              </div>
              <div className="c-stat">
                <span className="c-stat-label">
                  <Icon name="list" size={14} />
                  Giao dịch trong ca
                </span>
                <b className="c-stat-value">{s.count}</b>
                <span className="c-stat-sub">
                  {s.cashCount} tiền mặt · {s.transferCount} chuyển khoản
                </span>
              </div>
              <div className="c-stat">
                <span className="c-stat-label">
                  <Icon name="receipt" size={14} />
                  Doanh thu ca
                </span>
                <b className="c-stat-value">{formatVnd(s.revenue)}</b>
                <span className="c-stat-sub">
                  <Link to={cashierPaths.shift} className="k-link">
                    Xem ca
                  </Link>
                </span>
              </div>
            </>
          ) : (
            <div className="c-stat c-stat--warning c-stat--wide">
              <span className="c-stat-label">
                <Icon name="clock" size={14} />
                Ca hiện tại
              </span>
              <b className="c-stat-value">Chưa mở ca</b>
              <span className="c-stat-sub">
                <Link to={cashierPaths.shift} className="k-link">
                  Mở ca để bắt đầu thu tiền
                </Link>
              </span>
            </div>
          )}
        </div>
      )}
    </StaffProfile>
  )
}
