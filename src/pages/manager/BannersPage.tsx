import { useEffect, useId, useRef, useState } from 'react'
import { useManagerUser } from '../../api/manager/auth'
import { managerService } from '../../api/manager/service'
import {
  BANNER_DESCRIPTION_MAX,
  BANNER_TITLE_MAX,
  moveBanner,
  removeBanner,
  saveBanner,
  toggleBanner,
  useBanners,
  validateBanner,
  type Banner,
  type BannerDraft,
} from '../../api/storefront/banners'
import { Dialog } from '../../components/billing/ui'
import { MENU_IMAGE_TYPES, validateMenuImage } from '../../components/manager/menuDraft'
import { Icon, PageHeading, Panel } from '../../components/manager/ui'
import '../../components/manager/menu.css'

const EMPTY: BannerDraft = {
  title: '',
  description: '',
  imageUrl: '',
  link: '/menu',
  visible: true,
}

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

function BannerDialog({ banner, onClose }: { banner?: Banner; onClose: () => void }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<BannerDraft>(banner ?? EMPTY)
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState(banner?.imageUrl ?? '')
  const [problem, setProblem] = useState<{ field: string; message: string }>()
  const [saving, setSaving] = useState(false)

  useEffect(() => () => void (file && URL.revokeObjectURL(preview)), [file, preview])

  const set = <K extends keyof BannerDraft>(key: K, value: BannerDraft[K]) => {
    setDraft((old) => ({ ...old, [key]: value }))
    if (problem?.field === key) setProblem(undefined)
  }
  const choose = (picked?: File) => {
    if (!picked) return
    const error = validateMenuImage(picked)
    if (error) return setProblem({ field: 'imageUrl', message: error })
    setProblem(undefined)
    setFile(picked)
    setPreview(URL.createObjectURL(picked))
  }
  const fail = (field: string, message: string) => {
    setProblem({ field, message })
    requestAnimationFrame(() => document.getElementById(`${id}-${field}`)?.focus())
  }
  async function submit() {
    if (saving) return
    const check = validateBanner({ ...draft, imageUrl: file ? 'pending' : draft.imageUrl })
    if (check) return fail(check.field, check.message)
    setSaving(true)
    try {
      const imageUrl = file
        ? await managerService.uploadMenuImage(file.type, await readBase64(file))
        : draft.imageUrl
      if (!imageUrl) throw new Error('Máy chủ chưa trả về đường dẫn ảnh. Vui lòng thử lại.')
      await saveBanner({ ...draft, imageUrl }, banner?.id)
      onClose()
    } catch (error) {
      fail('imageUrl', error instanceof Error ? error.message : 'Không lưu được ảnh quảng bá.')
    } finally {
      setSaving(false)
    }
  }
  const error = (field: string) =>
    problem?.field === field && (
      <span className="k-field-error" role="alert">
        {problem.message}
      </span>
    )

  return (
    <Dialog
      wide
      title={banner ? 'Sửa ảnh quảng bá' : 'Thêm ảnh quảng bá'}
      subtitle="Nhập tiêu đề, giới thiệu, chọn ảnh và đặt đường dẫn khi khách nhấn vào ảnh quảng bá."
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <button
            type="button"
            className="k-btn k-btn--secondary"
            disabled={saving}
            onClick={onClose}
          >
            Hủy
          </button>
          <button type="submit" className="k-btn k-btn--primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu ảnh quảng bá'}
          </button>
        </>
      }
    >
      <div className="m-banner-form">
        <div className="k-field">
          <label className="k-label" htmlFor={`${id}-title`}>
            Tên ảnh quảng bá *
          </label>
          <input
            id={`${id}-title`}
            className="k-input"
            maxLength={BANNER_TITLE_MAX}
            value={draft.title}
            aria-invalid={problem?.field === 'title' || undefined}
            onChange={(event) => set('title', event.target.value)}
          />
          {error('title')}
        </div>
        <div className="k-field">
          <label className="k-label" htmlFor={`${id}-description`}>
            Giới thiệu chi tiết
          </label>
          <textarea
            id={`${id}-description`}
            className="k-input"
            rows={3}
            maxLength={BANNER_DESCRIPTION_MAX}
            value={draft.description}
            onChange={(event) => set('description', event.target.value)}
          />
          <small className="m-muted">
            Chữ nhỏ bên dưới tiêu đề. {draft.description.length}/{BANNER_DESCRIPTION_MAX} ký tự.
          </small>
          {error('description')}
        </div>
        <div className="k-field">
          <label className="k-label" htmlFor={`${id}-link`}>
            Đường dẫn Xem thêm *
          </label>
          <input
            id={`${id}-link`}
            className="k-input"
            value={draft.link}
            aria-invalid={problem?.field === 'link' || undefined}
            onChange={(event) => set('link', event.target.value)}
          />
          <small className="m-muted">Nhập đường dẫn trong website hoặc URL http(s) đầy đủ.</small>
          {error('link')}
        </div>
        <div className="k-field">
          <span className="k-label">Hình ảnh *</span>
          <div className="m-banner-image">
            {preview ? (
              <img src={preview} alt="Xem trước ảnh quảng bá" />
            ) : (
              <span className="m-banner-image-empty">
                <Icon name="image" size={26} />
              </span>
            )}
            <div>
              <input
                ref={input}
                type="file"
                hidden
                accept={MENU_IMAGE_TYPES.join(',')}
                onChange={(event) => {
                  choose(event.currentTarget.files?.[0])
                  event.currentTarget.value = ''
                }}
              />
              <button
                type="button"
                id={`${id}-imageUrl`}
                className="k-btn k-btn--secondary"
                disabled={saving}
                onClick={() => input.current?.click()}
              >
                {preview ? 'Đổi ảnh' : 'Chọn ảnh'}
              </button>
              <p className="m-muted">
                Ảnh JPEG, PNG hoặc WebP, tối đa 5 MB. Ảnh ngang phù hợp nhất với trang chủ.
              </p>
            </div>
          </div>
          {error('imageUrl')}
        </div>
        <label className="m-check-row">
          <input
            type="checkbox"
            checked={draft.visible}
            onChange={(event) => set('visible', event.target.checked)}
          />
          Hiển thị trên trang chủ
        </label>
      </div>
    </Dialog>
  )
}

