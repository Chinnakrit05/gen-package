import { paintsStroke, type Deco } from './artwork'
import { luminance } from './artworkReview'

const HEX = /^#[0-9a-f]{6}$/i
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const MIN_CONTRAST = 3

/**
 * สีของข้อความใหม่ (U4 รายงาน ai-pilot รอบ 3): สีของข้อความล่าสุดในงานที่ยังอ่านออกบนพื้นแพ็กเกจ
 * ไม่มี = เทาเข้มเดิม หรือขาวเมื่อพื้นเข้ม; `base` null = ไม่รู้สีพื้น (มีรูปพื้นหลัง) ใช้สีล่าสุดเลย
 */
export function newTextColor(decos: readonly Deco[], base: string | null): string {
  const readable = (c: string) => HEX.test(c) && (!base || !HEX.test(base) || contrast(c, base) >= MIN_CONTRAST)
  for (let i = decos.length - 1; i >= 0; i--) {
    const d = decos[i]
    if (d.type === 'text' && !d.hidden && !d.grad && !d.cell && readable(d.color)) return d.color
  }
  return base && HEX.test(base) && contrast('#222222', base) < contrast('#ffffff', base) ? '#ffffff' : '#222222'
}

/** ความหนาเส้นเปิดที่วาดใหม่ = เส้นล่าสุดในงาน (U5 รายงานถุงมัทฉะ); ไม่ต่ำกว่าความหนาต่ำสุดของช่องตั้งค่า */
export function newPathWidth(decos: readonly Deco[], min = 1): number | undefined {
  for (let i = decos.length - 1; i >= 0; i--) {
    const d = decos[i]
    if ((d.type !== 'shape' && d.type !== 'path') || d.hidden || d.cutout || d.cell) continue
    if ((paintsStroke(d) || (d.type === 'path' && !d.closed && d.fill === 'none')) && d.strokeW > 0) return Math.max(min, d.strokeW)
  }
  return undefined
}

/**
 * สีของชิ้นที่วาดด้วยปากกา (U11 รายงานกระปุกโลหะ): รูปปิด = สีพื้นล่าสุดของรูปทรง/รูปวาดในงาน,
 * เส้นเปิด = สีเส้นล่าสุดของเส้น/เส้นวาด; ยังไม่มี = undefined ใช้สีเริ่มต้นเดิม
 */
export function newPathColor(decos: readonly Deco[], closed: boolean): string | undefined {
  for (let i = decos.length - 1; i >= 0; i--) {
    const d = decos[i]
    if ((d.type !== 'shape' && d.type !== 'path') || d.hidden || d.cutout || d.cell) continue
    const line = paintsStroke(d) || (d.type === 'path' && !d.closed && d.fill === 'none')
    const color = closed ? (line || d.grad ? null : d.fill) : line ? d.stroke : null
    if (color && HEX.test(color)) return color
  }
  return undefined
}
