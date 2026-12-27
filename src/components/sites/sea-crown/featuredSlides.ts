export interface FeaturedSlide {
  key: string
  title: string
  description: string
  image: string
  alt: string
  /** Set only for banners from the API; the built-in dishes have no link. */
  link?: string
  /** Banner photos are full-bleed pictures; the built-in dishes are cut-out images. */
  photo: boolean
}

interface PublicBanner {
  id: string
  title: string
  description: string
  imageUrl: string
  link: string
  visible: boolean
}

const SAFE_LINK = /^(\/(?!\/)\S*|https?:\/\/[^\s/]+\S*)$/i

/** Visible banners with an image, in the order the API returns; empty when there are none. */
export function slidesFromBanners(banners: readonly PublicBanner[] | null | undefined) {
  return (banners ?? [])
    .filter((b) => b.visible !== false && b.imageUrl?.trim() && b.title?.trim())
    .map<FeaturedSlide>((b) => ({
      key: `banner-${b.id}`,
      title: b.title.trim(),
      description: b.description?.trim() ?? '',
      image: b.imageUrl,
      alt: b.title.trim(),
      link: SAFE_LINK.test(b.link?.trim() ?? '') ? b.link.trim() : undefined,
      photo: true,
    }))
}

/** Banners win when there is at least one; otherwise the built-in dishes are shown. */
export const pickSlides = (fromApi: FeaturedSlide[], fallback: FeaturedSlide[]) =>
  fromApi.length > 0 ? fromApi : fallback
