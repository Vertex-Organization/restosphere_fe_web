import { APPROVAL_TYPE_LABEL } from '../../api/manager/approvals'
import { businessDay, dateLabel, minutes, money, time } from '../../api/manager/dates'
import {
  dashboard,
  employeeName,
  reservationTables,
  tableForOrder,
} from '../../api/manager/selectors'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { useNow } from '../../hooks/kitchen/useNow'
import { managerPath } from '../../routes/managerRouter'
import { DataTable, Icon, Link, PageHeading, Panel, Status } from '../../components/manager/ui'
import { describeTableChange, TABLE_CHANGE_TYPE_LABEL } from '../../api/tableChanges'

type Attention = {
  id: string
  kind: string
  title: string
  detail: string
  path: string
  tone: 'danger' | 'warning' | 'info'
}

export default function ManagerDashboardPage() {
  const { data: d, refresh } = useManagerData()
  const now = useNow()
  if (!d) return null
  const s = dashboard(d, now)
  const isLate = (r: (typeof d.reservations)[number]) =>
    (r.status === 'CONFIRMED' || r.status === 'PENDING') && minutes(r.at, now) > 15
  const waiting = d.reservations
    .filter(
      (r) => ['CONFIRMED', 'PENDING'].includes(r.status) && businessDay(r.at) === businessDay(now),
    )
    .sort((a, b) => a.at.localeCompare(b.at))
  const upcoming = waiting.slice(0, 5)
  const guests = d.sessions.reduce((n, t) => n + t.guests, 0)
  const usage = d.tables.length ? Math.round((s.occupied / d.tables.length) * 100) : 0

  // Một danh sách duy nhất: mọi việc cần quản lý xử lý, việc gấp xếp trước.
  const attention: Attention[] = [
    ...d.approvals
      .filter((c) => c.status === 'PENDING')
      .map((c) => ({
        id: `approval-${c.id}`,
        kind: APPROVAL_TYPE_LABEL[c.type],
        title: c.targetLabel,
        detail: `${employeeName(d, c.requestedBy)} · ${time(c.requestedAt)}${c.reason ? ` · ${c.reason}` : ''}`,
        path: managerPath('approvals', c.id),
        tone: 'danger' as const,
      })),
    ...s.pending.map((a) => ({
      id: `change-${a.id}`,
      kind: TABLE_CHANGE_TYPE_LABEL[a.type],
      title: describeTableChange(a),
      detail: `${a.requestedBy.name} · ${time(a.requestedAt)}`,
      path: managerPath('approvals', a.id),
      tone: 'info' as const,
    })),
    ...s.lateOrders.map((o) => ({
      id: `order-${o.id}`,
      kind: 'Món chờ lâu',
      title: `Bàn ${tableForOrder(d, o)} chờ món ${minutes(o.at, now)} phút`,
      detail: `Lượt ${o.round} · kiểm tra với bếp`,
      path: managerPath('orders', o.id),
      tone: 'danger' as const,
    })),
    ...d.reservations.filter(isLate).map((r) => ({
      id: `res-${r.id}`,
      kind: 'Khách trễ hẹn',
      title: `${r.customer} · bàn ${reservationTables(d, r)}`,
      detail: `Hẹn ${time(r.at)}${r.code ? ` · ${r.code}` : ''}`,
      path: managerPath('reservations', r.id),
      tone: 'warning' as const,
    })),
  ]

  const stats = [
    {
      key: 'revenue',
      label: 'Doanh thu hôm nay',
      value: money(s.revenue),
      note: 'Đã thu thành công',
      to: managerPath('reports'),
    },
    {
      key: 'tables',
      label: 'Bàn đang phục vụ',
      value: `${s.occupied}/${d.tables.length}`,
      note: `${guests} khách · ${usage}% công suất`,
      to: managerPath('tables'),
    },
    {
      key: 'reservations',
      label: 'Đặt bàn còn chờ',
      value: String(waiting.length),
      note: `${s.reservations} lịch đặt trong ngày`,
      to: managerPath('reservations'),
    },
    {
      key: 'orders',
      label: 'Đơn đang xử lý',
      value: String(s.activeOrders),
      note: `${s.ready} món chờ phục vụ`,
      to: managerPath('orders'),
    },
  ]

  return (
    <div className="m-dash">
      <PageHeading
        title="Tổng quan"
        description={dateLabel(now)}
        actions={
          <button
            type="button"
            className="k-btn k-icon-btn"
            aria-label="Làm mới dữ liệu"
            title="Làm mới dữ liệu"
            onClick={() => {
              void refresh()
            }}
          >
            <Icon name="refresh" />
          </button>
        }
      />

      <section className="m-dash-stats" aria-label="Chỉ số hôm nay">
        {stats.map((x) => (
          <Link key={x.key} className="m-dash-stat" to={x.to}>
            <span className="m-dash-stat-label">{x.label}</span>
            <strong className="m-dash-stat-value">{x.value}</strong>
            <span className="m-dash-stat-note">{x.note}</span>
          </Link>
        ))}
      </section>

      <div className="m-dash-grid">
        <Panel
          className="m-dash-attention"
          title="Cần xử lý"
          aside={
            <span className={`m-count ${attention.length ? 'm-count--danger' : ''}`}>
              {attention.length}
            </span>
          }
        >
          {attention.length ? (
            <ul className="m-todo">
              {attention.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <Link className={`m-todo-row is-${a.tone}`} to={a.path}>
                    <span className="m-todo-kind">{a.kind}</span>
                    <span className="m-todo-main">
                      <strong>{a.title}</strong>
                      <small>{a.detail}</small>
                    </span>
                    <Icon name="chevronRight" size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="m-todo-empty">
              <Icon name="checkCircle" size={22} />
              <strong>Không có việc nào đang chờ</strong>
              <p>Mọi yêu cầu và cảnh báo đã được xử lý.</p>
            </div>
          )}
          {attention.length > 6 && (
            <Link className="m-text-link m-todo-more" to={managerPath('approvals')}>
              Còn {attention.length - 6} việc khác
              <Icon name="arrowRight" size={14} />
            </Link>
          )}
        </Panel>

        <Panel
          className="m-dash-bookings"
          title="Đặt bàn sắp đến"
          aside={
            <Link className="m-text-link" to={managerPath('reservations')}>
              Tất cả
              <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          <DataTable
            headers={['Khách', 'Giờ', 'Khách', 'Bàn', 'Trạng thái']}
            empty={!upcoming.length}
          >
            {upcoming.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link className="m-cell-link" to={managerPath('reservations', r.id)}>
                    {r.customer}
                    {r.code && <small>{r.code}</small>}
                  </Link>
                </td>
                <td className="m-num">{time(r.at)}</td>
                <td className="m-num">{r.guests}</td>
                <td>
                  <span className="m-table-code">{reservationTables(d, r)}</span>
                </td>
                <td>
                  <Status
                    value={r.status}
                    label={r.status === 'PENDING' ? 'Chờ xác nhận' : undefined}
                  />
                </td>
              </tr>
            ))}
          </DataTable>
        </Panel>

        <Panel
          className="m-dash-floors"
          title="Tình trạng bàn"
          aside={
            <Link className="m-text-link" to={managerPath('tables')}>
              Sơ đồ bàn
              <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          <div className="m-floors">
            {d.areas.map((area) => {
              const tables = d.tables.filter((t) => t.areaId === area.id)
              const busy = tables.filter((t) => t.status === 'OCCUPIED')
              const pct = tables.length ? (busy.length / tables.length) * 100 : 0
              return (
                <div className="m-floor" key={area.id}>
                  <div className="m-floor-head">
                    <strong>{area.name}</strong>
                    <span>
                      {busy.length}/{tables.length} bàn có khách
                    </span>
                  </div>
                  <div className="m-floor-bar" role="presentation">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                  <div className="m-floor-chips">
                    {busy.length ? (
                      busy.map((t) => (
                        <Link key={t.id} className="m-chip" to={managerPath('tables', t.id)}>
                          {t.code}
                        </Link>
                      ))
                    ) : (
                      <small>Chưa có bàn nào có khách</small>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>
      </div>
    </div>
  )
}
