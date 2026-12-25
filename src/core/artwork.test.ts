import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  paintsStroke,
  dashNums,
  elCenter,
  elH,
  elW,
  alignToFace,
  alignInSelection,
  distribute,
  stepRepeat,
  expandGroups,
  selectionBounds,
  faceBounds,
  decoLabel,
  FRAMES,
  framePath,
  frameLocal,
  imageCoverRect,
  imageDrawAttrs,
  FONTS,
  ensureThaiFont,
  imgPAR,
  imageMaskSVG,
  textFont,
  drawText2D,
  flipTransform,
  gradVec,
  gradientSVGString,
  makeImageEl,
  makeShapeEl,
  makeTextEl,
  measureText,
  parseDeco,
  parseDecos,
  recenter,
  shapeSVG,
  shapeVertices,
  isPolyShape,
  textInnerSVG,
  textLocalBounds,
  textRuns,
  textGradGeom,
  textGradBox,
  runAffine,
  textGradId,
  runGradGeom,
  textSpacing,
  spacedUnderlines,
  graphemes,
  textBoxRect,
  isCurvedText,
  curvedGlyphs,
  svgArtworkLayer,
  makeNutritionEl,
  nutritionLayout,
  nutritionInnerSVG,
  sheetUV,
  withTextW,
  makePathEl,
  pathDataString,
  type Deco,
  type ShapeEl,
  type TextEl,
  type PathEl, fontsReady, textFontsKey } from './artwork'
import { TEMPLATES } from './templates'
import { getMaterial } from './materials'

// เทสต์รันบน node — stub canvas 2d ให้ measureText ทำงาน (กว้าง ≈ 0.6·size ต่ออักขระ)
beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({
      getContext: () => {
        let size = 10
        return {
          set font(v: string) {
            size = parseFloat(v) || 10
          },
          measureText: (t: string) => ({ width: (t?.length || 1) * size * 0.6 }),
        }
      },
    }),
  }
})

const dieline = () =>
  TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))

describe('V2 text styling', () => {
  const styled: TextEl = { id: 'styled', type: 'text', text: 'PackIt', x: 0, y: 0, rot: 0, size: 8, w: 30, color: '#154049', italic: true, underline: true }
  it('uses italic and underline in the blueprint and SVG export', () => {
    expect(textFont(styled)).toMatch(/^italic 400 8px /)
    expect(textInnerSVG(styled)).toContain('font-style="italic"')
    expect(textInnerSVG(styled)).toContain('text-decoration="underline"')
    expect(parseDeco(styled)).toMatchObject({ italic: true, underline: true })
  })
  it('also draws the underline in the 3D texture and raster export', () => {
    const fillRect = vi.fn()
    const ctx = { save: vi.fn(), restore: vi.fn(), fillText: vi.fn(), fillRect, measureText: () => ({ width: 72 }), font: '', textAlign: '' } as unknown as CanvasRenderingContext2D
    drawText2D(ctx, styled, 3)
    expect(ctx.font).toMatch(/^italic 400 24px /)
    expect(fillRect).toHaveBeenCalledTimes(1)
    expect(fillRect.mock.calls[0][2]).toBe(72)
  })
  it('keeps the underline when a hollow text effect removes the fill', () => {
    const strokeRect = vi.fn()
    const ctx = { save: vi.fn(), restore: vi.fn(), strokeText: vi.fn(), strokeRect, measureText: () => ({ width: 72 }), font: '', textAlign: '' } as unknown as CanvasRenderingContext2D
    drawText2D(ctx, { ...styled, fx: { kind: 'hollow' } }, 3)
    expect(strokeRect).toHaveBeenCalledTimes(1)
  })
})

describe('sheetUV: สูตร map แผ่นคลี่ → texture (จุดที่พลิกแกน)', () => {
  // พลาดตรงนี้เมื่อไหร่ ลายบนกล่อง 3D จะกลับหัวหรือเลื่อนไปคนละแผง
  it.each([
    ['ซ้ายบนแผ่น (0,0) → uv (0,1)', 0, 0, 0, 1],
    ['ขวาล่างแผ่น (W,H) → uv (1,0)', 300, -200, 1, 0],
    ['กึ่งกลางแผ่น → uv (0.5,0.5)', 150, -100, 0.5, 0.5],
  ])('%s', (_n, X, Y, eu, ev) => {
    const [u, v] = sheetUV(X, Y, 300, 200)
    expect(u).toBeCloseTo(eu, 9)
    expect(v).toBeCloseTo(ev, 9)
  })
})

