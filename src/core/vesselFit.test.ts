import { describe, expect, it } from 'vitest'
import { getMaterial } from './materials'
import { CAP_STYLES, capShape, generateVessel, keepLabelBox, neckDiameter, neckMaxD, rectDepthMin, shoulderMax, vesselTop } from './vessel'

const gen = (W: number, D: number, id = 'glass', shape = {}) =>
  generateVessel({ W, D, H: 165, handle: false }, getMaterial(id), 'body', shape)

describe('คอขวดที่แสดงตรงกับที่วาด (T5 รายงานขวด)', () => {
  it('ทุกขนาด/วัสดุ/ทรง: ⌀ คอที่แสดง = ⌀ คอใน 3D และไม่กว้างกว่าตัว', () => {
    for (const id of ['glass', 'pet-bottle', 'aluminum'])
      for (const W of [30, 50, 66, 100, 250])
        for (const D of [20, 38, 59, 90, 150])
          for (const polygon of id === 'aluminum' ? [false] : [false, true]) {
            const shown = neckDiameter(W, D, polygon)
            expect(gen(W, D, id, { polygon }).mouth!.rn * 2).toBeCloseTo(shown, 9)
            expect(shown).toBeLessThan(W)
            expect(shown).toBeLessThanOrEqual(neckMaxD(W, polygon))
            if (D <= neckMaxD(W, polygon)) expect(shown).toBe(D) // ค่าที่ทำได้อยู่แล้วไม่เปลี่ยน
          }
    expect(neckDiameter(66, 150)).toBe(59)
  })

  it('คอเกินตัวไม่ดันความลึกขวดเหลี่ยมให้หนาผิดรูป', () => {
    expect(gen(66, 150, 'glass', { rectDepth: 40 }).rect!.b * 2).toBe(rectDepthMin(59))
  })
})

describe('ความสูงรวมฝาสำหรับจัดกล้อง (T6 รายงานขวด)', () => {
  it('ครอบฝาทุกแบบรวมชิ้นเล็ก และไม่มีฝา = ความสูงขวด', () => {
    const v = gen(66, 38)
    expect(vesselTop(v)).toBe(165)
    for (const { id } of CAP_STYLES) {
      const cap = capShape(id, v.mouth!)
      const parts = cap?.parts.map((p) => p.y + p.h / 2) ?? []
      expect(vesselTop(v, id)).toBeGreaterThanOrEqual(Math.max(165, ...parts, ...(cap?.lathe.map((p) => p.y) ?? [])) - 0.01)
    }
    expect(vesselTop(v, 'pump')).toBeGreaterThan(185)
  })
})

describe('เปลี่ยนวัสดุขวดคงความสูงฉลาก (T9 รายงานขวด)', () => {
  const height = (v: { labelY0: number; labelY1: number }) => v.labelY1 - v.labelY0
  it('แก้ว → อะลูมิเนียม → แก้ว: ฉลากสูงเท่าเดิม และกลับเป็นค่าตามรูปแบบเมื่อกลับวัสดุเดิม', () => {
    const glass = gen(66, 38)
    const natural = gen(66, 38, 'aluminum')
    expect(Math.abs(height(natural) - height(glass))).toBeGreaterThan(5) // ปัญหาเดิม: ปล่อยตามรูปแบบแล้วสูงขึ้นเอง
    const kept = keepLabelBox(glass, undefined, natural)
    const alu = gen(66, 38, 'aluminum', { label: kept })
    expect(Math.abs(height(alu) - height(glass))).toBeLessThanOrEqual(0.25)
    expect(Math.abs(alu.labelY0 - glass.labelY0)).toBeLessThanOrEqual(0.25)
    expect(keepLabelBox(alu, kept, glass)).toBeUndefined()
  })
  it('คงค่าที่ผู้ใช้ตั้งเอง: ความยาวรอบตัวไม่หาย ความสูงที่ตั้งไว้ไม่ถูกแทน', () => {
    const glass = gen(66, 38)
    const natural = gen(66, 38, 'aluminum')
    expect(keepLabelBox(glass, { w: 100 }, natural)).toMatchObject({ w: 100 })
    expect(keepLabelBox(glass, { y: 20, h: 40 }, natural)).toEqual({ y: 20, h: 40 })
    expect(keepLabelBox(glass, { w: 100 }, glass)).toEqual({ w: 100 })
  })
})

describe('เพดานความสูงไหล่ลงตัวครึ่งมม. (T11 รายงานขวด)', () => {
  it('ทุกวัสดุ ทุกความสูงตัว', () => {
    for (const id of ['glass', 'pet-bottle', 'aluminum'])
      for (let hb = 15; hb <= 290; hb += 0.5) expect(Number.isInteger(shoulderMax(id, hb) * 2)).toBe(true)
    expect(shoulderMax('glass', 143)).toBe(134)
  })
})
