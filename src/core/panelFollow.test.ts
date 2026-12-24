import { describe, expect, it } from 'vitest'
import { elCenter, elH, elW, rotatedSelectionBounds, type Deco, type ShapeEl, type TextEl } from './artwork'
import { getMaterial } from './materials'
import { followPanels, followRegions, type FollowMemory, type FollowRegion } from './panelFollow'
import { generatePouch, POUCH_STYLES } from './pouch'
import { TEMPLATES } from './templates'
import { generateVessel } from './vessel'

const mat = getMaterial('carton-300')
const shape = (id: string, x: number, y: number, w = 6, h = 4, over: Partial<ShapeEl> = {}): ShapeEl =>
  ({ id, type: 'shape', shape: 'rect', w, h, fill: '#000000', stroke: 'none', strokeW: 0, x, y, rot: 0, ...over })
const text = (id: string, x: number, y: number, size: number, w: number): TextEl =>
  ({ id, type: 'text', text: id, color: '#000000', size, w, x, y, rot: 0 })
const mid = (r: { x0: number; x1: number; y0: number; y1: number }) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 })
const at = (rs: FollowRegion[], id: string) => rs.find((r) => r.id === id)!
const bounds = (ds: Deco[]) => rotatedSelectionBounds(ds, ds.map((d) => d.id))!
const tuck = (W: number, D: number, H: number) => followRegions(TEMPLATES.find((t) => t.id === 'tuck-end')!.generate({ W, D, H }, mat))

const packs: [string, () => [FollowRegion[], FollowRegion[]]][] = [
  ...TEMPLATES.map((t): [string, () => [FollowRegion[], FollowRegion[]]] => [`กล่อง ${t.id}`, () => {
    const b = t.defaults
    return [followRegions(t.generate(b, mat)), followRegions(t.generate({ ...b, W: b.W * 1.2, D: b.D * 1.15, H: b.H * 1.1 }, mat))]
  }]),
  ...POUCH_STYLES.map((s): [string, () => [FollowRegion[], FollowRegion[]]] => [`ถุง ${s.id}`, () => {
    const make = (W: number, D: number, H: number) => followRegions(generatePouch({ W, D, H }, getMaterial('pouch-foil'), { style: s.id }).label)
    return [make(110, 50, 180), make(140, 60, 210)]
  }]),
  ...['pet-bottle', 'glass', 'aluminum', 'tube-laminate'].map((id): [string, () => [FollowRegion[], FollowRegion[]]] => [`ภาชนะ ${id}`, () => {
    const make = (W: number, H: number) => followRegions(generateVessel({ W, D: 28, H }, getMaterial(id)).label)
    return [make(60, 160), make(72, 190)]
  }]),
]

describe('ลายตามแผงทุกบรรจุภัณฑ์ (T3)', () => {
  it.each(packs)('%s: ชิ้นกลางแผงยังอยู่กลางแผง ขนาดเดิม และย้อนขนาดแล้วกลับที่เดิม', (_, make) => {
    const [from, to] = make()
    const tiles = from.filter((r) => r.tile && r.x1 - r.x0 > 8 && r.y1 - r.y0 > 8)
    expect(tiles.length).toBeGreaterThan(0)
    for (const r of tiles) {
      const c = mid(r)
      const d = shape('a', c.x - 1, c.y - 1, 2, 2)
      // ลิ้นที่ผ่าซ้อนอยู่กลางแผงอื่น (รูจับของ 0217) เป็นเจ้าของชิ้นแทน
      if (from.some((s) => s !== r && s.tile && s.x0 >= r.x0 && s.x1 <= r.x1 && s.y0 >= r.y0 && s.y1 <= r.y1 && s.x0 < c.x && s.x1 > c.x && s.y0 < c.y && s.y1 > c.y)) continue
      const memory: FollowMemory = new Map()
      const [next] = followPanels([d], from, to, memory)
      expect(elCenter(next).x, r.id).toBeCloseTo(mid(at(to, r.id)).x, 6)
      expect(elCenter(next).y, r.id).toBeCloseTo(mid(at(to, r.id)).y, 6)
      expect(elW(next)).toBe(2)
      const [back] = followPanels([next], to, from, memory)
      expect(back.x).toBeCloseTo(d.x, 6)
      expect(back.y).toBeCloseTo(d.y, 6)
    }
  })
})

