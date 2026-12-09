import { describe, expect, it } from 'vitest'
import { makeLibraryShape } from './editorElements'
import { faceBounds, makeShapeEl, parseDeco, pathDataString, pathPointEditable, svgArtworkLayer } from './artwork'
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

// ผู้ใช้แจ้ง 7 ธ.ค. 2026: หัวใจขยายใหญ่แล้วเห็นเป็นเหลี่ยม (เส้นตรง 64 ช่วง) — ต้องเป็นเส้นโค้งจุดน้อย แก้จุดได้ และไม่ล้นกรอบ
describe('หัวใจเป็นเส้นโค้งเรียบ', () => {
  const d = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
  const el = makeLibraryShape(d, 'heart')!
  it('จุดน้อย มีแขนโค้ง และแก้จุดได้', () => {
    expect(el.anchors.length).toBeLessThanOrEqual(12)
    expect(el.anchors.filter((a) => a.ox != null && a.ix != null).length).toBeGreaterThanOrEqual(el.anchors.length - 2)
    expect(pathPointEditable(el)).toBe(true)
  })
  it('เส้นโค้งอยู่ในกรอบชิ้น (ยอดพู/ข้าง/ปลายเป็นจุด anchor)', () => {
    const a = el.anchors
    const bez = (p0: number, p1: number, p2: number, p3: number, t: number) => {
      const u = 1 - t
      return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3
    }
    for (let i = 0; i < a.length; i++) {
      const p = a[i], q = a[(i + 1) % a.length]
      for (let k = 0; k <= 20; k++) {
        const t = k / 20
        const x = bez(p.nx, p.ox ?? p.nx, q.ix ?? q.nx, q.nx, t)
        const y = bez(p.ny, p.oy ?? p.ny, q.iy ?? q.ny, q.ny, t)
        expect(x).toBeGreaterThan(-0.005)
        expect(x).toBeLessThan(1.005)
        expect(y).toBeGreaterThan(-0.005)
        expect(y).toBeLessThan(1.005)
      }
    }
  })
})

describe('หลายเหลี่ยมในคลังองค์ประกอบ', () => {
  it('flat = ด้านบนแบน และ parse เก็บ flat เฉพาะ polygon', async () => {
    const { shapeVertices, parseDeco } = await import('./artwork')
    const top = (v: { y: number }[]) => { const m = Math.min(...v.map((p) => p.y)); return v.filter((p) => Math.abs(p.y - m) < 1e-9).length }
    expect(top(shapeVertices('polygon', 10, 10, 8))).toBe(1) // ยอดแหลมบน
    expect(top(shapeVertices('polygon', 10, 10, 8, true))).toBe(2) // ด้านแบนบน
    expect(top(shapeVertices('polygon', 10, 10, 6))).toBe(1) // หกเหลี่ยมเดิม ยอดแหลมบน
    expect(top(shapeVertices('polygon', 10, 10, 6, true))).toBe(2) // หกเหลี่ยมแนวนอน ด้านแบนบน
    const base = { id: 'p', type: 'shape', shape: 'polygon', x: 0, y: 0, w: 10, h: 10, rot: 0, fill: '#000000', stroke: 'none', strokeW: 0, sides: 8, flat: true }
    expect(parseDeco(base)).toMatchObject({ sides: 8, flat: true })
    expect(parseDeco({ ...base, shape: 'star' })).not.toHaveProperty('flat')
  })
})

describe('กล่องคำพูดในรูปร่างอิสระ', () => {
  it('ทุกแบบเป็น path ปิดกรอบสัดส่วน 1.25:1 จุดอยู่ในกรอบหน่วย', async () => {
    const { BUBBLE_KINDS, bubbleAnchors, BUBBLE_ASPECT } = await import('./editorElements')
    const dieline = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
    for (const k of BUBBLE_KINDS) {
      const as = bubbleAnchors(k)
      for (const a of as) { expect(a.x).toBeGreaterThanOrEqual(-1e-9); expect(a.x).toBeLessThanOrEqual(1 + 1e-9); expect(a.y).toBeGreaterThanOrEqual(-1e-9); expect(a.y).toBeLessThanOrEqual(1 + 1e-9) }
      expect(Math.max(...as.map((a) => a.y))).toBeCloseTo(1) // ปลายหางแตะขอบล่าง
      const el = makeLibraryShape(dieline, k)!
      expect(el.closed).toBe(true)
      expect(el.w / el.h).toBeCloseTo(BUBBLE_ASPECT, 5)
      expect(pathDataString(el, (nx, ny) => [el.x + nx * el.w, el.y + ny * el.h])).toMatch(/Zs*$/)
    }
  })
})

