// ตารางแบบปกติ = กลุ่มของช่อง (ShapeEl rect) + ข้อความ (TextEl) ที่จำตำแหน่ง `cell` {r, c} ของตัวเอง (editorElements.makeTableGroup)
// ฟังก์ชันที่นี่เพิ่ม/ลบแถว-คอลัมน์และแก้ข้อความในช่อง โดยเลื่อนชิ้นตามแกนของตาราง (หมุนแล้วก็ถูก — ใช้มุม rot ของช่อง)
// ผู้ใช้ขอ 9 ธ.ค. 2026 — pure ไม่มี DOM (วัดความกว้างข้อความผ่าน withTextW ซึ่ง fallback เมื่อไม่มี DOM)
import { elCenter, elH, newId, withTextW, type Deco, type ShapeEl, type TextEl } from './artwork'
import { newTextColor, readableOn } from './newText'

export interface TableGrid {
  groupId: string
  rows: number
  cols: number
  rot: number
  rect(r: number, c: number): ShapeEl | undefined
  text(r: number, c: number): TextEl | undefined
}

const isCellRect = (d: Deco): d is ShapeEl & { cell: { r: number; c: number } } => d.type === 'shape' && d.shape === 'rect' && !!d.cell
const isCellText = (d: Deco): d is TextEl & { cell: { r: number; c: number } } => d.type === 'text' && !!d.cell

/** ตารางของกลุ่ม (ทุกชิ้นในกลุ่มต้องมี cell และมีช่องครบ rows×cols) — ไม่ใช่ตาราง = null */
export function tableGrid(decos: Deco[], groupId: string): TableGrid | null {
  const members = decos.filter((d) => d.groupId === groupId)
  if (!members.length || members.some((d) => !d.cell)) return null
  const rects = members.filter(isCellRect)
  if (!rects.length) return null
  const rows = Math.max(...rects.map((d) => d.cell.r)) + 1
  const cols = Math.max(...rects.map((d) => d.cell.c)) + 1
  const rmap = new Map(rects.map((d) => [`${d.cell.r}:${d.cell.c}`, d]))
  if (rmap.size !== rows * cols) return null
  const tmap = new Map(members.filter(isCellText).map((d) => [`${d.cell.r}:${d.cell.c}`, d]))
  return { groupId, rows, cols, rot: rects[0].rot, rect: (r, c) => rmap.get(`${r}:${c}`), text: (r, c) => tmap.get(`${r}:${c}`) }
}

/** กลุ่มตารางของชุดที่เลือก (เลือกครบทั้งกลุ่มเดียวที่เป็นตาราง) */
export function selectedTable(decos: Deco[], ids: string[]): TableGrid | null {
  const sel = decos.filter((d) => ids.includes(d.id))
  const gid = sel[0]?.groupId
  if (!gid || sel.some((d) => d.groupId !== gid)) return null
  if (decos.filter((d) => d.groupId === gid).length !== sel.length) return null
  return tableGrid(decos, gid)
}

// เวกเตอร์ (u แกนคอลัมน์, v แกนแถว) ของตาราง → พิกัดแผ่น ตามมุมหมุน
const along = (rot: number, u: number, v: number) => {
  const a = (rot * Math.PI) / 180
  return { x: u * Math.cos(a) - v * Math.sin(a), y: u * Math.sin(a) + v * Math.cos(a) }
}
const shift = <T extends Deco>(d: T, dx: number, dy: number): T => ({ ...d, x: d.x + dx, y: d.y + dy })
const withCell = <T extends Deco>(d: T, r: number, c: number): T => ({ ...d, cell: { ...d.cell, r, c } })

export interface TableLabels { head: (col: number) => string; cell: string }

/** เพิ่มแถวท้ายตาราง (สไตล์ตามแถวสุดท้าย; ถ้าแถวสุดท้ายเป็นหัวตาราง = พื้นขาว ตัวปกติ) */
export function addTableRow(decos: Deco[], g: TableGrid, labels: TableLabels): Deco[] {
  const last = g.rows - 1
  const add: Deco[] = []
  for (let c = 0; c < g.cols; c++) {
    const rect = g.rect(last, c)!
    const v = along(g.rot, 0, rect.h)
    const fromHead = last === 0
    add.push(withCell({ ...shift(rect, v.x, v.y), id: newId(), ...(fromHead ? { fill: '#ffffff' } : {}) }, g.rows, c))
    const tx = g.text(last, c)
    if (tx) {
      const base = withTextW({ ...tx, text: labels.cell, ...(fromHead ? { weight: undefined } : {}) })
      const cx = tx.x + tx.w / 2
      add.push(withCell({ ...shift({ ...base, x: cx - base.w / 2 }, v.x, v.y), id: newId() }, g.rows, c))
    }
  }
  return refitTable([...decos, ...add], g.groupId)
}

