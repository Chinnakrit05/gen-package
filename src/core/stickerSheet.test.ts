import { describe, expect, it } from 'vitest'
import {
  SHEET_GAP,
  SHEET_MARGIN,
  STICKER_SHEETS,
  cutBox,
  layoutStickerSheet,
  placePath,
  placePoint,
  sheetDieline,
  stickerSheetById,
  sheetsNeeded,
  fitScaleForCount,
  centerOnSheet,
  planStickerCount,
  resolveStickerSheet,
} from './stickerSheet'
import { generateSticker } from './templates/sticker'
import { pathToPolylines } from './dxf'
import { preflightSticker } from './stickerPreflight'

const a6 = stickerSheetById('a6')!
const a5 = stickerSheetById('a5')!

describe('ขนาดแผ่น', () => {
  it('A6/A5/A4/A3 ตรงมาตรฐาน และจำนวนต่อ A3 ถูก', () => {
    expect(STICKER_SHEETS.map((s) => [s.id, s.w, s.h, s.perA3])).toEqual([
      ['a6', 105, 148, 8],
      ['a5', 148, 210, 4],
      ['a4', 210, 297, 2],
      ['a3', 297, 420, 1],
    ])
  })
})

describe('layoutStickerSheet', () => {
  it('ระยะห่างระหว่างดวงกำหนดเองได้: ดวงติดกันห่างเท่าที่ตั้ง และจำนวนลดลงเมื่อห่างขึ้น', () => {
    const box = { x0: 0, y0: 0, x1: 40, y1: 40 }
    const L = layoutStickerSheet(box, a6, SHEET_MARGIN, 6)
    const xs = [...new Set(L.placements.map((pl) => placePoint(pl, { x: 0, y: 0 }).x))].sort((a, b) => a - b)
    const ys = [...new Set(L.placements.map((pl) => placePoint(pl, { x: 0, y: 0 }).y))].sort((a, b) => a - b)
    expect(xs[1] - xs[0] - 40).toBeCloseTo(6, 6)
    expect(ys[1] - ys[0] - 40).toBeCloseTo(6, 6)
    // A6 105×148 ขอบ 5: ห่าง 2 ได้ 2×3, ห่าง 20 ได้ 1×2
    expect(layoutStickerSheet(box, a6, SHEET_MARGIN, SHEET_GAP).count).toBe(6)
    expect(layoutStickerSheet(box, a6, SHEET_MARGIN, 20).count).toBe(2)
  })

  it('ดวง 40×40 บน A6: 2×3 = 6 ดวง (ขอบ 5 มม. ระยะห่าง 2 มม.)', () => {
    const L = layoutStickerSheet({ x0: 0, y0: 0, x1: 40, y1: 40 }, a6)
    expect([L.cols, L.rows, L.count, L.rotated]).toEqual([2, 3, 6, false])
  })

  it('ทุกดวงอยู่ในขอบแผ่น และห่างกันอย่างน้อย 2 มม.', () => {
    const box = { x0: 3, y0: 7, x1: 33, y1: 52 } // ดวง 30×45 ที่ไม่ได้เริ่มที่ 0,0
    const L = layoutStickerSheet(box, a5)
    const rects = L.placements.map((pl) => {
      const ps = [placePoint(pl, { x: box.x0, y: box.y0 }), placePoint(pl, { x: box.x1, y: box.y1 })]
      return {
        x0: Math.min(ps[0].x, ps[1].x),
        y0: Math.min(ps[0].y, ps[1].y),
        x1: Math.max(ps[0].x, ps[1].x),
        y1: Math.max(ps[0].y, ps[1].y),
      }
    })
    for (const r of rects) {
      expect(r.x0).toBeGreaterThanOrEqual(SHEET_MARGIN - 1e-9)
      expect(r.y0).toBeGreaterThanOrEqual(SHEET_MARGIN - 1e-9)
      expect(r.x1).toBeLessThanOrEqual(a5.w - SHEET_MARGIN + 1e-9)
      expect(r.y1).toBeLessThanOrEqual(a5.h - SHEET_MARGIN + 1e-9)
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]
        const b = rects[j]
        const dx = Math.max(b.x0 - a.x1, a.x0 - b.x1)
        const dy = Math.max(b.y0 - a.y1, a.y0 - b.y1)
        expect(Math.max(dx, dy)).toBeGreaterThanOrEqual(SHEET_GAP - 1e-9)
      }
    }
  })

  it('หมุน 90° เมื่อได้จำนวนมากกว่า และวางจุดตรงช่องเดิม', () => {
    // 90×30 บน A6: ตั้งได้ 1×4 = 4, หมุนได้ 3×1 = 3 → ไม่หมุน; 30×90 บน A6 แนวนอน (148×105) ไม่มีในชุด
    // ใช้ 60×45: ตั้ง 1×2 = 2, หมุน (45×60) 2×2 = 4 → หมุน
    const box = { x0: 0, y0: 0, x1: 60, y1: 45 }
    const L = layoutStickerSheet(box, a6)
    expect(L.rotated).toBe(true)
    expect(L.count).toBe(4)
    for (const pl of L.placements) {
      const c = [
        placePoint(pl, { x: 0, y: 0 }),
        placePoint(pl, { x: 60, y: 0 }),
        placePoint(pl, { x: 60, y: 45 }),
        placePoint(pl, { x: 0, y: 45 }),
      ]
      const w = Math.max(...c.map((p) => p.x)) - Math.min(...c.map((p) => p.x))
      const h = Math.max(...c.map((p) => p.y)) - Math.min(...c.map((p) => p.y))
      expect([w, h]).toEqual([45, 60]) // หมุนแล้วกว้าง-สูงสลับกัน
    }
  })

  it('ดวงใหญ่เกินแผ่น → 0 ดวง', () => {
    expect(layoutStickerSheet({ x0: 0, y0: 0, x1: 120, y1: 160 }, a6).count).toBe(0)
  })

  it('จำนวนแผ่นปัดขึ้น', () => {
    expect(sheetsNeeded(100, 6)).toBe(17)
    expect(sheetsNeeded(100, 0)).toBe(0)
  })
})

