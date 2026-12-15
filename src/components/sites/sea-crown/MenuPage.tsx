import { useEffect, useMemo, useRef, useState } from 'react'
import type { Dish, MenuGroup } from '../../../api/menu/types'
import { useMenuData } from '../../../hooks/useMenuData'
import { searchable } from '../../kitchen/format'
import { DishDialog } from './menu/DishDialog'
import { MenuIcon } from './menu/MenuIcons'
import { DishCard } from './menu/DishCard'
import { COPY, SORT_ORDERS, type SortOrder } from './menu/menuCopy'
import './MenuPage.css'
import type { Language } from './siteData'

type MenuPageProps = { language: Language }

const assetRoot = '/sites/sea-crown/menus/'

type FoodFilters = {
  sort: SortOrder
  hideSoldOut: boolean
}

const NO_FOOD_FILTERS: FoodFilters = {
  sort: 'suggested',
  hideSoldOut: false,
}

/** Category chip id that means "every category of this tab". */
const ALL = 'all'

/** One active filter, shown as a removable chip while the panel is closed. */
type ActiveFilter = {
  key: string
  label: string
  remove: Partial<FoodFilters> | ((f: FoodFilters) => Partial<FoodFilters>)
}

export default function MenuPage({ language }: MenuPageProps) {
  const t = COPY[language]
  const { state, retry } = useMenuData()
  const [query, setQuery] = useState('')
  const [food, setFood] = useState<FoodFilters>(NO_FOOD_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [group, setGroup] = useState<MenuGroup>('food')
  const [category, setCategory] = useState(ALL)
  const gridTop = useRef<HTMLDivElement>(null)
  const stuck = useStuck(gridTop)

  const data = state.status === 'ready' ? state.data : null
  const categories = useMemo(() => new Map(data?.categories.map((c) => [c.id, c])), [data])
  const groupOf = useMemo(
    () =>
      (dish: Dish): MenuGroup =>
        categories.get(dish.categoryId)?.group ?? 'food',
    [categories],
  )
  const needle = searchable(query.trim())
  const listed = useMemo(
    () =>
      (data?.dishes ?? []).filter(
        (d) =>
          d.status !== 'DISCONTINUED' &&
          (!needle ||
            searchable(`${d.name[language]} ${d.name.vi} ${d.description[language]}`).includes(
              needle,
            )),
      ),
    [data, needle, language],
  )
  /** Matching dishes of each tab, before the category chip narrows them. */
  const byGroup = useMemo(() => {
    const visible = listed.filter((d) => matchesFood(d, food))
    return {
      food: visible.filter((d) => groupOf(d) === 'food'),
      drink: visible.filter((d) => groupOf(d) === 'drink'),
    } satisfies Record<MenuGroup, Dish[]>
  }, [listed, groupOf, food])

  /** Category chips of the current tab, only those with a matching dish. */
  const chips = useMemo(
    () =>
      (data?.categories ?? [])
        .filter((c) => c.group === group)
        .map((c) => ({
          id: c.id,
          label: c.name[language],
          count: byGroup[group].filter((d) => d.categoryId === c.id).length,
        }))
        .filter((chip) => chip.count > 0),
    [data, group, byGroup, language],
  )
  // A chip can disappear when the search narrows the list: fall back to "all".
  const activeCategory = chips.some((chip) => chip.id === category) ? category : ALL

  const shown = useMemo(
    () =>
      sortDishes(
        byGroup[group].filter((d) => activeCategory === ALL || d.categoryId === activeCategory),
        food.sort,
      ),
    [byGroup, group, activeCategory, food.sort],
  )
  const shownTitle =
    activeCategory === ALL
      ? group === 'food'
        ? t.food
        : t.drinks
      : (chips.find((chip) => chip.id === activeCategory)?.label ?? '')

  /** After a tab or chip change, bring the start of the grid back under the bar. */
  const showFromTop = () => {
    const grid = gridTop.current
    const bar = document.querySelector<HTMLElement>('.menu-tabbar')
    if (!grid || !bar) return
    const barTop = parseFloat(getComputedStyle(bar).top) || 0
    const target = window.scrollY + grid.getBoundingClientRect().top - barTop - bar.offsetHeight
    if (window.scrollY > target) window.scrollTo({ top: Math.max(0, target - 8) })
  }
  const pickGroup = (next: MenuGroup) => {
    setGroup(next)
    setCategory(ALL)
    document.querySelector('.menu-tabs')?.scrollTo({ left: 0 })
    showFromTop()
  }
  const pickCategory = (next: string) => {
    setCategory(next)
    showFromTop()
  }

  const update = (patch: Partial<FoodFilters>) => setFood((current) => ({ ...current, ...patch }))
  const clear = () => {
    setQuery('')
    setFood(NO_FOOD_FILTERS)
  }

  const active: ActiveFilter[] = [
    ...(food.sort !== 'suggested'
      ? [{ key: 'sort', label: t.sortLabel[food.sort], remove: { sort: 'suggested' as SortOrder } }]
      : []),
    ...(food.hideSoldOut
      ? [{ key: 'sold-out', label: t.hideSoldOut, remove: { hideSoldOut: false } }]
      : []),
  ]
  const removeFilter = (filter: ActiveFilter) =>
    setFood((current) => ({
      ...current,
      ...(typeof filter.remove === 'function' ? filter.remove(current) : filter.remove),
    }))

  // Escape closes the filter panel (the dish dialog handles its own Escape).
  useEffect(() => {
    if (!filtersOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !openId) setFiltersOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [filtersOpen, openId])

  const openDish = data?.dishes.find((d) => d.id === openId) ?? null
  const isDrink = (dish: Dish) => groupOf(dish) === 'drink'

  const clearButton = (
    <button type="button" className="sb-pill menu-empty-action" onClick={clear}>
      {t.clear}
    </button>
  )

  const filterButton = (
    <button
      type="button"
      className="menu-filter-toggle"
      aria-expanded={filtersOpen}
      aria-controls="menu-filter-panel"
      onClick={() => setFiltersOpen((open) => !open)}
    >
      <MenuIcon name="filter" size={16} />
      <span>{t.filters}</span>
      {active.length > 0 && <span className="menu-count">{active.length}</span>}
    </button>
  )

  const filterArea = (
    <>
      {filtersOpen && (
        <div id="menu-filter-panel" className="menu-filter-panel">
          <FilterGroup legend={t.sort}>
            {SORT_ORDERS.map((order) => (
              <button
                key={order}
                type="button"
                className="menu-toggle"
                aria-pressed={food.sort === order}
                onClick={() => update({ sort: order })}
              >
                {t.sortLabel[order]}
              </button>
            ))}
          </FilterGroup>
          <div className="menu-filter-panel-foot">
            <label className="menu-check">
              <input
                type="checkbox"
                checked={food.hideSoldOut}
                onChange={(e) => update({ hideSoldOut: e.target.checked })}
              />
              {t.hideSoldOut}
            </label>
            <span className="menu-filter-panel-buttons">
              {active.length > 0 && (
                <button
                  type="button"
                  className="menu-link"
                  onClick={() => setFood(NO_FOOD_FILTERS)}
                >
                  {t.clear}
                </button>
              )}
              <button type="button" className="sb-pill" onClick={() => setFiltersOpen(false)}>
                {t.close}
              </button>
            </span>
          </div>
        </div>
      )}
      {!filtersOpen && active.length > 0 && (
        <ul className="menu-active-filters">
          {active.map((filter) => (
            <li key={filter.key}>
              <button
                type="button"
                className="menu-active-chip"
                onClick={() => removeFilter(filter)}
                aria-label={t.removeFilter(filter.label)}
              >
                {filter.label}
                <MenuIcon name="close" size={12} />
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="menu-link" onClick={() => setFood(NO_FOOD_FILTERS)}>
              {t.clear}
            </button>
          </li>
        </ul>
      )}
    </>
  )

  return (
    <main id="main-content" className="menu-page">
      <header className="menu-heading">
        <div className="menu-heading-inner">
          <span className="menu-eyebrow">{t.eyebrow}</span>
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
          <label className="menu-search">
            <MenuIcon name="search" />
            <span className="menu-visually-hidden">{t.search}</span>
            <input
              type="search"
              value={query}
              placeholder={t.searchPlaceholder}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="menu-search-clear"
                onClick={() => setQuery('')}
                aria-label={t.clear}
              >
                <MenuIcon name="close" size={14} />
              </button>
            )}
          </label>
        </div>
      </header>

      {data && (
        <div className={`menu-tabbar${stuck ? ' is-stuck' : ''}`}>
          <div className="menu-tabbar-inner">
            <div className="menu-groups" role="tablist" aria-label={t.jumpTo}>
              {(['food', 'drink'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  className="menu-group"
                  aria-selected={group === key}
                  onClick={() => pickGroup(key)}
                >
                  {key === 'food' ? t.food : t.drinks}
                  <span>{byGroup[key].length}</span>
                </button>
              ))}
            </div>
            <nav className="menu-tabs" aria-label={t.category}>
              {[{ id: ALL, label: t.all, count: byGroup[group].length }, ...chips].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className="menu-tab"
                  aria-pressed={activeCategory === chip.id}
                  onClick={() => pickCategory(chip.id)}
                  title={chip.label}
                >
                  <span className="menu-tab-label">{chip.label}</span>
                  <span className="menu-tab-count">{chip.count}</span>
                </button>
              ))}
            </nav>
            {filterButton}
          </div>
          {filterArea}
        </div>
      )}

      {state.status === 'loading' && <MenuSkeleton label={t.loading} />}
      {state.status === 'error' && (
        <div className="menu-state" role="alert">
          <p>{t.error}</p>
          <button type="button" className="sb-pill" onClick={retry}>
            {t.retry}
          </button>
        </div>
      )}

      {data && (
        <>
          <section className="menu-results" ref={gridTop} aria-labelledby="menu-results-title">
            <header className="menu-results-head">
              <h2 id="menu-results-title">{shownTitle}</h2>
              <span>{t.count(shown.length)}</span>
            </header>
            {shown.length === 0 ? (
              <div className="menu-empty">
                <p>{group === 'food' ? t.empty : t.emptyDrinks}</p>
                {clearButton}
              </div>
            ) : (
              <ul className={`menu-grid menu-grid--${group}`}>
                {shown.map((dish, index) => (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    index={index}
                    variant={group}
                    language={language}
                    category={
                      activeCategory === ALL
                        ? categories.get(dish.categoryId)?.name[language]
                        : undefined
                    }
                    onOpen={setOpenId}
                  />
                ))}
              </ul>
            )}
          </section>

          <footer className="menu-notes">
            <p>{t.priceNote}</p>
            <p>{t.allergyNote}</p>
            <p className="menu-print">
              {t.print}:{' '}
              <a
                href={`${assetRoot}menu-${language}.svg`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.printMenu}
              </a>
              {' · '}
              <a
                href={`${assetRoot}drinks-${language}.svg`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.printDrinks}
              </a>
            </p>
          </footer>
        </>
      )}

      <DishDialog
        dish={openDish}
        dishes={data?.dishes ?? []}
        isDrink={isDrink}
        categoryOf={(dish) => categories.get(dish.categoryId)?.name[language]}
        language={language}
        onSelect={setOpenId}
        onClose={() => setOpenId(null)}
      />
    </main>
  )
}

function FilterGroup({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="menu-filter-group">
      <legend>{legend}</legend>
      <div className="menu-filter-options">{children}</div>
    </fieldset>
  )
}

function matchesFood(dish: Dish, filters: FoodFilters) {
  return !(filters.hideSoldOut && dish.status === 'SOLD_OUT')
}

/** Sold-out items always go last; otherwise keep menu order or sort by price. */
function sortDishes(dishes: Dish[], order: SortOrder) {
  const soldOut = (d: Dish) => (d.status === 'SOLD_OUT' ? 1 : 0)
  const price = (a: Dish, b: Dish) =>
    order === 'price-asc' ? a.price - b.price : order === 'price-desc' ? b.price - a.price : 0
  return [...dishes].sort((a, b) => soldOut(a) - soldOut(b) || price(a, b))
}

function MenuSkeleton({ label }: { label: string }) {
  return (
    <div className="menu-results" role="status" aria-label={label}>
      <ul className="menu-grid menu-grid--food" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="menu-card menu-card--food menu-card--skeleton" />
        ))}
      </ul>
    </div>
  )
}

/**
 * True once the sticky tab bar has reached its stuck position. The bar then
 * paints a dark strip behind the floating site header (see MenuPage.css).
 */
function useStuck(gridTop: React.RefObject<HTMLElement | null>) {
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const bar = document.querySelector<HTMLElement>('.menu-tabbar')
      if (!bar) return
      const barTop = parseFloat(getComputedStyle(bar).top) || 0
      setStuck(bar.getBoundingClientRect().top <= barTop + 1)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [gridTop])
  return stuck
}
