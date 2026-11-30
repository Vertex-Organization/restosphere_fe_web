import { useEffect, useState } from 'react'
import { dateLabel, money } from '../../api/manager/dates'
import { describeDiscountError, discountCodeService } from '../../api/manager/discountCodes'
import {
  describeDiscountValue,
  formInitialOf,
  parseDiscountForm,
  type DiscountCode,
} from '../../api/manager/discountForm'
import { matchesSearch } from '../../api/manager/labels'
import {
  Badge,
  Button,
  DataTable,
  Empty,
  Filter,
  FormDialog,
  PageHeading,
  Panel,
  RowAction,
  Search,
} from '../../components/manager/ui'

const MODE_OPTIONS = [
  { value: 'PERCENT', label: 'Giảm theo %' },
  { value: 'AMOUNT', label: 'Giảm theo số tiền' },
]
const ACTIVE_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'on', label: 'Đang bật' },
  { value: 'off', label: 'Đã tắt' },
]

const conditionOf = (c: DiscountCode) =>
  [
    c.minSubtotal > 0 ? `Tối thiểu ${money(c.minSubtotal)}` : 'Không yêu cầu tối thiểu',
    c.mode === 'PERCENT' && c.maxDiscount !== null ? `Tối đa ${money(c.maxDiscount)}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

const validityOf = (c: DiscountCode) => {
  if (!c.startsAt && !c.endsAt) return 'Không giới hạn'
  const from = c.startsAt ? dateLabel(c.startsAt) : '…'
  const to = c.endsAt ? dateLabel(c.endsAt) : '…'
  return `${from} – ${to}`
}

export default function DiscountCodesPage() {
  const [rows, setRows] = useState<DiscountCode[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')
  const [query, setQuery] = useState('')
  const [active, setActive] = useState('')
  const [editing, setEditing] = useState<{ code: DiscountCode | null } | null>(null)
  const [deleting, setDeleting] = useState<DiscountCode | null>(null)

  const [version, setVersion] = useState(0)
  const reload = () => setVersion((value) => value + 1)

  useEffect(() => {
    const controller = new AbortController()
    discountCodeService
      .list(controller.signal)
      .then((list) => {
        setRows(list)
        setError('')
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        setError(describeDiscountError(e, 'Không tải được danh sách mã giảm giá.').message)
      })
    return () => controller.abort()
  }, [version])

  const toggle = async (code: DiscountCode) => {
    if (busyId) return
    setBusyId(code.id)
    setNotice('')
    try {
      await discountCodeService.setActive(code.id, !code.active)
      reload()
    } catch (e) {
      setNotice(describeDiscountError(e, 'Không đổi được trạng thái mã.').message)
    } finally {
      setBusyId('')
    }
  }

  const visible = (rows ?? []).filter(
    (c) => matchesSearch(query, c.code) && (!active || (active === 'on' ? c.active : !c.active)),
  )

  return (
    <>
      <PageHeading
        title="Mã giảm giá"
        description="Tạo mã, đặt điều kiện áp dụng và bật hoặc tắt mã cho thu ngân."
        actions={
          <Button primary icon="plusCircle" onClick={() => setEditing({ code: null })}>
            Thêm mã giảm giá
          </Button>
        }
      />
      <Panel
        title="Danh sách mã giảm giá"
        aside={
          <div className="m-filters">
            <Search
              label="Tìm mã giảm giá"
              value={query}
              onChange={setQuery}
              placeholder="Tìm theo mã"
            />
            <Filter
              label="Trạng thái"
              value={active}
              onChange={setActive}
              options={ACTIVE_OPTIONS}
            />
          </div>
        }
      >
        {notice && (
          <p className="m-form-error" role="alert">
            {notice}
          </p>
        )}
        {error ? (
          <Empty>{error}</Empty>
        ) : rows === null ? (
          <Empty>Đang tải mã giảm giá…</Empty>
        ) : (
          <DataTable
            headers={['Mã', 'Giảm', 'Điều kiện', 'Hiệu lực', 'Đã dùng', 'Đối tượng', 'Bật/tắt', '']}
            empty={!visible.length}
            count={visible.length}
          >
            {visible.map((c) => (
              <tr key={c.id}>
                <td className="m-code">
                  <strong>{c.code}</strong>
                </td>
                <td>{describeDiscountValue(c)}</td>
                <td>{conditionOf(c)}</td>
                <td>{validityOf(c)}</td>
                <td>
                  {c.usedCount}/{c.usageLimit ?? '∞'}
                </td>
                <td>{c.memberOnly ? <Badge tone="info">Thành viên</Badge> : 'Mọi khách'}</td>
                <td>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={c.active}
                    disabled={busyId === c.id}
                    aria-label={`${c.active ? 'Tắt' : 'Bật'} mã ${c.code}`}
                    onChange={() => void toggle(c)}
                  />
                </td>
                <td>
                  <div className="m-row-actions">
                    <RowAction onClick={() => setEditing({ code: c })}>Sửa</RowAction>
                    {c.usedCount === 0 && (
                      <button
                        type="button"
                        className="m-row-action m-danger"
                        onClick={() => setDeleting(c)}
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>
      {editing && (
        <FormDialog
          title={editing.code ? `Sửa mã ${editing.code.code}` : 'Thêm mã giảm giá'}
          initial={formInitialOf(editing.code)}
          fields={[
            {
              key: 'code',
              label: 'Mã giảm giá',
              disabled: !!editing.code,
              hint: 'Từ 3 đến 30 ký tự chữ hoặc số, không đổi được sau khi tạo.',
            },
            { key: 'mode', label: 'Kiểu giảm', type: 'select', options: MODE_OPTIONS },
            { key: 'value', label: 'Mức giảm (% hoặc đồng)', type: 'number' },
            { key: 'minSubtotal', label: 'Tạm tính tối thiểu (đồng)', type: 'number' },
            {
              key: 'maxDiscount',
              label: 'Giảm tối đa (đồng)',
              type: 'number',
              hint: 'Chỉ áp dụng khi giảm theo %. Để trống nếu không giới hạn.',
            },
            { key: 'startsAt', label: 'Ngày bắt đầu', type: 'date' },
            { key: 'endsAt', label: 'Ngày kết thúc', type: 'date' },
            {
              key: 'usageLimit',
              label: 'Tổng số lượt dùng',
              type: 'number',
              hint: 'Để trống nếu không giới hạn.',
            },
            { key: 'memberOnly', label: 'Chỉ dành cho thành viên', type: 'checkbox' },
            { key: 'active', label: 'Đang bật', type: 'checkbox' },
          ]}
          submitLabel={editing.code ? 'Lưu mã' : 'Tạo mã'}
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            const input = parseDiscountForm(values, editing.code?.usedCount ?? 0)
            try {
              if (editing.code) {
                await discountCodeService.update(editing.code.id, input)
              } else {
                await discountCodeService.create(input)
              }
            } catch (e) {
              throw describeDiscountError(e, 'Mã giảm giá đã tồn tại.')
            }
            reload()
          }}
        />
      )}
      {deleting && (
        <FormDialog
          title={`Xóa mã ${deleting.code}`}
          description="Mã đã được dùng thì không xóa được, hãy tắt mã thay vì xóa."
          fields={[]}
          initial={{}}
          submitLabel="Xóa mã"
          onClose={() => setDeleting(null)}
          onSubmit={async () => {
            try {
              await discountCodeService.remove(deleting.id)
            } catch (e) {
              throw describeDiscountError(e, 'Mã đã được dùng nên không xóa được.')
            }
            reload()
          }}
        />
      )}
    </>
  )
}
