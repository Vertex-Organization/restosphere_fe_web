import { useEffect, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import FooterPlayground from './FooterPlayground'
import { IntroCrab } from './IntroCrab'
import { asset, type Language } from './siteData'
import { usePublicRestaurant } from '../../../api/storefront/restaurant'
import { usePublicPages } from '../../../api/storefront/content'
import {
  bubbleSources,
  logoSource,
  restaurantName,
  socialLinks,
  telHref,
  type SocialKind,
} from '../../../api/storefront/restaurantView'
import './Shared.css'

export function SmoothScrolling() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lenis = new Lenis({
      autoRaf: true,
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
      smoothWheel: true,
      anchors: true,
    })
    const reset = () => lenis.scrollTo(0, { immediate: true, force: true })
    const synchronize = () => lenis.scrollTo(window.scrollY, { immediate: true, force: true })
    window.addEventListener('sandwich:scroll-top', reset)
    window.addEventListener('sandwich:scroll-sync', synchronize)
    lenis.on('scroll', ScrollTrigger.update)
    return () => {
      window.removeEventListener('sandwich:scroll-top', reset)
      window.removeEventListener('sandwich:scroll-sync', synchronize)
      lenis.destroy()
    }
  }, [])
  return null
}

const BRAND = "The Sea's Crown"
const DEFAULT_LOGO = asset('images/logo.png')

export function SocialIcon({ kind }: { kind: SocialKind }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === 'facebook' ? (
        <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8.5a.5.5 0 0 1 .5-.5Z" />
      ) : kind === 'instagram' ? (
        <>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </>
      ) : (
        <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
      )}
    </svg>
  )
}

const SOCIAL_LABELS: Record<SocialKind, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
}

/** Social pages configured in admin › Thông tin nhà hàng; hidden when none is set. */
function SocialLinks() {
  const links = socialLinks(usePublicRestaurant())
  if (!links.length) return null
  return (
    <div className="sb-social-links">
      {links.map(({ kind, url }) => (
        <a
          className="sb-social-icon"
          key={kind}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={SOCIAL_LABELS[kind]}
        >
          <SocialIcon kind={kind} />
        </a>
      ))}
    </div>
  )
}

function MagneticLink({
  href,
  current,
  children,
}: {
  href: string
  current: boolean
  children: ReactNode
}) {
  const wrapper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = wrapper.current
    if (
      !element ||
      window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches
    )
      return
    const move = (event: MouseEvent) => {
      const bounds = element.getBoundingClientRect()
      gsap.to(element, {
        x: (event.clientX - bounds.left - bounds.width / 2) * 0.35,
        y: (event.clientY - bounds.top - bounds.height / 2) * 0.35,
        duration: 0.4,
        ease: 'power3.out',
        overwrite: true,
      })
    }
    const leave = () => {
      gsap.to(element, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.4)', overwrite: true })
    }
    element.addEventListener('mousemove', move)
    element.addEventListener('mouseleave', leave)
    return () => {
      element.removeEventListener('mousemove', move)
      element.removeEventListener('mouseleave', leave)
      gsap.killTweensOf(element)
    }
  }, [])
  return (
    <div className="sb-magnetic-link" ref={wrapper}>
      <a className="sb-pill" href={href} aria-current={current ? 'page' : undefined}>
        {children}
      </a>
    </div>
  )
}

