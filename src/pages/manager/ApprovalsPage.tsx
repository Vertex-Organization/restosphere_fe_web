import { ApiError } from '../../api/client'
import { decide, describeTableChange, validateDecision } from '../../api/tableChanges'
import { validateItemCancelDecision } from '../../api/manager/itemCancels'
import { employeeName } from '../../api/manager/selectors'
import { ManagerError } from '../../api/manager/rules'
import { FormPage, Link, PageHeading } from '../../components/manager/ui'
import { ItemCancelRequests } from '../../components/manager/ItemCancelRequests'
import { TableChangeRequests } from '../../components/shared/TableChangeRequests'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { managerActionPath } from '../../routes/managerActions'
import { managerPath, navigate, useManagerUrl } from '../../routes/managerRouter'

type Tab = 'items' | 'tables'

export default function ApprovalsPage() {
  const { data, error, refresh, execute } = useManagerData()
  const { params } = useManagerUrl()
  const tab: Tab = params.get('tab') === 'tables' ? 'tables' : 'items'
  const action = params.get('action')
  const id = params.get('id')
  const home = managerPath('approvals')
  const tableTab = `${home}?tab=tables`
  if (action) {
    const itemAction = action === 'approve-item' || action === 'reject-item'
    const item = itemAction
      ? data?.itemCancels.find((request) => request.id === id && request.status === 'PENDING')
      : undefined
    const table =
      action === 'reject-table'
        ? data?.tableChanges.find((request) => request.id === id && request.status === 'PENDING')
        : undefined
    const approve = action === 'approve-item'
    const back = action === 'reject-table' ? tableTab : home
    if (!item && !table)
      return (
        <PageHeading
          title="Yêu cầu không còn chờ duyệt"
          actions={
            <Link className="k-btn" to={back}>
              Về danh sách
            </Link>
          }
        />
      )

    const title = item ? (approve ? 'Duyệt hủy món' : 'Từ chối hủy món') : 'Từ chối gộp/tách bàn'
    return (
      <FormPage
        key={`${action}:${id}`}
        title={title}
        description={item?.targetLabel ?? (table && describeTableChange(table))}
        initial={{ reason: '' }}
        fields={[{ key: 'reason', label: 'Lý do', type: 'textarea', maxLength: item ? 1000 : 500 }]}
        submitLabel={approve ? 'Duyệt hủy' : 'Từ chối'}
        onClose={() => navigate(back, { replace: true })}
        onSubmit={async ({ reason }) => {
          const note = String(reason).trim()
          const invalid = item ? validateItemCancelDecision(note) : validateDecision(false, note)
          if (invalid) throw new ManagerError(invalid, 'reason')
          try {
            if (item)
              await execute({ type: 'itemCancel.decide', id: item.id, approve, reason: note })
            if (table) {
              await decide(table.id, false, note)
              await refresh()
            }
          } catch (error) {
            throw error instanceof ApiError && error.detail ? new Error(error.detail) : error
          }
        }}
      />
    )
  }
  const countOf = (list: { status: string }[] | undefined) =>
    list?.filter((r) => r.status === 'PENDING').length ?? 0
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'items', label: 'Hủy món', count: countOf(data?.itemCancels) },
    { id: 'tables', label: 'Gộp/tách bàn', count: countOf(data?.tableChanges) },
  ]
  return (
    <>
      <PageHeading
        title="Chờ duyệt"
        description="Xem xét yêu cầu hủy món đang nấu hoặc đã xong, và yêu cầu gộp/tách bàn."
      />
      <div className="m-tabs" role="tablist" aria-label="Loại yêu cầu">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`m-tab${tab === t.id ? ' is-active' : ''}`}
            onClick={() => navigate(t.id === 'tables' ? tableTab : home, { replace: true })}
          >
            {t.label}
            {t.count > 0 && <span className="m-tab-count">{t.count}</span>}
          </button>
        ))}
      </div>
      {tab === 'items' ? (
        <ItemCancelRequests
          requests={data?.itemCancels ?? []}
          nameOf={(id) => (data && id ? employeeName(data, id) : 'Nhân viên')}
          decisionPath={(id, approve) =>
            managerActionPath('approvals', approve ? 'approve-item' : 'reject-item', id)
          }
        />
      ) : (
        <TableChangeRequests
          requests={data?.tableChanges ?? []}
          loading={!data && !error}
          error={error}
          rejectionPath={(id) => managerActionPath('approvals', 'reject-table', id)}
          onDecide={async (id, approve, reason) => {
            await decide(id, approve, reason)
            await refresh()
          }}
        />
      )}
    </>
  )
}
