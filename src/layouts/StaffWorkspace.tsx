import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { dateLabel, time } from '../api/manager/dates'
import { Icon, type IconName } from '../components/billing/Icon'
import { BrandLogo } from '../components/kitchen/BrandLogo'
import { initials } from '../components/kitchen/format'
import { KitchenLink } from '../components/kitchen/KitchenLink'
import { useNow } from '../hooks/kitchen/useNow'
import './StaffWorkspace.css'
import './ManagementWorkspace.css'

export interface StaffNavItem {
  to: string
  label: string
  icon: IconName
  group?: string
  current?: boolean
  count?: number
}

interface StaffWorkspaceProps {
  className: string
  mainClassName: string
  contentClassName: string
  mainId: string
  routeKey: string
  scrollKey?: string
  title: string
  workspace: string
  role: string
  name: string
  restaurant?: string
  home: string
  profile: string
  nav: StaffNavItem[]
  signOut: () => void
  search?: string
  notifications?: { to: string; unread: number }
  headingInContent?: boolean
  status?: ReactNode
  tools?: ReactNode
  accountLinks?: StaffNavItem[]
  children: ReactNode
  overlay?: ReactNode
}

export function StaffAvatar({ name }: { name: string }) {
  return (
    <span className="staff-avatar" aria-hidden="true">
      {initials(name)}
    </span>
  )
}

function StaffAccount({
  name,
  role,
  profile,
  links,
  signOut,
  routeKey,
}: {
  name: string
  role: string
  profile: string
  links?: StaffNavItem[]
  signOut: () => void
  routeKey: string
}) {
  const root = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const menu = root.current
    if (!menu) return
    menu.open = false
    const onPointer = (event: PointerEvent) => {
      if (!menu.contains(event.target as Node)) menu.open = false
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !menu.open) return
      menu.open = false
      menu.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [routeKey])
  const close = () => {
    if (root.current) root.current.open = false
  }
  return (
    <details className="staff-account" ref={root}>
      <summary aria-label={`Tài khoản ${name}`}>
        <StaffAvatar name={name} />
        <span className="staff-account-name">
          <strong>{name}</strong>
          <small>{role}</small>
        </span>
        <Icon name="chevronDown" size={13} />
      </summary>
      <div className="staff-account-menu">
        <div className="staff-account-heading">
          <strong>{name}</strong>
          <small>{role}</small>
        </div>
        {[{ to: profile, label: 'Cá nhân', icon: 'user' as const }, ...(links ?? [])].map(
          (link) => (
            <KitchenLink key={link.to} className="staff-nav-item" to={link.to} onClick={close}>
              <Icon name={link.icon} size={18} />
              <span>{link.label}</span>
            </KitchenLink>
          ),
        )}
        <button type="button" className="staff-nav-item staff-sign-out" onClick={signOut}>
          <Icon name="logout" size={18} />
          <span>Đăng xuất</span>
        </button>
      </div>
    </details>
  )
}

function StaffClock() {
  const now = useNow()
  return (
    <div className="staff-clock">
      <time dateTime={new Date(now).toISOString()}>{time(now)}</time>
      <span>{dateLabel(now)}</span>
    </div>
  )
}

const desktopQuery = '(min-width: 821px)'
const isDesktop = () => window.matchMedia(desktopQuery).matches

function subscribeToDesktop(change: () => void) {
  const media = window.matchMedia(desktopQuery)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}

