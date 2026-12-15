import { useEffect, useState, type CSSProperties } from 'react'
import { summarizeDishPopups, type NewDishPopup } from '../../api/kitchen/newDishPopups'
import { Icon } from './Icon'
import './newDishPopups.css'

const COUNT_UP_MS = 450

function PopupPhoto({ dish, index }: { dish: NewDishPopup; index: number }) {
  const [failed, setFailed] = useState(false)
  const style = { '--i': index } as CSSProperties
  if (!dish.imageUrl || failed) {
    return (
      <span className="k-newdish-photo k-newdish-photo--empty" style={style} title={dish.name}>
        <Icon name={dish.categoryId === 'drink' ? 'cup' : 'utensils'} size={22} />
      </span>
    )
  }
  return (
    <img
      className="k-newdish-photo"
      style={style}
      src={dish.imageUrl}
      width={52}
      height={52}
      alt=""
      title={dish.name}
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

/** Counts from 0 up to `target` once on mount; jumps straight there under reduced motion. */
function CountUp({ target }: { target: number }) {
  const [value, setValue] = useState(() =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? target : 0,
  )
  useEffect(() => {
    let frame = 0
    const startedAt = performance.now()
    const tick = (time: number) => {
      const progress = Math.min(1, (time - startedAt) / COUNT_UP_MS)
      setValue(Math.round(target * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return <>{value}</>
}

/** Single top-right notice on the kitchen board: a row of photos of the dishes that
 * just arrived, and how many portions came down. */
export function NewDishPopups({
  notice,
  onDismiss,
}: {
  notice: { batch: number; dishes: readonly NewDishPopup[] } | null
  onDismiss: () => void
}) {
  const summary = notice ? summarizeDishPopups(notice.dishes) : null
  const names = notice?.dishes.map((dish) => `${dish.name} ×${dish.quantity}`).join(', ')
  return (
    <div className="k-newdish-stack" role="status" aria-live="polite">
      {notice && summary && (
        <button
          key={notice.batch}
          type="button"
          className="k-newdish"
          onClick={onDismiss}
          aria-label={`${summary.total} món mới: ${names}. Bấm để ẩn`}
        >
          <span className="k-newdish-photos" aria-hidden="true">
            {summary.photos.map((dish, index) => (
              <PopupPhoto key={dish.menuItemId} dish={dish} index={index} />
            ))}
            {summary.extra > 0 && (
              <span
                className="k-newdish-photo k-newdish-photo--more"
                style={{ '--i': summary.photos.length } as CSSProperties}
              >
                +{summary.extra}
              </span>
            )}
          </span>
          <strong className="k-newdish-count" aria-hidden="true">
            <CountUp target={summary.total} />
          </strong>
          <span className="k-newdish-timer" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