describe('กติกาขนาดและตำแหน่ง', () => {
  const from = tuck(80, 50, 120)
  const f = at(from, 'front')

  it('ย่อเฉพาะชิ้นที่ล้นแผง แล้วขยายกลับได้ขนาดเดิมเป๊ะแม้ผ่านหลายขนาด', () => {
    const wide = text('wide', f.x0 + 5, f.y0 + 20, 10, f.x1 - f.x0 - 10)
    const small = text('small', f.x0 + 25, f.y0 + 80, 6, 20)
    const memory: FollowMemory = new Map()
    let now: Deco[] = [wide, small]
    let regions = from
    for (const W of [70, 60, 50, 65]) {
      const next = tuck(W, 50, 120)
      now = followPanels(now, regions, next, memory)
      regions = next
      const nf = at(next, 'front')
      expect(bounds([now[0]]).x0).toBeGreaterThanOrEqual(nf.x0 - 1e-6)
      expect(bounds([now[0]]).x1).toBeLessThanOrEqual(nf.x1 + 1e-6)
      expect((now[0] as TextEl).size).toBeLessThan(10)
      // ลายบนแผงเดียวกันย่อเท่ากัน สัดส่วนระหว่างชิ้นไม่เพี้ยน
      expect((now[1] as TextEl).size / 6).toBeCloseTo((now[0] as TextEl).size / 10, 9)
    }
    now = followPanels(now, regions, from, memory)
    expect(now[0].x).toBeCloseTo(wide.x, 6)
    expect((now[0] as TextEl).size).toBeCloseTo(10, 9)
  })

  it('ผู้ใช้แก้ชิ้นหลังถูกย่อ = ใช้ขนาดที่แก้ ไม่ดีดกลับ', () => {
    const memory: FollowMemory = new Map()
    const small = tuck(40, 50, 120)
    const [shrunk] = followPanels([shape('a', f.x0 + 5, f.y0 + 20, 70, 10)], from, small, memory)
    expect(elW(shrunk)).toBeLessThan(70)
    const edited = { ...shrunk, w: 20 } as Deco
    const [grown] = followPanels([edited], small, from, memory)
    expect(elW(grown)).toBe(20)
  })

  it('กลุ่ม/ตารางเลื่อนและย่อทั้งชุด ช่องยังติดกัน', () => {
    const cells = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => shape(`c${r}${c}`, f.x0 + 4 + c * 24, f.y0 + 10 + r * 9, 24, 9, { groupId: 'g' })))
    const small = tuck(45, 50, 120)
    const next = followPanels(cells, from, small)
    const k = elW(next[0]) / 24
    expect(k).toBeLessThan(1)
    for (let i = 0; i < 9; i++) {
      expect(elW(next[i]) / 24).toBeCloseTo(k)
      expect(next[i].x - next[0].x).toBeCloseTo((cells[i].x - cells[0].x) * k)
      expect(next[i].y - next[0].y).toBeCloseTo((cells[i].y - cells[0].y) * k)
    }
    expect(bounds(next).x1).toBeLessThanOrEqual(at(small, 'front').x1 + 1e-6)
  })

  it('ชิ้นที่ไม่ชนกันยังไม่ชนกันเมื่อแผงเตี้ยลง', () => {
    const lines = Array.from({ length: 6 }, (_, i) => text(`t${i}`, f.x0 + 10, f.y0 + 8 + i * 17, 11, 50))
    for (const H of [100, 80, 60, 45]) {
      const next = followPanels(lines, from, tuck(80, 50, H))
      const bs = next.map((d) => bounds([d]))
      for (let i = 1; i < bs.length; i++) expect(bs[i].y0 - bs[i - 1].y1, `H ${H} แถว ${i}`).toBeGreaterThan(-0.06)
      expect((next[0] as TextEl).size).toBeGreaterThan(11 * (H / 120) * 0.9)
    }
  })

  it('ชิ้นที่ตั้งใจซ้อนกัน (ข้อความบนแถบสี) ไม่ถูกย่อเพราะซ้อน', () => {
    const next = followPanels([shape('bar', f.x0 + 10, f.y0 + 30, 40, 20), text('on', f.x0 + 15, f.y0 + 34, 8, 30)], from, tuck(70, 50, 100))
    expect(elW(next[0])).toBe(40)
    expect((next[1] as TextEl).size).toBe(8)
  })

  it('แถบพาดสี่ด้านยังพาดสี่ด้าน ไม่ถูกบีบลงแผงเดียว; ชิ้นนอกแผ่นอยู่ที่เดิม', () => {
    const walls = ['back', 'side-left', 'front', 'side-right'].map((id) => at(from, id)).filter(Boolean)
    const x0 = Math.min(...walls.map((r) => r.x0)); const x1 = Math.max(...walls.map((r) => r.x1))
    const band = shape('band', x0, f.y0 + 40, x1 - x0, 10)
    const lost = shape('lost', 5000, 5000)
    const to = tuck(70, 45, 120)
    const [next, still] = followPanels([band, lost], from, to)
    const nw = walls.map((r) => at(to, r.id))
    expect(next.x).toBeCloseTo(Math.min(...nw.map((r) => r.x0)), 1)
    expect(next.x + elW(next)).toBeCloseTo(Math.max(...nw.map((r) => r.x1)), 1)
    expect(still).toBe(lost)
    expect(elH(next)).toBeGreaterThan(8)
  })
})

