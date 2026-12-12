import { isAlertNote } from '../../api/kitchen/notes'
import type { PreorderDishView, PreorderView } from '../../api/kitchen/preorders'
import type { KitchenData, KitchenPreorderItem } from '../../api/kitchen/types'
import { DishPhoto } from './DishPhoto'
import { formatDishWait, formatDuration, formatTime } from './format'
import { Icon } from './Icon'
import { DishActionMenu } from './KitchenTicketCard'

const menuOf = (data: KitchenData, item: KitchenPreorderItem) =>
  data.menuItems.find((m) => m.id === item.menuItemId)

const tablesOf = (dish: PreorderDishView) =>
  dish.booking.tables.length ? dish.booking.tables.join(', ') : dish.booking.code

function PreorderChip({ startsAt }: { startsAt: string }) {
  return (
    <span className="k-preorder-chip" title="Món đặt trước">
      <Icon name="calendar" size={12} />
      Khách đến {formatTime(startsAt)}
    </span>
  )
}

export function KitchenPreorderDishRow({
  dish,
  data,
  isPending,
  onStart,
  onComplete,
  onReject,
}: {
  dish: PreorderDishView
  data: KitchenData
  isPending: (key: string) => boolean
  onStart: (item: KitchenPreorderItem) => void
  onComplete: (item: KitchenPreorderItem) => void
  onReject: (item: KitchenPreorderItem) => void
}) {
  const { item, booking } = dish
  const pending = isPending(item.id)
  return (
    <article
      className={`k-dish-row k-dish-row--${dish.tone}`}
      role="listitem"
      aria-label={`${item.quantity} ${item.name}, đặt trước ${booking.code}, khách đến ${formatTime(booking.startsAt)}, ${formatDishWait(dish.tone, dish.minutes).toLowerCase()}`}
    >
      <div className="k-dish-row-main">
        <DishPhoto menu={menuOf(data, item)} />
        <div className="k-dish-row-copy">
          <div className="k-dish-row-title">
            <strong>
              <b>{item.quantity} ×</b> {item.name}
            </strong>
            <PreorderChip startsAt={booking.startsAt} />
          </div>
          {item.note && (
            <span className={isAlertNote(item.note) ? 'k-note k-note--alert' : 'k-note'}>
              <Icon name="note" size={12} />
              {item.note}
            </span>
          )}
        </div>
      </div>
      <div className="k-dish-row-cell">
        <strong>Bàn {tablesOf(dish)}</strong>
        <small>{booking.code}</small>
      </div>
      <div className="k-dish-row-cell">
        <time dateTime={booking.cookFrom}>{formatTime(booking.cookFrom)}</time>
        <span className={`k-order-wait k-order-wait--${dish.tone}`}>
          {formatDishWait(dish.tone, dish.minutes)}
        </span>
      </div>
      <div className="k-dish-row-actions">
        {dish.phase === 'new' && (
          <button
            type="button"
            className="k-btn k-btn--primary"
            disabled={pending}
            aria-busy={pending}
            onClick={() => onStart(item)}
          >
            Bắt đầu
          </button>
        )}
        {dish.phase === 'preparing' && (
          <button
            type="button"
            className="k-btn k-btn--primary"
            disabled={pending}
            aria-busy={pending}
            onClick={() => onComplete(item)}
          >
            Hoàn thành
          </button>
        )}
        <DishActionMenu item={item} disabled={pending} onReject={onReject} />
      </div>
    </article>
  )
}

export function KitchenPreorderReadyRow({
  dish,
  data,
}: {
  dish: PreorderDishView
  data: KitchenData
}) {
  const { item, booking } = dish
  return (
    <article
      className={`k-ready-row k-ready-row--${dish.tone}`}
      role="listitem"
      aria-label={`${item.quantity} ${item.name}, đặt trước ${booking.code}, khách đến ${formatTime(booking.startsAt)}, chờ phục vụ ${dish.minutes} phút`}
    >
      <div className="k-ready-dish">
        <DishPhoto menu={menuOf(data, item)} />
        <div>
          <strong>
            <b>{item.quantity} ×</b> {item.name}
          </strong>
          <PreorderChip startsAt={booking.startsAt} />
          {item.note && (
            <span className={isAlertNote(item.note) ? 'k-note k-note--alert' : 'k-note'}>
              <Icon name="note" size={12} />
              {item.note}
            </span>
          )}
        </div>
      </div>
      <div className="k-ready-cell k-ready-table">
        <span>Bàn</span>
        <strong>{tablesOf(dish)}</strong>
        <small>{booking.code}</small>
      </div>
      <div className="k-ready-cell k-ready-completed">
        <span>Hoàn thành</span>
        <strong>{formatTime(item.readyAt)}</strong>
      </div>
      <div className="k-ready-cell k-ready-wait-cell">
        <span>Chờ phục vụ</span>
        <strong className={`k-ready-wait k-ready-wait--${dish.tone}`}>
          <Icon name="clock" size={14} />
          {dish.minutes} phút
        </strong>
      </div>
      <div className="k-ready-cell k-ready-service">
        <span>Phục vụ bàn</span>
        <strong>Khách đến {formatTime(booking.startsAt)}</strong>
        <small>Có thể mang ra</small>
      </div>
    </article>
  )
}

export function KitchenUpcomingPreorderRow({
  booking,
  item,
  data,
  isPending,
  onStart,
  onReject,
}: {
  booking: PreorderView
  item: KitchenPreorderItem
  data: KitchenData
  isPending: (key: string) => boolean
  onStart: (item: KitchenPreorderItem) => void
  onReject: (item: KitchenPreorderItem) => void
}) {
  const pending = isPending(item.id)
  return (
    <article
      className="k-dish-row k-dish-row--normal"
      role="listitem"
      aria-label={`${item.quantity} ${item.name}, đặt trước ${booking.code}, khách đến ${formatTime(booking.startsAt)}, bắt đầu làm lúc ${formatTime(booking.cookFrom)}`}
    >
      <div className="k-dish-row-main">
        <DishPhoto menu={menuOf(data, item)} />
        <div className="k-dish-row-copy">
          <div className="k-dish-row-title">
            <strong>
              <b>{item.quantity} ×</b> {item.name}
            </strong>
            <PreorderChip startsAt={booking.startsAt} />
          </div>
          {item.note && (
            <span className={isAlertNote(item.note) ? 'k-note k-note--alert' : 'k-note'}>
              <Icon name="note" size={12} />
              {item.note}
            </span>
          )}
        </div>
      </div>
      <div className="k-dish-row-cell">
        <strong>Bàn {booking.tables.length ? booking.tables.join(', ') : booking.code}</strong>
        <small>{booking.code}</small>
      </div>
      <div className="k-dish-row-cell">
        <time dateTime={booking.cookFrom}>{formatTime(booking.cookFrom)}</time>
        <span className="k-order-wait k-order-wait--normal">
          Còn {formatDuration(booking.minutesToCook)}
        </span>
      </div>
      <div className="k-dish-row-actions">
        <button
          type="button"
          className="k-btn k-btn--outline"
          disabled={pending}
          aria-busy={pending}
          onClick={() => onStart(item)}
        >
          Bắt đầu sớm
        </button>
        <DishActionMenu item={item} disabled={pending} onReject={onReject} />
      </div>
    </article>
  )
}
