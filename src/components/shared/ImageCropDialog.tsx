import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { Dialog } from '../billing/ui'
import {
  CROP_OUTPUT_SIZE,
  cropToFile,
  initialCrop,
  moveCrop,
  resizeCrop,
  type Crop,
  type CropHandle,
} from './imageCrop'
import './imageCrop.css'

const HANDLES: CropHandle[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
type Drag = { handle: CropHandle | 'move'; x: number; y: number; crop: Crop }

/** Forces a square crop before upload. Resolves with the cropped file via `onConfirm`. */
export function ImageCropDialog({
  file,
  onCancel,
  onConfirm,
}: {
  file: File
  onCancel: () => void
  onConfirm: (cropped: File) => void
}) {
  const [url, setUrl] = useState('')
  const image = useRef<HTMLImageElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [natural, setNatural] = useState<{ w: number; h: number }>()
  const [crop, setCrop] = useState<Crop>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    const reader = new FileReader()
    reader.onload = () => active && setUrl(String(reader.result))
    reader.onerror = () => active && setError('Không đọc được tệp ảnh. Hãy chọn ảnh khác.')
    reader.readAsDataURL(file)
    return () => {
      active = false
    }
  }, [file])

  const start = (event: PointerEvent, handle: Drag['handle']) => {
    if (!crop) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { handle, x: event.clientX, y: event.clientY, crop }
  }
  const dragTo = (event: PointerEvent) => {
    const active = drag.current
    const box = stage.current
    if (!active || !box || !natural) return
    const scale = natural.w / box.clientWidth
    const dx = (event.clientX - active.x) * scale
    const dy = (event.clientY - active.y) * scale
    setCrop(
      active.handle === 'move'
        ? moveCrop(active.crop, dx, dy, natural.w, natural.h)
        : resizeCrop(active.crop, active.handle, dx, dy, natural.w, natural.h),
    )
  }
  const keys = (event: KeyboardEvent) => {
    if (!crop || !natural) return
    const step = (event.shiftKey ? 20 : 4) * (natural.w / (stage.current?.clientWidth || natural.w))
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const delta = move[event.key]
    if (!delta) return
    event.preventDefault()
    setCrop(moveCrop(crop, delta[0], delta[1], natural.w, natural.h))
  }

  const confirm = async () => {
    if (!crop || !image.current || busy) return
    setBusy(true)
    setError('')
    try {
      onConfirm(await cropToFile(image.current, crop, file.name))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không xén được ảnh.')
      setBusy(false)
    }
  }

  const pct = (value: number, total: number) => `${(value / total) * 100}%`
  return (
    <Dialog
      wide
      title="Xén ảnh theo khung vuông"
      subtitle={`Khung luôn giữ tỉ lệ vuông, ảnh sau khi lưu có kích thước cố định ${CROP_OUTPUT_SIZE} × ${CROP_OUTPUT_SIZE} px.`}
      onClose={onCancel}
      onSubmit={() => void confirm()}
      footer={
        <>
          <button type="button" className="k-btn k-btn--secondary" onClick={onCancel}>
            Hủy
          </button>
          <button type="submit" className="k-btn k-btn--primary" disabled={!crop || busy}>
            {busy ? 'Đang xén…' : 'Dùng ảnh này'}
          </button>
        </>
      }
    >
      <div className="x-crop">
        <div
          ref={stage}
          className="x-crop-stage"
          style={
            natural
              ? ({
                  aspectRatio: `${natural.w} / ${natural.h}`,
                  '--x-ratio': natural.w / natural.h,
                } as CSSProperties)
              : undefined
          }
        >
          {url && (
            <img
              ref={image}
              src={url}
              alt="Ảnh gốc để xén"
              draggable={false}
              onLoad={(event) => {
                const { naturalWidth: w, naturalHeight: h } = event.currentTarget
                setNatural({ w, h })
                setCrop(initialCrop(w, h))
              }}
              onError={() => setError('Không mở được ảnh này. Hãy chọn ảnh khác.')}
            />
          )}
          {crop && natural && (
            <div
              className="x-crop-box"
              tabIndex={0}
              role="group"
              aria-label="Vùng ảnh được chọn. Kéo để di chuyển hoặc dùng phím mũi tên."
              style={{
                left: pct(crop.x, natural.w),
                top: pct(crop.y, natural.h),
                width: pct(crop.size, natural.w),
                height: pct(crop.size, natural.h),
              }}
              onPointerDown={(event) => start(event, 'move')}
              onPointerMove={dragTo}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              onKeyDown={keys}
            >
              <span className="x-crop-grid" aria-hidden="true" />
              {HANDLES.map((handle) => (
                <span
                  key={handle}
                  className="x-crop-handle"
                  data-direction={handle}
                  aria-hidden="true"
                  onPointerDown={(event) => start(event, handle)}
                  onPointerMove={dragTo}
                  onPointerUp={() => (drag.current = null)}
                  onPointerCancel={() => (drag.current = null)}
                />
              ))}
            </div>
          )}
        </div>
        <div className="x-crop-actions">
          <p>Kéo khung để chọn vùng ảnh; kéo các điểm neo để phóng to hoặc thu nhỏ vùng xén.</p>
          <button
            type="button"
            className="x-crop-reset"
            disabled={!natural}
            onClick={() => natural && setCrop(initialCrop(natural.w, natural.h))}
          >
            Đặt lại khung xén
          </button>
        </div>
        {error && (
          <p className="k-field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
