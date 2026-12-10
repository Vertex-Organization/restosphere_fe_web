import { useId, useState } from 'react'
import {
  CONTENT_BODY_MAX,
  CONTENT_STATUS_LABELS,
  CONTENT_TITLE_MAX,
  removeContent,
  saveContent,
  setContentStatus,
  slugify,
  useContentPages,
  validateContent,
  type ContentPage,
  type ContentStatus,
} from '../../api/storefront/content'
import { Button, DataTable, Icon, Modal, PageHeader } from '../../components/admin/ui'
import { SelectMenu } from '../../components/shared/SelectMenu'
import { adminPath, navigate, useAdminUrl } from '../../routes/adminRouter'

const STATUS_TONE: Record<ContentStatus, string> = {
  DRAFT: 'a-badge--warning',
  PUBLISHED: 'a-badge--success',
  ARCHIVED: 'a-badge--muted',
}
const STATUSES = Object.keys(CONTENT_STATUS_LABELS) as ContentStatus[]
const PAGE_SIZE = 10
const LIST = adminPath('content')

function StatusPill({ status }: { status: ContentStatus }) {
  return (
    <span className={`a-badge ${STATUS_TONE[status]}`}>
      <i />
      {CONTENT_STATUS_LABELS[status]}
    </span>
  )
}

