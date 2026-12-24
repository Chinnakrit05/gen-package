// แก้ตามรายงานทดสอบ ai-pilot รอบ 3 — ส่วนคำนวณล้วน (จัดแนวตามด้าน, กรอบตามรูปจริง, ข้อความคงจุดยึด, ตัดบรรทัด, นอกแผ่น)
import { describe, expect, it } from 'vitest'
import {
  alignToFace, faceBounds, frameRect, makePathEl, makeShapeEl, offSheet, pathCurveBounds, recenter, reflowText, sideOf,
  type PathEl, type ShapeEl, type TextEl,
} from './artwork'
import { keepWithPrevious } from './lineBreak'
import { MATERIALS } from './materials'
import { generatePouch } from './pouch'
import { preflightSticker } from './stickerPreflight'
import { TEMPLATES } from './templates'
import { generateVessel } from './vessel'

const mat = (id: string) => MATERIALS.find((m) => m.id === id)!
const shape = (x: number, y: number, w = 10, h = 10, rot = 0): ShapeEl =>
  ({ id: 's', type: 'shape', shape: 'rect', w, h, fill: '#000000', stroke: 'none', strokeW: 0, x, y, rot })
const text = (over: Partial<TextEl> = {}): TextEl => ({ id: 't', type: 'text', text: 'A', color: '#000000', size: 8, w: 20, x: 40, y: 40, rot: 0, ...over })
const cx = (r: { x0: number; x1: number }) => (r.x0 + r.x1) / 2

describe('จัดแนวตามด้านที่ชิ้นอยู่ (T4)', () => {
  it('หลอด: หน้าจัดกลางหน้า หลังจัดกลางหลัง', () => {
    const d = generateVessel({ W: 35, D: 20, H: 140 }, mat('tube-laminate')).label
    const circ = d.width
    expect(d.frontX).toBeCloseTo(circ / 4)
    const front = alignToFace(d, shape(circ * 0.1, 40), 'hcenter')
    expect(front.x + 5).toBeCloseTo(circ / 4)
    const back = alignToFace(d, shape(circ * 0.6, 40), 'hcenter')
    expect(back.x + 5).toBeCloseTo((circ * 3) / 4)
  })
  it.each(['gusset', 'box', 'pillow'] as const)('ถุง %s: ทุกด้านจัดกลางของตัวเอง และชิ้นใหม่อยู่กลางหน้า', (style) => {
    const d = generatePouch({ W: 80, D: 40, H: 200 }, mat('pouch-foil'), { style }).label
    const front = d.faces!.find((f) => f.en === 'Front')!
    for (const f of d.faces!) {
      const e = alignToFace(d, shape(f.x - 3, f.y - 30, 4, 4), 'hcenter')
      expect(e.x + 2, f.en).toBeCloseTo(f.x)
      expect(alignToFace(d, e, 'vcenter').y + 2, f.en).toBeCloseTo(f.y)
    }
    const made = makeShapeEl(d, 'rect')
    expect(made.x + made.w / 2).toBeCloseTo(front.x)
    expect(made.x).toBeGreaterThanOrEqual(0)
    expect(cx(faceBounds(d))).toBeCloseTo(front.x)
  })
  it('กล่อง: อยู่แผงไหนจัดแผงนั้น; นอกแผ่น = กลับหน้าโชว์', () => {
    const tpl = TEMPLATES.find((x) => x.id === 'tuck-end')!
    const d = tpl.generate(tpl.defaults, mat('artcard-300') ?? MATERIALS[0])
    for (const p of d.panels.filter((q) => ['front', 'back', 'left', 'right'].includes(q.id))) {
      const xs = p.outline.map((v) => v.x); const ys = p.outline.map((v) => v.y)
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2; const my = (Math.min(...ys) + Math.max(...ys)) / 2
      const e = recenter(d, shape(mx - 2, my - 9, 6, 6))
      expect(e.x + 3, p.id).toBeCloseTo(mx)
      expect(e.y + 3, p.id).toBeCloseTo(my)
    }
    const lost = recenter(d, shape(1750, 1750))
    const b = faceBounds(d)
    expect(lost.x + 5).toBeCloseTo(cx(b))
    expect(sideOf(d, lost)).toEqual(sideOf(d, shape(cx(b) - 5, (b.y0 + b.y1) / 2 - 5)))
  })
})

describe('กรอบตามเส้นโค้งจริง (T16)', () => {
  // เส้นจาก (0,0) ถึง (1,0) แขนดึงลง 4/3 → ยอดโค้งลึก 1 พอดี
  const arc: PathEl = {
    ...(makePathEl([{ x: 0, y: 0 }, { x: 10, y: 10 }], false) as PathEl),
    x: 20, y: 20, w: 10, h: 10, rot: 0,
    anchors: [{ nx: 0, ny: 0, ox: 0, oy: 4 / 3 }, { nx: 1, ny: 0, ix: 1, iy: 4 / 3 }],
  }
  it('ครอบส่วนที่พองออกนอกจุด', () => {
    const b = pathCurveBounds(arc)
    expect([b.x0, b.x1, b.y0, b.y1].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 1, 0, 1])
    expect(frameRect(arc)).toEqual({ x: 20, y: 20, w: 10, h: 10 })
  })
  it('พลิกและหมุนแล้วกรอบตามรูป', () => {
    const half: PathEl = { ...arc, anchors: [{ nx: 0, ny: 0 }, { nx: 1, ny: 0.5 }] }
    expect(frameRect(half)).toEqual({ x: 20, y: 20, w: 10, h: 5 })
    expect(frameRect({ ...half, flipY: true })).toEqual({ x: 20, y: 25, w: 10, h: 5 })
    const r = frameRect({ ...half, rot: 180 })
    expect(r.x).toBeCloseTo(20)
    expect(r.y).toBeCloseTo(25)
  })
})

