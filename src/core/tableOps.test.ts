import { describe, expect, it } from 'vitest'
import { makeTableGroup } from './editorElements'
import { addTableCol, addTableRow, removeTableCol, removeTableRow, refitTable, selectedTable, setTableColWidth, setTableFill, setTableRowHeight, setTableText, tableGrid } from './tableOps'
import { elCenter, parseDecos, scaleDecos, type Deco } from './artwork'
import { TEMPLATES } from './templates'
import { getMaterial } from './materials'

const dieline = TEMPLATES[0].generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
const labels = { head: (i: number) => `H${i}`, cell: 'x' }
const make = (cols: number, rows: number) => makeTableGroup(dieline, cols, rows, labels)
const gid = (ds: Deco[]) => ds[0].groupId!
const grid = (ds: Deco[]) => tableGrid(ds, gid(ds))!

describe('ตารางแบบปกติ (tableOps)', () => {
  it('อ่านโครงตาราง + เลือกทั้งกลุ่มเท่านั้นจึงเป็นตาราง', () => {
    const ds = make(3, 4)
    expect(grid(ds)).toMatchObject({ rows: 4, cols: 3 })
    expect(selectedTable(ds, ds.map((d) => d.id))).not.toBeNull()
    expect(selectedTable(ds, ds.slice(0, 5).map((d) => d.id))).toBeNull()
  })

  it('สีพื้นช่อง: แถวหัว / เนื้อหา / ช่องเดียว + ข้อความที่อ่านไม่ออกเปลี่ยนสีให้ (U18)', () => {
    const ds = make(2, 3)
    const head = setTableFill(ds, grid(ds), 'head', '#154049')
    let g = grid(head)
    expect([g.rect(0, 0)!.fill, g.rect(0, 1)!.fill, g.rect(1, 0)!.fill]).toEqual(['#154049', '#154049', '#ffffff'])
    expect(g.text(0, 0)!.color).toBe('#ffffff')
    expect(g.text(1, 0)!.color).toBe(grid(ds).text(1, 0)!.color) // ช่องอื่นไม่แตะ
    const body = setTableFill(head, g, 'body', '#f7ffc1')
    g = grid(body)
    expect([g.rect(0, 0)!.fill, g.rect(1, 0)!.fill, g.rect(2, 1)!.fill]).toEqual(['#154049', '#f7ffc1', '#f7ffc1'])
    expect(g.text(1, 0)!.color).toBe(grid(ds).text(1, 0)!.color) // อ่านออกอยู่แล้ว = สีเดิม
    g = grid(setTableFill(body, g, { r: 2, c: 1 }, '#ff0000'))
    expect([g.rect(2, 1)!.fill, g.rect(2, 0)!.fill]).toEqual(['#ff0000', '#f7ffc1'])
    // แถวที่เพิ่มต่อใช้สีของแถวสุดท้าย
    expect(grid(addTableRow(body, grid(body), labels)).rect(3, 0)!.fill).toBe('#f7ffc1')
  })

  it('เพิ่มแถว/คอลัมน์ต่อท้ายติดกันพอดี ลบแล้วเลื่อนปิดช่อง', () => {
    let ds = make(2, 3)
    const g0 = grid(ds)
    const last = g0.rect(2, 0)!
    ds = addTableRow(ds, g0, labels)
    let g = grid(ds)
    expect(g.rows).toBe(4)
    expect(g.rect(3, 0)!.y).toBeCloseTo(last.y + last.h, 6)
    expect(g.text(3, 1)!.text).toBe('x')
    ds = addTableCol(ds, g, labels)
    g = grid(ds)
    expect(g.cols).toBe(3)
    expect(g.rect(0, 2)!.x).toBeCloseTo(g.rect(0, 1)!.x + g.rect(0, 1)!.w, 6)
    expect(g.text(0, 2)!.text).toBe('H3')
    const below = g.rect(2, 0)!.y
    ds = removeTableRow(ds, g, 1)
    g = grid(ds)
    expect(g.rows).toBe(3)
    expect(g.rect(1, 0)!.y).toBeCloseTo(below - g0.rect(1, 0)!.h, 6) // แถวล่างเลื่อนขึ้น
    ds = removeTableCol(ds, g, 0)
    g = grid(ds)
    expect(g.cols).toBe(2)
    expect(g.rect(0, 0)!.x).toBeCloseTo(g0.rect(0, 0)!.x, 6)
    expect(ds.filter((d) => d.groupId === g.groupId)).toHaveLength(2 * 3 * 2)
    // ข้อความยังอยู่กึ่งกลางช่องทุกช่อง
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const rc = elCenter(g.rect(r, c)!), tc = elCenter(g.text(r, c)!)
      expect(tc.x).toBeCloseTo(rc.x, 6)
      expect(tc.y).toBeCloseTo(rc.y, 6)
    }
  })

  it('ตารางที่หมุนแล้ว เพิ่มแถวตามแกนของตาราง', () => {
    const ds0 = make(2, 2).map((d) => ({ ...d, rot: 90 }))
    // หมุนทั้งชุดรอบกึ่งกลางตาราง 90°: วางกึ่งกลางช่องใหม่
    const g0 = grid(ds0)
    const c0 = elCenter(g0.rect(0, 0)!), c1 = elCenter(g0.rect(1, 0)!)
    const cx = (c0.x + c1.x) / 2, cy = (c0.y + c1.y) / 2
    const rotated = ds0.map((d) => { const c = elCenter(d); const nx = cx - (c.y - cy), ny = cy + (c.x - cx); return { ...d, x: d.x + nx - c.x, y: d.y + ny - c.y } })
    const g = grid(rotated)
    const ds = addTableRow(rotated, g, labels)
    const g2 = grid(ds)
    const a = elCenter(g2.rect(1, 0)!), b = elCenter(g2.rect(2, 0)!)
    // แถวถัดไปของตารางหมุน 90° อยู่ทาง −x (แกนแถวชี้ไปซ้าย) ระยะเท่าความสูงแถว
    expect(b.x - a.x).toBeCloseTo(-g.rect(1, 0)!.h, 6)
    expect(b.y - a.y).toBeCloseTo(0, 6)
  })

  it('แก้ข้อความคงกึ่งกลาง', () => {
    const ds = make(2, 2)
    const g = grid(ds)
    const before = elCenter(g.text(1, 1)!)
    const after = elCenter(grid(setTableText(ds, g, 1, 1, 'ข้อความที่ยาวขึ้นมาก')).text(1, 1)!)
    expect(after.x).toBeCloseTo(before.x, 6)
  })

  it('ปรับความกว้างคอลัมน์: ขอบซ้ายคงที่ คอลัมน์ขวาเลื่อนติดกัน ข้อความกึ่งกลาง (หมุนแล้วก็ถูก)', () => {
    for (const rot of [0, 30]) {
      const ds0 = make(3, 2).map((d) => ({ ...d, rot }))
      // หมุนตำแหน่งช่องรอบกึ่งกลางช่องแรกให้เป็นตารางหมุนจริง
      const o = elCenter(grid(ds0).rect(0, 0)!)
      const a = (rot * Math.PI) / 180
      const ds1 = ds0.map((d) => { const c = elCenter(d); const vx = c.x - o.x, vy = c.y - o.y; const nx = o.x + vx * Math.cos(a) - vy * Math.sin(a), ny = o.y + vx * Math.sin(a) + vy * Math.cos(a); return { ...d, x: d.x + nx - c.x, y: d.y + ny - c.y } })
      const g = grid(ds1)
      const w0 = g.rect(0, 1)!.w
      const g2 = grid(setTableColWidth(ds1, g, 1, w0 + 10))
      expect(g2.rect(0, 1)!.w).toBeCloseTo(Math.round((w0 + 10) * 10) / 10, 6)
      // ระยะกึ่งกลางคอลัมน์ 0 → 1 → 2 ตามแกนตาราง = ครึ่งกว้างรวมของคู่ช่อง
      const axis = (p: { x: number; y: number }) => (p.x - o.x) * Math.cos(a) + (p.y - o.y) * Math.sin(a)
      const c0 = axis(elCenter(g2.rect(1, 0)!)), c1 = axis(elCenter(g2.rect(1, 1)!)), c2 = axis(elCenter(g2.rect(1, 2)!))
      expect(c1 - c0).toBeCloseTo((g2.rect(1, 0)!.w + g2.rect(1, 1)!.w) / 2, 6)
      expect(c2 - c1).toBeCloseTo((g2.rect(1, 1)!.w + g2.rect(1, 2)!.w) / 2, 6)
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
        const rc = elCenter(g2.rect(r, c)!), tc = elCenter(g2.text(r, c)!)
        expect(tc.x).toBeCloseTo(rc.x, 6)
        expect(tc.y).toBeCloseTo(rc.y, 6)
      }
    }
  })

  it('ปรับความสูงแถว: ขอบบนคงที่ แถวล่างเลื่อนติดกัน ข้อความกึ่งกลาง', () => {
    const ds = make(2, 3)
    const g = grid(ds)
    const top = g.rect(1, 0)!.y
    const g2 = grid(setTableRowHeight(ds, g, 1, g.rect(1, 0)!.h + 6))
    expect(g2.rect(1, 1)!.y).toBeCloseTo(top, 6)
    expect(g2.rect(2, 0)!.y).toBeCloseTo(g2.rect(1, 0)!.y + g2.rect(1, 0)!.h, 6)
    for (let c = 0; c < 2; c++) expect(elCenter(g2.text(1, c)!).y).toBeCloseTo(elCenter(g2.rect(1, c)!).y, 6)
  })

  it('ตัดบรรทัดในช่อง: กล่องข้อความกว้างเท่าช่อง (หักขอบ) ข้อความยาวทำให้แถวสูงขึ้นเอง และยังกึ่งกลาง', () => {
    const ds = make(2, 2)
    const g = grid(ds)
    const t0 = g.text(1, 0)!
    expect(t0.boxW).toBeGreaterThan(0)
    expect(t0.boxW!).toBeLessThan(g.rect(1, 0)!.w)
    const h0 = g.rect(1, 0)!.h
    const g2 = grid(setTableText(ds, g, 1, 0, 'ข้อความยาวมาก ๆ ที่ต้องตัดบรรทัดหลายบรรทัดในช่องแคบ ๆ ของตาราง'))
    expect(g2.rect(1, 0)!.h).toBeGreaterThan(h0)
    expect(g2.rect(1, 1)!.h).toBeCloseTo(g2.rect(1, 0)!.h, 6) // ทั้งแถวสูงเท่ากัน
    for (let c = 0; c < 2; c++) {
      const rc = elCenter(g2.rect(1, c)!), tc = elCenter(g2.text(1, c)!)
      expect(tc.x).toBeCloseTo(rc.x, 6)
      expect(tc.y).toBeCloseTo(rc.y, 6)
    }
  })

  describe('แถวหดกลับเมื่อข้อความสั้นลง (T26)', () => {
    const long = 'ข้อความยาวมาก ๆ ที่ต้องตัดบรรทัดหลายบรรทัดในช่องแคบ ๆ ของตาราง'
    const write = (ds: Deco[], text: string, r = 1, c = 0) => setTableText(ds, grid(ds), r, c, text)

    it('กลับถึงความสูงเดิมพอดี แถวล่างเลื่อนกลับ และไม่เหลือค่าค้าง', () => {
      const ds = make(2, 3)
      const back = write(write(ds, long), 'สั้น')
      expect(grid(write(ds, long)).rect(1, 0)!.cell?.h).toBeCloseTo(grid(ds).rect(1, 0)!.h, 6)
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
        expect(grid(back).rect(r, c)!.h).toBeCloseTo(grid(ds).rect(r, c)!.h, 6)
        expect(grid(back).rect(r, c)!.y).toBeCloseTo(grid(ds).rect(r, c)!.y, 6)
        expect(grid(back).rect(r, c)!.cell).toEqual({ r, c })
      }
    })

    it('ไม่เตี้ยกว่าความสูงที่ผู้ใช้ตั้ง — ทั้งตั้งก่อนพิมพ์ยาวและตั้งระหว่างที่ข้อความยาวอยู่', () => {
      const ds = make(2, 3)
      const tall = setTableRowHeight(ds, grid(ds), 1, 14)
      expect(grid(write(tall, 'สั้น')).rect(1, 0)!.h).toBe(14)
      expect(grid(write(write(tall, long), 'สั้น')).rect(1, 0)!.h).toBeCloseTo(14, 6)
      const grown = write(ds, long)
      const set = refitTable(setTableRowHeight(grown, grid(grown), 1, 9), grid(grown).groupId)
      expect(grid(set).rect(1, 0)!.h).toBeCloseTo(grid(grown).rect(1, 0)!.h, 6) // ข้อความยังต้องการสูงกว่า 9
      expect(grid(write(set, 'สั้น')).rect(1, 0)!.h).toBeCloseTo(9, 6)
    })

    it('หดเท่าที่ช่องอื่นในแถวยังต้องการ, ขยายคอลัมน์แล้วหดด้วย, ย่อทั้งตารางแล้วค่าที่ตั้งไว้ย่อตาม', () => {
      const ds = make(2, 3)
      const both = write(write(ds, long), long + long, 1, 1)
      const one = write(both, 'สั้น', 1, 1)
      expect(grid(one).rect(1, 0)!.h).toBeCloseTo(grid(write(ds, long)).rect(1, 0)!.h, 6)
      expect(grid(setTableColWidth(one, grid(one), 0, 300)).rect(1, 0)!.h).toBeCloseTo(grid(ds).rect(1, 0)!.h, 6)
      const half = scaleDecos(one, 0.5)
      expect(grid(half).rect(1, 0)!.cell?.h).toBeCloseTo(grid(ds).rect(1, 0)!.h / 2, 6)
    })

    it('บันทึกแล้วเปิดใหม่ยังรู้ความสูงที่ตั้งไว้', () => {
      const grown = write(make(2, 3), long)
      const loaded = parseDecos(JSON.parse(JSON.stringify(grown)))
      expect(grid(loaded).rect(1, 0)!.cell).toEqual(grid(grown).rect(1, 0)!.cell)
    })
  })
})
