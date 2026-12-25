import { describe, expect, it } from 'vitest'
import { fillSVGLayer, fillGradSVGDef, addGradStops, gradBoxT, gradKind, gradWithKind, gradColorAt, gradCss, gradientSVGString, gradStops, gradWithStops, parseGrad, type GradientDef } from './artwork'
import { proofDeco } from './softProof'

const base: GradientDef = { from: '#ffffff', to: '#061fa6', angle: 90 }

describe('ไล่สีหลายจุด + ความทึบต่อจุด', () => {
  it('ไม่มี stops = สองจุด from→to ทึบ (งานเดิมไม่เปลี่ยน)', () => {
    expect(gradStops(base)).toEqual([{ color: '#ffffff', at: 0 }, { color: '#061fa6', at: 1 }])
    expect(gradientSVGString({ id: 'a', grad: base })).toContain('<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#061fa6"/>')
  })

  it('SVG เขียนทุกจุด + stop-opacity', () => {
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0, alpha: 0.5 }, { color: '#ff0000', at: 0.4 }, { color: '#061fa6', at: 1 }])
    const svg = gradientSVGString({ id: 'a', grad: g })
    expect(svg).toContain('<stop offset="0" stop-color="#ffffff" stop-opacity="0.5"/>')
    expect(svg).toContain('<stop offset="0.4" stop-color="#ff0000"/>')
    expect(svg.match(/<stop /g)).toHaveLength(3)
  })

  it('ปลายสองข้างตาม from/to เสมอ — แก้ from แบบเดิมแล้วจุดแรกเปลี่ยนตาม', () => {
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0 }, { color: '#ff0000', at: 0.5 }, { color: '#061fa6', at: 1 }])
    expect(gradStops({ ...g, from: '#00ff00' })[0].color).toBe('#00ff00')
  })

  it('สองจุดที่ 0/1 ทึบ เก็บแบบเดิมไม่มี stops; เรียงตามตำแหน่ง', () => {
    expect(gradWithStops(base, [{ color: '#111111', at: 1 }, { color: '#222222', at: 0 }])).toEqual({ ...base, from: '#222222', to: '#111111' })
  })

  it('parse ไป-กลับได้ค่าเดิม และตัดจุดที่ผิดรูป', () => {
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0 }, { color: '#ff0000', at: 0.3, alpha: 0.2 }, { color: '#061fa6', at: 1 }])
    expect(parseGrad(JSON.parse(JSON.stringify(g)))).toEqual(g)
    expect(parseGrad({ ...base, stops: [{ color: '#fff', at: 'x' }, { at: 0.2 }] })).toEqual(base)
    expect(parseGrad({ ...base, stops: [{ color: '#ffffff', at: -1, alpha: 4 }, { color: '#061fa6', at: 2 }] })?.stops).toBeUndefined()
  })

  it('canvas ใส่ rgba ตามความทึบ; CSS ตัวอย่างมีทุกจุด', () => {
    const calls: [number, string][] = []
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0, alpha: 0.25 }, { color: '#061fa6', at: 1 }])
    addGradStops({ addColorStop: (o: number, c: string) => calls.push([o, c]) } as unknown as CanvasGradient, g)
    expect(calls).toEqual([[0, 'rgba(255, 255, 255, 0.25)'], [1, '#061fa6']])
    expect(gradCss(g)).toBe('linear-gradient(180deg, rgba(255, 255, 255, 0.25) 0%, #061fa6 100%)') // 90° ของงาน = บนลงล่าง
    expect(gradCss({ ...g, angle: 0 })).toContain('linear-gradient(90deg') // 0° = ซ้ายไปขวา เหมือนที่วาดบนแบบ
  })

  it('สีกลางทางสำหรับจุดใหม่', () => {
    expect(gradColorAt({ from: '#000000', to: '#ffffff', angle: 0 }, 0.5)).toEqual({ color: '#808080', alpha: 1 })
  })

  it('soft-proof แปลงสีทุกจุด', () => {
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0 }, { color: '#00ff00', at: 0.5 }, { color: '#061fa6', at: 1 }])
    const d = proofDeco({ id: 's', type: 'shape', shape: 'rect', x: 0, y: 0, w: 10, h: 10, rot: 0, fill: '#000000', stroke: 'none', strokeW: 0, grad: g } as never)
    expect((d as { grad: GradientDef }).grad.stops?.[1].color).not.toBe('#00ff00')
  })

  it('ชนิดไล่สี: linear/radial เก็บแบบเดิม, angular/diamond เก็บเป็น kind; parse ไป-กลับ', () => {
    expect(gradWithKind({ ...base, radial: true }, 'linear')).toEqual(base)
    expect(gradWithKind(base, 'radial')).toEqual({ ...base, radial: true })
    const ang = gradWithKind({ ...base, radial: true }, 'angular')
    expect(ang).toEqual({ ...base, kind: 'angular' })
    expect(gradKind(ang)).toBe('angular')
    expect(parseGrad(JSON.parse(JSON.stringify(gradWithKind(base, 'diamond'))))).toEqual({ ...base, kind: 'diamond' })
    expect(parseGrad({ ...base, kind: 'spiral' })).toEqual(base)
  })

  it('angular: t ตามเข็มนาฬิกาจากด้านบน เลื่อนจุดเริ่มด้วย angle; diamond: 0 กลาง → 1 กึ่งกลางขอบ', () => {
    const a = { ...base, angle: 0, kind: 'angular' as const }
    expect(gradBoxT(a, 0.5, 0)).toBeCloseTo(0)
    expect(gradBoxT(a, 1, 0.5)).toBeCloseTo(0.25)
    expect(gradBoxT(a, 0.5, 1)).toBeCloseTo(0.5)
    expect(gradBoxT(a, 0, 0.5)).toBeCloseTo(0.75)
    expect(gradBoxT({ ...a, angle: 90 }, 1, 0.5)).toBeCloseTo(0)
    const d = { ...base, kind: 'diamond' as const }
    expect(gradBoxT(d, 0.5, 0.5)).toBe(0)
    expect(gradBoxT(d, 0.5, 0)).toBeCloseTo(1)
    expect(gradBoxT(d, 0.75, 0.5)).toBeCloseTo(0.5)
    expect(gradBoxT(d, 0, 0)).toBe(1)
  })

  it('SVG รูปทรง: angular/diamond เป็น pattern เวกเตอร์ในกรอบชิ้น (ไฟล์ผลิตไม่มีภาพ raster)', () => {
    const ang = gradientSVGString({ id: 'a', grad: { ...base, kind: 'angular' } })
    expect(ang).toMatch(/^<pattern id="grad-a" patternUnits="objectBoundingBox" patternContentUnits="objectBoundingBox" width="1" height="1">/)
    expect(ang.match(/<path /g)).toHaveLength(144)
    expect(ang).not.toContain('<image')
    // angle 0: ลิ่มแรกเริ่มที่ด้านบน (0.5, -0.25) สีใกล้สีต้นทาง
    const first = gradientSVGString({ id: 'a', grad: { ...base, angle: 0, kind: 'angular' } }).match(/<path [^>]+>/)![0]
    expect(first).toContain('d="M0.5 0.5L0.5 -0.25L')
    expect(first).toContain('fill="#fefeff"') // สีกลางลิ่มแรก ≈ สีต้นทาง
    const dia = gradientSVGString({ id: 'a', grad: { ...base, kind: 'diamond' } })
    expect(dia.match(/<linearGradient id="grad-a-q\d"/g)).toHaveLength(4)
    expect(dia).toContain('<linearGradient id="grad-a-q0" gradientUnits="userSpaceOnUse" x1="0.5" y1="0.5" x2="0.25" y2="0.25">')
    expect(dia.match(/<rect /g)).toHaveLength(4)
  })

  it('CSS ตัวอย่าง: angular = conic, diamond = สี่ส่วน (ใช้กับ background)', () => {
    expect(gradCss({ ...base, kind: 'angular', angle: 30 })).toBe('conic-gradient(from 30deg, #ffffff 0%, #061fa6 100%)')
    const dia = gradCss({ ...base, kind: 'diamond' })
    expect(dia.split('linear-gradient(to ')).toHaveLength(5)
    expect(dia).toContain('#ffffff 0%, #061fa6 50%, #061fa6 100%) top left / 50% 50% no-repeat')
  })

  it('ไล่สีพื้นแพ็กเกจ: เลเยอร์ fill ของไฟล์ SVG อ้าง paint ที่คลุมกรอบทุกแผง (กรอบหน่วย → panelsBBox)', () => {
    const d = { width: 100, height: 60, segments: [], dims: [], panels: [
      { id: 'a', outline: [{ x: 10, y: 5 }, { x: 50, y: 5 }, { x: 50, y: 45 }, { x: 10, y: 45 }] },
      { id: 'b', outline: [{ x: 50, y: 5 }, { x: 90, y: 5 }, { x: 90, y: 45 }, { x: 50, y: 45 }] },
    ] } as never
    const layer = fillSVGLayer(d, '#ffffff', { ...base, angle: 0 })
    expect(layer).toContain('gradientTransform="matrix(80 0 0 40 10 5)"')
    expect(layer.match(/fill="url\(#fill-grad\)"/g)).toHaveLength(2)
    expect(fillSVGLayer(d, '#ffffff')).not.toContain('url(')
    expect(fillGradSVGDef({ ...base, radial: true }, 'g', { x0: 0, y0: 0, x1: 10, y1: 20 })).toContain('<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="0.5" cy="0.5" r="0.5" gradientTransform="matrix(10 0 0 20 0 0)">')
    expect(fillGradSVGDef({ ...base, kind: 'diamond' }, 'g', { x0: 0, y0: 0, x1: 10, y1: 20 })).toContain('<pattern id="g" patternUnits="userSpaceOnUse" x="0" y="0" width="1" height="1" patternTransform="matrix(10 0 0 20 0 0)">')
  })

  it('linear/radial ในกรอบหน่วย (ภาพพื้นแพ็กเกจบน canvas) ตรงกับ gradient ของ SVG', () => {
    const lin = { ...base, angle: 0 } // ซ้าย → ขวา
    expect(gradBoxT(lin, 0, 0.3)).toBeCloseTo(0)
    expect(gradBoxT(lin, 0.25, 0.9)).toBeCloseTo(0.25)
    expect(gradBoxT(lin, 1, 0.5)).toBeCloseTo(1)
    expect(gradBoxT({ ...base, angle: 90 }, 0.2, 0.75)).toBeCloseTo(0.75) // บน → ล่าง
    const rad = { ...base, radial: true }
    expect(gradBoxT(rad, 0.5, 0.5)).toBe(0)
    expect(gradBoxT(rad, 0.5, 0.25)).toBeCloseTo(0.5)
    expect(gradBoxT(rad, 1, 1)).toBe(1)
  })
})