describe('placePath / sheetDieline', () => {
  it('path ที่มี arc แปลงแล้วตรงกับ outline ที่แปลงด้วย placement เดียวกัน (ทั้งตั้ง/หมุน)', () => {
    const d = generateSticker({ W: 60, D: 60, H: 45, handle: false })
    for (const rot of [false, true]) {
      const pl = { rot, tx: 100, ty: 20 }
      const moved = pathToPolylines(placePath(d.segments[0].d, pl)).flat()
      const ref = pathToPolylines(d.segments[0].d).flat().map((p) => placePoint(pl, p))
      expect(moved.length).toBe(ref.length)
      moved.forEach((p, i) => {
        expect(p.x).toBeCloseTo(ref[i].x, 2)
        expect(p.y).toBeCloseTo(ref[i].y, 2)
      })
    }
  })

  it('แผ่นที่เรียงแล้วผ่านการตรวจระยะห่างเส้นตัดของสติกเกอร์', () => {
    const d = generateSticker({ W: 40, D: 40, H: 30, handle: false })
    const L = layoutStickerSheet(cutBox(d), a6)
    const s = sheetDieline(d, L)
    expect(s.width).toBe(105)
    expect(s.panels).toHaveLength(L.count)
    expect(s.segments).toHaveLength(L.count)
    const issues = preflightSticker({ loops: s.panels.map((p) => p.outline), sheet: { w: s.width, h: s.height } })
    expect(issues.map((i) => i.code)).not.toContain('gap')
  })
})

describe('fitScaleForCount (กำหนดจำนวนต่อแผ่น → ขนาดดวง)', () => {
  const fitted = (n: number, art: { w: number; h: number }, edge: number, sheet = a6) => {
    const k = fitScaleForCount(n, art, edge, sheet)!
    const box = (kk: number) => ({ x0: 0, y0: 0, x1: art.w * kk + 2 * edge, y1: art.h * kk + 2 * edge })
    return { k, count: layoutStickerSheet(box(k), sheet).count, bigger: layoutStickerSheet(box(k * 1.01), sheet).count }
  }

  it('สี่เหลี่ยมจัตุรัส 8 ดวงบน A6 → ~33 มม. (2×4) และใหญ่กว่านี้ใส่ไม่ครบ', () => {
    const r = fitted(8, { w: 60, h: 60 }, 0)
    expect(r.count).toBeGreaterThanOrEqual(8)
    expect(r.bigger).toBeLessThan(8)
    expect(60 * r.k).toBeCloseTo(33, 0)
  })

  it('ทุกจำนวน 1–40 ได้ครบตามที่ขอ และเป็นขนาดใหญ่สุด', () => {
    for (let n = 1; n <= 40; n++) {
      const r = fitted(n, { w: 50, h: 30 }, 0)
      expect(r.count).toBeGreaterThanOrEqual(n)
      expect(r.bigger).toBeLessThan(n)
    }
  })

  it('ขอบขาวไม่ย่อตามลาย: ลาย×k + 2·ขอบ ต้องพอดีช่อง', () => {
    const r = fitted(6, { w: 40, h: 20 }, 2.5)
    expect(r.count).toBeGreaterThanOrEqual(6)
    expect(r.bigger).toBeLessThan(6)
  })

  it('จำนวนต่อแผ่นจำกัดตำแหน่งวางไม่เกินที่ขอ (แถวสุดท้ายไม่เต็มได้)', () => {
    const k = fitScaleForCount(7, { w: 60, h: 60 }, 0, a6)!
    const L = layoutStickerSheet({ x0: 0, y0: 0, x1: 60 * k, y1: 60 * k }, a6, SHEET_MARGIN, SHEET_GAP, 7)
    expect(L.count).toBe(7)
  })

  it('เผื่อ slack: ดวงที่ใหญ่ขึ้นตามเศษที่เผื่อไว้ยังใส่ได้ครบ', () => {
    const art = { w: 40, h: 14 }
    const k = fitScaleForCount(20, art, 2, a6, SHEET_MARGIN, SHEET_GAP, 0.6)!
    const grown = { x0: 0, y0: 0, x1: art.w * k + 4 + 0.5, y1: art.h * k + 4 + 0.5 }
    expect(layoutStickerSheet(grown, a6).count).toBeGreaterThanOrEqual(20)
  })

  it('ขอบขาวใหญ่จนเล็กแค่ไหนก็ใส่ไม่ครบ → null', () => {
    expect(fitScaleForCount(200, { w: 10, h: 10 }, 8, a6)).toBeNull()
  })
})

