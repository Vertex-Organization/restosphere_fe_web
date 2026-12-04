import { useId, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import {
  describeTableChange,
  TABLE_CHANGE_TYPE_LABEL,
  validateDecision,
  type TableChangeRequest,
} from '../../api/tableChanges'
import { Badge, Dialog } from '../billing/ui'
import { formatDate, formatTime } from '../kitchen/format'
import { KitchenLink } from '../kitchen/KitchenLink'
import './tableChangeRequests.css'

interface Props {
  requests: TableChangeRequest[]
  onDecide: (id: string, approve: boolean, reason?: string) => Promise<void>
  loading: boolean
  error?: string | null
  rejectionPath?: (id: string) => string
}

const STATUS = {
  PENDING: ['Chờ duyệt', 'warning'],
  APPROVED: ['Đã duyệt', 'success'],
  REJECTED: ['Đã từ chối', 'danger'],
  WITHDRAWN: ['Đã rút', 'neutral'],
} as const

export function TableChangeRequests({ requests, onDecide, loading, error, rejectionPath }: Props) {
  const [processed, setProcessed] = useState(false)
  const [rejecting, setRejecting] = useState<TableChangeRequest | null>(null)
  const [reason, setReason] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const reasonId = useId()
  const disabled = loading || busy
  const rows = requests.filter((request) => (request.status !== 'PENDING') === processed)
  const pending = requests.filter((request) => request.status === 'PENDING').length

  async function submit(request: TableChangeRequest, approve: boolean) {
    if (submitting.current || loading) return
    const note = approve ? undefined : reason
    const invalid = validateDecision(approve, note)
    setFailure(invalid)
    if (invalid) return
    submitting.current = true
    setBusy(true)
    try {
      await onDecide(request.id, approve, note)
      setRejecting(null)
      setReason('')
    } catch (error) {
      setFailure(
        error instanceof ApiError
          ? error.detail || error.message
          : error instanceof Error
            ? error.message
            : 'Không thể xử lý yêu cầu.',
      )
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <section
      className="table-change-requests"
      aria-label="Yêu cầu gộp/tách bàn"
      aria-busy={disabled}
    >
      <div className="c-tabs" aria-label="Trạng thái yêu cầu">
        {[false, true].map((done) => (
          <button
            key={String(done)}
            type="button"
            className="c-tab"
            aria-pressed={processed === done}
            disabled={disabled}
            onClick={() => setProcessed(done)}
          >
            {done ? 'Đã xử lý' : 'Chờ duyệt'}
            <span className="c-tab-count">{done ? requests.length - pending : pending}</span>
          </button>
        ))}
      </div>
      {error && (
        <p className="c-alert c-alert--danger" role="alert">
          {error}
        </p>
      )}
      {failure && !rejecting && (
        <p className="c-alert c-alert--danger" role="alert">
          {failure}
        </p>
      )}
      {loading && <p role="status">Đang tải yêu cầu…</p>}
      {!loading && !error && !rows.length && <p className="c-empty">Không có yêu cầu.</p>}
      <div className="table-change-list">
        {rows.map((request) => (
          <article
            className="table-change-card"
            key={request.id}
            aria-label={TABLE_CHANGE_TYPE_LABEL[request.type]}
          >
            <header className="table-change-header">
              <div className="table-change-title">
                <strong>{TABLE_CHANGE_TYPE_LABEL[request.type]}</strong>
                <Badge tone={STATUS[request.status][1]}>{STATUS[request.status][0]}</Badge>
              </div>
              <p className="table-change-meta">
                {request.requestedBy.name} ·{' '}
                <time dateTime={request.requestedAt}>
                  {formatDate(request.requestedAt).slice(0, 5)} {formatTime(request.requestedAt)}
                </time>
              </p>
            </header>
            <p>{describeTableChange(request)}</p>
            {request.type === 'SPLIT' && !!request.items?.length && (
              <ul className="table-change-items">
                {request.items.map((item) => (
                  <li key={item.itemId}>
                    {item.name} × {item.quantity}
                  </li>
                ))}
              </ul>
            )}
            <div className="table-change-footer">
              <p className="c-quote table-change-reason">{request.reason}</p>
              {request.status === 'PENDING' && (
                <div className="c-detail-actions table-change-actions">
                  <button
                    type="button"
                    className="k-btn k-btn--primary"
                    disabled={disabled}
                    onClick={() => void submit(request, true)}
                  >
                    Duyệt
                  </button>
                  {rejectionPath && !disabled ? (
                    <KitchenLink className="k-btn k-btn--danger" to={rejectionPath(request.id)}>
                      Từ chối
                    </KitchenLink>
                  ) : (
                    <button
                      type="button"
                      className="k-btn k-btn--danger"
                      disabled={disabled}
                      onClick={() => {
                        setRejecting(request)
                        setReason('')
                        setFailure('')
                      }}
                    >
                      Từ chối
                    </button>
                  )}
                </div>
              )}
            </div>
            {processed && (request.decidedBy || request.decidedAt) && (
              <p className="table-change-meta">
                {request.decidedBy && (
                  <>
                    Người xử lý:{' '}
                    {typeof request.decidedBy === 'string'
                      ? 'Không rõ nhân viên'
                      : request.decidedBy.name}
                    {request.decidedAt && ' · '}
                  </>
                )}
                {request.decidedAt && (
                  <time dateTime={request.decidedAt}>
                    {formatDate(request.decidedAt).slice(0, 5)} {formatTime(request.decidedAt)}
                  </time>
                )}
              </p>
            )}
            {processed && request.decisionNote && <p className="c-quote">{request.decisionNote}</p>}
          </article>
        ))}
      </div>
      {rejecting && (
        <Dialog
          title={`Từ chối yêu cầu ${TABLE_CHANGE_TYPE_LABEL[rejecting.type].toLowerCase()}`}
          onClose={() => {
            if (!submitting.current) setRejecting(null)
          }}
          onSubmit={() => void submit(rejecting, false)}
          footer={
            <button type="submit" className="k-btn k-btn--danger" disabled={disabled}>
              Từ chối
            </button>
          }
        >
          <label className="k-label" htmlFor={reasonId}>
            Lý do từ chối (bắt buộc)
          </label>
          <textarea
            id={reasonId}
            className="k-input"
            required
            maxLength={500}
            value={reason}
            disabled={disabled}
            aria-describedby={`${reasonId}-count`}
            onChange={(event) => setReason(event.target.value)}
          />
          <p id={`${reasonId}-count`}>{reason.length}/500 ký tự</p>
          {failure && (
            <p className="c-alert c-alert--danger" role="alert">
              {failure}
            </p>
          )}
        </Dialog>
      )}
    </section>
  )
}
