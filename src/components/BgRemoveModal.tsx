import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { isLetterKey } from '../core/hotkey'
import { useT } from '../i18n'
import {
  BG_TOL_DEFAULT,
  borderColor,
  hasTransparency,
  pixelColor,
  removeBackground,
  tolDistance,
  type Rgb,
  type Rgba,
} from '../core/bgRemove'
import { IconBgRemove } from './icons'
import './BgRemoveModal.css'

// หน้าต่างลบพื้นหลังสีเรียบ (ไม้กายสิทธิ์) — V1 เปิดจากปุ่มบนแถบแก้รูป, V2 คีย์ลัด I (ผู้ใช้ขอ 19 ธ.ค. 2026)
// คลิกบนรูป = ลบสีที่ใกล้สีจุดนั้น, อัตโนมัติ = สีจากขอบรูป; ปรับความใกล้เคียงแล้วขั้นล่าสุดคำนวณใหม่ทันที
// ใช้ภาพนี้ = ส่ง PNG ใหม่กลับไปแทน src ของชิ้นเดิม (ย้อนด้วย undo ของงานก้าวเดียว — ไม่เก็บรูปต้นฉบับแยก)

interface Op {
  color: Rgb
  seeds?: [number, number][]
  contiguous: boolean
}
interface Step {
  image: Rgba
  op?: Op
}

const HISTORY_MAX = 24
/** ขนาดไฟล์สูงสุดของ PNG ที่ส่งกลับ (data URL) — ใหญ่กว่านี้ย่อรูปลงทีละขั้น */
const MAX_DATA_URL = 1_200_000

export interface BgRemoveModalProps {
  src: string
  onApply(src: string): void
  onClose(): void
}

function encode(img: Rgba): string {
  let scale = 1
  for (;;) {
    const w = Math.max(1, Math.round(img.width * scale))
    const h = Math.max(1, Math.round(img.height * scale))
    const full = document.createElement('canvas')
    full.width = img.width
    full.height = img.height
    full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0)
    let canvas = full
    if (scale < 1) {
      canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(full, 0, 0, w, h)
    }
    const url = canvas.toDataURL('image/png')
    if (url.length <= MAX_DATA_URL || Math.max(w, h) <= 480) return url
    scale *= 0.8
  }
}

