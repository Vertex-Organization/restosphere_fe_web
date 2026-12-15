import { REQUEST_TYPE_LABEL } from '../../../api/billing/labels'
import { useDeferredValue, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { computeTotals, formatVnd } from '../../../api/billing/money'
import {
  billView,
  cleaningNote,
  discountBlock,
  hasPermission,
  matchesFilter,
  paidSinceOf,
  paymentBlock,
  posRows,
  tabForRow,
  type BillView,
  type PosFilter,
  type PosRow,
} from '../../../api/billing/selectors'
import { minutesBetween } from '../../../api/kitchen/selectors'
import { BillLines, BillTotals } from '../../../components/billing/BillParts'
import { ShiftOverdueBanner } from '../../../components/billing/ShiftOverdueBanner'
import { shortDuration } from '../../../components/billing/format'
import { Icon, type IconName } from '../../../components/billing/Icon'
import { MergedTables } from '../../../components/billing/MergedTables'
import { MoneyConfirmDialog } from '../../../components/billing/MoneyConfirmDialog'
import { Alert, BillStatusBadge } from '../../../components/billing/ui'
import { formatTime, searchable } from '../../../components/kitchen/format'
import { KitchenLink as Link } from '../../../components/kitchen/KitchenLink'
import { useCashierSnapshot } from '../../../hooks/billing/cashierDataContext'
import { useNow } from '../../../hooks/kitchen/useNow'
import { cashierPaths, navigate } from '../../../routes/cashierRouter'

// The search box looks across every status, so "Tất cả" is not needed as a tab.
const TABS: { id: PosFilter; label: string }[] = [
  { id: 'serving', label: 'Đang phục vụ' },
  { id: 'paid', label: 'Đã thanh toán' },
]

type Tone = 'warning' | 'danger' | 'info' | 'success' | 'muted'

interface TileLook {
  tone: Tone
  icon: IconName
  text: string
  time: string
  timeTone: Tone
}

function tileLook(row: PosRow, now: number): TileLook {
  if (row.status === 'PAID') {
    return row.cleaned
      ? {
          tone: 'muted',
          icon: 'check',
          text: 'Bàn đã dọn',
          time: row.paidAt ? formatTime(row.paidAt) : '',
          timeTone: 'muted',
        }
      : {
          tone: 'success',
          icon: 'checkCircle',
          text: 'Bàn cần dọn',
          time: row.paidAt ? formatTime(row.paidAt) : '',
          timeTone: 'muted',
        }
  }
  const open = shortDuration(minutesBetween(row.openedAt, now))
  return row.unserved
    ? {
        tone: 'info',
        icon: 'clock',
        text: `${row.unserved} món chưa ra`,
        time: open,
        timeTone: 'muted',
      }
    : { tone: 'info', icon: 'utensils', text: 'Đang phục vụ', time: open, timeTone: 'muted' }
}

export default function CashierPosPage({ selectedId }: { selectedId: string }) {
  const { data, user } = useCashierSnapshot()
  const now = useNow()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<PosFilter>('serving')
  const search = useRef<HTMLInputElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  // Typing stays responsive; the tiles filter on the deferred value.
  const needle = searchable(useDeferredValue(query).trim())

  const rows = posRows(data, now)
  const paidSince = paidSinceOf(data, user.id, now)
  const counts = Object.fromEntries(
    TABS.map((t) => [t.id, rows.filter((r) => matchesFilter(r, t.id, paidSince)).length]),
  ) as Record<PosFilter, number>
  const visible = rows.filter((r) =>
    needle ? searchable(r.search).includes(needle) : matchesFilter(r, tab, paidSince),
  )
  const shownId =
    selectedId && data.bills.some((b) => b.id === selectedId)
      ? selectedId
      : (visible[0]?.billId ?? '')

  const [syncedId, setSyncedId] = useState('')
  if (selectedId !== syncedId) {
    setSyncedId(selectedId)
    const target = rows.find((r) => r.billId === selectedId)
    const targetTab = target && tabForRow(target, paidSince)
    if (targetTab) {
      setTab(targetTab)
      setQuery('')
    }
  }

  const select = (billId: string) => {
    setSyncedId(billId)
    navigate(cashierPaths.posBill(billId), { replace: true })
  }

  useEffect(() => {
    if (!selectedId) return
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-bill="${CSS.escape(selectedId)}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [selectedId, tab])

  // "/" jumps to the search box from anywhere on the counter screen.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      if (
        (event.target as HTMLElement).closest(
          'input, textarea, select, [contenteditable="true"], dialog',
        )
      )
        return
      event.preventDefault()
      search.current?.focus()
      search.current?.select()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = visible.findIndex((r) => r.billId === shownId)
    const next = visible[Math.min(visible.length - 1, Math.max(0, index + step))]
    if (!next) return
    select(next.billId)
    grid.current?.querySelector<HTMLButtonElement>(`[data-bill="${next.billId}"]`)?.focus()
  }

  return (
    <div className="c-pos-wrap">
      <ShiftOverdueBanner />
      <div className="c-pos" data-view={selectedId ? 'detail' : 'list'}>
        <section className="c-pos-list" aria-label="Bàn và hóa đơn">
          <div className="c-pos-tools">
            <label className="k-search c-pos-search">
              <Icon name="search" size={15} />
              <span className="k-visually-hidden">Tìm bàn hoặc mã hóa đơn</span>
              <input
                ref={search}
                className="k-input"
                type="search"
                placeholder="Tìm bàn hoặc mã hóa đơn"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && visible[0]) select(visible[0].billId)
                  if (e.key === 'Escape') setQuery('')
                }}
              />
              <kbd className="c-kbd" aria-hidden="true">
                /
              </kbd>
            </label>
            <div className="c-tabs" role="tablist" aria-label="Trạng thái">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  className="c-tab"
                  aria-selected={!needle && tab === t.id}
                  onClick={() => {
                    setTab(t.id)
                    setQuery('')
                  }}
                >
                  {t.label}
                  <span className="c-tab-count">{counts[t.id]}</span>
                </button>
              ))}
            </div>
          </div>

          {visible.length ? (
            <div ref={grid} className="c-tiles" onKeyDown={onGridKey}>
              {visible.map((row) => {
                const look = tileLook(row, now)
                const amount = row.status === 'PAID' ? row.total : row.remaining
                return (
                  <button
                    key={row.billId}
                    type="button"
                    data-bill={row.billId}
                    className={`c-tile c-tile--${look.tone}${row.merged ? ' c-tile--merged' : ''}`}
                    aria-current={row.billId === shownId ? 'true' : undefined}
                    onClick={() => select(row.billId)}
                    aria-label={`Bàn ${row.tableCode}, ${look.text}, ${formatVnd(amount)}`}
                  >
                    {row.merged && (
                      <span className="c-tile-merge-tag">
                        <Icon name="users" size={11} />
                        Ghép bàn
                      </span>
                    )}
                    <span className={`c-tile-top${row.merged ? ' c-tile-top--merged' : ''}`}>
                      <span className="c-tile-table" title={row.tableList}>
                        {row.tableCode}
                      </span>
                      {look.time && (
                        <span className={`c-tile-time c-tile-time--${look.timeTone}`}>
                          {look.time}
                        </span>
                      )}
                    </span>
                    <span className="c-tile-amount">{formatVnd(amount)}</span>
                    <span className="c-tile-state">
                      <Icon name={look.icon} size={13} />
                      {look.text}
                    </span>
                    {(row.hasDeposit || row.hasDiscount) && (
                      <span className="c-tile-badges">
                        {row.hasDeposit && <span className="c-tile-badge">Có cọc</span>}
                        {row.hasDiscount && <span className="c-tile-badge">Đã áp mã</span>}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="c-empty">
              <Icon name={needle ? 'search' : 'checkCircle'} size={22} />
              {needle ? (
                <p>Không có bàn hoặc hóa đơn khớp “{query.trim()}”.</p>
              ) : (
                <p>Không có bàn nào.</p>
              )}
            </div>
          )}
        </section>

        {shownId ? (
          <BillPanel key={shownId} billId={shownId} />
        ) : (
          <section className="c-bill c-bill--empty">
            <div className="c-empty">
              <Icon name="receipt" size={22} />
              <p>Chọn một bàn để xem hóa đơn.</p>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

function BillPanel({ billId }: { billId: string }) {
  const { data, user, run, isPending } = useCashierSnapshot()
  const now = useNow()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const view = billView(data, billId)
  if (!view) {
    return (
      <section className="c-bill c-bill--empty">
        <div className="c-empty">
          <p>Không tìm thấy hóa đơn.</p>
        </div>
      </section>
    )
  }

  const { bill, session } = view
  const block = paymentBlock(data, view, user)
  const discountReason = discountBlock(view, user)
  const paid = bill.status === 'PAID'
  const busy = isPending(`bill:${bill.id}`)
  const canRemoveDiscount =
    !!bill.discount && !discountReason && hasPermission(user, 'bills.prepare')
  const canPrint = hasPermission(user, paid ? 'receipts.print' : 'bills.prepare')
  const elapsed = session.closedAt ? null : shortDuration(minutesBetween(session.openedAt, now))

  let primary
  if (paid) {
    primary = canPrint ? (
      <Link to={cashierPaths.receipt(bill.id)} className="k-btn k-btn--primary c-pay-btn">
        <Icon name="printer" />
        In hóa đơn
      </Link>
    ) : null
  } else if (!block || block.code === 'TRANSFER_PENDING' || block.code === 'NOTHING_DUE') {
    primary = (
      <Link to={cashierPaths.payment(bill.id)} className="k-btn k-btn--primary c-pay-btn">
        {block?.code === 'TRANSFER_PENDING' ? (
          <>
            <Icon name="hourglass" />
            Theo dõi chuyển khoản
          </>
        ) : block?.code === 'NOTHING_DUE' ? (
          <>
            Đóng hóa đơn 0đ
            <Icon name="arrowRight" />
          </>
        ) : (
          <>
            Thanh toán
            <Icon name="arrowRight" />
          </>
        )}
      </Link>
    )
  } else {
    primary = (
      <button
        type="button"
        className="k-btn k-btn--primary c-pay-btn"
        disabled
        aria-describedby="pay-block"
      >
        Thanh toán
      </button>
    )
  }

  return (
    <section className="c-bill" aria-labelledby="bill-title">
      <header className="c-bill-head">
        <Link to={cashierPaths.pos} className="k-back c-pos-back">
          <Icon name="chevronLeft" />
          Danh sách bàn
        </Link>
        <div className="c-bill-titlebar">
          <h2 id="bill-title" className="c-bill-title">
            Bàn {view.representative.code}
          </h2>
          <MergedTables view={view} />
          <BillStatusBadge status={bill.status} />
          <span className="c-bill-facts">
            <span>
              <Icon name="users" size={13} />
              {view.guests} khách
            </span>
            {elapsed && (
              <span>
                <Icon name="clock" size={13} />
                {elapsed}
              </span>
            )}
            <span className="c-bill-code">{bill.code}</span>
          </span>
          <Link to={cashierPaths.bill(bill.id)} className="k-btn k-btn--ghost c-bill-more">
            Chi tiết
            <Icon name="chevronRight" size={14} />
          </Link>
        </div>
      </header>

      <div className="c-bill-grid">
        <div className="c-bill-items">
          <Notices view={view} />
          <div className="c-bill-scroll">
            <BillLines view={view} menu={data.menu} />
          </div>
        </div>

        <aside className="c-bill-side" aria-label="Thanh toán">
          <div className="c-due">
            <span className="c-due-label">
              {paid ? 'Đã thanh toán' : view.paid ? 'Còn phải thu' : 'Cần thanh toán'}
            </span>
            <span className={paid ? 'c-due-amount c-due-amount--paid' : 'c-due-amount'}>
              {formatVnd(paid ? bill.totals.total : view.remaining)}
            </span>
            <span className="c-due-sub">{view.dishCount} món</span>
          </div>
          <BillTotals
            bill={bill}
            config={data.config}
            paid={paid ? 0 : view.counterPaid}
            deposit={bill.deposit}
            discountAction={
              canRemoveDiscount ? (
                <button
                  type="button"
                  className="k-btn k-btn--outline c-mini-btn"
                  onClick={() => setConfirmRemove(true)}
                  disabled={busy}
                >
                  Gỡ
                </button>
              ) : null
            }
          />
          {confirmRemove && (
            <MoneyConfirmDialog
              title="Gỡ mã giảm giá"
              confirmLabel={`Gỡ giảm giá, tổng ${formatVnd(computeTotals(view.items, undefined, data.config).total)}`}
              busyLabel="Đang gỡ…"
              busy={busy}
              onClose={() => setConfirmRemove(false)}
              onConfirm={() => {
                void run({ type: 'remove-discount', billId: bill.id, billVersion: bill.version }, [
                  `bill:${bill.id}`,
                ]).then(() => setConfirmRemove(false))
              }}
            >
              <dl className="c-totals">
                <div>
                  <dt>Giảm giá sẽ gỡ</dt>
                  <dd>−{formatVnd(bill.totals.discount)}</dd>
                </div>
                <div>
                  <dt>Tổng hiện tại</dt>
                  <dd>{formatVnd(bill.totals.total)}</dd>
                </div>
                <div className="c-totals-sum">
                  <dt>Tổng sau khi gỡ</dt>
                  <dd>{formatVnd(computeTotals(view.items, undefined, data.config).total)}</dd>
                </div>
              </dl>
            </MoneyConfirmDialog>
          )}
          {/* The main action sits right under the amount it settles; secondary tools follow. */}
          <div className="c-side-action">
            {block && !paid && block.code !== 'TRANSFER_PENDING' && block.code !== 'NOTHING_DUE' && (
              <p id="pay-block" className="c-block">
                {block.text}
              </p>
            )}
            {primary}
          </div>
          {!paid && (
            <div className="c-side-tools">
              {canPrint && (
                <Link to={cashierPaths.receipt(bill.id)} className="k-btn">
                  <Icon name="printer" />
                  In tạm tính
                </Link>
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}

/** At most a couple of one-line notices; details live on the bill and payment pages. */
function Notices({ view }: { view: BillView }) {
  const { bill } = view
  const out = []
  if (view.failed && !view.pending && bill.status !== 'PAID') {
    out.push(
      <Alert key="failed" tone="danger" icon="xCircle">
        <b>Chuyển khoản trước bị lỗi.</b>{' '}
        <span title={view.failed.failureReason}>{view.failed.failureReason}</span>
      </Alert>,
    )
  }
  if (view.pending) {
    out.push(
      <Alert key="pending" tone="info" icon="bank">
        Đang chờ tiền chuyển khoản {formatVnd(view.pending.amount)}
      </Alert>,
    )
  }
  if (view.blockingRequest) {
    const r = view.blockingRequest
    out.push(
      <Alert
        key="request"
        tone="warning"
        icon="hourglass"
        action={
          <Link to={cashierPaths.request(r.id)} className="k-btn k-btn--ghost c-bill-more">
            Xem
            <Icon name="chevronRight" size={14} />
          </Link>
        }
      >
        {REQUEST_TYPE_LABEL[r.type]}
        {r.discount ? ` giảm ${formatVnd(r.discount.amount)}` : ''} đang chờ Quản lý duyệt
      </Alert>,
    )
  }
  if (view.unserved.length && bill.status !== 'PAID') {
    out.push(
      <Alert key="unserved" tone="warning" icon="clock">
        Còn {view.unserved.length} món chưa phục vụ
      </Alert>,
    )
  }
  if (bill.status === 'PAID') {
    out.push(
      <Alert key="paid" tone="success" icon="checkCircle">
        Thanh toán lúc {bill.paidAt ? formatTime(bill.paidAt) : '—'} · {cleaningNote(view)}
      </Alert>,
    )
  }
  return out.length ? <div className="c-notices">{out}</div> : null
}
