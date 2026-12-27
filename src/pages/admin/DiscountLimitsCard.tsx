import { useEffect, useState } from 'react'
import { authenticatedRequest } from '../../api/auth'
import { ApiError } from '../../api/client'
import { Button, SectionCard } from '../../components/admin/ui'

interface Limits {
  // Kept only because the API still requires it; cashiers no longer grant discounts themselves.
  cashierDiscountPercent: number
  managerApprovalLimit: number
}

const PATH = 'admin/settings/discount-limits'
const MAX_LIMIT = 999_999_999_999

export function DiscountLimitsCard() {
  const [source, setSource] = useState<Limits>()
  const [limit, setLimit] = useState('')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    authenticatedRequest<Limits>(PATH, { signal: controller.signal }).then(
      (next) => {
        setSource(next)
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

  const dirty = !!source && limit !== String(source.managerApprovalLimit)

  async function save() {
    if (!source) return
    const l = limit.trim() === '' ? NaN : Number(limit)
    const next =
      Number.isSafeInteger(l) && l >= 0 && l <= MAX_LIMIT ? undefined : 'Nhập số tiền nguyên không âm.'
    setError(next)
    setMessage(undefined)
    if (next) return
    setSaving(true)
    try {
      const saved = await authenticatedRequest<Limits>(PATH, {
        method: 'PUT',
        body: JSON.stringify({
          cashierDiscountPercent: source.cashierDiscountPercent,
          managerApprovalLimit: l,
        }),
      })
      setSource(saved)
      setLimit(String(saved.managerApprovalLimit))
      setMessage({ text: 'Đã lưu hạn mức duyệt giảm giá.' })
    } catch (reason) {
      setMessage({
        text:
          reason instanceof ApiError
            ? reason.detail || reason.message
            : 'Không lưu được hạn mức duyệt giảm giá.',
        error: true,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionCard
      icon="percent"
      title="Hạn mức duyệt giảm giá"
      description="Thu ngân không tự giảm giá: mọi khoản giảm ngoài mã giảm giá đều gửi quản lý duyệt. Quản lý chỉ duyệt được yêu cầu không vượt hạn mức dưới đây."
      action={
        <Button tone="primary" disabled={saving || !dirty} onClick={() => void save()}>
          {saving ? 'Đang lưu…' : 'Lưu'}
        </Button>
      }
    >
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
            aria-invalid={Boolean(error)}
            onChange={(event) => {
              setLimit(event.target.value)
              setError(undefined)
            }}
          />
          {error && (
            <small className="a-field-error" role="alert">
              {error}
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
