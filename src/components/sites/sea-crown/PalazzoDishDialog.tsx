import { useLayoutEffect, useRef } from 'react'
import { formatCoursePrice, type PalazzoCopy, type PalazzoCourse } from './palazzoCourses'
import { asset, cateringHref, type Language } from './siteData'

type Props = {
  course: PalazzoCourse | null
  copy: PalazzoCopy
  language: Language
  imageRoot: string
  /** The plate the dialog grows out of and shrinks back into. */
  origin: () => DOMRect | null
  onClosed: () => void
}

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
/**
 * A served plate is turned 90deg by its orbit on the table. Starting the
 * flight at 90 - 360 makes it spin once on its way up and land upright.
 */
const PLATE_TURN = 90 - 360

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

/** Transform that puts `element` exactly over `from` (centre and width). */
function flipFrom(element: HTMLElement, from: DOMRect, turn = 0) {
  const to = element.getBoundingClientRect()
  const dx = from.left + from.width / 2 - (to.left + to.width / 2)
  const dy = from.top + from.height / 2 - (to.top + to.height / 2)
  const scale = from.width / Math.max(1, to.width)
  return `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${turn}deg)`
}

/**
 * Dish details for the signature table. The plate photo flies from the table
 * to the top of the dialog and the panel unfolds underneath it; closing plays
 * the same move backwards. Native <dialog> gives focus trapping and Escape.
 */
export function PalazzoDishDialog({ course, copy, language, imageRoot, origin, onClosed }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const hero = useRef<HTMLImageElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const closing = useRef(false)

  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useLayoutEffect(() => {
    const element = dialog.current
    if (!course || !element || element.open) return
    closing.current = false
    element.showModal()
    const from = origin()
    if (reducedMotion() || !from || !hero.current || !panel.current) return
    hero.current.animate(
      [{ transform: flipFrom(hero.current, from, PLATE_TURN) }, { transform: 'none' }],
      {
        duration: 800,
        // Gentler than EASE so the spin stays visible through the flight.
        easing: 'cubic-bezier(0.33, 1, 0.68, 1)',
      },
    )
    panel.current.animate(
      [
        { opacity: 0, transform: 'translateY(28px) scale(0.94)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 480, delay: 60, easing: EASE, fill: 'backwards' },
    )
  }, [course, origin])

  const close = () => {
    const element = dialog.current
    if (!element?.open || closing.current) return
    closing.current = true
    const finish = () => {
      element.close()
      onClosed()
    }
    const from = origin()
    if (reducedMotion() || !from || !hero.current || !panel.current) {
      finish()
      return
    }
    panel.current.animate(
      [{ opacity: 1 }, { opacity: 0, transform: 'translateY(20px) scale(0.96)' }],
      {
        duration: 220,
        easing: 'ease-in',
        fill: 'forwards',
      },
    )
    element.classList.add('is-closing')
    hero.current
      .animate([{ transform: 'none' }, { transform: flipFrom(hero.current, from, PLATE_TURN) }], {
        duration: 460,
        easing: EASE,
        fill: 'forwards',
      })
      .finished.then(finish, finish)
  }

  return (
    <dialog
      ref={dialog}
      className="sb-palazzo-dialog"
      aria-labelledby="sb-palazzo-dialog-title"
      data-lenis-prevent
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      {course && (
        <div className="sb-palazzo-dialog-frame">
          <img
            ref={hero}
            className="sb-palazzo-dialog-plate"
            src={asset(`${imageRoot}/${course.image}`)}
            alt={course.alt}
          />
          <div ref={panel} className="sb-palazzo-dialog-panel">
            <button
              type="button"
              className="sb-palazzo-dialog-close"
              onClick={close}
              aria-label={copy.closeLabel}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>

            <span className="sb-palazzo-dialog-eyebrow">{course.category}</span>
            <h3 id="sb-palazzo-dialog-title">
              <CourseTitle title={course.title} />
            </h3>
            <p className="sb-palazzo-dialog-note">{course.note}</p>

            <h4>{copy.ingredientsLabel}</h4>
            <ul className="sb-palazzo-dialog-ingredients">
              {course.ingredients.map((item) => (
                <li key={item.name}>
                  <img
                    src={item.image}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(event) => {
                      event.currentTarget.hidden = true
                    }}
                  />
                  <span>{item.name}</span>
                </li>
              ))}
            </ul>

            <dl className="sb-palazzo-dialog-facts">
              <div>
                <dt>{copy.prepTimeLabel}</dt>
                <dd>{course.prepTime}</dd>
              </div>
              <div>
                <dt>{copy.servesLabel}</dt>
                <dd>{course.serves}</dd>
              </div>
            </dl>

            <div className="sb-palazzo-dialog-foot">
              <div>
                <span>{copy.priceLabel}</span>
                <strong>{formatCoursePrice(course.price, language)}</strong>
              </div>
              <a className="sb-palazzo-dialog-book" href={cateringHref(language, 'booking')}>
                {copy.bookButton}
              </a>
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}
