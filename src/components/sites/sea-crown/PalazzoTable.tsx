import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PalazzoDishDialog } from './PalazzoDishDialog'
import { formatCoursePrice, palazzoContent } from './palazzoCourses'
import { asset, type Language } from './siteData'
import {
  getActiveCourse,
  getPalazzoTableMetrics,
  getPlateOpacity,
  getPlateSpacing,
  normalizeAngle,
  PALAZZO_COURSE_COUNT,
  PALAZZO_STEP,
} from './palazzoTableMath'

type MotionState = {
  mode: 'idle' | 'drag' | 'coast' | 'spring'
  velocity: number
  target: number
  lastPointerAngle: number
  lastMove: number
  downX: number
  downY: number
  moved: boolean
  lastInput: number
  lastAuto: number
  lockUntil: number
  frame: number
}

const imageRoot = 'palazzo/images'

function CourseTitle({ title }: { title: string }) {
  return title
    .split('*')
    .map((part, index) =>
      index % 2 ? (
        <em key={`${part}-${index}`}>{part}</em>
      ) : (
        <span key={`${part}-${index}`}>{part}</span>
      ),
    )
}

function Arrow({ right = false }: { right?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <polyline points={right ? '9 18 15 12 9 6' : '15 18 9 12 15 6'} />
    </svg>
  )
}

/**
 * Signature dishes served on a half-visible table, dressed in a woven Christmas
 * tartan, that hangs from the top of the hero. One plate is served at a time:
 * turning the table (drag, swipe, arrow keys, the dish strip) brings the next
 * plate to the front while the previous one fades out. Tapping the served plate
 * opens its details.
 */