describe('ริบบิ้น/ป้ายธง', () => {
  it('ทุกแบบเป็น path ปิด สัดส่วนตามแบบ จุดอยู่ในกรอบหน่วย', async () => {
    const { RIBBON_KINDS, ribbonShape } = await import('./editorElements')
    const dieline = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
    for (const k of RIBBON_KINDS) {
      const { anchors, aspect } = ribbonShape(k)
      for (const a of anchors) { expect(a.x).toBeGreaterThanOrEqual(-1e-9); expect(a.x).toBeLessThanOrEqual(1 + 1e-9); expect(a.y).toBeGreaterThanOrEqual(-1e-9); expect(a.y).toBeLessThanOrEqual(1 + 1e-9) }
      const el = makeLibraryShape(dieline, k)!
      expect(el.closed).toBe(true)
      expect(el.w / el.h).toBeCloseTo(aspect, 5)
    }
  })
})

describe('เมฆในรูปร่างอิสระ', () => {
  it('ทุกแบบเป็น path ปิด สัดส่วนตามแบบ จุดอยู่ในกรอบหน่วย ก้นแบนแตะขอบล่าง', async () => {
    const { CLOUD_KINDS, cloudShape } = await import('./editorElements')
    const dieline = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
    for (const k of CLOUD_KINDS) {
      const { anchors, aspect } = cloudShape(k)
      for (const a of anchors) for (const v of [a.x, a.y]) { expect(v).toBeGreaterThanOrEqual(-1e-9); expect(v).toBeLessThanOrEqual(1 + 1e-9) }
      if (k !== 'cloud-fluffy') expect(anchors.filter((a) => Math.abs(a.y - 1) < 1e-9).length).toBe(2) // เส้นก้นตรงสองจุด
      const el = makeLibraryShape(dieline, k)!
      expect(el.closed).toBe(true)
      expect(el.w / el.h).toBeCloseTo(aspect, 5)
    }
  })
})

describe('รูปร่างเรขาคณิตแบบเส้น', () => {
  it('ทุกแบบเป็น path ปิด สัดส่วนตามแบบ จุดอยู่ในกรอบหน่วยและแตะขอบทั้งสี่', async () => {
    const { GEO_KINDS, geoShape } = await import('./editorElements')
    const dieline = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
    for (const k of GEO_KINDS) {
      const { anchors, aspect } = geoShape(k)
      const xs = anchors.map((a) => a.x), ys = anchors.map((a) => a.y)
      expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 1, 0, 1])
      const el = makeLibraryShape(dieline, k)!
      expect(el.closed).toBe(true)
      expect(el.w / el.h).toBeCloseTo(aspect, 5)
      expect(pathDataString(el, (nx, ny) => [el.x + nx * el.w, el.y + ny * el.h])).not.toMatch(/NaN/)
    }
  })
})

describe('ตารางแบบปกติ', () => {
  it('ช่อง cols×rows + ข้อความกึ่งกลางทุกช่อง เป็นกลุ่มเดียว แถวหัวพื้นจาง ตัวหนา', async () => {
    const { makeTableGroup, TABLE_HEAD_FILL } = await import('./editorElements')
    const dieline = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
    const els = makeTableGroup(dieline, 3, 4, { head: (i) => `H${i}`, cell: 'x' })
    const cells = els.filter((e) => e.type === 'shape')
    const texts = els.filter((e) => e.type === 'text')
    expect(cells).toHaveLength(12)
    expect(texts).toHaveLength(12)
    expect(new Set(els.map((e) => e.groupId)).size).toBe(1)
    expect(els.findIndex((e) => e.type === 'text')).toBe(12) // ข้อความอยู่เหนือช่องทั้งหมด
    cells.forEach((c, i) => {
      const tx = texts[i]
      if (c.type !== 'shape' || tx.type !== 'text') throw new Error()
      expect(tx.x + tx.w / 2).toBeCloseTo(c.x + c.w / 2, 6)
      expect(c.fill).toBe(i < 3 ? TABLE_HEAD_FILL : '#ffffff')
      expect(tx.weight).toBe(i < 3 ? 700 : undefined)
    })
    const f = faceBounds(dieline)
    const xs = cells.map((c) => c.x)
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(f.x0)
  })
})
