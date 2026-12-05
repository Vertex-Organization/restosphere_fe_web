import { WorkspaceSummary } from '../../components/manager/WorkspaceSummary'
import { useState } from 'react'
import { businessDay } from '../../api/manager/dates'
import { useManagerUser } from '../../api/manager/auth'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { managerActionPath } from '../../routes/managerActions'
import { managerPath, navigate, useManagerUrl } from '../../routes/managerRouter'
import {
  DataTable,
  DetailPage,
  Facts,
  Filter,
  FormPage,
  Link,
  PageHeading,
  Panel,
  Search,
  Status,
} from '../../components/manager/ui'
import { DEPARTMENT, matchesSearch, optionsOf } from '../../api/manager/labels'
import { ManagerError } from '../../api/manager/rules'
import { ApiError } from '../../api/client'

export default function EmployeesPage() {
  const { data: d, execute } = useManagerData()
  const user = useManagerUser()!
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const { params } = useManagerUrl()
  const selected = params.get('id')
  if (!d) return null
  const rows = d.employees.filter(
    (e) =>
      matchesSearch(query, e.name, e.id, e.email ?? '', e.phone ?? '', e.position) &&
      (!department || e.department === department),
  )
  const areaName = (e: (typeof d.employees)[number]) =>
    e.areaName || d.areas.find((a) => a.id === e.areaId)?.name || 'Chưa phân khu'
  const employee = d.employees.find((e) => e.id === selected)
  const canEdit = user.permissions.includes('employees.assign') && employee?.status === 'ACTIVE'
  const editing = canEdit && params.get('action') === 'assign'
  const list = managerPath('employees')
  const shiftsOf = (id: string) =>
    d.shifts.filter((s) => s.employeeIds.includes(id) && s.date === businessDay())
  return (
    <>
      {!selected && (
        <>
          <PageHeading
            title="Nhân viên"
            description="Hồ sơ nhân sự vận hành, khu vực phụ trách và lịch làm việc."
            actions={
              <Link className="k-btn" to={managerPath('shifts')}>
                Xem lịch ca làm
              </Link>
            }
          />
          <WorkspaceSummary page="employees" />
          <Panel
            title="Danh sách nhân viên"
            aside={<span className="m-muted">{rows.length} nhân viên</span>}
          >
            <div className="m-toolbar">
              <Search value={query} onChange={setQuery} placeholder="Tìm tên, mã, số điện thoại…" />
              <Filter
                label="Bộ phận"
                value={department}
                onChange={setDepartment}
                options={[
                  { value: '', label: 'Tất cả bộ phận' },
                  ...Object.entries(DEPARTMENT).map(([value, label]) => ({ value, label })),
                ]}
              />
            </div>
            <DataTable
              headers={[
                'Nhân viên',
                'Bộ phận',
                'Vai trò nghiệp vụ',
                'Trạng thái',
                'Lịch hôm nay',
                'Khu vực',
                '',
              ]}
              empty={!rows.length}
              count={rows.length}
            >
              {rows.map((e) => (
                <tr key={e.id}>
                  <td>
                    <div className="m-person">
                      <span className="m-avatar m-avatar--small">
                        {e.name
                          .split(' ')
                          .slice(-2)
                          .map((n) => n[0])
                          .join('')}
                      </span>
                      <div>
                        <strong>{e.name}</strong>
                        {e.email && <small>{e.email}</small>}
                        {e.phone && <small>{e.phone}</small>}
                      </div>
                    </div>
                  </td>
                  <td>{DEPARTMENT[e.department]}</td>
                  <td>{e.position}</td>
                  <td>
                    <Status value={e.status} />
                  </td>
                  <td>
                    {shiftsOf(e.id)
                      .map((s) => s.name)
                      .join(', ') || 'Chưa phân ca'}
                  </td>
                  <td>{areaName(e)}</td>
                  <td>
                    <Link className="m-row-action" to={managerPath('employees', e.id)}>
                      Chi tiết
                    </Link>
                  </td>
                </tr>
              ))}
            </DataTable>
          </Panel>
        </>
      )}
      {selected && !employee && (
        <PageHeading
          title="Không tìm thấy nhân viên"
          actions={
            <Link className="k-btn" to={list}>
              Về danh sách
            </Link>
          }
        />
      )}
      {employee && !editing && (
        <DetailPage
          title={employee.name}
          description={[employee.email, employee.position].filter(Boolean).join(' · ')}
          entityId={employee.id}
          back={list}
          actions={
            canEdit ? (
              <Link
                className="k-btn k-btn--primary"
                to={managerActionPath('employees', 'assign', employee.id)}
              >
                Phân công khu vực
              </Link>
            ) : undefined
          }
        >
          <Facts
            items={[
              ['Số điện thoại', employee.phone || 'Chưa có'],
              ['Bộ phận', DEPARTMENT[employee.department]],
              ['Trạng thái', <Status value={employee.status} />],
              ['Khu vực', d.areas.find((a) => a.id === employee.areaId)?.name],
              [
                'Lịch hôm nay',
                shiftsOf(employee.id)
                  .map((s) => `${s.name} (${s.start}–${s.end})`)
                  .join(', ') || 'Chưa phân ca',
              ],
            ]}
          />
          <Link className="m-text-link" to={managerPath('shifts')}>
            Xem lịch làm việc
          </Link>
          <p className="m-note">
            Thông tin ở đây phục vụ phân công vận hành. Tài khoản đăng nhập và quyền hệ thống do
            Admin quản lý.
          </p>
        </DetailPage>
      )}
      {employee && editing && (
        <FormPage
          key={employee.id}
          title={`Phân công ${employee.name}`}
          initial={{ areaId: employee.areaId }}
          fields={[
            {
              key: 'areaId',
              label: 'Khu vực phụ trách',
              type: 'select',
              options: optionsOf(d.areas),
            },
          ]}
          onClose={() => navigate(managerPath('employees', employee.id), { replace: true })}
          onSubmit={async (v) => {
            const areaId = String(v.areaId ?? '')
            if (!d.areas.some((a) => a.id === areaId))
              throw new ManagerError('Chọn khu vực hợp lệ.', 'areaId')
            try {
              await execute({ type: 'employee.assign', id: employee.id, areaId })
            } catch (e) {
              throw e instanceof ApiError && e.status === 409
                ? new Error('Nhân viên đang bị khóa, không thể phân công.')
                : e
            }
          }}
        />
      )}
    </>
  )
}
