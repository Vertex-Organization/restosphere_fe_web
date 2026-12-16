/** What GET /storefront/restaurant returns; empty strings mean "not set". */
export interface PublicRestaurant {
  name: string
  description: string
  address: string
  hotline: string
  email: string
  openingHours: string
  facebook: string
  instagram: string
  tiktok: string
  logoUrl: string
  coverUrl: string
  bubbleImageUrls: string[]
  /** Admin › Cài đặt › Giờ mở cửa; ISO dayOfWeek (Monday 1), times as HH:mm. */
  weeklyHours?: { dayOfWeek: number; open: boolean; openTime: string; closeTime: string }[]
}

export type SocialKind = 'facebook' | 'instagram' | 'tiktok'

const httpsUrl = (value: string | undefined) => {
  const url = value?.trim() ?? ''
  return /^https:\/\/[^\s/]+\S*$/i.test(url) ? url : ''
}

/** Configured social pages only, in a fixed order; nothing configured means no links. */
export function socialLinks(restaurant: PublicRestaurant | null) {
  return (['facebook', 'instagram', 'tiktok'] as const)
    .map((kind) => ({ kind, url: httpsUrl(restaurant?.[kind]) }))
    .filter((link): link is { kind: SocialKind; url: string } => !!link.url)
}

/** `tel:` link for a hotline as typed by the admin; empty when there is no digit. */
export function telHref(phone: string | undefined) {
  const digits = (phone ?? '').replace(/[^\d+]/g, '')
  return /\d/.test(digits) ? `tel:${digits}` : ''
}

/** The configured logo, or the built-in red crab. */
export const logoSource = (restaurant: PublicRestaurant | null, fallback: string) =>
  httpsUrl(restaurant?.logoUrl) || fallback

/** Footer bubbles: configured bubble images, else the configured logo, else the built-in logo. */
export function bubbleSources(restaurant: PublicRestaurant | null, fallback: string) {
  const configured = (restaurant?.bubbleImageUrls ?? []).map(httpsUrl).filter(Boolean)
  return configured.length ? configured : [logoSource(restaurant, fallback)]
}

/** Restaurant name, or the brand name while the profile is not loaded. */
export const restaurantName = (restaurant: PublicRestaurant | null, fallback: string) =>
  restaurant?.name.trim() || fallback
