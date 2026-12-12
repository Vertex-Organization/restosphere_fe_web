import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { RestaurantTable } from '../../api/manager/types'
import { managerActionPath } from '../../routes/managerActions'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { Icon, Link } from './ui'
import type { FloorGroup } from './floorPlan'
import { draftFrom } from './floorLayout'
import { DEFAULT_FLOOR_IMAGE, FloorPlanEditor } from './FloorPlanEditor'
import './restaurantFloorPlan.css'
import './floorPlanEditor.css'

interface RestaurantFloorPlanProps {
  groups: FloorGroup[]
  canEdit: boolean
  renderTable: (table: RestaurantTable, view: 'plan' | 'list', round?: boolean) => ReactNode
}

export function RestaurantFloorPlan({ groups, canEdit, renderTable }: RestaurantFloorPlanProps) {
  const { data } = useManagerData()
  const [zoomed, setZoomed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [session, setSession] = useState(0)
  const [ratio, setRatio] = useState(1657 / 949)
  const viewportId = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const areas = useMemo(() => groups.flatMap((group) => (group.area ? [group.area] : [])), [groups])
  const tables = useMemo(() => groups.flatMap((group) => group.tables), [groups])
  const layout = useMemo(() => draftFrom(areas, tables), [areas, tables])
  const imageUrl = data?.floorPlanUrl || DEFAULT_FLOOR_IMAGE
  const visible = new Set(groups.flatMap((group) => group.visible.map((table) => table.id)))
  const byId = new Map(tables.map((table) => [table.id, table]))

  if (editing && canEdit)
    return (
      <FloorPlanEditor
        key={session}
        areas={areas}
        tables={tables}
        imageUrl={imageUrl}
        onExit={() => setEditing(false)}
        onSaved={() => setSession((n) => n + 1)}
      />
    )

  return (
    <>
      {canEdit && (
        <div className="m-floor-position-tools">
          <button type="button" className="k-btn" onClick={() => setEditing(true)}>
            <Icon name="edit" size={15} /> Chỉnh sửa mặt bằng
          </button>
          <span>Kéo thả bàn, đổi kích thước, xoay, thêm bàn và chỉnh khu vực.</span>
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
        <div
          className="m-floor-blueprint m-fp-view"
          data-zoomed={zoomed}
          style={{ aspectRatio: `${ratio}` }}
        >
          <img
            className="m-floor-photo"
            src={imageUrl}
            alt=""
            draggable={false}
            onLoad={(event) => {
              const img = event.currentTarget
              if (img.naturalWidth && img.naturalHeight)
                setRatio(img.naturalWidth / img.naturalHeight)
            }}
          />
          {layout.areas.map((area) => (
            <header
              key={area.id}
              className="m-floor-map-label m-fp-view-label"
              style={{ left: `${area.x}%`, top: `${area.y}%` }}
            >
              <h2>
                {area.name}
                {!area.active && <small>Tạm đóng</small>}
              </h2>
              {canEdit && (
                <Link
                  to={managerActionPath('tables', 'edit-area', area.id)}
                  aria-label={`Cập nhật ${area.name}`}
                  title={`Cập nhật ${area.name}`}
                >
                  <Icon name="edit" size={15} />
                </Link>
              )}
            </header>
          ))}
          <ul className="m-fp-view-tables">
            {layout.tables.map((placed) => {
              const table = placed.id ? byId.get(placed.id) : undefined
              if (!table || !visible.has(table.id)) return null
              return (
                <li
                  key={placed.key}
                  className="m-fp-view-slot"
                  data-shape={placed.shape}
                  style={{
                    left: `${placed.x}%`,
                    top: `${placed.y}%`,
                    width: `${placed.w}%`,
                    height: `${placed.h}%`,
                    transform: `translate(-50%, -50%) rotate(${placed.rotation}deg)`,
                  }}
                >
                  {renderTable(table, 'plan', placed.shape === 'ROUND')}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </>
  )
}