/** เพิ่มคอลัมน์ทางขวา (สไตล์ตามคอลัมน์สุดท้ายแต่ละแถว; หัวตาราง = "หัวข้อ N") */
export function addTableCol(decos: Deco[], g: TableGrid, labels: TableLabels): Deco[] {
  const last = g.cols - 1
  const add: Deco[] = []
  for (let r = 0; r < g.rows; r++) {
    const rect = g.rect(r, last)!
    const v = along(g.rot, rect.w, 0)
    add.push(withCell({ ...shift(rect, v.x, v.y), id: newId() }, r, g.cols))
    const tx = g.text(r, last)
    if (tx) {
      const base = withTextW({ ...tx, text: r === 0 ? labels.head(g.cols + 1) : labels.cell })
      const cx = tx.x + tx.w / 2
      add.push(withCell({ ...shift({ ...base, x: cx - base.w / 2 }, v.x, v.y), id: newId() }, r, g.cols))
    }
  }
  return refitTable([...decos, ...add], g.groupId)
}

/** ลบแถว r แล้วเลื่อนแถวล่างขึ้นปิดช่อง (เหลืออย่างน้อย 1 แถว) */
export function removeTableRow(decos: Deco[], g: TableGrid, row: number): Deco[] {
  if (g.rows <= 1) return decos
  const h = g.rect(row, 0)!.h
  const v = along(g.rot, 0, -h)
  return decos.flatMap((d) => {
    if (d.groupId !== g.groupId || !d.cell) return [d]
    if (d.cell.r === row) return []
    return d.cell.r > row ? [withCell(shift(d, v.x, v.y), d.cell.r - 1, d.cell.c)] : [d]
  })
}

/** ลบคอลัมน์ c แล้วเลื่อนคอลัมน์ขวาเข้ามาปิดช่อง (เหลืออย่างน้อย 1 คอลัมน์) */
export function removeTableCol(decos: Deco[], g: TableGrid, col: number): Deco[] {
  if (g.cols <= 1) return decos
  const w = g.rect(0, col)!.w
  const v = along(g.rot, -w, 0)
  return decos.flatMap((d) => {
    if (d.groupId !== g.groupId || !d.cell) return [d]
    if (d.cell.c === col) return []
    return d.cell.c > col ? [withCell(shift(d, v.x, v.y), d.cell.r, d.cell.c - 1)] : [d]
  })
}

/** แก้ข้อความในช่อง — คงกึ่งกลางช่อง (ข้อความจัดกลาง) */
export function setTableText(decos: Deco[], g: TableGrid, r: number, c: number, text: string): Deco[] {
  const tx = g.text(r, c)
  if (!tx) return decos
  return refitTable(decos.map((d) => (d.id === tx.id ? { ...tx, text } : d)), g.groupId)
}

/** ช่องที่จะเปลี่ยนสีพื้น: แถวหัว / ทุกแถวเนื้อหา / ช่องเดียว */
export type TableFillTarget = 'head' | 'body' | { r: number; c: number }

/** ตั้งสีพื้นของช่อง (U18) — ข้อความในช่องที่อ่านไม่ออกบนสีใหม่เปลี่ยนเป็นเข้ม/ขาวให้ ที่อ่านออกคงสีเดิม */
export function setTableFill(decos: Deco[], g: TableGrid, target: TableFillTarget, color: string): Deco[] {
  const hit = (d: Deco) =>
    d.groupId === g.groupId && !!d.cell &&
    (target === 'head' ? d.cell.r === 0 : target === 'body' ? d.cell.r > 0 : d.cell.r === target.r && d.cell.c === target.c)
  return decos.map((d) => {
    if (!hit(d)) return d
    if (isCellRect(d)) return { ...d, fill: color, grad: undefined }
    if (isCellText(d) && !d.grad && !readableOn(d.color, color)) return { ...d, color: newTextColor([], color) }
    return d
  })
}

export const TABLE_COL_MIN = 3 // มม.
export const TABLE_COL_MAX = 400

/** ตั้งความกว้างคอลัมน์ c (มม.): ขอบซ้ายคงที่ คอลัมน์ทางขวาเลื่อนตาม ข้อความในคอลัมน์อยู่กึ่งกลางช่องใหม่ */
export function setTableColWidth(decos: Deco[], g: TableGrid, col: number, width: number): Deco[] {
  const ref = g.rect(0, col)
  if (!ref) return decos
  const w = Math.min(TABLE_COL_MAX, Math.max(TABLE_COL_MIN, Math.round(width * 10) / 10))
  const delta = w - ref.w
  if (Math.abs(delta) < 1e-9) return decos
  const half = along(g.rot, delta / 2, 0) // กึ่งกลางช่องในคอลัมน์นี้เลื่อนครึ่งหนึ่ง
  const full = along(g.rot, delta, 0) // คอลัมน์ทางขวาเลื่อนเต็ม
  const out = decos.map((d) => {
    if (d.groupId !== g.groupId || !d.cell) return d
    if (d.cell.c > col) return shift(d, full.x, full.y)
    if (d.cell.c < col) return d
    if (d.type === 'shape') return { ...d, w, x: d.x + half.x - delta / 2, y: d.y + half.y } // x,y = มุมก่อนหมุน: กึ่งกลางใหม่ − w/2
    return shift(d, half.x, half.y)
  })
  return refitTable(out, g.groupId) // คอลัมน์แคบลง = ข้อความตัดบรรทัดเพิ่ม แถวอาจสูงขึ้น
}

