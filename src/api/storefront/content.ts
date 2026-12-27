import { authenticatedRequest } from '../auth'
import { apiRequest } from '../client'
import { createRemoteStore } from './store'

export type ContentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
export interface ContentPage {
  id: string
  title: string
  slug: string
  body: string
  status: ContentStatus
  updatedAt: string
}
export type ContentDraft = Pick<ContentPage, 'title' | 'slug' | 'body'>

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đã xuất bản',
  ARCHIVED: 'Đã lưu trữ',
}
export const CONTENT_TITLE_MAX = 120
export const CONTENT_BODY_MAX = 20000

const MANAGE = 'storefront/manage/pages'

const store = createRemoteStore<ContentPage[]>([], () =>
  authenticatedRequest<ContentPage[]>(MANAGE),
)
export const useContentPages = store.use

/** The published pages and one page by slug, as the public site reads them. */
export const loadPublicPages = () => apiRequest<ContentPage[]>('/storefront/pages')
/** Published pages for the guest footer; empty until loaded or when the request fails. */
export const usePublicPages = createRemoteStore<ContentPage[]>([], loadPublicPages).use
export const loadPublicPage = (slug: string) =>
  apiRequest<ContentPage>(`/storefront/pages/${encodeURIComponent(slug)}`)

export const slugify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)

export function validateContent(
  draft: ContentDraft,
  pages: ContentPage[],
  id?: string,
): { field: keyof ContentDraft; message: string } | null {
  const title = draft.title.trim()
  if (!title || title.length > CONTENT_TITLE_MAX)
    return { field: 'title', message: `Tiêu đề bắt buộc, tối đa ${CONTENT_TITLE_MAX} ký tự.` }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug))
    return { field: 'slug', message: 'Đường dẫn chỉ gồm chữ thường, số và dấu gạch ngang.' }
  if (pages.some((page) => page.slug === draft.slug && page.id !== id))
    return { field: 'slug', message: 'Đường dẫn này đã được trang khác sử dụng.' }
  if (draft.body.length > CONTENT_BODY_MAX)
    return { field: 'body', message: `Nội dung tối đa ${CONTENT_BODY_MAX} ký tự.` }
  return null
}

const write = async (path: string, method: string, body?: unknown) => {
  await authenticatedRequest<unknown>(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  await store.refresh()
}

export async function saveContent(draft: ContentDraft, status: ContentStatus, id?: string) {
  const problem = validateContent(draft, store.get(), id)
  if (problem) throw new Error(problem.message)
  const body = { ...draft, title: draft.title.trim(), status }
  await write(id ? `${MANAGE}/${encodeURIComponent(id)}` : MANAGE, id ? 'PUT' : 'POST', body)
}

export const setContentStatus = (id: string, status: ContentStatus) =>
  write(`${MANAGE}/${encodeURIComponent(id)}/status`, 'PATCH', { status })

export const removeContent = (id: string) => write(`${MANAGE}/${encodeURIComponent(id)}`, 'DELETE')