describe('การวางอัตโนมัติ', () => {
  it('image: วางกลางหน้าโชว์ สูงตาม aspect และอยู่ในแผ่น', () => {
    const d = dieline()
    const el = makeImageEl(d, 'data:image/png;base64,AAA', 2)
    expect(el.type).toBe('image')
    expect(elH(el)).toBeCloseTo(elW(el) / 2)
    expect(el.rot).toBe(0)
    expect(el.x).toBeGreaterThanOrEqual(0)
    expect(el.y).toBeGreaterThanOrEqual(0)
    expect(el.x + elW(el)).toBeLessThanOrEqual(d.width)
    expect(el.y + elH(el)).toBeLessThanOrEqual(d.height)
  })

  it('recenter: คงขนาด/มุม เปลี่ยนแค่ตำแหน่งกลับเข้าแผ่น', () => {
    const d = dieline()
    const el = makeImageEl(d, 'data:image/png;base64,AAA', 1)
    const rc = recenter(d, { ...el, x: -50, y: -50, rot: 45 })
    expect(elW(rc)).toBe(elW(el))
    expect(rc.rot).toBe(45)
    expect(rc.x).toBeGreaterThanOrEqual(0)
    expect(rc.y).toBeGreaterThanOrEqual(0)
  })

  it('text: มีค่าเริ่มต้นครบ และ withTextW วัดความกว้างใหม่', () => {
    const d = dieline()
    const el = makeTextEl(d, 'ทดสอบ')
    expect(el.type).toBe('text')
    expect(elH(el)).toBeCloseTo(el.size * 1.25)
    expect(el.color).toMatch(/^#/)
    expect(withTextW({ ...el, text: 'ยาวขึ้นมาก' }).w).toBeGreaterThan(withTextW({ ...el, text: 'x' }).w)
    expect(typeof measureText('x', 10)).toBe('number')
  })

  it('จุดกึ่งกลางไม่ขึ้นกับ rot (หมุนรอบตัวเอง ไม่ใช่ย้ายที่)', () => {
    const el = makeImageEl(dieline(), 'data:image/png;base64,AAA', 1)
    const c0 = elCenter(el)
    const c1 = elCenter({ ...el, rot: 90 })
    expect(c1.x).toBeCloseTo(c0.x)
    expect(c1.y).toBeCloseTo(c0.y)
  })

  it('id ไม่ซ้ำกัน', () => {
    const d = dieline()
    const ids = [makeImageEl(d, 'data:image/png;base64,A', 1).id, makeTextEl(d, 'x').id, makeTextEl(d, 'y').id]
    expect(new Set(ids).size).toBe(3)
  })
})

describe('ครอป/มาสก์รูป (image)', () => {
  const img = (over = {}): Deco => ({
    id: 'im', type: 'image', src: 'data:image/png;base64,AAA', aspect: 2, w: 40, h: 20, x: 5, y: 6, rot: 0, ...over,
  })

  it('makeImageEl: h = w/aspect (สัดส่วนเดิม) และ elH = h', () => {
    const d = dieline()
    const el = makeImageEl(d, 'data:image/png;base64,AAA', 2)
    expect(el.h).toBeCloseTo(el.w / 2)
    expect(elH(el)).toBe(el.h)
  })

  it('imgPAR: cover=slice, contain=meet, stretch=none', () => {
    expect(imgPAR('cover')).toBe('xMidYMid slice')
    expect(imgPAR('contain')).toBe('xMidYMid meet')
    expect(imgPAR('stretch')).toBe('none')
    expect(imgPAR(undefined)).toBe('xMidYMid slice') // ค่าเริ่มต้น = cover
  })

  it('imageMaskSVG: วงรี→ellipse, มุมโค้ง→rect rx, ไม่มีมาสก์→ว่าง', () => {
    expect(imageMaskSVG(img({ circle: true }) as never)).toContain('<ellipse')
    expect(imageMaskSVG(img({ radius: 5 }) as never)).toMatch(/<rect .*rx="5"/)
    expect(imageMaskSVG(img() as never)).toBe('')
  })

  it('parse: h เก่าไม่มี → w/aspect; fit/radius/circle คงเมื่อถูกต้อง', () => {
    const noH = parseDeco({ type: 'image', src: 'data:image/png;base64,A', aspect: 2, w: 40, x: 0, y: 0, rot: 0 }) as { h: number }
    expect(noH.h).toBeCloseTo(20)
    const full = parseDeco({ ...img({ fit: 'contain', radius: 4, circle: true }) }) as { fit?: string; radius?: number; circle?: boolean }
    expect(full).toMatchObject({ fit: 'contain', radius: 4, circle: true })
    const bad = parseDeco({ ...img({ fit: 'weird', radius: -1 }) }) as { fit?: string; radius?: number }
    expect(bad.fit).toBeUndefined()
    expect(bad.radius).toBeUndefined()
  })
})

describe('รูปทรงพื้นฐาน (shape)', () => {
  it.each(['rect', 'ellipse', 'line'] as const)('makeShapeEl %s: วางกลางหน้าโชว์ ขนาด+สีครบ', (shape) => {
    const d = dieline()
    const el = makeShapeEl(d, shape)
    expect(el.type).toBe('shape')
    expect(el.shape).toBe(shape)
    expect(elW(el)).toBeGreaterThan(0)
    expect(elH(el)).toBeGreaterThan(0)
    expect(el.x).toBeGreaterThanOrEqual(0)
    expect(el.y).toBeGreaterThanOrEqual(0)
    if (shape === 'line') {
      expect(el.stroke).toMatch(/^#/)
      expect(el.strokeW).toBeGreaterThan(0)
      expect(el.h).toBe(el.strokeW) // เส้น: สูง = ความหนา
    } else {
      expect(el.fill).toMatch(/^#/)
    }
  })

  it('elH ของ shape = h (ไม่ใช่สูตร text/image)', () => {
    const d = dieline()
    const el = makeShapeEl(d, 'rect')
    expect(elH(el)).toBe(el.h)
    expect(elCenter(el)).toEqual({ x: el.x + el.w / 2, y: el.y + el.h / 2 })
  })

  it('parseDeco round-trip shape คงทุกฟิลด์', () => {
    const src = { type: 'shape', shape: 'ellipse', w: 40, h: 25, fill: '#123456', stroke: 'none', strokeW: 0, x: 5, y: 6, rot: 15 }
    const el = parseDeco(src)
    expect(el).not.toBeNull()
    expect(el).toMatchObject({ type: 'shape', shape: 'ellipse', w: 40, h: 25, fill: '#123456', stroke: 'none', strokeW: 0, x: 5, y: 6, rot: 15 })
  })

  it('parseDeco: shape ไม่รู้จัก → rect, ขนาด ≤ 0 → null', () => {
    expect((parseDeco({ type: 'shape', shape: 'ดาว', w: 10, h: 10, x: 0, y: 0, rot: 0 }) as { shape: string }).shape).toBe('rect')
    expect(parseDeco({ type: 'shape', shape: 'rect', w: 0, h: 10, x: 0, y: 0, rot: 0 })).toBeNull()
  })

  it('shapeSVG: rect มีพื้น+ขอบ, ellipse ใช้ cx/rx, line ใช้ x1..x2', () => {
    expect(shapeSVG({ id: 'a', type: 'shape', shape: 'rect', w: 20, h: 10, fill: '#0f6e56', stroke: '#000', strokeW: 2, x: 1, y: 2, rot: 0 }, ''))
      .toMatch(/<rect .*fill="#0f6e56".*stroke="#000".*stroke-width="2"/)
    expect(shapeSVG({ id: 'b', type: 'shape', shape: 'ellipse', w: 20, h: 10, fill: '#0f6e56', stroke: 'none', strokeW: 0, x: 0, y: 0, rot: 0 }, ''))
      .toMatch(/<ellipse .*rx="10".*ry="5"/)
    expect(shapeSVG({ id: 'c', type: 'shape', shape: 'line', w: 30, h: 2, fill: 'none', stroke: '#222', strokeW: 2, x: 0, y: 0, rot: 0 }, ''))
      .toMatch(/<line x1="0".*x2="30".*stroke="#222"/)
  })
})

describe('จัดแนวเทียบแผงหน้า (alignToFace)', () => {
  const d = dieline()
  const b = faceBounds(d)
  const el = makeShapeEl(d, 'rect') // มี w,h ชัดเจน
  const w = elW(el)
  const h = elH(el)

  it('แนวนอน: ชิดซ้าย/กลาง/ชิดขวา วางขอบตรงกับ bbox แผงหน้า (y คงเดิม)', () => {
    expect(alignToFace(d, el, 'left').x).toBeCloseTo(b.x0)
    expect(alignToFace(d, el, 'hcenter').x).toBeCloseTo((b.x0 + b.x1) / 2 - w / 2)
    expect(alignToFace(d, el, 'right').x).toBeCloseTo(b.x1 - w)
    expect(alignToFace(d, el, 'left').y).toBe(el.y) // ไม่แตะแกน y
  })

  it('แนวตั้ง: ชิดบน/กลาง/ชิดล่าง วางขอบตรงกับ bbox แผงหน้า (x คงเดิม)', () => {
    expect(alignToFace(d, el, 'top').y).toBeCloseTo(b.y0)
    expect(alignToFace(d, el, 'vcenter').y).toBeCloseTo((b.y0 + b.y1) / 2 - h / 2)
    expect(alignToFace(d, el, 'bottom').y).toBeCloseTo(b.y1 - h)
    expect(alignToFace(d, el, 'top').x).toBe(el.x)
  })

  it('คงขนาด/ชนิด/มุม ไม่เปลี่ยน', () => {
    const r = alignToFace(d, { ...el, rot: 30 }, 'right')
    expect(r.type).toBe(el.type)
    expect(elW(r)).toBe(w)
    expect(r.rot).toBe(30)
  })
})

describe('เลือกหลายชิ้น + จัดกลุ่ม', () => {
  const shp = (id: string, x: number, y: number, w = 20, h = 20, groupId?: string): Deco => ({
    id, type: 'shape', shape: 'rect', w, h, fill: '#000', stroke: 'none', strokeW: 0, x, y, rot: 0,
    ...(groupId ? { groupId } : {}),
  })

  it('expandGroups: คลิกชิ้นในกลุ่ม → ดึงทั้งกลุ่ม, คงลำดับ, ไม่ซ้ำ', () => {
    const decos = [shp('a', 0, 0, 20, 20, 'g1'), shp('b', 50, 0), shp('c', 100, 0, 20, 20, 'g1')]
    expect(expandGroups(decos, ['a'])).toEqual(['a', 'c']) // a,c กลุ่มเดียวกัน
    expect(expandGroups(decos, ['b'])).toEqual(['b']) // ไม่มีกลุ่ม
    expect(expandGroups(decos, ['b', 'c'])).toEqual(['a', 'b', 'c'])
  })

  it('selectionBounds: กรอบรวมครอบทุกชิ้นที่เลือก', () => {
    const decos = [shp('a', 0, 0, 20, 10), shp('b', 100, 50, 30, 20)]
    expect(selectionBounds(decos, ['a', 'b'])).toEqual({ x0: 0, x1: 130, y0: 0, y1: 70 })
    expect(selectionBounds(decos, [])).toBeNull()
  })

  it('alignInSelection: ชิดซ้าย/ขวาเทียบกรอบรวม (ไม่ใช่แผงหน้า)', () => {
    const decos = [shp('a', 10, 0, 20, 20), shp('b', 100, 0, 40, 20)]
    const left = alignInSelection(decos, ['a', 'b'], 'left')
    expect(left.find((d) => d.id === 'a')!.x).toBe(10) // x0 ของกรอบ = 10
    expect(left.find((d) => d.id === 'b')!.x).toBe(10)
    const right = alignInSelection(decos, ['a', 'b'], 'right')
    // x1 = max(10+20, 100+40)=140 → a.x=140-20=120, b.x=140-40=100
    expect(right.find((d) => d.id === 'a')!.x).toBe(120)
    expect(right.find((d) => d.id === 'b')!.x).toBe(100)
    // ชิ้นที่ไม่ได้เลือกไม่ขยับ
    expect(alignInSelection(decos, ['a'], 'right').find((d) => d.id === 'b')!.x).toBe(100)
  })

  it('stepRepeat: กริด cols×rows สร้างสำเนา (ยกเว้นเซลล์ต้นฉบับ), ตำแหน่งตามระยะ, กลุ่มเดียว', () => {
    const decos = [shp('a', 10, 20)]
    const copies = stepRepeat(decos, ['a'], { cols: 3, rows: 2, dx: 30, dy: 40 })
    expect(copies).toHaveLength(3 * 2 - 1) // 5 สำเนา (ไม่รวมต้นฉบับ)
    // แถว 0: c1=(40,20), c2=(70,20); แถว1: c0=(10,60), c1=(40,60), c2=(70,60)
    const at = (x: number, y: number) => copies.some((c) => Math.round(c.x) === x && Math.round(c.y) === y)
    expect(at(40, 20)).toBe(true)
    expect(at(70, 20)).toBe(true)
    expect(at(10, 60)).toBe(true)
    expect(at(70, 60)).toBe(true)
    // groupId เดียวกันทุกสำเนา + id ไม่ซ้ำ
    expect(new Set(copies.map((c) => c.groupId)).size).toBe(1)
    expect(new Set(copies.map((c) => c.id)).size).toBe(copies.length)
  })

  it('stepRepeat: brick เยื้องแถวคี่ครึ่งระยะ; 1×1 = ไม่มีสำเนา', () => {
    const decos = [shp('a', 0, 0)]
    const brick = stepRepeat(decos, ['a'], { cols: 2, rows: 2, dx: 20, dy: 20, brick: true })
    // แถว1 (r=1) c0 เยื้อง +10 → x=10
    expect(brick.some((c) => Math.round(c.x) === 10 && Math.round(c.y) === 20)).toBe(true)
    expect(stepRepeat(decos, ['a'], { cols: 1, rows: 1, dx: 20, dy: 20 })).toHaveLength(0)
  })

  it('distribute: กึ่งกลางห่างเท่ากัน หัว-ท้ายอยู่กับที่ (ต้อง ≥3)', () => {
    // กึ่งกลาง x: a=10, b=40, c=100 → กระจายให้ b ไปกลาง (55)
    const decos = [shp('a', 0, 0, 20, 20), shp('b', 30, 0, 20, 20), shp('c', 90, 0, 20, 20)]
    const r = distribute(decos, ['a', 'b', 'c'], 'h')
    const cx = (id: string) => { const d = r.find((x) => x.id === id)!; return d.x + 10 }
    expect(cx('a')).toBeCloseTo(10) // หัวคงเดิม
    expect(cx('c')).toBeCloseTo(100) // ท้ายคงเดิม
    expect(cx('b')).toBeCloseTo(55) // กลางพอดี
    // < 3 ชิ้น → ไม่เปลี่ยน
    expect(distribute(decos, ['a', 'b'], 'h')).toEqual(decos)
  })
})

describe('ฟอนต์ + น้ำหนักตัวอักษร', () => {
  it('textFont: ใส่น้ำหนัก+family, ฟอนต์ไม่รู้จัก → Noto (ตัวแรก)', () => {
    expect(textFont({ size: 20, font: 'kanit', weight: 700 })).toBe("700 20px 'Kanit', sans-serif")
    expect(textFont({ size: 10 })).toBe("400 10px 'Noto Sans Thai', sans-serif")
    expect(textFont({ size: 10, font: 'ไม่มี' })).toContain("'Noto Sans Thai'")
  })

  it('มี Noto เป็นตัวแรก (ค่าเริ่มต้น) และทุกตัวมี css/nameTh', () => {
    expect(FONTS[0].id).toBe('noto')
    expect(FONTS.map((f) => f.id)).toEqual(expect.arrayContaining([
      'bai-jamjuree', 'mitr', 'chakra-petch', 'mali', 'pridi', 'kodchasan',
    ]))
    for (const f of FONTS) {
      expect(f.css).toMatch(/^'.+'$/)
      expect(f.nameTh.length).toBeGreaterThan(0)
    }
  })

  it('parse text: คง font ที่รู้จัก + weight 700; ค่าอื่น/ไม่มี → ไม่ใส่คีย์', () => {
    const t = parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', x: 0, y: 0, rot: 0, font: 'prompt', weight: 700 }) as { font?: string; weight?: number }
    expect(t.font).toBe('prompt')
    expect(t.weight).toBe(700)
    const added = parseDeco({ type: 'text', text: 'ไทย', size: 10, color: '#000', x: 0, y: 0, rot: 0, font: 'mali' }) as TextEl
    expect(added.font).toBe('mali')
    const plain = parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', x: 0, y: 0, rot: 0, font: 'เดา', weight: 500 }) as { font?: string; weight?: number }
    expect(plain.font).toBeUndefined()
    expect(plain.weight).toBeUndefined()
  })

  it('โหลดเฉพาะฟอนต์ที่ใช้ก่อน export รวมไทยและละติน', async () => {
    const doc = globalThis.document as unknown as { fonts?: { load: ReturnType<typeof vi.fn> } }
    const previous = doc.fonts
    const load = vi.fn(async (_font: string, _text: string) => [])
    doc.fonts = { load }
    try {
      const selected: TextEl = {
        id: 'text', type: 'text', text: 'Mali ไทย', size: 10, color: '#000', w: 40,
        x: 0, y: 0, rot: 0, font: 'mali', weight: 700,
      }
      await ensureThaiFont([selected, { ...selected, id: 'hidden', font: 'mitr', hidden: true }])
      expect(load.mock.calls.map(([font]) => font)).toEqual([
        "400 16px 'Noto Sans Thai'",
        "600 16px 'Noto Sans Thai'",
        "700 16px 'Noto Sans Thai'",
        "700 16px 'Mali'",
      ])
      expect(load.mock.calls[3][1]).toContain('Mali ไทย')
    } finally {
      if (previous) doc.fonts = previous
      else delete doc.fonts
    }
  })
})

describe('ไล่สี (gradient)', () => {
  const g = (over = {}): Deco => ({
    id: 'gx', type: 'shape', shape: 'rect', w: 20, h: 10, fill: '#000', stroke: 'none', strokeW: 0, x: 0, y: 0, rot: 0,
    grad: { from: '#ff0000', to: '#0000ff', angle: 90 }, ...over,
  })

  it('gradVec: 0°=แนวนอน, 90°=แนวตั้ง', () => {
    const h = gradVec(0)
    expect(h.x1).toBeCloseTo(0)
    expect(h.x2).toBeCloseTo(1)
    expect(h.y1).toBeCloseTo(0.5)
    const v = gradVec(90)
    expect(v.y1).toBeCloseTo(0)
    expect(v.y2).toBeCloseTo(1)
    expect(v.x1).toBeCloseTo(0.5)
  })

  it('gradientSVGString: linear มี stop 2 สี, radial ใช้ radialGradient', () => {
    const lin = gradientSVGString(g() as never)
    expect(lin).toContain('<linearGradient id="grad-gx"')
    expect(lin).toContain('stop-color="#ff0000"')
    expect(lin).toContain('stop-color="#0000ff"')
    expect(gradientSVGString(g({ grad: { from: '#fff', to: '#000', angle: 0, radial: true } }) as never)).toContain('<radialGradient')
  })

  it('shapeSVG: ใช้ url(#grad-id) + ฝัง defs เมื่อมี grad', () => {
    const svg = shapeSVG(g() as never, '')
    expect(svg).toContain('fill="url(#grad-gx)"')
    expect(svg).toContain('<defs>')
  })

  it('parse: grad ถูกต้อง (ค่าครบ), line ไม่รับ grad', () => {
    const ok = parseDeco({ ...g() }) as { grad?: { from: string; angle: number } }
    expect(ok.grad).toMatchObject({ from: '#ff0000', to: '#0000ff', angle: 90 })
    const line = parseDeco({ id: 'l', type: 'shape', shape: 'line', w: 20, h: 2, fill: 'none', stroke: '#000', strokeW: 2, x: 0, y: 0, rot: 0, grad: { from: '#fff', to: '#000', angle: 0 } }) as { grad?: unknown }
    expect(line.grad).toBeUndefined()
  })
})

describe('พลิก (flip)', () => {
  const el = (over = {}): Deco => ({
    id: 'a', type: 'shape', shape: 'rect', w: 20, h: 10, fill: '#000', stroke: 'none', strokeW: 0, x: 5, y: 6, rot: 0, ...over,
  })

  it('flipTransform: ว่างถ้าไม่พลิก, สะท้อนรอบกึ่งกลางเมื่อพลิก', () => {
    expect(flipTransform(el())).toBe('')
    // center = (5+10, 6+5) = (15,11); flipX → scale(-1 1) รอบจุดนั้น
    expect(flipTransform(el({ flipX: true }))).toContain('scale(-1 1)')
    expect(flipTransform(el({ flipX: true }))).toContain('translate(15 11)')
    expect(flipTransform(el({ flipY: true }))).toContain('scale(1 -1)')
    expect(flipTransform(el({ flipX: true, flipY: true }))).toContain('scale(-1 -1)')
  })

  it('opacity: parse เก็บเมื่อ <1 (clamp 0..1), =1/ไม่มี → ไม่ใส่คีย์', () => {
    expect((parseDeco({ ...el({ opacity: 0.4 }) }) as { opacity?: number }).opacity).toBe(0.4)
    expect((parseDeco({ ...el({ opacity: 1 }) }) as { opacity?: number }).opacity).toBeUndefined()
    expect((parseDeco({ ...el() }) as { opacity?: number }).opacity).toBeUndefined()
    expect((parseDeco({ ...el({ opacity: -3 }) }) as { opacity?: number }).opacity).toBe(0)
  })

  it('parse: คง flipX/flipY = true, ปกติไม่ใส่คีย์', () => {
    const flipped = parseDeco({ ...el({ flipX: true }) })
    expect(flipped).toMatchObject({ flipX: true })
    expect((flipped as { flipY?: boolean }).flipY).toBeUndefined()
    const plain = parseDeco({ ...el() }) as { flipX?: boolean }
    expect(plain.flipX).toBeUndefined()
  })
})

describe('persistence + migration', () => {
  it('ข้อมูลรุ่นเก่า (โลโก้เดี่ยว ไม่มี type) แปลงเป็น image element', () => {
    const legacy = { src: 'data:image/png;base64,AAA', aspect: 1.5, x: 10, y: 20, w: 30 }
    const list = parseDecos(undefined, legacy)
    expect(list).toHaveLength(1)
    expect(list[0].type).toBe('image')
    expect(list[0].rot).toBe(0)
    expect(list[0].x).toBe(10)
  })

  it('round-trip รายการใหม่คงจำนวนและชนิด', () => {
    const d = dieline()
    const good: Deco[] = [makeImageEl(d, 'data:image/png;base64,AAA', 1), makeTextEl(d, 'hi')]
    const round = parseDecos(JSON.parse(JSON.stringify(good)))
    expect(round.map((x) => x.type)).toEqual(['image', 'text'])
  })

  it.each([
    ['src ไม่ใช่ data URI', { type: 'image', src: 'http://evil/x.png', aspect: 1, w: 10, x: 0, y: 0, rot: 0 }],
    ['aspect = 0', { type: 'image', src: 'data:image/png;base64,A', aspect: 0, w: 10, x: 0, y: 0, rot: 0 }],
    ['null', null],
  ])('ปฏิเสธข้อมูลเสีย: %s', (_n, bad) => {
    expect(parseDeco(bad)).toBeNull()
  })

  it('กันเหนียวตอนโหลด: ค่าตัวเลข text ที่เพี้ยน (NaN/หาย) ถูก clamp ไม่ทำให้เรนเดอร์พัง', () => {
    // x/y/rot ที่เพี้ยน → 0; size ที่เพี้ยน → ค่าเริ่มต้น 20; ทุกค่าที่ใช้เรนเดอร์ต้อง finite
    const t = parseDeco({ type: 'text', text: 'a', size: NaN, color: '#000', x: 'x', y: undefined, rot: NaN }) as TextEl
    expect(t).not.toBeNull()
    expect(Number.isFinite(t.x)).toBe(true)
    expect(Number.isFinite(t.y)).toBe(true)
    expect(Number.isFinite(t.rot)).toBe(true)
    expect(Number.isFinite(t.size) && t.size > 0).toBe(true)
    expect(Number.isFinite(t.w)).toBe(true)
    // size ≤ 0 → clamp ขึ้นขั้นต่ำ (ไม่ทิ้งชิ้น)
    const z = parseDeco({ type: 'text', text: 'a', size: 0, color: '#000', x: 0, y: 0, rot: 0 }) as TextEl
    expect(z).not.toBeNull()
    expect(z.size).toBeGreaterThan(0)
    // ตำแหน่ง Infinity ของ shape → 0 (parseBase กันให้ทุกชนิด)
    const s = parseDeco({ type: 'shape', shape: 'rect', w: 10, h: 10, x: Infinity, y: 0, rot: 0 }) as { x: number }
    expect(Number.isFinite(s.x)).toBe(true)
  })

  it('parseDecos รับค่าเสียแล้วคืน []', () => {
    expect(parseDecos('ไม่ใช่ array', undefined)).toHaveLength(0)
  })

  it('name: parse คงชื่อที่ตั้งเอง, ว่าง/ไม่มี → ไม่ใส่คีย์ (decoLabel fallback ตามชนิด)', () => {
    const named = parseDeco({ type: 'shape', shape: 'rect', w: 10, h: 10, fill: '#000', stroke: 'none', strokeW: 0, x: 0, y: 0, rot: 0, name: 'แถบหัว' })!
    expect(named.name).toBe('แถบหัว')
    expect(decoLabel(named)).toBe('แถบหัว')
    const noName = parseDeco({ type: 'shape', shape: 'ellipse', w: 10, h: 10, fill: '#000', stroke: 'none', strokeW: 0, x: 0, y: 0, rot: 0, name: '  ' })!
    expect(noName.name).toBeUndefined()
    expect(decoLabel(noName)).toBe('วงกลม')
  })

  it('hidden/locked: parse คงค่า true, ปกติไม่ใส่ flag (round-trip สะอาด)', () => {
    const withFlags = parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', x: 0, y: 0, rot: 0, hidden: true, locked: true })
    expect(withFlags).toMatchObject({ hidden: true, locked: true })
    const noFlags = parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', x: 0, y: 0, rot: 0 })!
    expect(noFlags.hidden).toBeUndefined()
    expect(noFlags.locked).toBeUndefined()
  })
})

describe('รูปทรงเพิ่ม (triangle/polygon/star) + เส้นประ', () => {
  it('shapeVertices: จำนวนจุดถูกต้อง + อยู่ในกรอบกึ่งกลาง', () => {
    expect(shapeVertices('triangle', 100, 100)).toHaveLength(3)
    expect(shapeVertices('polygon', 100, 100, 6)).toHaveLength(6)
    expect(shapeVertices('star', 100, 100, 5)).toHaveLength(10) // 5 แฉก = 10 จุด
    // จุดยอดอยู่ในกรอบ ±w/2, ±h/2
    for (const p of shapeVertices('polygon', 80, 60, 5)) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(40 + 1e-6)
      expect(Math.abs(p.y)).toBeLessThanOrEqual(30 + 1e-6)
    }
  })

  it('isPolyShape แยกรูปปิดมีพื้นจาก line/rect/ellipse', () => {
    expect(isPolyShape('triangle')).toBe(true)
    expect(isPolyShape('star')).toBe(true)
    expect(isPolyShape('rect')).toBe(false)
    expect(isPolyShape('line')).toBe(false)
  })

  it('shapeSVG: รูปหลายเหลี่ยมออกเป็น <polygon> + เส้นประใส่ dasharray', () => {
    const star: ShapeEl = { id: 's', type: 'shape', shape: 'star', sides: 5, w: 60, h: 60, fill: '#f00', stroke: '#000', strokeW: 2, dash: true, x: 10, y: 10, rot: 0 }
    const svg = shapeSVG(star, '')
    expect(svg.includes('<polygon')).toBe(true)
    expect(svg.includes('stroke-dasharray=')).toBe(true)
    // 5 แฉก = 10 คู่พิกัด
    expect((svg.match(/points="([^"]+)"/)![1].trim().split(/\s+/)).length).toBe(10)
  })

  it('parseDeco: รับรูปทรงใหม่ + sides + dash และปัด sides ให้อยู่ 3..12', () => {
    const p = parseDeco({ type: 'shape', shape: 'polygon', sides: 99, dash: true, w: 40, h: 40, fill: '#000', stroke: '#000', strokeW: 1, x: 0, y: 0, rot: 0 }) as ShapeEl
    expect(p.shape).toBe('polygon')
    expect(p.sides).toBe(12) // clamp
    expect(p.dash).toBe(true)
    // รูปทรงไม่รู้จัก → fallback rect
    const bad = parseDeco({ type: 'shape', shape: 'blob', w: 10, h: 10, fill: '#000', stroke: 'none', strokeW: 0, x: 0, y: 0, rot: 0 }) as ShapeEl
    expect(bad.shape).toBe('rect')
  })

  it('สไตล์เส้นขอบ: ประยาว/ประสั้น/จุด — parse, SVG และระยะตามความหนา', () => {
    for (const dash of ['short', 'dot'] as const) {
      const p = parseDeco({ type: 'shape', shape: 'rect', dash, w: 40, h: 40, fill: '#000', stroke: '#000', strokeW: 1, x: 0, y: 0, rot: 0 }) as ShapeEl
      expect(p.dash).toBe(dash)
    }
    const junk = parseDeco({ type: 'shape', shape: 'rect', dash: 'wavy', w: 40, h: 40, fill: '#000', stroke: '#000', strokeW: 1, x: 0, y: 0, rot: 0 }) as ShapeEl
    expect(junk.dash).toBeUndefined()
    // ประยาวยาวกว่าประสั้น, จุด = ขีด 0 + ปลายมน
    const long = dashNums(true, 2)!
    const short = dashNums('short', 2)!
    expect(long[0]).toBeGreaterThan(short[0])
    expect(dashNums('dot', 2)![0]).toBe(0)
    expect(dashNums(undefined, 2)).toBeNull()
    expect(dashNums('dot', 0)).toBeNull()
    const base: ShapeEl = { id: 'r', type: 'shape', shape: 'rect', w: 30, h: 20, fill: 'none', stroke: '#000', strokeW: 1, x: 0, y: 0, rot: 0 }
    expect(shapeSVG({ ...base, dash: 'dot' }, '')).toMatch(/stroke-dasharray="0 [\d.]+" stroke-linecap="round"/)
    expect(shapeSVG({ ...base, dash: 'short' }, '')).not.toContain('stroke-linecap')
    // เส้นตรงมี linecap round อยู่แล้ว — ไม่ซ้ำ attribute
    const line = shapeSVG({ ...base, shape: 'line', h: 1, dash: 'dot' }, '')
    expect(line.match(/stroke-linecap/g)).toHaveLength(1)
  })
})

describe('มาสก์รูปตามทรง + ข้อความเส้นขอบ/เงา', () => {
  const imgMask = (over = {}) => ({ id: 'im', type: 'image' as const, src: 'data:image/png;base64,AAA', aspect: 1, w: 40, h: 40, x: 10, y: 10, rot: 0, ...over })

  it('imageMaskSVG: maskShape → clipPath polygon (จำนวนจุดตาม sides)', () => {
    const svg = imageMaskSVG(imgMask({ maskShape: 'star', maskSides: 6 }) as never)
    expect(svg).toContain('<clipPath')
    expect(svg).toContain('<polygon')
    expect(svg.match(/points="([^"]+)"/)![1].trim().split(/\s+/).length).toBe(12) // 6 แฉก
  })

  it('imageMaskSVG: maskShape ทับ circle/radius (โพลิกอนชนะ)', () => {
    expect(imageMaskSVG(imgMask({ circle: true, maskShape: 'triangle' }) as never)).toContain('<polygon')
  })

  it('parseDeco: image รับ maskShape + clamp maskSides 3..12', () => {
    const p = parseDeco({ type: 'image', src: 'data:image/png;base64,A', aspect: 1, w: 20, h: 20, maskShape: 'polygon', maskSides: 99, x: 0, y: 0, rot: 0 }) as { maskShape?: string; maskSides?: number }
    expect(p.maskShape).toBe('polygon')
    expect(p.maskSides).toBe(12)
    const bad = parseDeco({ type: 'image', src: 'data:image/png;base64,A', aspect: 1, w: 20, h: 20, maskShape: 'blob', x: 0, y: 0, rot: 0 }) as { maskShape?: string }
    expect(bad.maskShape).toBeUndefined()
  })

  it('framePath: ทุกกรอบ (ยกเว้น none) คืน path ปิดวง เริ่ม M', () => {
    for (const f of FRAMES) {
      const d = framePath(f.id, 40, 30)
      if (f.id === 'none') {
        expect(d).toBe('')
        continue
      }
      expect(d.startsWith('M')).toBe(true)
      expect(d.trimEnd().endsWith('Z')).toBe(true)
      // ตัวเลขทุกตัวใน path ต้อง finite (กัน NaN ทำ clip พัง)
      expect(d.match(/-?\d+(\.\d+)?/g)!.every((n) => Number.isFinite(Number(n)))).toBe(true)
    }
  })

  it('frameLocal: ทรงเรขาคณิตคงสัดส่วน (จัตุรัสกลางกรอบ) + เยื้องกึ่งกลาง; ทรงสี่เหลี่ยมเต็มกรอบ', () => {
    // วงกลมในกรอบ 40×20 → จัตุรัส 20×20 เยื้องเข้ากลางแนวนอน 10
    const c = frameLocal('circle', 40, 20)
    expect(c.ox).toBe(10)
    expect(c.oy).toBe(0)
    // ไม่มี W/H ที่ทำให้เป็นวงรี (path ใช้ระยะเท่ากันทั้งสองแกน)
    expect(c.d).toContain('A 10 10') // rx=ry=10 → วงกลมจริง
    // สี่เหลี่ยมมุมมนเต็มกรอบ (ไม่เยื้อง)
    const r = frameLocal('rounded', 40, 20)
    expect(r.ox).toBe(0)
    expect(r.oy).toBe(0)
  })

  it('imageCoverRect/imageDrawAttrs: cover ล้นกรอบ + เลื่อนตาม cropX (พาน)', () => {
    const base = { id: 'im2', type: 'image' as const, src: 'data:image/png;base64,A', aspect: 2, w: 40, h: 40, x: 0, y: 0, rot: 0 }
    const c0 = imageCoverRect(base)
    expect(c0.w).toBe(80) // รูปกว้างกว่ากรอบ → คลุมกว้าง 80
    expect(c0.ovw).toBe(40) // ล้นแนวนอน 40
    expect(c0.x).toBe(-20) // cropX=0 → กึ่งกลาง
    const c1 = imageCoverRect({ ...base, cropX: 1 })
    expect(c1.x).toBe(0) // cropX=1 → เลื่อนไปสุดข้าง
    // cover ใช้ preserveAspectRatio="none" (กรอบวาด aspect ถูกแล้ว)
    expect(imageDrawAttrs(base).par).toBe('none')
    // contain ไม่พาน (ใช้ e.x/e.y เดิม)
    expect(imageDrawAttrs({ ...base, fit: 'contain' }).x).toBe(0)
  })

  it('parseDeco: image รับ cropX/cropY clamp −1..1', () => {
    const p = parseDeco({ type: 'image', src: 'data:image/png;base64,A', aspect: 1, w: 20, h: 20, cropX: 5, cropY: -3, x: 0, y: 0, rot: 0 }) as { cropX?: number; cropY?: number }
    expect(p.cropX).toBe(1)
    expect(p.cropY).toBe(-1)
  })

  it('imageCoverRect: cropZoom ทำให้รูปพอดีกรอบเกิดส่วนล้น (พานได้)', () => {
    const sq = { id: 'z', type: 'image' as const, src: 'data:image/png;base64,A', aspect: 1, w: 40, h: 40, x: 0, y: 0, rot: 0 }
    expect(imageCoverRect(sq).ovw).toBe(0) // จัตุรัสในกรอบจัตุรัส zoom1 → ไม่มีส่วนล้น
    const z = imageCoverRect({ ...sq, cropZoom: 2 })
    expect(z.w).toBe(80) // ซูม 2 เท่า
    expect(z.ovw).toBe(40) // มีส่วนล้น → เลื่อนได้
    expect(z.ovh).toBe(40)
  })

  it('imageMaskSVG: frame ชนะ maskShape/circle/radius และใช้ <path> + translate', () => {
    const svg = imageMaskSVG(imgMask({ frame: 'heart', maskShape: 'star', circle: true, radius: 5 }) as never)
    expect(svg).toContain('<clipPath')
    expect(svg).toContain('<path')
    expect(svg).toContain('translate(10 10)') // x,y ของกรอบ
    expect(svg).not.toContain('<polygon')
  })

  it('parseDeco: image รับ frame ที่รู้จัก, ปัด none/ค่ามั่วทิ้ง', () => {
    const p = parseDeco({ type: 'image', src: 'data:image/png;base64,A', aspect: 1, w: 20, h: 20, frame: 'hexagon', x: 0, y: 0, rot: 0 }) as { frame?: string }
    expect(p.frame).toBe('hexagon')
    const none = parseDeco({ type: 'image', src: 'data:image/png;base64,A', aspect: 1, w: 20, h: 20, frame: 'none', x: 0, y: 0, rot: 0 }) as { frame?: string }
    expect(none.frame).toBeUndefined()
    const bad = parseDeco({ type: 'image', src: 'data:image/png;base64,A', aspect: 1, w: 20, h: 20, frame: 'zzz', x: 0, y: 0, rot: 0 }) as { frame?: string }
    expect(bad.frame).toBeUndefined()
  })

  it('textInnerSVG: ขอบเดิมใช้ paint-order, เงาสร้าง filter เบลอ + ชั้นเยื้องใต้ตัวอักษร', () => {
    const t = { id: 't', type: 'text' as const, text: 'HI', size: 20, color: '#000000', w: 30, x: 0, y: 0, rot: 0, strokeColor: '#ffffff', strokeW: 1, fx: { kind: 'drop' as const } }
    const svg = textInnerSVG(t)
    expect(svg).toContain('paint-order="stroke"')
    expect(svg).toContain('stroke="#ffffff"')
    expect(svg).toContain('<feGaussianBlur stdDeviation="1"') // เบลอ 5% ของ 20 มม.
    expect(svg).toContain('filter="url(#tfx-t-0)"')
    // ชั้นเงามาก่อนตัวอักษรจริง (อยู่ใต้)
    expect(svg.indexOf('filter="url(#tfx-t-0)"')).toBeLessThan(svg.lastIndexOf('<text'))
    expect(textInnerSVG({ ...t, fx: undefined })).not.toContain('<filter') // ไม่มีเงา → ไม่มี filter
  })

  it('parseDeco: text รับ strokeColor+strokeW (คู่กัน); shadow เดิม → fx drop', () => {
    const p = parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', strokeColor: '#ffffff', strokeW: 2, shadow: true, x: 0, y: 0, rot: 0 }) as TextEl
    expect(p.strokeColor).toBe('#ffffff')
    expect(p.strokeW).toBe(2)
    expect(p.fx).toEqual({ kind: 'drop' })
    expect(p.shadow).toBeUndefined()
    // strokeW โดยไม่มีสี → ไม่เก็บ
    const noColor = parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', strokeW: 2, x: 0, y: 0, rot: 0 }) as { strokeW?: number }
    expect(noColor.strokeW).toBeUndefined()
  })

  it('parseDeco: fx เก็บเฉพาะคีย์ที่ต่างจากค่าเริ่มต้น + clamp + ทิ้งแบบที่ไม่รู้จัก', () => {
    const p = parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', w: 5, x: 0, y: 0, rot: 0, fx: { kind: 'background', color: '#123456', pad: 999, round: 40, junk: 1 } }) as TextEl
    expect(p.fx).toEqual({ kind: 'background', color: '#123456', pad: 100 })
    const bad = parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', w: 5, x: 0, y: 0, rot: 0, fx: { kind: 'neon' } }) as TextEl
    expect(bad.fx).toBeUndefined()
  })

  it('textInnerSVG: พื้นหลัง = rect ใต้ข้อความ ครอบกรอบตัวอักษร + ระยะขอบ', () => {
    const t: TextEl = { id: 'b', type: 'text', text: 'HI', size: 10, color: '#000000', w: 20, x: 5, y: 7, rot: 0, fx: { kind: 'background', pad: 20, round: 100 } }
    const svg = textInnerSVG(t)
    // กรอบ 20 × 12.5 (1 บรรทัด × 1.25) + ขอบ 2 มม. → rect ที่ (3, 5) 24 × 16.5 รัศมีครึ่งด้านสั้น
    expect(svg).toMatch(/^<rect x="3" y="5" width="24" height="16.5" rx="8.25" fill="#ffd54a"\/>/)
    expect(textBoxRect(t, { pad: 2, round: 0 })).toEqual({ x: -12, y: -8.25, w: 24, h: 16.5, r: 0 })
  })

  it('textInnerSVG: กลวง = ตัวอักษรไม่มีพื้น เส้นสีตัวอักษร', () => {
    const t: TextEl = { id: 'h', type: 'text', text: 'HI', size: 10, color: '#aa0000', w: 20, x: 0, y: 0, rot: 0, fx: { kind: 'hollow' } }
    const svg = textInnerSVG(t)
    expect(svg).toContain('fill="none" stroke="#aa0000" stroke-width="0.6"')
    expect((svg.match(/<text /g) || []).length).toBe(1)
  })

  it('textInnerSVG: ขอบสองชั้น = เส้นนอกกว้างกว่าเส้นใน วาดก่อน แล้วตัวอักษรทับ', () => {
    const t: TextEl = { id: 'd', type: 'text', text: 'HI', size: 10, color: '#aa0000', w: 20, x: 0, y: 0, rot: 0, fx: { kind: 'double' } }
    const svg = textInnerSVG(t)
    const outer = svg.indexOf('stroke="#222222" stroke-width="2.6"') // 2 × (0.8 + 0.5)
    const inner = svg.indexOf('stroke="#ffffff" stroke-width="1.6"')
    const main = svg.lastIndexOf('fill="#aa0000"')
    expect(outer).toBeGreaterThanOrEqual(0)
    expect(inner).toBeGreaterThan(outer)
    expect(main).toBeGreaterThan(inner)
  })

  it('svgArtworkLayer: ข้อความที่หมุนครอบ <g transform> ทั้งชุดชั้น (เงาหมุนตามข้อความ)', () => {
    const t: TextEl = { id: 'r', type: 'text', text: 'HI', size: 10, color: '#000000', w: 20, x: 0, y: 0, rot: 30, fx: { kind: 'splice' } }
    const svg = svgArtworkLayer([t])
    expect(svg).toContain('<g transform="rotate(30 10 6.25)">')
    expect((svg.match(/<text /g) || []).length).toBe(2) // ชั้นเงาทึบ + ตัวอักษรกลวง
  })
})

describe('ระยะห่างตัวอักษร + ไล่สีตัวอักษร', () => {
  // stub วัด: กว้าง 0.6×(ค่าแรกในสตริง font) ต่ออักขระ — ฟอนต์ "400 10px" → 240 ต่ออักขระ ใช้เทียบสัดส่วนได้
  const t = (over: Partial<TextEl> = {}): TextEl => ({ id: 's', type: 'text', text: 'ABCD', size: 10, color: '#000000', w: 0, x: 0, y: 0, rot: 0, ...over }) as TextEl

  it('graphemes: วรรณยุกต์/สระบนล่างไทยอยู่กลุ่มเดียวกับพยัญชนะ', () => {
    expect(graphemes('ที่นี่')).toEqual(['ที่', 'นี่'])
    expect(graphemes('ข้าว')).toEqual(['ข้', 'า', 'ว'])
  })

  it('withTextW: เว้นระยะ = กว้างขึ้น (จำนวนกลุ่มอักษร − 1) × ระยะ', () => {
    const a = withTextW(t())
    const b = withTextW(t({ ls: 50 }))
    expect(b.w - a.w).toBeCloseTo(3 * 5, 6) // 3 ช่อง × 50% ของ 10 มม.
    expect(textSpacing(b)).toBe(5)
  })

  it('textRuns: ไม่เว้นระยะ = ทีละบรรทัดจุดยึดตามการจัดชิด; เว้นระยะ = ทีละกลุ่มอักษรจากซ้าย จัดชิดได้', () => {
    expect(textRuns(withTextW(t({ align: 'center' })))).toEqual([{ str: 'ABCD', x: 0, y: 0, rot: 0, anchor: 'middle' }])
    const left = withTextW(t({ ls: 50 }))
    const runs = textRuns(left)
    expect(runs).toHaveLength(4)
    expect(runs.every((r) => r.anchor === 'start')).toBe(true)
    expect(runs[0].x).toBeCloseTo(-left.w / 2, 9)
    expect(runs[1].x - runs[0].x).toBeCloseTo(runs[2].x - runs[1].x, 9)
    // บรรทัดสั้นกว่าจัดขวา: อักษรสุดท้ายจบที่ขอบขวาของกรอบ
    const two = withTextW(t({ ls: 50, text: 'ABCD\nAB', align: 'right' }))
    const r2 = textRuns(two).filter((r) => r.y > 0)
    const step = runs[1].x - runs[0].x
    expect(r2[1].x + step - 5).toBeCloseTo(two.w / 2, 6)
  })

  it('ขีดเส้นใต้ + เว้นระยะ: เส้นเดียวต่อบรรทัดเต็มความกว้าง (ไม่ขาดตามระยะห่าง)', () => {
    const e = withTextW(t({ ls: 50, underline: true, text: 'AB CD\nAB', align: 'center' }))
    const uls = spacedUnderlines(e)!
    expect(uls).toHaveLength(2)
    const runs = textRuns(e)
    const first = runs.filter((r) => r.y < 0)
    // บรรทัดแรก: เริ่มที่อักษรแรก จบที่ปลายอักษรสุดท้าย (ครอบช่องว่าง/ระยะห่างทั้งหมด)
    expect(uls[0].x).toBeCloseTo(first[0].x, 9)
    expect(uls[0].x + uls[0].w).toBeCloseTo(first[first.length - 1].x + (first[1].x - first[0].x) - 5, 6)
    expect(uls[1].w).toBeLessThan(uls[0].w)
    const svg = textInnerSVG(e)
    expect(svg).not.toContain('text-decoration')
    expect((svg.match(/<rect /g) || []).length).toBe(2)
    // ไม่เว้นระยะ / ไม่ขีดเส้นใต้ = ใช้ text-decoration เดิม ไม่วาดแถบเอง
    expect(spacedUnderlines(withTextW(t({ underline: true })))).toBeNull()
    expect(spacedUnderlines(withTextW(t({ ls: 50 })))).toBeNull()
    expect(textInnerSVG(withTextW(t({ underline: true })))).toContain('text-decoration="underline"')
  })

  it('svgArtworkLayer: เว้นระยะ = tspan ต่อกลุ่มอักษรใน <text> เดียว (ยังแก้ไขเป็นข้อความได้)', () => {
    const svg = svgArtworkLayer([withTextW(t({ ls: 20 }))])
    expect((svg.match(/<text /g) || []).length).toBe(1)
    expect((svg.match(/<tspan /g) || []).length).toBe(4)
  })

  it('ไล่สี: SVG ใช้ gradient userSpaceOnUse คร่อมกรอบตัวอักษร + ตัวอักษรอ้าง url', () => {
    const e = withTextW(t({ x: 10, y: 20, grad: { from: '#ff0000', to: '#0000ff', angle: 0 } }))
    const svg = textInnerSVG(e)
    expect(svg).toContain(`<linearGradient id="${textGradId('s')}" gradientUnits="userSpaceOnUse" x1="10" y1="26.25" x2="${10 + e.w}" y2="26.25">`)
    expect(svg).toContain(`fill="url(#${textGradId('s')})"`)
    const g = textGradGeom({ ...e, grad: { from: '#000000', to: '#ffffff', angle: 0, radial: true } })
    expect(g).toEqual({ radial: true, cx: 0, cy: 0, r: e.w / 2 })
  })

  it('ไล่สีรอบจุด/ข้าวหลามตัด: ข้อความใช้ pattern วางกรอบหน่วยลงกรอบตัวอักษร; อักษรโค้งแปลงกรอบเข้าพิกัดอักษร', () => {
    const e = withTextW(t({ x: 10, y: 20, grad: { from: '#ff0000', to: '#0000ff', angle: 0, kind: 'angular' } }))
    const svg = textInnerSVG(e)
    expect(svg).toContain(`<pattern id="${textGradId('s')}" patternUnits="userSpaceOnUse" x="0" y="0" width="1" height="1" patternTransform="matrix(${e.w} 0 0 12.5 10 20)">`)
    expect(svg).toContain(`fill="url(#${textGradId('s')})"`)
    const curved = withTextW(t({ curve: 120, grad: { from: '#ff0000', to: '#0000ff', angle: 0, kind: 'diamond' } }))
    const runs = textRuns(curved)
    const box = textGradBox(curved)
    const lin = textGradGeom({ ...curved, grad: { ...curved.grad!, kind: undefined } })
    if (lin.radial) throw new Error('linear expected')
    for (const r of runs.filter((x) => x.rot)) {
      // มุมซ้ายกรอบ (0, 0.5) = จุดเริ่มเส้นไล่ linear มุม 0 → ทั้งสองทางต้องได้จุดเดียวกันในพิกัดอักษร
      const m = runAffine(box, r)
      const g = runGradGeom(lin, r)
      if (g.radial) throw new Error('linear expected')
      expect(m[2] * 0.5 + m[4]).toBeCloseTo(g.x1, 6)
      expect(m[3] * 0.5 + m[5]).toBeCloseTo(g.y1, 6)
    }
  })

  it('ไล่สี + เงาซ้อน: ชั้นเยื้องใช้ไล่สีเดียวกัน (เลื่อนไปกับชั้น), ชั้นเบลอใช้สีทึบแรก', () => {
    const e = withTextW(t({ grad: { from: '#ff0000', to: '#0000ff', angle: 0 } }))
    const echo = textInnerSVG({ ...e, fx: { kind: 'echo' } })
    expect((echo.match(/fill="url\(#tgr-s\)"/g) || []).length).toBe(4) // 3 สำเนา + ตัวจริง
    const glow = textInnerSVG({ ...e, fx: { kind: 'glow' } })
    expect(glow).toMatch(/filter="url\(#tfx-s-0\)"/)
    expect(glow.split('filter="url(#tfx-s-0)"')[0]).not.toBe(glow) // มีชั้นเบลอ
    expect(glow).toContain('stroke="#ff0000"')
  })

  it('ไล่สี + โค้ง: gradient แยกต่ออักษร จุดไล่สีแปลงเข้าพิกัดอักษร (หมุนกลับแล้วได้จุดเดิม)', () => {
    const e = withTextW(t({ curve: 120, grad: { from: '#ff0000', to: '#0000ff', angle: 0 } }))
    const runs = textRuns(e)
    const base = textGradGeom(e)
    if (base.radial) throw new Error('linear expected')
    for (const r of runs) {
      const g = runGradGeom(base, r)
      if (g.radial) throw new Error('linear expected')
      // จากพิกัดอักษรกลับสู่พิกัดข้อความ: หมุน +rot แล้วเลื่อนไป (r.x, r.y)
      const a = (r.rot * Math.PI) / 180
      const back = (x: number, y: number) => ({ x: r.x + x * Math.cos(a) - y * Math.sin(a), y: r.y + x * Math.sin(a) + y * Math.cos(a) })
      expect(back(g.x1, g.y1).x).toBeCloseTo(base.x1, 6)
      expect(back(g.x2, g.y2).y).toBeCloseTo(base.y2, 6)
    }
    const svg = textInnerSVG(e)
    expect((svg.match(/<linearGradient /g) || []).length).toBe(runs.length)
    expect(svg).toContain(`fill="url(#${textGradId('s')}-0)"`)
  })

  it('parseDeco: งานพิมพ์พิเศษ finish เก็บเฉพาะชนิดที่รู้จัก ทุกชนิดชิ้น', () => {
    const txt = parseDeco({ type: 'text', text: 'ab', size: 10, color: '#000', x: 0, y: 0, rot: 0, finish: 'foil-gold' }) as TextEl
    expect(txt.finish).toBe('foil-gold')
    const shp = parseDeco({ type: 'shape', shape: 'rect', w: 5, h: 5, fill: '#000', stroke: 'none', strokeW: 0, x: 0, y: 0, rot: 0, finish: 'spot-uv' })
    expect(shp?.finish).toBe('spot-uv')
    expect(parseDeco({ type: 'text', text: 'ab', size: 10, color: '#000', x: 0, y: 0, rot: 0, finish: 'glitter' })?.finish).toBeUndefined()
  })

  it('parseDeco: ls clamp + ทิ้ง 0, grad ของข้อความ', () => {
    const p = parseDeco({ type: 'text', text: 'ab', size: 10, color: '#000', x: 0, y: 0, rot: 0, ls: 500, grad: { from: '#111111', to: '#222222', angle: 30 } }) as TextEl
    expect(p.ls).toBe(100)
    expect(p.grad).toEqual({ from: '#111111', to: '#222222', angle: 30 })
    expect((parseDeco({ type: 'text', text: 'ab', size: 10, color: '#000', x: 0, y: 0, rot: 0, ls: 0 }) as TextEl).ls).toBeUndefined()
  })
})

describe('ข้อความโค้ง (curved text)', () => {
  const t = (over = {}): TextEl => ({ id: 'c', type: 'text', text: 'ABCDE', size: 10, color: '#000', w: 30, x: 10, y: 10, rot: 0, ...over }) as TextEl

  it('isCurvedText: ต้องมี curve และ |curve|>=1', () => {
    expect(isCurvedText(t())).toBe(false)
    expect(isCurvedText(t({ curve: 0.4 }))).toBe(false)
    expect(isCurvedText(t({ curve: 90 }))).toBe(true)
    expect(isCurvedText(t({ curve: -120 }))).toBe(true)
  })

  it('curvedGlyphs: จำนวนอักษรตรง, x เรียงซ้าย→ขวา, มุมกลาง≈0 สมมาตร', () => {
    const gs = curvedGlyphs(t({ curve: 120 }))
    expect(gs).toHaveLength(5)
    for (let i = 1; i < gs.length; i++) expect(gs[i].x).toBeGreaterThan(gs[i - 1].x)
    // อักษรกลาง (index 2) อยู่ยอดโค้ง มุม≈0
    expect(Math.abs(gs[2].rot)).toBeLessThan(15)
    // สมมาตร: มุมหัว-ท้ายตรงข้ามกัน
    expect(gs[0].rot).toBeCloseTo(-gs[4].rot, 5)
  })

  it('curve บวก vs ลบ กลับด้านโก่ง (y ปลายสลับเครื่องหมาย)', () => {
    const up = curvedGlyphs(t({ curve: 120 }))
    const down = curvedGlyphs(t({ curve: -120 }))
    expect(Math.sign(up[0].y)).toBe(-Math.sign(down[0].y))
  })

  it('textLocalBounds: โค้งครอบทุกอักษรหลังหมุน (โก่งแล้วสูงกว่าบรรทัดตรง แคบกว่าความยาวเดิม)', () => {
    const e = t({ curve: 180 })
    const b = textLocalBounds(e)
    const gs = curvedGlyphs(e)
    const total = gs.reduce((a, g) => a + g.w, 0)
    expect(b.h).toBeGreaterThan(e.size * 1.25)
    expect(b.w).toBeLessThan(total + e.size)
    for (const g of gs) {
      expect(g.x).toBeGreaterThan(b.x)
      expect(g.x).toBeLessThan(b.x + b.w)
      expect(g.y).toBeGreaterThan(b.y)
      expect(g.y).toBeLessThan(b.y + b.h)
    }
    // ข้อความตรง = กรอบ w × ความสูงบรรทัดรวม กึ่งกลาง 0,0
    expect(textLocalBounds(t())).toEqual({ x: -15, y: -6.25, w: 30, h: 12.5 })
  })

  it('svgArtworkLayer: โค้ง + ขอบ = ชุดอักษรเส้นขอบทั้งหมดก่อน แล้วชุดพื้น (ให้ตรงกับ canvas)', () => {
    const svg = svgArtworkLayer([t({ curve: 120, strokeColor: '#ffffff', strokeW: 1 })])
    expect((svg.match(/<text /g) || []).length).toBe(10)
    const lastStroke = svg.lastIndexOf('stroke="#ffffff"')
    const firstFill = svg.indexOf('fill="#000"')
    expect(lastStroke).toBeLessThan(firstFill)
  })

  it('svgArtworkLayer: ช่องว่างที่ SVG จะยุบ (ติดกัน/หัว/ท้าย) ถูกสั่งให้คงไว้เท่า canvas — ข้อความปกติไม่มี attribute เพิ่ม', () => {
    for (const text of ['A          B', ' A', 'A ', 'ok\nก  ข']) expect(svgArtworkLayer([t({ text })]), text).toContain('xml:space="preserve"')
    expect(svgArtworkLayer([t({ text: 'A B\nC' })])).not.toContain('xml:space')
  })

  it('svgArtworkLayer: โค้ง = หลาย <text> ต่ออักษร ในกลุ่มเดียว', () => {
    const svg = svgArtworkLayer([t({ curve: 120 })])
    expect((svg.match(/<text /g) || []).length).toBe(5) // 5 อักษร = 5 text
  })

  it('parseDeco: รับ curve + clamp -300..300, ปัดค่าน้อย(<1)ทิ้ง', () => {
    expect((parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', curve: 999, x: 0, y: 0, rot: 0 }) as TextEl).curve).toBe(300)
    expect((parseDeco({ type: 'text', text: 'a', size: 10, color: '#000', curve: 0.3, x: 0, y: 0, rot: 0 }) as TextEl).curve).toBeUndefined()
  })
})

describe('ตารางข้อมูลโภชนาการ (nutrition)', () => {
  it('makeNutritionEl: ค่าเริ่มต้นครบ + ความสูงคำนวณได้ + วางในแผ่น', () => {
    const d = dieline()
    const el = makeNutritionEl(d)
    expect(el.type).toBe('nutrition')
    expect(el.rows.length).toBeGreaterThan(3)
    expect(elW(el)).toBe(el.w)
    expect(elH(el)).toBeGreaterThan(el.w) // ตารางสูงกว่ากว้าง
    expect(el.x).toBeGreaterThanOrEqual(0)
    expect(el.y).toBeGreaterThanOrEqual(0)
  })

  it('nutritionLayout: มีเส้นกรอบนอก 4 + ความสูงเพิ่มตามจำนวนแถว', () => {
    const d = dieline()
    const base = makeNutritionEl(d)
    const more = { ...base, rows: [...base.rows, ...base.rows] }
    expect(nutritionLayout(more).h).toBeGreaterThan(nutritionLayout(base).h)
    // เส้นกรอบนอกอย่างน้อย 4 เส้น
    expect(nutritionLayout(base).lines.length).toBeGreaterThanOrEqual(4)
  })

  it('nutritionInnerSVG + svgArtworkLayer: มีหัวตาราง/สารอาหาร/หน่วยบริโภค', () => {
    const el = makeNutritionEl(dieline())
    const svg = nutritionInnerSVG(el)
    expect(svg).toContain('ข้อมูลโภชนาการ')
    expect(svg).toContain('โซเดียม')
    expect(svg).toContain('หนึ่งหน่วยบริโภค')
    expect(svg).toContain('<rect') // พื้นขาว
    // ไหลผ่าน layer รวม
    expect(svgArtworkLayer([el])).toContain('ข้อมูลโภชนาการ')
  })

  it('parseDeco: nutrition round-trip เก็บแถว/ค่า และปัด paper=false', () => {
    const el = makeNutritionEl(dieline())
    const p = parseDeco({ ...el, paper: false, ink: '#0f6e56' }) as typeof el
    expect(p.type).toBe('nutrition')
    expect(p.rows.length).toBe(el.rows.length)
    expect(p.rows[0].label).toBe(el.rows[0].label)
    expect(p.paper).toBe(false)
    expect(p.ink).toBe('#0f6e56')
    // ไม่มี w → null
    expect(parseDeco({ type: 'nutrition', serving: '', servings: '', energy: '', rows: [], vitamins: [], footnote: '', x: 0, y: 0, rot: 0 })).toBeNull()
  })
})

describe('Pen tool (path)', () => {
  const raw = [
    { x: 100, y: 100 },
    { x: 200, y: 100, ox: 220, oy: 140, ix: 180, iy: 60 }, // จุดโค้ง (มีแขน)
    { x: 150, y: 200 },
  ]

  it('makePathEl: normalize เข้ากรอบ bbox แล้วเก็บ x,y,w,h ถูกต้อง', () => {
    const p = makePathEl(raw, true)!
    expect(p).not.toBeNull()
    expect(p.type).toBe('path')
    expect(p.closed).toBe(true)
    // bbox ของจุด anchor = (100..200)×(100..200)
    expect(p.x).toBe(100)
    expect(p.y).toBe(100)
    expect(p.w).toBe(100)
    expect(p.h).toBe(100)
    // จุดแรก (100,100) → (0,0); จุดสอง (200,100) → (1,0)
    expect(p.anchors[0]).toMatchObject({ nx: 0, ny: 0 })
    expect(p.anchors[1].nx).toBeCloseTo(1)
    expect(p.anchors[1].ny).toBeCloseTo(0)
    // แขนของจุดสอง normalize ด้วย bbox เดียวกัน
    expect(p.anchors[1].ox).toBeCloseTo(1.2)
    expect(p.anchors[1].oy).toBeCloseTo(0.4)
  })

  it('makePathEl: ค่าเริ่มต้น closed=มีพื้น/ไม่มีเส้น, open=มีเส้น/ไม่มีพื้น; <2 จุด = null', () => {
    const closed = makePathEl(raw, true)!
    expect(closed.fill).not.toBe('none')
    expect(closed.strokeW).toBe(0)
    const open = makePathEl(raw, false)!
    expect(open.fill).toBe('none')
    expect(open.stroke).not.toBe('none')
    expect(open.strokeW).toBeGreaterThan(0)
    expect(makePathEl([{ x: 0, y: 0 }], true)).toBeNull()
  })

  it('pathDataString: มุมใช้ L, จุดมีแขนใช้ C, ปิดรูปลงท้าย Z', () => {
    const p = makePathEl(raw, true)!
    const abs = pathDataString(p, (nx, ny) => [p.x + nx * p.w, p.y + ny * p.h])
    expect(abs.startsWith('M 100 100')).toBe(true)
    expect(abs).toContain(' C ') // ช่วงที่มีแขนโค้ง
    expect(abs.trim().endsWith('Z')).toBe(true)
    // เส้นเปิดไม่มี Z
    const open = makePathEl(raw, false)!
    const d2 = pathDataString(open, (nx, ny) => [open.x + nx * open.w, open.y + ny * open.h])
    expect(d2.trim().endsWith('Z')).toBe(false)
  })

  it('elW/elH ของ path = w/h; ย่อ-ขยายด้วย w,h จุด normalize คงเดิม', () => {
    const p = makePathEl(raw, true)!
    expect(elW(p)).toBe(p.w)
    expect(elH(p)).toBe(p.h)
    const bigger: PathEl = { ...p, w: p.w * 2, h: p.h * 2 }
    // จุดยัง normalize เดิม → เรนเดอร์ใหญ่ขึ้นเป็นสัดส่วน
    const d = pathDataString(bigger, (nx, ny) => [bigger.x + nx * bigger.w, bigger.y + ny * bigger.h])
    expect(d).toContain('300 100') // จุดสอง (nx1) ยืดเป็น x=100+1*200=300
  })

  it('parseDeco: round-trip path คงจุด/สถานะปิด/สี', () => {
    const p = makePathEl(raw, true)!
    const back = parseDeco(JSON.parse(JSON.stringify(p))) as PathEl
    expect(back).not.toBeNull()
    expect(back.type).toBe('path')
    expect(back.closed).toBe(true)
    expect(back.anchors).toHaveLength(3)
    expect(back.anchors[1].ox).toBeCloseTo(1.2)
    // จุดน้อยกว่า 2 → null
    expect(parseDeco({ type: 'path', closed: true, w: 10, h: 10, anchors: [{ nx: 0, ny: 0 }], x: 0, y: 0, rot: 0 })).toBeNull()
  })

  it('decoLabel: path ปิด=รูปวาด, เปิด=เส้นวาด', () => {
    expect(decoLabel(makePathEl(raw, true)!)).toBe('รูปวาด')
    expect(decoLabel(makePathEl(raw, false)!)).toBe('เส้นวาด')
  })

  it('svgArtworkLayer: path เรนเดอร์เป็น <path d=…>', () => {
    const p = makePathEl(raw, true)!
    const svg = svgArtworkLayer([p])
    expect(svg).toContain('<path d="M 100 100')
  })
})

describe('ฟอนต์ที่ texture 3D ต้องรอ (textFontsKey / fontsReady)', () => {
  const t = (text: string, font?: string, weight?: 700) => ({ id: text, type: 'text', text, color: '#000000', size: 5, w: 10, x: 0, y: 0, rot: 0, ...(font ? { font } : {}), ...(weight ? { weight } : {}) }) as Deco

  it('key เปลี่ยนเมื่อมีฟอนต์/น้ำหนักใหม่เท่านั้น ไม่เปลี่ยนตามเนื้อความ', () => {
    const a = textFontsKey([t('ลมหาย', 'kanit', 700)])
    expect(textFontsKey([t('โคตรหอม', 'kanit', 700)])).toBe(a)
    expect(textFontsKey([t('ลมหาย', 'kanit', 700), t('x', 'prompt')])).not.toBe(a)
    expect(textFontsKey([{ ...t('ซ่อน', 'kanit', 700), hidden: true } as Deco])).toBe(textFontsKey([]))
  })

  it('นอก browser (ไม่มี document.fonts) ถือว่าพร้อม — ไม่ค้างการวาด', () => {
    expect(fontsReady([t('ลมหาย', 'kanit', 700)])).toBe(true)
  })
})


describe('ยืด/บีบข้อความ TextEl.sx', () => {
  const base: TextEl = { id: 'st', type: 'text', text: 'ABCD', x: 10, y: 20, rot: 0, size: 10, w: 24, color: '#222222' }

  it('ความกว้างที่วัดได้คูณตัวยืด (กรอบเลือก/snap/contour ใช้ค่าเดียวกัน)', () => {
    const natural = withTextW(base).w
    expect(withTextW({ ...base, sx: 1.5 }).w).toBeCloseTo(natural * 1.5, 9)
    expect(withTextW({ ...base, sx: 0.4 }).w).toBeCloseTo(natural * 0.4, 9)
  })

  it('SVG วาดแบบไม่ยืดแล้ว scale แนวนอนรอบกึ่งกลางเดิม', () => {
    const e = withTextW({ ...base, sx: 2 })
    const svg = textInnerSVG(e)
    const cx = e.x + e.w / 2
    expect(svg.startsWith(`<g transform="translate(${cx} 0) scale(2 1) translate(${-cx} 0)">`)).toBe(true)
    expect(textInnerSVG(base).startsWith('<g transform')).toBe(false)
  })

  it('canvas ยืดด้วย ctx.scale รอบกึ่งกลาง', () => {
    const scale = vi.fn()
    const ctx = { save: vi.fn(), restore: vi.fn(), scale, fillText: vi.fn(), fillRect: vi.fn(), measureText: () => ({ width: 24 }), font: '', textAlign: '', textBaseline: '' } as unknown as CanvasRenderingContext2D
    drawText2D(ctx, withTextW({ ...base, sx: 0.5 }), 1)
    expect(scale).toHaveBeenCalledWith(0.5, 1)
  })

  it('parse: เก็บ sx ที่ถูกต้อง, clamp ค่าสุดโต่ง, ตัดค่า 1/เพี้ยนทิ้ง', () => {
    expect((parseDeco({ ...base, sx: 1.25 }) as TextEl).sx).toBe(1.25)
    expect((parseDeco({ ...base, sx: 99 }) as TextEl).sx).toBe(5)
    expect((parseDeco({ ...base, sx: 1 }) as TextEl).sx).toBeUndefined()
    expect((parseDeco({ ...base, sx: 'x' }) as TextEl).sx).toBeUndefined()
    expect((parseDeco({ ...base, sx: -2 }) as TextEl).sx).toBeUndefined()
  })
})

describe('กล่องข้อความกว้างคงที่ TextEl.boxW (แบบ Canva)', () => {
  // stub วัดความกว้าง: ทุกอักขระกว้าง ch มม. (ดู beforeAll) — ตั้งกล่องเป็นจำนวนอักขระที่ใส่ได้ต่อบรรทัด
  let ch = 0
  beforeAll(() => {
    ch = withTextW({ id: 'm', type: 'text', text: 'a', x: 0, y: 0, rot: 0, size: 10, w: 1, color: '#000000' }).w
  })
  const box = (text: string, chars: number): TextEl =>
    withTextW({ id: 'b', type: 'text', text, x: 0, y: 0, rot: 0, size: 10, w: 1, color: '#000000', boxW: ch * chars })

  it('ตัดบรรทัดที่ขอบคำ กว้างเท่ากล่อง สูงตามจำนวนบรรทัด ขนาดตัวอักษรคงเดิม', () => {
    const e = box('hello world foo', 5)
    expect(textRuns(e).map((r) => r.str)).toEqual(['hello', 'world', 'foo'])
    expect(e.w).toBeCloseTo(ch * 5, 9)
    expect(elH(e)).toBeCloseTo(3 * 10 * 1.25, 9)
    expect(e.size).toBe(10)
  })

  it('คำเดียวยาวเกินกล่องตัดทีละกลุ่มอักษร และขึ้นบรรทัดใหม่ที่ผู้ใช้กด Enter ยังอยู่', () => {
    expect(textRuns(box('abcdefghijkl', 5)).map((r) => r.str)).toEqual(['abcde', 'fghij', 'kl'])
    expect(textRuns(box('ab\ncd', 10)).map((r) => r.str)).toEqual(['ab', 'cd'])
  })

  it('ข้อความไทย: ทุกบรรทัดไม่เกินกล่อง และไม่ตัดสระ/วรรณยุกต์ออกจากพยัญชนะ', () => {
    const text = 'ชาดอกอัญชันออร์แกนิกจากเชียงใหม่'
    const e = box(text, 8)
    const lines = textRuns(e).map((r) => r.str)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join('')).toBe(text)
    for (const ln of lines) {
      expect(ln.length * ch).toBeLessThanOrEqual(e.boxW! + 1e-6)
      expect(/^[ัิ-ฺ็-๎]/.test(ln)).toBe(false)
    }
  })

  it('parse เก็บ boxW และใช้แทน sx ถ้ามีทั้งคู่', () => {
    const parsed = parseDeco({ id: 'p', type: 'text', text: 'abc', x: 0, y: 0, rot: 0, size: 10, w: 99, color: '#000000', boxW: 40, sx: 2 }) as TextEl
    expect(parsed.boxW).toBe(40)
    expect(parsed.sx).toBeUndefined()
    expect(parsed.w).toBe(40)
  })
})

describe('paintsStroke — ปุ่มสีหลักลงที่เส้น (T3 รายงาน Chips)', () => {
  const path = (o: object) => ({ id: 'p', type: 'path', closed: false, x: 0, y: 0, w: 10, h: 10, rot: 0, fill: 'none', stroke: '#222222', strokeW: 1, anchors: [{ nx: 0, ny: 0 }, { nx: 1, ny: 1 }], ...o }) as Deco
  const three = [{ nx: 0, ny: 0 }, { nx: 0.5, ny: 1 }, { nx: 1, ny: 0 }]
  it('เส้นเปิดสองจุด = สีเส้นเสมอ แม้เคยมีสีพื้นที่มองไม่เห็น', () => {
    expect(paintsStroke(path({}))).toBe(true)
    expect(paintsStroke(path({ fill: '#ff0000' }), true)).toBe(true)
  })
  it('เส้นเปิดหลายจุด: เลือกหลายชิ้นลงที่เส้น เว้นแต่มีสีพื้นแล้ว; เลือกชิ้นเดียวยังเติมพื้นได้', () => {
    expect(paintsStroke(path({ anchors: three }), true)).toBe(true)
    expect(paintsStroke(path({ anchors: three }))).toBe(false)
    expect(paintsStroke(path({ anchors: three, fill: '#ff0000' }), true)).toBe(false)
  })
  it('เส้นปิด/รูปทรง = สีพื้น', () => {
    expect(paintsStroke(path({ closed: true, anchors: three }), true)).toBe(false)
  })
})
