import { createLocalStore, isArray, newId } from './store'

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

const store = createLocalStore<ContentPage[]>('restosphere.content.pages.v1', [], isArray)
export const useContentPages = store.use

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

export function saveContent(draft: ContentDraft, status: ContentStatus, id?: string) {
  const pages = store.get()
  const problem = validateContent(draft, pages, id)
  if (problem) throw new Error(problem.message)
  const next = { ...draft, title: draft.title.trim(), status, updatedAt: new Date().toISOString() }
  store.set(
    id
      ? pages.map((page) => (page.id === id ? { ...page, ...next } : page))
      : [...pages, { ...next, id: newId() }],
  )
}

export function setContentStatus(id: string, status: ContentStatus) {
  store.set(
    store
      .get()
      .map((page) =>
        page.id === id ? { ...page, status, updatedAt: new Date().toISOString() } : page,
      ),
  )
}

export const removeContent = (id: string) => store.set(store.get().filter((page) => page.id !== id))