export const TABLE_ROW_MIN = 2 // มม.
export const TABLE_ROW_MAX = 400

/** ตั้งความสูงแถว r (มม.): ขอบบนคงที่ แถวล่างเลื่อนตาม ข้อความในแถวอยู่กึ่งกลางช่องใหม่ — ค่านี้คือความสูงต่ำสุดที่แถวจะหดกลับมา */
export function setTableRowHeight(decos: Deco[], g: TableGrid, row: number, height: number): Deco[] {
  const ref = g.rect(row, 0)
  if (!ref) return decos
  const h = Math.min(TABLE_ROW_MAX, Math.max(TABLE_ROW_MIN, Math.round(height * 10) / 10))
  return resizeRow(decos, g, row, h)
}

// floor = ความสูงที่ตั้งไว้ เมื่อแถวถูกข้อความดันให้สูงกว่านั้น (ไม่ใส่ = ความสูงปัจจุบันคือค่าที่ตั้งไว้)
function resizeRow(decos: Deco[], g: TableGrid, row: number, h: number, floor?: number): Deco[] {
  const ref = g.rect(row, 0)!
  const delta = h - ref.h
  if (Math.abs(delta) < 1e-9 && ref.cell?.h === floor) return decos
  const half = along(g.rot, 0, delta / 2)
  const full = along(g.rot, 0, delta)
  return decos.map((d) => {
    if (d.groupId !== g.groupId || !d.cell) return d
    if (d.cell.r > row) return shift(d, full.x, full.y)
    if (d.cell.r < row) return d
    if (d.type === 'shape') return { ...d, h, x: d.x + half.x, y: d.y + half.y - delta / 2, cell: { r: d.cell.r, c: d.cell.c, ...(floor !== undefined ? { h: floor } : {}) } }
    return shift(d, half.x, half.y)
  })
}

// ---- ตัดบรรทัดอัตโนมัติ (ผู้ใช้ขอ 9 ธ.ค. 2026): ข้อความทุกช่องเป็นกล่องกว้างคงที่ (TextEl.boxW) = กว้างช่อง − ขอบใน
// จัดกึ่งกลางทั้งสองแกน; ข้อความสูงเกินแถว → แถวสูงขึ้นเอง
// ข้อความสั้นลง → หดกลับ แต่ไม่ต่ำกว่าความสูงที่ตั้งไว้ (`cell.h`; ผู้ใช้ตัดสินใจ 24 ธ.ค. 2026)
export const TABLE_CELL_PAD_X = 1.2 // มม. ต่อข้าง
export const TABLE_CELL_PAD_Y = 0.8

/** ข้อความในช่อง: กว้างเท่าช่อง (หักขอบใน) ตัดบรรทัดเอง กึ่งกลางช่อง */
export function fitCellText(tx: TextEl, rect: ShapeEl): TextEl {
  const pad = Math.min(TABLE_CELL_PAD_X, rect.w * 0.12)
  const t = withTextW({ ...tx, boxW: Math.max(1, Math.round((rect.w - 2 * pad) * 100) / 100) })
  const c = elCenter(rect)
  return { ...t, x: c.x - t.w / 2, y: c.y - elH(t) / 2 }
}

/** จัดข้อความทุกช่องของตารางใหม่ + ปรับความสูงแถวตามข้อความ (ไม่ต่ำกว่าความสูงที่ตั้งไว้) */
export function refitTable(decos: Deco[], groupId: string): Deco[] {
  let g = tableGrid(decos, groupId)
  if (!g) return decos
  const grid0 = g
  let out = decos.map((d) => (d.type === 'text' && d.groupId === groupId && d.cell && grid0.rect(d.cell.r, d.cell.c) ? fitCellText(d, grid0.rect(d.cell.r, d.cell.c)!) : d))
  for (let r = 0; r < grid0.rows; r++) {
    g = tableGrid(out, groupId)!
    let need = 0
    for (let c = 0; c < g.cols; c++) { const tx = g.text(r, c); if (tx) need = Math.max(need, elH(tx) + 2 * TABLE_CELL_PAD_Y) }
    const row = g.rect(r, 0)!
    const floor = Math.min(row.h, row.cell?.h ?? row.h)
    const grown = need > floor + 1e-6
    out = resizeRow(out, g, r, grown ? Math.min(TABLE_ROW_MAX, Math.ceil(need * 10) / 10) : floor, grown ? floor : undefined)
  }
  return out
}
