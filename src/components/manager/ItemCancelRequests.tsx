import { dateLabel, money, time } from '../../api/manager/dates'
import { ITEM_CANCEL_STATUS_LABEL, type ItemCancelRequest } from '../../api/manager/itemCancels'
import { Link } from './ui'

interface Props {
  requests: ItemCancelRequest[]
  nameOf: (employeeId?: string) => string
  decisionPath: (id: string, approve: boolean) => string
}

export function ItemCancelRequests({ requests, nameOf, decisionPath }: Props) {
  const pending = requests.filter((r) => r.status === 'PENDING')
  const done = requests.filter((r) => r.status !== 'PENDING')

  return (
    <div className="m-approvals">
      <section aria-label="Yêu cầu hủy món chờ duyệt">
        <h2 className="m-approvals-title">
          Chờ duyệt <span className="m-count">{pending.length}</span>
        </h2>
        {pending.length ? (
          <ul className="m-approval-list">
            {pending.map((r) => (
              <li className="m-approval" key={r.id}>
                <div className="m-approval-main">
                  <strong>{r.targetLabel}</strong>
                  <p>{r.reason || 'Không ghi lý do.'}</p>
                  <small>
                    {nameOf(r.requestedBy)} · {time(r.requestedAt)} · {dateLabel(r.requestedAt)}
                    {r.amount > 0 && ` · ${money(r.amount)}`}
                  </small>
                </div>
                <div className="m-approval-actions">
                  <Link className="k-btn k-btn--primary" to={decisionPath(r.id, true)}>
                    Duyệt hủy
                  </Link>
                  <Link className="k-btn" to={decisionPath(r.id, false)}>
                    Từ chối
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-approvals-empty">Không có yêu cầu hủy món nào đang chờ.</p>
        )}
      </section>

      {done.length > 0 && (
        <section aria-label="Yêu cầu hủy món đã xử lý">
          <h2 className="m-approvals-title">Đã xử lý</h2>
          <ul className="m-approval-list">
            {done.slice(0, 20).map((r) => (
              <li className="m-approval is-done" key={r.id}>
                <div className="m-approval-main">
                  <strong>{r.targetLabel}</strong>
                  <p>{r.decisionNote || r.reason}</p>
                  <small>
                    {ITEM_CANCEL_STATUS_LABEL[r.status]}
                    {r.decidedBy && ` bởi ${nameOf(r.decidedBy)}`}
                    {r.decidedAt && ` · ${time(r.decidedAt)} ${dateLabel(r.decidedAt)}`}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
