import { useEffect, useId, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import { useManagerUser } from '../../api/manager/auth'
import { money } from '../../api/manager/dates'
import { confirmPreorderImpact } from '../../api/manager/menuImpact'
import { managerService } from '../../api/manager/service'
import { patchMenuMeta, useMenuMeta } from '../../api/storefront/menuMeta'
import type { MenuCategory, MenuItem } from '../../api/manager/types'
import {
  MENU_DESCRIPTION_MAX_LENGTH,
  MENU_IMAGE_TYPES,
  MENU_ITEM_STATUSES,
  MENU_ITEM_UNITS,
  MENU_NAME_MAX_LENGTH,
  MENU_PRICE_MAX,
  menuCategoryOptions,
  validateMenuDraft,
  validateMenuImage,
  type MenuDraft,
} from '../../components/manager/menuDraft'
import { Button, Icon, Link, PageHeading, Panel, Status } from '../../components/manager/ui'
import { ImageCropDialog } from '../../components/shared/ImageCropDialog'
import { MenuPreview } from '../../components/manager/MenuPreview'
import { SelectMenu } from '../../components/shared/SelectMenu'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { managerPath, navigate } from '../../routes/managerRouter'
import '../../components/manager/menu.css'

type PhotoDraft = { url: string; file?: File; original?: File; uploadedUrl?: string }
type MenuItemRoute = 'menu-new' | 'menu-edit' | 'menu-delete'

const MENU_PATH = managerPath('menu')
const BACK_LABEL = 'Về thực đơn'

function readBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh. Hãy chọn ảnh khác.'))
    reader.readAsDataURL(file)
  })
}

function imageError(reason: unknown) {
  if (reason instanceof ApiError) {
    if (reason.status === 400) return 'Ảnh không hợp lệ. Chỉ nhận PNG, JPG hoặc WebP tối đa 5 MB.'
    if (reason.status === 503) return 'Máy chủ chưa cấu hình lưu trữ ảnh.'
    if (reason.status === 502) return 'Không tải được ảnh lên. Vui lòng thử lại.'
    if (reason.status === 401 || reason.status === 403) return 'Bạn không có quyền tải ảnh.'
    if (reason.status === 0) return 'Không kết nối được máy chủ hoặc tải ảnh quá lâu.'
  }
  return reason instanceof Error ? reason.message : 'Không tải được ảnh lên.'
}

