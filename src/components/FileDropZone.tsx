import { ImagePlus, LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import './FileDropZone.css'

/** หน้าต่างที่บังหน้าออกแบบอยู่ (ส่งออก/ลบพื้นหลัง/แพ็กเกจ/เวที 3D ฯลฯ) — ไม่รับไฟล์ระหว่างนั้น */
const modalOpen = () => !!document.querySelector('[aria-modal="true"], .modal')
const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')

/**
 * ลากไฟล์รูปจากโฟลเดอร์/แอปรูปมาวางได้ทั้งหน้า (ผู้ใช้ขอ 23 ธ.ค. 2026) — ฟังที่ window เพื่อกันเบราว์เซอร์เปิดไฟล์แทนหน้าเว็บ
 * เมื่อปล่อยพลาดที่ใดก็ตาม แม้ตอนที่ยังรับไฟล์ไม่ได้ (`disabled`). วาดกรอบบอกตำแหน่งทับพื้นที่ทำงาน (วางใน .panels)
 */
export function FileDropZone({ disabled, busy, onFiles }: {
  disabled: boolean
  busy: boolean // กำลังถอดรหัส/ย่อรูปที่เพิ่งวาง
  onFiles: (files: File[], at: { clientX: number; clientY: number } | null) => void // at = จุดปล่อยบนจอ (null = ไม่ได้ปล่อยบนแบบพิมพ์)
}) {
  const t = useT()
  const [over, setOver] = useState<'canvas' | 'page' | null>(null)
  const live = useRef({ disabled, onFiles })
  live.current = { disabled, onFiles }

  useEffect(() => {
    // ลากรูป/ไอคอนที่อยู่ในหน้าเว็บเอง: Chrome ใส่ชนิด Files มาด้วย ต้องไม่นับเป็นไฟล์จากเครื่อง
    let internal = false
    let hide = 0
    const clear = () => { window.clearTimeout(hide); setOver(null) }
    const onStart = () => { internal = true }
    const onEnd = () => { internal = false; clear() }
    const zone = (e: DragEvent) => ((e.target as Element | null)?.closest?.('.panels > .blueprint') ? 'canvas' : 'page')
    const onOver = (e: DragEvent) => {
      if (internal || !hasFiles(e)) return
      e.preventDefault()
      window.clearTimeout(hide)
      const ok = !live.current.disabled && !modalOpen()
      e.dataTransfer!.dropEffect = ok ? 'copy' : 'none'
      setOver(ok ? zone(e) : null)
      // ระหว่างลาก เบราว์เซอร์ยิง dragover ซ้ำตลอดแม้เมาส์นิ่ง — เงียบไปนาน = ยกเลิกแล้ว (บางกรณีไม่มี dragleave มา กรอบจะค้าง)
      hide = window.setTimeout(() => setOver(null), 1500)
    }
    // dragleave ยิงทุกครั้งที่ข้าม element ลูก — รอสั้น ๆ ถ้ามี dragenter/dragover ตามมาคือยังอยู่ในหน้า
    const onLeave = () => {
      window.clearTimeout(hide)
      hide = window.setTimeout(() => setOver(null), 120)
    }
    const onDrop = (e: DragEvent) => {
      const mine = internal
      internal = false
      clear()
      if (mine || !hasFiles(e)) return
      e.preventDefault()
      e.stopPropagation()
      const files = [...e.dataTransfer!.files]
      if (!files.length || live.current.disabled || modalOpen()) return
      live.current.onFiles(files, zone(e) === 'canvas' ? { clientX: e.clientX, clientY: e.clientY } : null)
    }
    window.addEventListener('dragstart', onStart, true)
    window.addEventListener('dragend', onEnd, true)
    window.addEventListener('dragenter', onOver, true)
    window.addEventListener('dragover', onOver, true)
    window.addEventListener('dragleave', onLeave, true)
    window.addEventListener('drop', onDrop, true)
    return () => {
      window.clearTimeout(hide)
      window.removeEventListener('dragstart', onStart, true)
      window.removeEventListener('dragend', onEnd, true)
      window.removeEventListener('dragenter', onOver, true)
      window.removeEventListener('dragover', onOver, true)
      window.removeEventListener('dragleave', onLeave, true)
      window.removeEventListener('drop', onDrop, true)
    }
  }, [])

  if (!over && !busy) return null
  return (
    <div className={`file-drop${over ? ' over' : ''}`} role="status">
      <span className="file-drop-pill">
        {over ? <ImagePlus size={20} aria-hidden="true" /> : <LoaderCircle size={20} className="file-drop-spin" aria-hidden="true" />}
        {over === 'canvas' ? t('ปล่อยเพื่อวางรูปตรงนี้', 'Drop to place the image here')
          : over ? t('ปล่อยเพื่อเพิ่มรูปลงแบบ', 'Drop to add the image to your design')
            : t('กำลังเพิ่มรูป…', 'Adding image…')}
      </span>
    </div>
  )
}