function ContentEditor({ page }: { page?: ContentPage }) {
  const id = useId()
  const pages = useContentPages()
  const [title, setTitle] = useState(page?.title ?? '')
  const [slug, setSlug] = useState(page?.slug ?? '')
  const [slugTouched, setSlugTouched] = useState(!!page)
  const [body, setBody] = useState(page?.body ?? '')
  const [problem, setProblem] = useState<{ field: string; message: string }>()
  const [previewing, setPreviewing] = useState(false)

  const save = async (status: ContentStatus) => {
    const draft = { title, slug, body }
    const check = validateContent(draft, pages, page?.id)
    if (check) {
      setProblem(check)
      document.getElementById(`${id}-${check.field}`)?.focus()
      return
    }
    try {
      await saveContent(draft, status, page?.id)
      navigate(LIST)
    } catch (error) {
      setProblem({
        field: 'body',
        message: error instanceof Error ? error.message : 'Không lưu được trang.',
      })
    }
  }
  const error = (field: string) => (problem?.field === field ? problem.message : undefined)

  return (
    <>
      <PageHeader
        title={page ? 'Chỉnh sửa trang nội dung' : 'Thêm trang nội dung'}
        description="Soạn nội dung, xem trước bản nháp rồi xuất bản trang lên website."
        actions={
          <Button onClick={() => navigate(LIST)}>
            <Icon name="arrowLeft" size={16} /> Về danh sách trang
          </Button>
        }
      />
      <form
        className="a-settings-stack"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save(page?.status ?? 'DRAFT')
        }}
      >
        <section className="a-section-card">
          <header>
            <div className="a-section-heading">
              <div>
                <h2>Nội dung trang</h2>
                <p>Tiêu đề, đường dẫn và phần nội dung hiển thị cho khách.</p>
              </div>
            </div>
          </header>
          <div className="a-section-body a-form-grid">
            <div className="a-field">
              <label htmlFor={`${id}-title`}>Tiêu đề trang *</label>
              <input
                id={`${id}-title`}
                className="a-input"
                maxLength={CONTENT_TITLE_MAX}
                value={title}
                aria-invalid={!!error('title')}
                onChange={(event) => {
                  setTitle(event.target.value)
                  if (!slugTouched) setSlug(slugify(event.target.value))
                }}
              />
              {error('title') && (
                <small className="a-field-error" role="alert">
                  {error('title')}
                </small>
              )}
            </div>
            <div className="a-field">
              <label htmlFor={`${id}-slug`}>Đường dẫn (slug) *</label>
              <input
                id={`${id}-slug`}
                className="a-input"
                value={slug}
                aria-invalid={!!error('slug')}
                onChange={(event) => {
                  setSlugTouched(true)
                  setSlug(event.target.value)
                }}
              />
              {error('slug') ? (
                <small className="a-field-error" role="alert">
                  {error('slug')}
                </small>
              ) : (
                <small>Địa chỉ trang: /pages/{slug || '…'}</small>
              )}
            </div>
            <div className="a-field">
              <label htmlFor={`${id}-body`}>Nội dung</label>
              <textarea
                id={`${id}-body`}
                className="a-input a-content-body"
                rows={14}
                maxLength={CONTENT_BODY_MAX}
                value={body}
                aria-invalid={!!error('body')}
                onChange={(event) => setBody(event.target.value)}
              />
              <small>
                Dòng trống tách đoạn. {body.length}/{CONTENT_BODY_MAX} ký tự.
              </small>
              {error('body') && (
                <small className="a-field-error" role="alert">
                  {error('body')}
                </small>
              )}
            </div>
          </div>
        </section>
        <div className="a-content-savebar">
          <Button onClick={() => navigate(LIST)}>Hủy</Button>
          <Button onClick={() => setPreviewing(true)}>Xem trước</Button>
          <Button type="submit">Lưu bản nháp</Button>
          <Button tone="primary" onClick={() => save('PUBLISHED')}>
            Xuất bản
          </Button>
        </div>
      </form>
      {previewing && (
        <Modal
          wide
          title={title || 'Trang chưa đặt tên'}
          description={`Bản xem trước · /pages/${slug || '…'}`}
          onClose={() => setPreviewing(false)}
          footer={<Button onClick={() => setPreviewing(false)}>Đóng</Button>}
        >
          <div className="a-content-preview">
            {(body.trim() ? body.split(/\n{2,}/) : ['Chưa có nội dung.']).map(
              (paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ),
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

export default function AdminContentPage({ view = 'list' }: { view?: 'list' | 'new' | 'edit' }) {
  const pages = useContentPages()
  const { params } = useAdminUrl()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<ContentStatus | ''>('')
  const [current, setCurrent] = useState(1)
  const [removing, setRemoving] = useState<ContentPage>()
  const [failure, setFailure] = useState('')
  const run = (action: Promise<unknown>) => {
    setFailure('')
    action.catch((error) =>
      setFailure(error instanceof Error ? error.message : 'Không lưu được thay đổi.'),
    )
  }

  if (view === 'new') return <ContentEditor key="new" />
  if (view === 'edit') {
    const page = pages.find((entry) => entry.id === params.get('page'))
    return page ? (
      <ContentEditor key={page.id} page={page} />
    ) : (
      <>
        <PageHeader
          title="Không tìm thấy trang"
          description="Trang nội dung này không còn tồn tại."
        />
        <Button onClick={() => navigate(LIST)}>Về danh sách trang</Button>
      </>
    )
  }

  const needle = query.trim().toLowerCase()
  const rows = pages
    .filter(
      (page) =>
        (!status || page.status === status) &&
        (!needle || page.title.toLowerCase().includes(needle) || page.slug.includes(needle)),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const total = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const page = Math.min(current, total)
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const reset = () => {
    setQuery('')
    setStatus('')
    setCurrent(1)
  }

  return (
    <>
      <PageHeader
        title="Trang nội dung"
        description="Soạn nội dung, xem trước bản nháp và xuất bản trang lên website."
        actions={
          <Button
            tone="primary"
            icon="plusCircle"
            onClick={() => navigate(adminPath('content/new'))}
          >
            Thêm trang
          </Button>
        }
      />
      <section className="a-panel">
        <header className="a-panel-head">
          <div className="a-panel-heading">
            <div>
              <h2>Tất cả trang</h2>
              <p>{rows.length} trang phù hợp</p>
            </div>
          </div>
          {(query || status) && (
            <Button tone="quiet" onClick={reset}>
              Đặt lại bộ lọc
            </Button>
          )}
        </header>
        <div className="a-toolbar">
          <input
            className="a-input"
            aria-label="Tìm trang"
            placeholder="Tiêu đề hoặc đường dẫn"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setCurrent(1)
            }}
          />
          <SelectMenu
            value={status}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              ...STATUSES.map((value) => ({ value, label: CONTENT_STATUS_LABELS[value] })),
            ]}
            buttonLabel="Lọc trạng thái trang"
            listLabel="Lọc trạng thái trang"
            onChange={(next) => {
              setStatus(next as ContentStatus | '')
              setCurrent(1)
            }}
          />
        </div>
        <DataTable
          labels={['Tiêu đề trang', 'Đường dẫn', 'Trạng thái', 'Cập nhật', 'Thao tác']}
          empty={!rows.length}
          emptyText={
            pages.length
              ? 'Không có trang phù hợp bộ lọc.'
              : 'Chưa có trang nội dung nào. Bấm “Thêm trang” để bắt đầu.'
          }
        >
          <>
            {shown.map((entry) => (
              <tr key={entry.id}>
                <td>
                  <strong>{entry.title}</strong>
                </td>
                <td>/pages/{entry.slug}</td>
                <td>
                  <StatusPill status={entry.status} />
                </td>
                <td>{new Date(entry.updatedAt).toLocaleDateString('vi-VN')}</td>
                <td>
                  <div className="a-row-actions">
                    <Button
                      onClick={() => navigate(adminPath('content/edit', undefined, entry.id))}
                    >
                      Chỉnh sửa
                    </Button>
                    {entry.status === 'PUBLISHED' ? (
                      <Button onClick={() => run(setContentStatus(entry.id, 'DRAFT'))}>
                        Gỡ xuất bản
                      </Button>
                    ) : entry.status === 'DRAFT' ? (
                      <Button onClick={() => run(setContentStatus(entry.id, 'PUBLISHED'))}>
                        Xuất bản
                      </Button>
                    ) : (
                      <Button onClick={() => run(setContentStatus(entry.id, 'DRAFT'))}>
                        Khôi phục
                      </Button>
                    )}
                    {entry.status !== 'ARCHIVED' && (
                      <Button onClick={() => run(setContentStatus(entry.id, 'ARCHIVED'))}>
                        Lưu trữ
                      </Button>
                    )}
                    {entry.status === 'ARCHIVED' && (
                      <Button tone="danger" onClick={() => setRemoving(entry)}>
                        Xóa
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </>
        </DataTable>
        <div className="a-toolbar">
          <Button disabled={page <= 1} onClick={() => setCurrent(page - 1)}>
            Trước
          </Button>
          <span>
            Trang {page} / {total}
          </span>
          <Button disabled={page >= total} onClick={() => setCurrent(page + 1)}>
            Sau
          </Button>
        </div>
      </section>
      {failure && (
        <p className="a-inline-warning" role="alert">
          {failure}
        </p>
      )}
      {removing && (
        <Modal
          title="Xóa trang nội dung?"
          description={`“${removing.title}” sẽ bị xóa vĩnh viễn. Chỉ trang đã lưu trữ mới xóa được.`}
          onClose={() => setRemoving(undefined)}
          footer={
            <>
              <Button onClick={() => setRemoving(undefined)}>Hủy</Button>
              <Button
                tone="danger"
                onClick={() => {
                  run(removeContent(removing.id))
                  setRemoving(undefined)
                }}
              >
                Xóa trang
              </Button>
            </>
          }
        >
          <p>Bạn có thể giữ trang ở trạng thái lưu trữ nếu muốn dùng lại sau.</p>
        </Modal>
      )}
    </>
  )
}