describe('แผ่น A3 / กำหนดเอง', () => {
  it('A3 อยู่ในชุดมาตรฐาน', () => {
    expect(stickerSheetById('a3')).toMatchObject({ w: 297, h: 420, perA3: 1 })
  })

  it('กำหนดเอง: ใช้ขนาดที่ตั้ง (ค่าเริ่มต้น SRA3) และคำนวณจำนวนต่อ A3', () => {
    expect(resolveStickerSheet({ sheet: 'custom' })).toMatchObject({ w: 320, h: 450, perA3: 0 })
    expect(resolveStickerSheet({ sheet: 'custom', sheetW: 148, sheetH: 210 })).toMatchObject({ perA3: 4 })
    expect(resolveStickerSheet({ sheet: 'custom', sheetW: 148, sheetH: 105 })).toMatchObject({ perA3: 8 })
    expect(resolveStickerSheet({ sheet: 'a6', sheetW: 999 })).toMatchObject({ w: 105, h: 148 })
    expect(resolveStickerSheet({})).toBeUndefined()
  })

  it('ระยะขอบแผ่นที่ตั้งเอง: เรียงดวงห่างขอบตามค่านั้น', () => {
    const box = { x0: 0, y0: 0, x1: 40, y1: 40 }
    expect(layoutStickerSheet(box, a6, 5).count).toBe(6) // 2×3
    expect(layoutStickerSheet(box, a6, 1).count).toBe(6)
    expect(layoutStickerSheet(box, a6, 12).count).toBe(3) // ขอบกว้างขึ้น → 1×3
    const L = layoutStickerSheet(box, a6, 12)
    for (const pl of L.placements) {
      const p = placePoint(pl, { x: 0, y: 0 })
      expect(p.x).toBeGreaterThanOrEqual(12 - 1e-9)
      expect(p.y).toBeGreaterThanOrEqual(12 - 1e-9)
    }
  })
})

describe('กำหนดจำนวน/จัดกลางแผ่น (U19, U20)', () => {
  const plan = (n: number, w = 50, h = 50) =>
    planStickerCount({ n, size: { w, h }, cut: { w, h }, edge: 0, sheet: a6, margin: SHEET_MARGIN, gap: SHEET_GAP, slack: 0 })

  it('บอกขนาดหลังปรับที่ได้ครบจำนวนจริง และ null เมื่อเล็กเกินขั้นต่ำ', () => {
    for (const n of [1, 4, 12, 30]) {
      const p = plan(n)!
      expect(p.scale).toBeCloseTo(p.w / 50, 2)
      expect(layoutStickerSheet({ x0: 0, y0: 0, x1: p.w, y1: p.h }, a6).count).toBeGreaterThanOrEqual(n)
    }
    expect(plan(12)!.scale).toBeLessThan(1)
    expect(plan(1)!.scale).toBeGreaterThan(1)
    expect(plan(200)).toBeNull()
  })

  it('ขนาดที่ปรับแล้วคำนวณซ้ำได้เท่าเดิม (ไม่ถามซ้ำ)', () => {
    const p = plan(12)!
    expect(plan(12, p.w, p.h)!.scale).toBeCloseTo(1, 2)
  })

  it('จัดกลาง: ระยะเลื่อน + ขนาดที่ต้องใช้เมื่อลายใหญ่กว่าแผ่น', () => {
    const c = centerOnSheet({ x0: 0, y0: 5, x1: 30, y1: 25 }, { w: 60, h: 60 }, 2)
    expect([c.dx, c.dy, c.fits, c.off]).toEqual([15, 15, true, true])
    const big = centerOnSheet({ x0: 0, y0: 10, x1: 60, y1: 50 }, { w: 60, h: 60 }, 2)
    expect([big.off, big.fits, big.need.w]).toEqual([false, false, 65])
  })
})
