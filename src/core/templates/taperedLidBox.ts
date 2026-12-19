import type { BoxParams, Dieline, Material, Panel } from '../types'
import { autoSegments, fmt, P, rect } from './shared'

export const TAPERED_LID_BOX_ID = 'tapered-lid-box'
const TAPER_RATIO = 19 / 142

export const taperedLidWidth = (width: number) => width * (1 - 2 * TAPER_RATIO)

export function generateTaperedLidBox({ W, D, H }: BoxParams, { thickness: t }: Material): Dieline {
  const width = W + 2 * t
  const depth = D + 2 * t
  const height = H + 2 * t
  const taper = W * TAPER_RATIO
  const sideHeight = Math.hypot(height, taper)
  const sideAngle = 90 + Math.atan2(taper, height) * 180 / Math.PI
  const inset = t + 0.6
  const layer = t + 0.05
  // ฝากว้าง×ยาวเต็มปากกล่อง (ถึงผิวนอกผนังทุกด้าน) วางบนผนังหน้า/ข้างที่เตี้ยลง t — ปิดแล้วเรียบเสมอขอบ ไม่จมลงในปาก
  // (ผู้ใช้ขอ 19 ธ.ค. 2026 — เดิมฝาแคบกว่าปากข้างละ t + 0.6 และสั้นกว่า t + 0.55 เห็นขอบผนังเป็นกรอบรอบฝา)
  const lidDepth = depth
  const low = (height - t) / height // สัดส่วนความสูงของผนังที่เตี้ยลง t (ผนังข้างเอียง → ร่นตามแนวเอียง)
  const sideLen = sideHeight * low
  const lip = Math.min(15, H / 2)
  const left = sideLen
  const right = left + width
  const topLeft = left + taper
  const topRight = right - taper
  const lowLeft = left + taper * low
  const lowRight = right - taper * low
  // ลิ้นเสียบยังแคบเท่าเดิม ให้สอดลงในปากระหว่างผนังข้าง
  const tongueLeft = topLeft + inset
  const tongueRight = topRight - inset
  const backTop = lidDepth + lip
  const backBase = backTop + height
  const frontBase = backBase + depth
  const frontTop = frontBase + height - t
  const sheetWidth = right + sideLen

  // ผนังข้างเอียงเข้าหากันและพับปีกกาวด้านใน ก่อนตั้งผนังหน้า/หลังและปิดฝา
  const panels: Panel[] = [
    { id: 'base', parentId: null, outline: rect(left, backBase, right, frontBase), stage: 0 },
    { id: 'side-left', parentId: 'base', outline: rect(0, backBase, left, frontBase),
      hingeA: P(left, backBase), hingeB: P(left, frontBase), foldAngle: -sideAngle, stage: 0 },
    { id: 'side-right', parentId: 'base', outline: rect(right, backBase, sheetWidth, frontBase),
      hingeA: P(right, backBase), hingeB: P(right, frontBase), foldAngle: sideAngle, stage: 0 },
    { id: 'back', parentId: 'base', outline: [P(left, backBase), P(right, backBase), P(topRight, backTop), P(topLeft, backTop)],
      hingeA: P(left, backBase), hingeB: P(right, backBase), foldAngle: 90, stage: 2 },
    { id: 'front', parentId: 'base', outline: [P(left, frontBase), P(right, frontBase), P(lowRight, frontTop), P(lowLeft, frontTop)],
      hingeA: P(left, frontBase), hingeB: P(right, frontBase), foldAngle: -90, stage: 2 },
    { id: 'lid', parentId: 'back', outline: rect(topLeft, lip, topRight, backTop),
      hingeA: P(topLeft, backTop), hingeB: P(topRight, backTop), foldAngle: 90, stage: 3 },
    { id: 'tongue-lid', parentId: 'lid',
      outline: [P(tongueLeft + 3, lip), P(tongueLeft + 7, 0), P(tongueRight - 7, 0), P(tongueRight - 3, lip)],
      hingeA: P(tongueLeft + 3, lip), hingeB: P(tongueRight - 3, lip), foldAngle: 90, stage: 4, zOffset: layer, tuck: true },
  ]
  for (const [side, a, b] of [['side-left', 3, left - 3], ['side-right', right + 3, sheetWidth - 3]] as const) {
    // ปีกกาวยาวเกือบเต็มผนังข้าง (ผนังเตี้ยลง t แล้ว จึงสั้นลงตาม)
    for (const [edge, y, sign] of [['back', backBase, 1], ['front', frontBase, -1]] as const) {
      const tabEdge = y - 12 * sign
      panels.push({
        id: `glue-${side}-${edge}`, parentId: side, stage: 1, zOffset: layer, foldAngle: 90 * sign,
        outline: [P(a, y), P(b, y), P(b - 4, tabEdge), P(a + 4, tabEdge)],
        hingeA: P(a, y), hingeB: P(b, y),
      })
    }
  }
  return {
    width: sheetWidth, height: frontTop, panels, segments: autoSegments(panels),
    dims: [
      { a: P(left, frontTop + 8), b: P(right, frontTop + 8), label: `W ${fmt(width)}` },
      { a: P(-8, backBase), b: P(-8, frontBase), label: `D ${fmt(depth)}` },
      { a: P(sheetWidth + 8, backTop), b: P(sheetWidth + 8, backBase), label: `H ${fmt(height)}` },
    ],
  }
}
