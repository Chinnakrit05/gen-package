import { describe, expect, it } from 'vitest'
import { angle180, rotateTipPos, rotateTipText, TIP_H, TIP_W } from './rotateTip'

describe('ป้ายองศาตอนหมุน', () => {
  it('มุมอยู่ในช่วงเดียวกับช่องหมุนเสมอ และเป็นมุมเดิม', () => {
    expect([0, 90, 180, 225, 270, -90, -180, -225, 360, 725].map(angle180)).toEqual([0, 90, 180, -135, -90, -90, 180, 135, 0, 5])
    expect(Object.is(angle180(-360), 0)).toBe(true)
  })

  it('ข้อความ: ชิ้นเดียว = มุมของชิ้น, ทั้งชุด = มุมที่หมุนไปพร้อมทิศ', () => {
    expect(rotateTipText(45)).toBe('45°')
    expect(rotateTipText(-135)).toBe('−135°')
    expect(rotateTipText(12.34)).toBe('12.3°')
    expect(rotateTipText(-0.01)).toBe('0°')
    expect(rotateTipText(45, true)).toBe('+45°')
    expect(rotateTipText(-30, true)).toBe('−30°')
    expect(rotateTipText(0, true)).toBe('0°')
  })

  it('ป้ายไม่ล้นพื้นที่และไม่อยู่ใต้เมาส์/นิ้ว ทุกตำแหน่ง', () => {
    for (const touch of [false, true]) {
      for (let x = 0; x <= 600; x += 50) {
        for (let y = 0; y <= 400; y += 50) {
          const p = rotateTipPos(x, y, 600, 400, touch)
          expect(p.left).toBeGreaterThanOrEqual(0)
          expect(p.top).toBeGreaterThanOrEqual(0)
          expect(p.left + TIP_W).toBeLessThanOrEqual(600)
          expect(p.top + TIP_H).toBeLessThanOrEqual(400)
          expect(x >= p.left && x <= p.left + TIP_W && y >= p.top && y <= p.top + TIP_H).toBe(false)
        }
      }
    }
  })
})
