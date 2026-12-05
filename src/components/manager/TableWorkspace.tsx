import { STATUS } from '../../api/manager/labels'
import type { Area, RestaurantTable } from '../../api/manager/types'
import { managerActionPath } from '../../routes/managerActions'
import { managerPath } from '../../routes/managerRouter'
import { Empty, Icon, Link, Status } from './ui'
import { RestaurantFloorPlan } from './RestaurantFloorPlan'
import {
  TABLE_STATUSES,
  groupWorkspaceTables,
  initialTableWorkspace,
  type TableWorkspaceState,
} from './tableWorkspaceData'
import './tableWorkspace.css'

interface TableWorkspaceProps {
  areas: Area[]
  tables: RestaurantTable[]
  canEdit: boolean
  state: TableWorkspaceState
  onChange: (state: TableWorkspaceState) => void
}

export function TableWorkspace({ areas, tables, canEdit, state, onChange }: TableWorkspaceProps) {
  const { view, query, status, areaId: selectedArea } = state
  const groups = groupWorkspaceTables(areas, tables, { areaId: selectedArea, status, query })
  const textFilter = Boolean(query.trim() || status)
  const hasFilters = Boolean(textFilter || selectedArea)
  const visibleCount = groups.reduce((count, group) => count + group.visible.length, 0)
  const shownGroups = groups.filter((group) => {
    if (selectedArea) return group.area?.id === selectedArea
    return group.visible.length > 0 || !textFilter
  })
  const changeArea = (areaId: string) => onChange({ ...state, areaId })
  const reset = () => onChange({ ...initialTableWorkspace, view })

  return (
    <div className="m-table-workspace">
      <section className="m-floor-controls" aria-label="Hiển thị bàn">
        <div className="m-floor-mode" aria-label="Chế độ xem" role="group">
          <button
            type="button"
            aria-pressed={view === 'plan'}
            onClick={() => onChange({ ...state, view: 'plan' })}
          >
            <Icon name="board" size={16} /> Sơ đồ khu vực
          </button>
          <button
            type="button"
            aria-pressed={view === 'list'}
            onClick={() => onChange({ ...state, view: 'list' })}
          >
            <Icon name="list" size={17} /> Danh sách
          </button>
        </div>
        <div className="m-floor-filters" aria-label="Lọc bàn" role="group">
          <label className="m-floor-search">
            <Icon name="search" size={17} />
            <span className="k-visually-hidden">Tìm theo mã bàn</span>
            <input
              type="search"
              placeholder="Tìm mã bàn…"
              value={query}
              onChange={(event) => onChange({ ...state, query: event.target.value })}
            />
          </label>
          <select
            className="k-select"
            aria-label="Khu vực"
            value={selectedArea}
            onChange={(event) => changeArea(event.target.value)}
          >
            <option value="">Tất cả khu vực</option>
            {groups.map(
              ({ area }) =>
                area && (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ),
            )}
          </select>
          <select
            className="k-select"
            aria-label="Trạng thái bàn"
            value={status}
            onChange={(event) => onChange({ ...state, status: event.target.value })}
          >
            <option value="">Tất cả trạng thái</option>
            {TABLE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS[value][0]}
              </option>
            ))}
          </select>
        </div>
      </section>

      <div className="m-floor-context">
        <div>
          <p aria-live="polite">
            {hasFilters ? `${visibleCount} / ${tables.length} bàn` : `${tables.length} bàn`}
          </p>
          {hasFilters && (
            <button className="m-floor-reset" type="button" onClick={reset}>
              Xóa bộ lọc
            </button>
          )}
        </div>
        <ul className="m-floor-legend" aria-label="Chú thích trạng thái">
          {TABLE_STATUSES.map((value) => (
            <li data-table-status={value} key={value}>
              <span className="m-floor-dot" />
              {STATUS[value][0]}
            </li>
          ))}
        </ul>
      </div>

      {view === 'plan' && groups.length > 0 ? (
        <>
          <RestaurantFloorPlan
            groups={groups}
            canEdit={canEdit}
            renderTable={(table, view, round) => (
              <TableLink table={table} view={view} round={round} />
            )}
          />
          {hasFilters && visibleCount === 0 && (
            <p className="m-floor-no-results" role="status">
              Không tìm thấy bàn theo bộ lọc.
            </p>
          )}
        </>
      ) : shownGroups.length > 0 ? (
        <div className="m-floor-rooms">
          {shownGroups.map(({ area, tables, visible }) => (
            <section className="m-floor-room" key={area?.id ?? 'unassigned'}>
              <header>
                <div>
                  <h2>{area?.name ?? 'Chưa rõ khu vực'}</h2>
                  <p>
                    {visible.length === tables.length
                      ? `${tables.length} bàn`
                      : `${visible.length} / ${tables.length} bàn`}
                    {area?.active === false && ' · Tạm đóng'}
                  </p>
                </div>
                {canEdit && area && (
                  <Link
                    className="m-floor-edit"
                    to={managerActionPath('tables', 'edit-area', area.id)}
                  >
                    <Icon name="edit" size={15} /> Cập nhật khu vực
                  </Link>
                )}
              </header>
              {visible.length > 0 ? (
                <ul className="m-floor-list">
                  {visible.map((table) => (
                    <li key={table.id}>
                      <TableLink table={table} view="list" />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>
                  {tables.length
                    ? 'Không có bàn phù hợp trong khu vực này.'
                    : 'Khu vực này chưa có bàn.'}
                </Empty>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="m-floor-empty">
          <Empty>
            {hasFilters ? 'Không tìm thấy bàn theo bộ lọc.' : 'Chưa có bàn hoặc khu vực.'}
          </Empty>
        </div>
      )}

      {groups.some((group) => group.area) && (
        <div className="m-floor-summary" role="group" aria-label="Chọn khu vực xem bàn">
          <button type="button" aria-pressed={!selectedArea} onClick={() => changeArea('')}>
            <span>Tất cả khu vực</span>
            <strong>{tables.length} bàn</strong>
          </button>
          {groups.map(
            ({ area, tables }) =>
              area && (
                <button
                  type="button"
                  key={area.id}
                  aria-pressed={selectedArea === area.id}
                  onClick={() => changeArea(area.id)}
                >
                  <span>{area.name}</span>
                  <strong>{tables.length} bàn</strong>
                </button>
              ),
          )}
        </div>
      )}
    </div>
  )
}

function TableLink({
  table,
  view,
  round,
}: {
  table: RestaurantTable
  view: 'plan' | 'list'
  round?: boolean
}) {
  const status = STATUS[table.status]?.[0] ?? table.status
  const held = table.hasActiveReservation
  const seats = `${table.seats} ghế`
  const label = `Bàn ${table.code}, ${seats}, ${status}${held ? ', có lịch giữ' : ''}`
  const path = managerPath('tables', table.id)
  if (view === 'list') {
    return (
      <Link className="m-floor-row" to={path} aria-label={label}>
        <span className="m-floor-row-id">
          <strong>{table.code}</strong>
          {held && <small>Có lịch giữ</small>}
        </span>
        <span>{seats}</span>
        <Status value={table.status} />
        <Icon name="chevronRight" size={16} />
      </Link>
    )
  }

  return (
    <Link
      className="m-floor-table"
      to={path}
      aria-label={label}
      title={label}
      data-table-status={table.status}
      data-round={round || undefined}
    >
      <span className="m-floor-furniture">
        <span className="m-floor-chairs" aria-hidden="true">
          <i />
          {table.seats >= 4 && <i />}
          {table.seats >= 6 && <i />}
        </span>
        <span className="m-floor-surface">
          <strong>{table.code}</strong>
          <small>{seats}</small>
        </span>
        <span className="m-floor-chairs" aria-hidden="true">
          {table.seats >= 2 && <i />}
          {table.seats >= 3 && <i />}
          {table.seats >= 5 && <i />}
        </span>
      </span>
      {held && (
        <span className="m-floor-held">
          <Icon name="clock" size={12} />
        </span>
      )}
    </Link>
  )
}
