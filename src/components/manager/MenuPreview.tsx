import { money } from '../../api/manager/dates'
import { Dialog, DishThumb } from '../billing/ui'
import { Icon } from './ui'

const UNIT_SUFFIX = { portion: '', glass: '/ly', bottle: '/chai' }

export interface MenuPreviewData {
  name: string
  description: string
  price: number
  unit?: keyof typeof UNIT_SUFFIX
  image: string
  category: string
}

/** Read-only card that mimics how a dish looks to guests. */
export function MenuPreview({ dish, onClose }: { dish: MenuPreviewData; onClose: () => void }) {
  return (
    <Dialog
      title="Xem trước món ăn"
      subtitle="Hiển thị tương tự thẻ món trên thực đơn dành cho khách."
      onClose={onClose}
      footer={
        <button type="button" className="k-btn k-btn--primary" onClick={onClose}>
          Đóng
        </button>
      }
    >
      <article className="m-menu-preview">
        <div className="m-menu-preview-photo">
          <span
            key={dish.image}
            className="m-dish-photo"
            onErrorCapture={(event) => {
              event.currentTarget.dataset.failed = 'true'
            }}
          >
            <DishThumb url={dish.image} size={220} />
            <Icon name="utensils" size={28} />
          </span>
        </div>
        {dish.category && <small>{dish.category}</small>}
        <h3>{dish.name || 'Tên món ăn'}</h3>
        {dish.description && <p>{dish.description}</p>}
        <strong>
          {money(dish.price)}
          {UNIT_SUFFIX[dish.unit ?? 'portion']}
        </strong>
      </article>
    </Dialog>
  )
}
