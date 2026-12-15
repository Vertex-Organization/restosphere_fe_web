import { useState, type CSSProperties } from 'react'
import {
  cardTiming,
  COMPACT_FROM,
  totalPortions,
  type NewDishPopup,
} from '../../api/kitchen/newDishPopups'
import { Icon } from './Icon'
import './newDishPopups.css'

const tileStyle = (index: number, count: number) => {
  const { dropDelay, leaveDelay } = cardTiming(index, count)
  return { '--drop': `${dropDelay}ms`, '--leave': `${leaveDelay}ms` } as CSSProperties
}

function DishTile({ dish, style }: { dish: NewDishPopup; style: CSSProperties }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className="k-newdish-tile" style={style}>
      {!dish.imageUrl || failed ? (
        <span className="k-newdish-photo k-newdish-photo--empty">
          <Icon name={dish.categoryId === 'drink' ? 'cup' : 'utensils'} size={20} />
        </span>
      ) : (
        <img
          className="k-newdish-photo"
          src={dish.imageUrl}
          width={44}
          height={44}
          alt=""
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
      <span className="k-newdish-name">{dish.name}</span>
      <span className="k-newdish-qty">×{dish.quantity}</span>
    </span>
  )
}

/** Top-right column of the dishes that just arrived on the kitchen board: one green
 * card per dish with its photo, name and quantity, dropping in one after another. */
export function NewDishPopups({
  notice,
  onDismiss,
}: {
  notice: { batch: number; dishes: readonly NewDishPopup[] } | null
  onDismiss: () => void
}) {
  const dishes = notice?.dishes ?? []
  const names = dishes.map((dish) => `${dish.name} ×${dish.quantity}`).join(', ')
  return (
    <div className="k-newdish-stack" role="status" aria-live="polite">
      {notice && (
        <button
          key={notice.batch}
          type="button"
          className={`k-newdish${dishes.length >= COMPACT_FROM ? ' k-newdish--compact' : ''}`}
          onClick={onDismiss}
          aria-label={`${totalPortions(dishes)} món mới: ${names}. Bấm để ẩn`}
        >
          {dishes.map((dish, index) => (
            <DishTile key={dish.menuItemId} dish={dish} style={tileStyle(index, dishes.length)} />
          ))}
        </button>
      )}
    </div>
  )
}
