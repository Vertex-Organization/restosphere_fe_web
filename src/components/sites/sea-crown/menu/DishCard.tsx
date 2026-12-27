import { useState, type CSSProperties } from 'react'
import type { Dish } from '../../../../api/menu/types'
import { asset, type Language } from '../siteData'
import { COPY, formatPrice } from './menuCopy'

/** No photo (or a broken link): the restaurant logo, greyed out, stands in. */
const PLACEHOLDER_LOGO = asset('images/logo.png')

type DishCardProps = {
  dish: Dish
  language: Language
  index: number
  variant: 'food' | 'drink'
  /** Category name shown above the dish name. */
  category?: string
  onOpen: (id: string) => void
}

/** One dish in the menu grid. */
export function DishCard({ dish, language, index, variant, category, onOpen }: DishCardProps) {
  const t = COPY[language]
  const soldOut = dish.status === 'SOLD_OUT'
  const [broken, setBroken] = useState(false)
  const style = { '--i': Math.min(index, 6) } as CSSProperties

  return (
    <li className={`menu-card menu-card--${variant}${soldOut ? ' is-sold-out' : ''}`} style={style}>
      <button
        type="button"
        className="menu-card-button"
        onClick={() => onOpen(dish.id)}
        aria-haspopup="dialog"
      >
        <span className="menu-card-media">
          {dish.imageUrl && !broken ? (
            <img
              src={dish.imageUrl}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              width={800}
              height={600}
              onError={() => setBroken(true)}
            />
          ) : (
            <span className="menu-card-placeholder" aria-hidden="true">
              <img src={PLACEHOLDER_LOGO} alt="" draggable={false} />
            </span>
          )}
          {soldOut && <span className="menu-card-flag">{t.soldOut}</span>}
          <span className="menu-card-price">{formatPrice(dish, language)}</span>
        </span>

        <span className="menu-card-body">
          {category && <span className="menu-card-category">{category}</span>}
          <span className="menu-card-name">{dish.name[language]}</span>

          {dish.description[language] && (
            <span className="menu-card-desc">{dish.description[language]}</span>
          )}
        </span>

        <span className="menu-card-go" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M5 12h13M13 6l6 6-6 6" />
          </svg>
        </span>
      </button>
    </li>
  )
}