export function Header({ language, page }: { language: Language; page: string }) {
  const logo = useRef<HTMLAnchorElement>(null)
  const restaurant = usePublicRestaurant()
  const name = restaurantName(restaurant, BRAND)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches) return
    const move = (event: PointerEvent) => {
      logo.current?.style.setProperty(
        '--logo-x',
        `${(event.clientX / window.innerWidth - 0.5) * 48}px`,
      )
      logo.current?.style.setProperty(
        '--logo-y',
        `${(event.clientY / window.innerHeight - 0.5) * 24}px`,
      )
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])
  return (
    <header className="sb-header">
      <nav aria-label={language === 'en' ? 'Main navigation' : 'Điều hướng chính'}>
        <div className="sb-header-left">
          <SocialLinks />
          <div className="sb-languages">
            <a
              lang="vi"
              href={`/vi${page === '/' ? '' : page}`}
              aria-current={language === 'vi' ? 'true' : undefined}
              data-page-transition
            >
              VI
            </a>
            <span>/</span>
            <a
              lang="en"
              href={`/en${page === '/' ? '' : page}`}
              aria-current={language === 'en' ? 'true' : undefined}
              data-page-transition
            >
              EN
            </a>
          </div>
        </div>
        <a
          className="sb-logo"
          ref={logo}
          href={`/${language}`}
          data-page-transition
          aria-label={`${name} — ${language === 'en' ? 'Home' : 'Trang chủ'}`}
        >
          <img src={logoSource(restaurant, DEFAULT_LOGO)} width="76" height="76" alt="" />
        </a>
        <div className="sb-header-right">
          <MagneticLink href={`/${language}/menu`} current={page === '/menu'}>
            {language === 'en' ? 'Menu' : 'Thực đơn'}
          </MagneticLink>
          {/* Lookup sits in the header on every page so a guest can find or change a booking
              in one tap; on phones it is a round icon under "Đặt tiệc". */}
          <MagneticLink
            href={`/${language}/reservation-status`}
            current={page === '/reservation-status'}
          >
            <span className="sb-lookup">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
                <path
                  d="m16 16 4.5 4.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="sb-lookup-label">
                {language === 'en' ? 'Find my booking' : 'Tra cứu lịch đặt'}
              </span>
            </span>
          </MagneticLink>
          <MagneticLink href={`/${language}/catering`} current={page === '/catering'}>
            {language === 'en' ? 'Catering' : 'Đặt tiệc'}
          </MagneticLink>
        </div>
      </nav>
    </header>
  )
}

export function Intro() {
  const panel = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const crab = useRef<SVGSVGElement>(null)
  const firstVisit = useRef<boolean | null>(null)
  useLayoutEffect(() => {
    if (!panel.current || !line.current || !crab.current) return
    if (firstVisit.current === null) {
      try {
        firstVisit.current = !sessionStorage.getItem('intro-seen')
        sessionStorage.setItem('intro-seen', '1')
      } catch {
        firstVisit.current = true
      }
    }
    if (!firstVisit.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      panel.current.style.display = 'none'
      return
    }
    let timeline: gsap.core.Timeline | undefined
    const context = gsap.context(() => {
      const hero = Array.from(
        document.querySelectorAll('[data-hero-title], [data-hero-subtitle], [data-hero-button]'),
      )
      if (hero.length) gsap.set(hero, { autoAlpha: 0, y: 20 })
      gsap.set(panel.current, { display: 'block', xPercent: 0 })
      gsap.set(crab.current, { x: -400, transformOrigin: '50% 100%' })
    })
    const start = () => {
      context.add(() => {
        const shape = crab.current
        if (!shape) return
        // One step = one half-cycle of the tripod gait; 24 steps span the 2.2s run.
        const step = { duration: 0.09, ease: 'sine.inOut', yoyo: true, repeat: 23 }
        const legs = (phase: 'a' | 'b') => shape.querySelectorAll(`[data-crab-leg="${phase}"]`)
        timeline = gsap
          .timeline()
          .to(line.current, { width: window.innerWidth + 400, duration: 1.8, ease: 'power2.in' }, 0)
          .to(shape, { x: window.innerWidth + 400, duration: 2.2, ease: 'power3.in' }, 0)
          .to(shape, { rotation: -5, duration: 0.55, ease: 'power1.out' }, 0.25)
          .to(shape, { rotation: 0, duration: 0.18, ease: 'power3.in' }, 1.55)
          .fromTo(
            legs('a'),
            { rotation: 0 },
            { rotation: 12, transformOrigin: '100% 15%', ...step },
            0,
          )
          .fromTo(
            legs('b'),
            { rotation: 12 },
            { rotation: 0, transformOrigin: '100% 15%', ...step },
            0,
          )
          .to(shape.querySelector('[data-crab-body]'), { y: -4, ...step }, 0)
          .to(
            shape.querySelectorAll('[data-crab-claw]'),
            {
              rotation: 10,
              transformOrigin: '100% 100%',
              duration: 0.18,
              ease: 'sine.inOut',
              yoyo: true,
              repeat: 11,
            },
            0,
          )
          .to(panel.current, { xPercent: 200, duration: 1.4, ease: 'power3.inOut' }, 2.2)
          .call(
            () => {
              if (panel.current) panel.current.style.display = 'none'
              window.dispatchEvent(
                new CustomEvent('sandwich:page-enter', { detail: { reason: 'intro', delay: 0 } }),
              )
            },
            undefined,
            3.1,
          )
      })
    }
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start, { once: true })
    return () => {
      window.removeEventListener('load', start)
      timeline?.kill()
      context.revert()
    }
  }, [])
  return (
    <div className="sb-intro" ref={panel} aria-hidden="true">
      <div className="sb-intro-line" ref={line} />
      <IntroCrab ref={crab} />
    </div>
  )
}

