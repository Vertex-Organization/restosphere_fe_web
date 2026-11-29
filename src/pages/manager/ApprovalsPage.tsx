import { decide } from '../../api/tableChanges'
import { PageHeading } from '../../components/manager/ui'
import { TableChangeRequests } from '../../components/shared/TableChangeRequests'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'

export default function ApprovalsPage() {
  const { data, error, refresh } = useManagerData()
  return (
    <>
      <PageHeading
        title="Yêu cầu gộp/tách bàn"
        description="Xem xét yêu cầu gộp và tách bàn từ phục vụ."
      />
      <TableChangeRequests
        requests={data?.tableChanges ?? []}
        loading={!data && !error}
        error={error}
        onDecide={async (id, approve, reason) => {
          await decide(id, approve, reason)
          await refresh()
        }}
      />
    </>
  )
}
