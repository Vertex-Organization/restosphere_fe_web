import { createLocalStore, isArray, newId } from './store'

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

const store = createLocalStore<Banner[]>('restosphere.banners.v1', [], isArray)
export const useBanners = store.use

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

export function saveBanner(draft: BannerDraft, id?: string) {
  const problem = validateBanner(draft)
  if (problem) throw new Error(problem.message)
  const clean = { ...draft, title: draft.title.trim(), link: draft.link.trim() }
  const all = store.get()
  store.set(
    id ? all.map((b) => (b.id === id ? { ...clean, id } : b)) : [...all, { ...clean, id: newId() }],
  )
}

export const removeBanner = (id: string) => store.set(store.get().filter((b) => b.id !== id))

export function toggleBanner(id: string) {
  store.set(store.get().map((b) => (b.id === id ? { ...b, visible: !b.visible } : b)))
}

export function moveBanner(id: string, direction: -1 | 1) {
  const all = [...store.get()]
  const from = all.findIndex((b) => b.id === id)
  const to = from + direction
  if (from < 0 || to < 0 || to >= all.length) return
  ;[all[from], all[to]] = [all[to], all[from]]
  store.set(all)
}
