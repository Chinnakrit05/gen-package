import type { BoxParams, Dieline, DimMark, Material, Panel, Segment } from '../types'
import { P, fmt, rect } from './shared'

// FEFCO 0202 — Overlap Slotted Container (OSC)
// เหมือน RSC (0201) แต่ลิ้นหน้า-หลัง (outer) ยาว "เต็มความลึก" จึงพับเกยทับกันเต็มแผ่น
// (แทนที่จะชนกลางแบบ RSC) → ก้น/ฝาสองชั้นทั้งแผ่น แข็งแรงกว่า เหมาะของหนัก/ของแคบ
// W,D,H = ขนาดด้านใน (+2t ต่อแกน)
export function generateFefco0202(box: BoxParams, mat: Material): Dieline {
  const { W, D, H } = box
  const t = mat.thickness

  const Wp = W + 2 * t
  const Dp = D + 2 * t
  const Hp = H + 2 * t

  const glueW = Math.max(12, 10 + 2 * t)
  const taper = 4
  const fin = Math.max(1.5, t + 0.5)
  const layer = t + 0.05

  // ลิ้นหลัง (ชั้นนอกสุด พับหลังสุด) กว้าง×ยาวเต็มกล่อง Wp×Dp วางบนขอบผนังอื่นที่เตี้ยลง t ทั้งบนและล่าง — ปิดแล้วคลุมเต็ม
  // (เดิมทุกลิ้นแคบกว่าข้างละ fin และจมลงในกล่อง เห็นขอบผนังรอบฝา — ผู้ใช้แจ้งฝาปิดไม่สนิท 18 ธ.ค. 2026);
  // ลิ้นหน้าเกยใต้ลิ้นหลังเต็มลึก ยาว Dp − t (จบที่ผิวในผนังหลัง) แคบกว่าข้างละ fin ลงระหว่างผนังข้าง; ลิ้นข้างอยู่ใต้ลิ้นหน้า
  const backLen = Dp
  const outerLen = Dp - t
  const innerLen = Math.max(6, Math.min(Dp / 2, Wp / 2 - fin))

  const x1 = glueW
  const x2 = x1 + Dp
  const x3 = x2 + Wp
  const x4 = x3 + Dp
  const x5 = x4 + Wp
  const top = backLen
  const bot = top + Hp
  const gT = top + t // ขอบบน/ล่างของผนังอื่นนอกจากผนังหลัง + ปีกกาว
  const gB = bot - t
  const width = x5
  const height = bot + backLen
  const under = 0.05 // ลิ้นหน้าห่างใต้ลิ้นหลัง (กันผิวร่วมระนาบ)
  const innerZ = t + 2 * under // ลิ้นข้างใต้ลิ้นหน้า

  const panels: Panel[] = [
    { id: 'front', parentId: null, outline: rect(x2, gT, x3, gB), stage: 0 },
    {
      id: 'side-left', parentId: 'front', outline: rect(x1, gT, x2, gB),
      hingeA: P(x2, gT), hingeB: P(x2, gB), foldAngle: -90, stage: 0,
    },
    {
      id: 'glue', parentId: 'side-left',
      outline: [P(x1, gT), P(0, gT + taper), P(0, gB - taper), P(x1, gB)],
      hingeA: P(x1, gT), hingeB: P(x1, gB), foldAngle: -90, stage: 0, zOffset: layer,
    },
    {
      id: 'side-right', parentId: 'front', outline: rect(x3, gT, x4, gB),
      hingeA: P(x3, gT), hingeB: P(x3, gB), foldAngle: 90, stage: 0,
    },
    {
      id: 'back', parentId: 'side-right', outline: rect(x4, top, x5, bot),
      hingeA: P(x4, gT), hingeB: P(x4, gB), foldAngle: 90, stage: 0,
    },
    // ลิ้นข้าง (inner) พับก่อน
    {
      id: 'flap-t-sl', parentId: 'side-left', outline: rect(x1 + fin, gT - innerLen, x2 - fin, gT),
      hingeA: P(x1, gT), hingeB: P(x2, gT), foldAngle: 90, stage: 1, zOffset: innerZ,
    },
    {
      id: 'flap-t-sr', parentId: 'side-right', outline: rect(x3 + fin, gT - innerLen, x4 - fin, gT),
      hingeA: P(x3, gT), hingeB: P(x4, gT), foldAngle: 90, stage: 1, zOffset: innerZ,
    },
    {
      id: 'flap-b-sl', parentId: 'side-left', outline: rect(x1 + fin, gB, x2 - fin, gB + innerLen),
      hingeA: P(x1, gB), hingeB: P(x2, gB), foldAngle: -90, stage: 1, zOffset: innerZ,
    },
    {
      id: 'flap-b-sr', parentId: 'side-right', outline: rect(x3 + fin, gB, x4 - fin, gB + innerLen),
      hingeA: P(x3, gB), hingeB: P(x4, gB), foldAngle: -90, stage: 1, zOffset: innerZ,
    },
    // ลิ้นหน้า (outer เต็มลึก) พับก่อน แล้วลิ้นหลังพับทับบนสุด (เกยเต็ม)
    {
      id: 'flap-t-front', parentId: 'front', outline: rect(x2 + fin, gT - outerLen, x3 - fin, gT),
      hingeA: P(x2, gT), hingeB: P(x3, gT), foldAngle: 90, stage: 2, zOffset: under,
    },
    {
      id: 'flap-t-back', parentId: 'back', outline: rect(x4, top - backLen, x5, top),
      hingeA: P(x4, top), hingeB: P(x5, top), foldAngle: 90, stage: 3,
    },
    {
      id: 'flap-b-front', parentId: 'front', outline: rect(x2 + fin, gB, x3 - fin, gB + outerLen),
      hingeA: P(x2, gB), hingeB: P(x3, gB), foldAngle: -90, stage: 2, zOffset: under,
    },
    {
      id: 'flap-b-back', parentId: 'back', outline: rect(x4, bot, x5, bot + backLen),
      hingeA: P(x4, bot), hingeB: P(x5, bot), foldAngle: -90, stage: 3,
    },
  ]

  const cut = (d: string): Segment => ({ kind: 'cut', d })
  const crease = (d: string): Segment => ({ kind: 'crease', d })
  const topFlapCut = (xa: number, xb: number, len: number) =>
    `M ${xa} ${gT} L ${xa + fin} ${gT} L ${xa + fin} ${gT - len} ` +
    `L ${xb - fin} ${gT - len} L ${xb - fin} ${gT} L ${xb} ${gT}`
  const botFlapCut = (xa: number, xb: number, len: number) =>
    `M ${xa} ${gB} L ${xa + fin} ${gB} L ${xa + fin} ${gB + len} ` +
    `L ${xb - fin} ${gB + len} L ${xb - fin} ${gB} L ${xb} ${gB}`

  const segments: Segment[] = [
    cut(`M ${x1} ${gT} L 0 ${gT + taper} L 0 ${gB - taper} L ${x1} ${gB}`),
    cut(topFlapCut(x1, x2, innerLen)),
    cut(topFlapCut(x2, x3, outerLen)),
    cut(topFlapCut(x3, x4, innerLen)),
    cut(botFlapCut(x1, x2, innerLen)),
    cut(botFlapCut(x2, x3, outerLen)),
    cut(botFlapCut(x3, x4, innerLen)),
    // ผนังหลัง + ลิ้นหลังบน-ล่างเต็มกว้าง: ขอบซ้ายช่วงที่สูงกว่าผนังข้าง → รอบนอกทั้งแถบ
    cut(`M ${x4} ${gT} L ${x4} ${top - backLen} L ${x5} ${top - backLen} L ${x5} ${bot + backLen} L ${x4} ${bot + backLen} L ${x4} ${gB}`),
    crease(`M ${x1} ${gT} L ${x1} ${gB}`),
    crease(`M ${x2} ${gT} L ${x2} ${gB}`),
    crease(`M ${x3} ${gT} L ${x3} ${gB}`),
    crease(`M ${x4} ${gT} L ${x4} ${gB}`),
    crease(`M ${x1 + fin} ${gT} L ${x2 - fin} ${gT}`),
    crease(`M ${x2 + fin} ${gT} L ${x3 - fin} ${gT}`),
    crease(`M ${x3 + fin} ${gT} L ${x4 - fin} ${gT}`),
    crease(`M ${x4} ${top} L ${x5} ${top}`),
    crease(`M ${x1 + fin} ${gB} L ${x2 - fin} ${gB}`),
    crease(`M ${x2 + fin} ${gB} L ${x3 - fin} ${gB}`),
    crease(`M ${x3 + fin} ${gB} L ${x4 - fin} ${gB}`),
    crease(`M ${x4} ${bot} L ${x5} ${bot}`),
  ]

  const dims: DimMark[] = [
    { a: P(x2, height + 12), b: P(x3, height + 12), label: `W ${fmt(Wp)}` },
    { a: P(x1, height + 12), b: P(x2, height + 12), label: `D ${fmt(Dp)}` },
    { a: P(-10, top), b: P(-10, bot), label: `H ${fmt(Hp)}` },
  ]

  return { width, height, segments, panels, dims }
}