export default function BannersPage() {
  const banners = useBanners()
  const user = useManagerUser()!
  const [editing, setEditing] = useState<Banner | 'new'>()
  const [removing, setRemoving] = useState<Banner>()
  const [failure, setFailure] = useState('')
  const run = (action: Promise<unknown>) => {
    setFailure('')
    action.catch((error) =>
      setFailure(error instanceof Error ? error.message : 'Không lưu được thay đổi.'),
    )
  }
  const canManage = user.permissions.includes('menu.manage')

  return (
    <>
      <PageHeading
        title="Ảnh quảng bá trang chủ"
        description="Quản lý tiêu đề, giới thiệu, hình ảnh và đường dẫn của từng ảnh quảng bá."
        actions={
          canManage && (
            <button
              type="button"
              className="k-btn k-btn--primary"
              onClick={() => setEditing('new')}
            >
              <Icon name="plusCircle" />
              Thêm ảnh quảng bá
            </button>
          )
        }
      />
      <Panel
        title="Tất cả ảnh quảng bá"
        aside={<span className="m-muted">{banners.length} ảnh quảng bá trên trang chủ</span>}
      >
        {banners.length === 0 ? (
          <div className="m-empty">
            <Icon name="image" size={24} />
            <p>Chưa có ảnh quảng bá. Thêm ảnh đầu tiên để giới thiệu nhà hàng trên trang chủ.</p>
          </div>
        ) : (
          <ul className="m-banner-list">
            {banners.map((banner, index) => (
              <li key={banner.id} className={banner.visible ? undefined : 'is-hidden'}>
                <img src={banner.imageUrl} alt="" />
                <div>
                  <strong>{banner.title}</strong>
                  {banner.description && <span>{banner.description}</span>}
                  <small>Đường dẫn: {banner.link}</small>
                  {!banner.visible && <small className="m-featured-label">Đang ẩn</small>}
                </div>
                {canManage && (
                  <div className="m-icon-actions">
                    <button
                      type="button"
                      className="m-icon-btn"
                      aria-label={`Đưa ${banner.title} lên trên`}
                      title="Lên trên"
                      disabled={index === 0}
                      onClick={() => run(moveBanner(banner.id, -1))}
                    >
                      <Icon name="arrowUp" size={16} />
                    </button>
                    <button
                      type="button"
                      className="m-icon-btn"
                      aria-label={`Đưa ${banner.title} xuống dưới`}
                      title="Xuống dưới"
                      disabled={index === banners.length - 1}
                      onClick={() => run(moveBanner(banner.id, 1))}
                    >
                      <Icon name="arrowDown" size={16} />
                    </button>
                    <button
                      type="button"
                      className="m-icon-btn"
                      aria-label={`${banner.visible ? 'Ẩn' : 'Hiện'} ${banner.title}`}
                      title={banner.visible ? 'Ẩn khỏi trang chủ' : 'Hiện trên trang chủ'}
                      onClick={() => run(toggleBanner(banner.id))}
                    >
                      <Icon name={banner.visible ? 'eyeOff' : 'eye'} size={16} />
                    </button>
                    <button
                      type="button"
                      className="m-icon-btn"
                      aria-label={`Chỉnh sửa ${banner.title}`}
                      title="Chỉnh sửa"
                      onClick={() => setEditing(banner)}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    <button
                      type="button"
                      className="m-icon-btn m-danger"
                      aria-label={`Xóa ảnh quảng bá ${banner.title}`}
                      title="Xóa ảnh quảng bá"
                      onClick={() => setRemoving(banner)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {failure && (
        <p className="k-field-error" role="alert">
          {failure}
        </p>
      )}
      <p className="m-footnote">
        Ảnh quảng bá được lưu trên máy chủ; mọi máy đăng nhập đều thấy và trang chủ khách đọc từ đó.
      </p>
      {editing && (
        <BannerDialog
          key={editing === 'new' ? 'new' : editing.id}
          banner={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
        />
      )}
      {removing && (
        <Dialog
          title="Xóa ảnh quảng bá?"
          subtitle={`“${removing.title}” sẽ bị gỡ khỏi trang chủ. Thao tác này không thể hoàn tác.`}
          onClose={() => setRemoving(undefined)}
          onSubmit={() => {
            run(removeBanner(removing.id))
            setRemoving(undefined)
          }}
          footer={
            <>
              <button
                type="button"
                className="k-btn k-btn--secondary"
                onClick={() => setRemoving(undefined)}
              >
                Hủy
              </button>
              <button type="submit" className="k-btn k-btn--danger">
                Xóa ảnh quảng bá
              </button>
            </>
          }
        >
          <p className="m-muted">Bạn có thể ẩn ảnh thay vì xóa nếu muốn dùng lại sau.</p>
        </Dialog>
      )}
    </>
  )
}
