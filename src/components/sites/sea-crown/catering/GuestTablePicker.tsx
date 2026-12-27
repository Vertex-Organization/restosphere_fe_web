import { useId, useState, type ReactNode } from 'react'
import { asset, type Language } from '../siteData'
import { BOOKING_COPY } from './bookingCopy'
import {
  MAX_BOOKING_GUESTS,
  MIN_BOOKING_GUESTS,
  GUESTS_PER_PREVIEW_TABLE,
  normalizeGuestCount,
  previewTableGuests,
} from './guestSeating'
import './GuestTablePicker.css'

const dishes = [
  ['seared-scallops.png', 175, 147],
  ['oysters-caviar.png', 218, 177],
  ['lobster-ravioli.png', 205, 224],
  ['langoustine-crudo.png', 157, 218],
  ['chargrilled-octopus.png', 140, 175],
] as const

function DiningTable({ guests }: { guests: number }) {
  const id = useId()
  // Keep the same seats mounted so CSS can animate both entry and exit, including
  // when a new count interrupts an unfinished transition.
  const seats = Array.from({ length: GUESTS_PER_PREVIEW_TABLE }, (_, index) => ({
    angle: (index * 360) / Math.max(guests, index + 1),
    seated: index < guests,
  }))
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true" className="bk-dining-table">
      <defs>
        <radialGradient id={`${id}-wood`} cx="40%" cy="30%" r="75%">
          <stop offset="0" stopColor="#4b473e" />
          <stop offset="1" stopColor="#302d27" />
        </radialGradient>
        <radialGradient id={`${id}-plate`}>
          <stop offset="0.6" stopColor="#f3f0e8" />
          <stop offset="1" stopColor="#ded9ce" />
        </radialGradient>
      </defs>
      {seats.map(({ angle, seated }, i) => (
        <g
          key={i}
          style={{ transform: `rotate(${angle}deg)` }}
          className={`bk-dining-chair${seated ? ' is-seated' : ''}`}
        >
          <g className="bk-dining-chair-body">
            <rect
              x="179"
              y="25"
              width="42"
              height="45"
              rx="14"
              fill="#292722"
              stroke="#444139"
              strokeWidth="1.5"
            />
            <path
              d="M175 37 Q200 10 225 37"
              fill="none"
              stroke="#39362f"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </g>
        </g>
      ))}
      <circle cx="200" cy="207" r="145" fill="#000" opacity="0.35" />
      <circle
        cx="200"
        cy="200"
        r="145"
        fill={`url(#${id}-wood)`}
        stroke="#555147"
        strokeWidth="1.2"
      />
      <circle cx="200" cy="200" r="74" fill="#211f1b" opacity="0.4" />
      <circle cx="200" cy="204" r="71" fill="#48443c" stroke="#696358" strokeWidth="1" />
      {seats.map(({ angle, seated }, i) => (
        <g
          key={i}
          style={{ transform: `rotate(${angle}deg)` }}
          className={`bk-dining-place${seated ? ' is-seated' : ''}`}
        >
          <g className="bk-dining-place-body">
            <circle cx="202" cy="91" r="21" fill="#000" opacity="0.25" />
            <circle cx="200" cy="88" r="21" fill={`url(#${id}-plate)`} />
            <circle cx="200" cy="88" r="14" fill="none" stroke="#d7d1c6" strokeWidth="0.7" />
            <path
              d="M170 74v28m-3-28v9q3 5 6 0v-9m-3 0v10M230 74v28m0-28q-5 9 0 16"
              fill="none"
              stroke="#c0baab"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <circle
              cx="226"
              cy="119"
              r="8"
              fill="#d2cec0"
              fillOpacity="0.12"
              stroke="#938e80"
              strokeWidth="1.1"
            />
            <circle cx="226" cy="119" r="5.5" fill="none" stroke="#a5a092" strokeOpacity="0.4" />
          </g>
        </g>
      ))}
      {dishes.map(([file, x, y]) => (
        <image
          key={file}
          href={asset(`palazzo/images/${file}`)}
          x={x}
          y={y}
          width="46"
          height="46"
        />
      ))}
    </svg>
  )
}

