import { useState, type ReactNode } from 'react'
import { money } from '../../api/manager/dates'
import { useManagerUser } from '../../api/manager/auth'
import { optionsOf } from '../../api/manager/labels'
import { confirmPreorderImpact } from '../../api/manager/menuImpact'
import type { IconName } from '../../components/billing/Icon'
import type { MenuItem } from '../../api/manager/types'
import {
  MENU_PAGE_SIZE,
  MENU_SORTS,
  paginate,
  queryMenu,
  type MenuSort,
} from '../../api/storefront/menuCatalog'
import {
  patchMenuMeta,
  useMenuMeta,
  visibilityOf,
  VISIBILITY_LABELS,
  type MenuVisibility,
} from '../../api/storefront/menuMeta'
import { Dialog, DishThumb } from '../../components/billing/ui'
import { MENU_ITEM_STATUSES } from '../../components/manager/menuDraft'
import { MenuPreview } from '../../components/manager/MenuPreview'
import {
  DataTable,
  Filter,
  Icon,
  Link,
  PageHeading,
  Panel,
  Search,
  Status,
} from '../../components/manager/ui'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { managerPath } from '../../routes/managerRouter'
import '../../components/manager/menu.css'

const UNIT_SUFFIX = { portion: '', glass: '/ly', bottle: '/chai' }
const VISIBILITY_TONE: Record<MenuVisibility, string> = {
  ACTIVE: 'AVAILABLE',
  DRAFT: 'SOLD_OUT',
  ARCHIVED: 'DISCONTINUED',
}

