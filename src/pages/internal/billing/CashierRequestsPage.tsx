import { decide } from '../../../api/tableChanges'
import { TableChangeRequests } from '../../../components/shared/TableChangeRequests'
import { useCashierData } from '../../../hooks/billing/cashierDataContext'

export default function CashierRequestsPage() {
  const { data, loadError, refresh } = useCashierData()
  return (
    <>
      <h1 className="c-page-title">Yêu cầu gộp/tách bàn</h1>
      <TableChangeRequests
        requests={data?.tableChanges ?? []}
        loading={!data && !loadError}
        error={loadError}
        onDecide={async (id, approve, reason) => {
          await decide(id, approve, reason)
          await refresh()
        }}
      />
    </>
  )
}