describe('ลายบนแผงเดียวกันเป็นชุดเดียว', () => {
  const from = tuck(80, 50, 120)
  const f = at(from, 'front')

  it('ชิ้นที่ซ้อนกันเป็นโลโก้ไม่เหลื่อม และข้อความชิดซ้ายยังตรงแนว ทุกขนาด', () => {
    const art = [shape('leaf', f.x0 + 10, f.y0 + 10, 30, 30), shape('bean', f.x0 + 22, f.y0 + 14, 20, 30),
      text('head', f.x0 + 8, f.y0 + 60, 8, 50), text('body', f.x0 + 8, f.y0 + 74, 4, 20)]
    for (const [W, H] of [[60, 120], [80, 80], [110, 150], [50, 60]] as const) {
      const n = followPanels(art, from, tuck(W, 50, H))
      const k = elW(n[0]) / 30
      expect(n[1].x - n[0].x).toBeCloseTo(12 * k, 6)
      expect(n[1].y - n[0].y).toBeCloseTo(4 * k, 6)
      expect(n[3].x).toBeCloseTo(n[2].x, 6)
    }
  })

  it('กล่องข้อความกว้างกว่าตัวอักษร: อิงตัวอักษรที่เห็น ข้อความไม่หลุดจากป้าย', () => {
    const badge = shape('badge', f.x1 - 20, f.y0 + 20, 14, 14)
    const label: TextEl = { ...text('ใหม่', f.x1 - 13 - 30, f.y0 + 25, 3, 60), boxW: 60, align: 'center' } // กล่องคร่อมแผงข้าง ๆ
    for (const D of [30, 50, 80]) {
      const [b, l] = followPanels([badge, label], from, tuck(60, D, 100))
      expect(elCenter(l).x).toBeCloseTo(elCenter(b).x, 6)
    }
  })

  it('แผงเตี้ยลงแต่แถวยังพอที่ = บีบช่องว่าง ไม่ย่อลาย', () => {
    const n = followPanels([shape('top', f.x0 + 20, f.y0 + 10, 40, 20), shape('low', f.x0 + 20, f.y0 + 90, 40, 20)], from, tuck(80, 50, 90))
    expect(elH(n[0])).toBe(20)
    expect(n[1].y - n[0].y).toBeLessThan(80)
    expect(n[1].y + 20).toBeLessThanOrEqual(at(tuck(80, 50, 90), 'front').y1)
  })

  it('พื้น/แถบที่ปูเต็มแผงยืดเต็มแผงใหม่ คงระยะตัดตก และไม่ทำให้ลายอื่นถูกย่อ', () => {
    const w = f.x1 - f.x0; const h = f.y1 - f.y0
    const art = [shape('bg', f.x0 - 2, f.y0 - 2, w + 4, h + 4), shape('foot', f.x0, f.y1 - 15, w, 15), text('t', f.x0 + 20, f.y0 + 40, 8, 40)]
    for (const [W, H] of [[60, 100], [110, 150]] as const) {
      const to = at(tuck(W, 50, H), 'front')
      const [bg, foot, t] = followPanels(art, from, tuck(W, 50, H))
      expect(bg.x).toBeCloseTo(to.x0 - 2, 6)
      expect(elW(bg)).toBeCloseTo(to.x1 - to.x0 + 4, 6)
      expect(elH(bg)).toBeCloseTo(to.y1 - to.y0 + 4, 6)
      expect(elW(foot)).toBeCloseTo(to.x1 - to.x0, 6)
      expect(elH(foot)).toBeCloseTo(15 * Math.min(1, (to.y1 - to.y0) / h), 6) // เตี้ยลงตามแผง ไม่หนาขึ้น
      expect(foot.y + elH(foot)).toBeCloseTo(to.y1, 6)
      expect((t as TextEl).size).toBe(8)
    }
  })
})

describe('จำขนาดเดิมข้ามการย้อน', () => {
  it('ย้อนกลับไปขนาดระหว่างทางแล้วขยายกล่อง = ได้ขนาดเดิม', () => {
    const from = tuck(80, 50, 120)
    const f = at(from, 'front')
    const memory: FollowMemory = new Map()
    const a = [shape('a', f.x0 + 5, f.y0 + 20, 70, 10)]
    const mid60 = followPanels(a, from, tuck(60, 50, 120), memory)
    followPanels(mid60, tuck(60, 50, 120), tuck(40, 50, 120), memory)
    const [back] = followPanels(mid60, tuck(60, 50, 120), from, memory) // undo มาที่ 60 แล้วขยาย
    expect(elW(back)).toBeCloseTo(70, 9)
  })
})

