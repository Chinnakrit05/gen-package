import { elH, elW, type Deco } from './artwork'
import type { Dieline } from './types'

/** กรอบของแผ่นคลี่ (มม.) ที่เห็นบนจอตอนนี้ */
export type SheetRect = { x0: number; y0: number; x1: number; y1: number }

/**
 * ชิ้นที่เพิ่งเพิ่ม → ย้ายทั้งชุดมากึ่งกลางส่วนของแบบที่เห็นบนจอ (ผู้ใช้ขอ 23 ธ.ค. 2026 — ซูมอยู่แล้วชิ้นใหม่ไปโผล่นอกจอ หาไม่เจอ)
 * เห็นทั้งแผ่นอยู่แล้ว (ซูมพอดีจอ) หรือไม่มี blueprint บนจอ → คงตำแหน่งเริ่มต้นกลางหน้าโชว์
 * กึ่งกลางจอเลยแผ่นออกไป → ดึงกลับเข้าแผ่น และกรอบชุดไม่ล้นแผ่นเมื่อวางได้
 */
export function placeInView<T extends Deco>(dieline: Pick<Dieline, 'width' | 'height'>, els: readonly T[], view: SheetRect | null): T[] {
  const { width, height } = dieline
  if (!els.length || !view || (view.x0 <= 0 && view.y0 <= 0 && view.x1 >= width && view.y1 >= height)) return [...els]
  const x0 = Math.min(...els.map((e) => e.x))
  const y0 = Math.min(...els.map((e) => e.y))
  const w = Math.max(...els.map((e) => e.x + elW(e))) - x0
  const h = Math.max(...els.map((e) => e.y + elH(e))) - y0
  const fit = (mid: number, size: number, sheet: number) =>
    Math.max(0, Math.min(sheet - size, mid - size / 2)) // ชุดใหญ่กว่าแผ่น = ชิดขอบซ้าย/บน
  const dx = fit((view.x0 + view.x1) / 2, w, width) - x0
  const dy = fit((view.y0 + view.y1) / 2, h, height) - y0
  return els.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }))
}
