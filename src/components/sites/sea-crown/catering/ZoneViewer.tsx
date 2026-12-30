import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReservationSettings } from '../../../../api/reservations/service'
import type { Language } from '../siteData'
import { BOOKING_COPY } from './bookingCopy'
import { CrabLoader } from './CrabLoader'
import { buildZoneView, type ZoneLoadStep, type ZoneView } from './zone3d/scene'
import type { TableSpot } from './zone3d/tableView'
import { placedTables, ZONE_PLANS, zoneKindOf } from './zoneScenes'

type ZoneViewerProps = {
  language: Language
  area: ReservationSettings['areas'][number]
  /** Every zone, so tables without a saved spot are placed exactly as on the manager's plan. */
  areas: ReservationSettings['areas']
  /** Start in the night view (the booking is in the evening). */
  night: boolean
  /** Point on the page (the button that opened it) the dialog grows out of and shrinks back to. */
  origin?: { x: number; y: number }
  onClose: () => void
}

/**
 * A 3D view of one seating zone, built from the floor plan: walls, greenery and lights where the
 * plan has them, and the zone's real number of tables and seats. The guest clicks a table to
 * see it up close, moves between a few fixed camera angles, or lets the view turn by itself.
 */
export default function ZoneViewer({
  language,
  area,
  areas,
  night: startNight,
  origin,
  onClose,
}: ZoneViewerProps) {
  const t = BOOKING_COPY[language]
  const kind = zoneKindOf(area.name) ?? 'hall'
  const plan = ZONE_PLANS[kind]
  const zone = useMemo(
    () => ({
      tables: area.tables,
      capacity: area.capacity,
      placed: placedTables(area.id, areas),
    }),
    [area, areas],
  )
  const dialog = useRef<HTMLDialogElement>(null)
  const mount = useRef<HTMLDivElement>(null)
  const view = useRef<ZoneView | null>(null)
  // The chosen camera angle, or the table the guest clicked instead.
  const [angle, setAngle] = useState(0)
  const [table, setTable] = useState<TableSpot | null>(null)
  const [rotating, setRotating] = useState(false)
  const [webgl] = useState(hasWebGL)
  const [night, setNight] = useState(startNight)
  const [ready, setReady] = useState(false)
  const [step, setStep] = useState<ZoneLoadStep>()
  // The 3D scene is only built once the opening animation has finished: building it blocks the
  // page for a moment, which would freeze the animation halfway.
  const [opened, setOpened] = useState(false)
  // The latest day/night choice, applied once the scene exists.
  const nightNow = useRef(startNight)
  // Full screen: the browser's own where it exists, otherwise the dialog fills the window
  // (iPhone Safari has no element full screen).
  const [full, setFull] = useState(false)
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement) setFull(false)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggleFull = () => {
    const element = dialog.current
    if (!full) {
      setFull(true)
      element?.requestFullscreen?.().catch(() => {})
    } else {
      setFull(false)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }

  // Where the dialog opened from; it shrinks back to the same spot.
  const from = useRef(origin)
  // Set once the closing animation has started, so a second close does nothing.
  const closing = useRef(false)
  const close = () => {
    if (closing.current) return
    closing.current = true
    const element = dialog.current
    const animation = element && !document.fullscreenElement && reveal(element, from.current, true)
    if (animation) {
      let left = false
      const leave = () => {
        if (left) return
        left = true
        onClose()
      }
      animation.finished.then(leave, leave)
      // Close even where the animation never runs (a tab in the background).
      setTimeout(leave, CLOSE_MS + 200)
    } else onClose()
  }

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) {
      element.showModal()
      const animation = reveal(element, from.current, false)
      let started = false
      const done = () => {
        if (started) return
        started = true
        // Two frames, so the last frame of the animation is on screen before the build starts.
        requestAnimationFrame(() => requestAnimationFrame(() => setOpened(true)))
      }
      if (animation) {
        animation.finished.then(done, done)
        // A tab in the background does not run animations; start building anyway.
        setTimeout(done, OPEN_MS + 300)
      } else done()
    }
    // Lock the page behind the dialog, so scrolling over it never moves the booking page.
    const root = document.documentElement
    const previous = [root.style.overflow, document.body.style.overflow]
    root.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    // A wheel elsewhere on the dialog (header, buttons, backdrop) must not reach the page either,
    // unless the dialog itself needs to scroll on a short screen.
    const stop = (e: WheelEvent) => {
      if (element && element.scrollHeight <= element.clientHeight) e.preventDefault()
    }
    element?.addEventListener('wheel', stop, { passive: false })
    return () => {
      ;[root.style.overflow, document.body.style.overflow] = previous
      element?.removeEventListener('wheel', stop)
    }
  }, [])

  useEffect(() => {
    const host = mount.current
    if (!host || !webgl || !opened) return
    let alive = true
    let built: ZoneView | null = null
    const showTable = (chosen: TableSpot) => {
      setTable(chosen)
      setRotating(false)
    }
    buildZoneView(
      host,
      kind,
      plan,
      zone,
      nightNow.current,
      () => setReady(true),
      setStep,
      showTable,
    ).then((v) => {
      if (!alive) return v.dispose()
      built = v
      view.current = v
      v.setNight(nightNow.current)
    })
    return () => {
      alive = false
      built?.dispose()
      view.current = null
    }
  }, [webgl, opened, kind, plan, zone])

  useEffect(() => {
    view.current?.setAutoRotate(rotating)
  }, [rotating])

  useEffect(() => {
    nightNow.current = night
    view.current?.setNight(night)
  }, [night])

  return (
    <dialog
      ref={dialog}
      className={`bk-zone-dialog${full ? ' is-full' : ''}`}
      // Lenis drives the page scroll from wheel events; this keeps it off the dialog.
      data-lenis-prevent
      aria-labelledby="bk-zone-title"
      onClose={onClose}
      onCancel={(event) => {
        // Escape: shrink back into the button instead of vanishing.
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="bk-zone-panel">
        <header className="bk-zone-head">
          <div>
            <span className="bk-zone-eyebrow">{t.zoneViewTitle} · 3D</span>
            <h2 id="bk-zone-title">{area.name}</h2>
            <p className="bk-zone-desc">
              {plan.description[language]}
              {area.capacity != null && <> {t.areaCapacity(area.tables ?? 0, area.capacity)}.</>}
            </p>
          </div>
          <button
            type="button"
            className="bk-zone-close"
            aria-label={full ? t.zoneViewExitFull : t.zoneViewFull}
            title={full ? t.zoneViewExitFull : t.zoneViewFull}
            onClick={toggleFull}
          >
            {full ? '⤡' : '⤢'}
          </button>
          <button
            type="button"
            className="bk-zone-close"
            aria-label={t.zoneViewClose}
            onClick={close}
          >
            ×
          </button>
        </header>
        <div className="bk-zone-stage" ref={mount}>
          {/* Shown until the canvas, stacked above it, draws its first frame. */}
          {!webgl ? (
            <p className="bk-zone-status">{t.zoneViewUnsupported}</p>
          ) : (
            !ready && <CrabLoader language={language} step={step} />
          )}
          <p className="bk-zone-table" role="status">
            {table && t.zoneViewTable(table.code, table.seats)}
          </p>
        </div>
        <div className="bk-zone-controls">
          <div className="bk-zone-angles" role="tablist" aria-label={t.zoneViewTitle}>
            {plan.angles.map((a, i) => (
              <button
                key={a.label.en}
                type="button"
                role="tab"
                aria-selected={!table && angle === i}
                className={`bk-zone-angle${!table && angle === i ? ' is-active' : ''}`}
                onClick={() => {
                  setRotating(false)
                  view.current?.setAutoRotate(false)
                  setTable(null)
                  setAngle(i)
                  view.current?.goTo(i)
                }}
              >
                {a.label[language]}
              </button>
            ))}
          </div>
          <div className="bk-zone-time" role="radiogroup" aria-label={t.zoneViewTime}>
            {([false, true] as const).map((n) => (
              <button
                key={String(n)}
                type="button"
                role="radio"
                aria-checked={night === n}
                className={`bk-zone-angle${night === n ? ' is-active' : ''}`}
                onClick={() => setNight(n)}
              >
                {n ? t.zoneViewNight : t.zoneViewDay}
              </button>
            ))}
          </div>
          <label className="bk-zone-rotate">
            <input
              type="checkbox"
              checked={rotating}
              onChange={(event) => setRotating(event.target.checked)}
            />
            {t.zoneViewRotate}
          </label>
        </div>
        <p className="bk-zone-hint">{t.zoneViewHint}</p>
      </div>
    </dialog>
  )
}

/**
 * Grows the dialog out of a small circle at `origin` (or shrinks it back there when `closing`),
 * fading the backdrop with it. Does nothing, and returns null, for guests who prefer less motion.
 */
const OPEN_MS = 520
const CLOSE_MS = 320

function reveal(
  element: HTMLDialogElement,
  origin: { x: number; y: number } | undefined,
  closing: boolean,
) {
  if (!element.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null
  const box = element.getBoundingClientRect()
  const x = (origin?.x ?? box.left + box.width / 2) - box.left
  const y = (origin?.y ?? box.top + box.height / 2) - box.top
  // Far enough to cover the farthest corner of the dialog.
  const radius = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y))
  const frames = [
    { clipPath: `circle(14px at ${x}px ${y}px)`, opacity: 0.6 },
    { clipPath: `circle(${radius}px at ${x}px ${y}px)`, opacity: 1 },
  ]
  const timing: KeyframeAnimationOptions = {
    duration: closing ? CLOSE_MS : OPEN_MS,
    easing: closing ? 'cubic-bezier(0.55, 0, 0.75, 0.2)' : 'cubic-bezier(0.22, 1, 0.36, 1)',
    direction: closing ? 'reverse' : 'normal',
    fill: closing ? 'forwards' : 'none',
  }
  try {
    element.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, pseudoElement: '::backdrop' })
  } catch {
    // Older browsers cannot animate the backdrop; the dialog itself still animates.
  }
  return element.animate(frames, timing)
}

function hasWebGL() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}