export function PalazzoTable({ language }: { language: Language }) {
  const { copy, courses } = palazzoContent[language]
  const sectionRef = useRef<HTMLElement>(null)
  const tableRef = useRef<HTMLDivElement>(null)
  const plateRefs = useRef<Array<HTMLDivElement | null>>([])
  const angleRef = useRef(0)
  const activeRef = useRef(0)
  const visibleRef = useRef(false)
  const openRef = useRef(false)
  const reducedMotionRef = useRef(false)
  const [active, setActive] = useState(0)
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const [entered, setEntered] = useState(false)
  const [metrics, setMetrics] = useState(() => getPalazzoTableMetrics(1440, 900))
  const metricsRef = useRef(metrics)
  const spacingRef = useRef(getPlateSpacing(metrics))
  const motion = useRef<MotionState>({
    mode: 'idle',
    velocity: 0,
    target: 0,
    lastPointerAngle: 0,
    lastMove: 0,
    downX: 0,
    downY: 0,
    moved: false,
    lastInput: 0,
    lastAuto: 0,
    lockUntil: 0,
    frame: 0,
  })

  const applyAngle = useCallback(
    (angle: number) => {
      angleRef.current = angle
      // `angle` counts PALAZZO_STEP per course; on screen neighbouring plates
      // sit `spacing` degrees apart, so the wood turns at the same rate.
      const spacing = spacingRef.current
      const count = courses.length
      tableRef.current?.style.setProperty('--table-angle', `${(angle / PALAZZO_STEP) * spacing}deg`)

      plateRefs.current.forEach((plate, index) => {
        if (!plate) return
        let steps = (((index + angle / PALAZZO_STEP) % count) + count) % count
        if (steps >= count / 2) steps -= count
        const offset = steps * spacing
        const opacity = getPlateOpacity(offset, metricsRef.current)
        plate.parentElement?.style.setProperty('--plate-offset', `${offset}deg`)
        plate.style.setProperty('--plate-opacity', String(opacity))
        plate.style.visibility = opacity > 0 ? '' : 'hidden'
      })

      const next = getActiveCourse(angle, courses.length)
      if (next !== activeRef.current) {
        activeRef.current = next
        setActive(next)
      }
    },
    [courses.length],
  )

  const animate = useCallback(
    function animateFrame(time: number) {
      const state = motion.current
      const delta = Math.min(0.032, Math.max(0.001, (time - (state.lastMove || time)) / 1000))
      state.lastMove = time
      let angle = angleRef.current

      if (state.mode === 'coast') {
        state.velocity *= 0.93 ** (delta * 60)
        angle += state.velocity * delta
        if (Math.abs(state.velocity) < 25) {
          state.mode = 'spring'
          state.target = Math.round(angle / PALAZZO_STEP) * PALAZZO_STEP
        }
      } else if (state.mode === 'spring') {
        const force = -120 * (angle - state.target) - 18 * state.velocity
        state.velocity += force * delta
        angle += state.velocity * delta
        if (Math.abs(angle - state.target) < 0.05 && Math.abs(state.velocity) < 0.5) {
          angle = state.target
          state.mode = 'idle'
          state.velocity = 0
        }
      }

      applyAngle(angle)
      if (state.mode === 'coast' || state.mode === 'spring') {
        state.frame = requestAnimationFrame(animateFrame)
      } else {
        state.frame = 0
      }
    },
    [applyAngle],
  )

  const startAnimation = useCallback(() => {
    const state = motion.current
    if (!state.frame) {
      state.lastMove = performance.now()
      state.frame = requestAnimationFrame(animate)
    }
  }, [animate])

  const goToOffset = useCallback(
    (offset: number) => {
      const state = motion.current
      state.lastInput = performance.now()
      state.target =
        (state.mode === 'spring'
          ? state.target
          : Math.round(angleRef.current / PALAZZO_STEP) * PALAZZO_STEP) -
        offset * PALAZZO_STEP

      if (reducedMotionRef.current) {
        state.mode = 'idle'
        state.velocity = 0
        applyAngle(state.target)
        return
      }

      state.mode = 'spring'
      startAnimation()
    },
    [applyAngle, startAnimation],
  )

  const goToCourse = useCallback(
    (index: number) => {
      const current = activeRef.current
      let offset = index - current
      if (offset > courses.length / 2) offset -= courses.length
      if (offset < -courses.length / 2) offset += courses.length
      goToOffset(offset)
    },
    [courses.length, goToOffset],
  )

  const servedPlateRect = useCallback(() => {
    const plate = plateRefs.current[activeRef.current]
    return plate?.querySelector('img')?.getBoundingClientRect() ?? null
  }, [])

  const openCourse = useCallback(() => {
    if (openRef.current) return
    const state = motion.current
    cancelAnimationFrame(state.frame)
    state.frame = 0
    state.mode = 'idle'
    state.velocity = 0
    // Settle on the served plate so the dialog grows out of a still plate.
    applyAngle(Math.round(angleRef.current / PALAZZO_STEP) * PALAZZO_STEP)
    openRef.current = true
    setOpenIndex(activeRef.current)
  }, [applyAngle])

  const closedCourse = useCallback(() => {
    openRef.current = false
    motion.current.lastInput = performance.now()
    setOpenIndex(null)
    sectionRef.current?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    const section = sectionRef.current
    if (!section) return

    const update = () => {
      const rect = section.getBoundingClientRect()
      const next = getPalazzoTableMetrics(rect.width, rect.height)
      metricsRef.current = next
      spacingRef.current = getPlateSpacing(next)
      setMetrics(next)
      applyAngle(angleRef.current)
    }
    update()

    const resize = new ResizeObserver(update)
    resize.observe(section)
    return () => resize.disconnect()
  }, [applyAngle])

  useEffect(() => {
    const now = performance.now()
    motion.current.lastInput = now
    motion.current.lastAuto = now
    reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    applyAngle(angleRef.current)

    const section = sectionRef.current
    if (!section) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry.isIntersecting
        if (entry.isIntersecting) setEntered(true)
      },
      { threshold: 0.35 },
    )
    observer.observe(section)
    return () => observer.disconnect()
  }, [applyAngle])

  useEffect(() => {
    if (reducedMotionRef.current) return
    const timer = window.setInterval(() => {
      const state = motion.current
      const now = performance.now()
      if (
        visibleRef.current &&
        !openRef.current &&
        state.mode === 'idle' &&
        now - state.lastInput >= 7000 &&
        now - state.lastAuto >= 4800
      ) {
        state.lastAuto = now
        goToOffset(1)
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [goToOffset])

  useEffect(
    () => () => {
      cancelAnimationFrame(motion.current.frame)
    },
    [],
  )

  const pointerAngle = (clientX: number, clientY: number) => {
    const table = tableRef.current
    if (!table) return 0
    const rect = table.getBoundingClientRect()
    return (
      (Math.atan2(clientY - (rect.top + rect.height / 2), clientX - (rect.left + rect.width / 2)) *
        180) /
      Math.PI
    )
  }

  const hitsServedPlate = (clientX: number, clientY: number) => {
    const rect = servedPlateRect()
    if (!rect) return false
    const radius = rect.width / 2
    return (
      Math.hypot(clientX - (rect.left + radius), clientY - (rect.top + rect.height / 2)) <= radius
    )
  }

  const activeCourse = courses[active] ?? courses[0]
  const openCourseData = openIndex === null ? null : courses[openIndex]

  return (
    <section
      id="signature-table"
      ref={sectionRef}
      className={`sb-palazzo${entered ? ' is-entered' : ''}`}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label={copy.ariaLabel}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          openCourse()
          return
        }
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
        event.preventDefault()
        const now = performance.now()
        if (now < motion.current.lockUntil) return
        motion.current.lockUntil = now + 420
        goToOffset(event.key === 'ArrowRight' ? 1 : -1)
      }}
      style={
        {
          '--palazzo-stage': `${metrics.stageSize}px`,
          '--palazzo-orbit': `${metrics.orbitRadius}px`,
          '--palazzo-plate': `${metrics.plateSize}px`,
          '--palazzo-center-x': `${metrics.centerX}px`,
          '--palazzo-center-y': `${metrics.centerY}px`,
          '--palazzo-front': `${metrics.frontAngle}deg`,
          '--palazzo-copy-top': `${metrics.copyTop}px`,
          '--palazzo-table-bottom': `${metrics.centerY + metrics.stageSize / 2}px`,
        } as React.CSSProperties
      }
    >
      <img
        className="sb-palazzo-cloth"
        src={asset(`${imageRoot}/tablecloth.jpg`)}
        alt=""
        aria-hidden="true"
      />
      <div className="sb-palazzo-shade" aria-hidden="true" />

      <div className="sb-palazzo-stage">
        <div
          ref={tableRef}
          className="sb-palazzo-table"
          onPointerDown={(event) => {
            if (event.button !== 0) return
            const state = motion.current
            cancelAnimationFrame(state.frame)
            state.frame = 0
            state.mode = 'drag'
            state.velocity = 0
            state.lastPointerAngle = pointerAngle(event.clientX, event.clientY)
            state.lastMove = performance.now()
            state.downX = event.clientX
            state.downY = event.clientY
            state.moved = false
            state.lastInput = performance.now()
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            const state = motion.current
            if (state.mode !== 'drag') return
            const nextPointerAngle = pointerAngle(event.clientX, event.clientY)
            const angleDelta = normalizeAngle(nextPointerAngle - state.lastPointerAngle)
            const now = performance.now()
            const seconds = Math.max(0.008, (now - state.lastMove) / 1000)
            state.lastPointerAngle = nextPointerAngle
            state.lastMove = now
            if (Math.hypot(event.clientX - state.downX, event.clientY - state.downY) > 6) {
              state.moved = true
            }
            // Keep the wood under the finger: screen degrees -> course angle.
            const courseDelta = (angleDelta * PALAZZO_STEP) / spacingRef.current
            applyAngle(angleRef.current + courseDelta)
            state.velocity = state.velocity * 0.6 + (courseDelta / seconds) * 0.4
            state.lastInput = now
          }}
          onPointerUp={(event) => {
            const state = motion.current
            if (state.mode !== 'drag') return
            try {
              event.currentTarget.releasePointerCapture(event.pointerId)
            } catch {
              // Pointer capture can already be released by the browser on touch cancellation.
            }
            state.lastInput = performance.now()
            if (!state.moved) {
              state.mode = 'idle'
              if (hitsServedPlate(event.clientX, event.clientY)) openCourse()
              else goToOffset(1)
              return
            }
            if (reducedMotionRef.current) {
              state.mode = 'idle'
              applyAngle(Math.round(angleRef.current / PALAZZO_STEP) * PALAZZO_STEP)
              return
            }
            state.velocity = Math.max(-900, Math.min(900, state.velocity))
            state.mode = 'coast'
            startAnimation()
          }}
          onPointerCancel={() => {
            const state = motion.current
            if (state.mode !== 'drag') return
            state.mode = 'spring'
            state.target = Math.round(angleRef.current / PALAZZO_STEP) * PALAZZO_STEP
            startAnimation()
          }}
          onWheel={(event) => {
            const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.2
            if (!horizontal && !event.shiftKey) return
            const delta = horizontal ? event.deltaX : event.deltaY
            if (Math.abs(delta) < 4) return
            event.preventDefault()
            const now = performance.now()
            if (now < motion.current.lockUntil) return
            motion.current.lockUntil = now + 420
            goToOffset(delta > 0 ? 1 : -1)
          }}
        >
          <img
            className="sb-palazzo-tabletop"
            src={asset(`${imageRoot}/tartan-table.webp`)}
            alt=""
            aria-hidden="true"
            draggable="false"
          />
          <div className="sb-palazzo-table-sheen" aria-hidden="true" />
        </div>
        <div className="sb-palazzo-plates">
          {courses.map((course, index) => (
            <div
              className="sb-palazzo-plate-orbit"
              key={course.image}
              style={
                { '--plate-offset': index === active ? '0deg' : '180deg' } as React.CSSProperties
              }
            >
              <div
                ref={(node) => {
                  plateRefs.current[index] = node
                }}
                className={`sb-palazzo-plate${openIndex === index ? ' is-lifted' : ''}`}
                style={{ '--plate-opacity': index === active ? 1 : 0 } as React.CSSProperties}
              >
                <img
                  src={asset(`${imageRoot}/${course.image}`)}
                  alt={index === active ? course.alt : ''}
                  draggable="false"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="sb-palazzo-slogan" aria-hidden="true">
        <p>
          {copy.slogan[0]}
          <br />
          {copy.slogan[1]}
        </p>
        <span>{copy.sloganNote}</span>
      </div>

      <div className="sb-palazzo-hint" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <path d="M3 3v5h5" />
        </svg>
        {copy.hintLabel}
      </div>

      <div className="sb-palazzo-dock">
        <div className="sb-palazzo-copy" aria-live="polite">
          <span className="sb-palazzo-eyebrow" key={`eyebrow-${active}`}>
            <span>{activeCourse.category}</span>
            <span
              className="sb-palazzo-count"
              aria-label={`${copy.courseLabel} ${active + 1} / ${PALAZZO_COURSE_COUNT}`}
            >
              {String(active + 1).padStart(2, '0')}
              <small> / {String(PALAZZO_COURSE_COUNT).padStart(2, '0')}</small>
            </span>
          </span>
          <h2 key={`title-${active}`}>
            <CourseTitle title={activeCourse.title} />
          </h2>
          <p key={`note-${active}`}>{activeCourse.note}</p>
          <div className="sb-palazzo-info">
            <dl className="sb-palazzo-meta" key={`meta-${active}`}>
              <div>
                <dt>{copy.priceLabel}</dt>
                <dd className="is-price">{formatCoursePrice(activeCourse.price, language)}</dd>
              </div>
              <div>
                <dt>{copy.prepTimeLabel}</dt>
                <dd>{activeCourse.prepTime}</dd>
              </div>
              <div>
                <dt>{copy.servesLabel}</dt>
                <dd>{activeCourse.serves}</dd>
              </div>
            </dl>
            <div className="sb-palazzo-actions">
              <button type="button" className="sb-palazzo-details-button" onClick={openCourse}>
                {copy.detailsButton}
              </button>
              <a className="sb-palazzo-menu-button" href={`/${language}/menu`}>
                {copy.menuButton}
              </a>
            </div>
          </div>
        </div>

        <nav className="sb-palazzo-strip" aria-label={copy.ariaLabel}>
          <button
            type="button"
            className="sb-palazzo-strip-arrow"
            onClick={() => goToOffset(-1)}
            aria-label={copy.previousLabel}
          >
            <Arrow />
          </button>
          <ul>
            {courses.map((course, index) => (
              <li key={course.image}>
                <button
                  type="button"
                  className={index === active ? 'is-active' : ''}
                  aria-current={index === active ? 'true' : undefined}
                  aria-label={`${copy.goToLabel} ${index + 1}: ${course.title.replaceAll('*', '')}`}
                  onClick={() => goToCourse(index)}
                >
                  <img src={asset(`${imageRoot}/${course.image}`)} alt="" loading="lazy" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="sb-palazzo-strip-arrow"
            onClick={() => goToOffset(1)}
            aria-label={copy.nextLabel}
          >
            <Arrow right />
          </button>
        </nav>
      </div>

      <PalazzoDishDialog
        course={openCourseData}
        copy={copy}
        language={language}
        imageRoot={imageRoot}
        origin={servedPlateRect}
        onClosed={closedCourse}
      />
    </section>
  )
}
