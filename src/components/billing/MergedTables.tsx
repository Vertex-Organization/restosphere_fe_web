import { useState } from 'react'
import type { BillView } from '../../api/billing/selectors'
import { Icon } from './Icon'

/**
 * A merged bill is named by its representative table; `· ghép N bàn` opens the member tables.
 * Renders nothing for a single-table bill.
 */
export function MergedTables({
  view,
}: {
  view: Pick<BillView, 'merged' | 'tables' | 'representative'>
}) {
  const [open, setOpen] = useState(false)
  if (!view.merged) return null
  return (
    <span className="c-merged">
      <button
        type="button"
        className="c-merged-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        · ghép {view.tables.length} bàn
        <Icon name="chevronDown" size={13} />
      </button>
      {open && (
        <span className="c-merged-list" aria-label="Các bàn trong nhóm ghép">
          {view.tables.map((t) => (
            <span
              key={t.id}
              className={
                t.id === view.representative.id
                  ? 'c-merged-code c-merged-code--rep'
                  : 'c-merged-code'
              }
              title={t.id === view.representative.id ? 'Bàn đại diện' : undefined}
            >
              {t.code}
            </span>
          ))}
        </span>
      )}
    </span>
  )
}
