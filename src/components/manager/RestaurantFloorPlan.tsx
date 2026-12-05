import { useId, useRef, useState, type ReactNode } from 'react'
import type { RestaurantTable } from '../../api/manager/types'
import { managerActionPath } from '../../routes/managerActions'
import { Icon, Link } from './ui'
import { makeFloorPlan, placeFloorGroups, type FloorGroup } from './floorPlan'
import './restaurantFloorPlan.css'

interface RestaurantFloorPlanProps {
  groups: FloorGroup[]
  canEdit: boolean
  renderTable: (table: RestaurantTable, view: 'plan' | 'list', round?: boolean) => ReactNode
}

export function RestaurantFloorPlan({ groups, canEdit, renderTable }: RestaurantFloorPlanProps) {
  const [zoomed, setZoomed] = useState(false)
  const viewportId = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const { planned, outsidePlan } = placeFloorGroups(groups)
  const overflow = outsidePlan.flatMap((group) => group.visible)
  const rooms = [...planned].map(([zone, { area, tables, visible }]) => {
    const layout = makeFloorPlan(zone, tables)
    const visibleIds = new Set(visible.map((table) => table.id))
    overflow.push(...layout.outsidePlan.filter((table) => visibleIds.has(table.id)))
    return {
      zone,
      area,
      furniture: layout.furniture.filter(({ table }) => visibleIds.has(table.id)),
    }
  })
  return (
    <>
      <div className="m-floor-map-tools">
        <span>{zoomed ? 'Vuốt ngang để xem các khu vực.' : 'Mặt bằng nhà hàng'}</span>
        <button
          type="button"
          className="k-btn"
          aria-controls={viewportId}
          aria-pressed={zoomed}
          onClick={() => {
            setZoomed(!zoomed)
            if (zoomed) viewport.current?.scrollTo({ left: 0 })
          }}
        >
          <Icon name="search" size={15} /> {zoomed ? 'Vừa màn hình' : 'Phóng to sơ đồ'}
        </button>
      </div>
      <div
        ref={viewport}
        id={viewportId}
        className="m-floor-viewport"
        role="region"
        tabIndex={0}
        aria-label="Mặt bằng nhà hàng"
      >
        <div className="m-floor-blueprint" data-zoomed={zoomed}>
          <img
            className="m-floor-photo"
            src="/manager/restaurant-floor.webp"
            width={1657}
            height={949}
            alt=""
            draggable={false}
          />
          {rooms.map(({ zone, area, furniture }) => (
            <section key={zone} className="m-floor-map" data-zone={zone}>
              <header className="m-floor-map-label">
                <h2>
                  {area?.name}
                  {area?.active === false && <small>Tạm đóng</small>}
                </h2>
                {canEdit && area && (
                  <Link
                    to={managerActionPath('tables', 'edit-area', area.id)}
                    aria-label={`Cập nhật ${area.name}`}
                    title={`Cập nhật ${area.name}`}
                  >
                    <Icon name="edit" size={15} />
                  </Link>
                )}
              </header>
              <ul className="m-floor-map-tables">
                {furniture.map(({ table, row, column, round }) => (
                  <li key={table.id} style={{ gridColumn: `${column} / span 4`, gridRow: row }}>
                    {renderTable(table, 'plan', round)}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      {overflow.length > 0 && (
        <section className="m-floor-room">
          <header>
            <h2>Bàn chưa có vị trí trên sơ đồ</h2>
            <p>{overflow.length} bàn</p>
          </header>
          <ul className="m-floor-list">
            {overflow.map((table) => (
              <li key={table.id}>{renderTable(table, 'list')}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