function MenuItemEditor({
  item,
  categories,
  saveItem,
  onDone,
}: {
  item?: MenuItem
  categories: MenuCategory[]
  saveItem: (item: MenuItem) => Promise<string | undefined>
  onDone: () => void
}) {
  const id = useId()
  const fileInput = useRef<HTMLInputElement>(null)
  const submitting = useRef(false)
  const [draft, setDraft] = useState<MenuDraft>({
    name: item?.name ?? '',
    description: item?.description ?? '',
    categoryId: item?.categoryId ?? categories.find((category) => category.visible)?.id ?? '',
    price: item ? String(item.price) : '',
    status: item?.status ?? 'AVAILABLE',
    unit: item?.unit ?? 'portion',
  })
  const [photo, setPhoto] = useState<PhotoDraft>({ url: item?.image ?? '' })
  const [failedPreview, setFailedPreview] = useState('')
  const [dragging, setDragging] = useState(false)
  const [phase, setPhase] = useState<'uploading' | 'saving' | null>(null)
  const [problem, setProblem] = useState<{ field: string; message: string }>()
  const [photoProblem, setPhotoProblem] = useState('')
  const meta = useMenuMeta()[item?.id ?? '']
  const [hidden, setHidden] = useState(item ? !!meta?.hidden : true)
  const [featured, setFeatured] = useState(!!meta?.featured)
  const [cropping, setCropping] = useState<File>()
  const [previewing, setPreviewing] = useState(false)
  const options = menuCategoryOptions(categories, item?.categoryId)
  const previewUrl = photo.file ? photo.url : ''
  const previewFailed = photo.url !== '' && failedPreview === photo.url

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function update<K extends keyof MenuDraft>(field: K, value: MenuDraft[K]) {
    setDraft((previous) => ({ ...previous, [field]: value }))
    if (problem?.field === field) setProblem(undefined)
  }

  function choosePhoto(files: FileList | null) {
    if (submitting.current || !files?.length) return
    if (files.length > 1) {
      setPhotoProblem('Chọn một ảnh đại diện cho mỗi món.')
      return
    }
    const file = files[0]
    const error = validateMenuImage(file)
    setPhotoProblem(error)
    if (error) return

    setCropping(file)
  }

  function applyCrop(cropped: File) {
    const original = cropping
    setCropping(undefined)
    setFailedPreview('')
    setPhoto({ url: URL.createObjectURL(cropped), file: cropped, original })
  }

  function focusField(field: string) {
    requestAnimationFrame(() => document.getElementById(`${id}-${field}`)?.focus())
  }

  async function submit(asDraft?: boolean) {
    if (submitting.current) return
    setProblem(undefined)
    const validation = validateMenuDraft(draft, options)
    if ('field' in validation) {
      setProblem(validation)
      focusField(validation.field)
      return
    }
    if (photo.file && previewFailed) {
      setPhotoProblem('Không mở được ảnh này. Hãy chọn ảnh khác.')
      focusField('photo')
      return
    }

    submitting.current = true
    try {
      if (!(await confirmPreorderImpact(item?.id ?? '', item?.status, draft.status))) return
      let image = photo.uploadedUrl ?? photo.url
      if (photo.file && !photo.uploadedUrl) {
        setPhase('uploading')
        setPhotoProblem('')
        try {
          image = await managerService.uploadMenuImage(
            photo.file.type,
            await readBase64(photo.file),
          )
          if (typeof image !== 'string' || !image)
            throw new Error('Máy chủ chưa trả về đường dẫn ảnh. Vui lòng thử lại.')
          setPhoto({ ...photo, uploadedUrl: image })
        } catch (error) {
          setPhotoProblem(imageError(error))
          focusField('photo')
          return
        }
      }

      setPhase('saving')
      const savedId = await saveItem({
        id: item?.id ?? '',
        updatedAt: item?.updatedAt ?? '',
        ...validation.values,
        image,
      })
      const savedHidden = asDraft ?? hidden
      const metaId = savedId ?? item?.id
      if (metaId) await patchMenuMeta(metaId, { hidden: savedHidden, featured })
      onDone()
    } catch (error) {
      setProblem({
        field: '',
        message: error instanceof Error ? error.message : 'Không lưu được món ăn.',
      })
      focusField('save-error')
    } finally {
      submitting.current = false
      setPhase(null)
    }
  }

  const fieldProps = (field: keyof MenuDraft) => ({
    id: `${id}-${field}`,
    disabled: phase !== null,
    'aria-invalid': problem?.field === field || undefined,
    'aria-describedby': problem?.field === field ? `${id}-${field}-error` : undefined,
  })
  const fieldError = (field: keyof MenuDraft) =>
    problem?.field === field && (
      <span className="k-field-error" id={`${id}-${field}-error`} role="alert">
        {problem.message}
      </span>
    )
  const imageHelpId = `${id}-image-help`
  const imageErrorId = `${id}-image-error`

  return (
    <>
      <Link className="m-menu-back" to={MENU_PATH}>
        <Icon name="chevronLeft" size={17} />
        {BACK_LABEL}
      </Link>
      <PageHeading
        title={item ? `Chỉnh sửa ${item.name}` : 'Thêm món ăn'}
        description="Nhập thông tin hiển thị trên thực đơn và thiết lập giá bán."
      />
      <nav className="m-menu-editor-nav" aria-label="Các phần của món ăn">
        <a href="#menu-information">Thông tin</a>
        <a href="#menu-image">Ảnh món ăn</a>
        <a href="#menu-price">Giá bán</a>
        <a href="#menu-status">Trạng thái</a>
      </nav>
      <form
        className="m-menu-editor"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="m-menu-editor-grid">
          <div className="m-menu-main-fields">
            <section className="m-menu-section" id="menu-information">
              <h2>Thông tin món ăn</h2>
              <div className="k-field">
                <label className="k-label" htmlFor={`${id}-name`}>
                  Tên món
                </label>
                <input
                  {...fieldProps('name')}
                  className="k-input"
                  required
                  maxLength={MENU_NAME_MAX_LENGTH}
                  value={draft.name}
                  onChange={(event) => update('name', event.target.value)}
                />
                {fieldError('name')}
              </div>
              <div className="k-field">
                <label className="k-label" htmlFor={`${id}-description`}>
                  Mô tả món
                </label>
                <textarea
                  {...fieldProps('description')}
                  className="k-input"
                  rows={4}
                  maxLength={MENU_DESCRIPTION_MAX_LENGTH}
                  value={draft.description}
                  onChange={(event) => update('description', event.target.value)}
                />
                {fieldError('description')}
              </div>
            </section>
            <section className="m-menu-section" id="menu-image">
              <h2>Ảnh món ăn</h2>
              <p className="m-muted">
                Ảnh được xén theo khung vuông trước khi tải lên và dùng làm ảnh đại diện của món.
              </p>
              <div
                className="m-menu-photo"
                data-dragging={dragging || undefined}
                onDragOver={(event) => {
                  event.preventDefault()
                  if (!submitting.current && event.dataTransfer.types.includes('Files')) {
                    event.dataTransfer.dropEffect = 'copy'
                    setDragging(true)
                  }
                }}
                onDragLeave={(event) => {
                  if (
                    !(event.relatedTarget instanceof Node) ||
                    !event.currentTarget.contains(event.relatedTarget)
                  )
                    setDragging(false)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragging(false)
                  choosePhoto(event.dataTransfer.files)
                }}
              >
                {photo.url && !previewFailed ? (
                  <img
                    key={photo.url}
                    className="m-menu-photo-preview"
                    src={photo.url}
                    alt={
                      draft.name.trim() ? `Ảnh món ${draft.name.trim()}` : 'Xem trước ảnh món ăn'
                    }
                    onError={() => {
                      setFailedPreview(photo.url)
                      if (photo.file) setPhotoProblem('Không mở được ảnh này. Hãy chọn ảnh khác.')
                    }}
                  />
                ) : (
                  <div className="m-menu-photo-preview m-menu-photo-placeholder" aria-hidden="true">
                    <Icon name="utensils" size={30} />
                  </div>
                )}
                <div className="m-menu-photo-controls">
                  <strong>
                    {photo.file?.name ??
                      (photo.url && !previewFailed ? 'Ảnh đại diện' : 'Chưa có ảnh hiển thị')}
                  </strong>
                  <p id={imageHelpId}>
                    Kéo thả hoặc chọn một ảnh PNG, JPG hoặc WebP, tối đa 5 MB. Ảnh sẽ được xén
                    vuông.
                  </p>
                  {!photo.url && <p>Ảnh đại diện hiển thị trong danh sách món ăn.</p>}
                  {photo.file && !previewFailed && (
                    <p>
                      {photo.uploadedUrl ? 'Đã tải ảnh lên.' : 'Ảnh sẽ được tải lên khi lưu món.'}
                    </p>
                  )}
                  <div className="m-menu-photo-buttons">
                    <input
                      ref={fileInput}
                      type="file"
                      accept={MENU_IMAGE_TYPES.join(',')}
                      hidden
                      disabled={phase !== null}
                      onChange={(event) => {
                        choosePhoto(event.currentTarget.files)
                        event.currentTarget.value = ''
                      }}
                    />
                    <button
                      type="button"
                      id={`${id}-photo`}
                      className="k-btn k-btn--secondary"
                      disabled={phase !== null}
                      aria-describedby={
                        photoProblem ? `${imageHelpId} ${imageErrorId}` : imageHelpId
                      }
                      onClick={() => fileInput.current?.click()}
                    >
                      {photo.url ? 'Đổi ảnh' : 'Chọn ảnh'}
                    </button>
                    {photo.original && (
                      <Button disabled={phase !== null} onClick={() => setCropping(photo.original)}>
                        Xén lại ảnh
                      </Button>
                    )}
                    {photo.url && (
                      <Button
                        disabled={phase !== null}
                        onClick={() => {
                          setPhoto({ url: '' })
                          setPhotoProblem('')
                        }}
                      >
                        Gỡ ảnh
                      </Button>
                    )}
                  </div>
                  {photoProblem && (
                    <span className="k-field-error" id={imageErrorId} role="alert">
                      {photoProblem}
                    </span>
                  )}
                </div>
              </div>
            </section>
            <section className="m-menu-section" id="menu-price">
              <h2>Giá bán</h2>
              <div className="m-menu-price-fields">
                <div className="k-field">
                  <label className="k-label" htmlFor={`${id}-price`}>
                    Giá bán (đồng)
                  </label>
                  <input
                    {...fieldProps('price')}
                    className="k-input"
                    type="number"
                    min={0}
                    max={MENU_PRICE_MAX}
                    step={1}
                    inputMode="numeric"
                    required
                    value={draft.price}
                    onChange={(event) => update('price', event.target.value)}
                  />
                  {fieldError('price')}
                </div>
                <div className="k-field">
                  <label className="k-label" htmlFor={`${id}-unit`}>
                    Đơn vị giá
                  </label>
                  <SelectMenu<MenuDraft['unit']>
                    block
                    id={`${id}-unit`}
                    buttonLabel="Đơn vị giá"
                    listLabel="Đơn vị giá"
                    value={draft.unit}
                    options={MENU_ITEM_UNITS}
                    disabled={phase !== null}
                    onChange={(value) => update('unit', value)}
                  />
                </div>
              </div>
            </section>
          </div>
          <section className="m-menu-section m-menu-status-fields" id="menu-status">
            <h2>Hiển thị &amp; danh mục</h2>
            <div className="k-field">
              <label className="k-label" htmlFor={`-visibility`}>
                Hiển thị trên cửa hàng
              </label>
              <SelectMenu<'draft' | 'active'>
                block
                id={`-visibility`}
                buttonLabel="Hiển thị trên cửa hàng"
                listLabel="Hiển thị trên cửa hàng"
                value={hidden ? 'draft' : 'active'}
                options={[
                  { value: 'active', label: 'Đang hiển thị' },
                  { value: 'draft', label: 'Bản nháp (đang ẩn)' },
                ]}
                disabled={phase !== null}
                onChange={(value) => setHidden(value === 'draft')}
              />
            </div>
            <label className="m-check-row">
              <input
                type="checkbox"
                checked={featured}
                disabled={phase !== null}
                onChange={(event) => setFeatured(event.target.checked)}
              />
              Món nổi bật
            </label>
            <div className="k-field">
              <label className="k-label" htmlFor={`${id}-status`}>
                Tình trạng kinh doanh
              </label>
              <SelectMenu<MenuDraft['status']>
                block
                id={`${id}-status`}
                buttonLabel="Tình trạng kinh doanh"
                listLabel="Tình trạng kinh doanh"
                value={draft.status}
                options={MENU_ITEM_STATUSES}
                disabled={phase !== null}
                onChange={(value) => update('status', value)}
              />
            </div>
            <div className="k-field">
              <label className="k-label" htmlFor={`${id}-categoryId`}>
                Danh mục
              </label>
              <SelectMenu
                block
                id={`${id}-categoryId`}
                buttonLabel="Danh mục"
                listLabel="Danh mục"
                value={draft.categoryId}
                options={[{ value: '', label: 'Chọn danh mục', disabled: true }, ...options]}
                disabled={phase !== null}
                invalid={problem?.field === 'categoryId'}
                describedBy={fieldProps('categoryId')['aria-describedby']}
                onChange={(value) => update('categoryId', value)}
              />
              {fieldError('categoryId')}
            </div>
            {!options.length && (
              <p className="m-muted">
                <Link to={managerPath('categories')}>Tạo danh mục hiển thị</Link> trước khi lưu món.
              </p>
            )}
          </section>
        </div>
        <footer className="m-menu-save-bar">
          {problem && !problem.field && (
            <p className="k-field-error" id={`${id}-save-error`} role="alert" tabIndex={-1}>
              {problem.message}
            </p>
          )}
          <div>
            <Button disabled={phase !== null} onClick={onDone}>
              Hủy thay đổi
            </Button>
            <Button disabled={phase !== null} onClick={() => setPreviewing(true)}>
              Xem trước
            </Button>
            <Button disabled={phase !== null} onClick={() => void submit(true)}>
              Lưu bản nháp
            </Button>
            <Button type="submit" primary disabled={phase !== null}>
              {phase === 'uploading'
                ? 'Đang tải ảnh…'
                : phase === 'saving'
                  ? 'Đang lưu…'
                  : hidden
                    ? 'Lưu món ăn'
                    : 'Lưu và hiển thị'}
            </Button>
          </div>
        </footer>
      </form>
      {cropping && (
        <ImageCropDialog
          file={cropping}
          onCancel={() => setCropping(undefined)}
          onConfirm={applyCrop}
        />
      )}
      {previewing && (
        <MenuPreview
          dish={{
            name: draft.name.trim(),
            description: draft.description,
            price: Number(draft.price) || 0,
            unit: draft.unit,
            image: photo.url,
            category: categories.find((category) => category.id === draft.categoryId)?.name ?? '',
          }}
          onClose={() => setPreviewing(false)}
        />
      )}
    </>
  )
}

