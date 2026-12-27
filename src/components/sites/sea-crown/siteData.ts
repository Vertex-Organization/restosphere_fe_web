export type Language = 'vi' | 'en'

export type CateringSection = 'booking' | 'preorder'

export const asset = (name: string) => `/sites/sea-crown/${name}`

export const cateringHref = (language: Language, section: CateringSection) =>
  `/${language}/catering#catering-${section}`

const sitePages = new Set([
  '/',
  '/menu',
  '/catering',
  '/privacy',
  '/terms',
  '/reservation-status',
  '/payment/result',
])

export const isSiteRoute = (pathname: string) => {
  const page = pathname.replace(/^\/(vi|nl|en)(?=\/|$)/, '').replace(/\/+$/, '') || '/'
  return sitePages.has(page) || /^\/pages\/[a-z0-9-]+$/.test(page)
}