describe('ย่อจนลายล้นแผงแล้วขยายกลับ (T1 รายงานขวด)', () => {
  const squash = (rs: FollowRegion[], kx: number, ky: number) => rs.map((r) => ({ ...r, x0: r.x0 * kx, x1: r.x1 * kx, y0: r.y0 * ky, y1: r.y1 * ky }))
  const same = (a: Deco[], b: Deco[]) => a.forEach((d, i) => {
    expect(elCenter(d).x, d.id).toBeCloseTo(elCenter(b[i]).x, 6)
    expect(elCenter(d).y, d.id).toBeCloseTo(elCenter(b[i]).y, 6)
    expect(elW(d), d.id).toBeCloseTo(elW(b[i]), 6)
    expect(elH(d), d.id).toBeCloseTo(elH(b[i]), 6)
  })
  // ทุกแผง: ข้อความหลายแถวเต็มแผง + แท่งบาร์โค้ด ให้ย่อถึงขั้นต่ำ 1 มม. แล้วยังล้น
  const fill = (rs: FollowRegion[]): Deco[] => rs.filter((r) => r.tile && r.x1 - r.x0 > 20 && r.y1 - r.y0 > 20).flatMap((r) => {
    const w = r.x1 - r.x0
    const h = r.y1 - r.y0
    return [
      ...[0.1, 0.35, 0.6].map((v, n) => text(`${r.id}-t${n}`, r.x0 + w * 0.15, r.y0 + h * v, 2.6, w * 0.6)),
      ...[0, 1, 2].map((n) => shape(`${r.id}-b${n}`, r.x0 + w * 0.2 + n * 2, r.y0 + h * 0.8, 1, h * 0.12)),
    ]
  })

  it.each(packs)('%s: ผ่านหลายขนาดรวมเตี้ย/แคบสุดขั้ว แล้วกลับที่เดิมทุกชิ้น', (_, make) => {
    const [from] = make()
    const decos = fill(from)
    expect(decos.length).toBeGreaterThan(0)
    const memory: FollowMemory = new Map()
    let now = decos
    let regions = from
    for (const [kx, ky] of [[1, 0.6], [1, 0.05], [0.9, 0.3], [0.06, 1], [0.1, 0.1], [1.4, 1.2]]) {
      const next = squash(from, kx, ky)
      now = followPanels(now, regions, next, memory)
      regions = next
    }
    same(followPanels(now, regions, from, memory), decos)
  })

  it('ฉลากขวด: ไหล่สูงจนฉลากเหลือไม่กี่มม. แล้วลดกลับ', () => {
    const label = (shoulderH: number) => followRegions(generateVessel({ W: 66, D: 38, H: 165 }, getMaterial('glass'), 'body',
      { neckH: 22, shoulderH, shoulderStyle: 'round', label: { y: 13, h: 92 } }).label)
    const from = label(30)
    // แถวข้อความถี่แบบฉลากจริง — ย่อถึงขั้นต่ำแล้วยังสูงกว่าฉลาก
    const decos: Deco[] = from.filter((r) => r.tile && r.x1 - r.x0 > 20).flatMap((r) =>
      Array.from({ length: 12 }, (_, n) => text(`${r.id}-${n}`, r.x0 + 5, 5 + n * 6.5, 2.6, 30)))
    const memory: FollowMemory = new Map()
    const tiny = label(130)
    expect(at(tiny, 'label').y1).toBeLessThan(10)
    const small = followPanels(decos, from, tiny, memory)
    expect(small.some((d) => d.y > at(tiny, 'label').y1)).toBe(true) // ล้นออกนอกฉลากจริง
    same(followPanels(small, tiny, from, memory), decos)
  })

  it('แก้ชิ้นเดียวระหว่างที่ย่อ: แผงนั้นยึดตามที่เห็น แผงอื่นยังคืนที่เดิม', () => {
    const from = tuck(80, 50, 120)
    const decos = fill(from)
    const tiny = squash(from, 1, 0.3)
    const memory: FollowMemory = new Map()
    const small = followPanels(decos, from, tiny, memory)
    const edited = small.map((d) => (d.id === 'front-b0' ? { ...d, w: 9 } as Deco : d))
    const back = followPanels(edited, tiny, from, memory)
    expect(elW(back.find((d) => d.id === 'front-b0')!)).toBe(9)
    same(back.filter((d) => d.id.startsWith('back-')), decos.filter((d) => d.id.startsWith('back-')))
  })
})
