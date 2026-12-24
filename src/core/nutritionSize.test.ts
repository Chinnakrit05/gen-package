import { describe, expect, it } from 'vitest'
import { elH, faceBounds, makeNutritionEl, nutritionLayout } from './artwork'
import { getMaterial } from './materials'
import { generatePouch, POUCH_STYLES } from './pouch'
import { TEMPLATES } from './templates'
import type { Dieline } from './types'
import { generateVessel } from './vessel'

// U17 รายงาน ai-pilot รอบ 3: ตารางโภชนาการใหม่ต้องไม่สูงเกินด้านที่วาง
const cases: [string, Dieline][] = [
  ...TEMPLATES.map((t): [string, Dieline] => [t.id, t.generate(t.defaults, getMaterial('carton-300'))]),
  ...POUCH_STYLES.map((s): [string, Dieline] => [`ถุง ${s.id}`, generatePouch({ W: 140, D: 60, H: 200 }, getMaterial('pouch-foil'), { style: s.id }).label]),
  ['ขวดแก้ว', generateVessel({ W: 76, D: 28, H: 300 }, getMaterial('glass')).label],
  ['กระป๋อง', generateVessel({ W: 66, D: 53, H: 115 }, getMaterial('aluminum')).label],
  ['หลอด', generateVessel({ W: 30, D: 20, H: 130 }, getMaterial('tube-laminate')).label],
]

describe('ขนาดเริ่มต้นของตารางโภชนาการ', () => {
  it.each(cases)('%s: พอดีด้าน หรือเล็กสุดเท่าที่ยังอ่านได้แล้ว', (_id, d) => {
    const el = makeNutritionEl(d)
    const f = faceBounds(d)
    const text = Math.max(1.4, el.w * 0.05) * (el.scale ?? 1)
    if (elH(el) > f.y1 - f.y0 - 6 + 1e-6) expect(text).toBeLessThan(1.45)
    else {
      expect(el.y).toBeGreaterThanOrEqual(f.y0 - 1e-6)
      expect(el.y + elH(el)).toBeLessThanOrEqual(f.y1 + 1e-6)
    }
    expect(text).toBeGreaterThanOrEqual(0.7)
    expect(el.scale ?? 1).toBeGreaterThanOrEqual(0.5) // ช่วงที่ parser/cloud รับ
  })

  it('ด้านสูงพอ = ขนาดเดิม ไม่ย่อ', () => {
    const t = TEMPLATES.find((x) => x.id === 'tuck-end')!
    const el = makeNutritionEl(t.generate({ W: 100, D: 50, H: 200 }, getMaterial('carton-300')))
    expect(el.scale).toBeUndefined()
    expect(nutritionLayout(el).h).toBeGreaterThan(110)
  })
})
