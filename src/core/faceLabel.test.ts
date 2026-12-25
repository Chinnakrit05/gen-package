import { describe, expect, it } from 'vitest'
import { faceLabel } from './faceLabel'
import { TEMPLATES } from './templates'
import { MATERIALS, getMaterial } from './materials'
import { generateVessel } from './vessel'
import { generatePouch, POUCH_STYLES } from './pouch'
import type { Dieline } from './types'

// ป้ายด้านที่ปุ่ม "แสดงป้ายด้าน" จะวาด (ตรรกะเดียวกับ DielineSVG: captions > faces > เดาจาก id แผง)
function faceTexts(d: Dieline): string[] {
  if (d.captions?.length) return d.captions.map((c) => c.text)
  if (d.faces) return d.faces.map((f) => f.en)
  return d.panels.map((p) => faceLabel(p.id)?.en).filter((s): s is string => !!s)
}

describe('ป้ายด้านบน blueprint', () => {
  it('กล่องทุกแบบมีป้ายด้านหน้า', () => {
    for (const tp of TEMPLATES) {
      const mat = tp.id === 'card' ? getMaterial('card-art-matte') : tp.id === 'sticker' ? getMaterial('sticker-vinyl') : getMaterial('carton-300')
      const texts = faceTexts(tp.generate(tp.defaults, mat))
      expect(texts.length, tp.id).toBeGreaterThan(0)
      // นามบัตรใช้ captions หน้า/หลัง; ที่ใส่ขวดมีแค่ผนัง side-a/side-b ไม่มีด้านหน้า
      if (tp.id !== 'card' && tp.id !== 'bottle-carrier') expect(texts, tp.id).toContain('Front')
    }
  })

  it('ฉลากภาชนะ (พันรอบ/แผ่นหน้า) มีป้ายด้านหน้า', () => {
    for (const mat of MATERIALS.filter((m) => !m.foldable && m.form !== 'pouch')) {
      const wrap = generateVessel({ W: 65, D: 28, H: 205 }, mat).label
      expect(faceTexts(wrap).length, mat.id).toBeGreaterThan(0)
      expect(faceTexts(wrap), mat.id).toContain('กลางหน้า')
      if (mat.form === 'tube') continue
      expect(wrap.faces?.map((f) => f.en), mat.id).toContain('Front') // จัดแนว/ลายตามแผงยังใช้ช่วงด้านเดิม
      const front = generateVessel({ W: 65, D: 28, H: 205 }, mat, 'body', { label: { w: 60 } }).label
      expect(faceTexts(front), mat.id + ' front').toEqual(['กลางหน้า'])
    }
  })

  it('ถุงทุกรูปแบบมีป้ายหน้าและหลัง อยู่ในแผ่น', () => {
    for (const st of POUCH_STYLES) {
      const d = generatePouch({ W: 140, D: 80, H: 215 }, getMaterial('pouch-foil'), { style: st.id }).label
      const texts = faceTexts(d)
      expect(texts, st.id).toContain('Front')
      expect(texts.some((s) => s.startsWith('Back')), st.id).toBe(true)
      expect(texts, st.id).not.toContain('Handle')
      for (const f of d.faces ?? []) {
        expect(f.x, st.id).toBeGreaterThan(0)
        expect(f.x, st.id).toBeLessThan(d.width)
        expect(f.y, st.id).toBeLessThan(d.height)
      }
    }
  })

  it('ซองข้างจีบ: หน้า-จีบ-หลัง-จีบ-กาว ตามตำแหน่งบนฟิล์ม', () => {
    const d = generatePouch({ W: 140, D: 80, H: 215 }, getMaterial('pouch-foil'), { style: 'gusset' }).label
    expect(d.faces?.map((f) => f.en)).toEqual(['Front', 'Right gusset', 'Back', 'Left gusset', 'Glue tab'])
    expect(d.faces?.[0].x).toBeCloseTo(70)
  })
})
