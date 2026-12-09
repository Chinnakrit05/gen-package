import { useId } from 'react'
import { shapePatternDefSVG } from '../../core/artwork'
import { patternDefaultAngle, type ShapePatternKind } from '../../core/shapeFx'

// ไอคอนลายพื้น (ออกแบบเอง 9 ธ.ค. 2026): ป้ายมุมมนพื้นเขียวขอบเข้มชุดเดียวกับไอคอนเงา/ขอบนอก + ลายขาวจาก
// shapePatternDefSVG ตัวเดียวกับที่วาดบนแบบ (ไอคอนตรงกับผลจริง) — ขนาดช่อง 44×30
const INK = '#154049'
const FILL = '#02c39a'
const SIZE: Record<ShapePatternKind, number> = { dots: 4.4, stripes: 3.6, grid: 4.4, checker: 3 }

export function ShapePatternIcon({ kind }: { kind: ShapePatternKind | null }) {
  const id = `spi-${useId().replace(/:/g, '')}`
  const card = { x: 10, y: 5, width: 24, height: 20, rx: 4 }
  return (
    <svg viewBox="0 0 44 30" aria-hidden="true">
      {kind && <defs dangerouslySetInnerHTML={{ __html: shapePatternDefSVG(id, { kind, color: '#ffffff', size: SIZE[kind], angle: patternDefaultAngle(kind) }, card.x, card.y) }} />}
      <rect {...card} fill={FILL} />
      {kind && <rect {...card} fill={`url(#${id})`} />}
      <rect {...card} fill="none" stroke={INK} strokeWidth={1.3} />
    </svg>
  )
}
