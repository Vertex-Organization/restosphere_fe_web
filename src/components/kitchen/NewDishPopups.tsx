import { useState } from 'react'
import { tablesLabel, visibleDishPopups, type NewDishPopup } from '../../api/kitchen/newDishPopups'
import { Icon } from './Icon'
import './newDishPopups.css'

function PopupPhoto({ popup }: { popup: NewDishPopup }) {
  const [failed, setFailed] = useState(false)
  if (!popup.imageUrl || failed) {
    return (
      <span className="k-newdish-photo k-newdish-photo--empty" aria-hidden="true">
        <Icon name={popup.categoryId === 'drink' ? 'cup' : 'utensils'} size={24} />
      </span>
    )
  }
  return (
    <img
      className="k-newdish-photo"
      src={popup.imageUrl}
      width={56}
      height={56}
      alt=""
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

/** Top-right stack of "new dish" popups on the kitchen board. */
export function NewDishPopups({
  popups,
  onDismiss,
}: {
  popups: readonly NewDishPopup[]
  onDismiss: (key: string) => void
}) {
  const { shown, hidden, hiddenQuantity } = visibleDishPopups(popups)
  return (
    <div className="k-newdish-stack" role="status" aria-live="polite">
      {shown.map((popup) => {
        const tables = tablesLabel(popup.tables)
        return (
          <button
            key={popup.key}
            type="button"
            className="k-newdish"
            onClick={() => onDismiss(popup.key)}
            aria-label={`Món mới: ${popup.name}, số lượng ${popup.quantity}${tables ? `, ${tables}` : ''}. Bấm để ẩn`}
          >
            <PopupPhoto popup={popup} />
            <span className="k-newdish-copy">
              <span className="k-newdish-kicker">Món mới</span>
              <strong className="k-newdish-name">{popup.name}</strong>
              {tables && <span className="k-newdish-table">{tables}</span>}
            </span>
            <span className="k-newdish-qty">×{popup.quantity}</span>
          </button>
        )
      })}
      {hidden > 0 && (
        <p className="k-newdish-more">
          +{hidden} món mới khác · {hiddenQuantity} phần
        </p>
      )}
    </div>
  )
}
