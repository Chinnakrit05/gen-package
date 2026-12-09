import { describe, expect, it } from 'vitest'
import { makeTableGroup } from './editorElements'
import { addTableCol, addTableRow, removeTableCol, removeTableRow, selectedTable, setTableText, tableGrid } from './tableOps'
import { elCenter, type Deco } from './artwork'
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
})
