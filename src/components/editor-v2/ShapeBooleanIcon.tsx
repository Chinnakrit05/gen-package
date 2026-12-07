import { useId } from 'react'
import type { ShapeBooleanOp } from '../../core/shapeBoolean'

// ไอคอนคำสั่งรวมรูปร่าง (ออกแบบเอง 7 ธ.ค. 2026 — ผู้ใช้ให้ออกแบบก่อน): สี่เหลี่ยมมุมมนด้านหลัง + วงกลมด้านหน้าซ้อนกัน
// ส่วนที่ได้ = พื้นเขียว + เส้นขอบเข้ม, ส่วนที่หายไป = เส้นประจาง — ขนาดเท่าช่องตัวอย่างอื่นในแผงสไตล์ (44×30)
const INK = '#154049'
const FILL = '#02c39a'
const SQ = { x: 7, y: 3, width: 18, height: 18, rx: 3 }
const CI = { cx: 25, cy: 17, r: 10 }

export function ShapeBooleanIcon({ op }: { op: ShapeBooleanOp }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const sqClip = `sbq-${uid}`
  const ciClip = `sbc-${uid}`
  const cut = `sbm-${uid}`
  const inSq = `sbs-${uid}`
  const ghost = { fill: 'none', stroke: INK, strokeWidth: 1, strokeDasharray: '2 2', opacity: 0.5 }
  return (
    <svg viewBox="0 0 44 30" aria-hidden="true">
      <defs>
        <clipPath id={sqClip}><rect {...SQ} /></clipPath>
        <clipPath id={ciClip}><circle {...CI} /></clipPath>
        <mask id={cut}><rect width="44" height="30" fill="#fff" /><circle {...CI} fill="#000" /></mask>
        <mask id={inSq}><rect {...SQ} fill="#fff" /></mask>
      </defs>
      {op === 'union' && <>
        {/* เส้นหนาด้านล่าง แล้วพื้นทับ = เหลือเส้นขอบรอบนอกของรูปที่รวมแล้วเท่านั้น */}
        <rect {...SQ} fill="none" stroke={INK} strokeWidth={3} />
        <circle {...CI} fill="none" stroke={INK} strokeWidth={3} />
        <rect {...SQ} fill={FILL} />
        <circle {...CI} fill={FILL} />
      </>}
      {op === 'difference' && <>
        <circle {...CI} {...ghost} />
        <rect {...SQ} fill={FILL} stroke={INK} strokeWidth={1.5} mask={`url(#${cut})`} />
        <circle {...CI} fill="none" stroke={INK} strokeWidth={3} clipPath={`url(#${sqClip})`} mask={`url(#${cut})`} />
      </>}
      {op === 'intersection' && <>
        <rect {...SQ} {...ghost} />
        <circle {...CI} {...ghost} />
        {/* เส้นหนา 3 ตัดให้เหลือครึ่งด้านในของอีกรูป = ขอบของส่วนซ้อนทับหนา 1.5 */}
        <circle {...CI} fill={FILL} clipPath={`url(#${sqClip})`} />
        <circle {...CI} fill="none" stroke={INK} strokeWidth={3} clipPath={`url(#${ciClip})`} mask={`url(#${inSq})`} />
        <rect {...SQ} fill="none" stroke={INK} strokeWidth={3} clipPath={`url(#${ciClip})`} mask={`url(#${inSq})`} />
      </>}
    </svg>
  )
}
