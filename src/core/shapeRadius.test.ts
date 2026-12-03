import { describe, expect, it } from 'vitest'
import { hasCorners, parseDeco, roundedShapeD, shapeRadiusMax, shapeSVG, traceRoundedShape, type ShapeEl } from './artwork'

// เก็บจุดของเส้นรอบรูปมุมมนเป็นตัวเลข (จุดปลายทุกช่วง + จุดควบคุม)
function trace(e: Pick<ShapeEl, 'shape' | 'w' | 'h' | 'sides' | 'radius'>) {
  const pts: { x: number; y: number }[] = []
  let curves = 0
  traceRoundedShape({
    moveTo: (x, y) => pts.push({ x, y }),
    lineTo: (x, y) => pts.push({ x, y }),
    bezierCurveTo: (a, b, c, d, x, y) => { curves++; pts.push({ x: a, y: b }, { x: c, y: d }, { x, y }) },
    closePath: () => {},
  }, e)
  return { pts, curves }
}

describe('มุมมนรูปทรง ShapeEl.radius', () => {
  it('เฉพาะรูปทรงที่มีมุม', () => {
    expect(['rect', 'triangle', 'polygon', 'star'].every((s) => hasCorners(s as ShapeEl['shape']))).toBe(true)
    expect(hasCorners('ellipse')).toBe(false)
    expect(hasCorners('line')).toBe(false)
  })

  it('สี่เหลี่ยม r: จุดเริ่ม/จบโค้งอยู่บนขอบห่างมุม r และไม่ออกนอกกรอบ', () => {
    const { pts, curves } = trace({ shape: 'rect', w: 40, h: 20, radius: 5 })
    expect(curves).toBe(4)
    for (const p of pts) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(20 + 1e-9)
      expect(Math.abs(p.y)).toBeLessThanOrEqual(10 + 1e-9)
    }
    // มุมซ้ายบน: โค้งเริ่มที่ (−20, −5) จบที่ (−15, −10)
    expect(pts[0].x).toBeCloseTo(-20)
    expect(pts[0].y).toBeCloseTo(-5)
    expect(pts[3].x).toBeCloseTo(-15)
    expect(pts[3].y).toBeCloseTo(-10)
    // แขนควบคุมของมุม 90° = 0.5523·r (ส่วนโค้งวงกลมโดยประมาณ)
    expect(pts[1].y - pts[0].y).toBeCloseTo(-5 * 0.5523, 2)
  })

  it('รัศมีเกินครึ่งด้านสั้น → ตัดได้ไม่เกินครึ่งขอบ (สี่เหลี่ยมกลายเป็นแคปซูล ไม่กลับด้าน)', () => {
    const { pts } = trace({ shape: 'rect', w: 40, h: 20, radius: 100 })
    expect(pts[0].y).toBeCloseTo(0)
    expect(shapeRadiusMax(40, 20)).toBe(10)
  })

  it('สามเหลี่ยม/ดาวมุมมนอยู่ในกรอบรูปเดิม', () => {
    for (const shape of ['triangle', 'star', 'polygon'] as const) {
      const { pts, curves } = trace({ shape, w: 30, h: 30, radius: 3 })
      expect(curves).toBeGreaterThanOrEqual(3)
      for (const p of pts) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(15 + 1e-6)
        expect(Math.abs(p.y)).toBeLessThanOrEqual(15 + 1e-6)
      }
    }
  })

  it('ไฟล์ SVG ใช้ path มุมมน และ parse เก็บ radius เฉพาะรูปทรงที่มีมุม', () => {
    const rect: ShapeEl = { id: 'a', type: 'shape', shape: 'rect', x: 0, y: 0, w: 20, h: 10, rot: 0, fill: '#000000', stroke: 'none', strokeW: 0, radius: 2 }
    expect(shapeSVG(rect, '')).toContain(`<path d="${roundedShapeD(rect, 10, 5)}"`)
    expect(shapeSVG({ ...rect, radius: undefined }, '')).toContain('<rect')
    expect((parseDeco(rect) as ShapeEl).radius).toBe(2)
    expect((parseDeco({ ...rect, shape: 'ellipse' }) as ShapeEl).radius).toBeUndefined()
    expect((parseDeco({ ...rect, radius: -3 }) as ShapeEl).radius).toBeUndefined()
  })
})