describe('อักษรโค้ง (T17)', () => {
  it('กรอบสูงกว่าบรรทัดเดียว และจัดกลางแล้วกรอบอยู่กลางด้าน', () => {
    const tpl = TEMPLATES.find((x) => x.id === 'tuck-end')!
    const d = tpl.generate(tpl.defaults, MATERIALS[0])
    const e = { ...text({ text: 'ABCDEFGHIJ', w: 50, curve: 180 }) }
    expect(frameRect(e).h).toBeGreaterThan(8 * 1.25 * 1.5)
    const c = recenter(d, { ...e, x: cx(faceBounds(d)) - 25, y: (faceBounds(d).y0 + faceBounds(d).y1) / 2 })
    const f = frameRect(c)
    expect(f.x + f.w / 2).toBeCloseTo(cx(sideOf(d, c)))
  })
})

describe('ขนาดข้อความเปลี่ยนแล้วไม่ไหล (T7)', () => {
  it('จัดกลางคงกึ่งกลาง ชิดขวาคงขอบขวา ชิดซ้ายคงขอบซ้าย', () => {
    const mid = reflowText(null, text({ align: 'center' }), text({ align: 'center', size: 16, w: 40 }))
    expect(mid.x + mid.w / 2).toBeCloseTo(50)
    const right = reflowText(null, text({ align: 'right' }), text({ align: 'right', size: 16, w: 40 }))
    expect(right.x + right.w).toBeCloseTo(60)
    expect(reflowText(null, text(), text({ size: 16, w: 40 })).x).toBeCloseTo(40)
  })
  it('ชิ้นที่อยู่กึ่งกลางด้านพอดีคงกึ่งกลาง แม้ไม่ได้ตั้งจัดกลาง; ย้ายเองไม่ถูกแตะ', () => {
    const tpl = TEMPLATES.find((x) => x.id === 'tuck-end')!
    const d = tpl.generate(tpl.defaults, MATERIALS[0])
    const e = recenter(d, text({ x: faceBounds(d).x0 + 5, y: (faceBounds(d).y0 + faceBounds(d).y1) / 2 })) as TextEl
    const n = reflowText(d, e, { ...e, size: 12, w: 30 })
    expect(n.x + n.w / 2).toBeCloseTo(e.x + e.w / 2)
    const moved = { ...e, x: 1, w: 30 }
    expect(reflowText(d, e, moved)).toBe(moved)
  })
})

describe('ต้นบรรทัด (T19)', () => {
  it('ๆ และเครื่องหมายปิดอยู่กับคำก่อนหน้า ข้อความรวมเท่าเดิม', () => {
    expect(keepWithPrevious(['ต่าง', 'ๆ', ' ', 'นม', ',', ' ', 'ไข่'])).toEqual(['ต่างๆ', ' ', 'นม,', ' ', 'ไข่'])
    expect(keepWithPrevious(['ต่าง', ' ', 'ๆ', ' ', 'ดี'])).toEqual(['ต่าง ๆ', ' ', 'ดี'])
    expect(keepWithPrevious(['(', 'ก', ')', '!'])).toEqual(['(', 'ก)!'])
    expect(keepWithPrevious(['ๆ'])).toEqual(['ๆ'])
  })
})

describe('นอกแผ่น / ตรวจไฟล์เปล่า (T12, T23)', () => {
  it('หลุดทั้งชิ้นเท่านั้นที่เตือน และระยะนำกลับพาเข้าแผ่น', () => {
    const sheet = { width: 100, height: 80 }
    expect(offSheet(sheet, [shape(-5, 10)], ['s'])).toBeNull()
    for (const e of [shape(1750, 10), shape(-40, -40), shape(20, 300)]) {
      const o = offSheet(sheet, [e], ['s'])!
      const b = { ...e, x: e.x + o.dx, y: e.y + o.dy }
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + 10).toBeLessThanOrEqual(100)
      expect(b.y).toBeGreaterThanOrEqual(0); expect(b.y + 10).toBeLessThanOrEqual(80)
    }
  })
  it('สติกเกอร์ไม่มีลาย = เตือน no-art', () => {
    const base = { loops: [], art: null, sheet: { w: 50, h: 50 } }
    expect(preflightSticker({ ...base, empty: true }).map((i) => i.code)).toContain('no-art')
    expect(preflightSticker(base).map((i) => i.code)).not.toContain('no-art')
  })
})
