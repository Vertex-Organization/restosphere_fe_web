import { useState } from 'react'
import { summarizeDishPopups, type NewDishPopup } from '../../api/kitchen/newDishPopups'
import { Icon } from './Icon'
import './newDishPopups.css'

function PopupPhoto({ dish }: { dish: NewDishPopup }) {
  const [failed, setFailed] = useState(false)
  if (!dish.imageUrl || failed) {
    return (
      <span className="k-newdish-photo k-newdish-photo--empty" title={dish.name}>
        <Icon name={dish.categoryId === 'drink' ? 'cup' : 'utensils'} size={20} />
      </span>
    )
  }
  return (
    <img
      className="k-newdish-photo"
      src={dish.imageUrl}
      width={48}
      height={48}
      alt=""
      title={dish.name}
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

/** Single top-right notice on the kitchen board: stacked photos of the dishes that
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
            {summary.photos.map((dish) => (
              <PopupPhoto key={dish.menuItemId} dish={dish} />
            ))}
            {summary.extra > 0 && (
              <span className="k-newdish-photo k-newdish-photo--more">+{summary.extra}</span>
            )}
          </span>
          <span className="k-newdish-count" aria-hidden="true">
            <strong>{summary.total}</strong>
            <span>món mới</span>
          </span>
        </button>
      )}
    </div>
  )
}
