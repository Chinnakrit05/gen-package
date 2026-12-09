import { useId } from 'react'
import type { ShapeFxKind } from '../../core/shapeFx'

// ไอคอนเงา/เรืองแสงของรูปทรง (ออกแบบเอง 9 ธ.ค. 2026): ป้ายสี่เหลี่ยมมุมมนพื้นเขียวขอบเข้มชุดเดียวกับไอคอนขอบตรา
// ไม่มี = ป้ายเปล่า · เงา = เงาเทาฟุ้งเยื้องขวาล่าง · เรืองแสง = แสงเขียวฟุ้งรอบตัว — ขนาดเท่าช่องอื่นในแผงสไตล์ (44×30)
const INK = '#154049'
const FILL = '#02c39a'

export function ShapeFxIcon({ kind }: { kind: ShapeFxKind | null }) {
  const id = useId().replace(/:/g, '')
  const card = { x: 11, y: 6, width: 22, height: 18, rx: 4 }
  return (
    <svg viewBox="0 0 44 30" aria-hidden="true">
      {kind && (
        <defs>
          <filter id={`${id}-b`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={kind === 'glow' ? 2.6 : 1.6} />
          </filter>
        </defs>
      )}
      {kind === 'drop' && <rect {...card} x={card.x + 3} y={card.y + 3} fill="#000" opacity={0.45} filter={`url(#${id}-b)`} />}
      {kind === 'glow' && <rect {...card} fill={FILL} opacity={0.95} filter={`url(#${id}-b)`} />}
      <rect {...card} fill={FILL} stroke={INK} strokeWidth={1.3} />
    </svg>
  )
}
