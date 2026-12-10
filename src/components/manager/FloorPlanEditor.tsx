import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent } from 'react'
import type { Area, RestaurantTable } from '../../api/manager/types'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { ApiError } from '../../api/client'
import {
  addTable,
  changeCount,
  commit,
  draftError,
  draftFrom,
  duplicateTables,
  historyOf,
  keepOnPlan,
  MAX_SEATS,
  mergeAreas,
  moveArea,
  moveTables,
  normalizeRotation,
  redo,
  removeTables,
  resizeArea,
  resizeTable,
  savePayload,
  TABLE_TEMPLATES,
  undo,
  updateTables,
  type DraftTable,
  type FloorDraft,
  type History,
  type TableTemplate,
} from './floorLayout'
import { Icon } from './ui'

/** Same as AreaServiceImpl.MAX_AREAS: one area per physical zone. */
const MAX_AREAS = 3
export const DEFAULT_FLOOR_IMAGE = '/manager/restaurant-floor.webp'
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const GRID = 1
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]

type Drag =
  | { kind: 'tables'; keys: Set<string>; start: Point; origin: FloorDraft; moved: boolean }
  | { kind: 'area'; id: string; start: Point; origin: FloorDraft; moved: boolean }
  | { kind: 'area-size'; id: string; origin: FloorDraft }
  | { kind: 'table-size'; key: string; origin: FloorDraft }
  | { kind: 'rotate'; key: string; origin: FloorDraft }
  | { kind: 'marquee'; start: Point; add: boolean }
  | { kind: 'pan'; x: number; y: number; left: number; top: number }
  | { kind: 'palette'; template: TableTemplate }

interface Point {
  x: number
  y: number
}

function readBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

const editable = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('input, textarea, select, [contenteditable]')

const message = (reason: unknown, fallback: string) =>
  reason instanceof ApiError && reason.status === 0
    ? 'Không kết nối được máy chủ.'
    : reason instanceof Error
      ? reason.message
      : fallback

interface FloorPlanEditorProps {
  areas: Area[]
  tables: RestaurantTable[]
  imageUrl: string
  onExit: () => void
}

/**
 * Free-form floor plan editor. Every gesture edits a local draft with undo/redo; nothing reaches
 * the server until "Lưu mặt bằng", which sends one all-or-nothing request.
 */
