import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useT } from '../i18n'
import './SwitchGuardModal.css'

// ถามก่อนย่อ/ขยายดวงให้ได้จำนวนต่อแผ่นที่กำหนด (U20): บอกขนาดก่อน → หลัง ยังไม่แตะงานจนกว่าจะยืนยัน
export function StickerResizeModal({ isV2, count, before, after, percent, onConfirm, onCancel }: {
  isV2: boolean
  count: number
  before: string
  after: string
  percent: number // ขนาดลายหลังปรับเทียบเดิม
  onConfirm(): void
  onCancel(): void
}) {
  const t = useT()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel
  useEffect(() => {
    const previous = document.activeElement
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onCancelRef.current()
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])
  // มีสองปุ่ม — Tab สลับกันในหน้าต่าง; คีย์อื่นไม่ไหลไปเป็นคีย์ลัดของชิ้นงาน (Delete/ลูกศร)
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation()
    if (e.key !== 'Tab') return
    e.preventDefault()
    const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
    buttons[(buttons.indexOf(e.target as HTMLButtonElement) + 1) % buttons.length].focus()
  }
  const smaller = percent < 100
  return (
    <div className="modal-overlay v2-work-dialog-overlay" onMouseDown={onCancel}>
      <div className={`modal sticker-resize ${isV2 ? 'v2-work-dialog' : 'modal-newwork'}`} role="alertdialog" aria-modal="true"
        aria-labelledby="sticker-resize-title" aria-describedby="sticker-resize-desc" onKeyDown={onKeyDown} onMouseDown={(e) => e.stopPropagation()}>
        <h3 id="sticker-resize-title">{t(`ปรับขนาดให้ได้ ${count} ดวงต่อแผ่น`, `Resize to fit ${count} per sheet`)}</h3>
        <dl className="sticker-resize-sizes">
          <div><dt>{t('ขนาดตอนนี้', 'Size now')}</dt><dd>{before}</dd></div>
          <span aria-hidden="true">→</span>
          <div><dt>{t('หลังปรับ', 'After')}</dt><dd>{after}</dd></div>
        </dl>
        <p id="sticker-resize-desc">
          {smaller
            ? t(`ลายและตัวอักษรทั้งหมดจะย่อเหลือ ${percent}% ของขนาดเดิม`, `All artwork and text will shrink to ${percent}% of its current size`)
            : t(`ลายและตัวอักษรทั้งหมดจะขยายเป็น ${percent}% ของขนาดเดิม`, `All artwork and text will grow to ${percent}% of its current size`)}
        </p>
        <div className="modal-actions">
          <button ref={cancelRef} type="button" className="v2-work-dialog-secondary" onClick={onCancel}>{t('ยกเลิก', 'Cancel')}</button>
          <button type="button" className="go v2-work-dialog-primary" onClick={onConfirm}>{t('ปรับขนาด', 'Resize')}</button>
        </div>
      </div>
    </div>
  )
}
