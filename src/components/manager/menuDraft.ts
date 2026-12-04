import type { MenuCategory, MenuItem } from '../../api/manager/types'

export const MENU_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const MENU_NAME_MAX_LENGTH = 150
export const MENU_DESCRIPTION_MAX_LENGTH = 1000
export const MENU_PRICE_MAX = 999_999_999_999

export const MENU_ITEM_STATUSES = [
  { value: 'AVAILABLE', label: 'Còn bán' },
  { value: 'SOLD_OUT', label: 'Tạm hết' },
  { value: 'DISCONTINUED', label: 'Ngừng bán' },
] satisfies { value: MenuItem['status']; label: string }[]

export const MENU_ITEM_UNITS = [
  { value: 'portion', label: 'Theo phần' },
  { value: 'glass', label: 'Theo ly' },
  { value: 'bottle', label: 'Theo chai' },
] satisfies { value: NonNullable<MenuItem['unit']>; label: string }[]

export type MenuDraft = Pick<MenuItem, 'name' | 'categoryId' | 'description' | 'status'> & {
  price: string
  unit: NonNullable<MenuItem['unit']>
}
type MenuDraftResult =
  | { field: 'name' | 'categoryId' | 'price' | 'description'; message: string }
  | { values: Omit<MenuDraft, 'price'> & { price: number } }

export function menuCategoryOptions(categories: MenuCategory[], currentId?: string) {
  return categories
    .filter((category) => category.visible || category.id === currentId)
    .map((category) => ({
      value: category.id,
      label: category.visible ? category.name : `${category.name} (đang ẩn)`,
    }))
}

export function validateMenuDraft(
  draft: MenuDraft,
  categoryOptions: ReturnType<typeof menuCategoryOptions>,
): MenuDraftResult {
  const name = draft.name.trim()
  if (!name || name.length > MENU_NAME_MAX_LENGTH)
    return { field: 'name', message: `Tên món bắt buộc, tối đa ${MENU_NAME_MAX_LENGTH} ký tự.` }
  if (draft.description.length > MENU_DESCRIPTION_MAX_LENGTH)
    return {
      field: 'description',
      message: `Mô tả món tối đa ${MENU_DESCRIPTION_MAX_LENGTH} ký tự.`,
    }
  if (!categoryOptions.some((category) => category.value === draft.categoryId))
    return { field: 'categoryId', message: 'Chọn một danh mục đang hiển thị.' }

  const price = draft.price.trim() === '' ? NaN : Number(draft.price)
  if (!Number.isSafeInteger(price) || price < 0 || price > MENU_PRICE_MAX)
    return { field: 'price', message: 'Giá món phải là số đồng nguyên không âm, tối đa 12 chữ số.' }

  return { values: { ...draft, name, price } }
}

export function validateMenuImage(file: Pick<File, 'type' | 'size'>): string {
  if (!MENU_IMAGE_TYPES.includes(file.type)) return 'Chỉ nhận ảnh PNG, JPG hoặc WebP.'
  if (file.size === 0) return 'Tệp ảnh trống. Hãy chọn ảnh khác.'
  if (file.size > MAX_IMAGE_BYTES) return 'Ảnh tối đa 5 MB.'
  return ''
}
