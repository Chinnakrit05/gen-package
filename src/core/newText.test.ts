import { describe, expect, it } from 'vitest'
import { faceBounds, makeTextEl, type TextEl } from './artwork'
import { getMaterial } from './materials'
import { newPathColor, newTextColor } from './newText'
import { generatePouch, POUCH_STYLES } from './pouch'
import { TEMPLATES } from './templates'
import { generateVessel } from './vessel'

const t = (color: string, over: Partial<TextEl> = {}): TextEl =>
  ({ id: color, type: 'text', text: 'x', color, size: 5, w: 5, x: 0, y: 0, rot: 0, ...over })

describe('ข้อความใหม่เข้ากับงาน (U4 รายงาน ai-pilot รอบ 3)', () => {
  it('ทุกบรรจุภัณฑ์: ข้อความเริ่มต้นไม่ล้นด้านหน้า และไม่เล็กเกินอ่าน', () => {
    const packs = [
      ...TEMPLATES.map((q) => [q.id, q.generate(q.defaults, getMaterial('carton-300'))] as const),
      ...POUCH_STYLES.map((s) => [s.id, generatePouch({ W: 110, D: 50, H: 180 }, getMaterial('pouch-foil'), { style: s.id }).label] as const),
      ...['glass', 'pet-bottle', 'aluminum', 'tube-laminate'].map((id) => [id, generateVessel({ W: 50, D: 28, H: 150 }, getMaterial(id)).label] as const),
    ]
    for (const [id, d] of packs) for (const text of ['ข้อความ', 'ข้อความของคุณ']) {
      const e = makeTextEl(d, text)
      const b = faceBounds(d)
      expect(e.size, id).toBeGreaterThanOrEqual(3)
      expect(e.w, `${id} ${text}`).toBeLessThanOrEqual((b.x1 - b.x0) * 0.9 + 1e-6)
    }
  })
  it('กล่องแคบสูง 54 มม.: ตัวอักษรเล็กกว่าเดิม (19 มม.) ตามความกว้าง', () => {
    const d = TEMPLATES.find((q) => q.id === 'tuck-end')!.generate({ W: 54, D: 40, H: 160 }, getMaterial('carton-300'))
    expect(makeTextEl(d, 'ข้อความ').size).toBeLessThanOrEqual(9)
  })
  it('สี: ข้อความล่าสุดที่อ่านออกบนพื้น → ไม่มี = เข้มบนพื้นอ่อน / ขาวบนพื้นเข้ม', () => {
    expect(newTextColor([t('#aa0000'), t('#154049')], '#ffffff')).toBe('#154049')
    expect(newTextColor([t('#154049'), t('#fff7e6')], '#ffffff')).toBe('#154049') // ครีมบนขาวอ่านไม่ออก
    expect(newTextColor([t('#154049'), t('#fff7e6')], '#2f3a2c')).toBe('#fff7e6')
    expect(newTextColor([], '#ffffff')).toBe('#222222')
    expect(newTextColor([], '#2f3a2c')).toBe('#ffffff')
    expect(newTextColor([t('#fff7e6')], null)).toBe('#fff7e6')
    expect(newTextColor([t('#aa0000', { hidden: true })], '#ffffff')).toBe('#222222')
  })
})

describe('สีชิ้นใหม่จากปากกา (U11 รายงานกระปุกโลหะ)', () => {
  const shape = (o: object) => ({ id: 's', type: 'shape', shape: 'rect', x: 0, y: 0, w: 9, h: 9, rot: 0, fill: '#112233', stroke: 'none', strokeW: 0, ...o }) as never
  it('รูปปิดใช้สีพื้นล่าสุด เส้นเปิดใช้สีเส้นล่าสุด ข้ามชิ้นซ่อน/เจาะ/ไล่สี/ช่องตาราง', () => {
    const line = shape({ shape: 'line', fill: 'none', stroke: '#aa0000', strokeW: 1 })
    const work = [shape({}), line, shape({ fill: '#445566' }), shape({ fill: '#000001', hidden: true }), shape({ fill: '#000002', cutout: true }),
      shape({ fill: '#000003', cell: { r: 0, c: 0 } }), shape({ fill: '#000004', grad: { from: '#000000', to: '#ffffff', angle: 0 } })]
    expect(newPathColor(work, true)).toBe('#445566')
    expect(newPathColor(work, false)).toBe('#aa0000')
  })
  it('ยังไม่มีรูป = undefined (สีเริ่มต้นเดิม)', () => {
    expect(newPathColor([t('#ff0000')], true)).toBeUndefined()
    expect(newPathColor([shape({})], false)).toBeUndefined()
  })
})
