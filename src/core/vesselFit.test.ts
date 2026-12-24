import { describe, expect, it } from 'vitest'
import { getMaterial } from './materials'
import { CAP_STYLES, capShape, generateVessel, neckDiameter, neckMaxD, rectDepthMin, vesselTop } from './vessel'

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
