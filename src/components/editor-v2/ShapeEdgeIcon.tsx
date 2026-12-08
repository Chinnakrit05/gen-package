import { edgedShapeD } from '../../core/artwork'
import type { ShapeEdgeKind } from '../../core/shapeEdge'

// ไอคอนขอบตรา (ออกแบบเอง 8 ธ.ค. 2026): ตราวงกลมพื้นเขียวขอบเข้ม + วงในเส้นขาว ให้อ่านเป็น "ตรา/ซีล" —
// ขอบสร้างจากตัวคำนวณเดียวกับที่วาดบนแบบ (edgedShapeD) ไอคอนจึงตรงกับผลจริง; ขนาดเท่าช่องอื่นในแผงสไตล์ (44×30)
const INK = '#154049'
const FILL = '#02c39a'
const D = 26
// ลอนน้อยให้เห็นทรงชัดที่ขนาดไอคอน; คลื่นตื้นกว่า (ลึกเท่าลอนจะดูแหลมเหมือนฟันเลื่อย) — ลอน = มุมหักเข้า, คลื่น = โค้งเรียบทั้งยอดและร่อง
const ICON_EDGE: Record<ShapeEdgeKind, { n: number; depth: number }> = { scallop: { n: 10, depth: 100 }, zigzag: { n: 10, depth: 100 }, wave: { n: 9, depth: 55 } }

export function ShapeEdgeIcon({ kind }: { kind: ShapeEdgeKind | null }) {
  return (
    <svg viewBox="0 0 44 30" aria-hidden="true">
      {kind
        ? <path d={edgedShapeD({ shape: 'ellipse', w: D, h: D, edge: { kind, ...ICON_EDGE[kind] } }, 22, 15)} fill={FILL} stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />
        : <circle cx={22} cy={15} r={D / 2 - 1.5} fill={FILL} stroke={INK} strokeWidth={1.3} />}
      <circle cx={22} cy={15} r={6.5} fill="none" stroke="#fff" strokeWidth={1.2} />
    </svg>
  )
}
