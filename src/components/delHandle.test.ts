import { describe, expect, it } from 'vitest'
import { delCoversItem, delHandlePos } from './delHandle'

// จุดในกลุ่มที่หมุน rotate(A) รอบกึ่งกลาง → พิกัดบนจอ
function toScreen(p: { x: number; y: number }, cx: number, cy: number, deg: number) {
  const a = (deg * Math.PI) / 180
  const dx = p.x - cx
  const dy = p.y - cy
  return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) }
}

describe('delHandlePos', () => {
  it('มุม 0 = มุมขวาบนของกล่องเยื้อง gap เหมือนเดิม', () => {
    const p = delHandlePos(10, 20, 40, 30, 0, 2)
    expect(p.x).toBeCloseTo(52)
    expect(p.y).toBeCloseTo(18)
  })

  it.each([15, 45, 90, 137, 180, 250, -30, 360 + 20])('หมุน %d° แล้วยังอยู่มุมขวาบนบนจอของกรอบที่ครอบกล่อง', (deg) => {
    const [x, y, w, h, gap] = [10, 20, 40, 30, 2]
    const cx = x + w / 2
    const cy = y + h / 2
    const s = toScreen(delHandlePos(x, y, w, h, deg, gap), cx, cy, deg)
    const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py]) => toScreen({ x: px, y: py }, cx, cy, deg))
    expect(s.x).toBeCloseTo(Math.max(...corners.map((c) => c.x)) + gap)
    expect(s.y).toBeCloseTo(Math.min(...corners.map((c) => c.y)) - gap)
  })
})

describe('delCoversItem (U2 รายงาน Chips)', () => {
  const box = (cx: number, cy: number, s: number) => ({ x0: cx - s / 2, y0: cy - s / 2, x1: cx + s / 2, y1: cy + s / 2 })
  it('ทับกลางชิ้นเล็กข้าง ๆ = ซ่อน, ห่างพอ = ยังอยู่', () => {
    expect(delCoversItem({ x: 10, y: 10 }, 3, [box(11, 9, 6)])).toBe(true)
    expect(delCoversItem({ x: 10, y: 10 }, 3, [box(20, 9, 6)])).toBe(false)
  })
  it('ชิ้นใหญ่/พื้นหลังที่กึ่งกลางตรงกันพอดี ไม่ทำให้กากบาทหาย', () => {
    expect(delCoversItem({ x: 10, y: 10 }, 3, [box(10, 10, 80)])).toBe(false)
  })
})
