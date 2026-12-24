import { describe, expect, it } from 'vitest'
import { cloudProjectDocumentSchema } from '../../../server/modules/projects/validation'
import { parseCurrent } from '../../../server/boxSpec'
import { freshProjectFor } from '../newWork'
import { parseSpec } from '../project'
import { D_MAX_ANY, TEMPLATES, templateMaxD, templateSizeRange } from './index'

// ขนาดเริ่มต้นของทุกแบบต้องอยู่ในช่วงของตัวเอง — เกินช่วงแล้วงานหดหลังรีเฟรช ลายหลุดตำแหน่ง
// และ schema cloud ไม่รับทั้งงาน (RSC/0217/rollover เคยเป็น — T5 รายงาน ai-pilot รอบ 3)
describe('ช่วงขนาดต่อ template', () => {
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('%s: ขนาดเริ่มต้นเปิดใหม่แล้วไม่เปลี่ยน และ cloud รับ', (id, t) => {
    const { live } = freshProjectFor(1, { template: id, materialId: 'corrugated-e' })
    expect(live).toMatchObject(t.defaults)
    expect(parseSpec(JSON.parse(JSON.stringify(live)))).toEqual(live)
    expect(cloudProjectDocumentSchema.shape.live.safeParse(live).success).toBe(true)
    expect(templateMaxD(id, true)).toBeLessThanOrEqual(D_MAX_ANY)
  })
  it('แบบที่ใหญ่กว่าปกติได้ช่วงของตัวเอง แบบอื่นคงเดิม และยังตัดค่าที่เกิน', () => {
    expect(templateSizeRange('rsc').maxW).toBe(300)
    expect(templateSizeRange('fefco-0217').maxW).toBe(300)
    expect(templateSizeRange('tuck-end').maxW).toBe(250)
    expect(templateSizeRange('').maxW).toBe(250)
    expect(parseSpec({ template: 'rsc', materialId: 'corrugated-e', W: 999, D: 999, H: 110 })).toMatchObject({ W: 300, D: 200 })
  })
  it('AI แก้งาน RSC เดิมไม่ย่อขนาดลง', () => {
    expect(parseCurrent({ template: 'rsc', materialId: 'corrugated-e', W: 300, D: 200, H: 110 })).toMatchObject({ W: 300, D: 200 })
  })
})
