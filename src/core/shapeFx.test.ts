import { describe, expect, it } from 'vitest'
import { parseDeco, pathSVG, shapeSVG, svgArtworkLayer, type PathEl, type ShapeEl } from './artwork'
import { SHAPE_FX_DEFAULTS, parseShapeFx, resolveShapeFx, shapeFxOffset } from './shapeFx'
import { designPalette } from './designColors'
import { proofDeco } from './softProof'

const rect = (extra: Partial<ShapeEl> = {}): ShapeEl => ({
  id: 'r1', type: 'shape', shape: 'rect', x: 10, y: 20, w: 40, h: 30, rot: 0, fill: '#ff0000', stroke: 'none', strokeW: 0, ...extra,
})

describe('เงา/เรืองแสงของรูปทรง', () => {
  it('ค่าเริ่มต้นต่อชนิด + สีเรืองแสงอัตโนมัติตามสีชิ้น', () => {
    expect(resolveShapeFx(rect({ fx: { kind: 'drop' } }))).toEqual(SHAPE_FX_DEFAULTS.drop)
    expect(resolveShapeFx(rect({ fx: { kind: 'glow' } }))?.color).toBe('#ff0000')
    expect(resolveShapeFx(rect({ fx: { kind: 'glow' }, grad: { from: '#00ff00', to: '#0000ff', angle: 90 } }))?.color).toBe('#00ff00')
    expect(resolveShapeFx(rect())).toBeNull()
    // งานพิมพ์พิเศษ: เพลตตาม alpha ทั้งชิ้น → ไม่วาดเงา
    expect(resolveShapeFx(rect({ fx: { kind: 'drop' }, finish: 'foil-gold' }))).toBeNull()
    const o = shapeFxOffset({ ...SHAPE_FX_DEFAULTS.drop, dist: 2, angle: 90 })
    expect(o.dx).toBeCloseTo(0)
    expect(o.dy).toBeCloseTo(2)
  })

  it('parse: ตัดค่าเข้าช่วง ชนิด/สีไม่ถูกต้องตกไป และ parseDeco เก็บ fx ทั้งรูปทรงและ path', () => {
    expect(parseShapeFx({ kind: 'drop', dist: 99, blur: -3, alpha: 50, color: '#123456' })).toEqual({ kind: 'drop', dist: 20, blur: 0, alpha: 50, color: '#123456' })
    expect(parseShapeFx({ kind: 'bevel' })).toBeUndefined()
    expect(parseShapeFx({ kind: 'glow', color: 'red' })).toEqual({ kind: 'glow' })
    expect((parseDeco({ ...rect(), fx: { kind: 'glow', blur: 4 } }) as ShapeEl).fx).toEqual({ kind: 'glow', blur: 4 })
    const path = parseDeco({ id: 'p', type: 'path', x: 0, y: 0, w: 10, h: 10, rot: 0, closed: true, anchors: [{ nx: 0, ny: 0 }, { nx: 1, ny: 0 }, { nx: 1, ny: 1 }], fill: '#000000', stroke: 'none', strokeW: 0, fx: { kind: 'drop' } }) as PathEl
    expect(path.fx).toEqual({ kind: 'drop' })
  })

  it('SVG: ชั้นเงาสีเดียวอยู่ใต้ตัวชิ้น เยื้อง/ทึบ/เบลอตามค่า และหมุนไปพร้อมชิ้น', () => {
    const svg = shapeSVG(rect({ rot: 30, fx: { kind: 'drop', dist: 2, angle: 0, blur: 1, alpha: 50, color: '#112233' } }), ' transform="rotate(30 30 35)"')
    expect(svg.startsWith('<g transform="rotate(30 30 35)">')).toBe(true)
    const shadow = svg.indexOf('fill="#112233"')
    const body = svg.indexOf('fill="#ff0000"')
    expect(shadow).toBeGreaterThan(0)
    expect(body).toBeGreaterThan(shadow)
    expect(svg).toContain('translate(2 0)')
    expect(svg).toContain('opacity="0.5"')
    expect(svg).toContain('<feGaussianBlur stdDeviation="1"/>')
    // ไม่มี fx = เหมือนเดิม
    expect(shapeSVG(rect(), '')).toBe('<rect x="10" y="20" width="40" height="30" fill="#ff0000"/>')
    // path เปิด: เงาเป็นเส้น ไม่มีพื้น
    const line = pathSVG({ id: 'p', type: 'path', x: 0, y: 0, w: 10, h: 10, rot: 0, closed: false, anchors: [{ nx: 0, ny: 0 }, { nx: 1, ny: 1 }], fill: 'none', stroke: '#222222', strokeW: 1, fx: { kind: 'glow', color: '#00ff00' } }, '')
    expect(line).toContain('stroke="#00ff00"')
    expect(line).not.toContain('fill="#00ff00"')
    expect(svgArtworkLayer([rect({ fx: { kind: 'drop' } })])).toContain('sfx-r1')
  })

  it('ชุดสีใบสเปกมีสีเงา และ soft-proof แปลงสีเงาด้วย', () => {
    const pal = designPalette({ decos: [rect({ fx: { kind: 'drop', color: '#334455' } })], fillColor: null })
    expect(pal.colors.map((c) => c.hex.toLowerCase())).toContain('#334455')
    const proofed = proofDeco(rect({ fx: { kind: 'drop' } })) as ShapeEl
    expect(proofed.fx?.color).toMatch(/^#[0-9a-f]{6}$/i)
    expect((proofDeco(rect({ fx: { kind: 'glow' } })) as ShapeEl).fx?.color).toBeFalsy() // '' = ตามสีชิ้น (ซึ่งแปลงแล้ว)
  })
})

describe('ขอบนอกแบบสติกเกอร์', () => {
  it('parse + วงที่วาด (นอกสุดก่อน) และงานพิมพ์พิเศษไม่วาด', async () => {
    const { parseShapeOutline, outlineRings, outlineExtent } = await import('./shapeFx')
    expect(parseShapeOutline({ width: 50, color: '#ffffff' })).toEqual({ width: 10, color: '#ffffff' })
    expect(parseShapeOutline({ width: 2, color: 'white' })).toBeUndefined()
    expect(parseShapeOutline({ width: 2, color: '#ffffff', width2: 1 })).toEqual({ width: 2, color: '#ffffff' }) // ไม่มี color2 = ชั้นเดียว
    expect(parseShapeOutline({ width: 0.25, color: '#ffffff', width2: 0.1, color2: '#000000' })).toEqual({ width: 0.25, color: '#ffffff', width2: 0.25, color2: '#000000' }) // ต่ำสุด 0.25 ทีละ 0.25
    const dbl = rect({ outline: { width: 2, color: '#ffffff', width2: 1, color2: '#000000' } })
    expect(outlineRings(dbl)).toEqual([{ extent: 3, color: '#000000' }, { extent: 2, color: '#ffffff' }])
    expect(outlineExtent(dbl)).toBe(3)
    expect(outlineRings({ ...dbl, finish: 'spot-uv' })).toEqual([])
    expect((parseDeco({ ...dbl }) as ShapeEl).outline).toEqual(dbl.outline)
  })

  it('SVG: วงขอบนอกเป็นเส้นหนา 2×ระยะ (+เส้นขอบเดิม) ใต้ตัวชิ้น ข้อต่อมน; เงาครอบขอบนอก', () => {
    const svg = shapeSVG(rect({ stroke: '#0000ff', strokeW: 1, dash: true, outline: { width: 2, color: '#ffffff', width2: 1, color2: '#000000' } }), '')
    const outer = svg.indexOf('stroke="#000000" stroke-width="7"')
    const inner = svg.indexOf('stroke="#ffffff" stroke-width="5"')
    const body = svg.indexOf('fill="#ff0000"')
    expect(outer).toBeGreaterThan(0)
    expect(inner).toBeGreaterThan(outer)
    expect(body).toBeGreaterThan(inner)
    expect(svg).toContain('stroke-linejoin="round"')
    // วงขอบนอกทึบ ไม่ประตามเส้นขอบเดิม (ตัวชิ้นยังประ)
    expect(svg.slice(0, body).includes('stroke-dasharray')).toBe(false)
    const withShadow = shapeSVG(rect({ outline: { width: 2, color: '#ffffff' }, fx: { kind: 'drop', color: '#123456', blur: 0 } }), '')
    expect(withShadow).toContain('stroke="#123456" stroke-width="4"')
    // ชุดสีใบสเปกมีสีขอบนอก
    const pal = designPalette({ decos: [rect({ outline: { width: 2, color: '#abcdef' } })], fillColor: null })
    expect(pal.colors.map((c) => c.hex.toLowerCase())).toContain('#abcdef')
  })
})

describe('ลายพื้นในรูปทรง', () => {
  it('parse ตัดค่าเข้าช่วง + แผ่นลายต่อชนิด', async () => {
    const { parseShapePattern, patternTile, patternDefaultColor } = await import('./shapeFx')
    expect(parseShapePattern({ kind: 'dots', color: '#ffffff', size: 100, angle: 200 })).toEqual({ kind: 'dots', color: '#ffffff', size: 40, angle: 90 })
    expect(parseShapePattern({ kind: 'stripes', color: '#000000' })).toEqual({ kind: 'stripes', color: '#000000', size: 6, angle: 45 })
    expect(parseShapePattern({ kind: 'waves', color: '#000000' })).toBeUndefined()
    expect(patternTile({ kind: 'checker', size: 5 })).toMatchObject({ w: 10, h: 10 })
    expect(patternTile({ kind: 'dots', size: 5 }).circles).toEqual([[2.5, 2.5, 1]])
    expect(patternDefaultColor('#111111')).toBe('#ffffff')
    expect(patternDefaultColor('#f5f5f5')).toBe('#154049')
    // เส้นตรงไม่มีลายพื้น
    expect((parseDeco({ ...rect({ shape: 'line' }), pattern: { kind: 'dots', color: '#ffffff', size: 4, angle: 0 } }) as ShapeEl).pattern).toBeUndefined()
  })

  it('SVG: สีพื้น → ลาย (pattern ยึดมุมกรอบ) → เส้นขอบ; ชุดสีมีสีลาย', () => {
    const svg = shapeSVG(rect({ stroke: '#0000ff', strokeW: 1, pattern: { kind: 'stripes', color: '#00ff00', size: 4, angle: 30 } }), '')
    expect(svg).toContain('<pattern id="spat-r1" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="translate(10 20) rotate(30)">')
    const fill = svg.indexOf('fill="#ff0000"')
    const pat = svg.indexOf('fill="url(#spat-r1)"')
    const stroke = svg.indexOf('stroke="#0000ff"')
    expect(fill).toBeGreaterThan(0)
    expect(pat).toBeGreaterThan(fill)
    expect(stroke).toBeGreaterThan(pat)
    // ชั้นพื้นและลายไม่มีเส้นขอบ (ลายไม่ทับครึ่งในของเส้น)
    expect(svg.slice(0, stroke).includes('stroke=')).toBe(false)
    // รูเจาะไม่วาดลาย
    expect(shapeSVG(rect({ cutout: true, pattern: { kind: 'dots', color: '#00ff00', size: 4, angle: 0 } }), '')).not.toContain('<pattern')
    const pal = designPalette({ decos: [rect({ pattern: { kind: 'grid', color: '#123abc', size: 4, angle: 0 } })], fillColor: null })
    expect(pal.colors.map((c) => c.hex.toLowerCase())).toContain('#123abc')
  })
})
