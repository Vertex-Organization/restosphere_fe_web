import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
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

/** Pins `stack` just under `anchor`, right edges lined up; follows window resizes. */
function useAnchorBelow(
  stack: RefObject<HTMLElement | null>,
  anchor: RefObject<HTMLElement | null> | undefined,
  active: boolean,
) {
  useLayoutEffect(() => {
    if (!active) return
    const place = () => {
      const target = anchor?.current?.getBoundingClientRect()
      const node = stack.current
      if (!node || !target) return
      node.style.setProperty('--k-newdish-top', `${Math.round(target.bottom + 8)}px`)
      node.style.setProperty(
        '--k-newdish-right',
        `${Math.round(window.innerWidth - target.right)}px`,
      )
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [stack, anchor, active])
}

/** Column of the dishes that just arrived on the kitchen board, dropping down under
 * `anchor` (the top-right corner without one): one green card per dish with its
 * photo, name and quantity. */
export function NewDishPopups({
  notice,
  onDismiss,
  anchor,
}: {
  notice: { batch: number; dishes: readonly NewDishPopup[] } | null
  onDismiss: () => void
  anchor?: RefObject<HTMLElement | null>
}) {
  const stackRef = useRef<HTMLDivElement>(null)
  useAnchorBelow(stackRef, anchor, !!notice)
  const dishes = notice?.dishes ?? []
  const names = dishes.map((dish) => `${dish.name} ×${dish.quantity}`).join(', ')
  return (
    <div ref={stackRef} className="k-newdish-stack" role="status" aria-live="polite">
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
