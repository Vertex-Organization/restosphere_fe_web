import { useId, useRef, useState, type ReactNode } from 'react'
import type { RestaurantTable } from '../../api/manager/types'
import { managerActionPath } from '../../routes/managerActions'
import { Icon, Link } from './ui'
import { makeFloorPlan, placeFloorGroups, referenceSlots, type FloorGroup } from './floorPlan'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import './restaurantFloorPlan.css'

interface RestaurantFloorPlanProps {
  groups: FloorGroup[]
  canEdit: boolean
  renderTable: (table: RestaurantTable, view: 'plan' | 'list', round?: boolean) => ReactNode
}

export function RestaurantFloorPlan({ groups, canEdit, renderTable }: RestaurantFloorPlanProps) {
  const [zoomed, setZoomed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const suppressClick = useRef(false)
  const dragging = useRef<{ id: string; x: number; y: number } | null>(null)
  const { execute } = useManagerData()
  const move = async (id: string, areaId: string, floorSlot: number) => {
    if (!id || saving) return
    setSaving(true)
    setError('')
    try {
      await execute({ type: 'table.move', id, areaId, floorSlot })
      setSelected('')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Không thể lưu vị trí bàn.')
    } finally {
      setSaving(false)
    }
  }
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
      {canEdit && (
        <div className="m-floor-position-tools">
          <button
            type="button"
            className="k-btn"
            aria-pressed={editing}
            disabled={saving}
            onClick={() => {
              setEditing(!editing)
              setSelected('')
              setError('')
            }}
          >
            {editing ? 'Xong' : 'Sắp xếp vị trí bàn'}
          </button>
          {editing && (
            <span>Chọn bàn rồi chọn vị trí, hoặc kéo thả. Vị trí có bàn sẽ đổi chỗ.</span>
          )}
          <span role="status">
            {saving ? 'Đang lưu…' : selected ? 'Đã chọn bàn. Chọn vị trí đích.' : ''}
          </span>
          {error && <span role="alert">{error}</span>}
        </div>
      )}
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
        <div className="m-floor-blueprint" data-zoomed={zoomed || editing}>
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
                {editing && area
                  ? referenceSlots[zone].map(({ row, column }, slot) => {
                      const table = groups
                        .find((g) => g.area?.id === area.id)
                        ?.tables.find((t) => t.floorSlot === slot)
                      return (
                        <li
                          key={slot}
                          style={{
                            gridColumn: `${column} / span ${zone === 'H' ? 3 : 6}`,
                            gridRow: row,
                          }}
                        >
                          <button
                            type="button"
                            className="m-floor-position"
                            data-area-id={area.id}
                            data-slot={slot}
                            disabled={saving}
                            aria-pressed={!!table && selected === table.id}
                            aria-label={`${area.name}, vị trí ${slot + 1}${table ? `, bàn ${table.code}` : ', trống'}`}
                            onPointerDown={(event) => {
                              if (!table || event.button !== 0) return
                              suppressClick.current = false
                              dragging.current = {
                                id: table.id,
                                x: event.clientX,
                                y: event.clientY,
                              }
                              event.currentTarget.setPointerCapture(event.pointerId)
                            }}
                            onPointerCancel={() => {
                              dragging.current = null
                            }}
                            onPointerUp={(event) => {
                              const source = dragging.current
                              dragging.current = null
                              if (
                                !source ||
                                Math.hypot(event.clientX - source.x, event.clientY - source.y) < 8
                              )
                                return
                              suppressClick.current = true
                              const target = document
                                .elementFromPoint(event.clientX, event.clientY)
                                ?.closest<HTMLElement>('[data-slot]')
                              if (target?.dataset.areaId)
                                void move(
                                  source.id,
                                  target.dataset.areaId,
                                  Number(target.dataset.slot),
                                )
                            }}
                            onClick={() => {
                              if (suppressClick.current) {
                                suppressClick.current = false
                                return
                              }
                              if (selected) void move(selected, area.id, slot)
                              else if (table) setSelected(table.id)
                            }}
                          >
                            {table ? table.code : `Vị trí ${slot + 1}`}
                          </button>
                        </li>
                      )
                    })
                  : furniture.map(({ table, row, column, round }) => (
                      <li
                        key={table.id}
                        style={{
                          gridColumn: `${column} / span ${zone === 'H' ? 3 : 6}`,
                          gridRow: row,
                        }}
                      >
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