export function StaffWorkspace({
  className,
  mainClassName,
  contentClassName,
  mainId,
  routeKey,
  scrollKey = routeKey,
  title,
  workspace,
  role,
  name,
  restaurant,
  home,
  profile,
  nav,
  signOut,
  notifications,
  search,
  status,
  tools,
  accountLinks,
  headingInContent = true,
  children,
  overlay,
}: StaffWorkspaceProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop)
  const mobileOpen = !desktop && drawerOpen
  const main = useRef<HTMLElement>(null)
  const previousScreen = useRef(scrollKey)
  const sidebar = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeNavigation = () => setDrawerOpen(false)
  const navigationExpanded = desktop ? !collapsed : mobileOpen
  const desktopLabel = collapsed ? 'Mở rộng điều hướng' : 'Thu gọn điều hướng'
  const mobileLabel = mobileOpen ? 'Đóng điều hướng' : 'Mở điều hướng'
  const navigationLabel = desktop ? desktopLabel : mobileLabel

  useEffect(() => {
    document.title = `${title} · RestoSphere ${workspace}`
  }, [title, workspace])
  useEffect(() => {
    main.current?.scrollTo({ top: 0 })
    if (previousScreen.current !== scrollKey) main.current?.focus({ preventScroll: true })
    previousScreen.current = scrollKey
  }, [scrollKey])
  useEffect(() => {
    if (!mobileOpen) return
    const trigger = menuButton.current
    const controls = () =>
      [...(sidebar.current?.querySelectorAll<HTMLElement>('a,button') ?? [])].filter(
        (element) => element.getClientRects().length > 0,
      )
    controls()[0]?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeNavigation()
      if (event.key !== 'Tab') return
      const items = controls()
      const first = items[0]
      const last = trigger ?? items.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    const unsubscribe = subscribeToDesktop(closeNavigation)
    document.addEventListener('keydown', onKey)
    return () => {
      unsubscribe()
      document.removeEventListener('keydown', onKey)
      trigger?.focus()
    }
  }, [mobileOpen])

  return (
    <div
      data-page={routeKey}
      className={`${className} staff-workspace${collapsed ? ' staff-workspace--collapsed' : ''}`}
    >
      <a className="staff-skip" href={`#${mainId}`} inert={mobileOpen}>
        Đến nội dung chính
      </a>
      {mobileOpen && (
        <button
          type="button"
          className="staff-nav-backdrop"
          tabIndex={-1}
          aria-label="Đóng điều hướng"
          onClick={closeNavigation}
        />
      )}
      <aside
        className={`staff-sidebar${mobileOpen ? ' is-open' : ''}`}
        ref={sidebar}
        id={`${mainId}-navigation`}
        aria-label={`Điều hướng ${workspace}`}
      >
        <KitchenLink className="staff-brand" to={home} onClick={closeNavigation} title={role}>
          <BrandLogo width={164} />
          <span className="staff-brand-context">
            <strong>{role}</strong>
            {restaurant && <small>{restaurant}</small>}
          </span>
        </KitchenLink>
        <nav className="staff-nav" aria-label={workspace}>
          {nav.map(({ to, label, icon, group, current, count = 0 }) => (
            <div key={to}>
              {group && <p className="staff-nav-group">{group}</p>}
              <KitchenLink
                className="staff-nav-item"
                to={to}
                title={label}
                aria-label={count > 0 ? `${label} (${count})` : label}
                aria-current={current ? 'page' : undefined}
                onClick={closeNavigation}
              >
                <Icon name={icon} size={18} />
                <span>{label}</span>
                {count > 0 && <b aria-hidden="true">{count > 99 ? '99+' : count}</b>}
              </KitchenLink>
            </div>
          ))}
        </nav>
      </aside>
      <div className={mainClassName}>
        <header className="staff-header">
          <div className="staff-header-start">
            <button
              type="button"
              className="staff-menu-button"
              ref={menuButton}
              aria-label={navigationLabel}
              aria-expanded={navigationExpanded}
              aria-controls={`${mainId}-navigation`}
              title={navigationLabel}
              onClick={() => {
                if (desktop) setCollapsed((value) => !value)
                else setDrawerOpen((value) => !value)
              }}
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="staff-breadcrumb">
              <span>{workspace}</span>
              <Icon name="chevronRight" size={13} />
              {headingInContent ? <strong>{title}</strong> : <h1>{title}</h1>}
            </div>
            {search && (
              <KitchenLink
                to={search}
                className="staff-search-link"
                aria-label="Tìm trang"
                aria-current={routeKey === 'search' ? 'page' : undefined}
                inert={mobileOpen}
              >
                <Icon name="search" size={17} />
                <span>Tìm trang</span>
              </KitchenLink>
            )}
          </div>
          <div className="staff-header-status" inert={mobileOpen}>
            {status}
          </div>
          <div className="staff-header-tools" inert={mobileOpen}>
            {tools}
            <StaffClock />
            {notifications && (
              <KitchenLink
                className="staff-bell"
                to={notifications.to}
                aria-current={
                  nav.some((item) => item.to === notifications.to && item.current)
                    ? 'page'
                    : undefined
                }
                aria-label={`Thông báo, ${notifications.unread} chưa đọc`}
              >
                <Icon name="bell" size={19} />
                {notifications.unread > 0 && (
                  <b aria-hidden="true">{notifications.unread > 9 ? '9+' : notifications.unread}</b>
                )}
              </KitchenLink>
            )}
            <StaffAccount
              name={name}
              role={role}
              profile={profile}
              links={accountLinks}
              signOut={signOut}
              routeKey={routeKey}
            />
          </div>
        </header>
        <main ref={main} id={mainId} className={contentClassName} tabIndex={-1} inert={mobileOpen}>
          {children}
        </main>
      </div>
      {overlay}
    </div>
  )
}
