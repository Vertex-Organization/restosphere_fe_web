import { useEffect, useState } from 'react'
import { authenticatedRequest } from '../../api/auth'
import { ApiError } from '../../api/client'
import { Button, SectionCard } from '../../components/admin/ui'

interface Limits {
  cashierDiscountPercent: number
  managerApprovalLimit: number
}

const PATH = 'admin/settings/discount-limits'
const MAX_LIMIT = 999_999_999_999

export function DiscountLimitsCard() {
  const [source, setSource] = useState<Limits>()
  const [percent, setPercent] = useState('')
  const [limit, setLimit] = useState('')
  const [errors, setErrors] = useState<{ percent?: string; limit?: string }>({})
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    authenticatedRequest<Limits>(PATH, { signal: controller.signal }).then(
      (next) => {
        setSource(next)
        setPercent(String(next.cashierDiscountPercent))
        setLimit(String(next.managerApprovalLimit))
      },
      (reason: unknown) => {
        if (!controller.signal.aborted)
          setMessage({
            text: reason instanceof Error ? reason.message : 'Không tải được giới hạn giảm giá.',
            error: true,
          })
      },
    )
    return () => controller.abort()
  }, [])

  const dirty =
    !!source &&
    (percent !== String(source.cashierDiscountPercent) ||
      limit !== String(source.managerApprovalLimit))

  async function save() {
    const p = percent.trim() === '' ? NaN : Number(percent)
    const l = limit.trim() === '' ? NaN : Number(limit)
    const next = {
      percent:
        Number.isInteger(p) && p >= 0 && p <= 100 ? undefined : 'Nhập số nguyên từ 0 đến 100.',
      limit:
        Number.isSafeInteger(l) && l >= 0 && l <= MAX_LIMIT
          ? undefined
          : 'Nhập số tiền nguyên không âm.',
    }
    setErrors(next)
    setMessage(undefined)
    if (next.percent || next.limit) return
    setSaving(true)
    try {
      const saved = await authenticatedRequest<Limits>(PATH, {
        method: 'PUT',
        body: JSON.stringify({ cashierDiscountPercent: p, managerApprovalLimit: l }),
      })
      setSource(saved)
      setPercent(String(saved.cashierDiscountPercent))
      setLimit(String(saved.managerApprovalLimit))
      setMessage({ text: 'Đã lưu giới hạn giảm giá.' })
    } catch (reason) {
      setMessage({
        text:
          reason instanceof ApiError
            ? reason.detail || reason.message
            : 'Không lưu được giới hạn giảm giá.',
        error: true,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionCard
      icon="percent"
      title="Giới hạn giảm giá"
      description="Thu ngân tự giảm tối đa theo tỷ lệ này trên hóa đơn. Giảm nhiều hơn cần quản lý duyệt, và quản lý chỉ duyệt được yêu cầu không vượt hạn mức."
      action={
        <Button tone="primary" disabled={saving || !dirty} onClick={() => void save()}>
          {saving ? 'Đang lưu…' : 'Lưu'}
        </Button>
      }
    >
      <div className="a-setting-row">
        <div>
          <h3>Thu ngân tự giảm tối đa (%)</h3>
        </div>
        <label className="a-compact-field a-field">
          <span className="a-sr-only">Thu ngân tự giảm tối đa, phần trăm</span>
          <input
            className="a-input"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            disabled={!source}
            value={percent}
            aria-invalid={Boolean(errors.percent)}
            onChange={(event) => {
              setPercent(event.target.value)
              setErrors((old) => ({ ...old, percent: undefined }))
            }}
          />
          {errors.percent && (
            <small className="a-field-error" role="alert">
              {errors.percent}
            </small>
          )}
        </label>
      </div>
      <div className="a-setting-row">
        <div>
          <h3>Hạn mức quản lý được duyệt (đ)</h3>
        </div>
        <label className="a-compact-field a-field">
          <span className="a-sr-only">Hạn mức quản lý được duyệt, đồng</span>
          <input
            className="a-input"
            type="number"
            inputMode="numeric"
            min={0}
            step={100000}
            disabled={!source}
            value={limit}
            aria-invalid={Boolean(errors.limit)}
            onChange={(event) => {
              setLimit(event.target.value)
              setErrors((old) => ({ ...old, limit: undefined }))
            }}
          />
          {errors.limit && (
            <small className="a-field-error" role="alert">
              {errors.limit}
            </small>
          )}
        </label>
      </div>
      {message && (
        <p
          className={
            message.error ? 'a-form-error a-form-message' : 'a-inline-warning a-form-message'
          }
          role={message.error ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}
    </SectionCard>
  )
}
