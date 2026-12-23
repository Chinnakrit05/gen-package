import { describe, expect, it } from 'vitest'
import type { ShapeEl } from './artwork'
import { placeInView } from './placeInView'

const sheet = { width: 300, height: 200 }
const box = (x: number, y: number, w = 20, h = 10): ShapeEl =>
  ({ id: `${x}-${y}`, type: 'shape', shape: 'rect', x, y, w, h, rot: 0, fill: '#000', stroke: 'none', strokeW: 0 })

describe('placeInView', () => {
  it('ซูมอยู่: กึ่งกลางชิ้น = กึ่งกลางส่วนที่เห็น', () => {
    const [e] = placeInView(sheet, [box(140, 95)], { x0: 200, y0: 20, x1: 260, y1: 60 })
    expect([e.x + e.w / 2, e.y + e.h / 2]).toEqual([230, 40])
  })
  it('หลายชิ้น (ตาราง): ย้ายทั้งชุด ระยะระหว่างชิ้นคงเดิม', () => {
    const r = placeInView(sheet, [box(100, 100), box(120, 110)], { x0: 50, y0: 50, x1: 110, y1: 90 })
    expect([r[1].x - r[0].x, r[1].y - r[0].y]).toEqual([20, 10])
    expect([r[0].x + 20, r[0].y + 10]).toEqual([80, 70])
  })
  it('เห็นทั้งแผ่น/ไม่มี blueprint: ตำแหน่งเริ่มต้น', () => {
    for (const v of [null, { x0: -20, y0: -10, x1: 330, y1: 240 }]) {
      expect(placeInView(sheet, [box(140, 95)], v)[0]).toMatchObject({ x: 140, y: 95 })
    }
  })
  it('เลื่อนจอเลยขอบแผ่น: ชิ้นยังอยู่ในแผ่น; สูงกว่าแผ่น = ชิดบน', () => {
    expect(placeInView(sheet, [box(0, 0)], { x0: 290, y0: -100, x1: 390, y1: -20 })[0]).toMatchObject({ x: 280, y: 0 })
    expect(placeInView(sheet, [box(0, 0, 20, 260)], { x0: 40, y0: 40, x1: 80, y1: 80 })[0]).toMatchObject({ x: 50, y: 0 })
  })
})