export function BgRemoveModal({ src, onApply, onClose }: BgRemoveModalProps) {
  const t = useT()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [steps, setSteps] = useState<Step[]>([])
  const [tol, setTol] = useState(BG_TOL_DEFAULT)
  const [contiguous, setContiguous] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const current = steps[steps.length - 1]?.image
  const auto = steps[0] ? borderColor(steps[steps.length - 1].image) : null

  // โหลดรูปเป็น RGBA ขนาดจริง
  useEffect(() => {
    let alive = true
    const img = new Image()
    img.onload = () => {
      if (!alive) return
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d', { willReadFrequently: true })
      if (!ctx || !c.width || !c.height) {
        setError(t('เปิดรูปนี้ไม่ได้', 'Could not open this image'))
        return
      }
      ctx.drawImage(img, 0, 0)
      try {
        const d = ctx.getImageData(0, 0, c.width, c.height)
        setSteps([{ image: { data: d.data, width: d.width, height: d.height } }])
      } catch {
        setError(t('อ่านพิกเซลของรูปนี้ไม่ได้', 'Could not read this image’s pixels'))
      }
    }
    img.onerror = () => alive && setError(t('เปิดรูปนี้ไม่ได้', 'Could not open this image'))
    img.src = src
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src])

  // วาดสถานะล่าสุดลง canvas พรีวิว
  useEffect(() => {
    const c = canvasRef.current
    if (!c || !current) return
    c.width = current.width
    c.height = current.height
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(current.data), current.width, current.height), 0, 0)
  }, [current])

  const apply = useCallback((op: Op) => {
    setSteps((s) => {
      const base = s[s.length - 1]
      if (!base) return s
      const { image, removed } = removeBackground(base.image, { ...op, tol: tolDistance(tol) })
      if (!removed) return s
      return [...s, { image, op }].slice(-HISTORY_MAX)
    })
  }, [tol])

  // ปรับความใกล้เคียง = คำนวณขั้นล่าสุดใหม่จากภาพก่อนหน้า (เห็นผลทันทีไม่ต้องคลิกซ้ำ)
  const changeTol = (v: number) => {
    setTol(v)
    setSteps((s) => {
      const last = s[s.length - 1]
      if (s.length < 2 || !last.op) return s
      const prev = s[s.length - 2].image
      const { image } = removeBackground(prev, { ...last.op, tol: tolDistance(v) })
      return [...s.slice(0, -1), { image, op: last.op }]
    })
  }

  const undo = () => setSteps((s) => (s.length > 1 ? s.slice(0, -1) : s))
  const reset = () => setSteps((s) => s.slice(0, 1))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        e.preventDefault()
        onCloseRef.current()
      } else if ((e.ctrlKey || e.metaKey) && isLetterKey(e, 'z')) {
        // Ctrl+Z ในหน้าต่างนี้ = ย้อนขั้นลบพื้น ไม่ย้อนงานทั้งชิ้น
        e.stopPropagation()
        e.preventDefault()
        setSteps((s) => (s.length > 1 ? s.slice(0, -1) : s))
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [])

  const pick = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current
    if (!c || !current || busy) return
    const r = c.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * current.width
    const y = ((e.clientY - r.top) / r.height) * current.height
    const color = pixelColor(current, x, y)
    if (!color) return // คลิกบนส่วนที่โปร่งแล้ว
    apply({ color, seeds: [[x, y]], contiguous })
  }

  const done = () => {
    if (!current || steps.length < 2) {
      onClose()
      return
    }
    setBusy(true)
    // ให้ป้าย "กำลังบันทึก" ขึ้นก่อน encode (รูปใหญ่ใช้เวลาเป็นร้อยมิลลิวินาที)
    window.setTimeout(() => {
      try {
        onApply(hasTransparency(current) ? encode(current) : src)
      } finally {
        setBusy(false)
      }
    }, 16)
  }

  return (
    <div className="modal-overlay bg-remove-overlay" onMouseDown={onClose}>
      <div
        className="modal bg-remove-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bg-remove-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="bg-remove-head">
          <h3 id="bg-remove-title">
            <IconBgRemove size={20} />
            {t('ลบพื้นหลัง', 'Remove background')}
          </h3>
          <button type="button" className="bg-remove-x" aria-label={t('ปิด', 'Close')} onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="bg-remove-hint">
          {t('คลิกที่สีพื้นบนรูปเพื่อลบสีที่ใกล้เคียง หรือกด “อัตโนมัติ” ให้ลบสีพื้นจากขอบรูป — เหมาะกับโลโก้/รูปบนพื้นสีเรียบ',
            'Click the background colour to remove similar colours, or press “Auto” to remove the colour around the edges — best for logos and images on a plain background')}
        </p>
        <div className="bg-remove-stage">
          {error ? (
            <p className="bg-remove-error">{error}</p>
          ) : current ? (
            <canvas ref={canvasRef} className="bg-remove-canvas" onPointerDown={pick} aria-label={t('รูปที่กำลังลบพื้นหลัง — คลิกที่สีพื้น', 'Image being edited — click the background colour')} />
          ) : (
            <p className="bg-remove-loading">{t('กำลังเปิดรูป…', 'Opening image…')}</p>
          )}
        </div>
        <div className="bg-remove-controls">
          <button
            type="button"
            className="bg-remove-auto"
            disabled={!auto || busy}
            title={auto ? undefined : t('ขอบรูปมีหลายสีหรือโปร่งใสแล้ว — คลิกที่สีพื้นบนรูปแทน', 'The edges have several colours or are already clear — click the background on the image instead')}
            onClick={() => auto && apply({ color: auto, contiguous })}
          >
            {auto && <span className="bg-remove-swatch" style={{ background: `rgb(${auto.join(',')})` }} />}
            {t('อัตโนมัติ', 'Auto')}
          </button>
          <label className="bg-remove-tol">
            <span>{t('ความใกล้เคียงของสี', 'Colour tolerance')}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={tol}
              style={{ ['--fill' as string]: `${tol}%` }}
              onChange={(e) => changeTol(Number(e.target.value))}
            />
            <output>{tol}</output>
          </label>
          <label className="bg-remove-check">
            <input type="checkbox" checked={contiguous} onChange={(e) => setContiguous(e.target.checked)} />
            <span>{t('เฉพาะส่วนที่ติดกัน', 'Contiguous only')}</span>
          </label>
          <div className="bg-remove-steps">
            <button type="button" disabled={steps.length < 2 || busy} onClick={undo} title="Ctrl+Z">
              {t('ย้อน', 'Undo')}
            </button>
            <button type="button" disabled={steps.length < 2 || busy} onClick={reset}>
              {t('เริ่มใหม่', 'Reset')}
            </button>
          </div>
        </div>
        <div className="modal-actions bg-remove-actions">
          <button type="button" className="bg-remove-cancel" onClick={onClose}>
            {t('ยกเลิก', 'Cancel')}
          </button>
          <button type="button" className="bg-remove-apply" disabled={steps.length < 2 || busy} onClick={done}>
            {busy ? t('กำลังบันทึก…', 'Saving…') : t('ใช้ภาพนี้', 'Use this image')}
          </button>
        </div>
      </div>
    </div>
  )
}
