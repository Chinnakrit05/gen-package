import { useEffect, useRef, useState, useTransition } from 'react'

// แถบเลื่อนที่ลื่นแม้งานวาดใหม่หนัก (blueprint + texture 3D ~60 มส./ครั้ง): ปุ่มเลื่อน/ตัวเลขใช้ค่าร่างทันที
// ส่วนการแก้งานรวบเหลือเฟรมละครั้งแบบ transition — ใช้ร่วม V2Slider (App) และ SmoothRange (EditorToolbar)
//
// กติกาที่ห้ามแก้กลับ (T1 ในรายงาน ai-pilot รอบ 3: แอปหยุดบันทึกเงียบ ๆ):
// - ทุกค่ารวมถึงค่าสุดท้ายตอนปล่อยต้องไปทาง transition เดียวกัน ไม่แทรกการแก้แบบด่วนทับตัวที่ยังวาดไม่เสร็จ
// - ค่าร่างอยู่จนกว่าค่าจริงจะตามทัน — ล้างก่อน ปุ่มจะเด้งกลับค่าเก่า แล้วการกดลูกศรครั้งถัดไปนับจากค่าเก่า
export function useSmoothSlider(value: number, onChange: (v: number) => void) {
  const [draft, setDraft] = useState<number | null>(null)
  const [busy, start] = useTransition()
  const pending = useRef<number | null>(null)
  const frame = useRef(0)
  const held = useRef(false) // อยู่ระหว่างลาก/กดคีย์ (ยังไม่ปล่อย)
  const inFlight = useRef(false) // มีค่าที่ส่งไปแล้วแต่ยังวาดไม่เสร็จ
  const latest = useRef(onChange)
  latest.current = onChange
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  useEffect(() => {
    if (busy) return
    inFlight.current = false
    if (!held.current && pending.current === null) setDraft(null)
  }, [busy])
  const flush = () => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    const v = pending.current
    pending.current = null
    if (v === null) return
    inFlight.current = true
    start(() => latest.current(v))
  }
  /** ค่าใหม่ระหว่างลาก/กดคีย์ */
  const push = (v: number) => {
    held.current = true
    setDraft(v)
    pending.current = v
    if (!frame.current) frame.current = requestAnimationFrame(flush)
  }
  /** ปล่อยเมาส์/คีย์/ออกจากช่อง: ส่งค่าสุดท้าย แล้วเลิกใช้ค่าร่างเมื่อค่าจริงตามทัน */
  const commit = () => {
    held.current = false
    flush()
    if (!inFlight.current) setDraft(null)
  }
  /** ตั้งค่าครั้งเดียว (พิมพ์ตัวเลข) */
  const set = (v: number) => {
    push(v)
    commit()
  }
  return { shown: draft ?? value, push, commit, set }
}