export function GuestTablePicker({
  guests,
  onChange,
  language,
  error,
}: {
  guests: number
  onChange: (value: number) => void
  language: Language
  error?: ReactNode
}) {
  const t = BOOKING_COPY[language]
  const en = language === 'en'
  const tables = previewTableGuests(guests)
  // Keep an empty draft while editing so replacing a multi-digit count is natural.
  const [draft, setDraft] = useState<string | null>(null)
  const update = (value: number) => {
    onChange(normalizeGuestCount(value))
    setDraft(null)
  }
  const layout =
    tables.length === 1
      ? en
        ? 'One table, shared moments.'
        : 'Một bàn tiệc, trọn niềm vui.'
      : en
        ? `${tables.length} tables for your gathering.`
        : `${tables.length} bàn tiệc, cùng nhau sum vầy.`

  return (
    <section className="bk-seating" aria-labelledby="bk-seating-title">
      <div className="bk-seating-sticky">
        <span className="bk-seating-eyebrow">
          {en ? 'A seat for everyone' : 'Chỗ ngồi cho mọi người'}
        </span>
        <h3 id="bk-seating-title">
          {en ? 'Gather around' : 'Mời bạn'}
          <br />
          <em>{en ? 'the table.' : 'vào bàn.'}</em>
        </h3>
        <p className="bk-seating-intro">
          {en ? 'A few friends or the whole family.' : 'Vài người bạn hay cả đại gia đình.'}
        </p>
        <div className={`bk-seating-scene bk-seating-scene--${tables.length}`} aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <div
              className={`bk-seating-table${index < tables.length ? ' is-visible' : ''}`}
              key={index}
            >
              <DiningTable guests={tables[index] ?? 0} />
              <span>
                {en ? 'Table' : 'Bàn'} {index + 1} <b>·</b> {tables[index] ?? 0} {t.guestUnit}
              </span>
            </div>
          ))}
        </div>
        <label className="bk-seating-label" htmlFor="bk-guests">
          {t.guests}
        </label>
        <div className="bk-seating-counter">
          <button
            type="button"
            onClick={() => update(guests - 1)}
            disabled={guests <= MIN_BOOKING_GUESTS}
            aria-label={t.fewer}
          >
            −
          </button>
          <div>
            <input
              id="bk-guests"
              name="guests"
              type="number"
              inputMode="numeric"
              min={MIN_BOOKING_GUESTS}
              max={MAX_BOOKING_GUESTS}
              step="1"
              required
              value={draft ?? guests}
              aria-describedby="bk-seating-limit bk-seating-description"
              aria-invalid={!!error}
              onChange={(event) => {
                const value = event.target.value
                if (value === '') setDraft('')
                else update(Number(value))
              }}
              onBlur={() => setDraft(null)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                  event.preventDefault()
                  update(guests + (event.key === 'ArrowUp' ? 1 : -1))
                }
              }}
            />
            <span>{t.guestUnit}</span>
          </div>
          <button
            type="button"
            onClick={() => update(guests + 1)}
            disabled={guests >= MAX_BOOKING_GUESTS}
            aria-label={t.more}
          >
            +
          </button>
        </div>
        <p id="bk-seating-limit" className="bk-seating-limit">
          {en ? 'From 1 to 30 guests' : 'Từ 1 đến 30 khách'}
        </p>
        <div className="bk-seating-summary" role="status" aria-live="polite" aria-atomic="true">
          <strong>{layout}</strong>
          <span>
            {tables.map((count) => `${count} ${t.guestUnit}`).join(' + ')}
            {tables.length > 1 && ` = ${guests} ${t.guestUnit}`}
          </span>
        </div>
        <p id="bk-seating-description" className="bk-seating-note">
          {en
            ? 'Suggested seating. Our host will confirm the tables based on availability in your chosen area.'
            : 'Bố trí minh họa. Nhà hàng sẽ xác nhận bàn phù hợp theo chỗ trống trong khu vực bạn chọn.'}
        </p>
        {error}
      </div>
    </section>
  )
}