function IconAction({
  icon,
  label,
  onClick,
  danger,
  pressed,
}: {
  icon: IconName
  label: string
  onClick: () => void
  danger?: boolean
  pressed?: boolean
}) {
  return (
    <button
      type="button"
      className={`m-icon-btn${danger ? ' m-danger' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <Icon name={icon} size={16} />
    </button>
  )
}

function Photo({ item, size = 48 }: { item: MenuItem; size?: number }) {
  return (
    <span
      key={item.image}
      className="m-dish-photo"
      style={{ width: size, height: size }}
      onErrorCapture={(event) => {
        event.currentTarget.dataset.failed = 'true'
      }}
    >
      <DishThumb url={item.image} size={size} />
      <Icon name="utensils" size={18} />
    </span>
  )
}

export default function MenuPage() {
  const { data, execute } = useManagerData()
  const user = useManagerUser()!
  const metas = useMenuMeta()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [visibility, setVisibility] = useState<MenuVisibility | ''>('')
  const [sort, setSort] = useState<MenuSort>('updated')
  const [page, setPage] = useState(1)
  const [preview, setPreview] = useState<MenuItem>()
  const [archiving, setArchiving] = useState<MenuItem>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  if (!data) return null

  const canManage = user.permissions.includes('menu.manage')
  const categories = [...data.categories].sort((a, b) => a.sort - b.sort)
  const categoryNames = new Map(categories.map((item) => [item.id, item.name]))
  const filtered = queryMenu(data.menu, metas, { query, category, visibility, sort })
  const view = paginate(filtered, page)
  const attention = data.menu.filter((item) => item.status === 'SOLD_OUT').length

  const reset =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setPage(1)
    }
  async function run(action: () => Promise<unknown>, done: string) {
    if (busy) return
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
      setMessage({ text: done })
    } catch (error) {
      setMessage({
        text: error instanceof Error ? error.message : 'Không thực hiện được thao tác.',
        error: true,
      })
    } finally {
      setBusy(false)
    }
  }
  const save = (item: MenuItem, patch: Partial<MenuItem>, creating = false) =>
    execute({ type: 'menu.save', creating, item: { ...item, ...patch } })
  const duplicate = (item: MenuItem) =>
    run(async () => {
      const id = await save(item, { id: '', name: `${item.name} (bản sao)`.slice(0, 150) }, true)
      if (id) await patchMenuMeta(id, { hidden: true })
    }, `Đã sao chép “${item.name}” thành bản nháp.`)

  const headers = ['Món ăn', 'Danh mục', 'Giá bán', 'Trạng thái', canManage ? 'Thao tác' : '']
  let actions: (item: MenuItem) => ReactNode = () => null
  if (canManage)
    actions = (item) => {
      const state = visibilityOf(item, metas[item.id])
      const featured = !!metas[item.id]?.featured
      return (
        <div className="m-icon-actions">
          <IconAction
            icon="eye"
            label={`Xem trước ${item.name}`}
            onClick={() => setPreview(item)}
          />
          <Link
            className="m-icon-btn"
            to={managerPath('menu-edit', item.id)}
            title="Chỉnh sửa"
            aria-label={`Chỉnh sửa ${item.name}`}
          >
            <Icon name="edit" size={16} />
          </Link>
          <IconAction
            icon="copy"
            label={`Sao chép thành bản nháp ${item.name}`}
            onClick={() => void duplicate(item)}
          />
          {state !== 'ARCHIVED' && (
            <>
              <IconAction
                icon="star"
                pressed={featured}
                label={`${featured ? 'Bỏ nổi bật' : 'Đánh dấu nổi bật'} ${item.name}`}
                onClick={() =>
                  void run(
                    async () => patchMenuMeta(item.id, { featured: !featured }),
                    featured ? 'Đã bỏ nổi bật.' : 'Đã đánh dấu nổi bật.',
                  )
                }
              />
              <IconAction
                icon={state === 'DRAFT' ? 'eye' : 'eyeOff'}
                label={`${state === 'DRAFT' ? 'Hiển thị trên cửa hàng' : 'Ẩn khỏi cửa hàng'} ${item.name}`}
                onClick={() =>
                  void run(
                    async () => patchMenuMeta(item.id, { hidden: state !== 'DRAFT' }),
                    state === 'DRAFT'
                      ? 'Món đã hiển thị trở lại.'
                      : 'Món đã được ẩn khỏi cửa hàng.',
                  )
                }
              />
            </>
          )}
          <IconAction
            icon={state === 'ARCHIVED' ? 'undo' : 'archive'}
            danger={state !== 'ARCHIVED'}
            label={`${state === 'ARCHIVED' ? 'Khôi phục' : 'Lưu trữ'} ${item.name}`}
            onClick={() =>
              state === 'ARCHIVED'
                ? void run(() => save(item, { status: 'AVAILABLE' }), 'Đã khôi phục món ăn.')
                : setArchiving(item)
            }
          />
        </div>
      )
    }

  return (
    <>
      <PageHeading
        title="Thực đơn"
        description="Quản lý thông tin, hình ảnh, giá bán và tình trạng hiển thị của món ăn."
        actions={
          <>
            <button
              type="button"
              className="k-btn k-btn--secondary"
              aria-pressed={visibility === 'ARCHIVED'}
              onClick={() => reset(setVisibility)(visibility === 'ARCHIVED' ? '' : 'ARCHIVED')}
            >
              <Icon name="archive" />
              {visibility === 'ARCHIVED' ? 'Xem món đang bán' : 'Xem món lưu trữ'}
            </button>
            <Link className="k-btn k-btn--secondary" to={managerPath('categories')}>
              Quản lý danh mục
            </Link>
            {canManage && (
              <Link className="k-btn k-btn--primary" to={managerPath('menu-new')}>
                <Icon name="plusCircle" />
                Thêm món ăn
              </Link>
            )}
          </>
        }
      />
      <Panel
        title="Tất cả món ăn"
        className="m-menu-catalog"
        aside={
          <span className="m-muted">
            {filtered.length} / {data.menu.length} món
            {attention > 0 && ` · ${attention} món tạm hết`}
          </span>
        }
      >
        <div className="m-toolbar m-menu-toolbar">
          <div>
            <span aria-hidden="true">Tìm món</span>
            <Search
              label="Tìm món"
              value={query}
              onChange={reset(setQuery)}
              placeholder="Tìm tên món…"
            />
          </div>
          <div>
            <span aria-hidden="true">Danh mục</span>
            <Filter
              label="Danh mục"
              value={category}
              onChange={reset(setCategory)}
              options={[{ value: '', label: 'Tất cả danh mục' }, ...optionsOf(categories)]}
            />
          </div>
          <div>
            <span aria-hidden="true">Hiển thị</span>
            <Filter
              label="Trạng thái hiển thị"
              value={visibility}
              onChange={(value) => reset(setVisibility)(value as MenuVisibility | '')}
              options={[
                { value: '', label: 'Đang hiển thị và nháp' },
                ...(Object.keys(VISIBILITY_LABELS) as MenuVisibility[]).map((value) => ({
                  value,
                  label: VISIBILITY_LABELS[value],
                })),
              ]}
            />
          </div>
          <div>
            <span aria-hidden="true">Sắp xếp theo</span>
            <Filter
              label="Sắp xếp theo"
              value={sort}
              onChange={(value) => reset(setSort)(value as MenuSort)}
              options={MENU_SORTS.map((option) => ({ ...option }))}
            />
          </div>
        </div>
        <DataTable headers={headers} empty={!filtered.length}>
          {view.rows.map((item) => {
            const state = visibilityOf(item, metas[item.id])
            return (
              <tr key={item.id} className={state === 'ARCHIVED' ? 'm-row-muted' : undefined}>
                <td>
                  <div className="m-dish">
                    <Photo item={item} />
                    <div>
                      {canManage ? (
                        <Link className="m-menu-item-link" to={managerPath('menu-edit', item.id)}>
                          {item.name}
                        </Link>
                      ) : (
                        <strong>{item.name}</strong>
                      )}
                      {item.description && <small>{item.description}</small>}
                      {metas[item.id]?.featured && (
                        <span className="m-featured-label">
                          <Icon name="star" size={12} /> Nổi bật
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td>{categoryNames.get(item.categoryId) ?? '—'}</td>
                <td className="m-num">
                  {money(item.price)}
                  {UNIT_SUFFIX[item.unit ?? 'portion']}
                </td>
                <td>
                  <div className="m-status-stack">
                    <Status value={VISIBILITY_TONE[state]} label={VISIBILITY_LABELS[state]} />
                    {state !== 'ARCHIVED' && item.status === 'SOLD_OUT' && (
                      <Status
                        value="SOLD_OUT"
                        label={
                          MENU_ITEM_STATUSES.find((option) => option.value === 'SOLD_OUT')?.label
                        }
                      />
                    )}
                  </div>
                </td>
                {canManage && <td>{actions(item)}</td>}
              </tr>
            )
          })}
        </DataTable>
        <div className="m-table-footer m-menu-pager">
          <span>
            {filtered.length
              ? `Hiển thị ${(view.page - 1) * MENU_PAGE_SIZE + 1}–${(view.page - 1) * MENU_PAGE_SIZE + view.rows.length} / ${filtered.length} món`
              : 'Không có món phù hợp'}
          </span>
          <div>
            <span>
              Trang {view.page} / {view.pages}
            </span>
            <button
              type="button"
              className="k-btn k-btn--secondary"
              disabled={view.page <= 1}
              onClick={() => setPage(view.page - 1)}
            >
              Trước
            </button>
            <button
              type="button"
              className="k-btn k-btn--secondary"
              disabled={view.page >= view.pages}
              onClick={() => setPage(view.page + 1)}
            >
              Sau
            </button>
          </div>
        </div>
        {message && (
          <p
            className={message.error ? 'k-field-error' : 'm-muted'}
            role={message.error ? 'alert' : 'status'}
          >
            {message.text}
          </p>
        )}
      </Panel>
      <p className="m-footnote">
        Thay đổi giá bán chỉ áp dụng cho lượt gọi mới. Món lưu trữ được ẩn khỏi cửa hàng nhưng lịch
        sử đơn hàng vẫn được giữ lại.
      </p>
      {preview && (
        <MenuPreview
          dish={{ ...preview, category: categoryNames.get(preview.categoryId) ?? '' }}
          onClose={() => setPreview(undefined)}
        />
      )}
      {archiving && (
        <Dialog
          title="Lưu trữ món ăn?"
          subtitle={`“${archiving.name}” sẽ được ẩn khỏi cửa hàng. Lịch sử đơn hàng vẫn được giữ lại và bạn có thể khôi phục sau.`}
          onClose={() => setArchiving(undefined)}
          onSubmit={() => {
            const item = archiving
            setArchiving(undefined)
            void run(async () => {
              if (!(await confirmPreorderImpact(item.id, item.status, 'DISCONTINUED')))
                throw new Error('Đã hủy, món ăn chưa được lưu trữ.')
              await save(item, { status: 'DISCONTINUED' })
            }, 'Đã lưu trữ món ăn.')
          }}
          footer={
            <>
              <button
                type="button"
                className="k-btn k-btn--secondary"
                onClick={() => setArchiving(undefined)}
              >
                Hủy
              </button>
              <button type="submit" className="k-btn k-btn--danger">
                Lưu trữ món ăn
              </button>
            </>
          }
        >
          <p className="m-muted">Món đã lưu trữ chỉ hiện khi bạn chọn “Xem món lưu trữ”.</p>
        </Dialog>
      )}
    </>
  )
}