function DeleteMenuItem({ item, onDone }: { item: MenuItem; onDone: () => void }) {
  const { execute } = useManagerData()
  const submitting = useRef(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (submitting.current) return
    submitting.current = true
    setDeleting(true)
    setError('')
    try {
      await execute({ type: 'menu.delete', id: item.id })
      onDone()
    } catch (reason) {
      setError(
        reason instanceof ApiError && reason.status === 409
          ? 'Món đã được gọi hoặc đặt trước nên không xóa được. Hãy chỉnh sửa và chuyển sang Ngừng bán.'
          : reason instanceof Error
            ? reason.message
            : 'Không xóa được món ăn.',
      )
    } finally {
      submitting.current = false
      setDeleting(false)
    }
  }

  return (
    <>
      <Link className="m-menu-back" to={MENU_PATH}>
        <Icon name="chevronLeft" size={17} />
        {BACK_LABEL}
      </Link>
      <PageHeading
        title={`Xóa món ${item.name}`}
        description="Kiểm tra món ăn trước khi xác nhận xóa khỏi thực đơn."
      />
      <Panel title="Xác nhận xóa món" className="m-menu-delete">
        <div>
          <p>
            <strong>{item.name}</strong> · {money(item.price)} · <Status value={item.status} />
          </p>
          <p>
            Chỉ xóa được món chưa có tham chiếu. Món đã được gọi trong đơn hàng phải chuyển sang
            Ngừng bán.
          </p>
          {error && (
            <p className="k-field-error" role="alert">
              {error}
            </p>
          )}
          <div className="m-menu-delete-actions">
            <Button disabled={deleting} onClick={onDone}>
              Hủy
            </Button>
            <button
              type="button"
              className="k-btn k-btn--danger"
              disabled={deleting}
              onClick={() => void remove()}
            >
              {deleting ? 'Đang xóa…' : 'Xóa món ăn'}
            </button>
          </div>
        </div>
      </Panel>
    </>
  )
}

