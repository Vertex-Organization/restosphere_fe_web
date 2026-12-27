import { authenticatedRequest } from '../auth'
import { apiRequest } from '../client'
import { createRemoteStore } from './store'

export interface Banner {
  id: string
  title: string
  description: string
  imageUrl: string
  link: string
  visible: boolean
}
export type BannerDraft = Omit<Banner, 'id'>

export const BANNER_TITLE_MAX = 80
export const BANNER_DESCRIPTION_MAX = 500

const MANAGE = 'storefront/manage/banners'

/** The manager sees every banner, including hidden ones, in the order the home page uses. */
const store = createRemoteStore<Banner[]>([], () => authenticatedRequest<Banner[]>(MANAGE))
export const useBanners = store.use

/** What the public home page shows: visible banners only, no login needed. */
export const loadPublicBanners = () => apiRequest<Banner[]>('/storefront/banners')

/** In-site path or full http(s) URL. Blocks javascript:, data: and protocol-relative links. */
export const isSafeLink = (value: string) =>
  /^\/(?!\/)[^\s]*$/.test(value) || /^https?:\/\/[^\s/]+[^\s]*$/i.test(value)

export function validateBanner(
  draft: BannerDraft,
): { field: keyof BannerDraft; message: string } | null {
  const title = draft.title.trim()
  if (!title || title.length > BANNER_TITLE_MAX)
    return {
      field: 'title',
      message: `Tên ảnh quảng bá bắt buộc, tối đa ${BANNER_TITLE_MAX} ký tự.`,
    }
  if (draft.description.length > BANNER_DESCRIPTION_MAX)
    return { field: 'description', message: `Giới thiệu tối đa ${BANNER_DESCRIPTION_MAX} ký tự.` }
  if (!isSafeLink(draft.link.trim()))
    return { field: 'link', message: 'Nhập đường dẫn bắt đầu bằng / hoặc URL http(s) đầy đủ.' }
  if (!draft.imageUrl) return { field: 'imageUrl', message: 'Chọn một hình ảnh cho ảnh quảng bá.' }
  return null
}

const write = async (path: string, method: string, body?: unknown) => {
  await authenticatedRequest<unknown>(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  await store.refresh()
}

export async function saveBanner(draft: BannerDraft, id?: string) {
  const problem = validateBanner(draft)
  if (problem) throw new Error(problem.message)
  const clean = { ...draft, title: draft.title.trim(), link: draft.link.trim() }
  await write(id ? `${MANAGE}/${encodeURIComponent(id)}` : MANAGE, id ? 'PUT' : 'POST', clean)
}

export const removeBanner = (id: string) => write(`${MANAGE}/${encodeURIComponent(id)}`, 'DELETE')

export function toggleBanner(id: string) {
  const banner = store.get().find((b) => b.id === id)
  if (!banner) return Promise.resolve()
  return saveBanner({ ...banner, visible: !banner.visible }, id)
}

export const moveBanner = (id: string, direction: -1 | 1) =>
  write(`${MANAGE}/${encodeURIComponent(id)}/move`, 'POST', { direction })
