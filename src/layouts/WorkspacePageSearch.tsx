import { useState } from 'react'
import { matchesSearch } from '../api/manager/labels'
import { Icon } from '../components/billing/Icon'
import { KitchenLink } from '../components/kitchen/KitchenLink'
import type { StaffNavItem } from './StaffWorkspace'

export function WorkspacePageSearch({ pages }: { pages: StaffNavItem[] }) {
  const [query, setQuery] = useState('')
  const results = pages.filter((page) => matchesSearch(query, page.label))

  return (
    <section className="staff-page-search" aria-labelledby="staff-page-search-title">
      <h1 id="staff-page-search-title">Tìm trang</h1>
      <label htmlFor="staff-page-query">Tên trang</label>
      <div className="staff-page-query">
        <Icon name="search" size={18} />
        <input
          id="staff-page-query"
          type="search"
          value={query}
          placeholder="Ví dụ, Tổng quan"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <p aria-live="polite">
        {results.length ? `${results.length} trang` : 'Không tìm thấy trang nào.'}
      </p>
      {results.length > 0 && (
        <ul>
          {results.map((page) => (
            <li key={page.to}>
              <KitchenLink to={page.to}>
                <Icon name={page.icon} size={19} />
                <span>{page.label}</span>
                <Icon name="chevronRight" size={16} />
              </KitchenLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