export default function MenuItemPage({ page, id }: { page: MenuItemRoute; id: string }) {
  const { data, execute } = useManagerData()
  const user = useManagerUser()!
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  if (!data) return null

  const item = data.menu.find((entry) => entry.id === id)
  const onDone = () => {
    if (mounted.current) navigate(MENU_PATH, { replace: true })
  }
  if (!user.permissions.includes('menu.manage') || (page !== 'menu-new' && !item)) {
    return (
      <PageHeading
        title={
          !user.permissions.includes('menu.manage')
            ? 'Bạn không có quyền quản lý món ăn'
            : 'Không tìm thấy món ăn'
        }
        description="Mở thực đơn để xem các món hiện có."
        actions={
          <Link className="k-btn k-btn--secondary" to={MENU_PATH}>
            {BACK_LABEL}
          </Link>
        }
      />
    )
  }
  if (page === 'menu-delete' && item) return <DeleteMenuItem item={item} onDone={onDone} />

  return (
    <MenuItemEditor
      item={page === 'menu-edit' ? item : undefined}
      categories={[...data.categories].sort((a, b) => a.sort - b.sort)}
      saveItem={(entry) =>
        execute({ type: 'menu.save', creating: page === 'menu-new', item: entry })
      }
      onDone={onDone}
    />
  )
}
