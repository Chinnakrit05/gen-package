import { describe, expect, it } from 'vitest'
import type { ImageEl } from './artwork'
import { DROP_MAX_FILES, DROP_STEP, pickImageFiles, placeDropped } from './fileDrop'
import type { Dieline, Panel } from './types'

const f = (name: string, type = '') => ({ name, type })
const box = (id: string, x: number, y: number, w: number, h: number) => ({
  id, outline: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }],
}) as unknown as Panel
// ปีกกาวแคบ 12 มม. | แผงหน้า 100×150 | แผงข้างแคบ 30×150
const dieline = { width: 142, height: 150, segments: [], panels: [box('glue', 0, 0, 12, 150), box('front', 12, 0, 100, 150), box('side', 112, 0, 30, 150)] } as unknown as Dieline
const img = (w: number, h: number): ImageEl => ({ id: `i${w}`, type: 'image', src: '', aspect: w / h, x: 37, y: 50, w, h, rot: 0 })

describe('pickImageFiles', () => {
  it('รับไฟล์รูป แยกไฟล์อื่น; type ว่างดูนามสกุล', () => {
    const r = pickImageFiles([f('a.png', 'image/png'), f('b.pdf', 'application/pdf'), f('IMG_1.HEIC'), f('โฟลเดอร์')])
    expect(r.images.map((x) => x.name)).toEqual(['a.png', 'IMG_1.HEIC'])
    expect(r.rejected.map((x) => x.name)).toEqual(['b.pdf', 'โฟลเดอร์'])
    expect(r.extra).toBe(0)
  })
  it('เกินจำนวนต่อครั้ง: เอาตามลำดับและบอกจำนวนที่เหลือ', () => {
    const r = pickImageFiles(Array.from({ length: DROP_MAX_FILES + 3 }, (_, i) => f(`${i}.jpg`, 'image/jpeg')))
    expect(r.images).toHaveLength(DROP_MAX_FILES)
    expect(r.images[0].name).toBe('0.jpg')
    expect(r.extra).toBe(3)
  })
})

describe('placeDropped', () => {
  it('กึ่งกลางรูปอยู่ที่จุดปล่อย ขนาดเดิมเมื่อแผงใหญ่พอ', () => {
    const [a] = placeDropped(dieline, [img(50, 40)], { x: 60, y: 30 })
    expect([a.x + a.w / 2, a.y + a.h / 2, a.w, a.h]).toEqual([60, 30, 50, 40])
  })
  it('แผงแคบกว่ารูป: ย่อเหลือ 80% ของแผง คงสัดส่วน', () => {
    const [a] = placeDropped(dieline, [img(50, 40)], { x: 127, y: 70 })
    expect(a.w).toBeCloseTo(24)
    expect(a.w / a.h).toBeCloseTo(50 / 40)
    expect(a.x + a.w / 2).toBeCloseTo(127)
  })
  it('ปล่อยบนปีกกาว: ไม่ย่อตามแผงแคบ', () => {
    expect(placeDropped(dieline, [img(50, 40)], { x: 6, y: 70 })[0].w).toBe(50)
  })
  it('ไม่มีจุดปล่อย/นอกแผ่น: ตำแหน่งเริ่มต้น; หลายรูปเยื้องกัน', () => {
    for (const at of [null, { x: -20, y: 40 }]) {
      const r = placeDropped(dieline, [img(50, 40), img(30, 30)], at)
      expect([r[0].x, r[0].y]).toEqual([37, 50])
      expect([r[1].x, r[1].y]).toEqual([37 + DROP_STEP, 50 + DROP_STEP])
    }
  })
})
