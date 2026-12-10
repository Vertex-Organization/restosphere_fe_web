import { useState } from 'react'
import { time } from '../../api/manager/dates'
import { employeeName, reservationTableIds, reservationTables } from '../../api/manager/selectors'
import { useManagerUser } from '../../api/manager/auth'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { managerActionPath } from '../../routes/managerActions'
import { managerPath, navigate, useManagerUrl } from '../../routes/managerRouter'
import { TableWorkspace } from '../../components/manager/TableWorkspace'
import {
  initialTableWorkspace,
  type TableWorkspaceState,
} from '../../components/manager/tableWorkspaceData'
import {
  Button,
  DetailPage,
  Facts,
  FormPage,
  Link,
  PageHeading,
  Status,
} from '../../components/manager/ui'
import { optionsOf } from '../../api/manager/labels'
import { ManagerError } from '../../api/manager/rules'
import { ApiError } from '../../api/client'

// Same cap as AreaServiceImpl.MAX_AREAS.
const MAX_AREAS = 3

export default function TablesPage({ selectedId }: { selectedId: string }) {
  const { data: d, execute } = useManagerData()
  const user = useManagerUser()!
  const [workspace, setWorkspace] = useState<TableWorkspaceState>(initialTableWorkspace)
  const { params } = useManagerUrl()
  const action = params.get('action')
  const canEdit = user.permissions.includes('tables.edit')
  if (!d) return null
  const areaId = d.areas.some((area) => area.id === workspace.areaId) ? workspace.areaId : ''
  const areaToEdit = d.areas.find((a) => a.id === selectedId)
  const table = d.tables.find((t) => t.id === selectedId)
  const session = d.sessions.find((s) => s.id === table?.sessionId)
  const bookings = d.reservations.filter((r) => reservationTableIds(r).includes(selectedId))
  const canChangeTable =
    canEdit &&
    table &&
    !session &&
    !table.sessionId &&
    table.status !== 'CLEANING' &&
    !table.hasActiveReservation
  const canDeleteArea = areaToEdit && !d.tables.some((t) => t.areaId === areaToEdit.id)
  const editArea = action === 'edit-area' && canEdit && areaToEdit
  const deleteArea = action === 'delete-area' && canEdit && canDeleteArea
  const editTable = action === 'edit' && canChangeTable
  const deleteTable = action === 'delete' && canChangeTable
  const createArea = action === 'new-area' && canEdit && d.areas.length < MAX_AREAS
  const createTable = action === 'new' && canEdit && d.areas.length > 0
  const list = managerPath('tables')
  const close = () => navigate(list, { replace: true })
  return (
    <>
      {!selectedId && !action && (
        <>
          <PageHeading
            title="Bàn & khu vực"
            actions={
              <>
                <Link className="k-btn" to={managerPath('reservations')}>
                  Xem lịch đặt bàn
                </Link>
                {canEdit && (
                  <>
                    {d.areas.length < MAX_AREAS && (
                      <Link className="k-btn" to={managerActionPath('tables', 'new-area')}>
                        Thêm khu vực
                      </Link>
                    )}
                    {d.areas.length ? (
                      <Link
                        className="k-btn k-btn--primary"
                        to={managerActionPath('tables', 'new')}
                      >
                        Thêm bàn
                      </Link>
                    ) : (
                      <Button primary disabled>
                        Thêm bàn
                      </Button>
                    )}
                  </>
                )}
              </>
            }
          />
          <TableWorkspace
            areas={d.areas}
            tables={d.tables}
            canEdit={canEdit}
            state={{ ...workspace, areaId }}
            onChange={setWorkspace}
          />
        </>
      )}
      {!editArea &&
        !deleteArea &&
        !editTable &&
        !deleteTable &&
        !createArea &&
        !createTable &&
        ((selectedId && !table) || !!action) && (
          <PageHeading
            title="Không thể mở tác vụ"
            actions={
              <Link className="k-btn" to={list}>
                Về bàn & khu vực
              </Link>
            }
          />
        )}
      {editArea && (
        <FormPage
          key={areaToEdit.id}
          title={`Khu vực ${areaToEdit.name}`}
          description="Khu tạm đóng không nhận đặt bàn hoặc xếp bàn mới. Dữ liệu hiện có được giữ nguyên."
          initial={{
            name: areaToEdit.name,
            active: areaToEdit.active,
            sortOrder: String(areaToEdit.sortOrder),
          }}
          fields={[
            { key: 'name', label: 'Tên khu vực', type: 'text' },
            { key: 'active', label: 'Đang hoạt động', type: 'checkbox' },
            { key: 'sortOrder', label: 'Thứ tự hiển thị', type: 'number' },
          ]}
          extra={
            <div className="m-danger-zone">
              {canDeleteArea ? (
                <Link
                  className="k-btn"
                  to={managerActionPath('tables', 'delete-area', areaToEdit.id)}
                >
                  Xóa khu vực
                </Link>
              ) : (
                <small>Chuyển hoặc xóa hết bàn trong khu trước khi xóa khu.</small>
              )}
            </div>
          }
          onClose={close}
          onSubmit={async (v) => {
            const sortOrder = v.sortOrder === '' ? NaN : Number(v.sortOrder)
            if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 2147483647)
              throw new ManagerError('Thứ tự phải là số nguyên từ 0 đến 2147483647.', 'sortOrder')
            const name = String(v.name ?? '').trim()
            if (!name || name.length > 100)
              throw new ManagerError('Tên khu vực từ 1 đến 100 ký tự.', 'name')
            await execute({
              type: 'area.update',
              area: { ...areaToEdit, name, active: !!v.active, sortOrder },
            })
          }}
        />
      )}
      {deleteArea && areaToEdit && (
        <FormPage
          title={`Xóa khu vực ${areaToEdit.name}`}
          description="Chỉ xóa được khu vực đã chuyển hết bàn."
          submitLabel="Xóa khu vực"
          initial={{}}
          fields={[]}
          onClose={close}
          onSubmit={async () => {
            await execute({ type: 'area.delete', id: areaToEdit.id })
          }}
        />
      )}
      {table && !action && (
        <DetailPage
          title={`Bàn ${table.code}`}
          description={d.areas.find((a) => a.id === table.areaId)?.name}
          entityId={table.id}
          back={list}
          actions={
            canChangeTable ? (
              <>
                <Link className="k-btn" to={managerActionPath('tables', 'edit', table.id)}>
                  Cập nhật bố trí
                </Link>
                <Link className="k-btn" to={managerActionPath('tables', 'delete', table.id)}>
                  Xóa bàn
                </Link>
              </>
            ) : undefined
          }
        >
          <Facts
            items={[
              ['Số ghế', table.seats],
              ['Trạng thái', <Status value={table.status} />],
              ['Phiên phục vụ', session ? 'Đang phục vụ' : 'Không có'],
              ['Nhân viên', session ? employeeName(d, session.waiterId) : '—'],
              ['Khách tại bàn', session?.guests ?? '—'],
              ['Bắt đầu', session ? time(session.startedAt) : '—'],
            ]}
          />
          {table.hasActiveReservation && user.permissions.includes('tables.edit') && (
            <p className="m-muted">Bàn còn lịch giữ, hãy xử lý đặt bàn trước khi đổi bố trí.</p>
          )}
          {session && (
            <Link className="m-text-link" to={managerPath('orders')}>
              Xem đơn hàng đang phục vụ
            </Link>
          )}
          <div className="m-detail-block">
            <h3>Lịch giữ bàn</h3>
            {bookings.length ? (
              bookings.map((r) => (
                <Link className="m-booking-line" key={r.id} to={managerPath('reservations', r.id)}>
                  {time(r.at)}–{time(r.until)} · {r.customer}
                  {reservationTableIds(r).length > 1 && ` · ghép ${reservationTables(d, r)}`}
                  <Status value={r.status} />
                </Link>
              ))
            ) : (
              <p className="m-muted">Chưa có lịch đặt liên quan.</p>
            )}
          </div>
        </DetailPage>
      )}
      {table && editTable && (
        <FormPage
          key={table.id}
          title={`Bố trí bàn ${table.code}`}
          description="Bàn có phiên phục vụ hoặc lịch giữ phải được xử lý theo quy trình trước khi đổi bố trí."
          initial={{
            code: table.code,
            seats: String(table.seats),
            areaId: table.areaId,
            inactive: table.status === 'OUT_OF_SERVICE',
          }}
          fields={[
            { key: 'code', label: 'Mã bàn', type: 'text' },
            { key: 'seats', label: 'Số ghế', type: 'number' },
            { key: 'areaId', label: 'Khu vực', type: 'select', options: optionsOf(d.areas) },
            { key: 'inactive', label: 'Tạm ngưng sử dụng bàn', type: 'checkbox' },
          ]}
          onClose={() => navigate(managerPath('tables', table.id), { replace: true })}
          onSubmit={async (v) => {
            const seats = v.seats === '' ? NaN : Number(v.seats)
            const areaId = String(v.areaId ?? '')
            const code = String(v.code ?? '').trim()
            if (!code || code.length > 30)
              throw new ManagerError('Mã bàn từ 1 đến 30 ký tự.', 'code')
            if (!Number.isInteger(seats) || seats < 1 || seats > 20)
              throw new ManagerError('Số ghế phải là số nguyên từ 1 đến 20.', 'seats')
            if (!areaId) throw new ManagerError('Chọn khu vực hợp lệ.', 'areaId')
            try {
              await execute({
                type: 'table.update',
                id: table.id,
                code,
                seats,
                areaId,
                inactive: !!v.inactive,
              })
            } catch (e) {
              throw e instanceof ApiError && e.status === 409
                ? new Error(
                    'Không thể cập nhật: mã bàn trùng, hoặc bàn đang có phiên phục vụ/lịch giữ.',
                  )
                : e
            }
          }}
        />
      )}
      {createArea && (
        <FormPage
          title="Thêm khu vực"
          description="Khu mới nhận bàn ngay khi bạn thêm bàn vào."
          submitLabel="Thêm khu vực"
          initial={{ name: '', active: true, sortOrder: String(d.areas.length + 1) }}
          fields={[
            { key: 'name', label: 'Tên khu vực', type: 'text' },
            { key: 'active', label: 'Đang hoạt động', type: 'checkbox' },
            { key: 'sortOrder', label: 'Thứ tự hiển thị', type: 'number' },
          ]}
          onClose={close}
          onSubmit={async (v) => {
            const name = String(v.name ?? '').trim()
            const sortOrder = v.sortOrder === '' ? NaN : Number(v.sortOrder)
            if (!name || name.length > 100)
              throw new ManagerError('Tên khu vực từ 1 đến 100 ký tự.', 'name')
            if (!Number.isInteger(sortOrder) || sortOrder < 0)
              throw new ManagerError('Thứ tự phải là số nguyên từ 0 trở lên.', 'sortOrder')
            await execute({ type: 'area.create', name, active: !!v.active, sortOrder })
          }}
        />
      )}
      {createTable && (
        <FormPage
          title="Thêm bàn"
          submitLabel="Thêm bàn"
          initial={{ code: '', seats: '4', areaId: areaId || d.areas[0]?.id || '' }}
          fields={[
            { key: 'code', label: 'Mã bàn (ví dụ A13)', type: 'text' },
            { key: 'seats', label: 'Số ghế', type: 'number' },
            { key: 'areaId', label: 'Khu vực', type: 'select', options: optionsOf(d.areas) },
          ]}
          onClose={close}
          onSubmit={async (v) => {
            const code = String(v.code ?? '').trim()
            const seats = v.seats === '' ? NaN : Number(v.seats)
            const areaId = String(v.areaId ?? '')
            if (!code || code.length > 30)
              throw new ManagerError('Mã bàn từ 1 đến 30 ký tự.', 'code')
            if (!Number.isInteger(seats) || seats < 1 || seats > 20)
              throw new ManagerError('Số ghế phải là số nguyên từ 1 đến 20.', 'seats')
            if (!areaId) throw new ManagerError('Chọn khu vực hợp lệ.', 'areaId')
            try {
              await execute({ type: 'table.create', code, seats, areaId })
            } catch (e) {
              throw e instanceof ApiError && e.status === 409
                ? new Error('Mã bàn đã tồn tại hoặc khu đã đủ bàn (6 bàn, khu thứ ba 12 bàn).')
                : e
            }
          }}
        />
      )}
      {table && deleteTable && (
        <FormPage
          title={`Xóa bàn ${table.code}?`}
          description="Bàn bị xóa không thể khôi phục. Chỉ xóa được bàn không có khách, không đang dọn và không còn lịch giữ. Muốn giữ lại thì chọn tạm ngưng sử dụng."
          submitLabel="Xóa bàn"
          initial={{}}
          fields={[]}
          onClose={close}
          onSubmit={async () => {
            try {
              await execute({ type: 'table.delete', id: table.id })
            } catch (e) {
              throw e instanceof ApiError && e.status === 409
                ? new Error('Bàn đang có khách, đang dọn hoặc còn lịch giữ nên chưa xóa được.')
                : e
            }
          }}
        />
      )}
    </>
  )
}
