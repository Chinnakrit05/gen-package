import { imageColorStages, stageHex, type ImageTone } from '../../core/imageStyle'

// ไอคอนสไตล์รูปภาพ (ออกแบบเอง 23 ธ.ค. 2026): "การ์ดรูปถ่าย" ภูเขา+ดวงอาทิตย์ กรอบมุมมนขอบเข้มชุดเดียวกับไอคอนเงา/ขอบนอกของรูปร่าง
// สีในภาพผ่านเมทริกซ์สีตัวเดียวกับที่ใช้กับรูปจริง ไอคอนจึงตรงกับผล — ขนาดช่อง 44×30
const INK = '#154049'
const FILL = '#02c39a'
const CARD = { x: 9, y: 4, width: 26, height: 22, rx: 4 }
const SCENE = { sky: '#c9f1e6', sun: '#ffb703', back: FILL, front: '#0b7a68' }

export function ImageToneIcon({ tone }: { tone: ImageTone | null }) {
  const st = imageColorStages({ tone: tone ?? undefined })
  const c = (hex: string) => stageHex(hex, st)
  return (
    <svg viewBox="0 0 44 30" aria-hidden="true">
      <rect {...CARD} fill={c(SCENE.sky)} />
      <circle cx={28} cy={10.5} r={3} fill={c(SCENE.sun)} />
      <path d="M9 21.5 L16.5 11.5 L23 20 L27 15.5 L35 23 V22 A4 4 0 0 1 31 26 H13 A4 4 0 0 1 9 22 Z" fill={c(SCENE.back)} />
      <path d="M9 23.5 C14 19.5 19 20.5 23 23 S31 24.5 34.4 23.4 A4 4 0 0 1 31 26 H13 A4 4 0 0 1 9 22 Z" fill={c(SCENE.front)} />
      <rect {...CARD} fill="none" stroke={INK} strokeWidth={1.3} />
    </svg>
  )
}

export type ImageBorderStyleId = 'none' | 'solid' | 'dash' | 'short' | 'dot'
// ช่วงประของไอคอนลงตัวรอบกรอบ (เส้นรอบกรอบ ≈ 89) — อ่านง่ายที่ขนาดไอคอน ไม่ใช่สัดส่วนจริงของ dashNums
const BORDER_DASH: Partial<Record<ImageBorderStyleId, string>> = { dash: '7.4 3.73', short: '3.6 1.96', dot: '0 3.71' }

export function ImageBorderIcon({ kind }: { kind: ImageBorderStyleId }) {
  return (
    <svg viewBox="0 0 44 30" aria-hidden="true">
      <rect {...CARD} fill="#d9f2ee" />
      <circle cx={27.5} cy={11} r={2.4} fill="#ffb703" />
      <path d="M12 22.5 L18 13.5 L23 19.5 L26 16.5 L32 22.5 Z" fill={FILL} />
      {kind !== 'none' && <rect {...CARD} fill="none" stroke={INK} strokeWidth={2.4} strokeDasharray={BORDER_DASH[kind]} strokeLinecap={kind === 'dot' ? 'round' : 'butt'} />}
    </svg>
  )
}