export function FloorPlanEditor({ areas, tables, imageUrl, onExit }: FloorPlanEditorProps) {
  const { execute } = useManagerData()
  const fresh = useMemo(() => draftFrom(areas, tables), [areas, tables])
  const [base, setBase] = useState(fresh)
  const [history, setHistory] = useState<History>(() => historyOf(fresh))
  const [live, setLiveState] = useState<FloorDraft | null>(null)
  const liveRef = useRef<FloorDraft | null>(null)
  const setLive = (next: FloorDraft | null) => {
    liveRef.current = next
    setLiveState(next)
  }
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [selectedArea, setSelectedArea] = useState('')
  const [renaming, setRenaming] = useState('')
  const [marquee, setMarquee] = useState<{ a: Point; b: Point } | null>(null)
  const [ghost, setGhost] = useState<{ x: number; y: number; label: string } | null>(null)
  const [snap, setSnap] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [ratio, setRatio] = useState(1657 / 949)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [newArea, setNewArea] = useState('')
  const canvas = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const spaceDown = useRef(false)

  // Areas added or removed (also by another manager) join the draft without losing edits.
  const present = useMemo(() => mergeAreas(history.present, fresh), [history.present, fresh])
  const baseNow = useMemo(() => mergeAreas(base, fresh), [base, fresh])
  const draft = live ?? present
  const payload = useMemo(() => savePayload(baseNow, present), [baseNow, present])
  const changes = changeCount(payload)
  const dirty = changes > 0
  const step = snap ? GRID : 0
  const single = selected.size === 1 ? draft.tables.find((t) => selected.has(t.key)) : undefined
  const area = draft.areas.find((a) => a.id === selectedArea)

  // Unsaved changes: warn on reload/close and on links that leave the editor.
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    const leave = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!link || link.closest('.m-fp-editor')) return
      if (!window.confirm('Mặt bằng còn thay đổi chưa lưu. Rời trang và bỏ các thay đổi?')) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    window.addEventListener('beforeunload', beforeUnload)
    document.addEventListener('click', leave, true)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      document.removeEventListener('click', leave, true)
    }
  }, [dirty])

  const apply = (next: FloorDraft) => setHistory((current) => commit(current, next))
  const say = (text: string) => {
    setNotice(text)
    setError('')
  }
  const select = (keys: string[]) => {
    setSelected(new Set(keys))
    setSelectedArea('')
  }

  const point = (clientX: number, clientY: number): Point | null => {
    const rect = canvas.current?.getBoundingClientRect()
    if (!rect || !rect.width || !rect.height) return null
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    }
  }
  const inside = (p: Point | null): p is Point =>
    !!p && p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100

  const removeSelected = () => {
    if (!selected.size) return
    const { draft: next, kept } = removeTables(present, selected)
    apply(next)
    // Busy tables stay selected so the manager sees which ones were kept.
    setSelected(new Set(next.tables.filter((t) => selected.has(t.key)).map((t) => t.key)))
    if (kept.length)
      setError(`Không xóa được bàn đang phục vụ hoặc còn lịch giữ: ${kept.join(', ')}.`)
    else say('Đã xóa bàn khỏi mặt bằng. Nhấn Lưu để áp dụng.')
  }
  const duplicateSelected = () => {
    if (!selected.size) return
    const result = duplicateTables(present, selected)
    apply(result.draft)
    select(result.keys)
    if (result.keys.length < selected.size)
      setError('Một số bàn không nhân bản được vì khu đã đủ bàn (tối đa 6 bàn, khu lớn 12 bàn).')
  }
  const nudge = (dx: number, dy: number) => apply(moveTables(present, selected, dx, dy, 0))

  // Keyboard: undo/redo, arrows, delete, duplicate, escape; space pans.
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === ' ' && !editable(event.target)) spaceDown.current = true
      if (editable(event.target) || drag.current) return
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (mod && key === 'z' && !event.shiftKey) setHistory(undo)
      else if (mod && (key === 'y' || (key === 'z' && event.shiftKey))) setHistory(redo)
      else if (mod && key === 'd') duplicateSelected()
      else if (event.key === 'Delete' || event.key === 'Backspace') removeSelected()
      else if (event.key === 'Escape') {
        select([])
        setRenaming('')
      } else if (event.key.startsWith('Arrow') && selected.size) {
        const amount = event.shiftKey ? 2 : snap ? GRID / 2 : 0.1
        const [dx, dy] = {
          ArrowLeft: [-amount, 0],
          ArrowRight: [amount, 0],
          ArrowUp: [0, -amount],
          ArrowDown: [0, amount],
        }[event.key] ?? [0, 0]
        nudge(dx, dy)
      } else return
      event.preventDefault()
    }
    const keyup = (event: KeyboardEvent) => {
      if (event.key === ' ') spaceDown.current = false
    }
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    return () => {
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
    }
  })

  const track = (next: Drag) => {
    drag.current = next
    const move = (event: globalThis.PointerEvent) => onMove(event)
    const up = (event: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      onUp(event)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const onMove = (event: globalThis.PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (d.kind === 'pan') {
      viewport.current?.scrollTo({
        left: d.left - (event.clientX - d.x),
        top: d.top - (event.clientY - d.y),
      })
      return
    }
    if (d.kind === 'palette') {
      setGhost({ x: event.clientX, y: event.clientY, label: d.template.label })
      return
    }
    const p = point(event.clientX, event.clientY)
    if (!p) return
    if (d.kind === 'marquee') {
      setMarquee({ a: d.start, b: p })
    } else if (d.kind === 'tables') {
      const dx = p.x - d.start.x
      const dy = p.y - d.start.y
      if (!d.moved && Math.hypot(dx, dy) < 0.4) return
      d.moved = true
      setLive(moveTables(d.origin, d.keys, dx, dy, step))
    } else if (d.kind === 'area') {
      const dx = p.x - d.start.x
      const dy = p.y - d.start.y
      if (!d.moved && Math.hypot(dx, dy) < 0.4) return
      d.moved = true
      setLive(moveArea(d.origin, d.id, dx, dy, step))
    } else if (d.kind === 'area-size') {
      const a = d.origin.areas.find((x) => x.id === d.id)
      if (a) setLive(resizeArea(d.origin, d.id, p.x - a.x, p.y - a.y, step))
    } else {
      const rect = canvas.current!.getBoundingClientRect()
      const t = d.origin.tables.find((x) => x.key === d.key)
      if (!t) return
      // Work in pixels so rotation is true on a non-square plan.
      const cx = (t.x / 100) * rect.width
      const cy = (t.y / 100) * rect.height
      const px = (p.x / 100) * rect.width - cx
      const py = (p.y / 100) * rect.height - cy
      let next: DraftTable
      if (d.kind === 'rotate') {
        const degrees = (Math.atan2(py, px) * 180) / Math.PI + 90
        next = { ...t, rotation: normalizeRotation(degrees, !snap || event.shiftKey) }
      } else {
        const angle = (-t.rotation * Math.PI) / 180
        const lx = Math.abs(px * Math.cos(angle) - py * Math.sin(angle))
        const ly = Math.abs(px * Math.sin(angle) + py * Math.cos(angle))
        let w = ((2 * lx) / rect.width) * 100
        let h = ((2 * ly) / rect.height) * 100
        if (t.shape === 'ROUND') {
          // Round tables stay circular on screen.
          const size = Math.max(lx, ly) * 2
          w = (size / rect.width) * 100
          h = (size / rect.height) * 100
        }
        next = resizeTable(t, w, h, step)
      }
      setLive(updateTables(d.origin, new Set([d.key]), () => next))
    }
  }

  const onUp = (event: globalThis.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.kind === 'palette') {
      setGhost(null)
      const p = point(event.clientX, event.clientY)
      if (!inside(p)) return
      const result = addTable(present, d.template, p.x, p.y, step)
      if (result.error) setError(result.error)
      else {
        apply(result.draft)
        select([result.key!])
        say('Đã thêm bàn. Nhấn Lưu để áp dụng.')
      }
      return
    }
    if (d.kind === 'marquee') {
      setMarquee(null)
      const p = point(event.clientX, event.clientY)
      if (!p) return
      const [x1, x2] = [Math.min(d.start.x, p.x), Math.max(d.start.x, p.x)]
      const [y1, y2] = [Math.min(d.start.y, p.y), Math.max(d.start.y, p.y)]
      const hits = present.tables
        .filter((t) => t.x >= x1 && t.x <= x2 && t.y >= y1 && t.y <= y2)
        .map((t) => t.key)
      select(d.add ? [...selected, ...hits] : hits)
      return
    }
    if (d.kind === 'pan') return
    if (liveRef.current) apply(liveRef.current)
    setLive(null)
  }

  const startCanvas = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button === 1 || (event.button === 0 && spaceDown.current)) {
      event.preventDefault()
      const el = viewport.current
      track({
        kind: 'pan',
        x: event.clientX,
        y: event.clientY,
        left: el?.scrollLeft ?? 0,
        top: el?.scrollTop ?? 0,
      })
      return
    }
    if (event.button !== 0) return
    const p = point(event.clientX, event.clientY)
    if (!p) return
    setRenaming('')
    if (!event.shiftKey) select([])
    track({ kind: 'marquee', start: p, add: event.shiftKey })
  }

  const startTable = (event: PointerEvent, table: DraftTable) => {
    if (event.button !== 0 || spaceDown.current) return
    event.stopPropagation()
    const p = point(event.clientX, event.clientY)
    if (!p) return
    let keys = selected
    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      keys = new Set(selected)
      if (keys.has(table.key)) keys.delete(table.key)
      else keys.add(table.key)
      setSelected(keys)
      setSelectedArea('')
      if (!keys.has(table.key)) return
    } else if (!selected.has(table.key)) {
      keys = new Set([table.key])
      select([table.key])
    }
    track({ kind: 'tables', keys, start: p, origin: present, moved: false })
  }

  const startArea = (event: PointerEvent, id: string) => {
    if (event.button !== 0 || spaceDown.current) return
    event.stopPropagation()
    const p = point(event.clientX, event.clientY)
    if (!p) return
    setSelected(new Set())
    setSelectedArea(id)
    track({ kind: 'area', id, start: p, origin: present, moved: false })
  }

  const startHandle = (event: PointerEvent, next: Drag) => {
    if (event.button !== 0) return
    event.stopPropagation()
    track(next)
  }

  const zoomTo = (value: number) => setZoom(Math.min(3, Math.max(0.5, value)))
  const zoomStep = (direction: 1 | -1) => {
    const index = ZOOMS.findIndex((z) => z >= zoom - 0.001)
    zoomTo(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, index + direction))] ?? 1)
  }

  const save = async () => {
    const problem = draftError(present)
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError('')
    try {
      await execute({ type: 'floorPlan.save', plan: payload })
      // The provider reloads; start the next session from what was just saved.
      setBase(present)
      setHistory(historyOf(present))
      say('Đã lưu mặt bằng.')
    } catch (reason) {
      setError(message(reason, 'Không lưu được mặt bằng.'))
    } finally {
      setBusy(false)
    }
  }

  const discard = () => {
    if (dirty && !window.confirm('Bỏ mọi thay đổi chưa lưu trên mặt bằng?')) return
    onExit()
  }

  const run = async (action: () => Promise<unknown>, done: string, fallback: string) => {
    setBusy(true)
    setError('')
    try {
      await action()
      say(done)
    } catch (reason) {
      setError(message(reason, fallback))
    } finally {
      setBusy(false)
    }
  }

  const uploadImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) return setError('Chỉ nhận ảnh PNG, JPG hoặc WebP.')
    if (file.size > 5 * 1024 * 1024) return setError('Ảnh tối đa 5 MB.')
    void run(
      async () =>
        execute({
          type: 'floorPlan.image.upload',
          contentType: file.type,
          data: await readBase64(file),
        }),
      'Đã đổi ảnh nền mặt bằng.',
      'Không tải được ảnh nền.',
    )
  }

  const createArea = () => {
    const name = newArea.trim()
    if (!name || name.length > 100) return setError('Tên khu vực từ 1 đến 100 ký tự.')
    if (draft.areas.some((a) => a.name.trim() === name))
      return setError(`Tên khu vực bị trùng: ${name}.`)
    void run(
      async () => {
        await execute({
          type: 'area.create',
          name,
          active: true,
          sortOrder: draft.areas.length + 1,
        })
        setNewArea('')
      },
      'Đã thêm khu vực. Kéo nhãn để đặt vào chỗ.',
      'Không thêm được khu vực.',
    )
  }

  const deleteArea = (id: string) => {
    const name = draft.areas.find((a) => a.id === id)?.name
    if (!window.confirm(`Xóa khu vực ${name}?`)) return
    void run(
      async () => {
        await execute({ type: 'area.delete', id })
        setSelectedArea('')
      },
      'Đã xóa khu vực.',
      'Không xóa được khu vực.',
    )
  }

  const areaName = (id: string) => draft.areas.find((a) => a.id === id)?.name ?? '—'
  const editTables = (change: (t: DraftTable) => DraftTable) =>
    apply(updateTables(present, selected, change))
  const editAreaName = (id: string, name: string) =>
    apply({
      ...present,
      areas: present.areas.map((a) => (a.id === id ? { ...a, name } : a)),
    })
  const areaTables = area ? draft.tables.filter((t) => t.areaId === area.id).length : 0
  const savedAreaTables = area ? tables.filter((t) => t.areaId === area.id).length : 0

  return (
    <div className="m-fp-editor">
      <div className="m-fp-toolbar" role="toolbar" aria-label="Công cụ mặt bằng">
        <div className="m-fp-group">
          <button
            type="button"
            className="k-btn"
            disabled={!history.past.length}
            onClick={() => setHistory(undo)}
            title="Hoàn tác (Ctrl+Z)"
          >
            ↶ Hoàn tác
          </button>
          <button
            type="button"
            className="k-btn"
            disabled={!history.future.length}
            onClick={() => setHistory(redo)}
            title="Làm lại (Ctrl+Y)"
          >
            ↷ Làm lại
          </button>
        </div>
        <label className="m-fp-check">
          <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
          Dính lưới
        </label>
        <div className="m-fp-group" aria-label="Thu phóng">
          <button type="button" className="k-btn" onClick={() => zoomStep(-1)} title="Thu nhỏ">
            −
          </button>
          <button type="button" className="k-btn" onClick={() => zoomTo(1)} title="Vừa khung">
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" className="k-btn" onClick={() => zoomStep(1)} title="Phóng to">
            +
          </button>
        </div>
        <span className="m-fp-spacer" />
        <span className="m-fp-status" role="status">
          {busy ? 'Đang lưu…' : dirty ? `${changes} thay đổi chưa lưu` : 'Không có thay đổi'}
        </span>
        <button type="button" className="k-btn" onClick={discard} disabled={busy}>
          {dirty ? 'Hủy' : 'Thoát chỉnh sửa'}
        </button>
        <button
          type="button"
          className="k-btn k-btn--primary"
          disabled={!dirty || busy}
          onClick={() => void save()}
        >
          Lưu mặt bằng
        </button>
      </div>
      {(error || notice) && (
        <p
          className={error ? 'm-fp-message m-fp-message--error' : 'm-fp-message'}
          role={error ? 'alert' : 'status'}
        >
          {error || notice}
        </p>
      )}
      <div className="m-fp-body">
        <aside className="m-fp-palette" aria-label="Mẫu bàn">
          <h3>Mẫu bàn</h3>
          <p>Kéo vào một khu vực để thêm bàn.</p>
          {TABLE_TEMPLATES.map((template) => (
            <button
              type="button"
              key={template.id}
              className="m-fp-template"
              data-shape={template.shape}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                setGhost({ x: event.clientX, y: event.clientY, label: template.label })
                track({ kind: 'palette', template })
              }}
            >
              <span className="m-fp-template-icon" aria-hidden="true" />
              {template.label}
            </button>
          ))}
          <h3>Khu vực</h3>
          {draft.areas.length >= MAX_AREAS ? (
            <p className="m-fp-note">Đã đủ {MAX_AREAS} khu vực.</p>
          ) : (
            <div className="m-fp-new-area">
              <input
                className="k-input"
                value={newArea}
                maxLength={100}
                placeholder="Tên khu mới"
                aria-label="Tên khu vực mới"
                onChange={(e) => setNewArea(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') createArea()
                }}
              />
              <button type="button" className="k-btn" disabled={busy} onClick={createArea}>
                Thêm
              </button>
            </div>
          )}
          <h3>Ảnh nền</h3>
          <label className="k-btn m-fp-upload">
            Đổi ảnh nền
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={uploadImage}
            />
          </label>
          {imageUrl !== DEFAULT_FLOOR_IMAGE && (
            <button
              type="button"
              className="k-btn"
              disabled={busy}
              onClick={() =>
                void run(
                  () => execute({ type: 'floorPlan.image.remove' }),
                  'Đã dùng lại ảnh nền mặc định.',
                  'Không đổi được ảnh nền.',
                )
              }
            >
              Dùng ảnh mặc định
            </button>
          )}
          <details className="m-fp-help">
            <summary>Phím tắt</summary>
            <ul>
              <li>Shift + bấm hoặc kéo khung: chọn nhiều bàn</li>
              <li>Mũi tên: nhích bàn (Shift: nhích xa)</li>
              <li>Ctrl+Z / Ctrl+Y: hoàn tác / làm lại</li>
              <li>Ctrl+D: nhân bản · Delete: xóa</li>
              <li>Giữ Space hoặc nút giữa chuột để kéo mặt bằng; Ctrl + lăn chuột để thu phóng</li>
              <li>Xoay có Shift: xoay tự do</li>
            </ul>
          </details>
        </aside>

        <div
          ref={viewport}
          className="m-fp-viewport"
          onWheel={(event) => {
            if (!event.ctrlKey) return
            event.preventDefault()
            zoomTo(zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1))
          }}
        >
          <div
            ref={canvas}
            className="m-fp-canvas"
            data-grid={snap || undefined}
            style={{ width: `${zoom * 100}%`, aspectRatio: `${ratio}` }}
            onPointerDown={startCanvas}
          >
            <img
              className="m-fp-image"
              src={imageUrl}
              alt=""
              draggable={false}
              onLoad={(event) => {
                const img = event.currentTarget
                if (img.naturalWidth && img.naturalHeight)
                  setRatio(img.naturalWidth / img.naturalHeight)
              }}
            />
            {draft.areas.map((a) => (
              <div
                key={a.id}
                className="m-fp-area"
                data-selected={a.id === selectedArea || undefined}
                data-inactive={!a.active || undefined}
                style={{ left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%` }}
              >
                {renaming === a.id ? (
                  <input
                    className="m-fp-area-rename"
                    autoFocus
                    value={a.name}
                    maxLength={100}
                    aria-label="Tên khu vực"
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => editAreaName(a.id, e.target.value)}
                    onBlur={() => setRenaming('')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') setRenaming('')
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="m-fp-area-label"
                    title="Kéo để di chuyển khu, bấm đúp để đổi tên"
                    onPointerDown={(e) => startArea(e, a.id)}
                    onDoubleClick={() => setRenaming(a.id)}
                  >
                    {a.name}
                    {!a.active && <small>Tạm đóng</small>}
                  </button>
                )}
                <span
                  className="m-fp-handle m-fp-handle--area"
                  title="Kéo để đổi kích thước khu"
                  onPointerDown={(e) =>
                    startHandle(e, { kind: 'area-size', id: a.id, origin: present })
                  }
                />
              </div>
            ))}
            {draft.tables.map((t) => {
              const isSelected = selected.has(t.key)
              return (
                <div
                  key={t.key}
                  className="m-fp-table"
                  data-shape={t.shape}
                  data-selected={isSelected || undefined}
                  data-busy={t.busy || undefined}
                  data-new={!t.id || undefined}
                  style={{
                    left: `${t.x}%`,
                    top: `${t.y}%`,
                    width: `${t.w}%`,
                    height: `${t.h}%`,
                    transform: `translate(-50%, -50%) rotate(${t.rotation}deg)`,
                  }}
                  title={`Bàn ${t.code}, ${t.seats} ghế, ${areaName(t.areaId)}${t.busy ? ', đang phục vụ hoặc có lịch giữ' : ''}`}
                  onPointerDown={(e) => startTable(e, t)}
                >
                  <span className="m-fp-table-surface">
                    <strong>{t.code}</strong>
                    <small>{t.seats} ghế</small>
                  </span>
                  {isSelected && selected.size === 1 && (
                    <>
                      <span
                        className="m-fp-handle m-fp-handle--rotate"
                        title="Kéo để xoay"
                        onPointerDown={(e) =>
                          startHandle(e, { kind: 'rotate', key: t.key, origin: present })
                        }
                      />
                      <span
                        className="m-fp-handle m-fp-handle--size"
                        title="Kéo để đổi kích thước"
                        onPointerDown={(e) =>
                          startHandle(e, {
                            kind: 'table-size',
                            key: t.key,
                            origin: present,
                          })
                        }
                      />
                    </>
                  )}
                </div>
              )
            })}
            {marquee && (
              <span
                className="m-fp-marquee"
                style={{
                  left: `${Math.min(marquee.a.x, marquee.b.x)}%`,
                  top: `${Math.min(marquee.a.y, marquee.b.y)}%`,
                  width: `${Math.abs(marquee.a.x - marquee.b.x)}%`,
                  height: `${Math.abs(marquee.a.y - marquee.b.y)}%`,
                }}
              />
            )}
          </div>
        </div>

        <aside className="m-fp-inspector" aria-label="Thuộc tính">
          {single ? (
            <>
              <h3>Bàn {single.code}</h3>
              {single.busy && (
                <p className="m-fp-note">
                  Bàn đang phục vụ hoặc còn lịch giữ: chỉ đổi được vị trí, kích thước và góc xoay.
                </p>
              )}
              <label>
                Mã bàn
                <input
                  className="k-input"
                  value={single.code}
                  maxLength={30}
                  disabled={single.busy}
                  onChange={(e) => editTables((t) => ({ ...t, code: e.target.value }))}
                />
              </label>
              <label>
                Số ghế
                <input
                  className="k-input"
                  type="number"
                  min={1}
                  max={MAX_SEATS}
                  value={single.seats}
                  disabled={single.busy}
                  onChange={(e) =>
                    editTables((t) => ({ ...t, seats: Math.round(Number(e.target.value)) }))
                  }
                />
              </label>
              <label>
                Khu vực
                <select
                  className="k-select"
                  value={single.areaId}
                  onChange={(e) => editTables((t) => ({ ...t, areaId: e.target.value }))}
                >
                  {draft.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="m-fp-shapes">
                <legend>Hình dạng</legend>
                {(
                  [
                    ['RECT', 'Chữ nhật'],
                    ['ROUND', 'Tròn'],
                  ] as const
                ).map(([shape, label]) => (
                  <label key={shape}>
                    <input
                      type="radio"
                      name="m-fp-shape"
                      checked={single.shape === shape}
                      onChange={() => editTables((t) => keepOnPlan({ ...t, shape }))}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <label>
                Góc xoay (độ)
                <input
                  className="k-input"
                  type="number"
                  min={0}
                  max={359}
                  step={15}
                  value={single.rotation}
                  onChange={(e) =>
                    editTables((t) => ({
                      ...t,
                      rotation: normalizeRotation(Number(e.target.value) || 0, true),
                    }))
                  }
                />
              </label>
              <div className="m-fp-actions">
                <button type="button" className="k-btn" onClick={duplicateSelected}>
                  Nhân bản
                </button>
                <button
                  type="button"
                  className="k-btn"
                  disabled={single.busy}
                  onClick={removeSelected}
                >
                  Xóa bàn
                </button>
              </div>
            </>
          ) : selected.size > 1 ? (
            <>
              <h3>Đã chọn {selected.size} bàn</h3>
              <p className="m-fp-note">Kéo một bàn để di chuyển cả nhóm.</p>
              <div className="m-fp-actions">
                <button type="button" className="k-btn" onClick={duplicateSelected}>
                  Nhân bản
                </button>
                <button type="button" className="k-btn" onClick={removeSelected}>
                  Xóa bàn
                </button>
              </div>
            </>
          ) : area ? (
            <>
              <h3>Khu vực</h3>
              <label>
                Tên khu vực
                <input
                  className="k-input"
                  value={area.name}
                  maxLength={100}
                  onChange={(e) => editAreaName(area.id, e.target.value)}
                />
              </label>
              <p className="m-fp-note">
                {areaTables}/{area.capacity} bàn. Kéo nhãn để di chuyển cả khu và bàn bên trong, kéo
                góc dưới phải để đổi kích thước.
              </p>
              <button
                type="button"
                className="k-btn"
                disabled={busy || areaTables > 0 || savedAreaTables > 0}
                onClick={() => deleteArea(area.id)}
              >
                Xóa khu vực
              </button>
              {(areaTables > 0 || savedAreaTables > 0) && (
                <small className="m-fp-note">
                  Chuyển hết bàn sang khu khác và lưu trước khi xóa khu.
                </small>
              )}
            </>
          ) : (
            <>
              <h3>Chỉnh sửa mặt bằng</h3>
              <p className="m-fp-note">
                Bấm một bàn để xem thuộc tính, kéo để di chuyển. Kéo bàn sang khu khác thì bàn đổi
                khu. Mọi thay đổi chỉ lưu khi nhấn “Lưu mặt bằng”.
              </p>
            </>
          )}
        </aside>
      </div>
      {ghost && (
        <span className="m-fp-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
          <Icon name="board" size={14} /> {ghost.label}
        </span>
      )}
    </div>
  )
}
