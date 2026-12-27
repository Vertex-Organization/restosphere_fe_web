import { useEffect, useState } from 'react'
import { ApiError } from '../../api/client'
import { useManagerUser } from '../../api/manager/auth'
import {
  INCIDENT_STATUS_LABEL,
  INCIDENT_TYPE_LABEL,
  SEVERITY_LABEL,
  filterIncidents,
  listIncidents,
  nextStatuses,
  updateIncident,
  type Incident,
  type IncidentSeverity,
  type IncidentStatus,
} from '../../api/manager/incidents'
import {
  Button,
  DataTable,
  DetailPage,
  Empty,
  Facts,
  Filter,
  FormPage,
  Link,
  PageHeading,
  Panel,
} from '../../components/manager/ui'
import { managerPath, navigate, useManagerUrl } from '../../routes/managerRouter'

export default function IncidentsPage() {
  const [rows, setRows] = useState<Incident[]>()
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [status, setStatus] = useState<IncidentStatus | ''>('')
  const [severity, setSeverity] = useState<IncidentSeverity | ''>('')
  const { params } = useManagerUrl()
  const user = useManagerUser()!
  const home = managerPath('incidents')
  useEffect(() => {
    const controller = new AbortController()
    listIncidents(controller.signal).then(
      (items) => {
        setRows(items)
        setError('')
      },
      (e: unknown) => {
        if (!controller.signal.aborted)
          setError((e instanceof ApiError && e.detail) || 'Không tải được sự cố.')
      },
    )
    return () => controller.abort()
  }, [reload])
  if (error)
    return (
      <div role="alert">
        <p>{error}</p>
        <Button onClick={() => setReload((v) => v + 1)}>Thử lại</Button>
      </div>
    )
  if (!rows) return <div aria-busy="true">Đang tải sự cố…</div>
  const id = params.get('id')
  const item = rows.find((row) => row.id === id)
  if (id && !item)
    return (
      <>
        <PageHeading title="Không tìm thấy sự cố" />
        <Link to={home}>Về danh sách</Link>
      </>
    )
  if (item) {
    const target = params.get('status') as IncidentStatus | null
    const detail = managerPath('incidents', item.id)
    if (target && nextStatuses(item.status).includes(target))
      return (
        <FormPage
          key={`${item.id}:${target}`}
          title={`${INCIDENT_STATUS_LABEL[target]} · ${item.code}`}
          description={
            target === 'CLOSED'
              ? 'Giữ nguyên người xử lý và cách xử lý đã ghi nhận.'
              : item.description
          }
          initial={{ reply: item.response?.text ?? '' }}
          fields={
            target === 'RESOLVED'
              ? [{ key: 'reply', label: 'Cách xử lý', type: 'textarea', maxLength: 2000 }]
              : []
          }
          submitLabel="Xác nhận"
          onClose={() => navigate(detail, { replace: true })}
          onSubmit={async ({ reply }) => {
            try {
              const updated = await updateIncident(item.id, {
                status: target,
                ...(target === 'RESOLVED' ? { assigneeId: user.id, reply: String(reply) } : {}),
              })
              setRows((old) => old?.map((row) => (row.id === updated.id ? updated : row)))
            } catch (e) {
              throw e instanceof ApiError && e.detail ? new Error(e.detail) : e
            }
          }}
        />
      )
    return (
      <DetailPage
        title={item.code}
        description={INCIDENT_TYPE_LABEL[item.type] ?? item.type}
        back={home}
        actions={nextStatuses(item.status).map((next) => (
          <Link key={next} className="k-btn k-btn--primary" to={`${detail}&status=${next}`}>
            {INCIDENT_STATUS_LABEL[next]}
          </Link>
        ))}
      >
        <Facts
          items={[
            ['Trạng thái', INCIDENT_STATUS_LABEL[item.status]],
            ['Mức độ', SEVERITY_LABEL[item.severity]],
            ['Người báo', item.reporterName],
            ['Thời gian', new Date(item.at).toLocaleString('vi-VN')],
            ['Đơn / bàn', item.orderLabel ?? '—'],
            ['Món', item.itemName ?? '—'],
            ['Mô tả', item.description],
            ['Người xử lý', item.assigneeName ?? '—'],
            ['Cách xử lý', item.response?.text ?? 'Chưa có'],
          ]}
        />
      </DetailPage>
    )
  }
  const filtered = filterIncidents(rows, status, severity)
  return (
    <>
      <PageHeading
        title="Sự cố"
        description="Tiếp nhận và xử lý sự cố từ bếp."
        actions={<Button onClick={() => setReload((v) => v + 1)}>Tải lại</Button>}
      />
      <div className="m-actions">
        <Filter
          label="Trạng thái"
          value={status}
          onChange={(v) => setStatus(v as IncidentStatus | '')}
          options={[
            { value: '', label: 'Mọi trạng thái' },
            ...Object.entries(INCIDENT_STATUS_LABEL).map(([value, label]) => ({ value, label })),
          ]}
        />
        <Filter
          label="Mức độ"
          value={severity}
          onChange={(v) => setSeverity(v as IncidentSeverity | '')}
          options={[
            { value: '', label: 'Mọi mức độ' },
            ...Object.entries(SEVERITY_LABEL).map(([value, label]) => ({ value, label })),
          ]}
        />
      </div>
      <Panel title="Danh sách sự cố">
        {!filtered.length ? (
          <Empty />
        ) : (
          <DataTable
            headers={['Mã', 'Loại', 'Mức độ', 'Trạng thái', 'Người báo', '']}
            count={filtered.length}
          >
            {filtered.map((row) => (
              <tr key={row.id}>
                <td>{row.code}</td>
                <td>{INCIDENT_TYPE_LABEL[row.type] ?? row.type}</td>
                <td>{SEVERITY_LABEL[row.severity]}</td>
                <td>{INCIDENT_STATUS_LABEL[row.status]}</td>
                <td>{row.reporterName}</td>
                <td>
                  <Link to={managerPath('incidents', row.id)}>Chi tiết</Link>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>
    </>
  )
}