export function BubbleLink({ href, children }: { href: string; children: React.ReactNode }) {
  const arrow = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <polyline points="18 8 18 18 8 18" />
      <line x1="18" y1="18" x2="5" y2="5" />
    </svg>
  )
  return (
    <a className="sb-bubble" data-hero-button="true" href={href}>
      <span className="sb-bubble-arrow">{arrow}</span>
      <span className="sb-bubble-content">{children}</span>
      <span className="sb-bubble-arrow sb-bubble-duplicate">{arrow}</span>
    </a>
  )
}

export function Footer({ language }: { language: Language }) {
  const en = language === 'en'
  const restaurant = usePublicRestaurant()
  const name = restaurantName(restaurant, BRAND)
  const tel = telHref(restaurant?.hotline)
  const pages = usePublicPages()
  return (
    <footer className="sb-footer">
      <img
        className="sb-footer-background"
        src={asset('images/logo.png')}
        alt=""
        aria-hidden="true"
      />
      <FooterPlayground sources={bubbleSources(restaurant, DEFAULT_LOGO)} />
      <div className="sb-footer-content">
        <div className="sb-footer-brand">
          <p>
            <img
              src="/sites/sea-crown/images/lobster-prawns.jpg"
              width="260"
              height="192"
              alt={
                en
                  ? "Lobster and prawns at The Sea's Crown"
                  : "Món tôm hùm và tôm tại The Sea's Crown"
              }
              loading="lazy"
            />
          </p>
          <small className="sb-desktop-credit">
            {en ? 'Site by' : 'Thiết kế bởi'}{' '}
            <a href="https://mikdevelopment.nl" target="_blank" rel="noopener noreferrer">
              Mik Development
            </a>
          </small>
        </div>
        <nav className="sb-footer-nav" aria-label={en ? 'Footer' : 'Chân trang'}>
          <a href={`/${language}`}>{en ? 'Home' : 'Trang chủ'}</a>
          <a href={`/${language}/menu`}>{en ? 'Menu' : 'Thực đơn'}</a>
          <a href={`/${language}/catering`}>{en ? 'Catering' : 'Đặt tiệc'}</a>
          <a href={`/${language}/reservation-status`}>
            {en ? 'Find my booking' : 'Tra cứu / đổi lịch đặt'}
          </a>
        </nav>
        <div className="sb-footer-contact">
          <div>
            <h3>{en ? 'Contact' : 'Liên hệ'}</h3>
            {restaurant?.email && <a href={`mailto:${restaurant.email}`}>{restaurant.email}</a>}
            {tel && <a href={tel}>{restaurant?.hotline}</a>}
            {restaurant?.address && <p>{restaurant.address}</p>}
          </div>
          {restaurant?.openingHours && (
            <div>
              <h3>{en ? 'Opening hours' : 'Giờ mở cửa'}</h3>
              <p>{restaurant.openingHours}</p>
            </div>
          )}
          <div className="sb-legal-links">
            <a href={`/${language}/privacy`}>{en ? 'Privacy' : 'Bảo mật'}</a>
            <a href={`/${language}/terms`}>{en ? 'Legal' : 'Điều khoản'}</a>
            {pages.map((page) => (
              <a key={page.id} href={`/${language}/pages/${page.slug}`}>
                {page.title}
              </a>
            ))}
          </div>
        </div>
        <div className="sb-footer-follow">
          <p>
            {en
              ? `Seafood, shared tables and stories from ${name}. Follow us for dishes to discover and moments from our kitchen.`
              : restaurant?.description ||
                `Hải sản tươi ngon, những bàn tiệc sum vầy và câu chuyện tại ${name}. Theo dõi nhà hàng để khám phá món ăn và những khoảnh khắc trong bếp.`}
          </p>
          {socialLinks(restaurant).length > 0 && (
            <div>
              <h3>{en ? 'Follow us' : 'Theo dõi chúng tôi'}</h3>
              <SocialLinks />
            </div>
          )}
        </div>
      </div>
      <small className="sb-mobile-credit">
        {en ? 'Site by' : 'Thiết kế bởi'}{' '}
        <a href="https://mikdevelopment.nl" target="_blank" rel="noopener noreferrer">
          Vertex Team
        </a>
      </small>
      <div className="sb-footer-playground" aria-hidden="true" />
    </footer>
  )
}
