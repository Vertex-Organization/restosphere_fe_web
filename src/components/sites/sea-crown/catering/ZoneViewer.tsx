import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReservationSettings } from '../../../../api/reservations/service'
import type { Language } from '../siteData'
import { BOOKING_COPY } from './bookingCopy'
import { CrabLoader } from './CrabLoader'
import { buildZoneView, type ZoneLoadStep, type ZoneView } from './zone3d/scene'
import { placedTables, ZONE_PLANS, zoneKindOf } from './zoneScenes'

type ZoneViewerProps = {
  language: Language
  area: ReservationSettings['areas'][number]
  /** Every zone, so tables without a saved spot are placed exactly as on the manager's plan. */
  areas: ReservationSettings['areas']
  /** Start in the night view (the booking is in the evening). */
  night: boolean
  onClose: () => void
}

/**
 * A 3D view of one seating zone, built from the floor plan: walls, greenery and lights where the
 * plan has them, and the zone's real number of tables and seats. The guest drags to look around
 * (360°) or jumps between a few fixed camera angles.
 */
export default function ZoneViewer({
  language,
  area,
  areas,
  night: startNight,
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
  const [angle, setAngle] = useState(0)
  const [rotating, setRotating] = useState(false)
  const [webgl] = useState(hasWebGL)
  const [night, setNight] = useState(startNight)
  const [ready, setReady] = useState(false)
  const [step, setStep] = useState<ZoneLoadStep>()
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

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    // Lock the page behind the dialog, so scrolling to zoom never scrolls the booking page.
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
    if (!host || !webgl) return
    let alive = true
    let built: ZoneView | null = null
    buildZoneView(host, kind, plan, zone, nightNow.current, () => setReady(true), setStep).then(
      (v) => {
        if (!alive) return v.dispose()
        built = v
        view.current = v
        v.setNight(nightNow.current)
      },
    )
    return () => {
      alive = false
      built?.dispose()
      view.current = null
    }
  }, [webgl, kind, plan, zone])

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
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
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
            onClick={onClose}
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
        </div>
        <div className="bk-zone-controls">
          <div className="bk-zone-angles" role="tablist" aria-label={t.zoneViewTitle}>
            {plan.angles.map((a, i) => (
              <button
                key={a.label.en}
                type="button"
                role="tab"
                aria-selected={angle === i}
                className={`bk-zone-angle${angle === i ? ' is-active' : ''}`}
                onClick={() => {
                  setRotating(false)
                  view.current?.setAutoRotate(false)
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

function hasWebGL() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}
