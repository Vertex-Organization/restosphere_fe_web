import { ApiError } from '../../api/client'
import { APPROVAL_TYPE_LABEL, validateApprovalDecision } from '../../api/manager/approvals'
import { employeeName } from '../../api/manager/selectors'
import { ManagerError } from '../../api/manager/rules'
import { FormPage, Link, PageHeading } from '../../components/manager/ui'
import { ApprovalRequests } from '../../components/manager/ApprovalRequests'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { managerActionPath } from '../../routes/managerActions'
import { managerPath, navigate, useManagerUrl } from '../../routes/managerRouter'

export default function ApprovalsPage() {
  const { data, execute } = useManagerData()
  const { params } = useManagerUrl()
  const action = params.get('action')
  const id = params.get('id')
  const home = managerPath('approvals')
  if (action) {
    const item =
      action === 'approve-request' || action === 'reject-request'
        ? data?.approvals.find((request) => request.id === id && request.status === 'PENDING')
        : undefined
    const approve = action === 'approve-request'
    if (!item)
      return (
        <PageHeading
          title="Yêu cầu không còn chờ duyệt"
          actions={
            <Link className="k-btn" to={home}>
              Về danh sách
            </Link>
          }
        />
      )

    const kind = APPROVAL_TYPE_LABEL[item.type].toLowerCase()
    return (
      <FormPage
        key={`${action}:${id}`}
        title={approve ? `Duyệt ${kind}` : `Từ chối ${kind}`}
        description={item.targetLabel}
        initial={{ reason: '' }}
        fields={[{ key: 'reason', label: 'Lý do', type: 'textarea', maxLength: 1000 }]}
        submitLabel={approve ? 'Duyệt' : 'Từ chối'}
        onClose={() => navigate(home, { replace: true })}
        onSubmit={async ({ reason }) => {
          const note = String(reason).trim()
          const invalid = validateApprovalDecision(note)
          if (invalid) throw new ManagerError(invalid, 'reason')
          try {
            await execute({ type: 'approval.decide', id: item.id, approve, reason: note })
          } catch (error) {
            throw error instanceof ApiError && error.detail ? new Error(error.detail) : error
          }
        }}
      />
    )
  }
  return (
    <>
      <PageHeading
        title="Chờ duyệt"
        description="Xem xét yêu cầu đổi trạng thái món, giảm giá và hủy giao dịch."
      />
      <ApprovalRequests
        requests={data?.approvals ?? []}
        nameOf={(id) => (data && id ? employeeName(data, id) : 'Nhân viên')}
        decisionPath={(id, approve) =>
          managerActionPath('approvals', approve ? 'approve-request' : 'reject-request', id)
        }
      />
    </>
  )
}
