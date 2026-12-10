import { dateLabel, money, time } from '../../api/manager/dates'
import {
  APPROVAL_STATUS_LABEL,
  APPROVAL_TYPE_LABEL,
  MENU_STATUS_ASKED_LABEL,
  approveLabel,
  type ApprovalRequest,
} from '../../api/manager/approvals'
import { Link } from './ui'

interface Props {
  requests: ApprovalRequest[]
  nameOf: (employeeId?: string) => string
  decisionPath: (id: string, approve: boolean) => string
}

function Detail({ r }: { r: ApprovalRequest }) {
  const asked = r.menuStatus ? ` → ${MENU_STATUS_ASKED_LABEL[r.menuStatus]}` : ''
  return (
    <>
      <strong>
        {APPROVAL_TYPE_LABEL[r.type]}: {r.targetLabel}
        {asked}
      </strong>
      <p>{r.reason || 'Không ghi lý do.'}</p>
    </>
  )
}

export function ApprovalRequests({ requests, nameOf, decisionPath }: Props) {
  const pending = requests.filter((r) => r.status === 'PENDING')
  const done = requests.filter((r) => r.status !== 'PENDING')

  return (
    <div className="m-approvals">
      <section aria-label="Yêu cầu chờ duyệt">
        <h2 className="m-approvals-title">
          Chờ duyệt <span className="m-count">{pending.length}</span>
        </h2>
        {pending.length ? (
          <ul className="m-approval-list">
            {pending.map((r) => (
              <li className="m-approval" key={r.id}>
                <div className="m-approval-main">
                  <Detail r={r} />
                  <small>
                    {nameOf(r.requestedBy)} · {time(r.requestedAt)} · {dateLabel(r.requestedAt)}
                    {r.amount > 0 && ` · ${money(r.amount)}`}
                  </small>
                </div>
                <div className="m-approval-actions">
                  <Link className="k-btn k-btn--primary" to={decisionPath(r.id, true)}>
                    {approveLabel(r.type)}
                  </Link>
                  <Link className="k-btn" to={decisionPath(r.id, false)}>
                    Từ chối
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-approvals-empty">Không có yêu cầu nào đang chờ.</p>
        )}
      </section>

      {done.length > 0 && (
        <section aria-label="Yêu cầu đã xử lý">
          <h2 className="m-approvals-title">Đã xử lý</h2>
          <ul className="m-approval-list">
            {done.slice(0, 20).map((r) => (
              <li className="m-approval is-done" key={r.id}>
                <div className="m-approval-main">
                  <Detail r={r} />
                  <small>
                    {APPROVAL_STATUS_LABEL[r.status]}
                    {r.decidedBy && ` bởi ${nameOf(r.decidedBy)}`}
                    {r.decidedAt && ` · ${time(r.decidedAt)} ${dateLabel(r.decidedAt)}`}
                    {r.decisionNote && ` · ${r.decisionNote}`}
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
