import { describe, expect, it } from 'vitest'
import { makeLibraryShape } from './editorElements'
import { faceBounds, makeShapeEl, parseDeco, pathDataString, svgArtworkLayer } from './artwork'
import { TEMPLATES } from './templates'
import { getMaterial } from './materials'

describe('V2 element library exports', () => {
  const dieline = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
  it.each(['heart', 'cross', 'arrow'] as const)('%s remains a native editable path after saving', kind => {
    const shape = makeLibraryShape(dieline, kind)!
    expect(shape.closed).toBe(true)
    expect(shape.w).toBeGreaterThan(0)
    expect(shape.h).toBeGreaterThan(0)
    expect(shape.x).toBeGreaterThanOrEqual(0)
    expect(shape.y).toBeGreaterThanOrEqual(0)
    expect(shape.x + shape.w).toBeLessThanOrEqual(dieline.width)
    expect(shape.y + shape.h).toBeLessThanOrEqual(dieline.height)
    const restored = parseDeco(JSON.parse(JSON.stringify(shape)))
    expect(restored).toEqual(shape)
    expect(pathDataString(shape, (nx, ny) => [shape.x + nx * shape.w, shape.y + ny * shape.h])).not.toMatch(/NaN|Infinity/)
    expect(svgArtworkLayer([shape])).toContain('fill="#00a896"')
  })
})

// ผู้ใช้แจ้ง 1 ธ.ค. 2026: เพิ่มสี่เหลี่ยมแล้วได้ผืนผ้าตามสัดส่วนหน้าโชว์ — ทุกรูปทรงเริ่ม 1:1 และอยู่ในหน้าโชว์
describe('รูปทรงเริ่มในกรอบจัตุรัส 1:1', () => {
  // กล่องทรงสูง (หน้าแคบ) + กล่องไปรษณีย์ (หน้าแบนกว้าง)
  const tall = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
  const flat = TEMPLATES.find((tp) => tp.id === 'mailer')!.generate({ W: 200, D: 140, H: 60, handle: false }, getMaterial('carton-300'))
  for (const [name, d] of [['tall', tall], ['flat', flat]] as const) {
    it.each(['rect', 'ellipse', 'triangle', 'polygon', 'star'] as const)(`${name}: %s กว้าง = สูง และไม่ล้นหน้าโชว์`, (shape) => {
      const el = makeShapeEl(d, shape)
      const f = faceBounds(d)
      expect(el.h).toBeCloseTo(el.w, 6)
      expect(el.w).toBeLessThanOrEqual(f.x1 - f.x0)
      expect(el.h).toBeLessThanOrEqual(f.y1 - f.y0)
    })
    it.each(['heart', 'cross', 'arrow'] as const)(`${name}: %s สมส่วน 1:1`, (kind) => {
      const el = makeLibraryShape(d, kind)!
      expect(el.h / el.w).toBeGreaterThan(0.9)
      expect(el.h / el.w).toBeLessThan(1.1)
    })
    it(`${name}: ริบบิ้นเป็นแถบกว้าง`, () => {
      const el = makeLibraryShape(d, 'ribbon')!
      expect(el.w / el.h).toBeGreaterThan(2)
    })
  }
})
